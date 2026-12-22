// A scripted pilot for flight school (#354), for its tests and the test pilot's report.
import { cyclic } from '../../src/autopilot.js'
import { flightGround } from '../../src/flight-ground.js'
import { Flight } from '../../src/flight-motion.js'
import { School, landingZones, rules2 } from '../../src/flight-rules2.js'
import { boxes } from '../../src/flight-school.js'
import { siteById } from '../../src/flight-sites.js'
import { clamp } from '../../src/terrain.js'
import { Touchdown } from '../../src/touchdown.js'
import { loadGrid } from './pilot.mjs'

export const base = siteById('west-glacier')
const s = Math.sin(base.heading),
  c = Math.cos(base.heading)
// Metres along the marked approach and to its right.
export const spot = (u, v) => ({ x: base.x + u * s + v * c, z: base.z - u * c + v * s })
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

// A lesson at the school, with the controls to fly it.
export function lesson(drill, storage, handling = 'standard') {
  const school = new School(drill, storage)
  const ground = flightGround(loadGrid(), landingZones({ handling: 'standard', school }))
  const flight = new Flight(ground, school.start(ground), {
    model: rules2,
    handling,
    air: school.air(ground),
  })
  flight.objective = null
  const contact = new Touchdown(flight)
  const events = []
  const fly = (controls, dt = 1 / 60) => {
    const event = contact.update(dt, { pitch: 0, bank: 0, yaw: 0, lift: 0, ...controls })
    if (event) events.push(event.type)
    return school.update(contact, event, dt)
  }
  // A plain pilot: to a place, height and heading, for `until` or 90 s.
  function go({ to, up, heading = flight.heading, turn = null, most = 6 }, until, seconds = 90) {
    for (let i = 0; i < seconds * 60; i++) {
      if (until()) return i / 60
      const dx = (to?.x ?? flight.x) - flight.x,
        dz = (to?.z ?? flight.z) - flight.z
      const d = Math.hypot(dx, dz)
      const v = Math.min(most, 0.35 * d) / (d || 1)
      const { pitch, bank } = cyclic(flight, 1.2 * (dx * v - flight.vx), 1.2 * (dz * v - flight.vz))
      const climb = clamp(0.7 * (up - flight.height), -4, 8)
      const lift = clamp((climb - flight.vy) * 0.8 + 0.1 * climb, -1, 1)
      const yaw = turn ?? clamp(2 * wrap(heading - flight.heading) - flight.yawRate, -1, 1)
      if (fly({ pitch, bank, lift, yaw })) return i / 60
    }
    throw new Error(`Not within ${seconds} s: ${school.text}`)
  }
  const step = () => school.left[0]
  const past = (id) => () => step() !== id
  return { school, flight, contact, ground, fly, go, step, past, events, storage }
}

// The six steps flown straight through: how many were done, the landing and the seconds taken.
export function checkride(storage) {
  const { school, flight, go, past, step } = lesson(undefined, storage)
  const nose = flight.heading
  let seconds = 0
  const leg = (to, up, until, more) => (seconds += go({ to, up, heading: nose, ...more }, until))
  const over = (p, near) => () => Math.hypot(flight.x - p.x, flight.z - p.z) < near
  leg(base, 5, past('hover'))
  leg(base, 5, past('pedal'), { turn: 0.7 })
  leg(boxes[0], 5, past('taxi'))
  leg(boxes[1], 5, past('slide'))
  leg(spot(-110, 0), 65, () => flight.height > 61, { most: 20 })
  leg(spot(-110, 0), 40, past('circuit'), { heading: base.heading, most: 20 })
  // Down the approach, clear of the trees behind the boxes.
  leg(boxes[0], 20, over(boxes[0], 8), { heading: base.heading })
  leg(base, 6, over(base, 0.4), { heading: base.heading })
  leg(base, -0.8, () => !step(), { heading: base.heading })
  return { done: 6 - school.left.length, seconds, strikes: flight.strikes, ...school.result }
}
