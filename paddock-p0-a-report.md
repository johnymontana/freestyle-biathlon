# Report: is news of struck trees worth carrying? (items 1 and 2)

## 1. Outcome
- **Yes on Rising Wolf at 30.** The best rule that uses feelings, `news-mixed-chain`, saves **3.10 falls a heat [3.45, 2.74]** more than sight: 0.93 of `news-all` (-3.34), 0.91 of `news-now`. It clears the 1.0 line and both seed halves agree (-3.10, -3.09). The hard marks hold in my two cells; the other 18 belong to other workers.
- **Who the friends are does not matter.** With names shuffled it saves the same (difference -0.01 [-0.16, 0.14]). Feelings change how many are told; no gain from particular friendships was found.
- **This is evidence for telling, not for a graph.** The model is a plain list of rows.
- Best of over a dozen rules on one set of seeds, so it looks a little better than it is.

## 2. What changed
Branch `claude/relate-paddock-exp`, BASE `53fa118`, head `d18edc4`. Nothing under `src/`.

| Commit | What |
| --- | --- |
| `965442d` | the model; all heats raced here |
| `7fc1a57` | table rows, rule choice named before the variants, crash fix in `news-report.mjs` |
| `65e6187` | test that the report reads saved cells |
| `67e6966` | variant rows |
| `d18edc4` | `scripts/relate/news-results.md`, alone and last |

Files: new `news.mjs` (rules, courier, measures), `news-report.mjs` (tables), `tests/stand-in-news.test.js`, `exp-rows/paddock/` (16 row files). Changed lines in shared scripts:
- `compare.mjs` (7): two comment lines; `...(memory?.news && { news: memory.news() })` in `measure()`; `sources.memory?.each?.(h)` in `each`; `entries.brains` passed to `arm.trunks`.
- `comparison-plan.mjs` (3): the `newsArms` import; `...newsArms(ablate, candidate)` in `switches`.
- `stand-in.mjs` (17): option `news = null`; `learn()` returns its row; `told` called in `observe` and `rows`; one filter; a comment.

## 3. What I ran
- **Before/after [run]:** Rising Wolf and Garden Wall, seeds 1-3, rules 2 and 3, both pacings: `v2` and `mind` rows byte-equal to BASE in 24/24 heats.
- **`news-sight` against `mind` [run]:** falls, finishes and overtakes equal in those 24. Over 100 seeds mean falls are 11.47 against 11.49 (rules 2) and 11.29 against 11.29 (rules 3).
- **Races [run]:** 16 cells of 25 seeds, 11 to 16 min each. `v2` and `mind` repeated exactly between table and variant runs (400/400 rows). Turns off their starting tick: 0.
- **`pnpm test`, full, once, on the content of `965442d`:** 2014 tests, 2011 pass, **1 fail**, 1 skipped, 1 TODO. The failure is `tests/race-client.test.js:306` ("early splits save a poll..."). That file passes alone on my branch and at BASE and uses nothing I touched; it looks intermittent. I did not repeat the full suite after the later report and test commits.
- **At `65e6187` plus row files:** `format:check` pass, `build` pass, `offline` pass, `race-client` pass, news and plan tests 19/19 in 35 s (12 are the new file).
- **By hand [run]:** seed 1, rules 2, trunk 1669. Under sight, riders 08 and 06 come out of the fork and hit the tree 02 and 10 had struck. Under `news-all`, 10 tells six riders, 110-188 m ahead of the tree; all six go round.

## 4. Findings
Rising Wolf at 30, seeds 1-100, rules pooled, against `news-sight` [run]. "Round": unseen struck trees gone round, a heat. "Rows": published / read a turn. "Worst": falls / overtakes against control, my two cells only.

| Rule | Falls | Repeat tree falls | Overtakes/km | Mean finish s | Share of all | Round | Rows | Worst |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| now | -3.41 [-3.78, -3.04] | -3.60 | +0.00 | -0.82 | 1.02 | 12.4 | - | .638 / .992 |
| all | -3.34 [-3.72, -2.96] | -3.54 | -0.04 | -0.83 | 1.00 | 12.5 | .007/.031 | .646 / .992 |
| crew | -1.25 [-1.54, -0.95] | -1.39 | +0.08 | -0.24 | .37 | 4.3 | .005/.006 | .811 / .996 |
| friends | -1.33 [-1.62, -1.04] | -1.53 | +0.11 | -0.30 | .40 | 4.9 | .005/.007 | .805 / .997 |
| friends-pass | -1.95 [-2.28, -1.62] | -2.00 | +0.06 | -0.45 | .58 | 6.6 | .007/.009 | .759 / .995 |
| friends-chain | -1.98 [-2.30, -1.66] | -2.03 | -0.01 | -0.48 | .59 | 7.0 | .007/.009 | .756 / .993 |
| near80 | -0.94 [-1.22, -0.65] | -1.08 | -0.01 | -0.20 | .28 | 4.0 | .007/.018 | .861 / .989 |
| near80-pass | -1.68 [-2.00, -1.35] | -1.88 | +0.11 | -0.41 | .50 | 6.2 | .010/.025 | .787 / .995 |
| near200 | -2.69 [-3.01, -2.36] | -2.89 | -0.16 | -0.72 | .80 | 10.0 | .007/.028 | .709 / .987 |
| soon | -1.79 [-2.10, -1.49] | -2.06 | -0.02 | -0.45 | .54 | 9.0 | .007/.026 | .797 / .990 |
| open | -3.25 [-3.61, -2.88] | -3.44 | -0.13 | -0.81 | .97 | 12.1 | .007/.027 | .653 / .990 |
| open-pass | -3.33 [-3.71, -2.95] | -3.53 | -0.05 | -0.83 | 1.00 | 12.4 | .015/.058 | .646 / .992 |
| mixed | -1.79 [-2.08, -1.50] | -1.94 | +0.08 | -0.43 | .54 | 6.9 | .007/.018 | .774 / .991 |
| mixed-pass | -2.81 [-3.14, -2.48] | -2.94 | +0.16 | -0.71 | .84 | 10.4 | .011/.027 | .692 / .998 |
| mixed-chain | -3.10 [-3.45, -2.74] | -3.29 | +0.06 | -0.77 | .93 | 11.6 | .013/.033 | .665 / .995 |

- **All rules pass the one test here; all but `near80` (-0.94) reach 1.0.** No rule moves overtakes clearly. `mixed-chain` finishes 0.77 s sooner on average [0.91, 0.63]; the winner's time does not clearly move (-0.13 [-0.32, 0.07]).
- **Shortcut repeats** do not affect any difference: falls with and without them are identical.
- **What feelings change:** mixed minus near80 -0.85 [-1.08, -0.63]; with pass -1.14 [-1.38, -0.89]. Open minus all +0.10 [0.03, 0.16]: leaving out resented riders costs a little.
- **Simple rival:** `near200`, one shout and no feelings, has 0.80 of the ceiling. `mixed-chain` beats it by 0.41 [0.61, 0.21]; `mixed-pass` does not clearly (-0.13 [-0.32, 0.07]).
- **Passing on:** once adds 1.02 falls to mixed [1.26, 0.78], further hops 0.28 [0.42, 0.15]. For friends alone, further hops add nothing (-0.03).
- **By trunk, `mixed-chain`:** 1669 m -1.50, 1382 m -1.19, 1129 m -0.46, 1654 m -0.04 (nothing).
- **Unseen struck trees:** riders strike 28% of them under sight, 4% under `mixed-chain`.

**Variants**

| | news-mixed-chain | news-all |
| --- | --- | --- |
| as raced | -3.10 | -3.34 |
| delay 0 / 42 / 84 ticks a hop | -3.13 / -3.00 / **-2.65** | -3.37 / -3.33 / **-3.13** |
| 84 ticks minus as raced | +0.45 [0.25, 0.65] | +0.21 [0.06, 0.37] |
| told again | -3.27; gain 0.17 [0.28, 0.07] | same heats |
| shuffled names | -3.10 | - |
| hears minus deaf: place | **-0.27 [-0.37, -0.17]** | -0.36 [-0.47, -0.25] |
| hears minus deaf: finish s | -0.68 [-0.82, -0.54] | -0.83 [-0.98, -0.68] |
| hears minus deaf: falls | -0.37 [-0.41, -0.32] | -0.44 [-0.49, -0.40] |

A rider that hears finishes about a quarter of a place ahead of one that does not. At 1.4 s a hop, 79% of the ceiling is left.

**Other courses:** not raced by me.

**What the graph adds.** Only the chain, returned by the query that walked it. 43% of the trees gone round under `mixed-chain` came by a chain over one hop (`mixed-pass` 37%, `near80-pass` 37%, `friends-chain` 30%, `friends-pass` 26%, `open-pass` 3%, one-hop rules 0%). Kept news by hops: 59 / 33 / 7 / 1%.

**Costs.** `mixed-chain`: 32 rows published and 79 read a heat; 1.3% of turns publish; 74% of reads are in vain; most in one turn 2 published, 10 links, 10 read. `news-all`: 16 and 74. The 30 cells charge no engine time. Draft statements in Node, idle machine, two runs of 40 calls, median (p95) ms: tell 3.0-5.4 (3.9-14.3), mail 0.6 (0.9-4.8), new strike 5.0-7.8 (13-15), chain write 2.9-6.7 (7-11), chain read 0.5-1.0 (0.8-4.9). The writes are too slow to sit before a decision.

**Build proposal.** Draft statements ran in a scratch script on a three-hop chain: a retry added nothing, and the chain read back as `[08, 02, 10]`.
1. **Public graph:** `statements/paddock.js`, `paddock.js`, `tests/paddock.test.js`. Turn `loadClaims` and `loadShows` into `MERGE`; add unique keys for `Tree` and `News`.
```
paddock.tellStrike (write)
MATCH (a:Rider {id: $rider})
MERGE (t:Tree {key: $key}) ON CREATE SET t.run=$run, t.d=$d, t.x=$x
MERGE (n:News {key: $rider+'@'+$key}) ON CREATE SET n.rider=$rider, n.tree=$key,
  n.at=$now, n.heat=$heat, n.seq=$seq, n.t=$t, n.by=$by
MERGE (n)-[:OF]->(t)
WITH a, n OPTIONAL MATCH (from:News) WHERE from.key = $from
FOREACH (o IN CASE WHEN from IS NULL THEN [] ELSE [from] END | MERGE (n)-[:HEARD_FROM]->(o))
WITH DISTINCT a, n MATCH (b:Rider) WHERE b.id IN $short AND b.id <> a.id
OPTIONAL MATCH (a)-[f:SHOWS]->(b)
WITH n, b, coalesce(f.respect,0.5) AS respect, coalesce(f.grudge,0.0) AS grudge
WHERE grudge < 0.35 AND (respect >= 0.65 OR b.id IN $close)
  AND NOT EXISTS { MATCH (n)-[:HEARD_FROM*1..7]->(o:News) WHERE o.rider = b.id }
MERGE (n)-[s:SENT_TO]->(b) ON CREATE SET s.usable = $now + $delay
RETURN b.id AS to, s.usable AS usable ORDER BY to

paddock.mail (read)
MATCH (n:News)-[s:SENT_TO]->(b:Rider {id: $to}) WHERE s.usable > $since AND s.usable <= $now
MATCH (n)-[:OF]->(t:Tree) WHERE t.d > $d
MATCH path=(n)-[:HEARD_FROM*0..7]->(o:News) WHERE NOT (o)-[:HEARD_FROM]->()
WITH t, s, n, o, [x IN nodes(path) | x.rider] AS chain ORDER BY s.usable, size(chain), n.rider
WITH t, head(collect({usable:s.usable, key:n.key, chain:chain, heat:o.heat, seq:o.seq, t:o.t, by:o.by})) AS first
RETURN t.key AS tree, t.d AS d, t.x AS x, first ORDER BY d
```
   Tests: retry, three hops, nobody in the chain told, nothing before `usable`.
2. **Listener's graph:** `statements/holds.js`, `record.js`, `race-host.js`, `tests/mind-holds.test.js`. `recordStrike` with `how: 'told'` works unchanged. A new write stores the chain as `(Strike)-[:HEARD]->(Word)-[:HEARD_FROM]->(Word)`, each `Word` `SAID_BY` a `Rival`. `turnAhead` needs a chain column that walks it:
```
MATCH (me:Self)-[k:LEARNED {how:'told'}]->(s:Strike)-[:AT]->(p:Trunk)
WHERE p.line = -1 AND p.d > $d AND p.d <= $to
MATCH path=(s)-[:HEARD]->(:Word)-[:HEARD_FROM*0..7]->(last:Word) WHERE NOT (last)-[:HEARD_FROM]->()
RETURN p.d AS d, p.x AS x, [w IN tail(nodes(path)) | head(COLLECT { MATCH (w)-[:SAID_BY]->(r) RETURN r.id })] AS chain
```
3. **Courier:** new `news.js`, `minds.js`, `think.js`, `tests/news.test.js`. Between turns, one worker message with a paired transaction, like `hear`; a fixed usable tick; ask for trunks past a fork's exit from inside the fork. Shows it works: the graph arm repeats these stand-in heats.
4. **Measurement and screen:** `compare.mjs`, `stories.js`, `docs/gameplay.md`, a new ADR.

Pieces 2 and 3 wait for works 1b and 3; piece 1 can start. Do not build on `FEELS.trust`. Reads: the idea of `tipChain` is used, through `mail`. As written, `disputed`, `whoKnows`, `crewKnowledge`, `feudTriangles` and `playerBlind` have no honest use for this rule; nothing measured supports lies.

## 5. Not verified
- Items 3-6: I hold only 3-seed check heats for Rising Wolf unpaced and Garden Wall. Garden Wall rules 2 unpaced (mind at 1.063) is unjudged here.
- Held-out seeds; real engine time and slow devices; live respect. 1.37 pairs a heat reach four passes, 0.99 of them neutral at the start.
- A redraw arm for chance; a chain on `near80` without feelings; shuffles of any other rule.
- The draft Cypher only on a toy field, never in a browser or a heat.

## 6. For the orchestrator
- **Rule choice:** by the letter `news-open-pass` (-3.33) is the best rule touching feelings. I took `news-mixed-chain`, because the brief says open cannot be the design.
- **Brief, fact 6, is wrong as stated:** shouting over 80 m adds 0.94 falls [1.22, 0.65] to sight, 0.60 of repeats at 1669 m, where riders in the fork cannot see.
- Workers on 3-6 need the report script from `7fc1a57` or later; the first version crashes on real cells. No heat changed after `965442d`.
- The 1.0 line is left as it was.

**Questions for the maintainer**
1. *Feelings set how many hear, but not whose friendship matters. Is that enough?* A: accept `mixed-chain`. B: use `open` (0.97 of the ceiling, feelings nearly idle). C: require that identity matters and redesign. **I recommend A:** it keeps 0.93 and shows a chain in 43% of dodges, but do not claim friendships decide races.
2. *Is a graph through the heat worth it, when a plain list races the same?* A: build it for the chain shown on screen. B: carry rows without a graph. C: wait for the other courses. **I recommend C, then A** only if the chain is shown in a live heat.
3. *Should tellers repeat themselves?* It gains 0.17 falls for 50% more rows published. **I recommend no.**
