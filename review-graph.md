# Review of #432: the graph and its statements

Read `common.md`, then `review-common.md`, then this. You are a **reviewer**; you push nothing.
Your finding ids start with **G**.

## Your area

- `src/relate/statements/` (all of it), above all `holds.js` and `record.js`;
- `src/relate/`: `engine.js`, `mind.js`, `map.js`, `learn.js`, `pricing.js`, `record.js`,
  `heat-session.js`, `race-host.js`, `race-client.js`, `race-worker.js`, `graph-reads.js`, `debug.js`;
- the code that stores a heat as a graph and shows it: `src/relate/statements/capture.js` and
  `graph-view.js`, `scripts/relate/load-capture.mjs`, `explore-capture.js`, `explore-store.js`;
- `scripts/relate/engine.mjs`, and the tests of all these (`tests/mind-holds.test.js`,
  `mind-record.test.js`, `mind-map.test.js`, `mind.test.js`, `race-client.test.js`,
  `relate-batches.test.js`, `capture-holds.test.js`, `graph-view.test.js`, `payoff-choice.test.js`).

Where to start **(claims)**: `mind.recordStrike` writes one strike inside a turn's record.
`mind.turnAhead` is the decision read that also returns the struck trees ahead. Both are in
`src/relate/statements/holds.js`. `recordTurn` in `src/relate/record.js` writes a turn's record in one
transaction. In the graph a struck tree is a `Trunk`, a strike a `Strike`, and `LEARNED` says how the
rider came to know of it. `tests/mind-holds.test.js` shows how to open a small mind and call a
statement through the gateway.

## Check at least

1. **Where Cypher lives.** Every Cypher text is a named constant in `src/relate/statements/` and
   reaches the engine only through the gateways (`scripts/relate/engine.mjs`,
   `src/relate/engine.js`). Search `src/`, `scripts/` and `tests/` for Cypher written anywhere else.
   Say which hits the pull request adds and which were on `main`. Include what the race worker
   accepts: can a caller send it query text?
2. **Predicates on row variables.** A predicate that reads a row variable must be in `WHERE`, never in
   an inline property map: the engine bug relatedb/relate#2165 gives wrong row counts there. Read
   every statement the pull request adds or changes for this, pattern by pattern, `MERGE` included.
   Where an inline map does read a row variable, find out by running it with many rows whether the
   result can be wrong.
3. **Recording a strike and reading the trees ahead.**
   - Can two nodes come to stand for one tree, or one node for two trees?
   - Can a strike be counted twice, or lost?
   - Does the read return only what lies ahead within its horizon, on the rider's own run and snow,
     with the row that says why?
   - What does it return on an empty graph, at the start line, and at the end of a long heat?

   Run the statements on a small graph of your own through the engine gateway, write down by hand
   what you expect, and compare.
4. **One committed record per turn.** Is everything a turn writes inside one transaction? What is left
   in the graph, and in the rider's bookkeeping on the page, when a statement of the record throws or
   times out half way? What happens to the turns after it, also when the same record fails every
   time? Are the counts of records committed, failed, empty and dropped right? Make one fail in your
   copy and look.
5. **No graph reads another.** Follow each handle from where it is opened to where it is used. A
   rider's record may hold only what that rider perceived.
6. **The payoffs query.** The ranked query returns the choice as its first row, is tested, and
   nothing in a default race calls it.
7. **Cost.** Time the turn's read and the turn's record on a graph the size one rider has late in a
   Rising Wolf heat, in calibration units (`calibrationUnit()` in `scripts/calibration.mjs`), several
   times on the idle machine. Compare with the limits the tests set and with the budget each
   statement declares (the last argument of `statement(...)`) and say how much room there is. Say
   which statements of a turn no test limits.
8. **Mutations.** For each new statement, change it in your copy (drop a condition, turn a
   relationship round, change a limit) and see whether a test fails. List each change and the test
   that caught it, or that none did.

## Run in full

The test files named above, once on the unchanged checkout. Then your small-graph checks, your
mutations and your timings. For the graph of a real rider late in a heat, race Rising Wolf heats
yourself (the script in `review-common.md`; `onOpen` and `each` of `runMindHeat` give you the open
field), on tuning seeds or on your own block.

## Add to the report

A table of the statements the pull request adds or changes: the name, whether it is sent in a
default race, whether check 2 holds, and the mutation that no test caught, if any.
