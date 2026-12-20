// NPS trails, dashed red-brown at the band's trail weight (none at the park
// band), and the trail section picked in the explore menu.
import { route, stroke } from '../draw.js'
import { human, legacy, weights } from '../style.js'

export const trails = {
  name: 'trails',
  when: (view, state) => !!state.showTrails && weights[view.band].trail > 0,
  draw(c, view, { tracks }) {
    const { xy, k, w, h, x, z } = view
    for (const t of tracks) {
      if (
        !t.pts.some(
          (p) => Math.abs((p[0] - x) * k) < w * 0.52 + 35 && Math.abs((p[1] - z) * k) < h * 0.52 + 35,
        )
      )
        continue
      c.beginPath()
      for (const v of t.pts) c.lineTo(...xy(...v))
      stroke(c, human.trail, weights[view.band].trail, [4, 4])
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
