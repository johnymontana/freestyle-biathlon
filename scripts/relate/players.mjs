// Scripted player input models (#154), for tooling only: the game never imports this file.
// Each stands in for a person at the keyboard, so race-quality runs can ask how often a
// novice, average or expert player wins. Unlike a rider policy, a player sees the course
// late, reacts after a delay and aims with error. Every draw comes from rider.random.
import { stompWindow, bindings } from '../../src/freestyle.js'
import { clamp } from '../../src/terrain.js'
import { hypot } from '../../src/portable-math.js'
import { shooter, PRESETS } from './shooter.mjs'

const keyFor = (move) => Object.keys(bindings).find((key) => bindings[key] === move)
const [spin, flip, cork] = ['spin', 'flip', 'cork'].map(keyFor)

// reaction: seconds between fresh looks at the line. aim: metres of steering error.
// look: metres ahead the player reads. tuck and boost: how willing to hold each.
// forks: chance of taking a forest fork. tricks: 0 to 1 trick ambition.
// stomp: share of the stomp window the player can hit. spread and pace: shooting error and seconds per
// shot at the old range. shoots: the reference shooter (./shooter.mjs) it is at the graded range (#328).
export const levels = {
  novice: {
    reaction: 0.45,
    aim: 2.2,
    look: 60,
    tuck: 0.35,
    boost: 0.2,
    forks: 0,
    tricks: 0.2,
    stomp: 0.35,
    spread: 0.5,
    pace: 0.9,
    shoots: 'novice',
  },
  average: {
    reaction: 0.3,
    aim: 1.3,
    look: 85,
    tuck: 0.7,
    boost: 0.5,
    forks: 0.3,
    tricks: 0.5,
    stomp: 0.65,
    spread: 0.3,
    pace: 0.6,
    shoots: 'club',
  },
  expert: {
    reaction: 0.18,
    aim: 0.6,
    look: 110,
    tuck: 0.95,
    boost: 0.9,
    forks: 0.6,
    tricks: 0.85,
    stomp: 0.9,
    spread: 0.14,
    pace: 0.4,
    shoots: 'elite',
  },
}

export function player(level) {
  const p = levels[level]
  if (!p) throw new Error(`unknown player level ${level}; use ${Object.keys(levels).join(', ')}`)
  const state = { look: 0, target: 0, tucking: false, fork: new Map(), nextShot: 0, stomp: null, range: null }
  return function drive(rider, heat, dt) {
    const r = rider.race
    const k = rider.input.keys
    const rnd = rider.random
    k.clear()
    rider.input.steer = 0
    rider.input.aim = null
    if (r.phase === 'range') {
      if (r.shooting) {
        // The graded range: the aim, breath, clicks and trigger of a reference shooter.
        if (state.range !== r.shooting) {
          state.range = r.shooting
          state.shoot = shooter(PRESETS[p.shoots], rnd)
        }
        const input = state.shoot(r)
        if (input.breath) k.add('ShiftLeft')
        rider.input.aim = input
        return
      }
      if (r.cooldown <= 0 && r.elapsed >= state.nextShot) {
        state.nextShot = r.elapsed + p.pace * (0.8 + 0.4 * rnd())
        const dx = (rnd() + rnd() - 1) * p.spread
        const dy = (rnd() + rnd() - 1) * p.spread
        if (hypot(dx, dy) > 0.45) r.shoot(-1)
        else r.shoot(r.targets.indexOf(false), dx, dy)
      }
      return
    }
    if (r.phase !== 'ski') return
    // A player commits to a line only every reaction seconds.
    state.look -= dt
    if (state.look <= 0) {
      state.look = p.reaction * (0.7 + 0.6 * rnd())
      state.target = 0
      const glade = r.course.glades[r.next]
      if (glade && !state.fork.has(glade)) state.fork.set(glade, rnd() < p.forks)
      if (glade && !r.line && state.fork.get(glade) && glade.enter > r.d && glade.enter - r.d < p.look)
        state.target = glade.side * 7
      else
        for (const it of r.items) {
          if (it.done || it.d <= r.d || it.d - r.d > p.look) continue
          if ((it.line ?? null) !== r.line) continue
          if (it.kind === 'gate' || it.kind === 'gem' || it.kind === 'jump') {
            state.target = it.x + (rnd() - 0.5) * 2 * p.aim
            break
          }
        }
      state.tucking = rnd() < p.tuck
    }
    if (state.tucking && r.grade < 0.35) k.add('ArrowUp')
    if (r.boost > 100 - 60 * p.boost && !r.air && rnd() < p.boost) k.add('ShiftLeft')
    if (r.approach) k.add('Space')
    if (r.air) {
      const a = r.air
      const left = a.duration - a.t
      if (!a.rot.length || a.t >= a.rot.at(-1).end) {
        if (left > 1.2 && p.tricks > 0.7) k.add(cork)
        else if (left > 0.9 && p.tricks > 0.4) k.add(flip)
        else if (left > 0.75 && p.tricks > 0.1) k.add(spin)
      }
      // The press lands somewhere in a window; only the skilled part of it falls inside stompWindow.
      if (a.rot.length && !a.attempt) {
        state.stomp ??= stompWindow * (p.stomp + (1 - p.stomp) * (rnd() < 0.5 ? -1 : 2.5) * rnd())
        if (left <= Math.max(0.02, state.stomp)) r.jump()
      }
    } else state.stomp = null
    rider.input.steer = clamp((state.target - r.x) / 2.5, -1, 1)
  }
}
