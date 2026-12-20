import { profiles } from './graphics.js'

// Sample only submitted game frames. Keep real intervals, including stalls
// that the simulation's 120 ms cap deliberately excludes from race time.
const windowMs = 2000
export class FrameTimes {
  intervals = new Float64Array(512)
  peaks = new Float32Array(48)
  constructor() {
    this.reset()
  }
  reset() {
    this.last = null
    this.count = 0
    this.next = 0
  }
  record(now) {
    if (this.last !== null) {
      if (now <= this.last) return
      this.intervals[this.next] = now - this.last
      this.next = (this.next + 1) % this.intervals.length
      this.count = Math.min(this.count + 1, this.intervals.length)
    }
    this.last = now
  }
  snapshot() {
    const durations = []
    this.peaks.fill(0)
    let total = 0
    for (let n = 0; n < this.count && total < windowMs - 0.001; n++) {
      const ms = this.intervals[(this.next - 1 - n + this.intervals.length) % this.intervals.length]
      const bar = this.peaks.length - 1 - Math.floor((total * this.peaks.length) / windowMs)
      this.peaks[bar] = Math.max(ms, this.peaks[bar])
      total += ms
      durations.push(ms)
    }
    if (!durations.length) return null
    durations.sort((a, b) => a - b)
    const mean = total / durations.length
    return { fps: 1000 / mean, mean, p95: durations[Math.ceil(durations.length * 0.95) - 1] }
  }
}

// The phases of a frame, in the order the loop runs them. Simulate is the race or heat
// update without the rider policies, minds is the policies, pose solves skier joints,
// placement is everything else the world does before drawing, render is the draw call.
export const phaseNames = ['simulate', 'minds', 'pose', 'placement', 'render']

// Accumulates milliseconds per phase over one frame. lap(name) charges the time since the
// previous begin() or lap() to name, so a caller marks only the end of each piece of work.
export class Phases {
  constructor(now = () => performance.now()) {
    this.now = now
    this.ms = Object.fromEntries(phaseNames.map((name) => [name, 0]))
    this.mark = 0
  }
  reset() {
    for (const name of phaseNames) this.ms[name] = 0
    this.mark = this.now()
  }
  begin() {
    this.mark = this.now()
  }
  lap(name) {
    const t = this.now()
    this.ms[name] += t - this.mark
    this.mark = t
  }
  // Charge a span measured elsewhere, such as policy time inside a heat update.
  add(name, ms) {
    this.ms[name] += ms
  }
  snapshot() {
    return { ...this.ms }
  }
}

// What the last renderer.render call drew, shadow passes included, and what the GPU holds.
export function rendererCounts(renderer) {
  const { render, memory, programs } = renderer.info
  return {
    calls: render.calls,
    triangles: render.triangles,
    programs: programs?.length ?? 0,
    textures: memory.textures,
    geometries: memory.geometries,
  }
}

// Wrap a rider policy so the time it takes is charged to the minds phase.
export function timedDrive(drive, phases) {
  return (rider, heat, dt) => {
    const start = phases.now()
    drive(rider, heat, dt)
    phases.add('minds', phases.now() - start)
  }
}

const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0

// Median, 95th percentile and mean of a list of milliseconds, rounded to microseconds.
export function summarise(values) {
  const sorted = values.toSorted((a, b) => a - b)
  const round = (ms) => Math.round(ms * 1000) / 1000
  const mean = sorted.reduce((sum, ms) => sum + ms, 0) / Math.max(1, sorted.length)
  return {
    median: round(quantile(sorted, 0.5)),
    p95: round(quantile(sorted, 0.95)),
    // The longest, so a single stall such as a shader compile shows.
    max: round(sorted.at(-1) ?? 0),
    mean: round(mean),
  }
}

export function qualityReadout(graphics, active, renderer) {
  const selected = profiles[graphics.level]
  const budget = graphics.fpsCap
  const mode = graphics.adaptive ? 'Auto' : 'Fixed'
  const name = (p) => (p.name === 'Battery saver' ? 'Saver' : p.name)
  const change = selected.name === active.name ? name(active) : name(selected) + ' → ' + name(active)
  // Adaptive detail lowers the riders a step before the profile (#172).
  const own = profiles.find((p) => p.name === active.name)?.riders
  const riders = active.riders && active.riders !== own ? ' · fewer riders' : ''
  const { width, height } = renderer.domElement
  return {
    budget,
    mode: mode + ' · ' + change + riders,
    resolution: width + '×' + height + ' · ' + renderer.getPixelRatio().toFixed(2) + '×',
    shadows: active.shadows + ' px shadows',
    clouds: active.clouds + ' cloud steps',
    density: Math.round(100 * active.trees) + '% trees · ' + Math.round(100 * active.flakes) + '% snow',
  }
}

function drawGraph(canvas, peaks, budget) {
  const ctx = canvas.getContext('2d')
  const { width, height } = canvas
  const target = 1000 / (budget || 60)
  const scale = height / (target * 2.5)
  const stride = width / peaks.length
  ctx.clearRect(0, 0, width, height)
  for (let i = 0; i < peaks.length; i++) {
    const ms = peaks[i]
    if (!ms) continue
    const h = Math.max(1, Math.min(height, Math.round(ms * scale)))
    ctx.fillStyle = ms > target * 1.15 ? '#ffb663' : '#9cddff'
    ctx.fillRect(i * stride, height - h, stride - 1, h)
  }
  ctx.fillStyle = '#ddff31'
  ctx.fillRect(0, height - Math.round(target * scale), width, 1)
}

export function createMonitor(root) {
  const times = new FrameTimes()
  const fields = {}
  for (const el of root.querySelectorAll('[data-stat]')) fields[el.dataset.stat] = el
  const rows = {}
  for (const el of root.querySelectorAll('[data-cost]')) rows[el.dataset.cost] = el
  const graph = root.querySelector('canvas')
  const countLines = root.querySelectorAll('[data-counts]')
  let refreshAt = 0,
    costs = {}
  function set(field, value) {
    if (fields[field] && fields[field].textContent !== value) fields[field].textContent = value
  }
  return {
    hide() {
      if (root.hidden) return
      root.hidden = true
      times.reset()
      costs = {}
    },
    // Notes on the Relate line how this course's world opened: { source: 'pack' | 'built', ms }.
    noteRelate({ source, ms }) {
      rows.relate.querySelector('[data-note]').textContent = ` · ${source} in ${Math.round(ms)} ms`
    },
    // costs maps a cost name to the ms this frame spent on it, for example { relate: 0.4 }.
    // counts, from rendererCounts, shows the draw-call and memory lines; omit it to hide them.
    frame(now, graphics, world, frameCosts = {}, counts = null) {
      times.record(now)
      for (const [key, ms] of Object.entries(frameCosts)) {
        if (ms === undefined) continue
        const sum = (costs[key] ??= { ms: 0, frames: 0 })
        sum.ms += ms
        sum.frames++
      }
      if (!root.hidden && now < refreshAt) return
      root.hidden = false
      refreshAt = now + 250
      const stats = times.snapshot()
      const quality = qualityReadout(graphics, world.quality, world.renderer)
      set('fps', stats ? String(Math.round(stats.fps)) : '–')
      set('mean', stats ? stats.mean.toFixed(1) : '–')
      set('p95', stats ? stats.p95.toFixed(1) : '–')
      set('mode', quality.mode)
      set('limit', quality.budget ? quality.budget + ' cap' : 'Uncapped')
      set('resolution', quality.resolution)
      set('shadows', quality.shadows)
      set('clouds', quality.clouds)
      set('density', quality.density)
      for (const line of countLines) line.hidden = !counts
      if (counts) {
        set('calls', counts.calls + ' calls')
        set('triangles', (counts.triangles / 1000).toFixed(0) + 'k tris')
        set('programs', counts.programs + ' programs')
        set('memory', counts.textures + ' tex · ' + counts.geometries + ' geo')
      }
      for (const [key, row] of Object.entries(rows)) {
        const sum = costs[key]
        row.hidden = !sum
        if (sum) row.querySelector('b').textContent = (sum.ms / sum.frames).toFixed(2)
      }
      costs = {}
      drawGraph(graph, times.peaks, quality.budget)
    },
  }
}
