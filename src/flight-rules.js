// Flight rules 1 is the model the tour shipped with and stays frozen. Rules 2 (ADR 0049) is the
// default; ?flight=1 flies rules 1 for comparison, and a flight whose rules 2 chunk cannot load
// falls back to it.
export const FLIGHT_RULES = Object.freeze([1, 2])
export function flightRulesFor(search) {
  return new URLSearchParams(search).get('flight') === '1' ? 1 : 2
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
