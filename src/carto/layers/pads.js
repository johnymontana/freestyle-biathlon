// Landing pads on flight maps: a ring per visible drop site, a double ring
// on the destination, and on the minimap an edge arrow toward it when off-screen.
import { flightGuide, RING_RADIUS } from '../../flight-sites.js'
import { arrow, dot } from '../draw.js'
import { layout } from '../layout.js'
import { legacy } from '../style.js'

export const pads = {
  name: 'pads',
  when: (view, state) => !!state.air,
  draw(c, view, state) {
    const { xy, k, w, h } = view
    const { air } = state
    const mini = state.pinMode === 'mini'
    const { sites } = layout(view, state, c)
    const { site, bearing, distance } = flightGuide(air.flight, air.target)
    const radius = Math.max(RING_RADIUS * k, mini ? 4 : 6)
    for (const p of sites) {
      if (p !== site) dot(c, ...xy(p.x, p.z), radius, legacy.pad, legacy.white)
    }
    if (sites.has(site)) {
      const [a, b] = xy(site.x, site.z)
      const r = distance * k < 12 ? Math.max(radius, 12) : radius
      dot(c, a, b, r + 4, legacy.pad, legacy.acid)
      dot(c, a, b, r, legacy.pad, legacy.acid)
    } else if (mini && site) {
      const angle = view.angle(bearing)
      const dx = Math.sin(angle),
        dy = -Math.cos(angle)
      const d = Math.min((w / 2 - 11) / Math.abs(dx), (h / 2 - 11) / Math.abs(dy))
      arrow(c, w / 2 + d * dx, h / 2 + d * dy, angle, legacy.acid, 9)
    }
  },
}
