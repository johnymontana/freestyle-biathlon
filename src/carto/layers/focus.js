// The keyboard focus on a course feature (#300): the ring the pins and badges use.
import { focusRing } from './districts.js'

export const featureFocus = {
  name: 'feature focus',
  keys: [],
  when: (view, state) => !!state.focusPoint,
  draw(c, view, state) {
    focusRing(c, ...view.xy(state.focusPoint.x, state.focusPoint.z), 13, 13, state)
  },
}
