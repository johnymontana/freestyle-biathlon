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
// The least height of the riders' list, two rows, in pixels.
const ROWS = 64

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
    drop()
  }
  async function read() {
    asked = true
    const rows = await field.tips()
    if (rows) lines = tipLines(rows, { course, riders: heat.riders })
  }

  // The card grows upwards, so that Start stays under a finger about to press it. Where there is no room
  // above for all of it, the riders scroll in fewer rows, and on the smallest screens the whole card does.
  function lift() {
    if (!lines.length && !field.silent.length) return
    const list = panel.querySelector('.lineupCard')
    // Unrounded, as the height after it: half of what is off here moves Start.
    const before = panel.getBoundingClientRect()
    const content = () =>
      panel.getBoundingClientRect().height + Math.max(0, panel.scrollHeight - panel.clientHeight)
    const old = content()
    if (lines.length) fill(card, el('small', HEADING), lines)
    for (const id of field.silent) {
      const line = el('small', GRUDGE)
      line.className = 'stance'
      list.querySelector(`[data-rider="${id}"]`)?.append(line)
    }
    const room = Math.max(before.height, before.bottom - EDGE)
    const over = Math.ceil(content() - Math.max(old, room))
    if (over > 0) list.style.maxHeight = Math.max(ROWS, list.getBoundingClientRect().height - over) + 'px'
    const height = Math.min(panel.getBoundingClientRect().height, room)
    panel.style.setProperty('--tall', height + 'px')
    panel.style.setProperty('--lift', height - before.height + 'px')
  }
  function drop() {
    panel.style.removeProperty('--tall')
    panel.style.removeProperty('--lift')
  }
  // The room is another once the screen is turned.
  const turned = () => {
    drop()
    panel.querySelector('.lineupCard')?.style.removeProperty('max-height')
  }
  addEventListener('resize', turned, { signal: gone.signal })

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
