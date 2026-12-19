// The one way scripts run a headless heat: load the grid, build the field, step it to the finish.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../../src/terrain.js'
import { Heat } from '../../src/heat.js'
import { baseline } from '../../src/rivals/policy.js'

const data = gunzipSync(readFileSync(new URL('../../src/assets/geo/glacier.bin', import.meta.url)))
export const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))

// The Race counters every report and golden summary carries.
export const riderStats = [
  'gates',
  'hits',
  'bulls',
  'tricks',
  'stomps',
  'woods',
  'gems',
  'passes',
  'treeHits',
  'score',
]

// The heats file format. Format 2 gives tree strikes their own event kind, 'tree';
// format 3 writes each heat's km as a number.
export const HEATS_FORMAT = 3

const dt = 1 / 60
// Race seconds after which a heat counts as unfinished.
export const LIMIT = 900

// A rider's Race counters and finish time, as heats files and golden summaries record them.
export const riderRecord = (rider) => ({
  ...Object.fromEntries(riderStats.map((f) => [f, rider.race[f]])),
  time: rider.finishedAt,
})

// The fixed eight-rider field of skill, risk, aggression, accuracy and flair that the golden
// heats and the line bake race.
export const baselineField = [
  [0.95, 0.2, 0.3, 0.9, 0.3],
  [0.85, 0.7, 0.6, 0.8, 0.8],
  [0.75, 0.5, 0.5, 0.7, 0.5],
  [0.65, 0.9, 0.8, 0.6, 0.9],
  [0.55, 0.3, 0.2, 0.5, 0.2],
  [0.9, 0.6, 0.9, 0.45, 0.6],
  [0.7, 0.1, 0.4, 0.95, 0.1],
  [0.5, 0.8, 0.7, 0.4, 0.7],
].map(([skill, risk, aggression, accuracy, flair]) => ({ skill, risk, aggression, accuracy, flair }))

export const entriesFromPersonas = (personas) =>
  personas.map((persona, i) => ({
    id: 'r' + (i + 1),
    name: 'Rider ' + (i + 1),
    persona,
    drive: baseline(persona),
  }))

// Steps a heat until everyone finishes; returns the heat and its update count. A heat still
// running after `limit` race seconds throws, so no caller records an unfinished heat.
export function runHeat(course, entries, { seed, limit = LIMIT }) {
  const heat = new Heat(course, entries, { seed })
  let updates = 0
  for (; heat.clock < limit && !heat.done; updates++) heat.update(dt, new Set(), 0)
  if (!heat.done) throw new Error(`${course.id} seed ${seed}: heat unfinished after ${limit} s`)
  return { heat, updates }
}
