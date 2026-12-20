// Map presets: each surface is a list of layers, bottom to top, plus options.
// compose() sets up the canvas transform, gives the view its band and draws
// every layer that shows in it. Callers own the canvas and the state.
//
// A layer is { name, keys, draw(ctx, view, state), bands?, when?(view, state) }.
// `bands` lists the scale bands it shows in (all when missing); `when` adds a
// condition on the state. compose() returns state.out, where layers leave
// results for the caller, such as the pins layer's hit targets, and in
// out.keys the map key entries they drew (keys.js, legend.js).
import { aircraft, planned } from './layers/aircraft.js'
import { mask, outline } from './layers/boundary.js'
import { borders } from './layers/borders.js'
import { contours } from './layers/contours.js'
import { all, card as cardLine, close, ends, forks, line, ranges, ski, skiRanges } from './layers/courses.js'
import { divide } from './layers/divide.js'
import { facilities } from './layers/facilities.js'
import { chart, cockpit, mini, miniSmall } from './layers/flight-stacks.js'
import { scaleBar } from './layers/furniture.js'
import { grid } from './layers/grid.js'
import { glaciers } from './layers/glaciers.js'
import { pads } from './layers/pads.js'
import { pins } from './layers/pins.js'
import { places } from './layers/places.js'
import { field, here, skier } from './layers/position.js'
import { probe } from './layers/probe.js'
import { relief } from './layers/relief.js'
import { roads } from './layers/roads.js'
import { explored, trails } from './layers/trails.js'
import { trees } from './layers/trees.js'
import { water } from './layers/water.js'

const preset = (layers, options = {}) => Object.freeze({ layers: Object.freeze(layers), options })

// The course map and flight chart share one stack; options pick the pin style.
const atlas = [
  relief,
  glaciers,
  water,
  contours,
  grid,
  mask,
  // Borders and the divides under roads, roads under trails and courses (#282, #283).
  borders,
  outline,
  divide,
  roads,
  facilities,
  trails,
  all,
  forks(2.6, close),
  line,
  trees,
  ranges,
  ends,
  explored,
  planned,
  pins,
  pads,
  aircraft,
  places,
  here,
  probe,
  scaleBar,
]

export const presets = {
  courseMap: preset(atlas, { pinMode: 'course' }),
  flightChart: preset(chart(atlas), { pinMode: 'chart' }),
  skiMini: preset(
    [relief, glaciers, water, contours, divide, roads, forks(3), ski, skiRanges, field, skier],
    { contourLabels: false },
  ),
  // The flight maps (#291, #292, #293) are built in layers/flight-stacks.js.
  flightMini: preset(mini, { pinMode: 'mini', contourLabels: false }),
  flightMiniSmall: preset(miniSmall, { pinMode: 'mini', contourLabels: false, small: true }),
  cockpit: preset(cockpit, { pinMode: 'mini', contourLabels: false, tawsCells: 120 }),
  card: preset([relief, glaciers, water, contours, divide, roads, cardLine], { contourLabels: false }),
}
// The park-wide course picker is the course map's park and district bands.
presets.coursePicker = presets.courseMap

export function visible(layer, view, state) {
  return (!layer.bands || layer.bands.includes(view.band)) && (!layer.when || layer.when(view, state))
}

// state.track, if given, is a bandTracker() kept by the surface, so its band
// holds steady near a limit.
export function compose(c, view, state, { layers, options }) {
  c.setTransform(view.pixelWidth / view.w, 0, 0, view.pixelHeight / view.h, 0, 0)
  const s = { ...options, ...state, out: { keys: new Set() } }
  if (s.track) view.band = s.track(view.metresPerPixel)
  for (const layer of layers) if (visible(layer, view, s)) layer.draw(c, view, s)
  return s.out
}
