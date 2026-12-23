# Verdict: pass with findings (no blocker; one should-fix, wording only)

HEAD `dc6cb652b412661891164ab67de5bed66efa0b2c`, BASE `c73508c600a61da3c65c4c2014321a9370151267` (merge-base with `origin/main` prints it). Everything below is **[run]** by me unless marked.

- The fork trap is gone. On 200 unused seeds, repeat falls in forks go to 0.00 on all 14 courses under rules 2 and 3.
- **All falls: -1.80 a heat [-1.94, -1.65] under rules 3, -1.75 [-1.88, -1.61] under rules 2.**
- Hidden Lake's rise is chance: -3.8% under rules 3 and +3.2% under rules 2 on fresh seeds.
- Only the lines moved the heats: with BASE's lines, 911 heats compared tick by tick, 0 differ.
- Lines (14/14) and packs (14/14) rebuild byte for byte. `pnpm test` is green: 1723 pass, 0 fail.
- Not in the builder's report: rivals no longer lose time in forks, so a scripted player does worse on trap courses, and overtakes fall 2 to 3% on three of them.

## 1. Requirements

| Requirement | State | How I know |
|---|---|---|
| 1 Fault confirmed, forks listed | built | My station-by-station comparison gives the builder's offsets (Mount Brown fast 4 m, others 2 or 0; all 0 now) |
| 2 Smallest change, profiles keep their meaning | built | `src/relate/lattice.js:28-43,130-137`. 0 edges outside shortcuts changed price; 4,930 inside and 180 entering did |
| 3 What goes stale | built | Diff matches the list. The BASE tree re-bakes the same rules 2 par as HEAD on Reynolds, Two Medicine and Bowman, so BASE's saved values were already stale |
| 4 Re-bake and refresh, separate commits | built | Section 4 |
| 5 Measured, 14 courses, seeds 1-100 | built | Section 5: the figures I compared repeat exactly |
| 6 Many Glacier; forks left | second part confirmed | Riders with 3+ falls in one fork: 0 on every course. I did not re-run the Many Glacier explanation |

| Must not change | Result |
|---|---|
| `git diff --stat BASE...HEAD -- src/rivals src/heat.js src/race.js src/speed.js` | empty |
| Courses, freestyle, snow, lint list, golden trace, baseline and player golden heats | empty diff; tests pass |
| What the mind decides from | map identical for 168/168 rider-course pairs, shortcut price for 14/14 courses |

## 2. Findings

**1. Should fix (wording). The price is described as the cost of a fall, but rivals do not pay it.** ADR 0060 says "times the seconds a fall there costs"; the comment at `lattice.js:31-34` says "a fall and its recovery". The code uses `branch.shortcut.recovery`, 4.5 s. Rivals press reset: all 91 fork falls in 8 heats (Reynolds Creek, v3, rules 3, seeds 1-8, BASE) lasted 0.5 s down, plus lost speed that I did not measure.
- It changes no line. Any recovery from 3 to 9 s gives the same 42 of 42 lines; 1.6 or 2 s gives 41, 1 s gives 40, 0.5 s gives 34.
- So the number is taken from the `branch` table and not fitted. Fix: say it is the full recovery time, an upper bound for rivals who reset.

**2. Note, for the maintainer: a player's results get worse on trap courses.** Scripted players against three v2 rivals, Normal, rules 2, seeds 22101-22300:

| Course, player | Win rate | Mean place |
|---|---|---|
| Reynolds, expert | 0.725 → 0.605 (-0.120 ± 0.060) | +0.21 ± 0.10 |
| Reynolds, average | 0.055 → 0.035 (-0.020 ± 0.034) | +0.16 ± 0.10 |
| Bowman, expert | 0.435 → 0.400 (-0.035 ± 0.032) | +0.09 ± 0.06 |
| Bowman, average | 0.035 → 0.025 (-0.010 ± 0.014) | +0.14 ± 0.06 |
| Two Medicine, average | 0.040 → 0.035 (-0.005 ± 0.010) | +0.08 ± 0.05 |
| Two Medicine, expert | 0.585 → 0.575 (-0.010 ± 0.024) | +0.06 ± 0.05 |
| Lake McDonald, both | no clear change | no clear change |

**3. Note: overtakes per km fall on three trap courses**, all inside the 5% mark: Two Medicine -2.7% (rules 3) and -2.9% (rules 2), Bowman -2.4% and -2.8%, Reynolds -2.6% and -2.8%. Every interval excludes zero. The report gives only the 14-course mean and Many Glacier.

**4. Note: lines outside forks move up to 7.5 m**, on Rising Wolf (safe, show) and Josephine Bowl (show), over up to 17 stations before the shortcut. Elsewhere the most is 2.5 m. The report gives stations, not metres. Eight courses, as claimed.

**5. Note: `past(-hi, -lo)` in `edgePrice` is always 0** while `laneSpread` is under `narrow`. Harmless.

**6. Note:** ADR number 0060 will change. I found no other untrue sentence in the record; "nine courses" for the fast line at the edge is right.

What could have been a blocker and was not: a moved edge outside shortcuts, a heat that differs on old lines, a non-reproducing line or pack, a loosened test, a fitted constant.

## 3. Mutations

**Survived:** dropping the second `past` term (finding 5).

**Caught by `lattice.test.js` or `lines.test.js`:** half price; `laneSpread` 2; the policy's `LANE_SPREAD` 1.7 (the equality test fails either way); edge never added; edge read from the start cell; price on air forks too; `square` dropped; drain halved; BASE's lines at HEAD (the new "leaves room" test fails).

**The three re-seeded tests: all acceptable.** Only the seed and a comment changed; no assertion was touched.

| Test | Event still asserted | Seeds 1-14 that pass, BASE / HEAD | Fault caught |
|---|---|---|---|
| `calls.test.js:109-114`, seed 2 | `places.length > 0` | 1,2,3,14 / 2,5,14 | place never called; wrong place called |
| `replay.test.js:1011-1025`, seed 13 | `heat.clock > moment + 19` | 5,12,13,14 / 13,14 | offset updated after the finish |
| `mind-loop.test.js:85-127`, seed 1 | six stations ridden, some lane differs | 10 of 14 / 7 of 14 | ice belief ignored |

Each new seed is the first that works.

## 4. Lines, packs, golden heats

- `bake.mjs`: 28 min 50 s with other jobs running, `git status` empty afterwards.
- `relate` 1.6.0 built from tag `v1.6.0` (16 min 44 s). All 14 packs and the manifest rebuilt in 65 s, byte-identical.
- Browser, `?relate=1&run=13`: "pack in 8086 ms" (software rendering), no warning from the game, no fallback.
- HEAD with BASE's lines and golden heats: `golden-heats.test.js` 8/8. `frozen-policies.mjs`: 911 heats, 0 differ.
- HEAD as it is: golden heats, golden trace and rival policy 43/43.

## 5. Measurements

**Builder's seeds 1-100.** I re-raced both rule sets. The falls, repeat-fall and trap counts I compared with the report's table agree exactly. My last check ran before Piegan, Reynolds, Rising Wolf and Two Medicine were printed, so those four are not compared.

**Fresh seeds 22101-22300**, control alone (v3 / v2), eight riders, Normal, unpaced, 200 heats a cell, paired by seed, my own t intervals. Falls a heat:

| Course | Rules 3 | Rules 2 |
|---|---|---|
| Logan Pass | 4.25→4.03, -0.23 ± 0.27 | 4.31→3.99, -0.32 ± 0.28 |
| Hidden Lake | 4.53→4.36, -0.17 ± 0.16 | 4.49→4.63, +0.14 ± 0.19 |
| Reynolds Creek | 12.93→3.46, -9.46 ± 1.12 | 12.21→3.72, -8.49 ± 0.98 |
| Many Glacier | 5.00→4.90, -0.10 ± 0.26 | 4.96→5.04, +0.07 ± 0.25 |
| Two Medicine | 7.62→4.54, -3.08 ± 0.56 | 7.88→4.73, -3.15 ± 0.58 |
| Bowman Lake | 8.04→3.01, -5.03 ± 0.82 | 7.86→2.93, -4.93 ± 0.75 |
| Lake McDonald | 4.58→2.75, -1.83 ± 0.50 | 4.72→3.00, -1.72 ± 0.54 |
| Piegan Shoulder | 4.76→3.09, -1.67 ± 0.55 | 4.66→3.10, -1.56 ± 0.56 |
| Numa Woods | 2.69→2.60, -0.10 ± 0.10 | 2.65→2.65, 0.00 ± 0.10 |
| Josephine Bowl | 3.82→3.99, +0.17 ± 0.28 | 4.21→4.15, -0.07 ± 0.30 |
| Garden Wall | 3.19→3.29, +0.10 ± 0.18 | 3.63→3.39, -0.23 ± 0.20 |
| Mount Brown | 6.99→3.01, -3.98 ± 0.68 | 6.86→2.83, -4.03 ± 0.71 |
| Rising Wolf | 11.93→12.01, +0.09 ± 0.46 | 12.69→12.62, -0.07 ± 0.50 |
| Iceberg Lake | 4.78→4.94, +0.16 ± 0.22 | 4.93→4.81, -0.12 ± 0.24 |

| Mean of 14 courses | Rules 3 | Rules 2 |
|---|---|---|
| Repeat falls in forks | 1.48 → 0.00 | 1.42 → 0.00 |
| Riders with 3+ falls in one fork | 0.27 → 0 | 0.26 → 0 |
| Overtakes per km | -0.05 [-0.21, 0.11] | -0.03 [-0.20, 0.14] |
| Mean finish, s | -0.27 [-0.31, -0.23] | -0.27 [-0.32, -0.22] |
| Winning finish, s | -0.10 [-0.16, -0.05] | -0.15 [-0.23, -0.08] |
| Riders taking a shortcut | 5.51 → 5.54 | 5.41 → 5.43 |

**Headline claims:** repeat falls to zero, confirmed. About -1.8 falls, confirmed. Overtakes barely move, confirmed as a mean; see finding 3 for single courses.

**What gets worse on my seeds:**
- No course has more falls with an interval above zero. The highest estimate is Josephine under rules 3, +4.5% ± 7.3%, so a rise past 5% is not excluded there.
- Overtakes: the three courses in finding 3, and Hidden Lake under rules 3 (-2.3%, -0.67 ± 0.50).
- Slower winner: only Hidden Lake under rules 2, +0.30 ± 0.25 s. One such miss in 28 cells is expected by chance.
- Shortcut use falls nowhere clearly; Rising Wolf gains 0.30 ± 0.14 riders.

**Hidden Lake: chance, not a cost of the new line.**
- The builder's tuning figures repeat (+6.4%, +5.2%), but the sign flips under rules 3 on fresh seeds.
- Its line moved only inside its two shortcuts (140-340 m and 1180-1420 m), nowhere on the piste.
- The extra falls under rules 2 are knockdowns (848 → 871) and balance falls (45 → 56), mostly on the piste at 300-400 m (165 → 184), 600-700 m (59 → 74) and 800-900 m (48 → 64). Under rules 3 those stretches go 145 → 141, 79 → 83, 65 → 54.
- 300-400 m begins at the first shortcut's exit (347 m), so I looked there for a cost; the rules 3 figures do not support one.
- One correction: on my seeds BASE did have 5 falls in its first fork (one rider with three or more). HEAD has none.

**Bands.**
- `--range`: 103 pass, 0 fail at both.
- `--gate`: Logan Pass gains leadChanges (3.05 → 2.78) and within30 (0.597 → 0.605). Lake McDonald falls per rider 0.34 → 0.19, under the 0.3 floor. All confirmed.
- The Logan Pass average player is now at 0.40, the top edge of its 0.25-0.4 band.

## 6. Hand-off checks (Node 22.24.0)

- `pnpm test`, nothing else running: 1725 tests, 1723 pass, 0 fail, 1 skipped, 1 todo, 368 s, exit 0.
- `format:check`, `build`, `offline`, `size`: exit 0. All JS is at 97.3% of budget.
- ADR, lattice, planner, lines, packs, relate-pack, relate-world, distribution, portable-math, course-lint, provenance and intent tests: 101/101. This includes "with an engine that never answers, minded riders race exactly as policy v2".
- No approximated native function was added; `src/freestyle.js` imports nothing of the lattice.
- **Timing limits: no sign that the change slows anything.** The capture test passed 4/4 on both trees. `capture.loadIntents` medians were 19-21 ms at BASE and 19-28 ms at HEAD against 60; it loads 500 made-up intents. `mind.restoreCauses` passed 4/4 alone on both. With seven test files at once it went over 12 ms once on each tree (14.0 BASE, 14.2 HEAD), so that flake is older than this change.
- Checkout `git status --short` empty, scratch copies removed, nothing pushed or posted.

## 7. Not verified

- Minds against control on the new lines, paced heats, the Circuit and pursuit starts, held-out seeds.
- Player results under rules 3, which the game races by default.
- Why Many Glacier has few such falls; the Easy and Hard average of -0.04; the risk-margin-only alternative.
- `pnpm perf`, `test:e2e`, `test:frames`, `test:career`, Node 24, a merge with #432.
- Why overtakes fall on the trap courses. Fewer fallen riders to pass is my guess **[inferred]**.

## 8. For the orchestrator

- I read the builder's report after the diff, my own expectations and most mutations, but before my race results were complete.
- Finding 2 is a balance question for the maintainer: the rivals are effectively stronger on Reynolds Creek and Bowman Lake.
- The `relate` CLI sends anonymous usage metrics by default. It was on during my pack rebuild; I turned it off afterwards.
