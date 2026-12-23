// Headless heats with rider minds (#59, #63): the minded policy's riders each get a relate of their
// own, as ?relate=1 gives them in the game. A frame here is one heat update at 60 Hz; the field
// gets frame() before it and the turn in flight is awaited after it, so a heat repeats from its seed.
import { setImmediate } from 'node:timers/promises'
import { FRAME_BUDGET_MS, FRAME_CALL_MS } from '../../src/relate/scheduler.js'
import { Heat } from '../../src/heat.js'
import { courseLattice } from '../../src/relate/lattice.js'
import { isWasmTrap, loadEngine } from './engine.mjs'
import { LIMIT, heatRecord, heatSetup } from './heat-runner.mjs'
import { fieldLoop, playerView, storyTurn } from './field-loop.mjs'
import { qualityObserver } from './race-quality.mjs'
import { slowWorker } from './slow-worker.mjs'
import { checkTrace } from './turn-trace.mjs'

globalThis.__RELATE__ ??= false
const { createEngine } = await import('../../src/relate/engine.js')
const { openMinds } = await import('../../src/relate/minds.js')
const { recordTurn } = await import('../../src/relate/record.js')
const { openWorld } = await import('../../src/relate/pack.js')
const { openHeatSession } = await import('../../src/relate/heat-session.js')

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

// The first of the seeds held out of all tuning (#430).
const HELD_OUT = 100001
function guardSeed(seed, allowed) {
  if (seed >= HELD_OUT && !allowed)
    throw new Error(`seed ${seed} is held out: only a registered run may race it, with heldOut: true`)
}

// A draw of a heat raced on a device, by `fps`: its length and the ticks the game splits it in. unpaced
// keeps the one tick of a heat without a device, to be compared with it.
const DRAWS = {
  60: { dt: 1 / 60, ticks: 2 },
  30: { dt: 1 / 30, ticks: 3 },
  unpaced: { dt, ticks: 1 },
}

// The seconds a tick lasts in a heat raced on a device at `fps`: what runHeat needs as its dt for the
// control of the same cell.
export const deviceTick = (fps) => DRAWS[fps].dt / DRAWS[fps].ticks

// Steps a heat with minds until everyone finishes. `wait` is 'frame' to await each turn in the
// frame it starts, or 'due' to await it only on the tick before it takes effect: both give the
// same heat. Resolves to { heat, updates, field }, the field closed. world: null gives the minds
// no snow to see. brains: the minded riders' brains by id, when the drives are wrapped.
// onOpen(field, heat) runs once the minds are open, before the first update; each(heat, field)
// after every update.
// device: race through the simulated race worker of ./slow-worker.mjs, whose answers take time, with the
// game's budgets and ticks: { times, busyMs, trace, replay, answer } as it takes them, and
//   stories   false leaves out the heat graph and the storyteller, which share the worker in the game
//   draws     (i, seed) => { dt, ticks } in place of the equal draws of `fps`: mixedDraws() there
//   heldOut   true lets a registered run race a seed of 100001 or above, which is refused otherwise
// Such a heat draws and steps as DRAWS has it, or as the trace to replay does; `wait`, budgetMs do
// nothing. It also resolves to device: { messages, trace, told }: the worker's messages, the trace if one
// was asked for, and the stories told. Without a device nothing takes time.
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
    lines,
    lattice = courseLattice(course),
    rate = 5,
    // The mind the game races, as openMinds has it.
    map = true,
    knows = 'saw',
    teach = 'strikes',
    routes = false,
    payoffs = false,
    trials = false,
    hazards = false,
    veto = false,
    // Each makes the heat's source of rows for openMinds, as ./stand-in.mjs does: (heat) => source.
    trunks = null,
    entry = null,
    history = true,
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
    device = null,
  },
) {
  if (device) checkDevice(device, { fps, world, course, seed, rules })
  const paced = fps !== 'unpaced'
  const ticksPerDraw = fps === '30' ? 2 : 1
  const heat = new Heat(course, entries, { seed, rules, start, penalties, format })
  const sim = device && (await slowWorker(engine, heat, device))
  const options = {
    lines,
    lattice,
    event,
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
    budgetMs: sim ? FRAME_BUDGET_MS : budgetMs,
    callMs: sim || paced ? FRAME_CALL_MS : Infinity,
    world: () => world,
    ...(brains && { brains }),
  }
  if (sim) return raceOnDevice()
  const field = await openMinds(engine, heat, options)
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
  } finally {
    await field?.close()
  }
  if (!heat.done) throw unfinished()
  return { heat, updates, field }

  function unfinished() {
    return new Error(`${course.id} seed ${seed}: heat unfinished after ${limit} s`)
  }

  // The same heat through the simulated worker. Everything that sends it a message is awaited with
  // sim.during(), which goes on delivering answers.
  async function raceOnDevice() {
    const told = []
    let field = null
    let session = null
    let trace = null
    let updates = 0
    try {
      field = await sim.during(openMinds(sim.client, heat, options))
      if (learning && typeof field?.rememberLearning !== 'function')
        throw new Error('--learning on needs a mind field with cross-heat learning support')
      let story = () => {}
      if (device.stories !== false) {
        const view = playerView(heat)
        session = await sim.during(openHeatSession(sim.client, view))
        const turn = storyTurn(sim.client, view)
        turn.attach(session)
        story = () => {
          const it = turn.tell()
          if (it) told.push(it)
        }
      }
      await onOpen(field, heat)
      sim.start(field?.minds() ?? [])
      const tick = (dt) => {
        heat.update(dt, new Set(), 0)
        updates++
        each(heat, field)
      }
      // No player: as without a device, the minds think until the last rider finishes.
      const step = fieldLoop(heat, {
        ...{ player: null, tick, story },
        frame: () => field?.frame(),
        stop: () => field?.stopTurns(),
      })
      // A page may have stopped its heat early, and then so does the replay.
      const more = (i) => (device.replay ? i < device.replay.draws.length : heat.clock < limit && !heat.done)
      for (let i = 0; more(i); i++) {
        const draw = device.replay ? device.replay.draws[i] : (device.draws?.(i, seed) ?? DRAWS[fps])
        await sim.draw(draw.dt, draw.ticks)
        if (fps !== 'unpaced') step(draw.dt, draw.ticks)
        else {
          // The order of a heat without a device: the answers come between frame() and its one tick.
          field?.frame()
          story()
          await sim.settle()
          tick(draw.dt)
        }
      }
      trace = await sim.finish(field?.stats)
      if (learning && heat.done) await sim.during(field.rememberLearning())
    } finally {
      sim.stop()
      await sim.during(Promise.all([field?.close(), session?.close()]))
      sim.close()
    }
    if (!heat.done && !device.replay) throw unfinished()
    return { heat, updates, field, device: { messages: sim.messages, trace, told } }
  }
}

// The control of a heat raced on a device with `draws`: runHeat of ./heat-runner.mjs, stepped draw by draw.
export function runDrawnHeat(
  course,
  entries,
  draws,
  { seed, each = () => {}, limit = LIMIT, heldOut, ...options },
) {
  guardSeed(seed, heldOut)
  const heat = new Heat(course, entries, { seed, ...options })
  const tick = (dt) => {
    heat.update(dt, new Set(), 0)
    each(heat)
  }
  const step = fieldLoop(heat, { player: null, tick })
  for (let i = 0; heat.clock < limit && !heat.done; i++) {
    const { dt, ticks } = draws(i, seed)
    step(dt, ticks)
  }
  if (!heat.done) throw new Error(`${course.id} seed ${seed}: heat unfinished after ${limit} s`)
  return { heat }
}

function checkDevice({ trace, replay, draws, heldOut }, { fps, world, course, seed, rules }) {
  guardSeed(seed, heldOut)
  if (!Object.hasOwn(DRAWS, fps)) throw new Error('a device draws at 60, 30 or unpaced, not ' + fps)
  // A look at the snow would be a message to a worker that does not hold the world.
  if (world && !world.hazards) throw new Error('a device needs a world with its list of hazards')
  if ((trace || replay) && fps === 'unpaced') throw new Error('a trace holds the draws of the game’s loop')
  if (draws && (replay || fps === 'unpaced')) throw new Error('a replay and an unpaced heat have their draws')
  if (!replay) return
  const { heat } = checkTrace(replay)
  for (const [key, value] of Object.entries({ course: course.id, seed, rules }))
    if (heat[key] !== value) throw new Error(`the trace is of ${key} ${heat[key]}, not ${value}`)
}

// simulate() from ./heat-runner.mjs with minds: the same field, start and record, raced with
// policy 'mind'. engine and world are shared across heats; world may be null.
export async function simulateMinds(
  course,
  settings,
  { engine, world = null, rate, budgetMs, wait, learning } = {},
) {
  const { seed, rules = '1', format = null } = settings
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
