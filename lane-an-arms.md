# Analysis A: what each feature changes (exp-arms-1, run 51236797490, commit 6da3eeb)

## Outcome in ten lines

1. All 15 cells arrived and were read: 12 race cells (100 seeds per rule set, pacing and course) and 3 frame cells. Nothing is missing.
2. **The 60-frame cells are copies of the unpaced cells**: all 3,000 mind and arm heats are the same race. So there are 12 distinct cells, not 18, and only two pacings. A result "at both unpaced and 60" is one result.
3. **At risk (point estimate misses the mark), 4 of 12:** overtakes on Logan Pass, rules 2, at 60 (0.947) and at 30 (0.945); overtakes on Rising Wolf, rules 3, at 60 (0.944); falls on Lake McDonald, rules 2, at 30 (1.066). Every one of these intervals includes the mark.
4. **Steering on the planned route (`map`) is the only feature with a repeatable effect on falls.** It removes 2.2 to 2.9 falls per heat on Rising Wolf, nearly all against trees, in every cell and both blocks. It also closes up the field on Logan Pass.
5. **What a rider learned (`knowledge`) adds nothing measurable to that.** Its share of the falls saved on Rising Wolf is 1%, interval -15% to +15%. It does change one choice: about 0.2 more shortcuts per heat there.
6. **Payoffs show no benefit.** One clear falls result (rules 3, 30, Logan Pass, +0.38) is in the wrong direction and does not appear at 60 or in the older data.
7. **The shortcut trial works on Rising Wolf only.** It removes one shortcut per heat and adds 4 to 7 s of tow. Falls and overtakes do not move. On the other two courses it changed no heat at all.
8. **More turns at 30 changed no established result.** The one older lead for learning (rules 3, 30, Rising Wolf, -0.94 falls) is gone (+0.04).
9. **With steering off, the mind passes both marks as a point estimate in all 12 cells**, but on Rising Wolf its falls go back to the control's level. The fall saving is what steering buys.
10. All three frame cells pass. The repeat arm is identical in 1,200 of 1,200 paced heats, because paced cells no longer charge any engine time to a frame.

Labels: every number is **[run]** from the scripts named under "Commands" unless marked **[read]**.

## How to read the tables

- Ratios and differences are paired by seed. Intervals are 95% percentile bootstraps over 100 seeds, 10,000 draws. `*` marks an interval that excludes zero. "Blocks" gives seeds 1-50, then 51-100.
- "Mind minus arm" is feature on minus feature off. Negative falls are good. Positive overtakes are good.
- "Two distinct pacings" averages 60 and 30 per seed. "Three as run" is the pooling the brief asked for; it counts the 60 race twice.
- These are tuning seeds. Nothing here judges a mark.
- Seeds are shared across rule sets and pacings, so cells are not independent. Rules 2 and rules 3 have identical shortcut lists in the mind's 60 cells on all three courses, so shortcut results there are one result, not two.

### What a row holds, and finish time

- `falls`, `fallsByCause`: fall events, whole field. `overtakesPerKm`: overtake events over course length. `recoveryOvertakes`: overtakes where either rider fell or missed a gate in the last 5 s. `shortcuts`: forks taken. `shoves`, `towSeconds`: whole-field sums. `timeSpread`: standard deviation of finish times. `timeRange`: last minus first. `quality`: passes on snow, close passes, range passes, lead changes, gaps. **[read]** `scripts/relate/compare.mjs`, `race-quality.mjs`.
- **Mean finish time cannot be computed.** No row holds a finish time, only spreads and gaps. Finish position is held only as the winner's id. All riders in a column share one policy, so mean position would be the same in every column anyway.
- `turns`, `finished`, `records*`, `intents`, `reasons`, `laneChanges`, `pisteVetoes` count what the mind did inside. They are not used as evidence.

### Why 60 equals unpaced

At 60 a turn may start on every tick, as in an unpaced race. The harness now sets the engine's page time to zero (`mindEngine({ worker: true })` in `scripts/relate/minds-runner.mjs`, **[read]**), so the 2 ms frame budget never stops a turn. In the older data the two pacings differed in every heat. A paced cell now tests how often a turn may start. It does not test a slow engine.

Two more identity checks:
- The control is identical across pacings and identical to the older run, in all 100 seeds of all six rule-and-course pairs.
- The unpaced mind and all four arms are identical to the older run at 7329e1d on seeds 1 to 100. **The new information in this run is the 30 cells.** The unpaced and 60 columns repeat known races.

## 1. The mind against its control

Marks: falls ratio at most 1.05, overtakes ratio at least 0.95.

| rules | pacing | course | falls: mind | control | ratio [95%] | blocks | overtakes/km: mind | control | ratio [95%] | blocks | at risk |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced = 60 | Logan Pass | 4.11 | 4.26 | 0.965 [0.898, 1.037] | 0.943 / 0.986 | 23.52 | 24.84 | 0.947 [0.916, 0.978] | 0.979 / 0.917 | **overtakes** |
| 2 | unpaced = 60 | Rising Wolf | 10.32 | 13.00 | 0.794 [0.743, 0.850] | 0.812 / 0.774 | 35.51 | 37.15 | 0.956 [0.903, 1.014] | 0.880 / 1.036 |  |
| 2 | unpaced = 60 | Lake McDonald | 4.79 | 4.58 | 1.046 [0.977, 1.121] | 1.023 / 1.076 | 21.71 | 21.18 | 1.025 [0.989, 1.060] | 1.010 / 1.040 |  |
| 2 | 30 | Logan Pass | 4.20 | 4.26 | 0.986 [0.916, 1.060] | 0.972 / 1.000 | 23.48 | 24.84 | 0.945 [0.909, 0.981] | 0.991 / 0.901 | **overtakes** |
| 2 | 30 | Rising Wolf | 10.77 | 13.00 | 0.828 [0.780, 0.881] | 0.824 / 0.833 | 35.33 | 37.15 | 0.951 [0.899, 1.006] | 0.897 / 1.009 |  |
| 2 | 30 | Lake McDonald | 4.88 | 4.58 | 1.066 [0.975, 1.167] | 1.084 / 1.041 | 21.59 | 21.18 | 1.019 [0.987, 1.053] | 1.014 / 1.025 | **falls** |
| 3 | unpaced = 60 | Logan Pass | 4.19 | 4.20 | 0.998 [0.933, 1.065] | 0.940 / 1.059 | 26.45 | 26.50 | 0.998 [0.967, 1.031] | 1.006 / 0.990 |  |
| 3 | unpaced = 60 | Rising Wolf | 9.64 | 12.01 | 0.803 [0.749, 0.859] | 0.840 / 0.767 | 36.11 | 38.26 | 0.944 [0.901, 0.988] | 0.946 / 0.941 | **overtakes** |
| 3 | unpaced = 60 | Lake McDonald | 4.49 | 4.58 | 0.980 [0.913, 1.050] | 1.008 / 0.945 | 21.92 | 22.02 | 0.995 [0.972, 1.020] | 1.000 / 0.990 |  |
| 3 | 30 | Logan Pass | 4.35 | 4.20 | 1.036 [0.976, 1.099] | 1.037 / 1.034 | 26.21 | 26.50 | 0.989 [0.955, 1.024] | 1.012 / 0.965 |  |
| 3 | 30 | Rising Wolf | 9.49 | 12.01 | 0.790 [0.737, 0.845] | 0.840 / 0.743 | 36.46 | 38.26 | 0.953 [0.906, 1.002] | 0.944 / 0.962 |  |
| 3 | 30 | Lake McDonald | 4.62 | 4.58 | 1.009 [0.932, 1.094] | 1.012 / 1.005 | 21.94 | 22.02 | 0.996 [0.976, 1.017] | 0.997 / 0.995 |  |

- Counted as 18 cells, six miss, because the unpaced copies miss too.
- **Logan Pass overtakes, rules 2:** the shortfall comes from seeds 51-100 (0.917 and 0.901). Seeds 1-50 pass (0.979 and 0.991). In the older held-out block the unpaced ratio was 0.999. Treat it as at risk, not as shown.
- **Rising Wolf overtakes:** 0.944 to 0.956 in all four cells. It sits on the mark under both rule sets. The older held-out unpaced ratios were 0.957 (rules 2) and 0.986 (rules 3).
- **Lake McDonald falls, rules 2:** 1.046 and 1.066. The older held-out unpaced ratio was 1.047. It sits on the mark.
- Both cells at risk before are still at or near the mark. Logan Pass overtakes under rules 2 was also below it in the older unpaced tuning cell; it is the same race.
- The next closest are falls on Logan Pass, rules 3, at 30 (1.036), and the Rising Wolf overtakes cells that pass by less than 0.01.

## 2. What each feature changes

### How many intervals exclude zero

Out of 12 distinct cells per measure. In brackets: how many are clear in both blocks separately, with the same sign. Chance alone gives about 0.6 of 12 per measure, or about 11 of 216 in the total row.

| measure | map | knowledge | payoffs | what-if |
|---|---|---|---|---|
| falls per heat | 5 (4) | 1 (0) | 1 (1) | 0 (0) |
| overtakes per km | 4 (0) | 0 (0) | 1 (0) | 0 (0) |
| shortcuts per heat | 0 (0) | 4 (4) | 0 (0) | 4 (4) |
| tree falls | 4 (4) | 0 (0) | 0 (0) | 0 (0) |
| knockdown falls | 1 (0) | 0 (0) | 1 (1) | 0 (0) |
| other falls | 0 (0) | 1 (0) | 2 (0) | 0 (0) |
| recovery overtakes | 4 (2) | 0 (0) | 2 (0) | 0 (0) |
| shoves | 0 (0) | 1 (0) | 1 (1) | 1 (0) |
| tow seconds | 3 (1) | 0 (0) | 1 (0) | 4 (2) |
| time spread | 4 (4) | 0 (0) | 1 (0) | 0 (0) |
| first to last, s | 5 (4) | 0 (0) | 0 (0) | 0 (0) |
| score spread | 8 (5) | 0 (0) | 1 (0) | 0 (0) |
| lead changes | 0 (0) | 1 (0) | 0 (0) | 0 (0) |
| first to second, s | 2 (0) | 0 (0) | 1 (0) | 0 (0) |
| passes on snow | 5 (0) | 0 (0) | 1 (0) | 0 (0) |
| close passes | 4 (0) | 0 (0) | 2 (0) | 2 (0) |
| range passes | 5 (0) | 0 (0) | 0 (0) | 0 (0) |
| within 30 m | 5 (1) | 0 (0) | 0 (0) | 0 (0) |
| total | 59 (25) | 8 (4) | 15 (3) | 11 (6) |

- `map` is far above chance. `knowledge` outside shortcuts is at or below chance. `payoffs` is close to chance. For `what-if`, only the 4 Rising Wolf cells can differ from zero, so its clear results are concentrated in 4 cells.
- The full tables for all 18 measures are in `<scratch>/p1b/an-arms-work/main.out`.

### map: steering on the planned route

Falls per heat:

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Logan Pass | -0.24 [-0.52, +0.05] | -0.28, -0.20 | -0.13 [-0.40, +0.15] | -0.18, -0.08 | -0.18 [-0.41, +0.04] | -0.20 [-0.43, +0.02] |
| 2 | Rising Wolf | -2.37 [-3.09, -1.63]* | -1.96*, -2.78* | -2.20 [-2.90, -1.48]* | -2.16*, -2.24* | -2.29 [-2.79, -1.77]* | -2.31 [-2.84, -1.78]* |
| 2 | Lake McDonald | +0.39 [+0.09, +0.70]* | +0.14, +0.64* | +0.09 [-0.20, +0.38] | +0.32, -0.14 | +0.24 [+0.04, +0.44]* | +0.29 [+0.07, +0.51]* |
| 2 | mean of three | -0.74 [-1.02, -0.45]* | | -0.75 [-1.00, -0.49]* | | -0.74 [-0.94, -0.54]* | -0.74 [-0.95, -0.53]* |
| 3 | Logan Pass | -0.16 [-0.43, +0.10] | -0.24, -0.08 | +0.04 [-0.20, +0.28] | +0.18, -0.10 | -0.06 [-0.26, +0.14] | -0.09 [-0.31, +0.12] |
| 3 | Rising Wolf | -2.86 [-3.60, -2.12]* | -2.14*, -3.58* | -2.92 [-3.56, -2.30]* | -2.54*, -3.30* | -2.89 [-3.40, -2.40]* | -2.88 [-3.43, -2.34]* |
| 3 | Lake McDonald | +0.16 [-0.10, +0.42] | +0.24, +0.08 | +0.12 [-0.10, +0.35] | +0.12, +0.12 | +0.14 [-0.04, +0.33] | +0.15 [-0.05, +0.35] |
| 3 | mean of three | -0.95 [-1.23, -0.69]* | | -0.92 [-1.16, -0.69]* | | -0.94 [-1.12, -0.76]* | -0.94 [-1.15, -0.75]* |

Overtakes per km:

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Logan Pass | -0.66 [-1.48, +0.17] | -0.57, -0.75 | -0.64 [-1.38, +0.12] | -0.07, -1.20* | -0.65 [-1.28, -0.01]* | -0.65 [-1.32, +0.02] |
| 2 | Rising Wolf | -0.19 [-2.05, +1.73] | -0.74, +0.36 | -1.07 [-2.73, +0.62] | -0.49, -1.64 | -0.63 [-1.97, +0.72] | -0.49 [-1.92, +0.98] |
| 2 | Lake McDonald | +0.91 [+0.29, +1.52]* | +0.85, +0.96* | +0.48 [-0.17, +1.10] | +0.65, +0.31 | +0.69 [+0.22, +1.14]* | +0.76 [+0.28, +1.23]* |
| 2 | mean of three | +0.02 [-0.72, +0.75] | | -0.41 [-1.02, +0.22] | | -0.20 [-0.71, +0.33] | -0.12 [-0.69, +0.45] |
| 3 | Logan Pass | -0.04 [-0.82, +0.79] | +0.73, -0.81 | -0.24 [-1.07, +0.61] | +0.71, -1.20* | -0.14 [-0.87, +0.61] | -0.11 [-0.84, +0.66] |
| 3 | Rising Wolf | -1.86 [-3.27, -0.51]* | -1.22, -2.50* | -1.86 [-3.32, -0.42]* | -1.57, -2.16* | -1.86 [-3.02, -0.74]* | -1.86 [-3.04, -0.73]* |
| 3 | Lake McDonald | +0.55 [+0.08, +1.04]* | +0.58, +0.52 | +0.47 [-0.01, +0.94] | +0.14, +0.79* | +0.51 [+0.15, +0.88]* | +0.52 [+0.14, +0.91]* |
| 3 | mean of three | -0.45 [-1.00, +0.10] | | -0.55 [-1.15, +0.06] | | -0.50 [-0.97, -0.02]* | -0.48 [-0.96, -0.01]* |

Shortcuts per heat, Rising Wolf (Logan Pass is exactly zero; Lake McDonald is -0.01 at 60 and zero at 30):

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Rising Wolf | +0.01 [-0.05, +0.07] | +0.04, -0.02 | -0.01 [-0.05, +0.03] | -0.02, +0.00 | +0.00 [-0.04, +0.04] | +0.00 [-0.04, +0.05] |
| 3 | Rising Wolf | +0.01 [-0.05, +0.07] | +0.04, -0.02 | -0.01 [-0.05, +0.03] | -0.02, +0.00 | +0.00 [-0.04, +0.04] | +0.00 [-0.04, +0.05] |

First to last, seconds:

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Logan Pass | -2.09 [-2.71, -1.46]* | -2.00*, -2.17* | -1.76 [-2.42, -1.11]* | -2.05*, -1.48* | -1.93 [-2.48, -1.40]* | -1.98 [-2.53, -1.45]* |
| 2 | Rising Wolf | -0.71 [-1.76, +0.39] | -0.15, -1.26* | +0.14 [-0.79, +1.06] | +0.04, +0.24 | -0.28 [-1.01, +0.44] | -0.43 [-1.20, +0.38] |
| 2 | Lake McDonald | -0.06 [-0.59, +0.47] | +0.03, -0.15 | +0.26 [-0.31, +0.84] | +0.26, +0.27 | +0.10 [-0.28, +0.51] | +0.05 [-0.35, +0.46] |
| 2 | mean of three | -0.95 [-1.39, -0.51]* | | -0.45 [-0.87, -0.02]* | | -0.70 [-1.02, -0.37]* | -0.79 [-1.13, -0.44]* |
| 3 | Logan Pass | -1.17 [-1.73, -0.61]* | -1.54*, -0.80* | -1.42 [-1.99, -0.86]* | -1.54*, -1.30* | -1.29 [-1.79, -0.80]* | -1.25 [-1.76, -0.76]* |
| 3 | Rising Wolf | -0.51 [-1.29, +0.28] | -1.27*, +0.25 | -0.04 [-0.91, +0.87] | +0.10, -0.19 | -0.28 [-0.88, +0.36] | -0.35 [-0.97, +0.28] |
| 3 | Lake McDonald | -0.55 [-0.99, -0.09]* | -0.50, -0.60 | -0.18 [-0.63, +0.26] | -0.20, -0.17 | -0.37 [-0.72, -0.01]* | -0.43 [-0.80, -0.05]* |
| 3 | mean of three | -0.74 [-1.10, -0.38]* | | -0.55 [-0.94, -0.16]* | | -0.65 [-0.94, -0.34]* | -0.68 [-0.97, -0.38]* |

- **Findings** (clear in both blocks at both pacings): fewer falls on Rising Wolf under both rule sets; a tighter field on Logan Pass under both rule sets, by 1.2 to 2.1 s. In the older held-out unpaced data both repeat (Rising Wolf falls -2.50 and -3.11; Logan Pass gap -2.12 and -1.30 s).
- **Not settled:** overtakes fall by 1.86 per km on Rising Wolf under rules 3 at both pacings, with the same sign in both blocks, but only seeds 51-100 are clear alone. The older held-out unpaced block gave +0.40. Under rules 2 it was the reverse: not clear here, -1.66 and clear there.
- **Not settled:** overtakes rise on Lake McDonald by 0.5 to 0.9 per km. The older held-out unpaced block agrees for rules 2 (+0.68, clear) and not for rules 3 (-0.18).
- Falls on Lake McDonald under rules 2 rise by 0.39 at 60. At 30 it is +0.09, and the held-out figure is +0.10. Not a finding.

### knowledge: what the rider learned, in the map

Falls per heat:

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Logan Pass | +0.10 [-0.10, +0.30] | +0.10, +0.10 | +0.10 [-0.11, +0.30] | -0.02, +0.22 | +0.10 [-0.05, +0.25] | +0.10 [-0.05, +0.26] |
| 2 | Rising Wolf | -0.33 [-1.05, +0.39] | +0.26, -0.92 | +0.15 [-0.56, +0.86] | +0.20, +0.10 | -0.09 [-0.60, +0.42] | -0.17 [-0.71, +0.38] |
| 2 | Lake McDonald | +0.12 [-0.15, +0.38] | -0.18, +0.42* | +0.08 [-0.16, +0.33] | +0.30, -0.14 | +0.10 [-0.06, +0.27] | +0.11 [-0.07, +0.29] |
| 2 | mean of three | -0.04 [-0.29, +0.21] | | +0.11 [-0.14, +0.37] | | +0.04 [-0.14, +0.22] | +0.01 [-0.18, +0.20] |
| 3 | Logan Pass | -0.04 [-0.22, +0.13] | -0.04, -0.04 | +0.19 [+0.01, +0.38]* | +0.24, +0.14 | +0.07 [-0.05, +0.20] | +0.04 [-0.10, +0.16] |
| 3 | Rising Wolf | +0.07 [-0.65, +0.79] | +0.16, -0.02 | +0.04 [-0.63, +0.71] | +0.50, -0.42 | +0.06 [-0.47, +0.57] | +0.06 [-0.50, +0.61] |
| 3 | Lake McDonald | +0.09 [-0.14, +0.32] | +0.10, +0.08 | +0.25 [+0.00, +0.50] | +0.16, +0.34 | +0.17 [+0.00, +0.34] | +0.14 [-0.03, +0.32] |
| 3 | mean of three | +0.04 [-0.22, +0.30] | | +0.16 [-0.09, +0.41] | | +0.10 [-0.09, +0.29] | +0.08 [-0.12, +0.28] |

Overtakes per km:

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Logan Pass | -0.31 [-0.80, +0.17] | -0.37, -0.25 | +0.22 [-0.28, +0.74] | +0.13, +0.31 | -0.04 [-0.40, +0.32] | -0.13 [-0.50, +0.25] |
| 2 | Rising Wolf | +0.85 [-1.03, +2.77] | -1.20, +2.90* | +0.83 [-0.72, +2.43] | +0.52, +1.14 | +0.84 [-0.37, +2.10] | +0.84 [-0.51, +2.21] |
| 2 | Lake McDonald | -0.10 [-0.60, +0.38] | +0.07, -0.27 | -0.37 [-0.85, +0.09] | -0.21, -0.53 | -0.24 [-0.58, +0.09] | -0.19 [-0.55, +0.16] |
| 2 | mean of three | +0.15 [-0.51, +0.82] | | +0.23 [-0.32, +0.81] | | +0.19 [-0.25, +0.63] | +0.17 [-0.31, +0.66] |
| 3 | Logan Pass | +0.11 [-0.35, +0.58] | -0.01, +0.23 | -0.23 [-0.66, +0.20] | +0.10, -0.55 | -0.06 [-0.35, +0.24] | -0.00 [-0.32, +0.33] |
| 3 | Rising Wolf | +0.22 [-1.26, +1.73] | +0.66, -0.21 | -0.34 [-2.07, +1.33] | +0.17, -0.86 | -0.06 [-1.31, +1.21] | +0.03 [-1.21, +1.33] |
| 3 | Lake McDonald | +0.14 [-0.25, +0.53] | +0.28, +0.01 | -0.08 [-0.43, +0.26] | +0.15, -0.31 | +0.03 [-0.25, +0.31] | +0.07 [-0.23, +0.37] |
| 3 | mean of three | +0.16 [-0.39, +0.72] | | -0.22 [-0.83, +0.38] | | -0.03 [-0.47, +0.42] | +0.03 [-0.41, +0.49] |

Shortcuts per heat, Rising Wolf (exactly zero on the other two):

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Rising Wolf | +0.25 [+0.12, +0.39]* | +0.28*, +0.22* | +0.17 [+0.07, +0.28]* | +0.16*, +0.18* | +0.21 [+0.10, +0.32]* | +0.22 [+0.11, +0.34]* |
| 3 | Rising Wolf | +0.25 [+0.12, +0.39]* | +0.28*, +0.22* | +0.17 [+0.07, +0.28]* | +0.16*, +0.18* | +0.21 [+0.10, +0.32]* | +0.22 [+0.11, +0.34]* |

- The only repeatable effect is on the shortcut: 0.17 to 0.25 more per heat. The older held-out unpaced figure is smaller (+0.10, interval touching zero).
- No outcome follows from it. The one clear falls result (+0.19, Logan Pass, rules 3, 30) is clear in neither block alone, and is in the wrong direction.

### payoffs: the learned choice of tactic

Falls per heat:

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Logan Pass | -0.06 [-0.34, +0.22] | +0.02, -0.14 | -0.16 [-0.44, +0.13] | -0.22, -0.10 | -0.11 [-0.31, +0.09] | -0.09 [-0.30, +0.11] |
| 2 | Rising Wolf | -0.30 [-1.06, +0.47] | -0.10, -0.50 | -0.30 [-0.99, +0.40] | -0.18, -0.42 | -0.30 [-0.79, +0.21] | -0.30 [-0.84, +0.26] |
| 2 | Lake McDonald | +0.10 [-0.22, +0.42] | +0.04, +0.16 | +0.00 [-0.38, +0.37] | +0.04, -0.04 | +0.05 [-0.22, +0.32] | +0.07 [-0.20, +0.33] |
| 2 | mean of three | -0.09 [-0.37, +0.21] | | -0.15 [-0.42, +0.12] | | -0.12 [-0.31, +0.07] | -0.11 [-0.31, +0.10] |
| 3 | Logan Pass | +0.13 [-0.12, +0.37] | +0.14, +0.12 | +0.38 [+0.16, +0.61]* | +0.42*, +0.34* | +0.26 [+0.08, +0.43]* | +0.21 [+0.03, +0.40]* |
| 3 | Rising Wolf | +0.40 [-0.24, +1.04] | +0.48, +0.32 | -0.54 [-1.22, +0.15] | -0.62, -0.46 | -0.07 [-0.55, +0.41] | +0.09 [-0.41, +0.59] |
| 3 | Lake McDonald | -0.11 [-0.38, +0.16] | +0.04, -0.26 | +0.03 [-0.35, +0.42] | +0.04, +0.02 | -0.04 [-0.30, +0.21] | -0.06 [-0.31, +0.18] |
| 3 | mean of three | +0.14 [-0.11, +0.39] | | -0.04 [-0.32, +0.24] | | +0.05 [-0.15, +0.24] | +0.08 [-0.12, +0.28] |

Overtakes per km:

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Logan Pass | -0.24 [-0.90, +0.38] | -0.08, -0.40 | -0.55 [-1.26, +0.17] | +0.02, -1.11* | -0.39 [-0.90, +0.11] | -0.34 [-0.86, +0.17] |
| 2 | Rising Wolf | +0.34 [-1.42, +2.13] | -0.56, +1.23 | +0.75 [-0.57, +2.09] | +0.19, +1.31 | +0.54 [-0.58, +1.67] | +0.48 [-0.79, +1.76] |
| 2 | Lake McDonald | -0.28 [-0.87, +0.30] | -0.09, -0.47 | -0.26 [-0.94, +0.39] | -0.38, -0.15 | -0.27 [-0.76, +0.21] | -0.27 [-0.77, +0.21] |
| 2 | mean of three | -0.06 [-0.71, +0.60] | | -0.02 [-0.58, +0.54] | | -0.04 [-0.51, +0.43] | -0.05 [-0.55, +0.47] |
| 3 | Logan Pass | +0.26 [-0.35, +0.85] | +0.38, +0.14 | +0.01 [-0.66, +0.64] | +0.74, -0.73 | +0.13 [-0.36, +0.63] | +0.17 [-0.33, +0.67] |
| 3 | Rising Wolf | -0.96 [-2.28, +0.42] | -0.80, -1.12 | -0.18 [-1.23, +0.86] | -1.17, +0.81 | -0.57 [-1.41, +0.30] | -0.70 [-1.66, +0.27] |
| 3 | Lake McDonald | -0.57 [-1.12, -0.03]* | -0.35, -0.80* | +0.07 [-0.36, +0.51] | +0.35, -0.21 | -0.25 [-0.64, +0.15] | -0.36 [-0.78, +0.07] |
| 3 | mean of three | -0.43 [-0.95, +0.12] | | -0.03 [-0.48, +0.41] | | -0.23 [-0.59, +0.13] | -0.29 [-0.69, +0.11] |

Shortcuts per heat, Rising Wolf (zero on Logan Pass, +0.01 on Lake McDonald):

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Rising Wolf | +0.05 [-0.01, +0.11] | +0.08, +0.02 | +0.04 [-0.04, +0.12] | +0.08, +0.00 | +0.04 [-0.01, +0.10] | +0.05 [-0.00, +0.10] |
| 3 | Rising Wolf | +0.05 [-0.01, +0.11] | +0.08, +0.02 | +0.04 [-0.04, +0.12] | +0.08, +0.00 | +0.04 [-0.01, +0.10] | +0.05 [-0.00, +0.10] |

- Rules 3, 30, Logan Pass: +0.38 falls, clear in both blocks (t = 3.3). It is a cost. It is +0.13 at 60, +0.09 in the older 30 cell on the same seeds and +0.14 in the older held-out 30 cell, none clear. One result this strong among some 200 tests is not surprising. Treat it as a lead at most.
- Rules 3, unpaced and 60, Lake McDonald: 0.57 fewer overtakes per km, also a cost. The older held-out unpaced block agrees (-0.63, clear). At 30 it is +0.07. So it repeats across seeds at one turn cadence and is absent at the other.
- No benefit repeats anywhere.

### what-if: the shortcut trial

On Logan Pass and Lake McDonald the arm is identical to the mind in all 800 distinct heats. The trial never changed a race there. Rising Wolf:

Falls per heat:

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Rising Wolf | +0.04 [-0.74, +0.83] | +1.02, -0.94 | +0.68 [-0.06, +1.42] | +1.30*, +0.06 | +0.36 [-0.20, +0.93] | +0.25 [-0.34, +0.85] |
| 3 | Rising Wolf | +0.37 [-0.35, +1.11] | +1.34*, -0.60 | +0.32 [-0.35, +0.99] | +1.12*, -0.48 | +0.34 [-0.14, +0.82] | +0.35 [-0.17, +0.88] |

Overtakes per km:

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Rising Wolf | +1.05 [-0.79, +2.97] | +0.88, +1.22 | +0.61 [-1.04, +2.31] | -0.32, +1.54 | +0.83 [-0.54, +2.23] | +0.90 [-0.56, +2.42] |
| 3 | Rising Wolf | -0.04 [-1.56, +1.49] | +0.08, -0.17 | -0.13 [-1.85, +1.59] | +0.58, -0.84 | -0.09 [-1.39, +1.25] | -0.07 [-1.36, +1.27] |

Shortcuts per heat:

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Rising Wolf | -1.04 [-1.22, -0.87]* | -1.18*, -0.90* | -1.03 [-1.21, -0.86]* | -1.20*, -0.86* | -1.03 [-1.21, -0.87]* | -1.04 [-1.21, -0.87]* |
| 3 | Rising Wolf | -1.04 [-1.22, -0.87]* | -1.18*, -0.90* | -1.03 [-1.21, -0.86]* | -1.20*, -0.86* | -1.03 [-1.21, -0.87]* | -1.04 [-1.21, -0.87]* |

Tow seconds per heat, whole field:

| rules | course | unpaced = 60 | (blocks) | 30 | (blocks) | two distinct pacings | three as run |
|---|---|---|---|---|---|---|---|
| 2 | Rising Wolf | +4.65 [+1.08, +8.31]* | +4.92*, +4.38 | +3.75 [+0.44, +7.31]* | +1.66, +5.84* | +4.20 [+1.39, +7.06]* | +4.35 [+1.39, +7.35]* |
| 3 | Rising Wolf | +6.80 [+3.80, +9.86]* | +7.81*, +5.79* | +4.82 [+1.74, +7.89]* | +4.98*, +4.66* | +5.81 [+3.47, +8.18]* | +6.14 [+3.74, +8.61]* |

- Without the trial the riders take the shortcut as often as the control does (2.37 against 2.35 per heat at 60). With it they take 1.33. A player could see that.
- Tow rises in all four cells. Under rules 3 it is clear in both blocks at both pacings. The older held-out unpaced block gave +3.47 (clear) under rules 3 and +1.39 (not clear) under rules 2.
- Falls: seeds 1-50 say the trial adds about one fall per heat, seeds 51-100 say none or fewer. Together they show no effect.

## 3. The repeat arm

- Identical to the mind in every field of every row, in all 1,200 paced heats. Unpaced cells have no repeat column.
- So pacing adds no noise now, and no allowance for it is needed. A paced difference is judged by its paired interval, like an unpaced one.
- That interval is still wide, because one changed lane reshuffles a heat. At 100 seeds its half-width for falls is about 0.6 to 0.8 per heat on Rising Wolf and 0.2 to 0.4 on the other two. For overtakes it is about 1.0 to 1.9 per km on Rising Wolf and 0.3 to 0.8 on the others. Smaller effects cannot be seen at this size.
- This is the price of the point above: identical repeats show that the paced harness no longer feels engine time.

## 4. The learned share of the map

(mind minus knowledge) over (mind minus map), only where the bottom is clear of zero. Falls on Rising Wolf:

| rules | pacing | mind minus map | mind minus knowledge | learned share [95%] |
|---|---|---|---|---|
| 2 | unpaced = 60 | -2.37 [-3.09, -1.63]* | -0.33 [-1.05, +0.39] | 14% [-20, 40] |
| 2 | 30 | -2.20 [-2.90, -1.48]* | +0.15 [-0.56, +0.86] | -7% [-49, 23] |
| 3 | unpaced = 60 | -2.86 [-3.60, -2.12]* | +0.07 [-0.65, +0.79] | -2% [-33, 20] |
| 3 | 30 | -2.92 [-3.56, -2.30]* | +0.04 [-0.63, +0.71] | -1% [-28, 20] |
| both | both, averaged per seed | -2.59 [-2.95, -2.22]* | -0.02 [-0.40, +0.36] | **1% [-15, 15]** |

- Not told from zero in any cell. The averaged figure rules out a share above about 15%.
- The other places where the bottom is clear (Lake McDonald falls and overtakes, Rising Wolf overtakes under rules 3) have share intervals more than 150 points wide. They say nothing.
- The planner over public prices does the work. The `knowledge` arm still senses, reacts to hazards in sight and runs trials, so this is the share of learned prices only.

## 5. Did more turns at 30 change anything?

**No established result moved.** The older cells are 7329e1d on the same seeds 1 to 100, so the change is paired by seed.

The mind itself, new minus old, at 30:

| rules | course | turns per heat, old | new | falls change | overtakes/km change |
|---|---|---|---|---|---|
| 2 | Logan Pass | 1637 | 2135 | -0.08 [-0.37, +0.21] | -0.77 [-1.57, +0.03] |
| 2 | Rising Wolf | 1050 | 2383 | -0.02 [-0.67, +0.66] | -0.98 [-2.78, +0.78] |
| 2 | Lake McDonald | 2394 | 3100 | +0.25 [-0.14, +0.63] | -0.50 [-1.15, +0.14] |
| 3 | Logan Pass | 1432 | 2176 | +0.04 [-0.23, +0.32] | +0.07 [-0.69, +0.85] |
| 3 | Rising Wolf | 837 | 2409 | -0.51 [-1.12, +0.11] | -0.69 [-2.24, +0.86] |
| 3 | Lake McDonald | 2124 | 3157 | +0.04 [-0.35, +0.43] | -0.23 [-0.79, +0.32] |

Each arm's effect at 30, old and new (the trial on Rising Wolf only):

| arm | rules | course | falls: old 30 | new 30 | change | overtakes/km: old 30 | new 30 | change |
|---|---|---|---|---|---|---|---|---|
| map | 2 | Logan Pass | -0.01 [-0.28, +0.26] | -0.13 [-0.40, +0.15] | -0.12 [-0.46, +0.22] | -0.32 [-1.00, +0.38] | -0.64 [-1.38, +0.12] | -0.32 [-1.11, +0.47] |
| map | 2 | Rising Wolf | -2.02 [-2.76, -1.30]* | -2.20 [-2.90, -1.48]* | -0.18 [-1.17, +0.83] | -0.21 [-2.01, +1.53] | -1.07 [-2.73, +0.62] | -0.86 [-3.26, +1.63] |
| map | 2 | Lake McDonald | -0.04 [-0.31, +0.23] | +0.09 [-0.20, +0.38] | +0.13 [-0.23, +0.50] | +0.90 [+0.26, +1.54]* | +0.48 [-0.17, +1.10] | -0.42 [-1.21, +0.39] |
| map | 3 | Logan Pass | +0.08 [-0.16, +0.33] | +0.04 [-0.20, +0.28] | -0.04 [-0.34, +0.26] | -0.33 [-1.06, +0.43] | -0.24 [-1.07, +0.61] | +0.08 [-0.73, +0.91] |
| map | 3 | Rising Wolf | -2.02 [-2.68, -1.35]* | -2.92 [-3.56, -2.30]* | -0.90 [-1.73, -0.07]* | -1.83 [-3.23, -0.43]* | -1.86 [-3.32, -0.42]* | -0.03 [-1.88, +1.72] |
| map | 3 | Lake McDonald | +0.17 [-0.11, +0.43] | +0.12 [-0.10, +0.35] | -0.05 [-0.41, +0.31] | +0.15 [-0.36, +0.67] | +0.47 [-0.01, +0.94] | +0.31 [-0.34, +0.96] |
| knowledge | 2 | Logan Pass | +0.04 [-0.25, +0.33] | +0.10 [-0.11, +0.30] | +0.06 [-0.26, +0.38] | +0.09 [-0.75, +0.94] | +0.22 [-0.28, +0.74] | +0.14 [-0.75, +1.01] |
| knowledge | 2 | Rising Wolf | -0.57 [-1.22, +0.06] | +0.15 [-0.56, +0.86] | +0.72 [-0.10, +1.56] | +0.41 [-1.45, +2.29] | +0.83 [-0.72, +2.43] | +0.43 [-1.93, +2.79] |
| knowledge | 2 | Lake McDonald | -0.08 [-0.32, +0.17] | +0.08 [-0.16, +0.33] | +0.16 [-0.19, +0.52] | +0.41 [-0.20, +0.99] | -0.37 [-0.85, +0.09] | -0.78 [-1.59, +0.03] |
| knowledge | 3 | Logan Pass | +0.00 [-0.24, +0.25] | +0.19 [+0.01, +0.38]* | +0.19 [-0.12, +0.49] | -0.05 [-0.74, +0.64] | -0.23 [-0.66, +0.20] | -0.17 [-0.95, +0.62] |
| knowledge | 3 | Rising Wolf | -0.94 [-1.64, -0.24]* | +0.04 [-0.63, +0.71] | +0.98 [+0.07, +1.89]* | +0.16 [-1.44, +1.72] | -0.34 [-2.07, +1.33] | -0.51 [-2.73, +1.71] |
| knowledge | 3 | Lake McDonald | +0.01 [-0.26, +0.28] | +0.25 [+0.00, +0.50] | +0.24 [-0.09, +0.58] | +0.16 [-0.23, +0.57] | -0.08 [-0.43, +0.26] | -0.24 [-0.77, +0.27] |
| payoffs | 2 | Logan Pass | +0.07 [-0.19, +0.33] | -0.16 [-0.44, +0.13] | -0.23 [-0.65, +0.18] | +0.11 [-0.65, +0.85] | -0.55 [-1.26, +0.17] | -0.66 [-1.58, +0.27] |
| payoffs | 2 | Rising Wolf | +0.09 [-0.61, +0.76] | -0.30 [-0.99, +0.40] | -0.39 [-1.31, +0.55] | +1.23 [-0.50, +2.99] | +0.75 [-0.57, +2.09] | -0.48 [-2.53, +1.56] |
| payoffs | 2 | Lake McDonald | -0.26 [-0.53, +0.01] | +0.00 [-0.38, +0.37] | +0.26 [-0.20, +0.72] | -0.16 [-0.75, +0.43] | -0.26 [-0.94, +0.39] | -0.11 [-0.97, +0.76] |
| payoffs | 3 | Logan Pass | +0.09 [-0.18, +0.37] | +0.38 [+0.16, +0.61]* | +0.29 [-0.06, +0.64] | -0.10 [-0.78, +0.57] | +0.01 [-0.66, +0.64] | +0.10 [-0.89, +1.05] |
| payoffs | 3 | Rising Wolf | -0.07 [-0.77, +0.61] | -0.54 [-1.22, +0.15] | -0.47 [-1.42, +0.49] | -0.73 [-1.94, +0.43] | -0.18 [-1.23, +0.86] | +0.56 [-0.99, +2.07] |
| payoffs | 3 | Lake McDonald | +0.01 [-0.23, +0.25] | +0.03 [-0.35, +0.42] | +0.02 [-0.41, +0.46] | -0.01 [-0.49, +0.45] | +0.07 [-0.36, +0.51] | +0.09 [-0.64, +0.81] |
| what-if | 2 | Rising Wolf | -0.13 [-0.80, +0.56] | +0.68 [-0.06, +1.42] | +0.81 [-0.17, +1.77] | +0.57 [-1.27, +2.49] | +0.61 [-1.04, +2.31] | +0.04 [-2.30, +2.34] |
| what-if | 3 | Rising Wolf | -0.06 [-0.70, +0.60] | +0.32 [-0.35, +0.99] | +0.38 [-0.51, +1.29] | -0.53 [-2.06, +1.01] | -0.13 [-1.85, +1.59] | +0.40 [-1.63, +2.43] |

2 of 40 changes exclude zero.

- Two falls changes are clear, both on Rising Wolf under rules 3. About two in 40 is what chance gives.
- **knowledge** went from -0.94 to +0.04. The old value was the single lead for learning. It did not survive.
- **map** went from -2.02 to -2.92. The older held-out block already gave -2.75 at 30, so the old tuning value was probably low by chance.
- Turns rose by 1.3 to 2.9 times. The mind's falls and overtakes against the control did not change clearly on any course.
- Shortcut effects at 30 are unchanged: learned prices +0.19 and +0.23 before, +0.17 now; the trial -1.05 and -0.98 before, -1.03 now.
- Caution: the harness changed with the code. The older cells charged engine time to the frame and these do not. The change is the sum of both.
- On the first 30 seeds the "writes" cells (before the skipped-event fix) and this run agree to within 0.1 falls and 0.1 overtakes per km at 30.

## 6. What steering gives and costs

Falls per heat by cause, control / mind / mind with steering off:

| rules | pacing | course | falls | tree | knockdown | other | shortcuts |
|---|---|---|---|---|---|---|---|
| 2 | unpaced = 60 | Logan Pass | 4.26 / 4.11 / 4.35 | 0.00 / 0.00 / 0.00 | 3.66 / 3.50 / 3.75 | 0.60 / 0.61 / 0.60 | 1.54 / 1.54 / 1.54 |
| 2 | unpaced = 60 | Rising Wolf | 13.00 / 10.32 / 12.69 | 10.76 / 8.03 / 10.43 | 1.90 / 1.96 / 1.95 | 0.34 / 0.33 / 0.31 | 2.35 / 1.33 / 1.32 |
| 2 | unpaced = 60 | Lake McDonald | 4.58 / 4.79 / 4.40 | 0.00 / 0.00 / 0.00 | 2.68 / 3.04 / 2.65 | 1.90 / 1.75 / 1.75 | 7.43 / 7.43 / 7.44 |
| 2 | 30 | Logan Pass | 4.26 / 4.20 / 4.33 | 0.00 / 0.00 / 0.00 | 3.66 / 3.63 / 3.72 | 0.60 / 0.57 / 0.61 | 1.54 / 1.54 / 1.54 |
| 2 | 30 | Rising Wolf | 13.00 / 10.77 / 12.97 | 10.76 / 8.40 / 10.63 | 1.90 / 2.07 / 2.09 | 0.34 / 0.30 / 0.25 | 2.35 / 1.36 / 1.37 |
| 2 | 30 | Lake McDonald | 4.58 / 4.88 / 4.79 | 0.00 / 0.00 / 0.00 | 2.68 / 2.94 / 2.90 | 1.90 / 1.94 / 1.89 | 7.43 / 7.44 / 7.44 |
| 3 | unpaced = 60 | Logan Pass | 4.20 / 4.19 / 4.35 | 0.00 / 0.00 / 0.00 | 3.61 / 3.61 / 3.75 | 0.59 / 0.58 / 0.60 | 1.54 / 1.54 / 1.54 |
| 3 | unpaced = 60 | Rising Wolf | 12.01 / 9.64 / 12.50 | 9.80 / 7.25 / 10.12 | 1.78 / 2.02 / 2.07 | 0.43 / 0.37 / 0.31 | 2.35 / 1.33 / 1.32 |
| 3 | unpaced = 60 | Lake McDonald | 4.58 / 4.49 / 4.33 | 0.00 / 0.00 / 0.00 | 2.70 / 2.78 / 2.58 | 1.88 / 1.71 / 1.75 | 7.43 / 7.43 / 7.44 |
| 3 | 30 | Logan Pass | 4.20 / 4.35 / 4.31 | 0.00 / 0.00 / 0.00 | 3.61 / 3.80 / 3.72 | 0.59 / 0.55 / 0.59 | 1.54 / 1.54 / 1.54 |
| 3 | 30 | Rising Wolf | 12.01 / 9.49 / 12.41 | 9.80 / 7.28 / 10.06 | 1.78 / 1.98 / 2.08 | 0.43 / 0.23 / 0.27 | 2.35 / 1.36 / 1.37 |
| 3 | 30 | Lake McDonald | 4.58 / 4.62 / 4.50 | 0.00 / 0.00 / 0.00 | 2.70 / 2.77 / 2.66 | 1.88 / 1.85 / 1.84 | 7.43 / 7.44 / 7.44 |

The mind with steering off (`map` arm) against the control:

| rules | pacing | course | falls: map | control | ratio [95%] | blocks | overtakes/km: map | control | ratio [95%] | blocks | at risk |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced = 60 | Logan Pass | 4.35 | 4.26 | 1.021 [0.968, 1.079] | 1.009 / 1.033 | 24.18 | 24.84 | 0.974 [0.943, 1.004] | 1.002 / 0.946 |  |
| 2 | unpaced = 60 | Rising Wolf | 12.69 | 13.00 | 0.976 [0.927, 1.028] | 0.959 / 0.994 | 35.71 | 37.15 | 0.961 [0.904, 1.023] | 0.900 / 1.026 |  |
| 2 | unpaced = 60 | Lake McDonald | 4.40 | 4.58 | 0.961 [0.893, 1.027] | 0.996 / 0.914 | 20.80 | 21.18 | 0.982 [0.955, 1.009] | 0.971 / 0.994 |  |
| 2 | 30 | Logan Pass | 4.33 | 4.26 | 1.016 [0.967, 1.069] | 1.014 / 1.019 | 24.11 | 24.84 | 0.971 [0.943, 0.998] | 0.994 / 0.948 |  |
| 2 | 30 | Rising Wolf | 12.97 | 13.00 | 0.998 [0.939, 1.060] | 0.986 / 1.009 | 36.39 | 37.15 | 0.980 [0.921, 1.044] | 0.909 / 1.054 |  |
| 2 | 30 | Lake McDonald | 4.79 | 4.58 | 1.046 [0.968, 1.139] | 1.023 / 1.076 | 21.11 | 21.18 | 0.997 [0.968, 1.027] | 0.984 / 1.010 |  |
| 3 | unpaced = 60 | Logan Pass | 4.35 | 4.20 | 1.036 [0.987, 1.088] | 0.995 / 1.079 | 26.49 | 26.50 | 0.999 [0.976, 1.024] | 0.979 / 1.021 |  |
| 3 | unpaced = 60 | Rising Wolf | 12.50 | 12.01 | 1.041 [0.981, 1.104] | 1.022 / 1.059 | 37.97 | 38.26 | 0.992 [0.951, 1.038] | 0.978 / 1.007 |  |
| 3 | unpaced = 60 | Lake McDonald | 4.33 | 4.58 | 0.945 [0.885, 1.004] | 0.961 / 0.925 | 21.37 | 22.02 | 0.970 [0.953, 0.987] | 0.974 / 0.967 |  |
| 3 | 30 | Logan Pass | 4.31 | 4.20 | 1.026 [0.981, 1.073] | 0.995 / 1.059 | 26.46 | 26.50 | 0.998 [0.972, 1.024] | 0.986 / 1.011 |  |
| 3 | 30 | Rising Wolf | 12.41 | 12.01 | 1.033 [0.971, 1.097] | 1.056 / 1.011 | 38.32 | 38.26 | 1.002 [0.960, 1.044] | 0.985 / 1.019 |  |
| 3 | 30 | Lake McDonald | 4.50 | 4.58 | 0.983 [0.913, 1.060] | 0.988 / 0.975 | 21.47 | 22.02 | 0.975 [0.955, 0.995] | 0.991 / 0.960 |  |

- **Gives:** on Rising Wolf, 2.2 to 2.9 fewer falls per heat, all of it tree falls (10.8 and 9.8 for the control, 7.3 to 8.4 with steering, 10.1 to 10.6 without). On Logan Pass, a tighter field. On Lake McDonald, probably a few more overtakes under rules 2.
- **Costs:** on Rising Wolf under rules 3, 1.9 fewer overtakes per km here, not repeated in the older held-out data. On Logan Pass under rules 2, about 2 fewer passes on snow per heat (clear at both pacings, clear in one block only).
- **With steering off:** all 12 cells pass both marks as point estimates. Falls run from 0.945 to 1.046 and overtakes from 0.961 to 1.002. In 10 of 12 cells the interval for falls or overtakes still reaches past a mark, so this is not proof of a pass.
- On Rising Wolf, falls with steering off are 0.976 and 0.998 (rules 2) and 1.041 and 1.033 (rules 3) of the control: no better than the control.
- **For a new design:** dropping steering would remove the only fall saving the mind has. A design may drop it only if something else brings back about 2.5 tree falls per heat on Rising Wolf. Steering on public prices alone keeps it (`knowledge` arm, falls 0.79 to 0.82 of the control there). That arm misses the overtakes mark in 4 of 12 cells: Rising Wolf, rules 2 at both pacings and rules 3 at 60, and Logan Pass, rules 2 at 30.
- Limit: the `map` arm still has payoffs, hazard reactions and the shortcut trial, and still learns. It is near to, but not the same as, a mind that steers only on what it learned and has learned nothing.

## 7. The frame cells

**One sample each.** Rising Wolf, seven minds, 60 s of race. All **[read]** from `frames.log` in each cell. "Before" is exp-writes-1 at 3039297.

| | 1x now | 1x before | 4x now | 4x before | 6x now | 6x before |
|---|---|---|---|---|---|---|
| turns | 394 | 413 | 284 | 264 | 249 | 244 |
| finished | 394 | 413 | 284 | 264 | 249 | 244 |
| records committed | 317 | 329 | 231 | 230 | 201 | 200 |
| records failed | 0 | 0 | 0 | 0 | 0 | 0 |
| nothing to record | 77 | 84 | 53 | 34 | 48 | 43 |
| late | 0 | 0 | 0 | 0 | 0 | 0 |
| missed | 0 | 0 | 0 | 0 | 0 | 1 |
| errors | 0 | 0 | 0 | 2 | 0 | 2 |
| page median, ms | 0.1 | 0.1 | 0.7 | 0.8 | 0.4 | 1.2 |
| median limit, ms | 4 | 4 | 3.5 | 3.5 | 4 | 4 |
| page p95, ms | 3.1 | 2.9 | 4.5 | 5.4 | 5.2 | 6.9 |
| p95 limit, ms | 8 | 8 | 7 | 7 | 8 | 8 |
| measured slowdown | not measured | not measured | 3.95 | 3.50 | 5.94 | 5.13 |
| frames drawn | 659 | 670 | 612 | 617 | 535 | 593 |

- All six pass. The new 4x and 6x cells are no worse, at a larger measured slowdown. One sample cannot show an improvement.
- **The browser drew about 9 to 11 frames a second in every cell**, even at 1x. The check never reached 30. At 1x that is 0.94 turns per rider per second. The race cells at 30 give about 300 turns per rider per heat on this course, over roughly two minutes (**[estimate]** from the last falls, at most 122 s), so well over twice that rate. No outcome was measured at the browser's rate.

## Not verified

- Mean finish time and position: not in the saved rows.
- Outcomes when the engine is slow. Paced cells charge no engine time, and the browser check records no falls or overtakes.
- That unpaced and 60 are meant to be the same. I read the cause in the code and saw it in the data. I ran nothing.
- Anything on held-out seeds with this commit. The held-out figures quoted are from the older run at 7329e1d. The unpaced races of the two versions are identical on seeds 1 to 100; I assume, and did not check, the same for the held-out seeds.
- Which part of the older-to-newer change at 30 is code and which is harness.
- Why the Rising Wolf shortcut lists match between rule sets. I only observed it.
- Intervals are not corrected for the number of tests.
- Frame figures: one sample each, on runners of unknown relative speed.

## Commands

```
<scratch>/p1b/exp-o/fetch-run.sh 51236797490 <scratch>/p1b/exp-o/arms
cd <scratch>/p1b/an-arms-work
python3 check.py    # seeds, identity checks, turns; saves D.pkl
python3 main.py     # sections 1, 2, 6: all 18 measures
python3 q45.py      # sections 4 and 5
python3 extra.py    # 960 means recomputed against report.json, 0 differ; older held-out figures
python3 tables.py   # writes this report from report.tpl
```

`python3 identical.py` in the same folder checks that 60 equals unpaced and new equals old. It compares ridden lanes, falls with cause and time, shortcuts, winner, overtakes, time spread and turns.
