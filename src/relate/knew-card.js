// The results' card of who knew of the ice and wells that the player skied over (#456). Loaded with the
// riders' minds. The words are in ./who-knew.js, and the look is that of the tips at the start.
import { el, fill, look, region } from './gate-tips.js'
import { ridden } from './ridden.js'
import { knewLines } from './who-knew.js'

const HEADING = 'Who knew?'
// How many ms after the card a screen reader gets its text.
const READ_OUT = 100
// How many ms after the results the lines may still come. Nobody has aimed at a button by then, and later
// nothing may move under a finger.
const LATE = 300
// The page reads the tape for SLICE ms at a time and then leaves the finish camera APART ms. In one go it
// took a slow device up to 50 ms, in the very frame in which the player crosses the line.
const SLICE = 3
const APART = 16

// Asked as the player finishes, when the tape has all of their race. The rows are here since the start
// (./gate-tips.js), or if the start cut the riders' talk off the worker reads them meanwhile. The results
// come seconds later, or on a skip as soon as the field is home. Then what is left of the tape is read at
// once. They do not wait for the rows: lines that are later than LATE are never shown.
// field: the heat's minds (./minds.js).
export function whoKnew({ field, heat, tape }) {
  let lines = []
  let read = false
  let settled = false
  // The panel's place for the card while the lines are awaited, and what ends the wait.
  let awaited = null
  let timer = 0
  // Has the rest of the tape read now.
  let hurry = () => {}
  const { id: player } = heat.player
  async function places() {
    const parts = ridden(tape, heat.events, player)
    for (;;) {
      const ms = await new Promise((resolve) => {
        hurry = () => resolve(Infinity)
        setTimeout(resolve, APART, SLICE)
      })
      // The player has left.
      if (field.closed) return null
      const until = performance.now() + ms
      do {
        const { done, value } = parts.next()
        if (done) return value
      } while (performance.now() < until)
    }
  }
  async function ask() {
    const [rows, met] = await Promise.all([field.knowledge(), places()])
    if (rows && met && !settled)
      lines = knewLines(met, rows, { course: tape.course, riders: heat.riders, player })
  }
  function settle() {
    settled = true
    clearTimeout(timer)
    // A panel may have gone while its lines were awaited.
    if (awaited?.isConnected) draw(awaited)
    awaited = null
  }
  // Puts the card after `table`.
  function draw(table) {
    if (!lines.length) return
    const card = region()
    const write = () => fill(card, el('h3', HEADING), lines)
    write()
    if (read) card.removeAttribute('role')
    else {
      // Read out once: a panel drawn again has the lines as plain text. A status is read out when text
      // comes into it, not with what it brings along, so the same text goes in again.
      read = true
      for (const part of card.children) part.setAttribute('aria-hidden', 'true')
      setTimeout(write, READ_OUT)
    }
    table.after(look(), card)
  }
  // A card less is no reason to hold up the finish.
  const ready = ask()
    .catch((error) => console.warn('Nothing to say of who knew', error))
    .then(settle)
  return {
    // Settles once the lines are in, or there are none.
    ready,
    get lines() {
      return lines
    },
    // table: the standings of a results panel just drawn.
    show(table) {
      if (!table) return
      if (settled) return draw(table)
      hurry()
      awaited = table
      timer ||= setTimeout(() => {
        awaited = null
        settle()
      }, LATE)
    },
  }
}
