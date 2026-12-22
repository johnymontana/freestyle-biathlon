import assert from 'node:assert/strict'
import test from 'node:test'
import { flightGround } from '../src/flight-ground.js'
import { landingZones, schoolMenu } from '../src/flight-rules2.js'
import { boxes, drills, learn } from '../src/flight-school.js'
import { Tour } from '../src/tour-records.js'
import { base, checkride, lesson as begin, spot, wrap } from '../scripts/flight/school.mjs'
import { grid } from './grid.js'
import { store } from './storage.js'

const KEY = 'rush.school.flight2'
const s = Math.sin(base.heading),
  c = Math.cos(base.heading)
const lesson = (drill, storage = store(), handling) => begin(drill, storage, handling)
const saved = (storage) => JSON.parse(storage.getItem(KEY) ?? '[]')

test('each step completes when it is flown and not before, and the landing has the normal score', () => {
  const l = lesson()
  const { flight, school, go, step, past, storage } = l
  // Parked and untouched for a minute, nothing advances.
  for (let i = 0; i < 3600; i++) l.fly({})
  assert.equal(step(), 'hover')
  assert.equal(school.progress, 0)
  assert.equal(storage.getItem(KEY), null)

  const nose = flight.heading
  // Too high counts for nothing, and a lapse starts the hold again.
  go({ to: base, up: 12, heading: nose }, () => flight.height > 11)
  assert.equal(school.progress, 0)
  go({ to: base, up: 5, heading: nose }, () => school.progress > 0.5)
  go({ to: base, up: 9, heading: nose }, () => flight.height > 7.5)
  assert.equal(school.progress, 0)
  assert.ok(go({ to: base, up: 5, heading: nose }, past('hover')) > 5)
  assert.deepEqual(saved(storage), ['hover'])

  assert.equal(step(), 'pedal')
  go({ to: base, up: 5, turn: 0.7 }, () => school.progress > 0.5)
  // Out of the pad area the turn starts again, and only the turn.
  go({ to: spot(-20, 0), up: 5, heading: nose }, () => Math.hypot(flight.x - base.x, flight.z - base.z) > 11)
  assert.equal(school.progress, 0)
  assert.deepEqual(saved(storage), ['hover'])
  assert.equal(step(), 'pedal')
  go({ to: base, up: 5, heading: nose }, () => Math.hypot(flight.x - base.x, flight.z - base.z) < 3)
  go({ to: base, up: 5, turn: 0.7 }, past('pedal'))

  assert.equal(step(), 'taxi')
  // Through the box without stopping is not enough.
  go(
    { to: spot(-90, 0), up: 5, heading: nose },
    () => flight.z !== 0 && school.progress < 0.7 && flight.speed > 4,
  )
  go(
    { to: spot(-90, 0), up: 5, heading: nose },
    () => (flight.x - boxes[0].x) * s - (flight.z - boxes[0].z) * c < -12,
  )
  assert.equal(step(), 'taxi')
  go({ to: boxes[0], up: 5, heading: nose }, past('taxi'))

  assert.equal(step(), 'slide')
  // Turning 20° on the way sends the pilot back to the second box.
  go({ to: boxes[1], up: 5, heading: nose + 0.6 }, () => school.mark === null)
  assert.match(school.text, /Back to the second box/)
  go(
    { to: boxes[1], up: 5, heading: nose },
    () => Math.hypot(flight.x - boxes[1].x, flight.z - boxes[1].z) < 2,
  )
  assert.equal(step(), 'slide')
  go({ to: boxes[0], up: 5, heading: nose }, () => school.mark !== null)
  go({ to: boxes[1], up: 5, heading: nose }, past('slide'))

  assert.equal(step(), 'circuit')
  // Lined up without the climb does not count.
  go(
    { to: spot(-110, 0), up: 45, heading: base.heading },
    () => (flight.x - base.x) * s - (flight.z - base.z) * c < -100,
  )
  go(
    { to: spot(-110, 0), up: 45, heading: base.heading },
    () => Math.abs(wrap(flight.heading - base.heading)) < 0.1,
  )
  assert.equal(step(), 'circuit')
  go({ to: spot(-110, 0), up: 65, heading: nose, most: 20 }, () => flight.height > 61)
  assert.ok(school.progress >= 0.5)
  go({ to: spot(-110, 0), up: 40, heading: base.heading, most: 20 }, past('circuit'))

  assert.equal(step(), 'land')
  go({ to: base, up: 6, heading: base.heading }, () => Math.hypot(flight.x - base.x, flight.z - base.z) < 0.4)
  assert.equal(go({ to: base, up: -0.8, heading: base.heading }, () => false) < 30, true)
  assert.ok(school.result.points > 50 && 'SAB'.includes(school.result.grade))
  assert.equal(school.result.parts.length, 5)
  assert.deepEqual(saved(storage), ['hover', 'pedal', 'taxi', 'slide', 'circuit', 'land'])
  // Finished until the scene changes, however often it is asked.
  assert.equal(l.fly({}), true)
  assert.ok(!l.events.includes('impact'), l.events.join())
})

test('a hard landing does not pass, and the school carries on from the first step left', () => {
  const storage = store({ [KEY]: JSON.stringify(['hover', 'pedal', 'taxi', 'slide', 'circuit']) })
  const l = lesson(undefined, storage)
  assert.deepEqual(l.school.left, ['land'])
  l.go({ to: base, up: 15 }, () => l.flight.height > 14)
  for (let i = 0; i < 600 && !l.contact.parked; i++) l.fly({ lift: l.flight.vy < -2.4 ? 0.5 : -0.6 })
  for (let i = 0; i < 120; i++) l.fly({})
  assert.ok(l.events.includes('firm'), l.events.join())
  assert.equal(l.step(), 'land')
  // With all done it starts from the top.
  const all = store({ [KEY]: JSON.stringify(['hover', 'pedal', 'taxi', 'slide', 'circuit', 'land']) })
  assert.equal(lesson(undefined, all).step(), 'hover')
  // The game names the six steps 'basics'.
  assert.deepEqual(lesson('basics').school.left, lesson().school.left)
})

test('the boxes are level, clear of trees and safe to touch down in', () => {
  const { ground } = lesson()
  for (const box of boxes) {
    const level = ground.height(box.x, box.z)
    for (let a = 0; a < 6.3; a += 0.3)
      for (const r of [3, 7, 11]) {
        const x = box.x + r * Math.cos(a),
          z = box.z + r * Math.sin(a)
        assert.ok(Math.abs(ground.height(x, z) - level) < 1e-9)
        assert.equal(ground.land(x, z), 0)
        assert.equal(ground.hazard(x, z), null)
      }
    assert.ok(ground.clear(box.x + 70, box.z))
  }
  // Only the school has them: a tour flies over the ground it always had.
  const tour = flightGround(grid, landingZones())
  const plain = flightGround(grid)
  assert.equal(tour.height(boxes[0].x, boxes[0].z), plain.height(boxes[0].x, boxes[0].z))
  assert.equal(tour.zone(base).kind, 'shelf')
})

test('the drills open with the grade reached, once the six steps are done', () => {
  const storage = store()
  const tour = new Tour(storage)
  tour.rules = 2
  const names = () => schoolMenu(tour, null, storage).drills.map(([, id]) => id)
  assert.deepEqual(names(), [undefined])
  // Having been offered it is not having begun it.
  const first = () => schoolMenu(tour, null, storage).drills[0][0]
  storage.setItem(KEY, JSON.stringify(['offered']))
  assert.equal(first(), 'Start')
  storage.setItem(KEY, JSON.stringify(['offered', 'hover']))
  assert.equal(first(), 'Carry on')
  storage.setItem('rush.landing.drop-rising-wolf.flight2', '60')
  assert.deepEqual(names(), [undefined])
  storage.setItem(KEY, JSON.stringify(['hover', 'pedal', 'taxi', 'slide', 'circuit', 'land']))
  assert.deepEqual(names(), [undefined, 'wind', 'slope', 'toe'])
  storage.setItem('rush.landing.drop-rising-wolf.flight2', 'null')
  const fresh = new Tour(storage)
  assert.deepEqual(
    schoolMenu(fresh, null, storage).drills.map(([, id]) => id),
    [undefined],
  )
  fresh.start()
  fresh.target('piegan-shoulder')
  assert.deepEqual(
    schoolMenu(fresh, null, storage).drills.map(([, id]) => id),
    [undefined, 'wind', 'slope'],
  )
  assert.deepEqual(
    Object.values(drills).map((d) => d.grade),
    [3, 8, 13],
  )
})

test('the wind drill blows 6 m/s and wants the box held; the basics are calm', () => {
  const calm = lesson()
  calm.go({ to: base, up: 5 }, () => calm.flight.height > 4)
  assert.equal(calm.flight.wind.speed, 0)
  const l = lesson('wind')
  // It drifts out of the box when nobody holds it against the wind.
  l.go({ to: base, up: 5, heading: base.heading }, () => l.school.progress > 0.3)
  assert.equal(l.flight.wind.speed, 6)
  l.go({ up: 5, heading: base.heading }, () => l.school.progress === 0)
  l.go({ to: base, up: 5, heading: base.heading }, () => !l.school.left.length)
  assert.deepEqual(saved(l.storage), ['wind'])
})

test('the slope pad is a 4° slope on every Handling and wants the uphill skid first', () => {
  const l = lesson('slope', store(), 'assisted')
  const zone = l.ground.zone(base)
  assert.equal(zone.kind, 'slope')
  assert.equal(zone.slope, 4)
  l.go(
    { to: base, up: 4, heading: base.heading },
    () => Math.hypot(l.flight.x - base.x, l.flight.z - base.z) < 0.4,
  )
  l.go({ to: base, up: -0.5, heading: base.heading }, () => l.contact.stage)
  for (let i = 0; i < 900 && l.school.left.length; i++) l.fly({ lift: -0.25 })
  assert.deepEqual(saved(l.storage), ['slope'], l.events.join())
})

test('the toe-in bar stands over the ground with room for the tail', () => {
  const { ground, contact } = lesson('toe')
  const zone = ground.zone(base)
  assert.equal(zone.kind, 'toe-in')
  const step = ground.height(base.x, base.z) - ground.height(...Object.values(spot(-7, 0)))
  assert.ok(step > 0.3 && step < 2.5, String(step))
  assert.equal(contact.parked, false)
})

test('skipping the school changes nothing in the tour', () => {
  const storage = store()
  const tour = new Tour(storage)
  storage.setItem(KEY, JSON.stringify(['offered']))
  assert.equal(new Tour(storage).saved, false)
  tour.start()
  const plain = new Tour(store())
  plain.start()
  assert.deepEqual(JSON.parse(storage.getItem('rush.tour')), JSON.parse(plain.storage.getItem('rush.tour')))
  // Flying the school writes only its own key.
  const l = lesson(undefined, storage)
  const before = storage.getItem('rush.tour')
  l.go({ to: base, up: 5 }, l.past('hover'))
  assert.equal(storage.getItem('rush.tour'), before)
  assert.deepEqual(Object.keys(storage.snapshot()).sort(), [KEY, 'rush.tour'])
})

test('blocked storage and a corrupt record leave the school flyable', () => {
  const blocked = {
    getItem() {
      throw new Error('blocked')
    },
    setItem() {
      throw new Error('blocked')
    },
  }
  const l = lesson(undefined, blocked)
  l.go({ to: base, up: 5 }, l.past('hover'))
  assert.equal(l.step(), 'pedal')
  assert.equal(lesson(undefined, store({ [KEY]: '{"hover":' })).step(), 'hover')
  assert.equal(lesson(undefined, store({ [KEY]: '["hover","evil"]' })).step(), 'pedal')
})

test('the hints after a take-off wait for the pilot to do each thing', () => {
  const flight = { yawRate: 0, speed: 0, bank: 0, vy: 0 }
  const contact = { flight, parked: false }
  let hint = 0
  const frame = (seconds = 1, commands = []) => {
    for (let i = 0; i < seconds * 60; i++) hint = learn(hint, contact, commands)
    return hint
  }
  assert.equal(frame(60), 0)
  flight.yawRate = 0.5
  // The autopilot's turn is not the pilot's.
  assert.equal(learn(hint, contact, [], true), 0)
  assert.equal(frame(), 1)
  flight.speed = 20
  assert.equal(frame(), 2)
  flight.bank = -0.2
  assert.equal(frame(), 3)
  flight.vy = -2
  assert.equal(frame(), 4)
  assert.equal(frame(60), 4)
  hint = learn(hint, contact, ['map'])
  assert.equal(frame(60), 5)
  hint = learn(hint, contact, ['camera'])
  assert.equal(frame(60), 6)
})

test('the scripted pilot passes the checkride the report flies', () => {
  const r = checkride(store())
  assert.equal(r.done, 6)
  assert.equal(r.strikes, 0)
  assert.ok(r.points >= 60, String(r.points))
  assert.ok(r.seconds < 300, String(r.seconds))
})
