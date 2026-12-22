// Plays whole circuit events headlessly and reports how many attempts a scripted player takes to
// medal (#192). Each heat is built as the game builds it, with startHeat: the rivals the circuit
// picks, on policy v3 (v2 under the old range) under #153's heat
// director and the course's baked lines, in the event's format (#193), with a
// scripted player from scripts/relate/players.mjs driving the player's rider.
//   pnpm circuit:sim -- --circuits 200 [--difficulty normal] [--player average] [--size 6]
//     [--courses all|tier1|id,id] [--format race|showoff|pursuit|sprint] [--rules 3|2|1b|1]
//     [--policy v3|v2] [--band 1-3] [--json]
// Without --format each event races its course's circuit format.
// One circuit is one event, on a course taken in turn from --courses. Exits non-zero when the
// median number of attempts falls outside --band, the start band from #192.
import { parseArgs } from 'node:util'
import { lines, makeCourse } from '../src/geo.js'
import { Circuit, STAGES, TIERS, advancing, eventHeat } from '../src/circuit.js'
import { Profile } from '../src/profile.js'
import { v2, v3 } from '../src/rivals/policy.js'
import { startHeat } from '../src/rivals/field.js'
import { formatsFor } from '../src/formats.js'
import { SUBSTEP, rulesetOf } from '../src/race.js'
import { results } from '../src/rivals/standings.js'
import { randomFrom } from '../src/botany.js'
import { LIMIT, grid, linesFor } from './relate/heat-runner.mjs'
import { player } from './relate/players.mjs'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    circuits: { type: 'string', default: '200' },
    difficulty: { type: 'string', default: 'normal' },
    player: { type: 'string', default: 'average' },
    size: { type: 'string', default: '6' },
    courses: { type: 'string', default: 'all' },
    band: { type: 'string', default: '1-3' },
    seed: { type: 'string', default: '1' },
    format: { type: 'string' },
    policy: { type: 'string' },
    // The rules version (ADR 0036) heats race; the game races a heat with rivals under rules 3,
    // with the graded range (ADR 0050), and under rules 2 with ?range=1.
    rules: { type: 'string', default: '3' },
    json: { type: 'boolean', default: false },
  },
})

if (!['1', '2', '1b', '3'].includes(values.rules))
  throw new Error(`--rules ${values.rules}: use 3, 2, 1b or 1`)
// The rivals' policy: v3 on the graded range and v2 on the old one, as the game races them (#328).
const POLICIES = { v2, v3 }
const policy = values.policy ?? (rulesetOf(values.rules).range === 2 ? 'v3' : 'v2')
if (!Object.hasOwn(POLICIES, policy)) throw new Error(`--policy ${policy}: use v3 or v2`)

const ids =
  values.courses === 'all'
    ? TIERS.flatMap((t) => t.courses)
    : values.courses === 'tier1'
      ? [...TIERS[0].courses]
      : values.courses.split(',')
const courses = new Map(ids.map((id) => [id, makeCourse(grid, id)]))
const baked = new Map(ids.map((id) => [id, linesFor(courses.get(id))]))
for (const [id, b] of baked) if (!b) throw new Error(`${id} has no baked lines: run pnpm relate:bake`)

// One heat as the game races it, with the scripted player at the player's place.
function race(lineup) {
  const course = courses.get(lineup.course)
  const lines = baked.get(lineup.course)
  const heat = startHeat(course, lineup.rivals.length, {
    seed: lineup.seed,
    cast: lineup.rivals,
    policy: POLICIES[policy],
    // A circuit heat has rivals, so the game races it under rules 3 (ADR 0036, ADR 0050); --rules 2
    // races the old range, and --rules 1 the rules it raced before.
    rules: values.rules,
    difficulty: lineup.pace,
    lines,
    heat: eventHeat(lineup, lines, values.rules),
  })
  heat.player.drive = player(values.player)
  const none = new Set()
  while (!heat.done && heat.clock < LIMIT) heat.update(SUBSTEP, none, 0)
  const rows = results(heat)
  const place = rows.find((r) => r.player).place
  const stage = (stages[lineup.stage] ??= { heats: 0, through: 0 })
  stage.heats++
  if (place <= (lineup.final ? 3 : advancing(rows.length))) stage.through++
  return rows
}

// Memory storage, so each circuit starts from an empty profile.
const memory = () => {
  const m = new Map()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  }
}

const stages = []
const n = Number(values.circuits)
const random = randomFrom(Number(values.seed))
const newSeed = () => Math.floor(random() * 2 ** 32)
const attempts = []
const medals = { gold: 0, silver: 0, bronze: 0 }
const byCourse = {}
const byFormat = {}
const start = performance.now()
for (let i = 0; i < n; i++) {
  const id = ids[i % ids.length]
  // Every tier is open: the band is about one event, wherever it sits on the ladder.
  const circuit = new Circuit(
    new Profile({ storage: memory(), courses: [...courses.values()], siteIds: [] }),
    {
      newSeed,
    },
  )
  circuit.isOpen = () => true
  const outcome = circuit.play(id, race, {
    difficulty: values.difficulty,
    size: Number(values.size),
    ...(values.format && { format: values.format }),
  })
  const tries = outcome ? outcome.attempts : Infinity
  attempts.push(tries)
  if (outcome) medals[outcome.medal]++
  ;(byCourse[id] ??= []).push(tries)
  ;(byFormat[values.format ?? formatsFor(id)[0]] ??= []).push(tries)
}
const median = (xs) => {
  const s = xs.toSorted((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}
const [lo, hi] = values.band.split('-').map(Number)
const report = {
  circuits: n,
  difficulty: values.difficulty,
  player: values.player,
  size: Number(values.size),
  rules: values.rules,
  policy,
  median: median(attempts),
  mean:
    attempts.filter(Number.isFinite).reduce((a, b) => a + b, 0) /
    Math.max(1, attempts.filter(Number.isFinite).length),
  unmedalled: attempts.filter((a) => !Number.isFinite(a)).length,
  medals,
  stages: Object.fromEntries(
    stages.map((s, i) => [STAGES[i].id, { heats: s.heats, through: +(s.through / s.heats).toFixed(2) }]),
  ),
  courses: Object.fromEntries(Object.entries(byCourse).map(([id, xs]) => [id, median(xs)])),
  formats: Object.fromEntries(Object.entries(byFormat).map(([id, xs]) => [id, median(xs)])),
  band: [lo, hi],
  seconds: Math.round((performance.now() - start) / 100) / 10,
}
const pass = report.median >= lo && report.median <= hi
if (values.json) console.log(JSON.stringify({ ...report, pass }, null, 2))
else {
  console.log(
    `${n} circuits at ${report.difficulty}, ${report.player} player, ${report.size} riders, rules ${report.rules}, policy ${policy}: median ${report.median} attempts to medal (band ${lo} to ${hi}), mean ${report.mean.toFixed(2)}, ${report.unmedalled} unmedalled`,
  )
  console.log('medals', medals)
  console.log('share through by stage', report.stages)
  console.log('median attempts by course', report.courses)
  console.log('median attempts by format', report.formats)
  console.log(`${report.seconds} s`)
}
if (!pass) process.exitCode = 1
