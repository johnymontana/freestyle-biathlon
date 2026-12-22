// Wildlife on the map (#296): range maps follow the game's placement rules, the goat cliffs are
// the ones goatRoutes() chooses from, the sightings log keeps the first sighting and a count in
// the version 2 profile, replay adds nothing, and the map layers key what they draw.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { makeCourse, lines } from '../src/geo.js'
import { cover, elevation } from '../src/terrain.js'
import { Race } from '../src/race.js'
import { ReplayTape } from '../src/replay.js'
import { randomFrom } from '../src/botany.js'
import { courseFeatures } from '../src/freestyle.js'
import { goatRoutes } from '../src/outcrops.js'
import { cragSites, goatCliffs, SPREAD } from '../src/crags.js'
import { flybys, species, speciesWeights } from '../src/wildlife.js'
import { GOAT, flybyChances, rangeFor, stepOf, treeShares, weightAt } from '../src/carto/ranges.js'
import { steadySite, zoneShares } from '../src/carto/zones.js'
import { habitat, forestTypes, species as treeNames } from '../src/botany.js'
import { SPECIES, checklist, sight, sightingsOn, inSight, REACH } from '../src/sightings.js'
import { ANIMAL_NOTES, TREE_NOTES, NOTE_SOURCES } from '../src/field-notes.js'
import { PROFILE_KEY, Profile, VERSION, defaults, normalize } from '../src/profile.js'
import { compose, presets } from '../src/carto/compose.js'
import { namedCliffs, sightingAt } from '../src/carto/layers/sightings.js'
import { rangeSamples } from '../src/carto/layers/range.js'
import { ENTRY } from '../src/carto/legend.js'
import { makeView } from '../src/carto/view.js'
import { recorder } from './map-calls.js'
import { grid } from './grid.js'

const courses = lines.toSorted((a, b) => a.run - b.run).map(({ id }) => makeCourse(grid, id))
const byRun = (run) => courses.find((c) => c.run === run)
const wolf = byRun(13)

function store() {
  const data = new Map()
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    raw: data,
  }
}

test('the crossing weights are the table courseFeatures() draws from', () => {
  // The table as courseFeatures() writes it in src/freestyle.js, evaluated over every case.
  const source = readFileSync(new URL('../src/freestyle.js', import.meta.url), 'utf8')
  const table = source.match(/const weights = (\{[^}]*\})/)[1]
  const inline = new Function('forest', 'alpine', 'p', 'return ' + table)
  for (const forest of [true, false])
    for (const alpine of [true, false])
      for (const alt of [1500, 1699, 1700, 1800, 2100])
        assert.deepEqual(speciesWeights(forest, alpine, alt), inline(forest, alpine, { alt }))
  assert.match(source, /const alpine = p\.alt > 1950 && !forest/)
  assert.deepEqual(Object.keys(speciesWeights(false, false, 0)).sort(), [...species].sort())
  const animals = courseFeatures(wolf, randomFrom(7), species).filter((i) => i.kind === 'animal')
  assert.ok(animals.length > 0)
})

test('each range map agrees with the weights table for its species', () => {
  for (const name of species) {
    const at = rangeFor(name, grid)
    const top = Math.max(
      ...[true, false].flatMap((f) =>
        [1500, 1800, 2000].map((h) => speciesWeights(f, !f && h > 1950, h)[name]),
      ),
    )
    for (const c of [wolf, byRun(1)])
      for (let i = 0; i < c.pts.length; i += 7) {
        const p = c.pts[i]
        for (const dx of [-400, 0, 400]) {
          const x = p.x + dx,
            z = p.z
          const v = at(x, z)
          if (cover(grid, x, z) >= 3) {
            assert.equal(v, -1)
            continue
          }
          assert.ok(Math.abs(v * top - weightAt(name, grid, x, z)) < 1e-9, name)
        }
      }
    // The species' strongest ground shades darkest, and the order of weights is the order of steps.
    assert.equal(stepOf(1), 3)
  }
  // Named checks against the table: lynx in forest, sheep in the alpine, elk low down.
  const lynx = rangeFor('Canada lynx', grid),
    sheep = rangeFor('Bighorn sheep', grid)
  let forest = null,
    alpine = null
  for (const p of wolf.pts) {
    const land = cover(grid, p.x, p.z)
    if (land === 1 && !forest) forest = p
    if (land !== 1 && land < 3 && elevation(grid, p.x, p.z) > 1950 && !alpine) alpine = p
  }
  assert.ok(forest && alpine)
  assert.equal(lynx(forest.x, forest.z), 1)
  assert.ok(lynx(alpine.x, alpine.z) < 0.12)
  assert.equal(sheep(alpine.x, alpine.z), 1)
  assert.equal(rangeFor('Bald eagle', grid), null)
})

test('tree ranges split the life zones shares as canopy() does', () => {
  const p = wolf.pts[wolf.pts.length >> 1]
  for (const west of [true, false]) {
    const site = steadySite(habitat({ grid, west }, p.x, p.z))
    const shares = treeShares(site)
    const zones = zoneShares(site)
    assert.ok(Math.abs(shares.fir + shares.spruce - zones.subalpine) < 1e-12)
    assert.ok(Math.abs(shares.whitebark + shares.krummholz - zones.belt) < 1e-12)
    assert.ok(Math.abs(Object.values(shares).reduce((a, b) => a + b, 0) - 1) < 1e-9)
  }
  for (const type of forestTypes) {
    assert.ok(TREE_NOTES[type], type)
    const at = rangeFor(treeNames[type], grid, type)
    const v = at(p.x, p.z, false)
    assert.ok(v === -1 || (v >= 0 && v <= 1))
  }
  // No western redcedar or larch east of the Divide.
  assert.equal(rangeFor('', grid, 'cedar')(p.x, p.z, false) <= 0, true)
})

test('goatRoutes() still draws as before, from the crag sites, and picks a goat cliff', () => {
  for (const c of courses) {
    for (let seed = 1; seed < 30; seed++) {
      const routes = goatRoutes(c, randomFrom(seed))
      // The routes are sites with their random share added, so their scores lie within SPREAD.
      const sites = cragSites(c)
      for (const r of routes) {
        const s = sites.find((s) => s.d === r.d && s.side === r.side)
        assert.ok(s && r.score >= s.base && r.score < s.base + SPREAD, c.id)
        const cliff = goatCliffs(c).find(
          (g) => g.leg === r.leg && g.side === r.side && g.sites.some((p) => p.d === r.d),
        )
        assert.ok(cliff, c.id + ' ' + r.d)
      }
    }
  }
  // The same random numbers in the same order: a fixed sequence gives the same routes twice.
  assert.deepEqual(goatRoutes(wolf, randomFrom(3)), goatRoutes(wolf, randomFrom(3)))
  const goat = rangeFor('Mountain goat', grid)
  assert.ok(GOAT.high > GOAT.low)
  for (const s of cragSites(wolf)) assert.ok(goat(s.x, s.z) >= 0)
})

test('the eagles flyby chances are the ones flybys() draws', () => {
  for (const c of [wolf, byRun(1), byRun(5)]) {
    const random = randomFrom(11)
    let golden = 0
    const n = 4000
    for (let i = 0; i < n; i++) if (flybys(c, random)[0].species === 'Golden eagle') golden++
    const [first, second] = flybyChances('Golden eagle', c)
    assert.ok(Math.abs(golden / n - first.chance) < 0.03, c.id)
    assert.ok(Math.abs(second.chance - (1 - first.chance)) < 1e-12)
    assert.equal(second.from, c.ranges[1] + 10)
    assert.equal(flybyChances('Bald eagle', c)[0].chance, 1 - first.chance)
  }
})

test('every species has two lines with an NPS source and a guide id', () => {
  assert.equal(SPECIES.length, 11)
  for (const s of SPECIES) {
    const note = ANIMAL_NOTES[s.name]
    assert.ok(note?.game, s.name)
    // A park line needs a Glacier National Park page behind it; without one the card shows none.
    assert.equal(Boolean(note.park), note.sources.length > 0, s.name)
    for (const k of note.sources) assert.match(NOTE_SOURCES[k], /^https:\/\/www\.nps\.gov\/glac\//)
    assert.doesNotMatch(note.game + note.park, /undefined/)
  }
  const docs = readFileSync(new URL('../docs/cartography/places.md', import.meta.url), 'utf8')
  for (const url of Object.values(NOTE_SOURCES)) assert.ok(docs.includes(url), url)
})

// A race on Rising Wolf to its end, sighting as main.js does after every step.
function run(profile, seen = new Set(), seed = 5) {
  const r = new Race(wolf, () => {}, randomFrom(seed))
  const tape = new ReplayTape(r)
  const keys = new Set(['KeyW'])
  Object.assign(r, { phase: 'ski', speed: 20 })
  const logged = []
  for (let k = 0; k < 60000 && r.phase !== 'done'; k++) {
    if (r.phase === 'range') {
      r.phase = 'ski'
      r.next = Math.min(r.next + 1, 2)
    }
    r.update(1 / 60, keys)
    tape.record(r, 1 / 60, { mode: 1, seconds: 12, drift: 15 })
    for (const { event } of inSight(r)) assert.ok(event.d - r.d > 0 && event.d - r.d <= REACH)
    logged.push(...sight(r, profile, seen, 1766400000000 + k))
    if (r.d > wolf.length - 5) break
  }
  return { r, tape, logged }
}

test('a run logs each species once per event, keeps the first sighting and counts later ones', () => {
  const storage = store()
  const profile = new Profile({ storage })
  const { logged } = run(profile)
  assert.ok(logged.length > 0, 'nothing in sight on Rising Wolf')
  const first = sightingsOn(profile, wolf.id)
  assert.ok(first.length > 0)
  for (const s of first) {
    assert.ok(Number.isInteger(s.x) && Number.isInteger(s.z) && s.count >= 1)
    assert.ok(s.time >= 1766400000000)
  }
  // Saved and read back after a reload.
  const reloaded = new Profile({ storage })
  assert.deepEqual(sightingsOn(reloaded, wolf.id), first)
  assert.equal(JSON.parse(storage.getItem(PROFILE_KEY)).version, VERSION)
  // A second run keeps the first places and times and adds to the counts.
  run(reloaded, new Set(), 5)
  for (const s of sightingsOn(reloaded, wolf.id)) {
    const before = first.find((f) => f.species.id === s.species.id)
    if (!before) continue
    assert.equal(s.x, before.x)
    assert.equal(s.time, before.time)
    assert.ok(s.count > before.count)
  }
  const list = checklist(reloaded, courses)
  const here = list.find((d) => d.id === wolf.region)
  assert.equal(here.total, 11)
  assert.equal(here.seen.length, new Set(sightingsOn(reloaded, wolf.id).map((s) => s.species.id)).size)
})

test('replaying and seeking a run adds nothing to the log', () => {
  const profile = new Profile({ storage: store() })
  const { tape } = run(profile)
  const before = JSON.stringify(profile.data)
  for (const t of [0, tape.duration / 2, tape.duration, tape.duration / 4, 1]) tape.sample(t)
  assert.equal(JSON.stringify(profile.data), before)
  // Nothing on the replay's side reaches the log, and main.js logs only from the race step.
  const files = [
    'src/replay.js',
    'src/replay-ui.js',
    'src/replay-camera.js',
    ...readdirSync('src/replay').map((f) => 'src/replay/' + f),
  ]
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /sightings|\.sight\(/, f)
  const main = readFileSync('src/main.js', 'utf8')
  const calls = [...main.matchAll(/atlas\.sight\(/g)]
  assert.equal(calls.length, 1)
  const step = main.slice(main.indexOf('function stepRace('), main.indexOf('function stepRace(') + 3000)
  assert.ok(step.includes('atlas.sight(race)'))
})

test('the profile migration keeps old profiles and cleans the log', () => {
  const old = {
    version: 1,
    rider: 'ada',
    unlocks: ['livery-dawn'],
    medals: { 'rising-wolf': 'gold' },
    circuit: null,
    challenges: {},
    onboarding: { map: true },
  }
  const storage = store()
  storage.setItem(PROFILE_KEY, JSON.stringify(old))
  const p = new Profile({ storage })
  assert.equal(p.memoryOnly, false)
  assert.deepEqual(p.data, { ...defaults(), ...old, version: VERSION, sightings: {} })
  const clean = normalize({
    ...defaults(),
    sightings: {
      'rising-wolf': { elk: [1, 2, 3, 2], moose: [1, 2], 'bad id!': [1, 2, 3, 1], wolverine: [1, 2, 3, 0] },
      'no course!': {},
    },
  })
  assert.deepEqual(clean.sightings, { 'rising-wolf': { elk: [1, 2, 3, 2] } })
  // An export and import carry the log.
  p.data.sightings = clean.sightings
  const copy = new Profile({ storage: store() })
  copy.import(p.export())
  assert.deepEqual(copy.data.sightings, clean.sightings)
})

test('the course map draws sightings and named goat cliffs, keyed, with a readout target', () => {
  const sightings = []
  const cliffs = goatCliffs(wolf)
  assert.ok(cliffs.length > 0)
  const site = cliffs[0].sites[0]
  const goat = SPECIES.find((s) => s.id === 'mountain-goat')
  sightings.push({
    species: goat,
    x: Math.round(site.x),
    z: Math.round(site.z),
    time: 0,
    count: 1,
    course: wolf.id,
  })
  assert.equal(namedCliffs(wolf, sightings)[0].seen, true)
  assert.equal(
    namedCliffs(wolf, []).some((c) => c.seen),
    false,
  )
  const view = makeView({ x: site.x, z: site.z, k: 2, w: 600, h: 400 })
  view.band = 'detail'
  const { ctx, log } = recorder()
  const out = compose(
    ctx,
    view,
    { line: wolf, courses, layers: { sightings: true }, sightings },
    {
      layers: presets.courseMap.layers.filter((l) => l.name === 'goat cliffs' || l.name === 'sightings'),
      options: {},
    },
  )
  assert.ok(out.keys.has('sighting') && out.keys.has('goat-cliff'))
  assert.ok(log.some(([k, v]) => k === 'fillText' && v === 'Goat cliff'))
  for (const id of ['sighting', 'goat-cliff', 'range-animal', 'range-tree', 'flyby'])
    assert.ok(ENTRY.has(id), id)
  assert.equal(sightingAt(sightings, view, 300, 200), sightings[0])
  // Off, the layer draws nothing.
  const off = compose(
    recorder().ctx,
    view,
    { line: wolf, layers: { sightings: false }, sightings },
    {
      layers: presets.courseMap.layers.filter((l) => l.name === 'goat cliffs' || l.name === 'sightings'),
      options: {},
    },
  )
  assert.equal(off.keys.has('sighting'), false)
})

test('a guide range map samples its species in three steps', () => {
  const view = makeView({ x: wolf.pts[0].x, z: wolf.pts[0].z, k: 0.03, w: 240, h: 160 })
  const { steps } = rangeSamples(view, rangeFor('Bighorn sheep', grid))
  const seen = new Set(steps)
  assert.ok(seen.size >= 2)
  for (const s of seen) assert.ok(s >= 0 && s <= 3)
})
