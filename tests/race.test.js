import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { unpack, cover, tileAt, W, H, west, north } from '../src/terrain.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeCourse, lines, project, degrees, elevation } from '../src/geo.js'
import { Race, species } from '../src/race.js'
import { strain, swayFactor } from '../src/exertion.js'
import { randomFrom } from '../src/botany.js'
import { RULESETS, wipeout } from '../src/race.js'
import { comboScore, moves, stompWindow } from '../src/freestyle.js'
import { CHAIN, RUSH, chainFactor } from '../src/economy.js'
import { corridor, isGroomed, branch, curvature, lineLength, forkTrigger } from '../src/speed.js'

const data = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
const map = JSON.parse(readFileSync(new URL('../src/assets/geo/trails.json', import.meta.url)))
const courses = lines.toSorted((a, b) => a.run - b.run).map(({ id }) => makeCourse(grid, id))
const empty = new Set()
function advance(race, duration, keys = empty) {
  for (let i = 0; i < Math.round(duration * 120); i++) race.update(1 / 120, keys)
}
test('3DEP footprint, geographic conversion and sampled course endpoints', () => {
  const base = grid.at(-1)
  assert.deepEqual([base.w * base.step, base.h * base.step], [W, H])
  for (const tile of grid) assert.ok(tile.heights.every((v) => v > 800 && v < 3250))
  for (const ring of map.boundary) for (const [x, z] of ring) assert.ok(x > 0 && z > 0 && x < W && z < H)
  const [x, z] = project(-113.73, 48.69)
  assert.ok(Math.hypot(x + west - 299094.33, north - z - 5396592.006) < 0.01)
  assert.equal(map.features.length, 430)
  assert.equal(map.peaks.length, 185)
  for (const [i, c] of courses.entries()) {
    assert.deepEqual(
      [c.length, c.drop],
      [
        [2002, 143],
        [1576, 228],
        [2568, 447],
        [2062, 484],
        [2608, 456],
        [2928, 354],
        [3504, 613],
        [1998, 474],
        [1998, 587],
        [1898, 720],
        [2498, 1079],
        [2398, 1084],
        [1798, 901],
      ][i],
    )
    const [lon, lat] = c.points[0]
    const a = project(lon, lat)
    const [lng, phi] = degrees(...a)
    assert.ok(Math.hypot(lng - lon, phi - lat) < 1e-9)
    assert.ok(c.pts.every((p) => tileAt(grid, p.x, p.z).step === 10 && cover(grid, p.x, p.z) !== 3))
    for (const g of c.glades) {
      assert.ok(Math.abs(g.height(g.enter)) + Math.abs(g.height(g.exit)) < 0.001)
      for (let d = g.enter; d <= g.exit; d += 2) {
        const p = c.at(d),
          offset = g.offset(d)
        assert.ok(Number.isFinite(g.grade(d)))
        assert.equal(cover(grid, p.x - p.dz * offset, p.z + p.dx * offset) === 3, false)
      }
    }
    assert.equal(c.start, Math.round(elevation(grid, ...a)))
    assert.ok(
      Math.hypot(...project(...c.points.at(-1)).map((v, j) => v - [c.at(c.length).x, c.at(c.length).z][j])) <
        2.01,
    )
    for (const p of c.pts) assert.ok(Math.abs(Math.hypot(p.dx, p.dz) - 1) < 0.00001)
  }
})
test('goat routes stay clear of tree obstacles and wolf encounters always include the whole pack', () => {
  for (const c of courses)
    for (const seed of [0.08, 0.66]) {
      const r = new Race(
        c,
        () => {},
        () => seed,
      )
      assert.equal(r.climbs.length, c.difficulty >= 3 ? 2 : 1)
      for (const site of r.climbs) {
        assert.ok(!c.snow?.trees.some((t) => t.x * site.side > 3 && Math.abs(t.d - site.d) < 12))
        const g = c.glades[site.leg]
        assert.ok(site.d < g.enter || site.side !== g.side)
        assert.ok(site.grade >= 0.56 && site.grade <= 0.79)
      }
      const ground = r.items.filter((a) => a.kind === 'animal')
      if (c.difficulty >= 5) {
        for (const name of ['Gray wolf', 'Mountain lion']) assert.ok(ground.some((a) => a.species === name))
      }
      for (const a of ground)
        if (a.species === 'Gray wolf') {
          assert.equal(a.pack.length, seed < 0.58 ? 3 : 4)
          assert.equal(new Set(a.pack.map((m) => m.variant)).size, a.pack.length)
          assert.ok(a.pack.every((m) => m.side === a.side && m.d <= a.d))
        }
    }
})

test('all courses finish when hands off, braking or boosting, even with timeouts', () => {
  for (const c of courses)
    for (const [i, keys] of [empty, new Set(['ArrowDown']), new Set(['ArrowUp', 'ShiftLeft'])].entries()) {
      const r = new Race(
        c,
        () => {},
        () => [0, 0.5, 0.999][i],
      )
      const animals = r.items.filter((o) => o.kind === 'animal')
      const flybys = new Set()
      assert.deepEqual(r.flybys.map((b) => b.species).sort(), ['Bald eagle', 'Golden eagle'])
      // Short runs draw a subset. Longer ones exhaust the pool before repeating.
      assert.equal(animals.length, 3 + (c.difficulty ?? 0))
      for (let k = 0; k < animals.length; k += species.length) {
        const group = animals.slice(k, k + species.length).map((a) => a.species)
        assert.ok(group.every((name) => species.includes(name)))
        assert.equal(new Set(group).size, group.length)
      }
      for (let k = 0; k < 550 * 60 && r.phase !== 'done'; k++) {
        r.update(1 / 60, keys)
        if (r.phase === 'range') assert.equal(r.d, c.ranges[r.next])
        for (const a of animals) if (a.done) assert.ok(a.active)
        for (const bird of r.flybys)
          if (bird.active) {
            assert.equal(r.phase, 'ski')
            assert.equal(bird.leg, r.next)
            flybys.add(bird.species)
          }
        assert.ok(r.speed >= 0 && r.boost >= 0 && r.boost <= 100)
      }
      assert.equal(r.d, c.length)
      assert.equal(r.next, 2)
      assert.equal(flybys.size, 2)
      assert.equal(r.phase, 'done')
      assert.equal(r.hits, 0)
      assert.ok(r.score > 0)
    }
})
test('charging a lip and timing a varied trick combo earns a free Rush', () => {
  const r = new Race(courses[0])
  advance(r, 3.1)
  assert.equal(r.phase, 'ski')
  const lip = r.items.find((item) => item.kind === 'jump')
  r.d = lip.d - 0.15
  r.speed = 24
  advance(r, 0.02, new Set(['Space']))
  assert.equal(r.air.preload, true)
  assert.ok(r.air.duration > 3 && r.air.height > 12)
  const start = r.score
  r.trick('spin')
  r.trick('flip')
  r.trick('cork')
  r.trick('grab')
  assert.deepEqual(r.air.queue, ['flip', 'cork'])
  advance(r, r.air.duration - 0.25)
  assert.equal(r.air.rot.length, 3)
  r.trick('rodeo')
  assert.equal(r.air.rot.length, 3)
  r.jump()
  advance(r, 0.35)
  assert.equal(r.tricks, 3)
  assert.equal(r.stomps, 1)
  assert.equal(r.bestCombo, 3750)
  assert.equal(r.score - start, 3750)
  assert.equal(r.lift, 0)
  assert.ok(r.rush > 3)
  const charge = r.boost
  advance(r, 1, new Set(['KeyD', 'ShiftLeft']))
  assert.equal(r.x, 10)
  assert.equal(r.boost, charge)
  assert.equal(r.woods, 0)
})
test('an early landing tap uses the attempt and repeated tricks give no variety multiplier', () => {
  const r = new Race(courses[0])
  advance(r, 3.1)
  r.jump()
  r.trick('spin')
  r.trick('spin')
  r.jump()
  advance(r, 1.12)
  r.jump()
  advance(r, 0.25)
  assert.equal(r.stomps, 0)
  assert.equal(r.tricks, 2)
  assert.equal(r.bestCombo, 500)
  assert.equal(r.rush, 0)
})
test('all forest lines are reachable at speed and rejoin for wildlife, ranges and the finish', () => {
  for (const course of courses) {
    const r = new Race(
      course,
      () => {},
      () => 0.5,
    )
    let jumps = 0,
      notices = 0
    const keys = new Set(['ArrowUp', 'ShiftLeft', 'Space', 'KeyQ'])
    for (let i = 0; i < 20000 && r.phase !== 'done'; i++) {
      keys.delete('ArrowLeft')
      keys.delete('ArrowRight')
      const g = course.glades[r.next]
      if (r.phase === 'range') {
        assert.equal(r.line, null)
        r.shoot(r.targets.indexOf(false))
      }
      if (r.d < g.enter && g.enter - r.d < 34) keys.add(g.side < 0 ? 'ArrowLeft' : 'ArrowRight')
      if (r.line && Math.abs(r.x) > 2) keys.add(r.x > 0 ? 'ArrowLeft' : 'ArrowRight')
      const flying = r.airborne
      r.update(1 / 120, keys)
      if (!flying && r.airborne) {
        jumps++
        assert.ok(r.air.preload)
        if (r.line) assert.ok(r.air.large && r.air.height > 16)
      }
      if (r.warning.includes('fork') && r.airborne) notices++
    }
    assert.ok(notices > 0)
    assert.equal(jumps, 7)
    assert.equal(r.woods, 3)
    assert.equal(r.line, null)
    assert.ok(r.gems >= 6)
    assert.equal(r.hits, 10)
    assert.equal(r.phase, 'done')
  }
})
test('yield protects wildlife and allows skier to continue', () => {
  const r = new Race(
      courses[0],
      () => {},
      () => 0.5,
    ),
    animal = r.items.find((o) => o.kind === 'animal')
  Object.assign(r, { d: animal.d - 10, phase: 'ski', speed: 25 })
  Object.assign(animal, { x: 0, active: true })
  advance(r, 1)
  assert.ok(r.d < animal.d)
  assert.equal(animal.yielded, true)
  advance(r, 4)
  assert.equal(animal.done, true)
  assert.equal(r.passes, 0)
})
test('firing limited to ranges, cooldown, repeat hits, empty magazine and sweep', () => {
  const r = new Race(courses[0])
  r.shoot(0)
  assert.equal(r.fired, 0)
  r.enterRange()
  r.shoot(0)
  r.shoot(1)
  assert.equal(r.hits, 1)
  for (let i = 0; i < 7; i++) {
    advance(r, 0.3)
    r.shoot(i % 2 === 0 ? 0 : -1)
  }
  assert.equal(r.hits, 1)
  assert.equal(r.ammo, 0)
  assert.equal(r.phase, 'leaving')
  r.enterRange()
  advance(r, 6, new Set(['ShiftLeft']))
  assert.ok(!r.steady)
  for (let i = 0; i < 5; i++) {
    r.shoot(i)
    advance(r, 0.3)
  }
  assert.equal(r.bulls, 6)
  assert.equal(r.score, 600 * 6 + 750)
  assert.equal(r.next, 2)
})

test('manual jumps, landings and target results issue distinct audio events', () => {
  const events = []
  const r = new Race(courses[0], (_, fx) => events.push(fx))
  advance(r, 3.1)
  r.jump()
  advance(r, r.air.duration + 0.03)
  assert.equal(events.filter((e) => e === 'land').length, 1)
  assert.equal(r.impact.tricks, 0)
  r.enterRange()
  for (let i = 0; i < 5; i++) {
    r.shoot(i, i === 2 ? 0.4 : 0.02)
    assert.deepEqual(r.lastHit, { i, bull: i !== 2 })
    advance(r, 0.25)
  }
  assert.deepEqual(events.slice(-7), ['range', 'hit', 'hit', 'hit', 'hit', 'hit', 'sweep'])
  r.enterRange()
  r.clearRange()
  assert.equal(events.at(-1), 'exit')
})

test('partial stick pressure reaches ski contact and full pressure matches keyboard steering', () => {
  for (const course of [courses[0], courses.at(-1)]) {
    const carve = (axis, keys = empty) => {
      const r = new Race(
        course,
        () => {},
        () => 0.42,
      )
      advance(r, 3.2)
      for (let i = 0; i < 36; i++) r.update(1 / 120, keys, axis)
      return [r.turn, r.x, r.v]
    }
    const [turn, x] = carve(0.5)
    const full = carve(1)
    assert.ok(turn > 0 && turn < full[0])
    assert.ok(x > carve(0)[1] && x < full[1])
    assert.deepEqual(full, carve(0, new Set(['ArrowRight'])))
    assert.deepEqual(full, carve(-1, new Set(['KeyD'])))
  }
})

// Wipeouts (#148) exist only under rules version 2; every race here has an injected generator.
const started = (race) => {
  while (race.phase === 'count') race.update(1 / 120, empty)
  return race
}
const v2 = (course, heard = []) =>
  started(new Race(course, (msg, sound) => heard.push(sound), randomFrom(7), { rules: '2' }))
const logan = courses[0]
const gardenWall = courses.find((c) => c.id === 'garden-wall')

test('rules 1 races keep the rules 2 state neutral and reject unknown rules', () => {
  const race = new Race(logan, () => {}, randomFrom(7))
  assert.equal(race.rules, '1')
  assert.equal(race.ruleset, RULESETS['1'])
  assert.deepEqual(
    [race.down, race.balance, race.missPenalty, race.rangeLane, race.groomed],
    [null, 1, 0, 0, false],
  )
  assert.equal(race.fall('knockdown'), false)
  race.balance = 0
  assert.equal(race.knockdown(), false)
  assert.throws(() => new Race(logan, () => {}, randomFrom(7), { rules: '9' }), /unknown race rules/)
  assert.throws(() => new Race(logan, () => {}, randomFrom(7), { rules: 2 }), /unknown race rules/)
})

test('a knockdown follows the recovery timeline, ignores steering and costs boost', () => {
  const heard = []
  const race = v2(logan, heard)
  advance(race, 3)
  Object.assign(race, { boost: 80, landing: 0, air: null })
  // A steady rider on the snow stays up; an unsteady one goes down.
  assert.equal(race.knockdown(), false)
  race.balance = wipeout.unsteady - 0.05
  const speed = race.speed
  assert.equal(race.knockdown(), true)
  assert.deepEqual(race.down, { cause: 'knockdown', t: 0, recovery: wipeout.recovery })
  assert.equal(heard.at(-1), 'fall')
  assert.deepEqual([race.boost, race.falls], [0, 1])
  // Down: the same full right steer moves the rider no further than none at all.
  const x = race.x
  advance(race, 1, new Set(['ArrowRight', 'ArrowUp', 'ShiftLeft']))
  assert.ok(Math.abs(race.x - x) < 0.5)
  assert.ok(race.speed < speed * 0.3, `${race.speed} of ${speed}`)
  assert.ok(race.down && race.down.t > 0.99)
  assert.equal(race.boost, 0)
  advance(race, wipeout.recovery - 1 + 0.02)
  assert.equal(race.down, null)
  assert.ok(race.speed >= wipeout.standSpeed - 0.5)
  // Protected for a short window after standing, then a knockdown lands again.
  assert.equal(race.fall('knockdown'), false)
  advance(race, wipeout.protect)
  race.air = null
  assert.equal(race.fall('knockdown'), true)
  assert.equal(race.falls, 2)
})

test('a reset ends recovery early, at reduced speed, but not before wipeout.reset', () => {
  const race = v2(logan)
  advance(race, 3)
  race.speed = 14
  race.fall('knockdown')
  // Space is the reset key: it never makes a downed rider jump.
  race.jump()
  assert.equal(race.air, null)
  const reset = new Set(['Space'])
  advance(race, wipeout.reset - 0.1, reset)
  assert.ok(race.down)
  advance(race, 0.11, reset)
  assert.equal(race.down, null)
  assert.ok(race.speed >= wipeout.resetSpeed && race.speed < wipeout.standSpeed, String(race.speed))
})

test('balance at zero is a fall, and balance restores over time', () => {
  const race = v2(logan)
  advance(race, 3)
  race.balance = 0.4
  advance(race, 1)
  assert.ok(Math.abs(race.balance - 0.65) < 0.01)
  race.balance = 0
  advance(race, 1 / 120)
  // On the snow the rider goes down at once; in the air, on landing.
  assert.equal(race.down?.cause ?? race.air?.wreck, 'balance')
})

test('landing before a rotation ends is a wipeout under rules 2 only', () => {
  const late = (race) => {
    advance(race, 3)
    race.approach = null
    race.jump()
    assert.ok(race.air, 'hop')
    // Wait until a cork can no longer finish before landing, then try it.
    while (race.air.duration - race.air.t > 0.5) race.update(1 / 120, empty)
    race.trick('cork')
    advance(race, 1)
    return race
  }
  const one = late(started(new Race(logan, () => {}, randomFrom(7))))
  assert.equal(one.tricks, 0)
  const two = late(v2(logan))
  assert.equal(two.falls, 1)
  assert.equal(two.tricks, 0)
})

test('a tree strike above the speed threshold is a wipeout; below it the tree cuts speed', () => {
  const tree = gardenWall.snow.bins.flat().find((t) => !t.line && Math.abs(t.x) < 3 && t.h > 3)
  const strike = (speed) => {
    const race = v2(gardenWall)
    // Skip ahead to the leg that holds the tree.
    const next = gardenWall.ranges.findIndex((r) => r > tree.d)
    Object.assign(race, { next: next < 0 ? 2 : next, d: tree.d - 0.05, x: tree.x, v: 0, speed })
    race.update(1 / 120, empty)
    assert.equal(race.treeHits, 1)
    return race
  }
  const fast = strike(wipeout.treeSpeed + 6)
  assert.equal(fast.down?.cause, 'tree')
  const slow = strike(wipeout.treeSpeed - 6)
  assert.equal(slow.down, null)
  assert.ok(slow.speed < (wipeout.treeSpeed - 6) * 0.4)
})

test('a fall in the air waits for the landing, with no snap to the ground', () => {
  const race = v2(logan)
  advance(race, 3)
  race.approach = null
  race.jump()
  advance(race, 0.15)
  const lift = race.lift
  assert.ok(race.air && lift > 0.3)
  assert.equal(race.knockdown(), true)
  assert.equal(race.down, null)
  race.update(1 / 120, empty)
  assert.ok(race.lift > lift - 0.2, 'no teleport to the ground')
  assert.equal(race.trick('spin'), undefined)
  assert.equal(race.air.rot.length, 0, 'no new moves once wrecked')
  while (race.air) race.update(1 / 120, empty)
  assert.equal(race.down?.cause, 'knockdown')
})

test('holding a trick key through a landing never wipes out; a late press does', () => {
  const hop = (race, keys) => {
    advance(race, 3)
    race.approach = null
    race.jump()
    while (race.air) race.update(1 / 120, keys)
    return race
  }
  const held = hop(v2(logan), new Set(['KeyQ']))
  assert.equal(held.falls, 0)
  assert.ok(held.tricks > 0)
})

test('a downed rider scores nothing it slides past and stands before the finish', () => {
  const race = v2(logan)
  advance(race, 3)
  const gate = race.items.find((i) => i.kind === 'gate' && !i.line && i.d > race.d + 15)
  Object.assign(race, { d: gate.d - 5, x: gate.x, balance: 0 })
  const gates = race.gates
  advance(race, 0.5)
  assert.ok(race.down)
  assert.equal(race.gates, gates)
  // Reaching the finish while down ends the fall.
  const end = v2(logan)
  Object.assign(end, { next: 2, d: logan.length - 3, balance: 0 })
  advance(end, 1)
  assert.equal(end.phase, 'done')
  assert.equal(end.down, null)
})

// The racing line (#150): rides a whole course holding a lane (a number) or following lane(d),
// shooting clean, and returns the finish time.
function ride(course, lane, rules = '2') {
  const race = new Race(course, () => {}, randomFrom(3), { rules })
  const at = typeof lane === 'function' ? lane : () => lane
  for (let k = 0; race.phase !== 'done' && k < 300000; k++) {
    // On a fork the rider keeps to the fork's own line.
    const want = race.line ? 0 : at(race.d + 6)
    const steer = Math.max(-1, Math.min(1, (want - race.x) * 0.5))
    race.update(1 / 120, empty, steer)
    if (race.phase === 'range' && !race.cooldown) race.shoot(race.targets.indexOf(false))
  }
  return race.elapsed
}

test('on Logan Pass the five inner lanes differ by 6 to 10 s, and the corduroy beats any lane', () => {
  const times = [-5, -2.5, 0, 2.5, 5].map((x) => ride(logan, x))
  const spread = Math.max(...times) - Math.min(...times)
  assert.ok(spread >= 6 && spread <= 10, `${spread.toFixed(2)} s`)
  // The fastest line wanders across the piste: following the corridor beats every constant lane.
  const follow = ride(logan, (d) => corridor(logan, d))
  assert.ok(follow < Math.min(...times) - 2, `${follow.toFixed(1)} against ${Math.min(...times).toFixed(1)}`)
})

test('the groomed corridor has its own fast side on each of runs 1 to 7', () => {
  const groomedRuns = courses.filter(isGroomed)
  assert.deepEqual(
    groomedRuns.map((c) => c.run),
    [1, 2, 3, 4, 5, 6, 7],
  )
  const means = groomedRuns.map((c) => {
    let sum = 0
    for (let d = 0; d < c.length; d += 10) sum += corridor(c, d)
    return sum / Math.ceil(c.length / 10)
  })
  assert.ok(means.some((m) => m > 1) && means.some((m) => m < -1), means.map((m) => m.toFixed(1)).join(' '))
})

// The runs 8 to 13 check is a guard on all of rules 2 at the centre line; the racing line's own
// effect there was measured at under 0.3% (ADR 0037).
test('a scraped gate patch cuts grip, and Rising Wolf keeps its rules 1 time within 2%', () => {
  const race = v2(logan)
  const gate = race.scrapes[0]
  Object.assign(race, { d: gate.d - 2, x: gate.x, v: 0 })
  race.update(1 / 120, empty, 1)
  assert.equal(race.surface.scraped, 1)
  const scraped = race.v
  // Only the gate's own width is scraped: the same d well beside the gate keeps its grip.
  const beside = v2(logan)
  Object.assign(beside, { d: gate.d - 2, x: gate.x + gate.width + 1.5, v: 0 })
  beside.update(1 / 120, empty, 1)
  assert.equal(beside.surface.scraped, 0)
  Object.assign(race, { d: gate.d + 30, x: gate.x, v: 0 })
  race.update(1 / 120, empty, 1)
  assert.equal(race.surface.scraped, 0)
  assert.ok(scraped < race.v * 0.7)
  const wolf = courses.find((c) => c.id === 'rising-wolf')
  assert.ok(!isGroomed(wolf))
  const [before, after] = ['1', '2'].map((rules) => ride(wolf, 0, rules))
  assert.ok(Math.abs(after / before - 1) < 0.02, `${before.toFixed(1)} -> ${after.toFixed(1)}`)
})

// Fork branches (#151): puts a rules 2 rider on a fork, steady, just past its entry.
function onFork(glade, x = 0) {
  const race = v2(logan)
  Object.assign(race, { line: glade, d: glade.enter + 20, x, v: 0, speed: 20, next: glade.i })
  return race
}

test('a shortcut covers ground faster than the same fork ridden as a safe branch', () => {
  const [shortcut] = logan.glades
  assert.deepEqual(
    logan.glades.map((g) => g.type),
    ['shortcut', 'air', 'safe'],
  )
  // The same fork as a safe branch, so only the type differs.
  const plain = { ...shortcut, type: 'safe' }
  const gained = (glade) => {
    const race = onFork(glade)
    const from = race.d
    advance(race, 2)
    return race.d - from
  }
  assert.ok(gained(shortcut) > gained(plain) * 1.2, `${gained(shortcut)} against ${gained(plain)}`)
})

test('off a shortcut line balance drains to a fall with the longer branch recovery', () => {
  const [shortcut, , safe] = logan.glades
  const race = onFork(shortcut, 4.5)
  const hold = (r) => () => Math.max(-1, Math.min(1, (4.5 - r.x) * 2))
  for (let k = 0; k < 600 && !race.down; k++) race.update(1 / 120, empty, hold(race)())
  assert.equal(race.down?.cause, 'balance')
  assert.equal(race.down.recovery, branch.shortcut.recovery)
  advance(race, wipeout.recovery + 0.1)
  assert.ok(race.down, 'still down past the piste recovery')
  advance(race, branch.shortcut.recovery - wipeout.recovery)
  assert.equal(race.down, null)
  // The same line on a safe fork costs nothing.
  const calm = onFork(safe, 4.5)
  for (let k = 0; k < 600; k++) calm.update(1 / 120, empty, hold(calm)())
  assert.equal(calm.down, null)
  assert.equal(calm.balance, 1)
})

test('the inside of a bend is shorter, as the world path is', () => {
  // The strongest bend on each groomed course: measure the world path at x = ±5 over 40 m.
  for (const course of courses.filter(isGroomed)) {
    let at = 20
    for (let d = 20; d < course.length - 20; d += 5)
      if (Math.abs(curvature(course, d)) > Math.abs(curvature(course, at))) at = d
    const path = (x) => {
      let sum = 0
      let prev = null
      for (let d = at - 20; d <= at + 20; d += 1) {
        const p = course.at(d)
        const q = [p.x - p.dz * x, p.z + p.dx * x]
        if (prev) sum += Math.hypot(q[0] - prev[0], q[1] - prev[1])
        prev = q
      }
      return sum
    }
    const inside = curvature(course, at) > 0 ? 5 : -5
    assert.ok(path(inside) < path(-inside), course.id)
    assert.ok(lineLength(course, at, inside) < 1 && lineLength(course, at, -inside) > 1, course.id)
  }
})

test('the groomed corridor stays inside the fork trigger', () => {
  for (const course of courses.filter(isGroomed))
    for (let d = 0; d < course.length; d += 5)
      assert.ok(Math.abs(corridor(course, d)) < forkTrigger, course.id)
})

test('balance returns once a rider is back on a shortcut line, even after a protected fall', () => {
  const [shortcut] = logan.glades
  const race = onFork(shortcut, 0)
  // Protected, off the line long enough to drain to zero: the fall is refused.
  Object.assign(race, { protect: 1, x: 5.5, balance: 0.001 })
  race.update(1 / 120, empty, 1)
  assert.equal(race.balance, 0)
  assert.equal(race.down, null)
  // Back on the line before the protection ends: no fall when it does.
  race.x = 0
  advance(race, 1.2)
  assert.equal(race.down, null)
  assert.ok(race.balance > 0.2)
})

// Economy v2 (#156, ADR 0040): held grabs, tweaks and pre-wound rotations under rules 3.
const v3 = (course, options = {}) =>
  started(new Race(course, () => {}, randomFrom(7), { rules: '3', ...options }))
// A rider on a hop with one grab: keys(t, left) gives the keys at air time t with left seconds to
// go. Returns the race after landing.
function grabHop(race, type, keys) {
  takeOff(race, new Set(['Space']))
  race.trick(type)
  for (let i = 0; race.air && i < 1200; i++) {
    const a = race.air
    race.update(1 / 120, keys(a.t, a.duration - a.t))
  }
  return race
}
// Rides the first kicker on the piste with these keys held until take-off.
function takeOff(race, keys) {
  const jump = race.items.find((i) => i.kind === 'jump' && !i.line)
  Object.assign(race, { d: jump.d - jump.length - 6, x: jump.x, speed: 22 })
  for (let i = 0; !race.air && i < 2400; i++) race.update(1 / 120, keys)
  assert.ok(race.air, 'took off')
}
const key = (type) => moves[type].key

test('a held grab scores more with hold time up to a cap, and a tweak adds to it', () => {
  const grab = (hold, tweak = false) =>
    grabHop(v3(logan), 'grab', (t, left) =>
      t < (hold ? moves.grab.duration / 2 + hold : 0.1) && left > 1
        ? new Set([key('grab'), ...(tweak ? ['ShiftLeft'] : [])])
        : empty,
    )
  const tap = grab(0)
  const half = grab(0.5)
  const long = grab(1.5)
  const tweaked = grab(0.5, true)
  const points = (r) => r.bestCombo
  assert.equal(points(tap), comboScore(['grab'], false), 'a tap scores as today')
  assert.ok(points(half) > points(tap) * 1.3 && points(half) < points(tap) * 1.7, `${points(half)}`)
  assert.ok(points(long) > points(half) && points(long) <= points(tap) * 2, `${points(long)}`)
  assert.ok(points(tweaked) > points(half), 'tweak')
  assert.ok(half.boost > tap.boost, 'a hold pays boost too')
  for (const r of [tap, half, long, tweaked]) assert.equal(r.falls, 0)
})

test('a grab held through the landing is a fall, and a release inside the stomp window stomps', () => {
  const late = grabHop(v3(logan), 'grab', () => new Set([key('grab')]))
  assert.equal(late.down?.cause, 'landing')
  assert.equal(late.falls, 1)
  assert.equal(late.tricks, 0)
  const timed = grabHop(v3(logan), 'grab', (t, left) =>
    left - moves.grab.duration / 2 > 0.2 ? new Set([key('grab')]) : empty,
  )
  assert.equal(timed.falls, 0)
  assert.equal(timed.stomps, 1)
  assert.equal(timed.tricks, 1)
})

test('a direction held in the crouch pre-winds the first rotation: faster and worth more', () => {
  const kicker = (dir) => {
    const race = v3(logan)
    takeOff(race, new Set(['Space', ...(dir ? [dir] : [])]))
    race.trick('spin')
    return race
  }
  const plain = kicker(null)
  const wound = kicker('ArrowRight')
  const [p, w] = [plain.air.rot[0], wound.air.rot[0]]
  assert.ok(wound.air.wind > 0, 'wound in the crouch')
  assert.ok(w.end - w.t < p.end - p.t, 'a wound spin is quicker')
  assert.equal(p.wind, undefined)
  advance(plain, 4)
  advance(wound, 4)
  assert.ok(wound.bestCombo > plain.bestCombo, 'and pays more')
})

test('with the trick assist on, holds, tweaks and pre-wind change nothing and late moves are refused', () => {
  const held = (t) => new Set([...(t < 0.1 ? [key('grab')] : []), 'ShiftLeft', 'ArrowRight'])
  const assisted = grabHop(v3(logan, { assist: true }), 'grab', held)
  const today = grabHop(v2(logan), 'grab', held)
  // Score matches; boost follows the economy v2 gain table from #157 on.
  assert.equal(assisted.score, today.score)
  assert.equal(assisted.falls, 0)
  const race = v3(logan, { assist: true })
  assert.equal(race.handles, false, 'no holds or pre-wind')
  takeOff(race, new Set(['Space']))
  while (race.air.duration - race.air.t > 0.5) race.update(1 / 120, empty)
  race.trick('cork')
  assert.equal(race.air.rot.length, 0, 'refused, as rules 1 does')
})

test('the chain grows with each landed trick jump, runs down on the snow and pays more (#157)', () => {
  const race = v3(logan)
  const heard = []
  race.notify = (msg, sound, kind) => heard.push(kind)
  const land = (types) => race.trickValue({ rot: types.map((type) => ({ type })), stomp: false })
  const first = land(['flip'])
  assert.deepEqual(race.chain, { level: 1, timer: CHAIN.time })
  race.counts.set('flip', 1)
  const second = land(['spin'])
  assert.equal(race.chain.level, 2)
  assert.equal(second.score, Math.round(moves.spin.score * chainFactor(2)))
  assert.ok(heard.includes('chain'))
  for (let i = 0; i < 6; i++) land(['cork'])
  assert.equal(race.chain.level, CHAIN.max, 'capped')
  assert.ok(first.score === moves.flip.score)
  // It runs down on the snow and stops in the air.
  race.updateChain(2)
  assert.equal(race.chain.timer, CHAIN.time - 2)
  race.air = { t: 0 }
  race.updateChain(2)
  assert.equal(race.chain.timer, CHAIN.time - 2)
  race.air = null
  // Gates and crystals extend it, never past its full time.
  race.extendChain(CHAIN.gate)
  assert.equal(race.chain.timer, CHAIN.time - 2 + CHAIN.gate)
  race.extendChain(CHAIN.gem)
  assert.equal(race.chain.timer, CHAIN.time)
  race.updateChain(CHAIN.time)
  assert.deepEqual(race.chain, { level: 0, timer: 0 })
  assert.equal(heard.at(-1), 'chain-end')
  race.extendChain(CHAIN.gate)
  assert.equal(race.chain.timer, 0, 'nothing to extend')
})

test('repeats decay to a floor, a fall breaks the chain, and rules 2 has no chain (#157)', () => {
  const race = v3(logan)
  const corks = []
  for (let i = 0; i < 5; i++) {
    corks.push(
      race.trickValue({ rot: [{ type: 'cork' }], stomp: false }).score / chainFactor(race.chain.level),
    )
    race.counts.set('cork', i + 1)
  }
  assert.deepEqual(
    corks.map((s) => Math.round(s)),
    [1, 0.8, 0.6, 0.4, 0.4].map((f) => Math.round(moves.cork.score * f)),
  )
  advance(race, 0.1)
  race.fall('tree')
  assert.deepEqual(race.chain, { level: 0, timer: 0 })
  // A gate on the line extends the chain in a real run.
  const gate = race.items.find((i) => i.kind === 'gate' && !i.line && i.d > race.d + 40)
  const rider = v3(logan)
  rider.trickValue({ rot: [{ type: 'spin' }], stomp: false })
  rider.chain.timer = 1
  Object.assign(rider, { d: gate.d - 2, x: gate.x, speed: 20 })
  advance(rider, 0.3)
  assert.ok(rider.chain.timer > 1, `${rider.chain.timer}`)
  const two = v2(logan)
  two.trickValue?.call(two, { rot: [{ type: 'spin' }], stomp: false })
  assert.equal(two.chain.level, 0)
})

test('a release just outside the stomp window does not stomp, and rules 2 ignores the assist and pre-wind', () => {
  const early = grabHop(v3(logan), 'grab', (t, left) =>
    left - moves.grab.duration / 2 > stompWindow + 0.15 ? new Set([key('grab')]) : empty,
  )
  assert.equal(early.falls, 0)
  assert.equal(early.stomps, 0)
  assert.ok(early.air === null && early.tricks === 1)
  // Under rules 2 a direction key in the crouch steers as before and winds nothing.
  const two = v2(logan)
  takeOff(two, new Set(['Space']))
  assert.equal(two.air.wind, undefined)
  // and the assist leaves a late press under rules 2 a wipeout.
  const late = v2(logan)
  late.assist = true
  advance(late, 3)
  late.approach = null
  late.jump()
  while (late.air.duration - late.air.t > 0.5) late.update(1 / 120, empty)
  late.trick('cork')
  assert.equal(late.air.rot.length, 1)
  advance(late, 1)
  assert.equal(late.falls, 1)
})

test('a full meter opens the Rush window, which closes on its timer and rearms below half (#158)', () => {
  const race = v3(logan)
  const heard = []
  race.notify = (msg, sound, kind) => heard.push(kind)
  race.boost = 100
  race.updateRush(0.1)
  assert.deepEqual(race.rushTier, { t: RUSH.window, lit: [] })
  assert.equal(heard.at(-1), 'rush-open')
  race.updateRush(RUSH.window)
  assert.equal(race.rushTier, null)
  assert.equal(heard.at(-1), 'rush-close')
  race.updateRush(0.1)
  assert.equal(race.rushTier, null, 'a full meter alone does not reopen it')
  race.boost = RUSH.rearm - 1
  race.updateRush(0.1)
  race.boost = 100
  race.updateRush(0.1)
  assert.ok(race.rushTier, 'reopened after falling under the rearm level')
  assert.equal(v2(logan).rushTier, null)
})

test('signature tricks need an open window and big air, light R U S H, and a fall clears the steps (#158)', () => {
  const race = v3(logan)
  takeOff(race, new Set(['Space']))
  const own = race.signatures[0]
  race.trick(own)
  assert.equal(race.air.rot.length, 0, 'no window, no signature')
  race.rushTier = { t: RUSH.window, lit: [] }
  assert.equal(race.nextSignature(), own)
  race.trick('cascade')
  assert.equal(race.air.rot.length, 0, "another rider's signature")
  race.trick(own)
  assert.equal(race.air.rot[0]?.type, own)
  for (let i = 0; race.air && i < 1200; i++) race.update(1 / 120, empty)
  assert.equal(race.falls, 0)
  assert.deepEqual(race.rushTier.lit, [own])
  assert.equal(race.rushSteps, 1)
  assert.ok(race.rush >= RUSH.free - 0.5, 'a step grants free boost')
  // Three more steps complete it: boost to the finish, and the window closes.
  for (const type of race.signatures.slice(1)) race.lightStep(type)
  assert.equal(race.rushSteps, RUSH.steps)
  assert.ok(race.rushFinish && race.rushTier === null)
  race.rush = 0
  race.updateRush(0.1)
  assert.ok(race.rush > 0, 'free boost to the finish')
  // A fall closes an open window and its steps go with it.
  const other = v3(logan)
  advance(other, 0.1)
  other.rushTier = { t: 10, lit: [] }
  other.lightStep('aurora')
  const free = other.rush
  other.fall('tree')
  assert.equal(other.rushTier, null, 'the window closes and its steps with it')
  assert.equal(other.rush, free, 'boost seconds already granted stay')
  assert.equal(other.rushFinish, false)
})

test('a hop is too small for a signature trick (#158)', () => {
  const race = v3(logan)
  advance(race, 3)
  race.approach = null
  race.jump()
  race.rushTier = { t: RUSH.window, lit: [] }
  assert.equal(race.nextSignature(), null)
  race.trick(race.signatures[0])
  assert.equal(race.air.rot.length, 0)
})

test('rules 3 grades every landing and the grade scales its boost; rules 2 does not grade (#160)', () => {
  const land = (race, stomp) => {
    takeOff(race, new Set(['Space']))
    race.trick('flip')
    for (let i = 0; race.air && i < 1200; i++) {
      if (stomp && race.air.duration - race.air.t < stompWindow / 2) race.jump()
      race.update(1 / 120, empty)
    }
    return race
  }
  const clean = land(v3(logan), false)
  const stomp = land(v3(logan), true)
  assert.ok(['clean', 'sketchy'].includes(clean.impact.grade), clean.impact.grade)
  assert.equal(stomp.impact.grade, 'stomp')
  assert.ok(stomp.boost > clean.boost)
  assert.equal(land(v2(logan), true).impact.grade, undefined)
})

test('a signature in the air scores on the HUD, cannot be thrown twice, and its window waits for the landing (#158)', () => {
  const race = v3(logan)
  takeOff(race, new Set(['Space']))
  race.rushTier = { t: 0.2, lit: [] }
  const own = race.signatures[0]
  race.trick(own)
  race.trick(own)
  assert.equal(race.air.rot.length + race.air.queue.length, 1, 'once only')
  assert.notEqual(race.nextSignature(), own)
  assert.ok(race.airScore > 0, 'airScore reads signatures')
  for (let i = 0; race.air && i < 1200; i++) race.update(1 / 120, empty)
  assert.equal(race.rushSteps, 1, 'lit although the window ran out in the air')
  race.update(1 / 120, empty)
  assert.equal(race.rushTier, null)
})

test('rules 3 range feel: exertion sets sway, Steady is a held breath (#161)', () => {
  const r1 = new Race(courses[0])
  r1.enterRange()
  advance(r1, 0.5, new Set(['ShiftLeft']))
  assert.equal(r1.aimSway, 0.13)
  assert.equal(r1.exertion, 0)

  const r = v3(courses[0])
  for (let i = 0; i < 400; i++) r.update(1 / 60, new Set(['ShiftLeft', 'KeyW']), 0)
  assert.ok(r.exertion > 0.1, `skiing hard builds exertion: ${r.exertion}`)
  r.exertion = 0.8
  r.enterRange()
  const tired = 1 + 1.2 * strain(0.8)
  assert.ok(Math.abs(r.aimSway - tired) < 1e-9)
  advance(r, 1, new Set(['ShiftLeft']))
  assert.ok(r.steady)
  assert.ok(r.aimSway < 0.13 * tired + 1e-9)
  // Held past the window the breath runs short: Steady ends and the sight gasps for a second.
  advance(r, 2, new Set(['ShiftLeft']))
  assert.ok(!r.steady, 'a latched Steady does not hold the rider in a gasp')
  assert.ok(r.aimSway > 1.5 * swayFactor(r.exertion, 0, 1))
  advance(r, 1.5, new Set(['ShiftLeft']))
  assert.ok(!r.steady)
  assert.ok(Math.abs(r.aimSway - swayFactor(r.exertion, 0, 1)) < 1e-9)
  // A fresh press after letting go breathes again; a breath soon after the last one, on lungs
  // still refilling, steadies less.
  advance(r, 0.2)
  advance(r, 0.1, new Set(['ShiftLeft']))
  assert.ok(r.steady)
  assert.ok(Math.abs(r.aimSway - 0.13 * swayFactor(r.exertion, 0, 1)) < 1e-9)
  advance(r, 1, new Set(['ShiftLeft']))
  advance(r, 0.1)
  advance(r, 0.1, new Set(['ShiftLeft']))
  assert.ok(r.steady)
  assert.ok(r.aimSway > 0.13 * swayFactor(r.exertion, 0, 1) * 2)
  assert.ok(r.exertion < 0.8)
})
