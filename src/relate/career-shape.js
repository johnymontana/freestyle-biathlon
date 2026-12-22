// The career store's plain data (#70, #71, #73, ADR 0047): its schema version, labels and
// relationship types, the shape a backup file may take, and the store's limits. No statements
// here, so src/relate/career.js and career-write.js can read it without the statement helper.

// The schema version this code writes. A store with a newer one opens read-only.
// Schema 2 (#326) adds the graded range's SHOT relationships.
export const SCHEMA = 2

export const LABELS = Object.freeze(['Meta', 'Rider', 'Heat', 'Moment', 'Stop', 'Trait'])
// Each relationship type with the labels at its ends, for the row dump's restore.
export const TYPES = Object.freeze({
  RODE: ['Rider', 'Heat'],
  BEAT: ['Rider', 'Rider'],
  IN: ['Moment', 'Heat'],
  BY: ['Moment', 'Rider'],
  PASSED: ['Moment', 'Rider'],
  AT_STOP: ['Heat', 'Stop'],
  PERSONA: ['Rider', 'Trait'],
  SHOT: ['Rider', 'Heat'],
})

// What a career file may hold (#73): every label's and type's property names with their value
// types, the properties a node must have, and the limits src/relate/rows.js checks before the
// engine sees anything. A property set to null is absent, so every listed property is optional
// unless `required` names it.
const int = 'integer'
const num = 'number'
const str = 'string'
export const SHAPE = Object.freeze({
  format: 'glacier-rush-career',
  schema: SCHEMA,
  maxBytes: 8 * 1024 * 1024,
  // A full career of KEEP_HEATS heats holds about 15,700 nodes and 46,600 relationships, 8,000 of
  // them SHOT; the limits leave room for that and keep an import well inside the page's wait on a phone.
  maxNodes: 20_000,
  maxRels: 60_000,
  maxString: 200,
  labels: Object.freeze({
    Meta: Object.freeze({ schema: int, engine: str }),
    Rider: Object.freeze({ id: str, name: str, kind: str }),
    Heat: Object.freeze({ n: int, run: int, course: str, at: num, seed: num }),
    Moment: Object.freeze({ kind: str, t: num, d: num, cause: str, other: str }),
    Stop: Object.freeze({ site: str }),
    Trait: Object.freeze({
      skill: num,
      risk: num,
      aggression: num,
      accuracy: num,
      flair: num,
      mistake: num,
      form: num,
      asOf: int,
    }),
  }),
  required: Object.freeze({ Meta: ['schema'], Rider: ['id'], Heat: ['n'], Stop: ['site'] }),
  types: Object.freeze({
    RODE: Object.freeze({ pos: int, time: num, score: num }),
    BEAT: Object.freeze({ n: int }),
    IN: Object.freeze({}),
    BY: Object.freeze({}),
    PASSED: Object.freeze({}),
    AT_STOP: Object.freeze({}),
    PERSONA: Object.freeze({}),
    SHOT: Object.freeze({ stage: str, hits: int, time: num, mat: num }),
  }),
  ends: TYPES,
  // Types that may link the same two nodes more than once, told apart by one property, which each
  // such link must carry with one of these values: a rider shoots prone and standing in one heat
  // (#326, STAGES in src/range-grades.js).
  keyed: Object.freeze({
    SHOT: Object.freeze({ by: 'stage', values: Object.freeze(['prone', 'standing']) }),
  }),
})

// Most recent heats kept; older ones are pruned, keeping head-to-head counts.
export const KEEP_HEATS = 500
// Moments kept per heat, and persona snapshots kept per rider.
export const MOMENTS = 30
export const TRAITS_PER_RIDER = 5
