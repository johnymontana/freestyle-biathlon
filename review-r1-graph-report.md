Verdict: blockers found (review of #432, area: the graph)

## 1. Outcome
- One blocker, G1: the guide and three records describe features that are off by default as what a mind does, and never mention learned trees.
- Three "should fix": a strike or intent that can never be written blocks all of that rider's later records (G2); no test guards the check that aborts an incomplete record (G3); no test limits the time of the two new default-race statements (G4).
- The learned-tree graph gave the right answer in every check I made: no lost, doubled, split or merged strikes in 5 heats, and no wrong read.

## 2. What changed
Nothing. Reviewed `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a`. `git status --short` is empty. Scratch worktrees removed.

## 3. What I ran (all at 53fa118, Node 22.24, 4 cores)
- [run] The nine test files of the brief, one at a time, unchanged checkout: mind-holds 22, mind-record 17, mind-map 14, mind 15, race-client 18, relate-batches 2, capture-holds 7, graph-view 15, payoff-choice 3. All pass, none skipped.
- [run] Five whole-field heats, default mind, 8 riders: Rising Wolf rules 2 seed 1 unpaced, rules 3 seed 2 unpaced, rules 3 seed 3 at 30; Garden Wall and Iceberg Lake rules 3 seed 21001 unpaced. Every `mind.turnAhead` answer (122) was compared with a JavaScript model of that graph: 0 differ.
- [run] Small graphs: 4 minds, 260 random strikes each (up to 181 trunks), 208 reads against a hand-written model: 0 differ. Trunk and strike counts match.
- [run] Timings on Rising Wolf, rules 3, seeds 21002 to 21004, idle machine.
- [run] 96 mutations: 81 caught, 15 not.
- [read] GitHub: both runs for this commit (CI, Race engine frame measurements) are `success`. I did not read their logs.

## 4. Findings

### G1, blocker: guide and records state default-off features as fact
**Where:** `CONTRIBUTING.md:81`; `docs/adr/ADR/0054.md` "Decision"; `docs/adr/ADR/0055.md` "Decision"; `docs/adr/ADR/0053.md`.
**What is wrong:** CONTRIBUTING says "Pacing covers the next 200 m of the rider's private route and a ranking for the next close contest". ADR 0054 says "Once a second on the piste, plan across the next 200 m using Dijkstra's algorithm" and describes ranking payoffs. ADR 0055 describes the shortcut trial. All read as current behaviour (`availability: implemented`), and this pull request rewrote them. In a default race none of it runs. The guide's list of what a record holds leaves out strikes. None of these files mentions struck trees, trunks or the `knows` option. This is a false statement in a guide or record about what the code does.
**How I showed it:** `openMinds` in `src/relate/minds.js` defaults to `routes = false, payoffs = false, trials = false, hazards = false, veto = false, knows = 'saw'`. In the three Rising Wolf heats the only statements sent were turn, turnAhead, record, sawSnow, reviseLocal, report, witness, cleanPass, react, defendMate, intends and recordStrike: no `map.replan`, `mind.rank`, `mind.shortcut` or `mind.tryLine`. `grep -niE "trunk|struck|off by default" CONTRIBUTING.md docs/adr/ADR/005[1-9].md` finds nothing about this feature.
**What would settle it:** say in all four places which parts are off by default and by which option, and describe learned trees (in the guide and in a record).

### G2, should fix: one strike or intent that can never be written stops that rider's records for the rest of the heat
**Where:** `src/relate/minds.js:550` and `:553` (`dropOldest`); the claim at `:43`.
**What is wrong:** all waiting records go in one transaction. When the oldest is dropped, its strikes always move to the next record, and its intent does if the next has none. If that strike or intent is itself what fails, every later record fails too. The comment says such a record "holds up the ones behind it for three turns at most", and CONTRIBUTING says the oldest is dropped after three. Both are untrue here. I know of no input in today's game that triggers it. It is the case the bound exists for.
**How I showed it:** Rising Wolf, rules 2, seed 1, unpaced. One statement of one rider always throws:

| What always fails | Failed records | Rider's sends after the first failure |
|---|---|---|
| one sighting (`mind.sawSnow`) | 4 | recovers |
| one strike (`mind.recordStrike`) | 148 | all fail |
| one intent (`mind.intends`) | 148 | all fail |

```js
// node poison.mjs <checkout> mind.recordStrike   (or mind.sawSnow, mind.intends)
const root = 'file://' + process.argv[2] + '/', name = process.argv[3]
const { course, entries, lattice, lines, world } = await import(root + 'tests/minds.js')
const { mindEngine, runMindHeat } = await import(root + 'scripts/relate/minds-runner.mjs')
const { recordTurn } = await import(root + 'src/relate/record.js')
const db = await mindEngine({ worker: true })
let first
const bad = { ...db, transaction: (h, fn, o) => db.transaction(h, (tx, other) => fn({
  call: async (s, p, ms) => {
    if (s.name === name) {
      const id = h.__wbg_ptr + ':' + (p.seq ?? JSON.stringify(p.saw?.[0] ?? [p.t, p.tactic]))
      if (id === (first ??= id)) throw new Error(name + ': test failure')
    }
    return tx.call(s, p, ms)
  } }, other), o) }
bad.record = (h, m) => recordTurn(bad, h, structuredClone(m))
const { field } = await runMindHeat(course, entries(), { seed: 1, rules: '2', engine: bad, world, lines, lattice })
console.log(first, field.stats.records)
process.exit()
```
**What would settle it:** a bound on how often a strike or intent is passed on (then count it as dropped), with a test, or corrected wording if this is accepted.

### G3, should fix: no test notices when an incomplete record is committed
**Where:** `src/relate/record.js:299`.
**What is wrong:** `if (!(await applyRecord(...))) throw new Error('mind.record: a statement wrote too little')` is what rolls back a record when a statement returns no row. Criterion 3 ("all there or absent") rests on it for that case. The code is right, but nothing tests it.
**How I showed it:** replace the `throw ...` with `continue`. mind-record, mind-holds, race-client, mind-loop, mind-trees and learn all still report `# fail 0`. The line matters: I gave `recordTurn` one record with strikes 1, 2, 3 and made the call for strike 2 return `[]`. Unchanged code throws and leaves 0 strikes. The mutant commits strike 1, loses 2 and 3, and reports success.
**What would settle it:** a test that has a statement return `[]` inside `recordTurn` and expects a rejection and an unchanged graph.

### G4, should fix: nothing limits the time of the two new default-race statements
**Where:** `src/relate/statements/holds.js:66` (`turnAhead`, declares 1 ms) and `:29` (`recordStrike`, declares `null`).
**What is wrong:** `mind.turn` is held to its 1 ms budget (times 6), but `turnAhead`, which replaces it near a known tree, is not. Nor is `recordStrike`, the slowest usual statement of a turn, or a whole record. I also found no limit for `crashed`, `cleanPass`, `defendMate` or `reviseLocal`.
**How I showed it:** in the trunks part of `turnAhead`, change `COLLECT { MATCH (me)-[k:LEARNED]` to `COLLECT { WITH me WHERE reduce(z = 0, i IN range(1, 40000) | z + i % 7) > 0 MATCH (me)-[k:LEARNED]`. Its median goes from 0.28 to 20.9 ms on a small graph. The same `WHERE` after `MATCH (me:Self)` slows `recordStrike`. With either change mind-holds, mind-turn, mind-loop, mind-trees, holds, mind-record and mind report `# fail 0`. The browser frame check might notice; I did not run it.
**What would settle it:** a calibrated limit for both, and preferably for a whole record.

### G5, note: other changes no test caught
- `sawSnow` and `recordSnow`: a sighting overwrites the source 'crashed' with 'saw'. The comment promises "A crash stays the source". `sawSnow` runs in default races; its clause was already on `main`.
- `map.loadCells` without `goodLine`; `mind.shortcut` counting scars of another run; `senses.forkView` with `<=` at its far end. None is used in a default race's decisions.
- `mind.choice` without `LIMIT 1` (its first row stays right).
- No effect on results today: indexes `hazard_station` and `intent_seq` removed; `turnAhead` without the run filter on beliefs; `recordStrike` with `<=` for `<`, or without its tie-break.

### G6, note: Cypher written in tests
The pull request adds no Cypher outside `src/relate/statements/` in `src/` or `scripts/`. The only such code there is `scripts/relate/bench/`, already on `main`. It adds inline query text to about ten test files, all sent through the gateway, as `main`'s tests already do. By the letter of the rule these are hits.

### Statements added or changed
"WHERE rule" is check 2. "MERGE key" means a row variable in a `MERGE` key, which cannot be a `WHERE`.

| Statement | Default race | WHERE rule | Uncaught mutation |
|---|---|---|---|
| mind.recordStrike | yes | MERGE key, one row only | boundary, tie-break, time |
| mind.turnAhead | yes | holds | belief run filter, time |
| mind.trunkKey, strikeSeq | seeding | n/a | none |
| mind.recordSnow | no | MERGE key; right with 600 rows | crash source |
| mind.sawSnow | yes | MERGE key; 500-row test | crash source |
| mind.turn, crashed, indexPlan, loadSteps | yes / seeding | holds | none |
| mind.loadBeliefs, listen | seeding / start gate | MERGE key; 500-row test | not mutated |
| mind.hazardStation | seeding | n/a | removal |
| mind.perceive, refreshNear | debug view only | holds | none |
| map.loadCells, loadEdges, loadCut | seeding | holds | goodLine (loadCells) |
| map.reprice, trialRoute | no / warm-up only | holds | none |
| mind.choice | no | holds | LIMIT 1 |
| mind.shortcut, tryLine | warm-up only / no | holds | scar run (shortcut) |
| senses.inView, forkView | no | holds | far end (forkView) |
| course.snow | world opening | holds | none |
| capture.loadHolds, intentLog, becauseOf, intentSeq | tools | holds | intentSeq removal |
| graph.mind | debug view | holds | none |

### Timings
Median / 95th percentile in ms, range over three seeds; one unit was 79 to 82 ms.

| | ms | Units (median) |
|---|---|---|
| mind.turn, live | 0.41–0.44 / 0.75–0.80 | 0.005 |
| mind.turnAhead, live | 0.79–1.00 / 1.2–1.8 | 0.010–0.012 |
| mind.recordStrike, live | 2.2–3.5 / 3.0–4.1 | 0.028–0.043 |
| whole record, live | 1.9–2.1 / 4.3–4.5 (max 16.5) | 0.025 |
| record with everything at once, late graph | 10.7–15.1 / 16.4–18.1 | 0.13–0.18 |

`turnAhead` has almost no room under its declared 1 ms, but plenty under the 8 ms race timeout. A record runs with the timeout off, so it cannot time out half way.

### Checks that held
1. One node per tree: strikes lay within 0.95 m of their real tree, and the closest two piste trees on any course are 13 m apart (limits 3 m and 2 m).
2. Every strike a rider made on the piste was in its own graph as `crashed`; every stored strike matched a real event and rider.
3. An empty graph, the start line and the last station return no trunks and no error.
4. A failing statement rolls the record back and page bookkeeping waits for the commit; removing either is caught.
5. The four turn counts add up to the finished turns in all five heats.
6. The race worker takes statement names only; `recordStrike` is refused outside a record.
7. No graph reads another: a mind gets rows from the world graph and heat events in its view; tips go through the paddock.
8. The payoffs query returns its choice first, agrees with JavaScript in 4,800 contests, and nothing under `src/` or `scripts/` calls it.

## 5. Not verified
- Nothing in a browser: no frame check, 4x slowdown or worker memory.
- Numa Woods and the other courses were not raced; only tree spacing was checked on all 14.
- Of the capture and explorer code I ran only the tests and mutations; I loaded no capture from a real game.
- The way without a race worker was checked only through the existing tests.
- Mutations ran against the related test files, not the whole suite.

## 6. For the orchestrator
- G1 overlaps the browser and guides area; please have that reviewer's reading compared.
- `node --test --test-force-exit` can exit 0 with failing or unrun tests here. I rechecked every survivor without it.
- `graph-view` and `inspect` fail their time budgets when test files run side by side (`graph.world` 26 ms against 18). Run one at a time they pass.
- In a turn where only an older waiting record is written, the turn counts as committed although it had nothing of its own. This is small, but it touches the 90% mark.
