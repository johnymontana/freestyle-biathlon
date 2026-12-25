import assert from 'node:assert/strict'
import test from 'node:test'
import { calibrationUnit } from '../../scripts/calibration.mjs'
import { sampleStats } from '../../scripts/relate/measure.mjs'
import { circuitFeelings } from '../../src/relate/feelings.js'
import { createMind, freeMind, readTurn } from '../../src/relate/mind.js'
import { mindView, recordTurn } from '../../src/relate/record.js'
import { absent } from '../../src/relate/statements/history.js'
import { recordStrike, turnAhead } from '../../src/relate/statements/holds.js'
import { turn } from '../../src/relate/statements/mind.js'
import { read } from '../count.js'
import { engine, entries, lattice, lines } from '../minds.js'

// Limits on the median and on the 95th percentile, in calibration units (scripts/calibration.mjs).
//
// Measured 2026-12-23 on a 4-core x64 machine with Node 22, a process a run: 20 runs idle and 18
// beside three heats, with a unit of 64 to 118 ms. The shares of both overlap. A usual record took
// 0.026 to 0.041 of a unit (2.3 to 3.3 ms), a busy one 0.145 to 0.233 (13.3 to 20.4 ms),
// mind.recordStrike 0.024 to 0.036 (2.2 to 3.2 ms), mind.turnAhead 0.014 to 0.022 (1.2 to 2.0 ms) and
// every other statement at most 0.022. Each limit is 2.1 to 2.8 times the slowest run, or more.
//
// What a statement declares (budgetMs) is for a machine with a unit of 80 ms. The four that say so here
// may take twice that at the median. Nothing in the game reads the figure.
const declared = ({ budgetMs }) => (2 * budgetMs) / 80
const OTHER = 1 / 20
const LIMITS = {
  usual: 1 / 10,
  busy: 1 / 2,
  'mind.recordStrike': declared(recordStrike),
  'mind.turnAhead': declared(turnAhead),
  'mind.turn': declared(turn),
  'mind.absent': declared(absent),
  'mind.witness': OTHER,
  'mind.cleanPass': OTHER,
  'mind.defendMate': OTHER,
  'mind.react': OTHER,
  'mind.crashed': OTHER,
  'mind.reviseSeen': OTHER,
  'mind.sawSnow': OTHER,
  'mind.reviseLocal': OTHER,
  'mind.report': OTHER,
  'mind.intends': OTHER,
}
// The median passes a statement that is slow on every third call. Each limit on the 95th percentile is at
// least twice the worst share of 45 runs alone, and over the worst of 20 beside four busy processes:
//   mind.turnAhead      0.032 alone, 0.083 beside them (0.026 and 0.061 in 20 runs each by a second hand)
//   mind.recordStrike   0.058, 0.101
//   any other statement 0.024, 0.082, with a unit of 66 to 68 ms
//   a usual record      0.057, 0.095
//   a busy one          0.315, 0.560
// A race gives a read up after 8 ms. With every third mind.turnAhead 14 ms longer its share was 0.20 to 0.24,
// and 0.120 on a machine with a unit of 137 ms. 14 and 11 ms failed in every run and 8 ms in three of four.
// 6 ms passed, at 0.097 to 0.100, so the limit does not catch a read that is only just over those 8 ms. 14 ms
// also fail a usual record, mind.recordStrike and the statements tried of the rest, but not a busy record,
// which took 0.44 with them. The share of a delay is smaller where the unit is longer.
const SLOW = 1 / 10
const P95 = { usual: 1 / 8, busy: 3 / 4, 'mind.recordStrike': 1 / 8, 'mind.turnAhead': 1 / 10 }

// Each block opens a mind of its own, as a default race does, so its graph never outgrows the block.
// It starts with 20 known strikes and ends with 40. Riders on Rising Wolf ended six heats with 0 to 7.
const BLOCKS = 8
const TURNS = 20
const riders = entries()
const me = riders[0].id
const social = () => circuitFeelings().seed({ ...riders[0].persona, id: me }, riders.slice(1))
const mate = social().rivals.find((r) => r.mate).id
const [ana, ben] = riders.map((r) => r.id).filter((id) => id !== me && id !== mate)

const blank = (t) => ({
  t,
  traffic: null,
  seen: [],
  felt: [],
  crashes: [],
  saw: [],
  absent: [],
  strikes: [],
  report: null,
  intent: null,
})
// The nth strike, each at a trunk of its own, 25 m from the last.
const strike = (n, how = 'saw') => ({
  seq: 1000 + n,
  how,
  mine: how === 'crashed',
  rider: how === 'crashed' ? me : ana,
  line: -1,
  d: 300 + 25 * n,
  x: (n % 5) - 2,
  t: n,
  fall: 1002 + n,
})
const OLD = 20

// The commonest turn with news: two patches of snow, one of them now other than believed.
const usual = (i, [a, b]) => ({
  ...blank(100 + i),
  saw: [
    { ...a, conf: i % 2 ? 0.1 : 0.9 },
    { ...b, conf: 0.5 },
  ],
})
// All that one turn can bring at once.
const busy = (i, [a, b, ...free], gone) => ({
  ...usual(i, [a, b]),
  strikes: [strike(OLD + i, i % 2 ? 'crashed' : 'saw')],
  seen: [
    { seq: 10 * i, kind: 'overtake', rider: ana, other: me, d: i, t: 100 + i },
    { seq: 10 * i + 1, kind: 'shove', rider: ben, other: mate, d: i, t: 100 + i },
    { seq: 10 * i + 2, kind: 'shove', rider: ben, other: me, d: i, t: 100 + i },
    { seq: 10 * i + 3, kind: 'fall', rider: me, other: null, d: i, t: 100 + i },
  ],
  crashes: [{ ...free[i], t: 100 + i, event: 10 * i + 3 }],
  absent: [gone[i]],
  report: {
    key: 'timing|draft|' + ana,
    context: 'timing',
    target: ana,
    tactic: 'draft',
    gain: i % 3,
    scars: [],
  },
  intent: { tactic: 'draft', target: ana, lane: null, expiry: 110 + i, reason: 'map' },
})

test('a turn’s record and the read of known trunks take under their shares of the calibration unit', async (t) => {
  const samples = {}
  const add = (name, ms) => (samples[name] ??= []).push(ms)
  const units = []
  for (let block = -1; block < BLOCKS; block++) {
    if (block >= 0) units.push(calibrationUnit(1))
    const feelings = social()
    const mind = await createMind(engine, riders[0].persona, {
      lattice,
      lines,
      seed: 7,
      map: true,
      reprices: false,
      social: feelings,
      rivals: feelings.rivals,
    })
    try {
      const held = new Set(read(mind.handle, 'MATCH (s:Spot) RETURN s.key AS key').map((s) => s.key))
      const cells = lattice.cells
        .filter((c) => !held.has(c.key))
        .map(({ key, station, lane }) => ({ kind: 'ice', spot: key, station, lane }))
      const believed = cells.slice(100, 130)
      const send = async (name, record) => {
        const message = structuredClone({ mind: mindView(mind), records: [record] })
        const start = performance.now()
        const done = await recordTurn(engine, mind.handle, message)
        const took = performance.now() - start
        mind.revisionSeq = done.revisionSeq
        // The first block compiles the engine's code paths.
        if (!name || block < 0) return done
        add(name, took)
        if (name === 'busy') for (const [statement, ms] of done.calls) add(statement, ms)
        return done
      }
      await send(null, {
        ...blank(50),
        strikes: Array.from({ length: OLD }, (_, n) => strike(n, n % 3 ? 'saw' : 'crashed')),
        saw: believed.map((c) => ({ ...c, conf: 0.6 })),
      })
      for (let i = 0; i < TURNS; i++) await send('usual', usual(i, cells))
      for (let i = 0; i < TURNS; i++) {
        const done = await send('busy', busy(i, cells, believed))
        assert.equal(done.strikes.length, 1)
        // The 200 m ahead of a rider, with eight known trunks in them.
        const ms = []
        const timed = { call: (handle, statement, params) => engine.call(handle, statement, params, ms) }
        const near = [ana, ben, mate].map((id) => ({ id }))
        const { trunks } = await readTurn(timed, mind, 40, near, { d: 400, to: 600, line: -1 })
        assert.equal(trunks.length, 8)
        // And the read of a rider with none ahead.
        await readTurn(timed, mind, 40, near)
        if (block >= 0) (add('mind.turnAhead', ms[0]), add('mind.turn', ms[1]))
      }
    } finally {
      await freeMind(engine, mind)
    }
  }
  // Every statement timed has a limit, and every limit a statement.
  assert.deepEqual(Object.keys(samples).sort(), Object.keys(LIMITS).sort())
  const unit = sampleStats(units).median
  const missed = []
  for (const [name, times] of Object.entries(samples)) {
    const { median, p95, worst } = sampleStats(times)
    const share = median / unit
    const text = `${name}: median ${median.toFixed(3)} ms, ${share.toFixed(4)} of a ${unit.toFixed(1)} ms unit`
    t.diagnostic(
      `${text}; p95 ${p95.toFixed(2)} (${(p95 / unit).toFixed(4)}), worst ${worst.toFixed(2)}, ${times.length} samples`,
    )
    if (share >= LIMITS[name]) missed.push(text + ', limit ' + LIMITS[name])
    const slow = p95 / unit
    const most = P95[name] ?? SLOW
    if (slow >= most) missed.push(`${name}: p95 ${slow.toFixed(4)} of a unit, limit ${most.toFixed(4)}`)
  }
  assert.deepEqual(missed, [])
})
