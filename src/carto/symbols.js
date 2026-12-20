// Point symbols (#286): one family of drawn paths, never Unicode glyphs.
//
// Every symbol is drawn on a 16 unit grid centred on its point, scaled to a
// size in CSS pixels (the side of the box), and keeps inside that box. Base
// map symbols share one line weight (`marks.stroke`) and sit on a light halo
// `marks.casing` px wide; game symbols share `marks.gameStroke` and sit on an
// ink casing. Colours come from style.js only. The maps, the 3D scout and the
// map key all draw through symbol(), so a symbol looks the same everywhere.
import { divides, facilityMark, falls, game, labels, marks, pads } from './style.js'

const TAU = 2 * Math.PI

// Paths, in grid units about x, y at u px per unit.
function poly(c, x, y, u, pts, close = true) {
  c.moveTo(x + pts[0][0] * u, y + pts[0][1] * u)
  for (let i = 1; i < pts.length; i++) c.lineTo(x + pts[i][0] * u, y + pts[i][1] * u)
  if (close) c.closePath()
}
function circle(c, x, y, u, r, cx = 0, cy = 0) {
  c.moveTo(x + (cx + r) * u, y + cy * u)
  c.arc(x + cx * u, y + cy * u, r * u, 0, TAU)
}
const square = (c, x, y, u, a, b = a) =>
  poly(c, x, y, u, [
    [-a, -b],
    [a, -b],
    [a, b],
    [-a, b],
  ])

// Paints. A filled shape gets its casing as a stroke under the fill; a line
// gets a wider stroke under it.
function fill(c, colour, casing = marks.halo, width = 2 * marks.casing) {
  c.lineJoin = 'round'
  c.strokeStyle = casing
  c.lineWidth = width
  c.stroke()
  c.fillStyle = colour
  c.fill()
}
function line(c, colour, width = marks.stroke, casing = marks.halo) {
  c.lineJoin = c.lineCap = 'round'
  c.strokeStyle = casing
  c.lineWidth = width + 2 * marks.casing
  c.stroke()
  c.strokeStyle = colour
  c.lineWidth = width
  c.stroke()
}
// A game disc: ink inside a coloured ring, on an ink casing.
function disc(c, x, y, u, r, ring, inside = game.ink) {
  c.beginPath()
  circle(c, x, y, u, r)
  c.fillStyle = inside
  c.fill()
  line(c, ring, marks.gameStroke, game.ink)
}

// Facilities: a quiet NPS-like set in one grey.
function facility(kind) {
  return (c, x, y, u) => {
    c.beginPath()
    let hollow = false
    if (kind === 'visitor-centre') square(c, x, y, u, 5)
    else if (kind === 'lodge' || kind === 'chalet') {
      poly(c, x, y, u, [
        [-5, 5],
        [-5, -0.5],
        [0, -6],
        [5, -0.5],
        [5, 5],
      ])
      hollow = kind === 'chalet'
    } else if (kind === 'ranger-station')
      poly(c, x, y, u, [
        [0, -6.5],
        [6.5, 0],
        [0, 6.5],
        [-6.5, 0],
      ])
    else if (kind === 'headquarters') {
      square(c, x, y, u, 5)
      hollow = true
    } else if (kind === 'entrance') square(c, x, y, u, 6.5, 2.3)
    else circle(c, x, y, u, kind === 'store' ? 4.5 : 3.5)
    if (hollow) line(c, facilityMark.fill, marks.stroke * 0.85)
    else fill(c, facilityMark.fill, facilityMark.edge, 2 * marks.casing * 0.8)
  }
}

// Landing pads: a dark disc in a light ring, told apart by what is inside.
function pad(inside) {
  return (c, x, y, u) => {
    c.beginPath()
    circle(c, x, y, u, 7)
    c.fillStyle = pads.fill
    c.fill()
    c.strokeStyle = pads.edge
    c.lineWidth = 2
    c.stroke()
    c.beginPath()
    inside(c, x, y, u)
  }
}
const padMark = (c) => {
  c.lineCap = c.lineJoin = 'round'
  c.strokeStyle = pads.edge
  c.lineWidth = 1.6
  c.stroke()
}

// id -> { size, draw(c, x, y, u) }. Sizes name marks.sizes.
const DEFS = {
  peak: {
    size: 'small',
    draw(c, x, y, u) {
      c.beginPath()
      poly(c, x, y, u, [
        [0, -6.5],
        [7, 5.5],
        [-7, 5.5],
      ])
      fill(c, labels.symbol)
    },
  },
  // Two arcs back to back, as on NPS and USGS sheets.
  pass: {
    size: 'medium',
    draw(c, x, y, u) {
      c.beginPath()
      const a = 0.75,
        r = 8,
        d = 11
      c.moveTo(x + (-d + r * Math.cos(-a)) * u, y + r * Math.sin(-a) * u)
      c.arc(x - d * u, y, r * u, -a, a)
      c.moveTo(x + (d + r * Math.cos(Math.PI - a)) * u, y + r * Math.sin(Math.PI - a) * u)
      c.arc(x + d * u, y, r * u, Math.PI - a, Math.PI + a)
      line(c, labels.symbol)
    },
  },
  place: {
    size: 'small',
    draw(c, x, y, u) {
      c.beginPath()
      circle(c, x, y, u, 3.2)
      fill(c, labels.symbol)
    },
  },
  // A lip with three falling strokes.
  fall: {
    size: 'medium',
    draw(c, x, y, u) {
      c.beginPath()
      poly(
        c,
        x,
        y,
        u,
        [
          [-7, -4],
          [7, -4],
        ],
        false,
      )
      for (const dx of [-4.2, 0, 4.2])
        poly(
          c,
          x,
          y,
          u,
          [
            [dx, -4],
            [dx, dx ? 4.5 : 6.5],
          ],
          false,
        )
      line(c, falls.colour, falls.width)
    },
  },
  'visitor-centre': { size: 'small', draw: facility('visitor-centre') },
  lodge: { size: 'small', draw: facility('lodge') },
  chalet: { size: 'small', draw: facility('chalet') },
  'ranger-station': { size: 'small', draw: facility('ranger-station') },
  headquarters: { size: 'small', draw: facility('headquarters') },
  entrance: { size: 'small', draw: facility('entrance') },
  store: { size: 'small', draw: facility('store') },
  // Triple Divide Peak: a ring round the summit.
  'triple-divide': {
    size: 'large',
    draw(c, x, y, u) {
      c.beginPath()
      circle(c, x, y, u, 7.4)
      line(c, divides.triple.colour, marks.stroke, divides.halo)
    },
  },
  // Start: a ring, finish: a chequered square, both acid on ink.
  start: {
    size: 'medium',
    draw(c, x, y, u) {
      disc(c, x, y, u, 6, game.acid)
    },
  },
  finish: {
    size: 'medium',
    draw(c, x, y, u) {
      c.beginPath()
      square(c, x, y, u, 5.6)
      c.fillStyle = game.ink
      c.fill()
      line(c, game.acid, marks.gameStroke, game.ink)
      c.beginPath()
      square(c, x - 2.8 * u, y - 2.8 * u, u, 2.8)
      square(c, x + 2.8 * u, y + 2.8 * u, u, 2.8)
      c.fillStyle = game.acid
      c.fill()
    },
  },
  // A shooting range: a target, an orange ring and bull on ink.
  range: {
    size: 'large',
    draw(c, x, y, u) {
      disc(c, x, y, u, 6, game.orange)
      c.beginPath()
      circle(c, x, y, u, 2.4)
      c.fillStyle = game.orange
      c.fill()
    },
  },
  // A tick for a course already run.
  check: {
    size: 'medium',
    draw(c, x, y, u) {
      c.beginPath()
      poly(
        c,
        x,
        y,
        u,
        [
          [-5.5, 0.5],
          [-1.8, 4.5],
          [5.8, -4.5],
        ],
        false,
      )
      line(c, game.acid, marks.gameStroke, game.ink)
    },
  },
  // Base: an H. Drop: a centre dot. Pickup: a tick.
  'pad-base': {
    size: 'large',
    draw: pad((c, x, y, u) => {
      poly(
        c,
        x,
        y,
        u,
        [
          [-2.8, -3.8],
          [-2.8, 3.8],
        ],
        false,
      )
      poly(
        c,
        x,
        y,
        u,
        [
          [2.8, -3.8],
          [2.8, 3.8],
        ],
        false,
      )
      poly(
        c,
        x,
        y,
        u,
        [
          [-2.8, 0],
          [2.8, 0],
        ],
        false,
      )
      padMark(c)
    }),
  },
  'pad-drop': {
    size: 'large',
    draw: pad((c, x, y, u) => {
      circle(c, x, y, u, 2)
      c.fillStyle = pads.edge
      c.fill()
    }),
  },
  'pad-pickup': {
    size: 'large',
    draw: pad((c, x, y, u) => {
      poly(
        c,
        x,
        y,
        u,
        [
          [-3.6, 0.2],
          [-1.2, 2.8],
          [3.8, -2.8],
        ],
        false,
      )
      padMark(c)
    }),
  },
  // The destination: two acid rings and an acid centre.
  'pad-target': {
    size: 'large',
    draw(c, x, y, u) {
      for (const r of [7, 4.9]) {
        c.beginPath()
        circle(c, x, y, u, r)
        c.fillStyle = pads.fill
        c.fill()
        c.strokeStyle = pads.target
        c.lineWidth = 2
        c.stroke()
      }
      c.beginPath()
      circle(c, x, y, u, 1.6)
      c.fillStyle = pads.target
      c.fill()
    },
  },
  // Course features on the course map (#288) and the ski minimap (#290): a jump's kicker as a ramp, and
  // the three fork types as a cyan disc with a shape that parts them without
  // colour: a double chevron for a shortcut, a ramp under an arc for air, a
  // level bar for a safe line.
  jump: {
    size: 'medium',
    draw(c, x, y, u) {
      c.beginPath()
      poly(c, x, y, u, [
        [-6.5, 4.5],
        [6.5, 4.5],
        [6.5, -4.5],
      ])
      fill(c, game.acid, game.ink, marks.gameStroke + 2 * marks.casing)
    },
  },
  'fork-shortcut': {
    size: 'medium',
    draw(c, x, y, u) {
      disc(c, x, y, u, 6.5, game.cyan)
      c.beginPath()
      poly(
        c,
        x,
        y,
        u,
        [
          [-3.6, -3],
          [-0.6, 0],
          [-3.6, 3],
        ],
        false,
      )
      poly(
        c,
        x,
        y,
        u,
        [
          [0.4, -3],
          [3.4, 0],
          [0.4, 3],
        ],
        false,
      )
      line(c, game.cyan, 1.4, game.ink)
    },
  },
  'fork-air': {
    size: 'medium',
    draw(c, x, y, u) {
      disc(c, x, y, u, 6.5, game.cyan)
      c.beginPath()
      poly(c, x, y, u, [
        [-3.8, 3],
        [0.6, 3],
        [0.6, 0.4],
      ])
      c.fillStyle = game.cyan
      c.fill()
      c.beginPath()
      c.arc(x + 1.6 * u, y + 1.4 * u, 3 * u, Math.PI * 1.15, Math.PI * 1.85)
      line(c, game.cyan, 1.2, game.ink)
    },
  },
  'fork-safe': {
    size: 'medium',
    draw(c, x, y, u) {
      disc(c, x, y, u, 6.5, game.cyan)
      c.beginPath()
      poly(
        c,
        x,
        y,
        u,
        [
          [-3.5, -1.4],
          [3.5, -1.4],
        ],
        false,
      )
      poly(
        c,
        x,
        y,
        u,
        [
          [-3.5, 1.6],
          [3.5, 1.6],
        ],
        false,
      )
      line(c, game.cyan, 1.4, game.ink)
    },
  },
}

export const SYMBOL_IDS = Object.keys(DEFS)

// The default size of a symbol in CSS pixels.
export const sizeOf = (id) => marks.sizes[DEFS[id].size]

// The size that puts a pad's ring (7 of 16 units) at `radius` px.
export const padSize = (radius) => (radius * marks.grid) / 7

// Draws symbol `id` centred on x, y, `size` px across. Leaves the context's
// state as it found it.
export function symbol(c, id, x, y, size = sizeOf(id)) {
  const def = DEFS[id]
  if (!def) throw new Error('unknown symbol ' + id)
  c.save()
  def.draw(c, x, y, size / marks.grid)
  c.restore()
}
