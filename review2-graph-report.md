<!-- Review round 2 of pull request #432, area `graph`, on a85a87d. The reviewer's report, word for word. Received 2026-12-24 01:54 UTC. -->

Verdict: no blocker

(Second review of #432, area `graph`, commit a85a87de.)

## 1. Outcome
- The learned-tree graph was right in every check: no strike lost, doubled, split or merged. With the link cut, every hold goes and the heat equals `knows: 'none'`.
- G1 to G4 are gone. G5 is partly gone. G6 is settled by decision 22.
- Two "should fix", both test gaps over code that is right today: feelings carried between Circuit heats can be lost under the race worker unnoticed (graph-1), and the 95th-percentile limit on `mind.turnAhead` passes a read twice as long as the game's own timeout (graph-2).
- Four notes.

## 2. The first round's findings
| Id | Finding | Now | What decided it |
|---|---|---|---|
| G1 | Guide and records state default-off parts as fact | gone | [read] The CONTRIBUTING option table, ADR 0060 and dated notes in 0051, 0053, 0054, 0055 and 0057 say what is off and by which option. [run] Default heats sent no `map.replan`, `mind.rank`, `mind.choice` or `mind.tryLine`. `mind.shortcut` and `map.trialRoute` ran only in seeding, once a mind |
| G2 | One unwritable strike or intent blocks all later records | gone | [run] Poison heat, Rising Wolf, rules 2, seed 1, unpaced. A strike that always throws, a strike that always answers `[]`, and an intent that always throws each give 16 failed records, then recovery. Same without a worker |
| G3 | No test for the abort of an incomplete record | gone | [run] `throw` replaced by `continue` in `record.js`: `record-abort` fails |
| G4 | No time limit on the new statements | gone, but see graph-2 | [run] 14 ms added to every call: `timing/record` fails and names all 12 statements |
| G5 | Other uncaught changes | changed | [run] Crash source and `goodLine` are now caught. Still uncaught: `forkView` far end, `mind.choice` without `LIMIT 1`, indexes `hazard_station` and `intent_seq`, the belief run filter in `turnAhead`, `<=` and the tie-break in `recordStrike`. None changes a default race |
| G6 | Cypher in tests | gone (decision 22) | [run] The brief's `git grep` gives 49 hits here and 49 on `main`, the same lines: `scripts/relate/bench/` and one usage comment |

## 3. What changed
Nothing. `git rev-parse HEAD`: `a85a87de3aa126330ba2848a39735b24dccb16d8`. `git status --short`: empty. Scratch worktrees removed.

## 4. What I ran (Node 22.24, 4 cores)
- [run] All 24 files of the brief, unchanged checkout; each ends at 0 failed, 0 skipped. The first eight ran one at a time. Thirteen ran three at a time to save time. There `graph-view` failed 2 (a time budget and one more) and passed 15 of 15 alone. The three `timing/` files ran alone.
- [run] 16 heats, seeds 23421 to 23426: Rising Wolf rules 2 and 3, unpaced and at 30; Garden Wall rules 3 unpaced and rules 2 at 30; Logan Pass rules 3 unpaced. Every piste strike a rider made was in its graph as `crashed`. Every stored strike matched a real event and rider, within 3 m and 2 m. The four turn counts added up each time.
- [run] Link cut after every record, in seven heats (five on Rising Wolf), for `LEARNED` and for `AT`: 0 intents with holds, and the same events as `knows: 'none'`. The five uncut Rising Wolf heats all differed from it.
- [run] Small graphs: 4 minds, 1,200 strike writes, up to 162 trunks, 256 reads against a JavaScript model: 0 differ. The first columns equalled `mind.turn` each time.
- [run] Rows: `recordSnow` and `sawSnow` with 600 rows, `recordStrike` with 600 trunks: 0 wrong.
- [run] 101 mutations: 82 caught, 19 not (listed in graph-1 and graph-3).
- [read] GitHub: both runs for this commit are `success`. In the CI unit log `turnAhead` has p95 0.0195 of a unit and `recordStrike` 0.0364.

## 5. Findings

### graph-1, should fix: no test notices if a rider's feelings stop carrying to the next Circuit heat
**Where:** `src/relate/minds.js`, `save()`: `mind.social?.fresh?.push(...done.fresh)`.
**What is wrong:** With the race worker, the normal case, this line alone brings the causes a record wrote back to the page. `remember()` keeps them for the next Circuit heat. Criterion 2 says feelings toward rivals stay as they were. The code is right, but nothing guards it. `feelings.test.js` uses the page engine.
**How I showed it:** I deleted the line. These report 0 failures: mind-trees, mind-record, mind-holds, record-abort, crash-source, feelings, mind-loop, race-client, gossip, mind-turn, intent, mind-late, mind-map, mind-history, mind-defaults, perceive, holds, inspect, explore, learn, circuit, split-field, shortcut. I did not run the rest of the suite. `tests/circuit/memory-run.js` does use a worker and `remember()`, but it is outside `pnpm test` and I did not run it.

It matters: four Rising Wolf heats in a row, unpaced, one shared `event` object passed to `runMindHeat` with `mindEngine({ worker: true })`, and `field.remember()` in `onDone`. Each cell is strong feelings at the start (grudge ≥ 0.6 or respect ≥ 0.7) / intents from feelings / event-log hash:

| | Heat 1 | Heat 2 | Heat 3 | Heat 4 |
|---|---|---|---|---|
| rules 2, from seed 23421, as is | 0/3/0162e8 | 6/41/8d1ab8 | 5/4/**b35f65** | 14/0/d692e9 |
| same, line deleted | 0/3/0162e8 | 0/38/8d1ab8 | 0/0/**b13aa0** | 0/0/d692e9 |
| rules 3, from seed 23424, as is | 0/0/309bdf | 2/0/cd0357 | 10/2/69efd4 | 15/7/9f8a77 |
| same, line deleted | 0/0/309bdf | 0/0/cd0357 | 0/1/69efd4 | 0/4/9f8a77 |

One of the six later heats raced differently.
**What would settle it:** a test with a worker engine and an `event` that expects the second heat's minds to start with the first heat's causes.

### graph-2, should fix: the p95 limit on `mind.turnAhead` passes a read far over the race timeout
**Where:** `tests/timing/record.test.js`, `P95`; the ruling "a fifth of a unit" in `review2-common.md`.
**What is wrong:** A fifth of a unit was 19 to 26 ms here. The game aborts a read at 8 ms (`raceTimeoutMs` in `src/relate/engine.js`). The limit was added because "the median alone passes a statement that is slow on every third call", and it still passes one.
**How I showed it:** in `src/relate/execute.js`, at the start of `execute()`:
```js
globalThis.n ??= 0
if (statement.name === 'mind.turnAhead' && ++globalThis.n % 3 === 0)
  for (const e = performance.now() + 14; performance.now() < e; );
```
(I used an equivalent switch read from the environment.) `node --test tests/timing/record.test.js` passed three times out of three. Two of them printed p95 16.86 ms (0.158 of a unit) and 16.57 ms (0.164). Unchanged, p95 is 3.06 ms (0.023) here and 0.0195 on CI, so the limit is about nine times the real value. The same limit on `recordStrike` does catch 25 ms on every third call.
**What would settle it:** a p95 limit for `turnAhead` near 1/15 of a unit, with loaded runs behind it, or a stated reason for a fifth.

### graph-3, note: other changes no test caught
- `dropOldest` without `|| next.record.intent`: an older intent then replaces a newer one, against the guide's "if the next record has none of its own". The graph would show an outdated intent. My two attempts to provoke it in heats met no such case.
- `HAND_ONS` 13 instead of 12: the tests import the constant, so nothing holds the guide's "sixteen failing turns".
- `settled()` without `state.intended = sig` (the same intent is written again and again) or without `state.looked = looked` (a look at the snow every turn). Both add writes and so could raise the committed share. I did not measure that.
- `turnAhead` returning strikes the rider has no `LEARNED` link to. No committed test cuts that link. Races are the same, since every stored strike has one.
- `measures.learnedStrikes` with `LIMIT 40`: the test holds exactly 40. The most I saw in a graph was 11.
- No effect on a default race: `across` 1.65 for 2; `covers()` ignoring how a strike is known; stale traffic kept after a failure; the page's `timeout` reason; `trunksIn` taking the first time and not the earliest.

### graph-4, note: a write that has no effect can be reported as done
- `mind.witness`, `mind.report` and `mind.intends` return no row even when they work, so an answer of `[]` counts as committed. [run] One `[]` from each, and from `cleanPass`: 0 failed records. A `RETURN` would let `recordTurn` check. Today they do write: payoff samples equalled reports in three heats (167, 153, 77).
- Without a worker, a revision that fails is lost, though its record then commits. [run] `applyRecord` with the first `mind.reviseLocal` throwing or answering `[]`, then called again: the second call returns `true` and adds 0 `Revision` nodes, against 1 normally. The belief itself is kept. The game uses this path only if the worker cannot start.

### graph-5, note: time limits that are weaker than they look
- With 14 ms on every third call of all 12 statements, only the `usual` record fails its limit. `mind.turn` and `mind.absent` also pass `mind-history` with 10 ms on every third call.
- `mind.turn`, `mind.absent` and the countdown statements are held to fixed milliseconds times six, not to a reference timed in the same run.
- 40 ms on `mind.firstTips` or `paddock.delivered` (countdown) fails nothing in gossip, paddock or race-client. [read] The gossip and paddock modules are unchanged from `main`.
- Nothing reads the budgets declared by `turnAhead` (2 ms) and `recordStrike` (4 ms). The live median of `recordStrike` was 4.1 ms.

### graph-6, note: `dropped` treats intents in two ways
[read] An intent let go after its last pass counts as dropped. One still waiting when the field closes does not (`dropBacklog` counts only `observations()`).

### Checks that held
1. The race worker takes names only. `recordStrike` and `recordSnow` are refused outside a record; adding `recordStrike` to the list, or dropping the rollback guard on `tryLine`, is caught.
2. `why` reaches the intent unchanged: every hold's place, how, rider, time and trunk equalled the graph's row in three heats.
3. A statement that throws, answers `[]` or answers with fewer rows rolls the record back where it normally returns rows. Each of `record-abort`'s guards is caught when removed.
4. `trunksIn` agreed with my own query for every rider in three heats (28, 16 and 17 trunks).
5. Captures gave back every intent's holds (62 of 62 and 43 of 43 intents).
6. No graph reads another. [read] The only transaction over two graphs is a tip at the start gate: the listener writes it and the paddock notes the delivery, together or not at all.
7. `mind.choice` returns its choice first, and nothing under `src/` or `scripts/` calls it in a race.
8. Largest list parameter during a race: 5 rows (`witness`, capped at 32). Seeding: 1,500 edges. A backlog sends at most four records, each statement on its own.

### Statements added or changed
"MERGE key" means a row variable in a `MERGE` key, which cannot be a `WHERE`.

| Statement | Default race | Check 2 | Time limit | Uncaught |
|---|---|---|---|---|
| mind.recordStrike | yes | MERGE key, one row; right with 600 trunks | timing/record | `<=`, tie-break |
| mind.turnAhead | yes | holds | timing/record (graph-2) | belief run filter, unlinked strikes |
| mind.sawSnow | yes | MERGE key; right with 600 rows | timing/record | none |
| mind.turn | yes | holds | mind-turn, mind-history | none |
| mind.crashed | yes, rare | parameters only | timing/record | none |
| mind.recordSnow | no | MERGE key; right with 600 rows | none found | none |
| mind.loadBeliefs, listen | seeding / gate | MERGE key; 500-row test | none seen / gossip | not mutated |
| mind.trunkKey, strikeSeq, hazardStation | seeding | n/a | n/a | hazardStation removal |
| mind.perceive, refreshNear | debug view | holds | mind-loop (perceive) | not mutated |
| map.loadCells, loadEdges, loadCut | seeding | holds | mind-map (whole build) | none (loadCells only) |
| map.reprice, replan, trialRoute | no / seeding | holds | mind-map (reprice, replan) | none (reprice only) |
| mind.choice, mind.rank | no | holds | timing/payoff, learn | `LIMIT 1` |
| senses.forkView | no | holds | mind-turn | far end |
| course.snow | world opening | holds | mind-turn | none |
| capture.*, measures.learnedStrikes | tools | holds | capture-holds (log cost) | intentSeq; `LIMIT 40` |
| graph.mind | debug view | holds | graph-view | none |

### Cost [run, idle]
Rising Wolf: rules 2 seed 23426 and rules 3 seed 23422, units of 100 and 133 ms.

| | Median ms | Median, units | p95, units |
|---|---|---|---|
| mind.turn, live | 0.49–0.52 | 0.004–0.005 | 0.007–0.009 |
| mind.turnAhead, live | 1.0–1.5 | 0.008–0.015 | 0.013–0.021 |
| mind.recordStrike, live | 4.1 | 0.031–0.042 | 0.034–0.051 |
| whole record, live | 2.5–2.8 | 0.018–0.028 | 0.042–0.063 |
| heavy record, end-of-heat graph | 12–12.5 | 0.09–0.12 | 0.11–0.15 |

The timing test ends with 40 strikes. The most a real graph held was 11 (the test's comment says 0 to 7). `recordStrike` has about 2.4 times room under its median limit.

## 6. Not verified
- Nothing in a browser: no frame check, 4x slowdown, worker memory or real worker.
- Only Rising Wolf, Garden Wall and Logan Pass were raced.
- `<=`, the tie-break and the belief run filter ran only against mind-holds, record-abort and crash-source. Other mutations ran against related files, not the whole suite.
- `mind.shortcut`, `inView`, `inspect.*` and seeding statements were read or run by tests, not mutated one by one.
- `mind-turn` with a slowed `mind.turn` gave no usable result; `mind-history` caught that fault.
- I loaded captures from Node heats, none saved by the game.

## 7. For the orchestrator
- graph-2 questions a registered ruling, so it needs your decision. The present code is well inside either limit.
- I used seeds 23421 to 23430, and seed 1 for the poison heats. No seed I chose is above those.
- `graph-view` still fails time budgets when files run side by side, and `mind-trees` and `minds-equal` took 356 s and 267 s that way.
