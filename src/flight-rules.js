// Flight rules 1 is the model the tour shipped with and stays frozen. Rules 2 (ADR 0048) runs
// only with ?flight=2 until it becomes the default.
export function flightRulesFor(search) {
  return new URLSearchParams(search).get('flight') === '2' ? 2 : 1
}

// The Handling setting scales the air and the help, never the landing limits.
export const HANDLING = Object.freeze(['assisted', 'standard', 'expert'])
export const handlingScale = Object.freeze({ assisted: 0.5, standard: 1, expert: 1.25 })
