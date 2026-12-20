// Scale bands (ADR 0048): park, district, valley, course and detail, with
// their floors in metres per pixel from style.js. A layer names the bands it
// shows in; compose() gives each view its band, so layers never test a scale.
import { bands as styleBands, band } from './style.js'

export const BANDS = styleBands.map((b) => b.name)

// A band keeps its name until the scale passes a neighbour's floor by this
// fraction, so a map zoomed near a limit does not flicker between bands.
export const HYSTERESIS = 0.15

// Returns a function from metres per pixel to a band name that remembers the
// last band. Give each map surface its own tracker.
export function bandTracker(margin = HYSTERESIS) {
  let current = null
  return (metresPerPixel) => {
    const next = band(metresPerPixel).name
    if (current && next !== current) {
      const i = BANDS.indexOf(current)
      const floor = styleBands[i].minMetresPerPixel
      const ceiling = i ? styleBands[i - 1].minMetresPerPixel : Infinity
      if (metresPerPixel >= floor * (1 - margin) && metresPerPixel < ceiling * (1 + margin)) return current
    }
    return (current = next)
  }
}

// Today's switches, in pixels per metre. They predate the bands and do not
// fall on band limits, so the layers keep them exactly until the base map
// issues of #273 move each layer onto its bands.
export const LEGACY = Object.freeze({
  // Below this the course map shows every course, numbered pins and the park outline.
  wide: 0.043,
  // Snow tree wells above this, their trunks above `trunks`.
  trees: 0.4,
  trunks: 2,
  // Peak heights under peak names above this.
  peakHeights: 0.11,
})
export const isWide = (view) => view.k < LEGACY.wide
