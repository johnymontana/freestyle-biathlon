// #61. The player shadow and the private copies each hold at most six rows.
import { statement } from './index.js'

// Relate evaluates SET against the old row. Compute n first so the very
// first observation uses a divisor of one.
export const recordTendency = statement(
  'shadow.record',
  `MERGE (t:Tendency {section: $section})
   ON CREATE SET t.n = 0, t.left = 0, t.speed = 0.0
   WITH t, t.n + 1 AS n
   SET t.n = n, t.left = t.left + $left, t.speed = t.speed + ($speed - t.speed) / n`,
  'write',
  0.5,
)

export const tendencies = statement(
  'shadow.tendencies',
  `MATCH (t:Tendency) WHERE t.n >= $minimum
   RETURN t.section AS section, t.n AS n, t.left AS left, t.speed AS speed ORDER BY section`,
  'read',
  0.5,
)

export const copyTendency = statement(
  'shadow.copy',
  `MERGE (t:Tendency {section: $section})
   SET t.n = $n, t.left = $left, t.speed = $speed`,
  'write',
  0.5,
)
