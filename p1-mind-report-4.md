# p1-mind, round 4: A to F done; no heat moved
Head: `claude/relate-p1-mind` at **115357ff0555dfaf8b99bfb33d6d19bec597cc8b**. All figures run by me unless marked.
`pnpm test`, once, alone, at that commit: `# tests` 2091, `# pass` 2089, `# fail` 0 (1 skipped, 1 known TODO).

**Two things to know**
- An earlier full run, at 9b8ec17d, FAILED one test, and rightly. My small file of tactic names stood in `src/rivals/`, which pulled the race worker's shared chunk out of `assets/relate/` into what every player downloads. `tests/distribution.test.js` caught it. The file is now `src/relate/tactic-names.js` (115357ff).
- **For your decision: the `turnAhead` p95 limit of 1/15.** Both your conditions hold, so I took it. But beside four busy processes correct code broke it in 10 of 20 runs (worst 0.083); alone in 0 of 20. 1/10 also meets both conditions and would have passed all 20 loaded runs. I recommend 1/10: one number in `P95`.

## A (4d09e91b, 115357ff)
- **N2:** the newest intent still waiting at the close counts as dropped, once. Tests: with and without a strike, both paths; two intents waiting count 1. Faults caught: not counted; each counted.
- **N3:** the comment as you corrected it. Test: one bad strike and a good intent, both paths: 16 failed, 2 dropped, no `INTENDS`.
- **N6:** `intend()` throws for a name outside the nine, before the call, and the earlier intent stays. The comment says that such a record fails until the intent is let go (16 turns) and that on a worker a good strike of it goes too. Fault caught: check removed.
- **Size, before -> after:** worker with its static imports 783,745 -> 784,041 bytes raw, 185,770 -> 185,815 brotli. All JS 579.0 -> 579.1 of 581.6 KiB (+74 bytes).

## B (04cd9148)
A short test in `feelings.test.js`, no whole heats: worker engine, one `event`, a shove and a pass; the next field must start with both causes, in the page's list and in the graph, and with the feelings faded by a fifth. With the line deleted it fails (`[]`). The file takes 1.8 s, as before.

## C (9b8ec17d), `tests/timing/record.test.js`
Shares of a unit. "Idle" is the worst of 45 runs alone, "loaded" of 20 beside four busy processes, "fault" is 14 ms on every third call (unit 66 ms).

| p95 | Idle | Loaded | Fault | Limit |
|---|---|---|---|---|
| turnAhead | 0.032 (CI 0.0195, read) | 0.083 | 0.237 | 1/15 |
| recordStrike | 0.058 | 0.101 | 0.254 | 1/8 |
| usual record | 0.057 | 0.095 | 0.258 | 1/8 |
| busy record | 0.315 | 0.560 | 2.83 | 3/4 |
| each other statement | 0.024 | 0.082 | 0.225 or more | 1/10 |

- All limits are meant to catch the fault, and with it on every statement all 16 fail. They still would up to a unit of about 140 ms [inferred].
- **Declared budgets:** a test now holds them. The median limit of `turnAhead`, `recordStrike`, `turn` and `absent` is twice the declared figure at a unit of 80 ms, which gives the old 1/20 and 1/10 for the first two. A declared 1 for `turnAhead` would still pass narrowly; what is held is that the statement stays within what it declares. The comments say so.
- **recordStrike live:** median 2.1 ms (0.031) in two heats. The 4.1 ms was on a slower machine (0.031 to 0.042 there, reported), so 4 is fair.
- **`mind.turn` and `mind.absent`:** medians 0.39 ms (0.006) and 0.55 ms (0.008); worst idle p95 0.009 and 0.012. Fixed milliseconds times six is too lax, so both are now timed here in units too. The old checks stay.
- Not covered: the countdown statements of gossip and paddock.

## D (9bf4b85c)
**The central claim, two tests in `mind-trees`:**
1. On a stage, `LEARNED` or `AT` is cut. Strike and trunk are still stored, the rider still asks, and there is no hold and no reason. Uncut, the same graph gives the hold with how, who and which strike.
2. Over a Rising Wolf heat, one link or the other is cut after every record: 0 holds, and events and intents equal `knows: 'none'`.

Faults caught: the query ignoring `LEARNED`; the query ignoring `AT`.

Also caught now, each by a test: `dropOldest` without its check (already held by round 3); `HAND_ONS` 13 (sixteen is written out in the test); `settled()` without `intended` or without `looked`; `LIMIT 40` (now 50 strikes); `<=`; the tie-break; the belief run filter. The guide's "sixteen failing turns" is right.

Not covered, and why a default race cannot meet it [read]:
- `forkView` far end: used only when a world has no stored hazard list.
- `mind.choice` without `LIMIT 1`: never called in a race.
- Index `hazard_station`: speed only. Index `intentSeq`: capture tools only.
- `across` 1.65: strikes on one trunk are at most 1.6 m apart.
- `covers()` ignoring how a strike is known: matters only where a mark comes before a sight, and marks are off.
- Stale traffic after a failure: written only with a debug view.
- The page's `timeout` reason: only the page path, and only a label.

## E (4d09e91b)
A `RETURN` and a row check were enough for all three. `record-abort` has three new cases; each fails with its check removed. Medians before -> after, 5 runs each in turn: witness 0.67-0.75 -> 0.70-0.79 ms, report 0.92-1.03 -> 0.97-1.09, intends 0.66-0.74 -> 0.71-0.82.

**For the list of limits:** "Without a race worker, a belief's revision that fails to be written is lost although its record then counts as committed; the belief itself is kept."

## F
`dropped` means one thing: what a record held that will never be in the graph. That is each observation, and an intent unless a newer one replaced it. Traffic never counts. Readers: `observationsDropped` in the comparison report (`mind-measures.mjs`, `compare.mjs`) and the record counts printed by `tests/browser/frame-budget.spec.js`. I found no mark that reads it.

## What must not move
- Rising Wolf, seeds 1-10, rules 2 and 3, unpaced and 30, 672cd206 against 115357ff: 40 of 40 heats equal in events, intents and lessons (38,346 events). Page path at 9b8ec17d, 8 of 8.
- Frozen policies against main c73508c: 911 heats, 0 differ. Silent = control 16 of 16. Tapes without Relate 40 of 40.

## Checks
`format:check`, `build`, `offline`, `size` pass. `git diff --stat 672cd206 HEAD`: 16 files, +350 -51, none of the files you excluded. Wall seconds, three runs (at 9b8ec17d):

| File | Before | After |
|---|---|---|
| mind-trees | 100 (one run) | 111, 117, 117 |
| mind-record | 56, 57, 60 | 56, 58, 59 |
| intent | 38, 38, 39 | 38, 39, 41 |
| mind-holds | 11.6, 12.0, 12.1 | 11.7, 11.9, 12.3 |
| timing/record | 7.0, 7.0, 7.5 | 7.3, 7.4, 7.8 |
| record-abort | 3.4, 3.5, 3.6 | 3.8, 4.0, 4.1 |
| feelings, mind-measures | 1.6 to 1.9 | 1.6 to 1.9 |

`mind-trees` grew by about 15 s: check the fullest runner's room.

## Sentences for the guides (read at a85a87de)
- CONTRIBUTING, Rider minds: "the oldest is dropped and its observations are counted" -> add "What still waits when the heat closes counts too, the newest intent included."
- Same: "A dropped record's intent passes on too, if the next record has none of its own." -> add "It is let go after sixteen failing turns as well. With a worker, a good strike or intent of the same turn goes with a bad one."
- Record 0060: "`minds-runner.mjs` has the same defaults" -> "takes them from `MIND` in `src/relate/minds.js`".

## Not verified
No browser or real worker thread, CI or coverage. Loaded runs only for the timing file; I did not run it 20 times loaded with the final limits, but judged them from those runs.
