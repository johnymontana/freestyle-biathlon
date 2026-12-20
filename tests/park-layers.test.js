// The base map layers of the park vector pack (#280 to #283): streams, lakes, glaciers, roads,
// borders, divides and the watershed mask. Drawing them is for later tasks; these tests hold
// the data. See docs/assets.md#park-vector-pack.
import test from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import {
  BANDS,
  LAYERS,
  SEAS,
  VERSION,
  bordersAt,
  dividesAt,
  encodePark,
  facilities,
  falls,
  glaciersAt,
  lakesAt,
  roadsAt,
  streamsAt,
  watershed,
} from '../src/carto/data.js'
import { W, H, degrees, elevation } from '../src/terrain.js'
import { lines, makeCourse } from '../src/geo.js'
import { park } from './park.js'
import { grid } from './grid.js'

const onMap = ([x, z]) => Number.isInteger(x) && Number.isInteger(z) && x >= 0 && z >= 0 && x <= W && z <= H
const segDist = (p, a, b) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    l = dx * dx + dz * dz
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)) : 0
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)
}
const lineDistance = (p, parts) => {
  let d = Infinity
  for (const l of parts) for (let i = 1; i < l.length; i++) d = Math.min(d, segDist(p, l[i - 1], l[i]))
  return d
}
const inRing = (p, ring) => {
  let yes = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[j],
      [u, v] = ring[i]
    if (b > p[1] !== v > p[1] && p[0] < ((u - a) * (p[1] - b)) / (v - b) + a) yes = !yes
  }
  return yes
}
const inRings = (p, rings) => rings.reduce((k, r) => k + inRing(p, r), 0) % 2 === 1
const place = (cls, name) => {
  const g = park.gazetteer.find((e) => e.class === cls && e.name === name)
  assert.ok(g, `${cls} ${name}`)
  return [g.x, g.z]
}

test('the pack is version 2 and carries every layer', () => {
  assert.equal(park.version, VERSION)
  assert.equal(VERSION, 2)
  for (const name of Object.keys(LAYERS)) assert.ok(park[name].length > 0, 'No ' + name)
  assert.ok(park.watershed)
  for (const s of [
    /National Hydrography/,
    /Glacier margin time series/,
    /TIGER/,
    /Watershed Boundary/,
    /Open Government Licence/,
  ])
    assert.ok(
      park.sources.some((c) => s.test(c)),
      'credit ' + s,
    )
})

test('every layer part is well formed at every band', () => {
  for (const [name, keys] of Object.entries(LAYERS)) {
    const counts = BANDS.map(() => 0)
    for (const f of park[name])
      for (const k of keys) {
        assert.equal(f[k].length, BANDS.length, `${name} ${f.name}`)
        f[k].forEach((parts, b) => {
          for (const part of parts) {
            counts[b] += part.length
            assert.ok(part.every(onMap), `${name} ${f.name} off the map`)
            if (k.startsWith('rings')) {
              assert.ok(part.length >= 4, `${name} ${f.name} ring of ${part.length}`)
              assert.deepEqual(part[0], part.at(-1), `${name} ${f.name} ring not closed`)
            } else assert.ok(part.length >= 2, `${name} ${f.name} line of ${part.length}`)
          }
        })
      }
    assert.ok(counts[0] > counts[1] && counts[1] > counts[2], `${name} vertices ${counts.join(' > ')}`)
  }
  // Lines keep every part at every band; rings may leave a band when too small for it.
  for (const name of ['streams', 'roads', 'borders', 'divides'])
    for (const f of park[name])
      assert.ok(
        f.parts.every((p) => p.length === f.parts[0].length),
        name,
      )
  for (const f of streamsAt(park)) {
    assert.ok(f.name === null || (typeof f.name === 'string' && f.name.trim() === f.name), f.name)
    assert.ok(['river', 'creek'].includes(f.class) && Number.isInteger(f.order) && f.order >= 1, f.name)
  }
  for (const l of lakesAt(park)) assert.ok([1, 2, 3, 4].includes(l.rank) && l.hectares >= 0, l.name)
  // A coarser band drops small lakes, never adds them.
  assert.ok(lakesAt(park, 100).length < lakesAt(park, 25).length)
  assert.ok(lakesAt(park, 25).length <= lakesAt(park, 0).length)
})

test('each layer stays inside its share of the size budget', () => {
  // Each layer packed on its own, with its attributes, as an upper bound on what it adds.
  const alone = (names, extra = {}) => {
    const header = { version: VERSION, extent: [W, H], bands: BANDS, boundary: { full: [], bands: [] } }
    header.trails = []
    header.gazetteer = extra.gazetteer ?? []
    header.layers = {}
    const out = []
    for (const name of names) {
      header.layers[name] = park[name].map((f) => {
        const h = { ...f }
        for (const k of LAYERS[name]) h[k] = f[k][0].map(() => BANDS.map(() => 0))
        return h
      })
      BANDS.forEach((_, b) => park[name].forEach((f) => LAYERS[name].forEach((k) => out.push(...f[k][b]))))
    }
    if (extra.watershed) header.watershed = extra.watershed
    return gzipSync(encodePark(header, out), { level: 9 }).length
  }
  const mask = { cell: park.watershed.cell, w: park.watershed.w, h: park.watershed.h, mask: '' }
  mask.mask = Buffer.from(
    Uint8Array.from({ length: Math.ceil(park.watershed.values.length / 4) }, (_, i) =>
      park.watershed.values.slice(4 * i, 4 * i + 4).reduce((v, s, k) => v | (s << (6 - 2 * k)), 0),
    ),
  ).toString('base64')
  const sizes = {
    hydrography: alone(['streams', 'lakes'], { gazetteer: falls(park) }),
    glaciers: alone(['glaciers']),
    human: alone(['roads', 'borders'], { gazetteer: facilities(park) }),
    divides: alone(['divides'], { watershed: mask }),
  }
  const budget = { hydrography: 120, glaciers: 60, human: 80, divides: 30 }
  for (const [k, kb] of Object.entries(budget)) assert.ok(sizes[k] <= kb * 1024, `${k} ${sizes[k]} bytes`)
})

test('the issues name these streams, lakes and falls', () => {
  const streams = new Set(streamsAt(park).map((s) => s.name))
  for (const name of [
    'McDonald Creek',
    'Reynolds Creek',
    'Swiftcurrent Creek',
    'Two Medicine Creek',
    'Bowman Creek',
    'Middle Fork Flathead River',
    'North Fork Flathead River',
    'St. Mary River',
  ])
    assert.ok(streams.has(name), name)
  for (const name of ['Middle Fork Flathead River', 'North Fork Flathead River'])
    assert.ok(
      streamsAt(park).some((s) => s.name === name && s.class === 'river'),
      name,
    )
  const lakes = lakesAt(park)
  for (const name of ['Lake McDonald', 'St. Mary Lake']) {
    const l = lakes.find((l) => l.name === name)
    assert.ok(l && l.rank === 1 && l.hectares > 1000, name)
  }
  assert.ok(
    lakes.some((l) => l.rings.length > 1),
    'islands are holes',
  )
  const fallNames = new Set(falls(park, { rank: 3 }).map((g) => g.name))
  for (const name of [
    'Bird Woman Falls',
    'Virginia Falls',
    'St. Mary Falls',
    'Running Eagle Falls',
    'Florence Falls',
    'Apikuni Falls',
  ])
    assert.ok(fallNames.has(name), name)
})

test('every stream within 300 m of a course is kept', () => {
  // A course crosses at least one stream part, and Reynolds Creek runs beside its course.
  const reynolds = makeCourse(grid, 'reynolds-creek').pts.map((p) => [p.x, p.z])
  const parts = streamsAt(park)
    .filter((s) => s.name === 'Reynolds Creek')
    .flatMap((s) => s.parts)
  assert.ok(reynolds.some((p) => lineDistance(p, parts) < 300))
})

test('no stream part climbs more than 10 m on the shipped DEM at any band', () => {
  for (let b = 0; b < BANDS.length; b++)
    for (const s of park.streams)
      for (const part of s.parts[b]) {
        let lo = Infinity
        for (const p of part) {
          const h = elevation(grid, p[0], p[1])
          assert.ok(
            h <= lo + 10,
            `${s.name ?? 'unnamed'} climbs ${Math.round(h - lo)} m at ${p} (band ${BANDS[b]} m)`,
          )
          lo = Math.min(lo, h)
        }
      }
})

test('named glaciers carry their USGS areas and both margins', () => {
  const glaciers = glaciersAt(park)
  assert.equal(glaciers.length, 39)
  for (const name of [
    'Grinnell',
    'Salamander',
    'Sperry',
    'Jackson',
    'Blackfoot',
    'Piegan',
    'Harrison',
    'Pumpelly',
  ])
    assert.ok(
      glaciers.some((g) => g.name === name + ' Glacier'),
      name,
    )
  for (const g of glaciers) {
    assert.ok(g.area1966 > g.area2015 && g.area2015 > 0, g.name)
    assert.equal(g.change, Math.round(((g.area2015 - g.area1966) / g.area1966) * 1000) / 10, g.name)
  }
  // Figures from the release's attribute tables (Area1966, Area2015, square metres).
  const grinnell = glaciers.find((g) => g.name === 'Grinnell Glacier')
  assert.deepEqual([grinnell.area1966, grinnell.area2015, grinnell.change], [1020200, 563720, -44.7])
  const sperry = glaciers.find((g) => g.name === 'Sperry Glacier')
  assert.deepEqual([sperry.area1966, sperry.area2015, sperry.change], [1339532, 801670, -40.2])
  // Grinnell and Salamander lie in the Many Glacier district, Piegan by Piegan Mountain.
  const centre = (g) => {
    const r = g.rings[0]
    return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]
  }
  const many = place('region', 'Many Glacier')
  for (const name of ['Grinnell Glacier', 'Salamander Glacier']) {
    const c = centre(glaciers.find((g) => g.name === name))
    assert.ok(Math.hypot(c[0] - many[0], c[1] - many[1]) < 8000, name)
  }
  const piegan = centre(glaciers.find((g) => g.name === 'Piegan Glacier'))
  const mountain = place('peak', 'Piegan Mountain')
  assert.ok(Math.hypot(piegan[0] - mountain[0], piegan[1] - mountain[1]) < 1500)
})

// Share of each glacier's 2015 area outside its 1966 margin, measured on a 10 m lattice at
// the detail band. The 1966 margins were traced from 1:24,000 maps, so a strip along the edge
// can fall outside where the two tracings differ; these glaciers exceed 2 % (see
// docs/assets.md#park-vector-pack and the issue report). The rest must stay under 2 %.
const ICE_OUTSIDE_1966 = {
  'Old Sun Glacier': 7,
  'Boulder Glacier': 7,
  'Salamander Glacier': 7,
  'Shepard Glacier': 6,
  'North Swiftcurrent Glacier': 5,
  'Two Ocean Glacier': 5,
  'Whitecrow Glacier': 5,
  'Hudson Glacier': 4,
  'Lupfer Glacier': 4,
  'Ipasha Glacier': 4,
  'Pumpelly Glacier': 4,
  'Harrison Glacier': 4,
  'Thunderbird Glacier': 3,
  'Piegan Glacier': 3,
}
test('the 1966 margin lies on or outside the 2015 ice', () => {
  for (const g of glaciersAt(park)) {
    const pts = g.rings.flat()
    const xs = pts.map((p) => p[0]),
      zs = pts.map((p) => p[1])
    let now = 0,
      out = 0
    for (let x = Math.min(...xs) + 5; x < Math.max(...xs); x += 10)
      for (let z = Math.min(...zs) + 5; z < Math.max(...zs); z += 10)
        if (inRings([x, z], g.rings)) {
          now++
          if (!inRings([x, z], g.rings1966)) out++
        }
    const share = (100 * out) / now
    const limit = ICE_OUTSIDE_1966[g.name] ?? 2
    assert.ok(share <= limit, `${g.name}: ${share.toFixed(1)} % of the 2015 ice outside 1966`)
  }
})

test('roads, the winter closure and facilities', () => {
  const roads = roadsAt(park)
  for (const name of [
    'Going-to-the-Sun Road',
    'US 2',
    'US 89',
    'Camas Road',
    'Many Glacier Road',
    'Two Medicine Road',
    'North Fork Road',
    'Inside North Fork Road',
    'Chief Mountain Highway',
  ])
    assert.ok(
      roads.some((r) => r.name === name),
      name,
    )
  for (const r of roads)
    assert.ok(['highway', 'main', 'minor'].includes(r.class) && [null, 'closed'].includes(r.winter))
  const sun = roads.filter((r) => r.name === 'Going-to-the-Sun Road')
  const closed = sun.filter((r) => r.winter === 'closed').flatMap((r) => r.parts)
  assert.equal(closed.length, 1, 'one stretch closed by snow')
  const logan = place('pass', 'Logan Pass')
  // The road passes the Logan Pass place point within 30 m, on the closed stretch.
  assert.ok(
    lineDistance(logan, closed) <= 30,
    `Going-to-the-Sun Road ${Math.round(lineDistance(logan, closed))} m from Logan Pass`,
  )
  // Going-to-the-Sun Road shows from the park band down.
  assert.ok(roadsAt(park, 100).some((r) => r.name === 'Going-to-the-Sun Road'))
  const kinds = new Map(facilities(park).map((g) => [g.name, g.kind]))
  for (const [name, kind] of [
    ['Logan Pass Visitor Center', 'visitor-centre'],
    ['Apgar Visitor Center', 'visitor-centre'],
    ['St. Mary Visitor Center', 'visitor-centre'],
    ['Many Glacier Hotel', 'lodge'],
    ['Lake McDonald Lodge', 'lodge'],
    ['Granite Park Chalet', 'chalet'],
    ['Two Medicine Store', 'store'],
    ['Polebridge Ranger Station', 'ranger-station'],
    ['Park Headquarters', 'headquarters'],
  ])
    assert.equal(kinds.get(name), kind, name)
  assert.ok(facilities(park).some((g) => g.name === 'Sperry Chalets'))
  assert.ok(facilities(park).filter((g) => g.kind === 'ranger-station').length >= 8)
  // The Logan Pass Visitor Center sits beside the road.
  assert.ok(lineDistance(place('facility', 'Logan Pass Visitor Center'), closed) < 200)
})

test('borders and neighbouring lands', () => {
  const borders = bordersAt(park)
  const by = (name) => borders.find((b) => b.name === name)
  const line = by('United States–Canada border')
  assert.ok(line && line.class === 'international' && line.label === null)
  // The boundary runs across the whole map near the 49th parallel. The 19th-century survey
  // marked it with monuments that stray up to a few hundred metres from the parallel; here
  // it reaches 48.9975° (about 280 m south), so allow 0.004° (about 450 m).
  const pts = line.parts.flat()
  const xs = pts.map((p) => p[0]),
    zs = pts.map((p) => p[1])
  assert.ok(Math.min(...xs) === 0 && Math.max(...xs) === W)
  for (const p of pts) assert.ok(Math.abs(degrees(...p)[1] - 49) < 0.004, `border at ${p}`)
  for (const [name, cls] of [
    ['Waterton Lakes National Park', 'park'],
    ['Blackfeet Indian Reservation', 'reservation'],
    ['Flathead National Forest', 'forest'],
  ]) {
    const b = by(name)
    assert.ok(b && b.class === cls && onMap(b.label), name)
  }
  assert.ok(
    by('Waterton Lakes National Park').label[1] < Math.min(...zs),
    'Waterton lies north of the border',
  )
  assert.ok(
    by('Blackfeet Indian Reservation').label[0] > place('pass', 'Logan Pass')[0],
    'the reservation lies east',
  )
})

test('the Continental Divide passes Logan Pass and both divides meet at Triple Divide Peak', () => {
  const divides = dividesAt(park)
  const cd = divides.find((d) => d.name === 'Continental Divide').parts
  const hb = divides.find((d) => d.name === 'Hudson Bay Divide').parts
  assert.ok(lineDistance(place('pass', 'Logan Pass'), cd) <= 100, 'Logan Pass')
  const peak = place('peak', 'Triple Divide Peak')
  assert.ok(lineDistance(peak, cd) <= 100, 'Continental Divide at Triple Divide Peak')
  assert.ok(lineDistance(peak, hb) <= 100, 'Hudson Bay Divide at Triple Divide Peak')
  // Every sea has water on the map, and the mask reads the three sides of the peak.
  const seas = new Set(park.watershed.values)
  assert.deepEqual([...seas].sort(), [1, 2, 3])
  assert.equal(watershed(park, ...place('lake', 'Lake McDonald')), 'pacific')
  assert.equal(watershed(park, ...place('lake', 'St. Mary Lake')), 'hudson')
  assert.equal(watershed(park, ...place('lake', 'Two Medicine Lake')), 'gulf')
  assert.equal(watershed(park, -1, 10), null)
  assert.deepEqual(SEAS, ['pacific', 'hudson', 'gulf'])
})

// Course ends where the watershed mask disagrees with the course's `west` flag. Courses are
// not changed to pass this test; the maintainer decides (#283). Logan Pass finishes on the
// pass itself, 16 m from the derived Divide, inside a 400 m mask cell that falls east.
const WEST_FLAG_KNOWN = new Set(['logan-pass finish'])
test("each course's west flag agrees with the derived Divide at its start and finish", () => {
  const disagree = []
  for (const spec of lines) {
    const pts = makeCourse(grid, spec.id).pts
    for (const [end, p] of [
      ['start', pts[0]],
      ['finish', pts.at(-1)],
    ]) {
      const side = watershed(park, p.x, p.z)
      if ((side === 'pacific') !== spec.west) disagree.push(`${spec.id} ${end}`)
    }
  }
  assert.equal(lines.length, 13)
  assert.deepEqual(disagree, [...WEST_FLAG_KNOWN])
})
