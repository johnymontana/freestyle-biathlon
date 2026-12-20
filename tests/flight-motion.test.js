import test from 'node:test'
import assert from 'node:assert/strict'
import { parkView } from './park.js'
import { cyclic } from '../src/autopilot.js'
import { createAir, density } from '../src/flight-air.js'
import { flightGround } from '../src/flight-ground.js'
import { Flight } from '../src/flight-motion.js'
import { createPlumes, rules2 as model } from '../src/flight-rules2.js'
import { Scene } from 'three'
import { W, H } from '../src/terrain.js'
import { landingLimits } from '../src/touchdown.js'
import { siteById } from '../src/flight-sites.js'
import { gradeFor } from '../src/flight-grades.js'
import { grid } from './grid.js'

const neutral = { pitch: 0, bank: 0, yaw: 0, lift: 0 }
const forward = { ...neutral, pitch: 1 }
const toggle = { ...forward, commands: ['cruise'] }
const level = { x: 50000, y: 1800, z: 50000, rotor: 1 }
const moving = { ...level, vz: -70, pitch: -Math.PI / 9 }
const flat = {
  height: () => 1000,
  clearance: (x, y, z) => y - 1000,
  sites: [],
}
function advance(flight, seconds, axes, hz = 60) {
  for (let i = 0; i < seconds * hz; i++) flight.update(1 / hz, axes)
}
const DEG = Math.PI / 180
function near(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected}`)
}

test('rotors spin up before lift and four simultaneous axes agree across frame rates', () => {
  const trials = [30, 60, 120].map((hz) => {
    const flight = new Flight(flat, { ...level, y: 1000, rotor: 0 })
    const inputs = { pitch: 1, bank: 0.4, yaw: 0.2, lift: 1 }
    advance(flight, 1, inputs, hz)
    near(flight.rotor, 1 / 3)
    assert.ok(flight.rotorAngle > 0)
    advance(flight, 2, inputs, hz)
    assert.equal(flight.rotor, 1)
    assert.equal(flight.height, 0)
    advance(flight, 9, inputs, hz)
    assert.ok(flight.pitch < 0 && flight.bank > 0 && flight.heading > 1)
    assert.ok(flight.vx > 0 && flight.vz < 0 && flight.vy === 40)
    near(flight.altitude, 1260)
    near(flight.height, 260)
    return flight.pose()
  })
  for (const pose of trials.slice(1))
    for (const key of Object.keys(pose)) near(pose[key], trials[0][key], 0.005)
})

test('yaw changes the nose alone and neutral controls level without cancelling drift', () => {
  const flight = new Flight(flat, { ...level, vx: 3.1 })
  advance(flight, 2, { ...neutral, yaw: 1 })
  assert.ok(flight.heading > Math.PI / 2)
  near(flight.track, Math.PI / 2)
  near(flight.speed, 3.1 * Math.exp(-0.25), 0.001)
  advance(flight, 1, { ...neutral, bank: 1 })
  const before = flight.pose()
  advance(flight, 1, neutral)
  assert.ok(flight.bank > 0 && flight.bank < before.bank * 0.1)
  assert.ok(flight.speed > 4 && flight.z > before.z)
  flight.restore(before)
  assert.deepEqual(flight.pose(), before)
})

test('a stalled frame advances at most 120 ms and exposes every pre-contact segment', () => {
  const initial = { ...level, y: 1000.06, vy: -1, vz: -1.85, pitch: -Math.PI / 36 }
  const flight = new Flight(flat, initial)
  let steps = 0,
    elapsed = 0,
    contact
  flight.update(0.5, { ...forward, lift: -1 }, (before, current, dt) => {
    assert.ok(dt <= 1 / 90)
    steps++
    elapsed += dt
    if (before.y >= 1000 && current.y < 1000) contact = current.pose()
  })
  assert.equal(steps, 11)
  near(elapsed, 0.12)
  assert.ok(contact.vy >= -1.5 && -contact.vz <= 2)
  assert.ok(flight.vy < -1.5 && flight.speed > 2)
  const reference = new Flight(flat, initial)
  reference.update(0.12, { ...forward, lift: -1 })
  assert.deepEqual(flight.pose(), reference.pose())
  for (const hz of [30, 60, 120]) {
    const trial = new Flight(flat, initial)
    while (trial.y >= 1000)
      trial.update(1 / hz, { ...forward, lift: -1 }, (before, current) => current.y >= 1000)
    near(trial.vy, contact.vy, 0.05)
    assert.ok(trial.vy >= -1.5 && trial.speed <= 2)
  }
})

function fastFlight(world = flat) {
  const flight = new Flight(world, moving)
  flight.update(0.1, toggle)
  assert.ok(flight.cruising)
  advance(flight, 11.9, forward)
  near(flight.speed, 600)
  near(moving.z - flight.z, 4078.9, 0.1)
  return flight
}

test('fast cruise needs both clearance and room to accelerate and stop', () => {
  const nearby = { x: level.x, z: level.z - 9700 }
  for (const flight of [
    new Flight(flat, { ...moving, y: 1179 }),
    new Flight({ ...flat, sites: [nearby] }, moving),
    new Flight({ ...flat, clearance: (x, y, z) => (z < 46500 ? 150 : 800) }, moving),
  ]) {
    flight.update(0.1, toggle)
    assert.ok(!flight.canCruise && !flight.cruising)
    near(flight.speed, 70)
  }
  const flight = new Flight(flat, moving)
  advance(flight, 12, forward)
  assert.ok(flight.canCruise && !flight.cruising)
  near(flight.speed, 70)
})

test('cruise engages from 180 m of clearance and holds through a gentle descent', () => {
  for (const [world, y] of [
    [flat, 1181],
    [{ ...flat, sites: [{ x: level.x, z: level.z - 9900 }] }, 1800],
  ]) {
    const flight = new Flight(world, { ...moving, y })
    flight.update(0.1, toggle)
    assert.ok(flight.cruising)
  }
  const flight = new Flight(flat, { ...moving, vy: -4.9 })
  flight.update(0.1, toggle)
  advance(flight, 2, forward)
  assert.ok(flight.cruising && flight.vy < -4)
  advance(flight, 0.2, { ...forward, lift: -1 })
  assert.ok(flight.vy < -5 && flight.slowing && !flight.cruising)
})

test('any approach from full speed tapers to ordinary speed with descent room, independently of retargeting', () => {
  const ahead = { x: level.x + 50, z: level.z - 12000 }
  const other = { x: level.x + 700, z: level.z - 2500 }
  // Reordering the sites puts the newly selected one first. Motion
  // must keep checking the one we're still flying toward.
  const sites = [ahead, other]
  const flight = fastFlight({ ...flat, sites })
  const untouched = fastFlight({ ...flat, sites: [ahead, other] })
  sites.reverse()
  advance(flight, 4, forward)
  advance(untouched, 4, forward)
  assert.deepEqual(flight.pose(), untouched.pose())
  assert.ok(flight.slowing && !flight.cruising && untouched.slowing)
  advance(flight, 12, forward)
  near(flight.speed, 70)
  assert.ok(flight.z - ahead.z > 1800)
  advance(flight, 30, forward)
  assert.ok(flight.z < ahead.z && !flight.cruising)
  near(flight.speed, 70)
})

test('both a pilot request and descent smoothly remove boost without erasing drift', () => {
  // Descend until the next frame passes 5 m/s.
  for (const [input, gentle] of [
    [toggle, 0],
    [{ ...forward, lift: -1 }, 0.6],
  ]) {
    const flight = fastFlight()
    advance(flight, 1, { ...neutral, bank: 1 })
    const drift = flight.vx,
      speed = flight.speed
    advance(flight, gentle, input)
    assert.ok(flight.cruising && drift > 4)
    flight.update(0.1, input)
    assert.ok(flight.slowing && !flight.cruising)
    assert.ok(flight.speed < speed && flight.speed >= speed - 4.5 - 1e-6)
    advance(flight, 12, forward)
    near(flight.speed, 70)
    assert.ok(flight.vx > 0 && !flight.slowing && !flight.cruising)
  }
})

test('a bank toward a ridge outside the straight corridor triggers an early warning and slowdown', () => {
  const flight = fastFlight({
    ...flat,
    clearance: (x, y, z) => (Math.hypot(x - 50253, z - 40821) < 35 ? 130 : 800),
  })
  assert.ok(!flight.terrainWarning)
  flight.update(1 / 60, { ...neutral, bank: 1 })
  assert.ok(flight.terrainWarning && flight.slowing)
  assert.ok(flight.z - 40821 > 3946)
})

test('the entire park remains reachable before the outer grid progressively limits outward travel', () => {
  const { boundary } = parkView
  const margins = boundary.flat().map(([x, z]) => Math.min(x, W - x, z, H - z))
  // The edge warning starts 5.7 km from the grid edge.
  assert.ok(Math.min(...margins) > 5704)
  for (const [x, z, heading] of [
    [12000, 50000, -Math.PI / 2],
    [W - 12000, 50000, Math.PI / 2],
    [50000, 12000, 0],
    [50000, H - 12000, Math.PI],
  ]) {
    const flight = new Flight(flat, {
      ...moving,
      x,
      z,
      heading,
      vx: 70 * Math.sin(heading),
      vz: -70 * Math.cos(heading),
    })
    flight.update(0.1, toggle)
    assert.ok(flight.cruising && !flight.edgeWarning)
    advance(flight, 20, forward)
    assert.ok(flight.edgeWarning && !flight.cruising)
    advance(flight, 30, forward)
    assert.ok(flight.speed < 70 && flight.speed > 0)
    advance(flight, 20, forward)
    assert.ok(flight.x > 0 && flight.x < W && flight.z > 0 && flight.z < H)
    near(flight.speed, 0)
    advance(flight, 2, { ...neutral, pitch: -1 })
    assert.ok(flight.speed > 5)
  }
})

// Flight rules 2 (#341): the power margin limits the climb.
const plateau = (height) => ({ ...flat, height: () => height, clearance: (x, y) => y - height })
function rules2(height, pose, objective = 'rising-wolf', handling = 'standard') {
  const flight = new Flight(plateau(height), { ...level, y: height, ...pose }, { model, handling })
  flight.objective = objective
  return flight
}

test('under flight rules 2 full lift climbs at the base and frame rates agree', () => {
  const ends = [30, 60, 120].map((hz) => {
    const flight = rules2(975, { y: 975 }, 'logan-pass')
    advance(flight, 10, { ...neutral, lift: 1 }, hz)
    assert.ok(flight.margin > 0.1 && flight.vy > 5 && flight.height > 50, `${flight.vy}`)
    assert.ok(flight.power > flight.required && flight.power <= 1.1)
    return flight.y
  })
  for (const y of ends) near(y, ends[0], 0.5)
})

test('under flight rules 2 a loaded Rising Wolf hover holds in ground effect, sinks above it and climbs with airspeed', () => {
  const low = rules2(2561, { y: 2564 })
  advance(low, 5, neutral)
  assert.ok(low.margin > 0 && Math.abs(low.height - 3) < 0.05)

  const high = rules2(2561, { y: 2601 })
  advance(high, 3, neutral)
  assert.ok(high.margin < 0 && high.vy < -1 && high.height < 40, `${high.vy}`)
  // Full lift draws the transient for 5 s, then sinks again.
  const top = rules2(2561, { y: 2601 })
  advance(top, 3, { ...neutral, lift: 1 })
  assert.ok(top.vy > 0 && top.margin > 0)
  advance(top, 6, { ...neutral, lift: 1 })
  assert.ok(top.vy < -1 && top.spent, `${top.vy}`)

  const moving = rules2(2561, { y: 2601, vx: 19 })
  advance(moving, 1, { ...neutral, lift: 1 })
  assert.ok(moving.airspeed > 12 && moving.margin > 0.1 && moving.vy > 2, `${moving.vy}`)

  const assisted = rules2(2561, { y: 2601 }, 'rising-wolf', 'assisted')
  advance(assisted, 8, { ...neutral, lift: 0.5 })
  assert.ok(assisted.margin > 0 && assisted.vy > 0)
})

// Flight rules 2 (#342): the aircraft flies in the air mass.
const breeze = (wx, gust = 0) => ({
  sample: (x, y, z, t) => {
    const w = wx + gust * Math.sin(t * 1.3)
    return {
      wx: w,
      wy: 0,
      wz: 0,
      speed: Math.abs(w),
      from: 1.5 * Math.PI,
      gustiness: 0,
      turbulence: 0,
      density: 0.9,
    }
  },
})
const windy = (handling, air = breeze(6), pose = {}) =>
  new Flight(flat, { ...level, ...pose }, { model, handling, air })

test('under flight rules 2 the aircraft drifts downwind unless the hover hold cancels it', () => {
  const expert = windy('expert')
  advance(expert, 12, neutral)
  assert.ok(expert.groundspeed >= 5.5 && expert.groundspeed <= 6 && expert.vx > 0, `${expert.groundspeed}`)
  assert.ok(expert.airspeed < 0.5)

  const assisted = windy('assisted')
  let fastest = 0
  for (let i = 0; i < 12 * 60; i++) {
    assisted.update(1 / 60, neutral)
    fastest = Math.max(fastest, assisted.groundspeed)
  }
  assert.ok(fastest < 0.3, `${fastest}`)
  // The cabin shows the held correction as a lean into the wind (west).
  const lean = Math.hypot(assisted.leanPitch, assisted.leanBank) / DEG
  assert.ok(lean > 4 && lean < 7, `${lean}°`)

  // Standard holds half the drift, and only near a pad.
  const away = windy('standard')
  advance(away, 12, neutral)
  near(away.groundspeed, expert.groundspeed, 1e-9)
  const pad = new Flight(
    { ...flat, sites: [{ x: level.x, z: level.z }] },
    { ...level, y: 1020 },
    { model, handling: 'standard', air: breeze(6) },
  )
  advance(pad, 12, neutral)
  assert.ok(pad.groundspeed > 2.5 && pad.groundspeed < 3.1, `${pad.groundspeed}`)
})

test('under flight rules 2 holding a spot on Expert takes a steady 4–7° tilt into the wind', () => {
  const flight = windy('expert')
  for (let i = 0; i < 20 * 60; i++)
    flight.update(1 / 60, { ...neutral, ...cyclic(flight, -flight.vx, -flight.vz) })
  assert.ok(flight.groundspeed < 0.05, `${flight.groundspeed}`)
  const tilt = Math.hypot(flight.pitch, flight.bank) / DEG
  assert.ok(tilt >= 4 && tilt <= 7, `${tilt}°`)
  // Heading north, a tilt to the west is a left bank.
  assert.ok(flight.bank < 0 && Math.abs(flight.pitch) < 1e-3)
})

test('under flight rules 2 a gusty wind gives the same flight at 30, 60 and 120 Hz', () => {
  const ends = [30, 60, 120].map((hz) => {
    const flight = windy('expert', breeze(6, 3))
    advance(flight, 20, { pitch: 0.4, bank: -0.3, yaw: 0.2, lift: 0.3 }, hz)
    return flight
  })
  for (const flight of ends.slice(1))
    assert.ok(Math.hypot(flight.x - ends[0].x, flight.y - ends[0].y, flight.z - ends[0].z) < 0.5)
})

test('under flight rules 2 ordinary speed is an airspeed, so a headwind costs ground speed', () => {
  // Nose into the wind: since #345 a held bank at speed turns the track instead.
  const flight = windy('expert', breeze(10), { vx: -60, heading: -Math.PI / 2 })
  advance(flight, 20, { ...neutral, pitch: 1 })
  near(flight.airspeed, 70, 0.01)
  near(flight.groundspeed, 60, 0.01)
})

// Review of #341/#342.
test('under flight rules 2 pulsing lift cannot sustain the transient out of ground effect', () => {
  const pulsed = rules2(2561, { y: 2641 })
  for (let i = 0; i < 120 * 60; i++) pulsed.update(1 / 60, { ...neutral, lift: pulsed.topping < 4.8 ? 1 : 0 })
  assert.ok(pulsed.y <= 2641 + 5, `${pulsed.y - 2641} m`)
  const toggled = rules2(2561, { y: 2641 })
  for (let i = 0; i < 120 * 60; i++) toggled.update(1 / 60, { ...neutral, lift: i % 2 })
  assert.ok(toggled.y <= 2641 + 5, `${toggled.y - 2641} m`)
  // Steady full lift gets its 5 s, then sinks.
  const steady = rules2(2561, { y: 2641 })
  advance(steady, 4.9, { ...neutral, lift: 1 })
  assert.ok(steady.vy > 0 && !steady.spent)
  advance(steady, 3, { ...neutral, lift: 1 })
  assert.ok(steady.vy < -1 && steady.spent)
  // The draw starts within 10% of the level's own available power.
  const thin = (handling) => {
    const flight = rules2(2000, { y: 2080 }, 'many-glacier', handling)
    advance(flight, 1, { ...neutral, lift: 1 })
    assert.ok(flight.required > 0.9 && flight.required < 0.98)
    return flight.topping
  }
  assert.ok(thin('standard') > 0)
  assert.equal(thin('assisted'), 0)
})

test('under flight rules 2 steady still-air speed rises with the stick and full stick reaches 70 m/s in about 10 s', (t) => {
  // Start each stick at the speed where its thrust meets the model's own drag through still air
  // (capped at ordinary speed), attitude already set, and check the flight holds it as its
  // steady speed.
  const probe = new Flight(flat, level, { model })
  const balance = (stick) => {
    let [lo, hi] = [0, 200]
    for (let i = 0; i < 60; i++) {
      const v = (lo + hi) / 2
      const drag = probe.drag(0, -v)
      if (Math.hypot(drag.x, drag.z) * (1 - stick) < 7 * stick) lo = v
      else hi = v
    }
    return Math.min(70, lo)
  }
  const steady = []
  for (let stick = 0.2; stick < 1.05; stick += 0.1) {
    const start = stick < 1 ? balance(stick) : 70
    const flight = new Flight(flat, { ...level, vz: -start, pitch: (-stick * 20 * Math.PI) / 180 }, { model })
    advance(flight, 10, { ...neutral, pitch: stick })
    const settled = flight.speed
    advance(flight, 5, { ...neutral, pitch: stick })
    near(flight.speed, settled, 0.02)
    near(flight.speed, start, 0.1)
    steady.push(flight.speed)
  }
  t.diagnostic(steady.map((v) => v.toFixed(1)).join(' '))
  for (let i = 1; i < steady.length; i++) {
    assert.ok(steady[i] > steady[i - 1] || steady[i - 1] > 69.9, `${steady[i]} after ${steady[i - 1]}`)
    assert.ok(steady[i] - steady[i - 1] < 24, `${steady[i]} after ${steady[i - 1]}`)
  }
  near(steady.at(-1), 70, 0.01)
  // From a hover, half stick builds speed toward its balance without overshooting it.
  const half = new Flight(flat, level, { model })
  const target = balance(0.5)
  let last = 0
  for (let second = 1; second <= 60; second++) {
    advance(half, 1, { ...neutral, pitch: 0.5 })
    assert.ok(half.speed > last && half.speed < target, `${half.speed} m/s at ${second} s`)
    if (second === 30) assert.ok(half.speed > target - 4, `${half.speed} m/s at 30 s`)
    last = half.speed
  }
  assert.ok(half.speed > target - 1, `${half.speed} m/s at 60 s`)
  const full = new Flight(flat, level, { model })
  let seconds = 0
  while (full.speed < 69) (full.update(1 / 60, forward), (seconds += 1 / 60))
  assert.ok(seconds > 8 && seconds < 13, `${seconds} s`)
})

test('under flight rules 2 the Assisted hold lasts to skid contact and the drawn lean fades out', () => {
  const pad = new Flight(
    { ...flat, sites: [{ x: level.x, z: level.z }] },
    { ...level, y: 1012 },
    { model, handling: 'assisted', air: breeze(8) },
  )
  let lean = 0
  while (pad.height > 0) {
    pad.update(1 / 60, { ...neutral, lift: pad.height > 3 ? -0.3 : -0.1 })
    if (pad.height > 4) lean = Math.hypot(pad.lean.pitch, pad.lean.bank)
  }
  assert.ok(lean > 5 * DEG)
  assert.ok(pad.groundspeed < 0.05, `${pad.groundspeed} m/s at contact`)
  pad.y = 1000
  assert.equal(Math.hypot(pad.lean.pitch, pad.lean.bank), 0)
})

test('air density stays positive above the tropopause', () => {
  for (const y of [11000, 30000, 1e6]) assert.ok(density(y) > 0.29 && Number.isFinite(density(y)))
})

// Flight rules 2 (#343): mountain air. A north–south ridge 600 m high on a 10 km square far
// from every site, as in tests/flight-air.test.js; the Many Glacier leg wind blows about
// 10 m/s from 250°.
function ridgeGround() {
  const tile = { x: 0, z: 0, w: 250, h: 250, step: 40 }
  tile.land = new Uint8Array(tile.w * tile.h)
  tile.heights = new Float64Array(tile.w * tile.h)
  for (let j = 0; j < tile.h; j++)
    for (let i = 0; i < tile.w; i++)
      tile.heights[j * tile.w + i] = Math.max(0, 600 - Math.abs((i + 0.5) * 40 - 5000) * 0.6)
  return flightGround([tile])
}
const ridge = ridgeGround()
function crossRidge(clearance, hz = 60, handling = 'standard') {
  const air = createAir(ridge, { handling })
  const flight = new Flight(
    ridge,
    { x: 3800, y: 600 + clearance, z: 5000, heading: Math.PI / 2, vx: 30, rotor: 1 },
    { model, handling, air },
  )
  flight.objective = 'many-glacier'
  const trace = { start: flight.y, crest: null, low: Infinity, tilt: 0, wind: 0 }
  // The cyclic holds 30 m/s east; the lift stays centred.
  while (flight.x < 6800) {
    const { pitch, bank } = cyclic(flight, (30 - flight.vx) / 1.5, -flight.vz / 1.5)
    flight.update(1 / hz, { pitch, bank, yaw: 0, lift: 0 })
    trace.tilt = Math.max(trace.tilt, Math.abs(flight.bump.pitch), Math.abs(flight.bump.bank))
    trace.wind = Math.max(trace.wind, flight.wind.speed)
    if (trace.crest === null && flight.x >= 5000) trace.crest = flight.y
    if (trace.crest !== null) trace.low = Math.min(trace.low, flight.y)
  }
  return { ...trace, flight }
}

test('under flight rules 2 a ridge lifts the aircraft before its crest and its lee sinks it', () => {
  const low = crossRidge(80)
  assert.ok(low.wind > 8 && low.wind < 12, `${low.wind} m/s`)
  assert.ok(low.crest > low.start + 5, `${low.crest - low.start} m of lift`)
  const loss = low.crest - low.low
  assert.ok(loss >= 15 && loss <= 60, `${loss} m lost in the lee`)
  const high = crossRidge(300)
  assert.ok(high.crest - high.low < 15, `${high.crest - high.low} m lost with 300 m clearance`)
  // Turbulence in the lee bumps the attitude by no more than 4°.
  assert.ok(low.tilt > 0.5 * DEG && low.tilt <= 4 * DEG, `${low.tilt / DEG}°`)
  // The same crossing at 30, 60 and 120 Hz.
  for (const hz of [30, 120]) {
    const other = crossRidge(80, hz).flight
    assert.ok(Math.abs(other.y - low.flight.y) < 1 && Math.abs(other.z - low.flight.z) < 1, `${hz} Hz`)
  }
})

test('under flight rules 2 turbulence spares Assisted above 100 m and cruise, and the look-ahead sees the lee', () => {
  const assisted = crossRidge(300, 60, 'assisted')
  assert.equal(assisted.tilt, 0)
  // A downdraft ahead counts in the projected sink before the aircraft meets it.
  const air = createAir(ridge)
  const flight = new Flight(
    ridge,
    { x: 4900, y: 700, z: 5000, heading: Math.PI / 2, vx: 30, rotor: 1 },
    {
      model,
      air,
    },
  )
  flight.objective = 'many-glacier'
  advance(flight, 0.5, neutral)
  assert.ok(flight.ahead < -1 && flight.updraft > 0, `${flight.ahead} ahead`)
  assert.ok(model.sink(flight) < flight.vy - flight.updraft - 1)
  flight.cruising = true
  advance(flight, 0.5, neutral)
  assert.ok([flight.gust, flight.bump.pitch, flight.bump.bank].every((v) => v === 0))
})

test('under flight rules 2 a stabilised hover at the pads of grades 1–9 stays within the landing tilt', () => {
  const ground = flightGround(grid)
  const air = createAir(ground)
  for (const site of ground.sites.filter((s) => s.role === 'drop' && gradeFor(s.id).grade <= 9)) {
    const flight = new Flight(
      ground,
      { x: site.x, y: ground.height(site.x, site.z) + 8, z: site.z, rotor: 1 },
      {
        model,
        air,
      },
    )
    flight.objective = site.courses[0]
    let worst = 0
    for (let i = 0; i < 6 * 60; i++) {
      flight.update(1 / 60, { ...neutral, lift: -flight.vy / 2 })
      if (i > 120) worst = Math.max(worst, Math.abs(flight.pitch), Math.abs(flight.bank))
    }
    assert.ok(worst <= landingLimits.tilt, `${site.id}: ${worst / DEG}°`)
  }
})

test('under flight rules 2 reduced motion halves the drawn shake but not the physics', () => {
  const flight = crossRidge(80).flight
  const shaken = flight.lean
  flight.reduceMotion = true
  const calm = flight.lean
  near(calm.pitch, shaken.pitch - flight.bumpPitch / 2, 1e-12)
  near(calm.bank, shaken.bank - flight.bumpBank / 2, 1e-12)
  assert.ok(flight.bumpPitch !== 0)
  // Parked, the drawn cabin keeps still.
  flight.y = ridge.height(flight.x, flight.z)
  const parked = flight.lean
  assert.ok(Math.abs(parked.pitch) < 1e-12 && Math.abs(parked.bank) < 1e-12)
})

test('under flight rules 2 spindrift plumes mark the crest downwind, at most 64 in one draw', () => {
  const scene = new Scene()
  const air = createAir(ridge)
  const plumes = createPlumes(scene, ridge, air)
  const flight = { x: 4000, z: 5000, clock: 3, objective: 'many-glacier' }
  plumes.update(flight, 1)
  const { geometry } = plumes.mesh
  const spot = geometry.getAttribute('spot'),
    flow = geometry.getAttribute('flow')
  assert.ok(geometry.instanceCount > 10 && geometry.instanceCount <= 64, `${geometry.instanceCount}`)
  for (let i = 0; i < geometry.instanceCount; i++) {
    assert.ok(Math.abs(spot.getX(i) - 5000) <= 60 && spot.getW(i) > 0 && spot.getW(i) <= 1)
    assert.ok(flow.getX(i) > 0)
  }
  // Calm air shows none.
  const calm = createPlumes(scene, ridge, { sample: () => ({ wx: 0, wz: 0, speed: 0 }) })
  calm.update(flight, 1)
  assert.equal(calm.mesh.geometry.instanceCount, 0)
  plumes.dispose()
  calm.dispose()
  assert.equal(scene.children.length, 0)
})

// Flight rules 2 (#344): settling with power and the torque limit.
test('under flight rules 2 a steep slow descent settles from grade 10 and only forward speed cures it', () => {
  const start = { y: 1120, vy: -6 }
  const lifted = rules2(1000, start, 'josephine-bowl')
  let entered = null
  for (let i = 1; i <= 60 && !lifted.settling; i++) {
    lifted.update(1 / 60, neutral)
    if (lifted.settling) entered = i / 60
    if (i === 30) assert.ok(lifted.settlingRisk > 0.5 && lifted.settlingRisk < 1)
  }
  assert.ok(entered !== null && entered <= 1, `${entered} s`)
  advance(lifted, 3, { ...neutral, lift: 1 })
  assert.ok(lifted.settling && lifted.vy < -6, `${lifted.vy}`)
  assert.equal(lifted.settles, 1)

  const flown = rules2(1000, start, 'josephine-bowl')
  advance(flown, 1, neutral)
  assert.ok(flown.settling)
  let low = flown.y
  for (let i = 0; i < 20 * 60 && (flown.settling || flown.vy < 0); i++) {
    flown.update(1 / 60, { ...neutral, pitch: flown.settling ? 1 : 0, lift: 1 })
    low = Math.min(low, flown.y)
  }
  assert.ok(!flown.settling && flown.vy >= 0)
  assert.ok(start.y - low < 60, `${start.y - low} m lost`)

  for (const [objective, handling] of [
    ['two-medicine', 'standard'],
    ['bowman-lake', 'standard'],
    ['josephine-bowl', 'assisted'],
  ]) {
    const flight = rules2(1000, start, objective, handling)
    advance(flight, 3, neutral)
    assert.ok(!flight.settling && flight.settles === 0, `${objective} ${handling}`)
  }
  // Expert settles from grade 6.
  const expert = rules2(1000, start, 'bowman-lake', 'expert')
  advance(expert, 1, neutral)
  assert.ok(expert.settling)
})

test('under flight rules 2 a 3 m/s descent at 4 m/s airspeed never settles', () => {
  for (const objective of ['josephine-bowl', 'rising-wolf'])
    for (const handling of ['standard', 'expert']) {
      const flight = rules2(1000, { y: 1150, vy: -3, vx: 4 }, objective, handling)
      for (let i = 0; i < 10 * 60; i++) {
        const { pitch, bank } = cyclic(flight, (4 - flight.vx) / 1.2, -flight.vz / 1.2)
        flight.update(1 / 60, {
          ...neutral,
          pitch,
          bank,
          lift: Math.max(-1, Math.min(1, (-3 - flight.vy) / 2)),
        })
        assert.ok(!flight.settling && flight.settlingRisk === 0)
      }
    }
})

test('under flight rules 2 the transient is over the torque limit and spending it clamps the power', () => {
  for (const handling of ['standard', 'expert']) {
    const flight = rules2(2561, { y: 2601 }, 'rising-wolf', handling)
    advance(flight, 3, { ...neutral, lift: 1 })
    assert.ok(flight.overTorque && flight.power > 1 && !flight.spent)
    advance(flight, 3, { ...neutral, lift: 1 })
    assert.ok(flight.spent && !flight.overTorque && flight.power <= 1)
    assert.equal(flight.clamps, 1)
    assert.equal(flight.exceedances, handling === 'expert' ? 1 : 0)
    // It refills after 8 s without pulling.
    advance(flight, 8.1, neutral)
    assert.ok(!flight.spent && !flight.overTorque)
  }
})

// Flight rules 2 (#345): pedals, weathervaning and coordinated turns.
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

test('under flight rules 2 a held 20° bank at 50 m/s turns the track by about 4°/s with the nose following', () => {
  const flight = new Flight(flat, { ...level, vz: -50 }, { model })
  advance(flight, 2, { ...neutral, bank: 1 })
  const before = flight.track
  advance(flight, 5, { ...neutral, bank: 1 })
  const rate = turn(before, flight.track) / 5 / DEG
  assert.ok(rate >= 3.5 && rate <= 4.5, `${rate}°/s`)
  assert.ok(Math.abs(turn(flight.heading, flight.track)) < 5 * DEG)
  assert.ok(flight.speed > 45 && flight.speed < 50, `${flight.speed}`)
})

test('under flight rules 2 the nose weathervanes back onto the track after a yaw kick', () => {
  const flight = new Flight(flat, { ...level, vz: -50 }, { model })
  advance(flight, 0.6, { ...neutral, yaw: 1 })
  assert.ok(Math.abs(turn(flight.track, flight.heading)) > 10 * DEG)
  assert.ok(flight.slip > 0.15)
  let seconds = 0
  while (Math.abs(turn(flight.track, flight.heading)) > 5 * DEG) {
    flight.update(1 / 60, neutral)
    seconds += 1 / 60
  }
  assert.ok(seconds < 4, `${seconds} s`)
  // The pedals lose authority with airspeed.
  const fast = new Flight(flat, { ...level, vz: -60 }, { model })
  advance(fast, 0.1, neutral)
  const k = (fast.airspeed - 20) / 40
  assert.ok(fast.airspeed > 55 && Math.abs(fast.slip) < 1e-9)
  near(model.yaw(fast, 1), 55 * DEG * (1 - 0.6 * k * k * (3 - 2 * k)), 1e-9)
})

test('under flight rules 2 bank at 3 m/s still slides sideways, and the tail to the wind wanders', () => {
  const flight = new Flight(flat, { ...level, vx: 3 }, { model })
  advance(flight, 10, { ...neutral, bank: 0.13 })
  assert.ok(flight.speed > 2 && flight.speed < 4 && flight.vx > 0, `${flight.speed}`)
  assert.ok(Math.abs(flight.heading) < 5 * DEG)
  // A 7 m/s wind from behind a hover, nose north on Expert: the yaw wanders ±8°/s.
  const tail = new Flight(flat, level, {
    model,
    handling: 'expert',
    air: { sample: () => ({ ...breeze(0).sample(), wx: 0, wz: -7, speed: 7 }) },
  })
  let low = 0,
    high = 0
  for (let i = 0; i < 8 * 60; i++) {
    tail.update(1 / 60, { ...neutral, ...cyclic(tail, -tail.vx, -tail.vz) })
    low = Math.min(low, tail.yawRate)
    high = Math.max(high, tail.yawRate)
  }
  assert.ok(tail.tailwind && low < -6 * DEG && high > 6 * DEG, `${low / DEG} ${high / DEG}`)
  assert.ok(low > -8.5 * DEG && high < 8.5 * DEG)
  // Flying on downwind at 12 m/s it does not wander.
  const moving = new Flight(flat, { ...level, vz: -12 }, { model, handling: 'expert', air: tail.air })
  for (let i = 0; i < 3 * 60; i++) {
    moving.update(1 / 60, { ...neutral, ...cyclic(moving, 0, (-12 - moving.vz) / 1.2) })
    assert.ok(!moving.tailwind)
  }
  // Standard at grade 5 holds still.
  const calm = new Flight(flat, level, { model, air: tail.air })
  calm.objective = 'two-medicine'
  advance(calm, 4, neutral)
  assert.ok(!calm.tailwind && calm.heading === 0)
})

test('under flight rules 2 a turning flight in gusts agrees at 30, 60 and 120 Hz', () => {
  const ends = [30, 60, 120].map((hz) => {
    const flight = windy('standard', breeze(6, 3), { vz: -40 })
    advance(flight, 20, { pitch: 0.6, bank: 0.5, yaw: 0.1, lift: 0.2 }, hz)
    return flight
  })
  assert.ok(Math.abs(turn(ends[0].track, ends[0].heading)) < 30 * DEG)
  for (const flight of ends.slice(1)) {
    assert.ok(Math.hypot(flight.x - ends[0].x, flight.y - ends[0].y, flight.z - ends[0].z) < 1)
    assert.ok(Math.abs(turn(flight.heading, ends[0].heading)) < 0.01)
  }
})

test('under flight rules 2 the nose weathervanes onto the track from any sideslip, backwards too', () => {
  for (const slip of [30, 60, 90, 120, 150, -150]) {
    const flight = new Flight(flat, { ...level, vz: -40, heading: slip * DEG }, { model })
    let seconds = 0
    while (Math.abs(turn(flight.track, flight.heading)) > 5 * DEG && seconds < 4) {
      flight.update(1 / 60, neutral)
      seconds += 1 / 60
    }
    assert.ok(seconds < 4, `${slip}°: ${seconds} s`)
  }
})
