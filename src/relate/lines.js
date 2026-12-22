// Baked fast, safe and show lines (#40), one JSON file per course from pnpm relate:bake.
// Each file is its own lazy chunk; Node has no import.meta.glob, so there it finds none.
const files = import.meta.env ? import.meta.glob('../assets/lines/*.json', { import: 'default' }) : {}

// The format pnpm relate:bake writes. Format 5 adds par under rules 2 (#260) and format 4 tow
// zones (#146); a format 4 or 3 file still loads, without them. Files of any other format are
// ignored with a warning.
export const LINES_FORMAT = 5
const OLDER = {
  3: (baked) => OLDER[4]({ ...baked, towZones: [] }),
  4: (baked) => ({ ...baked, rulesPar: {} }),
}

// A course's par under a rules version (#260): baked from heats under those rules, else the par of
// the same rules under the old range (rules 2's for version 3, ADR 0050) until the graded range
// has pars of its own (#328), else the rules 1 par. A Time Challenge always races rules 1 par.
const OLD_RANGE = { '1b': '1', 3: '2' }
export const parFor = (lines, rules = '1') =>
  lines ? (lines.rulesPar?.[rules] ?? lines.rulesPar?.[OLD_RANGE[rules]] ?? lines.par) : null

// The baked lines for a course, or null when its file is missing or of an unknown format.
// main.js loads them for a heat; formats.js and rivals/field.js read their par with parFor.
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
