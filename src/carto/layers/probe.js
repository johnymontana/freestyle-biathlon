// The survey probe: the point under the pointer or the profile cursor.
import { dot } from '../draw.js'
import { legacy } from '../style.js'

export const probe = {
  name: 'probe',
  when: (view, state) => !!state.probe,
  draw(c, { xy }, { probe }) {
    dot(c, ...xy(...probe), 4, legacy.bright)
  },
}
