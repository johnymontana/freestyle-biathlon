// Golden heats: one seeded heat per course and rules version, summarised so a change to the race
// rules shows up as a diff. Version 1 is frozen; version 2 grows while Race 1 lands (ADR 0036).
//   node scripts/relate/golden.mjs           prints how the heats differ from the saved fixtures
//   node scripts/relate/golden.mjs --write   saves the fixtures
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lines, makeCourse } from '../../src/geo.js'
import { entriesFromPersonas, grid, riderStats, runHeat, startFor } from './heat-runner.mjs'

const fixtures = join(fileURLToPath(new URL('../..', import.meta.url)), 'tests', 'fixtures')
// Version 1 keeps the original file name, so its fixture never moves.
export const fixtureFor = (rules) =>
  join(fixtures, rules === '1' ? 'golden-heats.json' : `golden-heats-v${rules}.json`)
export const fixture = fixtureFor('1')
export const goldenRules = ['1', '2']
export const regenerate = 'node scripts/relate/golden.mjs --write'
export const fields = [...riderStats, 'time']

const seed = 2026
// The fixed eight-rider field, also the one scripts/relate/bake.mjs races for par.
export const personas = [
  [0.95, 0.2, 0.3, 0.9, 0.3],
  [0.85, 0.7, 0.6, 0.8, 0.8],
  [0.75, 0.5, 0.5, 0.7, 0.5],
  [0.65, 0.9, 0.8, 0.6, 0.9],
  [0.55, 0.3, 0.2, 0.5, 0.2],
  [0.9, 0.6, 0.9, 0.45, 0.6],
  [0.7, 0.1, 0.4, 0.95, 0.1],
  [0.5, 0.8, 0.7, 0.4, 0.7],
].map(([skill, risk, aggression, accuracy, flair]) => ({ skill, risk, aggression, accuracy, flair }))

function summarise(course, rules, type = 'mass') {
  const make = () => entriesFromPersonas(personas)
  const start = startFor(type, course, make, { seed, rules })
  const { heat } = runHeat(course, make(), { seed, rules, start })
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

// Rules 2 adds one pursuit heat (#144), keyed by course id and start type.
export function goldenHeats(rules = '1') {
  const heats = Object.fromEntries(lines.map((l) => [l.id, summarise(makeCourse(grid, l.id), rules)]))
  if (rules !== '1') heats['logan-pass/pursuit'] = summarise(makeCourse(grid, 'logan-pass'), rules, 'pursuit')
  return heats
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let changed = 0
  for (const rules of goldenRules) {
    const heats = goldenHeats(rules)
    const file = fixtureFor(rules)
    if (process.argv.includes('--write')) {
      writeFileSync(file, JSON.stringify(heats))
      execFileSync('npx', ['prettier', '--write', file], { stdio: 'ignore' })
      console.log('wrote ' + file)
      continue
    }
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    const now = JSON.parse(JSON.stringify(heats))
    for (const id of new Set([...Object.keys(saved), ...Object.keys(now)])) {
      const a = JSON.stringify(saved[id])
      const b = JSON.stringify(now[id])
      if (a === b) continue
      changed++
      console.log(`rules ${rules} ${id}:\n  saved ${a}\n  now   ${b}`)
    }
  }
  if (!process.argv.includes('--write'))
    console.log(changed ? `${changed} heat(s) differ. Regenerate with: ${regenerate}` : 'no differences')
}
