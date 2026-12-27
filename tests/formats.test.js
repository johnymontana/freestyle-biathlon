import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Heat, pursuitCap } from '../src/heat.js'
import { INDIVIDUAL_PENALTY, RULES, exitHold, rulesetOf } from '../src/race.js'
import { lines, makeCourse } from '../src/geo.js'
import {
  COURSE_FORMATS,
  FORMATS,
  GHOST_KEY,
  formatFromSearch,
  formatOf,
  formatsFor,
  ghostGap,
  heatOptions,
  parGhost,
  parMarkTime,
  parMedal,
  readGhost,
  recordKey,
  recordKeys,
  bestLabel,
  GHOST_VERSION,
  rivalsFor,
  saveGhost,
  splitsGhost,
  TimeChallenge,
  challengeHtml,
  challengePar,
} from '../src/formats.js'
import { PURSUIT_GAPS, PURSUIT_HANDICAP, eventHeat, fieldSize, stageBand } from '../src/circuit.js'
import { results } from '../src/rivals/standings.js'
import { gameDefaults } from '../src/controls.js'
import { entriesFromPersonas } from '../scripts/relate/heat-runner.mjs'
import { grid } from './grid.js'

const course = makeCourse(grid, 'logan-pass')
const loganLines = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))
const par = loganLines.par
const persona = (skill) => ({ skill, risk: 0.5, aggression: 0.5, accuracy: 0.8, flair: 0.5 })

// A heat of three riders in a format, each set to an end state: [finish time or null, distance,
// score], times from each rider's own start. Returns the finishing order by rider id.
function order(format, states, skills = states.map(() => 0.7)) {
  const options = heatOptions(format, { par })
  const entries = entriesFromPersonas(skills.map(persona))
  const start = typeof options.start === 'function' ? options.start(entries) : options.start
  const heat = new Heat(course, entries, { seed: 1, ...options, start })
  heat.riders.forEach((r, i) => {
    const [t, d, score] = states[i]
    r.finishedAt = t === null ? null : t + r.start
    r.race.d = d
    r.reachedAt = t === null ? 0 : t + r.start
    r.race.score = score
  })
  return { heat, ids: heat.standings().map((r) => r.id) }
}

test('every course lists all five formats, its circuit format first, by course id', () => {
  assert.deepEqual(Object.keys(COURSE_FORMATS).sort(), lines.map((l) => l.id).sort())
  for (const l of lines) {
    const list = formatsFor(l.id)
    assert.deepEqual([...list].sort(), FORMATS.map((f) => f.id).sort(), l.id)
    assert.ok(!formatOf(list[0]).solo, `${l.id} opens the circuit with a field`)
  }
  assert.deepEqual(formatsFor(String(lines[0].run)), ['race'], 'a run number is not a course id')
  for (const f of ['showoff', 'pursuit', 'sprint'])
    assert.ok(
      lines.some((l) => formatsFor(l.id)[0] === f),
      `the circuit has a ${f}`,
    )
})

test('the Quick Run setting offers every format, and ?format= picks one', () => {
  assert.equal(gameDefaults.format, 'race')
  assert.equal(formatFromSearch('?run=1&format=sprint'), 'sprint')
  assert.equal(formatFromSearch('?format=relay'), null)
  assert.equal(formatOf('relay').id, 'race')
})

test('Race: first across the line wins, and a miss is held', () => {
  const { ids, heat } = order('race', [
    [92, course.length, 9000],
    [88, course.length, 100],
    [null, 900, 50000],
  ])
  assert.deepEqual(ids, ['r2', 'r1', 'r3'])
  assert.equal(heat.start.type, 'mass')
  assert.ok(heat.riders[0].race.missPenalty > 0)
})

test('Show Off: the highest score among finishers wins, with no miss hold', () => {
  const { ids, heat } = order('showoff', [
    [92, course.length, 9000],
    [88, course.length, 100],
    [null, 900, 50000],
  ])
  assert.deepEqual(ids, ['r1', 'r2', 'r3'])
  assert.equal(heat.riders[0].race.missPenalty, 0)
  const rows = results(heat)
  assert.deepEqual(
    rows.map((r) => r.points),
    [0, 8900, null],
  )
})

test('Pursuit: riders start on the gaps, and the first across the line wins', () => {
  // The strongest rider starts last and has the fastest own time, but not by enough.
  const { ids, heat } = order(
    'pursuit',
    [
      [90, course.length, 0],
      [92, course.length, 0],
      [91, course.length, 0],
    ],
    [0.9, 0.6, 0.3],
  )
  const [r1, r2, r3] = heat.riders.map((r) => r.start)
  assert.equal(heat.start.type, 'pursuit')
  assert.equal(r3, 0, 'the slowest rider starts first')
  assert.ok(r1 > r2 && r2 > r3 && r1 > 1, `delays ${r1}, ${r2}, ${r3}`)
  assert.deepEqual(
    ids,
    ['r3', 'r2', 'r1'].sort((a, b) => clock(heat, a) - clock(heat, b)),
  )
  assert.equal(ids.at(-1), 'r1', 'the fastest own time loses on the line')
})
const clock = (heat, id) => heat.riders.find((r) => r.id === id).finishedAt

test('a pursuit expects the player at the given skill and scales its gaps', () => {
  const entries = [{ id: 'player' }, ...entriesFromPersonas([persona(0.9), persona(0.3)])]
  const full = heatOptions('pursuit', { par }).start(entries).delays
  const half = heatOptions('pursuit', { par, gaps: 0.5 }).start(entries).delays
  for (const id of Object.keys(full)) assert.ok(Math.abs(half[id] - full[id] / 2) < 1e-9, id)
  assert.equal(full.r2, 0, 'the slowest rider starts first')
  const slow = heatOptions('pursuit', { par, playerSkill: 0.3 }).start(entries).delays
  assert.ok(Math.abs(slow.player) < 1e-9, 'a player expected as slow as the slowest starts with them')
  // The previous heat's times win over par.
  const previous = heatOptions('pursuit', { par, previous: { player: 50, r1: 60, r2: 70 } }).start(entries)
  assert.deepEqual(previous.delays, { player: 20, r1: 10, r2: 0 })
})

test('a circuit pursuit starts on half the gaps of the heat the player came through', () => {
  assert.equal(PURSUIT_GAPS, 0.5)
  const lineup = { format: 'pursuit', difficulty: 'normal', times: { player: 50, r1: 60 } }
  const delays = eventHeat(lineup, loganLines).start([
    { id: 'player' },
    ...entriesFromPersonas([persona(0.5)]),
  ]).delays
  assert.deepEqual(delays, { player: 5, r1: 0 })
  assert.equal(eventHeat({ ...lineup, format: 'race' }, loganLines).start.type, 'mass')
})

test('a rules 2 pursuit plans on rules 2 par, and a Time Challenge races its solo rules’ par (#260, #328)', () => {
  const two = loganLines.rulesPar['2']
  assert.notDeepEqual(two, par)
  const entries = [{ id: 'player' }, ...entriesFromPersonas([persona(0.9), persona(0.3)])]
  const delays = (options) => heatOptions('pursuit', { playerSkill: 0.6, ...options }).start(entries).delays
  assert.deepEqual(delays({ lines: loganLines, rules: '2' }), delays({ par: two }))
  assert.deepEqual(delays({ lines: loganLines }), delays({ par }))
  assert.notDeepEqual(delays({ lines: loganLines, rules: '2' }), delays({ par }))
  const lineup = { format: 'pursuit', difficulty: 'normal' }
  assert.deepEqual(eventHeat(lineup, loganLines, '2').start(entries), {
    type: 'pursuit',
    delays: heatOptions('pursuit', {
      par: two,
      playerSkill: stageBand('normal', 0).range[0] - PURSUIT_HANDICAP,
      gaps: PURSUIT_GAPS,
    }).start(entries).delays,
  })
  // The options carry the rules they planned on, so startHeat races those rules; none given, none.
  assert.equal(heatOptions('pursuit', { lines: loganLines, rules: '2' }).rules, '2')
  assert.equal(eventHeat(lineup, loganLines, '2').rules, '2')
  assert.ok(!('rules' in heatOptions('pursuit', { par })))
  assert.equal(challengePar(loganLines), par)
  assert.equal(challengePar(loganLines, '1b'), loganLines.rulesPar['1b'])
  // A heat's line-up card shows its own rules' field par, which is not a run alone's (#328).
  assert.equal(challengePar(loganLines, '3'), loganLines.rulesPar['3'])
  assert.ok(challengePar(loganLines, '3').field.at(-1) > challengePar(loganLines, '1b').field.at(-1) + 5)
  assert.deepEqual(delays({ lines: loganLines, rules: '3' }), delays({ par: loganLines.rulesPar['3'] }))
})

test("a circuit pursuit's first heat starts the player ahead of every rival in the stage's band", () => {
  const linesOf = (id) => JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url)))
  // Logan Pass, and the circuit's pursuit courses, where most of the band reaches the start cap.
  for (const course of ['logan-pass', 'two-medicine', 'numa-woods', 'mount-brown'])
    for (const difficulty of ['easy', 'normal', 'hard']) {
      const [low, high] = stageBand(difficulty, 0).range
      const skills = [low, (low + high) / 2, high]
      const lineup = { format: 'pursuit', difficulty, stage: 0, times: null }
      const delays = eventHeat(lineup, linesOf(course), '2').start([
        { id: 'player' },
        ...entriesFromPersonas(skills.map(persona)),
      ]).delays
      const at = `${course} ${difficulty}`
      assert.equal(delays.player, 0, at)
      for (const id of ['r1', 'r2', 'r3']) {
        assert.ok(delays[id] > 0 && delays[id] <= pursuitCap * PURSUIT_GAPS + 1e-9, `${at} ${id}`)
      }
      assert.ok(delays.r1 <= delays.r2 && delays.r2 <= delays.r3, `${at}: a faster rider never starts sooner`)
    }
})

test('Sprint: riders start 15 s apart and the fastest own time wins', () => {
  const { ids, heat } = order('sprint', [
    [92, course.length, 100],
    [88, course.length, 100],
    [87, course.length, 500],
  ])
  assert.deepEqual(
    heat.riders.map((r) => r.start),
    [0, 15, 30],
  )
  assert.deepEqual(ids, ['r3', 'r2', 'r1'])
  const rows = results(heat)
  assert.deepEqual(
    rows.map((r) => r.behind),
    [0, 1, 5],
  )
})

test('Time Challenge: one rider against par, medals by the time at the last par mark', () => {
  const options = heatOptions('time', { par })
  assert.equal(options.start.type, 'mass')
  assert.ok(formatOf('time').solo)
  const expert = par.expert.at(-1),
    field = par.field.at(-1)
  assert.equal(parMedal(par, expert - 1), 'gold')
  assert.equal(parMedal(par, (expert + field) / 2), 'silver')
  assert.equal(parMedal(par, field), 'bronze')
  assert.equal(parMedal(par, field + 0.01), null)
  assert.equal(parMedal(par, null), null)
})

// A rider that passed a mark every 50 m at `pace` seconds a mark.
const runner = (marks, pace) => ({ splits: Array.from({ length: marks }, (_, i) => ({ t: (i + 1) * pace })) })

test('the ghost gap and the last par mark line up with the heat splits', () => {
  const ghost = parGhost(par)
  assert.equal(ghost.times[0], 0)
  assert.equal(ghostGap(ghost, runner(0, 5)), null)
  const rider = runner(4, 1000)
  assert.equal(ghostGap(ghost, rider), rider.splits[3].t - ghost.times[4])
  assert.equal(parMarkTime(par, runner(par.field.length - 1, 2)), 2 * (par.field.length - 1))
  assert.equal(parMarkTime(par, runner(3, 2)), null)
})

const memory = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }
}

test('a best ghost is kept per course id, only when faster, and stays under 200 KB', () => {
  const storage = memory()
  assert.equal(readGhost(storage, 'logan-pass'), null)
  const slow = splitsGhost(runner(40, 3))
  assert.ok(saveGhost(storage, 'logan-pass', slow))
  assert.ok(!saveGhost(storage, 'logan-pass', splitsGhost(runner(40, 4))), 'a slower run is not kept')
  assert.ok(!saveGhost(storage, 'logan-pass', splitsGhost(runner(20, 1))), 'a shorter run is not kept')
  assert.ok(saveGhost(storage, 'logan-pass', splitsGhost(runner(40, 2))))
  assert.equal(readGhost(storage, 'logan-pass').times.at(-1), 80)
  assert.equal(readGhost(storage, 'rising-wolf'), null)
  storage.setItem(GHOST_KEY + 'bowman-lake', '{"format":"glacier-rush-ghost","version":1,"times":[0,1]}')
  assert.equal(readGhost(storage, 'bowman-lake'), null, 'a ghost of another course is refused')
  storage.setItem(GHOST_KEY + 'hidden-lake', 'not json')
  assert.equal(readGhost(storage, 'hidden-lake'), null)
  assert.equal(splitsGhost({ splits: [] }), null)
  // The longest course, at a slow 20 s a mark, still stores far under #193's bound.
  const longest = Math.max(...lines.map((l) => makeCourse(grid, l.id).length))
  const big = splitsGhost(runner(Math.ceil(longest / 50), 20.123))
  saveGhost(storage, 'rising-wolf', big)
  const bytes = new TextEncoder().encode(storage.getItem(GHOST_KEY + 'rising-wolf')).length
  assert.ok(bytes < 200 * 1024, `${bytes} bytes`)
})

test('a Time Challenge races the best ghost, else par, and medals and saves once', () => {
  const storage = memory()
  const first = new TimeChallenge(par, storage, 'logan-pass')
  assert.equal(first.label, 'Par')
  const marks = par.field.length - 1
  // Level with expert par at every mark: gold, and the new best ghost.
  const rider = { finishedAt: par.expert.at(-1), splits: par.expert.slice(1).map((t) => ({ t })) }
  assert.equal(rider.splits.length, marks)
  assert.equal(first.gapText({ splits: [] }), '')
  assert.equal(first.gapText({ splits: [{ t: par.field[1] }] }), '0.0 s')
  assert.equal(first.gapText({ splits: [{ t: par.field[1] + 2 }] }), '+2.0 s')
  assert.equal(first.gapText({ splits: [{ t: par.field[1] - 2 }] }), '−2.0 s')
  const result = first.finish(rider)
  assert.deepEqual({ medal: result.medal, best: result.best }, { medal: 'gold', best: true })
  assert.equal(first.finish(rider), result, 'worked out once')
  assert.match(
    challengeHtml(result, (t) => t.toFixed(1)),
    /Gold against par · New best ghost/,
  )
  const next = new TimeChallenge(par, storage, 'logan-pass')
  assert.equal(next.label, 'Best')
  assert.equal(next.finish({ finishedAt: null, splits: [] }).medal, null)
})

test('rivals per run, and records kept apart by format', () => {
  // A Race brings the field of the setting, as every format with rivals does (ADR 0063).
  for (const { id, solo } of FORMATS) {
    for (const setting of ['2', '4', '6'])
      assert.equal(
        rivalsFor({ format: id, size: fieldSize(setting) }),
        solo ? 0 : Number(setting) - 1,
        `${id} at ${setting}`,
      )
    assert.equal(rivalsFor({ format: id, size: fieldSize('auto', false) }), solo ? 0 : 5, id)
    assert.equal(rivalsFor({ format: id, size: fieldSize('auto', true) }), solo ? 0 : 3, `${id} on a phone`)
    // The address wins over the setting, up to riding alone, which is for a Race only.
    assert.equal(rivalsFor({ format: id, rivals: 3, size: 6 }), solo ? 0 : 3)
    assert.equal(
      rivalsFor({ format: id, alone: true, size: 6 }),
      solo || id === 'race' ? 0 : 5,
      `${id} alone`,
    )
    assert.equal(rivalsFor({ format: id, rivals: 0, alone: true, size: 6 }), solo || id === 'race' ? 0 : 5)
    // The tour has none, and a circuit heat its line-up, whatever was chosen for Quick Run.
    assert.equal(rivalsFor({ format: id, tour: true, rivals: 3, size: 6 }), 0)
    if (solo) continue
    const lineup = { rivals: [1, 2, 3, 4] }
    for (const alone of [true, false])
      assert.equal(rivalsFor({ format: id, lineup, alone, rivals: 2, size: 6 }), 4)
  }
  const logan = { id: 'logan-pass', run: 1 }
  // Rules 1 keys are today's: the course itself for a Race, legacy run key included.
  assert.equal(recordKey({ course: logan }), logan)
  assert.equal(recordKey({ course: logan, format: 'race', rules: '1' }), logan)
  assert.equal(recordKey({ course: logan, format: 'showoff' }).id, 'logan-pass.showoff')
  // A heat against rivals races rules 2 and keeps a best of its own, apart from a run alone.
  assert.deepEqual(recordKey({ course: logan, rules: '2' }), { id: 'logan-pass.rules2', run: NaN })
  assert.equal(recordKey({ course: logan, format: 'sprint', rules: '2' }).id, 'logan-pass.sprint.rules2')
  // One record per format and rules version, every id distinct.
  const ids = recordKeys(logan).map((r) => r.id)
  // And under the graded range's rules, one more for runs whose sight the game zeroed (#315).
  const graded = RULES.filter((rules) => rulesetOf(rules).range === 2).length
  assert.equal(ids.length, FORMATS.length * (RULES.length + graded))
  assert.equal(recordKey({ course: logan, rules: '1b', assisted: true }).id, 'logan-pass.rules1b.zeroed')
  assert.equal(recordKey({ course: logan, rules: '2', assisted: true }).id, 'logan-pass.rules2')
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(recordKeys(logan)[0], logan)
  assert.equal(bestLabel('1'), 'Best')
  assert.equal(bestLabel('2'), 'Best vs rivals')
  // A run alone under the graded range, the default (ADR 0050), keeps a plain best of its own,
  // apart from the old range's: bests under version 1 never mix with graded ones.
  assert.equal(bestLabel('1b'), 'Best')
  assert.equal(bestLabel('3'), 'Best vs rivals')
  assert.equal(recordKey({ course: logan, rules: '1b' }).id, 'logan-pass.rules1b')
  assert.notEqual(recordKey({ course: logan, rules: '1b' }).id, recordKey({ course: logan, rules: '1' }).id)
  assert.equal(recordKey({ course: logan, rules: '3' }).id, 'logan-pass.rules3')
})

test('ghosts are kept per rules version, and a version 1 ghost reads as rules 1 (#259)', () => {
  const storage = memory()
  const old = { format: 'glacier-rush-ghost', version: 1, course: 'logan-pass', times: [0, 10, 20] }
  storage.setItem(GHOST_KEY + 'logan-pass', JSON.stringify(old))
  assert.deepEqual(readGhost(storage, 'logan-pass').times, [0, 10, 20])
  assert.equal(readGhost(storage, 'logan-pass', '2'), null)
  // A rules 2 ghost goes under its own key and never replaces the rules 1 ghost.
  assert.ok(saveGhost(storage, 'logan-pass', { times: [0, 5, 9] }, '2'))
  assert.deepEqual(readGhost(storage, 'logan-pass', '2').times, [0, 5, 9])
  assert.deepEqual(readGhost(storage, 'logan-pass').times, [0, 10, 20])
  assert.equal(JSON.parse(storage.getItem(GHOST_KEY + 'logan-pass.rules2')).rules, '2')
  // A rules 1 save keeps the version 1 document under the course's own key, as older builds read.
  assert.ok(saveGhost(storage, 'logan-pass', { times: [0, 9, 18] }))
  assert.deepEqual(JSON.parse(storage.getItem(GHOST_KEY + 'logan-pass')), { ...old, times: [0, 9, 18] })
  assert.equal(JSON.parse(storage.getItem(GHOST_KEY + 'logan-pass.rules2')).version, GHOST_VERSION)
  // A document whose rules disagree with its key is refused.
  storage.setItem(GHOST_KEY + 'logan-pass.rules2', JSON.stringify({ ...old, version: 2, rules: '1' }))
  assert.equal(readGhost(storage, 'logan-pass', '2'), null)
  // A Time Challenge races its rules' ghost.
  assert.equal(new TimeChallenge(par, storage, 'logan-pass', '2').label, 'Par')
  assert.equal(new TimeChallenge(par, storage, 'logan-pass').label, 'Best')
})

test('Individual: a miss adds INDIVIDUAL_PENALTY to the time and holds nothing (#317)', () => {
  assert.deepEqual(
    { ...formatOf('individual') },
    { id: 'individual', name: 'Individual', start: 'interval', heat: 'race', misses: 'time', solo: false },
  )
  assert.equal(INDIVIDUAL_PENALTY, 6)
  // r1 finishes 5 s ahead on the snow with one miss; r2 is clean.
  const { heat } = order('individual', [
    [90, course.length, 100],
    [95, course.length, 100],
    [120, course.length, 100],
  ])
  const [missed, clean] = heat.riders
  missed.race.enterRange()
  missed.race.targets = [true, true, true, true, false]
  missed.race.clearRange()
  // No hold: the rider leaves after the plain exit hold.
  assert.deepEqual([missed.race.penalty, missed.race.clock, missed.race.penalties], [0, exitHold, 6])
  assert.deepEqual(
    heat.standings().map((r) => r.id),
    ['r2', 'r1', 'r3'],
  )
  assert.equal(heat.netTime(missed), 96)
  assert.equal(heat.netTime(clean), 95)
  const rows = results(heat)
  assert.deepEqual([rows[1].held, rows[1].timed, rows[1].behind], [6, true, 1])
  // Every other format's net time is the snow time alone.
  const sprint = order('sprint', [[90, course.length, 100]]).heat
  sprint.riders[0].race.penalties = 6
  assert.equal(sprint.netTime(sprint.riders[0]), 90)
  assert.ok(!('timed' in results(sprint)[0]))
})
