// Runs whole heats headlessly and writes them as JSON for later tools:
//   pnpm relate:heats -- --courses all --riders 8 --seeds 20 --out .cache-assets/relate/heats.json
// --policy rival races riders from the cast (src/rivals/personas.js) on the tuned rival policy
// and the baked lines, in place of seeded baseline riders.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { lines, makeCourse } from '../../src/geo.js'
import { randomFrom } from '../../src/botany.js'
import { HEATS_FORMAT, entriesFromPersonas, grid, riderRecord, runHeat } from './heat-runner.mjs'
import { rival } from '../../src/rivals/policy.js'
import { lineup } from '../../src/rivals/personas.js'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    courses: { type: 'string', default: 'all' },
    riders: { type: 'string', default: '8' },
    seeds: { type: 'string', default: '1' },
    out: { type: 'string', default: '.cache-assets/relate/heats.json' },
    policy: { type: 'string', default: 'baseline' },
  },
})
if (!['baseline', 'rival'].includes(values.policy)) throw new Error('--policy must be baseline or rival')
const riders = Number(values.riders)
const seeds = Number(values.seeds)
const ids =
  values.courses === 'all'
    ? lines.toSorted((a, b) => a.run - b.run).map((l) => l.id)
    : values.courses.split(',')

const between = (random, lo, hi) => lo + (hi - lo) * random()

const traits = ({ skill, risk, aggression, accuracy, flair }) => ({
  skill,
  risk,
  aggression,
  accuracy,
  flair,
})

// Cast riders from lineup() on the rival policy, following the course's baked lines.
function castField(course, seed) {
  const baked = JSON.parse(readFileSync(new URL(`../../src/assets/lines/${course.id}.json`, import.meta.url)))
  return lineup(course, riders, seed).map((p) => ({
    id: p.id,
    name: p.name,
    persona: traits(p),
    drive: rival(p, baked),
  }))
}

// Personas are a seeded draw, so a course and seed always give the same field.
function field(run, seed) {
  const random = randomFrom(Math.imul(seed, 7919) + run)
  return entriesFromPersonas(
    Array.from({ length: riders }, () => ({
      skill: between(random, 0.45, 0.95),
      risk: random(),
      aggression: random(),
      accuracy: between(random, 0.4, 0.95),
      flair: random(),
    })),
  )
}

const heats = []
for (const id of ids) {
  const course = makeCourse(grid, id)
  for (let seed = 1; seed <= seeds; seed++) {
    const start = performance.now()
    const { heat, updates } = runHeat(
      course,
      values.policy === 'rival' ? castField(course, seed) : field(course.run, seed),
      { seed },
    )
    const micros = ((performance.now() - start) * 1000) / Math.max(1, updates)
    const place = new Map(heat.standings().map((r, i) => [r.id, i + 1]))
    const overtakes = heat.events.filter((e) => e.kind === 'overtake').length
    heats.push({
      course: course.id,
      run: course.run,
      km: Number(course.km),
      seed,
      riders: heat.riders.map((r) => ({
        id: r.id,
        name: r.name,
        ...r.persona,
        place: place.get(r.id),
        ...riderRecord(r),
      })),
      events: heat.events,
      splits: heat.splits,
    })
    console.log(
      `${course.id} seed ${seed}: ${riders} riders, ${updates} updates, ${micros.toFixed(1)} us/update, ${heat.events.length} events, ${overtakes} overtakes`,
    )
  }
}
mkdirSync(dirname(values.out), { recursive: true })
writeFileSync(values.out, JSON.stringify({ format: HEATS_FORMAT, heats }))
