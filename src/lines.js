// Baked fast, safe and show lines (#40), one JSON file per course from pnpm relate:bake.
// Each file is its own lazy chunk; Node has no import.meta.glob, so there it finds none.
const files = import.meta.env ? import.meta.glob('./assets/lines/*.json', { import: 'default' }) : {}

// The baked lines for a course, or null when its file is missing or of an unknown format (1 to 3 are known).
export async function loadLines(course, found = files) {
  const load = found['./assets/lines/' + course.id + '.json']
  if (!load) return null
  const baked = await load()
  return [1, 2, 3].includes(baked.format) ? baked : null
}
