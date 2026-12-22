// Place cards (#297): where a course lies in the park, for the loading and
// results screens and the pause menu's "Where am I" line.
//
// Derived from the data: the district (districts.js), the sea the line drains
// to and its side of the Continental Divide (the park pack's watershed mask,
// #283), the nearest named glacier (USGS margins, #281) and the bedrock family
// (the scenery `stone` layer from the NPS geologic map, checked against
// src/assets/scenery/<region>-stone.bin by tests/places.test.js). Hand-written:
// the range, the valley and two short facts, each with a source listed in
// SOURCES and in docs/cartography/places.md. No live claims, and no name
// origins until #284 is decided.
import { glaciersAt, watershed, SEAS } from './data.js'
import { districtOf } from './districts.js'
import { height as heightLabel } from './units.js'

// Where each fact comes from. Keys are the `source` of a fact.
export const SOURCES = Object.freeze({
  gtsr: 'NPS, Going-to-the-Sun Road General Info (nps.gov/glac/planyourvisit/gtsrinfo.htm)',
  geology: 'NPS, Geologic Formations (nps.gov/glac/learn/nature/geologicformations.htm)',
  lakesNps: 'NPS, Lakes and Ponds (nps.gov/glac/learn/nature/lakesandponds.htm)',
  peaks: 'NPS Glacier National Park GIS, peaks and heights (GlacierPeaks), in the park pack',
  lakes: 'NPS Glacier National Park GIS, lake polygons (GlacierLakes), in the park pack',
  glaciers: 'USGS, Fagre and others 2017, glacier margins 1966 to 2015 (doi.org/10.5066/F7P26WB1)',
  watershed: 'USGS Watershed Boundary Dataset and NHD, the park pack watershed mask',
})

// Bedrock families of the `stone` layer (scripts/scenery-winter.mjs, from the
// NPS Geologic Resources Inventory map of the park). Spelled as the map's
// Bedrock key (FAMILIES in bedrock.js: name, rock), which tests/places.test.js
// checks; written out here so the card does not load the bedrock layer.
export const ROCK = Object.freeze({
  1: 'Grinnell Formation, red argillite',
  2: 'Appekunny and Empire formations, green argillite',
  3: 'Helena, Altyn and related formations, pale limestone and dolomite',
  4: 'Diorite and dark mixed beds, dark rock',
})

const SEA_TEXT = { pacific: 'Pacific', hudson: 'Hudson Bay', gulf: 'Gulf of Mexico' }

// Hand-written per course id. `feature` is the GNIS name the valley line rests
// on; `bedrock` is the family most common under the line (tested against the
// stone layer). Each fact has a source and, where it quotes the park pack, the
// feature whose figure it quotes, so the test can check the number.
const place = (range, valley, feature, bedrock, facts) =>
  Object.freeze({ range, valley, feature, bedrock, facts: Object.freeze(facts.map(Object.freeze)) })
export const PLACES = Object.freeze({
  'logan-pass': place('Lewis Range', 'Hanging Gardens', 'Hanging Gardens', 3, [
    { text: 'Logan Pass, 2,026 m, is the highest point on Going-to-the-Sun Road.', source: 'gtsr' },
    {
      text: 'Snow on this line melts toward two seas: the Pacific and Hudson Bay.',
      source: 'watershed',
      seas: ['pacific', 'hudson'],
    },
  ]),
  'hidden-lake': place('Lewis Range', 'Hidden Lake basin', 'Hidden Lake', 3, [
    {
      text: 'Hidden Lake covers about 110 hectares and drains to the Pacific.',
      source: 'lakes',
      lake: 'Hidden Lake',
      seas: ['pacific'],
    },
    {
      text: 'Clements Mountain rises to 2,670 m above the start.',
      source: 'peaks',
      peak: 'Clements Mountain',
    },
  ]),
  'reynolds-creek': place('Lewis Range', 'Reynolds Creek', 'Reynolds Creek', 3, [
    { text: 'Meltwater from this slope runs east to Hudson Bay.', source: 'watershed', seas: ['hudson'] },
    {
      text: 'Piegan Glacier lost 13% of its area between 1966 and 2015.',
      source: 'glaciers',
      glacier: 'Piegan Glacier',
    },
  ]),
  'many-glacier': place('Lewis Range', 'Swiftcurrent Lake', 'Swiftcurrent Lake', 2, [
    {
      text: 'Grinnell Point, 2,317 m, rises over Swiftcurrent Lake.',
      source: 'peaks',
      peak: 'Grinnell Point',
    },
    {
      text: 'Swiftcurrent Glacier lost 23% of its area between 1966 and 2015.',
      source: 'glaciers',
      glacier: 'Swiftcurrent Glacier',
    },
  ]),
  'two-medicine': place('Lewis Range', 'Two Medicine Lake', 'Two Medicine Lake', 1, [
    { text: 'Two Medicine Lake drains to the Gulf of Mexico.', source: 'watershed', seas: ['gulf'] },
    {
      text: 'Sinopah Mountain, 2,521 m, rises over Two Medicine Lake.',
      source: 'peaks',
      peak: 'Sinopah Mountain',
    },
  ]),
  'bowman-lake': place('Livingston Range', 'Bowman Lake', 'Bowman Lake', 4, [
    { text: 'Bowman Lake covers about 700 hectares.', source: 'lakes', lake: 'Bowman Lake' },
    { text: 'The Livingston Range runs west of the more easterly Lewis Range.', source: 'geology' },
  ]),
  'lake-mcdonald': place('Lewis Range', 'Lake McDonald', 'Lake McDonald', 4, [
    {
      text: 'Lake McDonald is the largest lake in the park.',
      source: 'lakesNps',
      lake: 'Lake McDonald',
      largest: true,
    },
    {
      text: 'Sperry Glacier lost 40% of its area between 1966 and 2015.',
      source: 'glaciers',
      glacier: 'Sperry Glacier',
    },
  ]),
  'piegan-shoulder': place('Lewis Range', 'Siyeh Creek', 'Siyeh Creek', 3, [
    { text: 'Piegan Mountain rises to 2,810 m.', source: 'peaks', peak: 'Piegan Mountain' },
    {
      text: 'Piegan Glacier, the nearest ice, lost 13% of its area from 1966 to 2015.',
      source: 'glaciers',
      glacier: 'Piegan Glacier',
    },
  ]),
  'numa-woods': place('Livingston Range', 'Akokala Lake', 'Akokala Lake', 1, [
    { text: 'Numa Peak rises to 2,655 m.', source: 'peaks', peak: 'Numa Peak' },
    {
      text: 'Baby Glacier lost 36% of its area between 1966 and 2015.',
      source: 'glaciers',
      glacier: 'Baby Glacier',
    },
  ]),
  'josephine-bowl': place('Lewis Range', 'Lake Josephine', 'Lake Josephine', 2, [
    { text: 'Lake Josephine covers about 53 hectares.', source: 'lakes', lake: 'Lake Josephine' },
    {
      text: 'Grinnell Glacier lost 45% of its area between 1966 and 2015.',
      source: 'glaciers',
      glacier: 'Grinnell Glacier',
    },
  ]),
  'garden-wall': place('Lewis Range', 'Logan Creek', 'Logan Creek', 3, [
    { text: 'Bishops Cap rises to 2,782 m.', source: 'peaks', peak: 'Bishops Cap' },
    {
      text: 'The park’s layered rock formed in an inland sea about 1.5 billion years ago.',
      source: 'geology',
    },
  ]),
  'mount-brown': place('Lewis Range', 'Snyder Creek', 'Snyder Creek', 4, [
    { text: 'Mount Brown rises to 2,611 m.', source: 'peaks', peak: 'Mount Brown' },
    { text: 'The park’s rock slid some 80 km east along a fault to where it lies.', source: 'geology' },
  ]),
  'rising-wolf': place('Lewis Range', 'Two Medicine Lake', 'Two Medicine Lake', 2, [
    { text: 'Rising Wolf Mountain rises to 2,900 m.', source: 'peaks', peak: 'Rising Wolf Mountain' },
    { text: 'Snow on this face melts toward the Gulf of Mexico.', source: 'watershed', seas: ['gulf'] },
  ]),
  'iceberg-lake': place('Lewis Range', 'Iceberg Lake', 'Iceberg Lake', 3, [
    {
      text: 'Iceberg Lake covers about 44 hectares and drains to Hudson Bay.',
      source: 'lakes',
      lake: 'Iceberg Lake',
      seas: ['hudson'],
    },
    { text: 'Mount Wilbur, 2,841 m, rises over Iceberg Lake.', source: 'peaks', peak: 'Mount Wilbur' },
  ]),
})

// Shortest distance in metres from (x, z) to a ring's edges.
export function ringDistance(ring, x, z) {
  let best = Infinity
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j],
      [bx, bz] = ring[i]
    const dx = bx - ax,
      dz = bz - az
    const t = dx || dz ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))) : 0
    best = Math.min(best, Math.hypot(ax + t * dx - x, az + t * dz - z))
  }
  return best
}

// The sea a course drains to and its side of the Divide, from the watershed
// mask at every course point: `seas` counts points per sea; a line with more
// than a tenth of its points on each side is on the Divide.
export function drainageOf(park, course) {
  const seas = {}
  for (const p of course.pts) {
    const s = watershed(park, p.x, p.z)
    if (s) seas[s] = (seas[s] ?? 0) + 1
  }
  const n = Object.values(seas).reduce((a, b) => a + b, 0) || 1
  const sea = SEAS.filter((s) => seas[s]).sort((a, b) => seas[b] - seas[a])[0] ?? null
  const west = (seas.pacific ?? 0) / n
  const side = west > 0.1 && west < 0.9 ? 'divide' : west >= 0.9 ? 'west' : 'east'
  return { sea, seas, side }
}

// The named glacier nearest the line, by its 2015 margin: { name, metres }.
export function nearestGlacier(park, course) {
  let best = null
  const step = Math.max(1, Math.floor(course.pts.length / 60))
  for (const g of glaciersAt(park, 25))
    for (const ring of g.rings)
      for (let i = 0; i < course.pts.length; i += step) {
        const p = course.pts[i]
        const d = ringDistance(ring, p.x, p.z)
        if (!best || d < best.metres) best = { name: g.name, metres: d, change: g.change }
      }
  return best
}

export const SIDE_TEXT = { west: 'West side', east: 'East side', divide: 'On the Divide' }

// A course's place card: derived fields from the park pack, the rest from PLACES.
const cards = new WeakMap()
export function placeCard(park, course) {
  if (cards.has(course)) return cards.get(course)
  const own = PLACES[course.id]
  const { sea, side } = drainageOf(park, course)
  const glacier = nearestGlacier(park, course)
  const card = {
    id: course.id,
    name: course.name,
    district: districtOf(course).name,
    range: own?.range ?? null,
    valley: own?.valley ?? null,
    sea,
    drains: sea ? SEA_TEXT[sea] : null,
    side,
    sideText: SIDE_TEXT[side],
    glacier: glacier && { name: glacier.name, km: Math.max(0.1, Math.round(glacier.metres / 100) / 10) },
    bedrock: own ? ROCK[own.bedrock] : null,
    top: Math.round(course.pts[0].y),
    bottom: Math.round(course.pts.at(-1).y),
    facts: own?.facts ?? [],
  }
  cards.set(course, card)
  return card
}

// The pause menu's "Where am I" line for a point at `height` metres: the
// district and valley of the nearest course within 3 km, the height and the
// side of the Divide from the watershed under the point.
export function whereAmI(park, courses, x, z, height) {
  let near = null,
    best = 3000
  for (const c of courses) {
    const step = Math.max(1, Math.floor(c.pts.length / 80))
    for (let i = 0; i < c.pts.length; i += step) {
      const d = Math.hypot(c.pts[i].x - x, c.pts[i].z - z)
      if (d < best) {
        best = d
        near = c
      }
    }
  }
  const sea = park && watershed(park, x, z)
  return [
    near && districtOf(near).name,
    near && PLACES[near.id]?.valley !== districtOf(near).name && PLACES[near.id]?.valley,
    heightLabel(height),
    sea && (sea === 'pacific' ? 'West' : 'East') + ' of the Divide',
  ]
    .filter(Boolean)
    .join(' · ')
}
