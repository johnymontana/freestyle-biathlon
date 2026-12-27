// Headless heats with rider minds (#59, #63): the minded policy's riders each get a relate of their
// own, as the web build gives them in the game. A frame here is one heat update at 60 Hz; the field
// gets frame() before it and the turn in flight is awaited after it, so a heat repeats from its seed.
import { setImmediate } from 'node:timers/promises'
import { FRAME_BUDGET_MS, FRAME_CALL_MS } from '../../src/relate/scheduler.js'
import { Heat } from '../../src/heat.js'
import { courseLattice } from '../../src/relate/lattice.js'
import { isWasmTrap, loadEngine } from './engine.mjs'
import { guardSeed } from './held-out.mjs'
import { LIMIT, heatRecord, heatSetup } from './heat-runner.mjs'
import { qualityObserver } from './race-quality.mjs'

globalThis.__RELATE__ ??= false
const { createEngine } = await import('../../src/relate/engine.js')
const { openMinds } = await import('../../src/relate/minds.js')
const { recordTurn } = await import('../../src/relate/record.js')
const { openWorld } = await import('../../src/relate/pack.js')

const dt = 1 / 60

// The browser's engine wrapper over the Node build, as the game reaches Relate. Without the race
// timeout by default: a statement cut short by a busy machine would change the heat, and these
// heats must repeat from their seed. Pass the game's 8 ms to see what a turn cut short does.
// worker: record a turn as the race worker does, in one transaction. Its time then costs no frame.
// now: the clock the engine counts its time on, for a run on simulated time.
export async function mindEngine({ timeoutMs = 0, worker = false, now } = {}) {
  const relate = await loadEngine()
  const engine = createEngine({ RelateDb: relate.RelateDb, isWasmTrap, timeoutMs, now })
  if (worker) {
    engine.pageTime = () => 0
    engine.record = async (handle, message, samples) => {
      const before = engine.elapsed()
      const done = await recordTurn(engine, handle, structuredClone(message))
      samples?.push(engine.elapsed() - before)
      return done
    }
  }
  return engine
}

// The course's world relate, built from its lattice as the page does without a pack. Free it with
// world.free().
export const courseWorld = (engine, course) => openWorld(engine, course, {})

// Steps a heat with minds until everyone finishes. `wait` is 'frame' to await each turn in the
// frame it starts, or 'due' to await it only on the tick before it takes effect: both give the
// same heat. Resolves to { heat, updates, field }, the field closed. world: null gives the minds
// no snow to see. brains: the minded riders' brains by id, when the drives are wrapped.
// onOpen(field, heat) runs once the minds are open, before the first update; each(heat, field)
// after every update. onDone(field, heat) runs once everyone has finished, before the minds are closed:
// no turn is under way then and none starts.
export async function runMindHeat(
  course,
  entries,
  {
    seed,
    // Minds were built and tuned for rules 2, the old range's rules for heats with rivals. The game
    // races rules 3 by default (ADR 0050): pass rules '3' and entries that shoot the graded range,
    // as heatSetup in ./heat-runner.mjs makes them.
    rules = '2',
    start,
    penalties = null,
    format = 'race',
    engine,
    world = null,
    event,
    // The player's own, as openMinds takes it. A field without a player races the same with any.
    difficulty,
    lines,
    lattice,
    // The mind. What is not named here is openMinds' own default, so it is the mind the game races.
    rate,
    map,
    knows,
    teach,
    routes,
    payoffs,
    trials,
    hazards,
    veto,
    // Each makes the heat's source of rows for openMinds, as ./stand-in.mjs does: (heat) => source.
    trunks = null,
    entry = null,
    history,
    luck,
    perRider,
    learning,
    fps = 'unpaced',
    budgetMs = fps === 'unpaced' ? Infinity : FRAME_BUDGET_MS,
    each = () => {},
    limit = LIMIT,
    wait = 'frame',
    brains,
    onOpen = () => {},
    onDone,
  },
) {
  guardSeed(seed, 'runMindHeat')
  lattice ??= courseLattice(course)
  const paced = fps !== 'unpaced'
  const ticksPerDraw = fps === '30' ? 2 : 1
  const heat = new Heat(course, entries, { seed, rules, start, penalties, format })
  const field = await openMinds(engine, heat, {
    lines,
    lattice,
    event,
    difficulty,
    map,
    knows,
    teach,
    routes,
    payoffs,
    trials,
    hazards,
    veto,
    trunks: trunks?.(heat) ?? null,
    entry: entry?.(heat) ?? null,
    history,
    luck,
    perRider,
    learning,
    rate,
    budgetMs,
    callMs: paced ? FRAME_CALL_MS : Infinity,
    world: () => world,
    ...(brains && { brains }),
  })
  let updates = 0
  try {
    if (learning && typeof field?.rememberLearning !== 'function')
      throw new Error('--learning on needs a mind field with cross-heat learning support')
    await onOpen(field, heat)
    for (; heat.clock < limit && !heat.done; updates++) {
      if (updates % ticksPerDraw === 0) {
        field?.frame()
        // Let the calls that fit this draw finish. Awaiting settle() here
        // would deadlock a recording suspended until the next frame.
        if (paced) await setImmediate()
        else if (wait === 'frame' || field?.dueNext(heat.ticks + 1)) await field?.settle()
      }
      heat.update(dt, new Set(), 0)
      each(heat, field)
    }
    if (learning && heat.done) await field.rememberLearning()
    if (onDone && heat.done) {
      field.stopTurns()
      await field.settle()
      await onDone(field, heat)
    }
  } finally {
    await field?.close()
  }
  if (!heat.done) throw new Error(`${course.id} seed ${seed}: heat unfinished after ${limit} s`)
  return { heat, updates, field }
}

// simulate() from ./heat-runner.mjs with minds: the same field, start and record, raced with
// policy 'mind'. engine and world are shared across heats; world may be null.
export async function simulateMinds(
  course,
  settings,
  { engine, world = null, rate, budgetMs, wait, learning } = {},
) {
  const { seed, rules = '1', format = null, difficulty } = settings
  const setup = heatSetup(course, { ...settings, policy: 'mind' })
  const watch = qualityObserver()
  const entries = setup.make()
  const { heat, updates, field } = await runMindHeat(course, entries, {
    seed,
    rules,
    start: setup.start,
    each: watch.each,
    engine,
    world,
    lines: setup.lines,
    rate,
    budgetMs,
    wait,
    learning,
    difficulty,
    brains: entries.brains,
    ...setup.options,
  })
  const record = heatRecord(course, heat, watch.result(heat), {
    ...settings,
    policy: 'mind',
    start: setup.startType,
    format,
  })
  return { heat, updates, record, field }
}
