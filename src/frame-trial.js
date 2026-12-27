// The frame bench (#173): ?bench=<course>&rivals=N&seed=S draws one seeded heat at a fixed
// step and reports JSON. Every rider follows the frozen baseline policy and the heat advances
// exactly 1/60 s a frame, whatever the display does, so two runs draw the same frames. The
// camera is the chase camera on the first entry, so it follows the same path every run.
// Rivals are drawn as full-detail clones of the skier, one material set each, like the
// review's ?clones patch. Lower-detail rivals (#54, #171) can replace them here.
import { Phases, phaseNames, rendererCounts, summarise } from './performance.js'
import { benchHeat, calibrate, fastForward, FRAME, stepHeat } from './frame-trial-heat.js'
import { skier } from './rider.js'
import { figureAssets, skierCopy } from './scene-assets.js'
import { locate, track } from './world.js'

export { benchOptions } from './frame-trial-heat.js'
// Rivals further than this from the camera rider are hidden, as HIDE_BEYOND in src/rivals/view.js.
const FAR = 400

// One full-detail skier per rival, each with its own bones and materials. World.dispose
// releases them with the rest of the scene.
async function rivalViews(world, count, shadows) {
  if (!count) return []
  const [figures, sky] = await Promise.all([figureAssets(), world.skyMap])
  return Array.from({ length: count }, () => {
    const view = skier(sky, skierCopy(figures.skier))
    if (!shadows) view.root.traverse((obj) => (obj.castShadow = false))
    world.raceObjects.add(view.root)
    return view
  })
}

// Places and poses each rival, charging the ground query to placement and the solver to pose.
function placeRivals(world, views, riders, lead, options, phases) {
  phases.begin()
  for (let i = 0; i < views.length; i++) {
    const { root, pose } = views[i]
    const r = riders[i].race
    root.visible = r.phase !== 'done' && Math.abs(r.d - lead.d) < FAR
    if (!root.visible) continue
    const p = track(r.course, r.d, r.line)
    locate(root, p, r.x, r.lift + 0.025)
    if (options.ground && !r.air) {
      const hit = world.contact(r.d, root.position)
      if (hit) root.position.y = hit.point.y + 0.001 - (r.contact?.sink ?? 0)
    }
    phases.lap('placement')
    pose(r, r.elapsed + 3, null)
    phases.lap('pose')
  }
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))

function unitSample() {
  const start = performance.now()
  calibrate()
  return performance.now() - start
}

// The CPU measure the frame gate holds (#174). In drawn frames the phases total a few
// milliseconds and share the CPU with software WebGL, so their means swing with the runner.
// Here the same seeded heat runs again without drawing, in rounds that alternate with the
// calibration workload, and each keeps its fastest round. Contention only adds time, so the
// fastest round is the least disturbed, and alternating gives both the same machine. Times
// keep falling over the first rounds as the page settles, hence fifteen.
export const CPU_ROUNDS = 15
export const CPU_FRAMES = 240
const gated = ['simulate', 'minds', 'pose']

async function cpuRounds(world, options, seed, views, frame) {
  const units = []
  const rounds = []
  for (let k = 0; k < CPU_ROUNDS; k++) {
    await frame()
    units.push(unitSample())
    const phases = new Phases()
    const heat = benchHeat(options.course, options.rivals, seed, phases)
    const [lead, ...rivals] = heat.riders
    fastForward(heat, options.start)
    const spent = Object.fromEntries(gated.map((name) => [name, 0]))
    for (let i = 0; i < CPU_FRAMES; i++) {
      phases.reset()
      stepHeat(heat, phases)
      placeRivals(world, views, rivals, lead.race, options, phases)
      for (const name of gated) spent[name] += phases.ms[name]
    }
    rounds.push(spent)
  }
  const best = (xs) => Math.min(...xs)
  return {
    rounds: CPU_ROUNDS,
    frames: CPU_FRAMES,
    // The fastest calibration, and each phase's fastest round in milliseconds a frame.
    unit: best(units),
    phases: Object.fromEntries(gated.map((name) => [name, best(rounds.map((r) => r[name])) / CPU_FRAMES])),
    // Only a cross-origin isolated page has a clock fine enough for minds (scripts/bench.mjs).
    isolated: globalThis.crossOriginIsolated ?? false,
  }
}

function glInfo(renderer) {
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  return debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
}

// Draws one heat for options.seconds after options.warmup frames. measure: run the CPU
// rounds after it, which only the reported heat needs.
async function drawHeat(world, options, seed, overlay, frame, measure) {
  const phases = new Phases()
  const heat = benchHeat(options.course, options.rivals, seed, phases)
  const [lead, ...rivals] = heat.riders
  await world.load(lead.race)
  const views = await rivalViews(world, rivals.length, options.shadows)
  fastForward(heat, options.start)
  world.phases = phases
  // Count the shadow pass too: three resets the counts after it unless reset by hand.
  world.renderer.info.autoReset = false
  const total = options.warmup + Math.round(options.seconds / FRAME)
  const frames = { interval: [], work: [] }
  const times = Object.fromEntries(phaseNames.map((name) => [name, []]))
  const counts = []
  let clock = 0,
    last = null
  for (let i = 0; i < total; i++) {
    const ts = await frame()
    phases.reset()
    stepHeat(heat, phases)
    placeRivals(world, views, rivals, lead.race, options, phases)
    clock += FRAME
    world.renderer.info.reset()
    world.render(clock)
    if (i >= options.warmup) {
      const spent = phases.snapshot()
      const drawn = rendererCounts(world.renderer)
      if (last !== null) frames.interval.push(ts - last)
      frames.work.push(phaseNames.reduce((sum, name) => sum + spent[name], 0))
      for (const name of phaseNames) times[name].push(spent[name])
      counts.push(drawn)
      overlay?.(ts, spent, drawn)
    }
    last = ts
  }
  world.phases = null
  world.renderer.info.autoReset = true
  const cpu = measure ? await cpuRounds(world, options, seed, views, frame) : null
  return { frames, times, counts, lead, cpu }
}

// What the page holds after a heat, for the soak: the JS heap after a collection where the
// page allows one (Chromium with --js-flags=--expose-gc), and the GPU's geometries and textures.
async function holdings(world) {
  await new Promise((resolve) => setTimeout(resolve, 0))
  globalThis.gc?.()
  globalThis.gc?.()
  const { geometries, textures } = world.renderer.info.memory
  return { heap: performance.memory?.usedJSHeapSize ?? null, geometries, textures }
}

// Draws options.heats heats, each with the next seed, and reports the first. overlay(ts,
// phases, counts) is called after each measured frame when the page shows the monitor.
export async function runBench(world, options, { overlay = null, frame = nextFrame } = {}) {
  const soak = []
  let first = null
  for (let h = 0; h < options.heats; h++) {
    const result = await drawHeat(world, options, options.seed + h, overlay, frame, h === 0)
    first ??= result
    soak.push(await holdings(world))
  }
  const { frames, times, counts, lead, cpu } = first
  const median = (key) => summarise(counts.map((c) => c[key])).median
  const { width, height } = world.renderer.domElement
  return {
    course: options.course.id,
    run: options.course.run,
    rivals: options.rivals,
    seed: options.seed,
    seconds: options.seconds,
    warmup: options.warmup,
    cpu,
    profile: world.quality.name,
    ground: options.ground,
    shadows: options.shadows,
    frames: frames.work.length,
    canvas: width + '×' + height,
    pixelRatio: world.renderer.getPixelRatio(),
    gpu: glInfo(world.renderer),
    frame: summarise(frames.interval),
    work: summarise(frames.work),
    phases: Object.fromEntries(phaseNames.map((name) => [name, summarise(times[name])])),
    // Browsers coarsen performance.now, often to 0.1 ms, so read means for phases under that.
    // Counts include the shadow pass: the first measured frame, then the median over the run.
    counts: {
      start: counts[0],
      median: Object.fromEntries(Object.keys(counts[0] ?? {}).map((key) => [key, median(key)])),
    },
    heap: soak[0].heap,
    soak,
    lead: { d: Math.round(lead.race.d), phase: lead.race.phase },
  }
}
