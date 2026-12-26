// The results' card of who knew of the ice and wells that the player skied over (#456). Loaded with the
// riders' minds. The words are in ./who-knew.js, and the look is that of the tips at the start.
import { fill, look, region } from './gate-tips.js'
import { ridden } from './ridden.js'
import { knewLines } from './who-knew.js'

// How many ms after the card the page gives a screen reader its text. A live region reads out what is
// added to it, not what it comes with.
const READ_OUT = 100

// Asked as the player finishes: the tape has all of their race, and the paddock is open until the heat is
// left. The results come seconds later, or on a skip as soon as the field is home. They do not wait, so
// lines that are not in by then stay out until the panel is drawn again: nothing moves on a screen in use.
// field: the heat's minds (./minds.js).
export function whoKnew({ field, heat, tape }) {
  let lines = []
  let read = false
  async function ask() {
    const { id: player } = heat.player
    const places = ridden(tape, heat.events, player)
    const rows = places.length ? await field.knowledge(places) : null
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
      fill(card, 'Who knew?', lines)
      if (read) card.removeAttribute('role')
      else {
        // Read out once: a panel drawn again has the lines as plain text.
        read = true
        const parts = [...card.children]
        for (const part of parts) part.setAttribute('aria-hidden', 'true')
        setTimeout(() => parts.forEach((part) => part.removeAttribute('aria-hidden')), READ_OUT)
      }
      table.after(look(), card)
    },
  }
}
