import { Mesh, Raycaster, Vector3 } from 'three'
import { ledge, poseClimber, climbLength } from '../src/outcrops.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { species, crossing, animals, flybys, soar, raptors, formPack, packDistance } from '../src/wildlife.js'
import { wildlifeLibrary } from '../src/nature.js'
import { library } from './nature.js'

const wildlife = wildlifeLibrary(await library('wildlife'))

const visitor = (name, side = 1) => ({ species: name, side, offset: 0, clock: 0, walk: 1 })
const skier = (speed, x = 0) => ({ speed, x, lateral: x, v: 0 })

test('crossings respond to closing speed, boost and a predicted change of line', () => {
  for (const name of species) {
    const profile = animals[name]
    const distance = 26 * profile.notice + 3
    for (const [speed, boosting, state] of [
      [14, false, 'walk'],
      [26, false, 'walk'],
      [26, true, 'listen'],
      [37, false, 'listen'],
    ]) {
      const a = visitor(name)
      crossing(a, { ...skier(speed), boosting }, distance, 1 / 90)
      assert.equal(a.state, state)
    }
    const safe = visitor(name)
    const approaching = visitor(name)
    crossing(safe, skier(25, 9), 19, 1 / 90)
    crossing(approaching, { ...skier(25, 9), v: -13 }, 19, 1 / 90)
    assert.equal(safe.state, 'listen')
    assert.equal(approaching.state, 'flee')
  }
})

test('each species checks the skier, then clears a conflict in either direction', () => {
  for (const name of species)
    for (const side of [-1, 1]) {
      const a = visitor(name, side)
      const player = skier(25)
      const states = new Set()
      let glance = 0,
        slow = 100,
        fast = 0,
        dist = 131
      for (let i = 0; i < 1100; i++) {
        crossing(a, player, dist, 1 / 120)
        states.add(a.state)
        glance = Math.max(glance, side * a.gaze)
        slow = Math.min(slow, a.velocity)
        fast = Math.max(fast, a.velocity)
        if (dist <= 0) assert.ok(Math.abs(a.x) >= 3.4)
        dist -= player.speed / 120
        player.speed += (25 - player.speed) / 60
      }
      assert.deepEqual([...states], ['walk', 'listen', 'watch', 'flee', 'clear'])
      assert.ok(glance > 0.8 && Math.abs(a.gaze) < 0.01)
      assert.ok(slow < 0.45 * animals[name].walk)
      assert.ok(fast > animals[name].flight * 0.94)
      assert.ok(a.flight < 0.05 && a.alert < 0.04)
    }
})

test('planted paws and hooves hold in world space on pitched snow through gait changes', () => {
  for (const name of species) {
    const model = wildlife(name)
    const a = visitor(name, -1)
    const player = skier(26)
    const ground = (x, z) => x * 0.06 + z * 0.22
    const prev = new Map()
    let planted = 0,
      raised = 0,
      dist = 84
    for (let i = 0; i < 290; i++) {
      crossing(a, player, dist, 1 / 60)
      model.pose(a, ground)
      for (const leg of model.legs) {
        const { x, y, z, planted: down, step } = leg.contact
        const position = a.x + a.side * x * model.root.scale.x
        const height = y - ground(x, z)
        assert.ok(Number.isFinite(position) && height > -0.01)
        if (down) {
          assert.ok(Math.abs(height + 0.009) < 1e-6)
          const last = prev.get(leg)
          if (last && last.step === step) assert.ok(Math.abs(last.position - position) < 1e-6)
          prev.set(leg, { position, step })
          planted++
        } else if (height > 0.085) raised++
      }
      dist -= player.speed / 60
      player.speed += (26 - player.speed) / 30
    }
    assert.ok(planted > 200 && raised > 150)
  }
})

test('a flyby belongs to one ski leg and gains clearance when the skier closes in', () => {
  const course = { at: () => ({ alt: 2050, grade: 0.32 }), ranges: [580, 1230] }
  for (const seed of [0.03, 0.87]) {
    const birds = flybys(course, () => seed)
    assert.deepEqual(new Set(birds.map((b) => b.species)), new Set(raptors))
    const skier = { next: 0, speed: 12, d: 0, course }
    const [bird, late] = birds
    const flushed = { ...bird }
    const path = []
    for (let i = 0; i < 240; i++) {
      skier.d = (i * skier.speed) / 120
      soar(bird, skier, 1 / 120)
      soar(late, skier, 1 / 120)
      soar(flushed, { ...skier, speed: 27, boosting: true }, 1 / 120)
      assert.ok(bird.active && !late.active)
      assert.ok(bird.height > 2.8 && Number.isFinite(bird.climb))
      assert.ok(bird.bank * bird.x <= 0)
      path.push(bird.x)
    }
    assert.ok(Math.min(...path) < -4 && Math.max(...path) > 4)
    assert.ok(flushed.height > bird.height + 7)
    assert.ok(flushed.flap > 0.95 && bird.flap < 0.1)
    assert.equal(skier.speed, 12)
    assert.equal(late.clock, 0)
    skier.next = 2
    skier.d = course.ranges[1]
    for (const b of birds) soar(b, skier, 1 / 120)
    assert.ok(!bird.active && late.active)
    assert.ok(late.d > skier.d)
    for (let i = 0; i < 900; i++) soar(late, skier, 1 / 120)
    assert.equal(late.active, false)
  }
})

test('idle guide poses keep four feet planted and turn the head with the gaze', () => {
  for (const name of species) {
    const model = wildlife(name)
    const ground = (x, z) => x * 0.075 + z * 0.38
    const pose = { clock: 0, rest: true, travel: 0, cycle: 0.27, flight: 0, gaze: 0, alert: 0 }
    model.pose(pose, ground)
    const feet = model.legs.map((leg) => leg.contact)
    const initial = model.skull.quaternion.clone()
    model.pose({ ...pose, clock: 1.8, gaze: 1, alert: 1 }, ground)
    assert.ok(initial.angleTo(model.skull.quaternion) > 0.28)
    assert.ok(feet.every((c) => c.planted && Math.abs(ground(c.x, c.z) - c.y - 0.009) < 1e-6))
    assert.deepEqual(
      model.legs.map((leg) => leg.contact),
      feet,
    )
  }
})

test('wolf packs maintain separation and stagger their reactions in both directions', () => {
  for (const side of [-1, 1])
    for (const n of [3, 4]) {
      const group = { ...visitor('Gray wolf', side), d: 132 }
      formPack(group, () => (n === 3 ? 0.16 : 0.84))
      const r = { ...skier(22), d: 0 }
      let firstSight = false,
        wave = false,
        fast = 0
      const passed = new Set()
      for (let frame = 0; frame < 1400; frame++) {
        crossing(group, r, group.d - r.d, 1 / 120)
        const members = group.pack
        assert.equal(members.length, n)
        if (members[0].alert > 0.05) firstSight = true
        if (members[0].alert - members.at(-1).alert > 0.12) wave = true
        for (const [i, w] of members.entries()) {
          if (i) assert.ok(side * (members[i - 1].x - w.x) > 1.77)
          assert.ok(Number.isFinite(w.cycle) && w.velocity >= 0)
          fast = Math.max(fast, w.velocity)
          if (r.d >= w.d && !passed.has(i)) {
            assert.ok(Math.abs(w.x - r.x) >= 3.4)
            passed.add(i)
          }
        }
        r.d += r.speed / 120
        r.speed += (22 - r.speed) / 60
        if (r.d > group.d + 5) break
      }
      assert.equal(passed.size, n)
      assert.ok(firstSight && wave && fast > 6)
    }
})

test('the skier yields to a trailing wolf after the leader has cleared', () => {
  const a = { ...visitor('Gray wolf'), d: 48, active: true, x: 2.2 }
  formPack(a, () => 0.15)
  const player = { ...skier(24), d: 40 }
  assert.equal(crossing(a, player, 8, 1 / 120), true)
  assert.ok(a.pack[0].x > 3.4 && packDistance(a, player.x) < 0.4)
  assert.ok(player.speed < 6 && a.yielded)
})

test('a climbing goat plants on rendered rock triangles and finishes the ledge without sliding', () => {
  const model = wildlife('Mountain goat')
  for (const [grade, seed] of [
    [0.56, 0.29],
    [0.79, 3.64],
  ]) {
    const { height, surface } = ledge({ grade, seed })
    const rock = new Mesh(surface)
    const cast = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    const state = { clock: 0, travel: 0, gaze: 0.35, alert: 1, detail: false }
    const plants = new Map()
    let contacts = 0
    for (let k = 0; k <= 192; k++) {
      state.clock = k / 38
      state.travel = (k / 192) * climbLength
      poseClimber(model, height, state)
      assert.ok(model.body.rotation.z > 0.37)
      for (const leg of model.legs) {
        const { x, y, z, planted, step } = leg.contact
        const u = x + state.travel,
          h = model.root.position.y + y
        assert.ok(y > -0.71 && y < 0.99)
        assert.ok(h >= height(u, z) - 0.00401)
        if (k === 0 || k === 192) assert.ok(planted)
        if (!planted) continue
        const prev = plants.get(leg)
        if (prev?.step === step) {
          assert.ok(Math.abs(u - prev.u) < 1e-6 && Math.abs(h - prev.h) < 1e-6)
        } else {
          cast.ray.origin.set(u, 9, z)
          assert.ok(Math.abs(cast.intersectObject(rock)[0].point.y - h - 0.004) < 0.0001)
          contacts++
        }
        plants.set(leg, { u, h, step })
      }
    }
    assert.ok(contacts >= 27)
    assert.ok(height(climbLength, 0) - height(0, 0) > 2.5)
  }
})
