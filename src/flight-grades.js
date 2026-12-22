import { lines } from './geo.js'
import { dropFor, sites } from './flight-sites.js'

// Pilot grades for flight rules 2 (ADR 0049). A site's grade is the lowest run number among
// the courses it serves; the base is grade 0. Start values, tuned in #363.
export const LZ_KINDS = Object.freeze(['shelf', 'slope', 'confined', 'ridge', 'knoll', 'toe-in'])
export const LIGHT = Object.freeze(['clear', 'flat'])
// The leg wind at height blows from 250°.
export const ALOFT_FROM = (250 * Math.PI) / 180

// Wind is mean/gust m/s; off is degrees between the wind and the authored approach heading.
// Gusts never fall as the grade rises: runs 06 and 07 keep run 05's 9 m/s, run 12 keeps
// run 11's 16 m/s and run 14 keeps run 13's 18 m/s. Run 14's wind comes up its slope, where the nose
// may not turn far into it (#347), so it stays 30° off the approach: from 40° the test pilot drifts
// off the ring on Expert.
// prettier-ignore
const drops = {
  'hidden-lake-overlook': { wind: [0, 2], off: 0, ring: 12, kind: 'shelf', slope: 0, guests: 2, powder: 0, light: 'clear' },
  'drop-reynolds-creek': { wind: [4, 5], off: 0, ring: 12, kind: 'shelf', slope: 0, guests: 2, powder: 0, light: 'clear' },
  'drop-many-glacier': { wind: [5, 7], off: 20, ring: 12, kind: 'shelf', slope: 0, guests: 3, powder: 0, light: 'clear' },
  'drop-two-medicine': { wind: [5, 9], off: 30, ring: 11, kind: 'shelf', slope: 0, guests: 3, powder: 0.2, light: 'clear' },
  'drop-bowman-lake': { wind: [4, 9], off: 30, ring: 11, kind: 'shelf', slope: 0, guests: 3, powder: 0.6, light: 'clear' },
  'drop-lake-mcdonald': { wind: [4, 9], off: 40, ring: 11, kind: 'shelf', slope: 0, guests: 3, powder: 0.4, light: 'flat' },
  'drop-piegan-shoulder': { wind: [6, 10], off: 40, ring: 10, kind: 'slope', slope: 4, guests: 3, powder: 0.4, light: 'clear' },
  'drop-numa-woods': { wind: [5, 10], off: 45, ring: 10, kind: 'confined', slope: 0, guests: 4, powder: 0.5, light: 'clear' },
  'drop-josephine-bowl': { wind: [6, 11], off: 45, ring: 10, kind: 'shelf', slope: 2, guests: 4, powder: 0.5, light: 'clear' },
  'drop-garden-wall': { wind: [10, 16], off: 60, ring: 9, kind: 'ridge', slope: 2, guests: 4, powder: 0.6, light: 'clear' },
  'drop-mount-brown': { wind: [8, 16], off: 60, ring: 8, kind: 'knoll', slope: 3, guests: 4, powder: 1, light: 'flat' },
  'drop-rising-wolf': { wind: [12, 18], off: 70, ring: 8, kind: 'toe-in', slope: null, guests: 5, powder: 0.7, light: 'clear' },
  'drop-iceberg-lake': { wind: [12, 18], off: 30, ring: 8, kind: 'slope', slope: 4, guests: 5, powder: 0.7, light: 'clear' },
}
// Grade 2 has no drop of its own, so the first departure in wind is from this pickup.
const pickupWind = { 'pickup-hidden-lake': [3, 4] }
const base = { wind: [0, 0], off: 0, ring: 12, kind: 'shelf', slope: 0, guests: 0, powder: 0, light: 'clear' }

const runOf = (course) => lines.find((line) => line.id === course).run

function record(grade, { wind: [mean, gust], off, ...spec }) {
  const wind = Object.freeze({ mean, gust, off: (off * Math.PI) / 180 })
  return Object.freeze({ grade, wind, ...spec, aloft: mean * 1.6 })
}

// Pickups in the timber need a towering take-off from a confined clearing (#346).
const confined = new Set(['pickup-numa-woods', 'pickup-bowman-lake', 'pickup-lake-mcdonald'])

// A pickup lands at the foot of its course: its grade and air, on a level shelf with the 12 m
// ring of rules 1.
function build(site) {
  if (site.role === 'base') return record(0, base)
  if (site.role === 'drop') return record(Math.min(...site.courses.map(runOf)), drops[site.id])
  const drop = drops[dropFor(site.pickup).id]
  return record(runOf(site.pickup), {
    ...drop,
    wind: pickupWind[site.id] ?? drop.wind,
    ring: 12,
    kind: confined.has(site.id) ? 'confined' : 'shelf',
    slope: 0,
  })
}

const grades = new Map(sites.map((site) => [site.id, build(site)]))

export const gradeFor = (siteId) => grades.get(siteId)

// The air between sites is the objective drop's grade.
export const legGrade = (objective) => gradeFor(dropFor(objective)?.id) ?? gradeFor('west-glacier')
