import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { PerspectiveCamera, Scene, Vector2, Vector3 } from 'three'
import { contains, mountainHeight, unpackCrests } from '../src/crests.js'
import { lines, makeCourse, places } from '../src/geo.js'
import { landscape } from '../src/mountains.js'
import { Race } from '../src/race.js'
import { ReplayTape } from '../src/replay.js'
import { Skyline, sightline } from '../src/summits.js'
import { regions } from '../src/surface-regions.js'
import { unpack } from '../src/terrain.js'
import { skylineP95 } from '../scripts/skyline.mjs'
import reference from './fixtures/skyline.json' with { type: 'json' }

function inflate(bytes) {
  const data = gunzipSync(bytes)
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.length)
}
const grid = unpack(inflate(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url))))
const baseline = {
  'logan-pass': 0.3416,
  'rising-wolf': 0.26583,
  'many-glacier': 0.26676,
  'garden-wall': 0.40702,
  'bowman-lake': 0.23851,
}

// Cancel reversed triangle edges within each patch, then match the remaining
// boundary segments in world coordinates. A T-junction leaves an unpaired edge.
function checkEdges(patches) {
  const open = new Map()
  const shared = new Map()
  for (const {
    geometry,
    userData: { dem },
  } of patches) {
    const { position, normal } = geometry.attributes
    const edges = new Set()
    const index = geometry.index.array
    for (let i = 0; i < dem.offsets.at(-1); i += 3) {
      let a = index[i + 2]
      for (let j = i; j < i + 3; j++) {
        const b = index[j]
        if (!edges.delete(b * 65536 + a)) edges.add(a * 65536 + b)
        a = b
      }
    }
    for (const edge of edges) {
      const a = Math.floor(edge / 65536),
        b = edge % 65536
      const x = position.getX(a),
        z = position.getZ(a),
        u = position.getX(b),
        v = position.getZ(b)
      const w = dem.n * dem.step
      assert.ok(
        (x === u && (x === dem.x || x === dem.x + w)) || (z === v && (z === dem.z || z === dem.z + w)),
      )
      const key = x + ',' + z
      const values = [position.getY(a), normal.getX(a), normal.getY(a), normal.getZ(a)]
      if (shared.has(key)) assert.deepEqual(values, shared.get(key))
      else shared.set(key, values)
      const end = u + ',' + v
      if (!open.delete(end + '-' + key)) open.set(key + '-' + end, { dem, x: (x + u) / 2, z: (z + v) / 2 })
    }
  }
  for (const { dem, x, z } of open.values()) {
    // Only the outer rim can lack an adjoining patch.
    assert.ok(
      !patches.some(
        ({ userData: { dem: p } }) =>
          p !== dem && x >= p.x && x <= p.x + p.n * p.step && z >= p.z && z <= p.z + p.n * p.step,
      ),
    )
  }
}

function checkLabels(scene, course) {
  const height = mountainHeight(scene)
  const labels = Object.assign(Object.create(Skyline.prototype), { places, nodes: [], enabled: true })
  labels.load(scene, course)
  const { x, y, z } = course.at(0)
  const camera = new PerspectiveCamera(58, 16 / 9, 0.16, 35000)
  camera.position.set(x, y + 2, z)
  const peak = labels.peaks.find((p) => p.name === 'Reynolds Mountain').point
  camera.lookAt(peak)
  camera.updateMatrixWorld()
  const patch = scene.children.find((m) => m.userData.dem && contains(m.userData.dem, peak.x, peak.z))
    .userData.dem
  assert.ok(peak.x % patch.step || peak.z % patch.step, 'snap to an added crest vertex')
  for (const { point } of labels.peaks) {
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
    labels.previous.copy(eye)
    const samples = labels.peaks.map((peak) => {
      peak.clear = sightline(grid, eye, peak.point, labels.height)
      return [height((p.x + peak.point.x) / 2, (p.z + peak.point.z) / 2), peak.clear]
    })
    labels.hide()
    assert.equal(labels.previous.x, Infinity)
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
      landscape(scene, course, { origin, crests }, true)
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
        checkLabels(scene, course)
      }
    })
  }
}
