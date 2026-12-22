// Base-map names from the park gazetteer (#285): which names a band shows, in
// what order, and where each may go. layout.js hands them to the label engine.
import { cover } from '../terrain.js'
import { lakeGrowth, typeClasses } from './style.js'
import { along, box, font, pathLength, smooth } from './text.js'
import { height } from './units.js'

// Rank 1 shows from the park band down, rank 2 from district, rank 3 from
// valley and rank 4 at the course and detail bands.
export const BAND_RANK = { park: 1, district: 2, valley: 3, course: 4, detail: 4 }
// Within a rank, names are placed in this order.
export const ORDER = 'lake peak pass range region stream glacier valley locality facility fall'.split(' ')
// Gazetteer class to type class.
export const TYPE = {
  lake: 'water',
  stream: 'water',
  fall: 'water',
  locality: 'facility',
}
const AREA = ['range', 'region', 'valley']
const VAGUE = ['region', 'locality']
const CLOSE = ['valley', 'course', 'detail']
// Point label slots around a symbol, upper right first.
const SLOTS = [
  [1, -1],
  [1, 1],
  [-1, -1],
  [-1, 1],
  [1, 0],
  [-1, 0],
  [0, -1],
  [0, 1],
]
// Falls keep their names beside the symbol the water layer draws.
const SYMBOL = { peak: 5, pass: 5, locality: 2.5, facility: 4, fall: 5 }

// One entry per place: entries of one name within 150 m merge, and a region
// or locality merges into the feature it is named for within 10 km. The
// merged entry takes the better rank.
export function gazetteerNames(gazetteer = []) {
  const byName = new Map(),
    out = []
  for (const g of gazetteer) {
    const list = byName.get(g.name) ?? []
    byName.set(g.name, list)
    const vague = (o) => VAGUE.includes(o.class)
    const twin = list.find((o) => Math.hypot(o.x - g.x, o.z - g.z) < (vague(o) || vague(g) ? 1e4 : 150))
    if (!twin) list.push(out[out.push({ ...g }) - 1])
    else if (vague(twin) && !vague(g)) Object.assign(twin, g, { rank: Math.min(g.rank, twin.rank) })
    else twin.rank = Math.min(g.rank, twin.rank)
  }
  return out
}

// How much larger a lake's name letters, from its long axis on screen.
function lakeScale(lake, xy) {
  if (!lake) return 1
  const dx = (Math.cos(lake.angle) * lake.length) / 2,
    dz = (Math.sin(lake.angle) * lake.length) / 2
  const [u0, v0] = xy(lake.x - dx, lake.z - dz),
    [u1, v1] = xy(lake.x + dx, lake.z + dz)
  const { from, to, max } = lakeGrowth
  const f = Math.max(0, Math.min(1, (Math.hypot(u1 - u0, v1 - v0) - from) / (to - from)))
  return 1 + (max - 1) * f
}

// A lake's long axis from the cover grid: centre, angle in radians from east
// toward south, length in metres and elongation. Null off the water.
const axes = new Map()
export function lakeAxis(grid, g) {
  if (axes.has(g)) return axes.get(g)
  const S = 100,
    seen = new Set(),
    stack = [[0, 0]],
    cells = []
  while (stack.length && cells.length < 6000) {
    const [i, j] = stack.pop(),
      key = i * 1e5 + j
    if (seen.has(key)) continue
    seen.add(key)
    if (cover(grid, g.x + i * S, g.z + j * S) !== 3) continue
    cells.push([i, j])
    stack.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1])
  }
  let axis = null
  if (cells.length > 3) {
    const n = cells.length
    const mx = cells.reduce((s, c) => s + c[0], 0) / n,
      mz = cells.reduce((s, c) => s + c[1], 0) / n
    let a = 0,
      b = 0,
      d = 0
    for (const [i, j] of cells) {
      a += (i - mx) ** 2
      b += (i - mx) * (j - mz)
      d += (j - mz) ** 2
    }
    const angle = 0.5 * Math.atan2(2 * b, a - d),
      u = Math.cos(angle),
      v = Math.sin(angle)
    const p = cells.map(([i, j]) => (i - mx) * u + (j - mz) * v)
    const mean = (a + d) / 2,
      spread = Math.hypot((a - d) / 2, b)
    axis = {
      x: g.x + mx * S,
      z: g.z + mz * S,
      angle,
      length: (Math.max(...p) - Math.min(...p) + 1) * S,
      // Ratio of the spreads along and across the axis.
      elongation: Math.sqrt((mean + spread) / Math.max(mean - spread, 1e-9)),
    }
  }
  axes.set(g, axis)
  return axis
}

// The axis-aligned box around a letter of width w and height h turned by a.
const turned = (x, y, w, h, a) => {
  const c = Math.abs(Math.cos(a)),
    s = Math.abs(Math.sin(a))
  return box(x, y, (c * w + s * h) / 2, (s * w + c * h) / 2)
}

// Rank 1 names and a focused name go before the pins, which keep clear of them.
// Label candidates for the names a view shows. state: names (gazetteerNames),
// air, focus, places (for a focused place the gazetteer lacks) and line.
export function nameCandidates(c, view, state) {
  const { xy, w, h, band } = view
  const { air, focus, line } = state
  const rank = BAND_RANK[band] ?? 4,
    close = CLOSE.includes(band)
  let names = state.names ?? []
  const extra = !names.some((n) => n.name === focus) && state.places?.find((p) => p.name === focus)
  if (extra) {
    const kind = { water: 'lake', point: 'locality' }[extra.type] ?? extra.type
    names = [...names, { name: extra.name, class: kind, rank: 1, x: extra.xy[0], z: extra.xy[1] }]
  }
  const out = []
  names.forEach((g, index) => {
    const focused = g.name === focus
    if (!focused && (g.rank > rank || (air && !air.names))) return
    const stream = g.class === 'stream'
    if (stream && !(g.extent && close)) return
    const points = (g.extent ?? [[g.x, g.z]]).map((p) => xy(...p))
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1])
    if (Math.max(...xs) < -150 || Math.min(...xs) > w + 150) return
    if (Math.max(...ys) < -150 || Math.min(...ys) > h + 150) return
    const t = typeClasses[TYPE[g.class] ?? g.class]
    const area = AREA.includes(g.class)
    const lake = g.class === 'lake' && line?.grid ? lakeAxis(line.grid, g) : null
    const size = stream ? t.size - 1 : Math.round(t.size * lakeScale(lake, xy))
    const f = font(t, size),
      k = t.colour
    const text = area ? g.name.toUpperCase() : g.name
    c.font = f
    const [a, b] = xy(g.x, g.z)
    const slots = []
    // Letters along a path, the run centred at each fraction in turn.
    const onPath = (path, fractions, spacing = 1) => {
      const track = t.tracking * size * spacing
      const letters = [...text].map((ch) => ({ t: ch, w: c.measureText(ch).width + track }))
      const widths = letters.map((l) => l.w),
        total = widths.reduce((s, v) => s + v, 0),
        len = pathLength(path)
      for (const fr of fractions) {
        const at = Math.min(Math.max(fr * len, total / 2), len - total / 2)
        const pos = total <= len && along(path, widths, at)
        if (!pos) continue
        const runs = pos.map((p, j) => ({ t: letters[j].t, x: p.x, y: p.y, a: p.a, f, k }))
        const boxes = runs.map((r, j) => turned(r.x, r.y, widths[j], size * 1.1, r.a))
        slots.push({ x: runs[0].x, y: runs[0].y, runs, boxes })
      }
    }
    if (g.extent && (g.class === 'range' || stream)) {
      // A range closes up its letters to fit a short path.
      for (const spacing of [1, 0.3])
        if (!slots.length) onPath(smooth(points), [0.5, 0.35, 0.65, 0.2, 0.8], spacing)
    } else if (lake?.elongation > 2.2) {
      const dx = (Math.cos(lake.angle) * lake.length) / 2.4,
        dz = (Math.sin(lake.angle) * lake.length) / 2.4
      onPath([xy(lake.x - dx, lake.z - dz), xy(lake.x + dx, lake.z + dz)], [0.5])
    }
    if (area)
      for (const dy of [0, -1.6, 1.6])
        onPath(
          [
            [-1e4, b + dy * size],
            [1e4, b + dy * size],
          ],
          [0, -40, 40].map((dx) => (1e4 + a + dx) / 2e4),
        )
    if (!slots.length || !area) {
      // A block of one or two lines beside the symbol, or on a lake or glacier first.
      const lines = [{ t: text, f, k, size }]
      const e = t.elevation
      if (close && g.class === 'peak' && g.elev != null)
        lines.push({
          t: height(g.elev),
          f: font(t, size * e.scale, e.weight),
          k: e.colour,
          size: size * e.scale,
        })
      const widths = lines.map((l) => ((c.font = l.f), c.measureText(l.t).width))
      const bw = Math.max(...widths) + 2,
        bh = lines.reduce((s, l) => s + l.size * 1.15, 0)
      const r = SYMBOL[g.class] ?? 0
      const centre = lake ? xy(lake.x, lake.z) : [a, b]
      // The eight slots close to the symbol, then a step further out.
      for (const [sx, sy, far = 0] of [...(r ? [] : [[0, 0]]), ...SLOTS, ...SLOTS.map((s) => [...s, 9])]) {
        const gap = (r || 3) + 2 + far,
          diag = sx && sy ? 0.6 : 1
        const cx = (r ? a : centre[0]) + sx * (gap * diag + bw / 2),
          cy = (r ? b : centre[1]) + sy * (gap * diag + bh / 2)
        let y = cy - bh / 2
        const runs = lines.map((l) => {
          y += l.size * 1.15
          return { t: l.t, x: cx, y: y - l.size * 0.575, f: l.f, k: l.k }
        })
        const boxes = [box(cx, cy, bw / 2, bh / 2)]
        if (r) boxes.push({ ...box(a, b, r + 1), s: 1 })
        slots.push({ x: cx, y: cy, runs, boxes })
      }
    }
    out.push({
      class: 'place',
      named: true,
      priority: focused ? 4 : (g.rank < 2 ? 3 : 1) - (g.rank * 16 + ORDER.indexOf(g.class)) / 1000,
      anchor: [a, b],
      force: focused,
      inset: 2,
      slots,
      g,
      area,
      symbol: SYMBOL[g.class] && g.class,
      index,
    })
  })
  return out
}
