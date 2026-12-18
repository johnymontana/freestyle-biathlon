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
const tiles = [
  [68000, 42000, 12000, 11000, 10], // Logan Pass and the Garden Wall
  [77000, 32000, 6000, 6200, 10], // Many Glacier
  [94000, 68000, 7000, 6000, 10], // Two Medicine
  [39800, 23200, 7000, 6200, 10], // North Fork
  [61600, 53200, 7400, 6200, 10], // Lake McDonald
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
const peaks = features('GlacierPeaks')
  .map((f) => [f.properties.NAME.trim(), ...f.geometry.coordinates, f.properties.ELEV_FT])
  .sort((a, b) => b[3] - a[3])
const lakes = features('GlacierLakes')
  .filter(
    (f) =>
      f.properties.HECTARES >= 12 && f.geometry.type === 'Polygon' && !/unnamed/i.test(f.properties.NAME),
  )
  .sort((a, b) => b.properties.HECTARES - a.properties.HECTARES)
  .map((f) => {
    const ring = f.geometry.coordinates[0]
    const center = [0, 1].map((d) => +(ring.reduce((s, p) => s + p[d], 0) / ring.length).toFixed(6))
    const name = f.properties.NAME.trim()
    return [name === 'McDonald' ? 'Lake McDonald' : /Lake/.test(name) ? name : name + ' Lake', ...center]
  })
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
const trails = features('GLAC_Trails_2019').map((f) => ({
  id: f.id,
  geometry: f.geometry,
  properties: { NAME: f.properties.NAME },
}))
output(
  'trails.json',
  JSON.stringify({
    type: 'FeatureCollection',
    features: trails.map((f) => ({ ...f, type: 'Feature' })),
    peaks,
    lakes,
    boundary,
  }),
)
