// NPS trails, dashed, and the trail section picked in the explore menu.
import { isWide } from '../bands.js'
import { route, stroke } from '../draw.js'
import { legacy } from '../style.js'

export const trails = {
  name: 'trails',
  when: (view, state) => !!state.showTrails,
  draw(c, view, { tracks }) {
    const { xy, k, w, h, x, z } = view
    const wide = isWide(view)
    for (const t of tracks) {
      if (
        !t.pts.some(
          (p) => Math.abs((p[0] - x) * k) < w * 0.52 + 35 && Math.abs((p[1] - z) * k) < h * 0.52 + 35,
        )
      )
        continue
      c.beginPath()
      for (const v of t.pts) c.lineTo(...xy(...v))
      stroke(c, wide ? legacy.trailWide : legacy.trail, wide ? 0.84 : 1.6, [4, 5])
    }
  },
}

export const explored = {
  name: 'explored trail',
  when: (view, state) => !!state.trail,
  draw(c, { xy }, { trail }) {
    route(c, xy, trail, 3.5, trail.length, legacy.explored)
  },
}
