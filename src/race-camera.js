import * as T from 'three'
import { lateralOf } from './race.js'

// Race cameras (#187): a sweep along the start line during the count, a look-back while the
// input is held, a side camera on a signature trick and a short glance at a rider the player
// knocks down. The director only reads the race and the heat and never writes to either. Live
// shots run in real time: slowing the race would give the player more time to trick and land
// with the setting on, so slow motion stays in replay.
//
// With cinematic cuts off (the `cinematic` setting) the sweep, the trick camera and the glance
// never start, and with the look-back released the chase camera is left exactly as the world
// set it.

// Metres of the player's line that must be clear before a cut takes the view off it.
export const CLEAR_AHEAD = 40
// Half the width of the corridor, in metres, in which another rider blocks the line.
export const CORRIDOR = 4
// Seconds the camera glances toward a rider the player knocked down.
export const GLANCE = 0.6
// Seconds in the air from which a trick counts as signature. Every kicker gives 2.35 s or more
// and XL kickers 2.95 s or more, so only the longest airs reach it.
export const SIGNATURE_AIR = 3.2
// Seconds for the look-back to swing round, and back.
const SWING = 0.18

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const smooth = (v, a, b) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

// Whether the next `span` metres of the race's line are clear: no range, fork, finish, gate,
// jump or animal on the rider's line, and no other rider in the corridor. others: race states,
// live or replayed; null and far states are skipped.
export function clearAhead(race, others = [], span = CLEAR_AHEAD) {
  const { course } = race
  const from = race.d,
    to = race.d + span
  const within = (d) => d > from && d <= to
  if (to >= course.length) return false
  if (course.ranges.some(within)) return false
  if (course.glades.some((g) => within(g.enter) || within(g.exit))) return false
  const line = race.line ?? null
  for (const item of race.items ?? []) {
    if (item.kind === 'gem' || item.done || (item.line ?? null) !== line) continue
    if (within(item.d)) return false
  }
  const x = lateralOf(race)
  for (const o of others) {
    if (!o || o.far || o === race) continue
    if (within(o.d) && Math.abs(lateralOf(o) - x) < CORRIDOR) return false
  }
  return true
}

// A signature trick: an air long enough to hold the side camera.
export const signature = (air) => !!air && air.duration >= SIGNATURE_AIR

// How far the trick camera is in, from 0 to 1, at a share of the air: in over the takeoff, out
// again well before the landing window, so the player lands on the chase camera at full speed.
export const trickBlend = (progress) => smooth(progress, 0.08, 0.24) * (1 - smooth(progress, 0.52, 0.66))

const v = () => new T.Vector3()
const chasePos = v(),
  chaseLook = v(),
  look = v(),
  target = v(),
  aim = v(),
  dir = v(),
  side = v()

// options: the game settings, read live for `cinematic`. heat: the run's heat, or null.
// others: the other riders' live race states.
export class RaceCamera {
  constructor(options, heat = null, others = []) {
    this.options = options
    this.heat = heat
    this.others = others
    this.seen = heat?.events.length ?? 0
    this.look = 0
    this.trick = null
    this.glance = null
    this.countFrom = null
    this.shot = 0
  }
  get cinematic() {
    return this.options?.cinematic !== false
  }
  // Called once a frame before the race steps, with the player's race, whether look-back is
  // held and the real seconds since the last frame.
  update(race, held, dt) {
    const others = this.others
    this.look = clamp(this.look + (held ? dt : -dt) / SWING, 0, 1)
    if (race.phase === 'count') this.countFrom = Math.max(this.countFrom ?? 0, race.count)
    else this.countFrom = null
    this.watchHeat(race, others)
    const air = race.air
    if (!air) this.trick = null
    else if (this.trick?.air !== air)
      this.trick = {
        air,
        // Decided once, at takeoff: later riders or features do not start a shot mid-air.
        on: this.cinematic && signature(air) && clearAhead(race, others),
      }
    // How far the trick camera has swung in, 0 to 1.
    this.shot = this.trick?.on ? trickBlend(air.t / air.duration) : 0
    if (this.glance) {
      this.glance.t += dt
      if (this.glance.t >= GLANCE) this.glance = null
    }
  }
  // New heat events since the last frame. A fall that names the player as its actor starts a
  // glance: under rules 2 a balance fall soon after a bump credits the rider who bumped
  // (ADR 0030). The shove's knockdown (#147) is to log its fall the same way.
  watchHeat(race, others) {
    const heat = this.heat
    if (!heat) return
    const events = heat.events
    for (; this.seen < events.length; this.seen++) {
      const e = events[this.seen]
      if (e.kind !== 'fall' || e.actor !== heat.player.id) continue
      const victim = heat.riders.find((r) => r.id === e.rider)
      if (!victim || this.glance || !this.cinematic || race.phase !== 'ski') continue
      if (Math.abs(victim.race.d - race.d) > CLEAR_AHEAD || !clearAhead(race, others)) continue
      this.glance = { victim, t: 0 }
    }
  }
  // Whether anything moves the camera off the chase this frame.
  get active() {
    return this.look > 0 || !!this.glance || this.shot > 0 || this.sweeping
  }
  get sweeping() {
    return this.cinematic && this.countFrom != null
  }
  // Moves the world's chase camera. r: the player's race. p: the track point under the
  // player, with dx, dz. foot: the player's root position. place(state, out) writes where a
  // rider stands. Leaves the camera untouched when nothing is active.
  apply(camera, r, p, foot, place) {
    if (!this.active) return false
    dir.set(p.dx, 0, p.dz).normalize()
    side.set(-p.dz, 0, p.dx).normalize()
    if (this.sweeping) {
      // Along the start line from left to right, in front of the grid and looking back up it.
      const s = smooth(1 - r.count / Math.max(this.countFrom, 0.001), 0, 1)
      const across = (s - 0.5) * 22
      camera.position
        .copy(foot)
        .addScaledVector(dir, 8)
        .addScaledVector(side, across)
        .setY(foot.y + 1.7 - 8 * p.grade)
      aim
        .copy(foot)
        .addScaledVector(side, across * 0.35)
        .setY(foot.y + 1.1)
      camera.fov = 52
      camera.lookAt(aim)
      return true
    }
    chasePos.copy(camera.position)
    camera.getWorldDirection(chaseLook)
    chaseLook.multiplyScalar(10).add(chasePos)
    look.copy(chaseLook)
    const trick = this.trick?.on ? trickBlend(this.trick.air.t / this.trick.air.duration) : 0
    if (trick > 0) {
      // Out to the side at the rider's height, a little behind, looking at the rider.
      target.copy(foot).addScaledVector(side, 7).addScaledVector(dir, -1.5)
      target.y += 1.3
      camera.position.lerp(target, trick)
      aim.copy(foot)
      aim.y += 0.7
      look.lerp(aim, trick)
    }
    if (this.look > 0) {
      const b = smooth(this.look, 0, 1)
      // Ahead and above the rider, looking back up the line over the rider's head.
      target.copy(foot).addScaledVector(dir, 3.2)
      target.y += 2.9
      camera.position.lerp(target, b)
      aim.copy(foot).addScaledVector(dir, -24)
      aim.y += 1.2
      look.lerp(aim, b)
    }
    if (this.glance) {
      const e = Math.sin((Math.PI * this.glance.t) / GLANCE)
      place(this.glance.victim.race, aim)
      aim.y += 0.9
      look.lerp(aim, 0.7 * e)
    }
    camera.lookAt(look)
    return true
  }
}
