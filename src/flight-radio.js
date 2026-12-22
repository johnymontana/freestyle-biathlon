import { gradeFor } from './flight-grades.js'
import { handlingScale } from './flight-rules.js'
import { rateNumber } from './carto/units.js'
import { dropFor } from './flight-sites.js'
import { STAKE_GRADE } from './flight-whiteout.js'
import { calls, clock, side, spoken } from './flight-lines.js'

// The guide on the radio (#353): at most one caption at a time from the state of the flight. Pure
// rules with no DOM or sound. One call every GAP seconds, each at most TWICE a leg, and none in a
// frame that shows a warning.
const GAP = 8,
  TWICE = 2,
  HOLD = 5 // seconds a caption stays up

// A site's graded wind under the flight's Handling: mean and gust in m/s, and where it blows from.
export function padWind(flight, site) {
  const { mean, gust } = gradeFor(site.id).wind
  const k = handlingScale[flight.handling] ?? 1
  return { mean: mean * k, gust: gust * k, from: flight.air?.surface(site, flight.clock).from ?? 0 }
}

export const warned = (flight) =>
  !!(flight.terrainWarning || flight.edgeWarning || flight.model.warnings(flight).some(Boolean))

export const fill = (text, ...words) => words.reduce((t, w) => t.replace('{}', w), text)
const round = (ms) => spoken(+rateNumber(ms, 0))

// What holds now, by call. A call goes out when its condition turns true.
function conditions(flight, contact, was) {
  const { zone, distance } = contact.reading
  const pad = dropFor(flight.objective)
  const { height, wind, heading } = flight
  const near = distance < 300 && !contact.parked
  const from = wind?.speed ? wind.from - heading : 0
  // A go-around: down to the pad from above, then away again. Not a take-off, nor a strike's trip back
  // to the approach. One descent makes one, which the logbook counts (#355).
  if (contact.parked || flight.striking) was.high = was.low = was.around = false
  else if (height > 40) {
    if (was.low) flight.arounds = (flight.arounds ?? 0) + 1
    was.around ||= was.low
    was.high = true
    was.low = false
  } else if (height < 20 && distance < 300 && was.high) {
    was.low = true
    was.high = was.around = false
  }
  if (height > 60) was.around = false
  return {
    downwind: near &&
      height < 60 &&
      height > 3 &&
      wind?.speed > 2 &&
      Math.cos(from) < -0.5 && [clock(from + Math.PI)],
    tail: flight.tailwind,
    sink: flight.updraft < -3,
    settled: flight.settles > was.settles && !flight.settling,
    whiteout: flight.cloud > 0.4,
    gust: near && wind?.speed > 8,
    around: was.around,
    toes: near && zone?.kind === 'toe-in',
    slope: near && zone?.slope > 0 && zone.handling !== 'assisted',
    sight:
      !contact.parked && height > 5 && pad && Math.hypot(pad.x - flight.x, pad.z - flight.z) < 2000 && pad,
  }
}

function words(id, value, flight) {
  if (id !== 'sight') return fill(calls[id], ...(value === true ? [] : value))
  const { mean, gust, from } = padWind(flight, value)
  if (+rateNumber(mean, 0) < 1) return calls.calm
  return fill(calls.sight, side(from - flight.heading), round(mean), round(gust))
}

// The caption for this frame, { id, text, priority }, or null. `event` is the contact's, if any.
export function radio(contact, event, dt) {
  const { flight } = contact
  const { objective } = flight
  if (flight.radio?.objective !== objective)
    flight.radio = { objective, since: GAP, count: {}, on: {}, was: { settles: flight.settles }, said: null }
  const r = flight.radio
  r.since += dt
  if (r.since >= HOLD) r.said = null
  const now = conditions(flight, contact, r.was)
  if (event?.type === 'arrival' || event?.type === 'firm') {
    now[gradeFor(event.site.id).grade < STAKE_GRADE ? 'spot' : 'stake'] = event.grade === 'S'
    now.firm = !!event.firm || event.type === 'firm'
  }
  const quiet = warned(flight) || flight.striking
  Object.keys(calls).forEach((id, priority) => {
    const value = now[id]
    if (!value) r.on[id] = false
    if (!value || r.on[id] || quiet || r.since < GAP || r.count[id] >= TWICE) return
    r.on[id] = true
    r.count[id] = (r.count[id] ?? 0) + 1
    r.since = 0
    if (id === 'settled') r.was.settles = flight.settles
    r.said = { id, text: words(id, value, flight), priority }
  })
  return quiet ? null : r.said
}
