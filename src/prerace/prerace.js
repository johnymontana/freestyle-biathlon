import { cast } from '../rivals/personas.js'
import { courseCard, lineupCard, riderCards, YOU } from './cards.js'
import './prerace.css'

// The pre-race flow of a Quick Run (#185): the rider select before the course loads, then the
// course and line-up card over the start grid, which holds the countdown until the player starts.
// Both are panels, so keys, the pad and touch reach them as any menu: the cards are the panel's
// own buttons. Enter, A or a tap on the first action goes on at once.

// The rider the player last chose, saved in the browser.
export const RIDER_KEY = 'glacier.rider.v1'

// The persona with this id, or null for the player's own kit or an id the cast no longer has.
export const personaOf = (id) => cast.find((p) => p.id === id) ?? null

export function savedRider(storage = globalThis.localStorage) {
  try {
    return personaOf(storage?.getItem(RIDER_KEY))?.id ?? null
  } catch {
    return null
  }
}
export function saveRider(id, storage = globalThis.localStorage) {
  try {
    if (id) storage?.setItem(RIDER_KEY, id)
    else storage?.removeItem(RIDER_KEY)
  } catch {
    // Storage may be blocked; the choice lasts for this run only.
  }
}

// panel(kicker, title, html, actions): main's panel. el: the panel element. chosen: a persona id,
// or null. onRide(id): ride as that rider. onBack(): leave. seams(p): see cards.js.
export function riderSelect({ panel, el, chosen, onRide, onBack, seams }) {
  const name = (id) => (personaOf(id) ?? YOU).short
  panel('Quick Run', 'Choose your rider', riderCards(cast, chosen, seams), [
    ['Ride as ' + name(chosen), () => onRide(chosen)],
    ['Main menu', onBack],
  ])
  for (const card of el.querySelectorAll(':scope > .riderCard'))
    card.onclick = () => onRide(card.dataset.rider || null)
  // The primary action rides as the chosen rider; focus starts there, so Enter rides at once.
}

// The course and line-up card. heat: the run's heat; rider: the persona the player rides as, or
// null; par: seconds or null; event: the event's name; time: formats seconds. onStart(): the
// countdown may begin. Returns { active, key(code), close() }.
export function lineupHold({ panel, heat, rider, par, event, time, onStart, stance }) {
  let open = true
  const start = () => {
    if (!open) return
    open = false
    onStart()
  }
  const course = heat.player.race.course
  panel(
    'Quick Run · ' + event,
    'The line-up',
    courseCard(course, { par, event, time }) + lineupCard(heat.riders, heat.player, rider, stance),
    [['Start', start]],
  )
  return {
    get active() {
      return open
    },
    // Escape skips the card as Start does; the panel's own button takes Enter.
    key(code) {
      if (!open || code !== 'Escape') return false
      start()
      return true
    },
    close() {
      open = false
    },
  }
}
