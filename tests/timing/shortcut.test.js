import assert from 'node:assert/strict'
import test from 'node:test'
import { sampleStats } from '../../scripts/relate/measure.mjs'
import { calibrate } from '../../src/frame-trial-heat.js'
import { whatIf } from '../../src/relate/shortcut.js'
import { trialRoute } from '../../src/relate/statements/map.js'
import { conditions, tryLine } from '../../src/relate/statements/shortcut.js'
import { engine, persona, proposal, trialMind } from '../shortcut.js'

// The median trial as a share of the calibration unit (scripts/calibration.mjs). A calibration runs
// before every block of trials, so both see the same clock speed and the same competing work.
//
// The limit was 1.5 ms at p95. One stall longer than a trial moves that figure, and hosts differ:
// CI's median trial has read 0.63 to 1.21 ms, and its slowest runner missed the limit at 1.516 ms.
// Measured 2026-12-22 on four cores, one process a run: 0.0116 to 0.0132 units on Node 22 (30 runs)
// and 0.0131 to 0.0139 on Node 24 (15). With four CPU burners p95 reached 14 ms and the share was
// 0.0063 to 0.0132 (37 runs): a calibration loses more time to them than a trial does. Five CI runs
// that timed the unit in the same job gave 0.0124 to 0.0150. A trial done twice took 0.0249 to 0.0260.
//
// In the race worker a 50th of a unit is 1.8 ms on that 92 ms host, inside the 2 ms of engine time
// after which the next frame starts no turn (FRAME_BUDGET_MS in src/relate/scheduler.js).
const TRIAL_SHARE = 1 / 50
const BLOCKS = 20

test('a shortcut trial takes under a 50th of the calibration unit at the median', async (t) => {
  const mind = await trialMind(t)
  const samples = {}
  const timed = {
    ...engine,
    transaction(handle, fn, opts) {
      return engine.transaction(
        handle,
        (tx) =>
          fn({
            call(statement, params) {
              return tx.call(statement, params, (samples[statement.name] ??= []))
            },
          }),
        opts,
      )
    },
  }
  const p = proposal(mind)
  // Keep startup visible while V8 tiers up the Relate WASM. Both batches
  // time every call from before begin until rollback has completed.
  let clean
  const units = []
  async function trials(db, before) {
    const times = []
    for (let i = 0; i < 1000; i++) {
      if (i % (1000 / BLOCKS) === 0) before?.()
      const t0 = performance.now()
      const choice = await whatIf(db, mind, p, persona.risk)
      times.push(performance.now() - t0)
      clean ??= choice
      assert.deepEqual(choice, clean)
    }
    return { first: times[0], ...sampleStats(times) }
  }
  const warming = await trials(timed)
  assert.ok(clean.take)
  const warm = await trials(engine, () => {
    const t0 = performance.now()
    calibrate()
    units.push(performance.now() - t0)
  })
  const unit = sampleStats(units).median
  t.diagnostic(JSON.stringify({ samplesPerBatch: 1000, warming, warm, unit, clean }))
  // The share cannot see one more cheap statement. Each trial makes these three calls and no other.
  assert.deepEqual(Object.keys(samples), [conditions.name, tryLine.name, trialRoute.name])
  for (const statement of [conditions, tryLine, trialRoute]) {
    const series = samples[statement.name]
    assert.equal(series.length, 1000)
    t.diagnostic(JSON.stringify({ warmingStatement: statement.name, ...sampleStats(series) }))
  }
  const share = warm.median / unit
  const message = `median trial ${warm.median.toFixed(3)} ms, ${share.toFixed(4)} of a ${unit.toFixed(1)} ms unit`
  t.diagnostic(message)
  assert.ok(share < TRIAL_SHARE, message)
})
