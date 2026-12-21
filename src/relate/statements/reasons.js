// A spill is a surprise only if it established a new belief. The snow read
// immediately after the crash can already have written another revision.
import { statement } from './index.js'

export const surprise = statement(
  'mind.surprise',
  `MATCH (b:Belief {key: $key})-[:WAS]->(head:Revision)-[:BEFORE*0..1]->(v:Revision)
   MATCH (v)-[:BECAUSE]->(s:Seen)
   WHERE v.cause = 'crashed' AND v.from = 0 AND v.t = $t AND v.event = $event
     AND s.seq = $event AND s.kind = 'fall' AND s.rider = $rider
   RETURN b.key AS key, head.seq AS head, v.seq AS revision, s.seq AS event LIMIT 1`,
  'read',
  1,
)
