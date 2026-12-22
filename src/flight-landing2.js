import { landingGrade } from './touchdown.js'

// Flight rules 2's landings on the zones of #346. Touchdown hands a first contact to `touch`; a
// landing that needs more than one contact runs as a stage, which Touchdown steps in place of its
// own contact until it ends.

// The arrival's grade: the ring sizes precision.
export function grade(first) {
  return landingGrade(first, first.ring)
}

// A first contact on a zone. Returns null to land as rules 1 does, or { event } once handled.
export function touch() {
  return null
}

// The landing instrument's zone marks. Returns true when it drew the ring.
export function instrument() {
  return false
}

// The autopilot's take-off from a confined clearing clears the timber around it before it tilts
// away (#346); elsewhere the clearance under the aircraft.
export function takeoffGap(flight) {
  const { ground, x, y, z } = flight
  const site = ground.ringAt?.(x, z)
  if (ground.zone?.(site)?.kind !== 'confined') return ground.clearance(x, y, z)
  let top = -Infinity
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    top = Math.max(top, ground.obstacle(site.x + 46 * Math.sin(a), site.z + 46 * Math.cos(a)))
  }
  return y - top
}
