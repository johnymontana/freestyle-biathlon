import { Heat, human, laneSpan, parTimes, pursuitDelays } from '../heat.js'
import { lineup, cast as castList } from './personas.js'
import { difficultyCast, directed, director } from './director.js'
import { LOOP, SUBSTEP, exitHold, rulesetOf } from '../race.js'
import { clamp } from '../geo.js'
import { parFor } from '../relate/lines.js'

// A Quick Run heat against AI rivals (#53): the rider count from the URL, the field and its
// lanes, and the fast-forward after the player finishes. No DOM, three or audio. Place, gaps
// and results are in ./standings.js.

export const MAX_RIVALS = 7
export const PLAYER = 'player'
// Seconds of race time the rest of the field may take once the player has finished.
export const FINISH_LIMIT = 120
// Lane offsets for AI riders under rules 1, in rider order; the player keeps the centre. Each
// rider starts and shoots in its lane; rules 2 gives every rider a seeded lane instead (#144,
// #149).
// Within laneSpan, as rules 2's lanes are, so no rider runs into a range on the slow edge.
const OFFSETS = [-7.5, -5, -2.5, 2.5, 5, 7.5, -laneSpan]

// ?rivals=N as a count, at most 7: 0 asks to ride alone. Null when the address asks for no count, so
// the player's own choice stands; an empty value or one that is no whole number asks for none.
export function rivalCount(search) {
  const value = new URLSearchParams(search).get('rivals') ?? ''
  return /^\d+$/.test(value) ? Math.min(MAX_RIVALS, Number(value)) : null
}

// The rules a run races (ADR 0036, ADR 0050): the graded range by default, version 1b for a run
// alone, a Time Challenge included, or a heat under ?rules=1, and version 3 in any other heat with
// at least one rival. ?range=1 keeps the old range for one release (#329): version 1 alone or
// under ?rules=1, version 2 in a heat, so bests set under it stay under those versions (#130).
export function rulesFor(search, rivals) {
  const query = new URLSearchParams(search)
  const graded = query.get('range') !== '1'
  if (!rivals || query.get('rules') === '1') return graded ? '1b' : '1'
  return graded ? '3' : '2'
}

// The rules of a run alone in place of a heat that raced rules: 1, or 1b with the graded range.
export const soloRules = (rules) => (rulesetOf(rules).range === 2 ? '1b' : '1')

export function heatSeed(crypto = globalThis.crypto) {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

// A rival with no policy holds still.
function waiting(rider) {
  rider.input.keys.clear()
  rider.input.steer = 0
}

// n riders from the cast as heat entries, each in its lane. drive defaults to holding still.
export function castEntries(course, n, seed, { cast, drive = () => waiting } = {}) {
  return lineup(course, n, seed, cast).map((p, i) => ({
    id: p.id,
    name: p.name,
    persona: p,
    drive: drive(p),
    lane: OFFSETS[i % OFFSETS.length],
  }))
}

// The options every Quick Run heat races under: ADR 0036's win rule holds misses at the range
// exit, which Race applies itself (under rules 2 the rules already do).
export const heatRules = { penalties: true }

// The player and n riders from the cast. The player's race is heat.player.race. policy is
// rival or v2 from src/rivals/policy.js, driving each rival on the course's baked lines; without
// one the rivals hold still. rules: the rules version (ADR 0036); the game passes rulesFor's, rules 3
// for a field with rivals. Pacing (#153), for policy v2: difficulty ('easy', 'normal' or 'hard') picks the
// riders from the cast and their mistake rates, and runs the heat director; pacing 'pursuit'
// starts the field in a pursuit from the course's par times (#144), with the player at field par.
// heat: a format's Heat options from src/formats.js (#193), in place of heatRules; its start, a
// function of the entries for a pursuit drawn from par, replaces the pacing start. without: the
// id of the cast rider the player rides as, left out of the field. range: the graded range's Heat
// options, { weather, autoZero, steadier } (#314, #315, #320).
export function startHeat(
  course,
  n,
  {
    seed,
    notify,
    hear,
    cast,
    rules = '1',
    policy,
    lines,
    difficulty = null,
    pacing = 'mass',
    heat = heatRules,
    without = null,
    range = {},
  } = {},
) {
  const drive = policy ? (p) => policy(p, lines) : undefined
  // A given cast is a field already picked, such as a Circuit event's (src/circuit.js): it races
  // as it is, under the director. Otherwise the difficulty picks the riders.
  const picked = cast ?? (difficulty ? difficultyCast(difficulty, castList) : undefined)
  // The rider the player rides as (#185) leaves the field; with none the draw is as it was.
  const riders = without ? (picked ?? castList).filter((p) => p.id !== without) : picked
  const entries = [
    { id: PLAYER, name: 'You', drive: human },
    ...castEntries(course, n, seed, { cast: riders, drive }),
  ]
  const given = typeof heat.start === 'function' ? heat.start(entries) : heat.start
  const start =
    given ??
    (pacing === 'pursuit' && lines?.par
      ? { type: 'pursuit', delays: pursuitDelays(parTimes(parFor(lines, rules), entries)) }
      : { type: 'mass' })
  return new Heat(course, difficulty ? directed(entries, director({ player: PLAYER })) : entries, {
    seed,
    notify,
    hear,
    rules,
    ...heat,
    // The graded range's forecast and sight setting (#314, #315).
    ...range,
    start,
  })
}

export const rivals = (heat) => heat.riders.filter((r) => r !== heat.player)

// The longest an answer of the riders' minds may take on the way home, in ms.
export const ANSWER_MS = 1000
// The longest the run home works on, in ms, before it gives way to the page.
const TASK_MS = 8

// Runs the rest of the field without drawing once the player has finished. Each call to
// finish(slice) runs at most `slice` seconds of race time, and FINISH_LIMIT in all, so the
// caller can spread the work over frames; settled is true once there is nothing left to run.
//
// minds() gives the field's rider minds (src/relate/minds.js) or null. With them the riders take the
// turns a heat drawn at 60 frames a second gives them, by race time: two in every three steps. A step
// waits for the decisions that take effect on it, and a turn for what its rider still writes, so the
// rest of the slice may run between two calls, as answers come in. The engine works on the next turns
// while the field races on. So neither its speed nor the caller's slices change a result (#440).
export function finisher(heat, minds = () => null) {
  const none = new Set()
  let overtime = 0
  let goal = 0
  let steps = 0
  let asked = -1
  let waiting = false
  // When the page last had its turn.
  let began = 0
  const home = () => heat.done || overtime >= FINISH_LIMIT
  function run() {
    const field = minds()
    field?.home()
    while (!home() && overtime < goal) {
      if (field && asked < steps) {
        const writing = (2 * steps) % 3 < 2 ? field.frame() : null
        if (writing) return wait(field, writing)
        asked = steps
      }
      const owed = field?.owes(heat.ticks + 1)
      if (owed) return wait(field, owed)
      heat.update(SUBSTEP, none, 0)
      overtime += SUBSTEP
      steps++
    }
    // The last turns end before the minds are read for the next heat of a Circuit.
    const last = home() && field?.owes()
    if (last) wait(field, last)
  }
  function wait(field, answer) {
    waiting = true
    let limit
    const go = () => {
      if (!waiting) return
      waiting = false
      clearTimeout(limit)
      // Closed with the run they belong to: the rest of the heat is not wanted.
      if (!field.closed) run()
    }
    // An engine that takes longer than ANSWER_MS over one answer has stopped, however long the field
    // has waited for it: a heat that is watched asks earlier than it needs to know. A page that was
    // held reads what has arrived before it gives up.
    const watch = (last) => {
      const left = field.heard + ANSWER_MS - performance.now()
      if (left > 0) limit = setTimeout(watch, left)
      else if (!last) limit = setTimeout(watch, 0, true)
      else (field.stopTurns(), go())
    }
    watch()
    // Not a task of its own each time: a browser starts nested ones 4 ms late, and there are thousands.
    answer.then(() => {
      if (performance.now() - began < TASK_MS) return go()
      setTimeout(() => {
        began = performance.now()
        go()
      })
    })
  }
  return {
    finish(slice = FINISH_LIMIT) {
      goal = Math.max(goal, Math.min(FINISH_LIMIT, overtime + slice))
      began = performance.now()
      if (!waiting) run()
      return home() && !waiting
    },
    get settled() {
      return home() && !waiting
    },
  }
}

// Seconds of miss penalty the rider has left at a range exit, or 0. Race holds every rider
// exitHold seconds as it leaves a range, and missPenalty more per miss in a heat. Under the graded
// range the penalty is skated on the loop, which ends LOOP.skate seconds before the rider leaves
// (#317).
export const holdLeft = (race) =>
  race.phase !== 'leaving' || !race.penalty
    ? 0
    : race.ruleset?.range === 2
      ? clamp(race.clock - LOOP.skate, 0, race.penalty)
      : Math.max(0, race.clock - (race.exitHold ?? exitHold))
