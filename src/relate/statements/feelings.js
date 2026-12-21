// Crews and the witnesses behind feelings (#204). Crew members include the
// rider itself. Unaffiliated riders have separate solo crews.
import { statement } from './index.js'

export const crews = statement(
  'mind.crews',
  `MATCH (me:Self)
   MERGE (c:Crew {id: $crew}) CREATE (me)-[:CREW]->(c)
   WITH me UNWIND $rivals AS v
   MATCH (r:Rival) WHERE r.id = v.id
   MERGE (other:Crew {id: v.crew}) CREATE (r)-[:CREW]->(other)`,
  'write',
  1,
)

// Seen is a rolling buffer. Copy only events that changed a feeling into the
// longer-lived explanation. A pass within two seconds of a shove on the
// same rider doesn't earn respect. Consume each sighting only once.
// Resolve the indexed sighting and its actor first. The FEELS link to
// the victim already records whether they belong to the witness's crew.
export const react = statement(
  'mind.react',
  `MATCH (s:Seen {seq: $seq}) WHERE s.used IS NULL
   WITH s MATCH (me:Self)-[f:FEELS]->(r:Rival)
   WHERE r.id = s.rider
   WITH s, me, f, r
   OPTIONAL MATCH (me)-[link:FEELS]->(mate:Rival) WHERE mate.id = s.other
   WITH s, me, f, r, link
   WHERE ((s.kind = 'shove' AND (s.other = me.id OR link.mate))
       OR (s.kind = 'overtake' AND s.other = me.id AND s.t > coalesce(f.shoved, -3) + 2))
   WITH s, r, f, s.kind = 'shove' AND s.other = me.id AS hit,
     CASE WHEN s.kind = 'overtake' THEN 0.0 WHEN s.other = me.id THEN 0.3 ELSE 0.1 END AS a,
     CASE WHEN s.kind = 'overtake' THEN 0.04 ELSE 0.0 END AS b
   SET s.used = true, f.shoved = CASE WHEN hit THEN s.t ELSE f.shoved END,
       f.grudge = CASE WHEN f.grudge + a > 1 THEN 1.0 ELSE f.grudge + a END,
       f.respect = CASE WHEN f.respect + b > 1 THEN 1.0 ELSE f.respect + b END
   CREATE (r)-[:BECAUSE]->(e:Cause {heat: $heat, seq: s.seq, kind: s.kind, t: s.t, d: s.d,
     rider: s.rider, other: s.other, anger: a, respect: b})
   RETURN properties(e) AS event`,
  'write',
  2,
)

export const restore = statement(
  'mind.restoreCauses',
  `UNWIND $events AS e
   MATCH (r:Rival) WHERE r.id = e.rider
   CREATE (r)-[:BECAUSE]->(c:Cause) SET c = e`,
  'write',
  2,
)

// Include the last recorded intent when it targeted this rival. A feeling is private
// until acted on. The explanation stays in the owner's graph.
export const grudges = /* @__PURE__ */ statement(
  'mind.grudges',
  `MATCH (me:Self)-[f:FEELS]->(r:Rival) WHERE f.grudge >= $threshold
   WITH me, f, r MATCH (r)-[:BECAUSE]->(e:Cause) WHERE e.anger > 0
   OPTIONAL MATCH (me)-[i:INTENDS]->(t:Tactic) WHERE i.target = r.id AND i.reason = 'grudge'
   RETURN me.id AS rider, r.id AS target, t.name AS tactic, f.grudge AS grudge,
          e.heat AS heat, e.seq AS seq, e.kind AS kind, e.other AS victim, e.t AS at
   ORDER BY target, heat, seq`,
  'read',
  1,
)
