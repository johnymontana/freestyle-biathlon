import { landingWindow, bindings } from '../freestyle.js'

const keyFor = (move) => Object.keys(bindings).find((key) => bindings[key] === move)
const [spin, flip, cork] = ['spin', 'flip', 'cork'].map(keyFor)
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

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
      // Press for the landing inside a window that widens with skill, up to landingWindow.
      if (
        a.rot.length &&
        !a.attempt &&
        left <= landingWindow * (0.3 + 0.7 * p.skill) &&
        rnd() < 0.2 + p.skill
      )
        r.jump()
    }
    rider.input.steer = clamp((target - r.x) / 2.5, -1, 1)
  }
}
