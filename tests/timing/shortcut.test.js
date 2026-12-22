import assert from 'node:assert/strict'
import test from 'node:test'
import { sampleStats } from '../../scripts/relate/measure.mjs'
import { whatIf } from '../../src/relate/shortcut.js'
import { trialRoute } from '../../src/relate/statements/map.js'
import { conditions, tryLine } from '../../src/relate/statements/shortcut.js'
import { engine, persona, proposal, trialMind } from '../shortcut.js'

test('a shortcut trial takes under 1.5 ms at desktop p95', async (t) => {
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
  async function trials(db) {
    const times = []
    for (let i = 0; i < 1000; i++) {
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
  const warm = await trials(engine)
  t.diagnostic(JSON.stringify({ samplesPerBatch: 1000, warming, warm, desktopTargetMs: 1.5, clean }))
  for (const statement of [conditions, tryLine, trialRoute]) {
    const series = samples[statement.name]
    assert.equal(series.length, 1000)
    t.diagnostic(JSON.stringify({ warmingStatement: statement.name, ...sampleStats(series) }))
  }
  assert.ok(warm.p95 < 1.5, `shortcut trial p95 ${warm.p95.toFixed(3)} ms exceeds the 1.5 ms desktop budget`)
})
