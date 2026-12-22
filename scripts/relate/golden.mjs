// Golden heats: one seeded heat per course and rules version, summarised so a change to the race
// rules shows up as a diff. Version 1 is frozen; version 2 grows while Race 1 lands (ADR 0036).
// The summaries live one file per course in tests/fixtures/golden-heats/<course id>.json, and
// for a later version in tests/fixtures/golden-heats-v<rules>/. Rider policy v2 (#152) races
// eight riders from the cast under rules 2 and keeps its own set, in golden-heats-v2-policy-v2/; the
// other sets race the fixed baseline field. The graded range (ADR 0050, #328) has two sets on three
// courses, grades 1, 7 and 13: rules 3 with the cast on policy v3, and rules 1b with the three
// scripted players of ./players.mjs, who shoot through the aim, breath and clicks a player has, which no
// rival does.
//   node scripts/relate/golden.mjs           prints how the heats differ from the saved fixtures
//   node scripts/relate/golden.mjs --write   saves the fixtures
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lines, makeCourse } from '../../src/geo.js'
import { formatOf } from '../../src/formats.js'
import { RULES, RULESETS } from '../../src/race.js'
import { v2, v3 } from '../../src/rivals/policy.js'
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
import { levels, player } from './players.mjs'

const root = join(fileURLToPath(new URL('../..', import.meta.url)), 'tests', 'fixtures')
// Version 1 keeps the original folder, so its fixtures never move.
export const fixturesFor = (rules, policy = 'baseline') =>
  join(
    root,
    (rules === '1' ? 'golden-heats' : `golden-heats-v${rules}`) +
      (policy === 'baseline' ? '' : '-policy-' + policy),
  )
export const fixtures = fixturesFor('1')
// The versions with today's range (ADR 0050), on every course. The graded range's sets race the
// policies and courses below.
export const goldenRules = RULES.filter((rules) => RULESETS[rules].range === 1)
// The courses of the graded range's sets (#328).
export const rangeCourses = ['logan-pass', 'lake-mcdonald', 'rising-wolf']
// Every saved set: each rules version on the baseline field, policy v2 under rules 2, and the graded
// range's. courses: the set's courses, all by default.
export const goldenSets = [
  ...goldenRules.map((rules) => ({ rules, policy: 'baseline' })),
  { rules: '2', policy: 'v2' },
  { rules: '3', policy: 'v3', courses: rangeCourses },
  { rules: '1b', policy: 'player', courses: rangeCourses },
]
export const regenerate = 'node scripts/relate/golden.mjs --write'
export const fields = [...riderStats, 'time']

const seed = 2026
const CAST = { v2, v3 }
// A rider's two ranges under the graded range: the hits, the spares, the arrival pulse, the targets hit
// as a mask and the seconds from the stop to leaving.
const rangesOf = (r) =>
  r.race.rangeLog.map(({ hits, spares, bpm, targets, time }) => ({ hits, spares, bpm, targets, time }))

// A course's heat in one event format (#193): its start, win rule and miss rule. Race is the
// format every golden heat has always raced, with the ruleset's own miss rule. Time Challenge
// races the field's first rider alone.
// each(heat), if given, sees the heat after every tick (scripts/relate/trace.mjs).
export function summarise(course, rules, id = 'race', policy = 'baseline', each = undefined) {
  const f = formatOf(id)
  const rider = CAST[policy]
  const baked = rider && linesFor(course)
  if (rider && !baked) throw new Error(`${course.id} has no baked lines for policy ${policy}`)
  // Policies v2 and v3 race the cast as a Quick Run heat does, with its miss holds.
  const make = baked
    ? () => castEntries(course, 8, seed, { drive: (p) => rider(p, baked) })
    : policy === 'player'
      ? () => Object.keys(levels).map((level) => ({ id: level, name: level, drive: player(level) }))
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
    riders: Object.fromEntries(
      heat.riders.map((r) => [r.id, { ...riderRecord(r), ...(r.race.rangeLog && { ranges: rangesOf(r) }) }]),
    ),
    events: kinds,
    passes: heat.events.filter((e) => e.kind === 'overtake').map((e) => [e.rider, e.passed, leg(e.d)]),
  }
}

// The event formats with a golden heat of their own on Logan Pass, keyed logan-pass-<format>.
// Every course's own heat is a Race. Rules 1 stays as it was, and policy v2 keeps only the
// pursuit.
export const formatHeats = ['pursuit', 'showoff', 'sprint', 'time']
export const formatHeatsFor = (rules, policy = 'baseline') =>
  rules === '1' || RULESETS[rules].range === 2 ? [] : policy === 'baseline' ? formatHeats : ['pursuit']

// The summaries keyed by course id, as plain JSON data. Rules 2 adds one Logan Pass heat in each
// other event format: the pursuit (#144) and the formats of #193.
export function goldenHeats(rules = '1', policy = 'baseline') {
  const { courses = lines.map((l) => l.id) } = goldenSets.find(
    (s) => s.rules === rules && s.policy === policy,
  )
  const heats = Object.fromEntries(
    courses.map((id) => [id, summarise(makeCourse(grid, id), rules, 'race', policy)]),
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
  // The graded range's logs (#328), with the same tolerance on time.
  for (const id of a.order)
    for (const [k, was] of (a.riders[id].ranges ?? []).entries())
      for (const f of Object.keys(was)) {
        const now = b.riders[id].ranges?.[k]?.[f]
        if (!same(f, was[f], now)) return `${id} range ${k + 1} ${f}: ${was[f]} -> ${now}`
      }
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
