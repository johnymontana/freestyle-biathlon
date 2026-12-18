import * as T from 'three'
import { cover, elevation, mix } from './terrain.js'
import { lakeSample, lakeSurface } from './scenery-lakes.js'
import { reliefFootprint, reliefHeight, reliefLight } from './scenery-relief.js'

const { smoothstep } = T.MathUtils

// The snow strips span ±94 m, start at -80 m and end at the far edge of
// the last 100 m chunk starting at or before finish + 160 m. Include
// a triangle diagonal and 5 m of station slack even at overlapping bends.
// The tail may reach a 20 m patch. Only the original stations cut the DEM.
export function courseSurface(course, layers, survey = false, compact = false) {
  // The 2 m study squares do not improve the protected side views.
  const broad = { relief: layers?.relief }
  const hash = new Map(),
    cell = 180
  for (let d = -82; d <= course.length + 268; d += 10) {
    const p = course.at(d)
    p.cut = d >= -72 && d <= course.length - 26
    p.tail = d > course.length + 100
    const x = Math.floor(p.x / cell),
      z = Math.floor(p.z / cell)
    for (let a = x - 1; a <= x + 1; a++)
      for (let b = z - 1; b <= z + 1; b++) {
        const k = a + b * 1000
        if (!hash.has(k)) hash.set(k, [])
        hash.get(k).push(p)
      }
  }
  function corridor(x, z) {
    const near = hash.get(Math.floor(x / cell) + 1000 * Math.floor(z / cell))
    if (!near) return { weight: 1 }
    let best = 80 ** 2,
      level = 0,
      bank = Infinity,
      tail = Infinity
    for (const p of near) {
      const r = (x - p.x) ** 2 + (z - p.z) ** 2
      if (p.tail) tail = Math.min(tail, r)
      else bank = Math.min(bank, r)
      if (p.cut && r < best) {
        level = p.y
        best = r
      }
    }
    return {
      level,
      cut: Math.min(1, (80 - Math.sqrt(best)) / 23),
      // Match the shader transition at the outer banks. Displacement
      // needs the wider guard below, even where the runout is buried.
      prepared: 1 - smoothstep(Math.sqrt(best), 43, 76),
      weight: smoothstep(Math.min(Math.sqrt(bank) - 116, Math.sqrt(tail) - 132), 0, 22),
    }
  }

  function sample(x, z, base = elevation(course.grid, x, z)) {
    const { level, cut, weight, prepared } = survey ? { weight: 1 } : corridor(x, z)
    const kind = cover(course.grid, x, z)
    if (!weight) return { height: base - cut * (Math.max(0, base - level) + 39), kind, weight, prepared }
    let height = broad.relief ? reliefHeight(broad, x, z, base) : base
    const lake = lakeSurface(layers, x, z, height, kind, false)
    if (lake.shore > 0) {
      const t = layers.lakes,
        margin = Math.min(x - t.x, z - t.z, t.x + t.w * t.step - x, t.z + t.h * t.step - z)
      height = mix(height, lake.height, smoothstep(lake.shore, 0, 10) * smoothstep(margin, 0, 80))
    }
    return { height: mix(base, height, weight), kind: lake.kind, weight }
  }

  // Probe the centre of a candidate cell. Refine supported relief and
  // shoreline cells only. Gather steep convex breaks during the same pass.
  const breaks = []
  function spacing(x, z, step) {
    const shore = lakeSample(layers, x, z)?.shore
    const edge = Math.abs(shore) <= step
    if (step > 10 && !edge) return step
    if (!edge && !reliefFootprint(broad.relief, x, z)?.weight) return step
    const { weight } = corridor(x, z)
    if (!survey && !weight) return step
    if (edge) return step / 2
    const light = reliefLight(layers, x, z)
    if (
      weight === 1 &&
      shore == null &&
      light?.weight > 0.92 &&
      light.slope > Math.PI / 4 &&
      light.curvature < -0.05 &&
      cover(course.grid, x, z) === 2
    )
      breaks.push({ x, z, ...light })
    return light?.slope > (compact ? Math.PI / 4 : 0.55) ||
      Math.abs(light?.curvature) > (compact ? 0.1 : 0.045)
      ? 5
      : step
  }
  return { sample, spacing, breaks }
}

// Extrude along the measured fall line and pin each cross-section to the
// final top triangles. Bury both roots and the tips, leaving a narrow
// undercut below the rock face and a curled snow lip above it.
export function cornices(scene, material, height, breaks) {
  const points = [],
    biome = [],
    ledge = [],
    sites = []
  breaks.sort((a, b) => b.slope - a.slope)
  for (const { x, z, nx, nz, direct } of breaks) {
    if (sites.length >= 18) break
    if (sites.some((s) => Math.hypot(x - s.x, z - s.z) < 45)) continue
    const length = Math.hypot(nx, nz)
    if (!length) continue
    const dx = nx / length,
      dz = nz / length
    const y = height(x, z)
    if (y - height(x + dx * 5, z + dz * 5) < 4) continue
    sites.push({ x, z })
    let previous
    const span = 9 + 3 * Math.sin(x + z)
    for (let i = -10; i <= 10; i++) {
      const s = i / 10,
        u = x - dz * s * span,
        v = z + dx * s * span
      const h = height(u, v)
      const taper = 1 - s ** 2
      const width = taper * (0.91 + 0.18 * Math.sin(x + i * 0.91) + 0.1 * Math.cos(z - i * 2.72))
      const fleck = Math.sin(x + i * 1.63)
      const lip = 0.36 * Math.cos(z + i * 0.85) + 0.17 * fleck
      const point = (d, rise) => [u + dx * width * d, h + rise * taper - 1 + taper, v + dz * width * d]
      const row = [
        point(0, -0.65),
        point(1.1, 0.5 + lip),
        point(2.9, 0.12 + lip),
        point(3.2, -0.21 + lip),
        point(2.16, -0.56 + lip),
        point(2.4 + fleck * 0.3, -1.14),
        point(2.08, -1.41),
        point(2.43, -1.74 + 0.13 * fleck),
        point(2.12 + fleck * 0.45, -2.7),
        point(0, -3.5),
      ]
      if (previous)
        for (let j = 1; j < row.length; j++) {
          const snow = j < 5 ? 1 : -1
          const face = (a, b, c) => {
            points.push(...a, ...b, ...c)
            for (let k = 0; k < 3; k++) {
              biome.push(0, 0, 0, direct)
              ledge.push(snow, 0)
            }
          }
          if (i < 10) face(previous[j - 1], row[j - 1], row[j])
          if (i > -9) face(previous[j - 1], row[j], previous[j])
        }
      previous = row
    }
  }
  if (!sites.length) return
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('biome', new T.Float32BufferAttribute(biome, 4))
  geometry.setAttribute('ledge', new T.Float32BufferAttribute(ledge, 2))
  geometry.computeVertexNormals()
  const shelves = new T.Mesh(geometry, material)
  shelves.userData.cornices = sites
  scene.add(shelves)
}
