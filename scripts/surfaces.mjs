// Build linear GPU data maps from public material scans, NAIP orthophotos and
// the full resolution DEM. No image service is needed while playing.
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { regions, sunshine } from '../src/surface-regions.js'
import { west, north, clamp } from '../src/terrain.js'
const cache = process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(join(tmpdir(), 'snow-'))
mkdirSync(cache, { recursive: true })
console.log('Sources', cache)
const target = 'src/assets/surfaces'
mkdirSync(target, { recursive: true })
const work = (file) => join(cache, file)
function download(url, file) {
  if (!existsSync(file))
    execFileSync('curl', ['-sSfL', '-A', 'GlacierRush-local-game/1.0', '--retry', '2', url, '-o', file])
}
function readBand(file, n, band = 1) {
  execFileSync(
    'gdal_translate',
    [
      '-q',
      '-b',
      String(band),
      '-of',
      'PNM',
      '-outsize',
      String(n),
      String(n),
      '-r',
      'average',
      file,
      work('band.pgm'),
    ],
    { maxBuffer: n * n + 512 },
  )
  return readFileSync(work('band.pgm')).subarray(-n * n)
}
function encode(file, rgb, n, q) {
  const tmp = work(file + '.ppm')
  writeFileSync(tmp, Buffer.concat([Buffer.from('P6\n' + n + ' ' + n + '\n255\n'), rgb]))
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    String(q),
    '-m',
    '5',
    '-sharp_yuv',
    tmp,
    '-o',
    join(target, file + '.webp'),
  ])
  console.log('Packed', file)
}
const byte = (a) => clamp(Math.round(a), 0, 255)
const mean = (data) => data.reduce((s, b) => s + b, 0) / data.length
// Red and blue carry signed tangent-space normal components. Green holds a
// scalar response from the scan's albedo, occlusion and height channels.
function scan(name, res, n, out, contrast) {
  const json = work(name + '.json')
  download('https://api.polyhaven.com/files/' + name, json)
  const files = JSON.parse(readFileSync(json))
  function data(key, channel) {
    const { url, md5 } = files[key][res].jpg
    const path = work(name + '-' + key + '.jpg')
    download(url, path)
    if (createHash('md5').update(readFileSync(path)).digest('hex') !== md5)
      throw Error('Invalid check sum for ' + path)
    return readBand(path, n, channel)
  }
  const x = data('nor_gl', 1),
    y = data('nor_gl', 2),
    d = data('Diffuse'),
    ao = data('AO'),
    h = data('Displacement')
  const mx = mean(x),
    my = mean(y),
    md = mean(d),
    ma = mean(ao),
    mh = mean(h)
  const result = Buffer.alloc(n * n * 3)
  for (let i = 0; i < n * n; i++) {
    result[3 * i] = byte(128 + (x[i] - mx) * 1.6)
    result[3 * i + 1] = byte(135 + contrast * (d[i] - md) + 0.81 * (ao[i] - ma) + 0.32 * (h[i] - mh))
    result[3 * i + 2] = byte(128 + (y[i] - my) * 1.6)
  }
  encode(out, result, n, 89)
}
if (!process.argv[3] || process.argv[3] === 'scans') {
  scan('snow_02', '2k', 1024, 'snow', 2.8)
  scan('snow_field_aerial', '1k', 1024, 'drift', 1.35)
  scan('marble_cliff_05', '2k', 1536, 'cliff', 1.73)
  scan('dark_rock_02', '1k', 1024, 'slate', 2.72)
}
// Aerial intensity and local contrast supply the real canopy and crag patterns.
// Strip out the summer colour before combining these with snow in the shader.
function aerial(name, cx, cz) {
  const x = west + cx - 5120,
    y = north - cz - 5120
  const url =
    'https://gisservice.mt.gov/arcgis/rest/services/MSDI_Framework/NAIP_2021/ImageServer/exportImage?bbox=' +
    [x, y, x + 10240, y + 10240].join(',') +
    '&bboxSR=26912&imageSR=26912&size=4096,4096&bandIds=0,1,2&format=jpg&compressionQuality=94&interpolation=RSP_BilinearInterpolation&f=image'
  const path = work(name + '.jpg')
  download(url, path)
  const n = 2560,
    g = readBand(path, n, 2),
    r = readBand(path, n, 1)
  const l = mean(g)
  if (l < 10 || l > 245) throw Error('Missing coverage at ' + name)
  const pixels = Buffer.alloc(n * n * 3)
  const s = readBand(path, 320, 2)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const p = j * n + i
      const u = clamp((i + 0.5) / 8 - 0.5, 0, 318.999),
        v = clamp((j + 0.5) / 8 - 0.5, 0, 318.999)
      const a = Math.floor(u),
        b = Math.floor(v),
        ix = a + 320 * b
      const avg =
        (s[ix] * (1 - u + a) + s[ix + 1] * (u - a)) * (1 - v + b) +
        (s[ix + 320] * (1 - u + a) + s[ix + 321] * (u - a)) * (v - b)
      const value = byte(42 + 0.83 * (g[p] * 0.7 + r[p] * 0.3) + 1.42 * (g[p] - avg))
      pixels[3 * p] = pixels[3 * p + 1] = pixels[3 * p + 2] = value
    }
  encode(name, pixels, n, 79)
}
// Bake crest shadows, ambient sky occlusion and slope from the 10 m source.
// Casting toward the sun uses the same bearing as the running game's light.
function lighting(name, cx, cz) {
  const pad = 320,
    n = 1024,
    w = n + 2 * pad
  const temp = work('window.bin')
  execFileSync('gdal_translate', [
    '-q',
    '-srcwin',
    String(cx / 10 - w / 2),
    String(cz / 10 - w / 2),
    String(w),
    String(w),
    '-of',
    'ENVI',
    '-ot',
    'Int16',
    'terrain/Glacier-10m.tif',
    temp,
  ])
  const h = new Int16Array(readFileSync(temp).buffer)
  const light = Buffer.alloc(n * n * 3)
  const [sx, sy, sz] = sunshine
  const rays = []
  for (let m = 2; m <= 365; m += Math.max(1, Math.floor(m * 0.065))) {
    rays.push([Math.round(m * sx) + w * Math.round(m * sz), sy * 10 * m, 1 / (2 + 0.65 * m)])
  }
  const dirs = Array.from({ length: 8 }, (_, i) => {
    const t = (i * Math.PI) / 4
    return [2, 5, 12, 25, 58, 115, 240].map((k) => [
      Math.round(k * Math.cos(t)) + w * Math.round(k * Math.sin(t)),
      1 / (10 * k),
    ])
  })
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const p = (j + pad) * w + i + pad,
        alt = h[p]
      const dx = (h[p + 1] - h[p - 1]) / 20,
        dz = (h[p + w] - h[p - w]) / 20
      const up = 1 / Math.hypot(1, dx, dz)
      let horizon = 1
      for (let k = 0; k < rays.length; k++) {
        const ray = rays[k]
        horizon = Math.min(horizon, 0.63 + (alt + ray[1] - h[p + ray[0]]) * ray[2])
        if (horizon < 0) break
      }
      let sky = 0
      for (const ray of dirs) {
        let highest = 0
        for (const [offset, inv] of ray) highest = Math.max(highest, (h[p + offset] - alt) * inv)
        sky += 1 / (1 + highest * highest)
      }
      const k = 3 * (i + j * n)
      light[k] = byte((255 * sky) / 8)
      light[k + 1] = byte(255 * clamp(horizon, 0, 1) * clamp((sy - sx * dx - sz * dz) * up, 0, 1))
      light[k + 2] = byte(255 * up)
    }
  encode(name + '-light', light, n, 91)
}
// Region names after `regions` limit the run to those squares.
if (!process.argv[3] || process.argv[3] === 'regions') {
  const requested = process.argv.slice(4)
  for (const name of requested.length ? requested : Object.keys(regions)) {
    const [x, z] = regions[name]
    aerial(name, x, z)
    lighting(name, x, z)
  }
}
