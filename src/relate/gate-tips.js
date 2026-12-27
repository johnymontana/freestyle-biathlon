// Shows the player what the rivals told them at the start (#455): on the line-up card, which holds the
// countdown, and then over the countdown for a player who had no card or was quick to press Start. The card
// also says who tells them nothing, for a grudge (#457).
// Loaded with the riders' minds. The words are in ./tips.js.
import { GRUDGE, tipLines } from './tips.js'

// The look of a box of lines, also of the results' (./knew-card.js).
const styles = import.meta.env
  ? import.meta.glob('./gate-tips.css', { eager: true, query: '?inline', import: 'default' })[
      './gate-tips.css'
    ]
  : ''

// The least seconds that the lines are on the screen, card and countdown together. They leave as the
// player does, unless they came too late to have been read by then.
export const READING = 5

const HEADING = 'Your rivals say'

// The least pixels between the card and the top of the screen.
const EDGE = 8

export const el = (tag, text = '') => {
  const item = document.createElement(tag)
  item.textContent = text
  return item
}
export const look = () => el('style', styles)
// Empty until the lines come. It takes no room until then, and a screen reader reads them out as they do.
export function region() {
  const box = el('div')
  box.className = 'gateTips'
  box.setAttribute('role', 'status')
  return box
}
// heading: an element.
export function fill(box, heading, lines) {
  const list = el('ul')
  // A distance stays on one row with its unit.
  list.append(...lines.map((line) => el('li', line.text.replace(/(\d) (m|km|ft|mi)\b/g, '$1\u00a0$2'))))
  box.replaceChildren(heading, list)
}

// field: the heat's minds (./minds.js). hud and panel: the elements that hold the countdown and the card.
export function gateTips({ field, heat, hud, panel }) {
  const { course } = heat.player.race
  const gone = new AbortController()
  const over = region()
  hud.append(look(), over)
  const style = over.previousSibling
  let card = null
  let lines = null
  let drawn = false
  let asked = false
  let kept = false
  let seen = 0

  function close() {
    gone.abort()
    style.remove()
    over.remove()
    // The results have the panel next.
    panel.style.removeProperty('--lift')
  }
  async function read() {
    asked = true
    const rows = await field.tips()
    if (rows) lines = tipLines(rows, { course, riders: heat.riders })
  }

  // The card grows upwards as far as there is room, so that Start stays under a finger about to press it.
  function lift() {
    // Unrounded, as the height after it: half of what is off here moves Start.
    const before = panel.getBoundingClientRect().height
    if (lines.length) fill(card, el('small', HEADING), lines)
    for (const id of field.silent) {
      const line = el('small', GRUDGE)
      line.className = 'stance'
      panel.querySelector(`.lineupCard [data-rider="${id}"]`)?.append(line)
    }
    const { top, height } = panel.getBoundingClientRect()
    const by = Math.min(height - before, 2 * (top - EDGE))
    panel.style.setProperty('--lift', Math.max(0, by) + 'px')
  }
  // The room is another once the screen is turned.
  addEventListener('resize', () => panel.style.removeProperty('--lift'), { signal: gone.signal })

  return {
    // Once a frame while the game runs. waiting: the card holds the countdown. phase: the player's.
    // dt: the frame's seconds.
    frame(waiting, phase, dt) {
      if (gone.signal.aborted) return
      if (waiting) {
        if (!card) panel.querySelector('.courseCard')?.after((card = region()))
        field.gather()
      }
      if (field.told && !asked) read().catch((error) => console.warn('No tips to show', error))
      // Fetched for the results (./knew-card.js), which say so if it fails: here the engine is idle, and at
      // the finish its answer would wait for the page.
      if (field.settled && !kept) {
        kept = true
        field.knowledge().catch(() => {})
      }
      if (!lines) return
      if (waiting && !drawn) {
        drawn = true
        lift()
      }
      if (!lines.length) return
      if (!waiting && !over.firstChild) {
        // Read out once, on the card or here.
        if (card?.firstChild) over.removeAttribute('role')
        fill(over, el('small', HEADING), lines)
      }
      seen += dt
      if (!waiting && phase !== 'count' && seen >= READING) close()
    },
    close,
  }
}
