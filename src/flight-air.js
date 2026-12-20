import { ALOFT_FROM, gradeFor, legGrade } from './flight-grades.js'
import { handlingScale } from './flight-rules.js'

// The air of flight rules 2 (ADR 0049): a pure function of position, height, time and grade.
// World axes as Flight: x east, z south, y up. Directions turn clockwise from north.
const NEAR = 1500,
  FAR = 4000,
  SHELF = 22,
  SOCK = 6,
  STEP = 20,
  SPREAD = 30,
  LEE = 0.9 // the lee sinks harder than the windward slope lifts (#343)
const TAU = 2 * Math.PI
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// FNV-1a, so a site's gust phase and side follow its id.
export function hash(id = '') {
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

// ISA density ratio at y metres above sea level, held at the tropopause's above 11 km.
export const density = (y) => (1 - 2.2558e-5 * Math.min(y, 11000)) ** 4.2559

// 1 within 1.5 km of a site, easing to 0 at 4 km.
function reach(d) {
  const k = clamp((FAR - d) / (FAR - NEAR), 0, 1)
  return k * k * (3 - 2 * k)
}

// `handling` is a level or a function that returns the current one, read on every sample.
export function createAir(ground, { handling = 'standard' } = {}) {
  const level = typeof handling === 'function' ? handling : () => handling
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

  // Sites within reach share the local air by inverse distance, so the wind is continuous
  // between close sites and each pad keeps its own. The leg wind fills the rest.
  const mix = []
  function horizontal(x, z, objective) {
    mix.length = 0
    let total = 0,
      open = 1
    for (const s of sites) {
      const d2 = (x - s.site.x) ** 2 + (z - s.site.z) ** 2
      if (d2 >= FAR * FAR) continue
      const k = reach(Math.sqrt(d2))
      const w = k / (d2 + SPREAD * SPREAD)
      mix.push([s, w])
      total += w
      open *= 1 - k
    }
    for (const entry of mix) entry[1] *= (1 - open) / total
    if (open > 0) mix.push([aloft(objective), open])
    return mix
  }

  function sample(x, y, z, t, objective, cruising = false) {
    const sigma = density(y)
    const calm = { wx: 0, wy: 0, wz: 0, speed: 0, from: 0, gustiness: 0, turbulence: 0, density: sigma }
    if (cruising || (base && Math.hypot(x - base.x, z - base.z) <= SHELF)) return calm
    const scale = handlingScale[level()] ?? 1
    const height = Math.max(0, y - ground.height(x, z))
    const friction = clamp(0.4 + (0.6 * height) / 30, 0.4, 1)
    // Blend the winds as vectors, each with its own gusts.
    let wx = 0,
      wz = 0,
      spread = 0
    for (const [air, w] of horizontal(x, z, objective)) {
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
    const fade = Math.exp(-height / 220)
    return {
      wx,
      wy: clamp((slope < 0 ? LEE : 0.6) * slope, -6, 6) * fade,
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

  // The leg's mean wind aloft as a vector, for the drift of the cloud shadows.
  function drift(objective) {
    const { mean, from } = aloft(objective)
    const speed = mean * (handlingScale[level()] ?? 1)
    return { x: -Math.sin(from) * speed, z: Math.cos(from) * speed }
  }

  return { sample, surface, drift }
}
