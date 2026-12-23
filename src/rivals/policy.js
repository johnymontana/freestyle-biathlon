import { stompWindow, moves } from '../freestyle.js'
import { allMoves, decayFor } from '../economy.js'
import { SWAY, strain } from '../exertion.js'
import { clamp } from '../terrain.js'
import { shoveKeys } from '../race.js'
import { follower, lookahead, takesFork } from './follow.js'
import {
  MISTIMED,
  RANGE_TACTICS,
  approachOf,
  choose,
  chooses,
  leaves,
  mistimes,
  rangeTactics,
  tactics,
  viewOf,
  waits,
} from './tactics.js'
import { exp, hypot, square } from '../portable-math.js'
import { LOAD, rangeRandom, sideAt } from '../marksmanship.js'
import { gradeOf } from '../range-grades.js'
import {
  MARKSMAN,
  firstShot,
  nervesOf,
  nextShot,
  pressureOf,
  readOf,
  rivalShot,
  shootingTraits,
  sigmaOf,
  windShift,
} from './marksman.js'

const [spin, flip, cork] = [moves.spin.key, moves.flip.key, moves.cork.key]

// The frozen reference policy: golden heats depend on it, so change it only by adding a new policy.
// A persona is { skill, risk, aggression, accuracy, flair }, each from 0 to 1.
// The policy draws only from rider.random, so a heat stays repeatable.
export function baseline(persona) {
  const p = persona
  return function drive(rider) {
    const r = rider.race
    const k = rider.input.keys
    const rnd = rider.random
    k.clear()
    rider.input.steer = 0
    if (r.phase === 'range') {
      rider.nextShot ??= 0
      if (r.cooldown <= 0 && r.elapsed >= rider.nextShot) {
        rider.nextShot = r.elapsed + 0.3 + (1 - p.accuracy) * 0.5
        const spread = 0.08 + (1 - p.accuracy) * 0.5
        const dx = (rnd() + rnd() - 1) * spread
        const dy = (rnd() + rnd() - 1) * spread
        if (hypot(dx, dy) > 0.45) r.shoot(-1)
        else r.shoot(r.targets.indexOf(false), dx, dy)
      }
      return
    }
    if (r.phase !== 'ski') return
    let target = 0
    const glade = r.course.glades[r.next]
    if (glade && !r.line && p.risk > 0.55 && glade.enter > r.d && glade.enter - r.d < 90)
      target = glade.side * 7
    else
      for (const it of r.items) {
        if (it.done || it.d <= r.d || it.d - r.d > 110) continue
        if ((it.line ?? null) !== r.line) continue
        if (it.kind === 'gate' || it.kind === 'gem' || it.kind === 'jump') {
          target = it.x + (1 - p.skill) * (rnd() - 0.5) * 3
          break
        }
      }
    if (r.grade < 0.25 || p.aggression > 0.6) k.add('ArrowUp')
    if (r.boost > 40 && p.aggression > 0.5 && !r.air) k.add('ShiftLeft')
    if (r.approach) k.add('Space')
    if (r.air) {
      const a = r.air
      const left = a.duration - a.t
      if (!a.rot.length || a.t >= a.rot.at(-1).end) {
        if (left > 1.2 && p.flair > 0.5) k.add(cork)
        else if (left > 0.9 && p.flair > 0.25) k.add(flip)
        else if (left > 0.75) k.add(spin)
      }
      // Press for the landing inside a window that widens with skill, up to stompWindow.
      if (a.rot.length && !a.attempt && left <= stompWindow * (0.3 + 0.7 * p.skill) && rnd() < 0.2 + p.skill)
        r.jump()
    }
    rider.input.steer = clamp((target - r.x) / 2.5, -1, 1)
  }
}

// A gaussian-like draw with unit standard deviation from three uniform draws.
export const normal = (rnd) => (rnd() + rnd() + rnd() - 1.5) * 2
// Shot scatter: a normal draw times the spread times this. Past 0.45 a shot misses, so a
// cautious marksman hits about one target in two and the best almost every time.
const SCATTER = 1.6
// Time constant of a rider's lateral error, in seconds.
const DRIFT = 1.5
// Gates and jumps come into view this far past the rider's lookahead, in metres.
const SIGHT = 18
// How far either side of its line a rider settles for a leg, in metres at most.
const LANE_SPREAD = 1.6

// One shot at the range for a rider of this accuracy: every 0.3 + (1 - accuracy) * 0.5 s,
// with spread 0.08 + (1 - accuracy) * 0.5. A miss spends a round, as for a player.
export function rangeShot(rider, accuracy) {
  const race = rider.race
  // Under rules 4 a rider who skied in hard shoots wider (#161).
  const effort = race.ruleset.exertion ? 1 + SWAY.rival * strain(race.exertion) : 1
  const rnd = rider.random
  rider.nextShot ??= 0
  if (race.cooldown > 0 || race.elapsed < rider.nextShot) return
  rider.nextShot = race.elapsed + 0.3 + (1 - accuracy) * 0.5
  const spread = (0.08 + (1 - accuracy) * 0.5) * SCATTER * effort
  const dx = normal(rnd) * spread
  const dy = normal(rnd) * spread
  if (hypot(dx, dy) > 0.45) race.shoot(-1)
  else race.shoot(race.targets.indexOf(false), dx, dy)
}

// The seed a v3 rider's shots draw from, mixed into its range seed: a stream of its own, so a shot
// moves neither the rider's hold nor its other choices.
const SHOTS = 0x2545f491

// Whether the wind at the rider's range is swirling now: easing through calm as its side flips.
function swirling(race) {
  const w = race.winds?.[race.next]
  return !!w && w.wind.swirl > 0 && Math.abs(sideAt(w, race.windClock)) < 1
}

// The rider leading the heat: the furthest along, and of riders level, such as riders at the same
// range, the first to get there.
export function leaderOf(heat) {
  let lead = null
  for (const o of heat.riders)
    if (!lead || o.race.d > lead.race.d || (o.race.d === lead.race.d && o.reachedAt < lead.reachedAt))
      lead = o
  return lead
}

// Whether the rider shoots beside the leader: another rider is at this range with it, and one of
// the two leads the heat.
export function besideLeader(rider, heat) {
  const lead = leaderOf(heat)
  const { next, phase } = rider.race
  if (phase !== 'range') return false
  return heat.riders.some(
    (o) => o !== rider && o.race.phase === 'range' && o.race.next === next && (o === lead || rider === lead),
  )
}

// The seed a v3 rider's range tactics draw from (#324), mixed into its range seed as SHOTS is.
const CHOICES = 0x68e31da4

// Logs a range tactic in the heat's event log (#324): its name, the range it is for and whether
// the rider mistimed it, doing MISTIMED's choice instead.
function logTactic(heat, rider, tactic, mistimed) {
  heat.log(rider, 'tactic', tactic, { tactic, range: rider.race.next, mistimed })
}

// Seconds until the nearest rider behind reaches the rider's place at this range, or Infinity: 0
// for a rider who came to the same range later and is shooting there now, else its time to the
// range at its speed while it skis there.
export function behindAt(rider, heat) {
  const { race } = rider
  const at = race.course.ranges[race.next]
  let soonest = Infinity
  for (const o of heat.riders) {
    const b = o.race
    if (o === rider || b.next !== race.next) continue
    if (b.phase === 'range' && o.reachedAt > rider.reachedAt) return 0
    if (b.phase !== 'ski' || b.d >= at) continue
    soonest = Math.min(soonest, (at - b.d) / Math.max(b.speed, 8))
  }
  return soonest
}

// Rider policy v3's range (#323, ADR 0050): under the graded range a rider moves no sight, and
// each shot draws its error from src/rivals/marksman.js, from the stage, the grade, the rider's
// pulse, the pressure on it and the wind it fails to read, at a cadence its accuracy sets. It loads
// spares by hand, as the player does. Off the graded range it shoots as rangeShot does. The shots
// draw from the rider's range seed, never from rider.random, so its skiing stays as v2's.
// On the mat it may wait out a gust or a racing pulse, and with one target left it may leave
// rather than load a spare (#324), each logged as a range tactic and mistimed now and then.
export function marksman(persona) {
  const traits = shootingTraits(persona)
  // This range: its Race and index, its shots' and choices' sources, the next shot's time, whether
  // a shot missed, the wait chosen ('wait', 'shoot' or null) and held so far, and the last wind.
  let at = null
  return function shoot(rider, heat, dt = 0) {
    const race = rider.race
    if (!race.shooting) return rangeShot(rider, persona.accuracy)
    if (at?.race !== race || at.range !== race.next) {
      // The rider loads its own spares (#316).
      race.rival = false
      at = {
        race,
        range: race.next,
        random: rangeRandom(race.rangeSeed ^ SHOTS, race.next),
        choices: rangeRandom(race.rangeSeed ^ CHOICES, race.next),
        from: race.elapsed,
        due: race.elapsed + firstShot(race.stage, traits.accuracy),
        missed: false,
        wait: null,
        waited: 0,
        wind: Math.abs(race.shooting.wind),
      }
    }
    const { setup, stage } = race
    const wind = Math.abs(race.shooting.wind)
    const falling = wind < at.wind
    at.wind = wind
    if (race.chamber === 'empty') {
      // Leave (#324): one target up, and the rider behind here before a spare could be loaded.
      const loading = LOAD.time + nextShot(setup.bolt, traits.accuracy)
      const standing = race.targets.filter((t) => !t).length
      const leave = leaves({ standing, spares: race.spares, behind: behindAt(rider, heat), loading })
      const mistimed = leave && mistimes(persona, at.choices())
      if (leave) logTactic(heat, rider, 'leave', mistimed)
      if (leave && !mistimed) race.leave()
      else race.load()
      return
    }
    if (!race.canFire || race.elapsed < at.due) return
    // Wait (#324): hold fire while a gust eases or the pulse falls, for as long as patience lasts.
    const hold = waits(
      {
        wind,
        mean: setup.wind.mean,
        gust: setup.wind.gust,
        falling,
        bpm: race.bpm,
        waited: at.waited,
        t: race.elapsed - at.from,
      },
      persona,
    )
    if (hold && at.wait === null) {
      at.wait = 'shoot'
      if (chooses(persona, at.choices())) {
        const mistimed = mistimes(persona, at.choices())
        at.wait = mistimed ? MISTIMED.wait : 'wait'
        logTactic(heat, rider, 'wait', mistimed)
      }
    }
    if (hold && at.wait === 'wait') {
      at.waited += dt
      return
    }
    const pressure = pressureOf({
      beside: besideLeader(rider, heat),
      last: race.next === race.course.ranges.length - 1,
      missed: at.missed,
    })
    const sigma = sigmaOf({
      stage,
      grade: setup.grade,
      skill: traits[stage],
      bpm: race.bpm,
      pressure,
      composure: traits.composure,
    })
    const read = readOf(traits.accuracy, swirling(race))
    const shift = windShift(race.shooting.wind, read)
    const shot = rivalShot(at.random, {
      i: race.targets.indexOf(false),
      sigma,
      shift,
      radius: setup.radius,
    })
    // What made the shot, for the balance report's causes of a miss (#328). Nothing in the race reads it.
    rider.shot = {
      hit: shot.i >= 0,
      range: race.next,
      dx: shot.dx,
      dy: shot.dy,
      shift,
      bpm: race.bpm,
      nerves: nervesOf(pressure, traits.composure),
    }
    const hits = race.hits
    race.shoot(shot.i, shot.dx, shot.dy)
    const missed = race.hits === hits
    at.missed ||= missed
    const hurry = race.elapsed - at.from > MARKSMAN.hurry
    at.due = race.elapsed + nextShot(setup.bolt, traits.accuracy, missed, hurry)
  }
}

// Who may think on this heat step: riders take turns in rider order, one a step, so no two
// riders ever decide on the same update.
export const thinkerAt = (heat) => heat.ticks % heat.riders.length

// The tuned rival policy (#52): follows a baked line (src/lines.js) chosen per leg, thinks two
// to five times a second, and makes mistakes that grow as skill falls. persona carries the
// traits from src/rivals/personas.js; lines is the course's baked file from loadLines.
// The drive it returns keeps one rider's state and resets when it meets a new heat.
// It reads only the rider's own Race, the baked data and the heat clock, and draws only
// from rider.random. With tactical set (policy v2, #152) it also reads where the other riders
// are, and a tactic from ./tactics.js changes its line and inputs at each decision; without it
// the policy draws and decides exactly as before. With mind set (the minded policy, #59 and
// #201) a rider's mind may name the tactic in place of the v2 rule: mind.due(rider, heat) is
// asked every tick and says whether a new intent takes effect on it, mind.inputs(rider, view,
// heat) gives { name, inputs } from the live intent or null, and mind.lane(rider, heat) an offset
// to ride when the tactic sets no aim, or null. Every draw stays as v2 makes it, so a mind that
// never answers leaves the rider racing exactly as policy v2.
export function rival(persona, lines, { tactical = false, mind = null, graded = false } = {}) {
  const p = persona
  const interval = 1 / (2 + 3 * p.skill) // seconds between decisions
  const reaction = 0.15 + (1 - p.skill) * 0.35
  const sigma = (1 - p.skill) * 1.2
  const jumps = lines.jumps ?? []
  // Policy v3 (#323) shoots the graded range with its own model.
  const shoot = graded ? marksman(p) : null
  let heat = null
  let index, leg, steer, takeFork, lastThink, noise, lane, tuck, brake, boost, seen, plan, tactic
  // Policy v3's approach to a range (#324): the range it is for and the tactic, and the source its
  // choice draws from.
  let approach, choices

  function reset(h, rider) {
    heat = h
    index = h.riders.indexOf(rider)
    leg = -1
    steer = null
    takeFork = false
    lastThink = -Infinity
    noise = lane = 0
    tuck = brake = boost = false
    seen = new Map() // item -> race time at which the rider has noticed it
    plan = null // the trick sequence and landing press for the current air
    tactic = null // the inputs of the current tactic (policy v2)
    approach = null
    choices = null
  }

  // The offset across the piste a tactic aims at, or null to follow the line. On a fork the
  // rider keeps to its line: off a shortcut's narrow line it would lose its balance.
  // A rider followed only while it is on the same snow: not once it forks, stops at a range,
  // finishes or goes down.
  function aimOf(race) {
    // A mind's lane steers when the tactic sets no aim (#59).
    const lane = mind && !tactic?.aim ? mind.lane(heat.riders[index], heat) : null
    const aim = tactic?.aim ?? (lane === null ? null : { at: lane })
    if (!aim || race.line) return null
    if ('at' in aim) return aim.at
    const o = heat.riders[aim.follow].race
    return o.phase === 'ski' && !o.down && !o.line ? o.lateral + aim.offset : null
  }

  const noticed = (race, item) => (seen.get(item) ?? Infinity) <= race.elapsed

  function chooseLeg(rider, race) {
    const rnd = rider.random
    const weights = [
      ['safe', square(1 - p.risk)],
      ['fast', p.risk * p.risk + 0.2],
      ['show', p.flair * p.flair],
    ]
    let draw = rnd() * weights.reduce((sum, [, w]) => sum + w, 0)
    const [profile] = weights.find(([, w]) => (draw -= w) <= 0) ?? weights[0]
    const target = lines.lines[profile]
    takeFork = rnd() < clamp((p.risk - 0.55) * 2, 0, 0.8)
    // Each rider settles on its own side of the line for the leg.
    lane = (rnd() * 2 - 1) * LANE_SPREAD
    steer = follower(target, {
      gain: 0.6 + 0.6 * p.skill,
      damping: 0.2 + 0.3 * p.skill,
      gates: (item) => noticed(race, item),
      forks: (g) => globalThis.SCRATCH?.fork?.(rider, g) ?? (tactic?.forks !== false && (takeFork || takesFork(target, g))),
      scratch: globalThis.SCRATCH && {
        avoid: globalThis.SCRATCH.avoid && ((r, want, reach) => globalThis.SCRATCH.avoid(rider, r, want, reach)),
        centre: () => globalThis.SCRATCH.centre?.(rider),
      },
      bias: () => noise,
      side: lane,
      // A skilled rider passes well inside a gate; a novice cuts close to the pole.
      margin: 0.2 + 0.9 * p.skill,
      toward: tactical ? aimOf : undefined,
    })
    leg = race.next
    rider.target = target // SCRATCH: for the fall anatomy
    rider.side = lane
  }

  function think(rider, race) {
    const rnd = rider.random
    // Ornstein-Uhlenbeck step over the time since the last decision.
    const keep = exp(-Math.min(race.elapsed - lastThink, 10) / DRIFT)
    noise = noise * keep + sigma * Math.sqrt(1 - keep * keep) * normal(rnd)
    lastThink = race.elapsed
    rider.thoughts = (rider.thoughts ?? 0) + 1
    // Gates and jumps come into view a little past the rider's lookahead and register after
    // its reaction time, so a slow reaction leaves less room to move across to a gate.
    const sight = lookahead(race.speed) + SIGHT
    for (const it of race.items) {
      if (it.d - race.d > sight) break
      if (it.d <= race.d || seen.has(it) || (it.kind !== 'gate' && it.kind !== 'jump')) continue
      seen.set(it, race.elapsed + reaction)
    }
    // Aggression sets how often a rider tucks and boosts, never all or nothing.
    tuck = race.grade < 0.25 || rnd() < 0.45 + 0.55 * p.aggression
    boost = race.boost > 40 && rnd() < p.aggression
    brake = false
    if (p.risk < 0.4 && race.course.snow) {
      const s = race.course.snow.sample(race.d + 18, race.lateral)
      // Before rough snow a cautious rider stands up, and scrubs speed only when fast.
      if (s.moguls > 0.45 || s.well > 0.25) {
        tuck = boost = false
        brake = race.speed > 26 + 8 * p.risk
      }
    }
    if (tactical) decide(rider, race)
  }

  // Policy v2 (#152): a tactic for what the rider sees, which may replace the line and the
  // tuck, boost and brake just chosen. The mistake roll is the one extra draw it makes.
  function decide(rider, race) {
    const view = viewOf(rider, heat)
    const name = choose(view, p, rider.random())
    // Recovery has priority in both the rule and the executor. Resolve
    // the graded approach before a mind credits a move for this draw.
    const near = graded && name !== 'recover' ? approachTo(rider, race, view) : null
    const own = mind?.inputs(rider, view, heat, near ?? name)
    adopt(
      rider,
      near
        ? { name: near, inputs: rangeTactics[near](view) }
        : (own ?? { name, inputs: tactics[name](view) }),
    )
  }

  // How the rider comes into the next graded range (#324), chosen once a range inside the
  // approach and logged, or null.
  function approachTo(rider, race, view) {
    if (race.ruleset.range !== 2 || race.next >= race.course.ranges.length) return null
    const toRange = race.course.ranges[race.next] - race.d
    if (!(toRange > 0 && toRange <= RANGE_TACTICS.approach)) return null
    if (approach?.range === race.next) return approach.name
    choices ??= rangeRandom(race.rangeSeed ^ 0x7f4a7c15, 0)
    // The rider's edge: its accuracy over the mean of the riders near it with a persona.
    let sum = 0
    let n = 0
    for (const o of heat.riders)
      if (o !== rider && o.persona && Math.abs(o.race.d - race.d) <= RANGE_TACTICS.near) {
        sum += o.persona.accuracy
        n++
      }
    const ahead = view.ahead
    const name = approachOf(
      {
        toRange,
        grade: gradeOf(race.course).grade,
        edge: n ? p.accuracy - sum / n : 0,
        passOn: !!ahead && !ahead.down && ahead.gap < RANGE_TACTICS.pass,
      },
      p,
      choices(),
    )
    if (!name) {
      approach = { range: race.next, name: null }
      return null
    }
    const mistimed = mistimes(p, choices())
    approach = { range: race.next, name: mistimed ? MISTIMED[name] : name }
    logTactic(heat, rider, name, mistimed)
    return approach.name
  }

  // Takes up a tactic's inputs in place of the line and the tuck, boost and brake just chosen.
  function adopt(rider, { name, inputs }) {
    tactic = inputs
    rider.tactic = name
    if ('tuck' in tactic) tuck = tactic.tuck
    if ('boost' in tactic) boost = tactic.boost
    if ('brake' in tactic) brake = tactic.brake
    // Sending it commits to the forks for the rest of the leg, as chooseLeg's choice would.
    if (tactic.send) takeFork = true
  }

  // The tricks to throw on this flight and when to press for the landing.
  function planAir(rider, race) {
    const rnd = rider.random
    const a = race.air
    const j = jumps.find((j) => j.line === (race.line ? race.line.i : -1) && Math.abs(race.d - j.d) < 25)
    let moves = []
    if (j && a.ramp) {
      const [bucket] = Object.entries(j.speeds).reduce((b, s) =>
        Math.abs(s[1] - race.speed) < Math.abs(b[1] - race.speed) ? s : b,
      )
      // The best-scoring sequence that leaves the rider a safe margin, with flair choosing
      // how much of it to commit to: a cautious rider often throws nothing.
      // Under repeat decay (#157) a sequence is worth what its moves still pay in this run.
      const worth = (f) =>
        race.ruleset.chain
          ? f.moves.reduce((s, m) => s + allMoves[m].score * decayFor(race.counts.get(m) ?? 0), 0)
          : f.score
      const best = (j.fits[bucket] ?? [])
        .filter((f) => f.margin > (1 - p.skill) * 0.4)
        .toSorted((x, y) => worth(y) - worth(x) || y.margin - x.margin)
      const pick = best[Math.min(best.length - 1, Math.floor(rnd() * (1 - p.flair) * best.length))]
      const count = clamp(Math.floor(p.flair * 3.2 + rnd() * 0.8), 0, 3)
      // Sending it, the rider throws the best sequence that fits, whole.
      const sent = tactic?.send ? best[0] : null
      if (sent) moves = sent.moves
      else if (pick) moves = pick.moves.slice(0, count)
    }
    // In a Rush window (#158) a rider with flair may go for its next signature trick instead.
    const signature = race.nextSignature?.()
    if (
      signature &&
      rnd() < p.flair * p.flair &&
      allMoves[signature].duration + (1 - p.skill) * 0.4 < a.duration
    )
      moves = [signature]
    const hit = rnd() < 0.2 + 0.8 * p.skill
    const press = hit ? stompWindow * (0.2 + 0.7 * rnd()) : stompWindow + 0.05 + 0.3 * rnd()
    plan = { air: a, moves, press }
  }

  return function drive(rider, h, dt) {
    if (h !== heat) reset(h, rider)
    const race = rider.race
    const k = rider.input.keys
    k.clear()
    const turn = thinkerAt(heat)
    // A mind's intent takes effect on the tick it falls due, between the policy's own turns.
    const due = mind?.due(rider, heat) ?? false
    if (race.phase === 'range') {
      rider.input.steer = 0
      if (shoot) shoot(rider, heat, dt)
      else rangeShot(rider, p.accuracy)
      return
    }
    if (race.next !== leg && race.phase !== 'leaving') chooseLeg(rider, race)
    if (race.phase !== 'ski') {
      rider.input.steer = 0
      return
    }
    if (turn === index && race.elapsed - lastThink >= interval) think(rider, race)
    else if (due) {
      const own = mind.inputs(rider, viewOf(rider, heat), heat)
      if (own) adopt(rider, own)
    }
    rider.input.steer = steer(race, dt)
    if (brake && !race.air) k.add('ArrowDown')
    else if (tuck) k.add('ArrowUp')
    if (boost && !brake && !race.air && race.boost > 0) k.add('ShiftLeft')
    if (race.approach && noticed(race, race.approach)) k.add('Space')
    if (tactic?.reset && race.down) k.add('Space')
    if (tactic?.shove && race.canShove) k.add(tactic.shove > 0 ? shoveKeys.right : shoveKeys.left)
    const a = race.air
    if (!a) {
      plan = null
      return
    }
    if (plan?.air !== a) planAir(rider, race)
    // Race chains a queued move the moment the one before it ends.
    const i = a.rot.length + a.queue.length
    if (i < plan.moves.length) race.trick(plan.moves[i])
    if (a.rot.length && !a.attempt && a.duration - a.t <= plan.press) race.jump()
  }
}

// How much a rider's form (0 to 1, 0.5 usual) moves its skill on the day, either way (#152).
export const FORM = 0.1

// The persona a v2 rider races as: its skill moved by its form, and a mistake trait, 0.5 when
// the persona has none.
export function formed(persona) {
  const skill = clamp(persona.skill + (2 * (persona.form ?? 0.5) - 1) * FORM, 0, 1)
  return { mistake: 0.5, ...persona, skill }
}

// Rider policy v2 (#152): the rival policy with tactics, racing as formed(persona). The mistake
// trait sets how often the rider picks a weaker tactic.
export const v2 = (persona, lines) => rival(formed(persona), lines, { tactical: true })

// Rider policy v3 (#323): policy v2 on the snow, and at the graded range the model of marksman:
// rules 3 heats race it. Off the graded range it races as v2, draw for draw.
export const v3 = (persona, lines) => rival(formed(persona), lines, { tactical: true, graded: true })
