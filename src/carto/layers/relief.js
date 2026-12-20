// The ground: a dark sheet under the shaded relief tiles. The painter comes
// from src/relief.js, which owns the canvases; this layer only calls it with
// the view. It then sets the stroke and text defaults the layers above use.
import { legacy } from '../style.js'

export const relief = {
  name: 'relief',
  draw(c, { xy, k, w, h }, state) {
    c.fillStyle = legacy.ink
    c.fillRect(0, 0, w, h)
    state.relief?.(c, xy, k, w, h)
    c.lineJoin = c.lineCap = 'round'
    c.textAlign = 'center'
  },
}
