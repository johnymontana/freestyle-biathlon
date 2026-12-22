import test from 'node:test'
import assert from 'node:assert/strict'
import { setUnits } from '../src/carto/units.js'
import { flightGround } from '../src/flight-ground.js'
import {
  columnRows,
  dialAngle,
  dials,
  fewest,
  heightTone,
  horizonShows,
  hoverPower,
  instruments,
  radarFill,
  tape,
  windText,
} from '../src/flight-instruments.js'
import { Flight } from '../src/flight-motion.js'
import { ASSISTED, required } from '../src/flight-power.js'
import { rules2 } from '../src/flight-rules2.js'
import { dropFor } from '../src/flight-sites.js'
import { Touchdown } from '../src/touchdown.js'
import { grid } from './grid.js'

// Every reading of the rules 2 instruments against the state of the flight (#356).
const ground = flightGround(grid)
const { x, z } = dropFor('logan-pass')
const y = ground.height(x, z)
const fly = (pose = {}, options) =>
  new Flight(ground, { x, z, y: y + 30, rotor: 1, ...pose }, { model: rules2, ...options })
const wind = (speed, from = 0) => ({ wx: 0, wy: 0, wz: 0, speed, from, density: 1 })
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b)

test('power reads as a share of what this Handling has, and names each band', () => {
  const flight = fly()
  for (const [power, state] of [
    [0.5, 'normal'],
    [0.8999, 'normal'],
    [0.9, 'high'],
    [1, 'high'],
    [1.05, 'torque'],
  ]) {
    flight.power = power
    const now = instruments(flight)
    close(now.power, power)
    assert.equal(now.state, state)
  }
  flight.spent = true
  assert.equal(instruments(flight).state, 'limited')
  flight.spent = false
  flight.power = 0.5
  flight.overTorque = true
  assert.equal(instruments(flight).state, 'torque')
  const easy = fly({}, { handling: 'assisted' })
  easy.power = 1 + ASSISTED
  close(instruments(easy).power, 1)
})

test('the hover mark is the power a hover here would take, less in wind and in the ground cushion', () => {
  const flight = fly()
  flight.wind = wind(0)
  const calm = hoverPower(flight)
  close(calm, required({ airspeed: 0, height: flight.height, density: 1, load: flight.load, cushion: 1 }))
  close(instruments(flight).hover, calm)
  // It does not follow the aircraft's own speed.
  flight.vx = 30
  close(hoverPower(flight), calm)
  flight.wind = wind(10)
  assert.ok(hoverPower(flight) < calm)
  const low = fly({ y: y + 1 })
  low.wind = wind(0)
  assert.ok(hoverPower(low) < calm)
})

test('the wind reads from the nose, and the gust is the strongest of the last ten seconds', () => {
  const flight = fly({ heading: 1 })
  flight.wind = wind(6, 1.5)
  let { wind: now } = instruments(flight)
  close(now.from, 0.5)
  assert.equal(windText(now), '6')
  flight.clock = 1
  flight.wind = wind(10, 1.5)
  instruments(flight)
  flight.clock = 2
  flight.wind = wind(6, 1.5)
  now = instruments(flight).wind
  assert.equal(windText(now), '6 G10')
  // The same state read twice, as while paused, changes nothing.
  assert.deepEqual(instruments(flight).wind, now)
  flight.clock = 12
  assert.equal(windText(instruments(flight).wind), '6')
  setUnits('us')
  assert.equal(windText({ speed: 6, gust: 10 }), '20 G33')
  setUnits('metric')
})

test('the trend looks three seconds ahead, holds through a pause and ignores a jump', () => {
  const flight = fly()
  instruments(flight)
  for (let k = 1; k <= 300; k++) {
    flight.clock = k / 60
    flight.vy = -k / 60
    instruments(flight)
  }
  const { trend, vy } = instruments(flight)
  assert.equal(vy, -5)
  assert.ok(Math.abs(trend + 3) < 0.01, trend)
  assert.equal(instruments(flight).trend, trend)
  flight.clock += 1 / 60
  flight.vy = 0
  assert.equal(instruments(flight).trend, 0)
})

test('the scales: the arc ends at 110%, the tape at 10 m/s and the radar bar on the snow', () => {
  close(dialAngle(1.1) - dialAngle(0), 1.5 * Math.PI)
  assert.equal(dialAngle(2), dialAngle(1.1))
  assert.equal(tape(0), 0)
  assert.equal(tape(10), 1)
  assert.equal(tape(-40), -1)
  assert.ok(tape(-1.5) < -0.3, 'the landing limit stands well clear of zero')
  assert.deepEqual([0, 30, 60, 500].map(radarFill), [1, 0.5, 0, 0])
  const flight = fly()
  flight.slip = 0.4
  assert.equal(instruments(flight).ball, -0.4)
  for (const [updraft, shown] of [
    [0.9, 0],
    [-1, 0],
    [2, 2],
    [-3, -3],
  ]) {
    flight.updraft = updraft
    assert.equal(instruments(flight).updraft, shown)
  }
})

test('two soft tones on the way down near a pad, and none going up, parked or away from one', () => {
  const drop = (heights, away = 0, parked = false) => {
    const flight = fly()
    return heights
      .map((h) => {
        flight.y = y + h
        return heightTone({ flight, parked, reading: { distance: away } })
      })
      .filter(Boolean)
  }
  assert.deepEqual(drop([14, 11, 10, 9, 5, 3, 2, 1]), [0.75, 1])
  assert.deepEqual(drop([1, 4, 12, 20]), [])
  assert.deepEqual(drop([14, 9, 2], 500), [])
  assert.deepEqual(drop([14, 9, 2], 0, true), [])
  // Hovering across a line sounds it once, until the aircraft has climbed clear.
  const hover = (middle, swing) => Array.from({ length: 3600 }, (_, i) => middle + swing * Math.cos(i / 25))
  assert.deepEqual(drop(hover(10.15, 0.65)), [0.75])
  assert.deepEqual(drop(hover(3.2, 0.7)), [1])
  assert.deepEqual(drop([11, 9, 12.9, 9]), [0.75])
  assert.deepEqual(drop([11, 9, 13.1, 9]), [0.75, 0.75])
  assert.deepEqual(drop([4, 2, 4.9, 2, 5.1, 2]), [1, 1])
})

test('at most two banners, the most urgent, in the order drawn', () => {
  const kinds = ['cue', 'warning', 'autopilot', 'caption', 'lesson', 'callout']
  for (let mask = 0; mask < 1 << kinds.length; mask++) {
    const items = kinds.filter((_, i) => mask & (1 << i)).map((kind) => ({ kind }))
    const shown = fewest(items)
    assert.equal(shown.length, Math.min(2, items.length))
    assert.deepEqual(
      shown,
      items.filter((i) => shown.includes(i)),
    )
    if (items.some((i) => i.kind === 'warning')) assert.ok(shown.some((i) => i.kind === 'warning'))
  }
  assert.deepEqual(
    fewest([{ kind: 'impact' }, { kind: 'warning' }, { kind: 'autopilot' }]).map((i) => i.kind),
    ['impact', 'warning'],
  )
})

test('the column drops the least of its rows to fit a short screen, and never the landing readings', () => {
  const ids = (state, room) => columnRows(state, room).map((r) => r.id)
  const all = { low: true, near: false, updraft: 2 }
  assert.deepEqual(ids(all, 20), ['gauges', 'height', 'speed', 'vertical', 'updraft', 'air', 'altitude'])
  assert.deepEqual(ids({ low: true, near: true, updraft: 0 }, 20), [
    'gauges',
    'height',
    'speed',
    'vertical',
    'altitude',
  ])
  for (let room = 4; room < 12; room += 0.25) {
    const rows = columnRows(all, room)
    assert.ok(rows.reduce((sum, r) => sum + r.rows, 0) <= room, room)
    for (const id of ['height', 'speed', 'vertical']) assert.ok(rows.some((r) => r.id === id))
  }
})

test('the chase horizon shows near a pad or past 12° of tilt', () => {
  const flight = fly()
  assert.equal(horizonShows(flight, false), false)
  assert.equal(horizonShows(flight, true), true)
  flight.bank = (11.9 * Math.PI) / 180
  assert.equal(horizonShows(flight, false), false)
  flight.pitch = (5 * Math.PI) / 180
  assert.equal(horizonShows(flight, false), true)
})

test('the cockpit panel labels every warning as well as colouring it', () => {
  const flight = fly({ y: y + 20 })
  const contact = new Touchdown(flight)
  const labels = [],
    turns = []
  const c = new Proxy(
    { fillText: (text) => labels.push(text), rotate: (angle) => turns.push(angle) },
    { get: (o, k) => o[k] ?? (() => {}) },
  )
  const draw = () => {
    labels.length = turns.length = 0
    dials(c, contact, flight, 1200, () => {})
    return labels
  }
  flight.wind = wind(6, flight.heading + 1)
  flight.power = 0.6
  for (const word of ['WIND', '6', 'V/S', 'POWER', '60%', 'RADAR', '20 m', 'GND', 'AIR', '1.2 km'])
    assert.ok(draw().includes(word), word + ' in ' + labels)
  // The wind blows toward its reciprocal, and the hover mark stands on the arc.
  assert.ok(turns.includes(1 + Math.PI))
  assert.ok(turns.includes(dialAngle(instruments(flight).hover)))
  flight.power = 0.95
  assert.ok(draw().includes('HIGH'))
  flight.overTorque = true
  assert.ok(draw().includes('TORQUE'))
  flight.spent = true
  assert.ok(draw().includes('LIMITED'))
  Object.assign(contact.reading.reasons, { speed: 'Slow down', descent: 'Ease descent' })
  assert.ok(draw().includes('SLOW') && labels.includes('SINK'))
  flight.y = y + 200
  assert.ok(draw().includes('HEIGHT') && labels.includes('GND') && labels.includes('V/S'))
})
