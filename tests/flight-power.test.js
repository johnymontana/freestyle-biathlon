import test from 'node:test'
import assert from 'node:assert/strict'
import { density } from '../src/flight-air.js'
import { cushion, loadFor, required } from '../src/flight-power.js'

const near = (actual, expected, tolerance = 0.03) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected} ± ${tolerance}`)
const at = (y, guests, rest = {}) => required({ density: density(y), load: loadFor(guests), ...rest })

test('the hover check values hold at the base and at Rising Wolf', () => {
  near(at(975, 2, { height: 50 }), 0.88)
  near(at(975, 2, { height: 0 }), 0.7)
  near(at(2561, 5, { height: 50 }), 1.05)
  near(at(2561, 5, { height: 0 }), 0.83)
  near(at(2561, 5, { height: 50, airspeed: 12 }), 0.8)
})

test('required power is lowest between 30 and 50 m/s', () => {
  for (const [y, guests] of [
    [0, 0],
    [975, 2],
    [2561, 5],
  ]) {
    let best = 0
    for (let v = 0; v <= 70; v += 0.5)
      if (at(y, guests, { airspeed: v }) < at(y, guests, { airspeed: best })) best = v
    assert.ok(best >= 30 && best <= 50, `${best} m/s at ${y} m`)
  }
})

test('required power rises with altitude and with the group aboard', () => {
  for (const airspeed of [0, 12, 40])
    for (let guests = 0; guests <= 5; guests++)
      for (let y = 0; y < 3000; y += 250) {
        assert.ok(at(y + 250, guests, { airspeed }) > at(y, guests, { airspeed }))
        assert.ok(at(y, guests + 1, { airspeed }) > at(y, guests, { airspeed }))
      }
})

test('ground effect fades over one rotor diameter and mostly fails off a slope or a drop', () => {
  const hover = (height, soft = 1) => at(2000, 3, { height, cushion: soft })
  assert.ok(hover(0) < hover(5) && hover(5) < hover(10))
  assert.equal(hover(10.5), hover(100))
  near(hover(100) - hover(0, 0.3), 0.3 * (hover(100) - hover(0)), 1e-9)
  const level = { height: () => 1000, normal: () => ({ y: 1 }) }
  assert.equal(cushion(level, 0, 0, 1, 0), 1)
  assert.equal(cushion({ ...level, normal: () => ({ y: Math.cos(0.3) }) }, 0, 0, 1, 0), 0.3)
  const edge = { height: (x) => (x > 3 ? 990 : 1000) }
  assert.equal(cushion(edge, 0, 0, 1, 0), 0.3)
  assert.equal(cushion(edge, 0, 0, -1, 0), 1)
})
