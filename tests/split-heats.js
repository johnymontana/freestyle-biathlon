// Races the heats of tests/split-field.test.js over the runner's cores: each takes several seconds.
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { comparisonArms, splitArms } from '../scripts/relate/comparison-plan.mjs'
import { gridHalves, passObserver, splitHeat, splitSwitches } from '../scripts/relate/split-field.mjs'

export const NAMES = 'map,knowledge,payoffs,what-if,repeat'
const plan = { learning: 'off', map: 'on' }
export const off = splitArms({ ...plan, split: NAMES })
const arms = comparisonArms({ ...plan, ablate: NAMES })

// A job is one heat of eight minds on Rising Wolf: { seed, rules }, with one of
//   arm    the whole field on that arm
//   every  these switches for every rider of a full-mind field
//   split  the arm that half a full-mind field has off, and `swap`
// Its result holds everything that happened, and what every rider meant and when.
async function race({ seed, rules, arm = 'mind', every, split, swap = 0 }) {
  const { heatSetup } = await import('../scripts/relate/heat-runner.mjs')
  const { runMindHeat } = await import('../scripts/relate/minds-runner.mjs')
  const { qualityObserver } = await import('../scripts/relate/race-quality.mjs')
  const { course, engine, lattice, world } = await import('./minds.js')
  const setup = heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy: 'mind' })
  const entries = setup.make()
  const quality = qualityObserver()
  const passes = passObserver()
  const { heat } = await runMindHeat(course, entries, {
    seed,
    rules,
    start: setup.start,
    engine,
    world,
    lattice,
    lines: setup.lines,
    brains: entries.brains,
    each: (h) => (quality.each(h), passes.each(h)),
    ...setup.options,
    ...arms[arm],
    ...(every && { perRider: () => every }),
    ...(split && { perRider: splitSwitches(off[split], swap) }),
  })
  return {
    story: {
      events: heat.events,
      intents: heat.intents,
      splits: heat.splits,
      finish: heat.standings().map((r) => [r.id, r.finishedAt, r.race.score, r.towSeconds]),
    },
    lanes: heat.riders.map(({ id, lane }) => ({ id, lane })),
    halves: gridHalves(heat.riders),
    sides: splitHeat(heat, passes.made, swap),
    quality: quality.result(heat),
  }
}

// The results in the order of the jobs.
export async function raceAll(jobs) {
  const results = new Array(jobs.length)
  let next = 0
  const lane = () =>
    new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url))
      let i
      const give = () => {
        if (next < jobs.length) worker.postMessage(jobs[(i = next++)])
        else worker.terminate().then(resolve, reject)
      }
      worker.on('message', (result) => ((results[i] = result), give()))
      worker.once('error', reject)
      give()
    })
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism(), jobs.length) }, lane))
  return results
}

if (!isMainThread) parentPort?.on('message', async (job) => parentPort.postMessage(await race(job)))
