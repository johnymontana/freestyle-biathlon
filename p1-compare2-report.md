# Report: p1-compare2, the comparison tool

[run] = run by me, [read] = read in code, [inferred] = reasoned.

## 1. Outcome

- **All six findings are settled and pushed.** Head `8166aff4e70ff4c25a30b9c8b06167b81adb2c04` on `claude/relate-p1-compare2`; BASE and START are `5a1ea0dd`.
- **At my base, S1, S2 and S3 no longer reproduced as written** (47cd8d6, 6e05317 and c21a565 had fixed them). The brief asked for more on each, and that is done. N2, N3 and N5 reproduced and are fixed.
- **I found one new fault, worse than S3, and fixed it.** If the engine trapped in a heat of `trunks` or of a `--split`, the riders raced on without minds and the job exited 0 with a full cell.
- No measured result changed: `src/`, `tests/fixtures` and `src/assets` are untouched, and every row the new test re-races equals an independent race of the same heat [run].
- `pnpm test`: 2119 tests, 2117 pass, 0 fail, 1 skipped, 1 todo (relatedb/relate#2165), 1775 s [run].

## 2. What changed

| File | Change |
|---|---|
| `scripts/relate/comparison-plan.mjs` | S1, N5 |
| `scripts/relate/compare.mjs` | S3, the engine trap, two header comments |
| `scripts/relate/experiment-plan.mjs` | N2, N3 |
| `tests/compare-heats.test.js` (new) | S2 |
| `tests/compare-failure.test.js` (new) | S3 |
| `tests/comparison-plan.test.js`, `tests/experiment-plan.test.js` | S1, N5, N2, N3 |

Commits: S1 6f1c93a, 13c7e6b. N5 5857e66. N2 8d8948a. N3 8fd4265, 4f68029. S3 0569dac. S2 54d968d, 1b008de. S2 and S3 8166aff. 544c579 repairs a slip of mine: 6f1c93a and 5857e66 hold a misplaced copy of one test and fail `format:check`.

## 3. Findings

| Id | At my base | Done |
|---|---|---|
| S1 | refused, through one pair in a list | list replaced by a general rule |
| S2 | all four faults caught by `compare-arms.test.js` | stronger test, 30 more faults |
| S3 | the read has no limit; the error named no heat | heat named; trap stops the job |
| N2 | reproduced | fixed |
| N3 | reproduced | fixed |
| N5 | reproduced: `luck`, `history`, `teach` missing | fixed |

**S1.** Each arm's resolved switches are compared with the mind column's and with every other arm's, for `--ablate` and `--split` and all three minds. `repeat` is exempt.
- On 94,392 one-arm and two-arm commands, old and new code accept exactly the same ones [run]. So no further pair with equal switches existed to find. The second pair tested is `entry,entry-off`, which the old code also refused, with another message.
- **`placebo` on the built mind looks like such a pair and is not.** It gave the mind's finish times in 80 of 84 heats (tuning seeds 1 to 20, 8 courses). It differed on Mount Brown seed 14 and Garden Wall seeds 16 and 19 under rules 3, and on Josephine Bowl seed 14 under rules 2 [run]. I did not refuse it. It is no measure of noise for the built mind, and the header of `compare.mjs` now says so.

**S2.** `compare-heats.test.js` runs the command line and races each arm again with its switches written out. It compares finishes, winner, falls, turns, learned trees and decisions.
- It includes Rising Wolf, rules 2, seed 1, `--ablate trunks`. The verifier's figures repeat: mind 10 falls and 89.896 s, `trunks` 11 and 89.992 s [run].
- The header names the mind column's switches. Arms appear there only as section titles ("trunks on and off"); their states are in the JSON field `switches`.

**S3.** Message now: `the heat of logan-pass, seed 2, rules 2, 30 fps, arm knows-marks failed: ...`. The job exits 1 with no report and no baseline.
- It also stops when a world does not open or a row lacks a heat.
- The trap, shown at the base with an injected fault: the `trunks` arm had 66 turns instead of about 680, and the job exited 0 [run].
- All 7 failure cases written at that point fail on the old code and pass now [run]. The eighth (a world that does not open) was added later and only run on the new code.
- Iceberg Lake and Mount Brown, seeds 1 to 20, rules 2 and 3, unpaced and 30, columns `mind` and `knows-marks`, at 0569dac plus one log line: every heat finished, 0 turn errors [run].

| Course | Graphs read | Most trees | Most strikes |
|---|---|---|---|
| Iceberg Lake | 1280 | 3 | 3 |
| Mount Brown | 1280 | 2 | 2 |

**N2.** Any flag with `format` in its name is refused.

**N3.** The gate runs `comparisonArms` and `splitArms` on every cell of `compare.mjs` and quotes their message.
- The deciding job installs no packages, and the arm check reaches `three` through `src/outcrops.js`. A plain import would have broken every experiment. An empty module now stands in for a package that is not installed; a test runs the gate from a copy without `node_modules`.

**N5.** Each entry is filled from `MIND`, the default that `openMinds` uses.

## 4. Mutation table

All 34 wiring faults are caught by `compare-heats` [run]. B1 to B4 are the brief's.

| Faults | Caught by the test of |
|---|---|
| B1 arm races as mind; B2 graphs never read; B3 `decided` null; 1 mind races the first arm; 2 arm switches dropped; 3 pairs swapped; 4 off side summed from the mind; 7 no world; 17 one graph read; 18 off arm's graphs read; 25 runner drops `knows`; 29 one rider fewer; 30 no baked lines | mind and `trunks` |
| 5 always unpaced; 8 always rules 2; 9 nobody off; 10 no swap; 11 split around the default; 12 halves mislabelled; 16 rows unsorted; 19 arms on the first seed; 23 arm forgets flags; 26 runner drops `teach`; 28 runner drops `perRider` | paced and split |
| 13 trunk source; 14 entry source; 27 runner drops `hazards` | candidate |
| B4 header always "on"; 6 senses always on; 15 saved control as mind; 20 difficulty ignored; 21, 22 header shows defaults; 24 `--map` ignored | settings |

- 16 and 28 survived my first version, so I strengthened the test. I also strengthened it for 26 and 27 before their first run.
- 15, 16, 19 and 30 are caught because the command then fails, not by a comparison of values.
- Of 19 faults in the arm rule and the gate, 18 are caught (one after I added a case). The survivor skips the comparison for the present mind, where no two arms are equal today.

## 5. Tests

**Times of new files, alone:** `compare-heats` **92 s**, `compare-failure` **18 s**. Both need an entry in `scripts/test-shards.mjs`. `experiment-plan` takes 6.0 s.

**Others alone, all pass:** `comparison-plan` 0.8 s, `compare-control` 6.4 s, `compare-arms` 20.5 s, `split-field` 80 s, `minds-equal` 98 s. `format:check`, `build` and `offline` pass. `git diff --stat 5a1ea0dd HEAD -- src` prints nothing.

**Changed assertions and fixtures** (nothing loosened):
- `comparison-plan`, report test: `{ ...BUILT, learning: false }` became `{ ...BUILT, learning: false, history: true, luck: 0 }`, for the mind and for `trunks`. The present mind also expects `teach: 'strikes', history: true, luck: 0`.
- `experiment-plan`, shared fixture: `ablate: ['map', 'repeat']` became `['trunks', 'repeat']`. The old one is a plan the gate must now refuse. Its assertions are the same.

## 6. Not verified

- Node 24, coverage times, `pnpm size`, `pnpm perf`, e2e and CI. Nothing shipped changed.
- `frozen-policies.mjs`: not run, because no file under `src/` changed.
- A real WebAssembly trap; mine was injected.
- Largest graphs on courses other than the two named.
- My branch merged with the join branch, which has moved to `a85a87d`.

## 7. For the orchestrator

- **`CONTRIBUTING.md` needs one line** (outside my files). The arm table says `placebo` is "the same mind with other random draws" for either mind. Add: "On the built mind it changes few heats, so it does not measure noise."
- **New finding, not fixed:** `--learning on` always fails ("needs a mind field with cross-heat learning support"), because no mind has `rememberLearning` [run]. The gate still starts such a plan, and every cell would fail.
- `learning-mark.mjs` can rely on `switches.mind.knows` and `switches.arms.trunks.knows`; the fields only gained keys.
- **A second verifier should look first at** the stand-in for missing packages in `experiment-plan.mjs`, then at `inEffect` in `comparison-plan.mjs`, which decides when two arms count as equal.
