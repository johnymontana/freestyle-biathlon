// The course map dialog (#287, #288, #289): districts and difficulty pins on
// the park view, the scouting overlays and the elevation cross-section.
import test from 'node:test'
import assert from 'node:assert/strict'
import { compose, presets } from '../src/carto/compose.js'
import { CLASSES, DISTRICTS, difficultyClass, districtFrames, parkFrame } from '../src/carto/districts.js'
import { layout } from '../src/carto/layout.js'
import { lineHazards, slopeAt, slopeChunks, slopeClass } from '../src/carto/layers/slope.js'
import { snowCells, surfaceLabel, surfaceOf } from '../src/carto/layers/snow.js'
import { divideSide } from '../src/carto/layers/relief.js'
import { climbs, landmarks, profileModel, profileReadout, treelineFor } from '../src/carto/profile.js'
import { gazetteerNames } from '../src/carto/names.js'
import { ground, profile, scoutLine, slope } from '../src/carto/style.js'
import { makeView } from '../src/carto/view.js'
import { lines, makeCourse } from '../src/geo.js'
import { fakeDom, recorder, stubRelief } from './map-calls.js'
import { park, parkView } from './park.js'
import { grid } from './grid.js'

const courses = lines.map(({ id }) => makeCourse(grid, id))
const byRun = (run) => courses.find((c) => c.run === run)
const names = gazetteerNames(park.gazetteer)
function measure() {
  const c = { font: '12px Barlow' }
  c.measureText = (t) => ({ width: String(t).length * 0.55 * Number(/([\d.]+)px/.exec(c.font)[1]) })
  return c
}

test('every course has a district and a difficulty class, and all classes are used', () => {
  const frames = districtFrames(courses)
  assert.deepEqual(
    frames.map((f) => f.name),
    DISTRICTS.map((d) => d.name),
  )
  assert.equal(
    frames.reduce((n, f) => n + f.courses.length, 0),
    courses.length,
  )
  assert.equal(frames.find((f) => f.name === 'Logan Pass').courses.length, 5)
  // The Iceberg cirque has its own terrain region and shares Many Glacier's district.
  assert.deepEqual(
    frames
      .find((f) => f.name === 'Many Glacier')
      .courses.map((c) => c.id)
      .toSorted(),
    ['iceberg-lake', 'josephine-bowl', 'many-glacier'],
  )
  const classes = courses.map(difficultyClass)
  assert.deepEqual([...new Set(classes)].sort(), [...CLASSES].sort())
  assert.equal(difficultyClass(byRun(1)), 'easy')
  assert.equal(difficultyClass(byRun(13)), 'expert')
})

test('the park view frames the boundary and no pins or badges overlap at any band', () => {
  for (const [w, h] of [
    [805, 718],
    [370, 290],
  ]) {
    const frame = parkFrame(parkView.boundary, w, h)
    for (const scale of [1, 2.2, 4, 8, 16])
      for (const line of [byRun(1), byRun(13)]) {
        const view = makeView({ x: frame.x, z: frame.z, k: frame.k * scale, w, h })
        const state = { courses, line, active: line.id, names, pinMode: 'course', exclude: {} }
        const out = layout(view, state, measure())
        const marks = [
          ...out.pins.map((p) => ({ x: p.x, y: p.y, r: p.size })),
          ...out.badges.map((p) => ({ x: p.x, y: p.y, r: p.size })),
        ]
        for (let i = 0; i < marks.length; i++)
          for (let j = 0; j < i; j++)
            assert.ok(
              Math.hypot(marks[i].x - marks[j].x, marks[i].y - marks[j].y) >= marks[i].r + marks[j].r - 1e-9,
              view.band + ' ' + w + ': marks ' + i + ' and ' + j + ' overlap',
            )
        // The whole park is on screen at the framing scale; zoomed in, some districts leave it.
        if (scale === 1) assert.equal(out.badges.length, 5, 'one badge per district at ' + w + ' x' + scale)
        // District names show on the park and district bands.
        if (['park', 'district'].includes(view.band)) {
          const shown = out.places.filter((p) => p.g.class === 'district').map((p) => p.g.name)
          if (scale === 1) assert.deepEqual(shown.sort(), DISTRICTS.map((d) => d.name).sort(), w + ' px')
        }
      }
  }
})

function withAtlas(fn, size = [760, 640]) {
  return async () => {
    const { Atlas } = await import('../src/atlas.js')
    const dom = fakeDom(...size)
    dom.install()
    try {
      fn(new Atlas(courses, parkView, stubRelief, { detail: {} }), dom.$)
    } finally {
      dom.remove()
    }
  }
}

test(
  'a course opens in two taps from the park view',
  withAtlas((atlas, $) => {
    atlas.open()
    assert.equal(atlas.band, 'park')
    assert.equal(atlas.badges.length, 5)
    assert.equal(atlas.pins.length, 0)
    const logan = atlas.badges.find((b) => b.district.name === 'Logan Pass')
    $('topo').onpointerdown({ clientX: logan.x, clientY: logan.y, pointerId: 1 })
    assert.equal($('explore').value, 'district:divide')
    assert.ok(atlas.pins.length >= 5, 'the district shows its numbered pins')
    const pin = atlas.pins.find((p) => p.line.run === 11)
    $('topo').onpointerdown({ clientX: pin.x, clientY: pin.y, pointerId: 2 })
    assert.equal(atlas.line.run, 11)
    assert.equal($('explore').value, 'line')
  }),
)

test(
  'Tab walks the districts, pins and features and leaves the map, arrows pan, and Enter opens',
  withAtlas((atlas, $) => {
    atlas.open()
    // Whether the map took the key.
    const key = (k, more) => {
      let taken = false
      $('topo').onkeydown({ key: k, preventDefault: () => (taken = true), ...more })
      return taken
    }
    const back = { shiftKey: true }
    assert.ok(key('Tab'))
    assert.equal(atlas.keyFocus, 'district:bowman', 'Tab starts at the westernmost district')
    for (let i = 0; i < 4; i++) assert.ok(key('Tab'))
    assert.equal(atlas.keyFocus, 'district:two')
    assert.equal(key('Tab'), false, 'Tab past the last target leaves the map')
    assert.equal(atlas.keyFocus, null)
    assert.ok(key('Tab', back))
    assert.equal(atlas.keyFocus, 'district:two', 'Shift and Tab enter at the last')
    key('Enter')
    assert.equal($('explore').value, 'district:two')
    assert.match($('mapStatus').textContent, /Two Medicine district/)
    key('Tab')
    const pin = atlas.keyFocus
    assert.ok(['two-medicine', 'rising-wolf'].includes(pin))
    key('Enter')
    assert.equal(atlas.line.id, pin)
    // At the course's own scale Tab walks its features down the run.
    const seen = []
    while (key('Tab')) seen.push($('mapStatus').textContent)
    assert.match(seen[0], /^Start, 1,|^Start, 2,/)
    assert.match(seen.at(-1), /^Finish/)
    assert.equal(seen.filter((t) => t.startsWith('Range')).length, 2)
    key('Tab')
    const { x, z, k } = atlas
    key('Enter')
    assert.ok(atlas.k > k, 'Enter on a feature zooms to it')
    key('0')
    assert.ok(Math.abs(atlas.x - x) < 1 && Math.abs(atlas.k - k) < 1e-9, '0 frames the course again')
    assert.ok(key('ArrowRight') && key('ArrowDown'))
    assert.ok(Math.abs((atlas.x - x) * k - 80) < 1e-6 && atlas.z > z, 'arrows pan 80 px')
    key('+')
    assert.ok(atlas.k > k)
    assert.equal(key('m'), false)
  }),
)

test(
  'the card shows the course district and a locator inset with a dot',
  withAtlas((atlas, $) => {
    atlas.selected = byRun(13)
    atlas.preview()
    const log = $('preview').recorder.log
    const text = log.filter(([k]) => k === 'fillText').map(([, t]) => t)
    assert.ok(text.join('').includes('TWO MEDICINE'), text.join(''))
    // The inset's dot: an acid disc on ink.
    const dot = log.findIndex(([k, v]) => k === '=fillStyle' && v === '#ddff31')
    assert.ok(dot > 0)
  }),
)

test(
  'the locator inset shows on wide maps only',
  withAtlas((atlas, $) => {
    atlas.open()
    const wide = $('topo').recorder.log.some(([k, t]) => k === 'fillText' && t === 'Kalispell')
    assert.ok(wide)
  }),
)

test(
  'the locator inset hides on a phone',
  withAtlas(
    (atlas, $) => {
      atlas.open()
      assert.ok(!$('topo').recorder.log.some(([k, t]) => k === 'fillText' && t === 'Kalispell'))
    },
    [360, 560],
  ),
)

// A canvas factory for the slope raster that keeps the pixels.
const makeCanvas = (w, h) => {
  const data = new Uint8ClampedArray(w * h * 4)
  return {
    width: w,
    height: h,
    data,
    getContext: () => ({
      createImageData: () => ({ data }),
      putImageData() {},
    }),
  }
}

test('the slope overlay matches the readout angle within one class at 20 points', () => {
  const line = byRun(13)
  const p = line.at(line.length / 2)
  const view = makeView({ x: p.x, z: p.z, k: 1 / 3, w: 600, h: 450 })
  const r = slopeChunks(view, { line, makeCanvas })
  const colours = slope.classes.map((c) => c.colour)
  let checked = 0
  for (let n = 0; n < 20; n++) {
    const [x, z] = view.inverse(30 + ((n * 37) % 540), 30 + ((n * 53) % 390))
    const readout = slopeClass(slopeAt(grid, x, z).angle)
    // The chunk sample nearest the point.
    const q = r.find(
      (q) =>
        x >= q.x0 - q.s / 2 &&
        z >= q.z0 - q.s / 2 &&
        x < q.x0 + (q.n - 0.5) * q.s &&
        z < q.z0 + (q.n - 0.5) * q.s,
    )
    const i = Math.round((x - q.x0) / q.s),
      j = Math.round((z - q.z0) / q.s)
    const o = (j * q.n + i) * 4
    const data = q.canvas.data
    const drawn = data[o + 3]
      ? colours.findIndex((c) => {
          const v = parseInt(c.slice(1), 16)
          return data[o] === v >> 16 && data[o + 1] === ((v >> 8) & 255)
        })
      : -1
    assert.ok(Math.abs(drawn - readout) <= 1, 'point ' + n + ': drawn ' + drawn + ', readout ' + readout)
    checked++
  }
  assert.equal(checked, 20)
})

test('the snow overlay names the surface the HUD names', () => {
  const line = byRun(13)
  const hud = { ice: 'Ice', moguls: 'Moguls', well: 'Tree well' }
  let n = 0
  for (const q of snowCells(line)) {
    if (q.x !== Math.round(q.x)) continue
    const s = line.snow.sample(q.d + 2, q.x + 1.5)
    const label = surfaceLabel(s)
    const kind = surfaceOf(s)
    assert.equal(kind, q.kind)
    if (hud[kind]) assert.equal(label, hud[kind])
    else assert.match(label, /^(Powder \d+ cm|Packed snow)$/)
    n++
  }
  assert.ok(n > 500)
  assert.ok(!byRun(1).snow, 'Logan Pass has no snowpack, so no snow layer')
})

test('the three fork types part without colour', () => {
  const dashes = Object.values(scoutLine.forks).map((f) => JSON.stringify(f.dash))
  assert.equal(new Set(dashes).size, 3)
  for (const type of ['shortcut', 'air', 'safe']) assert.ok(scoutLine.forks[type])
})

test('the overlays draw in under 30 ms at the course band', () => {
  const line = byRun(13)
  const p = line.at(line.length / 2)
  // Warm the per-course caches as a first open would.
  snowCells(line)
  lineHazards(line)
  const times = []
  for (let i = 0; i < 4; i++) {
    const view = makeView({ x: p.x + i * 40, z: p.z, k: 1 / 3, w: 800, h: 700 })
    // A context that does nothing, so the timing is the overlays' own work.
    const ctx = new Proxy(
      { measureText: () => ({ width: 0 }) },
      { get: (o, k) => o[k] ?? (() => {}), set: () => true },
    )
    const t = performance.now()
    compose(
      ctx,
      view,
      {
        relief: stubRelief,
        park,
        boundary: parkView.boundary,
        courses,
        line,
        active: line.id,
        names: null,
        layers: { slope: true, snow: true, trails: true, names: true },
        makeCanvas,
      },
      presets.courseMap,
    )
    times.push(performance.now() - t)
  }
  times.sort((a, b) => a - b)
  assert.ok(
    times[0] < 30 * (process.env.CI ? 3 : 1),
    'overlays took ' + times.map((t) => t.toFixed(1)).join(', ') + ' ms',
  )
})

test('the profile reads: ticks, exaggeration, treeline and landmarks', () => {
  for (const run of [1, 13]) {
    const line = byRun(run)
    const m = profileModel(line, 300, 85)
    assert.ok(profile.exaggerations.includes(m.exaggeration))
    assert.ok(m.heights.length >= 2, 'at least two height ticks at 85 px')
    assert.ok(m.distances.length >= 2, 'distance ticks every 500 m')
    assert.ok(m.distances.every((d) => d % 500 === 0))
    // The line fits the plot.
    for (const p of line.pts) {
      const y = m.y(p.alt)
      assert.ok(y >= 13 - 1e-9 && y <= 85 - 13 + 1e-9, run + ': ' + y)
    }
    // A height read from the ticks agrees with the cursor height within 5 m.
    const [a0, a1] = m.heights
    for (const d of [100, line.length / 2, line.length - 100]) {
      const alt = line.at(d).alt
      const read = a0 + ((m.y(a0) - m.y(alt)) / (m.y(a0) - m.y(a1))) * (a1 - a0)
      const shown = Number(profileReadout(line, d).split(' m')[0].replace(',', ''))
      assert.ok(Math.abs(read - shown) <= 5, read + ' vs ' + shown)
    }
  }
  // The treeline is the map's: the side of the Divide plus the forest bonus (cover.js).
  const west = divideSide(park)
  const t = ground.forest.treeline
  const line = byRun(13)
  const mid = line.pts[line.pts.length >> 1]
  assert.equal(treelineFor(west(mid.x, mid.z)), (west(mid.x, mid.z) ? t.west : t.east) + t.forest)
  // Up to three landmarks abeam, spread along the line.
  const found = landmarks(byRun(7), names)
  assert.ok(found.length >= 1 && found.length <= 3)
  const { up, down } = climbs(byRun(13))
  assert.ok(down > 850 && up < 100)
})

test(
  'the profile cursor and the map probe stay in step',
  withAtlas((atlas, $) => {
    atlas.open({ course: byRun(13) })
    $('explore').value = 'line'
    atlas.explore()
    // The profile moves the probe onto the line.
    $('profile').onpointermove({ clientX: 380 })
    const d = atlas.cursor
    const p = atlas.line.at(d)
    assert.deepEqual(atlas.probe, [p.x, p.z])
    // A probe on the line moves the profile's cursor.
    const [x, y] = atlas.view().xy(p.x, p.z)
    atlas.inspect(x, y)
    assert.ok(Math.abs(atlas.cursor - d) <= 4, atlas.cursor + ' vs ' + d)
    assert.match($('profileLabel').innerHTML, / m · \d\.\d\d km · \d+° /)
  }),
)
