// Life zones (#295): the zones follow the forest model in src/botany.js, the
// treeline moves with the side of the Divide by the modelled amount, the
// overlay keys what it draws and stays out of the race.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { habitat, population } from '../src/botany.js'
import { compose, presets } from '../src/carto/compose.js'
import { ZONE_KEYS, zoneOverlay, zoneSpacing } from '../src/carto/layers/zones.js'
import { ENTRY } from '../src/carto/legend.js'
import { ground, zones as style } from '../src/carto/style.js'
import { makeView } from '../src/carto/view.js'
import { drainageOf } from '../src/carto/places.js'
import { ZONES, steadySite, treelineOf, zoneAt, zoneNote, zoneOf, zoneShares } from '../src/carto/zones.js'
import { lines, makeCourse } from '../src/geo.js'
import { divideSide } from '../src/carto/layers/relief.js'
import { recorder } from './map-calls.js'
import { park } from './park.js'
import { grid } from './grid.js'

const courses = lines.toSorted((a, b) => a.run - b.run).map(({ id }) => makeCourse(grid, id))
const byRun = (run) => courses.find((c) => c.run === run)

// A site on flat open ground with no patch noise, as habitat() builds it.
function flat(altitude, west) {
  const smooth = (lo, hi, x) => {
    const u = Math.min(1, Math.max(0, (x - lo) / (hi - lo)))
    return u * u * (3 - 2 * u)
  }
  const shelter = 0.51
  const limit = (west ? 2090 : 1830) + 106 * (shelter - 0.5)
  return {
    altitude,
    land: 0,
    west,
    slope: 0,
    patch: 0,
    shelter,
    alpine: smooth(limit - 184, limit + 80, altitude),
    montane: 1 - smooth(1170, 1650, altitude),
    wind: 0.5,
    limit,
  }
}
// The lowest height on flat ground, in metres, where the zone is one of `names`.
const lowest = (west, names) => {
  for (let h = 800; h < 3200; h++) if (names.includes(zoneOf(flat(h, west)))) return h
  return Infinity
}

test('zones climb in order on either side of the Divide', () => {
  for (const west of [true, false]) {
    let last = -1
    for (let h = 800; h < 3200; h += 5) {
      const i = ZONES.indexOf(zoneOf(flat(h, west)))
      assert.ok(i >= last || (last === 0 && i === 1), h + ' m')
      last = Math.max(last, i)
    }
    assert.equal(zoneOf(flat(3000, west)), 'alpine')
    assert.equal(zoneOf(flat(1100, west)), west ? 'cedar' : 'montane')
    assert.equal(zoneOf(flat(1350, west)), 'montane')
    assert.equal(zoneOf(flat(1700, west)), 'subalpine')
  }
  // Cedar grows only west of the Divide, and water and ice are their own zone.
  for (let h = 800; h < 3200; h += 10) assert.notEqual(zoneOf(flat(h, false)), 'cedar')
  assert.equal(zoneOf({ ...flat(1500, true), land: 3 }), 'ice')
  assert.equal(zoneOf({ ...flat(2500, true), land: 4 }), 'ice')
})

test('the treeline on the layer differs between west and east by the modelled amount', () => {
  const modelled = ground.forest.treeline.west - ground.forest.treeline.east
  assert.equal(modelled, 260)
  assert.equal(treelineOf(grid, true) - treelineOf(grid, false), modelled)
  // The trees end at the same height over the treeline on both sides. The
  // belt starts within a few metres of it too: canopy() keeps some lodgepole
  // below a fixed 1,800 m, which delays the east side's belt a little.
  assert.equal(lowest(true, ['alpine']) - lowest(false, ['alpine']), modelled)
  assert.ok(Math.abs(lowest(true, ['belt', 'alpine']) - lowest(false, ['belt', 'alpine']) - modelled) <= 15)
  // On the real ground: the same point read as west and as east.
  const a = byRun(13).pts[0]
  const west = habitat({ grid, west: true }, a.x, a.z),
    east = habitat({ grid, west: false }, a.x, a.z)
  assert.equal(Math.round(west.limit - east.limit), modelled)
})

test('the zone shares follow canopy() and patch noise does not move the zones', () => {
  for (const west of [true, false])
    for (let h = 900; h < 2600; h += 25) {
      const p = zoneShares(flat(h, west))
      const sum = Object.values(p).reduce((a, b) => a + b, 0)
      assert.ok(Math.abs(sum - 1) < 1e-9, h + ' m')
      assert.ok(Object.values(p).every((v) => v >= 0))
    }
  const site = habitat({ grid, west: true }, byRun(7).pts[400].x, byRun(7).pts[400].z)
  const steady = steadySite(site)
  assert.equal(steady.patch, 0)
  assert.ok(Math.abs(steady.shelter - Math.min(1, Math.max(0, site.shelter - 0.44 * site.patch))) < 1e-12)
})

// The trees each zone names in the key (legend-park.js), by canopy() type.
const NAMED = {
  cedar: ['cedar', 'lodgepole', 'larch'],
  montane: ['lodgepole', 'larch', 'cedar'],
  subalpine: ['spruce', 'fir', 'lodgepole'],
  belt: ['whitebark', 'krummholz', 'spruce', 'fir'],
  alpine: ['krummholz'],
}

// Steps up the mountain; cedar and montane forest share one.
const STEP = { cedar: 1, montane: 1, subalpine: 2, belt: 3, alpine: 4 }
const steps = (zone, type) =>
  Math.min(
    ...Object.keys(NAMED)
      .filter((z) => NAMED[z].includes(type))
      .map((z) => Math.abs(STEP[z] - STEP[zone])),
  )

test('the zone at each forest guide stop names the tree shown there', () => {
  let named = 0,
    stopped = 0,
    all = 0,
    planted = 0
  for (const course of courses) {
    const plants = population(course).filter((p) => !p.low)
    // The guide's choice (guideStops() in src/forest.js) without its 3D relief term.
    const stops = new Map()
    for (const p of plants) {
      if (p.d < 12 || p.d > course.length - 35) continue
      const score = Math.abs(p.x) - 0.34 * p.h - p.wind
      if (!stops.has(p.type) || stops.get(p.type).score > score) stops.set(p.type, { ...p, score })
    }
    for (const [type, p] of stops) {
      const zone = zoneAt(grid, p.wx, p.wz, course.west)
      // Nearly every stop's tree is named in its zone's key line, and the rest
      // stand in the next zone up or down, where mixed stands meet.
      assert.ok(STEP[zone] && steps(zone, type) <= 1, course.id + ' ' + type + ' in ' + zone)
      stopped++
      if (NAMED[zone]?.includes(type)) named++
    }
    for (const p of plants) {
      all++
      if (NAMED[zoneAt(grid, p.wx, p.wz, course.west)]?.includes(p.type)) planted++
    }
  }
  assert.ok(named / stopped >= 0.85, named + ' of ' + stopped)
  assert.ok(planted / all > 0.85, (planted / all).toFixed(3))
})

test('the course note comes from the data', () => {
  assert.equal(
    zoneNote(byRun(13)),
    'This run starts in the alpine at 2,555 m and ends in subalpine spruce and fir. ' +
      'Treeline here is near 1,830 m, 260 m lower than west of the Divide, on the drier, windier east side.',
  )
  // On the map the side is the relief's, at the middle of the course as the
  // profile takes it; Logan Pass crosses the Divide and reads as east there.
  const westOf = divideSide(park)
  for (const course of courses) {
    const mid = course.pts[course.pts.length >> 1]
    const note = zoneNote(course, westOf)
    assert.match(note, new RegExp(Math.round(course.pts[0].alt).toLocaleString('en-US') + ' m'))
    assert.match(note, westOf(mid.x, mid.z) ? /near 2,090 m, 260 m higher/ : /near 1,830 m, 260 m lower/)
    assert.equal(westOf(mid.x, mid.z) === course.west, course.run !== 1, course.id)
  }
  assert.match(zoneNote(byRun(1), westOf), /ends in the alpine/)
  // With the place card's side from the watershed mask, Logan Pass is on the
  // Divide and the note names both treelines, as the card names both seas.
  const logan = byRun(1)
  assert.equal(drainageOf(park, logan).side, 'divide')
  assert.match(
    zoneNote(logan, westOf, drainageOf(park, logan).side),
    /This line lies on the Continental Divide: treeline is near 2,090 m on the west side and 1,830 m on the drier, windier east side\.$/,
  )
  for (const course of courses)
    if (drainageOf(park, course).side !== 'divide')
      assert.equal(zoneNote(course, westOf, drainageOf(park, course).side), zoneNote(course, westOf))
})

function canvases() {
  const made = []
  const makeCanvas = (w, h) => {
    const { ctx } = recorder('chunk')
    const data = new Uint8ClampedArray(w * h * 4)
    ctx.createImageData = () => ({ data })
    const canvas = { w, h, data, getContext: () => ctx }
    made.push(canvas)
    return canvas
  }
  return { made, makeCanvas }
}

test('the overlay draws only when toggled, keys the zones it drew and samples by scale', () => {
  const line = byRun(13)
  const westOf = divideSide(park)
  const p = line.pts.find((p) => zoneAt(grid, p.x, p.z, false) === 'belt')
  const view = makeView({ x: p.x, z: p.z, k: 0.3, w: 400, h: 300 })
  const { made, makeCanvas } = canvases()
  const base = { line, courses, layers: { zones: false }, makeCanvas, westOf }
  assert.ok(!zoneOverlay.when(view, base))
  assert.ok(presets.courseMap.layers.includes(zoneOverlay))
  // Over the relief, ice and water, under the contours.
  const order = presets.courseMap.layers.map((l) => l.name)
  assert.deepEqual(order.slice(0, 6), ['relief', 'ice', 'water', 'life zones', 'bedrock', 'contours'])
  const { ctx, log } = recorder()
  const out = compose(ctx, view, { ...base, layers: { zones: true } }, { layers: [zoneOverlay], options: {} })
  const keys = [...out.keys]
  assert.ok(keys.includes('zone-alpine') && keys.includes('zone-belt'), keys.join())
  assert.ok(keys.every((k) => ZONE_KEYS.includes(k) && ENTRY.has(k)))
  assert.ok(made.length > 0)
  // Tints are the style's at its opacity; the belt adds dots.
  const alpha = Math.round(style.opacity * 255)
  assert.ok(made.some((m) => m.data.some((v, i) => i % 4 === 3 && v === alpha)))
  assert.ok(log.some(([op]) => op === 'arc'))
  assert.equal(zoneSpacing(1), 10)
  assert.equal(zoneSpacing(0.3), 10)
  assert.ok(zoneSpacing(0.01) >= style.step / 0.01)
})

test('the zones stay out of the race and the rest of the game', () => {
  const root = new URL('../src/', import.meta.url)
  const users = readdirSync(root, { recursive: true })
    .map((f) => f.split('\\').join('/'))
    .filter(
      (f) => f.endsWith('.js') && /from '[^']*\/zones\.js'/.test(readFileSync(new URL(f, root), 'utf8')),
    )
  // Only the map dialog and its own modules, which the race never imports.
  assert.ok(users.includes('atlas.js'))
  for (const f of users) assert.ok(f.startsWith('carto/') || /^atlas(-ecology)?\.js$/.test(f), f)
})
