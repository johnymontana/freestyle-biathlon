import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { personalBest } from '../src/course-identity.js'
import { flightRecords } from '../src/flight-records.js'
import { dropFor } from '../src/flight-sites.js'
import { recordKey } from '../src/formats.js'
import { lines } from '../src/geo.js'
import { openGrades } from '../src/practice.js'
import { PROFILE_KEY, Profile, clearedClean, courseDone, defaults, records } from '../src/profile.js'
import { rulesFor } from '../src/rivals/field.js'
import { landingGrade } from '../src/touchdown.js'
import { Tour } from '../src/tour-records.js'
import { store } from './storage.js'

const logan = lines.find((l) => l.id === 'logan-pass')
const wolf = lines.find((l) => l.id === 'rising-wolf')

function arrival(id) {
  const site = dropFor(id)
  const first = { distance: 2.4, speed: 0.4, descent: 0.3 }
  return { type: 'arrival', site, courses: site.courses, first, ...landingGrade(first) }
}

// Today's keys, written by today's code: a best on two courses (one under the legacy run-number
// key), a landing and a tour stopped at the Logan Pass pickup.
function today() {
  const storage = store({ 'rush.best.12': '4100' })
  personalBest(logan, 9350, storage)
  const tour = new Tour(storage)
  tour.start()
  tour.target('logan-pass')
  const landed = tour.contact(arrival('logan-pass'))
  assert.ok(landed)
  const race = { course: { id: 'logan-pass' }, phase: 'count' }
  assert.ok(tour.ski(race))
  race.phase = 'done'
  assert.ok(tour.finish(race))
  return { storage, tour, landing: landed.points }
}

function snapshot(storage, without = PROFILE_KEY) {
  const all = storage.snapshot()
  delete all[without]
  return all
}

test('best times, legacy keys and tour state read the same with the profile present', () => {
  const { storage, tour, landing } = today()
  const before = snapshot(storage)
  const profile = new Profile({ storage })
  assert.equal(profile.memoryOnly, false)
  assert.deepEqual(JSON.parse(storage.getItem(PROFILE_KEY)), defaults())
  assert.deepEqual(snapshot(storage), before, 'the profile adds its own key and touches no other')
  assert.equal(personalBest(logan, 0, storage), 9350)
  assert.equal(personalBest(wolf, 0, storage), 4100)
  const resumed = new Tour(storage)
  assert.equal(resumed.checkpoint, tour.checkpoint)
  assert.deepEqual([...resumed.completed], [...tour.completed])
  assert.equal(resumed.best(dropFor('logan-pass').id), landing)
  // The profile reads the records through their owners and keeps no copy of its own.
  const read = profile.records()
  assert.equal(read.bests['logan-pass'], 9350)
  assert.equal(read.bests['rising-wolf'], 4100)
  assert.equal(read.landings[dropFor('logan-pass').id], landing)
  assert.deepEqual(read.tour, JSON.parse(storage.getItem('rush.tour')))
  assert.equal(JSON.stringify(profile.data).includes('9350'), false)
  // A best an older build writes later is what the profile reads.
  storage.setItem('rush.best.logan-pass', '9900')
  assert.equal(new Profile({ storage }).records().bests['logan-pass'], 9900)
})

test('a profile from before rivals by default keeps all it held, and riding alone still beats it (ADR 0063)', () => {
  const { storage, landing } = today()
  // What a player who only rode alone had: a graded best, a clean run, a medal and a card seen.
  storage.setItem('rush.best.logan-pass.rules1b', '7200')
  const saved = {
    ...defaults(),
    unlocks: ['rider-03'],
    medals: { 'logan-pass': 'silver' },
    onboarding: { range1: true },
    range: { 'logan-pass': { rules1b: { prone: 12.5, standing: 15, clean: 1 } } },
  }
  storage.setItem(PROFILE_KEY, JSON.stringify(saved))
  const before = storage.snapshot()
  const profile = new Profile({ storage })
  assert.equal(profile.memoryOnly, false)
  assert.deepEqual(profile.data, saved)
  assert.deepEqual(storage.snapshot(), before)
  // The two kinds of Race keep records of their own.
  const against = recordKey({ course: logan, rules: rulesFor('', 5) })
  const alone = recordKey({ course: logan, rules: rulesFor('?rivals=0', 0) })
  assert.equal(personalBest(against, 9000, storage), 0, 'a first race against rivals has no best yet')
  assert.equal(personalBest(alone, 7000, storage), 7200, 'the old best is the one shown and to beat')
  assert.equal(personalBest(alone, 0, storage), 7200, 'a lower score leaves it')
  personalBest(alone, 7500, storage)
  const { bests, landings, tour } = profile.records()
  assert.equal(bests['logan-pass.rules1b'], 7500)
  assert.equal(bests['logan-pass.rules3'], 9000)
  assert.equal(bests['logan-pass'], 9350, 'the best of the old range')
  assert.equal(landings[dropFor('logan-pass').id], landing)
  assert.deepEqual(tour, JSON.parse(before['rush.tour']))
  // The rifle on the course card and the grades to practise count a run against rivals too.
  assert.ok(clearedClean(profile.data.range, 'logan-pass'))
  assert.ok(clearedClean({ 'many-glacier': { rules3: { clean: 1 } } }, 'many-glacier'))
  assert.deepEqual(openGrades({ 'many-glacier.rules3': 100 }), openGrades({ 'many-glacier.rules1b': 100 }))
})

test('a course is done once it holds a best of any format and rules version', () => {
  assert.equal(courseDone(logan, store()), false)
  for (const key of ['', '.rules1b', '.rules3', '.rules3.zeroed', '.sprint.rules3', '.time.rules1b']) {
    const storage = store({ ['rush.best.logan-pass' + key]: '100' })
    assert.ok(courseDone(logan, storage), key)
    assert.equal(courseDone(wolf, storage), false, key)
  }
  // The legacy run-number key, and storage that is missing or blocked.
  assert.ok(courseDone(wolf, store({ 'rush.best.12': '4100' })))
  assert.equal(courseDone(logan, null), false)
})

test('a corrupted or newer profile starts with defaults, warns once and leaves every key untouched', () => {
  for (const bad of ['{"version":1,', '[]', JSON.stringify({ ...defaults(), version: 3 })]) {
    const { storage } = today()
    storage.setItem(PROFILE_KEY, bad)
    const before = storage.snapshot()
    const warnings = []
    const profile = new Profile({ storage, onWarning: (m) => warnings.push(m) })
    assert.deepEqual(profile.data, defaults())
    assert.equal(profile.memoryOnly, true)
    assert.equal(warnings.length, 1)
    profile.data.unlocks = ['livery-dawn']
    assert.equal(profile.save(), false)
    assert.deepEqual(storage.snapshot(), before)
    assert.equal(warnings.length, 1)
  }
})

test('quota errors and blocked storage fall back to memory and warn once', () => {
  const storage = store()
  const full = {
    getItem: storage.getItem,
    setItem(key, value) {
      if (key === PROFILE_KEY) throw new DOMException('full', 'QuotaExceededError')
      storage.setItem(key, value)
    },
  }
  const warnings = []
  const profile = new Profile({ storage: full, onWarning: (m) => warnings.push(m) })
  assert.equal(profile.memoryOnly, true)
  profile.data.medals['logan-pass'] = 'gold'
  assert.equal(profile.save(), false)
  assert.equal(profile.data.medals['logan-pass'], 'gold')
  assert.equal(warnings.length, 1)

  const denied = () => {
    throw new DOMException('denied', 'SecurityError')
  }
  const quiet = new Profile({ storage: { getItem: denied, setItem: denied } })
  assert.equal(quiet.memoryOnly, true)
  assert.ok(quiet.warning)
  assert.deepEqual(quiet.records(), { bests: {}, landings: {}, tour: null })
  assert.ok(quiet.export())
})

test('export, clear and import return an identical profile', () => {
  const { storage } = today()
  const profile = new Profile({ storage })
  profile.data.rider = 'kestrel'
  profile.data.unlocks = ['livery-dawn']
  profile.data.medals['logan-pass'] = 'gold'
  profile.data.circuit = { event: 2, results: [1, 3] }
  profile.data.onboarding.firstRun = true
  profile.save()
  const original = structuredClone(profile.data)
  const keys = snapshot(storage)
  const file = profile.export()
  profile.clear()
  assert.deepEqual(profile.data, defaults())
  assert.equal(storage.getItem(PROFILE_KEY), null)
  assert.deepEqual(snapshot(storage), keys, 'clear keeps the other keys')
  assert.equal(profile.import(file), undefined)
  assert.deepEqual(profile.data, original)
  assert.deepEqual(new Profile({ storage }).data, original)
  assert.deepEqual(snapshot(storage), keys)
  assert.equal(profile.export(), file)
  // The career export from #73 rides in the same file.
  assert.deepEqual(profile.import(profile.export({ riders: 3 })), { riders: 3 })
  assert.deepEqual(profile.data, original)
})

test('an export carries every best by format and rules version, and import restores them (#259)', () => {
  const storage = store({
    'rush.best.logan-pass': '5000',
    'rush.best.logan-pass.rules2': '6100',
    'rush.best.logan-pass.showoff': '7200',
    'rush.best.logan-pass.sprint.rules2': '3300',
  })
  const file = new Profile({ storage }).export()
  const { bests } = JSON.parse(file).records
  assert.deepEqual(Object.fromEntries(Object.entries(bests).filter(([id]) => id.startsWith('logan-pass'))), {
    'logan-pass': 5000,
    'logan-pass.rules2': 6100,
    'logan-pass.showoff': 7200,
    'logan-pass.sprint.rules2': 3300,
  })
  const other = store({ 'rush.best.logan-pass.showoff': '9000' })
  new Profile({ storage: other }).import(file)
  assert.equal(other.getItem('rush.best.logan-pass'), '5000')
  assert.equal(other.getItem('rush.best.logan-pass.rules2'), '6100')
  assert.equal(other.getItem('rush.best.logan-pass.sprint.rules2'), '3300')
  assert.equal(other.getItem('rush.best.logan-pass.showoff'), '9000', 'a higher best stays')
})

test('the file carries each flight rules landing best under its own record (ADR 0049)', () => {
  const site = dropFor('logan-pass').id
  const storage = store({ ['rush.landing.' + site]: '80', ['rush.landing.' + site + '.flight2']: '64' })
  const file = new Profile({ storage }).export()
  assert.deepEqual(JSON.parse(file).records.landings, { [site]: 80, [site + '.flight2']: 64 })
  const other = store({ ['rush.landing.' + site + '.flight2']: '70' })
  new Profile({ storage: other }).import(file)
  assert.equal(other.getItem('rush.landing.' + site), '80')
  assert.equal(other.getItem('rush.landing.' + site + '.flight2'), '70', 'a higher best stays')
})

test('the file carries the Handling of a flight rules 2 best, and never leaves a stale one (#350)', () => {
  const key = 'rush.landing.' + dropFor('logan-pass').id + '.flight2'
  const file = (best, handling) =>
    new Profile({
      storage: store({ [key]: best, ...(handling && { [key + '.handling']: JSON.stringify(handling) }) }),
    }).export()
  const other = store()
  const profile = new Profile({ storage: other })
  profile.import(file('70', 'expert'))
  assert.equal(other.getItem(key + '.handling'), '"expert"')
  profile.import(file('60', 'assisted'))
  assert.equal(other.getItem(key + '.handling'), '"expert"', 'a lower best brings nothing')
  profile.import(file('80'))
  assert.equal(other.getItem(key), '80')
  assert.equal(other.getItem(key + '.handling'), 'null')
  assert.ok(!(dropFor('logan-pass').id + '.flight2.handling' in profile.records().landings))
  profile.import(file('90', 'nonsense'))
  assert.equal(other.getItem(key + '.handling'), 'null')
})

test('import moves records to another browser and never lowers a best', () => {
  const { storage } = today()
  const file = new Profile({ storage }).export()
  const other = store({ 'rush.best.rising-wolf': '9000' })
  const fresh = new Profile({ storage: other })
  fresh.import(file)
  assert.equal(personalBest(logan, 0, other), 9350)
  assert.equal(personalBest(wolf, 0, other), 9000, 'a higher best stays')
  assert.deepEqual(JSON.parse(other.getItem('rush.tour')), JSON.parse(storage.getItem('rush.tour')))
  assert.deepEqual(fresh.records().landings, new Profile({ storage }).records().landings)

  // A stale file leaves newer tour progress, and a file without records changes no key.
  const ahead = { ...JSON.parse(storage.getItem('rush.tour')) }
  ahead.completed = { ...ahead.completed, 'rising-wolf': {}, 'hidden-lake': {} }
  other.setItem('rush.tour', JSON.stringify(ahead))
  fresh.import(file)
  assert.deepEqual(JSON.parse(other.getItem('rush.tour')), ahead)
  const before = other.snapshot()
  const bare = JSON.parse(file)
  delete bare.records
  bare.profile.unlocks = ['zeta', 'alpha', 'zeta']
  fresh.import(JSON.stringify(bare))
  assert.deepEqual(fresh.data.unlocks, ['alpha', 'zeta'])
  delete before[PROFILE_KEY]
  const after = other.snapshot()
  delete after[PROFILE_KEY]
  assert.deepEqual(after, before)
})

test('import refuses other files and leaves the profile as it was', () => {
  const profile = new Profile({ storage: store({ 'rush.best.logan-pass': '700' }) })
  const before = structuredClone(profile.data)
  for (const text of [
    '',
    'not json',
    '{}',
    JSON.stringify(defaults()),
    JSON.stringify({ format: 'x', profile: {} }),
  ])
    assert.throws(() => profile.import(text), /not a Glacier Rush profile/)
  assert.deepEqual(profile.data, before)
})

test('records ignore bad values and the web and offline builds share one format', () => {
  const storage = store({
    'rush.best.logan-pass': '-5',
    'rush.landing.west-glacier': '101',
    'rush.landing.hidden-lake-overlook': '88',
    'rush.landing.hidden-lake-overlook.flight2': '71',
    'rush.landing.west-glacier.flight2': '-1',
    'rush.tour': '{broken',
  })
  const r = records(storage)
  assert.deepEqual(r.bests, {})
  // Each flight rules keeps its own landing best (ADR 0049).
  assert.deepEqual(r.landings, { 'hidden-lake-overlook': 88, 'hidden-lake-overlook.flight2': 71 })
  assert.equal(r.tour, null)
  // No build flag or bundler branch can give the two builds different records.
  const source = readFileSync(new URL('../src/profile.js', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /__RELATE__|import\.meta|__[A-Z]+__/)
})

test('flight rules 2 records travel with the profile, and a bad file changes nothing (#353)', () => {
  const key = 'rush.briefed.flight2'
  const site = dropFor('reynolds-creek').id,
    other = dropFor('rising-wolf').id
  const mine = store({ [key]: JSON.stringify([site]) })
  const file = new Profile({ storage: mine }).export()
  const theirs = store({ [key]: JSON.stringify([other]) })
  new Profile({ storage: theirs }).import(file)
  assert.deepEqual(JSON.parse(theirs.getItem(key)).sort(), [site, other].sort())
  // Untrusted input: unknown ids, wrong shapes and prototype keys are dropped.
  for (const bad of ['x', { length: 3 }, 7, [1, null, '__proto__', 'west-glacier'], null]) {
    const doc = JSON.parse(file)
    doc.records.flight = { briefed: bad, extra: [site] }
    const target = store()
    new Profile({ storage: target }).import(JSON.stringify(doc))
    assert.equal(target.getItem(key), null)
  }
  // A file from before them still loads.
  const old = JSON.parse(file)
  delete old.records.flight
  new Profile({ storage: theirs }).import(JSON.stringify(old))
  assert.equal(JSON.parse(theirs.getItem(key)).length, 2)
})

test('the logbook travels with the profile, twice without adding up, and bad input is dropped (#355)', () => {
  const key = 'rush.logbook.flight2'
  const site = dropFor('reynolds-creek').id
  const book = {
    v: 1,
    sites: { [site]: { landings: 3, strikes: 1, firm: 0, last: [61, 88], s: '2026-12-20' } },
    totals: { manual: 600, legs: 4 },
    marks: ['Hands on'],
  }
  const file = new Profile({ storage: store({ [key]: JSON.stringify(book) }) }).export()
  const theirs = store({ [key]: JSON.stringify({ v: 1, totals: { legs: 2 }, marks: ['Toe-in'] }) })
  for (let i = 0; i < 2; i++) new Profile({ storage: theirs }).import(file)
  const got = JSON.parse(theirs.getItem(key))
  assert.deepEqual(got.sites[site], book.sites[site])
  assert.deepEqual([got.totals.legs, got.totals.manual], [4, 600])
  assert.deepEqual([...got.marks].sort(), ['Hands on', 'Toe-in'])
  for (const bad of ['x', 7, [], { v: 2 }, { sites: {} }]) {
    const doc = JSON.parse(file)
    doc.records.flight.logbook = bad
    const target = store()
    new Profile({ storage: target }).import(JSON.stringify(doc))
    assert.equal(target.getItem(key), null)
  }
})

test('a hostile logbook in a file is read strictly, and a file that throws changes nothing (#355)', () => {
  const key = 'rush.logbook.flight2'
  const site = dropFor('reynolds-creek').id
  const doc = JSON.parse(new Profile({ storage: store() }).export())
  const take = (logbook) => {
    const storage = store()
    const file = { ...doc, records: { ...doc.records, landings: { [site]: 80 }, flight: { logbook } } }
    new Profile({ storage }).import(JSON.stringify(file))
    assert.equal(storage.getItem('rush.landing.' + site), '80')
    return JSON.parse(storage.getItem(key))
  }
  // Wrong shapes that once threw, or were coerced.
  assert.deepEqual(take({ v: 1, marks: { includes: 5 } }).marks, [])
  assert.deepEqual(take({ v: 1, marks: 'Powder, Toe-in' }).marks, [])
  assert.equal(take({ v: 1, totals: { legs: { valueOf: 5, toString: 5 } } }).totals.legs, 0)
  const { totals } = take({
    v: 1,
    totals: { arounds: 1.5, strikes: '4', legs: [3], manual: 1.5, auto: true },
  })
  assert.deepEqual(totals, { manual: 1.5, auto: 0, legs: 0, arounds: 0, strikes: 0, over: 0 })
  const page = { landings: true, strikes: { valueOf: 5 }, firm: '2', last: { filter: 1 }, s: ['2026-12-20'] }
  assert.deepEqual(take({ v: 1, sites: { [site]: page } }).sites[site], {
    landings: 0,
    strikes: 0,
    firm: 0,
    last: [],
    s: null,
  })
  // Whatever goes wrong while the file is read, nothing has been written by then.
  const storage = store({ 'rush.landing.west-glacier': '5' })
  const profile = new Profile({ storage })
  const before = [storage.snapshot(), structuredClone(profile.data)]
  const { clean } = flightRecords.logbook
  flightRecords.logbook.clean = () => {
    throw new TypeError('broken')
  }
  try {
    const flight = { school: ['hover'], logbook: { v: 1 } }
    const file = { ...doc, records: { ...doc.records, landings: { [site]: 80 }, flight } }
    assert.throws(() => profile.import(JSON.stringify(file)), /broken/)
  } finally {
    flightRecords.logbook.clean = clean
  }
  assert.deepEqual([storage.snapshot(), profile.data], before)
})
