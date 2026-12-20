// riders: what a field of rivals may cost (#172). full: how many may be drawn as the full skier,
// the rest within reach taking the lower levels and the impostor (src/rider.js). shadows: how
// many cast real shadows; the others take a blob. contact: how many stand on the terrain mesh,
// the nearest first; the others stand on the snow surface function, which costs no ray, as the
// review measured seven raycasts at 4.9 ms a frame at a 4× CPU slowdown. scale: the factor on
// the switch distances.
// Prototype E in the 2026-12-19 review supported 7, 3 and 2 full skiers on one desktop; no
// laptop with integrated graphics or phone has been measured yet. Under adaptive detail
// (ADR 0018) the first step lowers the riders a tier, before shadows or resolution fall.
// Scenery 0 uses compact ridges, 1 adds regional texture and 2 adds
// full ridges and close windows. The mesh stays fixed for the whole run.
export const profiles = [
  {
    name: 'Battery saver',
    fps: 30,
    ratio: 1,
    pixels: 760000,
    shadows: 512,
    clouds: 9,
    trees: 0.56,
    flakes: 0.32,
    scenery: 0,
    riders: Object.freeze({ full: 2, shadows: 0, contact: 0, scale: 0.75 }),
  },
  {
    name: 'Balanced',
    fps: 60,
    ratio: 1.35,
    pixels: 1500000,
    shadows: 1024,
    clouds: 17,
    trees: 0.78,
    flakes: 0.66,
    scenery: 1,
    riders: Object.freeze({ full: 3, shadows: 2, contact: 1, scale: 1 }),
  },
  {
    name: 'Ultra',
    fps: 60,
    ratio: 1.6,
    pixels: 2600000,
    shadows: 2048,
    clouds: 28,
    trees: 1,
    flakes: 1,
    scenery: 2,
    riders: Object.freeze({ full: 7, shadows: 7, contact: 1, scale: 1.25 }),
  },
]

// The riders a step below Battery saver, for adaptive detail.
const leanest = Object.freeze({ full: 0, shadows: 0, contact: 0, scale: 0.6 })

export function pixelRatio(profile, width, height, dpr) {
  return Math.min(dpr, profile.ratio, Math.sqrt(profile.pixels / (width * height)))
}

// Measure full RAF intervals. Two slow windows to reduce detail, six fast
// ones to restore it. The requested profile always controls the FPS cap. With rivals drawn,
// the first step lowers only the riders; the next ones lower the profile, then the resolution.
export class Graphics {
  constructor(level, adaptive) {
    this.configure(level, adaptive)
  }
  // field: how many rivals are drawn. Without any, there are no riders to lower first.
  configure(level, adaptive, field = 0) {
    this.level = level
    this.adaptive = adaptive
    this.field = field
    this.reset()
    this.cost = 0
  }
  reset() {
    this.elapsed = this.frames = this.pressure = 0
    this.next = 0
  }
  get detail() {
    const riders = this.field ? Math.min(this.cost, 1) : 0
    const level = this.level - (this.cost - riders)
    const tier = profiles[Math.max(0, level)]
    const scale = 0.84 ** Math.max(0, -level)
    return {
      ...tier,
      ratio: tier.ratio * scale,
      pixels: tier.pixels * scale ** 2,
      riders: profiles[level - riders]?.riders ?? leanest,
    }
  }
  sample(dt) {
    if (!this.adaptive || dt <= 0 || dt > 0.2) return false
    this.frames++
    this.elapsed += dt
    if (this.elapsed < 1) return false
    const rate = this.frames / this.elapsed
    this.elapsed = this.frames = 0
    const target = profiles[this.level].fps
    if (rate < target * 0.76) this.pressure = Math.max(0, this.pressure) + 1
    else if (rate > target * 0.95) this.pressure = Math.min(0, this.pressure) - 1
    else this.pressure = 0
    if (this.pressure >= 2 && this.cost < this.level + 2 + (this.field ? 1 : 0)) this.cost++
    else if (this.pressure <= -6 && this.cost > 0) this.cost--
    else return false
    this.pressure = 0
    return true
  }
  get fpsCap() {
    return !this.adaptive && this.level === 2 ? null : profiles[this.level].fps
  }
  due(now) {
    if (!this.fpsCap) return true
    if (now + 1 < this.next) return false
    const period = 1000 / this.fpsCap
    this.next = Math.max(now + period * 0.5, (this.next || now) + period)
    return true
  }
}
