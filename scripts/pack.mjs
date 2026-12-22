import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { project, W, H, west, north } from '../src/terrain.js'
const read = (name) => readFileSync(process.argv[2] + '/' + name)
const features = (name) => JSON.parse(read(name + '.json')).features
const output = (name, data) => writeFileSync(new URL('../src/assets/geo/' + name, import.meta.url), data)
const heights = new Int16Array(read('whole.bin').buffer),
  land = read('cover.bin')
if (
  heights.length !== (W * H) / 100 ||
  land.length !== heights.length ||
  heights.some((h) => h < 0 || h > 4000)
)
  throw Error('Check the DEM footprint, resolution and NoData')
// In the order of src/surface-regions.js, with the whole park last. Append new insets before it.
const tiles = [
  [68000, 42000, 12000, 11000, 10], // Logan Pass and the Garden Wall
  [77000, 32000, 6000, 6200, 10], // Many Glacier
  [94000, 68000, 7000, 6000, 10], // Two Medicine
  [39800, 23200, 7000, 6200, 10], // North Fork
  [61600, 53200, 7400, 6200, 10], // Lake McDonald
  [71600, 30000, 5400, 6000, 10], // Iceberg Lake, meeting the Many Glacier inset at x = 77000
  [0, 0, W, H, 40],
]
const bytes = Buffer.allocUnsafe(64000000)
let n = 0
function u32(v) {
  n = bytes.writeUInt32LE(v, n)
}
n = bytes.write('GLA1')
u32(tiles.length)
for (const [x, z, width, height, step] of tiles) {
  const w = width / step,
    h = height / step
  for (const a of [x, z, w, h, step]) u32(a)
  const classes = new Uint8Array(w * h)
  const scale = step / 10
  let prev
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      const i = (z / 10 + r * scale) * 12000 + x / 10 + c * scale
      let sum = 0,
        tree = 0,
        water = 0,
        rock = 0,
        ice = 0
      for (let v = 0; v < scale; v++)
        for (let u = 0; u < scale; u++) {
          const k = i + v * 12000 + u
          sum += heights[k]
          switch (land[k]) {
            case 10:
              tree++
              break
            case 60:
              rock++
              break
            case 70:
              ice++
              break
            case 80:
              water++
              break
          }
        }
      const m = scale * scale,
        hgt = Math.round(sum / m),
        delta = hgt - prev
      if (c === 0 || Math.abs(delta) > 127) {
        bytes[n++] = 128
        n = bytes.writeInt16LE(hgt, n)
      } else bytes[n++] = delta
      prev = hgt
      classes[c + r * w] =
        water >= m * 0.5 ? 3 : ice >= m * 0.5 ? 4 : tree >= m * 0.4 ? 1 : rock >= m * 0.5 ? 2 : 0
    }
  for (let i = 0; i < w * h; i += 2) bytes[n++] = (classes[i] << 4) | classes[i + 1]
}
const gzip = gzipSync(bytes.subarray(0, n), { level: 8 })
output('glacier.bin', gzip)
console.log('Terrain', n, 'bytes. Compressed', gzip.length)
const boundary = features('boundary')[0].geometry.coordinates.map((ring) =>
  ring.map((p) => project(...p).map(Math.round)),
)
const ext = boundary.flat()
for (const [x, z] of ext) if (x < 0 || x > W || z < 0 || z > H) throw Error('Boundary outside DEM')
console.log(
  'NPS extent in EPSG:26912',
  Math.min(...ext.map((p) => p[0])) + west,
  Math.max(...ext.map((p) => p[0])) + west,
  north - Math.max(...ext.map((p) => p[1])),
  north - Math.min(...ext.map((p) => p[1])),
)
// Trails, peaks, lakes and names live in park.bin, written by scripts/park-vectors.mjs.
