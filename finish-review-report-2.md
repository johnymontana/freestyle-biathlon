<!-- The independent reviewer's re-check of the finish-freeze fix after the tests-only round. Received 2026-12-24 01:35 UTC. -->

**PASS** at aa25185: no blockers, no should-fix, two notes. Everything was run by me unless marked [read].

**1. S1: closed.** Both tests go through the real `finale()`, by the paths the game uses [read]. `pressBar()` calls the button's own `onclick`, and passes the click on to the bar unless `stopPropagation` was called. Pad B calls `flow.pad()` with a test for `ShiftLeft`, which main.js:3118-3121 does during the run-out; boost on a controller maps to `ShiftLeft`.

| My planted fault | Fails |
|---|---|
| Bar Skip: nothing / only continues / click falls through to the bar | "the Skip button on the run-out", circuit |
| Pad B: nothing / only continues | "B on a controller", circuit |
| Bar stays at the results | all 6 early-exit tests |
| Bar stays after dispose | "a finale closed while a skip waits" |

No survivors.

**2. N3: closed.** With the callback doubled in the run-out branch, only "a field that gets home during the run-out" fails. The original freeze now fails 8 tests.

**3. Nothing weakened.** The seven removed lines are the old stand-in node and the `hud` argument; no assertion was removed or edited. I replanted my 9 earlier faults: each is still caught by every test that caught it before, plus new ones. "One rider left out" in the shared `finisher()` survived before and is now caught by the N3 test.

**4.** `finish.test.js` alone: 4.17, 3.85, 3.79 s, 18 pass each time. It was about 3.0 s at 25a6f59 and 1.2 s at BASE. `format:check` is clean.

**5.** No failure in my one `pnpm test` at 25a6f59: `graph.world` medians were 4.398 ms and 1.050 ms (it is measured twice).

**6. The three sentences**
- **(a) True.** Seven rivals, player home about 10 s in, Continue pressed twice:

| Frames a second | BASE | HEAD |
|---|---|---|
| 7, 8, 9 | frozen | results, no podium |
| 9.9 | results, no podium | results, no podium |
| 10.1, 12, 60 | results after the podium | results after the podium |

  "The player goes straight to the results" is right for that slow case only. Suggested last sentence: "In that case the player now goes to the results once the field is home, without seeing the podium; at normal frame rates the podium still shows."
- **(b) True.** My runs on that course took 14 to 18 frames over three browsers. The longest wait I could build was exactly 60. It applies to skips to the results; Continue twice also shows the podium, so its results come later.
- **(c) True in substance, but "in real time" is loose.** Suggested: "With `relate=1`, rival minds think at most once per drawn frame and depend on how quickly the engine answers, so rivals' finish times and places can differ between two runs of the same seed even when nobody skips, on `main` as well. How fast the field is run home can also change their times; this fix does not alter that." Places differed between unskipped runs. From the run-home speed alone I saw only times change (2 of 15 heats).

**Notes**
- **N5.** Between about 9 and 10 frames a second, BASE already skipped the podium without freezing. So the missing podium is older behaviour, not something this fix added.
- **N6.** The builder pushed after a failing `pnpm test` and looked into it afterwards. The rerun passed, and the diff touches only `tests/finish.test.js`.

**Not verified:** full `pnpm test` at aa25185, and new browser runs (no shipped code changed). I pushed and posted nothing; the scratch worktree is removed.
