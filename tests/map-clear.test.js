// What the closing pass on the maps (#273) promises: labels, marks and figures keep off each
// other and off the buttons, phone views name what they show, and rounded tints add no class.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { grid } from './grid.js'
import { parkView } from './park.js'
import { recorder } from './map-calls.js'
import { lines, makeCourse } from '../src/geo.js'
import { guideRangeHtml } from '../src/guide-range.js'
import { decodeLines } from '../src/carto/bedrock-lines.js'
import { refine, soften } from '../src/carto/feather.js'
import { figureSpot } from '../src/carto/layers/flight.js'
import { bedrockLineNames } from '../src/carto/layers/bedrock-lines.js'
import { slopeOverlay } from '../src/carto/layers/slope.js'
import { zoneChunk } from '../src/carto/layers/zones.js'
import { divideSide } from '../src/carto/layers/relief.js'
import { layout } from '../src/carto/layout.js'
import { gazetteerNames } from '../src/carto/names.js'
import { setColourSafe } from '../src/carto/palette.js'
import { scene, zones } from '../src/carto/style.js'
import { setUnits } from '../src/carto/units.js'
import { clearFit, fit, makeView } from '../src/carto/view.js'
import { ZONES, zoneAt } from '../src/carto/zones.js'
import { regions } from '../src/surface-regions.js'

const courses = lines.map(({ id }) => makeCourse(grid, id))
const names = gazetteerNames(parkView.park.gazetteer)
const hit = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t
function measure() {
  const c = { font: '12px Barlow' }
  c.measureText = (t) => ({ width: String(t).length * 0.55 * Number(/([\d.]+)px/.exec(c.font)[1]) })
  return c
}
const PHONES = [
  [372, 311],
  [462, 346],
]
// The menu, the close button, the tools and the readout of a phone's map.
const furniture = (w, h) => [
  { left: 55, top: 0, right: 256, bottom: 62 },
  { left: w - 62, top: 0, bottom: 62 },
  { left: w - 108, top: h - 108 },
  { left: w - 62, top: h - 156 },
  { right: 252, top: h - 60 },
]

test('distance marks, range numbers and names never touch on a phone, in both units', (t) => {
  t.after(() => setUnits('metric'))
  for (const units of ['metric', 'us']) {
    setUnits(units)
    for (const line of courses)
      for (const [w, h] of PHONES) {
        const view = makeView({ ...clearFit(line, w, h, furniture(w, h)), w, h })
        const state = { courses, line, active: line.id, names, pinMode: 'course', exclude: {} }
        const out = layout(view, state, measure())
        const boxes = [...out.marks, ...out.places].map((p) => p.boxes ?? p.slot?.boxes)
        assert.ok(out.marks.length > 0, line.id)
        assert.ok(boxes.every((b) => b?.length))
        boxes.forEach((a, i) =>
          boxes
            .slice(i + 1)
            .forEach((b) => assert.ok(!a.some((p) => b.some((q) => hit(p, q))), line.id + ' ' + units)),
        )
      }
  }
})

test('a course opens with its start, finish and line clear of the buttons and the readout', () => {
  for (const line of courses) {
    for (const [w, h] of PHONES) {
      const rects = furniture(w, h)
      const at = clearFit(line, w, h, rects)
      const view = makeView({ ...at, w, h })
      for (const p of [line.pts[0], line.pts.at(-1)]) {
        const [u, v] = view.xy(p.x, p.z)
        assert.ok(u > 20 && v > 20 && u < w - 20 && v < h - 10, line.id)
        assert.ok(
          !rects.some(
            (q) =>
              u > (q.left ?? -1) && u < (q.right ?? w + 1) && v > (q.top ?? -1) && v < (q.bottom ?? h + 1),
          ),
          line.id + ' on ' + w,
        )
      }
      assert.ok(at.k <= fit(line, w, h).k)
    }
    // Nothing in the way, nothing moved.
    assert.deepEqual(clearFit(line, 760, 640, []), fit(line, 760, 640))
  }
})

test('an elevation figure steps off the scale bar, and goes when the bar fills its square', () => {
  const bar = { l: 0, t: 80, r: 90, b: 130 }
  const [x, y] = figureSpot([0, 0, 160, 200], 14, 10, [bar], [])
  assert.ok(!hit({ l: x - 14, t: y - 10, r: x + 14, b: y + 10 }, bar))
  assert.deepEqual(figureSpot([0, 0, 160, 60], 14, 10, [bar], []), [80, 30])
  assert.ok(!figureSpot([10, 85, 80, 125], 14, 10, [bar], []))
})

test('the Lewis Overthrust is named on a phone wherever it is in view', () => {
  const file = readFileSync(new URL('../src/assets/geo/bedrock-lines.bin', import.meta.url))
  const bedrockLines = decodeLines(JSON.parse(gunzipSync(file)))
  const c = measure()
  const [x, z] = regions.many
  for (const [w, h] of PHONES) {
    const view = makeView({ x, z, k: w / 12000, w, h })
    const state = { bedrockLines, layers: { bedrock: true } }
    const [lewis] = bedrockLineNames(c, view, state)
    // Slots standing off the line on a leader, in two lines of letters.
    const led = lewis.slots.filter((s) => s.mark)
    assert.ok(led.length > 20)
    for (const s of led) assert.ok(s.area === false && s.runs.length >= 2)
  }
})

test('rounded edges keep to the zones sampled, and leave ice and water clear', () => {
  const flat = new Float32Array(100).fill(1)
  assert.ok(soften(flat, 10, 10, 1, 2).every((v) => Math.abs(v - 1) < 1e-6))
  assert.equal(refine(flat, 6, 6, 2, 2).length, 144)
  const west = divideSide(parkView.park)
  let data
  const makeCanvas = (w, h) => ({
    getContext: () => ({
      createImageData: () => ({ data: (data = new Uint8ClampedArray(w * h * 4)) }),
      putImageData() {},
    }),
  })
  const s = 40,
    size = 64 * s,
    [x, z] = regions.two
  const chunk = zoneChunk(grid, west, s, Math.floor(x / size), Math.floor(z / size), makeCanvas)
  const step = chunk.w / chunk.n
  const solid = Math.round(zones.opacity * 255)
  let same = 0
  for (let j = 1; j < chunk.n - 1; j++)
    for (let i = 1; i < chunk.n - 1; i++) {
      const near = new Set()
      for (let b = -2; b <= 2; b++)
        for (let a = -2; a <= 2; a++) {
          const px = chunk.x0 + (i + a) * s,
            pz = chunk.z0 + (j + b) * s
          near.add(ZONES.indexOf(zoneAt(grid, px, pz, west(px, pz))))
        }
      const o = j * step * chunk.w + i * step
      assert.ok(near.has(chunk.index[o]))
      const px = chunk.x0 + i * s,
        pz = chunk.z0 + j * s
      if (ZONES[chunk.index[o]] === zoneAt(grid, px, pz, west(px, pz))) same++
      if (near.size > 1) continue
      const [zone] = near
      assert.equal(data[o * 4 + 3], ZONES[zone] === 'ice' ? 0 : solid)
    }
  assert.ok(same / (chunk.n - 2) ** 2 > 0.93, same + '')
})

test('the scout drape lays the slope tints fainter in both colour sets', (t) => {
  t.after(() => setColourSafe(false))
  const line = courses[0]
  const view = makeView({ ...fit(line, 300, 300), w: 300, h: 300 })
  for (const safe of [false, true]) {
    setColourSafe(safe)
    const share = scene.drape.slope[safe ? 'safe' : 'standard']
    assert.ok(share > 0.3 && share < 0.7)
    const { ctx } = recorder()
    const alphas = []
    const pen = new Proxy(ctx, {
      get: (o, k) => (k === 'drawImage' ? () => alphas.push(o.globalAlpha) : o[k]),
      set: (o, k, v) => ((o[k] = v), true),
    })
    const state = {
      line,
      grid,
      layers: { slope: true },
      slopeShare: scene.drape.slope,
      makeCanvas: (w, h) => ({
        getContext: () => ({
          createImageData: () => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData() {},
        }),
      }),
    }
    slopeOverlay.draw(pen, view, state)
    assert.ok(alphas.length && alphas.every((a) => a === share), alphas.join())
  }
})

test("the guide's range card carries a phone toggle, folded until asked", () => {
  const profile = { sightings: {} }
  const html = (open) => guideRangeHtml('lynx', courses[0], true, profile, courses, open)
  assert.match(
    html(false),
    /id="guideRangeToggle"[^>]*aria-controls="guideRangeBody"[^>]*aria-expanded="false"/,
  )
  assert.match(html(true), /aria-expanded="true"/)
  assert.equal(html(false).match(/<div/g)?.length, html(false).match(/<\/div>/g)?.length)
})
