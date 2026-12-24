<!-- The join's fixer on batch 1 (the mind's third round and the comparison tool merged; shard room; one timing test put in calibration units), head bfa54d4c. Received 2026-12-24 02:41 UTC. -->

JOIN FIXER, BATCH 1. Head bfa54d4c775ef652be691af61d05288b2ba7616c, pushed. All figures run by me on 4 cores, Node 22, unless marked.

MERGES, no conflict, tips as named: mind 672cd20 -> b75e574; compare2 761407e -> 839ba79. Nothing had to be fitted. The machine was the same one; I installed again.

A. SHARDS (bfa54d4). Alone, seconds, plain / coverage:
| File | Measured | Table |
| --- | --- | --- |
| compare-heats | 91 / 129 | 100, 130 |
| compare-failure | 21 / 24 | 22, 25 |
| mind-record | 82 / 102 | 90, 105 (was 55, 63) |
| experiment-plan | 5.7 / 8.0 | 7, 8 (was 5, 11) |
| graph-view, after B | 6.5 / 8.5 | 7, 9 (new) |
compare-heats held to two cores: 158 s plain. comparison-plan 0.7 and mind-measures 2.0 need no entry.
Rebalancing was not enough, so one runner more for each suite. Seconds per shard:
- Unit before, 5: 283 282 282 282 282. New times on 5: 315 315 315 315 314, over 285. Now 6: 263 263 262 262 262 262.
- Coverage before, 11: 267 256 257 257 257 257 255 255 255 255 256. New times on 11: 274 to 276 each, and the tile cache shares its runner, which its test refuses. Now 12: 267 (tile cache alone) 252 250 250 250 251 251 251 251 251 250 250.
No limit changed. `verify` needs no change.

B. graph.world budget (commit before the head). Chosen: calibration units, in the same file.
- Medians in ms of the first graph.world read, limit 18. Alone, 8 runs: 5.4 5.8 4.3 4.7 6.3 5.9 6.3 4.4. Inside full suites, read from my 5 earlier logs: 7.5 5.7 (my split runs, one file at a time) and 6.3 3.9 6.3 (`pnpm test`). None near 18.
- The failure reproduces with eight busy loops: 22.0 15.4 17.9 15.8 12.8 16.9.
- As a share of a unit measured between the reads it does not move: idle 0.053 to 0.067, busy 0.052 to 0.077, while the ms went from 3.8 to 17.6. So a serial place would not have cured it (this suite is serial already) and units do.
- New limit for all seven reads in the file: a sixth of a unit, 11 to 16 ms on this machine idle, where it was 18. On a machine whose unit is over 108 ms it allows more than 18 ms. The catalog's 3 ms is still asserted.
- Planted: the read run 4 times over fails 3 of 3; 3 times over fails 1 of 3; 2 times over passes. A planted full scan (the station index not used) passes under both the new limit and the old one: it costs too little here to see. So the test finds a slowdown of about 4 times, no less.
- In this final suite: 4.98 ms, 0.054.

CHECKS at bfa54d4
- `pnpm test`, one command, alone: 2172 tests, 2170 pass, 0 fail, 1 skipped, 1 TODO (relatedb/relate#2165), 29 min 51 s.
- Changed and new files alone: compare-heats 4, compare-failure 10, experiment-plan 22, comparison-plan 20, mind-measures 14, graph-view 15, test-shards 7, mind-record: 0 fail.
- Frozen policies against main c73508c: 911 heats on 14 courses, 0 differ.
- format:check, build, offline, size pass. All JS 579.1 of 581.6 KiB. actionlint clean.
- a85a87d to HEAD: 12 files, +782 -109: tests 7, scripts/relate 3, scripts 1, .github 1. Nothing under src, fixtures or assets.

C. SENTENCES IN CONTRIBUTING.md (none changed)
- 114 "among five runners and coverage among eleven": six and twelve. Untrue through my shard commit.
- 125 `placebo`, "the same mind with other random draws": add that on the built mind it changes few heats and measures no noise [reported by the compare2 fixer; line 133 says so already].
- 271 "`--learning on` races on one worker, so give it fewer seeds": refused in this build.
- 283 "`--learning on` needs a build with cross-heat recall and fails if the field cannot remember", and "Include `learning` in `--ablate`": refused before any heat.
- 151 "With learning on, a rider starts each course with nothing": no plan can race it now.
- Missing: an experiment plan is refused for arms compare.mjs would refuse, and for any flag with "format" in its name; a failed heat ends the job, naming the heat, with no report.
AGENTS.md: I saw no sentence made untrue. Its test lists do not name compare-heats, compare-failure or compare-control.

FOUND, not mine to fix: measure-plan.mjs still ACCEPTS a plan with `learning: on` and `ablate: []` (run), and compare.mjs then refuses it. A held-out block could be registered, and every cell fail. With an arm the gate refuses it. For the judging tool's fixer: checkPlan should always call comparisonArms, also without arms.

NOT VERIFIED: the new shard counts on GitHub; compare-heats on a slower runner; Node 24; perf, e2e, browser and memory jobs; the compare2 fixer's claims beyond its own tests; silent minds and tapes on my own seeds were not repeated, as src did not change.
