// Local relief below the 10 m DEM resolution. Both skis and terrain vertices
// sample the same field in metres along/across the course.
import { clamp, mix, elevation, cover } from './terrain.js'
import { habitat, canopy, randomFrom, treeHeight } from './botany.js'
import { layoutFeatures, landingWindow } from './freestyle.js'

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

// Plant only in forest cells. Leave the jump decks, merge points, gates,
// wildlife crossings and shooting stations clear. Stagger the inside trees.
function islands(course, features) {
  const { difficulty: k, grid, glades } = course
  // Keep a clear lane 1.5 m either side of each gate's centre, 10 m before and after it.
  const gates = features
    .filter((it) => it.kind === 'gate')
    .map((it) => ({ d: it.d, line: it.line, x: it.x + (it.line?.offset(it.d) ?? 0) }))
  const random = randomFrom(43171 + course.seed)
  const trees = []
  const count = 2 + 5 * k
  for (let attempt = 0; attempt < 6000 && trees.length < count; attempt++) {
    const d = Math.floor(random() * course.length)
    const g = glades.find((g) => d >= g.start && d < g.start + g.span)
    const f = (d - g.start) / g.span
    if (f < 0.142 || f > 0.95 || (g.i === 2 && f > 0.855)) continue
    if (
      [0.29, 0.37, 0.405, 0.45, 0.51, 0.733, 0.805, 0.85, 0.928].some(
        (v) => Math.abs(f - v) * g.span < (v === 0.51 ? 29 : v === 0.805 ? 17 : 8),
      )
    )
      continue
    const flank = trees.length % 2 ? 1 : -1
    const line = f > 0.34 && f < 0.67 && random() < 0.23 ? g : null
    const margin = f < 0.274 || (f > 0.51 && f < 0.724)
    const inner = margin ? 6.9 : Math.max(0.15, 6.3 - k * 1.04)
    const offset = line ? flank * (3.6 + random() * 1.8) : flank * mix(inner, 9.4, random() ** 1.55)
    const x = (line?.offset(d) ?? 0) + offset
    if (!line && Math.abs(x - g.offset(d)) < 8 && f > 0.29 && f < 0.733) continue
    if (gates.some((it) => it.line === line && Math.abs(it.d - d) <= 10 && Math.abs(it.x - x) < 1.5)) continue
    if (trees.some((t) => Math.abs(t.d - d) < (t.line === line ? 13 : 6))) continue
    const p = course.at(d)
    const wx = p.x - p.dz * x,
      wz = p.z + p.dx * x
    const site = habitat(course, wx, wz)
    if (site.land !== 1) continue
    const type = canopy(site, random)
    if (!type || type === 'krummholz') continue
    const h = clamp(treeHeight(type, site, random()), 4.2, 11.5)
    trees.push({
      hazard: true,
      start: Math.floor((d + 80) / 100) * 100 - 80,
      d,
      x,
      wx,
      wz,
      line,
      type,
      h,
      width: 0.79 + random() * 0.16,
      yaw: random() * 6.28,
      low: false,
      wind: site.wind,
      tint: 0.9 + 0.2 * random(),
      variant: Math.floor(random() * 2),
      radius: 1.75 + k * 0.155 + h * 0.05,
      trunk: 0.42 + h * 0.027,
    })
  }
  return trees.sort((a, b) => a.d - b.d)
}

export function snowpack(course) {
  const { difficulty: k, grid, length, glades, pts } = course
  const features = layoutFeatures(course)
  const trees = islands(course, features)
  // Each jump's landing window at cruise speed, as in the lint.
  const landings = features
    .filter((it) => it.kind === 'jump')
    .map((it) => {
      return landingWindow(it, it.line ? it.line.grade(it.d) : course.at(it.d).grade, !!it.line)
    })
  const bins = Array.from({ length: Math.ceil(length / 8) + 1 }, () => [])
  for (const t of trees)
    for (let i = Math.floor((t.d - 5) / 8); i <= Math.floor((t.d + 5) / 8); i++) bins[i].push(t)
  // Sample cross-slope and shelter outside the small-scale noise loop.
  const rows = pts.map((p, i) => {
    const d = i * 2
    const side = (x) => elevation(grid, p.x - p.dz * x, p.z + p.dx * x)
    const bank = clamp((side(17) - side(-17)) / 34, -0.39, 0.39) * (0.17 + 0.053 * k)
    const g = glades.find((g) => d <= g.start + g.span)
    const fork = g.offset(d)
    const runouts = [g.start, g.start + g.span, g.enter, g.exit]
    let fade = smooth(3, 17, Math.min(...runouts.map((m) => Math.abs(d - m))))
    for (const f of g.i === 2 ? [0.116, 0.51, 0.898] : [0.116, 0.51]) {
      const lip = g.at(f)
      fade *= smooth(1, 12, Math.max(lip - d - 19, d - lip))
    }
    // Groom the landing windows clear of ice and moguls.
    for (const [lo, hi] of landings) fade *= smooth(1, 12, Math.max(lo - d, d - hi))
    return { bank, fade, fork, forest: cover(grid, p.x, p.z) === 1 ? 1 : 0 }
  })
  const depth = 0.075 + k * 0.1
  function sample(d, x) {
    const n = clamp(d * 0.5, 0, rows.length - 1),
      i = Math.floor(n),
      j = Math.min(i + 1, rows.length - 1)
    const a = rows[i],
      b = rows[j],
      f = n - i
    const fade = mix(a.fade, b.fade, f) * (1 - smooth(43, 58, Math.abs(x)))
    const fork = mix(a.fork, b.fork, f)
    // Blend crossfall over the entire island. Switching to the nearest
    // lane at its midpoint can cut an artificial wall across a tree well.
    const lane = x - fork * smooth(0, Math.max(1, Math.abs(fork)), x * Math.sign(fork))
    const loose = smooth(0, 7, Math.abs(lane) + 0.68 * k)
    const shelter = mix(a.forest, b.forest, f)
    const wave = Math.sin(0.052 * d + 0.22 * x + k) + 0.58 * Math.sin(0.127 * d - 0.38 * x)
    const glaze =
      smooth(
        0.63,
        1.28,
        Math.cos(0.042 * d - 0.19 * x + k) + 0.54 * Math.sin(0.13 * d + 0.49 * x) - 0.17 * shelter,
      ) * fade
    const moguls = fade * (1 - glaze) * smooth(-0.33, 0.64, wave)
    // Phase shifts between adjacent rows produce alternating fall-line troughs.
    const phase = 0.99 * d + 0.39 * Math.sin(0.8 * x + 0.17 * d)
    const face = Math.cos(phase) + 0.17 * Math.sin(2 * phase)
    const ribs = Math.cos(1.47 * x + 0.75 * Math.sin(0.23 * d) + 0.7 * Math.sin(0.38 * x))
    const bumps = moguls * (0.21 + 0.075 * k) * ((0.52 + 0.46 * face * ribs) ** 2 - 0.24)
    const powder =
      depth * (0.64 + 0.32 * loose + 0.15 * shelter - 0.17 * wave) * (1 - glaze) * (0.5 + 0.5 * fade)
    const drift = powder * (0.51 * Math.sin(0.69 * x + 0.21 * d) + 0.34 * Math.cos(0.37 * x - 0.48 * d))
    let well = 0,
      collar = 0
    const local = bins[Math.floor(d / 8)]
    if (local)
      for (const t of local) {
        const r = Math.hypot(d - t.d, x - t.x) / t.radius
        well = Math.max(well, 1 - smooth(0.16, 1, r))
        collar = Math.max(collar, 1 - smooth(0, 0.32, Math.abs(r - 0.92)))
      }
    const height =
      (bumps + fade * drift) * (1 - well) +
      fade * mix(a.bank, b.bank, f) * clamp(lane, -9, 9) +
      collar * 0.14 -
      well * (0.54 + 0.1 * k)
    return {
      height,
      ice: glaze * (1 - well),
      powder: mix(powder, depth, well),
      moguls: moguls * (1 - well),
      well,
    }
  }
  return { trees, bins, sample, depth }
}

// The groomed strip's height above the course line at x across and d along, joined into the
// terrain outside its margins: the world's snow before the snowpack's relief (#318 shares it).
export function snowHeight(course, p, x, d) {
  const branch = course.glades.find((g) => d >= g.enter && d < g.exit)
  const a = Math.abs(x)
  let surface = 0,
    edge = a - 10
  if (branch) {
    const center = branch.offset(d),
      gap = Math.abs(x - center)
    const f = clamp((Math.sign(center) * x - 10) / Math.max(1, Math.abs(center) - 17.8), 0, 1)
    surface = branch.height(d) * f * f * (3 - 2 * f)
    edge = Math.min(edge, gap - 7.8)
  }
  if (edge <= 0) return surface
  // Join the groomed strip continuously into the DEM outside its margins.
  const natural = elevation(course.grid, p.x - p.dz * x, p.z + p.dx * x) - p.y
  const weight = clamp(edge / Math.max(21, 65 - a + edge), 0, 1)
  const bank =
    Math.min(edge * 0.16, 1) *
    (0.56 + 0.3 * Math.cos(d * 0.15 + x * 0.73) + 0.08 * Math.sin(d * 0.84 - x * 0.1))
  return mix(surface + bank, natural, weight * weight * (3 - 2 * weight))
}
