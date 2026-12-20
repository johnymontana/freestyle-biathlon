// The ski minimap's geometry (#290): the track-up view, the heading it turns
// with and the course features it shows ahead.
//
// Everything here is a pure function of the course and the skier's distance
// and lateral offset, cached per course, so a replay frame draws the same map
// however it was reached and the race state is never touched.
import { freestyleLayout } from './course-features.js'
import { along } from './draw.js'
import { skiMini } from './style.js'
import { fit, makeView } from './view.js'

const TAU = 2 * Math.PI
// Course points are 2 m apart (geo.js samplePath).
const SPACING = 2
// The fastest the map may turn, in radians per metre of course, so that it
// turns under skiMini.turnRate degrees a second at skiMini.topSpeed.
export const TURN = ((skiMini.turnRate / skiMini.topSpeed) * Math.PI) / 180

const headings = new WeakMap()
const features = new WeakMap()

// Grid bearing (clockwise from north) of travel at every course point,
// averaged over skiMini.smooth and rate limited to TURN, unwrapped so that
// neighbours never differ by more than a half turn.
export function headingTable(course) {
  let table = headings.get(course)
  if (table) return table
  const n = course.pts.length
  const raw = new Float64Array(n)
  let last = 0
  for (let i = 0; i < n; i++) {
    const { dx, dz } = course.pts[i]
    let a = Math.atan2(dx, -dz)
    while (a - last > Math.PI) a -= TAU
    while (a - last < -Math.PI) a += TAU
    raw[i] = last = a
  }
  // A moving average from `back` points behind to `ahead` points ahead.
  const sum = new Float64Array(n + 1)
  for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + raw[i]
  const back = Math.round(skiMini.smooth[0] / SPACING),
    ahead = Math.round(skiMini.smooth[1] / SPACING)
  table = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - back),
      b = Math.min(n - 1, i + ahead)
    table[i] = (sum[b + 1] - sum[a]) / (b - a + 1)
  }
  // Clamp each step forwards, then backwards: afterwards every neighbour pair
  // is within the limit.
  const step = TURN * SPACING
  for (let i = 1; i < n; i++)
    table[i] = Math.min(table[i - 1] + step, Math.max(table[i - 1] - step, table[i]))
  for (let i = n - 2; i >= 0; i--)
    table[i] = Math.min(table[i + 1] + step, Math.max(table[i + 1] - step, table[i]))
  headings.set(course, table)
  return table
}

// The map's bearing at distance d along the course.
export function trackBearing(course, d) {
  const table = headingTable(course)
  const n = Math.min(Math.max(d / SPACING, 0), table.length - 1),
    i = Math.min(table.length - 2, Math.floor(n))
  return table[i] + (table[i + 1] - table[i]) * (n - i)
}

// The minimap's view. Track-up puts the skier `behind` metres above the
// bottom edge with the course heading up; north-up fits the whole course.
export function skiMiniView({ course, distance, lateral = 0, w, h, north = false, ...pixels }) {
  if (north) return makeView({ ...fit(course, w, h), w, h, ...pixels })
  const k = h / (skiMini.behind + skiMini.ahead)
  const rotation = trackBearing(course, distance)
  const p = along(course, Math.min(distance, course.length), lateral)
  // The centre lies this far up the screen from the skier.
  const up = (h / 2 - (skiMini.behind * h) / (skiMini.behind + skiMini.ahead)) / k
  return makeView({
    x: p.x + Math.sin(rotation) * up,
    z: p.z - Math.cos(rotation) * up,
    k,
    w,
    h,
    rotation,
    ...pixels,
  })
}

// The features a skier meets on a course, in order of distance: ranges,
// jumps (on the main line or a fork's line), fork entries with their kind and
// the finish. Each has its map position. Fixed by the course alone.
export function courseMarks(course) {
  let list = features.get(course)
  if (list) return list
  const at = (d, x = 0) => {
    const p = along(course, d, x)
    return { x: p.x, z: p.z }
  }
  list = [
    ...course.ranges.map((d) => ({ kind: 'range', d, ...at(d) })),
    ...freestyleLayout(course)
      .filter((item) => item.kind === 'jump')
      .map(({ d, line, large }) => ({
        kind: 'jump',
        d,
        large,
        fork: line,
        ...at(d, line ? line.offset(d) : 0),
      })),
    ...course.glades.map((g) => ({ kind: 'fork', d: g.enter, type: g.type, glade: g, ...at(g.enter) })),
    { kind: 'finish', d: course.length, ...at(course.length) },
  ].sort((a, b) => a.d - b.d)
  features.set(course, list)
  return list
}

// The next `count` features on the main line past distance d.
export function nextMarks(course, d, count = 2) {
  const out = []
  for (const m of courseMarks(course)) {
    if (m.d <= d || m.fork) continue
    out.push(m)
    if (out.length === count) break
  }
  return out
}
