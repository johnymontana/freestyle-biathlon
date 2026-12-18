// Golden heats: one seeded heat per course, summarised so a change to the race rules shows up as a diff.
//   node scripts/relate/golden.mjs           prints how the heats differ from tests/fixtures/golden-heats.json
//   node scripts/relate/golden.mjs --write   saves the fixture
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { lines, makeCourse } from '../../src/geo.js'
import { Heat } from '../../src/heat.js'
import { baseline } from '../../src/rivals/policy.js'
import { grid } from '../../tests/grid.js'

export const fixture = new URL('../../tests/fixtures/golden-heats.json', import.meta.url)
export const regenerate = 'node scripts/relate/golden.mjs --write'
export const fields = [
  'gates',
  'hits',
  'bulls',
  'tricks',
  'stomps',
  'woods',
  'gems',
  'passes',
  'treeHits',
  'score',
  'time',
]

const seed = 2026
const limit = 900
const dt = 1 / 60
const personas = [
  [0.95, 0.2, 0.3, 0.9, 0.3],
  [0.85, 0.7, 0.6, 0.8, 0.8],
  [0.75, 0.5, 0.5, 0.7, 0.5],
  [0.65, 0.9, 0.8, 0.6, 0.9],
  [0.55, 0.3, 0.2, 0.5, 0.2],
  [0.9, 0.6, 0.9, 0.45, 0.6],
  [0.7, 0.1, 0.4, 0.95, 0.1],
  [0.5, 0.8, 0.7, 0.4, 0.7],
].map(([skill, risk, aggression, accuracy, flair], i) => ({
  id: 'r' + (i + 1),
  name: 'Rider ' + (i + 1),
  persona: { skill, risk, aggression, accuracy, flair },
}))

function summarise(course) {
  const entries = personas.map((p) => ({ ...p, drive: baseline(p.persona) }))
  const heat = new Heat(course, entries, { seed })
  while (heat.clock < limit && !heat.done) heat.update(dt, new Set(), 0)
  const kinds = {}
  for (const e of heat.events) kinds[e.kind] = (kinds[e.kind] ?? 0) + 1
  const leg = (d) => course.ranges.filter((r) => r <= d).length
  return {
    run: course.run,
    order: heat.standings().map((r) => r.id),
    riders: Object.fromEntries(
      heat.riders.map((r) => [
        r.id,
        Object.fromEntries(fields.map((f) => [f, f === 'time' ? r.finishedAt : r.race[f]])),
      ]),
    ),
    events: kinds,
    passes: heat.events.filter((e) => e.kind === 'overtake').map((e) => [e.rider, e.passed, leg(e.d)]),
  }
}

export function goldenHeats() {
  return Object.fromEntries(lines.map((l) => [l.id, summarise(makeCourse(grid, l.id))]))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const heats = goldenHeats()
  if (process.argv.includes('--write')) {
    writeFileSync(fixture, JSON.stringify(heats))
    execFileSync('npx', ['prettier', '--write', fileURLToPath(fixture)], { stdio: 'ignore' })
    console.log('wrote ' + fileURLToPath(fixture))
  } else {
    const saved = JSON.parse(readFileSync(fixture, 'utf8'))
    const now = JSON.parse(JSON.stringify(heats))
    let changed = 0
    for (const id of new Set([...Object.keys(saved), ...Object.keys(now)])) {
      const a = JSON.stringify(saved[id])
      const b = JSON.stringify(now[id])
      if (a === b) continue
      changed++
      console.log(`${id}:\n  saved ${a}\n  now   ${b}`)
    }
    console.log(changed ? `${changed} course(s) differ. Regenerate with: ${regenerate}` : 'no differences')
  }
}
