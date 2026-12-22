import * as T from 'three'
import { clamp, mix } from './terrain.js'
import { cragSites } from './crags.js'
import { goat } from './wildlife.js'
import { cos, exp, sin } from './portable-math.js'

const { abs } = Math
export const climbLength = 6 * goat.stride

// Rank open verges by the cross-slope of the DEM, exposed rock and height (cragSites in
// crags.js), plus a random share. Keep the climb away from forks, tracked gates, ranges and
// obstacle trees.
export function goatRoutes(course, random) {
  const candidates = []
  for (const site of cragSites(course)) {
    const score = site.base + random() * 1.3
    candidates.push({
      d: site.d,
      side: site.side,
      score,
      leg: site.leg,
      grade: site.grade,
      seed: random() * 7,
    })
  }
  candidates.sort((a, b) => b.score - a.score)
  const routes = []
  for (const site of candidates) {
    if (routes.some((a) => a.leg === site.leg)) continue
    routes.push({ ...site, active: false, clock: 0, travel: 0, alert: 0 })
    if (routes.length === (course.difficulty >= 3 ? 2 : 1)) break
  }
  return routes.sort((a, b) => a.d - b.d)
}
export const nearCrag = (sites, d, x) =>
  sites.some((a) => a.side * x > 9 && a.side * x < 21 && abs(d - a.d + 1.4) < 6)

export function ascend(a, skier, dt) {
  const ahead = a.d - skier.d
  a.active = skier.next === a.leg && ahead < 156 && ahead > -14
  if (!a.active) return
  a.clock += dt
  const notice = ahead < Math.max(78, skier.speed * 4.05) + (skier.boosting ? 12 : 0)
  if (notice) a.since = (a.since ?? 0) + dt
  const t = a.since ?? 0
  a.alert = mix(a.alert, notice ? 1 : 0, 1 - exp(-dt * 5))
  const speed = clamp(0.64 + skier.speed * 0.021, 0.72, 1.38)
  const pace =
    speed *
    T.MathUtils.smoothstep(t, 0.39, 0.85) *
    (1 - T.MathUtils.smoothstep(a.travel, climbLength - 0.42, climbLength + 0.14))
  a.travel = Math.min(climbLength, a.travel + dt * pace)
  a.gaze =
    a.side * (a.alert * (0.94 - 0.73 * T.MathUtils.smoothstep(t, 0.49, 1.36)) + 0.08 * sin(a.clock * 2.6))
}

// Small-scale relief is procedural. The hoof sampler below interpolates
// the very triangles used by the renderer, including the uneven risers.
export function ledge({ grade, seed }) {
  const nx = 160,
    nz = 64,
    dx = 0.0475,
    dz = 0.075
  const points = new Float32Array((nx + 1) * (nz + 1) * 3)
  const indices = []
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = -1.14 + i * dx,
        z = (j - nz / 2) * dz
      const k = i + j * (nx + 1)
      const outside = T.MathUtils.smoothstep(abs(z), 0.21, 1.75)
      const seam = (0.018 + 0.22 * outside) * sin(3.8 * z + seed + 1.2 * x)
      const u = (x + seam + 0.144) / 0.38
      const rise = Math.floor(u) + T.MathUtils.smoothstep(u - Math.floor(u), 0, 0.28)
      const flank =
        0.19 * abs(z) + outside * (0.39 + 0.33 * sin(4 * x + seed + z) + 0.17 * cos(8 * z + 2 * x))
      const stria = sin(13 * z + 3 * x + seed) * cos(9 * x + 6 * z) * 0.037 + 0.021 * sin(24 * z + 1.9 * x)
      const rim = Math.max(abs(z) / 2.4, (x - 2.66) / 3.8)
      const fall = Math.max(
        T.MathUtils.smoothstep(-x, 0.81, 1.14),
        T.MathUtils.smoothstep(rim, 0.81 + 0.035 * sin(x * 6 + z * 2), 1),
      )
      const y =
        0.99 + grade * (0.72 * rise * 0.38 + 0.28 * x) - flank + stria * (0.27 + outside * 1.66) - 8.4 * fall
      points.set([x, y, z], 3 * k)
      if (i && j) indices.push(k - nx - 2, k - 1, k, k - nx - 2, k, k - nx - 1)
    }
  const surface = new T.BufferGeometry()
  surface.setAttribute('position', new T.BufferAttribute(points, 3))
  surface.setIndex(indices)
  surface.computeVertexNormals()
  function height(x, z) {
    const col = clamp((x + 1.14) / dx, 0, nx - 0.0001),
      row = clamp(z / dz + nz / 2, 0, nz - 0.0001)
    const i = Math.floor(col),
      j = Math.floor(row),
      s = col - i,
      t = row - j
    const k = 3 * (i + j * (nx + 1)) + 1,
      step = 3 * (nx + 1)
    return (
      points[k] * (1 - Math.max(s, t)) +
      points[k + (s > t ? 3 : step)] * abs(s - t) +
      points[k + step + 3] * Math.min(s, t)
    )
  }
  return { surface, height }
}

export function poseClimber(model, height, a) {
  const { travel, clock, alert, gaze } = a
  // Filter the body height across a tread, leaving each foot on the
  // unfiltered triangle so the torso doesn't jump at the riser.
  const y = (height(travel - 0.19, 0) + 2 * height(travel, 0) + height(travel + 0.19, 0)) / 4
  model.root.position.set(travel, y, 0)
  model.pose(
    {
      clock,
      travel,
      alert,
      gaze,
      flight: 0,
      cycle: travel / goat.stride,
      climb: true,
      climbLength,
      detail: a.detail,
    },
    (x, z) => height(travel + x, z) - y,
  )
}
