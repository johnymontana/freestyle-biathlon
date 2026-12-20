// rivalLimits: how many rivals are drawn as fully posed skiers, and whether they cast
// shadows. The judged limits from one desktop measurement (#55): no laptop with integrated
// graphics or phone has been measured yet. Riders past the cap fall back to a cheaper view.
// Under adaptive detail (ADR 0018) the lower tier's limits apply, so the cap falls with load.
// spray: the snow specks the riders' spray may use at once (#167), the player's 1,400 before
// rivals on Battery saver. Scenery 0 uses compact ridges, 1 adds regional texture and 2 adds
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
    spray: 1400,
    scenery: 0,
    rivalLimits: Object.freeze({ posed: 2, shadows: false }),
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
    spray: 2400,
    scenery: 1,
    rivalLimits: Object.freeze({ posed: 3, shadows: true }),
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
    spray: 3600,
    scenery: 2,
    rivalLimits: Object.freeze({ posed: 7, shadows: true }),
  },
]

export function pixelRatio(profile, width, height, dpr) {
  return Math.min(dpr, profile.ratio, Math.sqrt(profile.pixels / (width * height)))
}

// Measure full RAF intervals. Two slow windows to reduce detail, six fast
// ones to restore it. The requested profile always controls the FPS cap.
export class Graphics {
  constructor(level, adaptive) {
    this.configure(level, adaptive)
  }
  configure(level, adaptive) {
    this.level = level
    this.adaptive = adaptive
    this.reset()
    this.cost = 0
  }
  reset() {
    this.elapsed = this.frames = this.pressure = 0
    this.next = 0
  }
  get detail() {
    const tier = profiles[Math.max(0, this.level - this.cost)]
    const scale = 0.84 ** Math.max(0, this.cost - this.level)
    return { ...tier, ratio: tier.ratio * scale, pixels: tier.pixels * scale ** 2 }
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
    if (this.pressure >= 2 && this.cost < this.level + 2) this.cost++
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
