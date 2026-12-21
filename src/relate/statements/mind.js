// A rider's mind (#58): one small relate per AI rider. It refers to places by the lattice
// cell key from #45 and never holds :Cell nodes, so no query in it reaches course ground truth.
// Later issues add labels (Tactic #201; Context, Payoff and Scar #203) beside these, not in place of them.
import { statement } from './index.js'
import { historySchema } from './history.js'

export const spotKey = statement(
  'mind.spotKey',
  'CREATE CONSTRAINT spot_key FOR (s:Spot) REQUIRE s.key IS UNIQUE',
  'schema',
  null,
)
export const beliefKey = statement(
  'mind.beliefKey',
  'CREATE CONSTRAINT belief_key FOR (b:Belief) REQUIRE b.key IS UNIQUE',
  'schema',
  null,
)
export const spotStation = statement(
  'mind.spotStation',
  'CREATE INDEX spot_station FOR (s:Spot) ON (s.station)',
  'schema',
  null,
)
export const stepStation = statement(
  'mind.stepStation',
  'CREATE INDEX step_station FOR (s:Step) ON (s.station)',
  'schema',
  null,
)
export const stepI = statement('mind.stepI', 'CREATE INDEX step_i FOR (s:Step) ON (s.i)', 'schema', null)
export const rivalId = statement(
  'mind.rivalId',
  'CREATE INDEX rival_id FOR (r:Rival) ON (r.id)',
  'schema',
  null,
)

export const tacticName = statement(
  'mind.tacticName',
  'CREATE CONSTRAINT tactic_name FOR (t:Tactic) REQUIRE t.name IS UNIQUE',
  'schema',
  null,
)
export const seenSeq = statement(
  'mind.seenSeq',
  'CREATE INDEX seen_seq FOR (s:Seen) ON (s.seq)',
  'schema',
  null,
)

export const schema = [
  spotKey,
  beliefKey,
  spotStation,
  stepStation,
  stepI,
  rivalId,
  tacticName,
  seenSeq,
  ...historySchema,
]

// $names: TACTIC_NAMES from src/rivals/intent.js (#201), one :Tactic each.
export const seedTactics = statement(
  'mind.seedTactics',
  'UNWIND $names AS name CREATE (:Tactic {name: name})',
  'write',
  null,
)

// The intent the rider holds (#201): one INTENDS from the Self to its tactic, replacing the last.
// $target is a rider id or null, $lane an offset in metres or null, $expiry and $t heat clock
// seconds, $reason one of REASONS. The predicate stays in WHERE (relatedb/relate#2165).
export const intends = statement(
  'mind.intends',
  `MATCH (me:Self)
   CALL (me) { MATCH (me)-[old:INTENDS]->() DELETE old }
   WITH me MATCH (t:Tactic) WHERE t.name = $tactic
   CREATE (me)-[:INTENDS {target: $target, lane: $lane, expiry: $expiry, reason: $reason, t: $t}]->(t)`,
  'write',
  0.5,
)

// The worker registers this whole catalog by name. Keep the standalone
// simulation and inspection queries available in Node and the dev server.
// Production races use turn, sawSnow and witnessed reactions instead.
export const intended =
  !import.meta.env?.PROD &&
  statement(
    'mind.intended',
    `MATCH (:Self)-[i:INTENDS]->(t:Tactic)
   RETURN t.name AS tactic, i.target AS target, i.lane AS lane, i.expiry AS expiry, i.reason AS reason, i.t AS t`,
    'read',
    1,
  )

// One turn's perception (#59, #202): the rider's situation on the Self ($s: place, gapAhead,
// gapBehind, boost, balance, chain, toRange, toFinish, and under rules 2 tow and penalties, and
// view) and a NEAR to each rider in view
// ($near: [{id, along, across, closing, tow}], at most four), replacing the last turn's. The
// predicate stays in WHERE (relatedb/relate#2165). The parts below run only when they have rows:
// an empty CALL subquery still costs about 0.1 ms.
export const perceive = statement(
  'mind.perceive',
  `MATCH (me:Self)
   SET me += $s, me.t = $t
   WITH me
   CALL (me) { MATCH (me)-[old:NEAR]->() DELETE old }
   CALL (me) {
     UNWIND $near AS n
     MATCH (r:Rival) WHERE r.id = n.id
     CREATE (me)-[:NEAR {along: n.along, across: n.across, closing: n.closing, tow: n.tow}]->(r)
   }
   RETURN me.t AS t`,
  'write',
  1,
)

// No riders on either of two successive turns. The first empty view
// already removed every link, so only the situation can have changed.
export const situation = statement(
  'mind.situation',
  'MATCH (me:Self) SET me += $s, me.t = $t RETURN me.t AS t',
  'write',
  1,
)

// The race events the rider witnessed since its last turn ($seen: [{seq, kind, rider, other, d,
// t}]), keeping the newest 32 :Seen (#202).
export const witness = statement(
  'mind.witness',
  `UNWIND $seen AS e
   CREATE (:Seen {seq: e.seq, kind: e.kind, rider: e.rider, other: e.other, d: e.d, t: e.t})
   WITH count(*) AS added
   MATCH (old:Seen) WITH old ORDER BY old.seq DESC SKIP 32 DETACH DELETE old`,
  'write',
  1,
)

// What the rider saw of the snow on its turn (#59, $saw: [{key, spot, run, station, lane, kind,
// conf, t}]): a belief from sight, or a held one moved halfway to the new reading.
// Seeing a patch first hand confirms scouting or a tip. A crash stays the source.
// Snapshot the old properties before SET so JavaScript can skip unchanged revisions.
export const sawSnow = statement(
  'mind.sawSnow',
  `UNWIND $saw AS b
   MERGE (s:Spot {key: b.spot}) ON CREATE SET s.run = b.run, s.station = b.station, s.lane = b.lane
   MERGE (bl:Belief {key: b.key}) ON CREATE SET bl.kind = b.kind
   WITH s, b, bl, bl.conf AS prior, bl.source AS previous
   SET bl.conf = (coalesce(prior, b.conf) + b.conf) / 2.0, bl.t = b.t, bl.doubt = false,
       bl.source = CASE WHEN previous = 'crashed' THEN previous ELSE 'saw' END
   MERGE (bl)-[:ABOUT]->(s)
   RETURN s.station AS station, s.lane AS lane, bl.kind AS kind, bl.conf AS conf,
          bl.key AS key, prior AS from, previous, bl.source AS source`,
  'write',
  1,
)

// A crash where the rider believed nothing of this kind (#59): a belief from the crash at full
// confidence. This includes a hazard previously dismissed as absent.
export const crashed = statement(
  'mind.crashed',
  `MERGE (s:Spot {key: $spot}) ON CREATE SET s.run = $run, s.station = $st, s.lane = $lane
   MERGE (b:Belief {key: $key}) ON CREATE SET b.kind = $kind
   WITH s, b, b.conf AS prior, b.source AS previous
   FOREACH (_ IN CASE WHEN prior IS NULL OR b.doubt = true THEN [1] ELSE [] END |
     SET b.conf = 1, b.t = $t, b.source = 'crashed', b.doubt = false)
   MERGE (b)-[:ABOUT]->(s)
   RETURN b.key AS key, prior AS from, previous, b.source AS source, b.conf AS conf`,
  'write',
  1,
)

// The persona: each trait from 0 to 1.
export const createSelf = statement(
  'mind.createSelf',
  `CREATE (:Self {id: $id, name: $name, skill: $skill, risk: $risk, aggression: $aggression,
     accuracy: $accuracy, flair: $flair})`,
  'write',
  null,
)

// $rivals: [{id, name, respect, grudge, trust, mate}].
export const loadRivals = statement(
  'mind.loadRivals',
  `MATCH (s:Self) UNWIND $rivals AS r
   CREATE (s)-[:FEELS {respect: r.respect, grudge: r.grudge, trust: r.trust, mate: r.mate, wins: 0, losses: 0}]->(:Rival {id: r.id, name: r.name})`,
  'write',
  null,
)

// $beliefs: [{key, spot, run, station, lane, kind, conf, t, source}]. A spot may carry several kinds.
export const loadBeliefs = statement(
  'mind.loadBeliefs',
  `UNWIND $beliefs AS b
   MERGE (s:Spot {key: b.spot}) ON CREATE SET s.run = b.run, s.station = b.station, s.lane = b.lane
   MERGE (bl:Belief {key: b.key}) ON CREATE SET bl.kind = b.kind, bl.conf = b.conf, bl.t = b.t, bl.source = b.source
   MERGE (bl)-[:ABOUT]->(s)`,
  'write',
  2,
)

// $steps: [{i, station, lane, action}], one per station of the rider's baked line.
export const loadSteps = statement(
  'mind.loadSteps',
  'UNWIND $steps AS st CREATE (:Step {i: st.i, station: st.station, lane: st.lane, action: st.action})',
  'write',
  null,
)

// $n: the number of steps. The predicates stay in WHERE (relatedb/relate#2165).
export const linkSteps = statement(
  'mind.linkSteps',
  `UNWIND range(0, $n - 2) AS i
   MATCH (a:Step) WHERE a.i = i
   MATCH (b:Step) WHERE b.i = i + 1
   CREATE (a)-[:THEN]->(b)`,
  'write',
  null,
)

// The one-call decision, one row: beliefs about the next eight stations of $run, the next five
// plan steps from $s, feelings about the riders in $near, and, from the last perception (#202),
// the riders in view with the rider's feelings about each (near) and the situation. Each part is
// a map so later issues can add keys, and new parts are new columns. src/relate/think.js turns
// the row into one intent (#201). The intent held is not read back here: reading INTENDS in this
// row doubled its cost (0.44 to 1.0 ms in Node), and the field already holds it.
export const decide =
  !import.meta.env?.PROD &&
  statement(
    'mind.decide',
    `MATCH (me:Self)
   RETURN
     COLLECT { MATCH (s:Spot)<-[:ABOUT]-(b:Belief)
               WHERE s.station >= $s AND s.station < $s + 8 AND s.run = $run
               RETURN {st: s.station, lane: s.lane, kind: b.kind, conf: b.conf, source: b.source} } AS beliefs,
     COLLECT { MATCH (a:Step {station: $s})-[:THEN*0..4]->(n:Step)
               RETURN {i: n.i, st: n.station, lane: n.lane, action: n.action} } AS steps,
     COLLECT { MATCH (me)-[f:FEELS]->(r:Rival) WHERE r.id IN $near
               RETURN {id: r.id, grudge: f.grudge, respect: f.respect, mate: f.mate} } AS feelings,
     COLLECT { MATCH (me)-[n:NEAR]->(r:Rival) OPTIONAL MATCH (me)-[f:FEELS]->(r)
               RETURN {id: r.id, along: n.along, across: n.across, closing: n.closing, tow: n.tow,
                       grudge: f.grudge, respect: f.respect, mate: f.mate} } AS near,
     me {.place, .gapAhead, .gapBehind, .boost, .balance, .chain, .toRange, .toFinish, .t} AS situation`,
    'read',
    2,
  )

// A new belief, or a seen one again: confidence moves halfway to the new reading.
export const observe =
  !import.meta.env?.PROD &&
  statement(
    'mind.observe',
    `MERGE (s:Spot {key: $spot}) ON CREATE SET s.run = $run, s.station = $st, s.lane = $lane
   MERGE (b:Belief {key: $key}) ON CREATE SET b.kind = $kind
   WITH s, b, b.conf AS prior, b.source AS previous
   SET b.conf = (coalesce(prior, $conf) + $conf) / 2.0, b.t = $t, b.source = $source,
       b.doubt = CASE WHEN $source IN ['saw', 'crashed'] THEN false ELSE b.doubt END
   MERGE (b)-[:ABOUT]->(s)
   RETURN b.key AS key, prior AS from, previous, b.source AS source, b.conf AS conf`,
    'write',
    1,
  )

// $id: the rival; $d: how much the grudge grows.
export const resent =
  !import.meta.env?.PROD &&
  statement(
    'mind.resent',
    `MATCH (:Self)-[f:FEELS]->(r:Rival {id: $id})
   SET f.grudge = f.grudge + $d, f.losses = f.losses + 1`,
    'write',
    0.5,
  )

// The decision projection needed during a race. Positions come from this frame's snapshot,
// so read FEELS just once and leave the NEAR write out of the decision's critical path.
// Probing the station index for four integer keys is faster than two inequalities.
export const turn = statement(
  'mind.turn',
  `MATCH (me:Self)
   RETURN
     COLLECT { MATCH (s:Spot)<-[:ABOUT]-(b:Belief)
               WHERE s.station IN range($s, $s + 3) AND s.run = $run
                 AND b.kind IN ['ice','well']
               RETURN {st: s.station, lane: s.lane, kind: b.kind, conf: b.conf, key: b.key,
                 teller: CASE WHEN b.source = 'told' THEN COLLECT {
                   MATCH (b)-[:HEARD_FROM]->(r:Rival) WHERE r.id = b.teller RETURN r.id LIMIT 1 }[0] END,
                 crash: CASE WHEN b.source = 'crashed' THEN COLLECT {
                   MATCH (b)-[:WAS]->(v:Revision) WHERE v.cause = 'crashed' RETURN v.seq }[0] END} } AS beliefs,
     COLLECT { MATCH (a:Step {station: $s})-[:THEN*0..3]->(n:Step)
               RETURN {st: n.station, lane: n.lane} } AS steps,
     COLLECT { MATCH (me)-[f:FEELS]->(r:Rival) WHERE r.id IN $near
               RETURN {id: r.id, grudge: f.grudge, respect: f.respect, mate: f.mate,
                 cause: CASE WHEN f.grudge >= 0.6 THEN COLLECT {
                   MATCH (r)-[:BECAUSE]->(c:Cause) WHERE c.anger > 0
                   RETURN {seq: c.seq, heat: c.heat} AS e ORDER BY e.heat DESC, e.seq DESC LIMIT 1 }[0] END} } AS feelings`,
  'read',
  1,
)

// The two exports of a mind (#378). A low reading must be evidence against a
// claim, not a rider's mere lack of confidence in its own scouting. Put doubts
// and hazards ahead of preferred lines when the rider has a lot to say. A faded
// sighting from an earlier heat (t = -1) is not evidence against a claim.
export const publishClaims = statement(
  'mind.publishClaims',
  `MATCH (b:Belief)-[:ABOUT]->(s:Spot)
   WHERE s.run = $run AND (s.lane < $lanes OR (b.kind IN ['ice','well'] AND s.key IN $shortcuts))
     AND (b.conf > 0.5 OR (b.conf < 0.2 AND ((b.source = 'saw' AND b.t >= 0) OR b.doubt = true)))
   RETURN b.key AS key, b.kind AS kind, b.conf AS conf, b.t AS t, b.source AS source,
          s.key AS spot, s.station AS station, s.lane AS lane,
          CASE WHEN b.source = 'told' THEN b.teller END AS from,
          CASE WHEN b.conf < 0.2 THEN 0 WHEN s.lane >= $lanes THEN 1
               WHEN b.kind IN ['ice','well'] THEN 2 ELSE 3 END AS priority
   ORDER BY priority, t DESC, conf DESC, key LIMIT 40`,
  'read',
  15,
)

// FEELS guides the rider's audience choice. Only a public interaction can
// put the pair's numbers on a SHOWS edge in the paddock.
export const publishFeelings = statement(
  'mind.publishFeelings',
  `MATCH (me:Self)-[f:FEELS]->(r:Rival)
   OPTIONAL MATCH (e:Seen)
   WHERE e.rider = me.id AND e.other = r.id AND e.kind IN ['shove', 'block', 'tow', 'tip']
   RETURN r.id AS id, f.respect AS respect, f.grudge AS grudge, max(e.t) AS t ORDER BY id`,
  'read',
  15,
)

// One teller's offers from the paddock (#60). Preserve first-hand beliefs outright.
// A repeated tip can strengthen another tip. Keep the old value for memory (#380).
export const listen = statement(
  'mind.listen',
  `MATCH (:Self)-[feeling:FEELS]->(r:Rival) WHERE r.id = $from
   SET feeling.trust = $trust
   WITH r UNWIND $facts AS f
   MERGE (s:Spot {key: f.spot}) ON CREATE SET s.run = $run, s.station = f.station, s.lane = f.lane
   MERGE (b:Belief {key: f.key}) ON CREATE SET b.kind = f.kind
   WITH r, s, b, b.conf AS prior, b.source AS previous, f.conf * $trust AS tip
   FOREACH (_ IN CASE WHEN prior IS NULL OR (previous = 'told' AND coalesce(b.doubt, false) = false AND tip > prior) THEN [1] ELSE [] END |
     SET b.conf = tip, b.t = $t, b.source = 'told', b.teller = $from)
   MERGE (b)-[:ABOUT]->(s)
   FOREACH (_ IN CASE WHEN b.source = 'told' THEN [1] ELSE [] END |
     MERGE (b)-[:HEARD_FROM]->(r))
   RETURN b.key AS key, b.kind AS kind, b.conf AS conf, b.t AS t, b.source AS source, b.teller AS teller,
          s.key AS spot, s.station AS station, s.lane AS lane, prior AS from, previous`,
  'write',
  4,
)

// A disproof keeps the original source and drops the confidence to 0.1.
export const failedTips = statement(
  'mind.failedTips',
  `MATCH (b:Belief {source: 'told'})-[:HEARD_FROM]->(r:Rival)
   WHERE b.conf < 0.2 AND b.doubt = true RETURN r.id AS id, count(*) AS failed`,
  'read',
  1,
)

// The headless comparison reads tip origins here. The live inspector uses
// its own bounded tips read, including tips already disproved.
export const heard =
  !import.meta.env?.PROD &&
  statement(
    'mind.heard',
    `MATCH (b:Belief {source: 'told'})-[:HEARD_FROM]->(r:Rival)
   MATCH (b)-[:ABOUT]->(s:Spot)
   RETURN b.key AS key, b.kind AS kind, b.conf AS conf, s.station AS station, s.lane AS lane,
          s.key AS spot, r.id AS teller ORDER BY key, teller`,
    'read',
    2,
  )
