// SCRATCH: hold chosen riders on the fork's side early, or on the piste past a fork, with no Relate.
import { race, outcomes } from './lib.mjs'
import { tactics, rangeTactics } from '../../../src/rivals/tactics.js'
export const forksOf = (course) => course.glades.filter((g) => g.type === 'shortcut')
// plan(id) -> null | { arm: 'early', ahead, across } | { arm: 'piste', ahead }
export function forkRace(course, seed, rules, g, plan) {
  const seen = new Map()
  const { heat } = race(course, seed, rules, {
    wrap(brains) {
      for (const [id, brain] of brains) {
        const p = plan(id)
        if (!p) continue
        const inside = (r) => {
          const gap = g.enter - r.d
          return !r.line && r.course.glades[r.next] === g && gap > 0 && gap < p.ahead
        }
        if (p.arm === 'early') brain.lane = (rider) => (inside(rider.race) ? g.side * p.across : null)
        // firm: the lane also replaces the aim of a tactic, such as a draft.
        if (p.firm)
          brain.inputs = (rider, view, heat, choice) => {
            if (!choice || !inside(rider.race)) return null
            const inputs = (tactics[choice] ?? rangeTactics[choice])(view)
            return { name: choice, inputs: { ...inputs, aim: { at: g.side * p.across } } }
          }
        if (p.arm === 'piste')
          brain.inputs = (rider, view, heat, choice) => {
            if (!choice || !inside(rider.race)) return null
            const inputs = (tactics[choice] ?? rangeTactics[choice])(view)
            return { name: choice, inputs: { ...inputs, forks: false } }
          }
      }
    },
    each(h) {
      for (const r of h.riders) {
        const o = seen.get(r.id) ?? seen.set(r.id, {}).get(r.id)
        const { d, gates } = r.race
        if (o.g0 == null && d >= g.enter - 200) o.g0 = gates
        if (d < g.enter) {
          o.last = r.race.x * g.side
          o.airAt = r.race.air ? (o.airAt ?? g.enter - d) : o.airAt
          if (r.race.air) o.landed = null
          else if (o.landed === null) o.landed = g.enter - d
        }
        if (o.g1 == null && d >= g.enter) {
          o.g1 = gates
          o.in = r.race.line === g ? 1 : 0
          o.t0 = h.clock
        }
        if (o.t1 == null && d >= g.exit + 5) o.t1 = h.clock
      }
    },
  })
  const out = outcomes(heat)
  for (const [id, o] of seen) {
    const falls = heat.events.filter((e) => e.kind === 'fall' && e.rider === id)
    Object.assign(out[id], {
      in: o.in,
      rejoin: o.t1,
      gate: o.g1 - o.g0,
      off: +o.last.toFixed(2),
      landed: o.landed ?? null,
      near: falls.filter((e) => e.d >= g.enter - 200 && e.d < g.enter).length,
      fork: falls.filter((e) => e.line === g.i).length,
      through: falls.filter((e) => e.d >= g.enter - 200 && e.d < g.exit + 5).length,
    })
  }
  return { out, heat }
}
