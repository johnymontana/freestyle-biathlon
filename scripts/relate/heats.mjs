// Runs whole heats headlessly and writes them as JSON for later tools:
//   pnpm relate:heats -- --courses all --riders 8 --seeds 20 --out .cache-assets/relate/heats.json
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { lines, makeCourse } from '../../src/geo.js'
import { randomFrom } from '../../src/botany.js'
import { HEATS_FORMAT, entriesFromPersonas, grid, riderStats, runHeat } from './heat-runner.mjs'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    courses: { type: 'string', default: 'all' },
    riders: { type: 'string', default: '8' },
    seeds: { type: 'string', default: '1' },
    out: { type: 'string', default: '.cache-assets/relate/heats.json' },
  },
})
const riders = Number(values.riders)
const seeds = Number(values.seeds)
const ids =
  values.courses === 'all'
    ? lines.toSorted((a, b) => a.run - b.run).map((l) => l.id)
    : values.courses.split(',')

const between = (random, lo, hi) => lo + (hi - lo) * random()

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
    const { heat, updates } = runHeat(course, field(course.run, seed), { seed })
    const micros = ((performance.now() - start) * 1000) / Math.max(1, updates)
    const place = new Map(heat.standings().map((r, i) => [r.id, i + 1]))
    const overtakes = heat.events.filter((e) => e.kind === 'overtake').length
    heats.push({
      course: course.id,
      run: course.run,
      km: Number(course.km),
      seed,
      riders: heat.riders.map(({ id, name, persona, race: r, finishedAt }) => ({
        id,
        name,
        ...persona,
        place: place.get(id),
        time: finishedAt,
        ...Object.fromEntries(riderStats.map((f) => [f, r[f]])),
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
