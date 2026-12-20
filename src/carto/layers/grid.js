// The UTM grid lines, spaced to stay at least 66 px apart.
import { W, H, west, north } from '../../terrain.js'
import { stroke } from '../draw.js'
import { mark } from '../keys.js'
import { sheet } from '../style.js'

export const SPACINGS = [50, 100, 250, 500, 1000, 2000, 5000, 10000, 20000, 50000]

export const grid = {
  name: 'grid',
  keys: ['grid'],
  draw(c, { xy, k, w, h }, state) {
    mark(state, 'grid')
    const space = SPACINGS.find((n) => n * k >= 66) ?? 50000
    c.beginPath()
    for (let x = (space - (west % space)) % space; x < W; x += space) {
      const [a] = xy(x, 0)
      c.moveTo(a, 0)
      c.lineTo(a, h)
    }
    for (let z = north % space; z < H; z += space) {
      const [, b] = xy(0, z)
      c.moveTo(0, b)
      c.lineTo(w, b)
    }
    stroke(c, sheet.grid, 1)
  },
}
