// The nine tactics an intent can name, frozen. tests/intent.test.js holds this list to the keys of
// `tactics` and, once #207 lands, the mind ontology. A mind is seeded with these and the range tactics.
// It stands here and not beside intent.js because the race worker loads it: a shared chunk with a module from
// outside this folder would not be lazy (chunkFileNames in vite.config.js).
export const TACTIC_NAMES = Object.freeze([
  'settle',
  'draft',
  'slingshot',
  'undercut',
  'block',
  'shove',
  'send',
  'conserve',
  'recover',
])
