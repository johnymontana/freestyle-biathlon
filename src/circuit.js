import { randomFrom } from './botany.js'
import { lines } from './geo.js'
import { cast } from './rivals/personas.js'
import { DIFFICULTIES as PACING, difficultyCast, fromSetting } from './rivals/director.js'
import { formatOf, formatsFor, heatOptions, isFormat } from './formats.js'

// Circuit mode (#192): a ladder of events across the 14 courses, kept in the player profile
// (ADR 0034). No DOM, three or audio. Every record is keyed by the permanent course `id` and
// rider `id` (ADR 0015), never by list order or run number.
//
// An event is three heats on one course: a quarter-final, a semi-final and a final. The top half
// of each heat goes through, and the final's podium takes the medals. A heat the player does not
// get through can be raced again at once, as often as the player likes: a retry costs nothing.
// The heats themselves are Quick Run heats (src/rivals/field.js) with a picked field.

// Bumped when the stored event changes shape; an event of any other version is dropped.
export const CIRCUIT_VERSION = 1

export const STAGES = Object.freeze([
  { id: 'quarter', name: 'Quarter-final' },
  { id: 'semi', name: 'Semi-final' },
  { id: 'final', name: 'Final' },
])

export const MEDALS = Object.freeze(['gold', 'silver', 'bronze'])

// The four tiers, easiest first. Each tier id is permanent, and each course sits in one tier.
// The order follows each course's level in src/geo.js and src/descents.js: the open groomed runs,
// then the steep ones, the expert runs with the gentlest off-piste descents, and last the
// steepest off-piste descents.
export const TIERS = Object.freeze(
  [
    { id: 'foothills', name: 'Foothills', courses: ['logan-pass', 'bowman-lake', 'hidden-lake'] },
    {
      id: 'valleys',
      name: 'Valleys',
      courses: ['two-medicine', 'lake-mcdonald', 'piegan-shoulder', 'iceberg-lake'],
    },
    { id: 'ridges', name: 'Ridges', courses: ['reynolds-creek', 'many-glacier', 'numa-woods'] },
    {
      id: 'summits',
      name: 'Summits',
      courses: ['josephine-bowl', 'garden-wall', 'mount-brown', 'rising-wolf'],
    },
  ].map((t) => Object.freeze({ ...t, courses: Object.freeze(t.courses) })),
)

// The difficulty an event is raced at, and for each of its stages the #153 band
// (src/rivals/director.js) its field is drawn from and races under: [band, offset]. A field is
// drawn from the cast riders in that band's skill range, around its lower edge plus offset, and
// the heat runs #153's heat director with that band's mistake rates. #153's bands are Quick Run's
// and stay as they are; the circuit only chooses which band each stage uses, so the average
// player medals within #192's band of 1 to 3 attempts. No rider's speed is ever scaled (roadmap
// ground rule 14). Start values, tuned with pnpm circuit:sim.
export const LADDER = Object.freeze({
  easy: Object.freeze([
    ['easy', 0],
    ['easy', 0],
    ['easy', 0],
  ]),
  normal: Object.freeze([
    ['easy', 0],
    ['easy', 0],
    ['easy', 0.05],
  ]),
  hard: Object.freeze([
    ['normal', 0],
    ['normal', 0.05],
    ['normal', 0.1],
  ]),
})
// Every stage of an event at one difficulty uses one band, so a rider kept from the last heat is
// always inside the next heat's range and races at that band's mistake rates.

// The band a stage of an event at `difficulty` races: { pace, skill, range }, where pace names
// #153's difficulty for startHeat, skill is the target and range the band's skill range.
export function stageBand(difficulty, stage) {
  const ladder = LADDER[difficulty] ?? LADDER.normal
  const [pace, offset] = ladder[Math.min(Math.max(Number(stage) || 0, 0), ladder.length - 1)]
  const range = PACING[pace].skill
  return { pace, skill: range[0] + offset, range }
}

// How fast a rider's chance falls with each rider nearer the target skill, and the weight left to
// a rider already knocked out of the event. Start values, tuned with pnpm circuit:sim.
const DECAY = 0.35
const AVOID = 0.8

// The game settings' difficulty (#189) as a circuit difficulty.
export const difficultyOf = (setting) => fromSetting[setting] ?? (setting in LADDER ? setting : 'normal')

// A circuit pursuit starts on half the gaps of ADR 0036's, so a rider who qualified fast keeps
// some of the lead, and its first heat starts the player first (PURSUIT_HANDICAP). With full
// gaps the start undid the field picking: 200 simulated circuits at Normal took a median of 5
// attempts to medal in a pursuit, against 2 in a race (#193). Start values, tuned with
// pnpm circuit:sim.
export const PURSUIT_GAPS = 0.5

// A circuit pursuit's first heat, where the player has no time yet, expects the player this much
// below the skill range of the stage's band, so they start ahead of every rival in it. Every
// rival's delay grows by the same amount, so on the long pursuit courses most of the band reaches
// pursuitCap (15 s after PURSUIT_GAPS) and leaves together. Later heats start on the times the
// player raced; a player with no time from the last heat starts first again. 200 simulated circuits at Normal took a median of 5.5 attempts to medal in a
// pursuit with the player expected at the band's lower edge, and 2.5 with this (#193). Start
// value, tuned with pnpm circuit:sim.
export const PURSUIT_HANDICAP = 0.2

// The Heat options for a circuit line-up's heat, given its course's baked lines (#41, #193) and
// the heat's rules, whose par a pursuit plans on (#260).
export function eventHeat(lineup, lines, rules) {
  return heatOptions(lineup.format, {
    lines,
    rules,
    previous: lineup.times,
    playerSkill: stageBand(lineup.difficulty, lineup.stage).range[0] - PURSUIT_HANDICAP,
    gaps: PURSUIT_GAPS,
  })
}

// Riders a field holds, the player included: the settings' field size, or six on desktop and
// tablet and four on phones (roadmap decision 4).
export function fieldSize(setting, phone) {
  const n = Number.parseInt(setting, 10)
  return Number.isFinite(n) && n >= 2 ? Math.min(8, n) : phone ? 4 : 6
}

// How many riders of a heat of n go through: the top half, rounded up.
export const advancing = (n) => Math.ceil(n / 2)

// The medal for a place in a final, or null.
export const medalFor = (place) => MEDALS[place - 1] ?? null

// The better of two medals, either of which may be null.
export function better(a, b) {
  const rank = (m) => (MEDALS.includes(m) ? MEDALS.indexOf(m) : MEDALS.length)
  return rank(b) < rank(a) ? b : (a ?? null)
}

export const tierOf = (courseId) => TIERS.findIndex((t) => t.courses.includes(courseId))

// Medals needed in a tier to open the next: most of its events.
export const toOpen = (tier) => Math.floor(tier.courses.length / 2) + 1

// Whether tier i is open, from the medals held, keyed by course id. The first is always open.
export function tierOpen(i, medals = {}) {
  if (i <= 0) return true
  const below = TIERS[i - 1]
  return !!below && below.courses.filter((id) => MEDALS.includes(medals[id])).length >= toOpen(below)
}

// The crew a rider counts toward for the crew spread. Until the cast bible (#163) gives every
// rider a crew, a rider without one is a crew of its own.
const crewOf = (p) => p.crew ?? 'solo:' + p.id

// Picks the rivals for one heat by rule, in JavaScript: `keep` (rider ids already through from
// the last heat) stay, and the rest are drawn from `pool` around the skill the difficulty and
// stage ask for, with no more than `spread` riders from one crew. Riders in `avoid` (riders
// knocked out earlier in the event) are less likely to come back. The same seed
// always gives the same field.
//
// The skill range comes from #153's difficulties, and the heat itself races under its director
// (startHeat's difficulty). When the cast (#163) gives riders crews, the spread starts to bite.
// With the career store on, #72 picks the field by query instead and calls nothing here.
export function pickField({
  pool = cast,
  rivals,
  difficulty = 'normal',
  spread = Infinity,
  seed = 1,
  stage = 0,
  keep = [],
  avoid = [],
}) {
  const band = stageBand(difficulty, stage)
  const target = band.skill
  // The stage's riders as #153 races them: the band's riders, each with its mistake rate scaled
  // (difficultyCast). startHeat races a given cast as it is (#245), so the circuit scales it here.
  const raced = difficultyCast(band.pace, pool)
  const byId = new Map(raced.map((p) => [p.id, p]))
  // Only riders in the stage's band race it: a kept rider outside it is replaced.
  const field = keep.map((id) => byId.get(id)).filter(Boolean)
  const crews = new Map()
  const count = (p) => crews.set(crewOf(p), (crews.get(crewOf(p)) ?? 0) + 1)
  field.forEach(count)
  const random = randomFrom((Math.imul(seed >>> 0, 2246822519) ^ Math.imul(stage + 1, 3266489917)) >>> 0)
  const out = new Set(avoid)
  // A band with fewer riders than the field wants gives a smaller field, never riders outside it.
  let left = raced.filter((p) => !field.includes(p))
  while (field.length < rivals && left.length) {
    const room = left.filter((p) => (crews.get(crewOf(p)) ?? 0) < spread)
    const from = room.length ? room : left
    // The rider nearest the target skill is likeliest, the next nearest DECAY times as likely,
    // and so on, and a rider already knocked out of this event is less likely still. Ranks, not
    // distances, so a cast bunched at one end still gives a field near the target. Nobody is
    // ever ruled out.
    const near = from.toSorted((a, b) => Math.abs(a.skill - target) - Math.abs(b.skill - target))
    const weights = from.map((p) => DECAY ** near.indexOf(p) * (out.has(p.id) ? AVOID : 1))
    let r = random() * weights.reduce((a, b) => a + b, 0)
    let i = 0
    while (i < from.length - 1 && (r -= weights[i]) > 0) i++
    const p = from[i]
    field.push(p)
    count(p)
    left = left.filter((q) => q !== p)
  }
  return field.slice(0, rivals)
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const uint = (v) => Number.isSafeInteger(v) && v >= 0 && v < 2 ** 32

// The stored event, or null when it is missing or not one this build can race.
export function readEvent(doc, { courses = lines, pool = cast } = {}) {
  if (!isObject(doc) || doc.version !== CIRCUIT_VERSION || !isObject(doc.event)) return null
  const e = doc.event
  const riders = new Set(pool.map((p) => p.id))
  const ids = (v) => Array.isArray(v) && v.every((id) => riders.has(id)) && new Set(v).size === v.length
  if (!courses.some((c) => c.id === e.course) || tierOf(e.course) < 0) return null
  // Events stored before #193 carry no format and were Races.
  const format = e.format ?? 'race'
  if (!isFormat(format) || formatOf(format).solo) return null
  if (!Number.isInteger(e.stage) || e.stage < 0 || e.stage >= STAGES.length) return null
  if (!(e.difficulty in LADDER) || !uint(e.seed) || !ids(e.field) || !e.field.length) return null
  if (!Number.isInteger(e.size) || e.size !== e.field.length + 1) return null
  if (!ids(e.out ?? []) || !Number.isSafeInteger(e.attempts) || e.attempts < 1) return null
  const last = isObject(e.last) ? e.last : null
  const spread = Number.isInteger(e.spread) && e.spread > 0 ? e.spread : Infinity
  // An event stored before each stage raced one #153 band can hold riders outside its stage's
  // band, who would not belong to its field or its mistake rates. They are replaced, the same way
  // on every load.
  const field = pickField({
    pool,
    rivals: e.field.length,
    difficulty: e.difficulty,
    spread,
    seed: e.seed,
    stage: e.stage,
    keep: e.field,
    avoid: e.out ?? [],
  }).map((p) => p.id)
  return {
    course: e.course,
    format,
    stage: e.stage,
    difficulty: e.difficulty,
    seed: e.seed,
    size: field.length + 1,
    spread,
    field,
    out: [...(e.out ?? [])],
    attempts: e.attempts,
    times: readTimes(e.times, riders),
    advanced: Array.isArray(e.advanced)
      ? e.advanced.filter((id) => id === 'player' || field.includes(id))
      : null,
    last: last && readLast(last, riders),
  }
}

// The qualifying heat's times by rider id, the player as 'player', or null.
function readTimes(times, riders) {
  if (!isObject(times)) return null
  const out = {}
  for (const [id, t] of Object.entries(times))
    if ((id === 'player' || riders.has(id)) && Number.isFinite(t) && t > 0) out[id] = t
  return out
}

function readLast(last, riders) {
  if (!Number.isInteger(last.stage) || last.stage < 0 || last.stage >= STAGES.length) return null
  if (!Array.isArray(last.places)) return null
  const places = last.places.filter((id) => id === 'player' || riders.has(id))
  return { stage: last.stage, places, through: !!last.through }
}

function seedSource() {
  const crypto = globalThis.crypto
  return () => crypto.getRandomValues(new Uint32Array(1))[0]
}

// The circuit as the player sees it, stored in profile.data.circuit and profile.data.medals.
// Only the circuit writes them: Quick Run, the Tour and replay read nothing here and change
// nothing, so they leave an event in progress as it was. Every change is saved at once, so a
// reload in the middle of an event resumes it at the heat the player has reached.
export class Circuit {
  // profile: a Profile from src/profile.js. newSeed: a heat seed source, injected in tests.
  constructor(profile, { courses = lines, pool = cast, newSeed = seedSource() } = {}) {
    this.profile = profile
    this.courses = courses
    this.pool = pool
    this.newSeed = newSeed
    this.event = readEvent(profile.data.circuit, { courses, pool })
  }

  get medals() {
    return this.profile.data.medals
  }

  // Every tier with whether it is open and the medal held for each of its courses.
  tiers() {
    return TIERS.map((tier, i) => ({
      ...tier,
      open: tierOpen(i, this.medals),
      needs: i ? toOpen(TIERS[i - 1]) : 0,
      events: tier.courses.map((id) => ({ id, medal: this.medals[id] ?? null })),
    }))
  }

  isOpen(courseId) {
    const i = tierOf(courseId)
    return i >= 0 && tierOpen(i, this.medals)
  }

  // Starts an event on a course at its quarter-final, replacing any event in progress.
  // size: riders in each heat, the player included. spread: see pickField.
  // format: one of the course's formats (src/formats.js) for a field, by default its first.
  begin(
    courseId,
    { difficulty = 'normal', size = 6, spread = Infinity, format = formatsFor(courseId)[0] } = {},
  ) {
    if (!isFormat(format) || formatOf(format).solo) throw new Error(`${format} is not a circuit format`)
    if (!this.isOpen(courseId)) throw new Error(`course ${courseId} is not open in the circuit`)
    const seed = this.newSeed() >>> 0
    const rivals = Math.max(1, Math.min(size, this.pool.length + 1) - 1)
    const field = pickField({ pool: this.pool, rivals, difficulty, spread, seed, stage: 0 })
    this.event = {
      course: courseId,
      format,
      stage: 0,
      difficulty: difficultyOf(difficulty),
      seed,
      size: field.length + 1,
      spread: Number.isInteger(spread) && spread > 0 ? spread : Infinity,
      field: field.map((p) => p.id),
      out: [],
      attempts: 1,
      times: null,
      advanced: null,
      last: null,
    }
    this.#save()
    return this.event
  }

  // The next heat's line-up, or null with no event in progress. Race 6's line-up card (#185)
  // reads this: the course id, the stage, the heat seed and the rivals in their persona form.
  // `through` lists the rider ids who came through from the last heat; the rest are new.
  lineup(event = this.event) {
    if (!event) return null
    // The rivals as this stage races them, mistake rates scaled for its band (pickField).
    const raced = difficultyCast(stageBand(event.difficulty, event.stage).pace, this.pool)
    const byId = new Map(raced.map((p) => [p.id, p]))
    const through = event.advanced ?? []
    return {
      course: event.course,
      format: event.format,
      difficulty: event.difficulty,
      // The #153 difficulty this stage races under (stageBand), for startHeat.
      pace: stageBand(event.difficulty, event.stage).pace,
      // For a pursuit, the times of the heat the player qualified from: riders start on its gaps,
      // and anyone new on par (#193).
      times: event.format === 'pursuit' && event.stage > 0 ? event.times : null,
      stage: event.stage,
      stageName: STAGES[event.stage].name,
      final: event.stage === STAGES.length - 1,
      seed: event.seed,
      attempts: event.attempts,
      // True when this heat is a retry of one the player did not get through.
      retry: !!event.last && !event.last.through,
      rivals: event.field.map((id) => byId.get(id)).filter(Boolean),
      through: event.field.filter((id) => through.includes(id)),
    }
  }

  // Who went through from the last heat the player got through, in finishing order, the player
  // as 'player'; null before the first heat of an event is won through. A retry keeps it. Race
  // 6's finish flow (#186) reads this.
  advanced() {
    return this.event?.advanced ?? null
  }

  // Records a finished heat from heatRun().results(): rows in finishing order with id, place and
  // player. Returns what happened: { stage, place, through, medal, done }. A player who does not
  // go through stays at the same heat, against the same riders on a new seed, for a free retry.
  record(rows) {
    const event = this.event
    if (!event) throw new Error('no circuit event in progress')
    const places = rows.toSorted((a, b) => a.place - b.place).map((r) => (r.player ? 'player' : r.id))
    const place = places.indexOf('player') + 1
    if (!place) throw new Error('the heat has no player')
    const stage = event.stage
    const final = stage === STAGES.length - 1
    const medal = final ? medalFor(place) : null
    const through = final ? !!medal : place <= advancing(places.length)
    const outcome = { course: event.course, stage, place, of: places.length, through, medal, done: false }
    event.last = { stage, places, through }
    if (!through) {
      event.attempts++
      event.seed = this.newSeed() >>> 0
    } else if (final) {
      this.medals[event.course] = better(this.medals[event.course] ?? null, medal)
      outcome.done = true
      outcome.attempts = event.attempts
      this.event = null
    } else {
      event.advanced = places.slice(0, advancing(places.length))
      event.times = Object.fromEntries(
        rows
          .filter((r) => Number.isFinite(r.time))
          .map((r) => [r.player ? 'player' : r.id, Math.round(r.time * 100) / 100]),
      )
      const keep = event.advanced.filter((id) => id !== 'player')
      event.out = [
        ...new Set([...event.out, ...places.filter((id) => id !== 'player' && !keep.includes(id))]),
      ]
      event.stage++
      event.seed = this.newSeed() >>> 0
      event.field = pickField({
        pool: this.pool,
        rivals: event.size - 1,
        difficulty: event.difficulty,
        spread: event.spread ?? Infinity,
        seed: event.seed,
        stage: event.stage,
        keep,
        avoid: event.out,
      }).map((p) => p.id)
    }
    this.#save()
    return outcome
  }

  // Drops the event in progress. Medals already won stay.
  abandon() {
    this.event = null
    this.#save()
  }

  // Plays one whole event headlessly for tooling and tests: race(lineup, event) runs a heat and
  // returns its results rows. Returns the event's outcome, with the attempts it took, or null if
  // it was still unmedalled after `limit` attempts.
  play(courseId, race, { limit = 50, ...options } = {}) {
    this.begin(courseId, options)
    for (;;) {
      const outcome = this.record(race(this.lineup(), this.event))
      if (outcome.done) return outcome
      if (this.event.attempts > limit) {
        this.abandon()
        return null
      }
    }
  }

  #save() {
    const { spread, ...event } = this.event ?? {}
    this.profile.data.circuit = {
      version: CIRCUIT_VERSION,
      // Infinity does not survive JSON; a finite crew spread is kept.
      event: this.event ? { ...event, ...(Number.isFinite(spread) && { spread }) } : null,
    }
    this.profile.save()
  }
}
