// A rider's own examples (#61). Coordinates have no course identity. The
// sequence orders the rider's observations even if two heats share a seed.
import { statement } from './index.js'

export const episodeSchema = [
  statement('mind.episodeSeq', 'CREATE INDEX ep_seq FOR (e:Episode) ON (e.seq)', 'schema', null),
  statement(
    'mind.episodeVector',
    `CREATE VECTOR INDEX ep_v FOR (e:Episode) ON (e.v)
     OPTIONS {indexConfig: {\`vector.dimensions\`: 8, \`vector.similarity_function\`: 'euclidean'}}`,
    'schema',
    null,
  ),
]

export const loadEpisodes = statement(
  'mind.loadEpisodes',
  `UNWIND $episodes AS e
   CREATE (:Episode {seq: e.seq, heat: e.heat, kind: e.kind, station: e.station,
      action: e.action, tactic: e.tactic, outcome: e.outcome, v: vector(e.v, 8)})`,
  'write',
  null,
)

// Delete by indexed sequence rather than sorting all 2,000 nodes per write.
// $drop is zero until the first eviction. Sequences start at one.
export const episode = statement(
  'mind.episode',
  `OPTIONAL MATCH (old:Episode {seq: $drop}) DELETE old
   CREATE (:Episode {seq: $seq, heat: $heat, kind: $kind, station: $station,
     action: $action, tactic: $tactic, outcome: $outcome, v: vector($v, 8)})`,
  'write',
  0.5,
)

// Relate's Euclidean score is 1 / (1 + distance²). Exclude examples more
// than 0.5 away in the normalised space. A loss is evidence against a move.
export const recall = statement(
  'mind.recall',
  `CALL db.index.vector.queryNodes('ep_v', 15, $v) YIELD node, score
   WITH node, score WHERE score >= 0.8
   WITH node.action AS action, avg(node.outcome) AS expected, count(*) AS n
   WHERE n >= 5 AND expected > 0
   RETURN action, expected, n ORDER BY expected DESC, n DESC, action LIMIT 1`,
  'read',
  1.5,
)

// The debug reader uses the last five. A saved mind (#381) can keep more,
// but a full session's history would crowd out its other memories.
// The positive sequence bound lets Relate use the ep_seq range index,
// even when a restore left gaps. Project only the 128 rows the ordered WITH
// passes to RETURN, without sorting the converted vectors a second time.
export const readEpisodes = statement(
  'mind.readEpisodes',
  `MATCH (e:Episode) WHERE e.seq >= 1
   WITH e ORDER BY e.seq DESC LIMIT 128
   RETURN e.seq AS seq, e.heat AS heat, e.kind AS kind, e.station AS station,
          e.action AS action, e.tactic AS tactic, e.outcome AS outcome, toFloatList(e.v) AS v`,
  'read',
  3,
)
