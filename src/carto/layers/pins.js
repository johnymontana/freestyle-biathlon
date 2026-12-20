// Numbered course pins with leaders to their anchors: the course midpoint on
// the course map, the drop site on flight maps. The label engine places them.
import { dot, runNumber, stroke } from '../draw.js'
import { mark } from '../keys.js'
import { layout, showPins } from '../layout.js'
import { difficulty, legacy } from '../style.js'
import { symbol } from '../symbols.js'
import { difficultyClass } from '../districts.js'
import { coursePin, focusRing, shapeExtent } from './districts.js'

const { acid, ink } = legacy

// One pin's body and number, also drawn by the map key.
export function pinBody(c, x, y, run, mode, selected = false, mini = false) {
  dot(c, x, y, mode.dot, selected ? acid : legacy.pin, selected ? legacy.pinSelectedEdge : legacy.pinEdge, 2)
  c.fillStyle = selected ? ink : legacy.white
  c.font = '700 ' + mode.font + 'px Barlow'
  c.fillText(run, x, y + (mini ? 4 : 5))
}

// The tick on a pin whose course is done.
export const pinCheck = (c, x, y, mode) =>
  symbol(c, 'check', x + mode.radius * 0.6, y - mode.radius * 0.4 - mode.check * 0.35, mode.check)

export const pins = {
  name: 'pins',
  when: showPins,
  keys: ['pin', 'pin-done', 'pin-easy', 'pin-intermediate', 'pin-advanced', 'pin-expert'],
  draw(c, view, state) {
    const placed = layout(view, state, c).pins
    // The course map (#287): ink leaders on a light halo, difficulty shapes.
    const course = state.pinMode === 'course' && !state.air
    for (const { anchor, x, y, line } of placed) {
      c.beginPath()
      c.moveTo(...anchor)
      c.lineTo(x, y)
      if (course) {
        stroke(c, difficulty.edge, 3.5)
        stroke(c, difficulty.selectedNumber, 1.3)
      } else stroke(c, line.id === state.active ? acid : legacy.white, 1.5)
    }
    const mini = state.pinMode === 'mini'
    for (const { x, y, line, mode } of placed) {
      if (course) {
        // The keyboard focus ring goes under the pin.
        if (state.keyFocus === line.id) {
          const [rx, ry] = shapeExtent(mode.dot, difficultyClass(line))
          focusRing(c, x, y, rx + 6, ry + 6, state)
        }
        c.save()
        mark(state, 'pin-' + coursePin(c, x, y, line, mode, line.id === state.active))
        c.restore()
      } else {
        pinBody(c, x, y, runNumber(line), mode, line.id === state.active, mini)
        mark(state, 'pin')
      }
      if (state.air?.completed?.has(line.id) || (course && state.done?.has(line.id))) {
        pinCheck(c, x, y, mode)
        mark(state, 'pin-done')
      }
    }
    // Hit targets for the caller.
    state.out.pins = placed.map(({ x, y, line, mode }) => ({ x, y, line, radius: mode.radius }))
  },
}
