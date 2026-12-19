// Baked fast, safe and show lines (#40), one JSON file per course from pnpm relate:bake.
// Each file is its own lazy chunk; Node has no import.meta.glob, so there it finds none.
const files = import.meta.env ? import.meta.glob('./assets/lines/*.json', { import: 'default' }) : {}

// The format pnpm relate:bake writes; files of any other format are ignored.
export const LINES_FORMAT = 3

// The baked lines for a course, or null when its file is missing or of another format.
export async function loadLines(course, found = files) {
  const load = found['./assets/lines/' + course.id + '.json']
  if (!load) return null
  const baked = await load()
  return baked.format === LINES_FORMAT ? baked : null
}
