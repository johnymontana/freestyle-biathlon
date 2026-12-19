import { stompWindow, moves } from '../freestyle.js'
import { clamp } from '../terrain.js'
import { follower } from './follow.js'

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
        if (Math.hypot(dx, dy) > 0.45) r.shoot(-1)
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
const normal = (rnd) => (rnd() + rnd() + rnd() - 1.5) * 2
// Riders see gates, crystals and jumps this far ahead.
const SIGHT = 110
// Shot scatter: a normal draw times the spread times this. Past 0.45 a shot misses, so a
// cautious marksman hits about one target in two and the best almost every time.
const SCATTER = 1.6
// Time constant of a rider's lateral error, in seconds.
const DRIFT = 1.5

// The tuned rival policy (#52): follows a baked line (src/lines.js) chosen per leg, thinks two
// to five times a second, and makes mistakes that grow as skill falls. persona carries the
// traits from src/rivals/personas.js; lines is the course's baked file from loadLines.
// Call rival() once per rider per heat: the drive it returns keeps that rider's state.
// It reads only the rider's own Race, the baked data and the heat clock, and draws only
// from rider.random.
export function rival(persona, lines) {
  const p = persona
  const rate = 2 + 3 * p.skill // decisions a second
  const reaction = 0.15 + (1 - p.skill) * 0.35
  const sigma = (1 - p.skill) * 1.2
  const jumps = lines.jumps ?? []
  let leg = -1
  let steer = null
  let takeFork = false
  let nextThink = null
  let noise = 0
  let tuck = false
  let brake = false
  let boost = false
  const seen = new Map() // item -> { at, go }
  let plan = null // the trick sequence and landing press for the current air

  function chooseLeg(rider, race) {
    const rnd = rider.random
    const weights = [
      ['safe', (1 - p.risk) ** 2],
      ['fast', p.risk ** 2 + 0.2],
      ['show', p.flair ** 2],
    ]
    let draw = rnd() * weights.reduce((sum, [, w]) => sum + w, 0)
    const [profile] = weights.find(([, w]) => (draw -= w) <= 0) ?? weights[0]
    takeFork = rnd() < clamp((p.risk - 0.55) * 2, 0, 0.8)
    steer = follower(lines.lines[profile], {
      gain: 0.6 + 0.6 * p.skill,
      damping: 0.2 + 0.3 * p.skill,
      gates: (item) => {
        const s = seen.get(item)
        return !!s && s.go && race.elapsed >= s.at
      },
      forks: () => takeFork,
      bias: () => noise,
    })
    rider.profile = profile
    leg = race.next
  }

  function think(rider, race, interval) {
    const rnd = rider.random
    // Ornstein-Uhlenbeck step over one decision interval.
    const keep = Math.exp(-interval / DRIFT)
    noise = noise * keep + sigma * Math.sqrt(1 - keep * keep) * normal(rnd)
    for (const it of race.items) {
      if (it.d - race.d > SIGHT) break
      if (it.d <= race.d || seen.has(it) || it.kind === 'animal') continue
      // Whether the rider goes for a gate it has seen depends on skill.
      seen.set(it, { at: race.elapsed + reaction, go: rnd() < 0.5 + 0.5 * p.skill })
    }
    tuck = race.grade < 0.25 || p.aggression > 0.6
    boost = race.boost > 40 && p.aggression > 0.5
    brake = false
    if (p.risk < 0.4 && race.course.snow) {
      const s = race.course.snow.sample(race.d + 18, race.lateral)
      // Before rough snow a cautious rider stands up, and scrubs speed only when fast.
      if (s.moguls > 0.45 || s.well > 0.25) {
        tuck = boost = false
        brake = race.speed > 26 + 8 * p.risk
      }
    }
  }

  // The tricks to throw on this flight and when to press for the landing.
  function planAir(rider, race) {
    const rnd = rider.random
    const a = race.air
    const j = jumps.find((j) => j.line === (race.line ? race.line.i : -1) && Math.abs(race.d - j.d) < 25)
    let moves = []
    if (j && a.ramp) {
      const speeds = Object.entries(j.speeds)
      const [bucket] = speeds.reduce((b, s) =>
        Math.abs(s[1] - race.speed) < Math.abs(b[1] - race.speed) ? s : b,
      )
      const fits = (j.fits[bucket] ?? []).filter((f) => f.margin > (1 - p.skill) * 0.4)
      const best = fits.toSorted((x, y) => y.score - x.score || x.margin - y.margin)
      const pick = best[Math.min(best.length - 1, Math.floor(rnd() * (1 - p.flair) * best.length))]
      // Flair decides how much of the sequence a rider commits to.
      const count = clamp(1 + Math.floor(p.flair * 2.2 + rnd() * 0.8), 1, 3)
      if (pick) moves = pick.moves.slice(0, count)
    } else if (a.duration > 0.9 && rnd() < p.flair) moves = ['spin']
    const hit = rnd() < 0.2 + 0.8 * p.skill
    const press = hit ? stompWindow * (0.2 + 0.7 * rnd()) : stompWindow + 0.05 + 0.3 * rnd()
    plan = { air: a, moves, press }
  }

  return function drive(rider, heat, dt) {
    const race = rider.race
    const k = rider.input.keys
    const rnd = rider.random
    k.clear()
    if (race.phase === 'range') {
      rider.input.steer = 0
      rider.nextShot ??= 0
      if (race.cooldown <= 0 && race.elapsed >= rider.nextShot) {
        rider.nextShot = race.elapsed + 0.3 + (1 - p.accuracy) * 0.5
        const spread = 0.08 + (1 - p.accuracy) * 0.5
        const dx = normal(rnd) * spread * SCATTER
        const dy = normal(rnd) * spread * SCATTER
        if (Math.hypot(dx, dy) > 0.45) race.shoot(-1)
        else race.shoot(race.targets.indexOf(false), dx, dy)
      }
      return
    }
    if (race.next !== leg && race.phase !== 'leaving') chooseLeg(rider, race)
    if (race.phase !== 'ski') {
      rider.input.steer = 0
      return
    }
    // Stagger first decisions by rider index so one rider thinks per frame.
    const interval = 1 / rate
    nextThink ??= heat.clock + heat.riders.indexOf(rider) / 60
    if (heat.clock >= nextThink) {
      think(rider, race, interval)
      nextThink += interval
      if (nextThink < heat.clock) nextThink = heat.clock + interval
    }
    rider.input.steer = steer(race, dt)
    if (brake && !race.air) k.add('ArrowDown')
    else if (tuck) k.add('ArrowUp')
    if (boost && !brake && !race.air && race.boost > 0) k.add('ShiftLeft')
    if (race.approach) k.add('Space')
    const a = race.air
    if (!a) {
      plan = null
      return
    }
    if (plan?.air !== a) planAir(rider, race)
    const last = a.rot.at(-1)
    const i = a.rot.length + a.queue.length
    if (i < plan.moves.length && (!last || a.t >= last.end)) k.add(moves[plan.moves[i]].key)
    if (a.rot.length && !a.attempt && a.duration - a.t <= plan.press) race.jump()
  }
}
