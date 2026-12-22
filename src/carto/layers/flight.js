// Flight map layers (#291, #292, #293): the terrain awareness tint, the
// chart's stepped height tints and maximum elevation figures, range rings and
// the rim compass, the route with its turn points and legs, approach lines,
// pad heights, spot and pass heights, valley names, the bearing ruler and the
// chart's scale bar with flying time. Rasters go through state.surface(w, h),
// a canvas the caller makes; without it (node tests) the tints are left out.
import { elevation } from '../../terrain.js'
import { FAST, ORDINARY } from '../../flight-motion.js'
import { dropFor, pickupFor, sites as allSites, RING_RADIUS } from '../../flight-sites.js'
import { stroke } from '../draw.js'
import { layout } from '../layout.js'
import { flightPlate } from './furniture.js'
import { bearing, clock, degrees, offRoute, routeLegs } from '../flight-view.js'
import {
  heightBlock,
  heightPyramid,
  highest,
  MEF_SIZE,
  mefOrigin,
  mefSquare,
  stepCells,
  tawsCells,
} from '../heights.js'
import { mark } from '../keys.js'
import { flight as tokens, game, labels, legacy, rgb, sheet } from '../style.js'
import { padSize, symbol } from '../symbols.js'
import { box, font } from '../text.js'
import {
  distance as km,
  height as heightText,
  heightNumber,
  heightUnit,
  rate,
  roundLengths,
  usUnits,
} from '../units.js'
import { toWorld } from '../vectors.js'

const TAU = 2 * Math.PI

// RGBA packed for a little-endian Uint32Array view of ImageData.
function packed(hex, alpha) {
  const [r, g, b] = rgb(hex)
  return ((Math.round(alpha * 255) << 24) | (b << 16) | (g << 8) | r) >>> 0
}
// Classes 0 to 2, and 3 for the denser cells of red's diagonal stripes, so
// red also differs from amber by pattern.
const TAWS_RGBA = [
  0,
  packed(tokens.taws.amber, tokens.taws.alpha.amber),
  packed(tokens.taws.red, tokens.taws.alpha.red),
  packed(tokens.taws.red, tokens.taws.alpha.stripe),
]
const STEP_RGBA = tokens.steps.colours.map((c) => packed(c, tokens.steps.alpha))

// A cached raster of n by m cells, rebuilt only when `key` changes.
function raster(state, name, key, n, m, classes, colours) {
  const make = state.surface,
    cache = state.cache
  if (!make || !cache || !n || !m) return null
  let r = cache[name]
  if (r?.key === key) return r.canvas
  if (!r || r.canvas.width !== n || r.canvas.height !== m) r = cache[name] = { canvas: make(n, m) }
  const ctx = r.canvas?.getContext?.('2d')
  const image = ctx?.createImageData?.(n, m)
  if (!image?.data) return null
  const px = new Uint32Array(image.data.buffer)
  for (let i = 0; i < classes.length; i++) px[i] = colours[classes[i]]
  ctx.putImageData(image, 0, 0)
  r.key = key
  return r.canvas
}

// Draws an image over the world box x0, z0, width wm, height hm.
export function drawWorld(c, view, image, x0, z0, wm, hm) {
  c.save()
  toWorld(c, view)
  c.imageSmoothingEnabled = true
  c.drawImage(image, x0, z0, wm, hm)
  c.restore()
}

// The block of low-resolution heights a view needs, shared by the layers of one draw.
function block(view, state, cells) {
  const grid = state.grid
  if (!grid) return null
  const key = 'block' + cells
  return (state.out[key] ??= heightBlock(heightPyramid(grid), view, cells))
}

function striped(classes, { i0, j0, n }) {
  const out = new Uint8Array(classes)
  for (let k = 0; k < out.length; k++)
    if (out[k] === 2 && (i0 + (k % n) + j0 + Math.floor(k / n)) % 3 === 0) out[k] = 3
  return out
}

// Terrain awareness: amber within 150 m below the aircraft, red at or above it.
export const taws = {
  name: 'terrain awareness',
  // Parked on a pad every slope round it is above the skids: the tint waits for takeoff.
  when: (view, state) => !!state.air && !!state.grid && !state.air.parked,
  keys: ['taws-amber', 'taws-red'],
  draw(c, view, state) {
    const b = block(view, state, state.tawsCells ?? 160)
    const alt = state.air.flight.y
    const classes = tawsCells(b, alt)
    if (classes.includes(1)) mark(state, 'taws-amber')
    if (classes.includes(2)) mark(state, 'taws-red')
    state.out.taws = { block: b, classes }
    const { level, i0, j0, n, m } = b
    const key = [level.cell, i0, j0, n, m, Math.round(alt / 5)].join()
    const image = raster(state, 'taws', key, n, m, striped(classes, b), TAWS_RGBA)
    if (image)
      drawWorld(
        c,
        view,
        image,
        level.x + i0 * level.cell,
        level.z + j0 * level.cell,
        n * level.cell,
        m * level.cell,
      )
  },
}

// The flight chart's five height steps, from valley green-grey to white.
export const heightSteps = {
  name: 'height steps',
  when: (view, state) => !!state.grid,
  keys: ['height-steps'],
  draw(c, view, state) {
    mark(state, 'height-steps')
    const b = block(view, state, Math.ceil(Math.max(view.w, view.h)))
    const { level, i0, j0, n, m } = b
    const key = [level.cell, i0, j0, n, m].join()
    let image = state.cache?.steps?.key === key ? state.cache.steps.canvas : null
    if (!image)
      image = raster(state, 'steps', key, n, m, stepCells(state.grid, b, tokens.steps.limits), STEP_RGBA)
    if (image)
      drawWorld(
        c,
        view,
        image,
        level.x + i0 * level.cell,
        level.z + j0 * level.cell,
        n * level.cell,
        m * level.cell,
      )
  },
}

// Where a figure of half size `rx` by `ry` goes in its square's visible part [l, t, r, b]: the
// centre, or the nearest of a lattice of spots clear of `solid` and `soft`, then of `solid`
// alone. Null when the scale bar takes the whole square.
export function figureSpot([l, t, r, b], rx, ry, solid, soft) {
  const cx = (l + r) / 2,
    cy = (t + b) / 2,
    w = Math.max(0, (r - l) / 2 - rx - 6),
    h = Math.max(0, (b - t) / 2 - ry - 6)
  const spots = []
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) spots.push([(i * w) / 4, (j * h) / 4])
  spots.sort((p, q) => Math.hypot(...p) - Math.hypot(...q))
  const clear = (x, y, boxes) =>
    !boxes.some(
      (q) =>
        x - rx - 2 < (q.r ?? q.right ?? Infinity) &&
        x + rx + 2 > (q.l ?? q.left ?? -Infinity) &&
        y - ry - 2 < (q.b ?? q.bottom ?? Infinity) &&
        y + ry + 2 > (q.t ?? q.top ?? -Infinity),
    )
  const free = spots.filter(([dx, dy]) => clear(cx + dx, cy + dy, solid))
  const spot = free.find(([dx, dy]) => clear(cx + dx, cy + dy, soft)) ?? free[0]
  return spot && [cx + spot[0], cy + spot[1]]
}

// Maximum elevation figures: the highest ground in each 10 km UTM square,
// rounded up to 100 m, or 100 ft, in thousands and hundreds as aeronautical charts print them.
export const mef = {
  name: 'maximum elevation figures',
  bands: ['park', 'district', 'valley'],
  when: (view, state) => !!state.grid,
  keys: ['mef'],
  draw(c, view, state) {
    // Double the square on a narrow screen so the figures keep clear of the names.
    let side = tokens.mefSquare[view.band] ?? MEF_SIZE
    while (side * view.k < tokens.mefSpacing && side < 4 * MEF_SIZE) side *= 2
    const [ox, oz] = mefOrigin(side)
    const [l, t] = view.inverse(0, 0),
      [r, b] = view.inverse(view.w, view.h)
    if (side * view.k < 48) return
    const big = tokens.mef,
      small = Math.round(big.size * 0.62)
    c.textBaseline = 'alphabetic'
    const figures = (state.out.mef = [])
    // Figures keep off the scale bar, and where their square leaves room off the panels, the
    // pins and the names too.
    const solid = [flightPlate(view)],
      soft = [...(state.exclude?.place ?? [])]
    if (state.pinMode === 'chart') {
      const placed = layout(view, state, c)
      for (const p of placed.pins) soft.push(box(p.x, p.y, p.size + 2))
      for (const p of placed.places) soft.push(...p.boxes)
    }
    for (let j = Math.floor((t - oz) / side); j <= Math.floor((b - oz) / side); j++)
      for (let i = Math.floor((l - ox) / side); i <= Math.floor((r - ox) / side); i++) {
        const sq = mefSquare(state.grid, i, j, side)
        if (!sq) continue
        // Centre of the square's visible part, kept off its edges.
        const [x0, y0] = view.xy(sq.x, sq.z),
          [x1, y1] = view.xy(sq.x + side, sq.z + side)
        if (Math.min(view.w, x1) - Math.max(0, x0) < 40 || Math.min(view.h, y1) - Math.max(0, y0) < 34)
          continue
        const figure = usUnits() ? Math.ceil(sq.top / heightUnit() / 100) : sq.mef / 100
        const thousands = String(Math.floor(figure / 10)),
          hundreds = String(figure % 10)
        c.font = font(big)
        const a = c.measureText(thousands)?.width ?? 0
        c.font = font(big, small)
        const bw = c.measureText(hundreds)?.width ?? 0
        const at = figureSpot(
          [Math.max(0, x0), Math.max(0, y0), Math.min(view.w, x1), Math.min(view.h, y1)],
          (a + bw + 1) / 2,
          big.size / 2,
          solid,
          soft,
        )
        if (!at) continue
        figures.push(sq)
        mark(state, 'mef')
        const x = at[0] - (a + bw + 1) / 2,
          y = at[1] + big.size * 0.35
        c.lineJoin = 'round'
        c.strokeStyle = sheet.halo
        c.lineWidth = 3
        c.fillStyle = big.colour
        c.textAlign = 'left'
        c.font = font(big)
        c.strokeText(thousands, x, y)
        c.fillText(thousands, x, y)
        c.font = font(big, small)
        c.strokeText(hundreds, x + a + 1, y - big.size * 0.38)
        c.fillText(hundreds, x + a + 1, y - big.size * 0.38)
      }
  },
}

function text(c, t, words, x, y, align = 'center', size = t.size) {
  c.font = font(t, size)
  c.textAlign = align
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.strokeStyle = sheet.halo
  c.lineWidth = 3
  c.strokeText(words, x, y)
  c.fillStyle = t.colour
  c.fillText(words, x, y)
}

// Range rings about the aircraft at a round distance that fits the view,
// each with its distance printed on it.
export function ringStep(span) {
  const steps = roundLengths().filter((r) => r >= 400 && r <= 17000)
  return steps.reverse().find((r) => r <= span * 0.3) ?? steps.at(-1)
}
export const rings = {
  name: 'range rings',
  when: (view, state) => !!state.air,
  keys: ['range-ring'],
  draw(c, view, state) {
    const { flight } = state.air
    const [x, y] = view.xy(flight.x, flight.z)
    const span = Math.min(view.w, view.h) / view.k
    const step = ringStep(span)
    const drawn = (state.out.rings = [])
    for (const r of [step, 2 * step]) {
      const px = r * view.k
      if (px > Math.hypot(view.w, view.h) / 2) break
      c.beginPath()
      c.arc(x, y, px, 0, TAU)
      c.globalAlpha = tokens.ringAlpha
      stroke(c, sheet.halo, 2.6)
      stroke(c, tokens.ring, 1, [3, 3])
      c.globalAlpha = 1
      // The label sits on the ring to the lower right, clear of the nose.
      const a = Math.PI / 4
      const lx = x + px * Math.cos(a),
        ly = y + px * Math.sin(a)
      if (!state.small && view.inside(lx, ly)) text(c, tokens.spot, km(r), lx, ly)
      drawn.push({ metres: r, radius: px, label: km(r) })
      mark(state, 'range-ring')
    }
  },
}

// A compass rose round the rim: N, E, S and W and ticks every 30°, turned
// with the map; heading-up maps add an index at the top.
export const rim = {
  name: 'compass rim',
  when: (view, state) => !state.small,
  keys: [],
  draw(c, view, state) {
    const { w, h } = view
    const R = Math.min(w, h) / 2 - 1.5
    const cx = w / 2,
      cy = h / 2
    const { ink, halo, north } = tokens.rim
    c.lineCap = 'round'
    for (let deg = 0; deg < 360; deg += 30) {
      const a = view.angle((deg * Math.PI) / 180)
      const s = Math.sin(a),
        q = -Math.cos(a)
      const inner = deg % 90 ? R - 5 : R - 8
      c.beginPath()
      c.moveTo(cx + s * inner, cy + q * inner)
      c.lineTo(cx + s * R, cy + q * R)
      stroke(c, halo, 3.2)
      stroke(c, ink, 1.3)
      if (deg % 90) continue
      const letter = 'NESW'[deg / 90]
      const r = R - 15
      c.font = '700 11px ' + tokens.spot.family
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.lineWidth = 3
      c.strokeStyle = halo
      c.strokeText(letter, cx + s * r, cy + q * r)
      c.fillStyle = letter === 'N' ? north : ink
      c.fillText(letter, cx + s * r, cy + q * r)
    }
    if (view.rotation) {
      // The lubber index: a small wedge at the top, where the nose points.
      c.beginPath()
      c.moveTo(cx, 3)
      c.lineTo(cx - 5, -3)
      c.lineTo(cx + 5, -3)
      c.closePath()
      c.fillStyle = ink
      c.fill()
    }
  },
}

// Turn points and legs of the autopilot route; on the chart each leg's
// distance and bearing. A dashed bearing line to the destination shows when
// there is no route or the aircraft has left it.
export const OFF_ROUTE = 600
export const legs = {
  name: 'route legs',
  when: (view, state) => !!state.air,
  keys: ['turn-point', 'bearing-line'],
  draw(c, view, state) {
    const { flight, path, target } = state.air
    const site = dropFor(target)
    const chart = state.pinMode === 'chart'
    if (site && (!path || offRoute(path, flight.x, flight.z) > OFF_ROUTE)) {
      c.beginPath()
      c.moveTo(...view.xy(flight.x, flight.z))
      c.lineTo(...view.xy(site.x, site.z))
      stroke(c, legacy.ink, 3.5, [7, 5])
      stroke(c, legacy.acid, 1.6, [7, 5])
      mark(state, 'bearing-line')
    }
    if (!path) return
    const all = routeLegs(path)
    state.out.legs = all
    for (const [i, leg] of all.entries()) {
      if (i) {
        const [a, b] = view.xy(leg.from.x, leg.from.z)
        if (view.inside(a, b)) {
          c.beginPath()
          c.arc(a, b, state.small ? 2.5 : 3.6, 0, TAU)
          c.fillStyle = game.ink
          c.fill()
          stroke(c, game.acid, 1.6)
          mark(state, 'turn-point')
        }
      }
      if (!chart || state.small) continue
      const [mx, my] = view.xy(leg.mid.x, leg.mid.z)
      const [nx, ny] = view.xy(leg.next.x, leg.next.z)
      const [fx, fy] = view.xy(leg.from.x, leg.from.z),
        [tx, ty] = view.xy(leg.to.x, leg.to.z)
      if (Math.hypot(tx - fx, ty - fy) < 70 || !view.inside(mx, my)) continue
      // Beside the leg, on the side away from its bend.
      const dx = nx - mx,
        dy = ny - my,
        d = Math.hypot(dx, dy) || 1
      const side = 15
      text(
        c,
        tokens.data,
        km(leg.distance) + ' · ' + degrees(leg.bearing),
        mx - (dy / d) * side,
        my + (dx / d) * side,
      )
    }
  },
}

// Each pad's approach line, a short centreline along the inbound heading,
// and on the chart the pad heights, the base's name and the destination's pickup.
export const approach = {
  name: 'approach lines',
  when: (view, state) => !!state.air,
  keys: ['approach-line', 'pad-pickup'],
  draw(c, view, state) {
    const { target } = state.air
    const chart = state.pinMode === 'chart'
    const destination = dropFor(target)
    const close = !['park', 'district'].includes(view.band)
    const shown =
      chart && close ? allSites.filter((s) => s.role === 'drop') : destination ? [destination] : []
    for (const site of shown) {
      const [a, b] = view.xy(site.x, site.z)
      if (!view.inside(a, b)) continue
      const length = Math.max(26, Math.min(70, 1200 * view.k))
      const s = Math.sin(view.angle(site.heading)),
        q = -Math.cos(view.angle(site.heading))
      const r = Math.max(RING_RADIUS * view.k, 6) + 4
      c.beginPath()
      c.moveTo(a - s * r, b - q * r)
      c.lineTo(a - s * (r + length), b - q * (r + length))
      const lead = site === destination
      stroke(c, game.ink, lead ? 3.6 : 3)
      stroke(c, lead ? game.acid : legacy.white, lead ? 1.8 : 1.2, [5, 3])
      mark(state, 'approach-line')
    }
    if (!chart || !state.grid) return
    // The run in progress ends at its pickup: shown at every band.
    const pickup = pickupFor(target)
    if (pickup && view.band === 'park') {
      const [a, b] = view.xy(pickup.x, pickup.z)
      if (view.inside(a, b)) {
        symbol(c, 'pad-pickup', a, b, padSize(6))
        mark(state, 'pad-pickup')
      }
    }
    // Heights beside the destination, the base and, closer in, every pad.
    for (const site of allSites) {
      const lead = site === destination || site === pickup
      if (!lead && site.role !== 'base' && !close) continue
      const [a, b] = view.xy(site.x, site.z)
      if (!view.inside(a, b)) continue
      const height = heightText(elevation(state.grid, site.x, site.z))
      const words = site.role === 'base' ? site.name + ' · ' + height : height
      const r = Math.max(RING_RADIUS * view.k, 6)
      text(c, site.role === 'base' ? tokens.spot : tokens.data, words, a, b + r + 11)
    }
  },
}

// The highest ground in view and the passes on the route, with their heights.
export const heights = {
  name: 'spot heights',
  when: (view, state) => !!state.air && !!state.grid && !state.small,
  keys: ['spot-height', 'pass'],
  draw(c, view, state) {
    const { path } = state.air
    const b = state.out.taws?.block ?? block(view, state, 160)
    const radius = Math.min(view.w, view.h) / 2 / view.k
    const [cx, cz] = view.inverse(view.w / 2, view.h / 2)
    // The scan of the block is cached while the block and the view centre's 100 m cell hold.
    const key = [
      b.level.cell,
      b.i0,
      b.j0,
      b.n,
      b.m,
      Math.round(cx / 100),
      Math.round(cz / 100),
      Math.round(radius / 50),
    ].join()
    const memo = state.cache ?? {}
    if (memo.spot?.key !== key) memo.spot = { key, top: highest(b, cx, cz, radius * 0.92) }
    const top = memo.spot.top
    const placed = []
    if (top) {
      const [a, y] = view.xy(top.x, top.z)
      c.beginPath()
      c.arc(a, y, 2.2, 0, TAU)
      c.fillStyle = labels.symbol
      c.fill()
      stroke(c, sheet.halo, 1)
      text(c, tokens.spot, heightNumber(top.height), a, y - 9)
      placed.push([a, y])
      state.out.spot = top
      mark(state, 'spot-height')
    }
    if (!path || !state.names) return
    for (const p of passesOn(state, path)) {
      const [a, y] = view.xy(p.x, p.z)
      if (!view.inside(a, y) || placed.some(([u, v]) => Math.hypot(u - a, v - y) < 30)) continue
      symbol(c, 'pass', a, y, 11)
      text(c, tokens.spot, heightNumber(p.height), a, y + 11)
      placed.push([a, y])
      mark(state, 'pass')
    }
  },
}
const passCache = new WeakMap()
function passesOn(state, path) {
  if (passCache.has(path)) return passCache.get(path)
  const near = state.names
    .filter((g) => g.class === 'pass')
    .filter((g) => path.some((p) => (p.x - g.x) ** 2 + (p.z - g.z) ** 2 < 700 ** 2))
    .map((g) => ({ name: g.name, x: g.x, z: g.z, height: elevation(state.grid, g.x, g.z) }))
  passCache.set(path, near)
  return near
}

// The main valleys, lettered once each: the park's rank 1 regions and its main rivers.
export const VALLEYS = [
  'Lake McDonald',
  'Many Glacier',
  'North Fork',
  'Two Medicine',
  'St. Mary River',
  'Middle Fork Flathead River',
  'Belly River',
  'Waterton River',
  'Two Medicine River',
]
const valleyNames = (names) =>
  VALLEYS.map((n) => names.find((g) => g.name === n && ['region', 'stream'].includes(g.class))).filter(
    Boolean,
  )
export const valleys = {
  name: 'valley names',
  when: (view, state) => !!state.names && !state.small,
  keys: [],
  draw(c, view, state) {
    const t = tokens.valley
    const shown = new Set()
    for (const g of valleyNames(state.names)) {
      const words = g.name.replace(/ Flathead River| River$/, '').toUpperCase()
      if (shown.has(words)) continue
      const [a, b] = view.xy(g.x, g.z)
      if (a < 24 || b < 18 || a > view.w - 24 || b > view.h - 18) continue
      shown.add(words)
      if ('letterSpacing' in c) c.letterSpacing = t.tracking * t.size + 'px'
      text(c, t, words, a, b)
      if ('letterSpacing' in c) c.letterSpacing = '0px'
    }
  },
}

// A bearing and distance ruler, dragged from the aircraft or a pad.
export function measure(from, to) {
  return { distance: Math.hypot(to.x - from.x, to.z - from.z), bearing: bearing(from, to) }
}
export const ruler = {
  name: 'ruler',
  when: (view, state) => !!state.ruler,
  keys: ['ruler'],
  draw(c, view, state) {
    const { from, to } = state.ruler
    const [a, b] = view.xy(from.x, from.z),
      [u, v] = view.xy(to.x, to.z)
    c.beginPath()
    c.moveTo(a, b)
    c.lineTo(u, v)
    stroke(c, game.ink, 4.5)
    stroke(c, tokens.ruler, 2)
    for (const [x, y] of [
      [a, b],
      [u, v],
    ]) {
      c.beginPath()
      c.arc(x, y, 3.5, 0, TAU)
      c.fillStyle = tokens.ruler
      c.fill()
      stroke(c, game.ink, 1.5)
    }
    const { distance, bearing: angle } = measure(from, to)
    const words = km(distance) + ' · ' + degrees(angle)
    state.out.ruler = { distance, bearing: angle, words }
    mark(state, 'ruler')
    const t = { ...tokens.spot, colour: game.ink, size: 13 }
    text(c, t, words, Math.min(view.w - 50, Math.max(50, u)), v < 30 ? v + 18 : v - 16)
  },
}

// The chart's scale bar, with the other unit (#300) and the flying time under it.
export const flightScale = {
  name: 'flight scale',
  keys: [],
  draw(c, view) {
    const { k } = view
    const { metres: m, x, y } = flightPlate(view)
    c.beginPath()
    c.moveTo(x, y - 6)
    c.lineTo(x, y)
    c.lineTo(x + m * k, y)
    c.lineTo(x + m * k, y - 6)
    stroke(c, sheet.halo, 4)
    stroke(c, sheet.ink, 2)
    text(c, { ...tokens.spot, colour: sheet.ink }, km(m) + ' · ' + km(m, !usUnits()), x, y - 14, 'left')
    text(
      c,
      tokens.data,
      clock(m / FAST) + ' cruise · ' + clock(m / ORDINARY) + ' at ' + rate(ORDINARY, 0),
      x + 2,
      y + 11,
      'left',
    )
  },
}
