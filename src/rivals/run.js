import { finisher, rivals } from './field.js'
import { placeCaller, results } from './standings.js'

// What main.js steps, finishes and reads each frame, the same whether the player races alone or
// in a heat (#53, #57). A solo run has no field: no rivals, nothing to finish, no place.

export function soloRun(race) {
  return {
    race,
    heat: null,
    rivals: [],
    update: (dt, keys, steer, aim) => race.update(dt, keys, steer, aim),
    finish: () => true,
    settled: true,
    place: () => null,
    results: () => [],
  }
}

export function heatRun(heat) {
  const field = finisher(heat)
  const caller = placeCaller(heat)
  return {
    race: heat.player.race,
    heat,
    rivals: rivals(heat),
    update: (dt, keys, steer, aim) => heat.update(dt, keys, steer, aim),
    finish: (slice) => field.finish(slice),
    get settled() {
      return field.settled
    },
    // The HUD's place readout, or null when none is due.
    place: (clock, elapsed) => caller(clock, elapsed),
    results: () => results(heat),
  }
}
