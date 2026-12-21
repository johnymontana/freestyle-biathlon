import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeCourse } from '../src/geo.js'
import { Race } from '../src/race.js'
import { Heat, gap, human } from '../src/heat.js'
import { randomFrom } from '../src/botany.js'
import { baseline } from '../src/rivals/policy.js'
import { grid } from './grid.js'
import { contact, lanes, laneGap, laneSpan, parTimes, pursuitCap, pursuitDelays } from '../src/heat.js'
import { slipstream, towShare, towAccel } from '../src/speed.js'
import { qualityObserver } from '../scripts/relate/race-quality.mjs'
import { calibrationUnit } from '../scripts/calibration.mjs'
import { fieldFor, runHeat as runTool, simulate, startFor } from '../scripts/relate/heat-runner.mjs'
import {
  CAPTURE_FORMAT,
  captureFileName,
  captureHeat,
  captureText,
  readCapture,
} from '../src/heat-capture.js'

const logan = makeCourse(grid, 'logan-pass')
const risingWolf = makeCourse(grid, 'rising-wolf')
const dt = 1 / 60

const hold = ({ race, input }) => (input.steer = Math.max(-1, Math.min(1, -race.x * 0.4)))
// The two-rider tests below need riders that separate after a range, so they keep the centre line.
function centreLine(rider, heat, dt) {
  const { race } = rider
  hold(rider)
  if (race.phase === 'range' && !race.cooldown && rider.random() < dt * 2)
    race.shoot(race.targets.indexOf(false), rider.random() * 0.3, 0)
}
const persona = (i) => ({
  skill: 0.5 + i * 0.06,
  risk: 0.5,
  aggression: 0.3 + i * 0.08,
  accuracy: 0.9,
  flair: 0.6,
})
const entry = (i, drive) => ({ id: 'r' + i, name: 'Rider ' + i, persona: persona(i), drive })
const field = (n, drive) => Array.from({ length: n }, (_, i) => entry(i, drive ?? baseline(persona(i))))

function run(heat, limit = 900) {
  for (let k = 0; k < limit / dt && !heat.done; k++) heat.update(dt, new Set(), 0)
  return heat
}
const overtakes = (heat) => heat.events.filter((e) => e.kind === 'overtake')
// Everything a race owns except its callback and the shared course.
const state = (race) => JSON.parse(JSON.stringify({ ...race, notify: null, course: null }))

for (const [name, course] of [
  ['Logan Pass', logan],
  ['Rising Wolf', risingWolf],
])
  test(`a heat of eight baseline riders finishes on ${name}`, () => {
    assert.equal(course.run, name === 'Logan Pass' ? 1 : 13)
    const heat = run(new Heat(course, field(8), { seed: 5 }))
    assert.ok(heat.done)
    assert.equal(heat.player, null)
    for (const r of heat.riders) {
      assert.equal(r.race.d, course.length)
      assert.ok(r.finishedAt > 0 && r.finishedAt <= heat.clock)
      assert.equal(r.splits.length, Math.floor(course.length / 50))
    }
    assert.ok(heat.splits.every((s) => s.pos >= 1 && s.pos <= 8))
    assert.deepEqual(
      heat.standings().map((r) => r.id),
      heat.riders.toSorted((a, b) => a.finishedAt - b.finishedAt).map((r) => r.id),
    )
    assert.ok(heat.events.every((e, i) => e.seq === i))
    assert.ok(overtakes(heat).every((e) => e.d >= 30 && e.passed))
  })

test('the same seed repeats events and splits; another seed rolls different wildlife', () => {
  const a = run(new Heat(risingWolf, field(4, centreLine), { seed: 9 }))
  const b = run(new Heat(risingWolf, field(4, centreLine), { seed: 9 }))
  assert.deepEqual(a.events, b.events)
  assert.deepEqual(a.splits, b.splits)
  const animals = (heat) =>
    heat.riders[0].race.items.filter((i) => i.kind === 'animal').map((i) => [i.species, i.d])
  const c = new Heat(risingWolf, field(4, centreLine), { seed: 10 })
  assert.notDeepEqual(animals(c), animals(a))
  // Every rider in one heat gets the same wildlife roll.
  for (const r of a.riders) assert.deepEqual(animals({ riders: [r] }), animals(a))
})

test('a single human rider matches a bare Race given the same generator and inputs', () => {
  const heard = []
  const heat = new Heat(risingWolf, [{ id: 'you', name: 'You', drive: human }], {
    seed: 3,
    notify: (...args) => heard.push(args),
  })
  const bareHeard = []
  const bare = new Race(risingWolf, (...args) => bareHeard.push(args), randomFrom(3))
  assert.equal(heat.player, heat.riders[0])
  const steerAt = (k) => Math.sin(k / 90)
  for (let k = 0; k < 600 / dt && bare.phase !== 'done'; k++) {
    const keys = new Set(k % 400 < 120 ? ['ArrowUp'] : [])
    heat.update(dt, keys, steerAt(k))
    bare.update(dt, keys, steerAt(k))
    for (const r of [heat.player.race, bare])
      if (r.phase === 'range' && !r.cooldown) r.shoot(r.targets.indexOf(false))
  }
  assert.equal(bare.phase, 'done')
  assert.deepEqual(state(heat.player.race), state(bare))
  // The player's notifications reach the HUD unchanged.
  assert.deepEqual(heard, bareHeard)
  assert.equal(heat.events.length, heard.length)
})

test('no overtakes near the start, and none between riders held 5 m apart', () => {
  const heat = run(new Heat(logan, field(8), { seed: 2 }))
  assert.ok(overtakes(heat).every((e) => e.d >= 30))
  const held = (rider, heat) => {
    hold(rider)
    if (rider.id === 'r1')
      Object.assign(rider.race, { d: heat.riders[0].race.d + 5, speed: heat.riders[0].race.speed })
  }
  const pair = new Heat(logan, field(2, held), { seed: 2 })
  while (pair.riders[1].race.d < logan.ranges[0] - 40) pair.update(dt, new Set(), 0)
  assert.deepEqual(overtakes(pair), [])
})

test('leaving a range ahead of a rider who arrived first is one overtake', () => {
  // r0 arrives first and waits out the range clock; r1 brakes after the start,
  // then clears the targets at once and leaves first.
  const drive = (rider, heat) => {
    hold(rider)
    const { race } = rider
    if (rider.id !== 'r1') return
    rider.input.keys = new Set(heat.clock < 3 ? ['ArrowDown'] : [])
    if (race.phase === 'range' && !race.cooldown) race.shoot(race.targets.indexOf(false))
  }
  const heat = new Heat(logan, field(2, drive), { seed: 4 })
  const [first, second] = heat.riders
  let arrivals
  while (first.race.next === 0 || first.race.phase !== 'ski') {
    heat.update(dt, new Set(), 0)
    if (second.race.phase === 'range') arrivals ??= first.race.phase === 'range'
  }
  assert.ok(arrivals, 'r0 reached the range before r1')
  assert.equal(second.race.next, 1)
  const passes = overtakes(heat)
  assert.equal(passes.length, 1)
  assert.equal(passes[0].rider, 'r1')
  assert.equal(passes[0].passed, 'r0')
  assert.ok(passes[0].d > logan.ranges[0])
})

// The mean time of one Heat.update over a whole heat of eight riders. A seeded heat does the same
// work every time, so after one warm-up heat it runs three more and splits each into the same
// windows of WINDOW updates; each window keeps its fastest of the three, and the result is the mean
// over the windows. A busy machine that stalls a stretch of one heat no longer fails the test; a real
// slowdown slows its windows in every heat, so the mean still measures the heat's mean cost, as a
// whole-heat average did. pnpm perf guards the same budget against a calibrated reference.
const WINDOW = 120
function updateTime(options) {
  let best = null
  let steps = 0
  for (let run = 0; run < 4; run++) {
    const heat = new Heat(risingWolf, field(8), options)
    const windows = []
    steps = 0
    while (steps < 900 / dt && !heat.done) {
      const start = performance.now()
      const end = steps + WINDOW
      for (; steps < end && steps < 900 / dt && !heat.done; steps++) heat.update(dt, new Set(), 0)
      windows.push(performance.now() - start)
    }
    assert.ok(heat.done)
    if (run === 0) continue
    best = best ? best.map((ms, k) => Math.min(ms, windows[k])) : windows
    assert.equal(windows.length, best.length, 'a seeded heat takes the same steps every time')
  }
  return best.reduce((a, b) => a + b, 0) / steps
}

// The limit is a share of the calibration unit that pnpm perf divides by (scripts/calibration.mjs),
// measured just before the heats, so it follows the runner's speed rather than a fixed 0.1 ms
// (#266). Portable maths (ADR 0045) made an update cost 1.1 to 1.2 times as much on x64 CI and up to
// 1.5 times on arm64. Measured 2026-12-20 on a busy 4-core x64 machine, three runs each: main 0.033
// to 0.039 ms against a unit of 69 to 85 ms (0.00045 to 0.00056 units), portable maths 0.047 to
// 0.063 ms against 72 to 97 ms (0.00059 to 0.00087 units). CI's unit has read 57 to 86 ms, where
// the old 0.1 ms was 0.0012 to 0.0017 units, and CI times this test at up to 2.5 times what
// pnpm perf reads for the same heat. A 400th of a unit, 0.0025, is 0.14 to 0.21 ms there and about
// three times the local reading.
const UPDATE_SHARE = 1 / 400
test('Heat.update for eight riders takes under a 400th of the calibration unit on average', (t) => {
  const unit = calibrationUnit()
  const average = updateTime({ seed: 6 })
  const message = `${average.toFixed(4)} ms per update, ${(average / unit).toFixed(5)} of a ${unit.toFixed(1)} ms unit`
  t.diagnostic(message)
  assert.ok(average < unit * UPDATE_SHARE, message)
})

test('races sharing one course match races on separate makeCourse results', () => {
  const play = (courses) => {
    const races = courses.map((c) => new Race(c, () => {}, randomFrom(11)))
    for (let k = 0; k < 900 / dt && races.some((r) => r.phase !== 'done'); k++)
      for (const [i, r] of races.entries()) {
        r.update(dt, new Set(i ? ['ArrowUp'] : []), Math.sin(k / (60 + i * 40)))
        if (r.phase === 'range' && !r.cooldown) r.shoot(r.targets.indexOf(false))
      }
    return races.map(state)
  }
  const shared = play([risingWolf, risingWolf])
  assert.deepEqual(shared, play([makeCourse(grid, 'rising-wolf'), makeCourse(grid, 'rising-wolf')]))
  assert.ok(shared.every((r) => r.phase === 'done'))
})

test('heat.js stays free of rendering, audio and Math.random', () => {
  const source = readFileSync(new URL('../src/heat.js', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /from '(three|.*(audio|world|scene|main)\.js)'|document|window|Math\.random/)
})

test('under rules 3 each rider has its own range seed, the clock is capped for the field and rivals clear the ranges', () => {
  const heat = new Heat(risingWolf, field(4), { seed: 3, rules: '3' })
  const seeds = heat.riders.map((r) => r.race.rangeSeed)
  assert.equal(new Set(seeds).size, 4)
  assert.ok(heat.riders.every((r) => r.race.heatClock))
  assert.deepEqual(
    new Heat(risingWolf, field(4), { seed: 3, rules: '3' }).riders.map((r) => r.race.rangeSeed),
    seeds,
  )
  run(heat)
  assert.ok(heat.done)
  assert.ok(
    heat.riders.every((r) => r.race.phase === 'done' && r.race.fired >= 10 && r.race.clockStart === 30),
  )
  // One rider alone, as in a Time Challenge, keeps the grade's clock.
  assert.equal(new Heat(risingWolf, field(1), { seed: 3, rules: '3' }).riders[0].race.heatClock, false)
})

test('under rules 3 every rider at one range reads the same wind at the same time, which follows the forecast (#314)', () => {
  const heat = new Heat(risingWolf, field(4), { seed: 3, rules: '3' })
  const [a, b] = heat.riders.map((r) => r.race)
  let windy = 0,
    atRange = 0
  for (let k = 0; k < 300 / dt && !heat.done; k++) {
    heat.update(dt, new Set(), 0)
    assert.equal(a.windClock, b.windClock)
    for (const i of [0, 1]) assert.equal(a.windOf(i), b.windOf(i))
    if (Math.abs(a.windOf(0)) > 0.3) windy++
    // A rider shooting reads the range's wind, and each hit keeps the wind it was fired in.
    for (const { race } of heat.riders)
      if (race.phase === 'range') {
        atRange++
        assert.equal(race.shooting.wind, a.windOf(race.next))
      }
  }
  assert.ok(windy > 0 && atRange > 0)
  assert.ok(a.impacts.filter(Boolean).every((p) => Number.isFinite(p.wind)))
  // Another heat seed blows another wind; the same seed the same one.
  const other = new Heat(risingWolf, field(2), { seed: 4, rules: '3' }).riders[0].race
  const same = new Heat(risingWolf, field(2), { seed: 3, rules: '3' }).riders[0].race
  const at = (race, t) => race.windOf(1, t)
  assert.ok([10, 40, 80, 120].some((t) => at(other, t) !== at(a, t)))
  assert.ok([10, 40, 80, 120].every((t) => at(same, t) === at(a, t)))
  // Bluebird lowers the gusts and Snow squall raises them, at a grade with gusts.
  const lake = makeCourse(grid, 'lake-mcdonald')
  const mean = (weather) => {
    const race = new Heat(lake, field(2), { seed: 3, rules: '3', weather }).riders[0].race
    let sum = 0
    for (let t = 0; t < 200; t += 0.5) sum += Math.abs(race.windOf(0, t))
    return sum / 400
  }
  assert.ok(mean(1) < mean(0) && mean(0) < mean(2), [1, 0, 2].map(mean).join(' '))
  // Under rules 2 there is no wind.
  assert.equal(new Heat(risingWolf, field(2), { seed: 3, rules: '2' }).riders[0].race.windOf(0), 0)
})

test('a heat passes its rules version to every Race and logs falls with the rider id', () => {
  const gardenWall = makeCourse(grid, 'garden-wall')
  const old = run(new Heat(gardenWall, field(4), { seed: 3 }))
  assert.equal(old.rules, '1')
  assert.ok(old.riders.every((r) => r.race.rules === '1'))
  assert.equal(old.events.filter((e) => e.kind === 'fall').length, 0)
  const heat = run(new Heat(gardenWall, field(4), { seed: 3, rules: '2' }))
  assert.ok(heat.done)
  assert.ok(heat.riders.every((r) => r.race.rules === '2'))
  const falls = heat.events.filter((e) => e.kind === 'fall')
  assert.ok(falls.length > 0)
  for (const e of falls) assert.ok(heat.riders.some((r) => r.id === e.rider))
  assert.equal(
    falls.length,
    heat.riders.reduce((n, r) => n + r.race.falls, 0),
  )
})

// Start grid (#144).

test('rules 2 riders start in lanes at least 2 m apart, drawn from the heat seed', () => {
  for (const n of [2, 4, 6, 8])
    for (const seed of [1, 2, 3]) {
      const heat = new Heat(logan, field(n), { seed, rules: '2' })
      const xs = heat.riders.map((r) => r.race.x).sort((a, b) => a - b)
      for (let i = 1; i < n; i++) assert.ok(xs[i] - xs[i - 1] >= 2, `${n} riders, seed ${seed}: ${xs}`)
      assert.ok(xs.every((x) => Math.abs(x) < 10))
      assert.deepEqual(
        heat.riders.map((r) => r.lane),
        lanes(n, seed),
      )
    }
  assert.notDeepEqual(lanes(8, 1), lanes(8, 2))
  assert.equal(laneGap, 2.5)
  // Rules 1 keeps today's start on the centre line.
  assert.ok(new Heat(logan, field(4), { seed: 1 }).riders.every((r) => r.race.x === 0))
})

test('a rules 2 mass start differs from rules 1 only by lanes', () => {
  const one = new Heat(logan, field(4), { seed: 4 })
  const two = new Heat(logan, field(4), { seed: 4, rules: '2' })
  const strip = ({
    x,
    rules,
    ruleset,
    contested,
    groomed,
    scrapes,
    surface,
    down,
    protect,
    balance,
    falls,
    missPenalty,
    rangeLane,
    penalty,
    penalties,
    items,
    ...rest
  }) => ({ ...rest, items })
  for (const [i, r] of one.riders.entries())
    assert.deepEqual(strip(state(r.race)), strip(state(two.riders[i].race)))
  assert.ok(two.riders.every((r) => r.start === 0))
})

test('a pursuit holds each rider in count until its own start, capped', () => {
  const delays = pursuitDelays({ r0: 80, r1: 75, r2: 90, r3: 20 })
  assert.deepEqual(delays, { r0: 10, r1: 15, r2: 0, r3: pursuitCap })
  const heat = new Heat(logan, field(4), { seed: 2, start: { type: 'pursuit', delays } })
  while (heat.clock < 9.9) heat.update(dt, new Set(), 0)
  const phase = Object.fromEntries(heat.riders.map((r) => [r.id, r.race.phase]))
  assert.deepEqual(phase, { r0: 'count', r1: 'count', r2: 'ski', r3: 'count' })
  while (heat.clock < 10.1) heat.update(dt, new Set(), 0)
  assert.equal(heat.riders[0].race.phase, 'ski')
  // Par times: field par at the field's mean skill, expert par at 0.95.
  const par = { field: [0, 100], expert: [0, 80] }
  const times = parTimes(par, [
    { id: 'a', persona: { skill: 0.725 } },
    { id: 'b', persona: { skill: 0.95 } },
    { id: 'c', persona: null },
  ])
  assert.deepEqual(times, { a: 100, b: 80, c: 100 })
})

test('an interval start spaces riders and ranks finishers by net time', () => {
  const heat = run(new Heat(logan, field(3), { seed: 5, start: { type: 'interval', gap: 10 } }))
  assert.deepEqual(
    heat.riders.map((r) => r.start),
    [0, 10, 20],
  )
  const net = heat.standings().map((r) => heat.netTime(r))
  assert.deepEqual(
    net,
    net.toSorted((a, b) => a - b),
  )
  assert.ok(heat.riders.every((r) => Math.abs(heat.netTime(r) - (r.finishedAt - r.start)) < 1e-9))
  assert.throws(() => new Heat(logan, field(2), { start: { type: 'relay' } }), /unknown start/)
})

test('a pursuit heat of four on Logan Pass finishes within 1.5 s first to second over 30 seeds', () => {
  let gap = 0
  for (let seed = 1; seed <= 30; seed++) {
    const make = () => fieldFor(logan.run, seed, 4)
    const start = startFor('pursuit', logan, make, { seed, rules: '2' })
    const watch = qualityObserver()
    const { heat } = runTool(logan, make(), { seed, rules: '2', start, each: watch.each })
    gap += watch.result(heat).firstToSecond
  }
  assert.ok(gap / 30 < 1.5, `${(gap / 30).toFixed(2)} s`)
})

// The range in a heat (#149).
test('a clean shooter who enters level with a rider missing twice leaves 3 s ahead', () => {
  // Both riders get five rounds and fire them on the same clock; misses picks which shots miss.
  const shooter = (misses) => (rider) => {
    hold(rider)
    const { race } = rider
    if (race.phase !== 'range' || race.cooldown > 0) return
    // Rules 2 has no spare rounds.
    assert.equal(race.fired + race.ammo, 5)
    const k = 5 - race.ammo
    race.shoot(misses.includes(k) ? -1 : race.targets.indexOf(false))
  }
  const entries = [
    { id: 'clean', name: 'Clean', persona: persona(0), drive: shooter([]) },
    { id: 'two', name: 'Two misses', persona: persona(1), drive: shooter([1, 3]) },
  ]
  const heat = new Heat(logan, entries, { seed: 3, rules: '2' })
  const [clean, two] = heat.riders
  // Enter level: put both at the same spot just before the first range.
  while (clean.race.phase !== 'ski' || two.race.phase !== 'ski') heat.update(dt, new Set(), 0)
  for (const r of heat.riders) Object.assign(r.race, { d: logan.ranges[0] - 1, speed: 10 })
  const left = {}
  while (Object.keys(left).length < 2) {
    heat.update(dt, new Set(), 0)
    for (const r of heat.riders) if (r.race.next === 1 && r.race.phase === 'ski') left[r.id] ??= heat.clock
  }
  assert.equal(clean.race.penalties, 0)
  assert.equal(two.race.penalties, 3)
  assert.ok(Math.abs(left.two - left.clean - 3) <= 0.2, `${(left.two - left.clean).toFixed(2)} s`)
  // Shots are logged with hit or miss and the range.
  const shots = heat.events.filter((e) => e.kind === 'shot')
  assert.deepEqual(
    ['clean', 'two'].map((id) => shots.filter((e) => e.rider === id && !e.hit).length),
    [0, 2],
  )
  assert.ok(shots.every((e) => e.range === 0))
})

test('rules 2 riders shoot side by side in their lanes; rules 1 riders share the centre', () => {
  const atRange = (rules) => {
    const heat = new Heat(logan, field(4, centreLine), { seed: 8, rules })
    while (!heat.riders.every((r) => r.race.phase === 'range')) heat.update(dt, new Set(), 0)
    return heat.riders.map((r) => r.race.x)
  }
  const xs = atRange('2').toSorted((a, b) => a - b)
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 2, String(xs))
  assert.deepEqual(atRange('1'), [0, 0, 0, 0])
  const v1 = new Heat(logan, field(2), { seed: 8 })
  while (!v1.riders.every((r) => r.race.next > 0)) v1.update(dt, new Set(), 0)
  assert.equal(v1.events.filter((e) => e.kind === 'shot').length, 0)
})

test('Show Off has no miss penalty and ranks finishers by score', () => {
  const heat = run(new Heat(logan, field(4), { seed: 6, rules: '2', format: 'showoff' }))
  assert.ok(heat.riders.every((r) => r.race.missPenalty === 0 && r.race.penalties === 0))
  const scores = heat.standings().map((r) => r.race.score)
  assert.deepEqual(
    scores,
    scores.toSorted((a, b) => b - a),
  )
  assert.throws(() => new Heat(logan, field(2), { format: 'golf' }), /unknown format/)
})

test('start delays are robust: no finish, NaN, missing ids and all-delayed fields', () => {
  assert.deepEqual(pursuitDelays({ a: 100, b: 105, c: NaN }), { a: 5, b: 0, c: 0 })
  assert.deepEqual(pursuitDelays({ a: NaN }), { a: 0 })
  // Every rider delayed: the first away starts at zero, so net time matches the clock.
  const heat = new Heat(logan, field(3), { start: { type: 'pursuit', delays: { r0: 5, r1: 5, r2: 10 } } })
  assert.deepEqual(
    heat.riders.map((r) => r.start),
    [0, 0, 5],
  )
  // A delay passed straight to Heat is still capped.
  assert.equal(
    new Heat(logan, field(2), { start: { type: 'pursuit', delays: { r0: 0, r1: 45 } } }).riders[1].start,
    pursuitCap,
  )
  // No delays at all is a mass start.
  assert.deepEqual(
    new Heat(logan, field(2), { start: { type: 'pursuit' } }).riders.map((r) => r.start),
    [0, 0],
  )
})

test('ten riders keep their lanes on the piste', () => {
  const xs = lanes(10, 4).toSorted((a, b) => a - b)
  assert.ok(Math.max(...xs.map(Math.abs)) <= laneSpan + 1e-9)
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] > 1.9)
})

test('under rules 2 riders level on the snow do not share a line after a range', () => {
  let level = 0
  let overlap = 0
  for (let seed = 1; seed <= 6; seed++) {
    const heat = new Heat(logan, field(4), { seed, rules: '2' })
    while (!heat.done && heat.clock < 400) {
      heat.update(dt, new Set(), 0)
      const on = heat.riders.filter((r) => r.race.phase === 'ski' && r.race.next === 1 && !r.race.air)
      for (let i = 0; i < on.length; i++)
        for (let j = i + 1; j < on.length; j++)
          if (Math.abs(on[i].race.d - on[j].race.d) < contact.along) {
            level++
            if (Math.abs(on[i].race.x - on[j].race.x) < contact.core) overlap++
          }
    }
  }
  assert.ok(level > 50, String(level))
  assert.ok(overlap / level < 0.05, `${overlap} of ${level}`)
})

test('race events carry their own kind beside the sound cue', () => {
  const heat = run(new Heat(risingWolf, field(8), { seed: 5 }))
  for (const e of heat.events) assert.equal(typeof e.kind, 'string')
  const strikes = heat.events.filter((e) => e.kind === 'tree')
  assert.ok(strikes.length > 0, 'Rising Wolf heats have tree strikes')
  assert.ok(strikes.every((e) => e.sound === 'miss'))
  assert.equal(
    strikes.length,
    heat.riders.reduce((n, r) => n + r.race.treeHits, 0),
  )
  assert.ok(heat.events.filter((e) => e.kind === 'overtake').every((e) => e.sound === undefined))
})

test('every rider needs a drive', () => {
  assert.throws(() => new Heat(logan, [{ id: 'you', name: 'You' }]), /no drive/)
})

test('standings rank by distance, then arrival; the gap helper reads the latest common 50 m mark', () => {
  // Two riders who hold the centre line; b brakes for its first two seconds so it trails.
  const slow = (rider, heat, dt) => {
    centreLine(rider, heat, dt)
    rider.input.keys = rider.race.elapsed < 2 ? new Set(['ArrowDown']) : new Set()
  }
  const heat = new Heat(logan, [entry(1, centreLine), entry(2, slow)], { seed: 4 })
  const [a, b] = heat.riders
  assert.equal(gap(a, b), null, 'no gap before a common mark')
  while (b.splits.length < 4) heat.update(dt, new Set(), 0)
  assert.deepEqual(
    heat.standings().map((r) => r.id),
    ['r1', 'r2'],
  )
  const k = b.splits.length - 1
  assert.equal(gap(b, a), b.splits[k].t - a.splits[k].t)
  assert.ok(gap(b, a) > 0 && gap(a, b) === -gap(b, a))
  // a reaches the first range and stops; b catches up. Level on distance, the earlier arrival leads.
  while (a.race.phase !== 'range') heat.update(dt, new Set(), 0)
  const stopped = gap(b, a)
  const marks = a.splits.length
  while (b.race.phase !== 'range') heat.update(dt, new Set(), 0)
  assert.equal(a.splits.length, marks, 'no marks while stopped in a range')
  assert.equal(a.race.d, b.race.d)
  assert.deepEqual(
    heat.standings().map((r) => r.id),
    ['r1', 'r2'],
  )
  // b's gap now comes from the last mark before the range, which both have passed.
  const last = a.splits.length - 1
  assert.equal(gap(b, a), b.splits[last].t - a.splits[last].t)
  assert.ok(Number.isFinite(stopped))
})

// Rider separation and contact (#145).

// Pairs on the same snow, both skiing on the ground, closer than 0.6 m across and 1.8 m along.
function overlapping(heat) {
  const on = heat.riders.filter((r) => r.race.phase === 'ski' && !r.race.air)
  let n = 0
  for (let i = 0; i < on.length; i++)
    for (let j = i + 1; j < on.length; j++) {
      const a = on[i].race
      const b = on[j].race
      if ((a.line?.i ?? -1) !== (b.line?.i ?? -1)) continue
      if (Math.abs(a.d - b.d) < contact.along && Math.abs(a.lateral - b.lateral) < contact.core) n++
    }
  return n
}

test('under rules 2 no two of eight riders overlap on any tick over 30 seeds; rules 1 riders pass through', () => {
  let ticks = 0
  let bad = 0
  for (let seed = 1; seed <= 30; seed++) {
    const heat = new Heat(logan, fieldFor(logan.run, seed, 8), { seed, rules: '2' })
    while (!heat.done && heat.clock < 900) {
      const before = heat.riders.map((r) => r.race.d)
      heat.update(dt, new Set(), 0)
      ticks++
      if (overlapping(heat)) bad++
      // Contact never moves a rider back along the course.
      heat.riders.forEach((r, i) => assert.ok(r.race.d >= before[i], `seed ${seed} ${r.id}`))
    }
    assert.ok(heat.done, `seed ${seed}`)
  }
  assert.equal(bad, 0, `${bad} of ${ticks} ticks`)
  const old = new Heat(logan, fieldFor(logan.run, 1, 8), { seed: 1 })
  let through = 0
  while (!old.done) {
    old.update(dt, new Set(), 0)
    if (overlapping(old)) through++
  }
  assert.ok(through > 100, String(through))
  assert.equal(old.events.filter((e) => e.kind === 'bump').length, 0)
})

test('a rules 2 heat with contact gives the same result from the same seed', () => {
  const once = () => {
    const heat = run(new Heat(risingWolf, fieldFor(risingWolf.run, 4, 8), { seed: 4, rules: '2' }))
    return JSON.stringify({ events: heat.events, finish: heat.riders.map((r) => r.finishedAt) })
  }
  assert.equal(once(), once())
})

test('bumps name both riders, push them apart and cost balance', () => {
  const heat = run(new Heat(logan, fieldFor(logan.run, 2, 8), { seed: 2, rules: '2' }))
  const bumps = heat.events.filter((e) => e.kind === 'bump')
  assert.ok(bumps.length > 0)
  const ids = new Set(heat.riders.map((r) => r.id))
  for (const e of bumps) {
    assert.ok(ids.has(e.rider) && ids.has(e.other) && e.rider !== e.other)
    assert.ok(e.closing >= contact.brush)
  }
  // Two riders steered into each other from either side of the centre line.
  const toward = (x) => (rider) => {
    rider.input.steer = rider.race.x < x ? 1 : -1
  }
  const pair = new Heat(logan, [entry(0, toward(1)), entry(1, toward(-1))], { seed: 1, rules: '2' })
  const [a, b] = pair.riders
  while (a.race.phase !== 'ski') pair.update(dt, new Set(), 0)
  a.race.x = -1.2
  b.race.x = 1.2
  while (!pair.events.some((e) => e.kind === 'bump') && pair.clock < 30) pair.update(dt, new Set(), 0)
  const bump = pair.events.find((e) => e.kind === 'bump')
  assert.ok(bump, 'the riders bump')
  assert.ok(a.race.balance < 1 && b.race.balance < 1)
  // The bump itself reverses the closing speed with the bounce, and names the actor of a fall.
  const [p, q] = new Heat(logan, field(2), { seed: 1, rules: '2' }).riders
  Object.assign(p.race, { v: 2, balance: 1 })
  Object.assign(q.race, { v: -2, balance: 1 })
  pair.bump(p, q, 1)
  assert.ok(Math.abs(q.race.v - p.race.v - 4 * contact.bounce) < 1e-9)
  assert.ok(Math.abs(p.race.balance - (1 - contact.jolt * 4)) < 1e-9)
  // A brush is too slow to count.
  const before = pair.events.length
  Object.assign(p.race, { v: 0.1 })
  Object.assign(q.race, { v: 0 })
  pair.bump(p, q, 1)
  assert.equal(pair.events.length, before)
})

test('a balance fall soon after a bump names the other rider as its actor', () => {
  const heat = new Heat(logan, field(2, centreLine), { seed: 1, rules: '2' })
  const [a, b] = heat.riders
  while (a.race.phase !== 'ski') heat.update(dt, new Set(), 0)
  Object.assign(a.race, { d: 500, x: -4 })
  Object.assign(b.race, { d: 500, x: 4 })
  a.bumped = { by: b.id, t: heat.clock }
  a.race.balance = 0
  heat.update(dt, new Set(), 0)
  const fall = heat.events.find((e) => e.kind === 'fall')
  assert.equal(fall?.rider, a.id)
  assert.equal(fall.cause, 'balance')
  assert.equal(fall.actor, b.id)
  // Long after the bump the fall is the rider's own.
  b.bumped = { by: a.id, t: heat.clock - 2 * contact.credit }
  b.race.balance = 0
  heat.update(dt, new Set(), 0)
  const own = heat.events.find((e) => e.kind === 'fall' && e.rider === b.id)
  assert.equal(own.actor, undefined)
})

test('a faster rider with no room beside is held behind the rider ahead', () => {
  // Both riders hold the centre line; the one behind is much faster.
  const heat = new Heat(logan, field(2, centreLine), { seed: 1, rules: '2' })
  const [lead, back] = heat.riders
  while (lead.race.phase !== 'ski') heat.update(dt, new Set(), 0)
  Object.assign(lead.race, { d: 500, x: 0, speed: 12 })
  Object.assign(back.race, { d: 490, x: 0, speed: 30 })
  let held = 0
  // Walls on both sides: the held rider is pinned to the line, so there is never room beside.
  for (let i = 0; i < 120; i++) {
    // The rider behind keeps trying to go faster.
    back.race.speed = Math.max(back.race.speed, 30)
    heat.update(dt, new Set(), 0)
    back.race.x = lead.race.x
    // An airborne rider passes over the other, so only ticks with both on the snow count.
    if (lead.race.air || back.race.air) continue
    assert.ok(back.race.d <= lead.race.d - contact.along + 1e-9, `tick ${i}`)
    // Once it has caught up it is held to the leader's speed.
    if (lead.race.d - back.race.d < contact.along + 0.01) held++
    if (lead.race.d - back.race.d < contact.along + 0.01)
      assert.ok(back.race.speed <= lead.race.speed + 1e-9, `tick ${i}`)
    // A held rider never reaches, and so never scores, anything past where it is held.
    assert.ok(
      back.race.items.every((item) => !item.done || item.d <= back.race.d),
      `tick ${i}`,
    )
  }
  assert.ok(held > 30, String(held))
  assert.ok(heat.events.some((e) => e.kind === 'bump' && e.rear && e.rider === back.id))
  // Given room, the rider behind is eased aside and goes by.
  for (let i = 0; i < 600 && back.race.d <= lead.race.d; i++) {
    back.race.speed = 30
    heat.update(dt, new Set(), 0)
  }
  assert.ok(back.race.d > lead.race.d)
})

test('a heat shares one crystal set: each crystal is collected at most once', () => {
  const one = run(new Heat(logan, fieldFor(logan.run, 3, 8), { seed: 3 }))
  const two = run(new Heat(logan, fieldFor(logan.run, 3, 8), { seed: 3, rules: '2' }))
  const gems = (heat) => heat.riders.reduce((n, r) => n + r.race.gems, 0)
  const crystals = two.riders[0].race.items.filter((i) => i.kind === 'gem')
  assert.ok(gems(two) <= crystals.length)
  assert.ok(gems(two) > 0)
  // Every rider draws the same items, so item k is the same crystal for all, and no crystal is
  // collected by two riders. Each collection is one gem event.
  const items = two.riders[0].race.items
  for (const r of two.riders)
    r.race.items.forEach((item, k) => {
      assert.equal(item.kind, items[k].kind)
      if (item.kind === 'gem') assert.ok(item.d === items[k].d && item.x === items[k].x)
    })
  items.forEach((item, k) => {
    if (item.kind !== 'gem') return
    assert.ok(two.riders.filter((r) => r.race.items[k].collected).length <= 1, String(k))
  })
  assert.equal(two.events.filter((e) => e.kind === 'gem').length, gems(two))
  // Rules 1 riders each collect their own.
  assert.ok(gems(one) > crystals.length)
})

test('a crystal reached by two riders in one tick goes to the one who crossed it first', () => {
  const award = (reach) => {
    const heat = new Heat(logan, field(3), { seed: 5, rules: '2' })
    const k = heat.riders[0].race.items.findIndex((i) => i.kind === 'gem')
    heat.riders.forEach((r, i) => (r.race.reached = reach[i] === null ? [] : [{ k, at: reach[i] }]))
    heat.awardCrystals()
    return heat.riders.map((r) => [r.race.items[k].collected === true, r.race.items[k].taken === true])
  }
  // The earlier crossing wins wherever the rider sits in the field; the rest see it taken.
  assert.deepEqual(award([0.6, 0.2, null]), [
    [false, true],
    [true, false],
    [false, true],
  ])
  assert.deepEqual(award([0.2, 0.6, null]), [
    [true, false],
    [false, true],
    [false, true],
  ])
  // A dead heat goes by the seeded order, not by who comes first in the field.
  const tie = award([0.4, 0.4, null])
  assert.equal(tie.filter(([won]) => won).length, 1)
  const heat = new Heat(logan, field(3), { seed: 5, rules: '2' })
  const first = heat.riders[0].tie < heat.riders[1].tie ? 0 : 1
  assert.equal(tie[first][0], true)
})

test("shot events come from the rider's own hits and misses, at the range it shoots", () => {
  const heat = new Heat(logan, field(1), { seed: 1, rules: '2' })
  const [r] = heat.riders
  r.race.enterRange()
  r.race.shoot(0)
  r.race.cooldown = 0
  r.race.shoot(0)
  const shots = heat.events.filter((e) => e.kind === 'shot')
  assert.deepEqual(
    shots.map(({ hit, range }) => [hit, range]),
    [
      [true, 0],
      [false, 0],
    ],
  )
  // Each follows the event it reports.
  for (const s of shots) assert.equal(heat.events[s.seq - 1].kind, s.hit ? 'hit' : 'miss')
})

// About 0.045 ms on a quiet machine. The limit leaves room for a shared CI runner, where the same
// code has measured 0.13 ms.
test('Heat.update for eight riders with contact takes under 0.2 ms on average', () => {
  const average = updateTime({ seed: 6, rules: '2' })
  assert.ok(average < 0.2, `${average.toFixed(4)} ms per update`)
})

// Heat capture (#68): a heat saved as a file reads back whole, with every event in order.
test('a heat capture round-trips a simulated heat through its file', () => {
  const heat = new Heat(logan, [{ id: 'player', name: 'You', drive: human }, ...field(3)], { seed: 41 })
  for (let k = 0; k < 60 / dt; k++) heat.update(dt, new Set(), 0)
  const capture = captureHeat(heat, { build: 'test', profile: 'Balanced', browser: 'chrome' })
  const back = readCapture(captureText(capture))
  assert.deepEqual(back, capture)
  assert.equal(back.format, CAPTURE_FORMAT)
  assert.deepEqual(back.course, { id: 'logan-pass', run: logan.run })
  assert.equal(back.seed, 41)
  assert.equal(back.rules, '1')
  assert.equal(back.settled, false)
  assert.equal(captureFileName(back), 'glacier-rush-heat-logan-pass-41.json')
  // Every event, in order, as the heat logged it; the file shares no object with the heat.
  assert.ok(heat.events.length > 20)
  assert.deepEqual(back.events, JSON.parse(JSON.stringify(heat.events)))
  assert.notEqual(capture.events[0], heat.events[0])
  assert.deepEqual(
    back.splits.map(({ rider, mark, t }) => [rider, mark, t]),
    heat.splits.map(({ rider, mark, t }) => [rider, mark, t]),
  )
  assert.deepEqual(
    back.riders.map(({ id, player }) => [id, player]),
    [
      ['player', true],
      ['r0', false],
      ['r1', false],
      ['r2', false],
    ],
  )
  assert.deepEqual(
    back.result.map((r) => r.place),
    [1, 2, 3, 4],
  )
  // No player name, settings, storage or input: the player is 'You' and has no persona.
  assert.deepEqual(back.riders[0].persona, null)
  for (const key of ['options', 'settings', 'input', 'keys', 'userAgent']) assert.ok(!(key in back))
})

test('a heat capture refuses another format or an event for a rider not in the heat', () => {
  const heat = new Heat(logan, field(2), { seed: 2 })
  for (let k = 0; k < 20 / dt; k++) heat.update(dt, new Set(), 0)
  const capture = JSON.parse(captureText(captureHeat(heat)))
  assert.throws(() => readCapture({ ...capture, format: CAPTURE_FORMAT + 1 }), /format 3/)
  assert.throws(
    () => readCapture({ ...capture, events: [{ ...capture.events[0], rider: 'ghost' }] }),
    /rider ghost/,
  )
  assert.throws(() => readCapture({ ...capture, riders: [...capture.riders, capture.riders[0]] }), /repeated/)
  assert.throws(() => readCapture({ ...capture, events: capture.events.slice(1) }), /seq/)
})

test('a capture of a 100 s eight-rider heat is under 400 KB', () => {
  // Rules 2 logs shots and bumps too, so it is the larger file.
  const { heat } = simulate(risingWolf, { seed: 3, riders: 8, policy: 'rival', rules: '2' })
  assert.ok(heat.clock >= 95, `${heat.clock} s`)
  const capture = captureHeat(heat)
  const text = captureText(capture)
  assert.ok(Buffer.byteLength(text) < 400_000, `${Buffer.byteLength(text)} B for ${heat.clock.toFixed(0)} s`)
  // Every number survives the file: JSON would write NaN or an infinity as null.
  assert.deepEqual(readCapture(text), capture)
})

test('the wake is full from near to far behind, fades past far and is narrow across', () => {
  const s = slipstream
  assert.equal(towShare(s.near - 0.01, 0), 0)
  assert.equal(towShare(s.near, 0), 1)
  assert.equal(towShare(s.far, s.across - 0.01), 1)
  assert.equal(towShare(s.far + s.fade / 2, 0), 0.5)
  assert.equal(towShare(s.far + s.fade, 0), 0)
  assert.equal(towShare(8, s.across), 0)
  assert.equal(towShare(-8, 0), 0)
})

// Two rules 2 riders skiing on Logan Pass: the second gap metres behind the first and dx across.
function pair(gap, dx = 0) {
  const heat = new Heat(logan, field(2, hold), { rules: '2' })
  const [a, b] = heat.riders.map((r) => r.race)
  for (const r of [a, b]) Object.assign(r, { phase: 'ski', count: 0, line: null, air: null })
  Object.assign(a, { d: 300, x: 0 })
  Object.assign(b, { d: 300 - gap, x: dx })
  return { heat, a, b }
}

test("a rider in another rider's wake is towed in over half a second, and the leader is not", () => {
  const { heat, a, b } = pair(8)
  heat.slipstream(slipstream.ease / 2)
  assert.ok(Math.abs(b.tow - 0.5) < 1e-9)
  for (let k = 0; k < 60; k++) heat.slipstream(dt)
  assert.equal(b.tow, 1)
  assert.equal(a.tow, 0)
  // Half a share for the first quarter second, a rising quarter second, then three quarters at 1.
  const { towSeconds } = heat.riders[1]
  assert.ok(Math.abs(towSeconds - (0.125 + 0.1875 + 0.75)) < 0.01, String(towSeconds))
  // Out of the wake the tow fades out at the same rate.
  b.x = 3
  heat.slipstream(slipstream.ease / 2)
  assert.ok(Math.abs(b.tow - 0.5) < 1e-9)
})

test('there is no tow in the air, while down, at a range or behind a rider on another fork line', () => {
  for (const [what, set] of [
    ['air', ({ b }) => (b.air = { forward: 20 })],
    ['down', ({ b }) => (b.down = { cause: 'tree', t: 0 })],
    ['range', ({ b }) => (b.phase = 'range')],
    // The leader on a fork line, placed so its absolute position is right ahead of the follower.
    [
      'fork',
      ({ a, heat }) => {
        a.line = heat.course.glades[0]
        a.x = -a.line.offset(a.d)
      },
    ],
    ['leader down', ({ a }) => (a.down = { cause: 'tree', t: 0 })],
    ['leader in the air', ({ a }) => (a.air = { forward: 20 })],
  ]) {
    const p = pair(8)
    set(p)
    p.heat.slipstream(slipstream.ease)
    assert.equal(p.b.tow, 0, what)
  }
})

test('a rider already inside the space of a rider just ahead is not towed into it', () => {
  const heat = new Heat(logan, field(3, hold), { rules: '2' })
  const [a, b, c] = heat.riders.map((r) => r.race)
  for (const r of [a, b, c]) Object.assign(r, { phase: 'ski', count: 0, line: null, air: null, x: 0 })
  Object.assign(a, { d: 300 })
  Object.assign(b, { d: 293 })
  Object.assign(c, { d: 292 })
  heat.slipstream(slipstream.ease)
  // b is 7 m behind a and towed; c is 1 m behind b, so a's wake 8 m ahead would drive it into b.
  assert.equal(b.tow, 1)
  assert.equal(c.tow, 0)
})

test('the tow drops to zero at once when a rider stops skiing, and is not counted there', () => {
  const { heat, b } = pair(8)
  heat.slipstream(slipstream.ease)
  assert.equal(b.tow, 1)
  b.enterRange()
  assert.equal(b.tow, 0)
  const before = heat.riders[1].towSeconds
  heat.slipstream(dt)
  assert.equal(b.tow, 0)
  assert.equal(heat.riders[1].towSeconds, before)
})

test("the tow adds its acceleration to the rider's speed, and a Race alone is never towed", () => {
  const make = () =>
    new Race(
      logan,
      () => {},
      () => 0.5,
      { rules: '2' },
    )
  const [towed, alone] = [make(), make()]
  const keys = new Set()
  // A second or so after the start, far from the range, whose approach caps speed.
  for (let k = 0; k < 250; k++) for (const r of [towed, alone]) r.update(dt, keys, 0)
  assert.equal(alone.phase, 'ski')
  assert.ok(alone.stop - alone.d > 100)
  towed.tow = 1
  const before = towed.speed
  assert.equal(before, alone.speed)
  for (const r of [towed, alone]) r.update(dt, keys, 0)
  assert.ok(Math.abs(towed.speed - alone.speed - towAccel(1) * dt) < 1e-9)
  // Without a heat nothing sets the tow, so a solo run has none.
  for (let k = 0; k < 600; k++) alone.update(dt, keys, 0)
  assert.equal(alone.tow, 0)
})

test('heat output reports tow seconds per rider under rules 2, and none under rules 1', () => {
  const towed = (rules) =>
    simulate(logan, { seed: 1, riders: 4, rules }).record.riders.reduce((t, r) => t + r.towSeconds, 0)
  assert.ok(towed('2') > 1, String(towed('2')))
  assert.equal(towed('1'), 0)
})
