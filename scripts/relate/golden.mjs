// Golden heats: one seeded heat per course, summarised so a change to the race rules shows up as a diff.
// The summaries live one file per course in tests/fixtures/golden-heats/<course id>.json.
//   node scripts/relate/golden.mjs           prints how the heats differ from the saved fixtures
//   node scripts/relate/golden.mjs --write   saves the fixtures
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lines, makeCourse } from '../../src/geo.js'
import { baselineField, entriesFromPersonas, grid, riderRecord, riderStats, runHeat } from './heat-runner.mjs'

export const fixtures = join(
  fileURLToPath(new URL('../..', import.meta.url)),
  'tests',
  'fixtures',
  'golden-heats',
)
export const regenerate = 'node scripts/relate/golden.mjs --write'
export const fields = [...riderStats, 'time']

const seed = 2026

function summarise(course) {
  const { heat } = runHeat(course, entriesFromPersonas(baselineField), { seed })
  // Events are counted by sound cue, as the fixture always has been; heat events such as
  // overtakes have no cue and count under their kind.
  const kinds = {}
  for (const e of heat.events) {
    const key = e.sound ?? e.kind
    kinds[key] = (kinds[key] ?? 0) + 1
  }
  const leg = (d) => course.ranges.filter((r) => r <= d).length
  return {
    run: course.run,
    order: heat.standings().map((r) => r.id),
    riders: Object.fromEntries(heat.riders.map((r) => [r.id, riderRecord(r)])),
    events: kinds,
    passes: heat.events.filter((e) => e.kind === 'overtake').map((e) => [e.rider, e.passed, leg(e.d)]),
  }
}

// The summaries keyed by course id, as plain JSON data.
export function goldenHeats() {
  return JSON.parse(
    JSON.stringify(Object.fromEntries(lines.map((l) => [l.id, summarise(makeCourse(grid, l.id))]))),
  )
}

// The saved summaries keyed by course id.
export function savedHeats() {
  return Object.fromEntries(
    readdirSync(fixtures)
      .filter((f) => f.endsWith('.json'))
      .map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(fixtures, f), 'utf8'))]),
  )
}

// Counts and order must match exactly; time within 0.25 s and score within 1%.
const close = {
  time: (a, b) => a === b || Math.abs(a - b) <= 0.25,
  score: (a, b) => Math.abs(a - b) <= Math.abs(a) * 0.01,
}
const same = (field, a, b) => (close[field] ?? Object.is)(a, b)

// The first difference between a saved and a current summary as "what: saved -> now", or null.
// A missing summary on either side is a difference.
export function firstDifference(a, b) {
  if (!a || !b) return `course: ${a ? 'saved' : 'missing'} -> ${b ? 'present' : 'missing'}`
  if (a.run !== b.run) return `run: ${a.run} -> ${b.run}`
  const order = (x) => x.order.join(',')
  if (order(a) !== order(b)) return `finishing order: ${order(a)} -> ${order(b)}`
  for (const id of a.order)
    for (const f of fields)
      if (!same(f, a.riders[id][f], b.riders[id]?.[f]))
        return `${id} ${f}: ${a.riders[id][f]} -> ${b.riders[id]?.[f]}`
  for (const kind of new Set([...Object.keys(a.events), ...Object.keys(b.events)]))
    if (a.events[kind] !== b.events[kind]) return `events ${kind}: ${a.events[kind]} -> ${b.events[kind]}`
  const set = (x) => x.passes.map((p) => p.join('>')).sort()
  if (set(a).join() !== set(b).join()) return `passes: ${set(a).join(' ')} -> ${set(b).join(' ')}`
  return null
}

// Every course whose saved and current summaries differ, as [id, difference].
export function differences(saved, now) {
  return [...new Set([...Object.keys(saved), ...Object.keys(now)])]
    .sort()
    .map((id) => [id, firstDifference(saved[id], now[id])])
    .filter(([, diff]) => diff !== null)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const heats = goldenHeats()
  if (process.argv.includes('--write')) {
    rmSync(fixtures, { recursive: true, force: true })
    mkdirSync(fixtures, { recursive: true })
    const files = Object.entries(heats).map(([id, summary]) => {
      const file = join(fixtures, id + '.json')
      writeFileSync(file, JSON.stringify(summary))
      return file
    })
    execFileSync('npx', ['prettier', '--write', ...files], { stdio: 'ignore' })
    console.log(`wrote ${files.length} files to ${fixtures}`)
  } else {
    const changed = differences(savedHeats(), heats)
    for (const [id, diff] of changed) console.log(`${id}: ${diff}`)
    console.log(
      changed.length
        ? `${changed.length} course(s) differ. Regenerate with: ${regenerate}`
        : 'no differences',
    )
  }
}
