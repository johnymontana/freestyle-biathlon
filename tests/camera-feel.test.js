import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../src/terrain.js'
import { makeCourse } from '../src/geo.js'
import { Race } from '../src/race.js'
import { ReplayTape } from '../src/replay.js'
import { CameraFeel, speedLines, tuning } from '../src/camera-feel.js'
import { dressing, dressingSpots } from '../src/course-dressing.js'
import { RushWind, rushLevel } from '../src/rush-wind.js'
import { isGroomed } from '../src/speed.js'
import { ReplayTape as TapeBefore56 } from './fixtures/replay-before-56.js'
import { shootNextTarget } from './race-input.js'

const data = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
const env = { mode: 1, seconds: 12, drift: 15 }

// A chase frame on a bend, with a landing, a boost and mogul chatter along the way.
function* frames(n = 240) {
  const contact = { legs: { value: 0, velocity: 0 }, shock: 0 }
  let z = 0
  for (let i = 0; i < n; i++) {
    const t = i / 60
    const a = t * 0.4
    const v = 24 + (i > 120 ? 14 : 0)
    z += v / 60
    contact.legs.velocity = Math.sin(i * 1.3) * 2
    contact.shock = i === 200 ? 1 : Math.max(0, contact.shock - 0.03)
    const r = {
      phase: 'ski',
      speed: v,
      contact,
      boosting: i > 120,
      boostFlash: i > 120 ? Math.min(1, (i - 120) / 20) : 0,
      rush: i > 180 ? 2 : 0,
      impact: i >= 60 && i < 90 ? { t: (i - 60) / 60, speed: 14, side: 1, stomp: true, tricks: 1 } : null,
    }
    const eye = { x: Math.sin(a) * 60, y: 1000 - t * 9, z: Math.cos(a) * 60 + z }
    const focus = { x: eye.x + 1, y: eye.y - 0.5, z: eye.z + 4.5 }
    yield { r, base: { eye, focus, fov: 50 + r.boostFlash * 5 } }
  }
}

test('with reduce motion the chase camera keeps today’s position and field of view exactly', () => {
  const feel = new CameraFeel()
  feel.addTrauma(1)
  for (const { r, base } of frames()) {
    const snapshot = JSON.parse(JSON.stringify(base))
    const out = feel.frame(r, 1 / 60, base, true)
    assert.equal(out.eye, base.eye)
    assert.equal(out.focus, base.focus)
    assert.equal(out.fov, base.fov)
    assert.deepEqual([out.yaw, out.pitch, out.roll], [0, 0, 0])
    assert.deepEqual(JSON.parse(JSON.stringify(base)), snapshot)
  }
})

test('landings, bumps and boost raise trauma; shake is its square and it decays', () => {
  const feel = new CameraFeel()
  let landed = 0,
    boosted = 0,
    widest = 0
  for (const [i, { r, base }] of [...frames()].entries()) {
    const before = feel.trauma
    const out = feel.frame(r, 1 / 60, base)
    if (i === 60) landed = feel.trauma - before
    if (i === 121) boosted = out.fov - base.fov
    widest = Math.max(widest, out.fov - base.fov)
    for (const [angle, max] of [
      [out.yaw, tuning.shake.yaw],
      [out.pitch, tuning.shake.pitch],
      [out.roll, tuning.shake.roll],
    ])
      assert.ok(Math.abs(angle) <= feel.trauma ** 2 * max + 1e-12)
    assert.ok(feel.trauma >= 0 && feel.trauma <= 1)
  }
  assert.ok(landed > 0.3, `a 14 m/s landing adds trauma (${landed})`)
  assert.ok(boosted > 3, `boost kicks the field of view (${boosted})`)
  assert.ok(widest <= tuning.kick + tuning.rush + tuning.punch)
  // Boost holds a floor; once it ends the shake dies away.
  const r = { phase: 'ski', speed: 20, boostFlash: 0, rush: 0 }
  for (let i = 0; i < 120; i++)
    feel.frame(r, 1 / 60, { eye: { x: 0, y: 0, z: i / 3 }, focus: { x: 0, y: 0, z: 5 }, fov: 50 })
  assert.equal(feel.trauma, 0)
  feel.addTrauma(5)
  assert.equal(feel.trauma, 1)
  feel.addTrauma(NaN)
  assert.equal(feel.trauma, 1)
  // A first frame or a pause can hand over no usable dt; the frame stays finite.
  for (const dt of [NaN, undefined, -1, 5]) {
    const out = feel.frame(r, dt, { eye: { x: 0, y: 0, z: 1 }, focus: { x: 0, y: 0, z: 5 }, fov: 50 })
    assert.ok(
      [out.eye.x, out.eye.z, out.focus.x, out.fov, out.yaw, out.pitch, out.roll].every(Number.isFinite),
    )
  }
})

test('the spring lags only under acceleration and looks into a turn', () => {
  const feel = new CameraFeel()
  const steady = { phase: 'ski', speed: 30, boostFlash: 0 }
  let out
  // Straight and steady: no lag, no look.
  for (let i = 0; i < 120; i++) {
    const eye = { x: 0, y: 0, z: i * 0.5 }
    out = feel.frame(steady, 1 / 60, { eye, focus: { x: 0, y: 0, z: eye.z + 5 }, fov: 50 })
  }
  assert.ok(Math.abs(out.eye.z - 59.5) < 1e-6 && Math.abs(out.focus.x) < 1e-6)
  // Speeding up: the eye falls back along the motion, within the limit.
  let z = 59.5,
    v = 30
  for (let i = 0; i < 20; i++) {
    v += 25 / 60
    z += v / 60
    out = feel.frame(steady, 1 / 60, { eye: { x: 0, y: 0, z }, focus: { x: 0, y: 0, z: z + 5 }, fov: 50 })
  }
  assert.ok(out.eye.z < z - 0.05 && out.eye.z >= z - tuning.maxLag)
  // A turn from +z towards +x: the aim shifts towards +x, into the turn.
  const turn = new CameraFeel()
  let a = 0,
    p = { x: 0, z: 0 }
  for (let i = 0; i < 60; i++) {
    a += 0.6 / 60
    p = { x: p.x + Math.sin(a) * 0.5, z: p.z + Math.cos(a) * 0.5 }
    out = turn.frame(steady, 1 / 60, {
      eye: { x: p.x, y: 0, z: p.z },
      focus: { x: p.x, y: 0, z: p.z },
      fov: 50,
    })
  }
  const into = (out.focus.x - p.x) * Math.cos(a) - (out.focus.z - p.z) * Math.sin(a)
  assert.ok(into > 0.1 && into <= tuning.maxTurn + 1e-9, `aim moves into the turn (${into})`)
  // A cut resets the spring rather than swinging across the valley.
  out = turn.frame(steady, 1 / 60, {
    eye: { x: 500, y: 0, z: 500 },
    focus: { x: 500, y: 0, z: 505 },
    fov: 50,
  })
  assert.deepEqual(out.eye, { x: 500, y: 0, z: 500 })
})

test('an old tape replays with identical race state while the camera feel reads the race', () => {
  for (const id of ['logan-pass', 'rising-wolf']) {
    const run = (feel) => {
      const r = new Race(
        makeCourse(grid, id),
        () => {},
        () => 0.52,
      )
      const tape = new ReplayTape(r)
      const old = new TapeBefore56(r)
      const keys = new Set(['KeyW', 'KeyQ', 'Space', 'ShiftLeft'])
      let ticks = 0
      while (r.phase !== 'done' && ticks++ < 60000) {
        shootNextTarget(r)
        r.update(1 / 120, keys)
        tape.record(r, 1 / 120, env)
        old.record(r, 1 / 120, env)
        if (feel && ticks % 2 === 0) {
          const eye = { x: r.d, y: r.lift, z: r.x }
          feel.frame(r, 1 / 60, { eye, focus: { ...eye }, fov: 50 })
          speedLines(r)
          rushLevel(r)
        }
      }
      return { r, tape, old }
    }
    const plain = run(null)
    const felt = run(new CameraFeel())
    assert.equal(plain.r.phase, 'done')
    assert.deepEqual(felt.tape.frames, plain.tape.frames, id)
    assert.deepEqual(felt.tape.moments, plain.tape.moments, id)
    assert.deepEqual(felt.old.frames, plain.old.frames, id)
    assert.equal(felt.tape.duration, plain.tape.duration)
    for (const key of ['d', 'x', 'speed', 'score', 'boost', 'tricks', 'clock'])
      assert.deepEqual(felt.r[key], plain.r[key], `${id} ${key}`)
    // Seeking the old tape gives the same state with or without the feel. The course and actor
    // keys are per-race objects, so compare the plain values.
    const values = (s) => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'object'))
    for (let t = 0; t < plain.tape.duration; t += plain.tape.duration / 40) {
      const a = felt.old.sample(t)
      const b = plain.old.sample(t)
      assert.ok(Object.keys(values(a)).length > 10)
      assert.deepEqual(values(a), values(b), `${id} at ${t}`)
      assert.deepEqual(a.contact, b.contact)
    }
  }
})

test('groomed runs carry poles, flags and fencing outside the riders’ reach; others none', () => {
  let groomed = 0
  for (let run = 1; run <= 14; run++) {
    const course = makeCourse(grid, run - 1)
    const spots = dressingSpots(course)
    if (!isGroomed(course)) {
      assert.equal(spots.length, 0, `run ${run}`)
      continue
    }
    groomed++
    assert.ok(spots.some((s) => s.kind === 'pole') && spots.some((s) => s.kind === 'flag'), `run ${run}`)
    for (const s of spots) {
      assert.ok(Math.abs(s.x) > 10.5, 'outside the piste half width of 10 m')
      assert.ok(course.ranges.every((r) => Math.abs(s.d - r) > dressing.range))
      for (const g of course.glades)
        if (Math.sign(s.x) === g.side)
          assert.ok(s.d < g.enter - dressing.fork || s.d > g.exit + dressing.fork)
    }
  }
  assert.equal(groomed, 7)
  // Wildlife crossings stay clear.
  const course = makeCourse(grid, 0)
  const spots = dressingSpots(course, [{ kind: 'animal', d: 400 }])
  assert.ok(spots.every((s) => Math.abs(s.d - 400) > dressing.animal))
})

test('the wind layer rises with speed and boost and is safe without Web Audio', () => {
  const slow = rushLevel({ speed: 15 })
  const fast = rushLevel({ speed: 40 })
  const boost = rushLevel({ speed: 40, boostFlash: 1 })
  assert.equal(slow.gain, 0)
  assert.ok(fast.gain > slow.gain && boost.gain > fast.gain + 0.1)
  assert.ok(boost.frequency > fast.frequency)
  assert.deepEqual(rushLevel(null).gain, 0)
  assert.doesNotThrow(() => new RushWind(undefined).set(boost))
  assert.equal(speedLines({ speed: 20, boostFlash: 0 }), 0)
  assert.ok(speedLines({ speed: 40, boostFlash: 1 }) > 0.8)
})
