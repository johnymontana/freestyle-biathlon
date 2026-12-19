import { clamp } from './terrain.js'

// The rider's ground-speed model (m/s): a steady speed for the grade plus the
// forest-fork, tuck and boost bonuses.
export const forkBonus = 2
export const tuckBonus = 6
export const boostBonus = 15

// Speed a rider settles at on a grade before tuck, boost or fork bonuses.
export const steadySpeed = (grade) => 21 + clamp(grade, -0.25, 0.6) * 24

// Steady speed on a grade with no tuck or boost; fork is true on a forest fork.
export const cruiseSpeed = (grade, fork) => steadySpeed(grade) + (fork ? forkBonus : 0)

// Speed the rider is pulled towards; a boost replaces the tuck bonus.
export const targetSpeed = (grade, fork, { tuck, boosting }) =>
  cruiseSpeed(grade, fork) + (boosting ? boostBonus : tuck ? tuckBonus : 0)
