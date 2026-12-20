// Numbered course pins with leaders to their anchors: the course midpoint on
// the course map, the drop site on flight maps. The label engine places them.
import { dot, label, runNumber, stroke } from '../draw.js'
import { layout, showPins } from '../layout.js'
import { legacy } from '../style.js'

const { acid, ink } = legacy

export const pins = {
  name: 'pins',
  when: showPins,
  draw(c, view, state) {
    const placed = layout(view, state, c).pins
    for (const { anchor, x, y, line } of placed) {
      c.beginPath()
      c.moveTo(...anchor)
      c.lineTo(x, y)
      stroke(c, line.id === state.active ? acid : legacy.white, 1.5)
    }
    const mini = state.pinMode === 'mini'
    for (const { x, y, line, mode } of placed) {
      const selected = line.id === state.active
      dot(
        c,
        x,
        y,
        mode.dot,
        selected ? acid : legacy.pin,
        selected ? legacy.pinSelectedEdge : legacy.pinEdge,
        2,
      )
      c.fillStyle = selected ? ink : legacy.white
      c.font = '700 ' + mode.font + 'px Barlow'
      c.fillText(runNumber(line), x, y + (mini ? 4 : 5))
      if (state.air?.completed?.has(line.id))
        label(c, '✓', x + mode.radius * 0.6, y - mode.radius * 0.4, acid, mode.check)
    }
    // Hit targets for the caller.
    state.out.pins = placed.map(({ x, y, line, mode }) => ({ x, y, line, radius: mode.radius }))
  },
}
