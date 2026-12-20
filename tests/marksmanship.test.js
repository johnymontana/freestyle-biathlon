import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  AIM_RATE,
  BANK,
  TARGETS,
  TARGET_UNIT,
  aimAt,
  createRange,
  impact,
  offsetFrom,
  rangeRandom,
  sight,
  stepRange,
  targetAt,
  targetX,
  toMetres,
  toTarget,
} from '../src/marksmanship.js'
import { targetX as raceTargetX } from '../src/race.js'
import { rangeSetup } from '../src/range-grades.js'

const setup = rangeSetup('lake-mcdonald', 'standing')
const fresh = (seed = 11) => createRange({ grade: setup, stage: setup.stage, random: rangeRandom(seed, 1) })
const still = (state) => {
  state.hold.x = state.hold.y = 0
  return state
}

// A scripted bout: aim at each target in turn with the keys, settle, breathe and fire.
function bout(seed) {
  const state = fresh(seed)
  const shots = []
  for (const target of TARGETS) {
    for (let k = 0; k < 90; k++) {
      const ax = Math.sign(target.x - state.aim.x) * Math.min(1, Math.abs(target.x - state.aim.x) * 4)
      stepRange(state, 1 / 90, { ax, ay: -state.aim.y, bpm: 150 - k * 0.3, breath: k > 60 })
    }
    shots.push(impact(state))
  }
  return shots
}

test('a fixed seed and input script gives the same impacts on every run, and the seed matters', () => {
  const a = bout(5)
  assert.deepEqual(bout(5), a)
  assert.notDeepEqual(bout(6), a)
  assert.ok(a.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)))
})

test('an aim held on a target centre with zero hold hits it, just outside the radius misses', () => {
  const state = fresh()
  for (const [i, t] of TARGETS.entries()) {
    aimAt(state, t)
    still(state)
    assert.equal(targetAt(impact(state)), i)
    assert.deepEqual(offsetFrom(impact(state), i), { dx: 0, dy: 0 })
    aimAt(state, { x: t.x + 1.001, y: 0 })
    assert.equal(targetAt(impact(state)), -1)
    aimAt(state, { x: t.x, y: 0.999 })
    assert.equal(targetAt(impact(state)), i)
    // A larger radius share, as touch has, reaches further.
    aimAt(state, { x: t.x + 1.2, y: 0 })
    assert.equal(targetAt(impact(state)), -1)
    assert.equal(targetAt(impact(state), 1.3), i)
  }
})

test('target centres come from targetX, in target units, and Race shares them', () => {
  assert.equal(raceTargetX, targetX)
  assert.equal(TARGETS.length, 5)
  TARGETS.forEach((t, i) => {
    assert.ok(Math.abs(toMetres(t.x) - targetX(i)) < 1e-12)
    assert.deepEqual([t.y, t.r], [0, 1])
  })
  assert.equal(toTarget(TARGET_UNIT), 1)
  assert.ok(TARGETS[0].x < TARGETS[4].x && TARGETS[2].x === 0)
})

test('keys move the aim at AIM_RATE and clamp to the bank; a pointer moves it at once', () => {
  const state = fresh()
  stepRange(state, 0.5, { ax: 1, ay: 0 })
  assert.ok(Math.abs(state.aim.x - AIM_RATE * 0.5) < 1e-9)
  stepRange(state, 0.1, { ax: 0, ay: -1 })
  assert.ok(Math.abs(state.aim.y + AIM_RATE * 0.1) < 1e-9)
  for (let k = 0; k < 100; k++) stepRange(state, 0.1, { ax: 5, ay: 5 })
  assert.deepEqual(state.aim, { x: BANK.x, y: BANK.y })
  stepRange(state, 0.01, { to: { x: -2, y: 0.5 } })
  assert.deepEqual(state.aim, { x: -2, y: 0.5 })
  stepRange(state, 0.01, { to: { x: -99, y: -99 } })
  assert.deepEqual(state.aim, { x: -BANK.x, y: -BANK.y })
})

test("the hold is today's sway in target units: it grows with the pulse and a held breath cuts it", () => {
  const spread = (bpm, breath) => {
    const state = fresh()
    let most = 0
    for (let k = 0; k < 900; k++) {
      stepRange(state, 1 / 90, { bpm, breath })
      const s = sight(state)
      most = Math.max(most, Math.abs(s.x - state.aim.x))
    }
    return most
  }
  const calm = spread(90, false)
  const hard = spread(170, false)
  assert.ok(hard > calm * 3)
  assert.ok(Math.abs(hard - (170 - 60) * 0.011) < 0.05)
  assert.ok(spread(170, true) < hard * 0.14)
})

test('marksmanship.js stays free of three, the DOM, audio and Math.random', () => {
  const source = readFileSync(new URL('../src/marksmanship.js', import.meta.url), 'utf8').replace(
    /\/\/.*$/gm,
    '',
  )
  assert.doesNotMatch(source, /^import /m)
  assert.doesNotMatch(source, /document|window|innerWidth|innerHeight|Math\.random/)
})
