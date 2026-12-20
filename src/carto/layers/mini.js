// The track-up ski minimap's layers (#290): the course ahead and behind, the
// forks by kind, tree wells near the line, the features ahead, the field, the
// skier, a north pointer on the rim and a progress strip down the left side.
//
// The view may be rotated, so points go through view.xy and every mark and
// letter is drawn upright in screen space. Sizes are CSS pixels.
import { along, dot, stroke } from '../draw.js'
import { mark } from '../keys.js'
import { courseMarks, nextMarks } from '../minimap.js'
import { skiMini as style, typeClasses } from '../style.js'
import { font } from '../text.js'
import { symbol } from '../symbols.js'
import { bounds } from '../vectors.js'

// Course points are 2 m apart; the lines use every other one.
const STRIDE = 2
const inside = (box, x, z) => x >= box.l && x <= box.r && z >= box.t && z <= box.b

// Adds the stretch of the course from distance a to b that is on the map to
// the current path, starting a new run wherever it re-enters.
function trace(c, view, l, a, b, box) {
  const pts = l.pts
  let open = false
  const add = (x, z) => {
    if (!inside(box, x, z)) {
      open = false
      return
    }
    const [u, v] = view.xy(x, z)
    if (open) c.lineTo(u, v)
    else c.moveTo(u, v)
    open = true
  }
  const first = l.at(a)
  add(first.x, first.z)
  const i0 = Math.ceil(a / 2 / STRIDE) * STRIDE,
    i1 = Math.min(pts.length - 1, Math.floor(b / 2))
  for (let i = Math.max(i0, 0); i <= i1; i += STRIDE) add(pts[i].x, pts[i].z)
  const last = l.at(b)
  add(last.x, last.z)
}

// Off-piste forks ahead, dashed by kind.
export const miniForks = {
  name: 'mini forks',
  keys: ['fork'],
  draw(c, view, state) {
    const { line: l, distance } = state
    const box = bounds(view, 10)
    const { colour, casing, width, dash } = style.fork
    for (const g of l.glades) {
      if (g.exit < distance - style.behind) continue
      c.beginPath()
      let open = false,
        any = false
      for (let d = g.enter; d <= g.exit; d += 4) {
        const p = along(l, d, g.offset(d))
        if (!inside(box, p.x, p.z)) {
          open = false
          continue
        }
        const [u, v] = view.xy(p.x, p.z)
        if (open) c.lineTo(u, v)
        else c.moveTo(u, v)
        open = any = true
      }
      if (!any) continue
      stroke(c, casing, width + 2)
      stroke(c, colour, width, dash[g.type] ?? dash.safe)
      mark(state, 'fork')
    }
  },
}

// Snow tree wells on the map, on off-piste courses.
export const miniTrees = {
  name: 'mini trees',
  when: (view, { line }) => !!line.snow,
  keys: ['tree-well'],
  draw(c, view, state) {
    const box = bounds(view, 4)
    const { fill, edge, min } = style.tree
    let any = false
    for (const t of state.line.snow.trees) {
      if (!inside(box, t.wx, t.wz)) continue
      const [u, v] = view.xy(t.wx, t.wz)
      dot(c, u, v, Math.max(min, t.radius * view.k), fill, edge, 0.8)
      any = true
    }
    if (any) mark(state, 'tree-well')
  },
}

// The course: the part skied in the light course colour, the rest in acid,
// both on an ink casing. The compact map draws only what lies ahead.
export const miniLine = {
  name: 'mini course',
  keys: ['race-line', 'ski-course'],
  draw(c, view, state) {
    const { line: l, distance, compact } = state
    const d = Math.min(distance, l.length)
    const box = bounds(view, 12)
    const { line } = style
    if (!compact && d > 0) {
      c.beginPath()
      trace(c, view, l, 0, d, box)
      stroke(c, style.colour.casing, line.behind + 2 * line.casing)
      stroke(c, style.colour.behind, line.behind)
      mark(state, 'ski-course')
    }
    if (d < l.length) {
      const width = compact ? line.compact : line.ahead
      c.beginPath()
      trace(c, view, l, d, l.length, box)
      stroke(c, style.colour.casing, width + 2 * line.casing)
      stroke(c, style.colour.ahead, width)
      mark(state, 'race-line')
    }
  },
}

// Ranges, jumps and the finish ahead with the shared symbols; the compact map
// only the next two on the main line.
export const miniMarks = {
  name: 'mini features',
  keys: ['range', 'jump', 'finish'],
  draw(c, view, state) {
    const { line: l, distance, compact } = state
    const list = compact ? nextMarks(l, distance, 2) : courseMarks(l)
    const sizes = style.symbols
    // Furthest first, so the next feature draws on top.
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i]
      if (m.kind === 'fork' || m.d < distance - 4) continue
      const [u, v] = view.xy(m.x, m.z)
      if (!view.inside(u, v)) continue
      const size = m.kind === 'jump' ? (m.large ? sizes.large : sizes.jump) : sizes[m.kind]
      symbol(c, m.kind, u, v, size)
      mark(state, m.kind)
    }
  },
}

// The rest of a heat's field: crew-colour dots on a dark rim. The rider just
// ahead carries a triangle pointing up the course, the one just behind a
// triangle pointing down it.
export const miniField = {
  name: 'mini field',
  keys: ['rival'],
  draw(c, view, state) {
    const { line: l, distance, others = [] } = state
    if (!others.length) return
    let ahead = null,
      behind = null
    for (const o of others) {
      const gap = o.d - distance
      if (gap > 0 && (!ahead || gap < ahead.d - distance)) ahead = o
      if (gap <= 0 && (!behind || gap > behind.d - distance)) behind = o
    }
    const { rim, radius, width, mark: size } = style.rival
    // Furthest from the skier first, so the nearest riders stay on top.
    const order = others.slice().sort((a, b) => Math.abs(b.d - distance) - Math.abs(a.d - distance))
    let any = false
    for (const o of order) {
      const q = along(l, Math.min(o.d, l.length), o.lateral)
      const [u, v] = view.xy(q.x, q.z)
      if (!view.inside(u, v)) continue
      any = true
      if (o === ahead || o === behind) {
        const s = o === ahead ? -1 : 1
        c.beginPath()
        c.moveTo(u, v + s * size)
        c.lineTo(u + size * 0.92, v - s * size * 0.62)
        c.lineTo(u - size * 0.92, v - s * size * 0.62)
        c.closePath()
        c.lineJoin = 'round'
        c.fillStyle = o.colour
        c.fill()
        stroke(c, rim, width)
      } else dot(c, u, v, radius, o.colour, rim, width)
    }
    if (any) mark(state, 'rival')
  },
}

// The skier: a blue dot on a white rim, over everything on the course.
export const miniSkier = {
  name: 'mini skier',
  keys: ['here'],
  draw(c, view, state) {
    const { line: l, distance, lateral } = state
    const p = along(l, Math.min(distance, l.length), lateral)
    const { fill, edge, radius, rim } = style.skier
    dot(c, ...view.xy(p.x, p.z), radius, fill, edge, rim)
    mark(state, 'here')
  },
}

// A north pointer on the rim of a rotated map: an ink disc with an upright N
// where a line from the centre towards north meets the inset frame.
export const miniNorth = {
  name: 'north',
  when: (view) => !!view.rotation,
  keys: [],
  draw(c, view, state) {
    const { radius, inset, fill, letter, size } = style.north
    const strip = style.strip
    const a = view.angle(0)
    const dx = Math.sin(a),
      dy = -Math.cos(a)
    // Clear of the progress strip on the left.
    const left = state.compact ? inset : strip.x + strip.width + radius + 4
    const hw = dx < 0 ? view.w / 2 - left : view.w / 2 - inset,
      hh = view.h / 2 - inset
    const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity)
    const u = view.w / 2 + dx * t,
      v = view.h / 2 + dy * t
    // A tick from the disc outwards, so the pointer reads as a direction.
    c.beginPath()
    c.moveTo(u + dx * (radius + 3.5), v + dy * (radius + 3.5))
    c.lineTo(u + dx * radius - dy * 3.2, v + dy * radius + dx * 3.2)
    c.lineTo(u + dx * radius + dy * 3.2, v + dy * radius - dx * 3.2)
    c.closePath()
    c.fillStyle = fill
    c.fill()
    dot(c, u, v, radius, fill, letter, 1)
    c.font = font(typeClasses.game, size)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = letter
    c.fillText('N', u, v + 0.5)
    c.textBaseline = 'alphabetic'
  },
}

// The whole course as a thin strip down the left edge, start at the bottom:
// the part skied in acid, the ranges in orange and the skier in white.
export const miniStrip = {
  name: 'mini progress',
  keys: ['range'],
  draw(c, view, state) {
    const { line: l, distance } = state
    const { x, width, inset, track, done, range, skier } = style.strip
    const top = inset,
      bottom = view.h - inset,
      span = bottom - top
    const y = (d) => bottom - (Math.min(Math.max(d, 0), l.length) / l.length) * span
    c.fillStyle = track
    c.fillRect(x - 1, top - 1, width + 2, span + 2)
    c.fillStyle = done
    c.fillRect(x, y(distance), width, bottom - y(distance))
    c.fillStyle = range
    for (const d of l.ranges) c.fillRect(x - 1, y(d) - 1.5, width + 2, 3)
    if (l.ranges.length) mark(state, 'range')
    c.fillStyle = skier
    c.fillRect(x - 2, y(distance) - 1.5, width + 4, 3)
  },
}
