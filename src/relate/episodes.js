// Local, course-independent examples for a rider's next decision (#61).
import { clamp } from '../terrain.js'
import { batches } from './execute.js'
import { stationAt } from './lattice.js'
import { isOpen, writeSteps } from './seed.js'
import * as catalog from './statements/episodes.js'

export const EPISODE_LIMIT = 2000
export const EPISODE_ACTIONS = Object.freeze(['tuck', 'brake', 'carveL', 'carveR', 'jump', 'fork'])
const outcomes = { fall: -1, overtake: 1, passed: -0.5, land: 1, rush: 1, 'gate-miss': -0.5 }
export const EPISODE_KINDS = Object.freeze(Object.keys(outcomes))

// The same rows seed the private index and the session's eviction order.
function retained(episodes) {
  return episodes.toSorted((a, b) => a.seq - b.seq).slice(-EPISODE_LIMIT)
}

export function episodeSteps(episodes = []) {
  const steps = catalog.episodeSchema.map((s) => [s])
  steps.push(...batches(catalog.loadEpisodes, 'episodes', retained(episodes), 500))
  return steps
}

export function initEpisodes(mind, episodes = []) {
  mind.episodes = retained(episodes)
  mind.episodeSeq = mind.episodes.at(-1)?.seq ?? 0
}

function actionOf({ race, input }) {
  if (race.air) return 'jump'
  if (race.line) return 'fork'
  if (input.keys.has('ArrowDown')) return 'brake'
  if (input.steer < -0.3) return 'carveL'
  if (input.steer > 0.3) return 'carveR'
  return 'tuck'
}

// Snapshot before awaiting the worker. Like the line follower, look through
// the gate ahead to a jump, and sample the surface 18 m down the actual line.
export function sample(rider, heat, place, previous) {
  const r = rider.race
  // Learn a landing against the approach where the rider chose the jump.
  if (r.air && previous)
    return {
      ...previous,
      v: previous.jumpApproach ?? previous.v,
      action: 'jump',
      feature: null,
      key: null,
      jumpX: null,
    }
  const snow = r.course.snow?.sample(r.d + 18, r.lateral)
  const fork = r.line ? null : r.course.glades?.[r.next]
  const entry = fork && fork.enter > r.d ? fork.enter - r.d : Infinity
  let distance = Math.min(80, entry)
  let jump
  for (const item of r.items) {
    if (item.d > r.d + 80) break
    if (item.d <= r.d || item.line !== r.line || (item.kind !== 'gate' && item.kind !== 'jump')) continue
    distance = Math.min(distance, item.d - r.d)
    if (item.kind === 'jump') {
      jump = item
      break
    }
  }
  const gap = jump ? jump.d - r.d : Infinity
  let feature = null
  let key = null
  if (entry <= 45 && entry < gap) {
    feature = 'fork'
    key = 'fork@' + fork.i
  } else if (gap <= 45) {
    feature = 'jump'
    key = 'jump@' + jump.d
  } else if (snow?.moguls > 0.45) {
    feature = 'moguls'
    key = 'moguls@' + Math.floor((r.d + 18) / 40)
  }
  const v = [
    r.speed / 50,
    r.grade,
    snow?.ice ?? 0,
    snow?.moguls ?? 0,
    distance / 80,
    (r.lateral + 10) / 20,
    (place - 1) / Math.max(1, heat.riders.length - 1),
    r.boost / 100,
  ].map((x) => clamp(x, 0, 1))
  return {
    v,
    feature,
    key,
    jumpX: feature === 'jump' ? jump.x : null,
    // Recall starts when the ramp comes into view. The last few metres
    // before takeoff already describe a different speed and distance.
    jumpApproach: feature === 'jump' ? (previous?.key === key ? previous.jumpApproach : v) : null,
    station: stationAt(r.d),
    action: actionOf(rider),
    tactic: rider.tactic ?? null,
  }
}

// A clean empty ramp also logs 'land'. Only reward an air with a trick,
// which may have started several thinking turns before the landing.
function combination(events, id, end) {
  for (let i = end - 1; i >= 0; i--) {
    const e = events[i]
    if (e.rider !== id) continue
    if (e.kind === 'trick') return true
    if (['jump', 'land', 'rush', 'fall'].includes(e.kind)) break
  }
  return false
}

export function observations(id, heat, since, previous) {
  const rows = []
  if (!previous) return rows
  for (let i = since; i < heat.events.length; i++) {
    const e = heat.events[i]
    const lost = e.kind === 'overtake' && e.passed === id
    if (!lost && e.rider !== id) continue
    const kind = lost ? 'passed' : e.kind
    if (!Object.hasOwn(outcomes, kind)) continue
    if (kind === 'land' && !combination(heat.events, id, i)) continue
    rows.push({
      heat: heat.seed,
      kind,
      station: stationAt(e.d),
      action: kind === 'land' || kind === 'rush' ? 'jump' : previous.action,
      tactic: previous.tactic,
      outcome: outcomes[kind],
      v: previous.v,
    })
  }
  return rows
}

// Advance the session only after the engine has accepted a write. Evictions
// also work after restoring a shortened history with gaps in its sequence.
export async function writeEpisodes(engine, mind, rows, finished = false) {
  if (!isOpen(mind)) return null
  for (const row of rows) {
    const drop = mind.episodes.length === EPISODE_LIMIT ? mind.episodes[0].seq : 0
    const episode = { ...row, seq: mind.episodeSeq + 1 }
    // A final observation may arrive after the last turn. Commit it like
    // other results writes, outside the live statement deadline.
    const params = { ...episode, drop }
    const saved = finished
      ? await writeSteps(engine, mind.handle, [[catalog.episode, params]])
      : await engine.call(mind.handle, catalog.episode, params)
    if (!saved) return null
    if (drop) mind.episodes.shift()
    mind.episodes.push(episode)
    mind.episodeSeq = episode.seq
  }
  return true
}

export async function recall(engine, mind, v) {
  if (!isOpen(mind) || mind.episodes.length < 5) return null
  const rows = await engine.call(mind.handle, catalog.recall, { v })
  return rows?.[0] ?? null
}
