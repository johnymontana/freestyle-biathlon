// Moving things on a course: the skier's place on the in-race course map, and
// on the ski minimap the rest of the heat's field and the player.
import { along, dot } from '../draw.js'
import { legacy } from '../style.js'

export const here = {
  name: 'here',
  when: (view, state) => state.distance != null,
  draw(c, { xy }, { line, distance, lateral }) {
    const p = along(line, distance, lateral)
    dot(c, ...xy(p.x, p.z), 7, legacy.here, legacy.white, 3)
  },
}

// others: the rest of a heat's field as { d, lateral, colour }, drawn under the player (#184).
export const field = {
  name: 'field',
  draw(c, { xy }, { line: l, others = [] }) {
    for (const o of others) {
      const q = along(l, Math.min(o.d, l.length), o.lateral)
      dot(c, ...xy(q.x, q.z), 7, o.colour, legacy.skiRival, 2)
    }
  },
}

export const skier = {
  name: 'skier',
  draw(c, { xy }, { line, distance, lateral }) {
    const p = along(line, distance, lateral)
    dot(c, ...xy(p.x, p.z), 10, legacy.skier, legacy.white, 4)
  },
}
