// The public projection of a field (#378). Each refresh owns a new graph.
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
  'UNWIND $riders AS r CREATE (:Rider {id: r.id, name: r.name, crew: r.crew, player: r.player})',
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
       source: c.source, rider: $rider, spot: c.spot, station: c.station})-[:ABOUT]->(s)`,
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
   WHERE a.kind = b.kind AND a.conf > 0.5 AND b.conf < 0.2
   RETURN s.key AS spot, a.kind AS kind, a.rider AS holder, b.rider AS doubter
   ORDER BY spot, kind, holder, doubter`,
  'read',
  2,
)

// One original and up to seven retellings in an eight-rider field.
// An unpublished source cannot be inferred from its last listener.
export const tipChain = statement(
  'paddock.tipChain',
  `MATCH path = (:Claim {key: $key})-[:HEARD_FROM*0..7]->(o:Claim)
   WHERE NOT (o)-[:HEARD_FROM]->() AND o.source <> 'told'
   RETURN o.rider AS origin, o.t AS t, o.source AS source,
          [c IN nodes(path) | c.rider] AS chain ORDER BY origin`,
  'read',
  2,
)

// Who could have told the player of which ice and wells, for the results alone (#456): what the player sees
// before the race must not know that a claim is a bluff, which `source` says here. Riders pass on only what
// they are surer of than 0.5 (audience in ../gossip.js). What they were told themselves is left out, because
// they heard it after their own talk with the player, who goes first. The paddock has no writes once the first
// rider leaves the start. A row holds the spots that a rider has from one source: a row for each claim takes
// three times as long.
export const whoKnows = statement(
  'paddock.whoKnows',
  `MATCH (r:Rider)-[:CLAIMS]->(c:Claim)
   WHERE c.kind IN ['ice', 'well'] AND c.conf > 0.5 AND c.source <> 'told'
   RETURN r.id AS id, c.kind AS kind, c.source AS source, collect(c.spot) AS spots
   ORDER BY id, kind, source`,
  'read',
  2,
)

// Collect listeners, not their crew properties. The player has a null crew
// and collect(l.crew) would drop that listener.
export const crewKnowledge = statement(
  'paddock.crewKnowledge',
  `MATCH (r:Rider {crew: $crew})-[:CLAIMS]->(c:Claim)-[:SHARED_WITH]->(l:Rider)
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
  `MATCH (p:Rider {player: true})
   MATCH (s:Spot) WHERE s.station >= $s AND s.station < $s + $ahead
   MATCH (s)<-[:ABOUT]-(c:Claim)<-[:CLAIMS]-(r:Rider)
   WHERE r.player = false
   WITH s, c.kind AS kind, count(DISTINCT r.id) AS n,
      sum(CASE WHEN EXISTS { MATCH (c)-[:SHARED_WITH]->(p) } THEN 1 ELSE 0 END) AS told
   WHERE n >= 3 AND told = 0
   RETURN s.key AS spot, kind, n ORDER BY spot, kind`,
  'read',
  2,
)

// What the rivals told the player of the snow (#455): a row for each patch of ice or tree well they
// named and each rival who named it. Offers are left out, and so is whether a claim is a bluff.
// ../paddock.js groups the rows by patch: collect() here doubles the time of a visit's first read.
export const playerTips = statement(
  'paddock.playerTips',
  `MATCH (:Rider {player: true})<-[:SHARED_WITH]-(c:Claim)-[:ABOUT]->(s:Spot)
   WHERE c.kind IN ['ice', 'well']
   RETURN c.kind AS kind, s.key AS spot, s.station AS station, s.lane AS lane, c.rider AS teller
   ORDER BY station, lane, kind, teller`,
  'read',
  2,
)

// What the rivals were still going to tell the player when the start cut them off, for the results alone
// (#456): a rider with a row here did not keep quiet.
export const unsaid = statement(
  'paddock.unsaid',
  `MATCH (:Rider {player: true})<-[:OFFERS]-(c:Claim)
   WHERE c.kind IN ['ice', 'well']
   RETURN c.rider AS id, c.kind AS kind, c.spot AS spot ORDER BY id, kind, spot`,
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
     WITH l, c, s, a, f WHERE a.source = 'told'
     SET a.conf = f.conf, a.t = f.t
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
export const reads = {
  disputed,
  tipChain,
  whoKnows,
  crewKnowledge,
  feudTriangles,
  playerBlind,
  playerTips,
  unsaid,
  offers,
}
