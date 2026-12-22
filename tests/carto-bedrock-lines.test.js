// The Lewis Overthrust and the Purcell Sill (#298): the traced lines lie where the
// geology says, the teeth sit on the upper plate, and the layer draws with the bedrock
// alone, names each feature once and keys only what shows.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { linesFor, loadLines, structureLine } from '../src/atlas-ecology.js'
import { LINE_KEYS, LINE_NAMES, decodeLines, lineAt, pointAt } from '../src/carto/bedrock-lines.js'
import { REGION_BOXES } from '../src/carto/bedrock.js'
import { compose, presets } from '../src/carto/compose.js'
import { watershed } from '../src/carto/data.js'
import { bedrockLineNames, bedrockLines, tooth } from '../src/carto/layers/bedrock-lines.js'
import { ENTRY } from '../src/carto/legend.js'
import { setColourSafe } from '../src/carto/palette.js'
import * as style from '../src/carto/style.js'
import { makeView } from '../src/carto/view.js'
import { decodeLayer } from '../src/scenery-data.js'
import { regions } from '../src/surface-regions.js'
import { H, W } from '../src/terrain.js'
import { blend, deltaE, lab } from './cvd.js'
import { recorder } from './map-calls.js'
import { park } from './park.js'

const file = readFileSync(new URL('../src/assets/geo/bedrock-lines.bin', import.meta.url))
const data = JSON.parse(gunzipSync(file))
const lines = decodeLines(data)
const lewis = [...lines.exposed, ...lines.covered]
const [EXPOSED, COVERED, SILL] = LINE_KEYS
// Every 100 m along a set of lines: the point and the unit vector to its left.
function* samples(set) {
  for (const l of set)
    for (let d = 50; d < l.length; d += 100) {
      const a = pointAt(l, Math.max(0, d - 50)),
        b = pointAt(l, Math.min(l.length, d + 50)),
        n = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (n) yield { p: pointAt(l, d), left: [(b[1] - a[1]) / n, -(b[0] - a[0]) / n] }
    }
}
const total = (set) => set.reduce((s, l) => s + l.length, 0) / 1000

test('the pack is small, versioned and inside the park grid', () => {
  assert.ok(file.length < 8 * 1024, file.length + ' bytes')
  for (const l of [...lewis, ...lines.sill, ...lines.bands])
    for (const [x, z] of l.pts) assert.ok(x >= 0 && z >= 0 && x <= W && z <= H)
  for (const b of lines.bands) assert.deepEqual(b.pts[0], b.pts.at(-1))
  assert.ok(total(lewis) > 150 && total(lewis) < 190, total(lewis) + ' km')
  assert.ok(total(lines.sill) > 220 && total(lines.sill) < 270, total(lines.sill) + ' km')
  assert.throws(() => decodeLines({ ...data, version: 2 }), /version 2/)
})

test('the overthrust runs down the mountain front, east of the Divide as far as Marias Pass', () => {
  let l = Infinity,
    t = Infinity,
    b = 0,
    south = Infinity
  for (const { p } of samples(lewis)) {
    l = Math.min(l, p[0])
    t = Math.min(t, p[1])
    b = Math.max(b, p[1])
    if (watershed(park, ...p) === 'pacific') south = Math.min(south, p[1])
  }
  assert.ok(l > 70000 && t < 15000 && b > 90000)
  // Only by Marias Pass, in the last 11 km, does the trace cross to the Pacific side.
  const pass = park.gazetteer.find((g) => g.name === 'Marias Pass')
  assert.ok(south > 82000 && Math.abs(south - pass.z) < 8000, south + ' ' + pass.z)
})

test('the teeth point to the upper plate: west, and to the Belt rock of the stone layer', () => {
  let west = 0,
    n = 0,
    left = 0,
    right = 0
  const tiles = Object.keys(regions).map((region) => {
    const raw = gunzipSync(
      readFileSync(new URL('../src/assets/scenery/' + region + '-stone.bin', import.meta.url)),
    )
    return decodeLayer(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), region, 'stone')
  })
  const belt = (tile, x, z) =>
    tile.bands.family[Math.floor((x - tile.x) / tile.step) + Math.floor((z - tile.z) / tile.step) * tile.w] >
    0
  for (const {
    p: [x, z],
    left: [u, v],
  } of samples(lewis)) {
    west -= u
    n++
    const i = REGION_BOXES.findIndex((b) => x > b.l + 500 && x < b.r - 500 && z > b.t + 500 && z < b.b - 500)
    if (i < 0) continue
    const tile = tiles.find((t) => t.region === REGION_BOXES[i].id)
    const a = belt(tile, x + u * 300, z + v * 300),
      b = belt(tile, x - u * 300, z - v * 300)
    if (a && !b) left++
    if (b && !a) right++
  }
  assert.ok(west / n > 0.3, 'mean ' + west / n)
  assert.ok(left > 80 && right === 0, left + ' left, ' + right + ' right')
  // tooth() raises its point on the left of the way it is drawn: north when heading east.
  const { ctx, log } = recorder()
  tooth(ctx, 0, 0, 8, 0, 6)
  assert.deepEqual(log[1], ['lineTo', 4, -6])
})

const [mx, mz] = regions.many
const many = (k = 0.05) => makeView({ x: mx, z: mz, k, w: 1000, h: 800 })
const on = { layers: { bedrock: true }, bedrockLines: lines }
const draw = (view, state = on) => {
  const { ctx, log } = recorder()
  const out = compose(ctx, view, state, { layers: [bedrockLines], options: {} })
  return { log, keys: [...out.keys].toSorted() }
}

test('the lines draw with the bedrock layer only, on the course map only', () => {
  const view = many()
  assert.ok(bedrockLines.when(view, on))
  assert.ok(!bedrockLines.when(view, { ...on, layers: { bedrock: false } }))
  assert.ok(!bedrockLines.when(view, { ...on, bedrockLines: null }))
  assert.ok(!bedrockLines.when(view, { ...on, air: {} }))
  for (const [name, preset] of Object.entries(presets))
    assert.equal(
      preset.layers.includes(bedrockLines),
      preset === presets.courseMap,
      name + ' has the lines only if it is the course map',
    )
})

test('the key names only what the view shows', () => {
  assert.deepEqual(draw(many()).keys, [COVERED, EXPOSED, SILL].toSorted())
  // The west shore of Lake McDonald has neither.
  assert.deepEqual(draw(makeView({ x: 60000, z: 58000, k: 0.1, w: 400, h: 300 })).keys, [])
  // The park band draws the thrust as one line and leaves the sill out.
  const wide = draw(makeView({ x: 70000, z: 50000, k: 0.007, w: 700, h: 700 }))
  assert.deepEqual(wide.keys, [EXPOSED])
  assert.ok(wide.log.filter(([op]) => op === 'setLineDash').every(([, dash]) => dash.length === 0))
  for (const id of LINE_KEYS) assert.equal(ENTRY.get(id).section, 'bedrock')
})

test('each feature is named once, and the readout names it on the line', () => {
  const { ctx } = recorder()
  const names = bedrockLineNames(ctx, many(0.1), on).map((n) => n.g.name)
  assert.deepEqual(names, [LINE_NAMES.lewis, LINE_NAMES.sill])
  assert.deepEqual(bedrockLineNames(ctx, many(0.1), { ...on, layers: {} }), [])
  const atlas = { layers: { bedrock: true }, bedrockLines: lines }
  const [x, z] = pointAt(lines.covered[0], lines.covered[0].length / 2)
  assert.match(structureLine(atlas, x, z, 0.1), /^Lewis Overthrust · .+\n$/)
  assert.equal(lineAt(lines, ...pointAt(lines.sill[0], 10), 5), 'sill')
  assert.equal(structureLine(atlas, 60000, 58000, 0.1), '')
  assert.equal(structureLine({ ...atlas, layers: { bedrock: false } }, x, z, 0.1), '')
})

test('the lines load once, when the bedrock is first shown, and may be missing', async () => {
  const atlas = { layers: { bedrock: false }, repaint() {} }
  assert.equal(linesFor(atlas), undefined)
  assert.equal(atlas.linesLoad, undefined)
  atlas.layers.bedrock = true
  linesFor(atlas)
  const load = atlas.linesLoad
  linesFor(atlas)
  assert.equal(atlas.linesLoad, load)
  await load
  assert.equal(atlas.bedrockLines, null)
  const sources = { a: async () => 'lines' }
  assert.deepEqual(await loadLines(sources, async () => new Response(file)), lines)
  assert.equal(await loadLines(sources, async () => new Response('', { status: 404 })), null)
})

test('thrust and sill part from each other and their halo in both colour sets', () => {
  const { lewis: thrust, sill, halo } = style.bedrockLines
  for (const vision of ['normal', 'protan', 'deutan'])
    assert.ok(
      deltaE(lab(blend(thrust.colour, thrust.colour), vision), lab(blend(sill.colour, sill.colour), vision)) >
        15,
      vision,
    )
  for (const c of [thrust.colour, sill.colour]) assert.ok(style.contrast(c, halo.slice(0, 7)) > 4.5)
  const standard = draw(many()).log
  setColourSafe(true)
  try {
    assert.deepEqual(draw(many()).log, standard)
  } finally {
    setColourSafe(false)
  }
})

test('docs/cartography/places.md gives both features a source', () => {
  const places = readFileSync(new URL('../docs/cartography/places.md', import.meta.url), 'utf8')
  for (const s of [LINE_NAMES.lewis, LINE_NAMES.sill, 'I-1508-F', 'Reference/Profile/1038956'])
    assert.ok(places.includes(s), s)
})
