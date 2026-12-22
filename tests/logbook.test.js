import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { panelControls } from '../src/controls.js'
import { flightRecords, flownRules1 } from '../src/flight-records.js'
import { dropFor, siteById, sites } from '../src/flight-sites.js'
import { lines } from '../src/geo.js'
import { Logbook } from '../src/logbook.js'
import { Tour } from '../src/tour-records.js'
import { store } from './storage.js'

const KEY = flightRecords.logbook.key
const base = siteById('west-glacier')
const best = (course, points) => ['rush.landing.' + dropFor(course).id + '.flight2', String(points)]
const NAMES =
  'Solo,Mountain,Powder,Flat light,Slope,Confined,High and heavy,Ridge,Whiteout,Toe-in,Chief pilot,Hands on'.split(
    ',',
  )

// A tour in the air under rules 2 with a logbook over the same storage.
function pilot(values = {}, storage = store(values)) {
  const tour = new Tour(storage)
  tour.rules = 2
  tour.start()
  const log = new Logbook(storage)
  const flight = { exceedances: 0, settles: 0, cloud: 0, handling: 'standard' }
  const contact = { flight, parked: false, reading: { nearest: base, distance: 9999 } }
  log.begin(flight, tour, true)
  const fly = (seconds, auto = false) => {
    for (let i = 0; i < seconds * 10; i++)
      assert.deepEqual(log.update(contact, null, undefined, 0.1, auto, tour), [])
  }
  function send(event, auto = false) {
    return log.update(contact, event, tour.contact(event), 0, auto, tour)
  }
  function land(course, points, more = {}) {
    const site = dropFor(course)
    const grade = points >= 90 ? 'S' : points >= 75 ? 'A' : points >= 50 ? 'B' : 'C'
    return send({
      type: 'arrival',
      site,
      courses: site.courses,
      points,
      grade,
      handling: 'standard',
      first: {},
      ...more,
    })
  }
  const saved = () => JSON.parse(storage.getItem(KEY))
  return { tour, log, flight, contact, fly, send, land, saved, storage }
}

test('the counters follow each event, and flight time splits by who flew', () => {
  const p = pilot()
  const { flight, contact } = p
  p.fly(60)
  p.fly(30, true)
  // Time on the pad is not flight time.
  contact.parked = true
  p.fly(100)
  contact.parked = false
  flight.exceedances = 2
  flight.arounds = 1
  contact.reading = { nearest: dropFor('two-medicine'), distance: 40 }
  p.send({ type: 'impact', site: null, first: {} })
  // A strike far from any pad counts only in the total.
  contact.reading = { nearest: dropFor('two-medicine'), distance: 4000 }
  p.send({ type: 'impact', site: null, first: {} })
  contact.reading = { nearest: dropFor('two-medicine'), distance: 3 }
  p.send({ type: 'firm', site: dropFor('two-medicine'), first: {} })
  for (const points of [40, 92, 60, 61, 62, 63]) p.land('two-medicine', points)
  const { sites, totals, v } = p.saved()
  assert.equal(v, 1)
  const page = sites[dropFor('two-medicine').id]
  assert.equal(page.landings, 6)
  assert.equal(page.strikes, 1)
  assert.equal(page.firm, 1)
  assert.deepEqual(page.last, [92, 60, 61, 62, 63])
  assert.match(page.s, /^\d{4}-\d\d-\d\d$/)
  assert.ok(Math.abs(totals.manual - 60) < 1e-6 && Math.abs(totals.auto - 30) < 1e-6)
  // Landing again where the leg began is not another leg.
  assert.deepEqual([totals.legs, totals.arounds, totals.strikes, totals.over], [1, 1, 2, 2])
  // The same counts are not added twice.
  p.land('logan-pass', 50)
  assert.deepEqual([p.saved().totals.over, p.saved().totals.arounds, p.saved().totals.legs], [2, 1, 2])
  // A stop at a pickup ends a leg too.
  const pickup = sites && siteById('pickup-logan-pass')
  p.send({ type: 'parked', site: pickup, first: {} })
  assert.equal(p.saved().totals.legs, 3)
})

test('each rating holds from its own requirement and not just short of it', () => {
  const earned = (values, marks = []) => {
    const storage = store({ ...values, [KEY]: JSON.stringify({ v: 1, marks }) })
    const tour = new Tour(storage)
    const log = new Logbook(storage)
    log.read()
    return log.earned(tour)
  }
  assert.deepEqual(earned({}), [])
  assert.deepEqual(earned(Object.fromEntries([best('hidden-lake', 0)])), ['Solo'])
  const steps = ['hover', 'pedal', 'taxi', 'slide', 'circuit', 'land']
  assert.deepEqual(earned({ 'rush.school.flight2': JSON.stringify(steps) }), ['Solo'])
  assert.deepEqual(earned({ 'rush.school.flight2': JSON.stringify(steps.slice(1)) }), [])
  for (const [name, course] of [
    ['Flat light', 'lake-mcdonald'],
    ['Slope', 'piegan-shoulder'],
    ['Confined', 'numa-woods'],
    ['Ridge', 'garden-wall'],
    ['Whiteout', 'mount-brown'],
  ]) {
    assert.deepEqual(earned(Object.fromEntries([best(course, 75)])), [name])
    assert.deepEqual(earned(Object.fromEntries([best(course, 74)])), [])
    // A rules 1 best was flown in still air.
    assert.deepEqual(earned({ ['rush.landing.' + dropFor(course).id]: '99' }), [])
  }
  const middle = ['reynolds-creek', 'two-medicine', 'many-glacier']
  const all = (points) => Object.fromEntries(middle.map((c) => best(c, points)))
  assert.deepEqual(earned(all(50)), ['Mountain'])
  assert.deepEqual(earned({ ...all(50), ...Object.fromEntries([best(middle[1], 49)]) }), [])
  const marks = ['Powder', 'High and heavy', 'Toe-in', 'Chief pilot', 'Hands on']
  assert.deepEqual(
    earned({}, marks),
    NAMES.filter((n) => marks.includes(n)),
  )
})

test('ratings for how a leg was flown come from that leg, and are announced once', () => {
  const p = pilot()
  p.land('two-medicine', 80)
  // By autopilot, without the cloud: neither Powder nor Hands on.
  p.fly(1, true)
  assert.deepEqual(p.land('bowman-lake', 80), [])
  p.land('two-medicine', 80)
  p.flight.cloud = 0.6
  p.fly(1)
  p.flight.cloud = 0
  assert.deepEqual(p.land('bowman-lake', 74), ['Hands on'])
  p.land('two-medicine', 80)
  p.flight.cloud = 0.6
  p.fly(1, true)
  assert.deepEqual(p.land('bowman-lake', 75), ['Powder'])
  // A settling event on the leg keeps High and heavy back, and one on an earlier leg does not.
  p.flight.settles = 1
  assert.deepEqual(p.land('josephine-bowl', 80), [])
  p.land('two-medicine', 80)
  assert.deepEqual(p.land('josephine-bowl', 80), ['High and heavy'])
  assert.deepEqual(p.land('rising-wolf', 60, { handling: 'assisted' }), [])
  assert.deepEqual(p.land('rising-wolf', 40), ['Toe-in'])
  assert.deepEqual(p.land('rising-wolf', 45), [])
  // From the first landing at the overlook.
  assert.deepEqual(p.land('hidden-lake', 30), ['Solo'])
})

test('Chief pilot wants a whole tour at S or A with no strike, and the summary names new ratings', () => {
  const finish = (p, grade = 'A') => {
    for (const { id } of lines) p.tour.completed.set(id, { points: 80, grade })
    return p.log.summary(p.tour)
  }
  const clean = pilot()
  assert.doesNotMatch(clean.log.summary(clean.tour), /Chief pilot/)
  clean.land('hidden-lake', 80)
  assert.match(finish(clean), /New ratings<b>Solo, Chief pilot<\/b>/)
  assert.ok(clean.saved().marks.includes('Chief pilot'))
  const struck = pilot()
  struck.send({ type: 'impact', site: null, first: {} })
  // The strike is kept over a reload.
  const later = { ...struck, log: new Logbook(struck.storage) }
  later.log.begin(struck.flight, struck.tour, false)
  assert.doesNotMatch(finish(later), /Chief pilot/)
  assert.doesNotMatch(finish(pilot(), 'B'), /Chief pilot/)
  // A tour already under way when the logbook began cannot say it had none.
  const storage = store()
  const tour = new Tour(storage)
  tour.start()
  assert.doesNotMatch(finish({ tour, log: new Logbook(storage) }), /Chief pilot/)
})

test('an old save starts an empty logbook with its bests in the table', () => {
  const storage = store(Object.fromEntries([best('garden-wall', 91), best('two-medicine', 55)]))
  const tour = new Tour(storage)
  const html = new Logbook(storage).html(tour)
  assert.equal(html.match(/<tr class="watch/g).length, 13 + NAMES.length)
  assert.match(html, /<td>Garden Wall<td>S<td>91<td>0<td>0/)
  assert.match(html, /<td>Two Medicine<td>B<td>55<td>0<td>0/)
  assert.match(html, /<td>1<td>Hidden Lake Overlook<td>—<td>—<td>0<td>0/)
  assert.match(html, /watch you" tabindex="0"><td>✓<td colspan="5">Ridge/)
  assert.equal(storage.getItem(KEY), null)
})

test('corrupt or hostile records reset to empty without throwing', () => {
  const { clean, merge } = flightRecords.logbook
  for (const bad of ['{"v":', '[]', 'null', '7', '{"v":2}', '"<b>"']) {
    const p = pilot({ [KEY]: bad })
    p.land('two-medicine', 60)
    assert.equal(p.saved().totals.legs, 1, bad)
  }
  const id = dropFor('two-medicine').id
  const kept = clean({
    v: 1,
    sites: {
      [id]: { landings: '<img>', strikes: -4, firm: 3, last: [50, '<b>', 101, 60], s: '<script>' },
      evil: {},
    },
    totals: { manual: Infinity, legs: 1e12, strikes: 2 },
    marks: ['Powder', '<b>'],
    had: 7,
    clean: 'yes',
  })
  assert.deepEqual(kept.sites[id], { landings: 0, strikes: 0, firm: 3, last: [50, 60], s: null })
  assert.equal(Object.keys(kept.sites).length, sites.filter((s) => s.role === 'drop').length)
  assert.deepEqual(kept.totals, { manual: 0, auto: 0, legs: 0, arounds: 0, strikes: 2, over: 0 })
  assert.deepEqual([kept.marks, kept.had, kept.clean], [['Powder'], [], false])
  // A profile file never takes a rating away, nor adds its flights to these.
  const mine = clean({ v: 1, totals: { legs: 5 }, marks: ['Toe-in'] })
  const file = clean({ v: 1, totals: { legs: 3 }, marks: ['Powder'] })
  for (const joined of [merge(mine, file), merge(file, mine)]) {
    assert.equal(joined.totals.legs, 5)
    assert.deepEqual([...joined.marks].sort(), ['Powder', 'Toe-in'])
  }
})

test('storage that refuses writes keeps the logbook for the session', () => {
  const storage = store()
  storage.setItem = () => {
    throw new Error('read-only')
  }
  const p = pilot({}, storage)
  p.land('two-medicine', 60)
  p.land('logan-pass', 60)
  assert.equal(p.log.sessionOnly, true)
  assert.equal(p.log.read().totals.legs, 2)
  // Also over the next flight on the page.
  p.log.begin(p.flight, p.tour, false)
  p.land('two-medicine', 60)
  assert.equal(p.log.read().totals.legs, 3)
})

test('nothing is written without a flight event, in Quick Run or in replay', () => {
  const storage = store()
  let writes = 0
  const { setItem } = storage
  storage.setItem = (key, value) => {
    if (key === KEY) writes++
    setItem(key, value)
  }
  const p = pilot({}, storage)
  assert.equal(writes, 1) // a new tour's clean sheet
  p.fly(60)
  for (const type of ['recovered', 'back', 'unloaded']) p.send({ type, first: {} })
  p.log.html(p.tour)
  p.log.summary(p.tour)
  assert.equal(writes, 1)
  p.land('two-medicine', 60)
  assert.equal(writes, 2)
  // The game touches it only from a tour flight and from the summary of a finished tour.
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  const calls = [...main.matchAll(/\blog\)?\??\.(begin|update|summary|close|news)\(/g)]
  assert.deepEqual(calls.map((m) => m[1]).sort(), ['begin', 'close', 'news', 'summary', 'update'])
  const owner = (at) => [...main.slice(0, at).matchAll(/^(?:async )?function (\w+)/gm)].at(-1)[1]
  const owners = Object.fromEntries(calls.map((m) => [m[1], owner(m.index)]))
  assert.deepEqual(owners, {
    begin: 'startFlight',
    update: 'updateFlight',
    summary: 'resultsPanel',
    close: 'releaseFlight',
    news: 'updateFlight',
  })
  assert.match(main, /const summary = complete\s*\?/)
})

test('a controller steps through the rows and back to the button', () => {
  const ownerDocument = { activeElement: null }
  const make = (name) => ({ name, focus: () => (ownerDocument.activeElement = node[name]), click() {} })
  const node = { a: make('a'), b: make('b'), back: make('back') }
  let asked
  const panel = {
    ownerDocument,
    querySelectorAll: (q) => ((asked = q), Object.values(node)),
    querySelector: () => node.back,
  }
  const press = (key) => panelControls(panel, (k) => k === key)
  press('MenuUp')
  assert.equal(ownerDocument.activeElement.name, 'b')
  press('MenuDown')
  press('MenuDown')
  assert.equal(ownerDocument.activeElement.name, 'a')
  assert.match(asked, /\.watch/)
})

test('a leg ends at a site, not on the snow short of it', () => {
  // On autopilot to open snow 450 m out, then a hop into the ring: the autopilot flew this leg.
  const auto = pilot()
  auto.fly(100, true)
  auto.contact.reading = { nearest: dropFor('bowman-lake'), distance: 450 }
  auto.send({ type: 'parked', site: null, first: {} })
  auto.fly(5)
  assert.deepEqual(auto.land('bowman-lake', 80), [])
  assert.equal(auto.saved().totals.legs, 1)
  // By hand, down outside the ring, then in: still one leg by hand, through the cloud it met before.
  const hand = pilot()
  hand.flight.cloud = 0.6
  hand.fly(100)
  hand.flight.cloud = 0
  hand.contact.reading = { nearest: dropFor('bowman-lake'), distance: 20 }
  hand.send({ type: 'parked', site: null, first: {} })
  hand.fly(5)
  assert.deepEqual(hand.land('bowman-lake', 92), ['Powder', 'Hands on'])
  assert.equal(hand.saved().totals.legs, 1)
  // Settling before such a stop still counts against High and heavy.
  hand.flight.settles = 1
  hand.send({ type: 'parked', site: null, first: {} })
  assert.deepEqual(hand.land('josephine-bowl', 92), [])
  // Whole skids on a toe-in bar park at the drop without arriving.
  const toe = pilot()
  toe.fly(50)
  toe.send({ type: 'parked', site: dropFor('rising-wolf'), first: {} })
  assert.deepEqual(toe.land('rising-wolf', 60), ['Toe-in', 'Hands on'])
  assert.equal(toe.saved().totals.legs, 1)
})

test('three strikes on Expert start the leg afresh, so it can be flown by hand', () => {
  const p = pilot()
  p.fly(10, true)
  p.send({ type: 'grounded', first: {} })
  p.fly(10)
  assert.deepEqual(p.land('bowman-lake', 60), ['Hands on'])
})

test('leaving in the air keeps the time flown, and leaving parked writes nothing', () => {
  const p = pilot()
  const { setItem } = p.storage
  let writes = 0
  p.storage.setItem = (key, value) => (writes++, setItem(key, value))
  p.log.close()
  assert.equal(writes, 0)
  p.fly(30)
  p.flight.arounds = 1
  p.log.close()
  assert.ok(Math.abs(p.saved().totals.manual - 30) < 1e-6)
  assert.equal(p.saved().totals.arounds, 1)
  p.log.close()
  assert.equal(writes, 1)
})

test('Solo through flight school is news once', () => {
  const p = pilot()
  assert.deepEqual(p.log.news(p.tour), [])
  p.storage.setItem(
    'rush.school.flight2',
    JSON.stringify(['hover', 'pedal', 'taxi', 'slide', 'circuit', 'land']),
  )
  assert.deepEqual(p.log.news(p.tour), ['Solo'])
  assert.deepEqual(p.log.news(p.tour), [])
})

test('a tour with a leg under rules 1 cannot earn Chief pilot', () => {
  const p = pilot()
  for (const { id } of lines) p.tour.completed.set(id, { points: 95, grade: 'S' })
  flownRules1(p.storage)
  assert.equal(p.saved().clean, false)
  assert.doesNotMatch(p.log.summary(p.tour), /Chief pilot/)
  // With no logbook it writes none.
  const empty = store()
  flownRules1(empty)
  assert.equal(empty.getItem(KEY), null)
})
