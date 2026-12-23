// Fixed snapshots for the live debugger (#383). Each read returns the selected
// nodes and only relationships whose two endpoints are in that selection.
// Keep the bounds in Cypher so larger graphs never cross the worker boundary.
import { statement } from './index.js'

// Prefer cells ahead at the caps. GLIDE advances one station, so the destination
// always precedes the source, including when the last group is cut short.
// Skip expansion at the upper boundary. graph-reads.js reuses this ordering.
export const world = statement(
  'graph.world',
  `MATCH (c:Cell) WHERE c.station IN range($lo, $hi)
   WITH c, CASE WHEN c.station < $hi THEN c END AS source ORDER BY c.station DESC, c.id LIMIT 150
   OPTIONAL MATCH (source)-[e:GLIDE]->()
   WITH collect(DISTINCT c) AS cells, collect(e) AS glides
   RETURN cells AS nodes, glides[0..300] AS edges`,
  'read',
  3,
)

// Walk back from each rider's LAST, so one busy rider cannot hide the field.
export const heat = statement(
  'graph.heat',
  `MATCH (r:Rider)
   WITH r LIMIT 8
   OPTIONAL MATCH (r)-[l:LAST]->(:Event)<-[:NEXT*0..4]-(e:Event)
   OPTIONAL MATCH (e)-[x]->()
   WITH collect(DISTINCT r) + collect(DISTINCT e) AS visible,
        collect(DISTINCT l) + collect(x) AS links
   RETURN visible AS nodes,
     [edge IN links WHERE endNode(edge) IN visible][0..300] AS edges`,
  'read',
  3,
)

// A mind can have no map. Read its own live costs, never the world's GLIDEs.
// Up to 9 people and tactics, 8 steps, 24 spots, 32 beliefs and 54 map cells,
// then 6 trunks somebody struck, their spots and the 11 latest strikes there.
export const mind = statement(
  'graph.mind',
  `WITH COLLECT { MATCH (s:Spot) WHERE s.station IN range($s, $s + 7) RETURN s LIMIT 24 } AS spots,
     COLLECT { MATCH (p:Trunk)-[:ON]->(s:Spot) WHERE s.station IN range($s, $s + 7)
               RETURN p ORDER BY p.d, p.key LIMIT 6 } AS trunks
   WITH spots + trunks
     + COLLECT { UNWIND trunks AS p MATCH (p)-[:ON]->(s) WHERE NOT s IN spots RETURN DISTINCT s }
     + COLLECT { UNWIND trunks AS p MATCH (p)<-[:AT]-(k:Strike) RETURN k ORDER BY k.seq DESC LIMIT 11 }
     + COLLECT { UNWIND spots AS s MATCH (s)<-[:ABOUT]-(b:Belief) RETURN b LIMIT 32 }
     + COLLECT { MATCH (me:Self) RETURN me LIMIT 1 }
     + COLLECT { MATCH (r:Rival) RETURN r LIMIT 7 }
     + COLLECT { MATCH (:Self)-[:INTENDS]->(t:Tactic) RETURN t LIMIT 1 }
     + COLLECT { MATCH (p:Step) WHERE p.station IN range($s, $s + 7) RETURN p LIMIT 8 }
     + COLLECT { MATCH (m:MCell) WHERE m.id IN range($first, $last) RETURN m LIMIT 54 }
     AS visible
   RETURN visible AS nodes,
     COLLECT { UNWIND visible AS a MATCH (a)-[e]->(b)
               WHERE b IN visible RETURN e LIMIT 300 } AS edges`,
  'read',
  3,
)

// Give actual deliveries priority over other claims. A pending offer is
// private, even when both the claim and its intended recipient are visible.
export const paddock = statement(
  'graph.paddock',
  `WITH COLLECT {
     MATCH (c:Claim)-[d:SHARED_WITH]->()
     WITH c, max(id(d)) AS latest ORDER BY latest DESC LIMIT 24 RETURN c
   } AS shared
   WITH shared + COLLECT {
     MATCH (c:Claim) WHERE NOT c IN shared RETURN c ORDER BY c.t DESC LIMIT 16
   } AS claims
   WITH COLLECT { MATCH (r:Rider) RETURN r LIMIT 8 } + claims
     + COLLECT { UNWIND claims AS c MATCH (c)-[:ABOUT]->(s:Spot) RETURN DISTINCT s LIMIT 40 }
     AS visible
   RETURN visible AS nodes,
     COLLECT { UNWIND visible AS a MATCH (a)-[e]->(b)
               WHERE type(e) <> 'OFFERS' AND b IN visible RETURN e LIMIT 300 } AS edges`,
  'read',
  3,
)

export const career = statement(
  'graph.career',
  `MATCH (r:Rider) WHERE r.id IN $field
   WITH r LIMIT 8
   WITH collect(r) AS riders
   RETURN riders AS nodes,
     COLLECT { UNWIND riders AS a MATCH (a)-[e:BEAT]->(b)
               WHERE b IN riders RETURN e LIMIT 300 } AS edges`,
  'read',
  3,
)
