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
import { all, card as cardLine, close, ends, forks, line, ranges } from './layers/courses.js'
import { divide } from './layers/divide.js'
import { facilities } from './layers/facilities.js'
import { chart, cockpit, mini, miniSmall } from './layers/flight-stacks.js'
import { scaleBar } from './layers/furniture.js'
import { grid } from './layers/grid.js'
import { glaciers } from './layers/glaciers.js'
import { pads } from './layers/pads.js'
import { pins } from './layers/pins.js'
import { places } from './layers/places.js'
import { here } from './layers/position.js'
import { featureFocus } from './layers/focus.js'
import { probe } from './layers/probe.js'
import { relief } from './layers/relief.js'
import { roads } from './layers/roads.js'
import { explored, trails } from './layers/trails.js'
import { trees } from './layers/trees.js'
import { water } from './layers/water.js'
import {
  miniField,
  miniForks,
  miniLine,
  miniMarks,
  miniNorth,
  miniSkier,
  miniStrip,
  miniTrees,
} from './layers/mini.js'
import { badges, brackets, cardDistrict } from './layers/districts.js'
import { inset } from './layers/inset.js'
import { courseMarks, distanceMarks, raceLine, typedForks } from './layers/scout.js'
import { fallLines, hazardMarks, slopeOverlay } from './layers/slope.js'
import { snowOverlay } from './layers/snow.js'
import { zoneOverlay } from './layers/zones.js'
import { bedrockOverlay } from './layers/bedrock.js'
import { bedrockLines } from './layers/bedrock-lines.js'
import { scene } from './style.js'
import { goatCliffLayer, sightingMarks } from './layers/sightings.js'
import { flybyStretches, rangeOverlay } from './layers/range.js'

// The course map's forks, by reference so the course stack can swap them.
const forks2 = forks(2.6, close)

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
  forks2,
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

// The course map dialog (#287): the shared stack with the district brackets
// under the courses, the badges over the pins and the locator inset on top.
// For scouting (#288) the chosen course takes the scout line, typed forks,
// jumps, numbered ranges and distance marks, over the toggled slope and snow
// overlays and the hazards.
const swap = new Map([
  [all, [brackets, all]],
  [contours, [contours, slopeOverlay, fallLines]],
  [trails, [trails, snowOverlay, hazardMarks]],
  [forks2, [typedForks]],
  [line, [raceLine]],
  [ranges, [courseMarks, distanceMarks]],
  [pins, [pins, badges]],
  [scaleBar, [scaleBar, inset]],
])
const courseStack = atlas.flatMap((layer) => swap.get(layer) ?? [layer])
// The toggled life zones (#295) lie over the relief, ice and water, under the contours;
// they leave water and ice untinted.
courseStack.splice(courseStack.indexOf(water) + 1, 0, zoneOverlay)
// The bedrock (#298) over the zones, on rock and open ground above the trees.
courseStack.splice(courseStack.indexOf(zoneOverlay) + 1, 0, bedrockOverlay)
// Its overthrust and sill (#298) as lines, over the ground and under the borders and roads.
courseStack.splice(courseStack.indexOf(borders), 0, bedrockLines)
// Wildlife (#296): goat cliffs and sightings over the course's marks, under the position and probe.
courseStack.splice(courseStack.indexOf(here), 0, goatCliffLayer, sightingMarks)
// The keyboard's focus on a feature (#300), over everything but the probe.
courseStack.splice(courseStack.indexOf(probe), 0, featureFocus)

export const presets = {
  courseMap: preset(courseStack, { pinMode: 'course' }),
  flightChart: preset(chart(atlas), { pinMode: 'chart' }),
  // The ski minimap's north-up setting (#290): the whole course with the
  // track-up map's course, feature, field and skier layers.
  skiMini: preset(
    [relief, glaciers, water, contours, divide, roads, miniForks, miniLine, miniMarks, miniField, miniSkier],
    { contourLabels: false },
  ),
  // The flight maps (#291, #292, #293) are built in layers/flight-stacks.js.
  flightMini: preset(mini, { pinMode: 'mini', contourLabels: false }),
  flightMiniSmall: preset(miniSmall, { pinMode: 'mini', contourLabels: false, small: true }),
  cockpit: preset(cockpit, { pinMode: 'mini', contourLabels: false, tawsCells: 120 }),
  // The title screen's course card (#287): the course's district, its name and a small inset.
  card: preset([relief, glaciers, water, contours, divide, roads, cardDistrict, cardLine, inset], {
    contourLabels: false,
    card: true,
  }),
}
// The park-wide course picker is the course map's park and district bands.
presets.coursePicker = presets.courseMap
// The ski minimap, track-up (#290): relief, water and ice, the line and what lies
// ahead, with no contours or names. Under skiMini.compact px wide only the
// line, the next two features and the skier, on the plain sheet.
presets.skiTrack = preset([
  relief,
  glaciers,
  water,
  miniTrees,
  miniForks,
  miniLine,
  miniMarks,
  miniField,
  miniSkier,
  miniStrip,
  miniNorth,
])
presets.skiCompact = preset([relief, miniLine, miniMarks, miniSkier, miniNorth], { compact: true })

export function visible(layer, view, state) {
  return (!layer.bands || layer.bands.includes(view.band)) && (!layer.when || layer.when(view, state))
}

// Milliseconds spent drawing maps since the last call, for the performance monitor (#301).
let drawn = 0
export function drawTime() {
  const ms = drawn
  drawn = 0
  return ms
}

// state.track, if given, is a bandTracker() kept by the surface, so its band
// holds steady near a limit.
export function compose(c, view, state, { layers, options }) {
  const began = performance.now()
  c.setTransform(view.pixelWidth / view.w, 0, 0, view.pixelHeight / view.h, 0, 0)
  const s = { ...options, ...state, out: { keys: new Set() } }
  if (s.track) view.band = s.track(view.metresPerPixel)
  for (const layer of layers) if (visible(layer, view, s)) layer.draw(c, view, s)
  drawn += performance.now() - began
  return s.out
}
// The 3D scout's map drape (#294): the course map's contours and slope classes
// on a clear canvas, laid over the terrain.
presets.scoutDrape = preset([contours, slopeOverlay], { contourLabels: true, slopeShare: scene.drape.slope })

// The run map (#299) on the results screen and in replay: the course over the light base with
// the player's track, which draws its own speed key in the page.
import { runTrackLayer } from './layers/track.js'
presets.runMap = preset([relief, glaciers, water, contours, divide, roads, runTrackLayer], {
  contourLabels: false,
})

// The wildlife and forest guides' range maps (#296): the card's ground with the range shaded
// over the relief, or the eagles' flyby stretches over the course line.
presets.guide = preset([relief, rangeOverlay, glaciers, water, contours, divide, cardLine, flybyStretches], {
  contourLabels: false,
  card: true,
})
