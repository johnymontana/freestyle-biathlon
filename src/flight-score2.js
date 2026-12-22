import { gradeFor } from './flight-grades.js'
import { HANDLING, handlingScale } from './flight-rules.js'
import { clamp } from './terrain.js'
import { landingLimits } from './touchdown.js'

// Flight rules 2's landing score (#350): where and how the first skid touched, as rules 1 scores
// it, and how the aircraft got there: the nose into the wind and a stable approach. Five whole
// numbers that always add up to the points, and one tip for the part that lost the most.
const DEG = Math.PI / 180
const WINDY = 3, // m/s of mean surface wind from which the nose into it counts
  INTO = [15 * DEG, 90 * DEG], // off the wind for full marks and for none
  WINDOW = 12, // seconds before first contact that make the approach
  WARNED = 3, // and the last of them, where a landing-limit warning is a fault
  FAULT = 5, // points each
  LOW = 15,
  PLUNGE = 3, // m/s down below LOW metres
  CLOSE = 40,
  AWAY = 1000, // metres from any site
  SKID = Math.hypot(1, 1.5), // the farthest skid point from the origin
  RUSH = 8, // m/s over the ground within CLOSE metres of the centre
  ACROSS = 1 * DEG, // the slope along the nose that still pivots on one runner, as flight-landing2
  TAIL_UP = 2 * DEG,
  TOE = 20 * DEG // a toe-in works this far either side of the approach heading
const turn = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)))

const labels = {
  precision: 'Precision',
  drift: 'Drift',
  softness: 'Softness',
  wind: 'Into wind',
  stable: 'Stable approach',
}
const tips = {
  precision: 'Land closer to the centre',
  drift: 'Slow down',
  softness: 'Ease descent',
  wind: 'Turn into the wind',
  stable: 'Steady the approach',
}

// The easier of two Handling levels.
const easier = (a, b) => HANDLING[Math.min(HANDLING.indexOf(a), HANDLING.indexOf(b))]

// When each fault of the approach last happened, on the flight's clock. Times instead of a ring
// buffer of samples: the same answer at any frame rate, and nothing to allocate.
export function clearApproach(flight) {
  flight.faults = { descent: -Infinity, speed: -Infinity, limits: -Infinity, settling: -Infinity }
}

export function watch(flight) {
  const { faults, clock, speed, vy } = flight
  const { tilt, speed: drift, descent } = landingLimits
  if (vy < -PLUNGE && flight.height < LOW) faults.descent = clock
  if (speed > RUSH && flight.nearest < CLOSE) faults.speed = clock
  if (speed > drift || -vy > descent || Math.abs(flight.pitch) > tilt || Math.abs(flight.bank) > tilt)
    faults.limits = clock
  if (flight.settling) faults.settling = clock
  // Past this the approach a strike spoiled is over (#351).
  if (flight.nearest > AWAY) flight.struck = false
  // A hard landing counts against the next one until every skid has left the ring (#351).
  if (flight.hard && flight.nearest > flight.ground.ring(flight) + SKID) flight.hard = false
  if (flight.height > 0.1) flight.easiest = easier(flight.easiest, flight.handling)
}

// The least the nose can be off the wind at a landing zone: a slope wants the uphill skid first
// and a toe-in the approach heading, so turning further into the wind is not asked for there.
export function leastOff(zone, from) {
  if (!zone || zone.handling === 'assisted' || !(zone.slope || zone.kind === 'toe-in')) return 0
  const { heading } = zone.site
  if (zone.kind === 'toe-in')
    return Math.max(0, Math.min(turn(heading, from), turn(heading + Math.PI, from)) - TOE)
  const t = Math.tan(zone.slope * DEG)
  let least = Math.PI
  for (let d = 0; d < 360; d++) {
    // The surface falls to the right of the approach heading.
    const along = Math.atan(t * Math.sin(d * DEG))
    if (along >= -ACROSS && along <= TAIL_UP) least = Math.min(least, turn(heading + d * DEG, from))
  }
  return least
}

// What the score needs from before first contact, kept with it because the landing settles later.
export function approachOf(flight, first) {
  const { faults, clock, handling, struck } = flight
  const site = first.nearest
  const mean = gradeFor(site.id).wind.mean * handlingScale[handling]
  const wind = mean >= WINDY && flight.air ? flight.air.surface(site, clock) : null
  let count = clock - faults.limits <= WARNED ? 1 : 0
  for (const at of [faults.descent, faults.speed, faults.settling]) if (clock - at <= WINDOW) count++
  return {
    // The Handling a best is badged with: the easiest flown on this leg, or the one the zone was
    // built for, since the setting can change in the air.
    handling: easier(easier(handling, flight.easiest), first.zone?.handling ?? handling),
    faults: count,
    struck,
    off: wind && Math.max(0, turn(first.pose.heading, wind.from) - leastOff(first.zone, wind.from)),
  }
}

// Whole parts that add up to the rounded total: the largest remainders round up.
function whole(raw) {
  const ids = Object.keys(raw)
  const points = Math.round(ids.reduce((sum, id) => sum + raw[id], 0))
  const out = Object.fromEntries(ids.map((id) => [id, Math.floor(raw[id])]))
  let left = points - ids.reduce((sum, id) => sum + out[id], 0)
  const order = [...ids].sort((a, b) => raw[b] - out[b] - (raw[a] - out[a]))
  for (const id of order) if (left-- > 0) out[id]++
  return { points, out }
}

// Each argument is a share from 0 to 1. `tip` and `label` name the softness part where a landing
// measures it another way.
// A firm contact keeps only where it touched and the nose into the wind, 45 points at most, so
// it never earns better than C.
export function score2({ precision, drift, softness }, first, { tip, label } = {}) {
  const { firm } = first
  const { faults = 0, off = null, struck = false, handling } = first.approach ?? {}
  const calm = off === null
  const max = { precision: calm ? 45 : 30, drift: 20, softness: 20, wind: calm ? 0 : 15, stable: 15 }
  const raw = {
    precision: max.precision * clamp(precision, 0, 1),
    drift: firm ? 0 : 20 * clamp(drift, 0, 1),
    softness: firm ? 0 : 20 * clamp(softness, 0, 1),
    wind: calm ? 0 : 15 * clamp((INTO[1] - off) / (INTO[1] - INTO[0]), 0, 1),
    // After a strike on the same approach at most 85 is left, so never better than A (#351).
    stable: firm || struck ? 0 : Math.max(0, 15 - FAULT * faults),
  }
  const { points, out } = whole(raw)
  const grade = points >= 90 ? 'S' : points >= 75 ? 'A' : points >= 50 ? 'B' : 'C'
  const worst = Object.keys(raw).reduce((a, b) => (max[b] - raw[b] > max[a] - raw[a] + 1e-9 ? b : a))
  const loss = max[worst] - raw[worst]
  let advice = 'Perfect landing'
  if (firm) advice = firm === 'slope' ? 'Firm · lower the downhill skid slower' : 'Hard landing'
  else if (points < 100) advice = worst === 'softness' && tip ? tip : tips[worst]
  const parts = Object.keys(raw).map((id) => ({
    id,
    label: (id === 'softness' && label) || labels[id],
    points: out[id],
    max: max[id],
  }))
  return { points, grade, ...raw, loss, tip: advice, parts, firm: !!firm, handling }
}

// The first contact's own three shares, as rules 1 measures them.
export const shares = ({ distance, ring, speed, descent }) => ({
  precision: 1 - distance / ring,
  drift: 1 - speed / landingLimits.speed,
  softness: 1 - descent / landingLimits.descent,
})

const badge = (handling) => (handling === 'expert' ? ' <span class="expert">Expert</span>' : '')

// The landing panel: a bar for each part, the tip and the bests. `best` is the previous best on
// arrival, or the best on resuming a tour, with the Handling it was flown on.
export function debrief(arrival, { best, handling, legacy = '' }) {
  const kept = (best ?? '—') + badge(handling)
  if (!arrival) return `<div class="landing">Landing best · ${kept}${legacy}</div>`
  const bars = arrival.parts.map(({ id, label, points, max }) => {
    const text = max ? `${label}, ${points} of ${max}` : `${label}, not scored in light wind`
    const share = max ? points / max : 0
    return (
      `<div role="img" aria-label="${text}" data-part="${id}"><span>${label}</span>` +
      `<i style="--share:${share.toFixed(3)}"></i><em>${max ? points + '/' + max : 'light wind'}</em></div>`
    )
  })
  return (
    `<div class="landing"><div class="parts">${bars.join('')}</div>` +
    `<b>${arrival.tip}</b>${badge(arrival.handling)} · Previous best ${kept}${legacy}</div>`
  )
}
