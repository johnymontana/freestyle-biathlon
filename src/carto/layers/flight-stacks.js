// Layer stacks of the flight maps, bottom to top (#291, #292, #293).
import { aircraft, planned } from './aircraft.js'
import { divide } from './divide.js'
import { glaciers } from './glaciers.js'
import { pads } from './pads.js'
import { pins } from './pins.js'
import { relief } from './relief.js'
import { roads } from './roads.js'
import { scaleBar } from './furniture.js'
import { water } from './water.js'
import { outline as rings, stroke } from '../draw.js'
import { boundaryAt } from '../data.js'
import { mark } from '../keys.js'
import { human } from '../style.js'
import {
  approach,
  flightScale,
  heights,
  heightSteps,
  legs,
  mef,
  rim,
  rings as rangeRings,
  ruler,
  taws,
  valleys,
} from './flight.js'

// The park boundary as a quiet line: a flight display keeps its contrast for
// terrain. It draws the pack's line simplified for the scale, cheap per frame.
const TOLERANCE = { park: 100, district: 25 }
export const quietBoundary = {
  name: 'quiet boundary',
  keys: ['boundary'],
  draw(c, { xy, band }, state) {
    const boundary = state.park ? boundaryAt(state.park, TOLERANCE[band] ?? 5) : state.boundary
    if (!boundary) return
    mark(state, 'boundary')
    c.beginPath()
    rings(c, xy, boundary)
    c.globalAlpha = 0.45
    stroke(c, human.boundary, 0.8)
    c.globalAlpha = 1
  },
}

// The minimap: a terrain awareness display, its tint over the relief, ice and
// water, north-up or heading-up, with the landmarks a pilot follows and no trails.
export const mini = [
  relief,
  glaciers,
  water,
  taws,
  quietBoundary,
  divide,
  roads,
  rangeRings,
  valleys,
  heights,
  planned,
  legs,
  approach,
  pins,
  pads,
  aircraft,
  rim,
]
// At phone size (76 px) only the tint, the destination, the route and the aircraft.
export const miniSmall = [relief, taws, planned, legs, pads, aircraft]
// The cockpit panel's moving map, heading-up; its compass arc is the panel's.
export const cockpit = [
  relief,
  glaciers,
  water,
  taws,
  quietBoundary,
  divide,
  roads,
  rangeRings,
  planned,
  legs,
  approach,
  pads,
  aircraft,
]

// The chart's relief carries the height steps, so ice and water stay on top.
export const steppedRelief = {
  name: 'relief',
  keys: [...relief.keys, ...heightSteps.keys],
  draw(c, view, state) {
    relief.draw(c, view, state)
    if (heightSteps.when(view, state)) heightSteps.draw(c, view, state)
  },
}

// The flight chart: the course map's stack with stepped height tints over the
// relief, maximum elevation figures, the route's legs, approach lines and pad
// heights, the bearing ruler and a scale bar with flying times.
export function chart(stack) {
  const out = []
  for (const layer of stack) {
    if (layer === scaleBar) {
      out.push(ruler, flightScale)
      continue
    }
    if (layer === planned) out.push(mef)
    out.push(layer === relief ? steppedRelief : layer)
    if (layer === planned) out.push(legs, approach)
  }
  return out
}
