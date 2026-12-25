<!-- Review round 2 of pull request #432, area `graph`: the reviewer's re-check of the mind's fourth fix round (115357ff against 672cd206), word for word. Received 2026-12-25 13:58 UTC. -->

**PASS** — re-check of the mind's fourth round, 115357ff against 672cd206. No must fix, no should fix, three notes. graph-1 to graph-3 are closed; graph-4 to graph-6 are closed with one stated remainder each. No race moved on my seeds. Your ruling of 1/10 is right.

## 1. My findings
[run] I planted 20 faults; 19 made a test fail. The other is `across` 1.65, which cannot matter (section 5).

| Id | Now | Fault planted -> file that failed |
|---|---|---|
| graph-1 | closed | `fresh.push` line deleted -> feelings |
| graph-2 | closed with 1/10 | see section 4 |
| graph-3 | closed | older intent replaces newer -> mind-record. `HAND_ONS` 13, `settled()` without `intended`, without `looked` -> mind-trees. `<=` (both axes), tie-break, belief run filter -> mind-holds. `LIMIT 40` -> mind-measures |
| graph-4 | closed on the worker path | row check removed for witness, report and intends -> record-abort, each its own case. Name check removed -> intent. Still open and stated by the fixer: without a worker a failed belief revision is lost |
| graph-5 | closed for the turn's statements | 14 ms on every third `turnAhead` or `recordStrike` -> timing/record. `turn` and `absent` are now timed in units [read]. The countdown statements still have no such limit, as the fixer says |
| graph-6 | closed | waiting intent not counted -> mind-trees; every waiting intent counted -> mind-record |

**The central claim.** A query that ignores `LEARNED`, one that ignores `AT`, and one that uses any trunk only when `AT` is missing: each fails the stage test. I ran the whole-heat test alone with the first two (the `LEARNED` one written slightly differently). It fails both, at its check that nobody holds. In that heat each rider has only one link cut, chosen by rider number, so the two links share one heat.

## 2. Nothing moved [run]
- 672cd206 against 115357ff: seeds 23431 to 23440, rules 2 and 3, unpaced and 30, Rising Wolf and Garden Wall. **80 of 80 heats equal** in events (80,555), intents, trunks learned, payoffs, beliefs and record counts. No record failed or was dropped in any.
- Frozen policies against main c73508c6: 63 heats, 0 differ (seven configs, three courses, seeds 23437 to 23439). I left out the pursuit config because it derives a held-out seed.
- Six Rising Wolf heats (seeds 23431 to 23436, three per rule set, three at each pacing): the tape re-raced event for event through `tapedMinds`, with no graph behind it. Riders with an empty intent log raced exactly as the control in all six. The real mind differed from the control in all six.
- The seven other test files the round touches: 0 failed.

## 3. Source changes
[read] All seven files. The behaviour changes are the ones the report names. One small thing it does not say: `intend()` now checks the name before it checks that the mind is open, so a bad name on a closed mind throws where it returned null. No race can reach it.

[run] Build, offline and size pass; `tests/distribution.test.js` 8 of 8. Top-level JS chunks total 1,846,171 bytes before and after, with the same chunk names. The new error text is in no top-level chunk and not in `Glacier-Rush.html`. All JS is 579.1 of 581.6 KiB (99.6% of the budget).

## 4. The p95 limit: 1/10 is right
[run] 4 cores. 20 runs alone (unit 92 to 137 ms) and 20 beside four busy processes (112 to 201 ms), at the committed limits: 40 of 40 passed.

| p95, share of a unit | Worst alone | Worst loaded | Limit |
|---|---|---|---|
| turnAhead | 0.026 | 0.061 | 1/15 = 0.067, ruling 0.100 |
| recordStrike | 0.047 | 0.078 | 0.125 |
| usual record | 0.051 | 0.095 | 0.125 |
| busy record | 0.293 | 0.478 | 0.75 |
| any other statement | 0.026 | 0.054 | 0.100 |

- I did not reproduce the fixer's 10 failures in 20, but 0.061 leaves 1/15 almost no room, so I believe them. At 1/10 the fixer's worst (0.083) also passes. The other limits hold under load.
- Extra time on every third `turnAhead`, four runs each:

| Added | p95 range | Fails 1/15 | Fails 1/10 |
|---|---|---|---|
| 14 ms | 0.120 to 0.174 | 4 of 4 | 4 of 4 |
| 11 ms | 0.140 to 0.141 | 4 of 4 | 4 of 4 |
| 8 ms | 0.080 to 0.109 | 4 of 4 | 3 of 4 |
| 6 ms | 0.081 to 0.089 | 4 of 4 | 0 of 4 |

- So 1/10 catches what graph-2 showed. It does not catch a read only just over 8 ms: it trips at about 9 ms on a 92 ms unit and 14 ms on a 137 ms unit. No share of a unit can follow a fixed 8 ms on every machine, and a tighter one fails by chance.
- **When you change the number, change the comment above `P95` too.** "The read of known trunks must run alone" is there because of 1/15. "Up to a unit of 140 ms or more" becomes roughly the edge for `turnAhead`: 14 ms gave 0.120 at a unit near 137 ms.

## 5. The seven places not covered
All seven are out of reach of a default race, so I name none that a race can reach. Six reasons are true as written:
- `forkView`: [read] `openWorld` always stores the hazard list; it is missing only if the engine failed.
- `mind.choice`: [read] no caller in a race.
- The two indexes: [read] speed only, and capture tools only.
- `across` 1.65: [run] the widest trunk on any piste of the 14 courses has edges 1.46 m apart.
- `covers()`: [read] another rider's strike is always `saw` and one's own always `crashed`, so rank matters only with marks.
- Stale traffic: [read] written only while a debug view is attached.

**The seventh is worded wrongly.** The page's `timeout` reason is not "only a label". Without that line a record whose traffic write timed out counts as committed instead of failed. It needs the page path and a debug view, so no default race or mark is touched.

## 6. Notes
1. Correct the `timeout` wording if it goes into a list of limits.
2. The comment above `P95` must move with the number (section 4).
3. 2.5 KiB of JS budget is left for whatever joins next.

## 7. Not checked
- No browser, real worker thread, CI, coverage or full `pnpm test`.
- 1/10 judged from the measured shares, not by a run with the number changed.
- The fixer's medians before and after, wall times and guide sentences.
- Heats on other courses.

I changed no tracked file, pushed nothing and posted nothing. Scratch worktrees are removed.
