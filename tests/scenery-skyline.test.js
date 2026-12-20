import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { PerspectiveCamera, Scene, Vector2, Vector3 } from 'three'
import { contains, unpackCrests } from '../src/crests.js'
import { lines, makeCourse } from '../src/geo.js'
import { sceneNames } from '../src/carto/scene-names.js'
import { park } from './park.js'
import { landscape } from '../src/mountains.js'
import { Race } from '../src/race.js'
import { ReplayTape } from '../src/replay.js'
import { Skyline } from '../src/skyline.js'
import { sightline } from '../src/summits.js'
import { regions } from '../src/surface-regions.js'
import { unpack } from '../src/terrain.js'
import { checkEdges } from './scenery-edges.js'
import { skylineP95 } from '../scripts/skyline.mjs'
import reference from './fixtures/skyline.json' with { type: 'json' }

function inflate(bytes) {
  const data = gunzipSync(bytes)
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.length)
}
const places = sceneNames(park.gazetteer)
const grid = unpack(inflate(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url))))
const baseline = {
  'logan-pass': 0.3416,
  'rising-wolf': 0.26583,
  'many-glacier': 0.26676,
  'garden-wall': 0.40702,
  'bowman-lake': 0.23851,
}

function checkLabels(scene, course, height) {
  const labels = Object.assign(Object.create(Skyline.prototype), { places, nodes: [], enabled: true })
  labels.load(scene, course, height)
  assert.equal(labels.height, height)
  const { x, y, z } = course.at(0)
  const camera = new PerspectiveCamera(58, 16 / 9, 0.16, 35000)
  camera.position.set(x, y + 2, z)
  const peak = labels.peaks.find((p) => p.name === 'Reynolds Mountain').point
  camera.lookAt(peak)
  camera.updateMatrixWorld()
  const patch = scene.children.find((m) => m.userData.dem && contains(m.userData.dem, peak.x, peak.z))
    .userData.dem
  assert.ok(peak.x % patch.step || peak.z % patch.step, 'snap to an added crest vertex')
  for (const { point } of labels.peaks.filter((p) => p.type === 'peak')) {
    const ground = new Vector3(point.x, height(point.x, point.z), point.z)
    assert.ok(ground.project(camera).distanceTo(point.clone().project(camera)) < 1e-6)
  }
  assert.ok(sightline(grid, camera.position, peak, height))
  const hidden = labels.peaks.find((p) => p.name === 'Mount Oberlin').point
  assert.ok(!sightline(grid, camera.position, hidden, height))

  const race = new Race(course, undefined, () => 0.5)
  race.phase = 'ski'
  const tape = new ReplayTape(race)
  for (let i = 0; i <= 4; i++) {
    race.d = (course.length * i) / 4
    tape.record(race, 1, { mode: 1, seconds: i })
  }
  function seek(time) {
    const state = tape.sample(time)
    const p = course.at(state.d)
    const eye = new Vector3(p.x, p.y + 2, p.z)
    assert.ok(labels.rank(eye, false))
    // The ranking and the sight lines come from the eye's cell alone.
    const samples = labels.peaks.map((peak) => {
      peak.clear = sightline(grid, labels.eye, peak.point, labels.height)
      return [peak.name, height((p.x + peak.point.x) / 2, (p.z + peak.point.z) / 2), peak.clear]
    })
    labels.hide()
    assert.equal(labels.cell, null)
    assert.ok(labels.peaks.every((p) => p.clear === null))
    return samples
  }
  const before = [0, 1, 2, 3, 4].map(seek)
  for (const t of [3, 1, 4, 0, 2, 1, 3]) assert.deepEqual(seek(t), before[t])
  assert.equal(race.d, course.length)
}

for (const { id } of lines) {
  for (const compact of baseline[id] ? [false, true] : [false]) {
    test(id + (compact ? ' compact' : ' full') + ' ridge mesh', (t) => {
      const course = makeCourse(grid, id)
      const scene = new Scene()
      const origin = new Vector2(...regions[course.region]).subScalar(5120)
      const file = readFileSync(new URL('../src/assets/geo/crests/' + id + '.bin', import.meta.url))
      const start = performance.now()
      const crests = unpackCrests(inflate(file), compact)
      const { height } = landscape(scene, course, { origin, crests }, true)
      const ms = Math.round(performance.now() - start)
      const patches = scene.children.filter((m) => m.userData.dem)
      const triangles = patches.reduce((sum, m) => sum + m.geometry.index.count / 3, 0)
      const added = triangles - patches.length * (32 * 32 * 2 + 32 * 8)
      assert.ok(added > 0 && added <= 35000, added)
      assert.ok(patches.every((m) => m.geometry.index.array instanceof Uint16Array))
      t.diagnostic(
        `${triangles} triangles (+${added}), ${file.length} gzip bytes, ${ms} ms to inflate and build`,
      )
      if (baseline[id]) {
        const p95 = skylineP95(scene, course, reference[id])
        t.diagnostic('P95 ' + baseline[id] + '° → ' + p95.toFixed(5) + '°')
        assert.ok(p95 <= baseline[id] / 2)
      }
      if (id === 'logan-pass') {
        checkEdges(patches)
        checkLabels(scene, course, height)
      }
    })
  }
}
