// The map key (#286): every layer declares the key entries it can draw, every
// entry belongs to a layer, the key lists only what a frame drew at its band,
// and the swatches draw with tokens only.
import test from 'node:test'
import assert from 'node:assert/strict'
import { presets, visible } from '../src/carto/compose.js'
import { ENTRIES, ENTRY, SECTIONS, entryLabel, legendFor, legendSignature } from '../src/carto/legend.js'
import { BANDS } from '../src/carto/bands.js'
import * as style from '../src/carto/style.js'
import { makeView } from '../src/carto/view.js'
import { lines, makeCourse } from '../src/geo.js'
import { Flight } from '../src/flight-motion.js'
import { siteById } from '../src/flight-sites.js'
import { fakeDom, recorder, stubRelief, tokenColours } from './map-calls.js'
import { parkView } from './park.js'
import { grid } from './grid.js'

// Layers that draw furniture or lettering with no key entry of their own.
const UNKEYED = [
  'feature focus',
  'scale bar',
  'north',
  'probe',
  'start and finish',
  'inset',
  'flight scale',
  'compass rim',
  'valley names',
  // The run map (#299) draws its speed key in the page beside the map.
  'run track',
]
const allLayers = [...new Set(Object.values(presets).flatMap((p) => p.layers))]

test('every layer names its key entries, and every entry has a layer', () => {
  const claimed = new Set()
  for (const layer of allLayers) {
    assert.ok(Array.isArray(layer.keys), layer.name + ' declares no keys')
    if (!layer.keys.length) assert.ok(UNKEYED.includes(layer.name), layer.name + ' has no key entry')
    for (const id of layer.keys) {
      assert.ok(ENTRY.has(id), layer.name + ' draws ' + id + ', which the key lacks')
      claimed.add(id)
    }
  }
  for (const e of ENTRIES) assert.ok(claimed.has(e.id), e.id + ' is in the key but no layer draws it')
})

test('entries are unique, sectioned and named in words', () => {
  assert.equal(ENTRY.size, ENTRIES.length)
  const sections = SECTIONS.map((s) => s.id)
  for (const e of ENTRIES) {
    assert.ok(sections.includes(e.section), e.id)
    for (const band of BANDS) {
      const label = entryLabel(e, band)
      assert.match(label, /^[A-Z][\w ,.–'-]+$/u, e.id + ': ' + label)
      assert.doesNotMatch(label, /undefined|null|NaN/, e.id)
    }
  }
})

test('swatches draw at every band with style tokens only', () => {
  // Tokens, and the ground tones the swatches derive from them as the relief does.
  const tokens = tokenColours()
  for (let h = 0; h <= 3000; h++) tokens.add(style.tint(h))
  for (const t of [...tokens].filter((t) => /^#[0-9a-f]{6}$/.test(t)))
    for (const m of [style.forest.multiply, style.rock.fill]) tokens.add(style.multiply(t, m))
  for (const h of [2200, 2400]) {
    tokens.add(style.mix(style.tint(h), style.ice.fill, style.iceTint))
    for (const tone of Object.values(style.ground.rock.tone))
      tokens.add(style.mix(style.tint(h), style.multiply(style.tint(h), style.rock.fill), tone))
  }
  for (const e of ENTRIES)
    for (const band of BANDS) {
      const { ctx, log } = recorder()
      e.draw(ctx, e.wide ? 136 : 34, e.wide ? 26 : 18, band)
      assert.ok(
        log.some(([k]) => k === 'fill' || k === 'stroke' || k === 'fillRect'),
        e.id,
      )
      for (const [k, v] of log)
        if ((k === '=fillStyle' || k === '=strokeStyle') && !['linear', 'radial'].includes(v))
          assert.ok(tokens.has(v), e.id + ' paints ' + v)
      for (const [k, , colour] of log) if (k === 'stop') assert.ok(tokens.has(colour), e.id + ' ' + colour)
      for (const [k, ...args] of log) if (k === 'setLineDash') assert.ok(args[0].every(Number.isFinite), e.id)
    }
})

// Draws a preset layer by layer and checks that each marks only its own keys.
function drawChecked(preset, view, state) {
  const s = { ...preset.options, ...state, out: { keys: new Set() } }
  const { ctx } = recorder()
  for (const layer of preset.layers) {
    if (!visible(layer, view, s)) continue
    const before = new Set(s.out.keys)
    layer.draw(ctx, view, s)
    for (const id of s.out.keys)
      if (!before.has(id)) assert.ok(layer.keys.includes(id), layer.name + ' ' + id)
  }
  return s.out.keys
}

const courses = lines.map(({ id }) => makeCourse(grid, id))
const byRun = (run) => courses.find((c) => c.run === run)

test('each band keys what its layers draw: contours, margins, pads', () => {
  const line = byRun(13)
  const state = {
    relief: stubRelief,
    park: parkView.park,
    boundary: parkView.boundary,
    tracks: [],
    courses,
    line,
    active: line.id,
    names: null,
  }
  const at = (k, x = line.at(0).x, z = line.at(0).z) =>
    drawChecked(presets.courseMap, makeView({ x, z, k, w: 700, h: 500 }), state)
  const park = at(1 / 120)
  // The course map's park band groups the courses by district (#287).
  assert.ok(park.has('boundary') && park.has('height') && park.has('district-badge') && !park.has('pin'))
  assert.ok(!park.has('contour') && !park.has('contour-index') && !park.has('range'))
  const district = at(1 / 30)
  assert.ok(district.has('contour-index') && !district.has('contour'))
  // Numbered pins by difficulty class at the district band, in their district's bracket.
  assert.ok(district.has('pin-expert') && district.has('district') && !district.has('district-badge'))
  const valley = at(1 / 10)
  assert.ok(valley.has('contour') && valley.has('range') && valley.has('start'))
  const detail = at(2)
  assert.ok(detail.has('contour-helper') && detail.has('rock-steep') && detail.has('krummholz'))
  assert.equal(
    entryLabel(ENTRY.get('contour'), 'valley'),
    'Contour, every 50 m',
    'the label follows the band interval',
  )
  // The flight chart's pads, each kind its own entry.
  const base = siteById('west-glacier')
  const flight = new Flight({}, { ...base, heading: 0, vx: 5, y: 1500 })
  const air = { flight, target: 'logan-pass', completed: new Map([['hidden-lake', {}]]) }
  const chart = (x, z, k) =>
    drawChecked(presets.flightChart, makeView({ x, z, k, w: 760, h: 640 }), {
      ...state,
      air,
      active: 'logan-pass',
    })
  const wide = chart(base.x, base.z, 1 / 80)
  for (const id of ['pad-target', 'pad-drop', 'pad-base', 'aircraft', 'track', 'pin-done'])
    assert.ok(wide.has(id), id)
  // Pickups wait for the district band.
  assert.ok(!wide.has('pad-pickup'))
  const pickup = siteById('pickup-logan-pass')
  assert.ok(chart(pickup.x, pickup.z, 1 / 30).has('pad-pickup'))
})

test('the key lists sections in order and only what was drawn', () => {
  const keys = new Set(['fall', 'race-line', 'contour', 'peak', 'road-closed'])
  const sections = legendFor(keys, 'course')
  assert.deepEqual(
    sections.map((s) => s.id),
    ['race', 'ground', 'water', 'roads', 'places'],
  )
  assert.deepEqual(
    sections.flatMap((s) => s.entries.map((e) => e.label)),
    ['Race line', 'Contour, every 20 m', 'Waterfall', 'Closed by snow in winter', 'Summit'],
  )
  assert.notEqual(legendSignature(keys, 'course'), legendSignature(keys, 'valley'))
  assert.equal(legendSignature(new Set([...keys].reverse()), 'course'), legendSignature(keys, 'course'))
})

test('the course map opens and closes its key, built from the last frame', async () => {
  const { Atlas } = await import('../src/atlas.js')
  const dom = fakeDom(760, 640)
  dom.install()
  try {
    const { $ } = dom
    const atlas = new Atlas(courses, parkView, stubRelief, { detail: {} })
    atlas.open({ course: byRun(1) })
    assert.equal($('mapKey').hidden, true)
    atlas.toggleKey()
    assert.equal($('mapKey').hidden, false)
    assert.equal($('keyToggle')['aria-expanded'], true)
    const rows = $('mapKeyBody')
      .children.filter((s) => s.tag === 'section')
      .flatMap((s) => s.children[1].children.map((li) => li.children[1].textContent))
    assert.deepEqual(
      rows,
      legendFor(atlas.keys, atlas.band).flatMap((s) => s.entries.map((e) => e.label)),
    )
    assert.ok(rows.includes('Race line') && rows.includes('Glacier National Park'))
    // Escape closes the key, not the map.
    let stopped = false
    $('atlas').onkeydown({ code: 'Escape', stopPropagation: () => (stopped = true) })
    assert.ok(stopped)
    assert.equal($('mapKey').hidden, true)
    assert.equal($('atlas').hidden, false)
    $('atlas').onkeydown({ code: 'KeyK', stopPropagation() {}, target: { tagName: 'CANVAS' } })
    assert.equal($('mapKey').hidden, false)
    atlas.close()
  } finally {
    dom.remove()
  }
})
