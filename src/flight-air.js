import { ALOFT_FROM, gradeFor, legGrade } from './flight-grades.js'
import { handlingScale } from './flight-rules.js'

// The air of flight rules 2 (ADR 0048): a pure function of position, height, time and grade.
// World axes as Flight: x east, z south, y up. Directions turn clockwise from north.
const NEAR = 1500,
  FAR = 4000,
  SHELF = 22,
  SOCK = 6,
  STEP = 20
const TAU = 2 * Math.PI
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// FNV-1a, so a site's gust phase and side follow its id.
function hash(id = '') {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return h >>> 0
}

// The gust waveform, 0.5 on average and within 0–1.
export const gustWave = (t, phase) =>
  0.5 +
  0.25 * Math.sin((TAU * t) / 7.3 + phase) +
  0.15 * Math.sin((TAU * t) / 3.1 + 2 * phase) +
  0.1 * Math.sin((TAU * t) / 1.3 + 3 * phase)

// ISA density ratio at y metres above sea level.
export const density = (y) => (1 - 2.2558e-5 * y) ** 4.2559

export function createAir(ground, { handling = 'standard' } = {}) {
  const scale = handlingScale[handling] ?? 1
  const sites = ground.sites.map((site) => {
    const { wind } = gradeFor(site.id)
    const h = hash(site.id)
    const from = site.heading + (h & 1 ? -wind.off : wind.off)
    return { site, mean: wind.mean, gust: wind.gust, from, phase: (h / 2 ** 32) * TAU }
  })
  const base = sites.find((s) => s.site.role === 'base')?.site

  const legs = new Map()
  function aloft(objective) {
    if (!legs.has(objective)) {
      const leg = legGrade(objective)
      const phase = (hash(objective ?? '') / 2 ** 32) * TAU
      legs.set(objective, { mean: leg.aloft, gust: leg.wind.gust * 1.6, from: ALOFT_FROM, phase })
    }
    return legs.get(objective)
  }

  // The nearest site's wind, the leg wind and the leg wind's share.
  function horizontal(x, z, objective) {
    let best = null,
      d2 = Infinity
    for (const s of sites) {
      const r2 = (x - s.site.x) ** 2 + (z - s.site.z) ** 2
      if (r2 < d2) [best, d2] = [s, r2]
    }
    const d = Math.sqrt(d2)
    if (!best || d >= FAR) return [aloft(objective), 0]
    return d <= NEAR ? [best, 0] : [best, (d - NEAR) / (FAR - NEAR), aloft(objective)]
  }

  function sample(x, y, z, t, objective, cruising = false) {
    const sigma = density(y)
    const calm = { wx: 0, wy: 0, wz: 0, speed: 0, from: 0, gustiness: 0, turbulence: 0, density: sigma }
    if (cruising || (base && Math.hypot(x - base.x, z - base.z) <= SHELF)) return calm
    const height = Math.max(0, y - ground.height(x, z))
    const friction = clamp(0.4 + (0.6 * height) / 30, 0.4, 1)
    const [near, k, far] = horizontal(x, z, objective)
    // Blend the near and leg winds as vectors, each with its own gusts.
    let wx = 0,
      wz = 0,
      spread = 0
    for (const [air, w] of [
      [near, 1 - k],
      [far, k],
    ]) {
      if (!air || !w) continue
      const speed = (air.mean + (air.gust - air.mean) * gustWave(t, air.phase)) * scale * w
      wx -= Math.sin(air.from) * speed
      wz += Math.cos(air.from) * speed
      spread += (air.gust > 0 ? (air.gust - air.mean) / air.gust : 0) * w
    }
    wx *= friction
    wz *= friction
    const speed = Math.hypot(wx, wz)
    // Upslope wind lifts and the lee sinks, fading with height. Both follow the scaled wind.
    const gx = (ground.height(x + STEP, z) - ground.height(x - STEP, z)) / (2 * STEP)
    const gz = (ground.height(x, z + STEP) - ground.height(x, z - STEP)) / (2 * STEP)
    const slope = wx * gx + wz * gz
    const fade = Math.exp(-height / 300)
    return {
      wx,
      wy: clamp(0.6 * slope, -6, 6) * fade,
      wz,
      speed,
      from: speed ? (Math.atan2(-wx, wz) + TAU) % TAU : 0,
      gustiness: spread,
      turbulence: clamp(Math.max(0, -slope) * 0.15, 0, 1) * fade,
      density: sigma,
    }
  }

  // What a windsock 6 m above the pad shows.
  function surface(site, t) {
    return sample(site.x, ground.height(site.x, site.z) + SOCK, site.z, t, null)
  }

  return { sample, surface }
}
