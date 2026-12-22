// The life zone overlay (#295): a toggled soft tint per zone (zones.js) over
// the relief, with a dot pattern on the treeline belt, so the relief and the
// contours read through it. Water and ice keep the base map's colours.
// Sampled in square world chunks like the slope overlay: 10 m where the map
// shows that much, coarser as it zooms out, cached per grid and spacing.
import { refine, soften } from '../feather.js'
import { mark } from '../keys.js'
import { paletteKey, zoneLook } from '../palette.js'
import { rgb, zones as style } from '../style.js'
import { ZONES, zoneAt } from '../zones.js'

export const ZONE_KEYS = ZONES.map((z) => 'zone-' + z)
const BELT = ZONES.indexOf('belt'),
  ICE = ZONES.indexOf('ice')

export const CHUNK = 64
export const zoneSpacing = (k) => 10 * 2 ** Math.max(0, Math.ceil(Math.log2(style.step / k / 10)))

const kept = new WeakMap()
// One chunk: the zone each cell shows and its tint as a canvas, with the edges between zones
// rounded (feather.js). The map's readout asks zoneAt() itself, so it does not follow the rounding.
export function zoneChunk(grid, west, s, cx, cz, makeCanvas) {
  let chunks = kept.get(grid)
  if (!chunks) kept.set(grid, (chunks = new Map()))
  const key = paletteKey() + s + ':' + cx + ':' + cz
  const hit = chunks.get(key)
  if (hit) return hit
  const n = CHUNK,
    x0 = cx * n * s,
    z0 = cz * n * s
  // Samples past the chunk's edge, so neighbours round the same edge alike.
  const radius = s < 20 ? 2 : 1,
    passes = s < 40 ? 2 : 1,
    pad = radius * passes + 1,
    m = n + 2 * pad
  const raw = new Uint8Array(m * m),
    found = new Set()
  for (let j = 0; j < m; j++)
    for (let i = 0; i < m; i++) {
      const x = x0 + (i - pad) * s,
        z = z0 + (j - pad) * s
      const zone = ZONES.indexOf(zoneAt(grid, x, z, west(x, z)))
      raw[j * m + i] = zone
      found.add(zone)
    }
  const { finer, crisp } = style.feather,
    w = n * finer
  // The zone each finer cell shows, its tint and the zones seen.
  const index = new Uint8Array(w * w)
  const canvas = makeCanvas(w, w)
  const g = canvas.getContext('2d')
  const image = g.createImageData?.(w, w)
  const look = zoneLook()
  // The commonest zone first, which most cells need alone.
  const count = (z) => raw.reduce((sum, v) => sum + (v === z), 0)
  const kinds = [...found]
    .map((z) => [z, count(z)])
    .sort((a, b) => b[1] - a[1])
    .map(([z]) => z)
  const colours = kinds.map((z) => rgb(look.colours[ZONES[z]]))
  const shares = kinds.map((z) => {
    const a = new Float32Array(m * m)
    for (let o = 0; o < a.length; o++) if (raw[o] === z) a[o] = 1
    return refine(kinds.length > 1 ? soften(a, m, m, radius, passes) : a, n, n, pad, finer)
  })
  const { opacity } = look,
    data = image?.data,
    solid = Math.round(opacity * 255)
  const shown = kinds.map(() => 0)
  const put = (o, red, green, blue, alpha) => {
    data[o] = red
    data[o + 1] = green
    data[o + 2] = blue
    data[o + 3] = alpha
  }
  const [main] = shares
  for (let o = 0; o < w * w; o++) {
    // Inside the commonest zone the other shares are nothing.
    if (main[o] > 0.999) {
      index[o] = kinds[0]
      shown[0]++
      if (data && kinds[0] !== ICE) put(o * 4, colours[0][0], colours[0][1], colours[0][2], solid)
      continue
    }
    let best = 0,
      all = 0,
      tint = 0,
      r = 0,
      gg = 0,
      b = 0
    for (let k = 0; k < kinds.length; k++) {
      const share = shares[k][o]
      if (!share) continue
      if (share > shares[best][o]) best = k
      const p = share ** crisp
      all += p
      // Ice and water keep the base map's colours.
      if (kinds[k] === ICE) continue
      const colour = colours[k]
      tint += p
      r += p * colour[0]
      gg += p * colour[1]
      b += p * colour[2]
    }
    index[o] = kinds[best]
    shown[best]++
    if (data && tint) put(o * 4, r / tint, gg / tint, b / tint, Math.round((opacity * 255 * tint) / all))
  }
  const seen = new Set(kinds.filter((_, k) => shown[k]))
  if (image) g.putImageData(image, 0, 0)
  const out = { canvas, index, x0, z0, s, n, w, seen }
  if (chunks.size > 256) chunks.clear()
  chunks.set(key, out)
  return out
}

// The chunks a view needs, keyed so the belt pattern can find a point's chunk.
export function zoneChunks(view, state) {
  const s = zoneSpacing(view.k),
    size = CHUNK * s
  const corners = [
    [0, 0],
    [view.w, 0],
    [0, view.h],
    [view.w, view.h],
  ].map(([u, v]) => view.inverse(u, v))
  const xs = corners.map((p) => p[0]),
    zs = corners.map((p) => p[1])
  const out = new Map()
  const lo = (v) => Math.floor((v + s / 2) / size)
  for (let cz = lo(Math.min(...zs)); cz <= lo(Math.max(...zs)); cz++)
    for (let cx = lo(Math.min(...xs)); cx <= lo(Math.max(...xs)); cx++)
      out.set(cx + ':' + cz, zoneChunk(state.line.grid, state.westOf, s, cx, cz, state.makeCanvas))
  return { s, size, chunks: out }
}

// The zone index at a world point from the chunks, or -1.
function lookup({ s, size, chunks }, x, z) {
  const cx = Math.floor((x + s / 2) / size),
    cz = Math.floor((z + s / 2) / size)
  const r = chunks.get(cx + ':' + cz)
  if (!r) return -1
  const i = Math.floor(((x - r.x0) / s + 0.5) * (r.w / r.n)),
    j = Math.floor(((z - r.z0) / s + 0.5) * (r.w / r.n))
  return i >= 0 && j >= 0 && i < r.w && j < r.w ? r.index[j * r.w + i] : -1
}

export const zoneOverlay = {
  name: 'life zones',
  keys: ZONE_KEYS,
  when: (view, state) =>
    !!state.layers?.zones && !!state.line?.grid && !!state.makeCanvas && !!state.westOf && !state.air,
  draw(c, view, state) {
    const found = zoneChunks(view, state)
    const [ox, oy] = view.xy(0, 0),
      [ax, ay] = view.xy(1, 0),
      [bx, by] = view.xy(0, 1)
    c.save()
    c.transform(ax - ox, ay - oy, bx - ox, by - oy, ox, oy)
    c.imageSmoothingEnabled = true
    const seen = new Set()
    for (const r of found.chunks.values()) {
      c.drawImage(r.canvas, r.x0 - r.s / 2, r.z0 - r.s / 2, r.n * r.s, r.n * r.s)
      for (const z of r.seen) seen.add(z)
    }
    c.restore()
    // The treeline belt's dots, on a screen lattice fixed to the world, so
    // they do not swim as the map pans.
    const { spacing, radius, colour, alpha } = style.belt
    if (seen.has(BELT)) {
      const [u0, v0] = view.xy(0, 0)
      const du = ((u0 % spacing) + spacing) % spacing,
        dv = ((v0 % spacing) + spacing) % spacing
      c.save()
      c.globalAlpha = alpha
      c.fillStyle = colour
      c.beginPath()
      for (let v = dv - spacing; v < view.h + spacing; v += spacing) {
        const shift = (Math.round((v - v0) / spacing) & 1) * (spacing / 2)
        for (let u = du - spacing + shift; u < view.w + spacing; u += spacing) {
          const [x, z] = view.inverse(u, v)
          if (lookup(found, x, z) !== BELT) continue
          c.moveTo(u + radius, v)
          c.arc(u, v, radius, 0, 2 * Math.PI)
        }
      }
      c.fill()
      c.restore()
    }
    for (const z of seen) mark(state, ZONE_KEYS[z])
  },
}
