// Golden heats: one seeded heat per course and rules version, summarised so a change to the race
// rules shows up as a diff. Version 1 is frozen; version 2 grows while Race 1 lands (ADR 0036).
// The summaries live one file per course in tests/fixtures/golden-heats/<course id>.json, and
// for a later version in tests/fixtures/golden-heats-v<rules>/. Rider policy v2 (#152) races
// eight riders from the cast under rules 2 and keeps its own set, in golden-heats-v2-policy-v2/; the
// other sets race the fixed baseline field.
//   node scripts/relate/golden.mjs           prints how the heats differ from the saved fixtures
//   node scripts/relate/golden.mjs --write   saves the fixtures
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lines, makeCourse } from '../../src/geo.js'
import { formatOf } from '../../src/formats.js'
import { RULES, RULESETS } from '../../src/race.js'
import { v2 } from '../../src/rivals/policy.js'
import { castEntries, heatRules } from '../../src/rivals/field.js'
import {
  baselineField,
  entriesFromPersonas,
  grid,
  linesFor,
  riderRecord,
  riderStats,
  runHeat,
  startFor,
} from './heat-runner.mjs'

const root = join(fileURLToPath(new URL('../..', import.meta.url)), 'tests', 'fixtures')
// Version 1 keeps the original folder, so its fixtures never move.
export const fixturesFor = (rules, policy = 'baseline') =>
  join(
    root,
    (rules === '1' ? 'golden-heats' : `golden-heats-v${rules}`) +
      (policy === 'baseline' ? '' : '-policy-' + policy),
  )
export const fixtures = fixturesFor('1')
// The versions with today's range (ADR 0050): the graded range of versions 1b and 3 gains its own
// golden heats once its mechanics settle (#328).
export const goldenRules = RULES.filter((rules) => RULESETS[rules].range === 1)
// Every saved set: each rules version on the baseline field, and policy v2 under rules 2.
export const goldenSets = [
  ...goldenRules.map((rules) => ({ rules, policy: 'baseline' })),
  { rules: '2', policy: 'v2' },
]
export const regenerate = 'node scripts/relate/golden.mjs --write'
export const fields = [...riderStats, 'time']

const seed = 2026

// A course's heat in one event format (#193): its start, win rule and miss rule. Race is the
// format every golden heat has always raced, with the ruleset's own miss rule. Time Challenge
// races the field's first rider alone.
// each(heat), if given, sees the heat after every tick (scripts/relate/trace.mjs).
export function summarise(course, rules, id = 'race', policy = 'baseline', each = undefined) {
  const f = formatOf(id)
  const baked = policy === 'v2' && linesFor(course)
  if (policy === 'v2' && !baked) throw new Error(`${course.id} has no baked lines for policy v2`)
  // Policy v2 races the cast as a Quick Run heat does, with its miss holds.
  const make = baked
    ? () => castEntries(course, 8, seed, { drive: (p) => v2(p, baked) })
    : () => entriesFromPersonas(f.solo ? baselineField.slice(0, 1) : baselineField)
  const cast = baked ? heatRules : {}
  const start = startFor(f.start, course, make, { seed, rules, ...cast })
  const options = { ...cast, ...(id !== 'race' && { format: f.heat, penalties: f.misses }) }
  const { heat } = runHeat(course, make(), { seed, rules, start, ...options, ...(each && { each }) })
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

// The event formats with a golden heat of their own on Logan Pass, keyed logan-pass-<format>.
// Every course's own heat is a Race. Rules 1 stays as it was, and policy v2 keeps only the
// pursuit.
export const formatHeats = ['pursuit', 'showoff', 'sprint', 'time']
export const formatHeatsFor = (rules, policy = 'baseline') =>
  rules === '1' ? [] : policy === 'baseline' ? formatHeats : ['pursuit']

// The summaries keyed by course id, as plain JSON data. Rules 2 adds one Logan Pass heat in each
// other event format: the pursuit (#144) and the formats of #193.
export function goldenHeats(rules = '1', policy = 'baseline') {
  const heats = Object.fromEntries(
    lines.map((l) => [l.id, summarise(makeCourse(grid, l.id), rules, 'race', policy)]),
  )
  for (const id of formatHeatsFor(rules, policy))
    heats[`logan-pass-${id}`] = summarise(makeCourse(grid, 'logan-pass'), rules, id, policy)
  return JSON.parse(JSON.stringify(heats))
}

// The saved summaries keyed by course id.
export function savedHeats(rules = '1', policy = 'baseline') {
  const dir = fixturesFor(rules, policy)
  return Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(dir, f), 'utf8'))]),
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
  let changed = 0
  for (const { rules, policy } of goldenSets) {
    const heats = goldenHeats(rules, policy)
    const dir = fixturesFor(rules, policy)
    const name = `rules ${rules}` + (policy === 'baseline' ? '' : `, policy ${policy}`)
    if (process.argv.includes('--write')) {
      rmSync(dir, { recursive: true, force: true })
      mkdirSync(dir, { recursive: true })
      const files = Object.entries(heats).map(([id, summary]) => {
        const file = join(dir, id + '.json')
        writeFileSync(file, JSON.stringify(summary))
        return file
      })
      execFileSync('npx', ['prettier', '--write', ...files], { stdio: 'ignore' })
      console.log(`wrote ${files.length} files to ${dir}`)
      continue
    }
    const diffs = differences(savedHeats(rules, policy), heats)
    for (const [id, diff] of diffs) console.log(`${name} ${id}: ${diff}`)
    changed += diffs.length
  }
  // The tick-by-tick trace of a golden heat follows the golden heats (scripts/relate/trace.mjs).
  // It runs as its own process because trace.mjs imports this module.
  if (process.argv.includes('--write'))
    execFileSync(process.execPath, [fileURLToPath(new URL('./trace.mjs', import.meta.url)), '--write'], {
      stdio: 'inherit',
    })
  if (!process.argv.includes('--write'))
    console.log(changed ? `${changed} heat(s) differ. Regenerate with: ${regenerate}` : 'no differences')
}
