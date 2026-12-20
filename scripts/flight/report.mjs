// Flies the base to each drop at every Handling level and prints a table (#340).
// Fails if a landing does not arrive within 240 s of the autopilot's hand-back, or scores
// below B at Standard.
//
//   pnpm flight:report -- --rules 1
import { appendFileSync } from 'node:fs'
import { HANDLING } from '../../src/flight-rules.js'
import { sites } from '../../src/flight-sites.js'
import { fly, gradeOf } from './pilot.mjs'

const args = process.argv.slice(2).filter((a) => a !== '--')
const at = args.indexOf('--rules')
const rules = at >= 0 ? Number(args[at + 1]) : 1
if (![1, 2].includes(rules)) throw new Error('--rules takes 1 or 2')

// Handling changes nothing under rules 1, so only Standard is flown there.
const levels = rules === 1 ? ['standard'] : HANDLING
const passing = (grade) => ['S', 'A', 'B'].includes(grade)
const drops = sites.filter((site) => site.role === 'drop').sort((a, b) => gradeOf(a.id) - gradeOf(b.id))
let failed = false
const rows = []
for (const site of drops)
  for (const handling of levels) {
    const r = fly({ from: 'west-glacier', to: site.id, rules, handling })
    const ok = r.event === 'arrival' && (handling !== 'standard' || passing(r.grade))
    failed ||= !ok
    rows.push(
      `| ${gradeOf(site.id)} | ${site.name} | ${handling} | ${r.event} | ${r.grade ?? '—'} | ${r.points} | ` +
        `${r.landing.toFixed(1)} | ${r.seconds.toFixed(1)} | ${r.impacts} | ${r.maxPower.toFixed(2)} | ${ok ? 'ok' : 'FAIL'} |`,
    )
  }

const table = [
  `Test pilot, flight rules ${rules}: West Glacier to each drop.`,
  ...(rules === 1 ? ['Handling does not change flight rules 1, so only Standard is flown.'] : []),
  '',
  '| Pilot grade | Drop | Handling | Event | Landing | Points | Landing s | Total s | Impacts | Max power | |',
  '|---|---|---|---|---|---|---|---|---|---|---|',
  ...rows,
  '',
]
console.log(table.join('\n'))
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Test pilot\n\n' + table.join('\n'))
if (failed) {
  console.error('A leg did not land within 240 s, or scored below B at Standard.')
  process.exit(1)
}
