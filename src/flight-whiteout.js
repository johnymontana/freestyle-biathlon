import { MathUtils } from 'three'
import { gradeFor, legGrade } from './flight-grades.js'
import { handlingScale } from './flight-rules.js'

// The rotor-wash snow cloud and the flat light of flight rules 2 (#349), as plain numbers stepped
// from the flight's own state, so the same inputs give the same whiteout at any frame rate.
// flight-snow.js draws them. They blind the pilot and never push the aircraft.
const { smoothstep, clamp } = MathUtils
const DEG = Math.PI / 180
const LOW = 2, // metres: the cloud is full below this
  TOP = 18, // and gone above this
  STILL = 4, // m/s through the air: a slower aircraft sits in its own cloud
  AHEAD = 10, // and a faster one leaves it behind
  FULL_WASH = 0.75, // the power of a light hover near the ground blows all the snow there is
  BUILD = 0.5, // per second
  CLEAR = 0.25,
  DOWN = 0.1, // metres: with the skids this low and the lift down the blades are flat
  WHITE = 0.75, // the veil's opacity in a full cloud
  UPWIND = 0.4, // how much of the veil the wind clears ahead of a nose into it
  CONE = [30 * DEG, 45 * DEG], // either side of the wind: cleared within the first, not past the last
  STEP = 1.5, // opacity per second, so the whole veil never steps faster than half a second
  BREEZE = 1, // m/s of wind that carries the cloud off the nose
  DIM = 0.5 // of the flat light per second, as slow
export const FLAT_REACH = 3000 // metres from a flat-light site
const SHADOW = 0.3 // the contact shadow left in flat light

const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const toward = (value, target, up, down = up) =>
  target > value ? Math.min(target, value + up) : Math.max(target, value - down)

// The snow cloud a steady hover would raise, 0 to 1.
export function cloudFor({ powder, power = 1, height, airspeed = 0 }) {
  const wash = Math.min(1, power / FULL_WASH)
  return powder * wash * (1 - smoothstep(height, LOW, TOP)) * (1 - smoothstep(airspeed, STILL, AHEAD))
}

// The veil over the outside view: the square of the cloud, thinner with the nose into the wind.
export function veilFor(cloud, heading, wind) {
  const off = wind && wind.speed > BREEZE ? Math.abs(turn(heading, wind.from)) : Math.PI
  return WHITE * cloud * cloud * (1 - UPWIND * (1 - smoothstep(off, ...CONE)))
}

// The landing stake never fades below this in the cloud.
export const stakeOpacity = (cloud) => Math.max(0.6, 1 - 0.4 * cloud)

// The site within FLAT_REACH, if any, and how flat the light is there. Keeps the distance on the
// flight, Infinity past FLAT_REACH.
function around(flight) {
  let near = null,
    best = FLAT_REACH ** 2
  for (const site of flight.ground.sites) {
    const d2 = (site.x - flight.x) ** 2 + (site.z - flight.z) ** 2
    if (d2 < best) [near, best] = [site, d2]
  }
  flight.nearest = near ? Math.sqrt(best) : Infinity
  const grade = near && gradeFor(near.id)
  const light = grade?.light === 'flat' ? 1 - smoothstep(flight.nearest, 0.8 * FLAT_REACH, FLAT_REACH) : 0
  return { grade, light }
}

function lit(flight, flat) {
  flight.flat = flat
  flight.shade = 1 - (1 - SHADOW) * flat
}

// Every restore starts in the light there, so the first frame drawn has it and nothing steps.
export function clearAir(flight) {
  flight.cloud = flight.veil = 0
  lit(flight, around(flight).light)
}

// Step the cloud, the veil and the light. The snow and the light are the nearest site's, or the
// leg's drop's further out.
export function blow(flight, dt, lift) {
  const { ground, x, z, height } = flight
  const { grade: here, light } = around(flight)
  const grade = here ?? legGrade(flight.objective)
  let target = 0
  if (height < TOP && !(height < DOWN && lift <= 0) && !ground.land?.(x, z)) {
    const { powder } = grade
    target = cloudFor({ powder, power: flight.power, height, airspeed: flight.airspeed })
    target = Math.min(1, target * handlingScale[flight.handling])
  }
  flight.cloud = toward(flight.cloud, target, BUILD * dt, CLEAR * dt)
  flight.veil = toward(flight.veil, veilFor(flight.cloud, flight.heading, flight.wind), STEP * dt)
  lit(flight, toward(flight.flat, light, DIM * dt))
}

// How much of the plan-view landing instrument is left: on Expert it fades with the cloud and
// leaves the stake and the numbers.
export const clarity = (flight) => (flight.handling === 'expert' ? 1 - clamp(flight.cloud, 0, 1) : 1)

// The stake stands at every drop from this grade: 4 m to the pilot's left of the ring's centre
// on the approach heading and a metre short of it.
export const STAKE_GRADE = 6
export function stakeSpot(site) {
  const s = Math.sin(site.heading),
    c = Math.cos(site.heading)
  return { x: site.x - s - 4 * c, z: site.z + c - 4 * s }
}
export const staked = (site) => site.role === 'drop' && gradeFor(site.id).grade >= STAKE_GRADE
