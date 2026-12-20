// The skier's place on the in-race course map. The ski minimap draws its own (mini.js).
import { along, dot } from '../draw.js'
import { mark } from '../keys.js'
import { legacy } from '../style.js'

export const here = {
  name: 'here',
  when: (view, state) => state.distance != null,
  keys: ['here'],
  draw(c, { xy }, state) {
    const { line, distance, lateral } = state
    mark(state, 'here')
    const p = along(line, distance, lateral)
    dot(c, ...xy(p.x, p.z), 7, legacy.here, legacy.white, 3)
  },
}
