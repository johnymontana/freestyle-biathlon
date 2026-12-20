import { validateCourses } from './course-identity.js'
import { descents } from './descents.js'
import { snowpack } from './snowpack.js'
import { glades } from './freestyle.js'
import { clamp, mix, project, elevation, cover } from './terrain.js'
import { atan, atan2, hypot } from './portable-math.js'
export { W, H, coords, clamp, mix, project, degrees, elevation } from './terrain.js'
export const places = [
  ['Clements Mountain', -113.741, 48.6925],
  ['Reynolds Mountain', -113.72353, 48.67163],
  ['Bearhat Mountain', -113.7638, 48.6671],
  ['Mount Oberlin', -113.73647, 48.70433],
  ['Mount Cannon', -113.77487, 48.69242],
  ['Piegan Mountain', -113.6894, 48.71028],
  ['Pollock Mountain', -113.703, 48.71655],
  ['Heavy Runner Mountain', -113.69513, 48.67671],
  ['Logan Pass', -113.71849, 48.6954, 'pass'],
  ['Hidden Lake Overlook', -113.74156, 48.68728, 'point'],
  ['Siyeh Bend', -113.66739, 48.70149, 'point'],
  ['Hidden Lake', -113.7476, 48.6795, 'water'],
  ['Avalanche Lake', -113.7875, 48.655, 'water'],
].map(([name, lon, lat, type = 'peak']) => ({ name, type, xy: project(lon, lat) }))

export const originalLines = [
  {
    id: 'logan-pass',
    run: 1,
    region: 'divide',
    west: true,
    // Fork types per leg (#151, ADR 0038).
    branches: ['shortcut', 'air', 'safe'],
    name: 'Logan Pass',
    level: 'Open',
    desc: 'From Hidden Lake Overlook through alpine meadows to the pass on the Continental Divide.',
    points: [
      [-113.74156, 48.68728],
      [-113.73727, 48.68833],
      [-113.73448, 48.68851],
      [-113.73174, 48.69058],
      [-113.72963, 48.69136],
      [-113.72695, 48.69331],
      [-113.7236, 48.69435],
      [-113.72136, 48.69448],
      [-113.71849, 48.6954],
    ],
  },
  {
    id: 'hidden-lake',
    run: 2,
    region: 'divide',
    west: true,
    // Fork types per leg (#151, ADR 0038).
    branches: ['shortcut', 'safe', 'shortcut'],
    name: 'Hidden Lake',
    level: 'Steep',
    desc: 'Skirt the south face of Clements Mountain and drop through the trees to the lakeshore.',
    points: [
      [-113.74156, 48.68728],
      [-113.74416, 48.68834],
      [-113.7466, 48.68939],
      [-113.7495, 48.6897],
      [-113.75174, 48.68932],
      [-113.75365, 48.68911],
      [-113.75526, 48.68819],
      [-113.75558, 48.68728],
      [-113.75504, 48.68587],
      [-113.7556, 48.68432],
    ],
  },
  {
    id: 'reynolds-creek',
    run: 3,
    region: 'divide',
    west: false,
    // Fork types per leg (#151, ADR 0038).
    branches: ['air', 'shortcut', 'safe'],
    name: 'Reynolds Creek',
    level: 'Expert',
    desc: 'Follow the fall line east from Logan Pass into the Reynolds Creek valley below Piegan Mountain.',
    points: [
      [-113.71849, 48.6954],
      [-113.71548, 48.6945],
      [-113.7126, 48.69423],
      [-113.70983, 48.69462],
      [-113.70744, 48.69423],
      [-113.70496, 48.69325],
      [-113.70234, 48.69283],
      [-113.69974, 48.69134],
      [-113.69664, 48.69068],
      [-113.69367, 48.69044],
      [-113.69, 48.68912],
      [-113.68623, 48.68935],
    ],
  },
  {
    id: 'many-glacier',
    run: 4,
    region: 'many',
    west: false,
    // Fork types per leg (#151, ADR 0038).
    branches: ['shortcut', 'safe', 'air'],
    name: 'Many Glacier',
    desc: 'Sweep south below Mount Altyn toward Swiftcurrent Lake, with Grinnell Point on your right.',
    level: 'Expert',
    points: [
      [-113.673735, 48.810207],
      [-113.671899, 48.809003],
      [-113.670383, 48.807735],
      [-113.669377, 48.806363],
      [-113.668871, 48.80489],
      [-113.668688, 48.803352],
      [-113.66858, 48.801799],
      [-113.668351, 48.80027],
      [-113.66793, 48.79878],
      [-113.667368, 48.797318],
      [-113.66677, 48.795864],
      [-113.666217, 48.794401],
      [-113.665716, 48.792927],
    ],
  },
  {
    id: 'two-medicine',
    run: 5,
    region: 'two',
    west: false,
    // Fork types per leg (#151, ADR 0038).
    branches: ['safe', 'air', 'shortcut'],
    name: 'Two Medicine',
    desc: 'Descend the southwest shoulder of Rising Wolf Mountain, turning east down the Two Medicine valley.',
    level: 'Steep',
    points: [
      [-113.436359, 48.489459],
      [-113.434853, 48.487661],
      [-113.433252, 48.485942],
      [-113.431488, 48.484359],
      [-113.429531, 48.482937],
      [-113.42739, 48.481669],
      [-113.425097, 48.480528],
      [-113.422687, 48.479483],
      [-113.420186, 48.478516],
      [-113.417604, 48.477616],
      [-113.41495, 48.476776],
      [-113.412235, 48.475987],
      [-113.409486, 48.475227],
    ],
  },
  {
    id: 'bowman-lake',
    run: 6,
    region: 'bowman',
    west: true,
    // Fork types per leg (#151, ADR 0038).
    branches: ['air', 'safe', 'shortcut'],
    name: 'Bowman Lake',
    desc: 'A long forest run in the North Fork, facing the water and the Livingston Range.',
    level: 'Open',
    points: [
      [-114.196003, 48.864013],
      [-114.192613, 48.864245],
      [-114.189288, 48.864595],
      [-114.186071, 48.865137],
      [-114.182966, 48.865885],
      [-114.179949, 48.866788],
      [-114.176974, 48.867768],
      [-114.173998, 48.868748],
      [-114.170996, 48.86968],
      [-114.167963, 48.870555],
      [-114.164905, 48.871387],
      [-114.161836, 48.872198],
      [-114.158763, 48.873002],
    ],
  },
  {
    id: 'lake-mcdonald',
    run: 7,
    region: 'mcdonald',
    west: true,
    // Fork types per leg (#151, ADR 0038).
    branches: ['shortcut', 'air', 'safe'],
    name: 'Lake McDonald',
    desc: 'Carve west from the wooded slopes south of Mount Brown toward Lake McDonald.',
    level: 'Steep',
    points: [
      [-113.834964, 48.606899],
      [-113.838976, 48.606627],
      [-113.842988, 48.606355],
      [-113.846983, 48.606141],
      [-113.850925, 48.606111],
      [-113.854772, 48.606413],
      [-113.858499, 48.607133],
      [-113.862119, 48.608225],
      [-113.865685, 48.609506],
      [-113.869269, 48.610724],
      [-113.872931, 48.611668],
      [-113.876691, 48.612275],
      [-113.880516, 48.612654],
    ],
  },
]

export const lines = [...originalLines, ...descents]
validateCourses(lines)

function smoothLine(xy) {
  const raw = []
  for (let i = 0; i < xy.length - 1; i++) {
    const a = xy[Math.max(0, i - 1)],
      b = xy[i],
      c = xy[i + 1],
      d = xy[Math.min(i + 2, xy.length - 1)]
    for (let s = 0; s < 140; s++) {
      const t = s / 140
      raw.push(
        b.map(
          (v, k) =>
            v +
            0.5 *
              t *
              (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * v - a[k] - 3 * c[k] + d[k]))),
        ),
      )
    }
  }
  raw.push(xy.at(-1))
  return raw
}

export function samplePath(grid, raw) {
  const pts = []
  let total = 0,
    next = 0
  for (let i = 1; i < raw.length; i++) {
    const [x, z] = raw[i - 1],
      [u, v] = raw[i],
      len = hypot(u - x, v - z)
    while (next <= total + len) {
      const t = (next - total) / len,
        px = mix(x, u, t),
        pz = mix(z, v, t)
      pts.push({ x: px, z: pz, alt: elevation(grid, px, pz) })
      next += 2
    }
    total += len
  }
  const length = (pts.length - 1) * 2
  return { length, pts, grid, start: Math.round(pts[0].alt), finish: Math.round(pts.at(-1).alt) }
}

export function makeCourse(grid, id) {
  // Numeric callers historically passed the zero-based course number.
  const spec = lines.find((line) => (typeof id === 'number' ? line.run === id + 1 : line.id === id))
  if (!spec) throw new Error('Unknown course: ' + id)
  const seed = spec.run - 1
  const course = { ...spec, seed, ...courseProfile(grid, spec.points, seed, spec.branches) }
  if (spec.difficulty) course.snow = snowpack(course)
  return course
}

// The offline survey checks candidate geometry without registering a playable course.
export function courseProfile(grid, points, seed, branches) {
  const raw = smoothLine(points.map((p) => project(...p)))
  const { length, pts, start, finish } = samplePath(grid, raw)
  // Smooth the local grade so 10 m raster cells do not shake the chase camera.
  for (let i = 0; i < pts.length; i++) {
    let sum = 0
    for (let j = -20; j <= 20; j++) sum += pts[clamp(i + j, 0, pts.length - 1)].alt * (21 - Math.abs(j))
    pts[i].y = sum / 441
  }
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 2)],
      b = pts[Math.min(pts.length - 1, i + 2)]
    const len = hypot(b.x - a.x, b.z - a.z)
    Object.assign(pts[i], { dx: (b.x - a.x) / len, dz: (b.z - a.z) / len, grade: (a.y - b.y) / len })
  }
  function at(m) {
    const n = clamp(m / 2, 0, pts.length - 1),
      i = Math.min(pts.length - 2, Math.floor(n)),
      f = n - i
    const a = pts[i],
      b = pts[i + 1],
      ext = m - n * 2
    const dx = mix(a.dx, b.dx, f),
      dz = mix(a.dz, b.dz, f),
      grade = mix(a.grade, b.grade, f)
    return {
      x: mix(a.x, b.x, f) + dx * ext,
      z: mix(a.z, b.z, f) + dz * ext,
      y: mix(a.y, b.y, f) - grade * ext,
      alt: mix(a.alt, b.alt, f),
      dx,
      dz,
      grade,
      yaw: atan2(-dx, -dz),
    }
  }
  // Prefer relatively level range decks, with a long landing lane before each stop.
  const ranges = [0.32, 0.68].map((f) => {
    let best = Infinity,
      stop
    for (let d = Math.round(length * f) - 62; d <= length * f + 62; d += 2) {
      const cost =
        Math.abs(at(d).grade) + 0.00093 * Math.abs(d - length * f) + 0.38 * Math.abs(at(d + 12).grade)
      if (cost < best) {
        best = cost
        stop = d
      }
    }
    return stop
  })
  const woods = glades(ranges, length, seed, branches)
  // Sample the side route separately. Ease the difference to zero where it
  // merges with the groomed track. This leaves a level deck across each ramp.
  for (const g of woods) {
    const samples = []
    const span = g.exit - g.enter
    for (let i = 0; i <= span; i++) {
      const d = g.enter + i,
        p = at(d),
        x = g.offset(d)
      samples.push(elevation(grid, p.x - p.dz * x, p.z + p.dx * x) - p.alt)
    }
    const profile = samples.map((_, i) => {
      let total = 0
      for (let j = -30; j <= 30; j++) total += samples[clamp(i + j, 0, span)] * (31 - Math.abs(j))
      const f = clamp(Math.min(i, span - i) / (span * 0.32), 0, 1)
      return (total / 961) * f * f * (3 - 2 * f)
    })
    g.height = (d) => {
      const t = clamp(d - g.enter, 0, span - 0.00001),
        i = Math.floor(t)
      return mix(profile[i], profile[i + 1], t - i)
    }
    g.grade = (d) => {
      const a = at(d - 2),
        b = at(d + 2)
      return (a.y + g.height(d - 2) - b.y - g.height(d + 2)) / hypot(4, g.offset(d - 2) - g.offset(d + 2))
    }
  }
  const grades = pts.map((p) => p.grade)
  const maxAngle = Math.round((atan(Math.max(...grades)) * 180) / Math.PI)
  const forest = Math.round((pts.filter((p) => cover(grid, p.x, p.z) === 1).length * 100) / pts.length)
  const meanAngle = (atan((start - finish) / length) * 180) / Math.PI
  return {
    pts,
    grid,
    length,
    ranges,
    glades: woods,
    maxAngle,
    meanAngle,
    forest,
    at,
    start,
    finish,
    drop: start - finish,
    km: (length / 1000).toFixed(2),
  }
}
