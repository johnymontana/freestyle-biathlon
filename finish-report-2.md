<!-- The finish builder's report on its tests-only round (the reviewer's S1 and N3). A claim until verified. Received 2026-12-24 01:30 UTC. -->

**Done: tests only, pushed `aa251854ee18d8ad84278fa1fe89df2113f7499b`** on top of 25a6f59. The new tests found no fault, so `finale.js` and `main.js` are unchanged. **`pnpm test` failed once and passed once at this commit**: a timing test, below.

**Added to `tests/finish.test.js`** (15 to 18 tests)
- S1: early skip by the bar's Skip button and by pad B. Each gives one settled, one results, and the unskipped heat's results.
- Bar: the stand-in keeps its nodes; the bar is asserted gone at the results and at dispose.
- N3: a field home inside the run-out gives one settled, one results.

**Planted faults** (scratch copy, removed)

| Fault | Failing test(s) |
|---|---|
| Bar Skip does nothing / only continues | "the Skip button on the run-out", circuit |
| Pad B does nothing / only continues | "B on a controller", circuit |
| Bar kept at results | all 6 early-exit tests |
| Bar kept at dispose | "a finale closed while a skip waits" |
| Settled twice / never in the run-out | "a field that gets home during the run-out" |
| Original freeze | 8 tests |

None survives.

**Checks at `aa25185`** [run]
- `format:check`: clean.
- finish.test.js alone: 18 pass each time; 5.06, 4.81, 4.50 s wall. Slower than the reviewer's 3.0 s at 25a6f59: more tests, and a different machine state.
- prerace + finish + hud-field: 34 tests, 34 pass, 0 fail.
- `pnpm test`, alone, **run 1: # tests 1733, # pass 1729, # fail 2, exit 1**. One cause, counted with its parent: `graph.world budget` in `tests/graph-view.test.js`, median 23.278 ms, limit 18. The file alone then passed 3 of 3 (3.95 to 6.20 ms).
- **Run 2: # tests 1733, # pass 1731, # fail 0**, 1 skipped, 1 todo, exit 0; but graph.world was 14.940 ms, near the limit. This change does not touch that code. I read it as load from the suite's parallel files [inferred]; it could fail in CI too.
- My command pushed after run 1 without stopping on the failure; I looked into it afterwards.
- `git diff --stat 25a6f59 HEAD`: `tests/finish.test.js`, 56 insertions, 7 deletions.

**Your question on the podium:** yes, the code skips it [read]. The 6 s hold counts from the second Continue, even while the podium waits undrawn for the field. If it runs out first, the flow moves to results, and they show when the field is home. I did not intend or design this: the timer is BASE behaviour I left alone. The wait is at most 60 frames, so it needs frames over 0.1 s (under 10 a second) and a field about 100 s or more from home. Starting the hold when the podium appears would be a separate change.

**Wording for the pull request**

(a) "Pressing Continue twice could freeze `main` in the same way, but only if bringing the field home took more than six seconds of frame time: the podium's six-second hold then ran out before the field was home. That needs a very slow device (under about 10 frames a second) and a field a long way from the finish. With this fix the player goes straight to the results when the field is home, without seeing the podium."

(b) "In browser runs on Rising Wolf with three rivals, the results appeared 12 to 18 drawn frames after an early skip. The wait depends on how far out the field is, and cannot exceed 60 frames."
(Mine were 12 to 15; 18 is the reviewer's touch run.)

(c) "With `relate=1`, rival minds think in real time, so rivals' finish times and places can differ between two runs of the same seed even when nobody skips, on `main` as well; how fast the field is run home can also change them, and this fix does not alter that."
(This rests on the reviewer's N1. I saw only logged intents differ, never results, and per N2 my `?e2e` runs could not have shown it.)

**Not verified:** no new browser runs this round, since no shipped code changed. Build, offline and size not rerun, for the same reason.
