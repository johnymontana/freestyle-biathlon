// Replay only. The rider picker, playhead and sampled poses suffice even after every
// graph has closed. Never advance a cursor here: a seek can run in either direction.
import { lateralOf } from '../race.js'
import { reasonText } from '../relate/reasons.js'
import { snowMarkers } from '../relate/snow-markers.js'

const css = import.meta.env
  ? import.meta.glob('./thoughts.css', { eager: true, query: '?inline', import: 'default' })['./thoughts.css']
  : ''

function nearest(state) {
  const x = lateralOf(state)
  let best = Infinity
  let rider
  for (const s of state.rivals ?? []) {
    if (!s || s.far) continue
    const distance = (s.d - state.d) ** 2 + (s.lateral - x) ** 2
    if (distance < best) {
      best = distance
      rider = s.id
    }
  }
  return rider
}

// The follower ignores piste lane targets while riding a fork. Sample at
// adoption so seeking past the exit cannot turn a skipped aim into a caption.
// Cache per recorded row without changing the tape or its steering inputs.
const onFork = new WeakMap()
function ignoredLane(tape, row, path, t) {
  if (path?.[1]?.label !== 'Belief') return false
  if (!onFork.has(row)) {
    const track = tape.rivals.find((r) => r.id === row.rider)
    onFork.set(row, !!(track && tape.sampleRival(track, t)?.line))
  }
  return onFork.get(row)
}

export function thoughtAt(tape, state, t, selected) {
  const rider = selected || nearest(state)
  if (!rider) return null
  // Intents retain their heat times for re-racing. Reasons use tape seconds.
  const offset = tape.heatOffset ?? 0
  const clock = t + offset
  const it = tape.intents.findLast((row) => row.rider === rider && row.t <= clock)
  const intent =
    it?.tactic && clock < it.expiry && !ignoredLane(tape, it, it.because, it.t - offset) ? it : null
  const last = tape.reasons.findLast((row) => row.rider === rider && row.t <= t && t - row.t < 3)
  const reason = last && !ignoredLane(tape, last, last.path, last.t) ? last : undefined
  const name = tape.names[tape.riders.indexOf(rider)] ?? rider
  return { name, intent, reason }
}

export function replayThoughts(root, view) {
  const element = (parent, tag) => {
    const el = root.ownerDocument.createElement(tag)
    parent.append(el)
    return el
  }
  const panel = element(root, 'aside')
  panel.id = 'replayThoughts'
  element(panel, 'style').textContent = css
  const button = element(panel, 'button')
  button.textContent = 'Thoughts'
  button.title = 'Toggle thoughts (T) · Pick a rider to follow their plan'
  const card = element(panel, 'div')
  card.hidden = true
  const title = element(card, 'strong')
  const plan = element(card, 'span')
  const caption = element(card, 'span')
  const set = (el, text) => {
    if (el.textContent !== text) el.textContent = text
  }
  function toggle() {
    view.showThoughts = !view.showThoughts
    view.frozen = false
  }
  button.onclick = toggle

  // Own the replay marker separately from any paused inspector's live snow layer.
  const race = { course: view.tape.course }
  let marker, spot
  function draw(world) {
    const { tape, state, position, showThoughts } = view
    const choice = view.picker?.value
    const selected = choice && choice !== 'auto'
    const rider = choice === 'auto' ? view.followed : choice
    const thought = showThoughts && thoughtAt(tape, state, position, rider)
    const { name, intent, reason } = thought || {}
    button.setAttribute('aria-pressed', !!showThoughts)
    card.hidden = !thought || !(selected || reason)
    if (!card.hidden) {
      set(title, name + (intent ? ' · ' + intent.tactic : reason ? '' : ' · No active plan'))
      // The selected plan can change during a caption's three seconds.
      const why = selected && intent?.because ? reasonText(intent.because) : ''
      set(plan, why !== reason?.text ? why : '')
      set(caption, reason?.text ?? '')
      if (reason) caption.style.opacity = Math.min(1, (reason.t + 3 - position) * 2)
    }
    if (reason || spot) {
      race.d = state.d
      marker ??= snowMarkers({ race, raceObjects: world.raceObjects })
      if (spot !== reason) {
        spot = reason
        marker.highlight(spot)
      } else marker.draw(race.d)
    }
  }
  return {
    draw,
    toggle,
    close() {
      marker?.dispose()
      panel.remove()
    },
  }
}
