// Flight rules 1 is the model the tour shipped with and stays frozen. Rules 2 (ADR 0049) runs
// only with ?flight=2 until it becomes the default.
export function flightRulesFor(search) {
  return new URLSearchParams(search).get('flight') === '2' ? 2 : 1
}

// The rules 2 module for a flight, from `load` (a dynamic import), or null for rules 1. If it
// cannot load, as when a page outlives a redeploy, the flight falls back to rules 1 and
// `fallback` says why.
export async function flightModel(rules, load) {
  if (rules !== 2) return { model: null }
  try {
    return { model: await load() }
  } catch (error) {
    return { model: null, fallback: error }
  }
}

// The Handling setting scales the air and the help, never the landing limits.
export const HANDLING = Object.freeze(['assisted', 'standard', 'expert'])
export const handlingScale = Object.freeze({ assisted: 0.5, standard: 1, expert: 1.25 })
