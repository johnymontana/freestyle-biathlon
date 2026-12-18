import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack, W, H } from '../src/terrain.js'
import { lines, makeCourse } from '../src/geo.js'
import { regions } from '../src/surface-regions.js'

// The surface packer writes lossy WebP with a VP8 keyframe. Read the frame
// dimensions without requiring GDAL or an image decoder in the test runner.
function checkImage(name, size) {
  const file = readFileSync(new URL('../src/assets/surfaces/' + name + '.webp', import.meta.url))
  assert.equal(file.toString('ascii', 0, 4), 'RIFF')
  assert.equal(file.readUInt32LE(4) + 8, file.length)
  assert.equal(file.toString('ascii', 8, 16), 'WEBPVP8 ')
  assert.equal(file.readUInt16LE(26) & 0x3fff, size)
  assert.equal(file.readUInt16LE(28) & 0x3fff, size)
}

test('bundled surface textures cover the full 10.24 km squares at 4 m and 10 m spacing', () => {
  for (const [name, [x, z]] of Object.entries(regions)) {
    assert.equal(x % 10, 0)
    assert.equal(z % 10, 0)
    assert.ok(x >= 5120 && x <= W - 5120 && z >= 5120 && z <= H - 5120)
    checkImage(name, 10240 / 4)
    checkImage(name + '-light', 10240 / 10)
  }
  for (const name of ['snow', 'drift', 'slate']) checkImage(name, 1024)
  checkImage('cliff', 1536)
})

test('all runs and their outer banks are inside the detailed imagery before the edge blend', () => {
  const data = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
  const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
  for (const line of lines) {
    const course = makeCourse(grid, line.id)
    const [x, z] = regions[course.region]
    for (const p of course.pts) {
      assert.ok(Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) + 94 < 0.394 * 10240, line.name)
    }
  }
})
