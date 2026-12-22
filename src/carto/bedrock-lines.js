// The Lewis Overthrust and the Purcell Sill as lines (#298), traced from the NPS
// geologic map by scripts/bedrock-lines.mjs. docs/assets.md#bedrock-lines has the
// format; sources and limits are in docs/cartography/places.md. DOM-free.
import { chunks } from './vectors.js'

export const LINE_KEYS = Object.freeze(['lewis-overthrust', 'lewis-covered', 'purcell-sill'])
export const LINE_NAMES = Object.freeze({ lewis: 'Lewis Overthrust', sill: 'Purcell Sill' })

// One packed line: metres from the map's north-west corner, then steps.
function line(steps) {
  const pts = [],
    at = []
  let x = 0,
    z = 0,
    d = 0
  for (let i = 0; i < steps.length; i += 2) {
    x += steps[i]
    z += steps[i + 1]
    if (i) d += Math.hypot(steps[i], steps[i + 1])
    pts.push([x, z])
    at.push(d)
  }
  return { pts, at, length: d, chunks: chunks(pts) }
}

// { exposed, covered, sill, bands }: lists of { pts, at, length, chunks } in local
// metres, `at` the distance along to each point. The overthrust's lines run with the
// upper plate, the older rock, on their left. `bands` are the closed outlines where the
// source maps the sill as an area.
export function decodeLines(data) {
  if (data.version !== 1) throw new Error('Unsupported bedrock lines version ' + data.version)
  return Object.fromEntries(['exposed', 'covered', 'sill', 'bands'].map((k) => [k, data[k].map(line)]))
}

// The point `d` metres along a line.
export function pointAt(l, d) {
  let lo = 1,
    hi = l.at.length - 1
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (l.at[m] < d) lo = m + 1
    else hi = m
  }
  const [a, b] = [l.pts[lo - 1], l.pts[lo]]
  const t = Math.min(1, Math.max(0, (d - l.at[lo - 1]) / (l.at[lo] - l.at[lo - 1] || 1)))
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

const near = (l, x, z, reach) =>
  l.pts.some((b, i) => {
    if (!i) return false
    const a = l.pts[i - 1],
      u = b[0] - a[0],
      v = b[1] - a[1]
    const t = Math.min(1, Math.max(0, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1)))
    return Math.hypot(x - a[0] - u * t, z - a[1] - v * t) <= reach
  })

// Which feature lies within `reach` metres of a point: 'lewis', 'sill' or null.
export function lineAt(lines, x, z, reach) {
  if (!lines) return null
  if ([...lines.exposed, ...lines.covered].some((l) => near(l, x, z, reach))) return 'lewis'
  return [...lines.sill, ...lines.bands].some((l) => near(l, x, z, reach)) ? 'sill' : null
}
