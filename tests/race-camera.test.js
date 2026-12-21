import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { makeCourse } from '../src/geo.js'
import { Race, lateralOf } from '../src/race.js'
import { Playback, ReplayTape } from '../src/replay.js'
import { frameRider } from '../src/replay-camera.js'
import { HOLD, LEAD, directed, heatCues, tapeCues } from '../src/replay/director.js'
import { startHeat } from '../src/rivals/field.js'
import { rival } from '../src/rivals/policy.js'
import { CLEAR_AHEAD, GLANCE, RaceCamera, clearAhead, signature, trickBlend } from '../src/race-camera.js'
import { grid } from './grid.js'
import { shootNextTarget } from './race-input.js'

const logan = makeCourse(grid, 'logan-pass')
const lines = (id) => JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url)))
globalThis.innerWidth ??= 960
globalThis.innerHeight ??= 540

// A race with only the given items, at distance d on the piste.
function bare(d, items = [], extra = {}) {
  const r = new Race(logan, () => {})
  r.items = items
  r.d = d
  r.x = 0
  r.line = null
  return Object.assign(r, extra)
}
// The first stretch of Logan Pass with no range, fork or finish in the next 40 m.
const open = (() => {
  for (let d = 40; d < logan.length; d += 5) if (clearAhead(bare(d))) return d
  throw new Error('no open stretch')
})()

test('the line is clear only with no feature or rider in the next 40 m of it', () => {
  assert.ok(clearAhead(bare(open)))
  for (const kind of ['gate', 'jump', 'animal']) {
    assert.equal(clearAhead(bare(open, [{ kind, d: open + 39, x: 0, line: null }])), false, kind + ' at 39 m')
    assert.ok(
      clearAhead(bare(open, [{ kind, d: open + CLEAR_AHEAD + 1, x: 0, line: null }])),
      kind + ' at 41 m',
    )
    assert.ok(clearAhead(bare(open, [{ kind, d: open - 1, x: 0, line: null }])), kind + ' behind')
    assert.ok(
      clearAhead(bare(open, [{ kind, d: open + 20, x: 0, line: null, done: true }])),
      kind + ' passed',
    )
  }
  assert.ok(
    clearAhead(bare(open, [{ kind: 'gem', d: open + 10, x: 0, line: null }])),
    'a crystal is no obstacle',
  )
  const fork = logan.glades[0]
  assert.ok(
    clearAhead(bare(open, [{ kind: 'gate', d: open + 10, x: 0, line: fork }])),
    'a gate on another line',
  )
  const range = bare(logan.ranges[0] - 30)
  assert.equal(clearAhead(range), false, 'a range ahead')
  assert.equal(clearAhead(bare(fork.enter - 10)), false, 'a fork ahead')
  assert.equal(clearAhead(bare(logan.length - 30)), false, 'the finish ahead')
  const ahead = { d: open + 20, x: 1, line: null }
  assert.equal(clearAhead(bare(open), [ahead]), false, 'a rider on the line')
  assert.ok(clearAhead(bare(open), [{ ...ahead, x: 9 }]), 'a rider well to the side')
  assert.ok(clearAhead(bare(open), [{ ...ahead, far: true }, null]), 'far and missing riders')
})

test('a signature trick is one of the longest airs, and the trick camera is out before the landing', () => {
  assert.equal(signature(null), false)
  assert.equal(signature({ large: false, duration: 1.2 }), false)
  assert.equal(signature({ large: true, duration: 2.95 }), false, 'an ordinary XL kicker')
  assert.ok(signature({ large: true, duration: 3.4 }))
  assert.equal(trickBlend(0), 0)
  assert.equal(trickBlend(0.4), 1)
  for (let p = 0.66; p <= 1; p += 0.02) assert.equal(trickBlend(p), 0, 'chase camera at ' + p.toFixed(2))
})

const air = (extra) => ({ large: true, duration: 3.4, t: 0, ramp: null, rot: [], ...extra })
const settings = (cinematic) => ({ cinematic })

// Steps a take-off and the air, returning how far the trick camera swung in (0 to 1).
function fly(camera, race) {
  const a = air()
  race.air = a
  race.phase = 'ski'
  let peak = 0
  for (a.t = 0; a.t < a.duration; a.t += 0.05) {
    camera.update(race, false, 0.05)
    peak = Math.max(peak, camera.shot)
  }
  race.air = null
  camera.update(race, false, 0.05)
  assert.equal(camera.shot, 0, 'out of the shot after landing')
  return peak
}

test('a scripted take-off cuts to the trick camera only when the next 40 m are clear', () => {
  const clear = bare(open)
  assert.ok(Math.abs(fly(new RaceCamera(settings(true)), clear) - 1) < 1e-6, 'clear line: the shot')
  const gated = bare(open, [{ kind: 'gate', d: open + 25, x: 0, line: null }])
  assert.equal(fly(new RaceCamera(settings(true)), gated), 0, 'a gate in 40 m: no cut')
  const crowded = new RaceCamera(settings(true), null, [{ d: open + 12, x: 0, line: null }])
  assert.equal(fly(crowded, bare(open)), 0, 'a rider on the line: no cut')
  // The decision is made at take-off: a gate that comes into the 40 m mid-air does not start
  // or stop a shot.
  const c = new RaceCamera(settings(true))
  const r = bare(open)
  r.air = air()
  r.phase = 'ski'
  c.update(r, false, 0.05)
  r.items = [{ kind: 'gate', d: open + 10, x: 0, line: null }]
  r.air.t = 1.2
  c.update(r, false, 0.05)
  assert.ok(c.shot > 0)
})

test('with cinematic cuts off the chase camera is left exactly as the world set it', () => {
  const c = new RaceCamera(settings(false))
  const r = bare(open)
  assert.equal(fly(c, r), 0)
  r.phase = 'count'
  r.count = 2
  c.update(r, false, 0.016)
  assert.equal(c.active, false)
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 1000)
  camera.position.set(1, 2, 3)
  camera.lookAt(4, 1, 9)
  camera.updateMatrixWorld()
  const before = camera.matrixWorld.clone()
  const p = logan.at(open)
  assert.equal(
    c.apply(camera, r, p, new T.Vector3(p.x, p.y, p.z), () => {}),
    false,
  )
  camera.updateMatrixWorld()
  assert.ok(camera.matrixWorld.equals(before))
  // Look-back is an input, not a cut: it still swings the camera round while held.
  r.phase = 'ski'
  for (let i = 0; i < 20; i++) c.update(r, true, 0.016)
  assert.equal(c.look, 1)
  assert.ok(c.apply(camera, r, p, new T.Vector3(p.x, p.y, p.z), () => {}))
  for (let i = 0; i < 20; i++) c.update(r, false, 0.016)
  assert.equal(c.look, 0)
  assert.equal(c.active, false)
})

test('the count sweeps the start line, and the horn cuts straight to the chase camera', () => {
  const c = new RaceCamera(settings(true))
  const r = bare(0)
  r.phase = 'count'
  r.count = 3
  c.update(r, false, 0.016)
  assert.ok(c.sweeping)
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 1000)
  const p = logan.at(0)
  const foot = new T.Vector3(p.x, p.y, p.z)
  c.apply(camera, r, p, foot, () => {})
  const first = camera.position.clone()
  r.count = 0.5
  c.update(r, false, 0.016)
  c.apply(camera, r, p, foot, () => {})
  assert.ok(camera.position.distanceTo(first) > 10, 'the camera travels along the line')
  r.phase = 'ski'
  c.update(r, false, 0.016)
  assert.equal(c.sweeping, false)
  assert.equal(c.active, false)
})

test('the camera glances for 0.6 s at a rider the player knocks down, and reads the heat only', () => {
  const heat = startHeat(logan, 2, { seed: 4, policy: rival, lines: lines('logan-pass') })
  const player = heat.player
  const victim = heat.riders[1]
  player.race.phase = victim.race.phase = 'ski'
  player.race.items = []
  player.race.d = victim.race.d = open
  victim.race.x = 6
  const c = new RaceCamera(settings(true), heat, [victim.race])
  heat.events.push({ seq: 0, t: 1, rider: victim.id, kind: 'fall', cause: 'balance', actor: player.id })
  c.update(player.race, false, 0.016)
  assert.equal(c.glance?.victim, victim)
  let t = 0.016
  while (c.glance) {
    c.update(player.race, false, 0.016)
    t += 0.016
  }
  assert.ok(Math.abs(t - GLANCE) < 0.02)
  // A fall the player did not cause, or one with cuts off, gives no glance.
  heat.events.push({ seq: 1, t: 2, rider: victim.id, kind: 'fall', cause: 'tree' })
  c.update(player.race, false, 0.016)
  assert.equal(c.glance, null)
  const off = new RaceCamera(settings(false), heat, [victim.race])
  heat.events.push({ seq: 2, t: 3, rider: victim.id, kind: 'fall', cause: 'balance', actor: player.id })
  off.update(player.race, false, 0.016)
  assert.equal(off.glance, null)
  assert.equal(heat.events.length, 3, 'the camera only reads the log')
})

test('replay cues come from passes, bumps and falls, and pick the rider at the playhead', () => {
  const events = [
    { t: 5, kind: 'overtake', rider: 'rider-02', passed: 'player' },
    { t: 7, kind: 'gate', rider: 'rider-03' },
    { t: 9, kind: 'bump', rider: 'player', other: 'rider-04' },
    { t: 1, kind: 'fall', rider: 'rider-05' },
    { t: 20, kind: 'fall', rider: 'player' },
  ]
  const cues = heatCues(events, 3, 'player')
  assert.deepEqual(
    cues.map((c) => [c.t, c.rider]),
    [
      [2, 'rider-02'],
      [6, 'rider-04'],
    ],
  )
  assert.equal(directed(cues, 0.5), null)
  assert.equal(directed(cues, 2 - LEAD), 'rider-02')
  assert.equal(directed(cues, 2 + HOLD), 'rider-02')
  assert.equal(directed(cues, 5.5), 'rider-04', 'the next shot follows once the first ends')
  assert.equal(directed(cues, 6 + HOLD + 0.1), null)
  // A cue about another rider during an open shot does not cut away from it.
  const busy = [
    { t: 2, rider: 'a' },
    { t: 2.3, rider: 'b' },
    { t: 4, rider: 'a' },
  ]
  assert.equal(directed(busy, 3), 'a')
  assert.equal(directed(busy, 3, 'b'), null, 'the player and the selected rival keep the shot')
  assert.equal(directed(busy, 3, null), 'a', 'auto cuts resume after leaving the highlight')
  assert.equal(directed(busy, 4 + HOLD - 0.1), 'a', 'the same rider extends the shot')
  assert.equal(directed(busy, 4 + HOLD + 0.1), null)
  assert.deepEqual(tapeCues({ cues: [{ t: 1, rider: 'x' }] }), [{ t: 1, rider: 'x' }], 'the #67 seam')
})

test('replay follows each rider in turn and seeking is unaffected', () => {
  const heat = startHeat(logan, 3, { seed: 2, policy: rival, lines: lines('logan-pass') })
  const tape = new ReplayTape(heat.player.race, heat)
  const keys = new Set(['KeyW'])
  const env = { seconds: 0, drift: 0, mode: 'clear' }
  while (heat.clock < 40) {
    shootNextTarget(heat.player.race)
    heat.update(1 / 90, keys, 0)
    tape.record(heat.player.race, 1 / 90, env)
  }
  assert.ok(Math.abs(tape.clockAt - (heat.clock - tape.duration)) < 1e-6)
  const world = {
    camera: new T.PerspectiveCamera(60, 16 / 9, 0.1, 5000),
    contact: () => null,
    props: { ramps: new Map() },
    player: { root: new T.Object3D() },
  }
  const stand = (s, out) => {
    const p = s.course.at(s.d)
    const x = lateralOf(s)
    return out.set(p.x - p.dz * x, p.y, p.z + p.dx * x)
  }
  const view = new Playback(tape, true)
  Object.assign(view, { azimuth: 1.4, pitch: 0.2, zoom: 1, distance: 4.5, top: 40, bottom: 120, camera: 0 })
  Object.defineProperty(view, 'angle', { get: () => view.azimuth })
  const at = [12.5, 3, 30, 12.5]
  const shots = new Map()
  for (const id of [null, ...tape.rivals.map((t) => t.id)]) {
    view.following = id
    for (const t of at) {
      view.seek(t)
      view.state = tape.sample(view.position)
      const before = JSON.stringify(view.state, (k, v) => (k === 'course' ? undefined : v))
      const r = view.state
      const p = r.course.at(r.d)
      world.player.root.position.copy(stand(r, new T.Vector3()))
      frameRider(world, view, p, world.player.root.position.clone(), 0, stand)
      assert.equal(
        JSON.stringify(tape.sample(t), (k, v) => (k === 'course' ? undefined : v)),
        before,
        'framing does not change the tape',
      )
      const key = id + '@' + t
      const pos = world.camera.position
        .toArray()
        .map((v) => v.toFixed(4))
        .join()
      if (shots.has(key)) assert.equal(pos, shots.get(key), 'the same shot after seeking away and back')
      shots.set(key, pos)
      assert.ok(world.camera.position.toArray().every(Number.isFinite))
    }
  }
  // Following a rival puts the camera near that rival, not the player.
  view.seek(30)
  view.state = tape.sample(30)
  const gaps = view.state.rivals.map((s) => (s && !s.far ? Math.abs(s.d - view.state.d) : -1))
  const i = gaps.indexOf(Math.max(...gaps))
  assert.ok(gaps[i] > 2 * 10, 'a rival well apart from the player to follow')
  view.following = tape.rivals[i].id
  const r = view.state
  const you = stand(r, new T.Vector3())
  frameRider(world, view, r.course.at(r.d), you.clone(), 0, stand)
  const there = stand(view.state.rivals[i], new T.Vector3())
  assert.ok(world.camera.position.distanceTo(there) < world.camera.position.distanceTo(you))
})
