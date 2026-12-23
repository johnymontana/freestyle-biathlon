import assert from 'node:assert/strict'
import test from 'node:test'
import { buildDb, loadEngine, rows } from '../../scripts/relate/engine.mjs'
import { sampleStats } from '../../scripts/relate/measure.mjs'
import { grid, linesFor } from '../../scripts/relate/heat-runner.mjs'
import { calibrate } from '../../src/frame-trial-heat.js'
import { makeCourse } from '../../src/geo.js'
import { Heat } from '../../src/heat.js'
import { doorsOf } from '../../src/relate/entrance.js'
import { courseLattice } from '../../src/relate/lattice.js'
import { doorTrial, shortcuts } from '../../src/relate/map.js'
import { createMind, freeMind } from '../../src/relate/mind.js'
import { whatIf } from '../../src/relate/shortcut.js'
import { tryFork } from '../../src/relate/trial.js'
import { trialRoute } from '../../src/relate/statements/map.js'
import { conditions, tryLine } from '../../src/relate/statements/shortcut.js'
import { cast } from '../../src/rivals/personas.js'
import { engine, persona, proposal, trialMind } from '../shortcut.js'

// Two limits on the median trial and one on slow trials. The first is against a fixed Relate
// transaction on its own small graph, run in turn with the trial: a scan, a priced write, a Dijkstra
// search and a rollback, as in a trial. Both see the same host, Node version and competing work, so
// their ratio holds still where milliseconds and calibration units do not. Never tune the reference
// with the trial.
//
// Measured 2026-12-23 on four cores, one process a run, 76 runs on Node 22 and 24, half of them
// with four CPU burners: 1.13 to 1.26 reference transactions, while the median trial read 0.89 to
// 1.84 ms.
//
// The ratio cannot see a Relate build that slows both, so the second limit is a 40th of the
// calibration unit (scripts/calibration.mjs). The trial took 0.0116 to 0.0208 of it idle: the unit is
// plain JavaScript and follows WASM speed loosely. That is why it is the outer limit.
//
// The old limit was 1.5 ms at p95. Stalls move p95, and an idle host here and CI's slowest runner both
// missed it. But a median cannot see a slowdown of fewer than half the trials, so the third limit is on
// the share of trials that used over 2.5 times their median CPU time, less the same share of the
// reference transactions. CPU time leaves out the waits for a busy core: by the clock the unslowed
// share reached 0.064 with burners, too close to a real slowdown. By CPU time it was -0.014 to 0.006
// in 71 runs, 40 of them with burners. With one trial in ten made three times as long it was 0.072 to
// 0.100, and with one in twenty 0.031 to 0.052. Fewer than that, or a minority slowed by less than 2.5
// times, still passes.
const REFERENCE_RATIO = 1.5
const TRIAL_SHARE = 1 / 40
const SLOW_EXCESS = 0.03
const BLOCKS = 20

const cpuNow = () => {
  const { user, system } = process.cpuUsage()
  return (user + system) / 1000
}
const slowShare = (times) => {
  const limit = 2.5 * sampleStats(times).median
  return times.filter((ms) => ms > limit).length / times.length
}

// Sixty stations of five lanes, with a priced step to each neighbouring lane of the next station.
const STATIONS = 60
const LANES = 5
const text = {
  index: 'CREATE INDEX ref_id FOR (n:Ref) ON (n.id)',
  cells: 'UNWIND $cells AS c CREATE (:Ref {id: c.id, st: c.st, w: c.w})',
  steps: `UNWIND $steps AS s MATCH (a:Ref), (b:Ref) WHERE a.id = s.a AND b.id = s.b
          CREATE (a)-[:STEP {cost: s.cost}]->(b)`,
  scan: `MATCH (n:Ref) WHERE n.st >= $first AND n.st <= $last
         WITH n.st AS st, max(n.w) AS w RETURN sum(w) AS w`,
  price: 'MATCH (n:Ref)<-[e]-() WHERE n.id IN $ids SET e.cost = $cost',
  search: `MATCH (a:Ref {id: $from}), (b:Ref {id: $to})
           CALL apoc.algo.dijkstra(a, b, 'STEP>', 'cost') YIELD path, weight
           RETURN weight, length(path) AS hops`,
}
const reference = Object.fromEntries(
  Object.entries(text).map(([name, text]) => [name, { name: 'reference.' + name, text }]),
)

async function referenceTrial(t) {
  const cells = []
  const steps = []
  for (let st = 0; st < STATIONS; st++)
    for (let lane = 0; lane < LANES; lane++) {
      const id = st * LANES + lane
      cells.push({ id, st, w: ((st * 7 + lane * 3) % 11) / 11 })
      for (const to of [lane - 1, lane, lane + 1])
        if (st + 1 < STATIONS && to >= 0 && to < LANES)
          steps.push({ a: id, b: (st + 1) * LANES + to, cost: 1 + ((id + 2 * lane + to) % 7) / 7 })
    }
  const db = buildDb(await loadEngine(), [
    [reference.index, {}],
    [reference.cells, { cells }],
    [reference.steps, { steps }],
  ])
  t.after(() => db.free())
  return () => {
    db.begin()
    rows(db, reference.scan, { first: 10, last: 40 })
    rows(db, reference.price, { ids: [102, 107, 112, 117], cost: 2 })
    const [route] = rows(db, reference.search, { from: 2, to: 102 })
    db.rollback()
    assert.equal(route.hops, 20)
  }
}

test('a shortcut trial takes under 1.5 reference transactions and a 40th of the calibration unit, with few slow ones', async (t) => {
  const mind = await trialMind(t)
  const refer = await referenceTrial(t)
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
  let references
  let cpu
  async function trials(db, before) {
    const times = []
    references = []
    cpu = { trial: [], reference: [] }
    for (let i = 0; i < 1000; i++) {
      if (i % (1000 / BLOCKS) === 0) before?.()
      const c0 = cpuNow()
      const t0 = performance.now()
      const choice = await whatIf(db, mind, p, persona.risk)
      const t1 = performance.now()
      times.push(t1 - t0)
      const c1 = cpuNow()
      const t2 = performance.now()
      refer()
      references.push(performance.now() - t2)
      cpu.reference.push(cpuNow() - c1)
      cpu.trial.push(c1 - c0)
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
  const fixed = sampleStats(references)
  t.diagnostic(JSON.stringify({ samplesPerBatch: 1000, warming, warm, reference: fixed, unit, clean }))
  // Neither limit sees one more cheap statement. Each trial makes these three calls and no other.
  assert.deepEqual(Object.keys(samples), [conditions.name, tryLine.name, trialRoute.name])
  for (const statement of [conditions, tryLine, trialRoute]) {
    const series = samples[statement.name]
    assert.equal(series.length, 1000)
    t.diagnostic(JSON.stringify({ warmingStatement: statement.name, ...sampleStats(series) }))
  }
  const ratio = warm.median / fixed.median
  const share = warm.median / unit
  const excess = slowShare(cpu.trial) - slowShare(cpu.reference)
  const message = `median trial ${warm.median.toFixed(3)} ms, ${ratio.toFixed(3)} of a ${fixed.median.toFixed(3)} ms reference, ${share.toFixed(4)} of a ${unit.toFixed(1)} ms unit, slow trials ${excess.toFixed(3)} above the reference`
  t.diagnostic(message)
  assert.ok(ratio < REFERENCE_RATIO, message)
  assert.ok(share < TRIAL_SHARE, message)
  assert.ok(excess < SLOW_EXCESS, message)
})

// The trial before a heat (src/relate/trial.js) plans twice, over the 46 stations of Numa Woods from the
// range to the merge on a map with every lane. No frame waits for it, only the loading screen, so its
// limits are its own and set by the same three measures.
//
// Measured 2026-12-23 on one host of four cores with Node 22, one process a run, 35 runs, 14 of them with
// four CPU burners: 1.56 to 1.60 reference transactions, 0.0141 to 0.0194 of the calibration unit, and
// a slow share 0.057 below to 0.010 above the reference's, while the median read 1.71 to 1.78 ms. Eight
// more runs agreed, but one inside the whole suite read 1.76 and 2.26 ms, so the first limit leaves less
// room than those runs suggest. Since the reference often has the more slow ones here, a slowdown of
// fewer than about one trial in ten may pass the third.
const OPENING_RATIO = 1.9
const OPENING_SHARE = 1 / 40
const OPENING_EXCESS = 0.03

test('a trial before the heat takes under 1.9 reference transactions and a 40th of the calibration unit, with few slow ones', async (t) => {
  const course = makeCourse(grid, 'numa-woods')
  const lattice = courseLattice(course)
  const rider = cast[0]
  const entry = { id: rider.id, name: rider.name, persona: rider, drive() {} }
  const heat = new Heat(course, [entry], { seed: 1, rules: '2' })
  const doors = doorsOf(heat)
  const mind = await createMind(engine, rider, {
    ...{ lattice, lines: linesFor(course), map: true, seed: 1, doors },
  })
  t.after(() => freeMind(engine, mind))
  const refer = await referenceTrial(t)
  const fork = shortcuts(lattice).get(doors[0].i)
  const it = doorTrial(lattice, rider, fork, doors[0], { d: 0, lateral: 0 })
  const clean = await tryFork(engine, mind.handle, it)
  assert.ok(clean.saves > 0)
  const TRIALS = 400
  let times, references, cpu, units
  for (const timed of [false, true]) {
    ;[times, references, units] = [[], [], []]
    cpu = { trial: [], reference: [] }
    for (let i = 0; i < TRIALS; i++) {
      if (timed && i % (TRIALS / BLOCKS) === 0) {
        const t0 = performance.now()
        calibrate()
        units.push(performance.now() - t0)
      }
      const c0 = cpuNow()
      const t0 = performance.now()
      const way = await tryFork(engine, mind.handle, it)
      times.push(performance.now() - t0)
      const c1 = cpuNow()
      const t1 = performance.now()
      refer()
      references.push(performance.now() - t1)
      cpu.reference.push(cpuNow() - c1)
      cpu.trial.push(c1 - c0)
      assert.deepEqual(way, clean)
    }
  }
  const unit = sampleStats(units).median
  const median = sampleStats(times).median
  const ratio = median / sampleStats(references).median
  const share = median / unit
  const excess = slowShare(cpu.trial) - slowShare(cpu.reference)
  const message = `median trial ${median.toFixed(3)} ms, ${ratio.toFixed(3)} reference transactions, ${share.toFixed(4)} of a ${unit.toFixed(1)} ms unit, slow trials ${excess.toFixed(3)} above the reference`
  t.diagnostic(message)
  assert.ok(ratio < OPENING_RATIO, message)
  assert.ok(share < OPENING_SHARE, message)
  assert.ok(excess < OPENING_EXCESS, message)
})
