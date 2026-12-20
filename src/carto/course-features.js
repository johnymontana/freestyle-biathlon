// A course's gates, jumps and crystals (layoutFeatures in src/freestyle.js),
// laid out once per course for the maps and the profile.
import { layoutFeatures } from '../freestyle.js'

const kept = new WeakMap()
export function freestyleLayout(course) {
  if (!kept.has(course)) kept.set(course, layoutFeatures(course))
  return kept.get(course)
}
