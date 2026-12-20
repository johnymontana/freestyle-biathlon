// Snow tree wells on the chosen course, with trunks at the closest zoom.
import { LEGACY, isWide } from '../bands.js'
import { dot } from '../draw.js'
import { mark } from '../keys.js'
import { legacy } from '../style.js'

export const trees = {
  name: 'trees',
  when: (view, { line }) => !isWide(view) && !!line.snow && view.k > LEGACY.trees,
  keys: ['tree-well'],
  draw(c, { xy, k, w, h }, state) {
    const { line } = state
    for (const t of line.snow.trees) {
      const [a, b] = xy(t.wx, t.wz)
      if (a > 0 && b > 0 && a < w && b < h) mark(state, 'tree-well')
      dot(c, a, b, Math.max(2, t.radius * k), legacy.tree, legacy.treeEdge, 1)
      if (k > LEGACY.trunks) dot(c, a, b, t.trunk * k, legacy.trunk, legacy.trunkEdge, 1)
    }
  },
}
