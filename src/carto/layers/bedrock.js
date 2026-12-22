// The bedrock overlay (#298): the stone layer's four rock families as soft
// tints on rock and open ground above the treeline, in the five regions that
// have the layer (bedrock.js). Each region is drawn once into a canvas at
// bedrock.cell metres and kept per tile.
import { BEDROCK_KEYS, bedrockImage } from '../bedrock.js'
import { mark } from '../keys.js'
import { paletteKey } from '../palette.js'

const kept = new WeakMap()
function regionCanvas(tile, grid, west, makeCanvas) {
  const hit = kept.get(tile)
  if (hit?.palette === paletteKey()) return hit
  const image = bedrockImage(tile, grid, west)
  const canvas = makeCanvas(image.w, image.h)
  const g = canvas.getContext('2d')
  const target = g.createImageData?.(image.w, image.h)
  if (target) {
    target.data.set(image.data)
    g.putImageData(target, 0, 0)
  }
  const out = { canvas, ...image, data: null, palette: paletteKey() }
  kept.set(tile, out)
  return out
}

export const bedrockOverlay = {
  name: 'bedrock',
  keys: BEDROCK_KEYS,
  when: (view, state) =>
    !!state.layers?.bedrock &&
    !!state.stone?.length &&
    !!state.line?.grid &&
    !!state.makeCanvas &&
    !!state.westOf &&
    !state.air,
  draw(c, view, state) {
    const [l, t] = view.inverse(0, 0),
      [r, b] = view.inverse(view.w, view.h)
    const [ox, oy] = view.xy(0, 0),
      [ax, ay] = view.xy(1, 0),
      [bx, by] = view.xy(0, 1)
    c.save()
    c.transform(ax - ox, ay - oy, bx - ox, by - oy, ox, oy)
    c.imageSmoothingEnabled = true
    for (const tile of state.stone) {
      const size = tile.w * tile.step
      if (tile.x > r || tile.x + size < l || tile.z > b || tile.z + size < t) continue
      const g = regionCanvas(tile, state.line.grid, state.westOf, state.makeCanvas)
      c.drawImage(g.canvas, g.x, g.z, g.w * g.step, g.h * g.step)
      for (const k of g.seen) mark(state, BEDROCK_KEYS[k])
    }
    c.restore()
  },
}
