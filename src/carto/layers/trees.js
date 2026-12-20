// Snow tree wells on the chosen course, with trunks at the closest zoom.
import { LEGACY, isWide } from '../bands.js'
import { dot } from '../draw.js'
import { legacy } from '../style.js'

export const trees = {
  name: 'trees',
  when: (view, { line }) => !isWide(view) && !!line.snow && view.k > LEGACY.trees,
  draw(c, { xy, k }, { line }) {
    for (const t of line.snow.trees) {
      const [a, b] = xy(t.wx, t.wz)
      dot(c, a, b, Math.max(2, t.radius * k), legacy.tree, legacy.treeEdge, 1)
      if (k > LEGACY.trunks) dot(c, a, b, t.trunk * k, legacy.trunk, legacy.trunkEdge, 1)
    }
  },
}
