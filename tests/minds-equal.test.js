// The experiments that chose how a rider learns of trees raced a stand-in: plain JavaScript that handed
// each rider its rows of known trees (scripts/relate/stand-in.mjs). In the game the rider's own graph gives
// them. A heat raced on the one must be the heat raced on the other, event for event, or what the stand-in
// showed says nothing of the mind that ships.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { heatSetup, runHeat } from '../scripts/relate/heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { comparisonArms } from '../scripts/relate/comparison-plan.mjs'
import { learnedFrom, lineObserver, treeFalls, trunksIn } from '../scripts/relate/mind-measures.mjs'
import { trunkMemory } from '../scripts/relate/stand-in.mjs'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { courseLattice } from '../src/relate/lattice.js'
import { grid } from './grid.js'

const { tapedMinds } = await import('../src/relate/minds.js')

const arms = (over) => comparisonArms({ learning: 'off', map: 'on', mind: 'built', ...over })
const settings = ({ seed, rules }, policy = 'mind') => ({
  seed,
  riders: 8,
  rules,
  difficulty: 'normal',
  policy,
})

// Everything that happened in a heat, to compare with another's: every event in order with all its
// fields, and each rider's finish and score.
const storyOf = (heat) => ({
  events: heat.events,
  finish: heat.standings().map((r) => [r.id, r.finishedAt, r.race.score]),
})

let engine = null
const places = new Map()
async function place(id) {
  engine ??= await mindEngine({ worker: true })
  if (!places.has(id)) {
    const course = makeCourse(grid, id)
    places.set(id, { course, lattice: courseLattice(course), world: await courseWorld(engine, course) })
  }
  return places.get(id)
}

async function race(job, options, { standIn } = {}) {
  const { course, lattice, world } = await place(job.course)
  const setup = heatSetup(course, settings(job))
  const entries = setup.make()
  const lines = lineObserver()
  let memory = null
  let known = null
  const { heat } = await runMindHeat(course, entries, {
    ...{ seed: job.seed, rules: job.rules, fps: job.fps ?? 'unpaced', start: setup.start },
    ...{ engine, world, lattice, lines: setup.lines, brains: entries.brains, each: lines.each },
    ...setup.options,
    ...options,
    ...(standIn && { trunks: (h) => (memory = trunkMemory(h, standIn)) }),
    async onDone(field) {
      if (standIn || options.knows === 'none') return
      known = {}
      for (const rider of field.minds()) known[rider.id] = await trunksIn(engine, rider)
    },
  })
  const learned = memory ? memory.learned() : known && learnedFrom(known, heat, lines.places)
  return {
    ...storyOf(heat),
    intents: heat.intents,
    measures: learned && treeFalls(heat.events, lattice.trees, learned, lines.places),
    learned:
      learned &&
      learned
        .map(({ knower, d, x, source, strikes, since }) => ({
          knower,
          d,
          x,
          source,
          strikes: [...strikes],
          since,
        }))
        .map((r) => ({ ...r, strikes: r.strikes.sort((a, b) => a - b) }))
        .sort((a, b) => (a.knower < b.knower ? -1 : a.knower > b.knower ? 1 : a.d - b.d || a.x - b.x)),
  }
}

// The control's heat, raced by its frozen policy or by minds that answer every turn with nothing.
async function silent(job) {
  const control = job.rules === '3' ? 'v3' : 'v2'
  const { course, lattice, world } = await place(job.course)
  const setup = heatSetup(course, settings(job, control))
  const { heat } = runHeat(course, setup.make(), {
    ...{ seed: job.seed, rules: job.rules, start: setup.start },
    ...setup.options,
  })
  const mute = { ...engine }
  const minds = heatSetup(course, settings(job))
  const entries = minds.make()
  const { heat: quiet, field } = await runMindHeat(course, entries, {
    ...{ seed: job.seed, rules: job.rules, start: minds.start, engine: mute, world, lattice },
    ...{ lines: minds.lines, brains: entries.brains },
    ...minds.options,
    onOpen: () => (mute.call = mute.record = async () => null),
  })
  return {
    control: storyOf(heat),
    quiet: { ...storyOf(quiet), turns: field.stats.turns, missed: field.stats.missed },
  }
}

const RACES = {
  graph: (job) => race(job, arms(job.level).mind),
  // The options of the built mind, with a stand-in where its graph would be.
  standIn: (job) =>
    race(job, arms(job.level).mind, { standIn: { knows: 'saw', teach: 'strikes', ...job.level } }),
  present: (job) => race(job, arms({ ablate: 'present' }).present),
  silent,
}

if (!isMainThread)
  parentPort.on('message', async ([race, job]) => parentPort.postMessage(await RACES[race](job)))

// Races each [race, job] once over the runner's cores. -> a promise of each result by its key.
const pending = new Map()
const queue = []
const keyOf = (race, job) => JSON.stringify([race, job])
function result(race, job) {
  const key = keyOf(race, job)
  if (!pending.has(key)) {
    const it = Promise.withResolvers()
    // A failed race fails the test that waits for it.
    it.promise.catch(() => {})
    pending.set(key, it)
    queue.push([race, job, it])
  }
  return pending.get(key).promise
}
const threads = []
function start() {
  for (let k = Math.min(4, availableParallelism(), queue.length); k > 0; k--) {
    const thread = new Worker(new URL(import.meta.url))
    threads.push(thread)
    let at = null
    const give = () => {
      at = queue.shift()
      if (at) thread.postMessage([at[0], at[1]])
      else thread.terminate()
    }
    thread.on('message', (value) => (at[2].resolve(value), give()))
    thread.on('error', (error) => {
      at?.[2].reject(error)
      for (const [, , it] of queue.splice(0)) it.reject(error)
    })
    give()
  }
}

// Seeds 1 to 100 are for tuning. The two of each course are ones where riders struck trees early
// enough for others to meet them.
const SEEDS = { 'rising-wolf': [3, 6], 'garden-wall': [4, 23] }
const heats = Object.entries(SEEDS).flatMap(([course, seeds]) =>
  ['2', '3'].flatMap((rules) => seeds.map((seed) => ({ course, rules, seed }))),
)
const pairs = heats.flatMap((job) => ['unpaced', '30'].map((fps) => ({ ...job, fps })))
const marks = ['falls', 'strikes'].flatMap((teach) =>
  [
    { course: 'rising-wolf', rules: '2', seed: 3, fps: '30' },
    { course: 'garden-wall', rules: '3', seed: 23, fps: 'unpaced' },
  ].map((job) => ({ ...job, level: { knows: 'marks', teach } })),
)
const named = ({ course, rules, seed, fps, level }) =>
  [course, 'rules ' + rules, 'seed ' + seed, fps, level && level.knows + ', ' + level.teach]
    .filter(Boolean)
    .join(', ')

// The two fields of a hold's cause that the stand-in does not have: the graph's own names of the heat
// and of the trunk. How the rider knew, whose strike it was, when and which event are all compared.
const NAMES = ['heat', 'trunk']
const unnamed = (intents) =>
  intents.map((e) =>
    e.holds
      ? {
          ...e,
          holds: e.holds.map((h) => ({
            ...h,
            cause: Object.fromEntries(Object.entries(h.cause).filter(([k]) => !NAMES.includes(k))),
          })),
        }
      : e,
  )
const holdsIn = (heat) => heat.intents.flatMap((e) => e.holds ?? [])
const replay = (job, intents) => {
  const course = makeCourse(grid, job.course)
  const setup = heatSetup(course, settings(job))
  const entries = setup.make()
  const heat = new Heat(course, entries, {
    seed: job.seed,
    rules: job.rules,
    start: setup.start,
    ...setup.options,
  })
  tapedMinds(heat, intents, entries.brains)
  while (!heat.done) heat.update(1 / 60, new Set(), 0)
  return { ...storyOf(heat), intents: heat.intents }
}

// The mind of --mind present in the commit from before riders steered by the trees they learned of
// (c323f62): the digest of that commit's default heat. A change that is meant to alter how the race, the
// snow or the old parts of the mind play out moves these as it moves the golden heats. Take them again from
// the failure's message only after making sure that the arm itself did not drift.
// These are c323f62's own heats on the lines baked for ADR 0061: its code raced with today's src/assets/lines.
const PRESENT_THEN = [
  [{ course: 'rising-wolf', rules: '2', seed: 3 }, '7cfcc4902a5293f0'],
  [{ course: 'garden-wall', rules: '3', seed: 1, fps: '30' }, '26428c855a8c94de'],
]
const digest = ({ events, finish, intents }) =>
  createHash('sha256')
    .update(JSON.stringify([events, finish, intents]))
    .digest('hex')
    .slice(0, 16)

if (isMainThread) {
  for (const job of [...pairs, ...marks]) (result('graph', job), result('standIn', job))
  for (const job of heats) result('silent', job)
  for (const [job] of PRESENT_THEN) result('present', job)
  start()
  test.after(() => Promise.all(threads.map((thread) => thread.terminate())))

  for (const job of [...pairs, ...marks])
    test(`the graph's rows and the stand-in's race one heat: ${named(job)}`, async (t) => {
      const [graph, standIn] = await Promise.all([result('graph', job), result('standIn', job)])
      // Two heats in which nobody went round a tree would be equal whatever the rows were. On Garden Wall
      // some heats have no hold, and the test below asks for one in all of its heats together.
      if (job.course === 'rising-wolf') assert.ok(holdsIn(graph).length > 0, 'no rider held for a tree')
      // The first event that differs says more than two whole lists.
      const at = graph.events.findIndex((e, i) => JSON.stringify(e) !== JSON.stringify(standIn.events[i]))
      assert.deepEqual([at, graph.events[at]], [at, standIn.events[at]], `event ${at} differs`)
      assert.deepEqual(graph.events, standIn.events)
      assert.deepEqual(graph.finish, standIn.finish)
      assert.deepEqual(unnamed(graph.intents), unnamed(standIn.intents))
      for (const { cause } of holdsIn(graph)) for (const name of NAMES) assert.ok(cause[name] != null, name)
      // What each rider's graph holds at the end is what the stand-in's store holds, and so are the
      // measures drawn from it.
      assert.deepEqual(graph.learned, standIn.learned)
      assert.deepEqual(graph.measures, standIn.measures)
      t.diagnostic(
        `${graph.events.length} events, ${holdsIn(graph).length} holds, ${JSON.stringify(graph.measures.trunksKnown)}`,
      )
    })

  test('riders held for trees in the heats compared, on both courses and at both levels', async () => {
    const holds = async (jobs) =>
      (await Promise.all(jobs.map((job) => result('graph', job)))).reduce((n, h) => n + holdsIn(h).length, 0)
    for (const course of Object.keys(SEEDS)) {
      assert.ok((await holds(pairs.filter((p) => p.course === course))) > 0, course)
      assert.ok((await holds(marks.filter((p) => p.course === course))) > 0, course + ', marks')
    }
  })

  for (const job of heats)
    test(`minds that say nothing race as the control: ${named(job)}`, async () => {
      const { control, quiet } = await result('silent', job)
      const { turns, missed, ...story } = quiet
      assert.ok(turns > 500 && turns - missed <= 8, `${missed} of ${turns} turns gave no intent`)
      assert.deepEqual(story, control)
    })

  test('a heat of the built mind replays from its tape with Relate absent, once through a file', async () => {
    const jobs = [
      pairs[0],
      pairs.find((p) => p.course === 'garden-wall' && p.rules === '3' && p.fps === '30'),
    ]
    for (const [i, job] of jobs.entries()) {
      const { events, finish, intents } = await result('graph', job)
      let tape = structuredClone(intents)
      if (!i) {
        const dir = mkdtempSync(join(tmpdir(), 'minds-equal-'))
        try {
          writeFileSync(join(dir, 'tape.json'), JSON.stringify(intents))
          tape = JSON.parse(readFileSync(join(dir, 'tape.json'), 'utf8'))
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      }
      assert.deepEqual(replay(job, tape), { events, finish, intents })
    }
  })

  for (const [job, then] of PRESENT_THEN)
    test(`the arm present is the mind from before this one: ${named(job)}`, async () => {
      assert.equal(digest(await result('present', job)), then)
    })
}
