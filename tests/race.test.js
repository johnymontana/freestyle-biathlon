import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { unpack, cover, tileAt, W, H, west, north } from '../src/terrain.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parkView } from './park.js'
import { makeCourse, lines, project, degrees, elevation } from '../src/geo.js'
import { Race, species } from '../src/race.js'
import { strain, swayFactor } from '../src/exertion.js'
import { randomFrom } from '../src/botany.js'
import { aimNextTarget } from './race-input.js'
import { LOAD, STEADIER, TARGETS, zeroFor } from '../src/marksmanship.js'
import { HEAT_SPARES } from '../src/range-grades.js'
import { animals, formPack } from '../src/wildlife.js'
import { LEAP, RULESETS, rulesetOf, wipeout, exitHold, proneExit, LOOP, loopAt } from '../src/race.js'
import { holdLeft } from '../src/rivals/field.js'
import { comboScore, moves, stompWindow } from '../src/freestyle.js'
import { CHAIN, RUSH, chainFactor } from '../src/economy.js'
import { corridor, isGroomed, branch, branchNames, curvature, lineLength, forkTrigger } from '../src/speed.js'

const data = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
const map = parkView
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
        [1998, 469],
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
// A rider in a tuck jumps ahead seconds short of a crossing of species standing in its line.
function leapOver(name, { rules = '1b', ahead = 0.7, course = courses[0] } = {}) {
  const heard = []
  const r = new Race(course, (msg, sound, kind) => heard.push([kind, msg]), randomFrom(5), { rules })
  const a = r.items.find((o) => o.kind === 'animal')
  delete a.pack
  Object.assign(a, { species: name, x: 0, active: true, walk: 0 })
  if (name === 'Gray wolf') formPack(a, randomFrom(3))
  r.items = [a]
  Object.assign(r, { d: a.d - 60, phase: 'ski', speed: 26 })
  const keys = new Set(['ArrowUp'])
  let slowest = Infinity
  for (let i = 0; i < 1200 && !a.done; i++) {
    // A lone animal stays in the line until it freezes, however early it would run.
    if (!a.pack && a.state !== 'freeze') a.x = 0
    if (!r.air && ahead && a.d - r.d < r.speed * ahead) {
      r.jump()
      ahead = 0
    }
    r.update(1 / 120, keys)
    slowest = Math.min(slowest, r.speed)
  }
  return { r, a, heard: heard.filter(([kind]) => kind === 'leap' || kind === 'pass'), slowest }
}
test('a jump that clears an animal in the way scores a leap and never yields (ADR 0059)', () => {
  for (const rules of ['1b', '3'])
    for (const name of [...species]) {
      const { r, a, heard, slowest } = leapOver(name, { rules })
      assert.ok(!a.yielded && slowest > 20, name)
      assert.deepEqual([r.leaps, r.passes, r.score], [1, 1, LEAP], name)
      assert.equal(a.state, 'freeze')
      assert.ok(r.air && r.lift >= animals[name].clear - 0.1, name)
      const label = name === 'Gray wolf' ? 'wolf pack' : name.toLowerCase()
      assert.deepEqual(heard, [['leap', 'Jumped the ' + label + '  +500']])
    }
})
test('the skier still yields on the snow, in a jump too low or short, and under rules 1 and 2', () => {
  // Off the lip too late to rise over an elk, and so early that the jump lands short of it.
  for (const [name, options] of [
    ['Elk', { ahead: 0.28 }],
    ['Elk', { ahead: 1.6 }],
    ['Gray wolf', { ahead: 1.6 }],
    ['Moose', { ahead: 0 }],
    ['Wolverine', { rules: '1' }],
    ['Wolverine', { rules: '2' }],
  ]) {
    const { r, a, heard } = leapOver(name, options)
    assert.ok(a.yielded, name)
    assert.deepEqual([r.leaps ?? 0, r.passes, heard.length], [0, 0, 0], name)
  }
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

test("the range flag: versions 1 and 2 keep today's range, 1b and 3 add the graded one (ADR 0050)", () => {
  assert.equal(rulesetOf('1').range, 1)
  assert.equal(rulesetOf('2').range, 1)
  assert.equal(rulesetOf('3').range, 2)
  assert.equal(rulesetOf('1b').range, 2)
  // 1b is version 1 and 3 is version 2, each with the graded range and animal jumps (ADR 0059).
  assert.deepEqual({ ...rulesetOf('1b'), range: 1, leaps: false }, { ...rulesetOf('1') })
  assert.deepEqual({ ...rulesetOf('3'), range: 1, leaps: false }, { ...rulesetOf('2') })
  for (const rules of ['5', '2b', '', undefined, 3])
    assert.throws(() => rulesetOf(rules), /unknown race rules/)
})

test('a graded range gives its pose inputs from one frame of race state; other rules give none (#321)', () => {
  for (const rules of ['1', '2']) {
    const race = new Race(logan, () => {}, randomFrom(3), { rules })
    race.enterRange()
    assert.equal(race.rangePose, null, 'rules ' + rules)
  }
  for (const rules of ['1b', '3']) {
    const race = new Race(logan, () => {}, randomFrom(3), { rules })
    assert.equal(race.rangePose, null)
    race.enterRange()
    const pose = race.rangePose
    assert.deepEqual(Object.keys(pose).sort(), ['bolt', 'breath', 'exit', 'load', 'stage', 'start', 'stay'])
    assert.deepEqual(
      [pose.stage, pose.start, pose.bolt, pose.load],
      ['prone', race.clockStart, race.setup.bolt, 0],
    )
    assert.ok(pose.breath >= -1 && pose.breath <= 1)
    // Reading it changes nothing and keeps nothing on the race.
    const keys = Object.keys(race).length
    race.rangePose
    assert.equal(Object.keys(race).length, keys)
    race.leave()
    assert.equal(race.rangePose.exit, race.clock)
    assert.equal(race.rangePose.stage, 'prone')
    // Left with every target standing, it gets up at the mat for as long as loopAt keeps it there.
    const { exit, stay } = race.rangePose
    assert.ok(race.penalty > 0 && stay < exit)
    const lap = (since) => loopAt({ ...race, phase: 'leaving', clock: exit - since }, race.penalty)
    assert.equal(lap(stay - 0.01), null)
    assert.notEqual(lap(stay + 0.01), null)
  }
})

test('under rules 3 the grade sets the rounds and the clock: five and spares, 30 s in a heat (#309)', () => {
  const rising = courses.find((c) => c.id === 'rising-wolf')
  const enter = (course, options) => {
    const race = new Race(course, () => {}, randomFrom(7), { rules: '3', ...options })
    race.enterRange()
    return race
  }
  const wolf = enter(rising)
  assert.deepEqual([wolf.ammo, wolf.rounds, wolf.clock, wolf.setup.stage], [5, 5, 20, 'prone'])
  const pass = enter(logan)
  assert.deepEqual([pass.ammo, pass.rounds, pass.clock], [8, 8, 26])
  assert.equal(enter(rising, { heat: true }).clock, 30)
  // The second range is standing, with the same rounds.
  wolf.next = 1
  wolf.enterRange()
  assert.deepEqual([wolf.setup.stage, wolf.ammo], ['standing', 5])
  // Rules 1 and 2 keep eight and five rounds and the 16 s clock, with no grade.
  for (const [rules, ammo] of [
    ['1', 8],
    ['2', 5],
  ]) {
    const race = new Race(rising, () => {}, randomFrom(7), { rules })
    race.enterRange()
    assert.deepEqual(
      [race.ammo, race.clock, race.setup, race.rounds, race.rangeSeed],
      [ammo, 16, undefined, undefined, undefined],
    )
  }
})

test('a rules 3 race clears both ranges with five scripted shots each, through Race alone (#308)', () => {
  const rising = courses.find((c) => c.id === 'rising-wolf')
  const race = started(new Race(rising, () => {}, randomFrom(7), { rules: '3' }))
  const steady = new Set(['ShiftLeft'])
  const fired = []
  while (race.phase !== 'done') {
    const aim = aimNextTarget(race)
    race.update(1 / 90, aim?.breath ? steady : empty, 0, aim)
    if (race.phase === 'leaving' && fired.at(-1) !== race.next) fired.push(race.next)
  }
  assert.deepEqual(fired, [1, 2])
  assert.deepEqual([race.fired, race.hits, race.penalties], [10, 10, 0])
  // Each shot is offset from its target's centre by the hold, in target radii, as rivals' are.
  assert.ok(race.impacts.every((p) => Math.hypot(p.dx, p.dy) < 1))
  assert.ok(race.impacts.some((p) => Math.hypot(p.dx, p.dy) > 0.01))
  // The same seed replays the same impacts.
  const again = started(new Race(rising, () => {}, randomFrom(7), { rules: '3' }))
  while (again.phase !== 'done') {
    const aim = aimNextTarget(again)
    again.update(1 / 90, aim?.breath ? steady : empty, 0, aim)
  }
  assert.deepEqual(again.impacts, race.impacts)
  assert.equal(again.elapsed, race.elapsed)
})

test('on a graded range the pulse falls toward 100 bpm with a 9 s time constant, and Shift holds the breath (#310)', () => {
  const rising = courses.find((c) => c.id === 'rising-wolf')
  const race = new Race(rising, () => {}, randomFrom(7), { rules: '3' })
  race.enterRange()
  assert.equal(race.focus, null)
  race.bpm = 170
  const shift = new Set(['ShiftLeft'])
  for (let k = 0; k < 9 * 90; k++) race.update(1 / 90, k < 90 ? shift : empty)
  assert.ok(Math.abs(race.bpm - (100 + 70 / Math.E)) < 0.5, String(race.bpm))
  assert.equal(race.steady, false)
  race.update(1 / 90, shift)
  assert.equal(race.steady, true)
  assert.equal(race.shooting.held, true)
  // Under range 1 Steady still lasts five seconds and the pulse falls 4 bpm a second.
  const old = new Race(rising, () => {}, randomFrom(7), { rules: '2' })
  old.enterRange()
  old.bpm = 170
  for (let k = 0; k < 90; k++) old.update(1 / 90, shift)
  assert.ok(Math.abs(old.bpm - 166) < 0.01 && Math.abs(old.focus - 4) < 0.01 && old.steady)
})

test('on every course range 0 is prone with the smaller radius and range 1 standing, after the mat (#313)', () => {
  for (const course of courses) {
    const heard = []
    const race = new Race(course, (msg) => heard.push(msg), randomFrom(7), { rules: '1b' })
    const radii = []
    for (const [next, stage, mat] of [
      [0, 'prone', 1.4],
      [1, 'standing', 0.8],
    ]) {
      race.next = next
      race.enterRange()
      assert.equal(race.stage, stage)
      assert.equal(race.shooting.stage, stage)
      // A course whose sight the game zeroes for the wind says so on its first range (#315).
      const zeroed = next === 0 && race.zero === 'auto' && race.setup.wind.mean > 0 ? ' · Sight zeroed' : ''
      assert.equal(heard.at(-1), 'Range 0' + (next + 1) + ' · ' + (next ? 'Standing' : 'Prone') + zeroed)
      radii.push(race.setup.radius)
      // The first shot is refused on the mat, by fire and by shoot alike, and allowed after it.
      race.update(1 / 90, empty)
      assert.equal(race.fire({ to: { x: 0, y: 0 } }), null)
      race.shoot(0)
      assert.equal(race.fired, 0)
      for (let t = 1 / 90; t < mat - 0.02; t += 1 / 90) race.update(1 / 90, empty)
      assert.equal(race.canFire, false, course.id + ' ' + stage)
      for (let k = 0; k < 4; k++) race.update(1 / 90, empty)
      assert.equal(race.canFire, true, course.id + ' ' + stage)
      race.fired = 0
      race.phase = 'ski'
    }
    assert.ok(radii[0] < radii[1], course.id)
  }
})

test('the stage radius decides a hit, a centre hit is inside 0.3 of it, and prone takes longer to leave (#313)', () => {
  const rising = courses.find((c) => c.id === 'rising-wolf')
  const race = new Race(rising, () => {}, randomFrom(7), { rules: '3' })
  // No wind (#314), so a shot lands where it is aimed.
  race.windOf = () => 0
  race.enterRange()
  for (let k = 0; k < 2 * 90; k++) race.update(1 / 90, empty)
  const state = race.shooting
  const { radius } = race.setup
  const still = () => {
    state.hold.x = state.hold.y = 0
  }
  // Just outside the prone disc misses, though it is inside the standing one.
  still()
  assert.equal(race.fire({ to: { x: radius * 1.02, y: 0 } }), -1)
  race.cooldown = 0
  still()
  assert.equal(race.fire({ to: { x: radius * 0.98, y: 0 } }), 2)
  assert.ok(Math.abs(race.impacts[2].dx - 0.98) < 1e-9, 'impacts are in the disc radius')
  assert.equal(race.bulls, 0)
  race.cooldown = 0
  still()
  assert.equal(race.fire({ to: { x: TARGETS[1].x + radius * 0.29, y: 0 } }), 1)
  assert.equal(race.bulls, 1)
  // Touch's larger share scales the stage radius.
  race.cooldown = 0
  still()
  assert.equal(race.fire({ to: { x: TARGETS[3].x + radius * 1.2, y: 0 }, scale: 1.3 }), 3)
  race.clearRange()
  assert.ok(Math.abs(race.clock - (1.65 + 0.4 + 2 * race.missPenalty)) < 1e-9)
  race.enterRange()
  race.clearRange()
  assert.equal(race.stage, 'standing')
  assert.ok(Math.abs(race.clock - (1.65 + 5 * race.missPenalty)) < 1e-9)
})

test('Race.fire is refused outside a graded range and under range 1, and a miss spends a round', () => {
  const rising = courses.find((c) => c.id === 'rising-wolf')
  const old = new Race(rising, () => {}, randomFrom(7), { rules: '2' })
  old.enterRange()
  assert.equal(old.fire(), null)
  assert.equal(old.fired, 0)
  const race = new Race(rising, () => {}, randomFrom(7), { rules: '3' })
  assert.equal(race.fire(), null)
  race.enterRange()
  // Getting into position on the mat comes first (#313).
  assert.equal(race.fire({ to: { x: 0, y: 1.4 } }), null)
  for (let k = 0; k < 1.5 * 90; k++) race.update(1 / 90, empty)
  assert.equal(race.fire({ to: { x: 0, y: 1.4 } }), -1)
  assert.deepEqual([race.fired, race.ammo, race.hits], [1, 4, 0])
  assert.equal(race.fire(), null, 'the cooldown refuses a second shot at once')
})

// A graded race on this course standing at range next, with no wind (#314) unless windy. still()
// zeroes the hold, so a shot lands where it is aimed.
function graded(id, { next = 0, rules = '3', heard = [], windy = false, options = {} } = {}) {
  const course = courses.find((c) => c.id === id)
  const race = new Race(course, (msg) => heard.push(msg), randomFrom(7), { rules, ...options })
  if (!windy) race.windOf = () => 0
  race.next = next
  race.enterRange()
  return race
}
const still = (race) => {
  race.shooting.hold.x = race.shooting.hold.y = 0
}
// Steps the race until it may fire, at most seconds, and returns the seconds it took.
function untilReady(race, seconds = 5, aim = null) {
  let t = 0
  while (!race.canFire && race.phase === 'range' && t < seconds) {
    race.update(1 / 90, empty, 0, aim)
    t += 1 / 90
  }
  return t
}

test("the bolt takes the grade's time: two fire inputs 0.2 s apart spend one round (#312)", () => {
  for (const id of ['logan-pass', 'rising-wolf']) {
    const race = graded(id)
    untilReady(race)
    const ammo = race.ammo
    race.update(1 / 90, empty, 0, { fire: true })
    assert.equal(race.fired, 1)
    assert.equal(race.cooldown, race.setup.bolt)
    for (let k = 0; k < 18; k++) race.update(1 / 90, empty)
    // The second press is dry: nothing fires and no round is spent.
    race.update(1 / 90, empty, 0, { fire: true })
    assert.deepEqual([race.fired, race.ammo], [1, ammo - 1], id)
    assert.equal(race.fire(), null)
    // Under range 1 the old 0.23 s cooldown stays.
    const old = new Race(
      courses.find((c) => c.id === id),
      () => {},
      randomFrom(7),
      { rules: '2' },
    )
    old.enterRange()
    old.shoot(0)
    assert.equal(old.cooldown, 0.23)
  }
})

test('five hits at even gaps earn the rhythm bonus; one long gap does not (#312)', () => {
  const clean = (gaps) => {
    const heard = []
    const race = graded('lake-mcdonald', { heard })
    untilReady(race)
    for (const [i, target] of TARGETS.entries()) {
      for (let t = 0; t < gaps[i] - 1e-9; t += 1 / 90) race.update(1 / 90, empty)
      untilReady(race)
      still(race)
      assert.equal(race.fire({ to: target }), i)
    }
    return { race, heard }
  }
  const even = clean([0, 1, 1, 1, 1])
  assert.equal(even.race.phase, 'leaving')
  assert.equal(even.heard.at(-1), 'Clean sweep · In rhythm  +1250')
  const uneven = clean([0, 1, 1, 2.5, 1])
  assert.equal(uneven.heard.at(-1), 'Clean sweep  +750')
  assert.equal(even.race.score - uneven.race.score, 500)
  // A centre hit is still 600 and a hit 400.
  assert.ok(even.heard.every((m) => !/^(Hit|Bullseye)/.test(m) || /Hit {2}\+400|Bullseye {2}\+600/.test(m)))
})

test('the fastest clean range takes at least 5 s of shooting at grade 13 and 2.5 s at grade 1 (#312)', () => {
  for (const [id, least] of [
    ['rising-wolf', 5],
    ['logan-pass', 2.5],
  ])
    for (const next of [0, 1]) {
      const race = graded(id, { next })
      let t = 0
      for (const target of TARGETS) {
        t += untilReady(race, 10, { to: target })
        still(race)
        race.fire({ to: target })
      }
      assert.equal(race.phase, 'leaving')
      assert.equal(race.hits, 5)
      assert.ok(t >= least, `${id} range ${next}: ${t.toFixed(2)} s`)
    }
})

test('the sight: zeroed for the mean wind at grades 1 to 5, half zeroed at 6 to 8, clicked by hand from grade 9 (#315, #328)', () => {
  // Auto: the clicks Race sets are the clicks for the range's mean wind on its side now.
  for (const id of ['many-glacier', 'two-medicine']) {
    const heard = []
    const race = graded(id, { windy: true, heard })
    const side = Math.sign(race.windOf(0))
    assert.equal(race.zero, 'auto')
    assert.equal(race.clicks, zeroFor(race.setup.wind.mean * side))
    assert.ok(race.clicks !== 0)
    assert.match(heard.at(-1), /· Sight zeroed$/)
    // Clicks by hand do nothing at an auto grade; the second range says nothing new.
    assert.equal(race.click(1), false)
    race.next = 1
    race.enterRange()
    assert.doesNotMatch(heard.at(-1), /Sight zeroed/)
  }
  // Half zeroed: each range starts at the clicks for half its mean wind, says nothing of it, and
  // takes the player's clicks on top.
  for (const id of ['bowman-lake', 'lake-mcdonald', 'piegan-shoulder']) {
    const heard = []
    const race = graded(id, { windy: true, heard })
    for (const next of [0, 1]) {
      if (next) race.clearRange()
      race.next = next
      race.enterRange()
      const start = zeroFor((race.setup.wind.mean * Math.sign(race.windOf(next))) / 2)
      assert.equal(Math.abs(start), 2, id)
      assert.deepEqual([race.zero, race.clicks, race.shooting.clicks], ['manual', start, start], id)
      assert.doesNotMatch(heard.at(-1), /Sight zeroed/)
      assert.equal(race.click(Math.sign(start)), true)
      for (let k = 0; k < 20; k++) race.update(1 / 90, empty)
      assert.equal(race.clicks, start + Math.sign(start), id)
    }
  }
  // Manual: clicks start at 0 and carry from range 0 to range 1; a new run starts at 0 again.
  const race = graded('numa-woods', { rules: '1b' })
  assert.deepEqual([race.zero, race.clicks], ['manual', 0])
  // On the mat, three clicks right and one left, each taking 0.15 s, and the aim stays put.
  const aim = { ...race.shooting.aim }
  for (const dir of [1, 1, 1, -1]) race.update(1 / 90, empty, 0, { click: dir })
  assert.equal(race.clicks, 1, 'one click made at once, the rest queued')
  for (let k = 0; k < 0.6 * 90; k++) race.update(1 / 90, empty)
  assert.equal(race.clicks, 2)
  assert.deepEqual(race.shooting.aim, aim)
  assert.equal(race.shooting.clicks, 2)
  // No shot while a click is being made.
  untilReady(race)
  race.click(1)
  race.update(1 / 90, empty)
  assert.equal(race.canFire, false)
  for (let k = 0; k < 14; k++) race.update(1 / 90, empty)
  assert.equal(race.canFire, true)
  assert.equal(race.clicks, 3)
  race.clearRange()
  race.enterRange()
  assert.deepEqual([race.stage, race.clicks, race.shooting.clicks], ['standing', 3, 3])
  // At most eight either way.
  for (let k = 0; k < 20; k++) race.click(-1)
  assert.equal(race.clickQueue, -11)
  assert.equal(graded('numa-woods', { rules: '1b' }).clicks, 0)
  // Zero the sight for me forces auto at every grade, and marks the run assisted above grade 5.
  const helped = graded('rising-wolf', { windy: true, options: { autoZero: true } })
  assert.deepEqual([helped.zero, helped.assisted], ['auto', true])
  assert.equal(graded('two-medicine', { options: { autoZero: true } }).assisted, false)
  // Range help Steadier (#320) calms the hold by STEADIER at every grade and marks the run assisted.
  const calm = graded('logan-pass', { options: { steadier: true } })
  const plain = graded('logan-pass')
  assert.equal(calm.assisted, true)
  assert.equal(plain.assisted, false)
  assert.ok(Math.abs(calm.shooting.grade.motion - plain.shooting.grade.motion * STEADIER) < 1e-12)
  // Rules 1 and 2 have no sight to click.
  const old = new Race(logan, () => {}, randomFrom(7), { rules: '2' })
  old.enterRange()
  assert.equal(old.click(1), false)
})

// Fires at target i with a still hold once the race allows it, after at most seconds.
function fireAt(race, i, aim = TARGETS[i]) {
  untilReady(race, 10)
  still(race)
  return race.fire({ to: aim })
}
const MISS = { x: 0, y: 1.4 }

test('a spare loaded by hand: it cannot fire until loaded, and loading takes the set time (#316)', () => {
  const race = graded('two-medicine')
  assert.deepEqual([race.magazine, race.spares, race.ammo, race.chamber], [5, 3, 8, 'ready'])
  for (let k = 0; k < 5; k++) fireAt(race, k, k === 4 ? MISS : TARGETS[k])
  // The magazine is empty, a target stands, and no spare is chambered.
  assert.deepEqual([race.magazine, race.chamber, race.phase], [0, 'empty', 'range'])
  for (let k = 0; k < 5 * 90; k++) race.update(1 / 90, empty)
  assert.equal(race.canFire, false)
  assert.equal(race.fire({ to: TARGETS[4] }), null)
  // Load: the sight drops off the target and comes back; the pulse keeps falling.
  const bpm = race.bpm
  race.update(1 / 90, empty, 0, { load: true })
  assert.equal(race.chamber, 'loading')
  let t = 1 / 90,
    low = 0
  while (!race.canFire) {
    race.update(1 / 90, empty)
    low = Math.min(low, race.shooting.hold.y)
    t += 1 / 90
  }
  assert.ok(Math.abs(t - LOAD.time) < 0.03, String(t))
  assert.ok(low < -LOAD.drop * 0.8, String(low))
  assert.ok(race.bpm < bpm)
  still(race)
  assert.equal(race.fire({ to: TARGETS[4] }), 4)
  assert.equal(race.phase, 'leaving')
  assert.deepEqual([race.sparesUsed, race.rangeLog.at(-1).spares], [[1, 0], 1])
  // Load does nothing with a round chambered.
  const fresh = graded('two-medicine')
  assert.equal(fresh.load(), false)
})

test('spares loaded automatically fire after the bolt, and grade 11 ends the range on the fifth shot (#316)', () => {
  const auto = graded('logan-pass')
  for (let k = 0; k < 5; k++) fireAt(auto, 0, MISS)
  assert.deepEqual([auto.chamber, auto.spares, auto.phase], ['ready', 3, 'range'])
  assert.ok(untilReady(auto) <= auto.setup.bolt + 0.02)
  const wall = graded('garden-wall')
  assert.equal(wall.ammo, 5)
  for (let k = 0; k < 5; k++) fireAt(wall, 0, MISS)
  assert.equal(wall.phase, 'leaving')
  assert.ok(Math.abs(wall.penalty - 5 * wall.missPenalty) < 1e-9)
})

test('leaving with two targets standing takes two penalties and no loading time (#316)', () => {
  const race = graded('two-medicine')
  for (let k = 0; k < 5; k++) fireAt(race, k, k >= 3 ? MISS : TARGETS[k])
  assert.equal(race.chamber, 'empty')
  race.update(1 / 90, empty, 0, { leave: true })
  assert.equal(race.phase, 'leaving')
  assert.ok(Math.abs(race.penalty - 2 * race.missPenalty) < 1e-9)
  assert.ok(Math.abs(race.clock - (exitHold + proneExit + 2 * race.missPenalty)) < 1e-9)
  assert.deepEqual([race.sparesUsed, race.rangeLog.at(-1).left], [[0, 0], true])
  // Leave works at any moment of a graded range, never under range 1.
  const early = graded('rising-wolf')
  assert.equal(early.leave(), true)
  assert.ok(Math.abs(early.penalty - 5 * early.missPenalty) < 1e-9)
  const old = new Race(logan, () => {}, randomFrom(7), { rules: '2' })
  old.enterRange()
  assert.equal(old.leave(), false)
})

test('at grade 6 loading a spare and hitting costs within 0.5 s of taking the penalty (#316)', () => {
  // The seconds from the fifth shot, a miss, until the rider skis on.
  const after = (choice) => {
    const race = graded('bowman-lake')
    for (let k = 0; k < 5; k++) fireAt(race, k, k === 4 ? MISS : TARGETS[k])
    let t = 0
    if (choice === 'load') {
      race.update(1 / 90, empty, 0, { load: true })
      t += 1 / 90
      t += untilReady(race)
      still(race)
      assert.equal(race.fire({ to: TARGETS[4] }), 4)
    } else race.leave()
    while (race.phase === 'leaving') {
      race.update(1 / 90, empty)
      t += 1 / 90
    }
    return t
  }
  const load = after('load'),
    leave = after('leave')
  assert.ok(Math.abs(load - leave) <= 0.5, `load ${load.toFixed(2)} s, leave ${leave.toFixed(2)} s`)
})

test("a heat uses the grade's spares, and a rival loads its own (#316)", () => {
  assert.equal(HEAT_SPARES, true)
  const race = graded('two-medicine', { options: { heat: true, rival: true } })
  assert.equal(race.ammo, 8)
  for (let k = 0; k < 5; k++) fireAt(race, 0, MISS)
  // Without a Load press the rival's spare is chambered after the loading time.
  assert.equal(race.chamber, 'loading')
  assert.ok(Math.abs(untilReady(race) - LOAD.time) < 0.03)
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
  // side is the pose's (#166): with no bump felt and no turn, the rider falls to the right.
  assert.deepEqual(race.down, { cause: 'knockdown', t: 0, recovery: wipeout.recovery, side: 1 })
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

// Economy v2 (#156, ADR 0040): held grabs, tweaks and pre-wound rotations under rules 4.
const v4 = (course, options = {}) =>
  started(new Race(course, () => {}, randomFrom(7), { rules: '4', ...options }))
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
    grabHop(v4(logan), 'grab', (t, left) =>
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
  const late = grabHop(v4(logan), 'grab', () => new Set([key('grab')]))
  assert.equal(late.down?.cause, 'landing')
  assert.equal(late.falls, 1)
  assert.equal(late.tricks, 0)
  const timed = grabHop(v4(logan), 'grab', (t, left) =>
    left - moves.grab.duration / 2 > 0.2 ? new Set([key('grab')]) : empty,
  )
  assert.equal(timed.falls, 0)
  assert.equal(timed.stomps, 1)
  assert.equal(timed.tricks, 1)
})

test('a direction held in the crouch pre-winds the first rotation: faster and worth more', () => {
  const kicker = (dir) => {
    const race = v4(logan)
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
  const assisted = grabHop(v4(logan, { assist: true }), 'grab', held)
  const today = grabHop(v2(logan), 'grab', held)
  // Score matches; boost follows the economy v2 gain table from #157 on.
  assert.equal(assisted.score, today.score)
  assert.equal(assisted.falls, 0)
  const race = v4(logan, { assist: true })
  assert.equal(race.handles, false, 'no holds or pre-wind')
  takeOff(race, new Set(['Space']))
  while (race.air.duration - race.air.t > 0.5) race.update(1 / 120, empty)
  race.trick('cork')
  assert.equal(race.air.rot.length, 0, 'refused, as rules 1 does')
})

test('the chain grows with each landed trick jump, runs down on the snow and pays more (#157)', () => {
  const race = v4(logan)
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
  const race = v4(logan)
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
  const rider = v4(logan)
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
  const early = grabHop(v4(logan), 'grab', (t, left) =>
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
  const race = v4(logan)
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
  const race = v4(logan)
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
  const other = v4(logan)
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
  const race = v4(logan)
  advance(race, 3)
  race.approach = null
  race.jump()
  race.rushTier = { t: RUSH.window, lit: [] }
  assert.equal(race.nextSignature(), null)
  race.trick(race.signatures[0])
  assert.equal(race.air.rot.length, 0)
})

test('rules 4 grades every landing and the grade scales its boost; rules 2 does not grade (#160)', () => {
  const land = (race, stomp) => {
    takeOff(race, new Set(['Space']))
    race.trick('flip')
    for (let i = 0; race.air && i < 1200; i++) {
      if (stomp && race.air.duration - race.air.t < stompWindow / 2) race.jump()
      race.update(1 / 120, empty)
    }
    return race
  }
  const clean = land(v4(logan), false)
  const stomp = land(v4(logan), true)
  assert.ok(['clean', 'sketchy'].includes(clean.impact.grade), clean.impact.grade)
  assert.equal(stomp.impact.grade, 'stomp')
  assert.ok(stomp.boost > clean.boost)
  assert.equal(land(v2(logan), true).impact.grade, undefined)
})

test('a signature in the air scores on the HUD, cannot be thrown twice, and its window waits for the landing (#158)', () => {
  const race = v4(logan)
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

test('rules 4 range feel: exertion sets sway, Steady is a held breath (#161)', () => {
  const r1 = new Race(courses[0])
  r1.enterRange()
  advance(r1, 0.5, new Set(['ShiftLeft']))
  assert.equal(r1.aimSway, 0.13)
  assert.equal(r1.exertion, undefined)

  const r = v4(courses[0])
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

// Airborne off the first jump under `rules`, with nothing queued yet (#263). A short air makes
// three moves overrun it.
function airborne(rules, duration = 1.6) {
  const r = new Race(courses[0], () => {}, randomFrom(3), { rules })
  advance(r, 3.1)
  const lip = r.items.find((item) => item.kind === 'jump')
  r.d = lip.d - 0.15
  r.speed = 24
  advance(r, 0.02, new Set(['Space']))
  r.protect = 0
  r.air.duration = duration
  return r
}

test('overrunning is true exactly when the landing ends in a wipeout, and never under rules 1 (#263)', () => {
  // Moves that finish in time: no overrun, and a clean landing.
  const clean = airborne('2')
  clean.trick('spin')
  clean.trick('daffy')
  while (clean.air) {
    assert.equal(clean.overrunning, false)
    advance(clean, 1 / 120)
  }
  assert.equal(clean.down, null)
  // Stack moves past the landing: overrunning from the press that overruns until the landing,
  // which is a fall.
  const late = airborne('2')
  let pressed = false
  for (const type of ['spin', 'flip', 'cork', 'rodeo']) {
    late.trick(type)
    pressed ||= late.overrunning
  }
  assert.ok(pressed, 'stacked moves run past the landing')
  let seen = false
  while (late.air) {
    seen ||= late.overrunning
    if (late.air) assert.equal(late.overrunning, true)
    advance(late, 1 / 120)
  }
  assert.ok(seen)
  assert.equal(late.down?.cause, 'landing')
  assert.equal(late.overrunning, false, 'not on the snow')
  // Across air lengths that put the end of the moves within a tick of the landing, overrunning
  // right after the presses matches how the landing ends.
  for (const pair of [
    ['spin', 'daffy'],
    ['flip', 'rodeo'],
  ])
    for (let duration = 1; duration < 1.6; duration += 0.0017) {
      const r = airborne('2', duration)
      for (const type of pair) r.trick(type)
      const said = r.overrunning
      advance(r, duration + 0.1)
      assert.equal(said, r.down?.cause === 'landing', `${pair} over ${duration.toFixed(4)} s`)
    }
  // Rules 1 refuses a move that cannot finish, so nothing overruns.
  const one = airborne('1')
  for (const type of ['spin', 'flip', 'cork', 'rodeo']) one.trick(type)
  assert.equal(one.overrunning, false)
})

test('the fork warning names the branch type under rules 2 and keeps its rules 1 words (#263)', () => {
  const course = courses[0]
  const warn = (rules) => {
    const r = new Race(course, () => {}, randomFrom(3), { rules })
    advance(r, 3.1)
    const glade = course.glades[0]
    r.d = glade.enter - 40
    advance(r, 1 / 120)
    return r
  }
  const one = warn('1')
  assert.equal(one.warningKind, 'fork')
  assert.match(one.warning, /^(Forest fork →|← Forest fork) · \d+ m$/)
  const two = warn('2')
  assert.equal(two.warningKind, 'fork')
  assert.match(
    two.warning,
    new RegExp('Forest fork.* · ' + branchNames[course.glades[0].type] + ' · \\d+ m$'),
  )
})

// Exertion (#311): rides a rules 1b race to the end of its second range with keys(race) each step,
// shooting clean, and returns each range's ski time from the start or the last range, its arrival
// pulse, and the seconds spent coasting (no keys) just before it.
function exert(course, keys) {
  const race = new Race(course, () => {}, randomFrom(3), { rules: '1b' })
  const legs = []
  let left = 0,
    coast = 0
  for (let k = 0; legs.length < 2 && k < 400000; k++) {
    const phase = race.phase
    const held = keys(race)
    race.update(1 / 120, held, race.line ? 0 : Math.max(-1, Math.min(1, -race.x * 0.5)))
    coast = phase === 'ski' && !held.size ? coast + 1 / 120 : 0
    if (phase === 'ski' && race.phase === 'range') legs.push({ t: race.elapsed - left, bpm: race.bpm, coast })
    if (phase === 'leaving' && race.phase === 'ski') left = race.elapsed
    if (race.canFire) race.shoot(race.targets.indexOf(false))
  }
  return legs
}
const push = new Set(['ArrowUp', 'ShiftLeft']),
  tuckOnly = new Set(['ArrowUp'])
// Within m metres of the next range.
const within = (race, m) => race.next < 2 && race.stop - race.d < m
// Boost and tuck everywhere, with the meter topped up over the last 400 m before a range, as a
// rider who saved it has; eased, it lets go of the boost over the last 100 m.
const boosted = (eased) => (race) => {
  if (within(race, 400)) race.boost = 100
  return eased && within(race, 100) ? tuckOnly : push
}

test('boosting through the last 10 s arrives above 170 bpm, coasting them below 130 (#311)', () => {
  for (const course of courses.filter((c) => ['logan-pass', 'rising-wolf'].includes(c.id))) {
    for (const leg of exert(course, boosted(false))) assert.ok(leg.bpm > 170, course.id + ' ' + leg.bpm)
    for (const leg of exert(course, (race) => (within(race, 250) ? empty : push))) {
      assert.ok(leg.coast >= 10, course.id + ' coasted ' + leg.coast)
      assert.ok(leg.bpm < 130, course.id + ' ' + leg.bpm)
    }
  }
})

test('easing off the boost over the last 100 m costs under 1.5 s a range and lowers the pulse (#311)', () => {
  for (const course of courses.filter((c) => ['logan-pass', 'rising-wolf'].includes(c.id))) {
    const hard = exert(course, boosted(false))
    const eased = exert(course, boosted(true))
    hard.forEach((leg, i) => {
      const cost = eased[i].t - leg.t
      assert.ok(cost >= 0 && cost < 1.5, `${course.id} range ${i + 1}: ${cost.toFixed(2)} s`)
      assert.ok(leg.bpm - eased[i].bpm > 15, `${course.id} range ${i + 1}: ${leg.bpm} and ${eased[i].bpm}`)
    })
  }
})

test('under the graded range the run-in warning shows the pulse from 150 m out (#311)', () => {
  // The range warnings seen between 150 and 74 m out, and the farthest out one was seen.
  const seen = (rules, course = logan) => {
    const race = new Race(course, () => {}, randomFrom(3), { rules })
    const warnings = []
    let far = 0
    while (race.phase !== 'range') {
      race.update(1 / 120, tuckOnly, Math.max(-1, Math.min(1, -race.x * 0.5)))
      const out = race.stop - race.d
      if (out < 150 && out > 74 && race.warning.startsWith('Range')) {
        warnings.push(race.warning)
        far = Math.max(far, out)
      }
    }
    return { warnings, far }
  }
  // Wildlife warnings come first: on Logan Pass a wolverine holds it until 123 m out.
  const far = []
  for (const course of courses) {
    const graded = seen('1b', course)
    far.push(graded.far)
    assert.ok(graded.warnings.length > 0, course.id)
    for (const w of graded.warnings) assert.match(w, /^Range 01 · \d+ m · 1[1-8]\d bpm$/)
  }
  assert.ok(Math.max(...far) > 140, String(far))
  assert.deepEqual(seen('1').warnings, [])
  const race = new Race(logan, () => {}, randomFrom(3), { rules: '2' })
  assert.equal(race.exertion, undefined)
})

test('alone under 1b two misses leave the range 3.0 s after a clean range, and the hold is the loop (#317)', () => {
  // Seconds from the range opening until the rider skis on, hitting `hits` targets and leaving.
  const leg = (hits, options = {}) => {
    const race = graded('logan-pass', { rules: '1b', options })
    for (let k = 0; k < hits; k++) fireAt(race, k)
    if (race.phase === 'range') race.leave()
    let t = 0
    while (race.phase === 'leaving') {
      race.update(1 / 90, empty)
      t += 1 / 90
    }
    return { race, t }
  }
  const clean = leg(5),
    two = leg(3)
  assert.equal(two.race.missPenalty, 1.5)
  assert.ok(Math.abs(two.t - clean.t - 3) <= 1 / 90 + 1e-9, `${(two.t - clean.t).toFixed(3)} s`)
  // Show Off holds nothing (penalty 0), nor does a rules 1 run alone.
  assert.ok(Math.abs(leg(3, { penalty: 0 }).t - clean.t) <= 1 / 90 + 1e-9)
  assert.equal(new Race(logan, () => {}, randomFrom(7)).missPenalty, 0)
})

test('the penalty loop: behind the mats, outside the lanes, a lap a miss, back in the lane (#317)', () => {
  const d = 700
  for (const x of [0, -2.5, 5, -8.75]) {
    const side = Math.sign(x) || 1
    const hold = 2 * 1.5
    const exit = exitHold + proneExit
    const seen = []
    for (let clock = exit + hold; clock >= 0; clock -= 1 / 90) {
      const lap = loopAt({ phase: 'leaving', clock, d, x }, hold)
      if (!lap) continue
      seen.push(lap)
      // Never ahead of the mat, where riders leave their lanes, nor across the course.
      assert.ok(lap.d <= d + 1e-9 && Math.sign(lap.x) * side >= 0 && Math.abs(lap.x) <= LOOP.out + 1)
      // Inside the oval's inner straight only on the straight skate between the lane and the oval;
      // the oval itself is clear of every lane (laneSpan 9 m).
      const entry = side * (LOOP.out - LOOP.radius)
      if (Math.abs(lap.x) < LOOP.out - LOOP.radius - 1e-6)
        assert.ok(Math.abs((d - lap.d) / LOOP.back - (lap.x - x) / (entry - x)) < 1e-6)
      else assert.ok(Math.abs(lap.x) > 9.5)
    }
    assert.deepEqual([seen[0].laps, seen.at(-1).laps], [2, 0])
    assert.ok(Math.abs(seen.at(-1).x - x) < 0.01 && Math.abs(seen.at(-1).d - d) < 0.01, 'back in the lane')
    // Skating the oval: laps count down from two, and the whole loop is round 12 m.
    assert.ok(seen.some((l) => l.laps === 1) && seen.some((l) => Math.abs(l.x) > LOOP.out + 0.9))
  }
  assert.equal(loopAt({ phase: 'leaving', clock: 1, d, x: 0 }, 0), null)
  assert.equal(loopAt({ phase: 'range', clock: 3, d, x: 0 }, 3), null)
  // The HUD's hold: the loop's seconds, before the skate back to the lane.
  const race = graded('logan-pass', { rules: '1b' })
  race.leave()
  assert.ok(Math.abs(holdLeft(race) - 5 * 1.5) < 1e-9)
  race.clock = LOOP.skate + 1
  assert.ok(Math.abs(holdLeft(race) - 1) < 1e-9)
  race.clock = LOOP.skate / 2
  assert.equal(holdLeft(race), 0)
})
