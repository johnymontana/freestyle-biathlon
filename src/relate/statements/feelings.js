// Crews and the witnesses behind feelings (#204). Crew members include the
// rider itself. Unaffiliated riders have separate solo crews.
import { statement } from './index.js'

export const crews = statement(
  'mind.crews',
  `MATCH (me:Self)
   CREATE (me)-[:CREW]->(:Crew {id: $crew})
   WITH me UNWIND $rivals AS v
   MATCH (r:Rival) WHERE r.id = v.id
   MERGE (other:Crew {id: v.crew}) CREATE (r)-[:CREW]->(other)`,
  'write',
  1,
)

// The caller already distinguishes these events. Each statement rechecks
// the actual Seen node, consumes it once and copies only the cause fields.
// Only a direct shove starts a two-second interval in which a pass earns
// no respect. A shove on a crewmate leaves that clock alone.
export const react = statement(
  'mind.react',
  `MATCH (s:Seen {seq: $seq}) WHERE s.used IS NULL AND s.kind = 'shove'
   WITH s MATCH (me:Self)-[f:FEELS]->(r:Rival)
   WHERE r.id = s.rider AND s.other = me.id
   SET s.used = true, f.shoved = s.t,
       f.grudge = CASE WHEN f.grudge + 0.3 > 1 THEN 1.0 ELSE f.grudge + 0.3 END
   CREATE (r)-[:BECAUSE]->(e:Cause {heat: $heat, seq: s.seq, kind: s.kind, t: s.t, d: s.d,
     rider: s.rider, other: s.other, anger: 0.3, respect: 0.0})
   RETURN properties(e) AS event`,
  'write',
  2,
)

export const defendMate = statement(
  'mind.defendMate',
  `MATCH (s:Seen {seq: $seq}) WHERE s.used IS NULL AND s.kind = 'shove'
   WITH s MATCH (me:Self)-[f:FEELS]->(r:Rival)
   WHERE r.id = s.rider AND EXISTS {
     MATCH (me)-[link:FEELS]->(mate:Rival) WHERE mate.id = s.other AND link.mate
   }
   SET s.used = true,
       f.grudge = CASE WHEN f.grudge + 0.1 > 1 THEN 1.0 ELSE f.grudge + 0.1 END
   CREATE (r)-[:BECAUSE]->(e:Cause {heat: $heat, seq: s.seq, kind: s.kind, t: s.t, d: s.d,
     rider: s.rider, other: s.other, anger: 0.1, respect: 0.0})
   RETURN properties(e) AS event`,
  'write',
  2,
)

export const cleanPass = statement(
  'mind.cleanPass',
  `MATCH (s:Seen {seq: $seq}) WHERE s.used IS NULL AND s.kind = 'overtake'
   WITH s MATCH (me:Self)-[f:FEELS]->(r:Rival)
   WHERE r.id = s.rider AND s.other = me.id AND s.t > coalesce(f.shoved, -3) + 2
   SET s.used = true,
       f.respect = CASE WHEN f.respect + 0.04 > 1 THEN 1.0 ELSE f.respect + 0.04 END
   CREATE (r)-[:BECAUSE]->(e:Cause {heat: $heat, seq: s.seq, kind: s.kind, t: s.t, d: s.d,
     rider: s.rider, other: s.other, anger: 0.0, respect: 0.04})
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
// Resolve the current tactic once per rival before expanding its causes.
export const grudges = /* @__PURE__ */ statement(
  'mind.grudges',
  `MATCH (me:Self)-[f:FEELS]->(r:Rival) WHERE f.grudge >= $threshold
   OPTIONAL MATCH (me)-[i:INTENDS]->(t:Tactic) WHERE i.target = r.id AND i.reason = 'grudge'
   WITH me, f, r, t MATCH (r)-[:BECAUSE]->(e:Cause) WHERE e.anger > 0
   RETURN me.id AS rider, r.id AS target, t.name AS tactic, f.grudge AS grudge,
          e.heat AS heat, e.seq AS seq, e.kind AS kind, e.other AS victim, e.t AS at
   ORDER BY target, heat, seq`,
  'read',
  1,
)
