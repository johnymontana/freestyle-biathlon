// The water and ice layers (#280, #281): streams by order and band, lakes
// with islands by the even-odd rule, waterfalls, the 2015 glacier fill and
// the 1966 margin, the glacier readout, and the raster mask that keeps the
// relief tiles from drawing water and ice twice.
import test from 'node:test'
import assert from 'node:assert/strict'
import { presets } from '../src/carto/compose.js'
import { glaciersAt, lakesAt } from '../src/carto/data.js'
import { glacierAt, glacierReadout, glaciers } from '../src/carto/layers/glaciers.js'
import { MASK, vectorMask } from '../src/carto/layers/relief.js'
import { lakeAt, water } from '../src/carto/layers/water.js'
import {
  falls as fallStyle,
  glaciers as iceStyle,
  lakes as lakeStyle,
  streams as streamStyle,
} from '../src/carto/style.js'
import { inRings } from '../src/carto/vectors.js'
import { makeView } from '../src/carto/view.js'
import { recorder } from './map-calls.js'
import { park } from './park.js'

const view = (x, z, k, w = 400, h = 300) => makeView({ x, z, k, w, h })
const draw = (layer, v) => {
  const { ctx, log } = recorder()
  layer.draw(ctx, v, { park })
  return log
}
const widths = (log) => log.filter((e) => e[0] === '=lineWidth').map((e) => e[1])
const close = (a, b) => Math.abs(a - b) < 0.01

test('every map surface draws ice then water between the relief and the rest', () => {
  for (const name of [
    'courseMap',
    'coursePicker',
    'flightChart',
    'skiMini',
    'flightMini',
    'card',
    'cockpit',
  ]) {
    const names = presets[name].layers.map((l) => l.name)
    assert.deepEqual(names.slice(0, 3), ['relief', 'ice', 'water'], name)
  }
  // Without the pack the layers stay out.
  assert.ok(!water.when(view(0, 0, 1), {}))
  assert.ok(!glaciers.when(view(0, 0, 1), {}))
})

test('streams taper by order and closer bands show smaller streams', () => {
  // Lake McDonald and the valleys around it, the whole park and a valley close up.
  const orders = (v) => {
    const k = v.k,
      scale = streamStyle.scale[v.band]
    const drawn = widths(draw(water, v))
    return streamStyle.byOrder
      .map((w, i) => i + 1)
      .filter((order) => drawn.some((d) => close(d, (streamStyle.byOrder[order - 1] * scale) / k)))
  }
  const park1 = orders(view(60000, 56000, 1 / 100, 800, 700))
  assert.equal(view(60000, 56000, 1 / 100).band, 'park')
  assert.ok(park1.length && park1.every((o) => o >= streamStyle.minOrder.park), String(park1))
  const valley = orders(view(62000, 55000, 1 / 10, 800, 700))
  assert.ok(
    valley.some((o) => o < streamStyle.minOrder.park),
    String(valley),
  )
  // The Flathead forks are the widest line: 3 px at the course band.
  assert.equal(streamStyle.byOrder.at(-1), 3)
  assert.equal(streamStyle.byOrder[0] >= 0.6, true)
  for (let i = 1; i < streamStyle.byOrder.length; i++)
    assert.ok(streamStyle.byOrder[i] > streamStyle.byOrder[i - 1])
})

test('lakes fill by the even-odd rule so islands stay land', () => {
  const lake = lakesAt(park, 0).find((l) => l.name === 'St. Mary Lake')
  assert.ok(lake.rings.length > 1, 'St. Mary Lake has an island')
  const island = lake.rings[1]
  // A point just inside the island ring, off its first vertex toward its centre.
  const cx = island.reduce((s, p) => s + p[0], 0) / island.length,
    cz = island.reduce((s, p) => s + p[1], 0) / island.length
  assert.ok(inRings([island], cx, cz))
  assert.ok(!inRings(lake.rings, cx, cz), 'the island is not water')
  assert.notEqual(lakeAt(park, cx, cz)?.name, 'St. Mary Lake')
  const mc = park.gazetteer.find((g) => g.name === 'Lake McDonald')
  assert.equal(lakeAt(park, mc.x, mc.z)?.name, 'Lake McDonald')

  const log = draw(water, view(mc.x, mc.z, 1 / 10))
  assert.ok(log.some((e) => e[0] === 'fill' && e[1] === 'evenodd'))
  assert.ok(log.some((e) => e[0] === 'clip' && e[1] === 'evenodd'))
  assert.ok(log.some((e) => e[0] === '=fillStyle' && e[1] === lakeStyle.centre))
  assert.ok(log.some((e) => e[0] === '=strokeStyle' && e[1] === lakeStyle.shore))
  // Drawn in metres under a world transform, so widths are pixels over k.
  assert.ok(widths(log).some((w) => close(w, lakeStyle.widths.valley.shore * 10)))
})

test('the layers skip what the view does not show', () => {
  // Far off the map to the west: nothing to cull in.
  const off = view(-80000, 50000, 1 / 10)
  assert.ok(!draw(water, off).some((e) => e[0] === 'lineTo' || e[0] === 'fill'))
  assert.deepEqual(draw(glaciers, off), [])
})

test('waterfalls get a symbol from the valley band in, by rank', () => {
  const g = park.gazetteer.find((n) => n.name === 'St. Mary Falls')
  // One symbol (symbols.js) per fall, each stroked once in the falls colour.
  const falls = (v) =>
    draw(water, v).filter((e) => e[0] === '=strokeStyle' && e[1] === fallStyle.colour).length
  assert.equal(falls(view(g.x, g.z, 1 / 40)), 0, 'none at the district band')
  assert.ok(falls(view(g.x, g.z, 1 / 10)) >= 1, 'rank 3 falls at the valley band')
  // A rank 4 fall waits for the course band.
  const small = park.gazetteer.find((n) => n.class === 'fall' && n.rank === 4)
  const only = (k) => falls(view(small.x, small.z, k, 12, 12))
  assert.equal(only(1 / 10), 0)
  assert.equal(only(1 / 3), 1)
})

test('2015 ice is filled and cased, the 1966 margin dashed from the valley band in', () => {
  const grinnell = glaciersAt(park, 0).find((g) => g.name === 'Grinnell Glacier')
  const [x, z] = grinnell.rings[0][0]
  const dashes = (k) => draw(glaciers, view(x, z, k)).filter((e) => e[0] === 'setLineDash' && e[1].length)
  for (const [k, band] of [
    [1 / 40, 'district'],
    [1 / 10, 'valley'],
    [1 / 3, 'course'],
  ]) {
    const log = draw(glaciers, view(x, z, k))
    assert.equal(view(x, z, k).band, band)
    assert.ok(
      log.some((e) => e[0] === 'fill' && e[1] === 'evenodd'),
      band,
    )
    assert.ok(
      log.some((e) => e[0] === '=fillStyle' && e[1] === iceStyle.fill),
      band,
    )
    assert.ok(
      log.some((e) => e[0] === '=strokeStyle' && e[1] === iceStyle.edge),
      band,
    )
    assert.equal(dashes(k).length > 0, iceStyle.marginBands.includes(band), band)
  }
})

test('the readout names a glacier with the USGS areas and change, as of 2015', () => {
  const grinnell = glaciersAt(park, 0).find((g) => g.name === 'Grinnell Glacier')
  // A vertex of the 2015 margin nudged toward the ring's centre lies on the ice.
  const ring = grinnell.rings[0]
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length,
    cz = ring.reduce((s, p) => s + p[1], 0) / ring.length
  let hit = null
  for (let t = 0; t <= 1 && !hit?.glacier; t += 0.05)
    hit = glacierAt(park, cx + (ring[0][0] - cx) * t, cz + (ring[0][1] - cz) * t)
  assert.equal(hit.glacier.name, 'Grinnell Glacier')
  const text = glacierReadout(hit)
  assert.match(text, /^Grinnell Glacier · (2015 ice|ice lost since 1966)\n/)
  assert.match(text, /Area change 1966 to 2015: 1\.02 → 0\.56 km² \(−44\.7%\)/)
  assert.equal(grinnell.change, -44.7)
  assert.equal(glacierReadout(null), '')
  assert.equal(glacierAt(park, -1000, -1000), null)
  // On ground the ice left between 1966 and 2015.
  let lost = null
  const r = grinnell.rings1966[0]
  for (let i = 0; i < r.length && !lost; i++)
    for (let t = 0.05; t < 1 && !lost; t += 0.05) {
      const x = r[i][0] + (cx - r[i][0]) * t,
        z = r[i][1] + (cz - r[i][1]) * t
      if (inRings(grinnell.rings1966, x, z) && !inRings(grinnell.rings, x, z)) lost = glacierAt(park, x, z)
    }
  assert.equal(lost.lost, true)
  assert.match(glacierReadout(lost), /^Grinnell Glacier · ice lost since 1966\n/)
})

test('the relief tiles leave water and ice to the vector layers inside their coverage', () => {
  const mask = vectorMask(park)
  const bits = (x, z) => mask.cells[Math.floor(z / MASK) * mask.w + Math.floor(x / MASK)]
  const mc = park.gazetteer.find((g) => g.name === 'Lake McDonald')
  assert.equal(bits(mc.x, mc.z) & 1, 0, 'no raster water on Lake McDonald')
  // Hungry Horse Reservoir lies outside the park and the pack's lakes: its raster stays.
  assert.equal(bits(64000, 94000) & 1, 1)
  const grinnell = glaciersAt(park, 0).find((g) => g.name === 'Grinnell Glacier')
  assert.equal(bits(...grinnell.rings[0][0]) & 2, 0, 'no raster ice tint on Grinnell Glacier')
  // Away from the named glaciers the ice tint stays for perennial snow.
  assert.equal(bits(20000, 100000) & 2, 2)
})
