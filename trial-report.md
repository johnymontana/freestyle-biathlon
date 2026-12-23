# Work 1b, the shortcut trial: report

## 1. Outcome
- **Built and pushed** on `claude/relate-trial`. All 24 pairs of proof A equal the stand-in's heats event for event, each with somebody sent. All 12 raced heats of proof C are reproduced. [run]
- **Many Glacier, which nobody has raced for marks: the default sends one rider in 8 of 10 heats** (seeds 1-10, rules 3, unpaced), and all 8 entered. Piegan Shoulder and Josephine Bowl: nobody in 10 heats each.
- **Two checks are red on this branch until the pull request makes its script and test edits:** one line of `tests/distribution.test.js`, and `mind-memory` while `runMindHeat` still has `trials = false` (it passes with `true`). Details in 3.
- Check 4: **it is the fork trap**, not the band.
- "A fixed rule for each fork gives the same heats. The trial said yes to 240 of 256 riders" (rider-and-fork pairs, proof A). Its no withheld a row in 4 of 24 pairs, always rider-06 at Hidden Lake fork 2. Nothing here shows the graph riding better than a rule.

## 2. What changed
Start `53fa118`. Commits `36aef4e` (code), `b7e0e4f`, `4377894` (tests). Proofs A-F ran on `36aef4e`; `src/` has not changed since. 17 files, +1240/-43.

| File in `src/relate` | What |
| --- | --- |
| `entrance.js` (new) | `doorsOf`, `linesUp` |
| `trial.js` (new) | `tryFork`, `tryForks`; imports only two statement files |
| `map.js` | `doorTrial`, `doorCell`; `mapSteps(…, doors)` |
| `mind.js` | `seedSteps` takes `doors`; `readTurn` returns `ways` |
| `minds.js` | in `openMinds`: `trials = true`, `refuses`, `enters`, `tryDoors`, `state.ways`, `stats.ways`; in `turn`: the door, the wider read, the rule |
| `think.js` | `holdsFor`: fork, saves and t in the cause |
| `engine.js` | `untimed` |
| `race-host.js`, `race-client.js` | the `trial` message |
| `statements/holds.js`, `shortcut.js` | `mind.loadFork`, `mind.meansTo`, column `ways`; `mind.wayIn` |

`race-worker.js` was not needed.

**Existing tests changed**
- `shortcut`: "by default a rider sends no trial…" now runs twice, with `trials: false` and by default. Same assertions, plus `ways.tried` 0 or 1.
- `mind-holds`, "wider read agrees": `{trunks, ...same}` became `{trunks, ways, ...same}`, plus `ways` equals `[]`; names `trials: false`.
- `mind-trees`, "learning of trees changes a heat": names `trials: false`; assertions unchanged.
- `timing/shortcut`: a new test; old limits untouched.

## 3. What I ran
- `pnpm test`: 2033 tests, 2030 pass, **1 fail**, 1 skipped, 1 todo. The failure is `tests/distribution.test.js:94`: it expects `assets/relate/shortcut.js`, the build makes `assets/relate/paddock.js`. Same shared chunk; Rollup names it after its last module.
- `format:check`, `build`, `offline`: pass.
- `size`: pass. All JS 580.0 of 581.6 KiB (99.7%); it was 578.7. Entry JS 129.3, unchanged.
- **Memory test** (with your corrected flag):

| Code | Result |
| --- | --- |
| `53fa118` | 2 of 2 pass |
| mine, runner as it is (`trials = false`) | **3 of 3 fail**, "history off left 31,568 to 32,064 more bytes" (limit 16,384) |
| mine, runner flipped to `trials = true` | 1 of 1 pass, 0 blocks' difference with history off |

  The column `ways` in `mind.turnAhead` alone causes it: without it the run is clean, and whitespace changes make no difference. Pass 3 equals pass 2 to the block, so it is a one-time shift and not a leak. A cache inside Relate is my guess, not checked. I loosened nothing.
- With the runner flipped, 11 mind test files gave 181 of 182; the one failure is the `mind-trees` test above, since fixed and rerun there.
- **22 wrong versions, all caught.** "Judged at the rider's place after the read" got through at first; I added two cases and it now fails.

| Wrong version | Caught by |
| --- | --- |
| commits; way without a trial; ways one by one; limit not put back; side-lane flight; old gate; `meansTo` by name | `trial` |
| margin 0; no "clear"; no "chase"; `from` 10 m late | `trial` and `mind-trial` |
| asked every turn; view after the read; place after the read; missed read counts; wrong side; no second fork; outside entry and trial both on; empty view; piste trees on a fork; a throw ends the opening; trials with veto | `mind-trial` |

## 4. Findings (tuning seeds only)

### Check 4: repeated falls on Numa Woods
All six cases came out as in your table (36 falls). [run]

| Seed, rules, pacing | Rider | Sent | Line | Lane, m | Falls |
| --- | --- | --- | --- | --- | --- |
| 81, 2, unpaced | 05 | yes | safe | -1.22 | 12 |
| 56, 3, 30 | 05 | yes | safe | -1.27 | 11 |
| 47, 2, unpaced | 08 | yes | safe | -0.81 | 4 |
| 22, 2, unpaced and 30 | 05 | yes | safe | -1.19 | 3 and 3 |
| 10, 2, 30 | 12 | no | safe | -1.44 | 3 |

- All falls are lost balance with the steer near 0. `heldSteer` returned nothing after 865 m in any of 14 heats; its last value was at about 826 m, and no band was left in the fork. So I went on building.
- With the `safe` line on the middle (scratch only), 36 falls became 0.
- In 14 traced heats (these six picked for their falls, plus the 8 of proof A), `safe` riders with a lane below -0.8 fell 5 of 10 when sent and 1 of 2 when not. Nobody else fell.
- Being sent makes such entries more frequent: `safe` riders were 22 of 60 entries, against 2 of 22 in the same heats without an entrance.

### Checks 1 to 3
Every draft statement works as written, the second `CALL` in `mind.wayIn` included. Stations equal your table everywhere.

| Course, fork | Yes, cast × seeds 1-3 | Least / median saving, s |
| --- | --- | --- |
| Numa Woods 1 | 36/36 | 0.72 / 1.20 |
| Iceberg Lake 1 | 36/36 | 1.70 / 2.97 |
| Hidden Lake 2 | 35/36 (rider-06, seed 2) | 0.14 / 0.54 |
| Hidden Lake 0 | 150/192 slots | 0.02 / 0.42 |
| Logan Pass 0 | all | 0.13 / 0.50 |
| Rising Wolf 0 | all | 0.92 / 2.06 |
| Many Glacier 0 | all | 0.15 / 0.42 |
| Piegan Shoulder 0 | all | 1.53 / 1.89 |
| Josephine Bowl 0 | all | 1.70 / 2.17 |

Your middle for Numa Woods was about 1.4. Check 3 is confirmed exactly: least 0.27 and 1.40 s; only rider-06 is told no, at your 36 seeds; 11 of the 236 pairs sent there.

### Proofs
**A.** 24 of 24 equal: 240 ways of 256 tried, 240 asked, 48 sent, 0 errors. Rows withheld: rider-06 at Hidden Lake seed 10 rules 3 and seed 18 rules 2, both pacings. In the other 20 pairs the plain stand-in was raced.

**B.** Logan Pass and Rising Wolf: 8 of 8 three-way equal, 8 asked and 0 sent in each.
- Why: the rows begin at 2 and 7 m (`Math.max(0, enter - AHEAD)`, `entrance.js`), so riders are asked 0.2 to 0.9 s after the start. The largest gap ahead was 1.3 m on Logan Pass and 0.27 m on Rising Wolf, under the 2 m of `o.d - at.d > passMargin`. All but the outermost rider also have somebody on the fork's side.
- Many Glacier seed 1: equal to the stand-in, rider-09 sent at 21 m; it differs from no trial (falls 1 against 8, one heat).
- Piegan Shoulder and Josephine Bowl seed 1: equal, nobody sent.

**C.** 12 of 12 equal the saved column in finishes, falls, overtakes, shortcuts, and who was sent where.

**D.** On against off, 12 heats, unpaced. This shows direction only, not size:

| Course | Shortcuts | Mean finish, s, per heat | Falls | Overtakes a km, summed |
| --- | --- | --- | --- | --- |
| Numa Woods | 18 / 9 | -1.21, +0.15, -1.64, -0.34 | 10 / 9 | 100.5 / 92.5 |
| Iceberg Lake | 23 / 19 | -0.68, -0.54, -1.15, -0.22 | 12 / 15 | 96.5 / 109.5 |
| Hidden Lake | 43 / 40 | -0.10, 0.00, -0.20, +0.21 | 16 / 14 | 119.0 / 118.3 |

All 24 riders sent entered; 14 of them also did without the trial.

**E.** Numa Woods pursuit (`par`, seed 1): equal, 8 asked, 2 sent. Iceberg Lake sprint (seed 2): same events, but 8 asked and **nobody sent, so it proves nothing**.

**F.** Numa Woods and Hidden Lake replay equal from a file, with no WebAssembly loaded. Silent minds equal v2 and v3 on Numa Woods, 8 of 8.

**G.** Node, idle, ms, median / p95:

| | |
| --- | --- |
| One trial, each of the six forks | 1.07-1.19 / 1.56-1.92 |
| `mind.tryLine`, `mind.wayIn` | 0.46 / 0.6, 0.63 / 1.2 |
| First call for a rider, all its forks and the write | 3-5 / 5-8.5 |
| Loading a mind, with and without doors | no measurable difference (58-85) |
| `mind.turn`, `mind.turnAhead` with a way | 0.15 / 0.23, 0.34 / 0.5 |

`mind.meansTo` was not timed alone (about 0.8 with its transaction, by difference). New timing limits come from 35 runs on this host: ratio 1.56-1.60, limit 1.9; share up to 0.0194, limit 1/40.

**H.** Numa Woods in Chromium, indicative, one run each, Battery saver:

| | 1x | 4x page and worker |
| --- | --- | --- |
| Riders with a way at the start | 7 of 7 | 7 of 7 |
| Trials on the loading screen, all | about 500 ms (first rider 454, others 5-10) | about 450 ms (first 246, others 20-52) |
| Sent: asked, band from, across at 760 m | 703 m, 707 m, 6.4 m; entered | 692 m, 695 m, 6.4 m; entered |
| Late / missed | not printed | 0 / 0 of 252 turns |
| `turnAhead` timeouts, retries | not printed | 1, 1 |

The 1x run ended red on "no time for an exchange before the start". `53fa118` fails it the same way here (11 gate steps, 2 of 2), so it is this machine.

## 5. Not verified
- Marks: no comparison raced, no held-out seed. Only mass starts were raced for marks; Numa Woods falls stand at 1.047 against 1.05.
- What the trial is worth on Many Glacier, Piegan Shoulder and Josephine Bowl, and in the Circuit's formats.
- Browser: no `trials: false` run beside mine, one rider sent per run, no Rising Wolf run, no 6x.
- Why the first rider's trial takes 250-450 ms. Perhaps the first plan compiling, which the old warm-up paid inside the load.
- The root cause of the memory shift; memory with the trial on beyond one run.
- `pnpm perf`, `test:e2e`, coverage, and `frozen-policies.mjs --compare`.

## 6. For the orchestrator
**Decisions I took**
- The nearest start lane is measured in metres; `nearest()` breaks ties the wrong way on coarse maps.
- A saving of 0 or less counts as no.
- I used the preinstalled Chromium in a scratch clone.

**What the pull request needs, by file**
- `scripts/relate/minds-runner.mjs:74`: `trials = true` (this also turns `mind-memory` green). After line 36: `engine.trial = (handle, asks) => tryForks(engine, handle, structuredClone(asks))`, importing `tryForks`.
- `scripts/relate/comparison-plan.mjs:135`, `steers`: add `trials: false`. Line 82, `what-if: { trials: false }`, now means the built mind without the trial, which is the arm you need. `present` (56) must name `trials: true`.
- `scripts/relate/compare.mjs:150,153`: without an outside entry, take `linedUp` and `linedUpAt` from `field.stats.ways.given`.
- `scripts/test-shards.mjs:12`: `trial.test.js` 13 s and `mind-trial.test.js` 46 s here; coverage seconds not measured.
- `tests/distribution.test.js:94`: `'assets/relate/paddock.js'`. By line 239, add `mind.loadFork`, `mind.meansTo`, `mind.wayIn` to what must stay out of the offline file.
- `tests/browser/frame-budget.spec.js:36`: a Numa Woods run (`RUN = 9`); print `stats.ways`. `tests/circuit/memory-run.js`: races Rising Wolf, where nobody lines up. Add `Fork`, `OPENS`, `MEANS_TO` to the memory census.
- Size budget: 1.6 KiB left.
- `docs/gameplay.md:600`, `CONTRIBUTING.md:79` ("Rider minds") and `:95` (what-if), and the Relate section of `AGENTS.md`: rivals line up for a shortcut their own map says is quicker, with a clear way and a rival ahead.

**For a decision record**
- The trial runs on the loading screen, once a fork, untimed; it replaces one on the approach that could only refuse.
- The door is at the take-off instead of the last station before the fork. Its flight is priced on the centre lane: on Logan Pass that gives 288 of 288 yes, the side lane's price 0 of 288.
- The graph says whether and where, a plain rule on the view says when; this replaces the `piste` intent.

**For the maintainer:** Many Glacier. By decision 8 it ships with the default, and nobody has measured it.
