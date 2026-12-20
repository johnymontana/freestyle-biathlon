import { MAIN_ROTOR } from './airframe.js'

// Power under flight rules 2 (#341), as a fraction of the maximum continuous power.
const DIAMETER = 2 * MAIN_ROTOR.radius
const STEEP = Math.cos((15 * Math.PI) / 180)
export const AVAILABLE = 1
// Up to 10% more may be drawn for 5 s; Assisted handling adds 8%.
export const TRANSIENT = 0.1
export const TRANSIENT_SECONDS = 5
export const ASSISTED = 0.08

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// The group is aboard on every leg to a drop.
export const loadFor = (guests) => 1 + 0.035 * guests

// Induced power falls with airspeed (translational lift) and within one rotor diameter of a
// surface (ground effect, scaled by `cushion`); parasite power rises with its cube.
export function required({ airspeed = 0, height = Infinity, density = 1, load = 1, cushion = 1 }) {
  const ground = 1 - 0.25 * cushion * clamp(1 - height / DIAMETER, 0, 1)
  const lift = 1 / Math.sqrt(1 + (airspeed / 12) ** 2)
  const induced = ((0.6 * load ** 1.5) / Math.sqrt(density)) * lift * ground
  return induced + 0.18 + 0.45 * density * (airspeed / 70) ** 3
}

// Ground effect needs a surface under the disc: it falls to 0.3 over ground steeper than 15°
// or where the ground within 6 m ahead (along ux, uz) drops by more than 3 m.
export function cushion(ground, x, z, ux, uz) {
  if (ground.normal && ground.normal(x, z).y < STEEP) return 0.3
  const here = ground.height(x, z)
  for (let r = 2; r <= 6; r += 2) if (here - ground.height(x + ux * r, z + uz * r) > 3) return 0.3
  return 1
}

export const groundEffectHeight = DIAMETER
