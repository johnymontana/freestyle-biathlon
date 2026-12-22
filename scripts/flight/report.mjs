// Flies the base to each drop at every Handling level and prints a table (#340).
// Fails if a landing does not arrive within 240 s of the autopilot's hand-back, scores below
// B at Standard, or under rules 2 settles with power, meets the torque clamp, or whose autopilot
// goes over torque or shows more than WARNING seconds of terrain warning (#344).
//
//   pnpm flight:report -- --rules 1
//
// Rules 2 adds each leg's settling events, torque clamps, the autopilot's seconds over torque and
// of terrain warning, its least clearance over the obstacles away from both pads, the landing
// zone (#346), how the second runner came down on a slope (#347), the seconds of the landing flown
// with the snow cloud at half or more (#349), the five parts of the score (#350) and what it struck
// or landed hard on (#351), and the load before and after the group steps out (#352). It then flies the Rising Wolf toe-in on Standard over TRIES gust phases
// and fails under TOE arrivals (#348), and climbs out of every site on Expert toward Rising Wolf, whose group is the heaviest, and toward one other
// drop, a different one for each site, failing on any strike (#346). tests/flight-pilot.test.js
// climbs out toward other drops and on the other levels. --climbs flies every pair, which
// takes several minutes more. Last it flies flight school's checkride (#354).
import { appendFileSync } from 'node:fs'
import { gradeFor } from '../../src/flight-grades.js'
import { HANDLING } from '../../src/flight-rules.js'
import { sites } from '../../src/flight-sites.js'
import { planRoute } from '../../src/flight-route.js'
import { climbOut, fly, gradeOf, onApproach } from './pilot.mjs'
import { checkride } from './school.mjs'

const args = process.argv.slice(2).filter((a) => a !== '--')
const at = args.indexOf('--rules')
const rules = at >= 0 ? Number(args[at + 1]) : 1
const every = args.includes('--climbs')
if (![1, 2].includes(rules)) throw new Error('--rules takes 1 or 2')

// Handling changes nothing under rules 1, so only Standard is flown there.
const levels = rules === 1 ? ['standard'] : HANDLING
// Seconds of terrain warning the autopilot's transit may show under rules 2.
const WARNING = 10
const TRIES = 10,
  TOE = 8
// The zone as rules 2 lands on it with Standard handling.
function zone(id) {
  const { kind, ring, slope } = gradeFor(id)
  return kind === 'toe-in' ? 'toe-in bar' : kind + (slope ? ' ' + slope + '°' : '') + ' · ' + ring + ' m'
}
const second = (r) => (r.toeIn ? 'toes' : r.roll === null ? '—' : r.roll.toFixed(1) + (r.firm ? ' firm' : ''))
// The load on the last of the approach and once the group is out (#352). A toe-in is light already.
const group = ({ loads }) =>
  loads ? loads.map((n) => (n === null ? 'stepping out' : n.toFixed(3))).join(' → ') : '—'
const passing = (grade) => ['S', 'A', 'B'].includes(grade)
const drops = sites.filter((site) => site.role === 'drop').sort((a, b) => gradeOf(a.id) - gradeOf(b.id))
let failed = false
const rows = []
for (const site of drops)
  for (const handling of levels) {
    const r = fly({ from: 'west-glacier', to: site.id, rules, handling })
    const ok =
      r.event === 'arrival' &&
      (handling !== 'standard' || passing(r.grade)) &&
      (rules === 1 || (!r.settles && !r.clamps && !r.torque && r.warning <= WARNING))
    failed ||= !ok
    rows.push(
      `| ${gradeOf(site.id)} | ${site.name} | ${handling} | ${r.event} | ${r.grade ?? '—'} | ${r.points} | ` +
        `${r.landing.toFixed(1)} | ${r.seconds.toFixed(1)} | ${r.impacts} | ${r.maxPower.toFixed(2)} | ` +
        (rules === 2
          ? `${r.settles} | ${r.clamps} | ${r.torque.toFixed(1)} | ${r.warning.toFixed(1)} | ` +
            `${Math.round(r.clearance)} | ${zone(site.id)} | ${second(r)} | ` +
            `${r.whiteout.toFixed(1)} | ${r.parts.join('+') || '—'} | ` +
            `${[...r.strikes, ...(r.hard ? [r.hard + ' hard'] : [])].join(', ') || '—'} | `
          : '') +
        (rules === 2 ? `${group(r)} | ` : '') +
        `${ok ? 'ok' : 'FAIL'} |`,
    )
  }

const table = [
  `Test pilot, flight rules ${rules}: West Glacier to each drop.`,
  ...(rules === 1 ? ['Handling does not change flight rules 1, so only Standard is flown.'] : []),
  '',
  '| Pilot grade | Drop | Handling | Event | Landing | Points | Landing s | Total s | Impacts | Max power | ' +
    (rules === 2
      ? 'Settling | Torque clamps | Autopilot over torque s | Terrain warning s | Least clearance m | ' +
        'Zone | Second runner °/s | Whiteout s | Score parts | Strikes and hard landings | Load before and after | '
      : '') +
    '|',
  '|---|---|---|---|---|---|---|---|---|---|---|' +
    (rules === 2 ? '---|---|---|---|---|---|---|---|---|---|---|' : ''),
  ...rows,
  '',
]
if (rules === 2) {
  // The toe-in from 400 m out on its approach, with the air's clock started 1.3 s apart.
  const tries = Array.from({ length: TRIES }, (_, i) =>
    fly({ to: 'drop-rising-wolf', rules, pose: onApproach('drop-rising-wolf', 400), t0: i * 1.3 }),
  )
  const landed = tries.filter((r) => r.event === 'arrival' && r.toeIn && !r.impacts)
  failed ||= landed.length < TOE
  table.push(
    `Rising Wolf toe-in on Standard over ${TRIES} gust phases: ${landed.length} / ${TRIES} arrivals ` +
      `(grades ${tries.map((r) => r.grade ?? r.event).join(' ')}).`,
    '',
  )
  // The autopilot's climb-out from every site, not only from the base.
  const legs = sites.flatMap((from, i) => {
    const others = drops.filter((to) => to !== from)
    if (every) return others.map((to) => [from, to])
    const wolf = others.find((to) => to.id === 'drop-rising-wolf')
    const rest = others.filter((to) => to !== wolf)
    return [wolf, rest[(i + 5) % rest.length]].filter(Boolean).map((to) => [from, to])
  })
  const climbs = legs.flatMap(([from, to]) => {
    let route
    const plan = (...args) => (route ??= planRoute(...args))
    const flown = every && to.id === 'drop-rising-wolf' ? levels : ['expert']
    return flown.map((handling) => ({
      leg: `${from.name} to ${to.name} on ${handling}`,
      ...climbOut({ from: from.id, to: to.id, handling, plan }),
    }))
  })
  const strikes = climbs.filter((r) => r.strike)
  const boarded = climbs.filter((r) => r.empty === 1 && r.load > 1).length
  const least = climbs.reduce((a, b) => (b.clearance < a.clearance ? b : a))
  const longest = climbs.reduce((a, b) => (b.hold > a.hold ? b : a))
  failed ||= strikes.length > 0
  table.push(
    `Climb-outs from every site${every ? ' to every other drop on Expert, and to Rising Wolf at every Handling level' : ' to Rising Wolf and one other drop on Expert'}: ${strikes.length} strikes in ${climbs.length}. ` +
      `Least clearance ${least.clearance.toFixed(1)} m, ${least.leg}. ` +
      `Longest over the pad ${longest.hold.toFixed(1)} s, ${longest.leg}. ` +
      `The group boarded first on ${boarded}, all from pickups.`,
    ...strikes.map((r) => `- ${r.leg}: ${r.strike}`),
    '',
  )
  // Flight school's six steps by a scripted pilot (#354).
  const ride = checkride()
  failed ||= ride.done < 6 || ride.strikes > 0
  table.push(
    `Flight school: ${ride.done} / 6 steps in ${ride.seconds.toFixed(0)} s, ${ride.strikes} strikes, ` +
      `landing ${ride.grade} ${ride.points}.`,
    '',
  )
}
console.log(table.join('\n'))
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Test pilot\n\n' + table.join('\n'))
if (failed) {
  console.error(
    'A leg did not land within 240 s, scored below B at Standard, settled, met the torque clamp, ' +
      'or its autopilot went over torque or warned of terrain too long, or the toe-in arrived too seldom, a climb-out struck, or flight school was not passed.',
  )
  process.exit(1)
}
