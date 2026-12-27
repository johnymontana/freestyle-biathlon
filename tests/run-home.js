// A heat with rider minds as the game races it (#440): 60 drawn frames a second, two race steps a
// frame and one mind frame after them, up to the player's finish. The engine's timing is held:
// every answer comes before the next frame, and statements are timed on a clock that stands still.
import { readFileSync } from 'node:fs'
import { courseWorld, mindEngine } from '../scripts/relate/minds-runner.mjs'
import { pilotPersona } from '../src/e2e.js'
import { PlaceTrace } from '../src/finish/awards.js'
import { makeCourse } from '../src/geo.js'
import { openMinds, tapedMinds } from '../src/relate/minds.js'
import { FRAME_CALL_MS, rateFor } from '../src/relate/scheduler.js'
import { startHeat } from '../src/rivals/field.js'
import { mindedField } from '../src/rivals/minded.js'
import { rival } from '../src/rivals/policy.js'
import { heatRun } from '../src/rivals/run.js'
import { ReplayTape } from '../src/replay.js'
import { grid } from './grid.js'

export const FRAME = 1 / 60
// Lets every answer that is due come in.
export const answers = () => new Promise((resolve) => setImmediate(resolve))

// A course with the engine for its heats. worker: false is the page engine, whose turns the game
// spreads over frames.
export async function track(id, { worker = true } = {}) {
  const course = makeCourse(grid, id)
  const engine = await mindEngine({ worker, now: () => 0 })
  const lines = JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url)))
  return { course, engine, lines, world: await courseWorld(engine, course) }
}

// The engine with answers that come `ms()` later in real time (never, for Infinity) and that the page
// reads once read() has resolved, and die(), which ends it as a trap does: what is under way and what
// follows resolves to null.
function remote(engine) {
  const listeners = new Set()
  const waits = new Set()
  let dead = false
  const self = { ms: () => 0, read: () => null }
  const answer = (name) =>
    engine[name] &&
    (async (...args) => {
      if (dead) return null
      const result = await engine[name](...args)
      const ms = self.ms()
      if (ms)
        await new Promise((resolve) => {
          waits.add(resolve)
          if (ms < Infinity) setTimeout(resolve, ms)
        })
      await self.read()
      return dead ? null : result
    })
  return Object.assign(self, {
    engine: {
      ...engine,
      call: answer('call'),
      record: answer('record'),
      onFailure: (listener) => (listeners.add(listener), () => listeners.delete(listener)),
    },
    die() {
      dead = true
      for (const listener of listeners) listener()
      for (const resolve of waits) resolve()
    },
  })
}

// Races `seed` to the player's finish, with its tape. mind: options for openMinds, or false for a field without
// minds, or the intents of an earlier heat for a field that takes them from its tape. card: read who knew
// before the start, as src/relate/gate-tips.js does for the results.
export async function raceToLine(
  { course, engine, lines, world },
  { seed, rivals = 3, rules = '3', mind = {}, card = false, signal },
) {
  const brains = new Map()
  const heat = startHeat(course, rivals, {
    seed,
    rules,
    policy: mindedField(brains, { graded: rules === '3' }),
    difficulty: 'normal',
    lines,
  })
  const run = heatRun(heat)
  const link = remote(engine)
  let field = null
  if (Array.isArray(mind)) tapedMinds(heat, mind, brains)
  else if (mind)
    field = await openMinds(link.engine, heat, {
      lines,
      world: () => world,
      rate: rateFor(2),
      callMs: FRAME_CALL_MS,
      brains,
      signal,
      ...mind,
    })
  run.minds = field
  const trace = new PlaceTrace()
  const tape = new ReplayTape(run.race, heat)
  const sky = { seconds: 0, mode: 'clear' }
  const drive = rival(pilotPersona, lines)
  const { player } = heat
  const reads = []
  for (let k = 0; player.race.phase !== 'done' && k < 600 / FRAME; k++) {
    const { phase } = player.race
    if (phase === 'count') field?.frame()
    if (card && field.settled) reads.push(field.knowledge())
    for (let i = 0; i < 2 && player.race.phase !== 'done'; i++) {
      player.input = { keys: new Set(), steer: 0 }
      drive(player, heat, FRAME / 2)
      run.update(FRAME / 2, player.input.keys, player.input.steer)
      tape.record(run.race, FRAME / 2, sky)
    }
    if (k % 30 === 0) trace.sample(heat)
    if (phase !== 'count' && player.race.phase !== 'done') field?.frame()
    if (field) await answers()
  }
  return { heat, run, trace, tape, field, brains, link, reads }
}
