import { height } from '../carto/units.js'
import { gap } from '../heat.js'
import { ordinal } from '../rivals/standings.js'
import { BEHIND_MOST, behindArrows, crewColour, rangeSplit } from './field.js'
import { chips } from './readouts.js'
import './field.css'

// The HUD's view of the field (#184): screen-edge arrows for riders close behind, every rider on
// the progress bar, the readout at each range exit and the chip row from ./readouts.js. Builds
// its own elements inside the HUD, so index.html only holds the containers' places.

// Seconds the range readout stays up after the player leaves a range.
const SPLIT_SHOWS = 5

function el(tag, className, parent) {
  const node = document.createElement(tag)
  if (className) node.className = className
  parent?.append(node)
  return node
}

// hud: the #hud element. run: from src/rivals/run.js.
export function fieldHud(hud, run) {
  const riders = run.rivals
  const progress = hud.querySelector('#progress')
  const dots = riders.map((rider) => {
    const dot = el('i', 'rider', progress)
    dot.style.setProperty('--crew', crewColour(rider.persona))
    dot.title = rider.name
    return dot
  })
  const behind = el('div', 'behind', hud)
  behind.setAttribute('aria-hidden', 'true')
  const arrows = Array.from({ length: BEHIND_MOST }, () => {
    const a = el('div', 'arrow', behind)
    a.hidden = true
    return a
  })
  const row = el('div', 'readouts', hud.querySelector('.score'))
  const split = el('small', 'split', hud.querySelector('.score'))
  split.hidden = true
  let splitUntil = -Infinity
  let phase = null
  let chipText = ''
  const states = riders.map((r) => r.race)
  return {
    // The rivals' live states, for the minimap.
    others() {
      return riders.map((rider) => ({
        d: rider.race.d,
        lateral: rider.race.lateral,
        colour: crewColour(rider.persona),
      }))
    },
    draw(r, clock, range) {
      const length = r.course.length
      dots.forEach((dot, i) => {
        dot.style.left = (100 * Math.min(states[i].d, length)) / length + '%'
      })
      const list = range || r.phase === 'count' ? [] : behindArrows(r, states)
      arrows.forEach((a, k) => {
        const arrow = list[k]
        a.hidden = !arrow
        if (!arrow) return
        const rider = riders[arrow.i]
        a.style.setProperty('--crew', crewColour(rider.persona))
        a.style.setProperty('--side', arrow.side.toFixed(3))
        a.style.setProperty('--size', arrow.size.toFixed(3))
        a.style.setProperty('--order', Math.round(arrow.side * 10))
        a.textContent = height(arrow.gap)
        a.title = rider.name
        a.classList.toggle('closing', arrow.closing > 0.5)
      })
      const s = phase === 'range' && r.phase === 'leaving' ? rangeSplit(run.heat, gap) : null
      if (s) {
        const lines = [
          'Range ' + r.next + ' · ' + ordinal(s.place),
          s.place === 1
            ? 'Leading'
            : s.behind != null
              ? '+' + s.behind.toFixed(1) + ' s to 1st'
              : 'Chasing 1st',
          s.held ? '+' + s.held.toFixed(1) + ' s hold' : 'Clean',
        ]
        split.replaceChildren(
          ...lines.map((text) => {
            const line = el('span')
            line.textContent = text
            return line
          }),
        )
        splitUntil = clock + SPLIT_SHOWS
      }
      phase = r.phase
      split.hidden = !(clock < splitUntil)
      const list2 = chips(r, run)
      const text = list2.map((c) => c.id + c.text).join('|')
      if (text !== chipText) {
        chipText = text
        row.replaceChildren(
          ...list2.map((c) => {
            const chip = el('span', 'chip' + (c.tone ? ' ' + c.tone : ''))
            chip.textContent = c.text
            return chip
          }),
        )
      }
    },
    dispose() {
      for (const dot of dots) dot.remove()
      behind.remove()
      row.remove()
      split.remove()
    },
  }
}
