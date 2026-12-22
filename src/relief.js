// The browser side of the map relief (#277): tile canvases and idle-time
// scheduling for the painter in src/carto/layers/relief.js.
import { reliefPainter } from './carto/layers/relief.js'

const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height })

// Calls run(remaining) when the page is idle, or after a short timeout while
// the game renders every frame. Each call works for SLICE ms and at most one
// paint step more, so no frame waits long (#301).
export const SLICE = 7
function schedule(run) {
  const go = () => {
    const end = performance.now() + SLICE
    run(() => end - performance.now())
  }
  if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 40 })
  else setTimeout(go, 16)
}

// park: the vector pack, whose lakes and glaciers replace the raster's.
export const relief = (grid, park) => reliefPainter(grid, { canvas, schedule, park })
