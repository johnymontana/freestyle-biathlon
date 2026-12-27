// A heat's rider minds (#59): one relate per AI rider on the minded policy (src/rivals/minded.js),
// opened with the heat and freed with it. Once a frame the scheduler may give one rider a turn:
// it reads its private graph once, chooses from that row and current traffic, then records what it
// saw for its next turn (ADR 0053): one record a turn, sent to the race worker as one message and
// committed whole (./record.js). No Relate call runs on the per-tick path: the policy only reads
// the intent a turn left.
//
// A turn started on heat tick N takes effect on tick N + LAG, whenever within that its calls
// resolved, so a heat repeats whether a decision resolved in its own frame or two frames later.
// A turn that resolves later still takes effect on the first tick after it resolves, which only
// happens in the game when frames are slow or the field is run on after the player finishes; the
// log keeps that tick, so a replay matches. Each intent taking effect is logged on heat.intents with its tick, for the replay tape (#201) and the
// comparison harness (#63). If the engine fails, every rider falls back to policy v2 in the heat.
import { createMind, readTurn, freeMind, seedSteps } from './mind.js'
import { sharedLattice, stationAt } from './lattice.js'
import { forkLane, forkStation, laneAt, sense, missingSnow } from './senses.js'
import { HORIZON, carrying, holdsFor, intentFrom, treeSight } from './think.js'
import { shove } from '../race.js'
import { towShare } from '../speed.js'
import { randomFrom } from '../botany.js'
import { replan } from './map.js'
import { approach, shortcuts, whatIf } from './shortcut.js'
import { circuitFeelings, reaction } from './feelings.js'
import { rank } from './learn.js'
import { STRIKE_SOURCES, applyRecord, hasWork, mindView, observations } from './record.js'
import { rangeTactics, tactics } from '../rivals/tactics.js'
import { contest, record, track } from '../rivals/learn.js'
import { FRAME_BUDGET_MS, meter, scheduler } from './scheduler.js'
import { isPast, keep } from '../rivals/holds.js'
import { execute, intent, laneOf, live, onlyHolds } from '../rivals/intent.js'
import { VIEW, perceive as perceiveRace } from '../rivals/perceive.js'
import { mindSeed } from './seed.js'
import { startGate } from './gossip.js'
import { cast } from '../rivals/personas.js'
import { turnAhead } from './statements/holds.js'
import { turn as turnRead } from './statements/mind.js'

// Heat ticks between the start of a turn and the tick its intent takes effect: a fifth of a
// second at the headless 60 Hz, 0.13 s at the game's 90 Hz. Only the first read must finish
// within this window. Recording can span several more frames.
export const LAG = 12

// The unwritten records a rider keeps for its next turns. They are written together, so one that can
// never be written holds up the ones behind it. Past this the oldest is dropped, and what it saw goes with
// it: three turns after its own. Its strikes and its intent pass to the next record.
const BACKLOG = 3
// How often a strike or an intent passes to another record. One that can never be written keeps every
// record of its rider out until it is let go: for 15 turns after its own, three seconds or more. An
// intent goes sooner if the next record has a newer one. What else those turns saw is dropped as from any
// record. A worker does not say which part of a record failed, so a good strike or intent of the same turn
// is let go with a bad one. On the page each part is written alone, strikes first, so there a bad strike
// still takes a good intent with it, and a bad intent takes no strike. A strike or intent from a later
// turn is kept.
export const HAND_ONS = 12

// How a rider comes to know a tree on the piste that was struck, each level knowing at least what the
// one before it does:
//   none   it learns of none
//   own    it struck the tree itself
//   saw    or saw another rider strike it, or go down in view after striking it
//   down   or has in view ahead a rider still lying where a tree brought it down
//   marks  or has the mark of a strike in view ahead. Nothing draws one yet, so no race uses this
export const KNOWS = Object.freeze(['none', 'own', 'saw', 'down', 'marks'])
// Which strikes teach: those that brought the rider down, or all of them.
export const TEACH = Object.freeze(['falls', 'strikes'])

// What steers a rider of the mind the game races, for openMinds below, which says what each option does.
// This is the only place that sets them: the game names none of them and the comparisons race these, so
// that what is measured is what ships (tests/mind-defaults.test.js).
export const MIND = Object.freeze({
  map: true,
  knows: 'saw',
  teach: 'strikes',
  routes: false,
  payoffs: false,
  trials: false,
  hazards: false,
  veto: false,
  trunks: null,
  entry: null,
  history: true,
  luck: 0,
})

// The strikes a turn perceived (perceive() in src/rivals/perceive.js) that the level lets a rider learn.
const LOOKS = {
  none: { learns: () => false },
  own: { learns: (s) => s.how === 'crashed' },
  saw: { learns: () => true },
  down: { learns: () => true, down: true },
  marks: { learns: () => true, down: true, marks: true },
}

// Whether the same strike as `s` is already known at least as surely, with its fall if `s` has one.
const covers = (known, s) =>
  known.seq === s.seq &&
  STRIKE_SOURCES.indexOf(known.how) <= STRIKE_SOURCES.indexOf(s.how) &&
  (s.fall === null || known.fall !== null)

// Stations a rider moves before it looks at the snow again.
export const SENSE_EVERY = 2

// The short expiry guards the age of the decision on arrival. A fresh
// route then stays in the holder until take() replaces it, including a
// rule turn or failure. The tape requires a finite heat clock. Use the
// latest exact integer so old tapes keep their original timed expiries.
const UNTIL_REPLACED = Number.MAX_SAFE_INTEGER
export function dueIntent({ result }, heat) {
  return result?.reason === 'map' && !onlyHolds(result) && live(result, heat.clock)
    ? intent({ ...result, expiry: UNTIL_REPLACED })
    : result
}

// A pass or shove can bring another rider into the crossing during
// the lag or the hold. Yield the lane while they are within reach.
function crowded(rider, heat, lane) {
  const r = rider.race
  if (r.line || Math.abs(laneAt(lane) - laneAt(r.lateral)) > 1) return true
  for (const other of heat.riders) {
    const b = other.race
    if (other === rider || b.line || b.phase !== 'ski') continue
    if (towShare(b.d - r.d, b.lateral - r.lateral)) return true
    if (Math.abs(b.d - r.d) >= shove.along) continue
    if (b.lateral >= Math.min(r.lateral, lane) - 2 && b.lateral <= Math.max(r.lateral, lane) + 2) return true
  }
  return false
}

// The falls that write a crash belief: losing balance is what ice and wells do to a rider.
// Trees, landings and knockdowns say nothing about the snow.
const crash = (e) => e.kind === 'fall' && e.cause === 'balance'

// Every rider in a rider's view, by the rule of perceive(), with where it is and what it is down for: for
// a source of rows (openMinds), which hears of no other rider.
function ridersInView(rider, heat) {
  const { d, line } = rider.race
  return heat.riders
    .filter(({ race: b }) => b !== rider.race && b.phase === 'ski' && b.line?.i === line?.i)
    .filter(({ race: b }) => b.d - d <= VIEW.ahead && d - b.d <= VIEW.behind)
    .map(({ id, race: b }) => ({ id, d: b.d, lateral: b.lateral, down: b.down?.cause ?? null }))
}

// The rider can cross the entrance during the 12-tick decision lag or while
// holding a veto. Check the approach again on both live and recorded inputs.
const onApproach = (fork, race) =>
  fork?.type === 'shortcut' && !race.line && fork.enter > race.d && fork.enter - race.d <= 48

// What applies intents to riders by tick, live or replayed, logging each to `log`.
function holders(log, states) {
  const held = new Map()
  const adopted = new Map()
  // What each rider keeps to until it is past a place, whatever intents come and go meanwhile.
  const places = new Map()
  return {
    hasRoute: (rider) => held.get(rider.id)?.reason === 'map',
    // Rider `rider` holds `it` (an intent or null for the v2 rule) from this tick of heat `h`. A
    // null after a null changes nothing, so the log, and the replay tape, leave it out.
    take(rider, it, h) {
      const before = held.get(rider.id) ?? null
      if (states) {
        const state = states.get(rider.id)
        state.held = it?.lane != null && live(it, h.clock) ? laneAt(it.lane) : null
        const report = record(state, rider, h, it, { keepPass: true })
        if (report) state.reports.push(report)
      }
      held.set(rider.id, it)
      if (it?.holds) places.set(rider.id, keep(places.get(rider.id) ?? [], it.holds))
      if (it || before)
        log.push({ tick: h.ticks, t: h.clock, rider: rider.id, ...(it ?? { tactic: null, reason: 'rule' }) })
    },
    inputs(rider, view, h, choice) {
      // A graded approach owns this draw. End any pass it replaced,
      // and keep its real inputs for a possible veto between draws.
      if (choice === 'ease' || choice === 'charge') {
        adopted.set(rider.id, { name: choice, inputs: rangeTactics[choice](view) })
        const state = states?.get(rider.id)
        if (state) track(state, rider, h, view, choice)
        return null
      }
      const it = held.get(rider.id)
      const active =
        live(it, h.clock) &&
        (it.reason !== 'piste' || onApproach(rider.race.course.glades[rider.race.next], rider.race))
      const inputs = active ? execute(it, view, h, choice ?? rider.tactic) : null
      // A fork veto must leave a pass or shove intact. Between draws keep
      // the inputs from the original view, even if the target has moved.
      const veto = inputs && it.reason === 'piste'
      if (inputs && !veto) adopted.set(rider.id, { name: it.tactic, inputs })
      else if (choice) adopted.set(rider.id, { name: choice, inputs: tactics[choice](view) })
      // Only a new policy choice can start a trial. Continuing to hold the
      // same input over later ticks must not charge a second outcome.
      const state = states?.get(rider.id)
      if (state && (choice || (inputs && !veto))) track(state, rider, h, view, choice, !!inputs && !veto)
      if (!inputs) return null
      const prior = adopted.get(rider.id)
      if (!veto) return prior
      if (!prior || prior.inputs.forks === false) return null
      const stay = { name: prior.name, inputs: { ...prior.inputs, forks: false } }
      if (state?.trial) state.trial.veto = true
      adopted.set(rider.id, stay)
      return stay
    },
    lane(rider, h) {
      const it = held.get(rider.id)
      const offset = laneOf(it, h.clock)
      if (offset !== null && it.reason === 'map' && crowded(rider, h, offset)) return null
      // The policy only asks when a tactic has left steering free. It
      // follows the branch instead of this offset while on a fork.
      const trial = states?.get(rider.id)?.trial
      if (trial && offset !== null && !rider.race.line) trial.steered = true
      return offset
    },
    // The holds a rider is not yet past, or null.
    holds(rider) {
      const kept = places.get(rider.id)
      if (!kept) return null
      const left = kept.filter((k) => !isPast(k, rider.race.d))
      if (left.length) places.set(rider.id, left)
      else places.delete(rider.id)
      return left.length ? left : null
    },
    // Empties the log in place, so a tape that holds it sees the new entries.
    reset: () => (held.clear(), adopted.clear(), places.clear(), (log.length = 0)),
  }
}

// The brains of a heat's minded riders by rider id: those whose drive carries one. A caller whose
// drives are wrapped (the heat director's directed()) passes its own map.
export const brainsOf = (heat) =>
  new Map(heat.riders.filter((r) => r.drive.brain).map((r) => [r.id, r.drive.brain]))

// Binds each brain to `field`, or unbinds with null.
function bind(brains, field) {
  for (const b of brains.values()) b.field = field
}

// Replays a heat's logged intents (heat.intents from an earlier run, or a replay tape's) with no
// Relate: each takes effect on the tick it did. Call it before the heat's first update.
export function tapedMinds(heat, intents, brains = brainsOf(heat)) {
  const log = [...intents]
  const hold = holders((heat.intents ??= []))
  hold.reset()
  const due = new Map()
  for (const e of log) {
    const key = e.rider + '@' + e.tick
    if (!due.has(key)) due.set(key, [])
    due.get(key).push(e)
  }
  const field = {
    due(rider, h) {
      const now = due.get(rider.id + '@' + h.ticks)
      if (!now) return false
      for (const { tick, t, rider: id, ...it } of now) hold.take(rider, it.tactic === null ? null : it, h)
      return now.some((e) => e.tactic !== null)
    },
    inputs: hold.inputs,
    lane: (rider, h) => hold.lane(rider, h),
    holds: (rider) => hold.holds(rider),
  }
  heat.minded = true
  bind(brains, field)
  return field
}

// Uses a race worker's engine once: opens the graphs of three riders of the cast and frees them. A browser
// compiles an engine a second time, for speed, while it is first used. Resolves to whether it came to the
// end. Aborting `signal` stops it at the next answer. Leaves nothing open either way.
export async function practise(engine, course, lines, signal) {
  const lattice = sharedLattice(course)
  const feelings = circuitFeelings(null)
  for (const persona of cast.slice(0, 3)) {
    const social = feelings.seed(persona, [])
    const { map, history } = MIND
    const options = { lattice, map, reprices: false, history, lines, rivals: social.rivals, social, seed: 1 }
    const handle = signal.aborted ? null : await engine.create()
    if (!handle) return false
    let whole = true
    for (const step of seedSteps(persona, options))
      if (!(whole = !signal.aborted && !!(await engine.writeSteps(handle, [step])))) break
    await engine.free(handle)
    if (!whole) return false
  }
  return true
}

// Opens a mind per minded rider, those in `brains`. `lattice` defaults to the course's; `lines` are its baked lines;
// `world` is a function returning the open world relate ({ handle }) or null; `rate` the turns a
// second (rateFor in ./scheduler.js). callMs paces a turn's engine calls over frames when the engine
// runs on the page: each frame lets one call through, and more while the turn's calls that frame
// have taken under callMs. A race worker (engine.record) costs the frame only its messages, so there
// a turn's few calls follow one another. Either way a new turn starts only once the last has
// resolved, so no decision waits behind the field's own records. Infinity, the headless default,
// runs a turn's calls at once. clock: { work, frame }, the Relate ms done so far and those charged to
// the frames (meter in ./scheduler.js); every wait and budget here reads it and no other time. Resolves to the field, which every frame wants frame() and
// close() at the end; or to null when no rider is minded or the engine is absent or fails.
export async function openMinds(
  engine,
  heat,
  {
    lines,
    lattice = sharedLattice(heat.course),
    world = () => null,
    rate = 5,
    map = MIND.map,
    // What a rider steers by: the trees it learned of in this heat (KNOWS and TEACH above). A turn
    // records what it perceived, and the rider's next turn is the first to read it back and act.
    knows = MIND.knows,
    teach = MIND.teach,
    // What steered a rider before, off unless a comparison asks for it: lanes along its map's cheapest
    // route, tactics ranked by what they earned, a trial of each shortcut in its graph, lanes round ice
    // and wells it believes in, and the trial's refusal of a fork. What a tactic earned is recorded
    // either way.
    routes = MIND.routes,
    payoffs = MIND.payoffs,
    trials = MIND.trials,
    hazards = MIND.hazards,
    veto = MIND.veto,
    // Tooling only: sources outside the graph of a rider's rows of known trunks and of fork entrances
    // (holdsFor in ./think.js), or null. A source of trunks takes the graph's place: no strike is
    // recorded and none is read back. A turn that perceived a strike which knows and teach let its rider
    // learn still sends a record, with nothing of the strike in it, and the source is told once that is
    // written: a record that fails then holds up the source as it would the graph. So give knows and teach
    // the source's own level. With 'none' a turn with nothing else to write tells the source at once.
    // Without a race worker each statement is written alone, and a source has no recordStrike that could
    // fail: only where that one fails does the source hear of a strike before a graph would.
    // { rows(rider, { d, lateral, line, next }, witnessed), observe?(rider, witnessed) }.
    // A turn reads its rows with its decision, next being the first event that came after it began.
    // witnessed is what the turn perceived as it began: the events from `from` up to `to`, those
    // perceive() reported (seen), where the rider was (at), the places it was at as they happened (for a
    // source of trunks) and the riders in its view. The trunks' observe gets it once that turn's record is
    // written, so the rider's next turn is the first to read what observe learns.
    trunks = MIND.trunks,
    entry = MIND.entry,
    history = MIND.history,
    // Tooling only: another stream of the minds' own random draws. The rest of the heat keeps its seed.
    luck = MIND.luck,
    // Tooling only: (rider, heat) => what this rider has in place of map, routes, payoffs, trials, knows,
    // teach or luck.
    perRider,
    event,
    // The player's own, 'easy', 'normal' or 'hard': who starts with a grudge against them (resents() in
    // ../rivals/personas.js). Nobody does without one.
    difficulty = null,
    budgetMs,
    callMs = Infinity,
    brains = brainsOf(heat),
    clock = meter(engine),
    // Aborted when the heat goes on without its minds: none opens after that.
    signal = null,
    // With a race worker, what to wait for between two riders (breather in ./scheduler.js), or null to
    // ask it for all at once. Each rider's seed is work for the page.
    between = null,
  } = {},
) {
  const riders = heat.riders.filter((r) => brains.has(r.id))
  const usual = { map, routes, payoffs, trials, knows, teach, luck }
  const switches = riders.map((r) => ({ ...usual, ...perRider?.(r, heat) }))
  for (const own of [usual, ...switches]) {
    if (!KNOWS.includes(own.knows)) throw new Error('a rider knows struck trees by one of ' + KNOWS)
    if (!TEACH.includes(own.teach)) throw new Error('struck trees are taught by one of ' + TEACH)
  }
  if (!engine || !riders.length) return null
  const seeds = riders.map((r, i) => mindSeed(heat.seed ^ switches[i].luck, r.id))
  const feelings = circuitFeelings(event, difficulty)
  const create = (rider, i) => {
    const persona = { ...rider.persona, id: rider.id, name: rider.name }
    const social = feelings.seed(
      persona,
      heat.riders.filter((o) => o !== rider),
    )
    return createMind(engine, persona, {
      lattice,
      map: switches[i].map,
      // Without routes or a refusal nothing reads the prices on the map.
      reprices: switches[i].routes || veto,
      history,
      lines,
      rivals: social.rivals,
      social,
      seed: seeds[i],
    })
  }
  // The race worker is asked for all of them before anything is awaited, and seeds them while the page
  // draws the course. On the page they open one at a time, so that seeding never stalls a frame for
  // all seven at once.
  const opening = engine.seed && !between ? riders.map(create) : []
  const minds = []
  const abandon = () =>
    Promise.allSettled(opening.map(async (mind) => freeMind(engine, await mind))).then(() => null)
  try {
    for (const [i, rider] of engine.seed && between ? riders.entries() : []) {
      if (i) await between()
      if (signal?.aborted) return abandon()
      const mind = create(rider, i)
      // One that fails while the others are still being asked for is met below.
      mind.catch(() => {})
      opening.push(mind)
    }
    await Promise.allSettled(opening)
    for (const [i, rider] of riders.entries()) {
      const mind = await (opening[i] ??= create(rider, i))
      if (!mind || signal?.aborted) return abandon()
      minds.push(mind)
    }
  } catch (error) {
    await abandon()
    throw error
  }
  const gate = startGate(engine, minds, heat)
  const inSight = treeSight(lattice)
  const tries = (own) => own.map && own.trials
  const forks = heat.ruleset.branches && switches.some(tries) ? shortcuts(lattice) : null
  const cells = new Map(lattice.cells.map((c) => [c.station + ':' + c.lane, c]))
  const states = riders.map((rider, i) => ({
    rider,
    mind: minds[i],
    own: switches[i],
    random: randomFrom(seeds[i]),
    replanAt: 0,
    reports: [],
    since: 0,
    // Where the rider was at each event (perceive() in ../rivals/perceive.js), and how many events have a
    // place. Nobody noted where it was at those before its mind was bound.
    places: [{ to: heat.events.length, d: 0, line: null }],
    placed: heat.events.length,
    backlog: [],
    pending: null,
    recording: null,
    resume: null,
    suspendedMs: 0,
    looked: { station: -Infinity, lane: -1 },
    intended: null,
    held: null,
    crashed: [],
    // The strikes in the rider's graph, or told to a source in its place, and how far down the course the
    // last of the graph's trunks stands.
    told: [],
    furthest: -Infinity,
  }))
  const byId = new Map(states.map((s) => [s.rider.id, s]))
  const hold = holders((heat.intents ??= []), byId)
  const plan = scheduler(states.length, { rate, budgetMs })
  let crashSeq = 0
  let failed = false
  let closed = false
  // Failure or the end of the heat stops new work and wakes pending transactions.
  // Drop each rider's intent on its next tick so the replay sees the same cut.
  let stopped = false
  // Once the player has finished, the rest of the field is raced home by race time and not by draws.
  let home = false
  let waiting = null
  // Lets on every turn that waits for a later draw.
  function wake() {
    waiting?.()
    waiting = null
    for (const state of states) state.resume?.()
  }
  function stopTurns() {
    stopped = true
    wake()
  }
  const unsubscribe = engine.onFailure(() => {
    failed = true
    stopTurns()
  })
  const stats = {
    elapsed: clock.work,
    worker: !!engine.pageTime,
    get failed() {
      return failed
    },
    get skipped() {
      return plan.skipped
    },
    get queueSkips() {
      return plan.queueSkips
    },
    calls: {},
    recorded: {},
    staleViews: 0,
    // turns counts those started. Each finished one is in exactly one of four counts, taken as it
    // finishes: its record was committed whole, failed (also when a look at the snow threw before
    // there was a record), was empty for want of anything new, or its decision read failed (unread).
    // dropped counts, over all riders, what a record held that will never be in the graph: each
    // observation, and an intent unless a newer one replaced it.
    turns: 0,
    finished: 0,
    records: { committed: 0, failed: 0, empty: 0, unread: 0, reasons: {}, dropped: 0 },
    // Decisions ready on their tick, and those that were not or never came.
    onTime: 0,
    missed: 0,
    retries: 0,
    deferrals: 0,
    waitingWrites: 0,
    exhaustedWrites: 0,
    cancelledDeferrals: 0,
    late: 0,
    errors: 0,
    crashes: 0,
    turnMs: [],
    // Gate steps can span draws. The monitor records page time per draw separately.
    gateMs: gate.frameMs,
    countdownMs: [],
  }
  // The frame time at the last frame: what was spent since, the last turn included, counts against
  // this frame's budget.
  let mark = clock.frame()
  // Pacing: the engine time at the start of this frame's calls, and the turn waiting for a frame.
  const pacing = Number.isFinite(callMs)
  let callMark = clock.work()
  // The debug views read the traffic a rider last saw. Nothing in a race does.
  let watched = false
  let draw = 0
  let running = false
  const timedOut = (statement, error) =>
    pacing && error.message?.startsWith(statement.name + ': query timed out after ')
  // A call may run now, or returns a promise of the next frame. Null when it may run.
  function pace() {
    if (home || !pacing || engine.record || clock.work() - callMark < callMs) return null
    return new Promise((resolve) => (waiting = resolve))
  }
  // When the engine last answered, or was asked with nothing else to answer, on the real clock. No turn
  // reads it: it tells the way home of an engine that has stopped, whoever waits for the answer.
  let asked = 0
  let heard = performance.now()
  async function ask(answer) {
    if (!asked++) heard = performance.now()
    try {
      return await answer()
    } finally {
      asked--
      heard = performance.now()
    }
  }
  // The engine as a turn reaches it: each call waits for its frame.
  const paced = Object.create(engine, {
    call: {
      value: async (handle, statement, params) => {
        // An in-flight worker reply may arrive after the last frame.
        if (stopped) return null
        const wait = pace()
        if (wait) await wait
        if (stopped) return null
        const samples = (stats.calls[statement.name] ??= [])
        const sent = draw
        // Only an explicitly aborted statement can be retried.
        // A repeatedly interrupted write yields
        // to the field until this rider's next slot. Keep the same snapshot
        // and never replay the preceding writes or hold a transaction open.
        for (let attempt = 0; !stopped; attempt++) {
          if (attempt) stats.retries++
          try {
            const rows = await ask(() => engine.call(handle, statement, params, samples))
            if (rows !== null) stats.recorded[statement.name] = (stats.recorded[statement.name] ?? 0) + 1
            return rows
          } catch (error) {
            if (!timedOut(statement, error)) throw error
            if (stopped) return null
            if (!attempt) {
              // Posting the one read retry to the worker need not wait
              // for another draw (up to eleven ticks). Both attempts
              // count towards elapsed time. Never run two synchronous
              // reads on the page or advance the writes to do this.
              if (
                !home &&
                ((statement !== turnRead && statement !== turnAhead) ||
                  !running ||
                  (!stats.worker && sent === draw))
              )
                await new Promise((resolve) => (waiting = resolve))
            } else {
              const state = statement.kind === 'write' && states.find((s) => s.mind.handle === handle)
              if (!state) throw error
              // At most one extra rider slot per statement. A permanent
              // timeout must not prevent the next decision or debug read.
              if (attempt === 2) {
                stats.exhaustedWrites++
                throw error
              }
              // No draw or slot to yield to on the way home.
              if (home) continue
              stats.deferrals++
              stats.waitingWrites++
              const at = clock.work()
              await new Promise((resolve) => {
                state.resume = () => {
                  state.resume = null
                  resolve()
                }
              })
              state.suspendedMs += clock.work() - at
              stats.waitingWrites--
              if (stopped) stats.cancelledDeferrals++
            }
          }
        }
        return null
      },
    },
    // Keep the speculative writes inside their transaction, even if the
    // calls span several frames. Closing wakes a waiter to roll back.
    transaction: {
      value: async (handle, fn, options) => {
        if (stopped) return null
        if (!home && pacing && !engine.record && clock.work() - callMark >= (budgetMs ?? FRAME_BUDGET_MS))
          return null
        const wait = pace()
        if (wait) await wait
        if (stopped) return null
        return engine.transaction(
          handle,
          (tx) =>
            fn({
              async call(statement, params) {
                if (stopped) return null
                const wait = pace()
                if (wait) await wait
                return stopped ? null : tx.call(statement, params, (stats.calls[statement.name] ??= []))
              },
            }),
          options,
        )
      },
    },
  })

  // The events of a turn that some statement of the race reads: those the rider answers with a
  // feeling, and the fall behind a crash it is about to write down.
  const wanted = (mind, seen, crashes) =>
    watched ? seen : seen.filter((e) => reaction(mind, e) || crashes.some((c) => c.event === e.seq))

  function failRecord(pending, reason, error) {
    pending.record = 'failed'
    pending.reason = reason
    pending.error ??= error
  }

  const reasonOf = (error) =>
    / timed out after /.test(error?.message) ? 'timeout' : String(error?.message).split(':')[0]

  function countRecord({ result, record = 'failed', reason, error }) {
    const { records } = stats
    // Without a decision the turn ended at its read, which came back empty or threw.
    if (result === undefined) return records.unread++
    records[record]++
    if (record !== 'failed') return
    reason ??= reasonOf(error)
    records.reasons[reason] = (records.reasons[reason] ?? 0) + 1
  }

  // Takes from `list` what may still pass to another record, and leaves in it what may not.
  const handedOn = new WeakMap()
  function handOn(list) {
    const times = (x) => handedOn.get(x) ?? 0
    const all = list.splice(0)
    list.push(...all.filter((x) => times(x) >= HAND_ONS))
    const on = all.filter((x) => times(x) < HAND_ONS)
    for (const x of on) handedOn.set(x, times(x) + 1)
    return on
  }

  // Drops the oldest record that could not be written. Later turns took its intent as the one held,
  // so the next record writes it, unless that has a newer one. The next also takes over the strikes
  // it held, and what a source of trunks was to be told: no later turn would see those again. All are
  // let go after HAND_ONS. A strike or an intent that a record held then counts as dropped, and an
  // intent that a newer one replaced does not.
  function dropOldest(state) {
    const { record, unheard, witnessed } = state.backlog.shift()
    const next = state.backlog[0]
    next.record.strikes.unshift(...handOn(record.strikes))
    next.unheard.unshift(...handOn(unheard))
    next.witnessed.unshift(...handOn(witnessed))
    stats.records.dropped += observations(record)
    if (!record.intent || next.record.intent) return
    // The same object from here on, so that handOn() counts how often it passes.
    const intents = [record.intent.t === undefined ? { ...record.intent, t: record.t } : record.intent]
    next.record.intent = handOn(intents)[0] ?? null
    stats.records.dropped += intents.length
  }

  // Once the field is closed no later turn is left to write what a failed one kept. Of the intents that
  // wait only the newest is lost: it would have replaced the others.
  function dropBacklog(state) {
    if (state.backlog.some((e) => e.record.intent)) stats.records.dropped++
    for (const { record } of state.backlog) stats.records.dropped += observations(record)
    state.backlog = []
  }

  // Notes where a rider was at the events since the last call, if there were any. Called on every tick
  // before the riders move and as a turn starts, so that is where the tick of those events left it.
  function notePlace(state) {
    const to = heat.events.length
    if (to === state.placed) return
    const { d, line } = state.rider.race
    state.places.push({ to, d, line: line ? line.i : -1 })
    state.placed = to
  }

  // What a turn perceived that its rider has yet to learn: its graph may have it, or a record may be
  // waiting to be written with it, or before a source is told of it. A mark or a rider lying at a tree
  // is seen on many turns.
  function news({ own, told, backlog }, strikes) {
    const known = [...told, ...backlog.flatMap((e) => [...e.record.strikes, ...e.unheard])]
    return strikes.filter((s) => LOOKS[own.knows].learns(s) && !known.some((k) => covers(k, s)))
  }

  // The strikes that reached the rider's graph since the last call. Only from here on does a turn ask
  // the graph for trunks ahead, so a rider never acts on a strike that its graph does not hold.
  function learned(state) {
    for (const s of state.mind.struck?.splice(0) ?? []) {
      state.told.push(s)
      state.furthest = Math.max(state.furthest, s.d)
    }
  }
  function tellSource(state, { unheard, witnessed }) {
    state.told.push(...unheard.splice(0))
    for (const w of witnessed.splice(0)) trunks?.observe?.(state.rider, w)
  }

  // The rider's bookkeeping catches up with its graph once a record is in it, and not before.
  function settled(state, entry) {
    const { next, looked, sig } = entry
    learned(state)
    tellSource(state, entry)
    state.since = next
    state.looked = looked
    state.intended = sig
  }

  // Writes a turn's record behind any that earlier turns could not write. What fails stays in the
  // backlog for the next turn, up to its bound.
  async function save(state, entry, pending) {
    const { mind } = state
    state.backlog.push(entry)
    const batch = state.backlog.filter((e) => hasWork(e.record) || e.unheard.length)
    if (!batch.length) {
      pending.record = 'empty'
      state.backlog.forEach((e) => settled(state, e))
      state.backlog = []
      return
    }
    try {
      if (stopped) return failRecord(pending, 'stopped')
      if (engine.record) {
        const samples = (stats.calls['mind.record'] ??= [])
        const message = { mind: mindView(mind), records: batch.map((e) => e.record) }
        const done = await ask(() => engine.record(mind.handle, message, samples))
        if (!done) return failRecord(pending, 'stopped')
        if (done.revisionSeq) mind.revisionSeq = done.revisionSeq
        mind.social?.fresh?.push(...done.fresh)
        ;(mind.struck ??= []).push(...done.strikes)
        for (const [name, ms] of done.calls) {
          ;(stats.calls[name] ??= []).push(ms)
          stats.recorded[name] = (stats.recorded[name] ?? 0) + 1
        }
        state.backlog.forEach((e) => settled(state, e))
        state.backlog = []
      } else {
        while (state.backlog.length) {
          const [entry] = state.backlog
          let whole
          try {
            whole = await applyRecord(paced, mind, entry.record, stale)
          } finally {
            // Each call here commits on its own, the strikes first. They are in the graph even if a
            // later part of the record is not, and a source in its place hears of them as soon.
            learned(state)
            tellSource(state, entry)
          }
          if (!whole) {
            if (stopped) return failRecord(pending, 'stopped')
            throw new Error('mind.record: a statement wrote too little')
          }
          settled(state, state.backlog.shift())
        }
        // A view the page gave up on is replaced next turn, but this record was not whole.
        if (pending.error) return failRecord(pending, 'timeout')
      }
      pending.record = 'committed'
    } catch (error) {
      failRecord(pending, reasonOf(error), error)
      // The next turn has newer traffic.
      for (const { record } of state.backlog) record.traffic = null
      while (state.backlog.length > BACKLOG) dropOldest(state)
    }
    function stale(statement, error) {
      if (!timedOut(statement, error)) return false
      stats.staleViews++
      pending.error = error
      return true
    }
  }

  // A decision can be due before its record is written. Keep the snapshot, its intent
  // (null for v2, undefined on failure) and the promise for all the work separate.
  async function turn(state, pending) {
    const { rider, mind, own } = state
    const race = rider.race
    // Start from the last record made, written or still waiting, so that no event is taken twice.
    const last = state.backlog.at(-1)
    const from = last?.next ?? state.since
    notePlace(state)
    // No later turn asks for what came before.
    state.places = state.places.filter((p) => p.to > from)
    const { down, marks } = LOOKS[own.knows]
    const seen = perceiveRace(rider, heat, {
      since: from,
      places: state.places,
      teach: own.teach,
      down,
      marks,
    })
    // Frames can append crashes while the worker reads. Leave those for the
    // next snapshot, when the corresponding Seen events are available too.
    const crashCount = state.crashed.length
    const opportunity = own.payoffs ? contest(rider, heat, seen) : null
    // Snapshot before any await. An intent can end while this turn decides.
    const outcome = state.reports.length > 0
    const priorRank = state.rank
    state.rank = null
    const at = {
      clock: heat.clock,
      roll: state.random(),
      contact: heat.ruleset.contact,
      station: stationAt(race.d, lattice.meta.stations),
      lane: laneAt(race.lateral),
      down: !!race.down,
      fallenFor: race.down?.t,
      lateral: race.lateral,
      balance: race.balance ?? 1,
      // The hazard lane the rider's last turn chose: a rider's turns never overlap, so the last
      // has resolved before this one starts, however the turns resolve.
      held: state.held,
    }
    const snap = { d: race.d, x: race.x, lateral: race.lateral, line: race.line }
    const witnessed = {
      from,
      to: seen.next,
      seen: seen.seen,
      at: snap,
      // A copy, since this can wait with its record while more are noted.
      places: trunks ? [...state.places] : [],
      riders: trunks || entry ? ridersInView(rider, heat) : [],
    }
    const persona = rider.persona
    const fork = tries(own) ? forks?.get(race.next) : undefined
    // Last turn's sightings are now in the graph. This turn sees current traffic and reads
    // its own graph before any writes. Its own observations inform the next turn. Only while a trunk
    // it knows of may be ahead on its own snow does it ask for those as well.
    const wide = !snap.line && snap.d < state.furthest
    const ahead = wide ? { d: snap.d, to: snap.d + HORIZON, line: -1 } : undefined
    const decision = await readTurn(paced, mind, at.station, seen.near, ahead)
    if (!decision) return
    // As with snow, a route or ranking prepared on the last turn can only
    // apply if it still describes the current piste or contest.
    if (own.routes && !snap.line) {
      decision.route = state.route
      decision.routeOrigin = state.routeOrigin
    }
    // Veto an unsafe fork just during the follower's approach. Leave
    // a favourable comparison (and a skipped one) to the v2 draw.
    decision.piste = veto && fork && state.avoid === fork.i && onApproach(fork, snap)
    if (
      opportunity &&
      priorRank?.target === opportunity.target &&
      priorRank.rule === opportunity.rule &&
      priorRank.context === opportunity.context
    )
      decision.learn = { ...priorRank, ...opportunity }
    const trees = snap.line ? undefined : inSight(at, persona)
    const holds = holdsFor(
      {
        trunks: trunks ? trunks.rows(rider, { ...snap, next: seen.next }, witnessed) : decision.trunks,
        entries: entry?.rows(rider, snap, witnessed),
      },
      snap.d,
      hold.holds(rider) ?? [],
    )
    const it = carrying(intentFrom(decision, persona, at, trees, { hazards }), holds, at.clock)
    pending.result = it
    pending.settle()
    // The snow ahead changes little within a station or two, so a rider looks again only once it
    // has moved SENSE_EVERY stations or changed lane.
    // On a fork the snow cells are indexed by the rider's offset from
    // that branch. Steering still uses the absolute position on the piste.
    const station = snap.line ? forkStation(snap.line, snap.d) : at.station
    const lane = snap.line ? forkLane(snap.line.i, snap.x) : at.lane
    const lookedAt = last?.looked ?? state.looked
    const look = Math.abs(station - lookedAt.station) >= SENSE_EVERY || lane !== lookedAt.lane
    const saw = look ? await sense(paced, world(), snap, persona) : []
    const missing = await missingSnow(paced, world(), { station, lane }, decision.beliefs)
    // Nothing below waits, so the crashes and the outcome leave their queues for the record at once.
    const crashes = state.crashed.splice(0, crashCount)
    const cell = cells.get(station + ':' + lane)
    const absent = missing
      .filter(({ kind }) => cell && !crashes.some((c) => c.spot === cell.key && c.kind === kind))
      .map(({ kind }) => ({ kind, spot: cell.key, station, lane }))
    // INTENDS is rewritten only when the intent changes, not each time its expiry moves on.
    const held = last?.sig ?? state.intended
    // An intent that only carries holds names no tactic to record.
    const sig = it && !onlyHolds(it) ? [it.tactic, it.target, it.lane, it.reason].join('|') : held
    const strikes = news(state, seen.strikes)
    const record = {
      t: at.clock,
      traffic: watched ? { situation: seen.situation, near: seen.near } : null,
      seen: wanted(mind, seen.seen, crashes),
      felt: [],
      crashes,
      saw,
      absent,
      strikes: trunks ? [] : strikes,
      report: outcome ? state.reports.shift() : null,
      intent: sig === held ? null : it,
    }
    const looked = look ? { station, lane } : lookedAt
    // unheard: the strikes a source is yet to be told of, for which this record is sent even if empty.
    const unheard = trunks ? strikes : []
    await save(state, { record, unheard, next: seen.next, looked, sig, witnessed: [witnessed] }, pending)
    // With its record unwritten the rider can still plan, on what its graph held before.
    if (stopped) return
    if (own.routes && mind.map && !snap.line && at.clock >= state.replanAt) {
      state.route = await replan(paced, mind, at.station, undefined, at.lane)
      state.routeOrigin = at.lane
      state.replanAt = at.clock + 1
    }
    state.rank = opportunity ? await rank(paced, mind, opportunity) : null
    const attempt = fork && approach(fork, state, snap, at, seen.near)
    if (attempt) {
      const result = await whatIf(paced, mind, attempt, persona.risk)
      // A skipped or interrupted transaction made no comparison. Leave
      // this sign eligible until a trial succeeds or we pass the entrance.
      if (result) {
        state.checked = fork.i
        if (!result.take) state.avoid = fork.i
      }
    }
  }

  function start(state) {
    const before = clock.work()
    state.suspendedMs = 0
    const pending = { due: heat.ticks + LAG, done: false, result: undefined }
    // Its decision is in, or will never be.
    pending.decided = new Promise((resolve) => (pending.settle = () => ((pending.done = true), resolve())))
    state.recording = turn(state, pending)
      .catch((error) => {
        pending.error = error
      })
      .finally(() => {
        // Count each incomplete turn once, including a failed view
        // followed by another interrupted statement.
        if (pending.error) {
          stats.errors++
          if (stats.errors === 1 && !closed) console.warn('A rider mind missed part of a turn', pending.error)
        }
        pending.settle()
        state.recording = null
        if (closed) dropBacklog(state)
        stats.finished++
        countRecord(pending)
        stats.turnMs.push(clock.work() - before - state.suspendedMs)
      })
    state.pending = pending
    stats.turns++
  }

  // A crash where the rider believed in no hazard of the kind its cell holds (#59).
  function crashes() {
    for (; crashSeq < heat.events.length; crashSeq++) {
      const e = heat.events[crashSeq]
      const state = crash(e) && byId.get(e.rider)
      if (!state) continue
      const line = heat.course.glades[e.line]
      const station = line ? forkStation(line, e.d) : stationAt(e.d, lattice.meta.stations)
      const lane = line ? forkLane(line.i, e.x) : laneAt(e.ax)
      const cell = cells.get(station + ':' + lane)
      const kind = cell?.ice > 0.3 ? 'ice' : cell?.well > 0.2 ? 'well' : null
      if (!kind) continue
      stats.crashes++
      // Written at the start of the rider's next turn, in its own chain of calls, so a crash
      // reaches the mind at the same point whenever the turns resolve.
      state.crashed.push({ kind, spot: cell.key, station, lane: cell.lane, t: e.t, event: e.seq })
    }
  }

  const field = {
    stats,
    // How many riders have a mind.
    size: states.length,
    // What steers this field, by the names of MIND.
    steers: Object.freeze({ ...usual, hazards, veto, trunks, entry, history }),
    // A debug view that shows what the riders last saw attaches with true. From its next turn on
    // each rider also records the traffic in view and every event it witnessed.
    watch: (on = true) => (watched = on),
    // No turn after this, and none in flight goes on. The graphs stay open.
    stopTurns,
    // The player has finished and the caller (finisher in ../rivals/field.js) races the others home
    // as fast as it likes: it calls frame() at 60 a second of race time and waits for what frame() and
    // owes() give. From here on nothing depends on the time a turn or a draw takes.
    home() {
      if (home) return
      home = true
      wake()
    },
    // What the heat must wait for before it takes tick `tick`: the decisions due on it. Without a tick,
    // every turn in flight, records and all. Null for nothing, and once the turns have stopped, so that
    // an engine that never answers holds up nobody.
    owes(tick) {
      if (stopped) return null
      if (tick === undefined) return field.busy ? field.settle() : null
      const late = states.filter(({ pending: p }) => p && !p.done && p.due <= tick)
      return late.length ? Promise.all(late.map((s) => s.pending.decided)) : null
    },
    // Since when the engine has owed the answer it is at, if it owes one (performance.now()).
    get heard() {
      return heard
    },
    get closed() {
      return closed
    },
    get failed() {
      return failed
    },
    get paddock() {
      return gate.paddock
    },
    // Whether the player has heard all that the rivals will tell them at the start, and the rows of it:
    // playerTips of ./paddock.js, readable until the field is closed, or null without a paddock (#455).
    get told() {
      return gate.told
    },
    tips: () => gate.tips(),
    // The ids of those who tell the player nothing because they bear them a grudge (#457).
    get silent() {
      return gate.silent
    },
    // Whether the riders have no more to tell each other and are still at the start, and the rows behind the
    // results' card of who knew (#456): knowledge() of ./paddock.js, or null.
    get settled() {
      return gate.settled
    },
    knowledge: () => gate.knowledge(),
    // Once a frame while the line-up card holds the countdown: the riders exchange their tips and do
    // nothing else, so the player can read theirs on the card.
    gather() {
      if (!stopped && !gate.done) gate.frame()
    },
    // Once a frame. A frame is skipped when Relate has spent the
    // budget since the last one: the last turn, the world and anything else on the engine.
    // On the way home a rider whose turn has come may still be writing down its last. That it would be
    // passed over must not depend on how fast the engine is: the frame then starts no turn and returns
    // the promise to wait for before it is called again.
    frame({ paused = false, replay = false } = {}) {
      const now = clock.frame()
      const spent = now - mark
      mark = now
      callMark = clock.work()
      running = !stopped && !paused && !replay
      if (!running) return
      if (!gate.done && gate.frame()) return
      draw++
      crashes()
      // A paced turn in flight gets this frame's call; no other turn starts beside it.
      if (pacing && waiting) {
        const go = waiting
        waiting = null
        return go()
      }
      if (!home && pacing && states.some((s) => s.recording && !s.resume)) return
      const counting = heat.riders.find((r) => r.race.phase === 'count')
      let writing = null
      const i = plan.pick({
        clock: heat.clock,
        spent: home ? 0 : spent,
        busy: (k) => !home && pacing && !states[k].resume && engine.hasPending?.(),
        count: counting ? counting.race.count : null,
        due(k) {
          const { resume, rider, pending, recording } = states[k]
          if (resume) return true
          if (writing || rider.race.phase !== 'ski' || pending) return false
          if (recording && home) writing = recording
          return !recording
        },
      })
      if (i === null) return writing
      const state = states[i]
      if (state.resume) state.resume()
      else start(state)
    },
    // Whether a turn is in flight.
    get busy() {
      return states.some((s) => s.recording)
    },
    // Countdown work has one frame to finish. In a race a turn may take
    // until its intent would apply on heat tick `tick`.
    dueNext: (tick) => !!gate.pending || states.some((s) => s.pending && s.pending.due <= tick),
    // Resolves once every turn in flight has resolved: headless runs await it between frames.
    settle: () => gate.pending ?? Promise.all(states.map((s) => s.recording)),
    // Asked by the policy each tick: whether the rider's pending turn takes effect on it.
    due(rider, h) {
      const state = byId.get(rider.id)
      if (stopped && state && !state.dropped) {
        state.dropped = true
        state.pending = null
        hold.take(rider, null, h)
        return false
      }
      const p = state?.pending
      if (!p) return false
      if (!p.done || h.ticks < p.due) {
        if (h.ticks === p.due) stats.late++
        return false
      }
      state.pending = null
      if (h.ticks === p.due && p.result !== undefined) stats.onTime++
      if (p.result === undefined) {
        stats.missed++
        // A missed read cannot leave an unbounded steering request
        // active. Keep the existing expiry of any timed tactic.
        if (hold.hasRoute(rider)) hold.take(rider, null, h)
        return false
      }
      hold.take(rider, dueIntent(p, h), h)
      return p.result !== null
    },
    inputs: hold.inputs,
    lane: (rider, h) => hold.lane(rider, h),
    // Asked on every tick in every phase, after all the events of the last one.
    holds(rider) {
      const state = byId.get(rider.id)
      if (state) notePlace(state)
      return hold.holds(rider)
    },
    // Frees every mind; the riders race on as policy v2. A turn in flight is not awaited, since one
    // that never answers would keep its minds for ever. Stop issuing new work on these handles.
    async close() {
      if (closed) return
      closed = true
      bind(brains, null)
      // A turn waiting for a frame wakes and stops before its next call.
      stopTurns()
      unsubscribe()
      await gate.close()
      // A turn still recording may yet commit, so it counts what it leaves when it ends.
      for (const state of states) if (!state.recording) dropBacklog(state)
      await Promise.allSettled(minds.map((m) => freeMind(engine, m)))
    },
    remember: () => {
      if (!failed && !closed) feelings.finish(minds)
    },
    minds: () => states.map((s) => ({ id: s.rider.id, mind: s.mind })),
  }
  heat.minded = true
  bind(brains, field)
  return field
}
