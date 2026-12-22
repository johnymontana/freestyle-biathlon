import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, BufferGeometry, Float32BufferAttribute } from 'three'
import { lines, makeCourse } from '../src/geo.js'
import { cover } from '../src/terrain.js'
import { suspension, ride } from '../src/ski-contact.js'
import { Race } from '../src/race.js'
import { motion, bones } from '../src/motion.js'
import { rampRise } from '../src/freestyle.js'
import { summits, sightline } from '../src/summits.js'
import { grid } from './grid.js'

const courses = lines
  .filter((l) => l.difficulty)
  .toSorted((a, b) => a.difficulty - b.difficulty)
  .map(({ id }) => makeCourse(grid, id))

// Runs 8 to 13 climb in difficulty; a later descent joins at the difficulty that suits it.
test('six progressively steeper lines have more snow, wildlife and rooted obstacles', () => {
  const progression = courses.filter((c) => c.run <= 13)
  assert.equal(progression.length, 6)
  assert.equal(courses.length, 7)
  let angle = 0,
    depth = 0,
    count = 0
  for (const c of courses) {
    const { trees, sample } = c.snow
    const profile = c.pts.map((p, i) => sample(i * 2, 0))
    const average = profile.reduce((s, p) => s + p.powder, 0) / profile.length
    if (progression.includes(c)) {
      assert.ok(c.meanAngle > angle && average > depth && trees.length > count, c.name)
      angle = c.meanAngle
      depth = average
      count = trees.length
    }
    assert.ok(profile.some((p) => p.moguls > 0.9) && profile.some((p) => p.ice > 0.8))
    assert.ok(profile.every((p) => Number.isFinite(p.height) && p.powder >= 0))
    assert.equal(new Race(c).items.filter((i) => i.kind === 'animal').length, 3 + c.difficulty)
    const again = makeCourse(grid, c.id)
    assert.deepEqual(
      trees.map((t) => [t.d, t.x]),
      again.snow.trees.map((t) => [t.d, t.x]),
    )
    for (const tree of trees) {
      const { d, x, wx, wz, radius } = tree
      assert.equal(cover(grid, wx, wz), 1)
      const hole = sample(d, x)
      assert.equal(hole.well, 1)
      assert.equal(sample(d, x + radius * 1.1).well, 0)
      for (const side of [-1, 1]) assert.ok(sample(d, x + side * radius * 0.9).height > hole.height, c.name)
      assert.ok(c.ranges.every((stop) => Math.abs(stop - d) > 18))
    }
    for (const d of c.ranges) assert.equal(sample(d, 0).height, 0)
  }
})

function runOn(surface = {}, brake = false, grade = 0.35, rate = 120) {
  const sample = () => ({ height: 0, ice: 0, powder: 0, moguls: 0, well: 0, ...surface })
  const r = { course: { snow: { sample } }, speed: 27, d: 10, lateral: 0, contact: suspension(), v: 0, grade }
  for (let i = 0; i < rate * 0.4; i++) ride(r, 1 / rate, 1, brake, false)
  return r
}
test('ice reduces braking and steering authority, powder resists and wells drag harder', () => {
  const hard = runOn(),
    ice = runOn({ ice: 1 }),
    deep = runOn({ powder: 0.7 }),
    well = runOn({ powder: 0.7, well: 1 })
  assert.ok(ice.v < hard.v && ice.speed > hard.speed)
  assert.ok(runOn({ ice: 1 }, true).speed > runOn({}, true).speed + 5)
  assert.ok(deep.speed < hard.speed && well.speed < deep.speed)
  assert.ok(deep.contact.sink > 0.07 && well.contact.sink > deep.contact.sink)
  assert.ok(runOn({}, false, 0.7).speed > hard.speed)
  assert.ok(Math.abs(runOn({ powder: 0.7 }, false, 0.35, 60).speed - deep.speed) < 0.08)
})

test('tree impacts are swept once, interrupt a streak and allow recovery', () => {
  const c = courses.at(-1)
  const t = c.snow.trees.find((t) => Math.abs(t.x) < 1)
  const r = new Race(c)
  Object.assign(r, {
    phase: 'ski',
    x: t.x,
    d: t.d - 0.15,
    next: c.ranges.filter((v) => v < t.d).length,
    speed: 26,
    streak: 5,
  })
  r.items = []
  r.update(1 / 60, new Set())
  assert.equal(r.treeHits, 1)
  assert.equal(r.streak, 0)
  assert.ok(r.contact.shock > 0 && r.speed < 11 && Math.abs(r.v) > 3)
  for (let i = 0; i < 100; i++) r.update(1 / 120, new Set())
  assert.equal(r.treeHits, 1)
  assert.equal(r.contact.shock, 0)
  assert.ok(r.d > t.d + 4)
})

test('knees absorb alternating crests while the two legs retain their bone lengths', () => {
  const c = courses.at(-1),
    r = new Race(c)
  Object.assign(r, { speed: 25, phase: 'ski' })
  let high = 0,
    low = 0,
    asymmetry = 0
  for (let i = 0; i < 540; i++) {
    r.d = 175 + i * 0.22
    r.grade = c.at(r.d).grade
    ride(r, 1 / 120, 0, false, false)
    const pose = motion(r, i / 120)
    high = Math.max(high, pose.kneeFlex)
    low = Math.min(low, pose.kneeFlex)
    asymmetry = Math.max(asymmetry, Math.abs(r.contact.tip))
    for (const leg of pose.limbs) {
      assert.ok(Math.abs(leg.knee.distanceTo(leg.hip) - bones.thigh) < 1e-6)
      assert.ok(Math.abs(leg.knee.distanceTo(leg.ankle) - bones.shin) < 1e-6)
    }
  }
  assert.ok(high > 0.22 && low < -0.08 && asymmetry > 0.01)
})

test('rounded snow lips follow the launch profile and meet the surrounding snow', () => {
  for (const course of courses.filter((c) => c.difficulty >= 4)) {
    const r = new Race(course)
    for (const lip of r.items.filter((i) => i.kind === 'jump')) {
      assert.equal(rampRise(lip, lip.d - lip.length), 0)
      assert.equal(rampRise(lip, lip.d), lip.rise)
      assert.equal(rampRise(lip, lip.d, lip.width), 0)
      const x = lip.line?.offset(lip.d) ?? 0
      assert.equal(course.snow.sample(lip.d, x).height, 0)
    }
  }
})

test('annotations use the visible terrain vertex and reject a nearer ridge', () => {
  const geometry = new BufferGeometry()
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([0, 20, 0, 10, 27, 0, 0, 21, 10, 10, 23, 10], 3),
  )
  const scene = { children: [{ geometry, userData: { dem: { step: 10, n: 1, x: 0, z: 0 } } }] }
  const [p] = summits(scene, [{ name: 'Peak', type: 'peak', xy: [8, 2] }])
  assert.deepEqual(p.point.toArray(), [10, 27, 0])
  const heights = new Int16Array(200)
  const terrain = [{ step: 10, x: 0, z: 0, w: 100, h: 2, heights }]
  const a = new Vector3(5, 100, 5),
    b = new Vector3(985, 200, 5)
  assert.ok(sightline(terrain, a, b))
  for (const i of [35, 135]) heights.fill(380, i, i + 12)
  assert.ok(!sightline(terrain, a, b))
})

// A repeatable traverse decouples suspension tuning from wildlife, jumps and
// acceleration. Sample fixed stations so timing can be compared across rates.
function traverse(height, rate = 120, speed = 20, powder = 0.15) {
  const sample = (d, x) => ({ height: height(d, x), powder, ice: 0, moguls: 0, well: 0 })
  const r = {
    course: { snow: { sample } },
    grade: 0,
    speed,
    turn: 0,
    tuck: 0,
    v: 0,
    lateral: 0,
    contact: suspension(),
  }
  const frames = []
  for (let i = 0; i <= rate * 2; i++) {
    const t = i / rate
    r.d = speed * t
    r.speed = speed
    r.v = 0
    ride(r, 1 / rate, 0, false, false)
    const pose = motion(r, 0)
    frames.push({
      t,
      y: pose.hips.y,
      flex: pose.kneeFlex,
      spine: pose.spineFlex,
      pressure: pose.pressure,
      camera: r.contact.camera,
      bias: r.contact.bias,
    })
  }
  return frames
}
const wave = (d) => 0.24 * Math.cos((2 * Math.PI * d) / 6)
const rangeOf = (xs) => Math.max(...xs) - Math.min(...xs)

test('legs retract over a crest, the torso follows, and the view filters short bumps', () => {
  const frames = traverse(wave).filter((f) => f.t >= 0.46 && f.t <= 0.75)
  const peak = (key) => frames.reduce((best, f) => (best[key] > f[key] ? best : f))
  assert.ok(Math.abs(peak('flex').t - 0.6) < 0.025)
  assert.ok(peak('spine').t - peak('flex').t > 0.025)
  assert.ok(peak('spine').t - peak('flex').t < 0.1)
  assert.ok(peak('flex').pressure < 0.8 && peak('y').pressure > 1.1)
  assert.ok(rangeOf(frames.map((f) => f.y)) > 0.29)
  assert.ok(rangeOf(frames.map((f) => f.camera)) < 0.12)
})

test('travel stays consistent across physics rates and the springs settle on a smooth pitch', () => {
  const section = (d) => (d < 13.5 ? wave(d) : 0.08 * (d - 13.5))
  const runs = [60, 90, 120, 240].map((hz) => traverse(section, hz))
  const travel = runs.map((run) => rangeOf(run.map((f) => f.y)))
  assert.ok(rangeOf(travel) < 0.015)
  for (const frames of runs) {
    const last = frames.at(-1)
    assert.ok(rangeOf(frames.filter((f) => f.t >= 1.4).map((f) => f.y)) < 0.003)
    assert.ok(Math.abs(last.flex) + Math.abs(last.spine) < 0.001)
    assert.ok(Math.abs(last.pressure - 1) < 0.001)
  }
  const swing = (frames) => rangeOf(frames.map((f) => f.pressure))
  const hard = swing(traverse(wave))
  assert.ok(hard > swing(traverse(wave, 120, 10)) * 2)
  assert.ok(hard > swing(traverse(wave, 120, 20, 0.65)))
})

test('Rising Wolf retains leg travel in a tuck and keeps both bindings planted', () => {
  const c = courses.at(-1)
  for (const tuck of [0, 1]) {
    const r = new Race(c)
    const hips = []
    for (let i = 0; i < 120; i++) {
      r.d = 17 + (19 * i) / 120
      r.grade = c.at(r.d).grade
      r.turn = r.weight.value = tuck * 0.8
      r.tuck = tuck
      r.speed = 19
      r.v = 0
      ride(r, 1 / 120, 0, false, !!tuck)
      const pose = motion(r, i / 120)
      hips.push(pose.hips.y)
      for (const limb of pose.limbs) {
        const roll = new Vector3(1, 0, 0).applyQuaternion(limb.tip)
        const offset = limb.ski.y - limb.s * r.contact.split
        assert.ok(Math.abs(offset - 0.055 * Math.abs(roll.y)) < 0.001)
        assert.ok(limb.shoulder.distanceTo(limb.palm) < bones.upper + bones.fore - 0.035)
        assert.ok(limb.hip.distanceTo(limb.ankle) < bones.thigh + bones.shin - 0.01)
      }
    }
    assert.ok(rangeOf(hips) > (tuck ? 0.24 : 0.32))
  }
})

test('uneven snow transfers weight between feet and the gaze counters the ski pitch', () => {
  const right = traverse((d, x) => wave(d + x * 1.5))
  const left = traverse((d, x) => wave(d - x * 1.5))
  assert.ok(rangeOf(right.map((f) => f.bias)) > 0.1)
  right.forEach((f, i) => assert.ok(Math.abs(f.bias + left[i].bias) < 1e-6))
  const r = new Race(courses.at(-1))
  const incline = 0.29
  const up = new Vector3(0, Math.cos(incline), Math.sin(incline))
  const reference = motion(r, 0),
    tipped = motion(r, 0, up)
  const gaze = (pose) => pose.torso.clone().multiply(pose.head)
  const tilt = (pose) => new Vector3(0, 1, 0).applyQuaternion(gaze(pose))
  assert.ok(reference.torso.angleTo(tipped.torso) > incline * 0.6)
  const worldGaze = tilt(tipped).applyAxisAngle(new Vector3(1, 0, 0), -incline)
  assert.ok(tilt(reference).angleTo(worldGaze) < incline * 0.1)
})

test('landing into a rising face produces more compression than landing down the back', () => {
  const c = courses.at(-1)
  const land = (slope) => {
    const sample = (d) => ({ height: (d - 100) * slope, powder: 0.2, ice: 0, well: 0, moguls: 0 })
    const r = new Race({ ...c, snow: { ...c.snow, sample } })
    Object.assign(r, { d: 100, speed: 23, grade: 0.35, phase: 'ski' })
    r.jump()
    r.air.t = r.air.duration - 0.004
    ride(r, 1 / 120, 0, false, false)
    r.updateAir(1 / 120, new Set())
    assert.ok(r.impact && !r.air)
    r.impact.t = 0.13
    return motion(r, 0).kneeFlex
  }
  assert.ok(land(0.16) > land(-0.16) + 0.12)
})
