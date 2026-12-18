import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../src/terrain.js'
import { makeCourse } from '../src/geo.js'
import { Race } from '../src/race.js'
import { motion } from '../src/motion.js'
import { Playback, ReplayTape, frameTime } from '../src/replay.js'

const data = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
const course = makeCourse(grid, 'rising-wolf')
const env = { mode: 1, seconds: 12, drift: 15 }
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} does not match ${b}`)
function setup(c = course) {
  const r = new Race(
    c,
    () => {},
    () => 0.52,
  )
  const tape = new ReplayTape(r)
  tape.record(r, 1, env)
  assert.equal(tape.frames.length, 0)
  Object.assign(r, { phase: 'ski', speed: 20 })
  tape.record(r, 0, env)
  return { r, tape }
}

test('scrubbing interpolates ski travel and wildlife without mutating the recording or live race', () => {
  const { r, tape } = setup()
  const sheep = r.items.find((i) => i.kind === 'animal' && !i.pack)
  Object.assign(sheep, { active: true, x: -2, travel: 1 })
  r.d = 14
  r.contact.legs.value = 0.2
  r.weight.velocity = 2
  tape.record(r, 0.02, env)
  r.d = 15
  r.contact.legs.value = -0.1
  r.weight.velocity = 0
  sheep.x = 2
  tape.record(r, 0.02, { ...env, seconds: 13, drift: 24 })
  sheep.x = 8
  const halfway = tape.sample(0.03)
  near(halfway.d, 14.5)
  near(halfway.contact.legs.value, 0.05)
  near(halfway.weight.velocity, 1)
  near(halfway.seconds, 12.5)
  near(halfway.drift, 19.5)
  near(halfway.actors.get(sheep).x, 0)
  halfway.actors.get(sheep).x = 70
  halfway.contact.legs.value = 10
  near(tape.sample(0.02).actors.get(sheep).x, -2)
  near(tape.sample(0.02).contact.legs.value, 0.2)
  near(sheep.x, 8)
  near(r.contact.legs.value, -0.1)
  assert.equal(tape.sample(0).actors.size, 0)
})

test('seeking across a weather change keeps the clock and snow drift on the same preset', () => {
  const { r, tape } = setup()
  tape.record(r, 0.02, { mode: 3, seconds: 75, drift: 184 })
  tape.record(r, 0.02, { mode: 3, seconds: 77, drift: 196 })
  for (const t of [0.01, 0.03, 0.01, 0.03]) {
    const { mode, seconds, drift } = tape.sample(t)
    assert.deepEqual({ mode, seconds, drift }, t < 0.02 ? env : { mode: 3, seconds: 76, drift: 190 })
  }
})

test('branch changes and scored targets are discrete cuts, including leaving the shooting range', () => {
  const { r, tape } = setup()
  r.x = 8
  tape.record(r, 0.02, env)
  r.line = course.glades[0]
  r.x = 1
  tape.record(r, 0.02, env)
  near(tape.sample(0.039).x, 8)
  assert.equal(tape.sample(0.04).line, r.line)
  r.enterRange()
  tape.record(r, 0.02, env)
  for (let i = 0; i < 5; i++) {
    r.cooldown = 0
    r.shoot(i, 0.1, 0.05)
    tape.record(r, 0.02, env)
  }
  assert.equal(tape.sample(0.061).impacts.filter(Boolean).length, 0)
  assert.equal(tape.sample(0.09).impacts.filter(Boolean).length, 1)
  assert.equal(tape.sample(1).phase, 'leaving')
  assert.equal(tape.sample(1).hits, 5)
  r.update(1.8, new Set())
  tape.record(r, 1.8, env)
  assert.equal(tape.sample(2).phase, 'ski')
  assert.equal(tape.sample(2).impacts, null)
})

test('full runs preserve trick poses, landing events and results through repeated seeks', () => {
  for (const c of [course, makeCourse(grid, 'logan-pass')]) {
    const { r, tape } = setup(c)
    const keys = new Set(['KeyW', 'KeyQ', 'Space'])
    let ticks = 0
    while (r.phase !== 'done' && ticks++ < 60000) {
      if (r.phase === 'range' && !r.cooldown) r.shoot(r.targets.indexOf(false))
      r.update(1 / 120, keys)
      tape.record(r, 1 / 120, env)
    }
    assert.equal(r.phase, 'done')
    const marks = (type) => tape.moments.filter((m) => m.type === type)
    assert.equal(marks('range').length, 2)
    assert.equal(marks('trick').length, r.tricks)
    assert.ok(marks('landing').length >= 3)
    assert.ok(tape.frames.length < tape.duration * 64)
    if (c.snow) assert.ok(marks('moguls').length > 0)
    const before = [r.score, r.hits, r.tricks, r.d, r.elapsed]
    for (const { at } of marks('landing').reverse()) {
      const impact = tape.sample(at)
      assert.ok(impact.impact && !impact.air)
      assert.ok(tape.sample(at - 0.05).air)
      assert.ok(
        motion(tape.sample(at + 0.1), at)
          .hips.toArray()
          .every(Number.isFinite),
      )
    }
    const trick = marks('trick')[0]
    const spin = tape.sample(trick.at + 0.26)
    assert.equal(spin.air.rot.at(-1).type, 'spin')
    assert.ok(motion(spin, trick.at).flightWeight > 0)
    assert.deepEqual([r.score, r.hits, r.tricks, r.d, r.elapsed], before)
    assert.equal(tape.sample(tape.duration).score, r.score)
    assert.equal(tape.sample(tape.duration).hits, 10)
  }
})

test('instant rewind, precise stepping, clip boundaries and full playback share one clock', () => {
  const { r, tape } = setup()
  for (let i = 0; i < 720; i++) tape.record(r, frameTime, env)
  const player = new Playback(tape)
  near(player.position, 4)
  player.advance(1)
  near(player.position, 4.5)
  player.step(-1)
  player.advance(1)
  near(player.position, 4.5 - frameTime)
  player.step(1)
  near(player.position, 4.5)
  player.highlight({ start: 4, end: 5 })
  player.advance(2.2)
  near(player.position, 4.1)
  player.seek(10)
  assert.equal(player.loop, null)
  player.advance(7)
  assert.equal(player.playing, false)
  near(player.position, 12)
  player.toggle()
  near(player.position, 0)
  const full = new Playback(tape, true)
  near(full.position, 0)
  near(full.rate, 1)
})
