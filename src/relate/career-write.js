// Turns a finished heat into one career transaction (#71, ADR 0047): the riders, the placings,
// head-to-head counts, about thirty moments, the tour stop and each rider's persona as raced.
// Results and highlights only: no event log, splits or input. No DOM, three, audio or Relate;
// the page hands the record to src/relate/career.js, which runs the writes in the worker.
import { KEEP_HEATS, MOMENTS, TRAITS_PER_RIDER } from './career-shape.js'
import { validMind } from './mind-record.js'
import { unpackMind } from './rows.js'

// The player races under one id in every heat, whatever the heat called them.
export const PLAYER = 'player'

// The kinds a moment may be, most telling first. After the highlights of #66, a fall
// counts most, then a pass the player was part of, then any other pass, a lock and a trick.
const RANK = { fall: 0, overtake: 2, lock: 3, trick: 4 }

const finite = (v) => (Number.isFinite(v) ? v : null)

// Up to `limit` moments from a heat's events, in race order. Each is { kind, t, d, by, passed,
// cause, other }: passed names the rider passed, other the rider a fall is put down to.
export function pickMoments(events, { player = null, limit = MOMENTS, story = null } = {}) {
  // A lead change is known at a split, so need not have an event at that
  // timestamp. Keep the story category and participants without its UI text.
  const highlights = (story?.moments ?? []).slice(0, limit).map(({ kind, t, riders: [by, other] }) => ({
    kind,
    t: finite(t),
    d: null,
    by,
    passed: kind === 'pass' || kind === 'duel' ? (other ?? null) : null,
    cause: null,
    other: kind === 'leadChange' ? (other ?? null) : null,
  }))
  const covered = (e) =>
    highlights.some((m) => m.by === e.rider && m.t === e.t && e.kind === 'overtake' && m.passed === e.passed)
  const rank = (e) =>
    e.kind === 'overtake' && player && (e.rider === player || e.passed === player) ? 1 : RANK[e.kind]
  const picked = events
    .filter((e) => RANK[e.kind] !== undefined && typeof e.rider === 'string' && !covered(e))
    // Within a rank the later moment wins: a pass near the line decides more than one at the gate.
    .sort((a, b) => rank(a) - rank(b) || b.t - a.t || a.seq - b.seq)
    .slice(0, limit - highlights.length)
  const rest = picked.map((e) => ({
    kind: e.kind,
    t: finite(e.t),
    d: finite(e.d),
    by: e.rider,
    passed: e.kind === 'overtake' ? (e.passed ?? null) : null,
    cause: e.kind === 'fall' ? (e.cause ?? null) : null,
    other: e.kind === 'fall' ? (e.actor ?? null) : null,
  }))
  return [...highlights, ...rest].sort((a, b) => a.t - b.t)
}

const persona = (p = {}) => ({
  skill: finite(p.skill),
  risk: finite(p.risk),
  aggression: finite(p.aggression),
  accuracy: finite(p.accuracy),
  flair: finite(p.flair),
  mistake: finite(p.mistake),
  form: finite(p.form),
})

// The record of a heat capture (src/heat-capture.js). at: when it finished, in ms since 1970;
// site: the tour stop's id from src/flight-sites.js, or null for a Quick Run.
export function heatRecord(capture, { at = Date.now(), site = null, story = null, memories } = {}) {
  const ids = new Map(capture.riders.map((r) => [r.id, r.player ? PLAYER : r.id]))
  const id = (v) => (v == null ? null : (ids.get(v) ?? null))
  const player = capture.riders.find((r) => r.player)?.id ?? null
  const moments = pickMoments(capture.events, { player, story })
    .map((m) => ({ ...m, by: id(m.by), passed: id(m.passed), other: id(m.other) }))
    .filter((m) => m.by !== null)
  return {
    memories: capture.riders.flatMap(({ id, player }) => {
      const record = !player && memories?.get(id)
      if (!record) return []
      if (!validMind(record, id)) {
        console.warn('Skipping an invalid rival memory', id)
        return []
      }
      return [{ rider: id, version: record.version, rows: JSON.stringify(record) }]
    }),
    run: capture.course.run ?? null,
    course: capture.course.id,
    seed: finite(capture.seed),
    at,
    site,
    riders: capture.riders.map((r) => ({
      id: id(r.id),
      name: r.player ? 'You' : r.name,
      kind: r.player ? 'player' : 'ai',
    })),
    order: capture.result.map((r) => ({
      id: id(r.id),
      pos: r.place,
      time: r.finished ? finite(r.time) : null,
      score: finite(r.score),
    })),
    moments,
    // Rivals' personas only: the player has none.
    traits: capture.riders
      .filter((r) => !r.player && r.persona)
      .map((r) => ({ id: id(r.id), ...persona(r.persona) })),
  }
}

// Writes `record` through tx.call, in the transaction src/relate/career.js opened. Resolves to the
// heat's number.
export async function writeHeat(tx, record, { keep = KEEP_HEATS, traits = TRAITS_PER_RIDER } = {}) {
  const [{ n }] = await tx.call('career.nextHeat', {})
  await tx.call('career.saveRiders', { riders: record.riders })
  if (record.memories?.length) await tx.call('career.saveRivals', { memories: record.memories })
  await tx.call('career.recordPlacings', {
    n,
    run: record.run,
    course: record.course,
    at: record.at,
    seed: record.seed,
    order: record.order,
  })
  await tx.call('career.recordBeats', { n })
  if (record.moments.length)
    await tx.call('career.recordMoments', { n, moments: record.moments.slice(0, MOMENTS) })
  if (record.site) await tx.call('career.recordStop', { n, site: record.site })
  if (record.traits.length) {
    await tx.call('career.recordTraits', { n, traits: record.traits })
    await tx.call('career.pruneTraits', { keep: traits })
  }
  if (n > keep) await tx.call('career.pruneHeats', { last: n, keep })
  return n
}

// Each career's last write: the worker holds one transaction at a time, so a heat that finishes
// while the last one still commits waits for it rather than being refused.
const queues = new WeakMap()

// Starting a heat and forgetting rivals also wait for an earlier save, so a
// reload cannot see uncommitted data or bring back a rider just forgotten.
function queued(career, action) {
  if (!career || career.status === 'none' || career.readOnly) return Promise.resolve(null)
  const write = (queues.get(career) ?? Promise.resolve()).then(() =>
    career.status === 'none' ? null : action(),
  )
  queues.set(
    career,
    write.catch(() => null),
  )
  return write
}

// Records a heat in an open career. Resolves to the heat's number, or null when the career is
// closed, read-only or the write rolled back.
export function recordHeat(career, record) {
  return queued(career, () => career.transaction((tx) => writeHeat(tx, record)))
}

export async function loadRivals(career, ids) {
  const records = new Map()
  if (!career || career.status === 'none' || career.readOnly) return records
  const rows = await queued(career, () => career.call('career.loadRivals', { ids }))
  // Only a successful empty read means a new rival. A failed read must
  // suppress this heat's memory write so it cannot replace older learning.
  if (rows === null) return null
  for (const row of rows) {
    const record = unpackMind(row)
    if (record) records.set(row.rider, record)
    else console.warn('Skipping an invalid or incompatible rival memory', row.rider, row.version)
  }
  return records
}

export async function forgetRivals(career, id) {
  if (id !== null && (typeof id !== 'string' || !id)) return false
  const removed = await queued(career, () =>
    career.transaction(async (tx) => {
      await tx.call('career.forgetRivals', { id })
      return true
    }),
  )
  return removed === true && career.saved !== false
}
