import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { personalBest } from '../src/course-identity.js'
import { dropFor, siteById } from '../src/flight-sites.js'
import { lines } from '../src/geo.js'
import { PROFILE_KEY, Profile, defaults, migrate } from '../src/profile.js'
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

// Today's keys, written by today's code: a best on two courses (one under the old run-number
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

test('a first load copies best times, landings and tour state from the old keys and keeps them', () => {
  const { storage, tour, landing } = today()
  const before = storage.snapshot()
  const profile = new Profile({ storage })
  assert.equal(profile.memoryOnly, false)
  assert.equal(profile.data.bests['logan-pass'], 9350)
  assert.equal(profile.data.bests['rising-wolf'], 4100)
  assert.equal(profile.data.landings[dropFor('logan-pass').id], landing)
  assert.deepEqual(profile.data.tour, JSON.parse(before['rush.tour']))
  assert.deepEqual(JSON.parse(storage.getItem(PROFILE_KEY)), profile.data)
  const after = storage.snapshot()
  delete after[PROFILE_KEY]
  assert.deepEqual(after, before, 'old keys stay in place for older builds')

  // The game reads its records through the profile and sees the same state.
  const resumed = new Tour(profile.storage)
  assert.equal(resumed.checkpoint, tour.checkpoint)
  assert.deepEqual([...resumed.completed], [...tour.completed])
  assert.equal(resumed.objective, tour.objective)
  assert.equal(resumed.best(dropFor('logan-pass').id), landing)
  assert.equal(personalBest(logan, 0, profile.storage), 9350)
  assert.equal(personalBest(wolf, 0, profile.storage), 4100)

  // A new best lands in the profile and in the old key.
  personalBest(wolf, 5000, profile.storage)
  assert.equal(storage.getItem('rush.best.rising-wolf'), '5000')
  assert.equal(JSON.parse(storage.getItem(PROFILE_KEY)).bests['rising-wolf'], 5000)
  // A later profile load does not migrate again, but still sees a best and a tour an older
  // build wrote.
  storage.setItem('rush.best.logan-pass', '9900')
  const older = new Tour(storage)
  older.start()
  const again = new Profile({ storage })
  assert.equal(again.data.bests['logan-pass'], 9350)
  assert.equal(personalBest(logan, 0, again.storage), 9900)
  const back = new Tour(again.storage)
  assert.equal(back.checkpoint.id, 'west-glacier')
  assert.equal(back.completed.size, 0)
})

test('a corrupted or newer profile starts with defaults, warns once and leaves every key untouched', () => {
  for (const bad of ['{"version":1,', '[]', JSON.stringify({ ...defaults(), version: 2 })]) {
    const { storage } = today()
    storage.setItem(PROFILE_KEY, bad)
    const before = storage.snapshot()
    const warnings = []
    const profile = new Profile({ storage, onWarning: (m) => warnings.push(m) })
    assert.deepEqual(profile.data, defaults())
    assert.equal(profile.memoryOnly, true)
    assert.equal(warnings.length, 1)
    assert.deepEqual(storage.snapshot(), before)
    // The profile stays in memory, but the old keys still save the tour, so the tour does not
    // claim its progress is lost.
    const tour = new Tour(profile.storage)
    tour.start()
    assert.equal(tour.sessionOnly, false)
    assert.equal(JSON.parse(storage.getItem('rush.tour')).site, 'west-glacier')
    assert.equal(storage.getItem(PROFILE_KEY), bad)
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
  personalBest(logan, 800, profile.storage)
  personalBest(logan, 900, profile.storage)
  assert.equal(profile.data.bests['logan-pass'], 900)
  assert.equal(personalBest(logan, 0, profile.storage), 900)
  assert.equal(warnings.length, 1)

  const blocked = {
    getItem() {
      throw new DOMException('denied', 'SecurityError')
    },
    setItem() {
      throw new DOMException('denied', 'SecurityError')
    },
  }
  const quiet = new Profile({ storage: blocked })
  assert.equal(quiet.memoryOnly, true)
  assert.ok(quiet.warning)
  const tour = new Tour(quiet.storage)
  tour.start()
  assert.equal(tour.sessionOnly, true)
  assert.equal(new Tour(quiet.storage).saved, true, 'the tour still resumes within the session')
})

test('export, clear and import return an identical profile', () => {
  const { storage } = today()
  const profile = new Profile({ storage })
  profile.data.rider = 'kestrel'
  profile.data.unlocks = ['livery-dawn']
  profile.data.medals['logan-pass'] = 'gold'
  profile.data.onboarding.firstRun = true
  profile.save()
  const original = structuredClone(profile.data)
  const file = profile.export()
  profile.clear()
  assert.deepEqual(profile.data, defaults())
  assert.equal(storage.getItem(PROFILE_KEY), null)
  assert.equal(storage.getItem('rush.best.logan-pass'), '9350', 'clear keeps the old keys')
  assert.equal(profile.import(file), undefined)
  assert.deepEqual(profile.data, original)
  assert.deepEqual(new Profile({ storage }).data, original)
  assert.equal(profile.export(), file)
  // The career export from #73 rides in the same file.
  assert.deepEqual(profile.import(profile.export({ riders: 3 })), { riders: 3 })
  assert.deepEqual(profile.data, original)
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

test('import carries bests up to the old keys and never lowers them', () => {
  const storage = store({ 'rush.best.logan-pass': '700', 'rush.best.rising-wolf': '9000' })
  const profile = new Profile({ storage: store() })
  profile.data.bests = { 'logan-pass': 800, 'rising-wolf': 100 }
  const target = new Profile({ storage })
  target.import(profile.export())
  assert.equal(storage.getItem('rush.best.logan-pass'), '800')
  assert.equal(storage.getItem('rush.best.rising-wolf'), '9000')
  assert.equal(personalBest(wolf, 0, target.storage), 9000)
})

test('migration ignores bad values and the web and offline builds share one format', () => {
  const storage = store({
    'rush.best.logan-pass': '-5',
    'rush.landing.west-glacier': '101',
    [`rush.landing.${siteById('hidden-lake-overlook').id}`]: '88',
    'rush.tour': '{broken',
  })
  const p = migrate(storage)
  assert.deepEqual(p.bests, {})
  assert.deepEqual(p.landings, { 'hidden-lake-overlook': 88 })
  assert.equal(p.tour, null)
  // No build flag or bundler branch can give the two builds different records.
  const source = readFileSync(new URL('../src/profile.js', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /__RELATE__|import\.meta|__[A-Z]+__/)
})
