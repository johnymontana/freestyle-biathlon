import { parTimes, pursuitDelays } from './heat.js'
import { RULES, rulesetOf } from './race.js'
import { parFor } from './relate/lines.js'

// Event types (#193): the five formats of ADR 0036, each a configuration of a heat. No DOM,
// three or audio. A format sets the start, the win rule, whether a miss is held at the range exit
// and whether the player races alone. Every format id is permanent: circuit events, settings and
// stored ghosts key by it.
//
//   start   'mass' | 'pursuit' | 'interval', as Heat takes it (#144)
//   heat    the Heat's own win rule: 'race' (finish order; net time for an interval start, which
//           Heat applies itself) or 'showoff' (score, no miss penalty)
//   misses  a miss is held at the range exit (ADR 0036). Show Off scores it nothing instead, and
//           'time' adds INDIVIDUAL_PENALTY to the finish time with no hold (the Individual, #317)
//   solo    the player races alone, against a ghost of the par time or their best
export const FORMATS = Object.freeze(
  [
    { id: 'race', name: 'Race', start: 'mass', heat: 'race', misses: true, solo: false },
    { id: 'showoff', name: 'Show Off', start: 'mass', heat: 'showoff', misses: false, solo: false },
    { id: 'pursuit', name: 'Pursuit', start: 'pursuit', heat: 'race', misses: true, solo: false },
    { id: 'sprint', name: 'Sprint', start: 'interval', heat: 'race', misses: true, solo: false },
    { id: 'time', name: 'Time Challenge', start: 'mass', heat: 'race', misses: true, solo: true },
    { id: 'individual', name: 'Individual', start: 'interval', heat: 'race', misses: 'time', solo: false },
  ].map((f) => Object.freeze(f)),
)
const byId = new Map(FORMATS.map((f) => [f.id, f]))
export const formatOf = (id) => byId.get(id) ?? byId.get('race')
export const isFormat = (id) => byId.has(id)

// The formats each course supports, by permanent course id (ADR 0015), the circuit's event format
// first. Every course has baked par times (#41), so every course can host all six; the order
// spreads the circuit's events across the formats, a few of each in every tier but the first. The
// Individual (#317) comes last everywhere, so no circuit event is one until the circuit says so.
const all = (first) => [first, ...FORMATS.map((f) => f.id).filter((id) => id !== first)]
export const COURSE_FORMATS = Object.freeze({
  'logan-pass': all('race'),
  'bowman-lake': all('race'),
  'hidden-lake': all('showoff'),
  'two-medicine': all('pursuit'),
  'lake-mcdonald': all('race'),
  'piegan-shoulder': all('showoff'),
  'reynolds-creek': all('race'),
  'many-glacier': all('sprint'),
  'numa-woods': all('pursuit'),
  'josephine-bowl': all('showoff'),
  'garden-wall': all('showoff'),
  'mount-brown': all('pursuit'),
  'rising-wolf': all('race'),
  'iceberg-lake': all('sprint'),
})
export const formatsFor = (courseId) => COURSE_FORMATS[courseId] ?? ['race']

// The format a ?format= link asks for, or null.
export function formatFromSearch(search) {
  const id = new URLSearchParams(search).get('format')
  return isFormat(id) ? id : null
}

// The Heat options for a format: its win rule, its start and whether misses are held. For a
// pursuit, `previous` holds the last heat's times by rider id (the circuit's earlier heat) and
// `par` the course's baked par for everyone else, or `lines` the course's baked lines, whose par
// under `rules` it takes (#260); start is then a function of the heat's
// entries, which startHeat resolves once the field is drawn. The player has no persona, so par
// expects them at `playerSkill`, or at the field's mean skill without it. `gaps` scales every
// delay: 1 is ADR 0036's pursuit, where the field should meet at the finish.
export function heatOptions(
  format,
  { par = null, lines = null, rules, previous = null, playerSkill = null, gaps = 1 } = {},
) {
  const f = typeof format === 'string' ? formatOf(format) : format
  par ??= parFor(lines, rules ?? '1')
  // Rules given here go with the options, so the heat races the rules its pursuit planned on.
  const options = { format: f.heat, penalties: f.misses, ...(rules ? { rules } : {}) }
  if (f.start !== 'pursuit') return { ...options, start: { type: f.start } }
  return {
    ...options,
    start: (entries) => {
      const skilled = entries.map((e) =>
        e.persona || playerSkill == null ? e : { ...e, persona: { skill: playerSkill } },
      )
      const expected = par ? parTimes(par, skilled) : {}
      for (const [id, t] of Object.entries(previous ?? {})) if (Number.isFinite(t)) expected[id] = t
      const delays = pursuitDelays(expected)
      for (const id in delays) delays[id] *= gaps
      return { type: 'pursuit', delays }
    },
  }
}

// Time Challenge. Par marks are heat-clock times every 50 m from the start, as Heat's splits are
// (scripts/relate/bake.mjs): mark k + 1 of a ghost lines up with a rider's splits[k].
export const MARK = 50
const MEDALS = ['gold', 'silver', 'bronze']

// The medal for a time at the last par mark: gold at expert par or better, silver within half
// the way to field par, bronze at field par. The rules 1 par is baked without miss holds, as a run
// under it has none; the graded range's par (#328) has the mat, the bolt and the loops in it, as its
// runs do.
export function parMedal(par, time) {
  const expert = par.expert.at(-1)
  const field = par.field.at(-1)
  if (!Number.isFinite(time)) return null
  if (time <= expert) return 'gold'
  if (time <= (expert + field) / 2) return 'silver'
  return time <= field ? 'bronze' : null
}
export const medalRank = (m) => (MEDALS.includes(m) ? MEDALS.indexOf(m) : MEDALS.length)

// A ghost: the times one run reached each 50 m mark, from 0 m. It is kept as numbers only, so a
// stored ghost stays far under #193's 200 KB bound (the longest course's is under 1 KB).
export const GHOST_FORMAT = 'glacier-rush-ghost'
export const GHOST_KEY = 'rush.ghost.'

export const parGhost = (par) => ({ source: 'par', times: [...par.field] })

// The par of the rules a run races, for a Time Challenge and the line-up card: the solo rules' for a run
// alone, version 1b with the graded range (ADR 0050, #328) or 1 with the old one (#260), and a heat's own,
// 3 or 2, for a field.
export const challengePar = (lines, rules = '1') => parFor(lines, rules)

// A rider's run as a ghost, from its heat splits; null if it reached no mark.
export function splitsGhost(rider) {
  const times = [0, ...rider.splits.map((s) => Math.round(s.t * 100) / 100)]
  return times.length > 1 ? { source: 'best', times } : null
}

// Seconds the rider is behind the ghost (negative when ahead) at the last mark both passed, or
// null before the first.
export function ghostGap(ghost, rider) {
  const k = Math.min(rider.splits.length, ghost.times.length - 1)
  return k < 1 ? null : rider.splits[k - 1].t - ghost.times[k]
}

// The time a run reached the last par mark, which a medal is judged on, or null.
export const parMarkTime = (par, rider) => rider.splits[par.field.length - 2]?.t ?? null

const isTimes = (v) =>
  Array.isArray(v) &&
  v.length > 1 &&
  v.length < 4000 &&
  v.every((t, i) => Number.isFinite(t) && t >= (v[i - 1] ?? 0))

// Version 2 adds the rules version the ghost was set under (#259); a version 1 ghost was set
// under rules 1. A rules 1 ghost keeps the course's key and the version 1 document, which an older
// build reads: one that refused it would race par and then overwrite it with a slower run.
export const GHOST_VERSION = 2
const ghostKey = (courseId, rules) => GHOST_KEY + courseId + (rules === '1' ? '' : '.rules' + rules)

// The player's best ghost for a course under a rules version, or null when there is none or it
// cannot be read.
export function readGhost(storage, courseId, rules = '1') {
  try {
    const doc = JSON.parse(storage?.getItem(ghostKey(courseId, rules)))
    const set = doc?.version === 1 ? '1' : doc?.version === GHOST_VERSION ? doc.rules : null
    return doc?.format === GHOST_FORMAT && set === rules && doc.course === courseId && isTimes(doc.times)
      ? { source: 'best', times: doc.times }
      : null
  } catch {
    return null
  }
}

// Keeps `ghost` as the course's best under `rules` when it reached as many marks and was faster at
// the last one. Returns true when it was saved. Storage failure keeps the old ghost.
export function saveGhost(storage, courseId, ghost, rules = '1') {
  if (!ghost || !isTimes(ghost.times)) return false
  const old = readGhost(storage, courseId, rules)
  if (old && (old.times.length > ghost.times.length || old.times.at(-1) <= ghost.times.at(-1))) return false
  try {
    storage.setItem(
      ghostKey(courseId, rules),
      JSON.stringify(
        rules === '1'
          ? { format: GHOST_FORMAT, version: 1, course: courseId, times: ghost.times }
          : { format: GHOST_FORMAT, version: GHOST_VERSION, course: courseId, rules, times: ghost.times },
      ),
    )
    return true
  } catch {
    return false
  }
}

// A Time Challenge in progress (#193): the ghost it races, its HUD readout and, once the run is
// over, its result, worked out once. A finished run faster at the last mark becomes the ghost.
export class TimeChallenge {
  // rules: the run's rules version, whose ghost it races and saves (#259).
  constructor(par, storage, courseId, rules = '1') {
    this.par = par
    this.storage = storage
    this.course = courseId
    this.rules = rules
    this.ghost = readGhost(storage, courseId, rules) ?? parGhost(par)
    this.result = null
  }
  get label() {
    return this.ghost.source === 'best' ? 'Best' : 'Par'
  }
  // The gap to the ghost as the HUD shows it: + behind, − ahead, '' before the first mark.
  gapText(rider) {
    const gap = ghostGap(this.ghost, rider)
    if (gap == null) return ''
    const text = Math.abs(gap).toFixed(1)
    return (text === '0.0' ? '' : gap > 0 ? '+' : '−') + text + ' s'
  }
  finish(rider) {
    if (this.result) return this.result
    const mark = parMarkTime(this.par, rider)
    this.result = {
      medal: mark == null ? null : parMedal(this.par, mark),
      mark,
      par: this.par.field.at(-1),
      best: rider.finishedAt != null && saveGhost(this.storage, this.course, splitsGhost(rider), this.rules),
    }
    return this.result
  }
}

const MEDAL_NAMES = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' }
// A Time Challenge result as the results panel shows it. time formats a race time.
export function challengeHtml(result, time) {
  const medal = result.medal ? MEDAL_NAMES[result.medal] + ' against par' : 'Outside par'
  return (
    '<div class="outcome">Time Challenge · ' +
    (result.mark == null
      ? 'Did not finish'
      : time(result.mark) + ' · par ' + time(result.par) + ' · ' + medal) +
    (result.best ? ' · New best ghost' : '') +
    '</div>'
  )
}

// How many rivals a run races (#193, ADR 0063): a circuit heat its line-up, a Time Challenge and the
// tour none, a Quick Run ?rivals=N, else a field of the Field size setting (size riders). alone: the
// player rides a Race alone. The other formats need a field, so it never empties theirs.
export function rivalsFor({ format, lineup = null, tour = false, rivals = null, alone = false, size }) {
  if (tour || formatOf(format).solo) return 0
  if (lineup) return lineup.rivals.length
  if (alone && format === 'race') return 0
  return rivals || size - 1
}

// The record a run's best score is kept under (course-identity.js personalBest, #259): a rules 1
// Race keeps the course's own, with ADR 0015's legacy run-number key, and each other format and
// rules version a record of its own, `<id>[.<format>][.rules<n>]`. So a Show Off without holds
// sets no Race best, and a heat against rivals, which races rules 3 (2 under ?range=1), none for a
// run alone. A run alone under the graded range races version 1b and keeps `<id>.rules1b`, so
// bests set under the old range stay under version 1 and never mix with graded ones. Under
// the graded range an assisted run, whose sight the game zeroed where the player would click it
// (#315) or raced with Range help Steadier (#320), keeps a best of its own,
// `<id>[.<format>].rules<n>.zeroed`: one assisted mark, whatever the help.
export function recordKey({ course, format = 'race', rules = '1', assisted = false }) {
  if (format === 'race' && rules === '1') return course
  const id =
    course.id +
    (format === 'race' ? '' : '.' + format) +
    (rules === '1' ? '' : '.rules' + rules) +
    (assisted && rulesetOf(rules).range === 2 ? '.zeroed' : '')
  return { id, run: NaN }
}

// Every record a course can hold, one per format and rules version, rules 1 Race first, then the
// assisted records of the graded range's rules.
export const recordKeys = (course) => [
  ...RULES.flatMap((rules) => FORMATS.map((f) => recordKey({ course, format: f.id, rules }))),
  ...RULES.filter((rules) => rulesetOf(rules).range === 2).flatMap((rules) =>
    FORMATS.map((f) => recordKey({ course, format: f.id, rules, assisted: true })),
  ),
]

// What the HUD and results call a best: plain under the solo rules, 1 or 1b (rules 1 with the
// graded range), and "vs rivals" for a heat's rules.
export const bestLabel = (rules = '1') => (rules === '1' || rules === '1b' ? 'Best' : 'Best vs rivals')
