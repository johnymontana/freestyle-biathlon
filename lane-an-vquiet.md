# Analysis of exp-verify-quiet-1 (GitHub run 51310419805, code d2d7fe9)

All 16 cells were there; nothing had to be fetched. I raced no heat. **These seeds judge no mark.** They are verification seeds (20201-20400, 20461-20560, 20801-20900), and "inside the mark" below is a description, not a verdict.

## Outcome

1. **The mind is not worse than the control on either course.** In all 8 cells of 400 seeds its falls are 0.932 to 1.010 times the control's and its overtakes 0.997 to 1.004. Every interval lies wholly inside both marks.
2. **The excess on Garden Wall under rules 2 did not come back.** Tuning said 1.061 (unpaced) and 1.039 (at 30). The fresh seeds say 0.932 [0.897, 0.967] and 0.974 [0.941, 1.007].
3. **The quiet mind is level too**: falls 0.955 to 1.013, overtakes 0.998 to 1.003. Nothing shows that feelings or getting up from bad snow cost falls on Garden Wall.
4. The tuning figure was picked as the highest of 20 cells. A mind exactly level with the control would show a highest cell of about 1.046 on those seeds, and one of 1.061 or more about 1 time in 5.
5. **Learning from struck trees helps on Garden Wall, a little**: 0.09 fewer falls a heat [0.05, 0.14] and 0.10 fewer tree falls, the same direction in both rule sets and pacings. That is about one fall saved in 11 heats of eight riders. No player would notice it.
6. With marks left at struck trees the saving is about twice that: 0.20 fewer falls a heat [0.15, 0.26].
7. On Numa Woods tree learning does nothing. Falls are equal to the quiet mind's in all 1,600 heats.
8. **Forecast for these 8 cells on a fresh block of 400:** all pass in 99.9% of draws if these ratios are the truth, 98% if the ratios themselves may be off. Quiet mind: 98% and 91%.
9. These two courses no longer give a reason for a rule about a miss by luck.

## How to read this

- Every figure is **[run]** (from the scripts under "Commands") unless marked **[read]**, **[estimate]** or **[inferred]**.
- `mind` is the candidate, quiet is the column `trunks`, `knows-marks` is the candidate at level `marks`. The control is policy v2 under rules 2 and v3 under rules 3.
- **Sign rule.** Ratios are arm over control. Differences are the first name minus the second. Positive falls are a cost. Negative finish is faster.
- Intervals are 95%, paired by seed, bootstrap over 400 seeds, 10,000 draws. `*` marks one that excludes no effect. Four figures with slashes are the blocks from 20201, 20301, 20461 and 20801.
- "Miss shown" means the whole interval is beyond the mark, as this brief defines it.
- **The 8 cells are not 8 independent tests.** The control is the same at both pacings, and all cells share seeds. The tables hold many intervals, so a single star is weak evidence.
- Everything here comes from the JavaScript stand-in for the rider's graph, not from the graph itself.

## 1. Is the data sound? Yes

| Check | Result |
|---|---|
| Cells | 16 of 16, one commit, one plan; each cell's rules, pacing and first seed match its folder |
| Seeds | the same 400 distinct seeds in each of the 8 (course, rules, pacing) cells |
| Riders unfinished | 0 of 25,600 in every column |
| Turns late, skipped, missed or in error; records failed; observations dropped | 0 in every column (about 8.86 million turns in each mind column) |
| Falls add up to falls by cause | in every heat |
| My means against each cell's `report.json` | 640 of 640 agree |
| Control unpaced against control at 30 | 1,600 of 1,600 equal in every field |

"Late 0" is the harness's own count. About 3 in 10,000 finished turns are not counted as on time; from the code I take these to be turns still open when the heat ended **[inferred]**.

**Numa Woods, `mind` against quiet.** They are not equal in every heat, but nearly:

| rules | pacing | heats that differ at all, of 400 | heats where anything ridden or scored differs | heats where falls differ |
|---|---|---|---|---|
| 2 | unpaced | 4 | 2 | 0 |
| 2 | 30 | 5 | 1 | 0 |
| 3 | unpaced | 4 | 2 | 0 |
| 3 | 30 | 5 | 1 | 0 |

The heats come from five seeds: 20215, 20362, 20536, 20850 and 20853. In each, a rider struck a tree at about 528 m, and a rider that had struck it or seen it struck then got a tree-avoiding request. In most of them everyone rode exactly as before. In 20853 only tow seconds change (unpaced). Only in 20215 does the race itself change (finish and, under rules 2, overtakes), and falls do not. Under rules 3 at 30 even that heat changes only lanes and tow seconds. The control has 10 or 11 tree falls in 400 heats there, so there is almost nothing to learn.

## 2. The mind against the control

| course | rules | pacing | falls a heat: arm | control | ratio [95%] | four blocks | inside the mark? | miss shown? |
|---|---|---|---|---|---|---|---|---|
| Garden Wall | 2 | unpaced | 3.485 | 3.740 | 0.932 [0.897, 0.967]* | 0.944 / 0.949 / 0.911 / 0.923 | yes | no |
| Garden Wall | 2 | 30 | 3.643 | 3.740 | 0.974 [0.941, 1.007] | 0.966 / 0.984 / 0.987 / 0.959 | yes | no |
| Garden Wall | 3 | unpaced | 3.453 | 3.578 | 0.965 [0.931, 1.000] | 0.974 / 0.943 / 0.944 / 1.006 | yes | no |
| Garden Wall | 3 | 30 | 3.533 | 3.578 | 0.987 [0.953, 1.024] | 0.977 / 0.938 / 1.008 / 1.034 | yes | no |
| Numa Woods | 2 | unpaced | 2.788 | 2.815 | 0.990 [0.966, 1.015] | 1.017 / 0.985 / 0.983 / 0.975 | yes | no |
| Numa Woods | 2 | 30 | 2.772 | 2.815 | 0.985 [0.967, 1.003] | 1.010 / 0.993 / 0.979 / 0.957 | yes | no |
| Numa Woods | 3 | unpaced | 2.703 | 2.675 | 1.010 [0.990, 1.032] | 1.033 / 1.008 / 1.014 / 0.985 | yes | no |
| Numa Woods | 3 | 30 | 2.660 | 2.675 | 0.994 [0.975, 1.015] | 1.019 / 1.004 / 0.975 / 0.982 | yes | no |

| course | rules | pacing | overtakes a km: arm | control | ratio [95%] | four blocks | inside the mark? | miss shown? |
|---|---|---|---|---|---|---|---|---|
| Garden Wall | 2 | unpaced | 24.427 | 24.409 | 1.001 [0.989, 1.013] | 0.984 / 1.004 / 1.018 / 0.996 | yes | no |
| Garden Wall | 2 | 30 | 24.325 | 24.409 | 0.997 [0.984, 1.009] | 1.009 / 0.989 / 0.985 / 1.004 | yes | no |
| Garden Wall | 3 | unpaced | 24.730 | 24.731 | 1.000 [0.991, 1.009] | 0.991 / 1.013 / 1.009 / 0.986 | yes | no |
| Garden Wall | 3 | 30 | 24.825 | 24.731 | 1.004 [0.994, 1.014] | 0.997 / 0.997 / 1.018 / 1.002 | yes | no |
| Numa Woods | 2 | unpaced | 28.550 | 28.617 | 0.998 [0.990, 1.005] | 1.003 / 0.997 / 0.996 / 0.994 | yes | no |
| Numa Woods | 2 | 30 | 28.589 | 28.617 | 0.999 [0.992, 1.006] | 1.007 / 1.005 / 0.996 / 0.988 | yes | no |
| Numa Woods | 3 | unpaced | 29.696 | 29.601 | 1.003 [0.996, 1.011] | 1.014 / 1.003 / 0.999 / 0.997 | yes | no |
| Numa Woods | 3 | 30 | 29.637 | 29.601 | 1.001 [0.995, 1.007] | 1.008 / 1.000 / 1.000 / 0.997 | yes | no |

| course | rules | pacing | falls, difference | tree falls: arm / control | difference | mean finish, s: arm / control | difference |
|---|---|---|---|---|---|---|---|
| Garden Wall | 2 | unpaced | -0.26 [-0.39, -0.12]* | 1.442 / 1.683 | -0.24 [-0.36, -0.12]* | 100.76 / 100.92 | -0.16 [-0.28, -0.03]* |
| Garden Wall | 2 | 30 | -0.10 [-0.23, +0.03] | 1.593 / 1.683 | -0.09 [-0.19, +0.01] | 100.82 / 100.92 | -0.10 [-0.22, +0.01] |
| Garden Wall | 3 | unpaced | -0.12 [-0.25, +0.00] | 1.478 / 1.630 | -0.15 [-0.26, -0.06]* | 122.55 / 122.56 | -0.02 [-0.13, +0.09] |
| Garden Wall | 3 | 30 | -0.04 [-0.17, +0.08] | 1.508 / 1.630 | -0.12 [-0.22, -0.03]* | 122.57 / 122.56 | +0.01 [-0.09, +0.11] |
| Numa Woods | 2 | unpaced | -0.03 [-0.10, +0.04] | 0.025 / 0.028 | -0.00 [-0.01, +0.01] | 87.83 / 87.84 | -0.01 [-0.07, +0.06] |
| Numa Woods | 2 | 30 | -0.04 [-0.09, +0.01] | 0.022 / 0.028 | -0.01 [-0.01, +0.00] | 87.81 / 87.84 | -0.03 [-0.08, +0.02] |
| Numa Woods | 3 | unpaced | +0.03 [-0.03, +0.09] | 0.025 / 0.025 | +0.00 [-0.01, +0.01] | 110.23 / 110.23 | +0.01 [-0.03, +0.05] |
| Numa Woods | 3 | 30 | -0.01 [-0.07, +0.04] | 0.022 / 0.025 | -0.00 [-0.01, +0.00] | 110.23 / 110.23 | -0.00 [-0.04, +0.04] |

- All 8 cells are inside both marks as point estimates. No miss is shown. No interval even reaches a mark: the highest upper limit for falls is 1.032, the lowest limit for overtakes is 0.984.
- No single block of 100 seeds is over 1.05 for falls (highest 1.034) or under 0.95 for overtakes (lowest 0.984).
- Garden Wall, all four cells together: falls 0.964 [0.942, 0.988], tree falls 0.909 [0.872, 0.947], overtakes 1.000 [0.993, 1.007], finish -0.07 s [-0.14, +0.00].
- Numa Woods, all four together: falls 0.995 [0.981, 1.009], overtakes 1.000 [0.996, 1.005].

## 3. The quiet mind against the control

| course | rules | pacing | falls a heat: arm | control | ratio [95%] | four blocks | inside the mark? | miss shown? |
|---|---|---|---|---|---|---|---|---|
| Garden Wall | 2 | unpaced | 3.570 | 3.740 | 0.955 [0.920, 0.989]* | 0.995 / 0.973 / 0.932 / 0.918 | yes | no |
| Garden Wall | 2 | 30 | 3.717 | 3.740 | 0.994 [0.962, 1.026] | 0.984 / 0.992 / 1.026 / 0.973 | yes | no |
| Garden Wall | 3 | unpaced | 3.570 | 3.578 | 0.998 [0.965, 1.032] | 1.000 / 0.987 / 0.987 / 1.021 | yes | no |
| Garden Wall | 3 | 30 | 3.623 | 3.578 | 1.013 [0.981, 1.046] | 1.000 / 0.969 / 1.035 / 1.052 | yes | no |
| Numa Woods | 2 | unpaced | 2.788 | 2.815 | 0.990 [0.966, 1.015] | 1.017 / 0.985 / 0.983 / 0.975 | yes | no |
| Numa Woods | 2 | 30 | 2.772 | 2.815 | 0.985 [0.967, 1.003] | 1.010 / 0.993 / 0.979 / 0.957 | yes | no |
| Numa Woods | 3 | unpaced | 2.703 | 2.675 | 1.010 [0.990, 1.032] | 1.033 / 1.008 / 1.014 / 0.985 | yes | no |
| Numa Woods | 3 | 30 | 2.660 | 2.675 | 0.994 [0.975, 1.015] | 1.019 / 1.004 / 0.975 / 0.982 | yes | no |

| course | rules | pacing | overtakes a km: arm | control | ratio [95%] | four blocks | inside the mark? | miss shown? |
|---|---|---|---|---|---|---|---|---|
| Garden Wall | 2 | unpaced | 24.477 | 24.409 | 1.003 [0.991, 1.014] | 0.987 / 1.006 / 1.019 / 0.999 | yes | no |
| Garden Wall | 2 | 30 | 24.371 | 24.409 | 0.998 [0.986, 1.011] | 1.005 / 0.991 / 0.991 / 1.007 | yes | no |
| Garden Wall | 3 | unpaced | 24.711 | 24.731 | 0.999 [0.991, 1.007] | 0.991 / 1.007 / 1.006 / 0.991 | yes | no |
| Garden Wall | 3 | 30 | 24.776 | 24.731 | 1.002 [0.993, 1.011] | 0.999 / 0.994 / 1.015 / 0.999 | yes | no |
| Numa Woods | 2 | unpaced | 28.555 | 28.617 | 0.998 [0.991, 1.005] | 1.004 / 0.997 / 0.996 / 0.994 | yes | no |
| Numa Woods | 2 | 30 | 28.585 | 28.617 | 0.999 [0.992, 1.006] | 1.006 / 1.005 / 0.996 / 0.988 | yes | no |
| Numa Woods | 3 | unpaced | 29.696 | 29.601 | 1.003 [0.996, 1.011] | 1.014 / 1.003 / 0.999 / 0.997 | yes | no |
| Numa Woods | 3 | 30 | 29.637 | 29.601 | 1.001 [0.995, 1.007] | 1.008 / 1.000 / 1.000 / 0.997 | yes | no |

| course | rules | pacing | falls, difference | tree falls: arm / control | difference | mean finish, s: arm / control | difference |
|---|---|---|---|---|---|---|---|
| Garden Wall | 2 | unpaced | -0.17 [-0.30, -0.04]* | 1.525 / 1.683 | -0.16 [-0.28, -0.04]* | 100.82 / 100.92 | -0.09 [-0.22, +0.03] |
| Garden Wall | 2 | 30 | -0.02 [-0.14, +0.10] | 1.670 / 1.683 | -0.01 [-0.11, +0.08] | 100.92 / 100.92 | -0.00 [-0.10, +0.10] |
| Garden Wall | 3 | unpaced | -0.01 [-0.13, +0.11] | 1.597 / 1.630 | -0.03 [-0.13, +0.06] | 122.54 / 122.56 | -0.03 [-0.13, +0.07] |
| Garden Wall | 3 | 30 | +0.04 [-0.07, +0.16] | 1.617 / 1.630 | -0.01 [-0.10, +0.07] | 122.56 / 122.56 | -0.00 [-0.09, +0.09] |
| Numa Woods | 2 | unpaced | -0.03 [-0.10, +0.04] | 0.025 / 0.028 | -0.00 [-0.01, +0.01] | 87.83 / 87.84 | -0.01 [-0.07, +0.06] |
| Numa Woods | 2 | 30 | -0.04 [-0.09, +0.01] | 0.022 / 0.028 | -0.01 [-0.01, +0.00] | 87.81 / 87.84 | -0.03 [-0.08, +0.02] |
| Numa Woods | 3 | unpaced | +0.03 [-0.03, +0.09] | 0.025 / 0.025 | +0.00 [-0.01, +0.01] | 110.23 / 110.23 | +0.01 [-0.03, +0.05] |
| Numa Woods | 3 | 30 | -0.01 [-0.07, +0.04] | 0.022 / 0.025 | -0.00 [-0.01, +0.00] | 110.23 / 110.23 | -0.00 [-0.04, +0.04] |

- **Nothing is clearly worse than the control.** Garden Wall, all four cells together: falls 0.989 [0.967, 1.012]. Rules 2: 0.974 [0.946, 1.004]. Rules 3: 1.005 [0.977, 1.035].
- One falls cell is clear of zero, and it is a **saving**: Garden Wall rules 2 unpaced, 0.955 [0.920, 0.989], p about 0.009. Do not read a benefit into it. It is the strongest of 8 falls cells, it is absent at 30 (0.994), and it shrinks to nothing in the first block (0.995).
- This run cannot separate feelings from getting up from bad snow. Together they cost no measurable falls.
- What the data still allow: at worst about 1.05 in the weakest cell (rules 3 at 30, 1.013 [0.981, 1.046]).

## 4. The tuning seeds beside the fresh ones

| mind | course | rules | pacing | tuning, 100 seeds | fresh, 400 seeds | fresh over tuning [95%] | all 500 |
|---|---|---|---|---|---|---|---|
| `mind` | Garden Wall | 2 | unpaced | 1.061 [0.992, 1.136] | 0.932 [0.897, 0.967]* | 0.879 [0.811, 0.948] | 0.957 |
| `mind` | Garden Wall | 2 | 30 | 1.039 [0.977, 1.101] | 0.974 [0.941, 1.007] | 0.938 [0.873, 1.007] | 0.987 |
| `mind` | Garden Wall | 3 | unpaced | 0.924 [0.848, 1.000] | 0.965 [0.931, 1.000] | 1.044 [0.958, 1.143] | 0.957 |
| `mind` | Garden Wall | 3 | 30 | 0.959 [0.882, 1.038] | 0.987 [0.953, 1.024] | 1.029 [0.947, 1.127] | 0.982 |
| `mind` | Numa Woods | 2 | unpaced | 1.036 [0.983, 1.099] | 0.990 [0.966, 1.015] | 0.956 [0.896, 1.014] | 0.999 |
| `mind` | Numa Woods | 2 | 30 | 1.007 [0.966, 1.049] | 0.985 [0.967, 1.003] | 0.978 [0.935, 1.022] | 0.989 |
| `mind` | Numa Woods | 3 | unpaced | 1.020 [0.980, 1.065] | 1.010 [0.990, 1.032] | 0.991 [0.946, 1.037] | 1.012 |
| `mind` | Numa Woods | 3 | 30 | 0.984 [0.944, 1.026] | 0.994 [0.975, 1.015] | 1.010 [0.966, 1.059] | 0.992 |
| quiet | Garden Wall | 2 | unpaced | 1.061 [0.990, 1.138] | 0.955 [0.920, 0.989]* | 0.900 [0.830, 0.970] | 0.975 |
| quiet | Garden Wall | 2 | 30 | 1.052 [0.992, 1.117] | 0.994 [0.962, 1.026] | 0.945 [0.879, 1.013] | 1.005 |
| quiet | Garden Wall | 3 | unpaced | 0.953 [0.878, 1.028] | 0.998 [0.965, 1.032] | 1.047 [0.965, 1.144] | 0.989 |
| quiet | Garden Wall | 3 | 30 | 0.974 [0.897, 1.051] | 1.013 [0.981, 1.046] | 1.040 [0.961, 1.133] | 1.005 |
| quiet | Numa Woods | 2 | unpaced | 1.036 [0.983, 1.099] | 0.990 [0.966, 1.015] | 0.956 [0.896, 1.014] | 0.999 |
| quiet | Numa Woods | 2 | 30 | 1.007 [0.966, 1.049] | 0.985 [0.967, 1.003] | 0.978 [0.935, 1.022] | 0.989 |
| quiet | Numa Woods | 3 | unpaced | 1.020 [0.980, 1.065] | 1.010 [0.990, 1.032] | 0.991 [0.946, 1.037] | 1.012 |
| quiet | Numa Woods | 3 | 30 | 0.984 [0.944, 1.026] | 0.994 [0.975, 1.015] | 1.010 [0.966, 1.059] | 0.992 |

The tuning `mind` learned only from strikes that ended in a fall; the fresh `mind` learns from every strike. The quiet mind has no such difference, so its rows are the clean comparison. Overtakes were never in doubt: every ratio is 0.995 to 1.021 on tuning seeds and 0.997 to 1.004 here.

**What selection alone would do.** I took the 20 tuning cells, moved each ratio to exactly 1.00 and drew the seeds again 10,000 times:

| | `mind` | quiet |
|---|---|---|
| Highest falls ratio of 20 cells, on average, for a level mind | 1.046 | 1.044 |
| Middle 95% of that highest ratio | 1.014 to 1.096 | 1.012 to 1.094 |
| Chance the highest is 1.061 or more | 0.22 | 0.19 |
| Chance the highest cell is on Garden Wall | 0.50 | 0.55 |

So 1.061 as the highest of 20 was an ordinary result for a level mind, and Garden Wall was the likeliest place for it, because its falls are few and noisy. For the quiet mind the spread between the 20 cells was no larger than noise explains (heterogeneity 14.1 on 19 degrees of freedom), so its best guess for that cell was already about 1.00 before this run. The same holds for `mind` once Rising Wolf is left out, where it really does save falls (14.2 on 15).

**What the fresh seeds show.** The excess is gone in both minds and at both pacings. A true ratio of 1.05 in Garden Wall rules 2 lies 4.5 standard errors or more from the fresh `mind` figures and 3.4 or more from the quiet mind's. For the unpaced cell the two samples differ by more than plain noise would give (quiet: fresh over tuning 0.900 [0.830, 0.970]). That is expected when one side was picked for being high; the fresh side happens to be low as well. The "all 500" column still carries the picked seeds, so the fresh column is the fairer estimate.

## 5. Where does an excess come from? There is none

No excess exists to explain, so I skip the search for a cause. For the record, on Garden Wall: tree falls are lower, while knockdown and balance falls are unchanged. No 250 m stretch of the course shows a clear increase, for either mind. The saving sits at 1,500 to 1,750 m, where about half of the control's tree falls happen.

By cause, `mind` minus control:

| rules | pacing | tree | knock | balance | other | repeat |
|---|---|---|---|---|---|---|
| 2 | unpaced | -0.240 [-0.360, -0.120]* (-0.10 / -0.28 / -0.26 / -0.32) | -0.01 [-0.09, +0.07] (-0.11 / +0.12 / -0.10 / +0.04) | -0.00 [-0.03, +0.03] (+0.00 / -0.03 / +0.02 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.117 [-0.172, -0.065]* (-0.06 / -0.15 / -0.10 / -0.16) |
| 2 | 30 | -0.090 [-0.193, +0.010] (+0.01 / -0.16 / -0.04 / -0.17) | -0.02 [-0.09, +0.05] (-0.11 / +0.06 / -0.04 / +0.01) | +0.01 [-0.01, +0.04] (-0.03 / +0.04 / +0.03 / +0.01) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.080 [-0.128, -0.033]* (-0.05 / -0.07 / -0.09 / -0.11) |
| 3 | unpaced | -0.152 [-0.255, -0.055]* (-0.12 / -0.34 / -0.17 / +0.02) | +0.02 [-0.06, +0.09] (+0.03 / +0.11 / -0.07 / +0.00) | +0.01 [-0.01, +0.04] (+0.00 / +0.01 / +0.03 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.095 [-0.145, -0.045]* (-0.13 / -0.18 / -0.07 / +0.00) |
| 3 | 30 | -0.122 [-0.220, -0.028]* (-0.18 / -0.24 / -0.13 / +0.06) | +0.07 [-0.01, +0.14] (+0.11 / -0.03 / +0.13 / +0.06) | +0.01 [-0.01, +0.03] (-0.01 / +0.03 / +0.03 / -0.01) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.110 [-0.158, -0.062]* (-0.16 / -0.18 / -0.09 / -0.01) |
| 2 | both | -0.165 [-0.266, -0.066]* (-0.04 / -0.22 / -0.15 / -0.24) | -0.02 [-0.08, +0.05] (-0.11 / +0.09 / -0.07 / +0.03) | +0.01 [-0.02, +0.03] (-0.01 / +0.01 / +0.03 / +0.01) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.099 [-0.146, -0.052]* (-0.06 / -0.11 / -0.10 / -0.14) |
| 3 | both | -0.138 [-0.228, -0.051]* (-0.15 / -0.29 / -0.15 / +0.04) | +0.04 [-0.02, +0.10] (+0.07 / +0.04 / +0.03 / +0.03) | +0.01 [-0.01, +0.03] (-0.01 / +0.02 / +0.03 / -0.01) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.102 [-0.149, -0.058]* (-0.14 / -0.18 / -0.08 / -0.01) |
| 2+3 | 30 | -0.106 [-0.179, -0.036]* (-0.09 / -0.20 / -0.09 / -0.06) | +0.02 [-0.03, +0.08] (+0.00 / +0.01 / +0.04 / +0.04) | +0.01 [-0.01, +0.03] (-0.02 / +0.04 / +0.03 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.095 [-0.128, -0.065]* (-0.10 / -0.12 / -0.09 / -0.06) |
| 2+3 | both | -0.151 [-0.220, -0.085]* (-0.10 / -0.26 / -0.15 / -0.10) | +0.01 [-0.04, +0.06] (-0.02 / +0.07 / -0.02 / +0.03) | +0.01 [-0.01, +0.03] (-0.01 / +0.01 / +0.03 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.101 [-0.133, -0.070]* (-0.10 / -0.14 / -0.09 / -0.07) |

By cause, quiet minus control:

| rules | pacing | tree | knock | balance | other | repeat |
|---|---|---|---|---|---|---|
| 2 | unpaced | -0.158 [-0.275, -0.042]* (+0.07 / -0.17 / -0.23 / -0.30) | -0.01 [-0.09, +0.05] (-0.09 / +0.09 / -0.06 / +0.00) | +0.00 [-0.03, +0.03] (+0.00 / -0.02 / +0.03 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.048 [-0.100, +0.003] (+0.07 / -0.08 / -0.07 / -0.11) |
| 2 | 30 | -0.013 [-0.110, +0.083] (+0.08 / -0.08 / +0.05 / -0.10) | -0.02 [-0.09, +0.04] (-0.11 / +0.01 / +0.02 / -0.01) | +0.01 [-0.01, +0.04] (-0.03 / +0.04 / +0.03 / +0.01) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.007 [-0.050, +0.035] (+0.02 / +0.00 / -0.01 / -0.04) |
| 3 | unpaced | -0.033 [-0.128, +0.062] (+0.00 / -0.19 / -0.02 / +0.08) | +0.01 [-0.06, +0.07] (+0.00 / +0.12 / -0.07 / -0.01) | +0.01 [-0.01, +0.04] (+0.00 / +0.02 / +0.04 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.003 [-0.045, +0.040] (+0.00 / -0.09 / +0.05 / +0.03) |
| 3 | 30 | -0.013 [-0.098, +0.070] (-0.02 / -0.14 / -0.02 / +0.13) | +0.04 [-0.02, +0.11] (+0.03 / -0.02 / +0.12 / +0.04) | +0.01 [-0.00, +0.04] (-0.01 / +0.04 / +0.03 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.018 [-0.058, +0.022] (-0.02 / -0.06 / -0.02 / +0.03) |
| 2 | both | -0.085 [-0.180, +0.009] (+0.07 / -0.12 / -0.09 / -0.20) | -0.02 [-0.08, +0.04] (-0.10 / +0.05 / -0.02 / -0.01) | +0.01 [-0.01, +0.03] (-0.01 / +0.01 / +0.03 / +0.01) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.028 [-0.070, +0.013] (+0.04 / -0.04 / -0.04 / -0.07) |
| 3 | both | -0.022 [-0.100, +0.054] (-0.01 / -0.17 / -0.02 / +0.10) | +0.03 [-0.03, +0.08] (+0.01 / +0.05 / +0.03 / +0.01) | +0.01 [-0.00, +0.03] (-0.01 / +0.03 / +0.04 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.010 [-0.046, +0.025] (-0.01 / -0.07 / +0.01 / +0.03) |
| 2+3 | 30 | -0.013 [-0.080, +0.051] (+0.03 / -0.11 / +0.01 / +0.01) | +0.01 [-0.04, +0.06] (-0.04 / -0.01 / +0.07 / +0.01) | +0.01 [-0.01, +0.03] (-0.02 / +0.04 / +0.03 / +0.01) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.013 [-0.041, +0.014] (+0.00 / -0.03 / -0.01 / -0.01) |
| 2+3 | both | -0.054 [-0.118, +0.008] (+0.03 / -0.14 / -0.06 / -0.05) | +0.00 [-0.04, +0.05] (-0.04 / +0.05 / +0.00 / +0.01) | +0.01 [-0.01, +0.03] (-0.01 / +0.02 / +0.03 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00 / +0.00 / +0.00) | -0.019 [-0.047, +0.007] (+0.02 / -0.06 / -0.01 / -0.02) |

By place (both pacings averaged):

Rules 2:

| metres | control | `mind` minus control | quiet minus control |
|---|---|---|---|
| 0-250 | 0.765 | -0.007 [-0.022, +0.006] | -0.007 [-0.022, +0.006] |
| 250-500 | 0.247 | +0.001 [-0.015, +0.019] | +0.001 [-0.015, +0.019] |
| 500-750 | 0.440 | +0.019 [-0.004, +0.044] | +0.019 [-0.004, +0.044] |
| 750-1000 | 0.010 | -0.006 [-0.016, +0.001] | -0.006 [-0.016, +0.001] |
| 1000-1250 | 0.250 | -0.022 [-0.052, +0.006] | -0.022 [-0.052, +0.006] |
| 1250-1500 | 0.455 | -0.006 [-0.041, +0.028] | -0.005 [-0.038, +0.028] |
| 1500-1750 | 0.975 | -0.136 [-0.220, -0.055]* | -0.058 [-0.135, +0.016] |
| 1750-2000 | 0.133 | -0.003 [-0.035, +0.030] | -0.024 [-0.054, +0.005] |
| 2000-2250 | 0.242 | -0.041 [-0.085, +0.001] | -0.020 [-0.058, +0.016] |
| 2250-2500 | 0.223 | +0.026 [-0.018, +0.070] | +0.026 [-0.011, +0.065] |

Rules 3:

| metres | control | `mind` minus control | quiet minus control |
|---|---|---|---|
| 0-250 | 0.765 | -0.007 [-0.022, +0.006] | -0.007 [-0.022, +0.006] |
| 250-500 | 0.247 | +0.001 [-0.015, +0.019] | +0.001 [-0.015, +0.019] |
| 500-750 | 0.432 | +0.016 [-0.006, +0.041] | +0.016 [-0.006, +0.041] |
| 750-1000 | 0.005 | -0.001 [-0.006, +0.003] | -0.001 [-0.006, +0.003] |
| 1000-1250 | 0.263 | +0.006 [-0.026, +0.037] | +0.006 [-0.026, +0.037] |
| 1250-1500 | 0.455 | -0.033 [-0.066, -0.001]* | -0.024 [-0.055, +0.006] |
| 1500-1750 | 0.850 | -0.077 [-0.139, -0.018]* | +0.007 [-0.046, +0.060] |
| 1750-2000 | 0.095 | +0.010 [-0.016, +0.035] | +0.007 [-0.014, +0.028] |
| 2000-2250 | 0.242 | -0.003 [-0.043, +0.036] | +0.007 [-0.028, +0.041] |
| 2250-2500 | 0.223 | +0.003 [-0.049, +0.054] | +0.005 [-0.039, +0.049] |

## 6. What tree learning does on Garden Wall

"both" averages the two pacings per seed; "2+3" averages the rule sets too.

`mind` minus quiet (knowing trees struck by oneself or seen struck):

| rules | pacing | falls | tree | repeat | ovt | finish |
|---|---|---|---|---|---|---|
| 2 | unpaced | -0.085 [-0.152, -0.022]* (-0.19 / -0.09 / -0.08 / +0.02) | -0.083 [-0.138, -0.028]* (-0.17 / -0.11 / -0.03 / -0.02) | -0.070 [-0.102, -0.040]* (-0.13 / -0.07 / -0.03 / -0.05) | -0.05 [-0.17, +0.06] (-0.06 / -0.06 / -0.01 / -0.07) | -0.06 [-0.12, -0.01]* (-0.10 / -0.11 / -0.01 / -0.02) |
| 2 | 30 | -0.075 [-0.150, +0.000] (-0.07 / -0.03 / -0.15 / -0.05) | -0.077 [-0.133, -0.025]* (-0.07 / -0.08 / -0.09 / -0.07) | -0.072 [-0.105, -0.043]* (-0.07 / -0.07 / -0.08 / -0.07) | -0.05 [-0.19, +0.09] (+0.09 / -0.05 / -0.14 / -0.09) | -0.10 [-0.16, -0.04]* (-0.09 / -0.11 / -0.14 / -0.05) |
| 3 | unpaced | -0.117 [-0.182, -0.055]* (-0.09 / -0.17 / -0.16 / -0.05) | -0.120 [-0.175, -0.070]* (-0.12 / -0.15 / -0.15 / -0.06) | -0.092 [-0.133, -0.058]* (-0.13 / -0.09 / -0.12 / -0.03) | +0.02 [-0.08, +0.12] (-0.02 / +0.14 / +0.08 / -0.12) | +0.01 [-0.04, +0.06] (+0.05 / -0.04 / +0.01 / +0.03) |
| 3 | 30 | -0.090 [-0.152, -0.033]* (-0.08 / -0.12 / -0.10 / -0.06) | -0.110 [-0.163, -0.062]* (-0.16 / -0.10 / -0.11 / -0.07) | -0.092 [-0.130, -0.058]* (-0.14 / -0.12 / -0.07 / -0.04) | +0.05 [-0.06, +0.16] (-0.04 / +0.08 / +0.09 / +0.06) | +0.01 [-0.04, +0.06] (-0.01 / -0.03 / +0.01 / +0.09) |
| 2 | both | -0.080 [-0.144, -0.020]* (-0.13 / -0.06 / -0.12 / -0.01) | -0.080 [-0.129, -0.033]* (-0.12 / -0.10 / -0.06 / -0.04) | -0.071 [-0.101, -0.044]* (-0.10 / -0.07 / -0.06 / -0.06) | -0.05 [-0.17, +0.06] (+0.01 / -0.05 / -0.07 / -0.08) | -0.08 [-0.13, -0.03]* (-0.10 / -0.11 / -0.07 / -0.04) |
| 3 | both | -0.104 [-0.161, -0.050]* (-0.09 / -0.14 / -0.13 / -0.06) | -0.115 [-0.164, -0.070]* (-0.14 / -0.12 / -0.13 / -0.07) | -0.092 [-0.128, -0.061]* (-0.14 / -0.10 / -0.10 / -0.04) | +0.03 [-0.06, +0.13] (-0.03 / +0.11 / +0.08 / -0.03) | +0.01 [-0.03, +0.05] (+0.02 / -0.04 / +0.01 / +0.06) |
| 2+3 | 30 | -0.083 [-0.130, -0.037]* (-0.07 / -0.07 / -0.12 / -0.06) | -0.094 [-0.130, -0.059]* (-0.12 / -0.09 / -0.10 / -0.07) | -0.083 [-0.106, -0.060]* (-0.10 / -0.10 / -0.07 / -0.06) | +0.00 [-0.09, +0.09] (+0.03 / +0.01 / -0.02 / -0.01) | -0.04 [-0.08, -0.00]* (-0.05 / -0.07 / -0.07 / +0.02) |
| 2+3 | both | -0.092 [-0.135, -0.052]* (-0.11 / -0.10 / -0.12 / -0.04) | -0.098 [-0.131, -0.065]* (-0.13 / -0.11 / -0.10 / -0.06) | -0.082 [-0.103, -0.062]* (-0.12 / -0.09 / -0.07 / -0.05) | -0.01 [-0.08, +0.07] (-0.01 / +0.03 / +0.01 / -0.05) | -0.03 [-0.07, -0.00]* (-0.04 / -0.08 / -0.03 / +0.01) |

`knows-marks` minus quiet (also seeing the mark a strike left):

| rules | pacing | falls | tree | repeat | ovt | finish |
|---|---|---|---|---|---|---|
| 2 | unpaced | -0.198 [-0.280, -0.117]* (-0.37 / -0.23 / -0.14 / -0.05) | -0.180 [-0.250, -0.113]* (-0.31 / -0.17 / -0.16 / -0.08) | -0.177 [-0.225, -0.135]* (-0.22 / -0.18 / -0.18 / -0.13) | -0.04 [-0.19, +0.10] (-0.16 / +0.07 / -0.05 / -0.04) | -0.09 [-0.17, -0.02]* (-0.13 / -0.15 / -0.05 / -0.03) |
| 2 | 30 | -0.193 [-0.285, -0.102]* (-0.14 / -0.20 / -0.24 / -0.19) | -0.205 [-0.282, -0.133]* (-0.15 / -0.23 / -0.25 / -0.19) | -0.203 [-0.255, -0.152]* (-0.14 / -0.25 / -0.23 / -0.19) | -0.03 [-0.20, +0.14] (-0.08 / +0.07 / +0.02 / -0.12) | -0.11 [-0.18, -0.04]* (-0.03 / -0.15 / -0.22 / -0.03) |
| 3 | unpaced | -0.223 [-0.310, -0.140]* (-0.20 / -0.27 / -0.28 / -0.14) | -0.250 [-0.320, -0.185]* (-0.23 / -0.32 / -0.28 / -0.17) | -0.237 [-0.295, -0.185]* (-0.24 / -0.26 / -0.26 / -0.19) | +0.02 [-0.10, +0.13] (+0.00 / +0.04 / +0.12 / -0.10) | -0.05 [-0.11, +0.01] (-0.02 / -0.08 / -0.11 / +0.01) |
| 3 | 30 | -0.185 [-0.265, -0.105]* (-0.16 / -0.24 / -0.23 / -0.11) | -0.210 [-0.275, -0.147]* (-0.21 / -0.27 / -0.21 / -0.15) | -0.225 [-0.280, -0.175]* (-0.21 / -0.31 / -0.21 / -0.17) | +0.01 [-0.10, +0.14] (-0.07 / +0.10 / +0.04 / -0.02) | +0.00 [-0.06, +0.07] (-0.04 / +0.07 / -0.10 / +0.08) |
| 2 | both | -0.195 [-0.273, -0.120]* (-0.26 / -0.21 / -0.19 / -0.12) | -0.193 [-0.259, -0.129]* (-0.23 / -0.20 / -0.20 / -0.14) | -0.190 [-0.234, -0.149]* (-0.18 / -0.21 / -0.20 / -0.16) | -0.04 [-0.18, +0.10] (-0.12 / +0.07 / -0.01 / -0.08) | -0.10 [-0.16, -0.04]* (-0.08 / -0.15 / -0.14 / -0.03) |
| 3 | both | -0.204 [-0.281, -0.130]* (-0.18 / -0.26 / -0.26 / -0.12) | -0.230 [-0.293, -0.170]* (-0.22 / -0.29 / -0.24 / -0.16) | -0.231 [-0.284, -0.182]* (-0.23 / -0.28 / -0.23 / -0.18) | +0.02 [-0.08, +0.12] (-0.03 / +0.07 / +0.08 / -0.06) | -0.02 [-0.08, +0.03] (-0.03 / -0.01 / -0.10 / +0.04) |
| 2+3 | 30 | -0.189 [-0.253, -0.129]* (-0.15 / -0.22 / -0.23 / -0.15) | -0.207 [-0.258, -0.160]* (-0.18 / -0.25 / -0.23 / -0.17) | -0.214 [-0.251, -0.179]* (-0.17 / -0.28 / -0.22 / -0.18) | -0.01 [-0.11, +0.10] (-0.08 / +0.09 / +0.03 / -0.07) | -0.05 [-0.10, -0.00]* (-0.03 / -0.04 / -0.16 / +0.02) |
| 2+3 | both | -0.199 [-0.256, -0.145]* (-0.22 / -0.23 / -0.22 / -0.12) | -0.211 [-0.257, -0.168]* (-0.23 / -0.25 / -0.23 / -0.15) | -0.211 [-0.244, -0.179]* (-0.20 / -0.25 / -0.22 / -0.17) | -0.01 [-0.10, +0.08] (-0.08 / +0.07 / +0.03 / -0.07) | -0.06 [-0.11, -0.02]* (-0.06 / -0.08 / -0.12 / +0.01) |

- **The effect is real and small.** All four cells together: falls -0.092 [-0.135, -0.052], tree falls -0.098, repeat tree falls -0.082, overtakes -0.01 (none), finish -0.03 s. The four blocks agree in sign for falls, tree falls and repeats. The last block is the weakest (-0.04 falls).
- **At 30 it holds**: falls -0.083 [-0.130, -0.037]. In the single cell rules 2 at 30 the interval just touches zero (-0.075 [-0.150, +0.000]).
- **Marks double it**: falls -0.199 [-0.256, -0.145], clear in all four cells and with the same sign in every block. Marks beat seeing by another -0.107 [-0.146, -0.069]. Overtakes do not move.
- **Why it is small.** A rider can only avoid a tree that somebody has already struck. The quiet mind has 0.26 repeat tree falls a heat. Seeing cuts them to 0.18, marks to 0.05. So marks already remove about four in five of what can be removed.
- **Beside Rising Wolf** (tuning seeds, `exp-entry-1`): the control has 10.8 (rules 2) and 9.8 (rules 3) tree falls a heat, about 5.5 of them repeats. Tree learning saved 0.96 falls a heat there **[read]**. Garden Wall gives about a tenth of that. The control here has 1.66 tree falls a heat, slightly more than the 1.5 in the brief.
- On finish time, only rules 2 shows a gain (-0.08 s [-0.13, -0.03]); rules 3 shows none (+0.01 s).
- The tuning seeds gave a falls saving of 0.050 [-0.115, +0.013] on Garden Wall, not clear. These seeds make it clear. Whether learning from every strike, instead of only from falls, added to it cannot be told: this run has no arm for that.

## 7. The forecast for the held-out block

Chance that all 8 cells pass both marks on a fresh block of 400 seeds, judged on point estimates. 20,000 draws, one draw of seeds shared by all cells, as in the real block.

| | `mind` | quiet |
|---|---|---|
| These ratios taken as the truth (the brief's method) | **0.999** | **0.983** |
| Ratios themselves uncertain (400 seeds drawn from a draw of 400) | **0.98** | **0.91** |
| A mind exactly level with the control, same noise | 0.984 | 0.990 |
| For comparison: the tuning ratios taken as the truth | 0.23 | 0.16 |

The first row is too confident, because it treats a measured ratio as exact. The second is the one to plan with. The weakest cell for both minds is falls on Garden Wall, rules 3 at 30 (single-cell chance with uncertain ratios: 0.99 for the mind, 0.94 for the quiet mind).

**What the maintainer should expect.** On Garden Wall and Numa Woods the full mind should pass all 8 cells. A miss there would be a surprise of about 1 in 50. Expect falls on Garden Wall a few per cent under the control and everything else level. Expect no visible change on Numa Woods.

**Is a rule for a miss by luck still needed?** Not because of these two courses. The case for it rested on Garden Wall sitting at 1.04 to 1.06, and that was luck. For the other 12 cells I have only the tuning seeds: they give 0.91 with uncertain ratios, so about 0.9 for all 20 cells together **[estimate: the two chances multiplied]**. That leaves roughly 1 chance in 10 of a miss somewhere, and much of it reflects how few seeds those courses have, not a sign of trouble. If the maintainer wants a rule, it must be written before the block is run. If none is written, a miss should simply count as a miss.

## Not verified

- **The built mind.** All rows come from the stand-in. The forecast holds only if the mind built on the rider's graph decides the same.
- Logan Pass, Rising Wolf and Lake McDonald were not in this run. Their figures come from tuning seeds, raced with the older rule (learning only from strikes that ended in a fall).
- Whether feelings and getting up from bad snow each cost or save something on their own. No arm separates them.
- The effect of learning from every strike against learning from falls only.
- What a graphics display slower than 30 frames a second, or a browser, would do. Headless runs only.
- Why the tuning seeds ran high on Garden Wall beyond chance and selection. I found no sign of another cause, but did not trace heats.
- The meaning of the few turns not counted as on time was read from the code, not traced.
- No independent check of this report exists yet.

## Commands

All in `<scratch>/p1b/an-vquiet-work/`; outputs beside the scripts.

```
python3 -I sound.py  > sound.out    # question 1
python3 -I main.py   > main.out     # questions 2, 3, 4, 7
python3 -I effect.py > effect.out   # questions 5, 6
python3 -I extra.py  > extra.out    # paired t check, second random seed for the forecast, Rising Wolf means
python3 -I extra2.py > extra2.out  # tree falls by stretch, spread between the tuning cells
python3 -I mk.py                    # puts the tables into report.tpl
```

A paired t interval agrees with the bootstrap to about 0.002 on every limit of the falls ratios.
