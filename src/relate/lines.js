// Baked fast, safe and show lines (#40), one JSON file per course from pnpm relate:bake.
// Each file is its own lazy chunk; Node has no import.meta.glob, so there it finds none.
const files = import.meta.env ? import.meta.glob('../assets/lines/*.json', { import: 'default' }) : {}

// The format pnpm relate:bake writes. Format 4 adds tow zones (#146); a format 3 file still loads,
// with none. Files of any other format are ignored with a warning.
export const LINES_FORMAT = 4
const OLDER = { 3: (baked) => ({ ...baked, towZones: [] }) }

// The baked lines for a course, or null when its file is missing or of an unknown format.
// Tooling only for now: the bake and the tests use it, and no game module imports it yet.
export async function loadLines(course, found = files) {
  const load = found['../assets/lines/' + course.id + '.json']
  if (!load) return null
  const baked = await load()
  if (baked.format === LINES_FORMAT) return baked
  if (OLDER[baked.format]) return OLDER[baked.format](baked)
  console.warn(
    `baked lines for ${course.id} are format ${baked.format}, not ${LINES_FORMAT}: run pnpm relate:bake`,
  )
  return null
}

// One step per station of a baked line: its lane and an action, 'jump' where the line takes a
// jump, 'fork' where it enters a glade from the piste, else 'ride'. `lattice` is the course's.
export function lineSteps(lattice, lines, profile) {
  const line = lines.lines[profile]
  const jumpAt = new Set(line.jumps.map((id) => Math.round(lattice.features[id].d / lines.step)))
  const action = (i) => {
    if (jumpAt.has(i)) return 'jump'
    const entersGlade = line.glade[i] >= 0 && (i === 0 || line.glade[i - 1] < 0)
    return entersGlade ? 'fork' : 'ride'
  }
  return line.lane.map((lane, i) => ({ i, station: i, lane, action: action(i) }))
}
