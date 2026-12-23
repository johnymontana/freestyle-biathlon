import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { mix, unpack } from '../src/terrain.js'
import { makeCourse } from '../src/geo.js'
import { Race, loopAt } from '../src/race.js'
import { acts, motion } from '../src/motion.js'
import { FAR, Playback, RIVAL_RATE, ReplayTape, frameTime } from '../src/replay.js'
import { TAPE_FORMAT, readTape, writeTape } from '../src/replay/file.js'
import { randomFrom } from '../src/botany.js'
import { rival } from '../src/rivals/policy.js'
import { rivals, startHeat } from '../src/rivals/field.js'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { ReplayTape as TapeBefore56 } from './fixtures/replay-before-56.js'
import { TARGETS, sight } from '../src/marksmanship.js'
import { rangeSetup } from '../src/range-grades.js'
import { v3 } from '../src/rivals/policy.js'
import { aimNextTarget, shootNextTarget } from './race-input.js'
import { PAIR_RANGE, pairOffset } from '../src/replay-camera.js'
import { PASS_LEAD, PASS_TAIL } from '../src/replay/heat-moments.js'
import { Heat, human } from '../src/heat.js'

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
      shootNextTarget(r)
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

// Rivals on the tape (#56).
const lines = (id) => JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url)))
// A heat on course id with n rivals, recorded for up to `seconds` of heat time.
function heatTape(id, n, seconds, seed = 1, rules = '1') {
  const c = makeCourse(grid, id)
  const heat = startHeat(c, n, { seed, rules, policy: rival, lines: lines(id) })
  const tape = new ReplayTape(heat.player.race, heat)
  const keys = new Set(['KeyW'])
  while (heat.player.race.phase !== 'done' && heat.clock < seconds) {
    shootNextTarget(heat.player.race)
    heat.update(1 / 90, keys, 0)
    tape.record(heat.player.race, 1 / 90, env)
  }
  return { heat, tape }
}
let recorded
const field = () => (recorded ??= heatTape('rising-wolf', 7, 300))
// Seeded times over the whole tape.
const times = (tape, n, seed = 9) => {
  const random = randomFrom(seed)
  return Array.from({ length: n }, () => random() * tape.duration)
}

test('a heat tape stores the seed, the rider ids and one state per rival in rider order', () => {
  const { heat, tape } = field()
  assert.equal(tape.seed, 1)
  assert.deepEqual(
    tape.riders,
    heat.riders.map((r) => r.id),
  )
  const state = tape.sample(tape.duration / 2)
  assert.deepEqual(
    state.rivals.map((r) => r.id),
    rivals(heat).map((r) => r.id),
  )
  for (const r of state.rivals) {
    assert.ok(Number.isFinite(r.d) && Number.isFinite(r.lateral))
    if (r.far) continue
    assert.ok(r.weight && Number.isFinite(r.speed))
    assert.ok(
      motion(r, r.elapsed + 3)
        .hips.toArray()
        .every(Number.isFinite),
    )
  }
  // Near rows are rich and far rows are bare, at about 30 Hz, never faster than every physics
  // tick.
  for (const track of tape.rivals) {
    assert.ok(track.base.length < tape.duration * (RIVAL_RATE + 4), String(track.base.length))
    assert.ok(track.detail.length <= track.base.length)
  }
})

test('a rival more than 300 m from the player keeps only where it is, and is never lerped into', () => {
  const { heat, tape } = heatTape('logan-pass', 2, 5)
  const [a] = rivals(heat)
  const track = tape.rivals[0]
  const near = track.base.length - 1
  assert.ok(track.base.get('detail', near) >= 0)
  a.race.d = heat.player.race.d + FAR + 50
  tape.record(heat.player.race, 1 / 90, env)
  const far = track.base.length - 1
  assert.equal(far, near + 1, 'leaving the band cuts a row at once')
  assert.equal(track.base.get('detail', far), -1)
  const state = tape.sample(tape.duration).rivals[0]
  assert.deepEqual(
    [state.far, state.d, state.contact, state.air, state.ramp],
    [true, Math.fround(a.race.d), null, null, null],
  )
  const between = tape.sample(tape.duration - 1 / 180).rivals[0]
  assert.equal(between.far, false)
  assert.equal(between.d, track.base.get('d', near))
})

test('a rival on snow leaving the 300 m band keeps its last contact until the far row', () => {
  const { tape } = field()
  let leaving = 0
  for (const track of tape.rivals) {
    const { base } = track
    for (let i = 0; i + 1 < base.length; i++) {
      const j = base.get('detail', i)
      if (j < 0 || base.get('detail', i + 1) >= 0) continue
      const [t0, t1] = [base.get('t', i), base.get('t', i + 1)]
      const before = tape.sampleRival(track, t0)
      if (!before.contact) continue
      leaving++
      for (const f of [0.25, 0.5, 0.75]) {
        const mid = tape.sampleRival(track, mix(t0, t1, f))
        assert.equal(mid.far, false)
        assert.deepEqual(mid.contact, before.contact)
      }
      assert.equal(tape.sampleRival(track, t1).contact, null)
    }
  }
  assert.ok(leaving > 0, 'a rival left the band on snow in this heat')
})

test('sampling twice, seeking backwards then forwards, gives identical rival states', () => {
  const { tape } = field()
  const at = times(tape, 40)
  const first = at.map((t) => tape.sample(t).rivals)
  const back = at.toReversed().map((t) => tape.sample(t).rivals)
  assert.deepEqual(back.toReversed(), first)
  // Frame by frame backwards, then forwards over the same frames.
  const play = new Playback(tape, true)
  const frames = Array.from({ length: 30 }, (_, i) => at[3] - i * frameTime)
  const backwards = frames.map((t) => (play.seek(t), play.advance(0).rivals))
  const forwards = frames.toReversed().map((t) => (play.seek(t), play.advance(0).rivals))
  assert.deepEqual(forwards.toReversed(), backwards)
})

test('playback never runs a rider: drives and Race.update that throw do not break it', () => {
  const { heat, tape } = field()
  const before = times(tape, 20).map((t) => tape.sample(t))
  const saved = heat.riders.map((r) => [r.drive, r.race.update])
  const boom = () => {
    throw new Error('replay ran the race')
  }
  for (const r of heat.riders) {
    r.drive = boom
    r.race.update = boom
  }
  try {
    assert.deepEqual(
      times(tape, 20).map((t) => tape.sample(t)),
      before,
    )
    const play = new Playback(tape, true)
    while (play.position < tape.duration) play.advance(1 / 30)
  } finally {
    heat.riders.forEach((r, i) => ([r.drive, r.race.update] = saved[i]))
  }
})

test('a rival entering a fork between two rows is never drawn between the piste and the fork', () => {
  const { tape } = field()
  let entries = 0
  for (const track of tape.rivals) {
    const { base } = track
    for (let i = 1; i < base.length; i++) {
      if (base.get('line', i) === base.get('line', i - 1)) continue
      entries++
      const [t0, t1] = [base.get('t', i - 1), base.get('t', i)]
      const before = tape.sampleRival(track, t0)
      for (const f of [0.25, 0.5, 0.75]) {
        const mid = tape.sampleRival(track, mix(t0, t1, f))
        assert.equal(mid.line, before.line)
        assert.equal(mid.lateral, before.lateral)
        assert.equal(mid.d, before.d)
      }
      assert.notEqual(tape.sampleRival(track, t1).line, before.line)
    }
  }
  assert.ok(entries > 0, 'some rival took a fork in this heat')
})

// A frame or sample without the range's clocks, as tapes were before the rifle came into the hands.
function withoutClocks(frame) {
  const { clock, cooldown, ...rest } = frame
  return rest
}
test('a tape without a heat is frame-for-frame what it was before rivals reached the tape', () => {
  // One race recorded on the frozen pre-#56 tape and on today's, in the same process, so the
  // comparison is exact on every machine.
  for (const id of ['rising-wolf', 'logan-pass']) {
    const c = makeCourse(grid, id)
    const { r, tape } = setup(c)
    const before = new TapeBefore56(r)
    before.frames = tape.frames.map((f) => ({ ...f }))
    before.moments = tape.moments.map((m) => ({ ...m }))
    Object.assign(before, { duration: tape.duration, nextSample: tape.nextSample })
    const keys = new Set(['KeyW', 'KeyQ', 'Space'])
    const clocks = []
    let ticks = 0
    while (r.phase !== 'done' && ticks++ < 60000) {
      shootNextTarget(r)
      r.update(1 / 120, keys)
      tape.record(r, 1 / 120, env)
      before.record(r, 1 / 120, env)
      if (r.phase === 'range' || r.phase === 'leaving')
        clocks.push({ t: tape.duration, phase: r.phase, clock: r.clock, cooldown: r.cooldown })
    }
    assert.equal(tape.rivals.length, 0)
    assert.equal(tape.sample(1).rivals, undefined)
    assert.equal(tape.frames.length, before.frames.length, id)
    assert.deepEqual(tape.frames, before.frames, id)
    // Since the rifle came into the hands (#166) a state sampled at a range also has the range's
    // clocks, which place it, from a few marks beside the frames; everything else is as it was.
    assert.ok(
      clocks.length > 0 && tape.ranges.length / 3 < clocks.length / 20,
      `${id}: ${tape.ranges.length / 3} marks for ${clocks.length} ticks`,
    )
    for (const { t, phase, clock, cooldown } of clocks) {
      const state = tape.sample(t)
      assert.equal(state.phase, phase, `${id} at ${t}`)
      assert.ok(
        Math.abs(state.clock - clock) < 0.02 && Math.abs(state.cooldown - cooldown) < 0.02,
        `${id} at ${t}`,
      )
    }
    assert.deepEqual(tape.moments, before.moments, id)
    assert.equal(tape.duration, before.duration)
    for (const t of times(tape, 50))
      assert.deepEqual(withoutClocks(tape.sample(t)), before.sample(t), `${id} at ${t}`)
  }
})

// Coverage instrumentation adds to the heap as it does to timings, which the coverage run skips
// for the same reason; CI's verify job measures without it.
const coverage = !!process.env.NODE_V8_COVERAGE
test(
  'a 100 s heat with seven rivals keeps its tape under 13 MB',
  { skip: coverage && 'heap measured without coverage' },
  () => {
    setFlagsFromString('--expose-gc')
    const gc = runInNewContext('gc')
    const used = () => {
      gc()
      gc()
      const { heapUsed, arrayBuffers } = process.memoryUsage()
      return heapUsed + arrayBuffers
    }
    // Build and drop the tape in calls that have returned, so no temporary in this frame keeps it.
    const box = {}
    const fill = () => {
      box.run = heatTape('rising-wolf', 7, 100, 3)
      return [box.run.tape.duration, box.run.tape.rivalBytes]
    }
    const [duration, rivalBytes] = fill()
    assert.ok(duration > 90, String(duration))
    const withTape = used()
    ;(() => (box.run.tape = null))()
    const bytes = withTape - used()
    // The player's frames, wildlife poses included, are most of it; the rivals' columns are packed.
    // Reported on a pass too, so the headroom shows in CI's log as replay work adds to the tape.
    console.log(
      `tape of a 100 s heat with seven rivals: ${(bytes / 2 ** 20).toFixed(3)} MB, ` +
        `rival columns ${(rivalBytes / 2 ** 20).toFixed(3)} MB, limit 13 MB`,
    )
    assert.ok(bytes > rivalBytes, 'the measure sees the tape')
    // CI's heap reads about 1 MB above a local run: main read 11.97–11.98 MB there against the old
    // 12 MB limit, and the trick economy's held moves took it to 12.000 MB, so the limit is 13 MB.
    assert.ok(bytes < 13 * 2 ** 20, `${(bytes / 2 ** 20).toFixed(1)} MB`)
    assert.ok(rivalBytes < 2.5 * 2 ** 20, `${(rivalBytes / 2 ** 20).toFixed(1)} MB of rival columns`)
  },
)

test('a tape written to a buffer and read back samples the same at 100 seeded times', () => {
  const { heat, tape } = field()
  const buffer = writeTape(tape)
  assert.ok(buffer instanceof ArrayBuffer)
  // A rules 1 tape keeps version 1, byte for byte (#327).
  assert.equal(new DataView(buffer).getUint32(4, true), 1)
  const copy = readTape(buffer, heat.player.race)
  assert.equal(copy.seed, tape.seed)
  assert.deepEqual(copy.riders, tape.riders)
  assert.deepEqual(copy.moments, tape.moments)
  assert.equal(copy.duration, tape.duration)
  for (const t of times(tape, 100, 4)) assert.deepEqual(copy.sample(t), tape.sample(t), String(t))
  // A range's impacts keep their holes.
  const range = tape.frames.find((f) => f.impacts)
  const saved = range.impacts
  range.impacts = []
  range.impacts[2] = { dx: 0.1, dy: -0.2 }
  const holes = readTape(writeTape(tape), heat.player.race).frames[tape.frames.indexOf(range)].impacts
  range.impacts = saved
  assert.deepEqual(holes, [, , { dx: 0.1, dy: -0.2 }])
  // Another format, course or wildlife roll is refused.
  const rolled = startHeat(heat.player.race.course, 1, { seed: 2 })
  assert.throws(() => readTape(buffer, rolled.player.race), /wildlife roll/)
  const other = buffer.slice(0)
  new DataView(other).setUint32(4, TAPE_FORMAT + 1, true)
  assert.throws(() => readTape(other, heat.player.race), /format/)
  assert.throws(() => readTape(buffer, new Race(makeCourse(grid, 'logan-pass'))), /not logan-pass/)
})
test('seeking across a rules 2 wipeout reproduces the same pose inputs', () => {
  const r = new Race(
    course,
    () => {},
    () => 0.52,
    { rules: '2' },
  )
  const tape = new ReplayTape(r)
  const step = 1 / 120
  const keys = new Set()
  let fellAt = null
  for (let k = 0; k < 8 / step; k++) {
    r.update(step, keys, Math.sin(k / 50))
    tape.record(r, step, env)
    if (r.phase === 'ski' && fellAt === null && r.elapsed > 2) {
      r.balance = 0
      r.air = null
      r.knockdown()
      fellAt = tape.duration
    }
  }
  assert.ok(fellAt > 0)
  assert.deepEqual(
    tape.moments.filter((m) => m.type === 'fall').map((m) => m.title),
    ['Wipeout'],
  )
  // Pose inputs at a time, without the shared course and the live wildlife map.
  const pose = (state) => JSON.stringify({ ...state, course: null, actors: [...state.actors.values()] })
  const times = [fellAt - 0.3, fellAt + 0.01, fellAt + 0.8, fellAt + 1.59, fellAt + 2.2]
  const forward = times.map((t) => pose(tape.sample(t)))
  const during = tape.sample(fellAt + 0.8)
  assert.equal(during.down.cause, 'knockdown')
  assert.ok(Math.abs(during.down.t - 0.8) < 0.02)
  assert.equal(tape.sample(fellAt - 0.3).down, null)
  assert.equal(tape.sample(fellAt + 2.2).down, null)
  // Seek backwards and forwards through the fall: every sample is unchanged.
  const playback = new Playback(tape)
  for (const i of [4, 0, 2, 3, 1, 2]) {
    playback.seek(times[i])
    playback.playing = false
    assert.equal(pose(playback.advance(0)), forward[i])
  }
})

test('a rules 2 tape records the tow and seeking does not change it; a rules 1 tape has none', () => {
  const make = (rules) =>
    new Race(
      course,
      () => {},
      () => 0.52,
      { rules },
    )
  const r = make('2')
  const tape = new ReplayTape(r)
  const step = 1 / 120
  const keys = new Set()
  for (let k = 0; k < 6 / step; k++) {
    // A heat would set the tow; here it rises over the run.
    r.tow = Math.min(1, r.elapsed / 6)
    r.update(step, keys, 0)
    tape.record(r, step, env)
  }
  // The tape starts at Go, after the count.
  const times = [0.2, 0.4, 0.6, 0.8].map((f) => f * tape.duration)
  const forward = times.map((t) => tape.sample(t).tow)
  assert.ok(forward[0] > 0, String(forward[0]))
  for (let i = 1; i < forward.length; i++) assert.ok(forward[i] > forward[i - 1] && forward[i] <= 1)
  const playback = new Playback(tape)
  for (const i of [3, 0, 2, 1]) {
    playback.seek(times[i])
    playback.playing = false
    assert.equal(playback.advance(0).tow, forward[i])
  }
  const plain = make('1')
  const plainTape = new ReplayTape(plain)
  for (let k = 0; k < 5 / step; k++) {
    plain.update(step, keys, 0)
    plainTape.record(plain, step, env)
  }
  assert.ok(!('tow' in plainTape.sample(1)))
})

test('a crystal another rider took leaves the snow on the tape, before and after a seek', () => {
  const r = new Race(
    course,
    () => {},
    () => 0.52,
    { rules: '2' },
  )
  const tape = new ReplayTape(r)
  const gems = r.items.filter((i) => i.kind === 'gem')
  const k = 1
  const step = 1 / 120
  const keys = new Set()
  for (let n = 0; n < 6 / step; n++) {
    // A heat under shared crystals (#145) marks a crystal taken once a rival reaches it first.
    if (n === Math.round(4 / step)) r.crystalTaken(r.items.indexOf(gems[k]))
    r.update(step, keys, 0)
    tape.record(r, step, env)
  }
  const bit = 1 << k
  const before = tape.sample(0.2 * tape.duration).collected & bit
  const after = tape.sample(tape.duration).collected & bit
  assert.equal(before, 0, 'not yet taken early in the run')
  assert.equal(after, bit, 'taken by the end')
  const playback = new Playback(tape)
  playback.seek(0.2 * tape.duration)
  playback.playing = false
  assert.equal(playback.advance(0).collected & bit, 0, 'a seek back shows it again')
  assert.ok(!gems[k].collected, 'the player never collected it')
})

test('under rules 2 a rival wipeout is on the tape, survives a seek and a round trip', () => {
  const { heat, tape } = heatTape('logan-pass', 2, 6, 1, '2')
  const [a] = rivals(heat)
  // Knock the near rival down, then record a second and a half of it on the snow.
  a.race.d = heat.player.race.d + 5
  a.race.air = null
  a.race.balance = 0
  a.race.knockdown()
  const fell = tape.duration
  for (let k = 0; k < 135; k++) {
    heat.update(1 / 90, new Set(), 0)
    tape.record(heat.player.race, 1 / 90, env)
  }
  const at = (t) => tape.sample(t).rivals[0]
  assert.equal(at(fell - 0.2).down, null)
  const during = at(fell + 0.8)
  assert.equal(during.down.cause, 'knockdown')
  assert.ok(Math.abs(during.down.t - 0.8) < 0.05, String(during.down.t))
  assert.ok(during.down.recovery > 0)
  // Seeking back and forth gives the same state; so does a tape read back from its bytes.
  const again = [fell + 1.2, fell - 0.2, fell + 0.8].map((t) => JSON.stringify(at(t)))
  assert.equal(again[2], JSON.stringify(during))
  const read = readTape(writeTape(tape), heat.player.race)
  assert.deepEqual(read.sample(fell + 0.8).rivals[0].down, during.down)
  // A rules 1 tape has no down on its rivals, as its player frames have none.
  assert.equal('down' in field().tape.sample(10).rivals[0], false)
})

test("under lanes a rival's fallen targets are on the tape, match live after seeking and a round trip", () => {
  const c = makeCourse(grid, 'rising-wolf')
  const heat = startHeat(c, 3, { seed: 2, rules: '2', policy: rival, lines: lines('rising-wolf') })
  const tape = new ReplayTape(heat.player.race, heat)
  const keys = new Set(['KeyW'])
  const live = []
  const seen = new Map()
  while (heat.player.race.phase !== 'done' && heat.clock < 240) {
    shootNextTarget(heat.player.race)
    heat.update(1 / 90, keys, 0)
    tape.record(heat.player.race, 1 / 90, env)
    rivals(heat).forEach((rider, k) => {
      const r = rider.race
      if (!r.targets || Math.abs(r.d - heat.player.race.d) > FAR) return
      const mask = r.targets.map(Boolean).join()
      if (seen.get(k) === mask) return
      seen.set(k, mask)
      live.push({ t: tape.duration, k, targets: [...r.targets] })
    })
  }
  // Rivals hit targets at a range, and each change was seen live within the 300 m band.
  assert.ok(
    live.some((s) => s.targets.some(Boolean)),
    'no rival hit a target',
  )
  const read = readTape(writeTape(tape), heat.player.race)
  // Sampled in a shuffled order, from the tape and from its bytes, every change matches live.
  const order = live.map((s, i) => [randomFrom(i + 3)(), s]).sort((a, b) => a[0] - b[0])
  for (const [, s] of order)
    for (const from of [tape, read])
      assert.deepEqual(from.sample(s.t).rivals[s.k].targets, s.targets, `t ${s.t}`)
  // A rules 1 heat records no targets, so its tape's bytes are what they were.
  const one = field().tape
  assert.ok(one.rivals.every((track) => !('targets' in track)))
  assert.equal(JSON.stringify(writeTape(one)).includes('"targets"'), false)
  assert.equal('targets' in one.sample(one.duration / 2).rivals[0], false)
})

test('a rival at a range keeps its clocks on the tape, through a seek and a round trip', () => {
  const { heat, tape } = field()
  // The first moment a near rival is at a range, and a little later.
  const step = 1 / RIVAL_RATE
  let at = null,
    k = -1
  for (let t = 0; t < tape.duration && at === null; t += step) {
    const i = tape.sample(t).rivals.findIndex((r) => !r.far && r.phase === 'range')
    if (i >= 0) [at, k] = [t + 2 * step, i]
  }
  assert.ok(at !== null, 'a rival shoots near the player')
  const state = (t) => tape.sample(t).rivals[k]
  const early = state(at)
  assert.equal(early.phase, 'range')
  assert.ok(early.clock > 0 && early.clock <= 16 && early.cooldown >= 0, JSON.stringify(early))
  // The clock runs down with the tape; seeking back gives the same state.
  const later = state(at + 0.5)
  if (later.phase === 'range') assert.ok(Math.abs(early.clock - later.clock - 0.5) < 0.05)
  const again = [at + 0.5, at - 1, at].map((t) => JSON.stringify(state(t)))
  assert.equal(again[2], JSON.stringify(early))
  const read = readTape(writeTape(tape), heat.player.race)
  const back = read.sample(at).rivals[k]
  assert.ok(Math.abs(back.clock - early.clock) < 1e-4 && Math.abs(back.cooldown - early.cooldown) < 1e-4)
  // A seek that lands between two of the rival's range marks rebuilds the clocks from the
  // earlier mark and the time alone: the same after seeking away, and after a round trip.
  const marks = tape.rivals[k].ranges
  let m = 3
  while (m + 3 < marks.length && marks[m + 3] - marks[m] < 0.2) m += 3
  const between = (marks[m] + marks[m + 3]) / 2
  const there = state(between)
  if (there.phase === 'range' || there.phase === 'leaving') {
    assert.ok(Math.abs(there.clock - (marks[m + 1] - (between - marks[m]))) < 0.02, JSON.stringify(there))
    state(between + 3)
    state(0)
    assert.equal(JSON.stringify(state(between)), JSON.stringify(there))
    assert.equal(JSON.stringify(read.sample(between).rivals[k]), JSON.stringify(there))
  } else assert.fail(`no range state between marks at ${between}`)
  // Out of a range a rival carries no clocks.
  assert.equal('clock' in state(1), false)
})

test('a rival row replaced at the same moment takes its trick list with it', () => {
  const c = makeCourse(grid, 'rising-wolf')
  const heat = startHeat(c, 3, { seed: 4, policy: rival, lines: lines('rising-wolf') })
  const tape = new ReplayTape(heat.player.race, heat)
  const keys = new Set(['KeyW'])
  const air = () =>
    tape.live.find(({ rider }) => rider.race.air && Math.abs(rider.race.d - heat.player.race.d) < FAR)
  while (!air() && heat.clock < 200) {
    shootNextTarget(heat.player.race)
    heat.update(1 / 90, keys, 0)
    tape.record(heat.player.race, 1 / 90, env)
  }
  const { rider, track } = air()
  const rot = rider.race.air.rot
  // Two new trick lists at one moment: the second capture replaces the first and its list.
  for (const type of ['grab', 'spin']) {
    rider.race.air.rot = [...rot, { type, t: 0, end: 1, side: 1 }]
    tape.record(heat.player.race, 0, env, true)
  }
  // Every list is some jump row's: none is left behind by a replaced row.
  const used = new Set()
  for (let f = 0; f < track.flight.length; f++) used.add(track.flight.get('rot', f))
  assert.deepEqual(
    track.rots.map((_, k) => used.has(k)),
    track.rots.map(() => true),
  )
  assert.equal(track.rots.at(-1).at(-1).type, 'spin')
  assert.equal(track.flight.get('rot', track.flight.length - 1), track.rots.length - 1)
  rider.race.air.rot = rot
})

test('seeking a replay reproduces a held and tweaked grab (#156)', () => {
  const c = makeCourse(grid, 'logan-pass')
  const r = new Race(c, () => {}, randomFrom(3), { rules: '4' })
  while (r.phase === 'count') r.update(1 / 60, new Set())
  const jump = r.items.find((i) => i.kind === 'jump' && !i.line)
  Object.assign(r, { d: jump.d - jump.length - 6, x: jump.x, speed: 22 })
  const tape = new ReplayTape(r)
  const crouch = new Set(['Space'])
  for (let i = 0; !r.air && i < 600; i++) {
    r.update(1 / 60, crouch)
    tape.record(r, 1 / 60, env)
  }
  r.trick('grab')
  const keys = new Set(['KeyF', 'ShiftLeft'])
  const live = []
  while (r.air && r.air.t < 1.4) {
    r.update(1 / 60, keys)
    tape.record(r, 1 / 60, env)
    live.push({ t: tape.duration, hold: r.air.rot[0].hold, pose: motion(r, tape.duration) })
  }
  assert.ok(r.air.rot[0].hold > 0.5, 'held')
  // Past the tweak's ease-in, so the pose between frames is exact.
  const picks = live.filter((x, i) => i % 7 === 3 && x.hold > 0.2)
  // Forwards, then seeking backwards.
  for (const { t, hold, pose } of [...picks, ...picks.toReversed()]) {
    const seen = tape.sample(t)
    near(seen.air.rot[0].hold, hold)
    const replayed = motion(seen, t)
    near(replayed.pivot.angleTo(pose.pivot), 0)
    for (const [i, l] of replayed.limbs.entries()) near(l.palm.distanceTo(pose.limbs[i].palm), 0)
  }
})
// Passes and falls in the moment list (#67).
// One tick of a heat and its tape; returns the tape time of each new event's tick by seq.
function tick(heat, tape, logged, keys = new Set(['KeyW'])) {
  const from = heat.events.length
  shootNextTarget(heat.player.race)
  heat.update(1 / 90, keys, 0)
  tape.record(heat.player.race, 1 / 90, env)
  for (const e of heat.events.slice(from)) logged.set(e.seq, tape.duration)
}
// The player and one rival on Logan Pass, with the rival put just ahead, then just behind, then
// ahead again: two passes, one each way.
function scriptedPasses(rules = '1') {
  const c = makeCourse(grid, 'logan-pass')
  const heat = startHeat(c, 1, { seed: 5, rules, policy: rival, lines: lines('logan-pass') })
  const tape = new ReplayTape(heat.player.race, heat)
  const logged = new Map()
  const [a] = rivals(heat)
  const me = heat.player.race
  while (me.phase !== 'ski' || me.elapsed < 4) tick(heat, tape, logged)
  assert.equal(overtakes(heat).length, 0, 'no pass before the script')
  for (const ahead of [5, -5, 5]) {
    a.race.d = me.d + ahead
    for (let k = 0; k < 30; k++) tick(heat, tape, logged)
  }
  return { heat, tape, logged, rival: a }
}
const overtakes = (heat) => heat.events.filter((e) => e.kind === 'overtake')
let scripted
const passes = () => (scripted ??= scriptedPasses())

test('a heat with two passes gives two pass moments at the tape times of their events', () => {
  const { heat, tape, logged, rival: a } = passes()
  const events = overtakes(heat)
  assert.deepEqual(
    events.map((e) => [e.rider, e.passed]),
    [
      ['player', a.id],
      [a.id, 'player'],
    ],
  )
  const moments = tape.moments.filter((m) => m.type === 'pass')
  assert.deepEqual(
    moments.map(({ title, rider }) => [title, rider]),
    [
      ['Passed ' + a.name, a.id],
      ['Passed by ' + a.name, a.id],
    ],
  )
  moments.forEach((m, i) => {
    near(m.at, logged.get(events[i].seq))
    near(m.start, m.at - PASS_LEAD)
    near(m.end, m.at + PASS_TAIL)
  })
  // The moments are on the tape, so they survive a round trip and need no heat to play.
  assert.deepEqual(readTape(writeTape(tape), heat.player.race).moments, tape.moments)
})

test('a heat without passes gives no pass moments, and a tape without a heat none at all', () => {
  const { heat, tape } = heatTape('logan-pass', 1, 3)
  assert.equal(overtakes(heat).length, 0)
  assert.equal(tape.moments.filter((m) => m.type === 'pass').length, 0)
  const { tape: solo } = setup()
  assert.equal(solo.heatEvents, null)
  assert.ok(solo.moments.every((m) => m.rider === undefined))
})

test('seeking to a pass moment and stepping backwards shows the same poses each time', () => {
  const { tape } = passes()
  const pose = (state) =>
    JSON.stringify({
      ...state,
      course: null,
      actors: [...state.actors.values()],
      rivals: state.rivals.map((r) => ({ ...r, course: null })),
    })
  const moment = tape.momentNear(tape.duration, ['pass'])
  const watch = () => {
    const play = new Playback(tape)
    play.highlight(moment)
    play.playing = false
    const seen = [pose(play.advance(0))]
    for (let i = 0; i < 40; i++) {
      play.step(-1)
      seen.push(pose(play.advance(0)))
    }
    return seen
  }
  const first = watch()
  assert.deepEqual(watch(), first)
  // Both riders are on the tape at the moment, near enough to frame together.
  const play = new Playback(tape)
  play.highlight(moment)
  play.playing = false
  play.state = play.advance(0)
  assert.equal(play.pair, moment.rider)
  const offset = pairOffset(play)
  assert.ok(offset && Math.hypot(offset.along, offset.across) <= PAIR_RANGE)
  // Leaving the loop leaves the pair.
  play.seek(0)
  assert.equal(play.pair, null)
})

test('Watch opens within a second of the story and preserves the full replay loop', () => {
  const play = new Playback({ duration: 30 })
  for (const at of [0.1, 6.72, 30]) {
    const start = Math.max(0, at - 3)
    const moment = { type: 'story', start, at, end: at + 2, rider: 'b' }
    play.highlight(moment)
    assert.ok(play.position <= at && at - play.position < 1)
    assert.deepEqual(play.loop, { start, end: Math.min(at + 2, play.duration) })
    assert.equal(play.pair, 'b')
    play.highlight({ ...moment, type: 'pass' })
    assert.equal(play.position, start)
  }
})

test('momentNear finds the nearest moment, of a type when asked', () => {
  const { tape } = passes()
  const [first, second] = tape.moments.filter((m) => m.type === 'pass')
  assert.equal(tape.momentNear(first.at + 0.1, ['pass']), first)
  assert.equal(tape.momentNear(second.at - 0.1, ['pass']), second)
  assert.equal(tape.momentNear(0).type, 'start')
  assert.equal(tape.momentNear(5, ['knockdown']), null)
})

test('the other rider is framed only within 60 m', () => {
  const view = { pair: 'b', state: { d: 100, x: 0, line: null, rivals: [{ id: 'b', d: 130, lateral: 4 }] } }
  assert.deepEqual(pairOffset(view), { along: 30, across: 4, weight: 1 })
  // The camera eases out over the last 10 m rather than cutting at 60.
  view.state.rivals[0] = { id: 'b', d: 100 + PAIR_RANGE - 5, lateral: 0 }
  near(pairOffset(view).weight, 0.5)
  view.state.rivals[0].d = 100 + PAIR_RANGE + 1
  assert.equal(pairOffset(view), null)
  assert.equal(pairOffset({ ...view, pair: 'c' }), null)
  assert.equal(pairOffset({ ...view, pair: null }), null)
})

test('with the player last away in an interval start, pass moments are at the tape time of the event', () => {
  // The heat clock runs ahead of the tape by the player's start gap: the moments must not.
  const c = makeCourse(grid, 'logan-pass')
  const drive = (p) => rival(p, lines('logan-pass'))
  const heat = new Heat(
    c,
    [
      { id: 'a', name: 'Ada', drive },
      { id: 'b', name: 'Bo', drive },
      { id: 'player', name: 'You', drive: human },
    ],
    { seed: 3, rules: '1', start: { type: 'interval', gap: 4 }, penalties: true },
  )
  const tape = new ReplayTape(heat.player.race, heat)
  const logged = new Map()
  while (heat.clock < 36 && heat.player.race.phase !== 'done') tick(heat, tape, logged)
  const events = overtakes(heat).filter((e) => e.rider === 'player' || e.passed === 'player')
  const moments = tape.moments.filter((m) => m.type === 'pass')
  assert.ok(events.length > 0, 'the player passes or is passed')
  assert.equal(moments.length, events.length)
  moments.forEach((m, i) => {
    near(m.at, logged.get(events[i].seq))
    assert.ok(events[i].t - m.at > 7, 'the heat clock leads the tape by the start gap')
  })
})

test('a pass between a takeoff and its first trick still lets the trick replace the takeoff', () => {
  const { r, tape } = setup()
  const prev = { phase: 'ski', air: null, down: null }
  const air = { ramp: true, duration: 1, rot: [] }
  Object.assign(r, { air, down: null })
  tape.mark(r, prev, null)
  assert.equal(tape.moments.at(-1).title, 'Takeoff')
  tape.moments.push({ type: 'pass', title: 'Passed Bo', at: tape.duration, start: 0, end: 1, rider: 'b' })
  const move = { type: 'spin', t: 0, end: 0.55 }
  air.rot = [move]
  tape.mark(r, { ...prev, air: { rot: [] } }, move)
  assert.deepEqual(
    tape.moments.slice(-3).map((m) => m.title),
    ['Start', 'Passed Bo', '360'],
  )
})

// A rules 2 heat on Logan Pass with one rival, four seconds into the race.
function knockdownHeat() {
  const c = makeCourse(grid, 'logan-pass')
  const heat = startHeat(c, 1, { seed: 5, rules: '2', policy: rival, lines: lines('logan-pass') })
  const tape = new ReplayTape(heat.player.race, heat)
  const logged = new Map()
  while (heat.player.race.phase !== 'ski' || heat.player.race.elapsed < 4) tick(heat, tape, logged)
  return { heat, tape, logged, rival: rivals(heat)[0] }
}

test('a shove that knocks a rider down is one knockdown moment, at the fall, either way', () => {
  for (const victim of ['player', 'rival']) {
    const { heat, tape, logged, rival: a } = knockdownHeat()
    const [A, B] = victim === 'player' ? [a, heat.player] : [heat.player, a]
    B.race.air = null
    B.race.balance = 0
    heat.landShove(A, B, 1)
    for (let k = 0; k < 5; k++) tick(heat, tape, logged)
    // The heat logs the knockdown, then the fall it brings, which names the shover.
    const kinds = heat.events.filter((e) => e.rider === B.id && (e.kind === 'knockdown' || e.kind === 'fall'))
    assert.deepEqual(
      kinds.map((e) => [e.kind, e.actor]),
      [
        ['knockdown', A.id],
        ['fall', A.id],
      ],
    )
    const title = victim === 'player' ? 'Knocked down by ' + a.name : 'Knocked down ' + a.name
    assert.deepEqual(
      tape.moments
        .filter((m) => m.type === 'knockdown' || m.type === 'fall')
        .map(({ type, title, rider }) => [type, title, rider]),
      [['knockdown', title, a.id]],
      victim,
    )
    // At the fall. The player's row keeps the time of its own Wipeout frame, which the tape
    // records on the tick after the shove, so allow one tick.
    const fall = kinds[1]
    const at = tape.moments.find((m) => m.type === 'knockdown').at
    assert.ok(Math.abs(at - (fall.t - (heat.clock - tape.duration))) <= 1 / 90 + 1e-9, String(at))
  }
})

test('falls the player caused or suffered from another rider are moments under rules 2', () => {
  const c = makeCourse(grid, 'logan-pass')
  const heat = startHeat(c, 1, { seed: 5, rules: '2', policy: rival, lines: lines('logan-pass') })
  const tape = new ReplayTape(heat.player.race, heat)
  const logged = new Map()
  const [a] = rivals(heat)
  const me = heat.player.race
  while (me.phase !== 'ski' || me.elapsed < 4) tick(heat, tape, logged)
  // A balance fall soon after a bump credits the other rider (ADR 0030).
  a.bumped = { by: 'player', t: heat.clock }
  a.race.air = null
  a.race.balance = 0
  a.race.fall('balance')
  heat.player.bumped = { by: a.id, t: heat.clock }
  me.air = null
  me.balance = 0
  me.fall('balance')
  tick(heat, tape, logged)
  const falls = tape.moments.filter((m) => m.type === 'fall')
  assert.deepEqual(
    falls.map(({ title, rider }) => [title, rider]).toSorted(),
    [
      [a.name + ' went down', a.id],
      ['Wipeout · bumped by ' + a.name, a.id],
    ].toSorted(),
  )
  // The player's own wipeout is renamed, not listed twice.
  assert.equal(falls.length, 2)
})

test('a rules 3 range records and replays its shots, and the aim pose follows the range clock', () => {
  const r = new Race(course, () => {}, randomFrom(7), { rules: '3', heat: true })
  const tape = new ReplayTape(r)
  const steady = new Set(['ShiftLeft'])
  let entered = null
  for (let k = 0; k < 120 * 90 && r.next < 1; k++) {
    const aim = aimNextTarget(r)
    r.update(1 / 90, aim?.breath ? steady : new Set(), 0, aim)
    tape.record(r, 1 / 90, env)
    if (r.phase === 'range' && entered === null) entered = tape.duration
  }
  assert.ok(entered !== null && r.hits === 5)
  // Half a second on the mat: the clock counts down from 30 s and the rider is raising the rifle.
  const early = tape.sample(entered + 0.5)
  assert.equal(early.phase, 'range')
  assert.ok(early.clock > 29 && early.clock < 30)
  const live = acts({ ...early, clockStart: 30 }, true)
  const replayed = acts(early, true)
  near(replayed.aim, live.aim)
  near(replayed.sling, live.sling)
  assert.ok(replayed.sling > 0)
  // The last frame of the range carries every impact.
  const shots = tape.sample(tape.duration).impacts
  assert.equal(shots.filter(Boolean).length, 5)
})

test('after the finish the tape keeps its heat offset while the field runs on (#66)', () => {
  // The first seed whose field is still out nine seconds after the player finishes.
  const { heat, tape } = heatTape('rising-wolf', 3, 300, 13)
  assert.equal(heat.player.race.phase, 'done')
  const offset = tape.heatOffset
  const moment = heat.clock - 10
  const at = tape.tapeTime(moment)
  for (let i = 0; i < 900; i++) heat.update(1 / 90, new Set(), 0)
  // Opening replay records once more, as main.js does.
  tape.record(heat.player.race, 0, env, true)
  assert.equal(tape.heatOffset, offset)
  assert.ok(heat.clock > moment + 19)
  assert.equal(tape.tapeTime(moment), at)
})

test('the penalty loop pose after seeking backwards matches live, alone and in a heat (#317)', () => {
  for (const options of [{ rules: '1b' }, { rules: '3', heat: true }]) {
    const r = new Race(course, () => {}, randomFrom(7), options)
    const tape = new ReplayTape(r)
    const steady = new Set(['ShiftLeft'])
    const live = []
    for (let k = 0; k < 150 * 90 && r.next < 1; k++) {
      const aim = aimNextTarget(r)
      // Two targets left standing: leave after the third hit.
      const leave = r.phase === 'range' && r.hits === 3
      r.update(1 / 90, aim?.breath ? steady : new Set(), 0, leave ? { leave: true } : aim)
      tape.record(r, 1 / 90, env)
      if (r.phase === 'leaving') live.push({ t: tape.duration, lap: loopAt(r, r.penalty) })
    }
    while (r.phase === 'leaving') {
      r.update(1 / 90, new Set())
      tape.record(r, 1 / 90, env)
      if (r.phase === 'leaving') live.push({ t: tape.duration, lap: loopAt(r, r.penalty) })
    }
    const laps = live.filter((s) => s.lap?.laps)
    assert.ok(laps.length > 2 * 1.5 * 90, options.rules + ': two laps on the loop')
    for (const { t, lap } of [laps[5], laps[Math.floor(laps.length / 2)], laps.at(-3)]) {
      tape.sample(t + 2)
      tape.sample(t - 3)
      const state = tape.sample(t)
      const again = loopAt(state, state.penalty)
      assert.equal(state.penalty, 3, options.rules)
      for (const k of ['d', 'x', 'heading', 'laps']) near(again[k], lap[k])
    }
    // A run on the old range has no penalty on its frames.
    assert.equal('penalty' in setup().tape.sample(0), false)
  }
})

test('a rival on the penalty loop replays where it skated live (#317)', () => {
  const c = makeCourse(grid, 'logan-pass')
  const heat = startHeat(c, 7, { seed: 3, rules: '3', policy: rival, lines: lines('logan-pass') })
  const tape = new ReplayTape(heat.player.race, heat)
  const keys = new Set(['KeyW'])
  const live = []
  while (heat.player.race.next < 1 && heat.clock < 200) {
    heat.update(1 / 90, keys, 0)
    tape.record(heat.player.race, 1 / 90, env)
    rivals(heat).forEach((rider, k) => {
      const lap = loopAt(rider.race, rider.race.penalty)
      if (lap?.laps) live.push({ t: tape.duration, k, lap })
    })
  }
  assert.ok(live.length > 0, 'a rival skates the loop')
  let checked = 0
  for (const { t, k, lap } of live.filter((_, i) => i % 37 === 0)) {
    tape.sample(t + 1)
    const state = tape.sample(t).rivals[k]
    if (state.far) continue
    const again = loopAt(state, state.penalty)
    for (const key of ['d', 'x', 'laps']) assert.ok(Math.abs(again[key] - lap[key]) < 0.05, `${key} at ${t}`)
    checked++
  }
  assert.ok(checked > 0)
})

// A graded run alone up to the end of its first range, recorded, with the live range beside it.
function gradedRun(seed = 7) {
  const r = new Race(course, () => {}, randomFrom(seed), { rules: '1b' })
  const tape = new ReplayTape(r)
  const steady = new Set(['ShiftLeft'])
  const live = []
  for (let k = 0; k < 150 * 90 && r.next < 1; k++) {
    const aim = aimNextTarget(r)
    r.update(1 / 90, aim?.breath ? steady : new Set(), 0, aim)
    tape.record(r, 1 / 90, env)
    if (r.phase === 'range') {
      const s = r.shooting
      const at = sight(s)
      live.push({
        t: tape.duration,
        scope: { ...at, strain: s.strain, wind: s.wind, clicks: r.clicks, held: s.held },
        left: [r.magazine, r.spares, r.cooldown],
        pose: r.rangePose,
      })
    }
  }
  return { r, tape, live }
}
// The live moments the tape has a frame at.
const framed = (tape, live) => live.filter(({ t }) => tape.frames.some((f) => f.t === t))

test('a graded range replays its sight, breath and rounds, seeking backwards too (#327)', () => {
  const { r, tape, live } = gradedRun()
  const before = JSON.stringify([r.score, r.hits, r.fired, r.rangeLog])
  const moments = framed(tape, live)
  assert.ok(moments.length > 100)
  assert.ok(
    moments.some((m) => m.scope.held),
    'a breath is held',
  )
  for (const { t, scope, left, pose } of moments.toReversed().filter((_, i) => i % 11 === 0)) {
    const state = tape.sample(t)
    for (const k of ['x', 'y', 'strain', 'wind'])
      assert.ok(Math.abs(state.scope[k] - scope[k]) <= 1 / 2048, `${k} at ${t}`)
    assert.equal(state.scope.clicks, scope.clicks)
    assert.equal(state.scope.held, scope.held)
    assert.deepEqual([state.scope.rounds, state.scope.spares], left.slice(0, 2))
    assert.ok(Math.abs(state.scope.bolt - left[2]) <= 1 / 1024)
    assert.deepEqual(state.rangePose, pose)
  }
  // Seeking away and back gives the same state, and playback neither shoots nor scores.
  const mid = moments[moments.length >> 1].t + 0.004
  const first = tape.sample(mid)
  tape.sample(0)
  tape.sample(tape.duration)
  assert.deepEqual(tape.sample(mid), first)
  assert.equal(JSON.stringify([r.score, r.hits, r.fired, r.rangeLog]), before)
})

test('the sight trail passes through every shot at its time (#327)', () => {
  const { r, tape } = gradedRun()
  const { shots } = r.rangeLog[0]
  assert.ok(tape.shots.length >= 5)
  assert.equal(tape.shots.length, shots.length)
  tape.shots.forEach((shot, k) => {
    assert.deepEqual([shot.sight, shot.at, shot.hit], [shots[k].sight, shots[k].at, shots[k].hit])
    for (const later of [0, 0.4, 0.99]) {
      const trail = tape.sightTrail(shot.t + later)
      assert.ok(
        trail.points.some((p) => p.t === shot.t && p.x === shot.sight.x && p.y === shot.sight.y),
        `shot ${k} on the trail ${later} s on`,
      )
      assert.ok(trail.shots.includes(shot))
      assert.ok(trail.points.every((p, i) => !i || p.t >= trail.points[i - 1].t))
      assert.ok(trail.points.every((p) => p.t >= shot.t + later - 1 && p.t <= shot.t + later))
    }
    // The impacts drawn come from where the shots landed.
    if (!shot.hit) return
    const { dx, dy } = tape.sample(shot.t).impacts[shot.i]
    const { radius } = rangeSetup(course, 0)
    assert.ok(Math.abs(TARGETS[shot.i].x + dx * radius - shot.at.x) < 1e-3)
    assert.ok(Math.abs(TARGETS[shot.i].y + dy * radius - shot.at.y) < 1e-3)
  })
  // One highlight for the stage, with its hits and range time, over the whole stage.
  const stages = tape.moments.filter((m) => m.type === 'range')
  assert.equal(stages.length, 1)
  assert.match(stages[0].title, /^(Clean prone 5|Prone [0-4])\/5 · \d+\.\d s$/)
  assert.ok(stages[0].end > tape.shots.at(-1).t)
})

// A rules 3 heat to the player's first range exit, with every rival's live pose at the range.
function gradedHeat() {
  const c = makeCourse(grid, 'logan-pass')
  const heat = startHeat(c, 7, { seed: 3, rules: '3', policy: v3, lines: lines('logan-pass') })
  const tape = new ReplayTape(heat.player.race, heat)
  const keys = new Set(['KeyW'])
  const live = []
  while (heat.clock < 150 && rivals(heat).some((x) => x.race.next < 1 || x.race.phase === 'leaving')) {
    heat.update(1 / 90, keys, 0)
    tape.record(heat.player.race, 1 / 90, env)
    rivals(heat).forEach(({ race }, k) => {
      if (race.rangePose) live.push({ t: tape.duration, k, pose: race.rangePose, targets: [...race.targets] })
    })
  }
  return { heat, tape, live }
}

test('rivals replay their stage, pose and shots at a graded range, through a file (#327)', () => {
  const { heat, tape, live } = gradedHeat()
  const buffer = writeTape(tape)
  assert.equal(new DataView(buffer).getUint32(4, true), TAPE_FORMAT)
  const copy = readTape(buffer, heat.player.race)
  assert.deepEqual(copy.shots, tape.shots)
  const phases = new Set()
  let checked = 0
  for (const { t, k, pose, targets } of live.toReversed()) {
    const { base } = tape.rivals[k]
    let row = -1
    for (let i = 0; i < base.length; i++) if (base.get('t', i) === t) row = i
    if (row < 0 || base.get('detail', row) < 0) continue
    const state = tape.sample(t).rivals[k]
    for (const key of ['stage', 'start', 'exit', 'stay', 'bolt'])
      assert.equal(state.rangePose[key], pose[key], `${key} at ${t}`)
    for (const key of ['breath', 'load'])
      assert.ok(Math.abs(state.rangePose[key] - pose[key]) <= 1 / 127, `${key} at ${t}`)
    assert.deepEqual(state.targets, targets)
    if (checked % 20 === 0) assert.deepEqual(copy.sample(t).rivals[k], state)
    phases.add(state.phase)
    if (++checked > 400) break
  }
  for (const { t, k, pose } of live.filter((_, i) => i % 397 === 0)) {
    const state = tape.sample(t).rivals[k]
    if (!state.far) assert.equal(state.rangePose.stage, pose.stage)
  }
  assert.ok(checked > 100 && phases.has('range') && phases.has('leaving'))
  // Every shot is on the track, with its target and landing point.
  rivals(heat).forEach(({ race }, k) => {
    const log = race.rangeLog.flatMap((x) => x.shots.map((s) => ({ range: x.range, ...s })))
    const shots = tape.shotsAt(tape.duration, null, tape.rivals[k])
    assert.deepEqual(
      shots.map((s) => [s.range, s.i, s.hit]),
      log.map((s) => [s.range, s.i, s.hit]),
    )
    shots.forEach((s, n) => s.hit && assert.ok(Math.abs(s.x - log[n].at.x) < 2e-3))
  })
})

test('tapes of rules 1 and 2 keep version 1 and gain nothing; an old graded tape still plays (#327)', () => {
  for (const rules of ['1', '2']) {
    const { tape } = heatTape('logan-pass', 2, 60, 3, rules)
    const buffer = writeTape(tape)
    const view = new DataView(buffer)
    assert.equal(view.getUint32(4, true), 1)
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 12, view.getUint32(8, true))))
    assert.equal('shots' in header, false)
    assert.ok(header.frames.every((f) => !('scope' in f) && !('rangePose' in f)))
    assert.ok(header.rivals.every((t) => !('aims' in t) && !('shots' in t)))
    assert.ok(header.moments.every((m) => m.type !== 'range' || /^Range \d$/.test(m.title)))
  }
  // A graded tape as version 1 wrote it: no sight, no shots and no rival aims.
  const { heat, tape } = gradedHeat()
  const t = tape.shots[0]?.t ?? tape.frames.find((f) => f.phase === 'range').t + 2
  const size = writeTape(tape).byteLength
  for (const frame of tape.frames) delete frame.scope
  for (const track of tape.rivals) (delete track.aims, delete track.shots)
  tape.shots = []
  const old = writeTape(tape)
  // Eight riders shooting add well under 10% to the file, even in a tape that ends at the range.
  assert.ok(size < 1.1 * old.byteLength, `${size} bytes against ${old.byteLength}`)
  new DataView(old).setUint32(4, 1, true)
  const copy = readTape(old, heat.player.race)
  const state = copy.sample(t)
  assert.equal(state.phase, 'range')
  assert.equal('scope' in state, false)
  assert.ok(state.rivals.every((s) => !s.rangePose))
  assert.deepEqual(copy.sightTrail(t), { points: [], shots: [] })
  assert.deepEqual(copy.shotsAt(t, 0, copy.rivals[0]), [])
})
