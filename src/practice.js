// The practice range (#325): the graded range with no ski leg. It shoots a chosen grade's range,
// prone or standing, at a chosen arrival pulse and forecast, in unlimited sets of five targets,
// and keeps a hit rate and the average group size. It uses Race and src/marksmanship.js
// unchanged, with the rider stood at the range's stop: a set is one bout of the grade's range,
// and when it ends the next starts at once. It holds no misses and writes no bests, tour progress
// or circuit results. No three, DOM or audio.
import { COURSE_GRADES, STAGES } from './range-grades.js'
import { TARGETS, rangeRandom } from './marksmanship.js'
import { UNIT } from './range-bank.js'
import { Race } from './race.js'

// The arrival pulses to choose from, in bpm: rested, a race pace and flat out (#311's 110 to 180).
export const PULSES = Object.freeze({ rested: 110, race: 150, flat: 180 })
export const PULSE_NAMES = Object.freeze({ rested: 'Rested', race: 'Race', flat: 'Flat out' })

// The course id whose range has a grade: the first in the table, where a later course shares it.
export function courseOfGrade(grade) {
  const id = Object.keys(COURSE_GRADES).find((k) => COURSE_GRADES[k] === grade)
  if (!id) throw new Error(`no course has range grade ${grade}`)
  return id
}

// The grades the player may practise: every grade up to the highest of a course with a record
// (bests: record ids from Profile.records(), each starting with its course id), plus the next.
export function openGrades(bests = {}) {
  let reached = 0
  for (const key of Object.keys(bests)) {
    const id = Object.keys(COURSE_GRADES).find((c) => key === c || key.startsWith(c + '.'))
    if (id) reached = Math.max(reached, COURSE_GRADES[id])
  }
  return Array.from({ length: Math.min(13, reached + 1) }, (_, i) => i + 1)
}

// A group's size in target units: the widest spread of its shots about their targets' centres,
// each shot taken from the centre of the target it hit, or the nearest for a miss.
export function groupSize(points) {
  const offsets = points.map((p) => {
    let best = TARGETS[0]
    for (const t of TARGETS) if (Math.abs(p.x - t.x) < Math.abs(p.x - best.x)) best = t
    return { x: p.x - best.x, y: p.y - best.y }
  })
  let size = 0
  for (let i = 0; i < offsets.length; i++)
    for (let j = i + 1; j < offsets.length; j++)
      size = Math.max(size, Math.hypot(offsets[i].x - offsets[j].x, offsets[i].y - offsets[j].y))
  return size
}
// A group in millimetres on the plate as it is drawn at 50 m (UNIT, #318).
export const groupMm = (units) => Math.round(units * UNIT * 1000)

// The practice stats: sets shot, shots and hits, and the groups of the sets with two shots or
// more, for the readout.
export function practiceStats(sets) {
  const shots = sets.reduce((n, s) => n + s.shots.length, 0)
  const hits = sets.reduce((n, s) => n + s.hits, 0)
  const groups = sets.filter((s) => s.shots.length > 1).map((s) => groupSize(s.shots))
  return {
    sets: sets.length,
    shots,
    hits,
    rate: shots ? hits / shots : 0,
    group: groups.length ? groups.reduce((a, g) => a + g, 0) / groups.length : 0,
  }
}

// A practice Race on the course of a grade: rules 1b, no held misses, and the rider at the stop
// of range `stage` (0 prone, 1 standing), already shooting. setup: { course, stage, pulse,
// weather, autoZero, steadier }.
export function practiceRace(setup, notify = () => {}, random = Math.random) {
  const { course, stage = 0, weather = 0, autoZero = false, steadier = false } = setup
  const race = new Race(course, notify, random, {
    rules: '1b',
    penalties: false,
    weather,
    autoZero,
    steadier,
  })
  race.practice = true
  race.count = 0
  race.phase = 'ski'
  race.d = course.ranges[stage]
  startSet(race, setup)
  return race
}

// A new range seed from the last (#325), so each set draws its own hold, breath and pulled shots
// while one first seed still gives the same sets. The ranges themselves draw from streams 0 and 1.
const nextSeed = (seed) => Math.floor(rangeRandom(seed, 2)() * 4294967296)

// Starts a set at the race's range, at the chosen pulse.
function startSet(race, { stage = 0, pulse = 'race' }) {
  race.next = stage
  race.d = race.course.ranges[stage]
  race.enterRange()
  race.bpm = PULSES[pulse] ?? PULSES.race
  race.rangeLog.at(-1).bpm = Math.round(race.bpm)
}

// The run main.js drives, shaped like soloRun's: each step the race shoots, and when a set ends
// its shots are kept and the next set starts at once. sets: the sets shot, newest last, each
// { hits, shots: [{ x, y, i }] } in target units; last: the set just finished, for the readout.
export function practiceRun(race, setup) {
  const run = {
    race,
    heat: null,
    rivals: [],
    practice: setup,
    sets: [],
    current: { hits: 0, shots: [] },
    last: null,
    fired: race.fired,
    update(dt, keys, steer, aim) {
      race.update(dt, keys, steer, aim)
      run.note()
      if (race.phase === 'leaving' || race.phase === 'ski') {
        run.sets.push(run.current)
        run.last = run.current
        run.current = { hits: 0, shots: [] }
        race.rangeSeed = nextSeed(race.rangeSeed)
        startSet(race, setup)
      }
    },
    // Keeps each shot fired since the last look, from the race's own record of where it landed
    // and whether it hit a standing target.
    hitsSeen: race.hits,
    note() {
      if (race.fired === run.fired) return
      run.fired = race.fired
      const hit = race.hits > run.hitsSeen
      run.hitsSeen = race.hits
      if (hit) run.current.hits++
      if (race.lastShot)
        run.current.shots.push({ x: race.lastShot.x, y: race.lastShot.y, i: race.lastShot.i })
    },
    get stats() {
      return practiceStats([...run.sets, ...(run.current.shots.length ? [run.current] : [])])
    },
    line: () => practiceLine(run),
    finish: () => true,
    settled: true,
    place: () => null,
    results: () => [],
  }
  return run
}

// The readout under the range panel: the set, the hit rate and the average group.
export function practiceLine(run) {
  const s = run.stats
  const stage = STAGES[run.practice.stage ?? 0]
  return (
    'Practice · ' +
    stage[0].toUpperCase() +
    stage.slice(1) +
    ' · set ' +
    (run.sets.length + 1) +
    (s.shots ? ' · ' + s.hits + '/' + s.shots + ' hits (' + Math.round(100 * s.rate) + '%)' : '') +
    (s.group ? ' · group ' + groupMm(s.group) + ' mm' : '')
  )
}
