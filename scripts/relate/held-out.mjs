// The rule for held-out seeds: seeds from HELD_OUT up are kept for the marks that decide whether a change
// is taken (#430), and no seed below it is. Only the comparison workflow (.github/workflows/mind-frames.yml)
// races them, on a plan that measure-plan.mjs let through. guardSeed refuses them everywhere else, so that
// a slip on a command line can't spend them. No Node import here: a page loads this file too.
export const HELD_OUT = 500001

// Set by the workflow, on the cells of a held-out block alone, to the id of its run. GitHub gives every
// job that id in GITHUB_RUN_ID as well, and the two must agree: a value left in a shell opens nothing.
export const GATE = 'RELATE_HELD_OUT_RUN'

const isHeldOut = (seed) => {
  const n = Number(seed)
  // A heat keeps 32 bits of its seed, so another number can stand for a held-out one.
  return n >= HELD_OUT || n >>> 0 >= HELD_OUT
}

// Throws for a held-out seed outside that workflow. Call it before anything is built. `what` names what
// would race.
export function guardSeed(seed, what = 'this heat', env = globalThis.process?.env ?? {}) {
  if (!isHeldOut(seed) || (/^\d+$/.test(env[GATE] ?? '') && env[GATE] === env.GITHUB_RUN_ID)) return
  throw new Error(
    `seed ${seed} is held out, so ${what} may not race it. Seeds from ${HELD_OUT} up are raced only by the ` +
      'gated workflow (.github/workflows/mind-frames.yml), on a registered plan. Use tuning seeds 1 to 100. ' +
      'The rule is in scripts/relate/held-out.mjs',
  )
}
