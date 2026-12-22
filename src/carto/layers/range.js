// The guides' range maps (#296): a species' or tree form's range from ranges.js, shaded in
// three steps of one hue over the relief, and for the eagles their two flyby stretches on the
// course. state.range is { at(x, z, west), tree } or { flybys: [{ from, to, chance }] }.
// Sampled every wildlife.range.step CSS pixels into a small canvas drawn over the map.
import { mark } from '../keys.js'
import { rgb, wildlife } from '../style.js'
import { stepOf } from '../ranges.js'

export const RANGE_KEYS = ['range-animal', 'range-tree', 'flyby']
const style = wildlife.range

// The step (0 to 3) of each sample of a w by h view, row by row, and the sample spacing.
export function rangeSamples(view, at, westOf = () => false) {
  const s = style.step
  const nx = Math.ceil(view.w / s),
    ny = Math.ceil(view.h / s)
  const steps = new Uint8Array(nx * ny)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const [x, z] = view.inverse((i + 0.5) * s, (j + 0.5) * s)
      const v = at(x, z, westOf(x, z))
      steps[j * nx + i] = v < 0 ? 0 : stepOf(v)
    }
  return { nx, ny, s, steps }
}

export const rangeOverlay = {
  name: 'range',
  keys: RANGE_KEYS.slice(0, 2),
  when: (view, state) => !!state.range?.at && !!state.makeCanvas,
  draw(c, view, state) {
    const { nx, ny, s, steps } = rangeSamples(view, state.range.at, state.westOf)
    const canvas = state.makeCanvas(nx, ny)
    const g = canvas.getContext('2d')
    const image = g.createImageData?.(nx, ny)
    if (image) {
      const [r, gg, b] = rgb(state.range.tree ? style.tree : style.animal)
      for (let o = 0; o < nx * ny; o++) {
        if (!steps[o]) continue
        image.data.set([r, gg, b, Math.round(style.alpha[steps[o] - 1] * 255)], o * 4)
      }
      g.putImageData(image, 0, 0)
    }
    c.save()
    c.imageSmoothingEnabled = true
    c.drawImage(canvas, 0, 0, nx * s, ny * s)
    c.restore()
    mark(state, state.range.tree ? 'range-tree' : 'range-animal')
  },
}

// The eagles' flyby stretches, as wide bands along the course line, opaque by their chance.
export const flybyStretches = {
  name: 'flybys',
  keys: ['flyby'],
  when: (view, state) => !!state.range?.flybys && !!state.line,
  draw(c, view, state) {
    const { line } = state
    const f = wildlife.flyby
    c.save()
    c.lineCap = 'round'
    for (const leg of state.range.flybys) {
      c.beginPath()
      for (let d = leg.from; d <= Math.min(leg.to, line.length); d += 4) {
        const p = line.at(d)
        const [u, v] = view.xy(p.x, p.z)
        if (d === leg.from) c.moveTo(u, v)
        else c.lineTo(u, v)
      }
      c.strokeStyle = f.casing
      c.lineWidth = f.width + 2
      c.stroke()
      c.globalAlpha = 0.25 + 0.75 * leg.chance
      c.strokeStyle = f.colour
      c.lineWidth = f.width
      c.stroke()
      c.globalAlpha = 1
    }
    c.restore()
    mark(state, 'flyby')
  },
}
