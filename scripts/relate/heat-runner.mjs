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

// The heats file format. Format 2 gives tree strikes their own event kind, 'tree'.
export const HEATS_FORMAT = 2

const dt = 1 / 60
const limit = 900

export const entriesFromPersonas = (personas) =>
  personas.map((persona, i) => ({
    id: 'r' + (i + 1),
    name: 'Rider ' + (i + 1),
    persona,
    drive: baseline(persona),
  }))

// Steps a heat until everyone finishes or the time limit, calling each(heat) after every
// update; returns the heat and its update count.
export function runHeat(course, entries, { seed, each = () => {} }) {
  const heat = new Heat(course, entries, { seed })
  let updates = 0
  for (; heat.clock < limit && !heat.done; updates++) {
    heat.update(dt, new Set(), 0)
    each(heat)
  }
  return { heat, updates }
}
