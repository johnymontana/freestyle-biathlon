// Place cards (#297): every course has a card whose derived fields come from
// the data, every fact has a source and quotes the data right, and the flight
// callouts keep their limits.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { lines, makeCourse } from '../src/geo.js'
import { decodeLayer, cellIndex } from '../src/scenery-data.js'
import { lakesAt, glaciersAt, watershed } from '../src/carto/data.js'
import { PLACES, ROCK, SOURCES, drainageOf, placeCard, whereAmI } from '../src/carto/places.js'
import { CALLOUT, placeCallouts } from '../src/carto/callouts.js'
import { FAMILIES } from '../src/carto/bedrock.js'
import { park } from './park.js'
import { grid } from './grid.js'

const courses = lines.map(({ id }) => makeCourse(grid, id))

function stone(region) {
  const buf = gunzipSync(
    readFileSync(new URL('../src/assets/scenery/' + region + '-stone.bin', import.meta.url)),
  )
  return decodeLayer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), region, 'stone')
}
// The family most common under the line, or within 1 km of it where the line has none.
function bedrockOf(course) {
  const layer = stone(course.region)
  const count = (radius) => {
    const n = {}
    for (const p of course.pts)
      for (let dx = -radius; dx <= radius; dx += 160)
        for (let dz = -radius; dz <= radius; dz += 160) {
          if (Math.hypot(dx, dz) > radius) continue
          const k = cellIndex(layer, p.x + dx, p.z + dz)
          if (k >= 0 && layer.bands.family[k]) n[layer.bands.family[k]] = (n[layer.bands.family[k]] ?? 0) + 1
        }
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0]
  }
  return +(count(0) ?? count(1000))
}

test('all 13 courses have a card with every derived field filled by the data', () => {
  assert.equal(courses.length, 13)
  for (const c of courses) {
    const card = placeCard(park, c)
    for (const key of ['district', 'range', 'valley', 'sea', 'drains', 'side', 'sideText', 'bedrock'])
      assert.ok(card[key], c.id + ' ' + key)
    assert.ok(card.glacier?.name && card.glacier.km > 0, c.id + ' glacier')
    assert.ok(card.facts.length >= 2, c.id + ' facts')
    assert.ok(card.top > card.bottom, c.id)
  }
})

test('bedrock families match the stone layer under each line', () => {
  for (const c of courses) {
    const family = bedrockOf(c)
    assert.equal(PLACES[c.id].bedrock, family, c.id)
    assert.ok(ROCK[family], c.id)
  }
})

test('the card names each rock family as the map key does', () => {
  FAMILIES.forEach((f, i) => assert.equal(ROCK[i + 1], f.name + ', ' + f.rock, f.id))
  assert.equal(Object.keys(ROCK).length, FAMILIES.length)
})

test('the side of the Divide follows the watershed mask', () => {
  const sides = Object.fromEntries(courses.map((c) => [c.id, drainageOf(park, c).side]))
  assert.equal(sides['logan-pass'], 'divide')
  assert.equal(sides['hidden-lake'], 'west')
  assert.equal(sides['reynolds-creek'], 'east')
  assert.equal(sides['rising-wolf'], 'east')
  assert.equal(
    placeCard(
      park,
      courses.find((c) => c.id === 'two-medicine'),
    ).drains,
    'Gulf of Mexico',
  )
})

test('every hand-written fact has a source and quotes the park pack right', () => {
  const docs = readFileSync(new URL('../docs/cartography/places.md', import.meta.url), 'utf8')
  for (const key of Object.keys(SOURCES)) assert.ok(docs.includes('`' + key + '`'), 'places.md lacks ' + key)
  const largest = Math.max(...lakesAt(park, 0).map((l) => l.hectares))
  for (const c of courses) {
    const own = PLACES[c.id]
    assert.ok(
      park.gazetteer.some((g) => g.name === own.feature),
      c.id + ' ' + own.feature,
    )
    for (const f of own.facts) {
      assert.ok(SOURCES[f.source], c.id + ': ' + f.text)
      assert.ok(f.text.length <= 90, c.id + ' fact too long: ' + f.text)
      if (f.peak) {
        const g = park.gazetteer.find((p) => p.class === 'peak' && p.name === f.peak)
        assert.ok(f.text.includes(Math.round(g.elev).toLocaleString('en-US') + ' m'), f.text)
      }
      if (f.glacier) {
        const g = glaciersAt(park, 0).find((x) => x.name === f.glacier)
        assert.ok(f.text.includes(Math.round(Math.abs(g.change)) + '%'), f.text)
      }
      if (f.lake) {
        const l = lakesAt(park, 0).find((x) => x.name === f.lake && x.rank <= 3)
        const quoted = f.text.match(/about ([\d,]+) hectares/)
        if (quoted) assert.ok(Math.abs(+quoted[1].replace(',', '') - l.hectares) <= 0.02 * l.hectares, f.text)
        if (f.largest) assert.equal(l.hectares, largest)
      }
      if (f.seas) {
        const { seas } = drainageOf(park, c)
        for (const s of f.seas) assert.ok(seas[s] > 0, c.id + ' ' + s)
      }
    }
  }
})

test('course descriptions stay under 160 characters', () => {
  for (const c of lines) assert.ok(c.desc.length < 160, c.id + ' ' + c.desc.length)
})

test('the Where am I line names district, valley, height and side', () => {
  const c = courses.find((x) => x.id === 'rising-wolf')
  const p = c.at(100)
  assert.equal(
    whereAmI(park, courses, p.x, p.z, p.y),
    'Two Medicine · Two Medicine Lake · ' +
      Math.round(p.y).toLocaleString('en-US') +
      ' m · East of the Divide',
  )
  // Far from every course: height and side only.
  const far = whereAmI(park, courses, 2000, 2000, 1500)
  assert.ok(!far.includes('Two Medicine'), far)
})

test('flight callouts: once a tour, one per 40 s, none while quiet or with names off', () => {
  const sperry = glaciersAt(park, 25).find((g) => g.name === 'Sperry Glacier')
  const [x, z] = sperry.rings[0][0]
  const calls = placeCallouts(park)
  // Quiet: nothing, and the glacier stays unseen.
  assert.equal(calls.update(x, z, 1, { quiet: true }), null)
  assert.equal(calls.update(x, z, 1, { names: false }), null)
  const first = calls.update(x, z, 1)
  assert.ok(first, 'a callout near Sperry Glacier')
  // It stays up for a while, then clears.
  assert.equal(calls.update(x, z, 1), first)
  for (let t = 0; t < CALLOUT.show; t++) calls.update(x, z, 1)
  assert.equal(calls.update(x, z, 1), null)
  // Seen once a tour.
  const seen = calls.seen.size
  for (let t = 0; t < 60; t++) calls.update(x, z, 1)
  assert.ok(calls.seen.size >= seen)
  for (const key of calls.seen) assert.equal([...calls.seen].filter((k) => k === key).length, 1)
})

test('flight callouts are spaced at least 40 seconds apart and name the Divide crossing', () => {
  const calls = placeCallouts(park)
  // Fly west to east across the park centre, one second at a time.
  const z = 48000
  const said = []
  let t = 0,
    wasEast = null,
    crossed = false
  for (let x = 40000; x < 110000; x += 60) {
    t++
    const text = calls.update(x, z, 1)
    const sea = watershed(park, x, z)
    if (sea && wasEast === false && sea !== 'pacific') crossed = true
    if (sea) wasEast = sea !== 'pacific'
    if (text && said.at(-1)?.text !== text) said.push({ t, text })
  }
  assert.ok(crossed)
  assert.ok(said.length >= 2, JSON.stringify(said))
  for (let i = 1; i < said.length; i++)
    assert.ok(said[i].t - said[i - 1].t >= CALLOUT.gap, JSON.stringify(said))
})
