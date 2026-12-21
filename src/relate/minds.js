// A heat's rider minds (#59): one relate per AI rider on the minded policy (src/rivals/minded.js),
// opened with the heat and freed with it. Once a frame the scheduler may give one rider a turn:
// it reads its private graph once, chooses from that row and current traffic, then records this
// snapshot and any new snow for its next turn (ADR 0053). No Relate call runs on
// the per-tick path: the policy only reads the intent a turn left.
//
// A turn started on heat tick N takes effect on tick N + LAG, whenever within that its calls
// resolved, so a heat repeats whether a decision resolved in its own frame or two frames later.
// A turn that resolves later still takes effect on the first tick after it resolves, which only
// happens in the game when frames are slow or the field is run on after the player finishes; the
// log keeps that tick, so a replay matches. Each intent taking effect is logged on heat.intents with its tick, for the replay tape (#201) and the
// comparison harness (#63). If the engine fails, every rider falls back to policy v2 in the heat.
import { createMind, disprove, readTurn, freeMind, intend, perceive } from './mind.js'
import { courseLattice, stationAt } from './lattice.js'
import { laneAt, sense, missingSnow } from './senses.js'
import { intentFrom, treeCells, recordSurprise } from './think.js'
import { randomFrom } from '../botany.js'
import { replan } from './map.js'
import { approach, shortcuts, whatIf } from './shortcut.js'
import { circuitFeelings } from './feelings.js'
import { learn, rank } from './learn.js'
import { contest, record } from '../rivals/learn.js'
import { FRAME_BUDGET_MS, scheduler } from './scheduler.js'
import { execute, laneOf, live } from '../rivals/intent.js'
import { perceive as perceiveRace } from '../rivals/perceive.js'
import { mindSeed } from './seed.js'
import { learningLoop } from './learning-loop.js'
import { observations, writeEpisodes, recall, sample } from './episodes.js'
import { favouredSide } from './shadow.js'
import { startGate } from './gossip.js'
import { riderTells } from '../rivals/tells.js'
import { recordReason } from './reasons.js'
export { paddockSession } from './gossip.js'
export { forgetLearning } from './learning-loop.js'

// Heat ticks between the start of a turn and the tick its intent takes effect: a fifth of a
// second at the headless 60 Hz, 0.13 s at the game's 90 Hz. Only the first read must finish
// within this window. Recording can span several more frames.
export const LAG = 12

// Stations a rider moves before it looks at the snow again.
export const SENSE_EVERY = 2

// The falls that write a crash belief: losing balance is what ice and wells do to a rider.
// Trees, landings and knockdowns say nothing about the snow.
const crash = (e) => e.kind === 'fall' && e.cause === 'balance'

// The rider can cross the entrance during the 12-tick decision lag or while
// holding a veto. Check the approach again on both live and recorded inputs.
const onApproach = (fork, race) =>
  fork?.type === 'shortcut' && !race.line && fork.enter > race.d && fork.enter - race.d <= 48

// What applies intents to riders by tick, live or replayed, logging each to `log`.
function holders(log, states, enabled = false) {
  const tells = riderTells(enabled)
  const held = new Map()
  return {
    // Rider `rider` holds `it` (an intent or null for the v2 rule) from this tick of heat `h`. A
    // null after a null changes nothing, so the log, and the replay tape, leave it out.
    take(rider, it, h) {
      it = tells.take(rider, it, h)
      const before = held.get(rider.id) ?? null
      if (states) {
        const state = states.get(rider.id)
        const report = record(state, rider, h, it)
        if (report) state.reports.push(report)
      }
      held.set(rider.id, it)
      if (it || before)
        log.push({ tick: h.ticks, t: h.clock, rider: rider.id, ...(it ?? { tactic: null, reason: 'rule' }) })
    },
    inputs(rider, view, h, choice = rider.tactic) {
      const it = held.get(rider.id)
      if (!live(it, h.clock)) return null
      if (it.reason === 'piste' && !onApproach(rider.race.course.glades[rider.race.next], rider.race))
        return null
      if (it.reason === 'payoff' && it.tactic === 'settle' && choice !== 'shove') return null
      const inputs = execute(it, view, h, choice)
      if (inputs && !tells.ready(rider, it, h)) return { name: 'settle', inputs: {} }
      if (inputs && it.reason === 'recall' && it.action === 'jump' && rider.race.approach)
        rider.input.keys.add('Space')
      if (inputs && states && it.reason === 'payoff') states.get(rider.id).trial.applied = true
      return inputs && { name: it.tactic, inputs }
    },
    lane: (rider, h) => laneOf(held.get(rider.id), h.clock),
    // Empties the log in place, so a tape that holds it sees the new entries.
    reset: () => (held.clear(), (log.length = 0)),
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
  }
  heat.minded = true
  bind(brains, field)
  return field
}

// Opens a mind per minded rider, those in `brains`. `lattice` defaults to the course's; `lines` are its baked lines;
// `world` is a function returning the open world relate ({ handle }) or null; `rate` the turns a
// second (rateFor in ./scheduler.js). callMs paces a turn's engine calls over frames: each frame
// lets one call through, and more while the turn's calls that frame have taken under callMs; a
// new turn starts only once the last has resolved. Infinity, the headless default, runs a turn's
// calls at once. Pass the same learning object to consecutive heats to retain
// local memories, optionally with a career slot and timeoutMs for loading.
// Resolves to the field, which every frame wants frame() and
// close() at the end; or to null when no rider is minded or the engine is absent or fails.
export async function openMinds(
  engine,
  heat,
  {
    lines,
    lattice = courseLattice(heat.course),
    world = () => null,
    rate = 5,
    map = true,
    history = true,
    learning,
    tells = false,
    paddockSession,
    event,
    budgetMs,
    callMs = Infinity,
    brains = brainsOf(heat),
  } = {},
) {
  const riders = heat.riders.filter((r) => brains.has(r.id))
  if (!engine || !riders.length) return null
  const feelings = circuitFeelings(event)
  // A Quick Run can interrupt a circuit. Keep its forget hook until the
  // circuit resumes or is replaced, including while the career opens.
  if (learning && event) learning.circuit = feelings
  const loop = learning ? await learningLoop(engine, learning, riders, heat, lattice) : null
  // One mind at a time, so seeding never stalls a frame for all seven at once.
  const minds = []
  const abandon = () => Promise.allSettled(minds.map((m) => freeMind(engine, m))).then(() => null)
  try {
    for (const rider of riders) {
      const persona = { ...rider.persona, id: rider.id, name: rider.name }
      const social = feelings.seed(
        persona,
        heat.riders.filter((o) => o !== rider),
      )
      const mind = await createMind(engine, persona, {
        lattice,
        map,
        history,
        episodes: loop?.episodes(persona.id),
        lines,
        rivals: social.rivals,
        social,
        seed: mindSeed(heat.seed, rider.id),
      })
      if (!mind) return abandon()
      minds.push(mind)
      if (loop) await loop.restore(mind, persona)
    }
  } catch (error) {
    await abandon()
    throw error
  }
  const gate = startGate(engine, minds, heat, paddockSession)
  const trees = treeCells(lattice)
  const forks = heat.ruleset.branches && map ? shortcuts(lattice) : null
  const cells = new Map(lattice.cells.filter((c) => c.line === -1).map((c) => [c.station + ':' + c.lane, c]))
  const states = riders.map((rider, i) => ({
    rider,
    mind: minds[i],
    random: randomFrom(mindSeed(heat.seed, rider.id)),
    replanAt: 0,
    reports: [],
    since: 0,
    pending: null,
    recording: null,
    looked: { station: -Infinity, lane: -1 },
    intended: null,
    held: null,
    crashed: [],
  }))
  const byId = new Map(states.map((s) => [s.rider.id, s]))
  const hold = holders((heat.intents ??= []), byId, tells)
  const plan = scheduler(states.length, { rate, budgetMs })
  let crashSeq = 0
  let failed = false
  let closed = false
  let draining, saving
  // A failure lets each rider drop its intent on its next tick, logged, so a replay drops it too.
  let waiting = null
  const unsubscribe = engine.onFailure(() => {
    failed = true
    waiting?.()
    waiting = null
  })
  const stats = {
    elapsed: engine.elapsed,
    worker: !!engine.pageTime,
    get failed() {
      return failed
    },
    get skipped() {
      return plan.skipped
    },
    calls: {},
    turns: 0,
    missed: 0,
    late: 0,
    errors: 0,
    crashes: 0,
    turnMs: [],
    // Gate steps can span draws. The monitor records page time per draw separately.
    gateMs: gate.frameMs,
    countdownMs: [],
  }
  // Relate's running total at the last frame: what was spent since, the last turn included, counts
  // against this frame's budget.
  let mark = engine.elapsed()
  // Pacing: the engine time at the start of this frame's calls, and the turn waiting for a frame.
  const pacing = Number.isFinite(callMs)
  let callMark = mark
  // A call may run now, or returns a promise of the next frame. Null when it may run.
  function pace() {
    if (!pacing || draining || engine.elapsed() - callMark < callMs) return null
    return new Promise((resolve) => (waiting = resolve))
  }
  // The engine as a turn reaches it: each call waits for its frame.
  const paced = Object.create(engine, {
    call: {
      value: async (handle, statement, params) => {
        // An in-flight worker reply may arrive after the last frame.
        if (closed || failed) return null
        const wait = pace()
        if (wait) await wait
        if (closed || failed) return null
        return engine.call(handle, statement, params, (stats.calls[statement.name] ??= []))
      },
    },
    // Keep the speculative writes inside their transaction, even if the
    // calls span several frames. Closing wakes a waiter to roll back.
    transaction: {
      value: async (handle, fn, options) => {
        if (closed || failed) return null
        if (pacing && engine.elapsed() - callMark >= (budgetMs ?? FRAME_BUDGET_MS)) return null
        const wait = pace()
        if (wait) await wait
        if (closed || failed) return null
        return engine.transaction(
          handle,
          (tx) =>
            fn({
              async call(statement, params) {
                if (closed || failed) return null
                const wait = pace()
                if (wait) await wait
                return closed || failed
                  ? null
                  : tx.call(statement, params, (stats.calls[statement.name] ??= []))
              },
            }),
          options,
        )
      },
    },
  })

  // A decision can be due before the paced writes finish. Keep the snapshot, its intent
  // (null for v2, undefined on failure) and the promise for all the work separate.
  async function turn(state, pending) {
    const { rider, mind } = state
    const race = rider.race
    const seen = perceiveRace(rider, heat, { since: state.since })
    const current = loop && sample(rider, heat, seen.situation.place, state.sample)
    const episodes = loop && observations(rider.id, heat, state.since, state.sample ?? current)
    const entry = loop && heat.ruleset.branches && !race.line && !race.air && race.course.glades?.[race.next]
    // Take the preferred side early, before the ordinary follower commits.
    const defend =
      entry && entry.enter - race.d > 48 && entry.enter - race.d <= 78 && favouredSide(mind, entry)
    // Frames can append crashes while the worker reads. Leave those for the
    // next snapshot, when the corresponding Seen events are available too.
    const crashCount = state.crashed.length
    const opportunity = contest(rider, heat, seen)
    // Snapshot before any await. An intent can end while this turn records.
    // Leave its report queued until its write succeeds, even after a timeout.
    const outcome = state.reports[0]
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
    const snap = { d: race.d, lateral: race.lateral, line: race.line }
    const persona = rider.persona
    const fork = forks?.get(race.next)
    // Last turn's sightings are now in the graph. This turn sees current traffic and reads
    // the private map before any writes. Its own observations inform the next turn.
    const decision = await readTurn(paced, mind, at.station, seen.near)
    if (!decision) return
    // As with snow, a route or ranking prepared on the last turn can only
    // apply if it still describes the current piste or contest.
    if (!snap.line) decision.route = state.route
    // Veto an unsafe fork just during the follower's approach. Leave
    // a favourable comparison (and a skipped one) to the v2 draw.
    decision.piste = fork && state.avoid === fork.i && onApproach(fork, snap)
    if (opportunity && priorRank?.target === opportunity.target && priorRank.context === opportunity.context)
      decision.learn = priorRank
    if (defend) {
      decision.defend = defend
      decision.section = entry.side < 0 ? 'forkLeft' : 'forkRight'
    }
    if (current?.feature && state.consulted === current.key && state.recall && !snap.line)
      decision.recall = { ...state.recall, feature: current.feature, jumpX: current.jumpX }
    if (decision.piste) decision.entry = state.entry
    const it = intentFrom(decision, persona, at, trees, mind)
    pending.at = at
    // A jump may require several one-lane adjustments to reach the ramp.
    if (it?.reason === 'recall' && it.action !== 'jump') state.recall = null
    state.held = it?.lane != null ? laneAt(it.lane) : null
    pending.result = it
    pending.done = true
    state.since = seen.next
    if (loop) {
      state.sample = current
      if (episodes.length) await writeEpisodes(paced, mind, episodes)
    }
    const crashes = state.crashed.splice(0, crashCount)
    // The snow ahead changes little within a station or two, so a rider looks again only once it
    // has moved SENSE_EVERY stations or changed lane.
    const look = Math.abs(at.station - state.looked.station) >= SENSE_EVERY || at.lane !== state.looked.lane
    if (look) state.looked = { station: at.station, lane: at.lane }
    const saw = look ? await sense(paced, world(), snap, persona) : []
    if ((await perceive(paced, mind, seen, saw, at.clock, crashes)) === null) return undefined
    for (const hit of crashes) await recordSurprise(paced, mind, heat, rider, hit)
    if (!snap.line) {
      for (const { kind } of await missingSnow(paced, world(), at, decision.beliefs)) {
        const cell = cells.get(at.station + ':' + at.lane)
        if (!cell || crashes.some((c) => c.spot === cell.key && c.kind === kind)) continue
        const missing = await disprove(paced, mind, {
          kind,
          spot: cell.key,
          station: at.station,
          lane: at.lane,
          t: at.clock,
        })
        if (missing === null) return undefined
        if (missing) gate.disproved(mind.id, kind, cell.key)
      }
    }
    if (mind.map && !snap.line && at.clock >= state.replanAt) {
      state.route = await replan(paced, mind, at.station, undefined, at.lane)
      state.replanAt = at.clock + 1
    }
    if (outcome && (await learn(paced, mind, outcome))) state.reports.shift()
    state.rank = opportunity ? await rank(paced, mind, opportunity) : null
    // Consult once per feature in the paced part of the turn. As with the
    // payoff rank, the next decision checks that the feature still matches.
    if (current?.feature && !snap.line && state.consulted !== current.key) {
      state.recall = await recall(paced, mind, current.v)
      state.consulted = current.key
    }
    const attempt = fork && approach(fork, state, snap, at, seen.near)
    if (attempt) {
      state.checked = fork.i
      const result = await whatIf(paced, mind, attempt, persona.risk)
      if (result && !result.take) {
        state.avoid = fork.i
        state.entry = attempt.entry
      }
    }
    // INTENDS is rewritten only when the intent changes, not each time its expiry moves on.
    const sig = it && [it.tactic, it.target, it.lane, it.reason, it.action].join('|')
    if (it && sig !== state.intended) {
      await intend(paced, mind, it, at.clock)
      state.intended = sig
    }
  }

  function start(state) {
    const before = engine.elapsed()
    const pending = { due: heat.ticks + LAG, done: false, result: undefined }
    state.recording = turn(state, pending)
      .catch((error) => {
        stats.errors++
        if (stats.errors === 1 && !closed) console.warn('A rider mind missed a turn', error)
      })
      .finally(() => {
        pending.done = true
        state.recording = null
        stats.turnMs.push(engine.elapsed() - before)
      })
    state.pending = pending
    stats.turns++
  }

  // A crash where the rider believed in no hazard of the kind its cell holds (#59).
  function crashes() {
    for (; crashSeq < heat.events.length; crashSeq++) {
      const e = heat.events[crashSeq]
      const state = crash(e) && e.line === -1 && byId.get(e.rider)
      if (!state) continue
      const station = stationAt(e.d, lattice.meta.stations)
      const cell = cells.get(station + ':' + laneAt(e.ax))
      const kind = cell?.ice > 0.3 ? 'ice' : cell?.well > 0.2 ? 'well' : null
      if (!kind) continue
      stats.crashes++
      // Written at the start of the rider's next turn, in its own chain of calls, so a crash
      // reaches the mind at the same point whenever the turns resolve.
      state.crashed.push({ kind, spot: cell.key, station, lane: cell.lane, t: e.t, event: e.seq })
    }
  }

  // No more frames can resume a paced call after the finish. The public
  // verdict and the career save must both see the last completed turn.
  function drain() {
    if (!draining) {
      loop?.shadow?.frame()
      draining = field.settle()
      waiting?.()
      waiting = null
    }
    return draining
  }

  const field = {
    stats,
    get failed() {
      return failed
    },
    finishPaddock: () => gate.finish(drain()),
    tipStories: (since, spent) => gate.stories(since, spent),
    get paddock() {
      return gate.paddock
    },
    // Once a frame, before the frame's heat updates. A frame is skipped when Relate has spent the
    // budget since the last one: the last turn, the world and anything else on the engine.
    frame({ paused = false, replay = false } = {}) {
      const now = engine.elapsed()
      const spent = now - mark
      mark = callMark = now
      if (failed || closed || draining || paused || replay) return
      loop?.shadow?.frame()
      if (!gate.done && gate.frame()) return
      crashes()
      // A paced turn in flight gets this frame's call; no other turn starts beside it.
      if (pacing && waiting) {
        const go = waiting
        waiting = null
        return go()
      }
      if (pacing && field.busy) return
      const counting = heat.riders.find((r) => r.race.phase === 'count')
      const i = plan.pick({
        clock: heat.clock,
        spent,
        count: counting ? counting.race.count : null,
        due: (k) => states[k].rider.race.phase === 'ski' && !states[k].pending && !states[k].recording,
      })
      if (i !== null) start(states[i])
    },
    // Whether a turn is in flight.
    get busy() {
      return states.some((s) => s.recording)
    },
    // Countdown work has one frame to finish. In a race a turn may take
    // until its intent would apply on heat tick `tick`.
    dueNext: (tick) => !!gate.pending || states.some((s) => s.pending && s.pending.due <= tick),
    // Resolves once every turn in flight has resolved: headless runs await it between frames.
    settle() {
      const turns = gate.pending ?? Promise.all(states.map((s) => s.recording))
      return loop?.shadow ? Promise.all([turns, loop.shadow.settle()]) : turns
    },
    rememberLearning(published) {
      if (saving) return saving
      if (!loop || !heat.done || failed || closed) return Promise.resolve(new Map())
      // Give the public verdict priority on the shared worker. The caller
      // handles publication errors separately from saving a rider's memory.
      saving = Promise.all([drain(), published]).then(() => (failed ? new Map() : loop.save(states)))
      return saving
    },
    // Asked by the policy each tick: whether the rider's pending turn takes effect on it.
    due(rider, h) {
      const state = byId.get(rider.id)
      if (failed && state && !state.dropped) {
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
      if (p.result === undefined) {
        stats.missed++
        return false
      }
      hold.take(rider, p.result, h)
      // A late response stays on the replay log for identical input timing.
      // It cannot explain a move if it expired before adoption.
      recordReason(h, rider, live(p.result, h.clock) ? p.result : null, p.at)
      return p.result !== null
    },
    inputs: hold.inputs,
    lane: (rider, h) => hold.lane(rider, h),
    // Let a finished field drain before freeing its minds. An abandoned
    // race stops issuing work immediately, even if a turn never answers.
    async close() {
      if (closed) return
      bind(brains, null)
      if (draining) {
        await Promise.allSettled([saving ?? draining])
        if (closed) return
      }
      closed = true
      // A turn waiting for a frame wakes and stops before its next call.
      waiting?.()
      waiting = null
      unsubscribe()
      await gate.close()
      if (loop?.shadow) await loop.shadow.settle()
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
