# Addendum: `news-mixed-chain` on Mount Brown and Iceberg Lake

Everything is **[run]** by me at 30, seeds 1 to 100, rules 2 and 3, 8 riders, normal difficulty, mass start, unless marked otherwise.

## Outcome
- **`news-mixed-chain` saves falls on both courses, but little:** Mount Brown -0.26 [-0.35, -0.17] a heat, Iceberg Lake -0.18 [-0.27, -0.09] against `news-sight`, rule sets pooled. That is 0.73 and 0.72 of `news-all`, against 0.93 on Rising Wolf (the first worker's figure).
- **It is worse than `news-all` on both,** by 0.10 [0.04, 0.15] and 0.07 [0.02, 0.12] falls a heat.
- **The shift on Iceberg Lake is the same size as with `news-all`.** Falls at the neighbouring trees rise by 0.49 a heat (0.50 with `news-all`), while fewer are saved at the struck tree. About 78% of what it saves at 1794 m comes back at the neighbours, against about 68% with `news-all`.
- **Mount Brown has no such shift.** Falls at every tree but the one at 1990 m are unchanged under both rules.
- **Both hard marks hold in all four cells.**

## What I raced and pushed
- Branch `claude/relate-paddock-exp-c`, head `676ecfb`, four new commits. Race code is 965442d, unchanged; `compare.mjs`, `news.mjs`, `stand-in.mjs`, `comparison-plan.mjs` and `src/` are the same at your d18edc4.
- `v2`, `mind`, `news-sight`, `news-all` and `news-mixed-chain` in one command a cell. All 1,600 heats I had raced before came back identical, so each `.jsonl` only gained 100 lines. New files: `<cell>.chain.report.json`.
- Tables come from `news-report.mjs` at d18edc4, run from a scratch copy. It works on these cells and agrees with my own sums. Falls by tree come from a scratch script over the saved events, so **they cannot be recomputed from the committed rows**, which do not hold tree positions.

## Against `news-sight`
**Mount Brown, `news-mixed-chain`**

| Measure | Pooled | Seeds 1-50 | Seeds 51-100 | Rules 2 | Rules 3 |
| --- | --- | --- | --- | --- | --- |
| Falls | -0.26 [-0.35, -0.17] | -0.25 [-0.38, -0.12] | -0.27 [-0.39, -0.15] | -0.23 [-0.35, -0.11] | -0.29 [-0.41, -0.17] |
| Without shortcut repeats | -0.23 [-0.31, -0.15] | -0.23 [-0.36, -0.10] | -0.23 [-0.33, -0.13] | -0.17 [-0.26, -0.08] | -0.29 [-0.41, -0.17] |
| Tree falls | -0.26 [-0.34, -0.17] | -0.27 [-0.41, -0.13] | -0.24 [-0.34, -0.14] | -0.21 [-0.30, -0.12] | -0.30 [-0.42, -0.18] |
| Repeat tree falls | -0.26 [-0.34, -0.18] | -0.27 [-0.41, -0.13] | -0.25 [-0.35, -0.15] | -0.22 [-0.31, -0.13] | -0.30 [-0.42, -0.18] |
| Overtakes per km | -0.04 [-0.11, 0.03] | -0.08 [-0.18, 0.03] | -0.00 [-0.09, 0.08] | -0.08 [-0.19, 0.02] | +0.00 [-0.07, 0.08] |
| Mean finish, s | -0.09 [-0.16, -0.02] | -0.13 [-0.24, -0.02] | -0.05 [-0.13, 0.03] | -0.06 [-0.15, 0.03] | -0.12 [-0.21, -0.04] |
| Winning finish, s | +0.01 [-0.01, 0.02] | +0.01 [-0.01, 0.03] | 0 | +0.01 [-0.01, 0.03] | 0 |

**Iceberg Lake, `news-mixed-chain`**

| Measure | Pooled | Seeds 1-50 | Seeds 51-100 | Rules 2 | Rules 3 |
| --- | --- | --- | --- | --- | --- |
| Falls | -0.18 [-0.27, -0.09] | -0.19 [-0.32, -0.06] | -0.17 [-0.29, -0.05] | -0.19 [-0.31, -0.07] | -0.17 [-0.29, -0.05] |
| Without shortcut repeats | the same | the same | the same | the same | the same |
| Tree falls | -0.14 [-0.21, -0.08] | -0.16 [-0.26, -0.06] | -0.13 [-0.22, -0.04] | -0.12 [-0.21, -0.03] | -0.17 [-0.28, -0.06] |
| Repeat tree falls | -0.56 [-0.67, -0.45] | -0.48 [-0.63, -0.33] | -0.64 [-0.80, -0.48] | -0.52 [-0.65, -0.39] | -0.60 [-0.75, -0.45] |
| Overtakes per km | -0.04 [-0.13, 0.05] | -0.03 [-0.17, 0.11] | -0.05 [-0.17, 0.07] | -0.04 [-0.16, 0.09] | -0.05 [-0.16, 0.07] |
| Mean finish, s | -0.02 [-0.06, 0.01] | -0.05 [-0.10, 0.00] | -0.00 [-0.04, 0.04] | -0.02 [-0.05, 0.02] | -0.03 [-0.09, 0.03] |
| Winning finish, s | -0.01 [-0.02, 0.01] | -0.01 [-0.03, 0.01] | 0 | -0.01 [-0.03, 0.01] | 0 |

The `news-all` figures are those of my first report, unchanged.

**`news-mixed-chain` minus `news-all`, pooled**

| Measure | Mount Brown | Iceberg Lake |
| --- | --- | --- |
| Falls | +0.10 [0.04, 0.15] | +0.07 [0.02, 0.12] |
| Repeat tree falls | +0.10 [0.05, 0.14] | +0.16 [0.10, 0.22] |
| Overtakes per km | +0.00 [-0.02, 0.03] | -0.04 [-0.09, 0.02] |
| Mean finish, s | +0.02 [-0.01, 0.05] | +0.03 [0.01, 0.05] |

## Falls by tree, a heat, rule sets pooled

| Tree on the piste | Control | Sight | `news-all` | Chain | Chain minus sight | `news-all` minus sight | Chain minus `news-all` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Iceberg, 1746 m | 0.03 | 0.04 | 0.13 | 0.13 | +0.09 [0.04, 0.13] | +0.09 [0.04, 0.13] | 0.00 [-0.02, 0.02] |
| Iceberg, 1768 m | 0.02 | 0.13 | 0.54 | 0.53 | +0.41 [0.31, 0.50] | +0.41 [0.34, 0.49] | -0.01 [-0.06, 0.04] |
| Iceberg, 1794 m | 1.90 | 1.68 | 0.94 | 1.04 | -0.64 [-0.75, -0.52] | -0.73 [-0.85, -0.62] | +0.10 [0.06, 0.14] |
| Mount Brown, 1990 m | 1.25 | 1.02 | 0.67 | 0.77 | -0.26 [-0.34, -0.17] | -0.35 [-0.45, -0.25] | +0.10 [0.05, 0.14] |
| Mount Brown, all others | 0.31 | 0.31 | 0.31 | 0.31 | 0 | 0 | 0 |

- Both rule sets show the same pattern. At 1768 m chain adds +0.40 [0.27, 0.53] in rules 2 and +0.41 [0.28, 0.54] in rules 3.
- Same riders, too. Under chain, 104 falls at 1746 and 1768 m are by riders that did not fall there under sight; 103 had been told of 1794 m by the time they passed it, and 99 fell at 1794 m under sight. With `news-all`: 108, 107 and 103.
- **Sight already does it a little:** 0.13 falls a heat at 1768 m against 0.02 for the control. So the cause is probably the hold, not the telling **[inferred]**; I traced no single heat.
- Repeat falls at the struck tree, sight / `news-all` / chain: Iceberg 1794 m 0.78 / 0.04 / 0.14; Mount Brown 1990 m 0.41 / 0.06 / 0.15.

## Hard marks against the control (falls at most 1.05, overtakes at least 0.95)

| Cell | Falls: sight | Falls: `news-all` | Falls: chain | Overtakes: chain |
| --- | --- | --- | --- | --- |
| Mount Brown, r2 | 0.969 [0.893, 1.045] | 0.929 [0.856, 1.002] | 0.940 [0.867, 1.013] | 1.012 [0.994, 1.030] |
| Mount Brown, r3 | 0.926 [0.858, 0.994] | 0.884 [0.815, 0.952] | 0.895 [0.828, 0.961] | 1.000 [0.982, 1.018] |
| Iceberg Lake, r2 | 0.970 [0.940, 0.999] | 0.918 [0.882, 0.954] | 0.929 [0.894, 0.964] | 1.002 [0.993, 1.012] |
| Iceberg Lake, r3 | 0.989 [0.964, 1.015] | 0.935 [0.903, 0.966] | 0.954 [0.920, 0.987] | 1.005 [0.995, 1.015] |

No cell is over a line. Chain has fewer falls than `news-sight` in every cell; its overtakes ratio is lower by at most 0.004.

## Chains and costs (description, a heat)

| | Told | In force 60 m before | Went round | Struck it | Rows published | Rows read | Read in vain |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Mount Brown, chain | 0.83 of 1.04 passages | 0.81 | 0.69 | 12% | 2.9 | 5.4 | 63% |
| Iceberg Lake, chain | 2.23 of 2.79 passages | 2.16 | 0.86 | 6% | 5.7 | 11.0 | 60% |

- Chain does worse than `news-all` probably because it tells fewer riders in time: about 80% of these passages, against 95% or more. Of the riders it did tell, 0 to 2% struck the tree **[inferred]**.
- About half of the riders that went round did so on news of more than one hop (51% and 48%), so there is a real chain to show. News kept by hops: Mount Brown 58% one, 32% two, 9% three; Iceberg Lake 56%, 28%, 12%, and 4% longer.
- The most in one turn: 2 rows published and 6 read. No turn was off its tick. These cells charge no engine time.

## Not verified
- Whether passing on is what helps here: `news-mixed` and `news-mixed-pass` were not raced on these courses, nor were the shuffled twin or any delay.
- Neither course unpaced. No held-out seeds. The project's full checks (format, test, build, offline) were not run, as only data files were added.
