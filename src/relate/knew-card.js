// The results' card of who knew of the ice and wells that the player skied over (#456). Loaded with the
// riders' minds. The words are in ./who-knew.js, and the look is that of the tips at the start.
import { fill, look, region } from './gate-tips.js'
import { ridden } from './ridden.js'
import { knewLines } from './who-knew.js'

const HEADING = 'Who knew?'
// How many ms after the card a screen reader gets its text.
const READ_OUT = 100

// Asked as the player finishes, when the tape has all of their race. The rows are here since the start
// (./gate-tips.js), or if the start cut the riders' talk off the worker reads them while the page looks at
// the tape. The results come seconds later, or on a skip as soon as the field is home. They do not wait, so
// lines that are not in by then stay out until the panel is drawn again: nothing moves on a screen in use.
// field: the heat's minds (./minds.js).
export function whoKnew({ field, heat, tape }) {
  let lines = []
  let read = false
  async function ask() {
    const { id: player } = heat.player
    const [rows, places] = await Promise.all([field.knowledge(), ridden(tape, heat.events, player)])
    if (rows) lines = knewLines(places, rows, { course: tape.course, riders: heat.riders, player })
  }
  // A card less is no reason to hold up the finish.
  const ready = ask().catch((error) => console.warn('Nothing to say of who knew', error))
  return {
    // Settles once the lines are in, or there are none.
    ready,
    get lines() {
      return lines
    },
    // Puts the card after `table`, the standings of a results panel just drawn.
    show(table) {
      if (!lines.length || !table) return
      const card = region()
      fill(card, HEADING, lines)
      if (read) card.removeAttribute('role')
      else {
        // Read out once: a panel drawn again has the lines as plain text. A status is read out when text
        // comes into it, not with what it brings along, so the same text goes in again.
        read = true
        for (const part of card.children) part.setAttribute('aria-hidden', 'true')
        setTimeout(() => fill(card, HEADING, lines), READ_OUT)
      }
      table.after(look(), card)
    },
  }
}
