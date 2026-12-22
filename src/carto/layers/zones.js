// The life zone overlay (#295): a toggled soft tint per zone (zones.js) over
// the relief, with a dot pattern on the treeline belt, so the relief and the
// contours read through it. Water and ice keep the base map's colours.
// Sampled in square world chunks like the slope overlay: 10 m where the map
// shows that much, coarser as it zooms out, cached per grid and spacing.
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
// One chunk: the zone index of each sample and its tint as a canvas.
export function zoneChunk(grid, west, s, cx, cz, makeCanvas) {
  let chunks = kept.get(grid)
  if (!chunks) kept.set(grid, (chunks = new Map()))
  const key = paletteKey() + s + ':' + cx + ':' + cz
  const hit = chunks.get(key)
  if (hit) return hit
  const n = CHUNK,
    x0 = cx * n * s,
    z0 = cz * n * s
  const index = new Uint8Array(n * n)
  const seen = new Set()
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = x0 + i * s,
        z = z0 + j * s
      const zone = ZONES.indexOf(zoneAt(grid, x, z, west(x, z)))
      index[j * n + i] = zone
      seen.add(zone)
    }
  const canvas = makeCanvas(n, n)
  const g = canvas.getContext('2d')
  const image = g.createImageData?.(n, n)
  if (image) {
    const look = zoneLook()
    const colours = ZONES.map((z) => rgb(look.colours[z]))
    const alpha = Math.round(look.opacity * 255)
    for (let o = 0; o < n * n; o++) {
      if (index[o] === ICE) continue
      const [r, gg, b] = colours[index[o]]
      image.data[o * 4] = r
      image.data[o * 4 + 1] = gg
      image.data[o * 4 + 2] = b
      image.data[o * 4 + 3] = alpha
    }
    g.putImageData(image, 0, 0)
  }
  const out = { canvas, index, x0, z0, s, n, seen }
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
  const i = Math.round((x - r.x0) / s),
    j = Math.round((z - r.z0) / s)
  return i >= 0 && j >= 0 && i < r.n && j < r.n ? r.index[j * r.n + i] : -1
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
