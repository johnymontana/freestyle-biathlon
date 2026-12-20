import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BREATH,
  EXERTION,
  SWAY,
  breathFactor,
  exert,
  load,
  rest,
  strain,
  swayFactor,
} from '../src/exertion.js'

test('load counts boost and speed above easy pace (#161)', () => {
  assert.equal(load(10, false), 0)
  assert.equal(load(40, true), 1)
  assert.ok(Math.abs(load(30, false) - 0.2) < 1e-9)
  assert.ok(load(30, true) > load(30, false))
  // Drafting is easier: a towed rider's speed counts for less (#146).
  assert.ok(load(35, false, 0.6) < load(35, false))
  assert.equal(load(35, true, 1), 0.6)
})

test('exertion builds over about ten seconds and recovers at the range (#161)', () => {
  let e = 0
  for (let t = 0; t < 10; t += 0.1) e = exert(e, 0.1, 1)
  assert.ok(e > 0.6 && e < 0.7, e)
  for (let t = 0; t < 30; t += 0.1) e = exert(e, 0.1, 1)
  assert.ok(e > 0.95)
  let after = e
  for (let t = 0; t < 12; t += 1 / 120) after = rest(after, 1 / 120)
  assert.ok(Math.abs(after - e / Math.E) < 0.01)
})

test('sway grows with exertion and a held breath steadies it, then runs short (#161)', () => {
  assert.equal(swayFactor(0, 0, 1), 1)
  // Steady cruising costs nothing.
  assert.equal(swayFactor(EXERTION.rested, 0, 1), 1)
  assert.equal(strain(1), 1)
  assert.ok(Math.abs(swayFactor(1, 0, 1) - (1 + SWAY.sway)) < 1e-9)
  assert.equal(breathFactor(1, 1), BREATH.steady)
  assert.equal(breathFactor(BREATH.window + 0.1, 1), BREATH.gasp)
  // Half-filled lungs steady less and run short sooner.
  assert.ok(breathFactor(0.5, 0.5) > BREATH.steady)
  assert.equal(breathFactor(BREATH.window * 0.5 + 0.1, 0.5), BREATH.gasp)
  assert.equal(breathFactor(0.5, 0), BREATH.gasp)
})

test('a short breath spends little of the lungs (#161 review)', async () => {
  const { Race } = await import('../src/race.js')
  const race = Object.assign(Object.create(Race.prototype), {
    ruleset: { exertion: true },
    exertion: 0,
    breath: 0.25,
    lungs: 1,
    gasp: 0,
    steady: false,
  })
  race.updateBreath(0)
  assert.ok(Math.abs(race.lungs - 0.9) < 1e-9)
})
