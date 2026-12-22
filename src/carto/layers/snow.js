// The snow along a descent's corridor (#288), for runs 8 to 14: ice, moguls,
// powder depth and tree wells from snowpack.sample(), the same samples the
// skier rides and the HUD names, drawn as a band with a pattern per surface
// as well as a colour.
import { along } from '../draw.js'
import { mark } from '../keys.js'
import { snowBand as style } from '../style.js'
import { depth } from '../units.js'

// The surface names the HUD uses (styleHUD in src/main.js).
export function surfaceOf(s) {
  if (s.well > 0.2) return 'well'
  if (s.ice > 0.42) return 'ice'
  if (s.moguls > 0.49) return 'moguls'
  const cm = Math.round(s.powder * 20) * 5
  return 'powder-' + style.depths.filter((d) => cm >= d).length
}
// The HUD's words for a surface sample.
export function surfaceLabel(s) {
  if (s.well > 0.2) return 'Tree well'
  if (s.ice > 0.42) return 'Ice'
  if (s.moguls > 0.49) return 'Moguls'
  if (s.powder < 0.1) return 'Packed snow'
  return 'Powder ' + depth(Math.round(s.powder * 20) * 5)
}
export const SNOW_KEYS = ['snow-ice', 'snow-moguls', 'snow-powder', 'snow-well']

// Cells along the corridor, once per course: each a quad in metres with its surface.
const STEP_D = 4,
  STEP_X = 3
const cells = new WeakMap()
export function snowCells(line) {
  if (cells.has(line)) return cells.get(line)
  const out = []
  const forks = line.glades ?? []
  for (let d = 0; d < line.length; d += STEP_D) {
    const fork = forks.find((g) => d >= g.enter && d <= g.exit)
    const o = fork ? fork.offset(d) : 0
    const lo = Math.min(0, o) - style.margin,
      hi = Math.max(0, o) + style.margin
    for (let x = lo; x < hi; x += STEP_X) {
      const s = line.snow.sample(d + STEP_D / 2, x + STEP_X / 2)
      const corners = [
        along(line, d, x),
        along(line, d, x + STEP_X),
        along(line, Math.min(d + STEP_D, line.length), x + STEP_X),
        along(line, Math.min(d + STEP_D, line.length), x),
      ].map((p) => [p.x, p.z])
      const centre = [(corners[0][0] + corners[2][0]) / 2, (corners[0][1] + corners[2][1]) / 2]
      out.push({ d, x, kind: surfaceOf(s), corners, centre })
    }
  }
  cells.set(line, out)
  return out
}

const fills = () => ({
  ice: style.ice,
  moguls: style.moguls,
  well: style.well,
  'powder-0': style.powder[0],
  'powder-1': style.powder[1],
  'powder-2': style.powder[2],
  'powder-3': style.powder[3],
})

export const snowOverlay = {
  name: 'snow',
  bands: ['course', 'detail'],
  keys: SNOW_KEYS,
  when: (view, state) => !!state.layers?.snow && !!state.line?.snow && !state.air && !state.trail,
  draw(c, view, state) {
    const all = snowCells(state.line)
    // Cells whose centre is on the map or within a cell of it.
    const pad = 8 * view.k + 4
    const shown = all.filter((q) => {
      const [u, v] = view.xy(...q.centre)
      return u > -pad && v > -pad && u < view.w + pad && v < view.h + pad
    })
    const colours = fills()
    const paths = {}
    for (const q of shown) {
      const path = (paths[q.kind] ??= [])
      path.push(q.corners.map((p) => view.xy(...p)))
    }
    c.save()
    c.globalAlpha = style.alpha
    for (const [kind, quads] of Object.entries(paths)) {
      c.beginPath()
      for (const q of quads) {
        c.moveTo(...q[0])
        for (const p of q.slice(1)) c.lineTo(...p)
        c.closePath()
      }
      c.fillStyle = colours[kind]
      // A hair of stroke closes the seams between quads.
      c.strokeStyle = colours[kind]
      c.lineWidth = 0.6
      c.fill()
      c.stroke()
    }
    c.globalAlpha = 1
    // Patterns: ice hatched across, moguls dotted, tree wells ringed.
    const centre = (q) => [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2]
    if (paths.ice) {
      c.beginPath()
      for (const q of paths.ice) {
        const [u, v] = centre(q)
        c.moveTo(u - 2, v + 2)
        c.lineTo(u + 2, v - 2)
      }
      c.strokeStyle = style.iceHatch
      c.lineWidth = 1
      c.stroke()
    }
    if (paths.moguls) {
      c.beginPath()
      for (const q of paths.moguls) {
        const [u, v] = centre(q)
        c.moveTo(u + 1.2, v)
        c.arc(u, v, 1.2, 0, 2 * Math.PI)
      }
      c.fillStyle = style.mogulDot
      c.fill()
    }
    c.restore()
    const kinds = new Set(shown.map((q) => q.kind))
    if (kinds.has('ice')) mark(state, 'snow-ice')
    if (kinds.has('moguls')) mark(state, 'snow-moguls')
    if ([...kinds].some((k) => k.startsWith('powder'))) mark(state, 'snow-powder')
    if (kinds.has('well')) mark(state, 'snow-well')
  },
}
