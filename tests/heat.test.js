import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeCourse } from '../src/geo.js'
import { Race } from '../src/race.js'
import { Heat, gap, human } from '../src/heat.js'
import { randomFrom } from '../src/botany.js'
import { baseline } from '../src/rivals/policy.js'
import { grid } from './grid.js'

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

test('Heat.update for eight riders takes under 0.1 ms on average', () => {
  const heat = new Heat(risingWolf, field(8), { seed: 6 })
  let steps = 0
  const start = performance.now()
  for (; steps < 900 / dt && !heat.done; steps++) heat.update(dt, new Set(), 0)
  const average = (performance.now() - start) / steps
  assert.ok(heat.done)
  assert.ok(average < 0.1, `${average.toFixed(4)} ms per update`)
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
