import { finisher, rivals } from './field.js'
import { placeCaller, results } from './standings.js'

// What main.js steps, finishes and reads each frame, the same whether the player races alone or
// in a heat (#53, #57). A solo run has no field: no rivals, nothing to finish, no place.

export function soloRun(race) {
  return {
    race,
    heat: null,
    rivals: [],
    update: (dt, keys, steer) => race.update(dt, keys, steer),
    finish: () => true,
    settled: true,
    place: () => null,
    results: () => null,
  }
}

export function heatRun(heat) {
  const field = finisher(heat)
  const caller = placeCaller(heat)
  return {
    race: heat.player.race,
    heat,
    rivals: rivals(heat),
    update: (dt, keys, steer) => heat.update(dt, keys, steer),
    finish: (slice) => field.finish(slice),
    get settled() {
      return field.settled
    },
    // The HUD's place readout, or null when none is due.
    place: (clock, elapsed) => caller(clock, elapsed),
    results: () => results(heat),
  }
}
