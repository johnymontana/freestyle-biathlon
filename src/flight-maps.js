// The flight maps' surfaces (#291, #292, #293), loaded with the atlas: the HUD
// minimap, the cockpit panel's moving map and the flight chart's data. Each
// surface keeps its own band tracker, raster cache and eased scale.
import { bandTracker } from './carto/bands.js'
import { compose, presets } from './carto/compose.js'
import { flightSpan, flightView, headingUp, clock, routeLegs } from './carto/flight-view.js'
import { heightPyramid } from './carto/heights.js'
import { distance as km, rate } from './carto/units.js'
import { measure } from './carto/layers/flight.js'
import { symbol } from './carto/symbols.js'
import { FAST, ORDINARY } from './flight-motion.js'
import { planRoute } from './flight-route.js'
import { dropFor, flightGuide, sites } from './flight-sites.js'
import { elevation } from './terrain.js'

// Passes the chart letters with their heights (#292).
export const CHART_PASSES = [
  'Logan Pass',
  'Marias Pass',
  'Gunsight Pass',
  'Swiftcurrent Pass',
  'Piegan Pass',
  'Siyeh Pass',
  'Cut Bank Pass',
  'Dawson Pass',
  'Stoney Indian Pass',
  'Brown Pass',
  'Boulder Pass',
]

function surface() {
  return { track: bandTracker(), cache: {}, span: null }
}

// Canvases for the map's rasters (the terrain awareness tint and the chart's height steps).
export const canvasFor = (w, h) =>
  typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(w, h)
    : typeof document === 'object' && document.createElement
      ? Object.assign(document.createElement('canvas'), { width: w, height: h })
      : null

// Eases the scale so the minimap does not jump as speed and distance change.
function ease(s, target, dt = 0.1, still = false) {
  // With reduced motion (#300) the scale holds, then steps by whole octaves.
  if (still) {
    if (s.span == null || Math.abs(Math.log2(target / s.span)) > 0.75)
      s.span = 1500 * 2 ** Math.round(Math.log2(target / 1500))
    return s.span
  }
  s.span =
    s.span == null ? target : s.span * Math.exp((Math.log(target) - Math.log(s.span)) * Math.min(1, dt * 2))
  return s.span
}

function courses(atlas, flight, view) {
  const reach = Math.hypot(view.w, view.h) / (2 * view.k)
  return atlas.courses.filter((line) => {
    const site = dropFor(line.id)
    return Math.hypot(site.x - flight.x, site.z - flight.z) <= reach + line.length + site.offset
  })
}

export function flightMaps(atlas) {
  const mini = surface(),
    cockpit = surface()
  const grid = atlas.courses[0]?.grid
  let chartNames = null
  const base = (s) => ({
    relief: atlas.relief,
    park: atlas.park,
    boundary: atlas.boundary,
    names: atlas.names,
    grid,
    track: s.track,
    cache: s.cache,
    surface: canvasFor,
  })
  return {
    // Builds the height pyramid (about 70 ms) under the flight loading screen
    // rather than in the first frame.
    prepare() {
      if (grid) heightPyramid(grid)
    },
    // The HUD minimap. `up` is the orientation setting, `parked` whether the
    // aircraft stands on a pad; a canvas under 120 CSS px shows the phone set.
    mini(
      canvas,
      { flight, target, completed, path = null, up = 'auto', parked = false, width = 180, dt = 0.1 },
    ) {
      const small = width < 120
      const w = small ? width : 180,
        h = (w * canvas.height) / canvas.width
      const guide = flightGuide(flight, target)
      const span = ease(mini, flightSpan(flight.speed, guide.distance), dt, atlas.still)
      const view = flightView(flight, {
        w,
        h,
        pixelWidth: canvas.width,
        pixelHeight: canvas.height,
        span,
        up: headingUp(up === 'auto' && atlas.still ? 'north' : up, parked),
      })
      const air = { flight, target, completed, path, parked }
      const state = { ...base(mini), courses: courses(atlas, flight, view), active: target, air }
      const out = compose(
        canvas.getContext('2d'),
        view,
        state,
        small ? presets.flightMiniSmall : presets.flightMini,
      )
      return { view, out }
    },
    // The cockpit panel's moving map: heading-up with the aircraft low in the
    // frame, drawn at twice the size of its CSS units so it reads on the panel.
    cockpit(canvas, { flight, target, completed, path = null, dt = 0.2, parked = false }) {
      const w = canvas.width / 2,
        h = canvas.height / 2
      const guide = flightGuide(flight, target)
      const span = ease(cockpit, flightSpan(flight.speed, guide.distance) * 0.8, dt, atlas.still)
      const view = flightView(flight, {
        w,
        h,
        pixelWidth: canvas.width,
        pixelHeight: canvas.height,
        span,
        up: !atlas.still,
        ahead: atlas.still ? 0 : 0.22,
      })
      const air = { flight, target, completed, path, parked }
      const state = { ...base(cockpit), courses: [], active: target, air }
      const out = compose(canvas.getContext('2d'), view, state, presets.cockpit)
      return { view, out }
    },
    // Gazetteer names for the chart: the passes it letters with heights rank first.
    chartNames() {
      if (chartNames) return chartNames
      return (chartNames = atlas.names.map((g) =>
        g.class === 'pass' && CHART_PASSES.includes(g.name)
          ? { ...g, rank: 1, heights: true, elev: grid ? elevation(grid, g.x, g.z) : g.elev }
          : g,
      ))
    },
    // The route the chart shows: the autopilot's, or one planned from here.
    route(flight, target, path) {
      if (path) return path
      const site = dropFor(target)
      if (!site || !flight.ground?.obstacle) return null
      const key = target + ':' + Math.round(flight.x / 250) + ':' + Math.round(flight.z / 250)
      if (this.planned?.key !== key)
        this.planned = { key, points: planRoute(flight.ground, flight, site).points }
      return this.planned.points
    },
    // "27.4 km · 6 legs · 0:46 cruise · 6:31 at 70 m/s".
    summary(path) {
      const legs = routeLegs(path)
      const length = legs.reduce((s, l) => s + l.distance, 0)
      return (
        km(length) +
        ' · ' +
        legs.length +
        (legs.length === 1 ? ' leg' : ' legs') +
        ' · ' +
        clock(length / FAST) +
        ' cruise · ' +
        clock(length / ORDINARY) +
        ' at ' +
        rate(ORDINARY, 0)
      )
    },
    // A ruler's start under a pointer: the aircraft or a pad within `reach` px.
    grab(view, flight, u, v, reach = 16) {
      const points = [{ x: flight.x, z: flight.z, aircraft: true }, ...sites]
      let best = null,
        near = reach
      for (const p of points) {
        const [a, b] = view.xy(p.x, p.z)
        const d = Math.hypot(a - u, b - v)
        if (d < near) {
          near = d
          best = p
        }
      }
      return best
    },
    // The ruler's end: snapped to a pad within `reach` px, else the pointer.
    snap(view, u, v, reach = 14) {
      const at = this.grab(view, { x: NaN, z: NaN }, u, v, reach)
      if (at) return { x: at.x, z: at.z }
      const [x, z] = view.inverse(u, v)
      return { x, z }
    },
    measure,
    // The HUD draws its marks with the maps' symbol family (#286), not Unicode glyphs.
    symbol,
  }
}
