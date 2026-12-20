import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import {
  BANDS,
  CLASSES,
  atlasView,
  boundaryAt,
  decodePark,
  encodePark,
  namesAt,
  trailsAt,
} from '../src/carto/data.js'
import { W, H, project, cover } from '../src/terrain.js'
import { park, parkBytes } from './park.js'
import { grid } from './grid.js'

const inside = ([x, z]) => x >= 0 && z >= 0 && x <= W && z <= H

test('the park pack replaces trails.json and stays under 350 KB', () => {
  assert.ok(parkBytes.length < 350 * 1024, parkBytes.length + ' bytes')
  assert.equal(existsSync(new URL('../src/assets/geo/trails.json', import.meta.url)), false)
  assert.deepEqual(park.extent, [W, H])
  assert.deepEqual(park.bands, BANDS)
  assert.ok(
    park.sources.some((s) => /GNIS/.test(s)) && park.sources.some((s) => /National Park Service/.test(s)),
  )
})

test('every gazetteer class is present and well formed', () => {
  for (const cls of CLASSES) assert.ok(namesAt(park, { classes: [cls] }).length > 0, 'No ' + cls)
  const keys = new Set(['name', 'class', 'rank', 'x', 'z', 'elev', 'extent', 'kind'])
  for (const g of park.gazetteer) {
    for (const k of Object.keys(g)) assert.ok(keys.has(k), `${g.name}: unexpected ${k}`)
    assert.ok(typeof g.name === 'string' && g.name.trim() === g.name && g.name.length > 1, g.name)
    assert.ok(CLASSES.includes(g.class), g.class)
    assert.ok([1, 2, 3, 4].includes(g.rank), `${g.name} rank ${g.rank}`)
    assert.ok(
      Number.isInteger(g.x) && Number.isInteger(g.z) && inside([g.x, g.z]),
      `${g.name} at ${g.x},${g.z}`,
    )
    if ('elev' in g) assert.ok(g.class === 'peak' && g.elev > 900 && g.elev < 3300, `${g.name} ${g.elev} m`)
    if ('kind' in g) assert.ok(g.class === 'facility' && /^[a-z-]+$/.test(g.kind), `${g.name} ${g.kind}`)
    if ('extent' in g) {
      assert.ok(['range', 'valley', 'stream'].includes(g.class), g.name)
      assert.ok(g.extent.length >= 2 && g.extent.every((p) => Number.isInteger(p[0]) && inside(p)), g.name)
    }
  }
  // Ranks only refine order: sorted by class, then rank.
  const order = park.gazetteer.map((g) => CLASSES.indexOf(g.class) * 10 + g.rank)
  assert.deepEqual(
    order,
    order.toSorted((a, b) => a - b),
  )
  // The two great ranges carry a line for lettering along their length.
  for (const name of ['Lewis Range', 'Livingston Range'])
    assert.ok(park.gazetteer.find((g) => g.name === name).extent.length >= 3, name)
})

test('hand-ranked names show at the park scale and lie inside the map', () => {
  const first = namesAt(park, { rank: 1 })
  for (const g of first) assert.ok(inside([g.x, g.z]), g.name)
  const has = (cls, name) => first.some((g) => g.class === cls && g.name === name)
  for (const name of ['Lewis Range', 'Livingston Range']) assert.ok(has('range', name), name)
  for (const name of ['Lake McDonald', 'St. Mary Lake']) assert.ok(has('lake', name), name)
  for (const name of ['Logan Pass', 'Marias Pass']) assert.ok(has('pass', name), name)
  for (const name of ['Mount Cleveland', 'Triple Divide Peak', 'Going-to-the-Sun Mountain'])
    assert.ok(has('peak', name), name)
  for (const name of ['Logan Pass', 'Many Glacier', 'Two Medicine', 'North Fork', 'Lake McDonald'])
    assert.ok(has('region', name), name)
  assert.ok(first.length <= 20, 'Rank 1 is for the park overview: ' + first.length)
})

test('known source name errors are corrected', () => {
  const names = new Set([...park.gazetteer.map((g) => g.name), ...park.trails.map((t) => t.name)])
  for (const wrong of ['Mount Merrit', 'Sperry Galcier', 'Medecine Owl Peak', 'Going to the Sun Mountain'])
    assert.ok(!names.has(wrong), wrong)
  for (const name of [...names]) assert.doesNotMatch(name ?? '', /\s\d+$/, 'numbered suffix: ' + name)
  assert.ok(park.gazetteer.some((g) => g.class === 'peak' && g.name === 'Mount Merritt' && g.elev > 3000))
  assert.ok(park.gazetteer.some((g) => g.class === 'glacier' && g.name === 'Sperry Glacier'))
  assert.ok(park.trails.some((t) => t.name === 'Sperry Glacier'))
  assert.ok(park.gazetteer.some((g) => g.class === 'lake' && g.name === 'Dutch Lakes'))
})

test('peak heights come from the NPS layer in metres', () => {
  const cleveland = park.gazetteer.find((g) => g.name === 'Mount Cleveland')
  assert.equal(Math.round(cleveland.elev / 0.3048), 10466)
  const view = atlasView(park)
  assert.equal(view.peaks.length, 185)
  assert.equal(view.peaks[0].name, 'Mount Cleveland')
  assert.equal(view.peaks[0].feet, 10466)
})

test('rank 1 to 3 lake labels sit on water', () => {
  for (const g of namesAt(park, { classes: ['lake'], rank: 3 }))
    assert.equal(cover(grid, g.x, g.z), 3, `${g.name} at ${g.x},${g.z}`)
})

test('trail ids are stable and every band keeps every part', () => {
  const ids = new Set(park.trails.map((t) => t.id))
  assert.equal(park.trails.length, 430)
  for (const id of [427, 428, 93, 23, 410, 361]) assert.ok(ids.has(id), 'trail ' + id)
  assert.equal(park.trails.find((t) => t.id === 93).name, 'Highline')
  const counts = BANDS.map((t) => trailsAt(park, t).reduce((s, t) => s + t.lines.flat().length, 0))
  assert.ok(counts[0] > counts[1] && counts[1] > counts[2], counts.join(' > '))
  assert.ok(counts[2] < 3000, 'park band vertices ' + counts[2])
  for (const t of park.trails)
    for (const band of t.bands) {
      assert.equal(band.length, t.bands[0].length)
      for (const line of band) assert.ok(line.length >= 2 && line.every(inside))
    }
  const rim = boundaryAt(park)
  assert.ok(rim[0].length > 4000 && boundaryAt(park, 100)[0].length < rim[0].length / 4)
})

test('quantisation round trip stays within 1 m', () => {
  const lines = [
    [
      [-113.71849, 48.6954],
      [-113.74156, 48.68728],
      [-114.1714, 48.9439],
    ].map(([lon, lat]) => project(lon, lat)),
    [
      [0.4, 0.6],
      [W - 0.5, H - 0.49],
      [17.5, 112.25],
    ],
  ]
  const header = {
    version: 1,
    extent: [W, H],
    bands: [5],
    boundary: { full: [3, 3], bands: [[]] },
    trails: [],
    gazetteer: [],
  }
  const back = decodePark(encodePark(header, lines))
  back.boundary.full.forEach((line, i) =>
    line.forEach((p, j) => assert.ok(Math.hypot(p[0] - lines[i][j][0], p[1] - lines[i][j][1]) <= 1)),
  )
  // The shipped bands differ from the full-resolution boundary by at most their tolerance plus 1 m.
  const full = boundaryAt(park)[0]
  const coarse = boundaryAt(park, 25)[0]
  const near = (p, line) => {
    let d = Infinity
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]]
      const dx = b[0] - a[0],
        dz = b[1] - a[1],
        l = dx * dx + dz * dz
      const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)) : 0
      d = Math.min(d, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz))
    }
    return d
  }
  for (let i = 0; i < full.length; i += 37) assert.ok(near(full[i], coarse) <= 26, `boundary vertex ${i}`)
  assert.throws(() => decodePark(new Uint8Array(12)), /Invalid park pack/)
})
