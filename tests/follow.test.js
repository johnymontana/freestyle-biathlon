import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { lines, makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { cellId, courseLattice } from '../src/relate/lattice.js'
import { line, plan, prepare } from '../src/relate/planner.js'
import { follower, takesFork, targetAt } from '../src/rivals/follow.js'
import { baseline } from '../src/rivals/policy.js'
import { STEP } from '../src/terrain.js'
import { grid } from './grid.js'
import { shootNextTarget } from './race-input.js'

const dt = 1 / 90
const baked = (id) =>
  JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url))).lines
const courses = new Map(lines.map(({ id }) => [id, makeCourse(grid, id)]))

// One rider following `target` to the finish. Returns the race, the steer at every step
// and the forks it entered.
function ride(course, target, options, seed = 1) {
  const steer = follower(target, options)
  const steers = []
  const drive = (rider) => {
    shootNextTarget(rider.race)
    rider.input.steer = steer(rider.race, dt)
    steers.push({ s: rider.input.steer, d: rider.race.d })
  }
  const heat = new Heat(course, [{ id: 'f', name: 'Follower', drive }], { seed })
  const race = heat.riders[0].race
  const entered = []
  let sq = 0
  let n = 0
  for (let k = 0; k < 400 / dt && !heat.done; k++) {
    const before = race.line
    heat.update(dt, new Set(), 0)
    if (race.line && race.line !== before) entered.push(race.line.i)
    // Race pulls x to the centre in the run-in to a range; air is out of the rider's hands.
    const runIn = race.next < 2 && race.stop - race.d < 28
    if (race.phase === 'ski' && !race.air && !runIn) {
      const e = race.lateral - targetAt(target, race.d)
      sq += e * e
      n++
    }
  }
  assert.ok(heat.done, `${course.id} finished`)
  return { race, steers, entered, rms: Math.sqrt(sq / n) }
}

// A planned line through the middle of every forest fork, built from plan() legs.
function throughForks(course) {
  const lattice = courseLattice(course)
  const g = prepare(lattice)
  const fast = { fast: 1, safe: 0, show: 0 }
  const vias = course.glades.map((glade) => {
    const mid = Math.round((Math.ceil(glade.enter / STEP) + Math.floor(glade.exit / STEP)) / 2)
    return lattice.cells.find((c) => c.station === mid && c.lane === 9 + glade.i * 5 + 2).id
  })
  const stops = [cellId(0, 4), ...vias, cellId(lattice.meta.stations - 1, 4)]
  const cells = [stops[0]]
  for (let i = 1; i < stops.length; i++) cells.push(...plan(g, stops[i - 1], stops[i], fast).cells.slice(1))
  return line(lattice, cells)
}

for (const [id, limit] of [
  ['logan-pass', 1.2],
  ['rising-wolf', 1.6],
])
  test(`following the fast line on ${id} stays within ${limit} m RMS`, () => {
    const { rms } = ride(courses.get(id), baked(id).fast)
    assert.ok(rms < limit, `${rms.toFixed(2)} m`)
  })

test('the rider enters every fork its line enters and none that it avoids, on all 14 courses', () => {
  for (const [id, course] of courses) {
    const via = throughForks(course)
    assert.ok(
      course.glades.every((g) => takesFork(via, g)),
      `${id}: the planned line takes every fork`,
    )
    assert.deepEqual(ride(course, via).entered, [0, 1, 2], `${id} through the forks`)
    for (const [profile, target] of Object.entries(baked(id))) {
      const expect = course.glades.filter((g) => takesFork(target, g)).map((g) => g.i)
      assert.deepEqual(ride(course, target).entered, expect, `${id} ${profile}`)
    }
  }
})

test('steer never jumps by more than 0.5 between 1/90 s steps outside fork entries', () => {
  for (const id of ['logan-pass', 'rising-wolf']) {
    const course = courses.get(id)
    for (const target of [baked(id).fast, baked(id).show, throughForks(course)]) {
      const { steers } = ride(course, target)
      for (let i = 1; i < steers.length; i++) {
        if (course.glades.some((g) => Math.abs(steers[i].d - g.enter) < 3)) continue
        const jump = Math.abs(steers[i].s - steers[i - 1].s)
        assert.ok(jump <= 0.5, `${id} at d ${steers[i].d.toFixed(1)}: ${jump.toFixed(2)}`)
      }
    }
  }
})

test('a rider following the show line clears at least as many gates as baseline', () => {
  const persona = { skill: 0.7, risk: 0.5, aggression: 0.5, accuracy: 0.8, flair: 0.5 }
  for (const id of ['logan-pass', 'rising-wolf']) {
    const course = courses.get(id)
    for (const seed of [1, 2, 3]) {
      const heat = new Heat(course, [{ id: 'b', name: 'Baseline', persona, drive: baseline(persona) }], {
        seed,
      })
      for (let k = 0; k < 400 / dt && !heat.done; k++) heat.update(dt, new Set(), 0)
      const { race } = ride(course, baked(id).show, { gates: true }, seed)
      assert.ok(race.gates >= heat.riders[0].race.gates, `${id} seed ${seed}: ${race.gates}`)
    }
  }
  // The baked show line on Rising Wolf passes beside most gates; gate aiming is what takes them.
  const course = courses.get('rising-wolf')
  const plain = ride(course, baked('rising-wolf').show).race.gates
  assert.ok(plain < ride(course, baked('rising-wolf').show, { gates: true }).race.gates, `${plain} plain`)
})

test('a line along the fork side of the piste still avoids forks it does not take', () => {
  for (const id of ['logan-pass', 'rising-wolf', 'garden-wall']) {
    const course = courses.get(id)
    const stations = baked(id).fast.x.length
    // The line hugs whichever side the leg's fork is on, right up to its entry.
    const x = Array.from({ length: stations }, (_, s) => {
      const g = course.glades.find((g) => s * STEP < g.exit) ?? course.glades.at(-1)
      return g.side * 7.5
    })
    const hugging = { x, glade: x.map(() => -1) }
    assert.deepEqual(ride(course, hugging).entered, [], id)
    // A rider told to take every fork does, from the same line.
    assert.deepEqual(ride(course, hugging, { forks: () => true }).entered, [0, 1, 2], id)
  }
})

test('the follower returns 0 in the air and outside the ski phase', () => {
  const course = courses.get('logan-pass')
  const steer = follower(baked('logan-pass').show)
  const race = { phase: 'count', air: null, d: 0, speed: 0, x: 3, v: 0, line: null, next: 0, stop: 600 }
  assert.equal(steer(race, dt), 0)
  // Slew-limited back to 0 from a hard turn once airborne.
  const turning = follower({ x: [9, 9, 9, 9], glade: [-1, -1, -1, -1] })
  const r = {
    phase: 'ski',
    air: null,
    d: 0,
    speed: 20,
    x: 0,
    v: 0,
    line: null,
    next: 0,
    stop: 600,
    items: [],
  }
  r.course = course
  let s = 0
  for (let i = 0; i < 10; i++) s = turning(r, dt)
  assert.ok(s > 0.9)
  r.air = {}
  for (let i = 0; i < 10; i++) s = turning(r, dt)
  assert.equal(s, 0)
})

test('targetAt interpolates between stations and clamps at the ends', () => {
  const target = { x: [0, 2.5, 5], glade: [-1, -1, -1] }
  assert.equal(targetAt(target, 0), 0)
  assert.equal(targetAt(target, 5), 1.25)
  assert.equal(targetAt(target, 5, 10), 3.75)
  assert.equal(targetAt(target, 100), 5)
  assert.equal(targetAt(target, -5), 0)
})

test("inside a range's run-in the follower aims at the rider's range lane, as Race steers", () => {
  const steer = follower({ x: [9, 9, 9, 9], glade: [-1, -1, -1, -1] })
  const near = (rangeLane) => ({
    phase: 'ski',
    air: null,
    next: 0,
    stop: 100,
    d: 90,
    x: 0,
    v: 0,
    speed: 10,
    line: null,
    rangeLane,
  })
  // Many ticks so the slew limit settles on the aim.
  let toward = 0
  for (let i = 0; i < 60; i++) toward = steer(near(4), 1 / 90)
  assert.ok(toward > 0, String(toward))
  const centred = follower({ x: [9, 9, 9, 9], glade: [-1, -1, -1, -1] })
  let held = 1
  for (let i = 0; i < 60; i++) held = centred(near(0), 1 / 90)
  assert.ok(Math.abs(held) < 1e-9, String(held))
})

test('a tactic aim from toward is still pulled through a gate the rider has noticed (#152)', () => {
  for (const id of ['logan-pass', 'rising-wolf']) {
    const course = courses.get(id)
    const line = baked(id).fast
    // An aim far to one side, as an undercut or slingshot might ask, and the same aim with gates.
    const wide = { toward: () => 8 }
    const off = ride(course, line, wide).race.gates
    const on = ride(course, line, { ...wide, gates: true }).race.gates
    assert.ok(on > off, `${id}: ${on} gates with gate aiming, ${off} without`)
    // With toward the rider rides at its aim, not the line, on the main piste.
    const lateral = []
    const steer = follower(line, wide)
    const heat = new Heat(
      course,
      [
        {
          id: 'f',
          name: 'F',
          drive: (r) => {
            shootNextTarget(r.race)
            r.input.steer = steer(r.race, dt)
            if (
              r.race.phase === 'ski' &&
              !r.race.line &&
              !r.race.air &&
              r.race.d > 60 &&
              r.race.stop - r.race.d > 50
            )
              lateral.push(r.race.lateral)
          },
        },
      ],
      { seed: 1 },
    )
    for (let k = 0; k < 60 / dt && !heat.done; k++) heat.update(dt, new Set(), 0)
    const mean = lateral.reduce((a, b) => a + b, 0) / lateral.length
    assert.ok(mean > 5, `${id} rides near its aim: ${mean.toFixed(2)}`)
  }
})
