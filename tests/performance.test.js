import assert from 'node:assert/strict'
import test from 'node:test'
import { Graphics, profiles } from '../src/graphics.js'
import { FrameTimes, createMonitor, qualityReadout } from '../src/performance.js'

test('a 120 Hz display reports the actual drawing cadence including the 30 FPS cap', () => {
  for (const [level, adaptive, fps] of [
    [0, true, 30],
    [1, true, 60],
    [2, false, 120],
  ]) {
    const frames = new FrameTimes()
    const graphics = new Graphics(level, adaptive)
    for (let i = 0; i <= 600; i++) {
      const ts = (i * 1000) / 120
      if (graphics.due(ts)) frames.record(ts)
    }
    const result = frames.snapshot()
    assert.ok(Math.abs(result.fps - fps) < 0.01)
    assert.ok(Math.abs(result.mean - 1000 / fps) < 0.01)
    assert.ok(Math.abs(result.p95 - 1000 / fps) < 0.01)
  }
})

test('the rolling window preserves stalls and discards pauses and old samples', () => {
  const frames = new FrameTimes()
  frames.record(0)
  frames.record(0)
  assert.equal(frames.snapshot(), null)
  for (let t = 10; t <= 180; t += 10) frames.record(t)
  frames.record(230)
  frames.record(530)
  const stats = frames.snapshot()
  assert.equal(stats.p95, 50)
  assert.equal(stats.mean, 26.5)
  assert.equal(Math.max(...frames.peaks), 300)
  for (let t = 550; t <= 2550; t += 20) frames.record(t)
  assert.deepEqual(frames.snapshot(), { fps: 50, mean: 20, p95: 20 })
  assert.equal(Math.max(...frames.peaks), 20)
  frames.reset()
  frames.record(1000000)
  assert.equal(frames.snapshot(), null)
  frames.record(1000025)
  assert.deepEqual(frames.snapshot(), { fps: 40, mean: 25, p95: 25 })
})

test('the active renderer and the requested profile have separate readouts', () => {
  const graphics = new Graphics(2, true)
  const renderer = { domElement: { width: 1100, height: 720 }, getPixelRatio: () => 1.124 }
  for (let n = 0; n < 70; n++) graphics.sample(1 / 30)
  const result = qualityReadout(graphics, graphics.detail, renderer)
  assert.equal(result.mode, 'Auto · Ultra → Balanced')
  assert.equal(result.resolution, '1100×720 · 1.12×')
  assert.equal(result.shadows, '1024 px shadows')
  assert.equal(result.clouds, '17 cloud steps')
  assert.equal(result.budget, 60)
  for (let n = 0; n < 70; n++) graphics.sample(1 / 30)
  const reduced = qualityReadout(graphics, graphics.detail, renderer)
  assert.equal(reduced.mode, 'Auto · Ultra → Saver')
  assert.equal(reduced.budget, 60)
  graphics.configure(2, false)
  const fixed = qualityReadout(graphics, graphics.detail, renderer)
  assert.equal(fixed.mode, 'Fixed · Ultra')
  assert.equal(fixed.budget, null)
})

test('the monitor shows a cost row only for keys it has seen and averages them', () => {
  const row = {
    dataset: { cost: 'relate' },
    hidden: true,
    label: { textContent: '' },
    note: { textContent: '' },
  }
  row.querySelector = (selector) => (selector === 'b' ? row.label : row.note)
  const root = {
    hidden: true,
    querySelectorAll: (selector) =>
      selector === '[data-cost]'
        ? [row]
        : ['fps', 'mean', 'p95', 'mode', 'limit', 'resolution', 'shadows', 'clouds', 'density'].map(
            (stat) => ({ dataset: { stat }, textContent: '' }),
          ),
    querySelector: () => ({
      width: 1,
      height: 1,
      getContext: () => new Proxy({}, { set: () => true, get: () => () => {} }),
    }),
  }
  const graphics = new Graphics(2, false)
  const world = {
    quality: graphics.detail,
    renderer: { domElement: { width: 1, height: 1 }, getPixelRatio: () => 1 },
  }
  const monitor = createMonitor(root)
  monitor.frame(0, graphics, world, { relate: 1 })
  assert.equal(row.hidden, false)
  assert.equal(row.label.textContent, '1.00')
  monitor.frame(10, graphics, world, { relate: 1 })
  monitor.frame(20, graphics, world, { relate: 3 })
  monitor.frame(300, graphics, world, { relate: undefined })
  assert.equal(row.label.textContent, '2.00')
  monitor.frame(600, graphics, world)
  assert.equal(row.hidden, true)
  monitor.noteRelate({ source: 'pack', ms: 41.6 })
  assert.equal(row.note.textContent, ' · pack in 42 ms')
})

test('phases charge each span to the phase that ends it and minds come out of simulate', async () => {
  const { Phases, phaseNames, timedDrive } = await import('../src/performance.js')
  let now = 0
  const phases = new Phases(() => now)
  phases.reset()
  now = 2
  phases.lap('simulate')
  now = 2.5
  phases.lap('pose')
  now = 4
  phases.lap('placement')
  now = 7
  phases.lap('render')
  phases.begin()
  now = 8
  phases.lap('placement')
  assert.deepEqual(phases.snapshot(), { simulate: 2, minds: 0, pose: 0.5, placement: 2.5, render: 3 })
  const drive = timedDrive(() => (now += 0.25), phases)
  drive({}, {}, 0)
  drive({}, {}, 0)
  assert.equal(phases.ms.minds, 0.5)
  phases.reset()
  assert.deepEqual(Object.keys(phases.snapshot()), phaseNames)
  assert.ok(phaseNames.every((name) => phases.ms[name] === 0))
})

test('renderer counts read draw calls, triangles, programs and memory', async () => {
  const { rendererCounts, summarise } = await import('../src/performance.js')
  const renderer = {
    info: {
      render: { calls: 12, triangles: 3400 },
      memory: { textures: 5, geometries: 9 },
      programs: [{}, {}, {}],
    },
  }
  assert.deepEqual(rendererCounts(renderer), {
    calls: 12,
    triangles: 3400,
    programs: 3,
    textures: 5,
    geometries: 9,
  })
  assert.deepEqual(summarise([4, 1, 3, 2, 10]), { median: 3, p95: 10, max: 10, mean: 4 })
  assert.deepEqual(summarise([]), { median: 0, p95: 0, max: 0, mean: 0 })
})

test('the bench field holds eight riders who all follow the baseline policy', async () => {
  const { benchField } = await import('../src/frame-trial-heat.js')
  assert.equal(benchField.length, 8)
  for (const p of benchField)
    for (const key of ['skill', 'risk', 'aggression', 'accuracy', 'flair'])
      assert.ok(p[key] >= 0 && p[key] <= 1)
})

test('the bench heat steps the same way twice and charges policy time to minds', async () => {
  const { readFileSync } = await import('node:fs')
  const { gunzipSync } = await import('node:zlib')
  const { unpack } = await import('../src/terrain.js')
  const { makeCourse } = await import('../src/geo.js')
  const { Phases } = await import('../src/performance.js')
  const { benchHeat, benchOptions, fastForward, stepHeat } = await import('../src/frame-trial-heat.js')
  const data = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
  const course = makeCourse(
    unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)),
    'logan-pass',
  )
  const query = new URLSearchParams('bench=1&rivals=9&seed=3')
  const options = benchOptions(query, [course])
  assert.equal(options.course, course)
  assert.equal(options.rivals, 7)
  assert.equal(options.seconds, 20)
  assert.throws(() => benchOptions(new URLSearchParams('bench=nowhere'), [course]))
  const positions = () => {
    let now = 0
    const phases = new Phases(() => (now += 0.001))
    const heat = benchHeat(course, options.rivals, options.seed, phases)
    fastForward(heat, 2)
    phases.reset()
    for (let i = 0; i < 60; i++) stepHeat(heat, phases)
    assert.ok(phases.ms.minds > 0 && phases.ms.simulate > 0)
    return heat.riders.map((r) => [r.race.d, r.race.x])
  }
  const first = positions()
  assert.equal(first.length, 8)
  assert.ok(first.every(([d]) => d > 0))
  assert.deepEqual(positions(), first)
})

test('the frame gate fails a change that adds 50 draw calls or slows a CPU phase past its limit', async () => {
  const { baselineFrom, checkGateReports, compare, PHASE_LIMIT } = await import('../scripts/frame-gate.mjs')
  const phase = (mean) => ({ median: mean, p95: mean, mean })
  // cpu holds the page's CPU rounds: the fastest calibration and each phase's fastest round.
  const report = (calls, { pose = 0.04, unit = 60, isolated = true } = {}) => ({
    course: 'logan-pass',
    rivals: 7,
    counts: { median: { calls, triangles: 1_800_000, programs: 40, textures: 140, geometries: 980 } },
    phases: {
      simulate: phase(0.1),
      minds: phase(0.02),
      pose: phase(0.15),
      placement: phase(1),
      render: phase(3),
    },
    cpu: { rounds: 15, frames: 240, unit, isolated, phases: { simulate: 0.013, minds: 0.004, pose } },
    rate: 1,
    canvas: '640×360',
    gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)',
  })
  for (const calls of [400, 968, 2000]) {
    const baseline = baselineFrom([report(calls)])
    const failed = (r) =>
      compare([r], baseline)
        .filter((row) => !row.ok)
        .map((row) => row.measure)
    assert.deepEqual(failed(report(calls)), [])
    assert.deepEqual(failed(report(calls + 30)), [])
    assert.deepEqual(failed(report(calls + 50)), ['calls'])
    // A machine twice as slow doubles the unit and the phases with it.
    assert.deepEqual(failed(report(calls, { pose: 0.08, unit: 120 })), [])
    // A slower pose solver on the same machine fails once past the limit.
    assert.deepEqual(failed(report(calls, { pose: 0.04 * PHASE_LIMIT * 0.98 })), [])
    assert.deepEqual(failed(report(calls, { pose: 0.04 * PHASE_LIMIT * 1.02 })), ['pose ms'])
  }
  assert.throws(() => compare([report(1)], {}), /--gate --update/)
  // A baseline from before the CPU rounds has no cpu ratios.
  assert.throws(
    () => compare([report(1)], { 'logan-pass · 7 rivals': { counts: {}, phases: {} } }),
    /--gate --update/,
  )
  // Without isolation the page's clock is too coarse to time a rider's policy.
  assert.throws(() => compare([report(1, { isolated: false })], baselineFrom([report(1)])), /isolated/)
  // A local update takes the counts but keeps the runner's CPU ratios.
  const runner = baselineFrom([report(400, { pose: 0.08 })])
  const local = baselineFrom([report(410)], runner)
  assert.equal(local['logan-pass · 7 rivals'].counts.calls, 410)
  assert.deepEqual(local['logan-pass · 7 rivals'].cpu, runner['logan-pass · 7 rivals'].cpu)
  // An entry from before the CPU rounds has no ratios to keep, so the report's are taken.
  const old = { 'logan-pass · 7 rivals': { counts: {}, phases: { pose: 0.002 } } }
  assert.deepEqual(
    baselineFrom([report(410)], old)['logan-pass · 7 rivals'].cpu,
    baselineFrom([report(410)])['logan-pass · 7 rivals'].cpu,
  )
  // --from takes only the gate's own reports.
  checkGateReports([report(400)])
  assert.throws(() => checkGateReports([{ ...report(400), rate: 4 }]), /--gate/)
  assert.throws(() => checkGateReports([{ ...report(400), canvas: '960×540' }]), /--gate/)
  assert.throws(() => checkGateReports([report(400, { isolated: false })]), /--gate/)
})

test('each profile caps fully posed rivals at the judged limits from #55', () => {
  assert.deepEqual(
    profiles.map((p) => ({ name: p.name, ...p.rivalLimits })),
    [
      { name: 'Battery saver', posed: 2, shadows: false },
      { name: 'Balanced', posed: 3, shadows: true },
      { name: 'Ultra', posed: 7, shadows: true },
    ],
  )
  for (let i = 1; i < profiles.length; i++)
    assert.ok(profiles[i].rivalLimits.posed >= profiles[i - 1].rivalLimits.posed)
  // Adaptive detail lowers the cap with the rest of the tier under load.
  const graphics = new Graphics(2, true)
  assert.equal(graphics.detail.rivalLimits.posed, 7)
  for (let n = 0; n < 70; n++) graphics.sample(1 / 30)
  assert.ok(graphics.detail.rivalLimits.posed < 7)
  assert.ok(Object.isFrozen(graphics.detail.rivalLimits))
})
