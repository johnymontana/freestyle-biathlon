// Longitudinal check for #61. Hold the field fixed as the race seeds change.
//   node scripts/relate/learning.mjs --check
//   node scripts/relate/learning.mjs --learning off
// One JSON line per heat goes to stderr. The final summary goes to stdout.
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { makeCourse } from '../../src/geo.js'
import { courseLattice } from '../../src/relate/lattice.js'
import { closeShadow } from '../../src/relate/shadow.js'
import { minded } from '../../src/rivals/minded.js'
import { cast, persona } from '../../src/rivals/personas.js'
import { grid, linesFor } from './heat-runner.mjs'
import { watchMoves } from './mind-measures.mjs'
import { courseWorld, mindEngine, runMindHeat } from './minds-runner.mjs'
import { player } from './players.mjs'

const { values } = parseArgs({
  options: {
    heats: { type: 'string', default: '30' },
    seed: { type: 'string', default: '1' },
    rider: { type: 'string' },
    learning: { type: 'string', default: 'on' },
    check: { type: 'boolean', default: false },
  },
})
const count = Number(values.heats)
const first = Number(values.seed)
if (![count, first].every((n) => Number.isSafeInteger(n) && n > 0))
  throw new Error('heats and seed must be positive integers')
if (!['on', 'off'].includes(values.learning)) throw new Error('--learning must be on or off')
if (values.check && (count !== 30 || values.learning !== 'on'))
  throw new Error('--check needs 30 heats with learning on')

// The least experienced member of the cast races an average scripted skier.
// Select by skill before seeing any result. Keep both ids and personas fixed.
const rival = values.rider ? persona(values.rider) : cast.toSorted((a, b) => a.skill - b.skill)[0]
if (!rival) throw new Error('unknown rider ' + values.rider)
const course = makeCourse(grid, 'rising-wolf')
const lattice = courseLattice(course)
const lines = linesFor(course)
const learning = values.learning === 'on' ? { episodes: new Map() } : null
const engine = await mindEngine()
const world = await courseWorld(engine, course)
const heats = []
let example
try {
  for (let i = 0; i < count; i++) {
    const seed = first + i
    const drive = minded(rival, lines)
    const moves = watchMoves(new Map([[rival.id, drive.brain]]))
    const entries = [
      { id: 'you', name: 'Player', drive: player('average') },
      { id: rival.id, name: rival.name, persona: rival, drive },
    ]
    const { heat, field } = await runMindHeat(course, entries, {
      seed,
      engine,
      world,
      lines,
      lattice,
      learning,
      rules: '2',
    })
    if (!field || field.failed || field.stats.errors) throw new Error('Mind failed on seed ' + seed)
    const changes = moves(heat, field.stats)
    if (!example && changes.recallExample) example = { seed, ...changes.recallExample }
    const result = {
      seed,
      falls: heat.riders.find((r) => r.id === rival.id).race.falls,
      episodes: learning?.episodes.get(rival.id)?.length ?? 0,
      turns: changes.turns,
      moves: changes.moves,
      recalls: changes.reasons.recall,
      recallChanges: changes.recallChanges,
      shadowLaneChanges: changes.shadowLaneChanges,
    }
    heats.push(result)
    console.error(JSON.stringify(result))
  }
} finally {
  if (learning) await closeShadow(learning)
  await world.free()
}

const sum = (name, rows = heats) => rows.reduce((n, row) => n + row[name], 0)
const firstTen = count >= 20 ? sum('falls', heats.slice(0, 10)) : null
const lastTen = count >= 20 ? sum('falls', heats.slice(-10)) : null
console.log(
  JSON.stringify({
    course: course.id,
    rider: rival.id,
    learning: values.learning,
    firstSeed: first,
    heats: count,
    firstTen,
    lastTen,
    improved: count >= 20 ? lastTen < firstTen : null,
    episodes: heats.at(-1).episodes,
    turns: sum('turns'),
    moves: sum('moves'),
    recalls: sum('recalls'),
    recallChanges: sum('recallChanges'),
    shadowLaneChanges: sum('shadowLaneChanges'),
    example: example ?? null,
  }),
)
if (values.check) {
  assert.ok(lastTen < firstTen, 'Fewer crashes in the final ten heats')
  assert.ok(sum('recallChanges') > 0, 'Recall changed at least one move')
}
