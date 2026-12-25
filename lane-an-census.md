# Analysis of the census (exp-census-1, run 51309588470; exp-census-2, run 51309593830)

All 8 cells were there: nine courses, rules 2 and 3, seeds 1-50 and 51-100, at 30 frames a second. I raced no heat.

## Outcome

1. **Learning trees can matter on five of the 14 courses:** Rising Wolf (10.3 tree falls a heat in the control), Iceberg Lake (1.9), Mount Brown (1.6), Garden Wall (1.5) and Josephine Bowl (1.2).
2. **Seven courses have no tree a rider can hit.** There the mind and the quiet mind raced identically in every heat. On Piegan Shoulder (0.1 a heat) and Numa Woods (0.03) no tree was ever struck twice in a heat, so there was nothing to learn.
3. **At level `saw`, falls drop clear of zero on three courses** (both rule sets pooled): Rising Wolf -1.12 a heat, Mount Brown -0.18, Iceberg Lake -0.12. Garden Wall (-0.05) and Josephine Bowl (-0.04) show no clear effect.
4. **Seeing the marks saves about three times as much:** -3.15, -0.54, -0.34, and it makes Garden Wall (-0.22) and Josephine Bowl (-0.10) clear too. Being told at once adds much only on Rising Wolf (-4.16).
5. Outside Rising Wolf the gain at `saw` is about one fall in five to eight heats. A player would hardly notice it.
6. **No cell shows a miss.** One of the mind's 28 is over a line as a point estimate: Two Medicine, rules 3, falls 1.070 [1.014, 1.135]. There is no tree there, so tree learning is not the cause. It comes from 11 heats, mostly riders stuck falling in the last fork.
7. **Recommended set, eight courses:** Rising Wolf, Mount Brown, Iceberg Lake, Garden Wall, Josephine Bowl, plus Logan Pass, Lake McDonald and Numa Woods. A truly level mind passes all 16 cells in about 98 of 100 draws. If the measured ratios are taken with their uncertainty it is about 53 of 100, and nearly all of that risk is Garden Wall, rules 2.
8. **Leaving out Two Medicine must be said openly in the pull request.** It should get its own check on verification seeds.

## How to read the tables

- Every figure is computed from the saved rows [run], unless marked read, estimated or inferred. Tuning seeds judge no mark.
- `mind` minus the quiet mind (`trunks`) is what tree learning does. Negative falls and negative finish are good. Positive overtakes are good.
- `x [a, b]` is a paired 95% interval: 10,000 bootstrap draws over seeds. `*` means it excludes zero. `(p / q)` are seeds 1-50 and 51-100.
- Ratios are to the control (policy v2 under rules 2, v3 under rules 3). Falls: sum over sum. Overtakes: mean per kilometre over mean per kilometre.
- Levels: `saw` = the rider saw the strike; `marks` = it also sees the mark a strike left; `heard` = told of every strike at once, a ceiling. `marks` is also used one turn sooner than `saw` [read, `holds2.md`], so that step is not only "more trees known".
- **The older courses do not match exactly.** Rising Wolf and Garden Wall at `saw` use the arm `teach-strikes` of `exp-holds-2`, which is the census setting. Their `marks` and `heard` were raced only with teaching by falls. Logan Pass, Lake McDonald and Numa Woods come from `exp-entry-1`, which also taught by falls. These are marked "(falls)".
- I print about 200 intervals that are not trivially zero. Some single stars are chance. The pattern across courses and levels is not.

## 1. Is the data sound?

Yes.

- 8 of 8 cells; 100 different seeds in every course, rule set and column; 9,000 raced heats in all, 8 riders each.
- Unfinished riders 0; turns late 0, skipped 0, in error 0, missed 0; failed records 0. The same holds for the 16,400 older results used here.
- Settings in all 8 cells match the brief. The code differs from 145d453 only in the plan file.
- On the five census courses without trees, `mind`, `trunks`, `knows-marks` and `knows-heard` are identical in all 1,000 heats each (falls, places, overtakes, finish, lanes). Nothing leaks between arms.
- Older data: control, `mind` and `trunks` of `exp-holds-2` equal `exp-entry-1` in 800 of 800 heats each.
- Falls by cause add up to falls, and tree falls match their list, in every control row.
- A harmless oddity: about one finished turn a heat is not counted as "on time", though none is late or missed. Probably a turn still pending when the rider finishes [inferred].
- No second run of the nine courses exists, so their control cannot be checked against another run.

## 2. Where riders strike trees, in the control

Falls a heat. "Places" are the trunks nearest each fall, with their share of the tree falls. "Struck before" is the harness's `repeatTreeFalls`: anyone, with or without a fall. "By another who fell" counts only trunks where a different rider had already fallen in that heat; it comes from the fall places.

| Course | Rules | Falls | Knockdown | Balance | Tree | Trunks fallen at | Places | Struck before | By another who fell |
|---|---|---|---|---|---|---|---|---|---|
| Bowman Lake | 2 | 8.64 | 2.79 | 5.85 | 0.00 | 0 of 0 | - | - | - |
| Bowman Lake | 3 | 7.95 | 2.58 | 5.37 | 0.00 | 0 of 0 | - | - | - |
| Hidden Lake | 2 | 4.81 | 4.51 | 0.30 | 0.00 | 0 of 0 | - | - | - |
| Hidden Lake | 3 | 4.52 | 4.27 | 0.25 | 0.00 | 0 of 0 | - | - | - |
| Iceberg Lake | 2 | 4.64 | 2.55 | 0.21 | 1.88 | 3 of 7 | 1794 m 97%, 1746 m 2%, 1768 m 1% | 51% | 51% |
| Iceberg Lake | 3 | 4.74 | 2.51 | 0.22 | 2.01 | 3 of 7 | 1794 m 98%, 1746 m 1%, 1768 m 0% | 53% | 53% |
| Josephine Bowl | 2 | 4.68 | 2.57 | 0.74 | 1.37 | 6 of 17 | 1493 m 44%, 936 m 32%, 507 m 10%, 1693 m 5% | 18% | 17% |
| Josephine Bowl | 3 | 4.12 | 2.43 | 0.73 | 0.96 | 5 of 17 | 1493 m 42%, 936 m 35%, 507 m 15%, 1111 m 5% | 21% | 20% |
| Many Glacier | 2 | 5.23 | 4.59 | 0.64 | 0.00 | 0 of 0 | - | - | - |
| Many Glacier | 3 | 5.27 | 4.65 | 0.62 | 0.00 | 0 of 0 | - | - | - |
| Mount Brown | 2 | 8.01 | 1.80 | 4.77 | 1.44 | 7 of 27 | 1990 m 73%, 2135 m (fork) 10%, 992 m 7%, 571 m 6% | 36% | 35% |
| Mount Brown | 3 | 9.10 | 1.94 | 5.48 | 1.68 | 6 of 27 | 1990 m 86%, 2135 m (fork) 6%, 571 m 5%, 992 m 2% | 46% | 46% |
| Piegan Shoulder | 2 | 4.86 | 2.58 | 2.14 | 0.14 | 1 of 7 | 1629 m 100% | 0% | 0% |
| Piegan Shoulder | 3 | 4.65 | 2.49 | 2.11 | 0.05 | 1 of 7 | 1629 m 100% | 0% | 0% |
| Reynolds Creek | 2 | 11.82 | 3.48 | 8.34 | 0.00 | 0 of 0 | - | - | - |
| Reynolds Creek | 3 | 12.97 | 2.99 | 9.98 | 0.00 | 0 of 0 | - | - | - |
| Two Medicine | 2 | 7.86 | 4.21 | 3.65 | 0.00 | 0 of 0 | - | - | - |
| Two Medicine | 3 | 7.19 | 4.08 | 3.11 | 0.00 | 0 of 0 | - | - | - |
| Logan Pass | 2 | 4.26 | 3.66 | 0.60 | 0.00 | 0 of 0 | - | - | - |
| Logan Pass | 3 | 4.20 | 3.61 | 0.59 | 0.00 | 0 of 0 | - | - | - |
| Rising Wolf | 2 | 13.00 | 1.90 | 0.34 | 10.76 | 14 of 32 | 1669 m 27%, 1382 m 27%, 1129 m 16%, 1654 m 6% | 52% | 50% |
| Rising Wolf | 3 | 12.01 | 1.78 | 0.43 | 9.80 | 13 of 32 | 1382 m 32%, 1669 m 28%, 1129 m 19%, 1654 m 6% | 56% | 54% |
| Lake McDonald | 2 | 4.58 | 2.68 | 1.90 | 0.00 | 0 of 0 | - | - | - |
| Lake McDonald | 3 | 4.58 | 2.70 | 1.88 | 0.00 | 0 of 0 | - | - | - |
| Garden Wall | 2 | 3.63 | 1.90 | 0.20 | 1.53 | 8 of 22 | 1626 m 39%, 1367 m 22%, 2050 m 12%, 1709 m 10% | 13% | 13% |
| Garden Wall | 3 | 3.44 | 1.85 | 0.21 | 1.38 | 8 of 22 | 1626 m 38%, 1367 m 30%, 2017 m 10%, 2050 m 9% | 19% | 19% |
| Numa Woods | 2 | 2.76 | 2.37 | 0.36 | 0.03 | 2 of 12 | 528 m 67%, 1821 m 33% | 0% | 0% |
| Numa Woods | 3 | 2.53 | 2.13 | 0.38 | 0.02 | 1 of 12 | 528 m 100% | 0% | 0% |

- **One tree makes almost all of it on Iceberg Lake** (1,794 m of 1,998) **and most of it on Mount Brown** (1,990 m of 2,398). That is why half of the tree falls there are repeats. Rising Wolf spreads them over three main trees.
- On Garden Wall and Josephine Bowl the falls are spread, so only 13% to 21% are repeats. That caps what learning within a heat can save.
- On Mount Brown 24 of 312 tree falls are at a tree in the last fork. The stand-in learns only trees on the piste, so it can never save those [read, `stand-in.mjs`].
- **Riders stuck in a fork make many of the balance falls.** Riders with five or more falls in a heat account for 60% to 65% of all falls on Reynolds Creek, 51% to 56% on Bowman Lake, 46% to 52% on Mount Brown and 28% to 35% on Two Medicine. On Two Medicine I looked at the places: the last fork, a fall every 20 to 30 m. This is in the control too. It is what makes falls noisy on these courses.

## 3. What learning changes, course by course

Arm minus the quiet mind, a heat. "Heats" is how many of 100 raced differently. Bowman Lake, Hidden Lake, Many Glacier, Reynolds Creek, Two Medicine, Logan Pass and Lake McDonald are left out: every tree-learning arm raced there is exactly zero.

| Course | Rules | Level | Heats | Falls | Tree falls | Overtakes/km | Mean finish, s |
|---|---|---|---|---|---|---|---|
| Iceberg Lake | 2 | saw | 24 | -0.09 [-0.18, +0.00] (-0.04 / -0.14) | -0.11 [-0.18, -0.05]* (-0.06 / -0.16) | -0.01 [-0.10, +0.09] (-0.03 / +0.01) | -0.04 [-0.07, -0.01]* (-0.01 / -0.07) |
| Iceberg Lake | 3 | saw | 30 | -0.15 [-0.23, -0.08]* (-0.18 / -0.12) | -0.15 [-0.23, -0.08]* (-0.16 / -0.14) | +0.12 [+0.04, +0.21]* (+0.15 / +0.08) | -0.04 [-0.07, -0.01]* (-0.04 / -0.03) |
| Iceberg Lake | 2 | marks | 60 | -0.28 [-0.44, -0.13]* (-0.18 / -0.38) | -0.25 [-0.38, -0.14]* (-0.14 / -0.36) | +0.01 [-0.14, +0.16] (-0.02 / +0.04) | -0.07 [-0.12, -0.02]* (-0.03 / -0.11) |
| Iceberg Lake | 3 | marks | 65 | -0.39 [-0.53, -0.25]* (-0.40 / -0.38) | -0.39 [-0.53, -0.26]* (-0.38 / -0.40) | +0.14 [+0.01, +0.26]* (+0.15 / +0.12) | -0.09 [-0.14, -0.03]* (-0.08 / -0.10) |
| Iceberg Lake | 2 | heard | 60 | -0.35 [-0.50, -0.21]* (-0.22 / -0.48) | -0.32 [-0.45, -0.20]* (-0.16 / -0.48) | +0.03 [-0.11, +0.18] (+0.07 / -0.01) | -0.09 [-0.15, -0.05]* (-0.03 / -0.15) |
| Iceberg Lake | 3 | heard | 65 | -0.46 [-0.62, -0.30]* (-0.56 / -0.36) | -0.46 [-0.61, -0.32]* (-0.56 / -0.36) | +0.06 [-0.08, +0.19] (+0.09 / +0.02) | -0.10 [-0.16, -0.04]* (-0.12 / -0.07) |
| Josephine Bowl | 2 | saw | 34 | -0.08 [-0.18, +0.01] (-0.10 / -0.06) | -0.06 [-0.13, +0.01] (-0.06 / -0.06) | -0.16 [-0.61, +0.28] (-0.11 / -0.21) | +0.01 [-0.07, +0.10] (-0.06 / +0.08) |
| Josephine Bowl | 3 | saw | 13 | -0.01 [-0.07, +0.05] (-0.02 / +0.00) | -0.02 [-0.06, +0.02] (-0.04 / +0.00) | -0.08 [-0.22, +0.01] (-0.17 / +0.01) | -0.04 [-0.10, +0.02] (-0.08 / +0.01) |
| Josephine Bowl | 2 | marks | 51 | -0.20 [-0.32, -0.08]* (-0.24 / -0.16) | -0.21 [-0.34, -0.10]* (-0.24 / -0.18) | -0.07 [-0.55, +0.39] (+0.09 / -0.24) | -0.05 [-0.14, +0.05] (-0.11 / +0.02) |
| Josephine Bowl | 3 | marks | 32 | +0.00 [-0.11, +0.12] (-0.04 / +0.04) | -0.07 [-0.17, +0.03] (-0.10 / -0.04) | -0.11 [-0.31, +0.08] (-0.08 / -0.14) | -0.05 [-0.13, +0.03] (-0.09 / -0.02) |
| Josephine Bowl | 2 | heard | 52 | -0.22 [-0.35, -0.10]* (-0.20 / -0.24) | -0.22 [-0.34, -0.11]* (-0.22 / -0.22) | -0.02 [-0.48, +0.43] (-0.03 / -0.00) | -0.07 [-0.18, +0.04] (-0.11 / -0.03) |
| Josephine Bowl | 3 | heard | 34 | -0.02 [-0.14, +0.11] (-0.06 / +0.02) | -0.09 [-0.21, +0.04] (-0.12 / -0.06) | -0.14 [-0.34, +0.04] (-0.11 / -0.18) | -0.07 [-0.16, +0.01] (-0.14 / -0.01) |
| Mount Brown | 2 | saw | 39 | -0.15 [-0.32, +0.06] (-0.32 / +0.02) | -0.18 [-0.27, -0.10]* (-0.24 / -0.12) | -0.00 [-0.12, +0.10] (+0.08 / -0.08) | -0.11 [-0.16, -0.05]* (-0.12 / -0.09) |
| Mount Brown | 3 | saw | 42 | -0.21 [-0.34, -0.08]* (-0.22 / -0.20) | -0.21 [-0.33, -0.10]* (-0.20 / -0.22) | +0.02 [-0.08, +0.13] (+0.02 / +0.03) | -0.06 [-0.14, +0.01] (-0.07 / -0.06) |
| Mount Brown | 2 | marks | 56 | -0.47 [-0.67, -0.27]* (-0.70 / -0.24) | -0.48 [-0.66, -0.31]* (-0.66 / -0.30) | -0.10 [-0.23, +0.02] (-0.10 / -0.11) | -0.17 [-0.28, -0.05]* (-0.26 / -0.07) |
| Mount Brown | 3 | marks | 65 | -0.61 [-0.83, -0.40]* (-0.62 / -0.60) | -0.62 [-0.84, -0.42]* (-0.60 / -0.64) | +0.06 [-0.06, +0.18] (+0.03 / +0.09) | -0.25 [-0.37, -0.13]* (-0.27 / -0.22) |
| Mount Brown | 2 | heard | 58 | -0.41 [-0.62, -0.20]* (-0.70 / -0.12) | -0.48 [-0.66, -0.32]* (-0.68 / -0.28) | -0.06 [-0.22, +0.10] (-0.04 / -0.08) | -0.15 [-0.27, -0.02]* (-0.26 / -0.04) |
| Mount Brown | 3 | heard | 68 | -0.65 [-0.87, -0.44]* (-0.64 / -0.66) | -0.62 [-0.84, -0.42]* (-0.60 / -0.64) | +0.00 [-0.14, +0.14] (-0.01 / +0.02) | -0.25 [-0.38, -0.13]* (-0.28 / -0.22) |
| Piegan Shoulder | 2 | saw | 1 | +0.01 [+0.00, +0.03] (+0.00 / +0.02) | 0 | 0 | -0.01 [-0.02, +0.00] (+0.00 / -0.01) |
| Piegan Shoulder | 3 | saw | 0 | 0 | 0 | 0 | 0 |
| Piegan Shoulder | 2 | marks | 8 | +0.02 [+0.00, +0.05] (+0.02 / +0.02) | 0 | +0.01 [+0.00, +0.03] (+0.02 / +0.00) | -0.01 [-0.02, -0.00]* (-0.00 / -0.01) |
| Piegan Shoulder | 3 | marks | 6 | +0.01 [+0.00, +0.03] (+0.02 / +0.00) | 0 | +0.00 [-0.01, +0.01] (-0.01 / +0.01) | +0.00 [-0.00, +0.01] (-0.00 / +0.01) |
| Piegan Shoulder | 2 | heard | 9 | +0.02 [+0.00, +0.05] (+0.02 / +0.02) | 0 | +0.01 [+0.00, +0.03] (+0.02 / +0.00) | -0.01 [-0.02, -0.00]* (-0.00 / -0.01) |
| Piegan Shoulder | 3 | heard | 6 | +0.01 [+0.00, +0.03] (+0.02 / +0.00) | 0 | +0.00 [-0.01, +0.01] (-0.01 / +0.01) | +0.00 [-0.00, +0.01] (-0.00 / +0.01) |
| Rising Wolf | 2 | saw | 100 | -1.45 [-1.95, -0.95]* (-1.82 / -1.08) | -1.43 [-1.91, -0.94]* (-1.80 / -1.06) | -0.21 [-1.09, +0.62] (-0.62 / +0.20) | -0.33 [-0.54, -0.12]* (-0.34 / -0.32) |
| Rising Wolf | 3 | saw | 99 | -0.80 [-1.26, -0.37]* (-0.76 / -0.84) | -0.84 [-1.27, -0.45]* (-0.86 / -0.82) | +0.64 [-0.01, +1.33] (+0.60 / +0.69) | -0.32 [-0.51, -0.12]* (-0.32 / -0.31) |
| Rising Wolf | 2 | marks (falls) | 100 | -3.25 [-3.75, -2.74]* (-3.62 / -2.88) | -3.29 [-3.78, -2.79]* (-3.56 / -3.02) | +0.38 [-0.66, +1.40] (-0.24 / +1.01) | -0.88 [-1.13, -0.63]* (-0.96 / -0.80) |
| Rising Wolf | 3 | marks (falls) | 100 | -3.04 [-3.59, -2.51]* (-3.00 / -3.08) | -3.16 [-3.71, -2.65]* (-3.24 / -3.08) | +0.89 [+0.19, +1.62]* (+0.92 / +0.87) | -0.98 [-1.21, -0.74]* (-1.00 / -0.95) |
| Rising Wolf | 2 | heard (falls) | 100 | -4.27 [-4.81, -3.71]* (-4.46 / -4.08) | -4.37 [-4.90, -3.82]* (-4.46 / -4.28) | +0.34 [-0.69, +1.39] (-0.32 / +1.01) | -1.04 [-1.29, -0.77]* (-1.23 / -0.84) |
| Rising Wolf | 3 | heard (falls) | 100 | -4.04 [-4.56, -3.55]* (-4.10 / -3.98) | -4.07 [-4.58, -3.60]* (-4.20 / -3.94) | +0.64 [-0.13, +1.48] (+0.43 / +0.86) | -1.05 [-1.27, -0.82]* (-1.18 / -0.91) |
| Garden Wall | 2 | saw | 48 | -0.05 [-0.19, +0.08] (+0.18 / -0.28) | -0.03 [-0.15, +0.08] (+0.14 / -0.20) | -0.16 [-0.49, +0.10] (-0.03 / -0.29) | -0.10 [-0.27, +0.06] (-0.00 / -0.20) |
| Garden Wall | 3 | saw | 32 | -0.05 [-0.16, +0.05] (+0.00 / -0.10) | -0.01 [-0.10, +0.08] (+0.00 / -0.02) | +0.06 [-0.09, +0.23] (-0.02 / +0.13) | -0.05 [-0.15, +0.04] (-0.13 / +0.04) |
| Garden Wall | 2 | marks (falls) | 57 | -0.27 [-0.46, -0.10]* (-0.12 / -0.42) | -0.23 [-0.40, -0.08]* (-0.10 / -0.36) | -0.09 [-0.48, +0.25] (+0.01 / -0.19) | -0.17 [-0.38, +0.03] (-0.10 / -0.24) |
| Garden Wall | 3 | marks (falls) | 44 | -0.17 [-0.31, -0.04]* (-0.08 / -0.26) | -0.12 [-0.22, -0.02]* (-0.06 / -0.18) | +0.07 [-0.09, +0.25] (+0.13 / +0.02) | -0.08 [-0.18, +0.02] (-0.15 / -0.01) |
| Garden Wall | 2 | heard (falls) | 60 | -0.22 [-0.42, -0.02]* (-0.10 / -0.34) | -0.20 [-0.37, -0.04]* (-0.12 / -0.28) | -0.04 [-0.44, +0.36] (-0.00 / -0.08) | -0.16 [-0.37, +0.03] (-0.16 / -0.17) |
| Garden Wall | 3 | heard (falls) | 44 | -0.23 [-0.37, -0.10]* (-0.14 / -0.32) | -0.16 [-0.27, -0.06]* (-0.08 / -0.24) | +0.06 [-0.09, +0.22] (+0.14 / -0.01) | -0.16 [-0.27, -0.06]* (-0.20 / -0.11) |
| Numa Woods | 2 | saw (falls) | 0 | 0 | 0 | 0 | 0 |
| Numa Woods | 3 | saw (falls) | 0 | 0 | 0 | 0 | 0 |

Reading, with both rule sets pooled (section 5):

- **Clear at `saw`:** Rising Wolf, Mount Brown, Iceberg Lake, each with the same sign in both blocks. Taken singly, rules 2 on Mount Brown and Iceberg Lake is clear for tree falls but not for all falls.
- **Clear only at `marks` or `heard`:** Garden Wall in both rule sets. Josephine Bowl under rules 2 only; under rules 3 all falls do not move (+0.00 and -0.02), because knockdowns rise by 0.07*.
- **None:** Piegan Shoulder (tree falls do not change at any level), Numa Woods at `saw`, and the seven courses without trees.
- Finish follows: at `saw` -0.32 s on Rising Wolf, -0.09 s on Mount Brown, -0.04 s on Iceberg Lake; at `marks` -0.93, -0.21 and -0.08 s.
- No level costs overtakes clear of zero on any course.

## 4. Against the control

### The mind

"Heats" is how many of 100 differ from the control. Rising Wolf and Garden Wall use `teach-strikes`.

| Course | Rules | Heats | Falls, mind / control | Ratio | Overtakes/km, mind / control | Ratio | Finish, s | Over a line |
|---|---|---|---|---|---|---|---|---|
| Bowman Lake | 2 | 39 | 8.76 / 8.64 | 1.014 [0.936, 1.106] (1.071 / 0.966) | 25.16 / 25.13 | 1.001 [0.994, 1.009] (0.997 / 1.006) | +0.02 [-0.12, +0.16] (+0.10 / -0.07) | - |
| Bowman Lake | 3 | 40 | 8.20 / 7.95 | 1.031 [0.979, 1.089] (1.038 / 1.025) | 26.46 / 26.45 | 1.000 [0.992, 1.008] (1.000 / 1.001) | +0.03 [-0.04, +0.10] (+0.02 / +0.04) | - |
| Hidden Lake | 2 | 15 | 4.80 / 4.81 | 0.998 [0.989, 1.007] (0.996 / 1.000) | 25.72 / 25.73 | 1.000 [0.996, 1.003] (0.999 / 1.000) | -0.01 [-0.03, +0.01] (-0.02 / -0.00) | - |
| Hidden Lake | 3 | 5 | 4.53 / 4.52 | 1.002 [1.000, 1.007] (1.000 / 1.004) | 28.72 / 28.72 | 1.000 [1.000, 1.001] (1.000 / 1.000) | +0.00 [-0.00, +0.00] (-0.00 / +0.00) | - |
| Iceberg Lake | 2 | 57 | 4.50 / 4.64 | 0.970 [0.941, 0.998] (0.991 / 0.950) | 28.38 / 28.27 | 1.004 [0.995, 1.013] (1.002 / 1.005) | -0.05 [-0.14, +0.04] (-0.01 / -0.08) | - |
| Iceberg Lake | 3 | 57 | 4.69 / 4.74 | 0.989 [0.966, 1.017] (0.988 / 0.991) | 29.38 / 29.20 | 1.006 [0.996, 1.016] (1.012 / 1.000) | +0.00 [-0.07, +0.07] (+0.01 / -0.01) | - |
| Josephine Bowl | 2 | 83 | 4.67 / 4.68 | 0.998 [0.954, 1.041] (1.012 / 0.982) | 35.47 / 35.34 | 1.004 [0.985, 1.021] (1.011 / 0.997) | -0.02 [-0.20, +0.16] (-0.01 / -0.03) | - |
| Josephine Bowl | 3 | 69 | 4.14 / 4.12 | 1.005 [0.975, 1.036] (1.005 / 1.005) | 36.10 / 36.35 | 0.993 [0.981, 1.004] (0.989 / 0.998) | -0.06 [-0.20, +0.09] (-0.02 / -0.09) | - |
| Many Glacier | 2 | 21 | 5.25 / 5.23 | 1.004 [0.992, 1.019] (1.008 / 1.000) | 24.24 / 24.26 | 0.999 [0.997, 1.002] (1.000 / 0.999) | +0.02 [-0.01, +0.05] (+0.02 / +0.01) | - |
| Many Glacier | 3 | 19 | 5.26 / 5.27 | 0.998 [0.988, 1.008] (1.004 / 0.993) | 25.08 / 25.11 | 0.999 [0.992, 1.005] (1.004 / 0.995) | +0.00 [-0.03, +0.04] (+0.02 / -0.02) | - |
| Mount Brown | 2 | 85 | 7.76 / 8.01 | 0.969 [0.898, 1.047] (0.991 / 0.939) | 24.75 / 24.37 | 1.016 [0.999, 1.034] (1.014 / 1.017) | -0.14 [-0.39, +0.11] (+0.03 / -0.30) | - |
| Mount Brown | 3 | 90 | 8.43 / 9.10 | 0.926 [0.860, 0.997] (0.914 / 0.937) | 25.53 / 25.53 | 1.000 [0.981, 1.016] (1.005 / 0.994) | -0.33 [-0.59, -0.08]* (-0.39 / -0.27) | - |
| Piegan Shoulder | 2 | 45 | 4.90 / 4.86 | 1.008 [0.998, 1.021] (1.009 / 1.008) | 24.25 / 24.51 | 0.989 [0.978, 0.999] (0.988 / 0.991) | -0.06 [-0.20, +0.06] (-0.09 / -0.04) | - |
| Piegan Shoulder | 3 | 42 | 4.66 / 4.65 | 1.002 [0.990, 1.016] (1.009 / 0.996) | 24.32 / 24.38 | 0.998 [0.990, 1.004] (0.999 / 0.996) | +0.03 [-0.02, +0.08] (+0.04 / +0.01) | - |
| Reynolds Creek | 2 | 36 | 11.83 / 11.82 | 1.001 [0.968, 1.037] (0.980 / 1.019) | 21.84 / 21.96 | 0.995 [0.983, 1.006] (0.993 / 0.996) | +0.06 [-0.03, +0.15] (-0.01 / +0.13) | - |
| Reynolds Creek | 3 | 35 | 12.92 / 12.97 | 0.996 [0.983, 1.008] (0.993 / 1.000) | 22.02 / 21.97 | 1.002 [0.996, 1.009] (1.007 / 0.997) | +0.04 [+0.01, +0.08]* (+0.08 / -0.00) | - |
| Two Medicine | 2 | 31 | 7.63 / 7.86 | 0.971 [0.916, 1.036] (1.043 / 0.914) | 23.63 / 23.60 | 1.001 [0.993, 1.010] (1.004 / 0.999) | +0.02 [-0.06, +0.11] (+0.08 / -0.04) | - |
| Two Medicine | 3 | 30 | 7.69 / 7.19 | 1.070 [1.014, 1.135] (1.028 / 1.110) | 24.43 / 24.30 | 1.006 [1.000, 1.012] (1.001 / 1.010) | +0.06 [-0.00, +0.13] (+0.00 / +0.12) | **over the falls line** |
| Logan Pass | 2 | 15 | 4.24 / 4.26 | 0.995 [0.981, 1.010] (0.991 / 1.000) | 24.80 / 24.84 | 0.998 [0.996, 1.000] (0.996 / 1.000) | +0.00 [-0.02, +0.02] (+0.01 / -0.01) | - |
| Logan Pass | 3 | 16 | 4.20 / 4.20 | 1.000 [0.988, 1.012] (0.991 / 1.010) | 26.46 / 26.50 | 0.998 [0.994, 1.001] (0.997 / 0.999) | +0.02 [+0.00, +0.04]* (+0.03 / +0.01) | - |
| Rising Wolf | 2 | 100 | 11.47 / 13.00 | 0.882 [0.843, 0.921] (0.827 / 0.940) | 36.61 / 37.15 | 0.985 [0.957, 1.014] (0.979 / 0.992) | -0.42 [-0.67, -0.19]* (-0.42 / -0.43) | - |
| Rising Wolf | 3 | 100 | 11.29 / 12.01 | 0.940 [0.903, 0.977] (0.942 / 0.938) | 38.38 / 38.26 | 1.003 [0.981, 1.026] (1.005 / 1.001) | -0.29 [-0.49, -0.08]* (-0.37 / -0.20) | - |
| Lake McDonald | 2 | 58 | 4.57 / 4.58 | 0.998 [0.964, 1.031] (1.004 / 0.990) | 21.19 / 21.18 | 1.001 [0.988, 1.013] (1.001 / 1.000) | +0.03 [-0.06, +0.14] (-0.00 / +0.07) | - |
| Lake McDonald | 3 | 53 | 4.66 / 4.58 | 1.017 [0.987, 1.050] (1.027 / 1.005) | 21.86 / 22.02 | 0.993 [0.984, 1.002] (0.997 / 0.988) | +0.01 [-0.04, +0.07] (+0.01 / +0.02) | - |
| Garden Wall | 2 | 91 | 3.77 / 3.63 | 1.039 [0.978, 1.104] (1.056 / 1.022) | 23.84 / 23.50 | 1.015 [0.989, 1.043] (1.031 / 0.999) | -0.10 [-0.33, +0.12] (-0.12 / -0.09) | - |
| Garden Wall | 3 | 81 | 3.30 / 3.44 | 0.959 [0.882, 1.036] (0.933 / 0.988) | 24.69 / 24.40 | 1.012 [0.995, 1.031] (1.012 / 1.013) | -0.12 [-0.30, +0.06] (-0.19 / -0.05) | - |
| Numa Woods | 2 | 64 | 2.78 / 2.76 | 1.007 [0.965, 1.049] (1.008 / 1.007) | 28.30 / 28.45 | 0.995 [0.982, 1.009] (0.994 / 0.995) | +0.06 [-0.04, +0.17] (+0.08 / +0.05) | - |
| Numa Woods | 3 | 53 | 2.49 / 2.53 | 0.984 [0.945, 1.027] (0.992 / 0.977) | 28.61 / 28.41 | 1.007 [0.998, 1.018] (1.011 / 1.004) | -0.04 [-0.15, +0.07] (-0.05 / -0.03) | - |

### The quiet mind (feelings and recover only)

| Course | Rules | Heats | Falls, quiet / control | Ratio | Overtakes/km, quiet / control | Ratio | Finish, s | Over a line |
|---|---|---|---|---|---|---|---|---|
| Bowman Lake | 2 | 39 | 8.76 / 8.64 | 1.014 [0.936, 1.106] (1.071 / 0.966) | 25.16 / 25.13 | 1.001 [0.994, 1.009] (0.997 / 1.006) | +0.02 [-0.12, +0.16] (+0.10 / -0.07) | - |
| Bowman Lake | 3 | 40 | 8.20 / 7.95 | 1.031 [0.979, 1.089] (1.038 / 1.025) | 26.46 / 26.45 | 1.000 [0.992, 1.008] (1.000 / 1.001) | +0.03 [-0.04, +0.10] (+0.02 / +0.04) | - |
| Hidden Lake | 2 | 15 | 4.80 / 4.81 | 0.998 [0.989, 1.007] (0.996 / 1.000) | 25.72 / 25.73 | 1.000 [0.996, 1.003] (0.999 / 1.000) | -0.01 [-0.03, +0.01] (-0.02 / -0.00) | - |
| Hidden Lake | 3 | 5 | 4.53 / 4.52 | 1.002 [1.000, 1.007] (1.000 / 1.004) | 28.72 / 28.72 | 1.000 [1.000, 1.001] (1.000 / 1.000) | +0.00 [-0.00, +0.00] (-0.00 / +0.00) | - |
| Iceberg Lake | 2 | 45 | 4.59 / 4.64 | 0.989 [0.960, 1.019] (1.000 / 0.979) | 28.39 / 28.27 | 1.004 [0.996, 1.013] (1.004 / 1.005) | -0.01 [-0.10, +0.08] (+0.00 / -0.02) | - |
| Iceberg Lake | 3 | 40 | 4.84 / 4.74 | 1.021 [1.002, 1.047] (1.025 / 1.017) | 29.27 / 29.20 | 1.002 [0.992, 1.011] (1.007 / 0.998) | +0.04 [-0.03, +0.11] (+0.05 / +0.02) | - |
| Josephine Bowl | 2 | 71 | 4.75 / 4.68 | 1.015 [0.972, 1.056] (1.033 / 0.996) | 35.63 / 35.34 | 1.008 [0.993, 1.022] (1.013 / 1.003) | -0.03 [-0.21, +0.15] (+0.05 / -0.11) | - |
| Josephine Bowl | 3 | 65 | 4.15 / 4.12 | 1.007 [0.979, 1.036] (1.009 / 1.005) | 36.18 / 36.35 | 0.995 [0.984, 1.006] (0.993 / 0.998) | -0.02 [-0.16, +0.12] (+0.07 / -0.10) | - |
| Many Glacier | 2 | 21 | 5.25 / 5.23 | 1.004 [0.992, 1.019] (1.008 / 1.000) | 24.24 / 24.26 | 0.999 [0.997, 1.002] (1.000 / 0.999) | +0.02 [-0.01, +0.05] (+0.02 / +0.01) | - |
| Many Glacier | 3 | 19 | 5.26 / 5.27 | 0.998 [0.988, 1.008] (1.004 / 0.993) | 25.08 / 25.11 | 0.999 [0.992, 1.005] (1.004 / 0.995) | +0.00 [-0.03, +0.04] (+0.02 / -0.02) | - |
| Mount Brown | 2 | 77 | 7.91 / 8.01 | 0.988 [0.917, 1.064] (1.026 / 0.936) | 24.75 / 24.37 | 1.016 [0.999, 1.034] (1.011 / 1.020) | -0.03 [-0.29, +0.22] (+0.15 / -0.21) | - |
| Mount Brown | 3 | 82 | 8.64 / 9.10 | 0.949 [0.884, 1.019] (0.940 / 0.957) | 25.50 / 25.53 | 0.999 [0.980, 1.015] (1.004 / 0.993) | -0.26 [-0.52, -0.03]* (-0.32 / -0.21) | - |
| Piegan Shoulder | 2 | 45 | 4.89 / 4.86 | 1.006 [0.996, 1.018] (1.009 / 1.004) | 24.25 / 24.51 | 0.989 [0.978, 0.999] (0.988 / 0.991) | -0.06 [-0.20, +0.06] (-0.09 / -0.03) | - |
| Piegan Shoulder | 3 | 42 | 4.66 / 4.65 | 1.002 [0.990, 1.016] (1.009 / 0.996) | 24.32 / 24.38 | 0.998 [0.990, 1.004] (0.999 / 0.996) | +0.03 [-0.02, +0.08] (+0.04 / +0.01) | - |
| Reynolds Creek | 2 | 36 | 11.83 / 11.82 | 1.001 [0.968, 1.037] (0.980 / 1.019) | 21.84 / 21.96 | 0.995 [0.983, 1.006] (0.993 / 0.996) | +0.06 [-0.03, +0.15] (-0.01 / +0.13) | - |
| Reynolds Creek | 3 | 35 | 12.92 / 12.97 | 0.996 [0.983, 1.008] (0.993 / 1.000) | 22.02 / 21.97 | 1.002 [0.996, 1.009] (1.007 / 0.997) | +0.04 [+0.01, +0.08]* (+0.08 / -0.00) | - |
| Two Medicine | 2 | 31 | 7.63 / 7.86 | 0.971 [0.916, 1.036] (1.043 / 0.914) | 23.63 / 23.60 | 1.001 [0.993, 1.010] (1.004 / 0.999) | +0.02 [-0.06, +0.11] (+0.08 / -0.04) | - |
| Two Medicine | 3 | 30 | 7.69 / 7.19 | 1.070 [1.014, 1.135] (1.028 / 1.110) | 24.43 / 24.30 | 1.006 [1.000, 1.012] (1.001 / 1.010) | +0.06 [-0.00, +0.13] (+0.00 / +0.12) | **over the falls line** |
| Logan Pass | 2 | 15 | 4.24 / 4.26 | 0.995 [0.981, 1.010] (0.991 / 1.000) | 24.80 / 24.84 | 0.998 [0.996, 1.000] (0.996 / 1.000) | +0.00 [-0.02, +0.02] (+0.01 / -0.01) | - |
| Logan Pass | 3 | 16 | 4.20 / 4.20 | 1.000 [0.988, 1.012] (0.991 / 1.010) | 26.46 / 26.50 | 0.998 [0.994, 1.001] (0.997 / 0.999) | +0.02 [+0.00, +0.04]* (+0.03 / +0.01) | - |
| Rising Wolf | 2 | 82 | 12.92 / 13.00 | 0.994 [0.967, 1.018] (0.964 / 1.025) | 36.82 / 37.15 | 0.991 [0.970, 1.010] (0.995 / 0.987) | -0.09 [-0.27, +0.06] (-0.08 / -0.10) | - |
| Rising Wolf | 3 | 79 | 12.09 / 12.01 | 1.007 [0.989, 1.024] (1.007 / 1.007) | 37.74 / 38.26 | 0.986 [0.972, 0.999] (0.989 / 0.983) | +0.03 [-0.06, +0.14] (-0.04 / +0.10) | - |
| Lake McDonald | 2 | 58 | 4.57 / 4.58 | 0.998 [0.964, 1.031] (1.004 / 0.990) | 21.19 / 21.18 | 1.001 [0.988, 1.013] (1.001 / 1.000) | +0.03 [-0.06, +0.14] (-0.00 / +0.07) | - |
| Lake McDonald | 3 | 53 | 4.66 / 4.58 | 1.017 [0.987, 1.050] (1.027 / 1.005) | 21.86 / 22.02 | 0.993 [0.984, 1.002] (0.997 / 0.988) | +0.01 [-0.04, +0.07] (+0.01 / +0.02) | - |
| Garden Wall | 2 | 80 | 3.82 / 3.63 | 1.052 [0.992, 1.119] (1.006 / 1.098) | 24.00 / 23.50 | 1.021 [0.999, 1.049] (1.032 / 1.011) | -0.00 [-0.21, +0.20] (-0.11 / +0.11) | **over the falls line** |
| Garden Wall | 3 | 72 | 3.35 / 3.44 | 0.974 [0.898, 1.050] (0.933 / 1.018) | 24.64 / 24.40 | 1.010 [0.994, 1.028] (1.012 / 1.007) | -0.07 [-0.25, +0.11] (-0.05 / -0.08) | - |
| Numa Woods | 2 | 64 | 2.78 / 2.76 | 1.007 [0.965, 1.049] (1.008 / 1.007) | 28.30 / 28.45 | 0.995 [0.982, 1.009] (0.994 / 0.995) | +0.06 [-0.04, +0.17] (+0.08 / +0.05) | - |
| Numa Woods | 3 | 53 | 2.49 / 2.53 | 0.984 [0.945, 1.027] (0.992 / 0.977) | 28.61 / 28.41 | 1.007 [0.998, 1.018] (1.011 / 1.004) | -0.04 [-0.15, +0.07] (-0.05 / -0.03) | - |

- **No miss in the 18 census cells or in the ten older ones**, for either mind.
- **Two Medicine, rules 3, falls:** over the line for both minds, which are the same mind there. Blocks 1.028 / 1.110. The mind differs from the control in falls in 11 of 100 heats; seven heats have 3 to 12 more falls. In those, a rider falls again and again in the last fork. The control has 28 such stuck riders, the mind 35. Under rules 2 it is the other way, 39 against 33, and the ratio is 0.971. Pooled it is 1.018. This looks like luck in which rider gets stuck, but 11 heats cannot prove that.
- **Garden Wall, rules 2, falls:** the quiet mind is at 1.052 [0.992, 1.119]; the mind at 1.039. The earlier analysis had 1.061 unpaced [read].
- Overtakes are never under 0.98 in any cell.
- Over all 28 cells the quiet mind averages 1.003 [0.995, 1.012] of the control's falls and 1.001 [0.998, 1.003] of its overtakes. In general it is level.

## 5. All 14 courses, for the pull request

Tree falls a heat in the control. Falls saved a heat are against the quiet mind, both rule sets pooled; positive is good.

| Course | Trees that can be hit | Tree falls, rules 2 | Rules 3 | Saved at `saw` | Saved at `marks` | Saved at `heard` | Trees struck |
|---|---|---|---|---|---|---|---|
| Rising Wolf | 32 | 10.76 | 9.80 | 1.12 [0.81, 1.45]* | 3.15 [2.76, 3.54]* (falls) | 4.16 [3.79, 4.53]* (falls) | often |
| Iceberg Lake | 7 | 1.88 | 2.01 | 0.12 [0.07, 0.17]* | 0.34 [0.23, 0.45]* | 0.41 [0.29, 0.52]* | often |
| Mount Brown | 27 | 1.44 | 1.68 | 0.18 [0.06, 0.29]* | 0.54 [0.38, 0.70]* | 0.53 [0.36, 0.70]* | often |
| Garden Wall | 22 | 1.53 | 1.38 | 0.05 [-0.04, 0.14] | 0.22 [0.11, 0.34]* (falls) | 0.23 [0.10, 0.35]* (falls) | often |
| Josephine Bowl | 17 | 1.37 | 0.96 | 0.04 [-0.01, 0.10] | 0.10 [0.03, 0.17]* | 0.12 [0.04, 0.20]* | often |
| Piegan Shoulder | 7 | 0.14 | 0.05 | -0.01 [-0.01, 0.00] | -0.01 [-0.04, 0.00] | -0.01 [-0.04, 0.00] | sometimes |
| Numa Woods | 12 | 0.03 | 0.02 | 0 (falls) | not raced | not raced | sometimes |
| Bowman Lake | 0 | 0.00 | 0.00 | 0 (no tree) | 0 (no tree) | 0 (no tree) | never |
| Hidden Lake | 0 | 0.00 | 0.00 | 0 (no tree) | 0 (no tree) | 0 (no tree) | never |
| Many Glacier | 0 | 0.00 | 0.00 | 0 (no tree) | 0 (no tree) | 0 (no tree) | never |
| Reynolds Creek | 0 | 0.00 | 0.00 | 0 (no tree) | 0 (no tree) | 0 (no tree) | never |
| Two Medicine | 0 | 0.00 | 0.00 | 0 (no tree) | 0 (no tree) | 0 (no tree) | never |
| Logan Pass | 0 | 0.00 | 0.00 | 0 (no tree) | 0 (no tree) | 0 (no tree) | never |
| Lake McDonald | 0 | 0.00 | 0.00 | 0 (no tree) | 0 (no tree) | 0 (no tree) | never |

Thresholds, on the mean of the two rule sets: **often** = at least 1 tree fall a heat; **sometimes** = some, but under 1; **never** = none in 200 heats. I set them after seeing the data, but there is a wide gap (1.17 to 0.10), so any line between gives the same table. "Often" covers a tenfold range: Rising Wolf stands alone. "Sometimes" on Piegan Shoulder and Numa Woods means 19 and 5 falls in 200 heats.

"(falls)" = taught by falls, see "How to read". "No tree" = the course's list of trees is empty, so the zero is by construction; the races agree. On Logan Pass and Lake McDonald only `saw` was raced.

## 6. Which courses belong in the final measurement?

### What each course costs

Chance that a cell passes both marks at 400 seeds, by drawing 400 seeds from the 100, 6,000 times [estimate]. "Level" shifts the mind to exactly the control's figures. "As measured" takes the ratio as true. "Uncertain" also draws the true ratio from its own spread, which is the honest one for planning. Half-widths are of the 95% interval.

| Course | Rules | Falls half-width, 100 / 400 seeds | Overtakes half-width, 100 / 400 | Level: falls, overtakes, both | As measured | Uncertain |
|---|---|---|---|---|---|---|
| bowman-lake | 2 | 0.086 / 0.042 | 0.007 / 0.004 | 0.988, 1.000, 0.988 | 0.947 | 0.771 |
| bowman-lake | 3 | 0.053 / 0.027 | 0.008 / 0.004 | 1.000, 1.000, 1.000 | 0.905 | 0.730 |
| hidden-lake | 2 | 0.009 / 0.004 | 0.003 / 0.002 | 1.000, 1.000, 1.000 | 1.000 | 1.000 |
| hidden-lake | 3 | 0.003 / 0.002 | 0.000 / 0.000 | 1.000, 1.000, 1.000 | 1.000 | 1.000 |
| iceberg-lake | 2 | 0.030 / 0.014 | 0.009 / 0.004 | 1.000, 1.000, 1.000 | 1.000 | 1.000 |
| iceberg-lake | 3 | 0.026 / 0.013 | 0.010 / 0.005 | 1.000, 1.000, 1.000 | 1.000 | 1.000 |
| josephine-bowl | 2 | 0.043 / 0.022 | 0.018 / 0.009 | 1.000, 1.000, 1.000 | 1.000 | 0.980 |
| josephine-bowl | 3 | 0.030 / 0.015 | 0.012 / 0.006 | 1.000, 1.000, 1.000 | 1.000 | 0.995 |
| many-glacier | 2 | 0.014 / 0.007 | 0.002 / 0.001 | 1.000, 1.000, 1.000 | 1.000 | 1.000 |
| many-glacier | 3 | 0.010 / 0.005 | 0.006 / 0.003 | 1.000, 1.000, 1.000 | 1.000 | 1.000 |
| mount-brown | 2 | 0.074 / 0.037 | 0.017 / 0.009 | 0.992, 1.000, 0.992 | 1.000 | 0.967 |
| mount-brown | 3 | 0.067 / 0.033 | 0.018 / 0.009 | 0.996, 1.000, 0.996 | 1.000 | 0.999 |
| piegan-shoulder | 2 | 0.011 / 0.006 | 0.010 / 0.005 | 1.000, 1.000, 1.000 | 1.000 | 1.000 |
| piegan-shoulder | 3 | 0.013 / 0.006 | 0.007 / 0.004 | 1.000, 1.000, 1.000 | 1.000 | 1.000 |
| reynolds-creek | 2 | 0.033 / 0.017 | 0.012 / 0.006 | 1.000, 1.000, 1.000 | 1.000 | 0.992 |
| reynolds-creek | 3 | 0.012 / 0.006 | 0.006 / 0.003 | 1.000, 1.000, 1.000 | 1.000 | 1.000 |
| two-medicine | 2 | 0.059 / 0.030 | 0.009 / 0.004 | 0.999, 1.000, 0.999 | 1.000 | 0.985 |
| two-medicine | 3 | 0.061 / 0.031 | 0.006 / 0.003 | 0.999, 1.000, 0.999 | 0.100 | 0.297 |
| logan-pass | 2 | 0.014 / 0.007 | 0.002 / 0.001 | 1.000, 1.000, 1.000 | 1.000 | 1.000 |
| logan-pass | 3 | 0.012 / 0.006 | 0.003 / 0.002 | 1.000, 1.000, 1.000 | 1.000 | 1.000 |
| rising-wolf | 2 | 0.038 / 0.020 | 0.029 / 0.015 | 1.000, 1.000, 1.000 | 1.000 | 0.984 |
| rising-wolf | 3 | 0.038 / 0.019 | 0.023 / 0.011 | 1.000, 1.000, 1.000 | 1.000 | 1.000 |
| lake-mcdonald | 2 | 0.034 / 0.016 | 0.012 / 0.006 | 1.000, 1.000, 1.000 | 1.000 | 0.994 |
| lake-mcdonald | 3 | 0.032 / 0.015 | 0.009 / 0.004 | 1.000, 1.000, 1.000 | 1.000 | 0.958 |
| garden-wall | 2 | 0.064 / 0.031 | 0.027 / 0.013 | 0.999, 1.000, 0.999 | 0.767 | 0.627 |
| garden-wall | 3 | 0.078 / 0.039 | 0.018 / 0.009 | 0.993, 1.000, 0.993 | 1.000 | 0.978 |
| numa-woods | 2 | 0.041 / 0.021 | 0.013 / 0.007 | 1.000, 1.000, 1.000 | 1.000 | 0.970 |
| numa-woods | 3 | 0.041 / 0.020 | 0.010 / 0.005 | 1.000, 1.000, 1.000 | 1.000 | 0.996 |

Joint chance over sets, same seeds in every cell:

| Set | Cells | Level | As measured | Uncertain |
|---|---|---|---|---|
| Rising Wolf, Mount Brown, Iceberg Lake | 6 | 0.99 | 1.00 | 0.95 |
| + Josephine Bowl | 8 | 0.99 | 1.00 | 0.93 |
| + Garden Wall | 10 | 0.98 | 0.77 | 0.57 |
| **+ Logan Pass, Lake McDonald, Numa Woods (recommended)** | 16 | **0.98** | **0.77** | **0.53** |
| the same without Garden Wall | 14 | 0.99 | 1.00 | 0.86 |
| today's five | 10 | 0.99 | 0.77 | 0.56 |
| today's five + Mount Brown, Iceberg Lake, Josephine Bowl, Two Medicine | 18 | 0.98 | 0.07 | 0.13 |
| all 14 | 28 | 0.97 | 0.06 | 0.07 |

- For a level mind an extra course costs at most about 1 point in 100 (Bowman Lake, Mount Brown and Garden Wall cost the most). Luck alone is a small risk.
- The real risk is a true ratio a little over 1. Two courses carry it: Garden Wall, rules 2, and Two Medicine, rules 3. Bowman Lake is next (rules 3 at 1.031, noisy).

### Recommendation

- **Where learning can show:** Rising Wolf, Mount Brown, Iceberg Lake. **Where it shows only with marks:** Garden Wall, Josephine Bowl. If the built mind learns at `saw` only, say beforehand that no effect is expected on these two.
- **Nothing to learn:** Logan Pass and Lake McDonald (no tree) and Numa Woods (trees, hardly ever struck).
- Keep Garden Wall although it is the main risk. The maintainer put it in the comparison set, and trees are struck there. Dropping it now would be choosing by result. The 400-seed verification of Garden Wall and Numa Woods that is under way should be read first.
- **Two Medicine:** the set follows a rule that does not look at ratios: the five courses where trees are struck often, plus the three no-effect courses already in the comparison. That leaves it out. But it is the one census course where the mind looks worse, so the pull request must give its figure and say it was not in the final run. Check it on 400 verification seeds first, as is being done for Garden Wall. If it stays over 1.05 there, feelings or recover cost something and that needs fixing, not leaving out.
- **Courses where the quiet mind looks unlike the control** (interval excludes 1): Two Medicine rules 3 (falls 1.070; overtakes 1.006), Iceberg Lake rules 3 (falls 1.021 [1.002, 1.047]), Rising Wolf rules 3 (overtakes 0.986 [0.972, 0.999]), Piegan Shoulder rules 2 (overtakes 0.989 [0.978, 0.999]). In 56 checks about three would do so by chance. Only the first is near a mark. Garden Wall rules 2 (falls 1.052) is over the line without excluding 1.

## Not verified

- Nothing unpaced or at 60 was raced on the nine census courses. If the final run has two pacings, cells double and the joint chances fall somewhat.
- The stand-in was raced, not the built mind that reads the graph. I found no verification report for this stand-in round (`holds3.md` is absent).
- Rising Wolf and Garden Wall at `marks` and `heard` with teaching by strikes; Numa Woods at `marks` and `heard`; Logan Pass and Lake McDonald at `marks` and `heard`.
- Trunk places come from where a rider fell, not where it struck; the strikes are not in the rows. A rider hit in the air falls further on. On Rising Wolf 126 of 2,056 falls are 4 to 6 m from the nearest trunk; elsewhere 5 are more than 4 m off, at most 9 m. Shares by place are therefore close, not exact.
- That Two Medicine is luck. I read places in the rows and traced no heat.
- The chances at 400 seeds rest on 100 seeds. Where few heats differ (Two Medicine 30 or 31, Hidden Lake 5 or 15) the bootstrap may be too sure.
- Finish is the field's mean; the rows have no finish time or place per rider.

## Commands

In `<scratch>/p1b/an-census-work/`: `node extract.mjs` (reads the cells, the course trees and forks; races nothing), then `python3 -I q12.py`, `python3 -I q34.py`, `python3 -I q6.py`, `node stuck.mjs`, and `python3 -I mk.py` (writes this file from `report.tpl`). Outputs are saved beside them as `.out`.
