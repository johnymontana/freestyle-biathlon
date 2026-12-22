// Bedrock (#298): the overlay draws the shipped stone layer in the 3D cliffs'
// colours, on bare ground in the five regions only, with a sourced key line
// per family and no new download.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { bedrockLine, loadStone } from '../src/atlas-ecology.js'
import {
  BEDROCK_KEYS,
  FAMILIES,
  REGION_BOXES,
  bare,
  bedrockImage,
  bedrockShown,
  familyAt,
} from '../src/carto/bedrock.js'
import { compose, presets } from '../src/carto/compose.js'
import { bedrockOverlay } from '../src/carto/layers/bedrock.js'
import { divideSide } from '../src/carto/layers/relief.js'
import { ENTRY, entryLabel } from '../src/carto/legend.js'
import { bedrock as style, rgb } from '../src/carto/style.js'
import { makeView } from '../src/carto/view.js'
import { decodeLayer } from '../src/scenery-data.js'
import { regions } from '../src/surface-regions.js'
import { cover } from '../src/terrain.js'
import { lines, makeCourse } from '../src/geo.js'
import { rockGLSL } from '../src/winter-shader.js'
import { recorder } from './map-calls.js'
import { park } from './park.js'
import { grid } from './grid.js'

const scenery = new URL('../src/assets/scenery/', import.meta.url)
const stoneFiles = readdirSync(scenery).filter((f) => f.endsWith('-stone.bin'))
const read = (file) => {
  const raw = gunzipSync(readFileSync(new URL(file, scenery)))
  return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
}
const tiles = stoneFiles.map((f) => decodeLayer(read(f), f.replace('-stone.bin', ''), 'stone'))
const westOf = divideSide(park)
const line = makeCourse(grid, lines.find((l) => l.run === 13).id)

test('the overlay colours are the 3D cliffs’ colours', () => {
  const linear = [...rockGLSL.matchAll(/units\.[rgba]\*vec3\(([^)]+)\)/g)].map((m) =>
    m[1].split(',').map(Number),
  )
  assert.equal(linear.length, 4)
  const srgb = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
  linear.forEach((c, i) => {
    const token = rgb(style.colours[i])
    c.forEach((v, k) => assert.ok(Math.abs(srgb(v) - token[k]) <= 1, FAMILIES[i].id))
  })
})

test('the five regions ship one small stone layer each and nothing new is fetched', () => {
  assert.deepEqual(
    stoneFiles.map((f) => f.replace('-stone.bin', '')).toSorted(),
    Object.keys(regions).toSorted(),
  )
  for (const f of stoneFiles) assert.ok(statSync(new URL(f, scenery)).size < 20 * 1024, f)
  for (const t of tiles) {
    assert.equal(t.step, 160)
    const box = REGION_BOXES.find((b) => b.id === t.region)
    assert.deepEqual([t.x, t.z, t.x + t.w * t.step, t.z + t.h * t.step], [box.l, box.t, box.r, box.b])
  }
})

test('the toggle is off outside the five regions', () => {
  for (const [x, z] of Object.values(regions))
    assert.ok(bedrockShown(makeView({ x, z, k: 0.3, w: 400, h: 300 })))
  // The far north-east of the survey, beyond every region.
  assert.ok(!bedrockShown(makeView({ x: 115000, z: 5000, k: 0.3, w: 400, h: 300 })))
})

test('families are read where the stone layer has them, on bare ground only', () => {
  const seen = new Set()
  for (const t of tiles)
    for (let j = 0; j < t.h; j += 4)
      for (let i = 0; i < t.w; i += 4) {
        const f = familyAt(tiles, t.x + (i + 0.5) * t.step, t.z + (j + 0.5) * t.step)
        if (f) seen.add(f)
      }
  assert.deepEqual([...seen].toSorted(), [1, 2, 3, 4])
  // The image is clear on forest and water and tinted on rock.
  const t = tiles.find((t) => t.region === 'two')
  const image = bedrockImage(t, grid, westOf)
  let rock = 0,
    tinted = 0
  for (let j = 0; j < image.h; j++)
    for (let i = 0; i < image.w; i++) {
      const x = image.x + (i + 0.5) * image.step,
        z = image.z + (j + 0.5) * image.step
      const a = image.data[(j * image.w + i) * 4 + 3]
      // The rounded edges keep the tint within one sample of bare ground.
      const at = (v, from) => from + (Math.floor((v - from) / 40) + 0.5) * 40
      const near = [-40, 0, 40].flatMap((dx) =>
        [-40, 0, 40].map((dz) => [at(x, image.x) + dx, at(z, image.z) + dz]),
      )
      if (a) assert.ok(near.some(([u, v]) => bare(grid, u, v, westOf(u, v))))
      if (near.every(([u, v]) => cover(grid, u, v) === 2)) {
        rock++
        if (a) tinted++
      }
    }
  assert.ok(rock > 0 && tinted / rock > 0.9, tinted + ' of ' + rock)
  assert.ok(image.seen.size >= 2)
})

test('each key line names its rock and is sourced in docs/cartography/places.md', () => {
  const places = readFileSync(new URL('../docs/cartography/places.md', import.meta.url), 'utf8')
  FAMILIES.forEach((f, i) => {
    const entry = ENTRY.get(BEDROCK_KEYS[i])
    assert.equal(entry.section, 'bedrock')
    const label = entryLabel(entry, 'course')
    // The key names the rock; its line and age are in the docs (#300).
    assert.equal(label, f.name + ', ' + f.rock)
    const full = label + '. ' + f.line + (f.age ? ' ' + f.age + '.' : '')
    assert.ok(places.includes('| ' + full + ' '), f.id)
    assert.ok(places.includes('| ' + f.units + ' '), f.id)
  })
  assert.match(places, /nps\.gov\/glac\/learn\/nature\/geologicformations\.htm/)
  assert.match(places, /irma\.nps\.gov\/DataStore\/Reference\/Profile\/1038956/)
})

function canvases() {
  const makeCanvas = (w, h) => {
    const { ctx } = recorder('region')
    ctx.createImageData = () => ({ data: new Uint8ClampedArray(w * h * 4) })
    return { getContext: () => ctx }
  }
  return makeCanvas
}

test('the overlay draws only when toggled with the data, and keys what it drew', () => {
  const [x, z] = regions.two
  const view = makeView({ x, z, k: 0.05, w: 600, h: 500 })
  const base = { line, courses: [line], makeCanvas: canvases(), westOf, stone: tiles }
  assert.ok(!bedrockOverlay.when(view, { ...base, layers: { bedrock: false } }))
  assert.ok(!bedrockOverlay.when(view, { ...base, stone: [], layers: { bedrock: true } }))
  assert.ok(!bedrockOverlay.when(view, { ...base, air: {}, layers: { bedrock: true } }))
  assert.ok(presets.courseMap.layers.includes(bedrockOverlay))
  assert.ok(!presets.flightChart.layers.includes(bedrockOverlay))
  const { ctx, log } = recorder()
  const out = compose(
    ctx,
    view,
    { ...base, layers: { bedrock: true } },
    { layers: [bedrockOverlay], options: {} },
  )
  assert.equal(log.filter(([op]) => op === 'drawImage').length, 1)
  assert.ok(out.keys.size >= 2 && [...out.keys].every((k) => BEDROCK_KEYS.includes(k)))
})

test('the readout names the family over bare ground', async () => {
  assert.deepEqual(await loadStone({}), [])
  const atlas = { stone: tiles, line, westOf }
  const t = tiles.find((t) => t.region === 'two')
  let found = ''
  for (let j = 0; j < t.h * 4 && !found; j++)
    for (let i = 0; i < t.w * 4 && !found; i++) {
      const x = t.x + (i + 0.5) * 40,
        z = t.z + (j + 0.5) * 40
      if (cover(grid, x, z) === 2) found = bedrockLine(atlas, x, z)
    }
  assert.match(found, /^[A-Z][\w, ]+ · [a-z ]+\n$/)
  // Forest has no bedrock line.
  const p = line.pts.find((p) => cover(grid, p.x, p.z) === 1)
  if (p) assert.equal(bedrockLine(atlas, p.x, p.z), '')
})
