// Landing pads on flight maps (#286): each kind its own shape, so they part
// in greyscale. A drop pad is a ring with a centre dot, the destination two
// acid rings, a base an H and a pickup a tick; the chart shows bases and
// pickups too. On the minimap an edge arrow points to an off-screen destination.
import { flightGuide, RING_RADIUS } from '../../flight-sites.js'
import { arrow } from '../draw.js'
import { mark } from '../keys.js'
import { layout } from '../layout.js'
import { legacy } from '../style.js'
import { padSize, symbol } from '../symbols.js'

const KIND = { base: 'pad-base', pickup: 'pad-pickup', drop: 'pad-drop' }

export const pads = {
  name: 'pads',
  when: (view, state) => !!state.air,
  keys: ['pad-target', 'pad-drop', 'pad-base', 'pad-pickup'],
  draw(c, view, state) {
    const { xy, k, w, h } = view
    const { air } = state
    const mini = state.pinMode === 'mini'
    const { sites, stops } = layout(view, state, c)
    const { site, bearing, distance } = flightGuide(air.flight, air.target)
    const radius = Math.max(RING_RADIUS * k, mini ? 4 : 6)
    for (const p of [...stops, ...sites]) {
      if (p === site) continue
      symbol(c, KIND[p.role], ...xy(p.x, p.z), padSize(radius))
      mark(state, KIND[p.role])
    }
    if (sites.has(site)) {
      const [a, b] = xy(site.x, site.z)
      const r = distance * k < 12 ? Math.max(radius, 12) : radius
      symbol(c, 'pad-target', a, b, padSize(r + 4))
      mark(state, 'pad-target')
    } else if (mini && site) {
      const angle = view.angle(bearing)
      const dx = Math.sin(angle),
        dy = -Math.cos(angle)
      const d = Math.min((w / 2 - 11) / Math.abs(dx), (h / 2 - 11) / Math.abs(dy))
      arrow(c, w / 2 + d * dx, h / 2 + d * dy, angle, legacy.acid, 9)
    }
  },
}
