import assert from 'node:assert/strict'
import test from 'node:test'
import { calibrationUnit } from '../../scripts/calibration.mjs'
import { rows } from '../../scripts/relate/engine.mjs'
import { sample, sampleStats } from '../../scripts/relate/measure.mjs'
import { randomFrom } from '../../src/botany.js'
import { freeMind } from '../../src/relate/mind.js'
import { choice, ranking } from '../../src/relate/statements/learn.js'
import { engine, randomContest, seasonedMind } from '../payoffs.js'

const CHOICE_SHARE = 1 / 40
test('choosing by payoff takes under a 40th of the calibration unit with over 500 payoffs', async (t) => {
  const unit = calibrationUnit()
  const { mind, spots, payoffs, scars } = await seasonedMind(42)
  t.after(() => freeMind(engine, mind))
  const random = randomFrom(7)
  const contests = Array.from({ length: 1000 }, () => ({
    ...randomContest(random, spots),
    run: mind.run,
    risk: random(),
    roll: random(),
  }))
  // The same contests for both statements, with only the parameters each one reads.
  const older = contests.map(({ context, target, d, x, run }) => ({ context, target, d, x, run }))
  const time = (statement, params) =>
    sampleStats(sample((i) => rows(mind.handle, statement, params[i % params.length]), 1000, 200))
  const chosen = time(choice, contests)
  const ranked = time(ranking, older)
  const share = chosen.median / unit
  t.diagnostic(JSON.stringify({ payoffs, scars, unit, share, choice: chosen, rank: ranked }))
  assert.ok(
    chosen.median < unit * CHOICE_SHARE,
    `${chosen.median.toFixed(3)} ms, ${share.toFixed(4)} of a unit`,
  )
})
