// What only a whole record can run (../record.js): it takes longer than one paced call may.
import { statement } from './index.js'
import { coordinates } from './mind.js'

// The snow a rider saw (mind.sawSnow, with its rows) and what it does to the rider's map
// (map.reprice), in one statement. $saw: [{key, spot, run, station, lane, kind, conf, t, cell,
// weight}], ice and wells only and no two of a kind on one cell. cell is the map cell to price, and
// weight what full confidence adds to its price, or null on a blind map.
export const recordSnow = statement(
  'mind.recordSnow',
  `UNWIND $saw AS b
   MERGE (s:Spot {key: b.spot}) ON CREATE SET s.run = b.run, s.station = b.station, s.lane = b.lane
   MERGE (bl:Belief {key: b.key}) ON CREATE SET bl.kind = b.kind, bl += ${coordinates('b.kind')}
   WITH s, b, bl, bl.conf AS prior, bl.source AS previous
   SET bl.conf = (coalesce(prior, b.conf) + b.conf) / 2.0, bl.t = b.t, bl.doubt = false,
       bl.source = CASE WHEN previous = 'crashed' THEN previous ELSE 'saw' END
   MERGE (bl)-[:ABOUT]->(s)
   WITH b, bl, prior, previous
   CALL (b, bl) {
     MATCH (c:MCell) WHERE c.id = b.cell
     SET c.ice = CASE WHEN b.kind = 'ice' THEN 1 + b.weight * bl.conf ELSE c.ice END,
         c.well = CASE WHEN b.kind = 'well' THEN 1 + b.weight * bl.conf ELSE c.well END
     WITH c MATCH (c)<-[e:MGLIDE]-()
     WITH c, e, coalesce(e.base, e.cost) AS base
     WITH e, base, base * coalesce(c.ice, 1) * coalesce(c.well, 1)
                        * coalesce(c.powder, 1) * coalesce(c.goodLine, 1) AS price
     WHERE e.cost <> price
     FOREACH (_ IN CASE WHEN e.base IS NULL THEN [1] ELSE [] END | SET e.base = base)
     SET e.cost = price
   }
   RETURN b.station AS station, b.lane AS lane, bl.kind AS kind, bl.conf AS conf,
          bl.key AS key, prior AS from, previous, bl.source AS source`,
  'write',
  null,
)
