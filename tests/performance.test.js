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
