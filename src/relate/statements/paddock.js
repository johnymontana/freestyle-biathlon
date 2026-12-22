// The public projection of a field (#378, #379). A circuit keeps past deliveries.
// The caller copies only the values named here. No mind handle enters a query.
import { statement } from './index.js'

export const schema = [
  statement(
    'paddock.riderId',
    'CREATE CONSTRAINT rider_id FOR (r:Rider) REQUIRE r.id IS UNIQUE',
    'schema',
    null,
  ),
  statement(
    'paddock.spotKey',
    'CREATE CONSTRAINT spot_key FOR (s:Spot) REQUIRE s.key IS UNIQUE',
    'schema',
    null,
  ),
  statement(
    'paddock.claimKey',
    'CREATE CONSTRAINT claim_key FOR (c:Claim) REQUIRE c.key IS UNIQUE',
    'schema',
    null,
  ),
  statement('paddock.spotStation', 'CREATE INDEX spot_station FOR (s:Spot) ON (s.station)', 'schema', null),
  statement('paddock.riderCrew', 'CREATE INDEX rider_crew FOR (r:Rider) ON (r.crew)', 'schema', null),
]

export const loadRiders = statement(
  'paddock.loadRiders',
  'UNWIND $riders AS r CREATE (:Rider {id: r.id, name: r.name, crew: r.crew, player: r.player, active: true, round: 1})',
  'write',
  null,
)

// A claim is unique to its author. Only the place can be shared with an earlier load.
export const loadClaims = statement(
  'paddock.loadClaims',
  `MATCH (r:Rider {id: $rider})
   UNWIND $claims AS c
   MERGE (s:Spot {key: c.spot}) ON CREATE SET s.run = $run, s.station = c.station, s.lane = c.lane
   CREATE (r)-[:CLAIMS]->(:Claim {key: c.key, kind: c.kind, conf: c.conf, t: c.t,
       source: c.source, rider: $rider, spot: c.spot, station: c.station, round: r.round})-[:ABOUT]->(s)`,
  'write',
  20,
)

export const loadShared = statement(
  'paddock.loadShared',
  `UNWIND $claims AS c MATCH (a:Claim) WHERE a.key = c.key
   UNWIND c.to AS id MATCH (r:Rider) WHERE r.id = id
   CREATE (a)-[:SHARED_WITH]->(r)`,
  'write',
  20,
)

export const loadShows = statement(
  'paddock.loadShows',
  `MATCH (a:Rider {id: $rider})
   UNWIND $shows AS f MATCH (b:Rider) WHERE b.id = f.id
   CREATE (a)-[:SHOWS {respect: f.respect, grudge: f.grudge, t: f.t}]->(b)`,
  'write',
  20,
)

// Each pair is [source key, list of copies]. Both ends must already be
// public. Never create a placeholder for a missing tip.
export const linkHeard = statement(
  'paddock.linkHeard',
  `UNWIND $heard AS h
   MATCH (o:Claim) WHERE o.key = h[0]
   MATCH (a:Claim) WHERE a.key IN h[1]
   CREATE (a)-[:HEARD_FROM]->(o)`,
  'write',
  5,
)

// An explicit doubt disputes the same kind of claim, not every other detail of a spot.
export const disputed = statement(
  'paddock.disputed',
  `MATCH (s:Spot) WHERE s.station >= $s AND s.station < $s + $ahead
   MATCH (a:Claim)-[:ABOUT]->(s)<-[:ABOUT]-(b:Claim)
   WHERE a.kind = b.kind AND a.conf > 0.5 AND b.conf < 0.2 AND a.round = b.round
     AND EXISTS { MATCH (r:Rider {active:true})-[:CLAIMS]->(a) WHERE r.round = a.round }
   RETURN DISTINCT s.key AS spot, a.kind AS kind, a.rider AS holder, b.rider AS doubter
   ORDER BY spot, kind, holder, doubter`,
  'read',
  2,
)

// A circuit can rotate the entire cast through its eight-rider field.
// An unpublished source cannot be inferred from its last listener.
export const tipChain = statement(
  'paddock.tipChain',
  `MATCH path = (:Claim {key: $key})-[:HEARD_FROM*0..12]->(o:Claim)
   WHERE NOT (o)-[:HEARD_FROM]->() AND o.source <> 'told'
   RETURN o.rider AS origin, o.t AS t, o.source AS source,
          [c IN nodes(path) | c.rider] AS chain ORDER BY origin`,
  'read',
  2,
)

export const whoKnows = statement(
  'paddock.whoKnows',
  `MATCH (r:Rider {active:true})
   RETURN r.id AS id,
     EXISTS { MATCH (r)-[:CLAIMS]->(a:Claim {spot: $spot}) WHERE a.round = r.round } AS holds,
     EXISTS { MATCH (r)<-[:SHARED_WITH]-(b:Claim {spot: $spot}) WHERE b.round = r.round } AS told
   ORDER BY id`,
  'read',
  2,
)

// Collect listeners, not their crew properties. The player has a null crew
// and collect(l.crew) would drop that listener.
export const crewKnowledge = statement(
  'paddock.crewKnowledge',
  `MATCH (r:Rider {crew: $crew})-[:CLAIMS]->(c:Claim)-[:SHARED_WITH]->(l:Rider)
   WHERE r.active AND c.round = r.round
   WITH c, collect(l) AS listeners
   WHERE all(x IN listeners WHERE x.crew IS NOT NULL AND x.crew = $crew)
   RETURN c.key AS key ORDER BY key`,
  'read',
  2,
)

export const feudTriangles = statement(
  'paddock.feudTriangles',
  `MATCH (a:Rider)-[x:SHOWS]->(c:Rider)<-[y:SHOWS]-(b:Rider)
   WHERE a.id < b.id AND x.grudge > $g AND y.grudge > $g
   RETURN DISTINCT a.id AS a, b.id AS b, c.id AS target ORDER BY a, b, target`,
  'read',
  2,
)

export const playerBlind = statement(
  'paddock.playerBlind',
  `MATCH (p:Rider {player: true, active:true})
   MATCH (s:Spot) WHERE s.station >= $s AND s.station < $s + $ahead
   MATCH (s)<-[:ABOUT]-(c:Claim)<-[:CLAIMS]-(r:Rider)
   WHERE r.player = false AND c.round = p.round
   WITH s, c.kind AS kind, count(DISTINCT r.id) AS n,
      sum(CASE WHEN EXISTS { MATCH (c)-[:SHARED_WITH]->(p) } THEN 1 ELSE 0 END) AS told
   WHERE n >= 3 AND told = 0
   RETURN s.key AS spot, kind, n ORDER BY spot, kind`,
  'read',
  2,
)

// Offers are private to the countdown exchange. Only an acknowledged
// delivery may be observed as SHARED_WITH by any of the public reads.
export const loadOffers = statement(
  'paddock.loadOffers',
  `UNWIND $claims AS c MATCH (a:Claim) WHERE a.key = c.key
   UNWIND c.offers AS id MATCH (r:Rider) WHERE r.id = id
   CREATE (a)-[:OFFERS]->(r)`,
  'write',
  20,
)

export const offers = statement(
  'paddock.offers',
  `MATCH (c:Claim)-[:OFFERS]->(:Rider {id: $to})
   WHERE c.rider = $from
   MATCH (c)-[:ABOUT]->(s:Spot)
   RETURN c.kind + '@' + c.spot AS key, c.kind AS kind, c.spot AS spot,
          c.station AS station, s.lane AS lane, c.conf AS conf, c.t AS t, c.source AS source
   ORDER BY key`,
  'read',
  2,
)

// Keep only the listener's public repetition of a tip. If it already had
// its own knowledge, only record delivery. A private belief stays private.
export const delivered = statement(
  'paddock.delivered',
  `MATCH (l:Rider {id: $to})
   UNWIND $facts AS f MATCH (c:Claim) WHERE c.key = f.key
   MATCH (c)-[offer:OFFERS]->(l)
   MATCH (c)-[:ABOUT]->(s:Spot)
   CREATE (c)-[:SHARED_WITH]->(l) DELETE offer
   WITH l, c, s, f
   CALL (l,c,s,f) {
     WITH l, c, s, f WHERE f.repeats
     MERGE (a:Claim {key: f.copy})
       ON CREATE SET a.kind = c.kind, a.source = 'told', a.rider = $to, a.spot = c.spot, a.station = c.station
     SET a.conf = f.conf, a.t = f.t, a.round = c.round
     WITH l, c, s, a
     CALL (a) { MATCH (a)-[old:HEARD_FROM]->() DELETE old }
     MERGE (l)-[:CLAIMS]->(a)
     MERGE (a)-[:ABOUT]->(s)
     CREATE (a)-[:HEARD_FROM]->(c)
   }
   RETURN c.key AS key`,
  'write',
  4,
)
export const reads = { disputed, tipChain, whoKnows, crewKnowledge, feudTriangles, playerBlind, offers }

// New entrants get a rider node. Keep the previous witnesses and deliveries
// for the chain and the reliability ranking, but discard undelivered offers.
// A retry must not add claims to the ranking from a heat nobody finished.
export const nextRound = statement(
  'paddock.nextRound',
  `MATCH (r:Rider) SET r.active = false
   WITH count(r) AS previous
   CALL () { MATCH ()-[e:OFFERS|SHOWS]->() DELETE e }
   CALL () { WITH $discard AS abandoned WHERE abandoned IS NOT NULL
             MATCH (c:Claim) WHERE c.round = abandoned DETACH DELETE c }
   UNWIND $riders AS next
   MERGE (r:Rider {id:next.id})
   SET r.name = next.name, r.crew = next.crew, r.player = next.player,
       r.active = true, r.round = $round`,
  'write',
  5,
)

// Only the listener at the exact spot can supply a disproof. Propagate the
// verdict along that chain, without implicating other claims at the spot.
export const discredit = statement(
  'paddock.discredit',
  `UNWIND $keys AS key MATCH (c:Claim) WHERE c.key = key
   MATCH (c)-[:HEARD_FROM*0..12]->(parent:Claim)
   SET parent.failed = true`,
  'write',
  4,
)

// One vote per distinct claim that actually changed hands. Reaching several
// listeners with the same tip does not count as several independent claims.
export const unreliable = statement(
  'paddock.unreliable',
  `MATCH (c:Claim)-[:SHARED_WITH]->()
   WITH DISTINCT c
   WITH c.rider AS id, count(c) AS claims, sum(CASE WHEN c.failed THEN 1 ELSE 0 END) AS failed
   RETURN id, claims, failed, failed * 1.0 / claims AS share ORDER BY share DESC, id`,
  'read',
  5,
)

// A listener may repeat only a claim it accepted in the last completed
// heat. Keep the exact earlier speaker's key even after that rider leaves.
export const relay = statement(
  'paddock.relay',
  `MATCH (a:Claim {source:'told'})-[:HEARD_FROM]->(speaker:Claim)
   WHERE a.round = $round AND speaker.round = $round AND coalesce(a.failed, false) = false
   MATCH (a)-[:ABOUT]->(s:Spot)
   MATCH path = (speaker)-[:HEARD_FROM*0..11]->(origin:Claim)
   WHERE origin.source <> 'told' AND NOT (origin)-[:HEARD_FROM]->()
   RETURN a.rider AS rider, a.kind + '@' + a.spot AS key, a.kind AS kind,
          a.spot AS spot, a.station AS station, s.lane AS lane, s.run AS run,
          a.conf AS conf, a.t AS t, a.source AS source, speaker.key AS prior,
          [c IN nodes(path) | c.rider] AS chain
   ORDER BY rider, conf DESC, key`,
  'read',
  8,
)

export const falseTips = statement(
  'paddock.falseTips',
  `UNWIND $falls AS f MATCH (a:Claim) WHERE a.key = f.key AND a.source = 'told'
   MATCH path = (a)-[:HEARD_FROM*1..12]->(o:Claim)
   WHERE o.source <> 'told' AND NOT (o)-[:HEARD_FROM]->()
   RETURN 'falseTip' AS kind, f.t AS t, f.seq AS seq, a.rider AS rider, o.rider AS other,
          [c IN nodes(path) | c.rider] AS chain, a.spot AS spot ORDER BY seq, other`,
  'read',
  2,
)

export const web = statement(
  'paddock.web',
  `RETURN
    COLLECT { MATCH (r:Rider {active:true}) WITH r ORDER BY r.id
              RETURN {id:r.id, name:r.name, crew:r.crew, player:r.player} } AS riders,
    COLLECT { MATCH (r:Rider)-[f:SHOWS]->(l:Rider)
              WITH r, f, l ORDER BY r.id, l.id, f.t
              RETURN {from:r.id, to:l.id, respect:f.respect, grudge:f.grudge, t:f.t} } AS shows,
    COLLECT { MATCH (c:Claim)-[:SHARED_WITH]->(l:Rider)
              WHERE c.round = $round
              WITH c.rider AS speaker, l.id AS listener, count(c) AS n ORDER BY speaker, listener
              RETURN {from:speaker, to:listener, n:n} } AS tips`,
  'read',
  3,
)

export const tradedTip = statement(
  'paddock.tradedTip',
  `MATCH (copy:Claim)-[:HEARD_FROM]->(c:Claim)
   WHERE copy.round = $round AND c.round = $round AND (copy.rider = $id OR c.rider = $id)
   RETURN copy.key AS key, copy.kind AS kind, copy.spot AS spot,
          c.rider AS from, copy.rider AS to ORDER BY copy.t DESC, key LIMIT 1`,
  'read',
  2,
)

export const circuitReads = { unreliable, relay, falseTips, web, tradedTip }

// Choose the latest received or shared tip per rider. Follow only that
// claim, never a different receipt at the same spot.
export const tradeChains = statement(
  'paddock.tradeChains',
  `MATCH (copy:Claim)-[:HEARD_FROM]->(speaker:Claim)
   WHERE copy.round = $round AND speaker.round = $round
   UNWIND [copy.rider, speaker.rider] AS rider
   WITH rider, copy, speaker ORDER BY copy.t DESC, copy.key
   WITH rider, head(collect(copy)) AS chosen, head(collect(speaker.rider)) AS teller
   RETURN rider, chosen.key AS key, chosen.kind AS kind, chosen.spot AS spot,
          teller AS from, chosen.rider AS to,
          COLLECT { MATCH path = (chosen)-[:HEARD_FROM*1..12]->(o:Claim)
                    WHERE NOT (o)-[:HEARD_FROM]->() AND o.source <> 'told'
                    WITH path, o ORDER BY o.rider
                    RETURN [c IN nodes(path) | c.rider] }[0] AS chain`,
  'read',
  5,
)
