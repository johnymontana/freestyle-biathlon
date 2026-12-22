// Post-race reads only (#209). A single rider-side snapshot, including the
// plan and known snow for a quiet race with very few encounters.
import { statement } from './index.js'

export const dossier = statement(
  'mind.dossier',
  `MATCH (me:Self)
   RETURN
     COLLECT { MATCH (r:Rival)-[:BECAUSE]->(c:Cause) WHERE c.anger > 0
       RETURN {id:r.id, heat:c.heat, seq:c.seq, victim:c.other} AS e
       ORDER BY e.heat DESC, e.seq DESC, e.id LIMIT 1 }[0] AS grudge,
     COLLECT { MATCH (p:Payoff)-[:OF]->(t:Tactic)
       WITH t, sum(p.n) AS n, sum(p.n * p.mean) AS score
       RETURN {tactic:t.name, n:n, mean:score / n} AS a ORDER BY a.n DESC, a.tactic LIMIT 1 }[0] AS tactic,
     COLLECT { MATCH (s:Scar) WHERE s.run = $run
       RETURN {tactic:s.tactic, d:s.at.x} AS a ORDER BY id(s) DESC LIMIT 1 }[0] AS scar,
     COLLECT { MATCH (v:Revision)
       WHERE (v.from > 0.5) <> (v.conf > 0.5)
       RETURN {key:v.belief, seq:v.seq, prior:v.from, conf:v.conf, cause:v.cause} AS a
       ORDER BY a.seq DESC LIMIT 1 }[0] AS change,
     COLLECT { MATCH (e:Episode) WITH e.action AS action, count(*) AS n, avg(e.outcome) AS score
       WHERE n >= 5 AND score > 0
       RETURN {action:action, n:n} AS a ORDER BY a.n DESC, a.action LIMIT 1 }[0] AS habit,
     COLLECT { MATCH (s:Step) RETURN count(*) }[0] AS steps,
     COLLECT { MATCH (b:Belief) WHERE b.kind IN ['ice','well'] AND b.conf > 0.5 RETURN count(*) }[0] AS hazards,
     me.skill AS skill`,
  'read',
  12,
)
