import assert from 'node:assert/strict'
import test from 'node:test'
import { personalBest } from '../src/course-identity.js'
import { dropFor, pickupFor, siteById } from '../src/flight-sites.js'
import { lines, makeCourse } from '../src/geo.js'
import { Race } from '../src/race.js'
import { ReplayTape } from '../src/replay.js'
import { landingGrade } from '../src/touchdown.js'
import { Tour, landingRecord } from '../src/tour-records.js'
import { grid } from './grid.js'
import { store } from './storage.js'

const base = siteById('west-glacier')
const logan = 'logan-pass'
const hidden = 'hidden-lake'
const wolf = 'rising-wolf'
const iceberg = 'iceberg-lake'
const overlook = dropFor(logan)

function arrival(id, descent = 0.3) {
  const site = dropFor(id)
  const first = { distance: 2.4, speed: 0.4, descent }
  return { type: 'arrival', site, courses: site.courses, first, ...landingGrade(first) }
}

const countdown = (id) => ({ course: { id }, phase: 'count' })

function skiToFinish(tour, id) {
  const race = countdown(id)
  assert.ok(tour.ski(race))
  race.phase = 'done'
  assert.ok(tour.finish(race))
  assert.equal(tour.checkpoint, pickupFor(id))
  assert.deepEqual(tour.choices, [])
}

test('a new tour recommends 01 from West Glacier and permits every destination', () => {
  const storage = store()
  const tour = new Tour(storage)
  assert.equal(tour.saved, false)
  assert.equal(tour.active, false)
  assert.equal(tour.start(), base)
  assert.equal(tour.active, true)
  assert.equal(tour.saved, true)
  assert.equal(tour.objective, logan)
  for (const { id } of lines) {
    assert.ok(tour.target(id))
    assert.equal(tour.objective, id)
    assert.equal(tour.ski(countdown(id)), false)
  }
  assert.equal(tour.target('unknown'), false)
  assert.equal(tour.exit(), base)
  assert.equal(tour.active, false)
  const restored = new Tour(storage)
  assert.equal(restored.active, false)
  assert.equal(restored.resume(), base)
  assert.equal(restored.active, true)
  assert.equal(restored.objective, iceberg)
  assert.equal(restored.completed.size, 0)
})

test('one approach serves both lines, and the higher site record outlives a new tour', () => {
  const storage = store({ 'rush.best.0': '1450', 'rush.best.logan-pass': '2700' })
  const tour = new Tour(storage)
  tour.start()
  tour.target(wolf)
  const event = arrival(logan)
  assert.deepEqual(tour.contact(event), { ...event, previous: null })
  assert.equal(tour.contact(event), undefined)
  assert.equal(tour.contact({ ...event }), undefined)
  assert.equal(tour.best(overlook.id), 80)
  assert.equal(tour.objective, wolf)
  assert.deepEqual(tour.choices, [logan, hidden])
  assert.equal(tour.ski(countdown(wolf)), false)
  assert.equal(tour.completed.size, 0)
  skiToFinish(tour, hidden)
  assert.deepEqual(tour.completed.get(hidden), { points: 80, grade: 'A' })
  assert.equal(tour.completed.has(logan), false)
  assert.equal(tour.resume(), pickupFor(hidden))
  tour.takeOff()
  assert.equal(tour.contact(arrival(hidden, 1)).previous, 80)
  assert.equal(tour.best(overlook.id), 80)
  tour.takeOff()
  assert.equal(tour.contact(arrival(logan, 0)).previous, 80)
  assert.equal(tour.best(overlook.id), 86)
  assert.equal(tour.start(), base)
  assert.equal(tour.completed.size, 0)
  assert.equal(tour.objective, logan)
  assert.deepEqual(tour.choices, [])
  assert.equal(new Tour(storage).best(overlook.id), 86)
  assert.equal(storage.getItem('rush.best.0'), '1450')
  assert.equal(storage.getItem('rush.best.logan-pass'), '2700')
  assert.equal(personalBest(lines[0], 0, storage), 2700)
})

test('an old integer best loads, only a higher score replaces it, and a new one keeps its Handling (#350)', () => {
  const key = 'rush.landing.' + overlook.id + '.flight2'
  // A best from before the flight rules 2 score changed: kept as it is, not rescaled.
  const storage = store({ [key]: '88' })
  const tour = new Tour(storage)
  tour.rules = 2
  tour.start()
  const land = (points, handling) => {
    tour.takeOff()
    const event = tour.contact({ ...arrival(logan), points, grade: points >= 90 ? 'S' : 'A', handling })
    return [event.previous, event.previousHandling]
  }
  assert.equal(tour.bestHandling(overlook.id), null)
  assert.deepEqual(land(80, 'expert'), [88, null])
  assert.equal(storage.getItem(key), '88')
  assert.equal(storage.getItem(key + '.handling'), null)
  assert.deepEqual(land(92, 'expert'), [88, null])
  assert.deepEqual(land(91, 'assisted'), [92, 'expert'])
  assert.equal(storage.getItem(key), '92')
  assert.equal(tour.bestHandling(overlook.id), 'expert')
})

test('landing bests are kept per flight rules and a rules 1 tour resumes under rules 2 (ADR 0049)', () => {
  assert.equal(landingRecord(overlook.id), overlook.id)
  assert.equal(landingRecord(overlook.id, 1), overlook.id)
  assert.equal(landingRecord(overlook.id, 2), overlook.id + '.flight2')
  // A tour flown and saved under flight rules 1, before rules 2 became the default.
  const storage = store()
  const old = new Tour(storage)
  assert.equal(old.rules, 1)
  old.start()
  old.contact(arrival(logan))
  assert.equal(old.best(overlook.id), 80)
  assert.equal(storage.getItem('rush.landing.' + overlook.id), '80')
  // Under rules 2 it resumes at the same stop, with its progress, and its rules 1 best stays readable.
  const tour = new Tour(storage)
  tour.rules = 2
  assert.equal(tour.resume(), overlook)
  assert.deepEqual(tour.choices, [logan, hidden])
  assert.equal(tour.best(overlook.id), null)
  assert.equal(tour.best(overlook.id, 1), 80)
  skiToFinish(tour, logan)
  assert.deepEqual(tour.completed.get(logan), { points: 80, grade: 'A' })
  // A weaker rules 2 landing sets the rules 2 best and leaves the rules 1 best alone.
  tour.resume()
  tour.takeOff()
  assert.equal(tour.contact(arrival(hidden, 1)).previous, null)
  assert.equal(tour.best(overlook.id), 66)
  assert.equal(tour.best(overlook.id, 1), 80)
  assert.equal(storage.getItem('rush.landing.' + overlook.id), '80')
  assert.equal(storage.getItem('rush.landing.' + overlook.id + '.flight2'), '66')
  // A better one raises only the rules 2 best; a rules 1 flight still compares with its own.
  tour.takeOff()
  assert.equal(tour.contact(arrival(logan, 0)).previous, 66)
  assert.deepEqual([tour.best(overlook.id), tour.best(overlook.id, 1)], [86, 80])
  const one = new Tour(storage)
  one.rules = 1
  one.resume()
  one.takeOff()
  assert.equal(one.contact(arrival(logan, 0.3)).previous, 80)
  assert.deepEqual([one.best(overlook.id), one.best(overlook.id, 2)], [80, 86])
})

test('a pickup, parking, impact or a nearby start never authorizes a ski run', () => {
  const tour = new Tour(store())
  tour.start()
  tour.contact(arrival(logan))
  skiToFinish(tour, logan)
  const pickup = tour.resume()
  const next = 'reynolds-creek'
  assert.notEqual(pickup, dropFor(next))
  for (const event of [
    { type: 'parked', site: pickup },
    { ...arrival(next), site: pickup },
    { ...arrival(next), courses: [logan] },
    { type: 'parked', site: dropFor(next) },
    { type: 'impact', first: { site: dropFor(next) } },
    { type: 'parked', site: null },
  ]) {
    assert.equal(tour.contact(event), undefined)
    assert.equal(tour.ski(countdown(next)), false)
    assert.equal(tour.checkpoint, pickup)
    assert.equal(tour.best(dropFor(next).id), null)
  }
  tour.contact(arrival(next))
  assert.deepEqual(tour.choices, [next])
  assert.equal(tour.ski(countdown(logan)), false)
})

test('only the live race finish counts, including after restart and Run again', () => {
  const storage = store()
  const tour = new Tour(storage)
  tour.start()
  const race = new Race(makeCourse(grid, wolf), undefined, () => 0.5)
  const tape = new ReplayTape(race)
  const env = { mode: 0, seconds: 1, drift: 0 }
  const old = countdown(wolf)
  tour.contact(arrival(wolf))
  assert.ok(tour.ski(old))
  assert.equal(tour.finish(old), false)
  assert.ok(tour.ski(race))
  old.phase = 'done'
  assert.equal(tour.finish(old), false)
  Object.assign(race, { phase: 'ski', next: 2, d: race.course.length - 0.01, speed: 25 })
  tape.record(race, 0, env)
  race.update(1 / 90, new Set())
  tape.record(race, 1 / 90, env)
  const replay = tape.sample(tape.duration)
  assert.equal(replay.phase, 'done')
  assert.equal(tour.finish(replay), false)
  assert.equal(tour.completed.size, 0)
  assert.equal(tour.checkpoint, dropFor(wolf))
  const score = race.score
  assert.ok(tour.finish(race))
  assert.equal(tour.checkpoint, pickupFor(wolf))
  assert.equal(tour.active, true)
  assert.equal(race.score, score)
  assert.equal(tour.objective, iceberg)
  assert.equal(tour.finish(race), false)
  assert.equal(tour.finish(replay), false)
  assert.equal(tour.ski(countdown(logan)), false)
  const retry = countdown(wolf)
  assert.ok(tour.ski(retry))
  assert.equal(new Tour(storage).resume(), dropFor(wolf))
  retry.phase = 'done'
  assert.ok(tour.finish(retry))
  assert.equal(tour.completed.size, 1)
  assert.equal(tour.exit(), pickupFor(wolf))
  const saved = storage.getItem('rush.tour')
  const quickRun = countdown(wolf)
  assert.equal(tour.ski(quickRun), false)
  quickRun.phase = 'done'
  assert.equal(tour.finish(quickRun), false)
  assert.equal(storage.getItem('rush.tour'), saved)
  const restored = new Tour(storage)
  assert.equal(restored.resume(), pickupFor(wolf))
  assert.deepEqual(restored.choices, [])
  assert.equal(restored.objective, iceberg)
  assert.deepEqual([...restored.completed.keys()], [wolf])
  restored.contact(arrival(logan))
  skiToFinish(restored, logan)
  assert.equal(restored.objective, hidden)
})

test('all 14 in mixed order skip completed lines and leave the full park open', () => {
  const storage = store()
  const tour = new Tour(storage)
  tour.start()
  const order = [13, 1, 14, 5, 8, 12, 10, 7, 6, 4, 3, 2, 9, 11]
  for (const [i, run] of order.entries()) {
    const { id } = lines.find((c) => c.run === run)
    tour.contact(arrival(id))
    skiToFinish(tour, id)
    assert.equal(tour.completed.size, i + 1)
    assert.equal(tour.complete, run === 11)
    if (run === 2) assert.equal(tour.objective, 'numa-woods')
    if (run === 9) assert.equal(tour.objective, 'garden-wall')
    assert.equal(tour.resume(), pickupFor(id))
  }
  const complete = new Tour(storage)
  assert.equal(complete.resume(), pickupFor('garden-wall'))
  assert.ok(complete.complete)
  for (const { id } of lines) {
    assert.deepEqual(complete.completed.get(id), { points: 80, grade: 'A' })
    assert.ok(complete.target(id))
  }
  complete.contact(arrival(logan, 1))
  skiToFinish(complete, logan)
  assert.equal(complete.completed.size, 14)
  assert.equal(complete.completed.get(logan).points, 80)
  assert.equal(complete.resume(), pickupFor(logan))
})

test('changing catalog order affects suggestions but preserves permanent IDs and run 01', () => {
  const storage = store()
  const reversed = lines.toReversed()
  const tour = new Tour(storage, reversed)
  tour.start()
  assert.equal(tour.objective, logan)
  tour.contact(arrival(logan))
  skiToFinish(tour, logan)
  assert.equal(tour.objective, iceberg)
  const restored = new Tour(storage)
  assert.equal(restored.resume(), pickupFor(logan))
  assert.equal(restored.objective, iceberg)
  assert.ok(restored.completed.has(logan))
  restored.contact(arrival(wolf))
  skiToFinish(restored, wolf)
  assert.equal(restored.objective, iceberg)
  restored.resume()
  restored.contact(arrival(iceberg))
  skiToFinish(restored, iceberg)
  assert.equal(restored.objective, hidden)
})

test('leaving a drop in the air, off site or mid-race resumes the earned choices without regrading', () => {
  const storage = store()
  const tour = new Tour(storage)
  tour.start()
  const event = arrival(hidden)
  tour.contact(event)
  tour.takeOff()
  assert.deepEqual(tour.choices, [])
  assert.ok(tour.target(wolf))
  assert.equal(tour.exit(), overlook)
  assert.equal(tour.resume(), overlook)
  assert.equal(tour.contact(event), undefined)
  assert.deepEqual(tour.choices, [logan, hidden])
  tour.takeOff()
  tour.contact({ type: 'parked', site: null })
  assert.equal(tour.ski(countdown(logan)), false)
  assert.equal(tour.exit(), overlook)
  const onFoot = new Tour(storage)
  assert.equal(onFoot.resume(), overlook)
  assert.equal(onFoot.objective, wolf)
  assert.ok(onFoot.ski(countdown(hidden)))
  assert.deepEqual(onFoot.choices, [])
  assert.equal(onFoot.exit(), overlook)
  let writes = 0
  storage.setItem = () => writes++
  const resumed = new Tour(storage)
  assert.equal(resumed.resume(), overlook)
  assert.deepEqual(resumed.choices, [logan, hidden])
  assert.equal(resumed.completed.size, 0)
  assert.equal(resumed.best(overlook.id), 80)
  assert.equal(writes, 0)
  skiToFinish(resumed, logan)
  assert.equal(writes, 1)
  assert.deepEqual(resumed.completed.get(logan), { points: 80, grade: 'A' })
})

test('an invalid checkpoint resets to base without granting choices or losing separate records', () => {
  const storage = store()
  const tour = new Tour(storage)
  tour.start()
  tour.contact(arrival(logan))
  const data = JSON.parse(storage.getItem('rush.tour'))
  assert.deepEqual(data.choices, [logan, hidden])
  for (const corrupt of [
    { site: 'unknown' },
    { role: 'pickup' },
    { objective: 1 },
    { choices: [logan, wolf] },
    { landing: null },
    { landing: { points: 102, grade: 'S' } },
    { site: base.id, role: 'base' },
  ]) {
    storage.setItem('rush.tour', JSON.stringify({ ...data, ...corrupt }))
    const restored = new Tour(storage)
    assert.equal(restored.resume(), base)
    assert.deepEqual(restored.choices, [])
    assert.equal(restored.best(overlook.id), 80)
  }
  storage.setItem('rush.tour', '{')
  assert.equal(new Tour(storage).resume(), base)
  storage.setItem(
    'rush.tour',
    JSON.stringify({
      ...data,
      completed: {
        unknown: data.landing,
        [wolf]: data.landing,
        [hidden]: { points: '80', grade: 'A' },
      },
    }),
  )
  const restored = new Tour(storage)
  assert.deepEqual([...restored.completed.keys()], [wolf])
  assert.equal(restored.resume(), overlook)
  for (const value of ['-1', '101', '0.3', '"80"', '{', 'null']) {
    storage.setItem('rush.landing.' + overlook.id, value)
    assert.equal(new Tour(storage).best(overlook.id), null)
  }
  storage.setItem('rush.landing.' + overlook.id, '0')
  assert.equal(new Tour(storage).best(overlook.id), 0)
})

test('blocked or read-only storage keeps progress, bests and restarts usable in memory', () => {
  const storage = store({ 'rush.landing.hidden-lake-overlook': '75' })
  storage.setItem = () => {
    throw Error('read only')
  }
  const tour = new Tour(storage)
  tour.start()
  assert.ok(tour.sessionOnly)
  assert.equal(tour.contact(arrival(logan)).previous, 75)
  storage.getItem = () => {
    throw Error('blocked')
  }
  assert.equal(tour.exit(), overlook)
  assert.equal(tour.resume(), overlook)
  skiToFinish(tour, logan)
  assert.equal(tour.resume(), pickupFor(logan))
  assert.equal(tour.completed.size, 1)
  assert.equal(tour.start(), base)
  assert.equal(tour.contact(arrival(hidden, 1)).previous, 80)
  const blocked = new Tour(storage)
  assert.equal(blocked.start(), base)
  assert.equal(blocked.contact(arrival(wolf)).previous, null)
  skiToFinish(blocked, wolf)
  assert.equal(blocked.exit(), pickupFor(wolf))
  assert.equal(blocked.resume(), pickupFor(wolf))
  assert.equal(blocked.objective, iceberg)
})

test('a toe-in arrival at Rising Wolf records its best under rules 2 and resumes at that stop (#348)', () => {
  const storage = store()
  const tour = new Tour(storage)
  tour.rules = 2
  tour.start()
  tour.target(wolf)
  const site = dropFor(wolf)
  const first = { distance: 0.6, speed: 0.2, descent: 0.2 }
  const event = { type: 'arrival', site, courses: site.courses, first, points: 94, grade: 'S', toeIn: true }
  assert.equal(tour.contact(event).previous, null)
  assert.equal(tour.best(site.id), 94)
  assert.deepEqual(tour.choices, [wolf])
  const restored = new Tour(storage)
  restored.rules = 2
  assert.equal(restored.resume(), site)
  assert.deepEqual(restored.choices, [wolf])
  assert.equal(restored.best(site.id), 94)
  restored.rules = 1
  assert.equal(restored.best(site.id), null)
})
