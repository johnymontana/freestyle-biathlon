// Runs whole heats headlessly and writes them as JSON for later tools:
//   pnpm relate:heats -- --courses all --riders 8 --seeds 20 [--player novice|average|expert] [--rules 1|2|1b|3] --out .cache-assets/relate/heats.json
// --policy rival or v2 races riders from the cast (src/rivals/personas.js) on the tuned rival
// policy or policy v2 (#152) and the baked lines, in place of the seeded baseline field. With v2,
// --difficulty easy|normal|hard races that difficulty's riders under the heat director (#153).
// --rules 3 races the graded range (ADR 0050), on policy v3 unless --policy says otherwise, as the game
// does.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { lines, makeCourse } from '../../src/geo.js'
import { HEATS_FORMAT, grid, simulate } from './heat-runner.mjs'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    courses: { type: 'string', default: 'all' },
    riders: { type: 'string', default: '8' },
    seeds: { type: 'string', default: '1' },
    out: { type: 'string', default: '.cache-assets/relate/heats.json' },
    player: { type: 'string' },
    rules: { type: 'string', default: '1' },
    policy: { type: 'string' },
    difficulty: { type: 'string' },
  },
})
const policy = values.policy ?? (values.rules === '3' ? 'v3' : 'baseline')
const riders = Number(values.riders)
const seeds = Number(values.seeds)
const ids =
  values.courses === 'all'
    ? lines.toSorted((a, b) => a.run - b.run).map((l) => l.id)
    : values.courses.split(',')

const heats = []
for (const id of ids) {
  const course = makeCourse(grid, id)
  for (let seed = 1; seed <= seeds; seed++) {
    const start = performance.now()
    const { heat, updates, record } = simulate(course, {
      seed,
      riders,
      level: values.player ?? null,
      rules: values.rules,
      policy,
      difficulty: values.difficulty ?? null,
    })
    const micros = ((performance.now() - start) * 1000) / Math.max(1, updates)
    const overtakes = heat.events.filter((e) => e.kind === 'overtake').length
    heats.push(record)
    console.log(
      `${course.id} seed ${seed}: ${riders} riders, ${updates} updates, ${micros.toFixed(1)} us/update, ${heat.events.length} events, ${overtakes} overtakes`,
    )
  }
}
mkdirSync(dirname(values.out), { recursive: true })
writeFileSync(values.out, JSON.stringify({ format: HEATS_FORMAT, heats }))
