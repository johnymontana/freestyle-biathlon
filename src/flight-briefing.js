import { runNumber } from './carto/draw.js'
import { distance, height, rateName, rateNumber } from './carto/units.js'
import { lines } from './geo.js'
import { density } from './flight-air.js'
import { gradeFor, legGrade } from './flight-grades.js'
import { ASSISTED, AVAILABLE, loadFor, required } from './flight-power.js'
import { card, ideas, kinds, knoll, side } from './flight-lines.js'
import { fill, padWind } from './flight-radio.js'
import { readFlight, writeFlight } from './flight-records.js'
import { dropFor } from './flight-sites.js'

// The leg briefing (#353): one card before take-off with what the pilot will find at the pad, from
// the site's grade and the zone the flight built. Pure strings; src/main.js shows them in a panel.
const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const THIN = 0.05,
  KNOWN = 75 // an A: the pilot knows the pad, so the card may stay away

// The power to spare in a hover over the pad, out of ground effect in its mean wind, with the group.
export function padMargin(flight, site, objective) {
  const need = required({
    airspeed: padWind(flight, site).mean,
    density: density(flight.ground.height(site.x, site.z)),
    load: loadFor(legGrade(objective).guests),
  })
  return AVAILABLE + (flight.handling === 'assisted' ? ASSISTED : 0) - need
}

// About what the autopilot takes: it cruises on all but short legs, and climbs and hovers on each.
const minutes = (metres) => Math.max(1, Math.round((30 + Math.min(metres / 70, 80 + metres / 260)) / 60))

// The card for the flight's objective, or null with nowhere to go. `path` is the route's points.
export function briefing(flight, objective, path = []) {
  const site = dropFor(objective)
  if (!site) return null
  const line = lines.find((l) => l.id === objective)
  const { grade, guests, light } = gradeFor(site.id)
  const { kind, ring, slope } = flight.ground.zone(site)
  const { mean, gust, from } = padWind(flight, site)
  const turn = from - site.heading
  const n = (ms) => rateNumber(ms, 0)
  const wind = +n(gust)
    ? fill(
        card.wind[1],
        POINTS[Math.round(((from * 4) / Math.PI + 8) % 8) % 8],
        n(mean),
        n(gust) + ' ' + rateName(),
      ) +
      ` <i role="img" aria-label="${fill(card.arrow, side(turn))}" style="rotate:${Math.round((turn * 180) / Math.PI)}deg">↓</i>`
    : card.calm
  const metres = path.reduce((s, p, i) => s + (i && Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z)), 0)
  const spare = padMargin(flight, site, objective)
  const [idea, how] = grade === 13 && kind === 'knoll' ? knoll : ideas[grade]
  const zone = kinds[kind === 'shelf' && slope > 3 ? 'slope' : kind]
  const rows = [
    [card.zone[0], fill(card.zone[1], zone, height(ring))],
    [card.elevation, height(flight.ground.height(site.x, site.z))],
    [card.wind[0], wind],
    [card.group[0], fill(card.group[1], guests)],
    [card.light[0], card.light[1][light]],
    ...(metres ? [[card.route[0], fill(card.route[1], distance(metres), minutes(metres))]] : []),
    [card.margin, `<span${spare < THIN ? ' class="thin"' : ''}>${Math.round(spare * 100)}%</span>`],
  ]
  return {
    site,
    title: fill(card.leg, runNumber(line) + ' ' + line.name),
    html:
      `<div class="briefing"><p>${site.name}</p><dl>` +
      rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('') +
      `</dl><p><b>${idea}.</b> ${how}.</p></div>`,
  }
}

// The card with its buttons, or null for a pad whose card the player put away, unless they ask for
// it. `best` is their best there: an S or an A lets them put it away.
export function brief({ flight, objective, path, best, force, storage }) {
  const made = briefing(flight, objective, path)
  const known = readFlight('briefed', storage) ?? []
  const put = known.includes(made?.site.id)
  if (!made || (put && !force)) return null
  return {
    ...made,
    go: card.go,
    mute:
      best >= KNOWN && !put
        ? [card.mute, () => writeFlight('briefed', [...known, made.site.id], storage)]
        : null,
  }
}
