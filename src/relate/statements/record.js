// What only a whole record can run (../record.js): it takes longer than one paced call may.
import { statement } from './index.js'
import { capBelief } from './history.js'
import { coordinates } from './mind.js'

// The snow a rider saw (mind.sawSnow), what it does to the rider's map (map.reprice) and the changes
// of belief worth keeping (mind.reviseLocal), in one pass. $saw: [{key, spot, run, station, lane,
// kind, conf, t, cell, weight}], ice and wells only; cell is the map cell to price or null, and
// weight what full confidence adds to its price, or null. Two sightings can fall on one coarse cell: the
// stronger counts. Revisions are numbered from $seq in key order. A first sighting makes none. No
// statement here prunes the whole mind, so the caller keeps $seq under its cap.
export const recordSnow = statement(
  'mind.recordSnow',
  `UNWIND $saw AS b
   MERGE (s:Spot {key: b.spot}) ON CREATE SET s.run = b.run, s.station = b.station, s.lane = b.lane
   MERGE (bl:Belief {key: b.key}) ON CREATE SET bl.kind = b.kind, bl += ${coordinates('b.kind')}
   WITH s, b, bl, bl.conf AS prior, bl.source AS previous
   SET bl.conf = (coalesce(prior, b.conf) + b.conf) / 2.0, bl.t = b.t, bl.doubt = false,
       bl.source = CASE WHEN previous = 'crashed' THEN previous ELSE 'saw' END
   MERGE (bl)-[:ABOUT]->(s)
   WITH b, bl, prior, previous ORDER BY b.key
   WITH collect({b: bl, key: b.key, kind: b.kind, cell: b.cell, price: 1 + b.weight * bl.conf, t: b.t,
                 conf: bl.conf, source: bl.source, from: prior, previous: previous}) AS rows
   CALL (rows) {
     UNWIND rows AS r WITH r WHERE r.cell IS NOT NULL
     WITH r.cell AS id, max(CASE WHEN r.kind = 'ice' THEN r.price END) AS ice,
          max(CASE WHEN r.kind = 'well' THEN r.price END) AS well
     MATCH (c:MCell) WHERE c.id = id
     SET c.ice = coalesce(ice, c.ice), c.well = coalesce(well, c.well)
     WITH c MATCH (c)<-[e:MGLIDE]-()
     WITH c, e, coalesce(e.base, e.cost) AS b
     WITH e, b, b * coalesce(c.ice, 1) * coalesce(c.well, 1)
                  * coalesce(c.powder, 1) * coalesce(c.goodLine, 1) AS price
     WHERE e.cost <> price
     FOREACH (_ IN CASE WHEN e.base IS NULL THEN [1] ELSE [] END | SET e.base = b)
     SET e.cost = price
   }
   WITH [r IN rows WHERE r.from IS NOT NULL
         AND (r.previous <> r.source OR abs(r.conf - r.from) > $shift)] AS changed
   CALL (changed) {
     UNWIND range(0, size(changed) - 1) AS i WITH changed[i] AS r, i WITH r, r.b AS b, i
     OPTIONAL MATCH (b)-[w:WAS]->(prev:Revision)
     DELETE w
     CREATE (b)-[:WAS]->(rev:Revision {t: r.t, cause: 'saw', seq: $seq + i + 1, belief: r.key,
       from: r.from, conf: r.conf, source: r.source})
     FOREACH (p IN CASE WHEN prev IS NULL THEN [] ELSE [prev] END | CREATE (rev)-[:BEFORE]->(p))
     WITH rev
     ${capBelief}
   }
   RETURN size(changed) AS revised`,
  'write',
  null,
)
