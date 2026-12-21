// What a rider sees of the snow ahead (#59), read from the world relate of the course (#44): the
// course graph's :Cell nodes, never a mind. src/relate/senses.js runs it on the rider's turn.
import { statement } from './index.js'

// The two worst hazard cells in the rider's view: piste stations $from to $to - 1, lanes $lo to
// $hi. Piste cell ids are station × $lanes + lane (cellId in src/relate/lattice.js), so the read
// seeks the cell_id constraint, at about half the cost of a station range. Ties go to the lower
// key, so a turn repeats.
export const inView = statement(
  'senses.inView',
  `UNWIND range($from, $to - 1) AS st
   UNWIND range($lo, $hi) AS ln
   MATCH (c:Cell) WHERE c.id = st * $lanes + ln AND c.line = -1 AND (c.ice > 0.3 OR c.well > 0.2)
   RETURN c.key AS key, c.station AS st, c.lane AS lane, c.ice AS ice, c.well AS well
   ORDER BY c.ice + c.well DESC, key LIMIT 2`,
  'read',
  1,
)

// One immutable projection per world, ranked as inView so a rider takes just the first two
// cells within its own sight. No cell outside that window reaches a mind.
export const snow = statement(
  'senses.snow',
  `MATCH (c:Cell) WHERE c.line = -1 AND (c.ice > 0.3 OR c.well > 0.2)
   RETURN c.key AS key, c.station AS st, c.lane AS lane, c.ice AS ice, c.well AS well
   ORDER BY c.ice + c.well DESC, key`,
  'read',
  30,
)
