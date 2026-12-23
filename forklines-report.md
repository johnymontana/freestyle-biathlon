# Work 1c: the fork trap in the baked lines

## 1. Outcome

- **The fault is fixed in the lattice cost and pushed.** Lines, packs and golden heats are refreshed. Policy code is untouched.
- **Repeat falls in forks go to zero on all 14 courses, under both rule sets.** All falls drop from 6.23 to 4.37 a heat (rules 3, −1.86 [−2.06, −1.66]) and from 6.34 to 4.52 (rules 2, −1.82 [−2.02, −1.61]).
- **No full `pnpm test` run was completely green.** The last two each missed one timing limit, a different one each time (section 3).
- **Hidden Lake needs watching on held-out seeds.** Its falls rose 6.4% under rules 3 and 5.2% under rules 2, both above the 5% mark.

All heats: control alone (v3 on rules 3, v2 on rules 2), eight riders, Normal, unpaced, seeds 1–100. Before is `c73508c`; after is the source of `07cc182`. **[run]**

| Rules 3, per heat | Falls before → after | Difference [95%] | Repeat falls in forks |
|---|---|---|---|
| Logan Pass | 4.20 → 4.19 | −0.01 [−0.35, 0.33] | 0.09 → 0 |
| Hidden Lake | 4.52 → 4.81 | **+0.29 [0.04, 0.54]** | 0 → 0 |
| Reynolds Creek | 12.97 → 3.35 | −9.62 [−11.18, −8.06] | 7.86 → 0 |
| Many Glacier | 5.27 → 5.09 | −0.18 [−0.56, 0.20] | 0.06 → 0 |
| Two Medicine | 7.19 → 4.51 | −2.68 [−3.37, −1.99] | 2.09 → 0 |
| Bowman Lake | 7.95 → 2.97 | −4.98 [−6.06, −3.90] | 4.13 → 0 |
| Lake McDonald | 4.58 → 2.80 | −1.78 [−2.49, −1.07] | 1.33 → 0 |
| Piegan Shoulder | 4.65 → 2.83 | −1.82 [−2.63, −1.01] | 1.50 → 0 |
| Numa Woods | 2.53 → 2.55 | +0.02 [−0.10, 0.14] | 0 → 0 |
| Josephine Bowl | 4.12 → 4.06 | −0.06 [−0.45, 0.33] | 0 → 0 |
| Garden Wall | 3.44 → 3.37 | −0.07 [−0.34, 0.20] | 0 → 0 |
| Mount Brown | 9.10 → 3.52 | −5.58 [−6.78, −4.38] | 4.21 → 0 |
| Rising Wolf | 12.01 → 12.31 | +0.30 [−0.35, 0.95] | 0.05 → 0 |
| Iceberg Lake | 4.74 → 4.86 | +0.12 [−0.19, 0.43] | 0 → 0 |

Rules 2 has the same shape: Reynolds −8.08, Bowman −5.66, Mount Brown −4.77, Two Medicine −3.21, Hidden Lake +0.25 [−0.05, 0.55].

## 2. What changed

Branch `claude/relate-fork-lines`, seven commits on `main`; `git diff --stat origin/main -- src/rivals` is empty.

| Commit | What |
|---|---|
| `ff0cac2` | `src/relate/lattice.js`: `edgePrice` and `laneSpread`. New tests in `tests/lattice.test.js` and `tests/lines.test.js` |
| `07cc182` | 14 line files re-baked |
| `b35e427` | 14 packs and the manifest rebuilt |
| `9a134b8` | Golden heats: 15 for v2, 3 for v3 |
| `8c0a472` | ADR 0060 and its index row |
| `f770275` | New seeds in three tests (`calls`, `replay`, `mind-loop`) |
| `dc6cb65` | One import line moved, to avoid a conflict with #432 |

**The change.** Inside a shortcut, an edge's time is multiplied by 1 + the balance drained at that offset, averaged over lanes up to ±1.6 m, times the 4.5 s a fall costs. It uses the existing `branch` numbers and adds no tuned weight.

**Meaning of the profiles.** `fast` is still time, now the time of the riders who follow the line. `safe` and `show` inherit it.

**Why not a risk margin alone. [run]** It moves `safe` and `show` to the middle, but leaves `fast` at the edge for most of the shortcut on nine courses.

**Lines outside forks are not all identical. [run]**
- No edge price outside a shortcut changed, and none onto a shortcut's middle.
- On eight courses a line moves in the stretch joining a shortcut, by at most 17 stations: Logan Pass, Many Glacier, Two Medicine, Bowman Lake, Piegan Shoulder, Numa Woods, Josephine Bowl, Rising Wolf.

## 3. What I ran

**What went stale**
- **Moved:** `latticeHash` on all 14 courses, lines, packs, and the v2 and v3 golden heats.
- **Did not move:** baseline and player golden heats, golden trace, zones, jumps, hot cells, rules 1 par, course lint.
- **Rules 2 expert par** moved by up to 0.04 s on Reynolds Creek, Two Medicine and Bowman Lake. `main`'s saved values were already stale: the unchanged tree bakes the same new ones.

**Packs.** I built the `relate` CLI 1.6.0 from its `v1.6.0` tag. From the unchanged tree it reproduced the raw bytes of the two packs I tried (Hidden Lake, Iceberg Lake). In Chromium, `?relate=1&run=13` reported "pack in 9265 ms" (software rendering) with no warnings.

**Checks**

| Command | Result |
|---|---|
| `pnpm format:check` | pass |
| `pnpm build`, `pnpm offline` | exit 0 |
| `pnpm size` (at `f770275`) | all four within budget; all JS at 97.3% |
| `pnpm test` at `8c0a472` | 1720 pass, 3 fail: the one-seed tests below |
| `pnpm test` at `f770275` | 1722 pass, 1 fail: `mind.restoreCauses` 16.7 ms against 12 |
| `pnpm test` at `dc6cb65` | 1722 pass, 1 fail: `capture.loadIntents` 60.95 ms against 60 |

**The timing misses, run alone**
- `restoreCauses` passed 4 of 4 on both trees.
- The capture test passed 3 of 4 on my branch (one miss, `capture.intentLog` 31.8 ms against 30) and 4 of 4 on `main`. I think it is noise near the limit, but have not proved it.

**The three one-seed tests.** They passed on `main` and failed on my branch, because each needs an event in one seeded Rising Wolf heat. I changed only the seed, to the first from 1 that sets the event up; every assertion is as it was. How often the event arises, before and after:
- a place call: 7 and 7 of 30 seeds
- the rider avoids the ice: 14 and 12 of 20
- the field still out nine seconds after the player: 6 and 4 of 20

## 4. Findings

**Where the fault was.** The strip is 2.2 m either side in all 15 shortcuts. The furthest offset a baked line held, before:

| Shortcut | fast | safe | show |
|---|---|---|---|
| Logan, Reynolds, Many Glacier, Two Medicine, Bowman, McDonald | 2 | 2 | 2 |
| Hidden Lake (both) | 2 | 2 | 2, mostly 0 |
| Piegan Shoulder | 2 | 2 | 0 |
| Numa Woods, Garden Wall | 2, mostly 0 | 2 | 2, mostly 0 |
| Mount Brown | **4** | 2 | 2, mostly 0 |
| Josephine, Rising Wolf, Iceberg | 0 | 2 | 2, mostly 0 |

All are now 0. A lane adds up to 1.6 m, and wobble has a spread of (1 − skill) × 1.2 m **[read]**. So a rider on a 2 m line could aim at 3.6 m before wobble. Air and safe forks have no narrow strip, and their prices are unchanged.

**Other measures, mean of 14 courses [run]**

| | Rules 3 | Rules 2 |
|---|---|---|
| Overtakes per km | 27.26 → 27.08, −0.17 [−0.37, 0.02] | 26.31 → 26.01, −0.30 [−0.51, −0.09] |
| Mean finish, s | −0.31 [−0.36, −0.26] | −0.35 [−0.42, −0.27] |
| Winning finish, s | −0.11 [−0.18, −0.03] | −0.20 [−0.30, −0.09] |
| Riders who fell in a fork | 0.51 → 0.12 | 0.51 → 0.13 |
| Riders taking a shortcut | 5.41 → 5.45 | 5.31 → 5.33 |
| Riders taking an air fork | 4.94 → 4.93 | 4.90 → 4.95 |
| Riders taking a safe fork | 1.80 → 1.77 | 2.13 → 2.13 |

- The largest overtakes drop on one course is Many Glacier under rules 2: −4.7% (−1.14 [−1.97, −0.30]).
- Shortcut use rose on Rising Wolf (+0.31) and Josephine Bowl (+0.12). It is unchanged elsewhere, apart from noise on Hidden Lake.

**Why Many Glacier has few such falls (rules 3) [run].** Few riders enter, and the run to the kicker is shorter.

| | Many Glacier | Two Medicine |
|---|---|---|
| Riders entering, 100 heats | 158 | 755 |
| Entry to kicker | 146 m | 170 m |
| Balance drained before the kicker, riders 2.2–2.8 m out | 0.67 | 0.91 |
| Fell, of riders over 2.2 m out | 2 of 19 | 60 of 142 |

**Is any fork left?** No. Riders with three or more falls in one fork went from 379 to 0 under both rules 3 and rules 2.

**Hidden Lake's rise.** Nobody falls in its forks before or after; the extra falls are knockdowns spread over the piste. With the Easy and Hard fields, on both rule sets and the same seeds, the change averages −0.04 [−0.18, 0.09]. So it is probably chance.

**Race-quality bands [run]**
- `--range`: the same 103 passes before and after.
- `--gate` (rules 2, four riders): Logan Pass lead changes and within30 now pass.
- **One band is lost:** Lake McDonald falls per rider goes from 0.34 to 0.19, under its 0.3 floor. It only warns today.

**The mind [run].** Its map steps are identical for all 168 rider-course pairs, as is its shortcut price. Minded riders follow the new lines, but I raced no mind-against-control comparison.

## 5. Not verified

- Held-out seeds, paced heats, the Circuit's start formats, and falls or overtakes with minds.
- `pnpm perf`, `pnpm test:e2e`, `test:frames`, `test:career`.
- How it looks on screen, beyond the pack opening.
- Anything on top of #432. The branches merge without conflict at `53fa118`, but I ran no tests on the merge.

## 6. For the orchestrator

- **Hidden Lake** could miss the 5% falls mark by luck if this is judged against the old control. Decision 14 may be needed.
- **For the maintainer:** Lake McDonald's falls band now fails from below. The trap was supplying those falls, and the band must hold before gate #30.
- **After #432 merges:** re-run `tests/mind-loop.test.js`, where both branches edit the same test. Older mind figures on the trap courses no longer compare.
- **ADR number:** draft #409 also uses 0060, so one must be renumbered.
- **`laneSpread`** repeats the frozen policy's private `LANE_SPREAD`; a test fails if they differ.
- **Baking is slow:** six courses took nearly ten minutes on a loaded machine, though `docs/assets.md` says a few seconds. I baked the other eight in parallel through the same exported functions.
