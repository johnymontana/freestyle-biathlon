# Re-check: the mind's fourth fix round, by the reviewer whose findings it answers

Written on 2026-12-25 for the `graph` reviewer of the second review round of #432. Your findings
graph-1 to graph-6 (`review2-graph-report.md`) went to the mind's fixer as items A to F of
`p1-mind-round4.md`. The fixer reports them done. Its report is `p1-mind-report-4.md`: every line of
it is a **claim** until you have seen it yourself. You wrote none of this code. Work read-only.

## What to check out

`claude/relate-p1-mind` at `115357ff0555dfaf8b99bfb33d6d19bec597cc8b` (fetch the branch by name).
The round is the difference from `672cd206d337ce1bae72ea557e50babc5b2064a9`: 16 files, +350 -51
(verified by the orchestrator: `src/relate/learn.js`, `minds.js`, `record.js`, `statements/holds.js`,
`statements/learn.js`, `statements/mind.js`, a new `src/relate/tactic-names.js`, `src/rivals/intent.js`,
and eight test files). The pull request's head, `bfa54d4c`, does not hold this round yet.

## What to decide

1. **Each of your findings, graph-1 to graph-6:** closed, partly closed or open, with what you ran.
   For the tests the round adds, plant the fault each one is meant to catch and see it fail. Above
   all the two new tests of the central claim in `tests/mind-trees.test.js` (with `LEARNED` or `AT`
   cut there is no hold and no reason; over a Rising Wolf heat with a link cut after every record
   there are 0 holds and the heat equals `knows: 'none'`).
2. **Nothing a race does has moved.** The fixer claims 40 of 40 heats equal between `672cd206` and
   `115357ff` on tuning seeds. Check it on your own seeds, 23431 to 23440 (the rest of your block),
   rules 2 and 3, unpaced and at 30, on Rising Wolf and one other course: events, intents and
   lessons. Then the three fixed rules on a sample of your choosing: the frozen policies race as on
   `main`, a silent mind races as its control, a tape re-races with Relate absent.
3. **Source changes that are not tests.** Seven source files changed in a round that was meant to
   close gaps in tests. Read each change. Is any of them a change of behaviour that the report does
   not name? The report names: the newest intent still waiting at the close counts as dropped once;
   `intend()` throws for a name outside the nine; a `RETURN` and a row check on three statements
   (item E); `dropped` has one meaning (item F); the list of tactic names moved to
   `src/relate/tactic-names.js` so that the race worker's chunk stays in `assets/relate/`.
   Confirm the last one in a build: nothing of the lazy chunk may land in what every player downloads
   (`tests/distribution.test.js`).
4. **The 95th-percentile limit on `mind.turnAhead` (your graph-2).** The fixer set 1/15 of a
   calibration unit, which met both conditions it was given (the limit fails on a planted 14 ms, and
   stands at least twice above the worst of 20 runs alone). Its own measurement then showed that
   beside four busy processes correct code broke 1/15 in 10 of 20 runs (worst 0.083 of a unit), and
   that 1/10 meets both conditions and would have passed all 20. **The orchestrator's ruling: 1/10,**
   because a timing test that fails by chance under load is a failing test, and the planted fault
   (0.237) still fails it with room. That one number in `P95` will be changed when the branches are
   joined; it is not in `115357ff`. Judge the ruling with your own runs, alone and beside four busy
   processes: does 1/10 still catch what graph-2 was about (a read near or over the race's 8 ms
   limit), and do the other limits in `tests/timing/record.test.js` (1/8, 3/4, 1/10) hold under the
   same load? If 1/10 is wrong, say which figure is right and why.
5. **What the report says is not covered** (seven places a default race cannot reach). Is each
   reason true? Name any that a race of the built mind can in fact reach.

## Rules

`common.md` and `review2-common.md` hold the rules; the ones that matter here: change no tracked
file in what you report on, push nothing, post nothing on GitHub; never race a seed from 500001 up;
mark each statement [run], [read] or [inferred]; a count of labelled intents is never evidence of an
effect. A full `pnpm test` is not asked for: run the files the round touches and whatever your
checks need.

## Report

At most 6,000 characters, by message to the orchestrator, outcome first: PASS, PASS WITH FINDINGS
or FAIL; a row for each of graph-1 to graph-6; your verdict on the limit; anything new, as
"must fix", "should fix" or "note"; and what you did not check.
