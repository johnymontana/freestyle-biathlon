// The run track (#299): built from a replay tape's frames alone, inside the course corridor,
// with jumps, ranges and the ghost comparison; seeking to a tapped point lands on its time, and
// building it or seeking with it leaves the tape and the race as they were.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeCourse } from '../src/geo.js'
import { Playback, ReplayTape } from '../src/replay.js'
import { rival } from '../src/rivals/policy.js'
import { startHeat } from '../src/rivals/field.js'
import { MARK } from '../src/formats.js'
import {
  STEP,
  buildTrack,
  ghostStretches,
  markTimes,
  rivalLines,
  speedStep,
  speedSteps,
} from '../src/replay/track.js'
import { nearestPoint, trackView } from '../src/carto/layers/track.js'
import { compose, presets } from '../src/carto/compose.js'
import { shootNextTarget } from './race-input.js'
import { recorder, stubRelief } from './map-calls.js'
import { grid } from './grid.js'
import { parkView } from './park.js'

const lines = (id) => JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url)))
const env = { mode: 1, seconds: 12, drift: 15 }
const tapes = new Map()
// A whole heat with `n` rivals, the player holding tuck and shooting every target.
function heatTape(id, n = 2, seed = 3) {
  if (tapes.has(id)) return tapes.get(id)
  const c = makeCourse(grid, id)
  const heat = startHeat(c, n, { seed, rules: '1', policy: rival, lines: lines(id) })
  const tape = new ReplayTape(heat.player.race, heat)
  const keys = new Set(['KeyW'])
  while (heat.player.race.phase !== 'done' && heat.clock < 400) {
    shootNextTarget(heat.player.race)
    heat.update(1 / 90, keys, 0)
    tape.record(heat.player.race, 1 / 90, env)
  }
  const out = { heat, tape, course: c }
  tapes.set(id, out)
  return out
}

for (const id of ['logan-pass', 'rising-wolf'])
  test(`the track lies inside the course corridor on ${id}, a point every 5 m`, () => {
    const { tape, course, heat } = heatTape(id)
    assert.equal(heat.player.race.phase, 'done')
    const track = buildTrack(tape)
    assert.ok(track.points.length > course.length / STEP - 5, track.points.length + ' points')
    for (let i = 1; i < track.points.length; i++) {
      const [a, b] = [track.points[i - 1], track.points[i]]
      assert.ok(b.d > a.d && b.t >= a.t, 'in order at ' + b.d)
    }
    for (const p of track.points) {
      // The corridor: the course's half width, forks included, from the lateral offset.
      assert.ok(Math.abs(p.lateral) <= 40, `${id} ${p.d} m lateral ${p.lateral}`)
      const q = course.at(p.d)
      assert.ok(Math.hypot(p.x - q.x, p.z - q.z) <= 40.5, `${id} ${p.d} m off the line`)
    }
    // Both ranges, with hits out of five shots.
    assert.equal(track.ranges.length, 2)
    for (const r of track.ranges) assert.ok(r.shots >= 5 && r.hits >= 0 && r.hits <= 5, JSON.stringify(r))
    assert.ok(track.jumps.every((j) => j.d1 >= j.d0 && j.t1 >= j.t0))
  })

test('seeking from the map lands within 0.1 s of the tapped point and changes nothing', () => {
  const { tape, heat } = heatTape('rising-wolf')
  const score = heat.player.race.score
  const print = (s) =>
    JSON.stringify([
      s.d,
      s.x,
      s.speed,
      s.score,
      s.hits,
      s.phase,
      s.collected,
      [...s.actors.values()].map((a) => [a.d, a.x]),
    ])
  const before = print(tape.sample(30))
  const frames = tape.frames.length
  const track = buildTrack(tape)
  const view = trackView(tape.course, 400, 300)
  const playback = new Playback(tape, true)
  for (const i of [3, 40, 150, track.points.length - 2]) {
    const p = track.points[i]
    const [u, v] = view.xy(p.x, p.z)
    const hit = nearestPoint(track, view, u + 1, v - 1)
    assert.ok(hit)
    playback.seek(hit.t)
    // The tapped point's time and the time of the point the seek finds agree.
    assert.ok(Math.abs(playback.position - hit.t) < 1e-9)
    assert.ok(Math.abs(hit.d - p.d) <= 3 * STEP, `tapped ${p.d}, found ${hit.d}`)
    const state = playback.advance(0)
    assert.ok(Math.abs(state.d - hit.d) < 2, `seek to ${hit.d} m shows ${state.d} m`)
  }
  // Seeking back and forth leaves the tape, the samples and the score as they were.
  playback.seek(0)
  playback.seek(tape.duration)
  assert.equal(print(tape.sample(30)), before)
  assert.equal(tape.frames.length, frames)
  assert.equal(heat.player.race.score, score)
  assert.equal(JSON.stringify(buildTrack(tape).points), JSON.stringify(track.points))
})

test('five speed steps with text values in km/h', () => {
  const track = buildTrack(heatTape('logan-pass').tape)
  const limits = speedSteps(track.points)
  assert.equal(limits.length, 4)
  for (let i = 1; i < 4; i++) assert.ok(limits[i] > limits[i - 1])
  assert.ok(limits.every((l) => l % 5 === 0))
  const used = new Set(track.points.map((p) => speedStep(limits, p.speed)))
  assert.ok(used.size >= 3, [...used].join())
})

test('the ghost comparison shades stretches beyond 0.3 s, gained and lost', () => {
  const track = buildTrack(heatTape('logan-pass').tape)
  const mine = markTimes(track)
  assert.ok(mine.length > 10)
  // Against itself: no stretch.
  assert.deepEqual(ghostStretches(track, { times: mine }), [])
  // A ghost 0.5 s faster over marks 4 to 6 and 0.5 s slower over 10 to 12.
  const times = mine.map(
    (t, k) =>
      t + (k >= 6 ? -0.5 : k >= 4 ? -0.25 * (k - 4) : 0) + (k >= 12 ? 0.5 : k >= 10 ? 0.25 * (k - 10) : 0),
  )
  const shaded = ghostStretches(track, { times })
  assert.deepEqual(
    shaded.map((s) => [s.d0, s.d1, Math.sign(s.delta)]),
    [
      [4 * MARK, 6 * MARK, 1],
      [10 * MARK, 12 * MARK, -1],
    ],
  )
  assert.ok(shaded.every((s) => Math.abs(Math.abs(s.delta) - 0.5) < 1e-6))
})

test("rivals' lines come from the tape's rival tracks", () => {
  const { tape } = heatTape('rising-wolf')
  const rivals = rivalLines(tape)
  assert.equal(rivals.length, tape.rivals.length)
  for (const r of rivals) assert.ok(r.points.length > 20)
})

test('the run map draws the track, its key entries and the playhead', () => {
  const { tape } = heatTape('rising-wolf')
  const track = buildTrack(tape)
  const view = trackView(tape.course, 420, 260)
  const { ctx, log } = recorder()
  const out = compose(
    ctx,
    view,
    {
      relief: stubRelief,
      park: parkView.park,
      line: tape.course,
      run: { track, limits: speedSteps(track.points), stretches: [], rivals: [], playhead: 200 },
    },
    presets.runMap,
  )
  assert.ok(out.run.segments > 100, out.run.segments + ' segments')
  assert.equal(out.run.ranges, 2)
  assert.ok(log.length > 0)
})
