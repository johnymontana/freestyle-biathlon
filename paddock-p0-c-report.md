# Report: paddock news, items 5 and 6 (third worker)

Every figure is **[run]** by me on tuning seeds 1 to 100 unless marked otherwise.

## 1. Outcome
- **Items 5 and 6 are fully raced and pushed.** Item 6 has `news-sight` and `news-all` only, because no message naming the best rule arrived.
- **Logan Pass and Lake McDonald: news does nothing.** No tree on the piste was struck in any of the 800 `news-sight` heats.
- **Numa Woods: news does nothing useful.** 2 or 3 seeds in 100 have a strike, and only seed 89 changes. No rider there was going to hit the struck tree again.
- **Mount Brown and Iceberg Lake at 30, rule sets pooled: telling everyone saves falls, but far fewer than 1.0 a heat.** Mount Brown -0.35 [-0.46, -0.25], Iceberg Lake -0.25 [-0.34, -0.16]. Both halves of the seeds agree in sign.
- **On Iceberg Lake, going round one struck tree sends riders into the tree beside it.** Repeat tree falls drop by 0.72 a heat, but all tree falls by only 0.23.
- **No rule is over a hard mark in any cell I raced.**
- **`scripts/relate/news-report.mjs` crashes on real cells** at 965442d (section 5). The racing is not affected.

## 2. What changed
Raced commit: `965442dab810ec2d01b4c71cd80c6e2f4695bde1`. Branch: `claude/relate-paddock-exp-c`, head `8a07a18`, 16 commits, one a cell. Nothing under `src/` or `tests/` and no script changed. Only `scripts/relate/exp-rows/paddock/` was added (44 files, 2.3 MB):
- `<course>-r<rules>-<fps>.jsonl`: the compact rows, one a heat and column. The control column is named `v2` in both rule sets. News columns also carry `fallsNoShortcutRepeats` and one field you did not ask for, `strikes` (strikes on the piste), because the filling cannot be recomputed without it.
- `<course>-r<rules>-<fps>.report.json`: the tool's own report. Item 5 cells also have `.rules.report.json`, from the second command.
- Only raced heats are in the rows. Filled heats are not.

## 3. Checks before and during racing
- `node --test tests/stand-in-news.test.js`: 11 pass, 0 fail, 20 s.
- `news-sight` against `mind`, Rising Wolf, seeds 1 to 10, at 30: rules 2 10 of 10 and rules 3 10 of 10 equal in falls and every finish time. Positions differ by up to about 2 mm, probably because the graph rounds a tree's place (inferred).
- The same check over all my cells: 1,599 of 1,600 heats have equal falls and mean finish. The exception is Iceberg Lake, rules 2, at 30, seed 85: 7 falls in both, mean finish 87.627 against 87.629 s.
- Heats without a strike, raced under other rules: all 1,875 were identical to `news-sight` (1,800 in item 5, 75 in item 6).
- Heats raced twice by the two item 5 commands: all identical.
- Every heat had a mass start, 8 riders, normal difficulty, learning off. A minded heat took about 1 to 1.8 s of wall time with four workers.

## 4. Measurements

### Item 5: strikes and filling
Each cell raced `v2`, `mind` and `news-sight` on 100 seeds, then all 16 news arms on the struck seeds plus ten others, evenly spaced. The rest take the heat of `news-sight`, which is exact if a heat without a strike is the same under every rule, as all 1,800 checks showed.

| Cell | Struck seeds | Filled, each rule |
| --- | --- | --- |
| Logan Pass, all four cells | 0 | 90 |
| Lake McDonald, all four cells | 0 | 90 |
| Numa Woods, rules 2, 30 | 3 (9, 89, 91) | 87 |
| Numa Woods, rules 3, 30 | 2 (9, 89) | 88 |
| Numa Woods, rules 2, unpaced | 3 (9, 75, 89) | 87 |
| Numa Woods, rules 3, unpaced | 3 (9, 75, 89) | 87 |

### Item 5: every rule against `news-sight`
**Logan Pass and Lake McDonald:** every measure, rule, cell and half is exactly 0 [0, 0].

**Numa Woods:** two groups of rules, identical within a group.
- **Group A:** `news-crew`, `news-friends`, `-pass`, `-chain`. Exactly 0 on every measure in all four cells and both halves.
- **Group B:** the other 11 (`now`, `all`, `near80`, `near80-pass`, `near200`, `soon`, `open`, `open-pass`, `mixed`, `mixed-pass`, `mixed-chain`). Only seed 89 differs. The figures are the same at 30 and unpaced:

| Group B minus sight | Rules pooled | Rules 2 | Rules 3 |
| --- | --- | --- | --- |
| Falls | -0.005 [-0.015, 0.005] | 0 | -0.01 [-0.03, 0.01] |
| Falls without shortcut repeats | the same | 0 | the same |
| Tree falls, repeat tree falls | 0 | 0 | 0 |
| Overtakes per km | -0.025 [-0.075, 0.025] | -0.010 [-0.030, 0.010] | -0.040 [-0.119, 0.039] |
| Mean finish, s | +0.003 [-0.003, 0.010] | +0.012 [-0.012, 0.036] | -0.005 [-0.016, 0.005] |
| Winning finish, s | +0.002 [-0.002, 0.005] | +0.003 [-0.003, 0.010] | 0 |

Seeds 1 to 50: exactly 0 on everything. Seeds 51 to 100, which hold seed 89, pooled: falls -0.01 [-0.03, 0.01], overtakes -0.050 [-0.150, 0.050], mean finish +0.007 [-0.007, 0.020], winning finish +0.003 [-0.004, 0.011].

In seed 89 four riders pass the struck tree at 528 m after the strike. None hits it under `news-sight`. Under `news-all` two of them steer round it, though they would have missed it. So the difference is chance, not a benefit.

### Item 5: hard marks against the control
Falls at most 1.05, overtakes at least 0.95. On Logan Pass and Lake McDonald all 16 news arms and `mind` share the ratio.

| Cell | Arms | Falls | Overtakes per km |
| --- | --- | --- | --- |
| Logan, r2, 30 | all | 0.995 [0.981, 1.010] | 0.998 [0.996, 1.000] |
| Logan, r3, 30 | all | 1.000 [0.988, 1.012] | 0.998 [0.995, 1.002] |
| Logan, r2, unpaced | all | 1.000 [0.985, 1.015] | 0.999 [0.997, 1.002] |
| Logan, r3, unpaced | all | 0.998 [0.989, 1.006] | 1.000 [0.997, 1.002] |
| McDonald, r2, 30 | all | 0.998 [0.964, 1.031] | 1.001 [0.988, 1.013] |
| McDonald, r3, 30 | all | 1.017 [0.986, 1.049] | 0.993 [0.984, 1.002] |
| McDonald, r2, unpaced | all | 1.004 [0.972, 1.036] | 1.004 [0.991, 1.017] |
| McDonald, r3, unpaced | all | 1.009 [0.971, 1.047] | 1.004 [0.990, 1.017] |
| Numa, r2, 30 | sight, group A | 1.007 [0.965, 1.050] | 0.995 [0.981, 1.009] |
| | group B | 1.007 [0.965, 1.050] | 0.995 [0.981, 1.008] |
| Numa, r3, 30 | sight, group A | 0.984 [0.943, 1.026] | 1.007 [0.997, 1.017] |
| | group B | 0.980 [0.938, 1.022] | 1.006 [0.995, 1.016] |
| Numa, r2, unpaced | sight, group A | 1.036 [0.977, 1.096] | 1.002 [0.987, 1.016] |
| | group B | 1.036 [0.977, 1.096] | 1.001 [0.987, 1.016] |
| Numa, r3, unpaced | sight, group A | 1.020 [0.977, 1.062] | 0.998 [0.987, 1.010] |
| | group B | 1.016 [0.973, 1.059] | 0.997 [0.985, 1.009] |

**No cell is over a line.** The nearest is Numa Woods, rules 2, unpaced, at 1.036. Its interval reaches past 1.05, but `news-sight` has the same ratio, so news neither causes nor cures it.

### Item 6: `news-all` minus `news-sight`, at 30 (no mark judged)
All 100 seeds raced, nothing filled. Struck seeds: Mount Brown 67 (rules 2) and 78 (rules 3); Iceberg Lake 88 and 92.

**Mount Brown**

| Measure | Pooled | Pooled, seeds 1-50 | Pooled, seeds 51-100 | Rules 2 | Rules 3 |
| --- | --- | --- | --- | --- | --- |
| Falls | -0.35 [-0.46, -0.25] | -0.38 [-0.55, -0.21] | -0.33 [-0.46, -0.20] | -0.32 [-0.46, -0.18] | -0.39 [-0.53, -0.25] |
| Without shortcut repeats | -0.33 [-0.43, -0.22] | -0.36 [-0.53, -0.19] | -0.29 [-0.41, -0.17] | -0.26 [-0.38, -0.14] | -0.39 [-0.53, -0.25] |
| Tree falls | -0.35 [-0.45, -0.25] | -0.40 [-0.57, -0.23] | -0.30 [-0.41, -0.19] | -0.30 [-0.42, -0.18] | -0.40 [-0.54, -0.26] |
| Repeat tree falls | -0.35 [-0.46, -0.25] | -0.40 [-0.57, -0.23] | -0.31 [-0.42, -0.20] | -0.31 [-0.43, -0.19] | -0.40 [-0.54, -0.26] |
| Overtakes per km | -0.04 [-0.11, 0.02] | -0.08 [-0.18, 0.02] | -0.01 [-0.09, 0.08] | **-0.11 [-0.22, -0.01]** | +0.03 [-0.06, 0.11] |
| Mean finish, s | -0.12 [-0.19, -0.04] | -0.17 [-0.29, -0.05] | -0.06 [-0.15, 0.03] | -0.06 [-0.17, 0.04] | -0.17 [-0.26, -0.08] |
| Winning finish, s | +0.02 [-0.01, 0.04] | +0.03 [-0.02, 0.08] | 0 | +0.01 [-0.01, 0.03] | +0.02 [-0.02, 0.06] |

**Iceberg Lake**

| Measure | Pooled | Pooled, seeds 1-50 | Pooled, seeds 51-100 | Rules 2 | Rules 3 |
| --- | --- | --- | --- | --- | --- |
| Falls | -0.25 [-0.34, -0.16] | -0.20 [-0.33, -0.07] | -0.30 [-0.43, -0.17] | -0.24 [-0.36, -0.12] | -0.26 [-0.39, -0.13] |
| Without shortcut repeats | the same | the same | the same | the same | the same |
| Tree falls | -0.23 [-0.32, -0.15] | -0.20 [-0.31, -0.09] | -0.27 [-0.39, -0.15] | -0.20 [-0.31, -0.09] | -0.27 [-0.40, -0.14] |
| Repeat tree falls | -0.72 [-0.84, -0.60] | -0.58 [-0.74, -0.42] | -0.86 [-1.04, -0.68] | -0.69 [-0.86, -0.52] | -0.75 [-0.92, -0.58] |
| Overtakes per km | -0.01 [-0.09, 0.08] | +0.03 [-0.09, 0.14] | -0.04 [-0.17, 0.10] | +0.03 [-0.09, 0.15] | -0.04 [-0.16, 0.08] |
| Mean finish, s | -0.05 [-0.09, -0.02] | -0.06 [-0.12, -0.00] | -0.05 [-0.10, 0.00] | -0.04 [-0.08, 0.00] | -0.07 [-0.13, -0.01] |
| Winning finish, s | 0 | 0 | 0 | 0 | 0 |

Falls by half for each rule set. Mount Brown r2: -0.38 [-0.59, -0.17] then -0.26 [-0.47, -0.05]; r3: -0.38 [-0.60, -0.16] then -0.40 [-0.57, -0.23]. Iceberg r2: -0.14 [-0.28, 0.00] then -0.34 [-0.53, -0.15]; r3: -0.26 [-0.47, -0.05] then -0.26 [-0.43, -0.09]. The other measures by half and rule set can be recomputed from the rows.

Ratios to the control, for information (falls | overtakes):

| Cell | `news-sight` | `news-all` |
| --- | --- | --- |
| Mount Brown, r2 | 0.969 [0.893, 1.045] / 1.016 [0.998, 1.033] | 0.929 [0.856, 1.002] / 1.011 [0.993, 1.029] |
| Mount Brown, r3 | 0.926 [0.858, 0.994] / 1.000 [0.982, 1.018] | 0.884 [0.815, 0.952] / 1.001 [0.983, 1.019] |
| Iceberg Lake, r2 | 0.970 [0.940, 0.999] / 1.004 [0.995, 1.013] | 0.918 [0.882, 0.954] / 1.005 [0.995, 1.014] |
| Iceberg Lake, r3 | 0.989 [0.964, 1.015] / 1.006 [0.996, 1.016] | 0.935 [0.903, 0.966] / 1.005 [0.995, 1.015] |

### Where the falls go
- **One tree carries each course.** Mount Brown: 82 of 88 repeat tree falls under sight are at 1990 m, and `news-all` leaves 11. Iceberg Lake: 155 of 159 are at 1794 m, and `news-all` leaves 8.
- **Iceberg Lake moves falls instead of removing them.** Falls at about 1794 m go from 335 to 188 over the 200 heats (-147). Falls at its neighbours, 1768 and 1746 m, go from 33 to 133 (+100).
- I followed the riders. 108 falls at those neighbours under `news-all` are by riders that did not fall there under sight. 107 of these had been told of the 1794 m tree by the time they passed it, and 103 had fallen at 1794 m under sight. The hold starts 60 m before a tree, so it is steering as they reach 1768 m. That the hold causes the new fall is **[inferred]**; I traced no single heat.
- So repeat tree falls overstate the gain here about threefold. Read them only beside all tree falls or all falls.

### Passages and costs (description, both rule sets, a heat)

| | Passages at a tree never seen struck | In force 60 m before | Went round | Struck: sight, then `news-all` |
| --- | --- | --- | --- | --- |
| Mount Brown | 1.08 | 1.02 | 0.89 | 41%, 3% |
| Iceberg Lake | 2.92 | 2.85 | 1.07 | 36%, 1% |
| Numa Woods, 30 | 0.06 | 0.04 | 0.02 | 0%, 0% |

`news-all` publishes 1.6 rows a heat and delivers 6.0 on Mount Brown, 59% in vain. On Iceberg Lake it is 2.7 and 10.9, 52% in vain. The most in one turn was 1 row published and 6 read. No turn was off its tick. Pairs reaching four passes, a heat: 0.87 on Mount Brown and 0.67 on Iceberg Lake, about half starting neutral. These cells charge no engine time, so they say nothing about cost on a device.

### Beside the bar
No verdict from me. On my courses the ceiling for a published row, `news-all`, saves 0.35 and 0.25 falls a heat, about a third and a quarter of the bar's 1.0. On the three comparison courses no rule saves anything that can be told from zero. So whatever Rising Wolf shows rests on Rising Wolf, not on these five courses.

## 5. What I would check next
1. **Fix `news-report.mjs` before anyone relies on it.** `report()` passes whole cells to `effectOf`, which calls `.filter` on each as if it were the rows: `TypeError: rows.filter is not a function` (line 40, called from line 197). The unit test does not call `report()`, so it misses this. It fails on any cell with a rule besides `news-sight`. When I looked, `claude/relate-paddock-exp` had no fix. I changed nothing in the repository; a scratch copy reading `(c) => c.rows ?? c` works, and its item 6 tables agree with my own sums from the committed rows.
2. **Does the same shift happen on Rising Wolf?** 1654 and 1669 m stand 15 m apart. Compare all tree falls with repeats there, tree by tree.
3. **A hold that looks at the trees beside its trunk.** On Iceberg Lake that could be worth up to about 0.5 falls a heat more (100 moved falls over 200 heats, inferred). It would help sight too, without any news.
4. Mount Brown, rules 2: overtakes fall by 0.11 per km, with the interval just clear of zero. It is one of many intervals and the ratio to the control stays above 1, so it may be chance.

## 6. Not verified
- The best rule on Mount Brown and Iceberg Lake; no rule using feelings was raced there. Nor were `news-now`, or those two courses unpaced.
- Filled heats were not raced; they rest on the 1,800 identity checks.
- No variant (shuffled, delays, again, half-deaf), so nothing on position.
- `pnpm format:check`, `pnpm test`, `pnpm build` and `pnpm offline` were not run, as only data files were added.
- No held-out seeds, no browser, no device timing.

## 7. For the orchestrator
- Choices I made: cells at 30 before unpaced within item 5; one command for all 100 seeds, with halves split afterwards; the ten check seeds evenly spaced over the unstruck ones.
- To add the best rule to item 6, race it with `news-sight` in the same command on the same seeds. Its `news-sight` heats should equal my rows exactly. About 8 minutes a cell on 4 cores.
