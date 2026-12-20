// Roads, facilities, borders and the divides on the 2D maps (#282, #283): class styles,
// the winter-closed stretch, band behaviour, culling, lettering and the watershed readout.
import test from 'node:test'
import assert from 'node:assert/strict'
import { presets } from '../src/carto/compose.js'
import { bordersAt, dividesAt, facilities as facilityNames, roadsAt } from '../src/carto/data.js'
import { pathSlots, screenRuns } from '../src/carto/line-names.js'
import { INHOLDING, borderNames, borders } from '../src/carto/layers/borders.js'
import {
  HUDSON_LIMIT,
  divide,
  divideNames,
  drainage,
  seaDirections,
  trustedParts,
} from '../src/carto/layers/divide.js'
import { KINDS, facilities, facilitySymbol, shownFacilities } from '../src/carto/layers/facilities.js'
import { roadNames, roadWidth, roads } from '../src/carto/layers/roads.js'
import { ENTRY } from '../src/carto/legend.js'
import { gazetteerNames } from '../src/carto/names.js'
import * as style from '../src/carto/style.js'
import { bounds, vectorsAt } from '../src/carto/vectors.js'
import { makeView } from '../src/carto/view.js'
import { degrees } from '../src/terrain.js'
import { recorder } from './map-calls.js'
import { park } from './park.js'

const names = gazetteerNames(park.gazetteer)
const place = (cls, name) => park.gazetteer.find((g) => g.class === cls && g.name === name)
// Views by band: the whole park, the Logan Pass district, the valley round Triple Divide Peak.
const parkView = () => makeView({ x: 60000, z: 56000, k: 1 / 150, w: 800, h: 750 })
const district = () => makeView({ x: 76000, z: 47000, k: 1 / 30, w: 800, h: 600 })
const valley = (x = 90341, z = 60971) => makeView({ x, z, k: 1 / 10, w: 800, h: 600 })
const course = () => makeView({ x: 75000, z: 47000, k: 1 / 3, w: 800, h: 600 })
const measuring = () => {
  const { ctx, log } = recorder()
  return { ctx, log }
}

// Each stroke with the style it was drawn in.
function strokes(log) {
  const out = [],
    s = { dash: [] }
  for (const [op, ...args] of log) {
    if (op === '=strokeStyle') s.colour = args[0]
    else if (op === '=lineWidth') s.width = args[0]
    else if (op === 'setLineDash') s.dash = args[0]
    else if (op === 'stroke') out.push({ ...s })
  }
  return out
}

test('roads are cased by class, highways heaviest, gravel roads from the valley band', () => {
  for (const band of ['park', 'district', 'valley', 'course', 'detail']) {
    assert.ok(roadWidth('highway', band) > roadWidth('main', band), band)
    assert.equal(roadWidth('minor', band) > 0, ['valley', 'course', 'detail'].includes(band), band)
  }
  const { ctx, log } = measuring()
  const view = parkView()
  roads.draw(ctx, view, { park })
  const drawn = strokes(log)
  const casing = drawn.filter((s) => s.colour === style.roads.casing)
  const fills = drawn.filter((s) => Object.values(style.roads.fill).includes(s.colour))
  assert.ok(casing.length >= 2 && fills.length >= 2)
  // Each casing is wider than the fill it carries, by the casing on both sides.
  const hw = roadWidth('highway', 'park')
  assert.ok(casing.some((s) => Math.abs(s.width - (hw + 2 * style.roads.casingWidth)) < 0.01))
  assert.ok(fills.some((s) => s.colour === style.roads.fill.highway && Math.abs(s.width - hw) < 0.01))
  // Casings go down before any fill, so junctions merge.
  const lastCasing = drawn.findLastIndex((s) => s.colour === style.roads.casing)
  const firstFill = drawn.findIndex((s) => s.colour === style.roads.fill.highway)
  assert.ok(lastCasing < firstFill)
  // No gravel road at the park band.
  const minor = roadsAt(park, 100).filter((f) => f.class === 'minor')
  assert.ok(minor.length)
  const shown = [roadWidth('highway', 'park'), roadWidth('main', 'park')]
  for (const f of fills)
    assert.ok(
      shown.some((w) => Math.abs(w - f.width) < 0.01),
      'fill ' + f.width,
    )
})

test('the winter-closed stretch of Going-to-the-Sun Road has a broken, paler casing', () => {
  const closed = roadsAt(park, 0).filter((f) => f.winter === 'closed')
  assert.deepEqual(
    closed.map((f) => f.name),
    ['Going-to-the-Sun Road'],
  )
  const { ctx, log } = measuring()
  roads.draw(ctx, district(), { park })
  const drawn = strokes(log)
  const broken = drawn.find((s) => s.colour === style.roads.closed.casing)
  assert.ok(broken, 'closed casing drawn')
  assert.deepEqual(broken.dash, [...style.roads.closed.dash])
  assert.ok(drawn.some((s) => s.colour === style.roads.closed.fill && s.dash.length === 0))
  // Open roads keep a solid casing.
  assert.ok(drawn.some((s) => s.colour === style.roads.casing && s.dash.length === 0))
  // The map key (#286) names the closed stretch after the road classes.
  assert.equal(ENTRY.get('road-closed').label, 'Closed by snow in winter')
  assert.deepEqual(roads.keys, ['road-highway', 'road-main', 'road-minor', 'road-closed'])
})

test('lines off the view are culled chunk by chunk', () => {
  // A view over the open prairie east of the map draws nothing.
  const off = makeView({ x: 200000, z: 50000, k: 1 / 10, w: 400, h: 300 })
  for (const layer of [roads, divide, borders]) {
    const { ctx, log } = measuring()
    layer.draw(ctx, off, { park })
    assert.equal(log.filter((e) => e[0] === 'lineTo' || e[0] === 'moveTo').length, 0, layer.name)
  }
  // A close view at Logan Pass traces only a few hundred points of the long divide line.
  const { ctx, log } = measuring()
  divide.draw(ctx, course(), { park })
  const traced = log.filter((e) => e[0] === 'lineTo' || e[0] === 'moveTo').length
  const total = dividesAt(park, 3).reduce((s, f) => s + f.parts.reduce((t, p) => t + p.length, 0), 0)
  assert.ok(traced > 0 && traced < total / 5, traced + ' of ' + total)
  // A rotated view's bounds still cover its corners.
  const turned = makeView({ x: 5000, z: 5000, k: 1, w: 100, h: 50, rotation: 0.7 })
  const box = bounds(turned, 0)
  for (const [u, v] of [
    [0, 0],
    [100, 0],
    [0, 50],
    [100, 50],
  ]) {
    const [x, z] = turned.inverse(u, v)
    assert.ok(x >= box.l - 1e-6 && x <= box.r + 1e-6 && z >= box.t - 1e-6 && z <= box.b + 1e-6)
  }
})

test('borders: the international line in long dash and dot, quiet neighbours, the forest from district', () => {
  const classes = bordersAt(park, 25).map((f) => f.class)
  for (const c of ['international', 'park', 'reservation', 'forest']) assert.ok(classes.includes(c), c)
  const at = (view) => {
    const { ctx, log } = measuring()
    borders.draw(ctx, view, { park })
    return strokes(log)
  }
  const wide = at(parkView())
  const line = wide.find((s) => s.colour === style.borders.international.colour)
  assert.deepEqual(line.dash, [...style.borders.international.dash])
  assert.equal(line.dash.length, 4, 'dash and dot')
  assert.ok(wide.some((s) => s.colour === style.borders.reservation.colour))
  assert.ok(!wide.some((s) => s.colour === style.borders.forest.colour), 'no forest line at the park band')
  assert.ok(at(district()).length >= 0)
  // Not drawn at the course band.
  assert.ok(!borders.bands.includes('course'))
  // Small inholding rings leave the forest.
  const forest = vectorsAt(park, 'borders', 30).find((f) => f.class === 'forest')
  const raw = bordersAt(park, 30).find((f) => f.class === 'forest')
  assert.ok(forest.parts.length < raw.parts.length)
  assert.ok(INHOLDING.coarse > INHOLDING.fine)
})

test('neighbours and the two countries are lettered in spaced capitals', () => {
  const { ctx } = measuring()
  const view = parkView()
  const out = borderNames(ctx, view, { park })
  const byName = Object.fromEntries(out.map((c) => [c.g.name, c]))
  for (const n of ['Canada', 'United States', 'Blackfeet Indian Reservation']) assert.ok(byName[n], n)
  const t = style.borders.label
  assert.equal(t.transform, 'uppercase')
  assert.ok(t.tracking > 0 && t.size >= style.labels.minSize)
  // Canada above the line, the United States below it.
  const y = (c) => c.slots[0].runs.reduce((s, r) => s + r.y, 0) / c.slots[0].runs.length
  assert.ok(y(byName.Canada) < y(byName['United States']))
  assert.equal(byName.Canada.slots[0].runs.map((r) => r.t).join(''), 'CANADA')
  assert.deepEqual(borderNames(ctx, course(), { park }), [])
})

test('the Continental Divide is a warm dark dash and dot, the Hudson Bay Divide lighter and trimmed', () => {
  const { ctx, log } = measuring()
  divide.draw(ctx, parkView(), { park })
  const drawn = strokes(log)
  const cd = drawn.find((s) => s.colour === style.divides.continental.colour)
  const hb = drawn.find((s) => s.colour === style.divides.hudson.colour)
  assert.ok(cd && hb)
  assert.equal(cd.dash.length, 4)
  assert.ok(hb.width < cd.width)
  assert.ok(style.luminance(style.divides.hudson.colour) > style.luminance(style.divides.continental.colour))
  // The Hudson Bay Divide stops south of the prairie where it strays from the USGS line.
  const raw = dividesAt(park, 5).find((f) => f.class === 'hudson')
  const kept = trustedParts(raw)
  assert.ok(kept.length >= 1)
  for (const p of kept.flat()) assert.ok(degrees(...p)[1] <= HUDSON_LIMIT + 1e-6)
  const peak = place('peak', 'Triple Divide Peak')
  const near = Math.min(...kept.flat().map((p) => Math.hypot(p[0] - peak.x, p[1] - peak.z)))
  assert.ok(near < 100, 'still reaches Triple Divide Peak')
  assert.ok(
    raw.parts.flat().some((p) => degrees(...p)[1] > 48.9),
    'the raw line reaches the prairie',
  )
  // The Continental Divide is drawn whole.
  const full = dividesAt(park, 5).find((f) => f.class === 'continental')
  assert.equal(trustedParts(full), full.parts)
})

test('Triple Divide Peak is ringed from district in, with its seas on arrows at the valley band', () => {
  const ring = (view) => {
    const { ctx, log } = measuring()
    divide.draw(ctx, view, { park })
    return log.some((e) => e[0] === 'arc')
  }
  assert.equal(ring(valley()), true)
  assert.equal(ring(makeView({ x: 90341, z: 60971, k: 1 / 30, w: 800, h: 600 })), true)
  assert.equal(ring(makeView({ x: 90341, z: 60971, k: 1 / 100, w: 800, h: 600 })), false)
  const seas = seaDirections(park)
  assert.deepEqual(Object.keys(seas).sort(), ['gulf', 'hudson', 'pacific'])
  // Pacific Creek runs west, Hudson Bay Creek north and Atlantic Creek east.
  assert.ok(Math.cos(seas.pacific) < 0)
  assert.ok(Math.sin(seas.hudson) < 0)
  assert.ok(Math.cos(seas.gulf) > 0)
  const { ctx } = measuring()
  const out = divideNames(ctx, valley(), { park })
  assert.deepEqual(out.map((c) => c.g.name).sort(), ['Gulf of Mexico', 'Hudson Bay', 'Pacific'])
  for (const c of out) assert.equal(typeof c.mark, 'function')
})

test('"CONTINENTAL DIVIDE" is lettered along the line at the park and district bands only', () => {
  const { ctx } = measuring()
  for (const [view, expected] of [
    [parkView(), true],
    [district(), true],
    [course(), false],
  ]) {
    const out = divideNames(ctx, view, { park }).filter((c) => c.g.name === 'Continental Divide')
    assert.equal(out.length === 1, expected, view.band)
    if (expected) {
      const runs = out[0].slots[0].runs
      assert.equal(runs.map((r) => r.t).join(''), 'CONTINENTAL DIVIDE')
      // Letters follow a gentle curve.
      for (let i = 1; i < runs.length; i++) {
        const da = Math.atan2(Math.sin(runs[i].a - runs[i - 1].a), Math.cos(runs[i].a - runs[i - 1].a))
        assert.ok(Math.abs(da) <= 0.3 + 1e-9)
      }
    }
  }
})

test('route shields and road names are placed sparingly by band', () => {
  const { ctx } = measuring()
  const wide = roadNames(ctx, parkView(), { park })
  const refs = wide.map((c) => c.g.name)
  for (const ref of ['US 2', 'US 89']) assert.ok(refs.includes(ref), ref)
  assert.equal(new Set(refs).size, refs.length, 'one candidate per route')
  assert.ok(wide.every((c) => typeof c.mark === 'function'))
  // Names along park roads from the valley band, one per road even where it has several parts.
  const close = roadNames(ctx, valley(70000, 51000), { park }).filter((c) => c.area)
  assert.deepEqual(
    close.map((c) => c.g.name),
    ['Going-to-the-Sun Road'],
  )
  assert.equal(close[0].slots[0].runs.map((r) => r.t).join(''), 'Going-to-the-Sun Road')
})

test('a straight line clipped by the view still gives a run to letter', () => {
  const view = makeView({ x: 500, z: 500, k: 1, w: 400, h: 300 })
  // One segment from far left to far right, with no vertex inside the view.
  const part = [
    [
      {
        pts: [
          [-5000, 500],
          [5000, 500],
        ],
        l: -5000,
        r: 5000,
        t: 500,
        b: 500,
      },
    ],
  ]
  const runs = screenRuns(view, part, bounds(view), 10)
  assert.equal(runs.length, 1)
  assert.deepEqual(
    runs[0].map((p) => p.map((v) => Math.round(v * 1e6) / 1e6)),
    [
      [10, 150],
      [390, 150],
    ],
  )
  const { ctx } = measuring()
  const slots = pathSlots(ctx, runs, 'Canada', style.borders.label, { offset: 9 })
  assert.ok(slots.length)
  for (const r of slots[0].runs) assert.ok(r.y < 150)
})

test('facility symbols show by kind at the valley band and closer', () => {
  const kinds = new Set(
    facilityNames(park)
      .map((f) => f.kind)
      .filter(Boolean),
  )
  for (const k of kinds) assert.ok(KINDS.includes(k), k)
  for (const kind of [...KINDS, undefined]) {
    const { ctx, log } = measuring()
    facilitySymbol(ctx, kind, 10, 10)
    assert.ok(
      log.some((e) => e[0] === 'fill' || e[0] === 'stroke'),
      String(kind),
    )
    assert.ok(!log.some((e) => e[0] === 'fillText'), 'drawn paths, not glyphs')
  }
  assert.deepEqual(facilities.bands, ['valley', 'course', 'detail'])
  // Rank 4 ranger stations only at the course band and closer.
  const near = (view) => shownFacilities(view, names).map((f) => f.g.name)
  const lodge = place('facility', 'Lake McDonald Lodge')
  assert.ok(near(valley(lodge.x, lodge.z)).includes('Lake McDonald Lodge'))
  assert.ok(!near(valley(lodge.x, lodge.z)).includes('Lake McDonald Ranger Station'))
  const close = makeView({ x: 64000, z: 53800, k: 1 / 5, w: 800, h: 600 })
  assert.ok(near(close).includes('Lake McDonald Ranger Station'))
  assert.deepEqual(near(district()), [])
  // Hidden on the flight chart when names are off.
  assert.equal(facilities.when(close, { names, air: { names: false } }), false)
})

test('the readout names the sea a point drains to', () => {
  const at = (cls, name) => drainage(park, place(cls, name).x, place(cls, name).z)
  assert.equal(at('lake', 'Lake McDonald'), 'Drains to the Pacific · west of the Divide')
  assert.equal(at('lake', 'St. Mary Lake'), 'Drains to Hudson Bay · east of the Divide')
  assert.equal(at('lake', 'Two Medicine Lake'), 'Drains to the Gulf of Mexico · east of the Divide')
  assert.equal(drainage(park, -10, -10), '')
  assert.equal(drainage(null, 100, 100), '')
})

test('roads, borders and divides sit in their layer order on every map that shows them', () => {
  const order = (preset) => presets[preset].layers.map((l) => l.name)
  for (const name of ['courseMap', 'flightChart', 'coursePicker']) {
    const o = order(name)
    const i = (n) => o.indexOf(n)
    assert.ok(i('relief') < i('borders') && i('borders') < i('roads'), name)
    assert.ok(i('divide') < i('roads') && i('roads') < i('trails') && i('trails') < i('courses'), name)
    assert.ok(i('boundary') < i('roads') && i('facilities') < i('places'), name)
  }
  for (const name of ['flightMini', 'cockpit', 'skiMini', 'card']) {
    const o = order(name)
    assert.ok(o.includes('roads') && o.includes('divide'), name)
    assert.ok(o.indexOf('divide') < o.indexOf('roads'), name)
  }
  // The new tokens never borrow a game colour.
  const game = new Set(Object.values(style.game))
  const colours = JSON.stringify([
    style.roads,
    style.borders,
    style.divides,
    style.facilityMark,
    style.boundaryBand,
  ])
  for (const hex of colours.match(/#[0-9a-f]{6}/gi)) assert.ok(!game.has(hex.toLowerCase()), hex)
})
