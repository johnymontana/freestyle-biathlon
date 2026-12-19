// Runs whole heats headlessly and writes them as JSON for later tools:
//   pnpm relate:heats -- --courses all --riders 8 --seeds 20 [--player novice|average|expert] [--rules 1|2] --out .cache-assets/relate/heats.json
// --policy rival races riders from the cast (src/rivals/personas.js) on the tuned rival policy
// and the baked lines, in place of the seeded baseline field.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { lines, makeCourse } from '../../src/geo.js'
import { HEATS_FORMAT, grid, riderRecord, runHeat, simulate } from './heat-runner.mjs'
import { rival } from '../../src/rivals/policy.js'
import { lineup } from '../../src/rivals/personas.js'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    courses: { type: 'string', default: 'all' },
    riders: { type: 'string', default: '8' },
    seeds: { type: 'string', default: '1' },
    out: { type: 'string', default: '.cache-assets/relate/heats.json' },
    player: { type: 'string' },
    rules: { type: 'string', default: '1' },
    policy: { type: 'string', default: 'baseline' },
  },
})
const riders = Number(values.riders)
const seeds = Number(values.seeds)
const ids =
  values.courses === 'all'
    ? lines.toSorted((a, b) => a.run - b.run).map((l) => l.id)
    : values.courses.split(',')

const traits = ({ skill, risk, aggression, accuracy, flair }) => ({
  skill,
  risk,
  aggression,
  accuracy,
  flair,
})

// One heat of cast riders on the rival policy, following the course's baked lines.
function castHeat(course, seed) {
  const baked = JSON.parse(readFileSync(new URL(`../../src/assets/lines/${course.id}.json`, import.meta.url)))
  const entries = lineup(course, riders, seed).map((p) => ({
    id: p.id,
    name: p.name,
    persona: traits(p),
    drive: rival(p, baked),
  }))
  const { heat, updates } = runHeat(course, entries, { seed, rules: values.rules })
  const place = new Map(heat.standings().map((r, i) => [r.id, i + 1]))
  const record = {
    course: course.id,
    run: course.run,
    km: Number(course.km),
    seed,
    rules: values.rules,
    policy: 'rival',
    riders: heat.riders.map((r) => ({
      id: r.id,
      name: r.name,
      ...r.persona,
      place: place.get(r.id),
      ...riderRecord(r),
    })),
    events: heat.events,
    splits: heat.splits,
  }
  return { heat, updates, record }
}

const heats = []
for (const id of ids) {
  const course = makeCourse(grid, id)
  for (let seed = 1; seed <= seeds; seed++) {
    const start = performance.now()
    const { heat, updates, record } =
      values.policy === 'rival'
        ? castHeat(course, seed)
        : simulate(course, { seed, riders, level: values.player ?? null, rules: values.rules })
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
