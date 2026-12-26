// What a rival's grudge against the player could do in a heat, and what stops it (#457). Tooling only.
//   node scripts/relate/payback.mjs [--courses rising-wolf,garden-wall] [--seeds 20] [--seed-start 1]
//     [--rivals 5] [--level average] [--difficulty normal] [--player shover|plain] [--style keen|chance]
//     [--json FILE]
// It races the game's field: the player first, then rivals of the cast on minds of their own, under the heat
// director and rules 3. The player is the scripted one of ./players.mjs. As a shover it goes after one rival
// until it has shoved that rider twice, before the last third of the course, and rides on as it always does.
// For each heat it gives:
//   shover   whom it went after, when each shove landed, and what that rider's own graph then felt
//   turns    for each turn of a rider with a strong grudge against someone near, what stopped a move first
//   moves    the moves a grudge gave, and what came of them on the snow
//   after    how the rival and the player rode to each other after the second shove (encounters)
// Every seed is a tuning seed (./held-out.mjs).
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { makeCourse } from '../../src/geo.js'
import { shove } from '../../src/race.js'
import { clamp } from '../../src/terrain.js'
import { courseLattice, stationAt } from '../../src/relate/lattice.js'
import { cast as castList } from '../../src/rivals/personas.js'
import { difficultyCast, directed, director } from '../../src/rivals/director.js'
import { PLAYER, castEntries, heatRules } from '../../src/rivals/field.js'
import { HOLD } from '../../src/rivals/intent.js'
import { minded } from '../../src/rivals/minded.js'
import { perceive } from '../../src/rivals/perceive.js'
import { TACTICS } from '../../src/rivals/tactics.js'
import { grudges } from '../../src/relate/statements/feelings.js'
import { grid, linesFor } from './heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from './minds-runner.mjs'
import { player } from './players.mjs'

const { THINK, intentFrom, treeSight } = await import('../../src/relate/think.js')
const { laneAt } = await import('../../src/relate/senses.js')
const { LAG } = await import('../../src/relate/minds.js')

const round = (v, n = 100) => (v == null ? null : Math.round(v * n) / n)
const lineKey = (race) => (race.line ? race.line.i : -1)
// The other rider's place from `race` on the same snow: { along, across }, or null.
const placeOf = (race, other) =>
  race.phase === 'ski' && other.phase === 'ski' && lineKey(race) === lineKey(other)
    ? { along: other.d - race.d, across: other.lateral - race.lateral }
    : null

// How a scripted player goes after a rider. near: metres along the course within which it turns to one.
// brake: whether it also slows down to let a rider behind come level, and does not just wait for a chance.
export const STYLES = Object.freeze({
  keen: Object.freeze({ near: 25, brake: true }),
  chance: Object.freeze({ near: 6, brake: false }),
})
// The share of the course before which the shoves must land.
export const UNTIL = 2 / 3

// player(level) that shoves one rival `shoves` times: it turns to the nearest rider on its snow, steers to
// that rider's side, and presses the game's own shove key when it is in reach. From the first shove that
// lands it wants that rider alone. It draws nothing of its own, so without a rider near it rides as
// player(level) does. drive.told is what it did: { target, shoves: [{ t, d, fell }] }.
export function shover(level, { style = 'keen', shoves = 2, until = UNTIL } = {}) {
  const ride = player(level)
  const { near, brake } = STYLES[style]
  const told = { target: null, shoves: [] }
  let read = 0
  function drive(rider, heat, dt) {
    ride(rider, heat, dt)
    for (; read < heat.events.length; read++) {
      const e = heat.events[read]
      if (e.kind !== 'shove' || e.rider !== rider.id) continue
      told.target ??= e.victim
      if (e.victim === told.target) told.shoves.push({ t: e.t, d: e.d, seq: e.seq, fell: e.fell })
    }
    const r = rider.race
    if (told.shoves.length >= shoves || r.d > until * r.course.length) return
    if (r.phase !== 'ski' || r.air || r.down || r.runIn || r.elapsed < shove.start - 1) return
    let best = null
    for (const other of heat.riders) {
      if (other === rider || (told.target && other.id !== told.target)) continue
      const at = placeOf(r, other.race)
      if (!at || other.race.down || Math.abs(at.along) > near) continue
      const far = Math.abs(at.along) + Math.abs(at.across)
      if (!best || far < best.far) best = { ...at, far }
    }
    if (!best) return
    const { along, across } = best
    const side = Math.sign(across) || 1
    const { keys } = rider.input
    // To its shoulder, on the side the player is on.
    rider.input.steer = clamp((across - side * 0.95) / 2.5, -1, 1)
    if (along > 0.5) {
      keys.add('ArrowUp')
      if (r.boost > 0) keys.add('ShiftLeft')
    } else if (along < -0.5) {
      keys.delete('ArrowUp')
      keys.delete('ShiftLeft')
      if (brake && along < -2) keys.add('ArrowDown')
    }
    if (Math.abs(along) < shove.along && Math.abs(across) <= shove.across && r.canShove && r.shoveWait <= 0)
      keys.add(side > 0 ? 'Period' : 'Comma')
  }
  return Object.assign(drive, { told })
}

// The game's field for a Quick Run heat (startHeat in src/rivals/field.js) with `drive` as the player and a
// mind for every rival. cast: a field already picked, as a Circuit's.
export function field(course, { seed, rivals = 5, difficulty = 'normal', drive, cast }) {
  const lines = linesFor(course)
  const brains = new Map()
  const think = (p) => {
    const d = minded(p, lines, undefined, { graded: true })
    brains.set(p.id, d.brain)
    return d
  }
  const pool = cast ?? difficultyCast(difficulty, castList)
  const entries = [
    { id: PLAYER, name: 'You', persona: null, drive },
    ...castEntries(course, rivals, seed, { cast: pool, drive: think }),
  ]
  return { entries: directed(entries, director({ player: PLAYER })), brains, lines }
}

// What feel() in src/relate/think.js does with a grudge, one condition at a time and in its order. `target` is
// the rider the grudge is against. -> the first condition that stops a move, or 'given'. The test in
// tests/payback.test.js holds it to intentFrom.
export const STOPS = Object.freeze([
  'unsteady', // down, or balance at or under TACTICS.shoveBalance
  'other', // the nearest rider is someone else
  'closing', // the gap changes by more than a shove's reach in a second
  'side', // more than a shove's reach across
  'along', // no tactic for a rider there: ahead out of reach, too far behind, or behind and falling back
  'aggression', // in reach, but the rider is too mild to shove
  'mate', // a teammate, so it only holds back
  'traffic', // another rider within THINK.reach
  'snow', // ice or a well it believes in, or a tree in view, beside it
  'given',
])
export function stopOf(target, decision, persona, at, trees = new Set()) {
  if (at.down || at.balance < TACTICS.recover) return 'unsteady'
  if (at.contact === false || at.balance <= TACTICS.shoveBalance) return 'unsteady'
  const near = decision.near.filter((n) => Math.abs(n.along) <= THINK.reach)
  const first = near.reduce((a, b) => (a && Math.abs(a.along) <= Math.abs(b.along) ? a : b), null)
  if (first?.id !== target.id) return 'other'
  const { along, across, closing = 0, mate } = target
  if (Math.abs(closing) * HOLD > shove.along) return 'closing'
  if (Math.abs(across) > shove.across) return 'side'
  const block = along <= -shove.along && -along < TACTICS.blockGap && closing >= 0
  const reach = Math.abs(along) < shove.along && across
  if (!block && !reach) return 'along'
  if (!block && persona.aggression < 0.5) return 'aggression'
  if (mate) return 'mate'
  if (near.length > 1) return 'traffic'
  if (
    decision.beliefs.some((b) => Math.abs(b.lane - at.lane) <= 1 && (b.kind === 'ice' || b.kind === 'well'))
  )
    return 'snow'
  for (let st = at.station; st < at.station + THINK.stations; st++)
    for (let lane = at.lane - 1; lane <= at.lane + 1; lane++) if (trees.has(st + ':' + lane)) return 'snow'
  return 'given'
}

// The engine with an ear on it: each time a rider's turn reads its feelings, onTurn(rider id, decision, at,
// trees) hears what the turn decides from. watch(field, heat, lattice) says whose graph is whose.
export function overheard(engine, onTurn) {
  let whose = new Map()
  let heat = null
  let lattice = null
  let sight = null
  const tapped = {
    ...engine,
    async call(handle, statement, params, samples) {
      const id = statement.name.startsWith('mind.turn') && whose.get(handle)
      if (!id) return engine.call(handle, statement, params, samples)
      const rider = heat.riders.find((r) => r.id === id)
      const { race, persona } = rider
      const at = {
        clock: heat.clock,
        contact: heat.ruleset.contact,
        station: stationAt(race.d, lattice.meta.stations),
        lane: laneAt(race.lateral),
        down: !!race.down,
        fallenFor: race.down?.t,
        lateral: race.lateral,
        balance: race.balance ?? 1,
        held: null,
      }
      const { near } = perceive(rider, heat, { since: heat.events.length })
      const trees = race.line ? new Set() : sight(at, persona)
      const rows = await engine.call(handle, statement, params, samples)
      if (rows?.length) {
        const [{ beliefs, lanes, feelings }] = rows
        const decision = {
          beliefs,
          steps: lanes.map((lane, i) => ({ st: at.station + i, lane })),
          near: near.map((n) => ({ ...n, ...feelings.find((f) => f.id === n.id) })),
        }
        onTurn(rider, decision, at, trees)
      }
      return rows
    },
  }
  return {
    engine: tapped,
    watch(field, h, l) {
      whose = new Map(field.minds().map(({ id, mind }) => [mind.handle, id]))
      ;[heat, lattice, sight] = [h, l, treeSight(l)]
    },
  }
}

// How a rival rides to the player from the moment `since` on: seconds in each of these, and the encounters,
// the stretches in which the rival could block or shove without going out of its way.
//   reach   a shove would land now (both on the snow, the rival past its cooldown and out of a run-in)
//   beside  level with the player, a lane or so away
//   front   the player is up to TACTICS.blockGap behind and within WIDE across
//   line    the same, but already in the player's line and the player not falling back
//   near    within TACTICS.blockGap either way
export const WIDE = 4
const STATES = ['reach', 'beside', 'front', 'line', 'near', 'usable']
export function encounterObserver(rivalId) {
  const seconds = Object.fromEntries(STATES.map((k) => [k, 0]))
  const encounters = []
  // The longest the rival held the player's line, and the shoves it gave and took.
  let holding = 0
  let held = 0
  // The same while a grudge had it block, the seconds a grudge's move was on, and its shoves on the player.
  let blocking = 0
  let blocked = 0
  let moved = 0
  let read = 0
  const shoves = []
  let from = null
  let last = -Infinity
  let open = null
  // Ten times a second: [clock, rival's distance, along, across, rival's speed, player's speed, flags].
  const trace = []
  let ticks = 0
  return {
    start(heat) {
      if (from !== null) return
      from = heat.clock
      read = heat.events.length
    },
    // acting: the intent whose move the rival makes now for a grudge, or null.
    each(heat, dt, acting) {
      if (from === null) return
      const rider = heat.riders.find((r) => r.id === rivalId)
      const rival = rider.race
      const you = heat.riders.find((r) => r.id === PLAYER).race
      const at = placeOf(rival, you)
      const on = {}
      if (ticks++ % 6 === 0)
        trace.push([
          round(heat.clock),
          round(rival.d, 10),
          round(you.d - rival.d, 10),
          round(you.lateral - rival.lateral),
          round(rival.speed, 10),
          round(you.speed, 10),
          (at ? 1 : 0) +
            (rival.down ? 2 : 0) +
            (you.down ? 4 : 0) +
            (rival.runIn ? 8 : 0) +
            (rival.canShove ? 16 : 0) +
            (rival.air || you.air ? 32 : 0),
          acting ? acting.tactic + '!' : (rider.tactic ?? ''),
        ])
      if (at && !rival.down && !you.down && !rival.air && !you.air) {
        const { along, across } = at
        const wide = Math.abs(across)
        on.beside = Math.abs(along) < shove.along && wide <= WIDE
        on.reach =
          Math.abs(along) < shove.along &&
          wide <= shove.across &&
          rival.canShove &&
          rival.shoveWait <= 0 &&
          !you.runIn
        const front = along <= 0 && -along < TACTICS.blockGap
        on.front = front && wide <= WIDE && !rival.runIn
        on.line = front && wide <= shove.across && you.speed >= rival.speed && !rival.runIn
        on.near = Math.abs(along) < TACTICS.blockGap
        on.usable = on.front || (on.beside && !rival.runIn)
      }
      for (const k of STATES) if (on[k]) seconds[k] += dt
      const line = on.front && Math.abs(at.across) <= shove.across
      holding = line ? holding + dt : 0
      held = Math.max(held, holding)
      blocking = line && acting?.tactic === 'block' && acting.target === PLAYER ? blocking + dt : 0
      blocked = Math.max(blocked, blocking)
      if (acting?.target === PLAYER) moved += dt
      for (; read < heat.events.length; read++) {
        const e = heat.events[read]
        if (e.kind !== 'shove' || e.rider !== rivalId || e.victim !== PLAYER) continue
        shoves.push({ t: round(e.t), grudge: acting?.tactic === 'shove' && acting.target === PLAYER })
      }
      if (on.usable) {
        // Half a second apart they are one encounter.
        if (!open || heat.clock - last > 0.5) encounters.push((open = { t: heat.clock, d: rival.d, s: 0 }))
        open.s += dt
        last = heat.clock
      }
    },
    result: () => ({
      seconds: Object.fromEntries(STATES.map((k) => [k, round(seconds[k])])),
      longest: round(Math.max(0, ...encounters.map((e) => e.s))),
      encounters: encounters.map((e) => ({ t: round(e.t), d: round(e.d, 1), s: round(e.s) })),
      held: round(held),
      blocked: round(blocked),
      moved: round(moved),
      shoves,
      trace,
    }),
  }
}
// Races one heat and returns what this file's head lists. setup: a field and heat options already made, as
// a Circuit's; without it a Quick Run Race.
export async function raceOne(course, options, { engine, world, lattice }) {
  const { seed, level = 'average', style = 'keen', shoves = 2, rivals, difficulty, cast, event } = options
  const drive = shoves ? shover(level, { style, shoves }) : player(level)
  const { entries, brains, lines } = field(course, { seed, rivals, difficulty, drive, cast })
  const turns = []
  const felt = []
  const ear = overheard(engine, (rider, decision, at, trees) => {
    const near = decision.near.filter((n) => Math.abs(n.along) <= THINK.reach)
    for (const n of decision.near)
      if (n.id === PLAYER && n.grudge > 0 && felt.findLast((f) => f.rider === rider.id)?.grudge !== n.grudge)
        felt.push({ rider: rider.id, t: round(at.clock), grudge: round(n.grudge) })
    const strong = near.filter((n) => n.grudge >= THINK.grudge)
    const it = intentFrom(decision, rider.persona, at, trees, { hazards: false })
    turns.push({
      rider: rider.id,
      t: at.clock,
      grudges: near.some((n) => n.grudge > 0),
      strong: strong.map((n) => ({
        against: n.id === PLAYER ? 'player' : 'rival',
        id: n.id,
        stop: stopOf(n, decision, rider.persona, at, trees),
        along: n.along,
        across: n.across,
        closing: n.closing,
      })),
      it: it && { tactic: it.tactic, target: it.target, reason: it.reason },
    })
  })
  const executed = new Set()
  const acting = new Map()
  const refused = new Map()
  for (const brain of brains.values()) {
    const { due, inputs } = brain
    let entry
    brain.due = function (rider, heat) {
      const changed = due.call(this, rider, heat)
      if (changed) entry = heat.intents.at(-1)
      return changed
    }
    brain.inputs = function (rider, view, heat, choice) {
      const own = inputs.call(this, rider, view, heat, choice)
      const grudge = own && entry?.reason === 'grudge' && own.name === entry.tactic
      if (grudge) executed.add(entry)
      // The rule's tactic that came before the grudge's.
      else if (entry?.reason === 'grudge' && heat.clock < entry.expiry && !refused.has(entry))
        refused.set(entry, choice ?? rider.tactic ?? null)
      // What the rider now does: the grudge's move, or the rule's own.
      if (own || choice) acting.set(rider.id, grudge ? entry : null)
      return own
    }
  }
  // Where each grudge came from: the seed (an authored rivalry, or an earlier heat of the event), a shove on
  // the rider itself or one on a crewmate that it saw.
  const sources = []
  let watch = null
  const start =
    options.start && (typeof options.start === 'function' ? options.start(entries) : options.start)
  const { heat, field: minds } = await runMindHeat(course, entries, {
    seed,
    rules: '3',
    ...heatRules,
    ...(options.heat ?? {}),
    ...(start && { start }),
    engine: ear.engine,
    world,
    lattice,
    lines,
    event,
    brains,
    onOpen: (f, h) => ear.watch(f, h, lattice),
    async onDone(f, h) {
      const last = h.riders.map((r) => r.id)
      for (const { id, mind } of f.minds())
        for (const against of last)
          if (against !== id) {
            const seeded = mind.social.rivals.find((r) => r.id === against).grudge
            if (seeded) sources.push({ rider: id, against, why: 'seeded', by: seeded })
          }
      for (const { mind } of f.minds())
        for (const e of await engine.call(mind.handle, grudges, { threshold: 0.01 }))
          if (e.heat === mind.social.heat)
            sources.push({
              rider: e.rider,
              against: e.target,
              why: e.victim === e.rider ? 'shoved' : 'mate',
              t: e.at,
            })
      if (event) f.remember()
    },
    each(h) {
      if (!drive.told || drive.told.shoves.length < shoves) return
      const { target } = drive.told
      // From the first tick on which that rider's mind could act on both shoves.
      const knew = felt.find((f) => f.rider === target && f.grudge >= THINK.grudge)
      if (!knew || h.clock < knew.t + LAG / 60) return
      watch ??= encounterObserver(target)
      watch.start(h)
      watch.each(h, 1 / 60, acting.get(target))
    },
  })
  if (minds.stats.failed) throw new Error('Relate stopped, so the riders raced without their minds')
  const table = heat.standings()
  const told = drive.told
  const second = told?.shoves[1]
  const given = heat.intents.filter((it) => it.reason === 'grudge' && it.tactic !== 'settle')
  return {
    course: course.id,
    seed,
    length: round(course.length, 1),
    ranges: course.ranges.map((d) => round(d, 1)),
    rivals: heat.riders.filter((r) => r.persona).map((r) => r.id),
    finish: Object.fromEntries(heat.riders.map((r) => [r.id, round(r.finishedAt, 1000)])),
    place: Object.fromEntries(table.map((r, i) => [r.id, i + 1])),
    falls: heat.events.filter((e) => e.kind === 'fall').length,
    overtakes: heat.events.filter((e) => e.kind === 'overtake').length,
    shoves: heat.events
      .filter((e) => e.kind === 'shove')
      .map((e) => ({ by: e.rider, on: e.victim, t: round(e.t), d: round(e.d, 1), fell: e.fell })),
    shover: told && {
      target: told.target,
      shoves: told.shoves.map((s) => ({ t: round(s.t), d: round(s.d, 1), fell: s.fell })),
      grudge: felt.findLast((f) => f.rider === told.target)?.grudge ?? 0,
      strongAt: felt.find((f) => f.rider === told.target && f.grudge >= THINK.grudge)?.t ?? null,
    },
    felt,
    sources,
    rows: table.map((r, i) => ({ id: r.id, place: i + 1, time: r.finishedAt, player: r.id === PLAYER })),
    turns: {
      all: turns.length,
      grudges: turns.filter((t) => t.grudges).length,
      strong: turns.filter((t) => t.strong.length).length,
      stops: turns.flatMap((t) => t.strong.map((s) => ({ rider: t.rider, t: round(t.t), ...s }))),
      disagree: turns.filter(
        (t) =>
          (t.it?.reason === 'grudge' ? t.it.target : null) !==
          (t.strong.find((s) => s.stop === 'given')?.id ?? null),
      ).length,
    },
    moves: given.map((it) => ({
      rider: it.rider,
      target: it.target,
      tactic: it.tactic,
      t: round(it.t),
      executed: executed.has(it),
      refused: refused.get(it) ?? null,
      shoved: heat.events.some(
        (e) =>
          e.kind === 'shove' &&
          e.rider === it.rider &&
          e.victim === it.target &&
          e.t >= it.t &&
          e.t <= it.expiry,
      ),
    })),
    after: (second && watch?.result()) ?? null,
    shovedBack:
      !!second &&
      heat.events.some(
        (e) => e.kind === 'shove' && e.rider === told.target && e.victim === PLAYER && e.t > second.t,
      ),
    left: second && round(heat.riders.find((r) => r.id === told.target).finishedAt - second.t),
  }
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== '--'),
    options: {
      courses: { type: 'string', default: 'lake-mcdonald,rising-wolf,garden-wall,numa-woods' },
      seeds: { type: 'string', default: '20' },
      'seed-start': { type: 'string', default: '1' },
      rivals: { type: 'string', default: '5' },
      level: { type: 'string', default: 'average' },
      difficulty: { type: 'string', default: 'normal' },
      player: { type: 'string', default: 'shover' },
      style: { type: 'string', default: 'keen' },
      json: { type: 'string' },
    },
  })
  const engine = await mindEngine()
  const heats = []
  for (const id of values.courses.split(',')) {
    const course = makeCourse(grid, id)
    const lattice = courseLattice(course)
    const world = await courseWorld(engine, course)
    for (let k = 0; k < Number(values.seeds); k++) {
      const seed = Number(values['seed-start']) + k
      const { level, style, difficulty } = values
      const shoves = values.player === 'shover' ? 2 : 0
      const options = { seed, level, style, difficulty, shoves, rivals: Number(values.rivals) }
      heats.push(await raceOne(course, options, { engine, world, lattice }))
    }
    world?.free?.()
  }
  if (values.json) writeFileSync(values.json, JSON.stringify(heats))
  console.log(JSON.stringify(summary(heats), null, 2))
}

// The heats' figures pooled.
export function summary(heats) {
  const stops = heats.flatMap((h) => h.turns.stops)
  const by = (against) =>
    Object.fromEntries(
      STOPS.map((k) => [k, stops.filter((s) => s.against === against && s.stop === k).length]),
    )
  const count = (test) => heats.filter(test).length
  const twice = heats.filter((h) => h.shover?.shoves.length >= 2)
  const known = twice.filter((h) => h.after)
  const quantiles = (xs) => {
    const s = xs.toSorted((a, b) => a - b)
    return s.length ? [0.1, 0.25, 0.5, 0.75, 0.9].map((q) => s[Math.round(q * (s.length - 1))]) : null
  }
  return {
    heats: heats.length,
    turns: heats.reduce((n, h) => n + h.turns.all, 0),
    turnsWithAnyGrudge: heats.reduce((n, h) => n + h.turns.grudges, 0),
    turnsWithStrongGrudge: heats.reduce((n, h) => n + h.turns.strong, 0),
    disagree: heats.reduce((n, h) => n + h.turns.disagree, 0),
    stops: { player: by('player'), rival: by('rival') },
    moves: heats.flatMap((h) => h.moves).length,
    executed: heats.flatMap((h) => h.moves).filter((m) => m.executed).length,
    shovedOnce: count((h) => h.shover?.shoves.length >= 1),
    shovedTwice: twice.length,
    grudgeStrong: twice.filter((h) => h.shover.strongAt !== null).length,
    shovedBack: twice.filter((h) => h.shovedBack).length,
    heldASecond: twice.filter((h) => h.after?.held >= 1).length,
    after: Object.fromEntries(
      ['usable', 'reach', 'beside', 'front', 'line', 'near'].map((k) => [
        k,
        quantiles(known.map((h) => h.after.seconds[k])),
      ]),
    ),
    longest: quantiles(known.map((h) => h.after.longest)),
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
