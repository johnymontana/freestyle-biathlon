import assert from 'node:assert/strict'
import test from 'node:test'
import { flightGuide } from '../src/atlas.js'
import { courseFromSearch, personalBest } from '../src/course-identity.js'
import { flightGround } from '../src/flight-ground.js'
import { Flight } from '../src/flight-motion.js'
import { createAir, landingZones, rules2 } from '../src/flight-rules2.js'
import { dropFor, pickupFor } from '../src/flight-sites.js'
import { clamp, lines, makeCourse } from '../src/geo.js'
import { Race } from '../src/race.js'
import { Playback, ReplayTape } from '../src/replay.js'
import { Touchdown } from '../src/touchdown.js'
import { Tour } from '../src/tour-records.js'
import { grid } from './grid.js'
import { store } from './storage.js'

const logan = 'logan-pass'
const hidden = 'hidden-lake'
const wolf = 'rising-wolf'
const reynolds = 'reynolds-creek'
const ground = flightGround(grid)

function board(tour, { x, z } = tour.resume()) {
  const heading = flightGuide({ x, z }, tour.objective).bearing
  return new Touchdown(new Flight(ground, { x, z, y: ground.height(x, z), heading }))
}

// Script the sticks along one straight track. Keep the nose where it was on
// departure, so a diversion needs bank as well as pitch. Brake, descend with
// distance remaining and release the sticks just before the skids touch.
function fly(tour, contact, hz, short = 0) {
  const { flight } = contact
  const { site, bearing, distance } = flightGuide(flight, tour.objective)
  const y = ground.height(site.x, site.z)
  const s = Math.sin(bearing),
    c = Math.cos(bearing)
  const turn = bearing - flight.heading
  let fast = false,
    slowing = false
  for (let frame = 1; frame <= 360 * hz; frame++) {
    const d = (site.x - flight.x) * s - (site.z - flight.z) * c - short
    const v = flight.vx * s - flight.vz * c
    const speed = d > 600 ? 610 : Math.sign(d) * Math.min(Math.abs(d) * 0.55, Math.sqrt(9 * Math.abs(d)))
    const tilt = flight.height < 160 && d > 600 ? 0 : clamp((speed - v) / 6, -1, 1)
    const h = flight.y - y - Math.min(200, Math.abs(d) / 2)
    const descent = clamp(h / 2 + 0.3, -30, 30)
    const controls = {
      pitch: tilt * Math.cos(turn),
      bank: tilt * Math.sin(turn),
      lift: d < 2500 ? clamp((-descent - flight.vy) / 4, -1, 1) : Number(flight.y < 2800),
      commands: !fast && flight.canCruise ? ['cruise'] : [],
    }
    const settling = contact.progress || (flight.y - y < 0.5 && flight.vy < 0)
    const event = contact.update(1 / hz, settling ? {} : controls)
    const result = tour.contact(event)
    fast ||= flight.cruising
    slowing ||= fast && flight.slowing
    if (!event) continue
    const seconds = frame / hz
    assert.equal(
      event.type,
      short ? 'parked' : 'arrival',
      `${site.name} at ${seconds.toFixed(2)} s (${event.reason ?? event.type})`,
    )
    assert.equal(slowing, distance > 2500)
    assert.equal(contact.parked, true)
    if (short) {
      assert.equal(event.site, null)
      assert.equal(result, undefined)
      return { seconds }
    }
    assert.equal(result.site, site)
    assert.deepEqual(tour.choices, site.courses)
    assert.equal(tour.contact(event), undefined)
    for (let i = 0; i < hz * 2; i++) assert.equal(contact.update(1 / hz, {}), undefined)
    return { seconds, points: result.points, grade: result.grade, previous: result.previous }
  }
  assert.fail('No touchdown at ' + site.name)
}

function ski(id, hz, storage, tour) {
  let draws = 0
  const race = new Race(makeCourse(grid, id), undefined, () => {
    draws++
    return 0.52
  })
  if (tour) assert.ok(tour.ski(race))
  const tape = new ReplayTape(race)
  const keys = new Set(['KeyW', 'KeyQ', 'Space'])
  const dt = 1 / (hz * Math.ceil(90 / hz))
  assert.equal(race.phase, 'count')
  assert.equal(race.d, 0)
  assert.equal(race.elapsed, 0)
  for (let i = 0; i < 300 / dt && race.phase !== 'done'; i++) {
    if (race.phase === 'range' && !race.cooldown) race.shoot(race.targets.indexOf(false))
    race.update(dt, keys)
    tape.record(race, dt, { mode: 0, seconds: race.elapsed })
  }
  assert.equal(race.phase, 'done')
  assert.equal(race.hits, 10)
  assert.equal(tape.sample(0).elapsed, 0)
  if (tour) {
    assert.ok(tour.finish(race))
    assert.equal(tour.checkpoint, pickupFor(id))
  }
  personalBest(race.course, race.score, storage)

  const live = () => ({
    draws,
    actors: tape.actors,
    elapsed: race.elapsed,
    score: race.score,
    hits: race.hits,
    writes: storage.setItem.mock.callCount(),
    completed: tour?.completed,
  })
  const before = structuredClone(live())
  const replay = new Playback(tape, true)
  const crossing = tape.frames.find((frame) => frame.actors.length)
  const ranges = tape.moments.filter((m) => m.type === 'range')
  assert.equal(ranges.length, 2)
  for (const { at } of ranges.reverse()) {
    replay.seek(at)
    assert.equal(replay.advance(0).phase, 'range')
    replay.seek(crossing.t)
    assert.ok(replay.advance(0).actors.size)
    replay.seek(tape.duration - 0.25)
    assert.equal(replay.advance(0).phase, 'ski')
    const end = replay.advance(0.5)
    assert.equal(end.phase, 'done')
    assert.equal(end.score, race.score)
    if (tour) assert.equal(tour.finish(end), false)
    replay.toggle()
  }
  if (tour) assert.equal(tour.finish(race), false)
  assert.deepEqual(live(), before)
  return { elapsed: race.elapsed, score: race.score, bonus: race.bonus }
}

for (const hz of [30, 60]) {
  test(`West Glacier to the shared overlook, Ski 02 and Run again at ${hz} Hz`, (t) => {
    const storage = store()
    const writes = t.mock.method(storage, 'setItem').mock
    const base = new Tour(storage).start()
    assert.equal(base.id, 'west-glacier')
    const tour = new Tour(storage)
    assert.ok(tour.saved)
    assert.equal(tour.objective, logan)
    assert.equal(tour.checkpoint, base)
    const arrival = fly(tour, board(tour), hz)
    t.diagnostic(`West Glacier to Hidden Lake Overlook in ${arrival.seconds.toFixed(2)} s`)
    assert.deepEqual([arrival.points, arrival.grade, arrival.previous], [86, 'A', null])
    assert.deepEqual(tour.choices, [logan, hidden])
    assert.equal(tour.completed.size, 0)
    assert.equal(storage.getItem('rush.landing.hidden-lake-overlook'), '86')

    const saved = writes.callCount()
    const resumed = new Tour(storage)
    const drop = board(resumed)
    assert.equal(drop.reading.site, dropFor(logan))
    assert.deepEqual(resumed.choices, [logan, hidden])
    for (let i = 0; i < 2 * hz; i++) assert.equal(drop.update(1 / hz, {}), undefined)
    assert.equal(writes.callCount(), saved)
    const first = ski(hidden, hz, storage, resumed)
    assert.equal(resumed.completed.size, 1)
    assert.deepEqual(ski(hidden, hz, storage, resumed), first)
    assert.deepEqual([...resumed.completed.keys()], [hidden])
    assert.equal(resumed.objective, reynolds)
    assert.equal(writes.calls.filter(({ arguments: [k] }) => k.startsWith('rush.landing.')).length, 1)
    const loaded = new Tour(storage)
    assert.equal(board(loaded).reading.site, pickupFor(hidden))
    assert.deepEqual(loaded.choices, [])
    assert.deepEqual(loaded.completed.get(hidden), { points: 86, grade: 'A' })
  })

  test(`Divert to 13, keep Quick Run separate, finish all 14 out of order and keep flying at ${hz} Hz`, (t) => {
    const storage = store()
    t.mock.method(storage, 'setItem')
    const tour = new Tour(storage)
    const departure = board(tour, tour.start())
    for (let i = 0; i < 4 * hz; i++) assert.equal(departure.update(1 / hz, { lift: 1 }), undefined)
    assert.ok(departure.flight.height > 0)
    assert.equal(tour.objective, logan)
    assert.ok(tour.target(wolf))
    const arrival = fly(tour, departure, hz)
    t.diagnostic(`West Glacier to Rising Wolf in ${(4 + arrival.seconds).toFixed(2)} s`)
    assert.deepEqual(tour.choices, [wolf])
    assert.deepEqual([arrival.points, arrival.grade], [86, 'A'])
    const result = ski(wolf, hz, storage, tour)
    assert.equal(tour.objective, 'iceberg-lake')
    const saved = storage.getItem('rush.tour')
    for (const search of ['?run=13', '?run=rising-wolf']) {
      const course = courseFromSearch(lines, search)
      const { id } = course
      assert.equal(id, wolf)
      assert.deepEqual(ski(id, hz, storage), result)
      assert.equal(storage.getItem('rush.tour'), saved)
      assert.equal(personalBest(course, 0, storage), result.score)
    }

    // Use surveyed final approaches for the remaining long transfers. Fly
    // from the actual Logan pickup to prove 03 needs a separate touchdown.
    const order = [2, 1, 3, 8, 5, 10, 14, 4, 11, 9, 12, 6, 7]
    for (const [index, run] of order.entries()) {
      const { id } = lines.find((line) => line.run === run)
      const pickup = tour.resume()
      assert.deepEqual(tour.choices, [])
      assert.ok(tour.target(id))
      const site = dropFor(id)
      let contact
      if (id === reynolds) {
        assert.equal(pickup, pickupFor(logan))
        assert.notEqual(pickup, site)
        assert.equal(tour.ski(new Race(makeCourse(grid, id), undefined, () => 0.52)), false)
        contact = board(tour, pickup)
      } else {
        contact = new Touchdown(new Flight(ground, { ...ground.approach(site), rotor: 1 }))
      }
      const { seconds, points, grade, previous } = fly(tour, contact, hz)
      if (id === reynolds) t.diagnostic(`Logan pickup to Reynolds Creek in ${seconds.toFixed(2)} s`)
      if (id === logan) assert.equal(previous, tour.completed.get(hidden).points)
      ski(id, hz, storage, tour)
      assert.deepEqual(tour.completed.get(id), { points, grade })
      assert.equal(tour.completed.size, index + 2)
      assert.equal(tour.complete, run === 7)
      if (id === logan) assert.equal(tour.objective, reynolds)
    }
    const complete = new Tour(storage)
    const pickup = board(complete)
    assert.equal(pickup.reading.site, pickupFor('lake-mcdonald'))
    assert.deepEqual(complete.completed, tour.completed)
    assert.ok(complete.target(wolf))
    for (let i = 0; i < 4 * hz; i++) assert.equal(pickup.update(1 / hz, { lift: 1 }), undefined)
    assert.ok(pickup.flight.height > 0 && complete.complete)
  })

  test(`Hard landing, recovery, off-site stop and retry with blocked storage at ${hz} Hz`, (t) => {
    const blocked = () => {
      throw Error('blocked')
    }
    const storage = { getItem: blocked, setItem: blocked }
    t.mock.method(storage, 'setItem')
    const tour = new Tour(storage)
    const base = tour.start()
    assert.ok(tour.sessionOnly)
    const { x, z } = dropFor(logan)
    const flight = new Flight(ground, { x, z, y: ground.height(x, z) + 0.01, vy: -3, rotor: 1 })
    const contact = new Touchdown(flight)
    const impact = contact.update(1 / hz, {})
    assert.equal(impact.type, 'impact')
    assert.equal(impact.reason, 'Ease descent')
    assert.equal(tour.contact(impact), undefined)
    assert.ok(flight.height > 20)
    const stop = fly(tour, contact, hz, 13)
    assert.equal(tour.objective, logan)
    assert.equal(tour.checkpoint, base)
    assert.deepEqual(tour.choices, [])
    assert.equal(tour.best(dropFor(logan).id), null)
    assert.equal(storage.setItem.mock.callCount(), 1)
    const retry = fly(tour, contact, hz)
    t.diagnostic(
      `Recovery to off-site stop in ${stop.seconds.toFixed(2)} s, retry in ${retry.seconds.toFixed(2)} s`,
    )
    assert.deepEqual([retry.points, retry.grade, retry.previous], [85, 'A', null])
    assert.equal(tour.best(dropFor(logan).id), retry.points)
    ski(logan, hz, storage, tour)
    tour.exit()
    assert.equal(tour.resume(), pickupFor(logan))
    assert.equal(tour.completed.size, 1)
  })
}

// Climb and descent rates, not cruise speed, set the floor on this leg.
test('the scripted first leg from West Glacier reaches Hidden Lake Overlook within 130 s', () => {
  const tour = new Tour(store())
  const contact = board(tour, tour.start())
  assert.equal(dropFor(tour.objective).id, 'hidden-lake-overlook')
  const { seconds } = fly(tour, contact, 60)
  assert.ok(seconds <= 130, `${seconds.toFixed(2)} s`)
})

test('three strikes on one leg on Expert restart it from the last marked stop, with no progress lost (#351)', () => {
  const run = (handling) => {
    const tour = new Tour(store())
    tour.rules = 2
    tour.start()
    tour.completed.set(hidden, { points: 80, grade: 'A' })
    const completed = new Map(tour.completed)
    const { x, z } = dropFor(logan)
    const flight = new Flight(
      ground,
      { x, z, y: ground.height(x, z) + 60, rotor: 1 },
      { model: rules2, handling },
    )
    flight.objective = tour.objective
    const contact = new Touchdown(flight)
    const types = []
    for (let strike = 0; strike < 3; strike++) {
      flight.restore({ x, z, y: ground.height(x, z) + 0.05, vy: -4, rotor: 1 })
      for (let i = 0; i < 120; i++) {
        const event = contact.update(1 / 60, {})
        if (!event) continue
        tour.contact(event)
        types.push(event.type)
        // As updateFlight does.
        if (event.type === 'grounded') {
          rules2.restart(contact, tour, event)
          assert.equal(event.banner, 'Aircraft grounded · restart from ' + tour.checkpoint.name)
        }
        if (event.type !== 'recovered') continue
        // The landing panel's title when the leg restarted at a start.
        const grounded = types.at(-2) === 'grounded'
        assert.equal(event.title, grounded ? 'Aircraft grounded · three strikes' : undefined)
        break
      }
    }
    assert.deepEqual(tour.completed, completed)
    assert.equal(tour.objective, logan)
    assert.equal(flight.strikes, 3)
    assert.equal(tour.counts.impact, 3)
    return { types, contact, flight, tour }
  }
  const sequence = ['impact', 'back', 'recovered']
  const expert = run('expert')
  assert.deepEqual(expert.types, [...sequence, ...sequence, 'impact', 'grounded', 'recovered'])
  const base = expert.tour.checkpoint
  assert.equal(base.role, 'base')
  assert.deepEqual([expert.flight.x, expert.flight.z], [base.x, base.z])
  assert.ok(expert.contact.parked && expert.contact.reading.supported)
  assert.deepEqual(expert.flight.leg, { strikes: 0, firm: 0 })
  // It takes off again as from any stop.
  for (let i = 0; i < 240; i++) assert.equal(expert.contact.update(1 / 60, { lift: 1 }), undefined)
  assert.ok(expert.flight.height > 5)
  for (const handling of ['standard', 'assisted']) {
    const { types, contact } = run(handling)
    assert.deepEqual(types, [...sequence, ...sequence, ...sequence])
    assert.ok(!contact.parked && contact.flight.height > 20)
  }
})

// Flight rules 2's group (#352): aboard on the approach, out before the runs are offered.
test('the group steps out after an arrival, skipping it gives the same state, and the runs still open', () => {
  const zoned = flightGround(grid, landingZones({ handling: 'standard' }))
  const site = dropFor(reynolds)
  const { x, z, heading } = site
  function land(hurry) {
    const flight = new Flight(
      zoned,
      { x, z, y: zoned.height(x, z) + 0.6, heading, rotor: 1 },
      { model: rules2, air: createAir(zoned) },
    )
    flight.objective = reynolds
    const contact = new Touchdown(flight)
    const tour = new Tour(store())
    tour.start()
    tour.target(reynolds)
    let arrival
    for (let i = 0; !arrival && i < 600; i++) {
      assert.equal(flight.load, 1 + 0.035 * 2)
      arrival = tour.contact(contact.update(1 / 60, { lift: contact.first || flight.vy > -0.8 ? -0.4 : 0.4 }))
    }
    assert.equal(arrival.site, site)
    assert.ok(rules2.unload(contact, arrival))
    if (hurry) contact.stage.skip()
    const loads = new Set()
    let event, frames
    for (frames = 0; !event && frames < 600; frames++) {
      event = contact.update(1 / 60, {})
      loads.add(flight.load)
    }
    assert.equal(event.type, 'unloaded')
    // The runs the panel offers are still the stop's.
    assert.equal(tour.contact(event), undefined)
    assert.deepEqual(tour.choices, [reynolds])
    assert.equal(flight.load, 1)
    assert.equal(contact.parked, true)
    const { rotor, rotorAngle, clock, ...pose } = { ...flight.pose() }
    return {
      seconds: frames / 60,
      loads: [...loads],
      state: { pose, load: flight.load, huddle: flight.huddle, cue: contact.stage.cue },
    }
  }
  const watched = land(false),
    skipped = land(true)
  assert.ok(Math.abs(watched.seconds - 2.5) < 0.05)
  assert.ok(skipped.seconds < 0.05)
  // One guest at a time.
  assert.deepEqual(watched.loads, [1.07, 1.035, 1])
  assert.deepEqual(watched.state, skipped.state)
})
