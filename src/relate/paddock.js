// The paddock composes public rows from this field's private minds (#378).
// The game loop carries the copies. Neither the graph nor a publication
// retains a Heat, a rider's persona, another handle or a policy.
import { human } from '../heat.js'
import { LANES } from './lattice.js'
import { BELIEF_KINDS, BELIEF_SOURCES } from './mind.js'
import { closeOnce, isOpen, openSeeded, readSnapshot } from './seed.js'
import { publishClaims, publishFeelings } from './statements/mind.js'
import * as catalog from './statements/paddock.js'

export const claimKey = (id, kind, spot) => id + '|' + kind + '@' + spot
const warm = { key: '', spots: [''], s: 0, ahead: 20, g: 0.5, crew: '', from: '', to: '' }

export function opening(riders) {
  const field = riders.map((r) => {
    const player = r.player === true || r.drive === human
    return { id: r.id, name: r.name, crew: player ? null : (r.crew ?? r.persona?.crew ?? null), player }
  })
  return [
    ...catalog.schema.map((s) => [s]),
    [catalog.loadRiders, { riders: field }],
    ...Object.values(catalog.reads).map((s) => [s, warm]),
  ]
}

export async function openPaddock(engine, riders) {
  if (!engine) return null
  const handle = await openSeeded(engine, opening(riders))
  return handle && { handle, heard: [], closed: false }
}

// A teller's audience choice runs here, on the private side of the boundary.
// No private feeling accompanies the projected claims. A public shove, block,
// tow or completed trade can expose one pair's attitude.
export async function publish(engine, mind, share) {
  if (!engine || !isOpen(mind)) return null
  const input = { run: mind.run, lanes: LANES.length, shortcuts: mind.shortcutSpots ?? [] }
  const [claims, feelings] =
    (await readSnapshot(engine, mind.handle, [[publishClaims, input], [publishFeelings]])) ?? []
  if (!claims || !feelings) return null
  const selected = share ? share({ id: mind.id, run: mind.run }, { claims, feelings }) : { claims }
  return { claims: selected.claims, shows: feelings.filter((f) => f.t != null) }
}

// Use explicit fields even for trusted input. This also limits how much
// data crosses the WASM boundary when the caller uses real heat objects.
export function publication({ id: rider, run, stations = Infinity, shortcutSpots }, { claims, shows = [] }) {
  const seen = new Set()
  const heard = []
  const rows = []
  const told = []
  const pending = []
  for (const c of claims) {
    const { kind, spot, station, lane, conf, t, source } = c
    if (
      !BELIEF_KINDS.includes(kind) ||
      !(BELIEF_SOURCES.includes(source) || source === 'bluff') ||
      !Number.isInteger(station) ||
      station < 0 ||
      station >= stations ||
      !Number.isInteger(lane) ||
      lane < 0 ||
      (lane >= LANES.length && (!['ice', 'well'].includes(kind) || !shortcutSpots?.includes(spot))) ||
      spot !== 'r' + run + ':s' + station + ':l' + lane ||
      !Number.isFinite(t) ||
      !Number.isFinite(conf) ||
      conf < 0 ||
      conf > 1
    )
      throw new TypeError('invalid public claim')
    const key = claimKey(rider, kind, spot)
    if (seen.has(key)) continue
    seen.add(key)
    rows.push({ key, kind, spot, station, lane, conf, t, source })
    if (c.to?.length) told.push({ key, to: [...new Set(c.to)] })
    if (c.offers?.length) pending.push({ key, offers: [...new Set(c.offers)] })
    if (source === 'told' && c.from && c.from !== rider)
      heard.push({ key, from: claimKey(c.from, kind, spot) })
    if (rows.length === 40) break
  }
  const steps = []
  if (rows.length) steps.push([catalog.loadClaims, { rider, run, claims: rows }])
  if (told.length) steps.push([catalog.loadShared, { claims: told }])
  if (pending.length) steps.push([catalog.loadOffers, { claims: pending }])
  if (shows.length)
    steps.push([
      catalog.loadShows,
      { rider, shows: shows.map(({ id, respect, grudge, t }) => ({ id, respect, grudge, t })) },
    ])
  return { steps, heard }
}

export async function publishTo(engine, paddock, mind, rows) {
  if (!engine || !isOpen(paddock) || !isOpen(mind) || !rows) return null
  const { steps, heard } = publication(mind, rows)
  const ok = await engine.transaction(paddock.handle, async (tx) => {
    for (const [s, params] of steps) if (!(await tx.call(s, params))) return null
    return true
  })
  if (ok) paddock.heard.push(...heard)
  return ok
}

// Several riders can repeat the same public claim. Seek the original
// once per group, without inferring an absent source from a listener.
export function tipGroups(heard) {
  const groups = new Map()
  for (const { from, key } of heard) {
    if (!groups.has(from)) groups.set(from, [])
    groups.get(from).push(key)
  }
  return [...groups]
}

export async function linkPaddock(engine, paddock) {
  if (!engine || !isOpen(paddock)) return null
  if (!paddock.heard.length) return true
  const rows = await engine.transaction(paddock.handle, (tx) =>
    tx.call(catalog.linkHeard, { heard: tipGroups(paddock.heard) }),
  )
  if (!rows) return null
  paddock.heard.length = 0
  return true
}

// The countdown advances once per frame. A half-built copy is discarded
// when the caller stops the generator, including on a cancelled countdown.
// The caller owns only the completed graph.
export async function* buildPaddock(engine, riders, minds, share) {
  const paddock = await openPaddock(engine, riders)
  if (!paddock) return null
  let done = false
  try {
    yield paddock
    for (const mind of minds) {
      const rows = await publish(engine, mind, share)
      if (!rows) return null
      yield paddock
      if (!(await publishTo(engine, paddock, mind, rows))) return null
      yield paddock
    }
    if (!(await linkPaddock(engine, paddock))) return null
    done = true
    return paddock
  } finally {
    if (!done) await closePaddock(engine, paddock)
  }
}

// A listener can have private evidence of its own. Record actual delivery,
// but only copy a new belief learned from this teller into the public chain.
export async function confirm(engine, paddock, delivery) {
  if (!engine || !isOpen(paddock)) return null
  return engine.transaction(paddock.handle, (tx) => acknowledge(tx, delivery))
}

export async function acknowledge(tx, { from, to, facts, feeling }) {
  const heard = facts.map(({ kind, spot, source, teller, t, conf, from: prior }) => {
    const key = claimKey(from, kind, spot)
    if (source !== 'told' || teller !== from || conf === prior) return { key, repeats: false }
    return { key, repeats: true, copy: claimKey(to, kind, spot), t, conf }
  })
  const rows = await tx.call(catalog.delivered, { to, facts: heard })
  if (!rows || rows.length !== heard.length) return null
  if (feeling && rows.length) {
    const { respect, grudge, t } = feeling
    if (!(await tx.call(catalog.loadShows, { rider: from, shows: [{ id: to, respect, grudge, t }] })))
      return null
  }
  return true
}

export async function ask(engine, paddock, name, params = {}) {
  if (!Object.hasOwn(catalog.reads, name)) throw new Error('unknown paddock read ' + name)
  if (!engine || !isOpen(paddock)) return null
  return engine.call(paddock.handle, catalog.reads[name], params)
}

// The same for reads that must not be lost: as a snapshot, which the race timeout does not cut short.
// steps: [statement, params] -> the rows of each, or null.
async function whole(engine, paddock, steps) {
  if (!engine || !isOpen(paddock)) return null
  return (await readSnapshot(engine, paddock.handle, steps)) ?? null
}

// What one rider offers another. Every other step of the exchange is in a transaction already, and one
// slow answer to this read would end it for everybody.
export const offered = async (engine, paddock, { from, to }) =>
  (await whole(engine, paddock, [[catalog.offers, { from, to }]]))?.[0] ?? null

function byPatch(rows) {
  const patches = []
  for (const { teller, ...patch } of rows) {
    const last = patches.at(-1)
    if (last?.spot === patch.spot && last.kind === patch.kind) last.tellers.push(teller)
    else patches.push({ ...patch, tellers: [teller] })
  }
  return patches
}

// The player's tips, for the line-up card: [{ kind, spot, station, lane, tellers }] down the course, one for
// each patch.
export async function playerTips(engine, paddock) {
  const answer = await whole(engine, paddock, [[catalog.playerTips]])
  return answer && byPatch(answer[0])
}

// What the results say of the places that the player skied over (#456), each { kind, spots } as ./ridden.js
// gives it: the tips, who knew of the places and which tips were bluffs. One message to the worker: the page
// is busy with the finish, and each answer waits for a gap between two frames.
export async function knowledge(engine, paddock, ridden) {
  const spots = [...new Set(ridden.flatMap((p) => p.spots.map((s) => s.spot)))]
  const answer = await whole(engine, paddock, [
    [catalog.playerTips],
    [catalog.whoKnows, { spots }],
    [catalog.playerBluffs],
  ])
  if (!answer) return null
  const [tips, claims, bluffs] = answer
  return { tips: byPatch(tips), claims, bluffs }
}

export const closePaddock = (engine, paddock) => closeOnce(engine, paddock)
