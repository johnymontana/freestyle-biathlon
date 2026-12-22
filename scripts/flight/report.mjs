// Flies the base to each drop at every Handling level and prints a table (#340).
// Fails if a landing does not arrive within 240 s of the autopilot's hand-back, scores below
// B at Standard, or under rules 2 settles with power, meets the torque clamp, or whose autopilot
// goes over torque or shows more than WARNING seconds of terrain warning (#344).
//
//   pnpm flight:report -- --rules 1
//
// Rules 2 adds each leg's settling events, torque clamps, the autopilot's seconds over torque and
// of terrain warning, its least clearance over the obstacles away from both pads, the landing
// zone (#346) and how the second runner came down on a slope (#347). It then flies the Rising
// Wolf toe-in on Standard over TRIES gust phases and fails under TOE arrivals (#348).
import { appendFileSync } from 'node:fs'
import { gradeFor } from '../../src/flight-grades.js'
import { HANDLING } from '../../src/flight-rules.js'
import { sites } from '../../src/flight-sites.js'
import { fly, gradeOf, onApproach } from './pilot.mjs'

const args = process.argv.slice(2).filter((a) => a !== '--')
const at = args.indexOf('--rules')
const rules = at >= 0 ? Number(args[at + 1]) : 1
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
            `${Math.round(r.clearance)} | ${zone(site.id)} | ${second(r)} | `
          : '') +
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
        'Zone | Second runner °/s | '
      : '') +
    '|',
  '|---|---|---|---|---|---|---|---|---|---|---|' + (rules === 2 ? '---|---|---|---|---|---|---|' : ''),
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
}
console.log(table.join('\n'))
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Test pilot\n\n' + table.join('\n'))
if (failed) {
  console.error(
    'A leg did not land within 240 s, scored below B at Standard, settled, met the torque clamp, ' +
      'or its autopilot went over torque or warned of terrain too long, or the toe-in arrived too seldom.',
  )
  process.exit(1)
}
