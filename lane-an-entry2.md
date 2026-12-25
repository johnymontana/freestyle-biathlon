# Analysis of exp-entry-2 (GitHub run 51313420598, code 00872f2)

All 8 cells were there: rules 2 and 3, unpaced and 30, seeds 1-50 and 51-100. That makes 20 cells of 100 seeds. I raced nothing.

## Outcome in ten lines

1. **`chase` keeps both marks in all 20 cells.** Falls are 0.879 to 1.047 of the control, overtakes 0.986 to 1.016. No cell is over a line, even as a point estimate. It is the first of the three rules to pass R4 as written.
2. **On the three start entrances it does nothing at all.** It sent no rider on Logan Pass, Rising Wolf or Hidden Lake's first row in 400 heats each. Logan Pass and Rising Wolf race exactly as without an entrance. So eight of R4's twelve cells pass because nothing happened.
3. **On Numa Woods it does something a player could see:** 2.3 more shortcuts a heat (1.2 to 3.6). A rider it sends finishes 2.8 s and 0.86 places better than the same rider without it, and wins 17% of its heats instead of 6%.
4. On Iceberg Lake the effect is small (+0.6 shortcuts; a sent rider gains 1.0 s and 0.3 places). On Hidden Lake it is close to nothing (+0.35; 0.3 s and 0.2 places).
5. **It costs the others places, not falls or time.** Riders not sent on Numa Woods lose 0.34 places and are 0.4 s faster.
6. **The field does not close up.** Overtakes stay level (-0.03/km [-0.56, 0.49] on Numa Woods). They do not rise. Winning margin and spread do not shrink.
7. The gain over `clear` comes with leaving the leader out. On Numa Woods the leaders that `clear` sends win 49% without an entrance, 63% under `clear`, 35% under `chase`.
8. **The weak spot is falls on Numa Woods, rules 2 unpaced: 1.047**, right at the line. One heat (seed 81, a rider that falls 12 times in the shortcut) makes the difference; without it, it is 1.004.
9. Chance that all 20 cells pass at 400 seeds: about 0.52, or 0.36 allowing for doubt in the ratios. Without any entrance it is 0.82 and 0.57.
10. **Recommendation: build the trial with this rule, behind its own switch, and describe it as a Numa Woods feature with a small effect on two more courses.** It is a close call. A fixed rule gives the same result as any trial this models. Leaving it out is defensible (section 7).

## How to read this

- Every figure is **[run]** from the scripts under "Commands" unless marked **[read]**, **[estimate]** or **[inferred]**.
- `v2` is the control. `mind` is the candidate with no entrance. `clear` and `chase` are `entry-clear` and `entry-chase`.
- **Sign rule.** "Arm minus `mind`" is the effect of the entrance the arm adds. Positive falls and negative overtakes are costs. Negative finish is faster. Negative place change is better.
- Paired by seed, 95% bootstrap over 100 seeds, 10,000 draws. `*` marks an interval that excludes zero. Two figures with a slash are seeds 1-50 / 51-100. "2+3, both" averages the four cells per seed first.
- **P400** is the chance to pass at 400 seeds if the measured ratio is true. **P400u** also draws the ratio itself again from the 100 seeds. Use P400u; the check of the first analysis showed that P400 flatters.
- "Miss" as amended (N1): the whole interval, or both blocks, beyond the mark.
- I print several hundred intervals. Some stars are luck. I lean only on effects that are large and have the same sign in both blocks.
- Cells share seeds, and the control is the same at both pacings. 400 heats are not 400 separate samples.
- **`chase` was thought up after seeing these same seeds fail under two other rules.** That favours it. Only fresh seeds can settle it.
- **The rule and the stand-in were not verified when I wrote.** There was no `holds4.md`, `holds4-verify-N.md` or `holds3-verify-N.md`. Every `chase` and `clear` figure rests on them. I read the code. The rows behave as it says (section 2). In the builder's log, each of six deliberate breaks (five of the rule, one of the place measure) makes its tests fail **[read, `holds4-work/mutants.log`]**.

## 1. Is the data sound? Yes

| Check | Result |
|---|---|
| Control, `mind` and `entry-clear` against `exp-entry-1`: Numa Woods, Logan Pass, Rising Wolf | 1,200 of 1,200 heats equal for each column, in every field that run has. New fields only: `finishes`, `linedUpAt`, `asked` |
| Riders unfinished, or without a finish time | 0 in 8,000 column-heats |
| Turns late, skipped, missed or in error; records failed; observations dropped | 0 in every column |
| Mean of `finishes` against `meanFinish`; `winner` against the lowest time; falls against falls by cause | all agree |
| Control unpaced against control at 30 | 1,000 of 1,000 equal |
| `chase` against `mind` on Logan Pass and Rising Wolf | 800 of 800 equal in every field except the entrance's own diagnostics |

So on Numa Woods, Logan Pass and Rising Wolf the `mind` and `clear` figures are the old ones, not new evidence. New here: all of `chase`, and everything on Iceberg Lake and Hidden Lake.

## 2. Who lines up (diagnostic, no evidence of an effect)

Places at the moment the row was given; counts over 200 heats per line (both pacings).

| Course | Row | Rules | Rule | Riders sent a heat | place 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | Leaders sent |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Numa Woods | 690 m | 2 | clear | 2.87 | 127 | 75 | 59 | 55 | 60 | 57 | 63 | 77 | 64% |
| Numa Woods | 690 m | 2 | chase | 2.26 | 0 | 72 | 67 | 69 | 64 | 61 | 55 | 64 | 0% |
| Numa Woods | 690 m | 3 | clear | 3.40 | 184 | 70 | 63 | 50 | 65 | 77 | 77 | 93 | 92% |
| Numa Woods | 690 m | 3 | chase | 2.30 | 0 | 77 | 84 | 56 | 66 | 68 | 63 | 46 | 0% |
| Iceberg Lake | 734 m | 2 | clear | 1.96 | 163 | 36 | 34 | 21 | 24 | 26 | 23 | 64 | 82% |
| Iceberg Lake | 734 m | 2 | chase | 1.03 | 0 | 39 | 51 | 17 | 23 | 25 | 18 | 34 | 0% |
| Iceberg Lake | 734 m | 3 | clear | 2.31 | 162 | 51 | 33 | 22 | 29 | 39 | 37 | 90 | 81% |
| Iceberg Lake | 734 m | 3 | chase | 1.17 | 0 | 60 | 39 | 19 | 34 | 32 | 24 | 25 | 0% |
| Hidden Lake | start | 2 | clear | 1.00 | 45 | 19 | 19 | 22 | 42 | 39 | 13 | 1 | 22% |
| Hidden Lake | start | 2 | chase | 0.00 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0% |
| Hidden Lake | start | 3 | clear | 1.00 | 45 | 19 | 19 | 22 | 42 | 39 | 13 | 1 | 22% |
| Hidden Lake | start | 3 | chase | 0.00 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0% |
| Hidden Lake | 999 m | 2 | clear | 3.30 | 136 | 87 | 77 | 65 | 48 | 77 | 81 | 89 | 68% |
| Hidden Lake | 999 m | 2 | chase | 1.56 | 0 | 30 | 45 | 49 | 41 | 46 | 59 | 42 | 0% |
| Hidden Lake | 999 m | 3 | clear | 3.56 | 116 | 83 | 58 | 50 | 78 | 58 | 112 | 158 | 58% |
| Hidden Lake | 999 m | 3 | chase | 1.27 | 0 | 55 | 31 | 33 | 35 | 40 | 39 | 21 | 0% |
| Logan Pass | start | 2 | clear | 1.00 | 5 | 20 | 16 | 14 | 13 | 33 | 30 | 69 | 2% |
| Logan Pass | start | 2 | chase | 0.00 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0% |
| Logan Pass | start | 3 | clear | 1.00 | 5 | 20 | 16 | 14 | 13 | 33 | 30 | 69 | 2% |
| Logan Pass | start | 3 | chase | 0.00 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0% |
| Rising Wolf | start | 2 | clear | 1.00 | 3 | 12 | 34 | 25 | 26 | 30 | 29 | 41 | 2% |
| Rising Wolf | start | 2 | chase | 0.00 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0% |
| Rising Wolf | start | 3 | clear | 1.00 | 3 | 12 | 34 | 25 | 26 | 30 | 29 | 41 | 2% |
| Rising Wolf | start | 3 | chase | 0.00 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0% |

- **Every rider asked once per row.** `asked` is 8.0 a heat, and 16.0 on Hidden Lake with two rows. All those not listed were refused.
- **At the start rows `chase` sends nobody.** It does not pick up riders a few metres back: at that moment none has a rider more than 2 m ahead. `clear` sends exactly one. The "place" of that rider at a start row means nothing, since all are level.
- **`chase` never sends the leader.** `clear` sends the leader in 63 to 93 of 100 heats on Numa Woods and in about 81 on Iceberg Lake.
- On Numa Woods `chase` is roughly `clear` without the leader (2.24 to 2.31 riders; `clear` sends 2.21 to 2.48 that do not lead). Under rules 3 it also refuses about half of the last-placed riders. **[inferred]** They have nobody within 80 m.
- On Hidden Lake's second row `clear` sends more than twice as many (3.3 to 3.6 against 1.3 to 1.6). There the two arms already differ from the first row.

**Is every rider that `chase` sends also sent by `clear` while the heats are still the same?** The rows give no contradiction. I compared the two lists in order up to the first difference, for all 2,000 heats. At that point it is always `clear` that has sent someone `chase` refused. In no heat did `clear`'s list end while `chase` had more. After that point the heats differ, and 19% (Numa Woods), 32% (Iceberg Lake) and 24% (Hidden Lake) of the riders `chase` sent are not in `clear`'s list. The rows hold no time per entry, so this is a check of order, not proof.

## 3. What each rule changes

On Logan Pass and Rising Wolf `chase` minus `mind` is exactly zero in every measure, so they are left out of its tables.

### `entry-chase` minus `mind` (positive falls and negative overtakes are costs)

| course | rules | pacing | short | finish | falls | ovt | shoves |
|---|---|---|---|---|---|---|---|
| Numa Woods | 2 | unpaced | +2.31 [+2.10, +2.52]* (+2.18 / +2.44) | -1.15 [-1.41, -0.89]* (-1.16 / -1.14) | +0.03 [-0.32, +0.44] (-0.04 / +0.10) | +0.19 [-0.66, +1.05] (-0.02 / +0.40) | -1.23 [-2.31, -0.12]* (-1.56 / -0.90) |
| Numa Woods | 2 | 30 | +2.33 [+2.11, +2.55]* (+2.24 / +2.42) | -1.14 [-1.40, -0.88]* (-0.95 / -1.33) | -0.11 [-0.39, +0.17] (-0.10 / -0.12) | +0.17 [-0.71, +1.07] (-0.30 / +0.65) | -1.45 [-2.63, -0.24]* (-1.80 / -1.10) |
| Numa Woods | 3 | unpaced | +2.41 [+2.19, +2.64]* (+2.50 / +2.32) | -1.11 [-1.34, -0.90]* (-1.21 / -1.02) | -0.06 [-0.26, +0.14] (-0.16 / +0.04) | -0.04 [-0.67, +0.60] (+0.52 / -0.59) | -1.13 [-2.03, -0.29]* (-0.76 / -1.50) |
| Numa Woods | 3 | 30 | +2.26 [+2.04, +2.48]* (+2.34 / +2.18) | -0.99 [-1.20, -0.78]* (-1.06 / -0.91) | +0.00 [-0.24, +0.30] (-0.10 / +0.10) | -0.46 [-1.09, +0.17] (-0.06 / -0.86) | -1.22 [-2.17, -0.30]* (-1.48 / -0.96) |
| Numa Woods | 2+3 | both | +2.33 [+2.18, +2.48]* (+2.31 / +2.34) | -1.10 [-1.26, -0.94]* (-1.10 / -1.10) | -0.04 [-0.21, +0.15] (-0.10 / +0.03) | -0.03 [-0.56, +0.49] (+0.04 / -0.10) | -1.26 [-1.90, -0.61]* (-1.40 / -1.11) |
| Iceberg Lake | 2 | unpaced | +0.52 [+0.36, +0.69]* (+0.44 / +0.60) | -0.32 [-0.48, -0.17]* (-0.30 / -0.35) | -0.24 [-0.51, +0.04] (-0.26 / -0.22) | -0.31 [-0.90, +0.28] (-0.81 / +0.19) | -0.89 [-1.71, -0.06]* (-1.40 / -0.38) |
| Iceberg Lake | 2 | 30 | +0.51 [+0.35, +0.68]* (+0.50 / +0.52) | -0.37 [-0.56, -0.19]* (-0.45 / -0.30) | -0.04 [-0.32, +0.24] (+0.04 / -0.12) | +0.03 [-0.62, +0.70] (+0.47 / -0.42) | -0.29 [-1.07, +0.50] (+0.20 / -0.78) |
| Iceberg Lake | 3 | unpaced | +0.72 [+0.56, +0.89]* (+0.78 / +0.66) | -0.35 [-0.51, -0.19]* (-0.41 / -0.29) | -0.21 [-0.53, +0.12] (-0.34 / -0.08) | +0.12 [-0.44, +0.65] (-0.08 / +0.31) | -0.41 [-1.06, +0.24] (+0.04 / -0.86) |
| Iceberg Lake | 3 | 30 | +0.71 [+0.55, +0.88]* (+0.74 / +0.68) | -0.24 [-0.41, -0.08]* (-0.29 / -0.19) | +0.09 [-0.22, +0.41] (-0.08 / +0.26) | +0.27 [-0.21, +0.74] (+0.11 / +0.43) | -0.35 [-0.98, +0.30] (+0.04 / -0.74) |
| Iceberg Lake | 2+3 | both | +0.61 [+0.50, +0.73]* (+0.61 / +0.61) | -0.32 [-0.44, -0.21]* (-0.36 / -0.28) | -0.10 [-0.30, +0.10] (-0.16 / -0.04) | +0.03 [-0.34, +0.39] (-0.08 / +0.13) | -0.48 [-0.94, -0.03]* (-0.28 / -0.69) |
| Hidden Lake | 2 | unpaced | +0.37 [+0.24, +0.52]* (+0.28 / +0.46) | -0.09 [-0.12, -0.06]* (-0.08 / -0.10) | -0.02 [-0.14, +0.10] (-0.04 / +0.00) | +0.09 [-0.07, +0.27] (+0.04 / +0.15) | -0.04 [-0.30, +0.21] (+0.00 / -0.08) |
| Hidden Lake | 2 | 30 | +0.38 [+0.25, +0.53]* (+0.26 / +0.50) | -0.09 [-0.12, -0.06]* (-0.07 / -0.10) | -0.04 [-0.16, +0.08] (-0.04 / -0.04) | +0.07 [-0.09, +0.24] (+0.01 / +0.13) | -0.08 [-0.33, +0.16] (-0.10 / -0.06) |
| Hidden Lake | 3 | unpaced | +0.33 [+0.20, +0.47]* (+0.30 / +0.36) | -0.07 [-0.10, -0.05]* (-0.09 / -0.06) | +0.00 [-0.10, +0.10] (-0.02 / +0.02) | -0.03 [-0.20, +0.13] (+0.06 / -0.11) | -0.12 [-0.34, +0.10] (-0.04 / -0.20) |
| Hidden Lake | 3 | 30 | +0.32 [+0.19, +0.46]* (+0.30 / +0.34) | -0.07 [-0.10, -0.05]* (-0.09 / -0.06) | +0.00 [-0.09, +0.10] (-0.02 / +0.02) | +0.02 [-0.16, +0.18] (+0.11 / -0.08) | -0.06 [-0.26, +0.15] (+0.00 / -0.12) |
| Hidden Lake | 2+3 | both | +0.35 [+0.26, +0.44]* (+0.28 / +0.41) | -0.08 [-0.10, -0.06]* (-0.08 / -0.08) | -0.01 [-0.10, +0.07] (-0.03 / +0.00) | +0.04 [-0.07, +0.15] (+0.06 / +0.02) | -0.07 [-0.24, +0.09] (-0.04 / -0.12) |

| course | rules | pacing | balance | knock | tree | startf | spread |
|---|---|---|---|---|---|---|---|
| Numa Woods | 2 | unpaced | +0.09 [-0.12, +0.39] (+0.02 / +0.16) | -0.07 [-0.32, +0.19] (-0.08 / -0.06) | +0.01 [+0.00, +0.03] (+0.02 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.16 [-0.05, +0.36] (+0.07 / +0.25) |
| Numa Woods | 2 | 30 | +0.05 [-0.05, +0.16] (+0.14 / -0.04) | -0.15 [-0.39, +0.09] (-0.24 / -0.06) | -0.01 [-0.03, +0.00] (+0.00 / -0.02) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.13 [-0.09, +0.33] (+0.15 / +0.11) |
| Numa Woods | 3 | unpaced | -0.06 [-0.13, -0.01]* (-0.10 / -0.02) | -0.02 [-0.20, +0.16] (-0.06 / +0.02) | +0.02 [+0.00, +0.05] (+0.00 / +0.04) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.02 [-0.12, +0.17] (-0.09 / +0.13) |
| Numa Woods | 3 | 30 | +0.08 [-0.06, +0.32] (-0.06 / +0.22) | -0.08 [-0.25, +0.08] (-0.04 / -0.12) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.14 [-0.01, +0.28] (+0.07 / +0.21) |
| Numa Woods | 2+3 | both | +0.04 [-0.04, +0.14] (+0.00 / +0.08) | -0.08 [-0.22, +0.06] (-0.10 / -0.06) | +0.01 [-0.01, +0.01] (+0.01 / +0.01) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.11 [-0.01, +0.23] (+0.05 / +0.17) |
| Iceberg Lake | 2 | unpaced | -0.01 [-0.05, +0.02] (+0.00 / -0.02) | -0.16 [-0.35, +0.02] (-0.26 / -0.06) | -0.07 [-0.28, +0.15] (+0.00 / -0.14) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.06 [-0.10, +0.22] (+0.03 / +0.10) |
| Iceberg Lake | 2 | 30 | -0.02 [-0.06, +0.02] (+0.00 / -0.04) | +0.03 [-0.17, +0.22] (-0.08 / +0.14) | -0.05 [-0.26, +0.16] (+0.12 / -0.22) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.01 [-0.16, +0.17] (-0.10 / +0.11) |
| Iceberg Lake | 3 | unpaced | -0.01 [-0.05, +0.02] (-0.04 / +0.02) | -0.03 [-0.18, +0.12] (+0.04 / -0.10) | -0.17 [-0.45, +0.11] (-0.34 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | -0.02 [-0.16, +0.12] (-0.02 / -0.02) |
| Iceberg Lake | 3 | 30 | +0.03 [-0.01, +0.08] (+0.00 / +0.06) | +0.05 [-0.12, +0.22] (+0.08 / +0.02) | +0.01 [-0.25, +0.27] (-0.16 / +0.18) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | -0.08 [-0.22, +0.05] (-0.17 / +0.01) |
| Iceberg Lake | 2+3 | both | -0.00 [-0.03, +0.02] (-0.01 / +0.01) | -0.03 [-0.15, +0.09] (-0.06 / +0.00) | -0.07 [-0.24, +0.09] (-0.10 / -0.04) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | -0.01 [-0.11, +0.10] (-0.07 / +0.05) |
| Hidden Lake | 2 | unpaced | +0.01 [+0.00, +0.03] (+0.00 / +0.02) | -0.03 [-0.15, +0.09] (-0.04 / -0.02) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.02 [-0.00, +0.04] (+0.02 / +0.02) |
| Hidden Lake | 2 | 30 | +0.01 [+0.00, +0.03] (+0.00 / +0.02) | -0.05 [-0.17, +0.07] (-0.04 / -0.06) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.02 [-0.00, +0.03] (+0.02 / +0.02) |
| Hidden Lake | 3 | unpaced | +0.01 [+0.00, +0.03] (+0.02 / +0.00) | -0.01 [-0.10, +0.09] (-0.04 / +0.02) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.05 [+0.02, +0.07]* (+0.05 / +0.04) |
| Hidden Lake | 3 | 30 | +0.01 [+0.00, +0.03] (+0.02 / +0.00) | -0.01 [-0.10, +0.08] (-0.04 / +0.02) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.04 [+0.02, +0.06]* (+0.05 / +0.04) |
| Hidden Lake | 2+3 | both | +0.01 [+0.00, +0.03] (+0.01 / +0.01) | -0.03 [-0.10, +0.06] (-0.04 / -0.01) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.03 [+0.02, +0.04]* (+0.03 / +0.03) |

`spread` is the standard deviation of the eight finish times. `startf` is falls in the first 100 m. No fall had another cause.

### `entry-clear` minus `mind` (same signs)

| course | rules | pacing | short | finish | falls | ovt | shoves |
|---|---|---|---|---|---|---|---|
| Numa Woods | 2 | unpaced | +2.82 [+2.59, +3.05]* (+2.62 / +3.02) | -1.61 [-1.90, -1.32]* (-1.56 / -1.65) | -0.08 [-0.40, +0.29] (-0.22 / +0.06) | -1.72 [-2.65, -0.79]* (-2.76 / -0.68) | -2.70 [-3.86, -1.58]* (-3.22 / -2.18) |
| Numa Woods | 2 | 30 | +2.84 [+2.61, +3.07]* (+2.74 / +2.94) | -1.59 [-1.88, -1.30]* (-1.40 / -1.77) | -0.11 [-0.39, +0.20] (-0.12 / -0.10) | -1.13 [-2.02, -0.24]* (-1.76 / -0.50) | -2.68 [-3.93, -1.43]* (-2.90 / -2.46) |
| Numa Woods | 3 | unpaced | +3.20 [+2.96, +3.44]* (+3.04 / +3.36) | -1.65 [-1.88, -1.41]* (-1.56 / -1.74) | -0.04 [-0.27, +0.20] (-0.10 / +0.02) | -0.74 [-1.42, -0.05]* (-0.57 / -0.92) | -1.58 [-2.49, -0.66]* (-1.62 / -1.54) |
| Numa Woods | 3 | 30 | +3.02 [+2.77, +3.26]* (+2.84 / +3.20) | -1.51 [-1.74, -1.29]* (-1.42 / -1.61) | -0.05 [-0.23, +0.13] (-0.04 / -0.06) | -0.87 [-1.54, -0.19]* (-0.70 / -1.04) | -1.46 [-2.39, -0.49]* (-1.84 / -1.08) |
| Numa Woods | 2+3 | both | +2.97 [+2.81, +3.13]* (+2.81 / +3.13) | -1.59 [-1.79, -1.39]* (-1.49 / -1.69) | -0.07 [-0.24, +0.10] (-0.12 / -0.02) | -1.12 [-1.67, -0.56]* (-1.45 / -0.79) | -2.10 [-2.84, -1.39]* (-2.40 / -1.81) |
| Iceberg Lake | 2 | unpaced | +0.89 [+0.69, +1.09]* (+0.72 / +1.06) | -0.47 [-0.69, -0.24]* (-0.40 / -0.53) | -0.27 [-0.61, +0.08] (-0.22 / -0.32) | -0.82 [-1.59, -0.03]* (-1.04 / -0.60) | -1.13 [-2.09, -0.15]* (-1.98 / -0.28) |
| Iceberg Lake | 2 | 30 | +0.89 [+0.69, +1.09]* (+0.78 / +1.00) | -0.60 [-0.86, -0.34]* (-0.50 / -0.70) | +0.23 [-0.14, +0.60] (+0.44 / +0.02) | -0.73 [-1.49, +0.04] (-0.72 / -0.75) | -0.69 [-1.60, +0.23] (-1.08 / -0.30) |
| Iceberg Lake | 3 | unpaced | +1.09 [+0.90, +1.29]* (+1.02 / +1.16) | -0.66 [-0.87, -0.46]* (-0.77 / -0.56) | -0.23 [-0.62, +0.16] (-0.40 / -0.06) | -0.52 [-1.15, +0.07] (-0.54 / -0.50) | -0.59 [-1.27, +0.09] (-0.44 / -0.74) |
| Iceberg Lake | 3 | 30 | +1.10 [+0.91, +1.30]* (+0.98 / +1.22) | -0.58 [-0.78, -0.38]* (-0.67 / -0.50) | -0.03 [-0.37, +0.32] (-0.08 / +0.02) | -0.23 [-0.93, +0.45] (-0.09 / -0.36) | -0.28 [-1.03, +0.46] (-0.04 / -0.52) |
| Iceberg Lake | 2+3 | both | +0.99 [+0.85, +1.13]* (+0.88 / +1.11) | -0.58 [-0.73, -0.42]* (-0.59 / -0.57) | -0.07 [-0.30, +0.16] (-0.07 / -0.09) | -0.57 [-1.02, -0.11]* (-0.60 / -0.55) | -0.67 [-1.20, -0.15]* (-0.89 / -0.46) |
| Hidden Lake | 2 | unpaced | +2.26 [+1.93, +2.60]* (+2.20 / +2.32) | -0.45 [-0.66, -0.25]* (-0.44 / -0.47) | -0.73 [-1.20, -0.26]* (-0.58 / -0.88) | -3.21 [-4.33, -2.08]* (-2.66 / -3.76) | -2.44 [-3.71, -1.20]* (-2.50 / -2.38) |
| Hidden Lake | 2 | 30 | +2.18 [+1.86, +2.50]* (+2.18 / +2.18) | -0.44 [-0.68, -0.20]* (-0.37 / -0.51) | -0.63 [-1.12, -0.15]* (-0.76 / -0.50) | -3.21 [-4.32, -2.09]* (-2.76 / -3.66) | -2.36 [-3.61, -1.13]* (-3.32 / -1.40) |
| Hidden Lake | 3 | unpaced | +2.29 [+2.01, +2.58]* (+2.02 / +2.56) | -0.43 [-0.55, -0.31]* (-0.37 / -0.49) | -0.82 [-1.27, -0.37]* (-0.74 / -0.90) | -4.11 [-5.27, -2.94]* (-3.04 / -5.19) | -1.83 [-2.93, -0.75]* (-2.04 / -1.62) |
| Hidden Lake | 3 | 30 | +2.17 [+1.88, +2.45]* (+1.88 / +2.46) | -0.41 [-0.54, -0.28]* (-0.30 / -0.52) | -0.83 [-1.26, -0.41]* (-0.78 / -0.88) | -4.35 [-5.58, -3.12]* (-2.84 / -5.86) | -1.64 [-2.70, -0.58]* (-2.16 / -1.12) |
| Hidden Lake | 2+3 | both | +2.23 [+1.98, +2.48]* (+2.07 / +2.38) | -0.43 [-0.55, -0.31]* (-0.37 / -0.50) | -0.75 [-1.14, -0.36]* (-0.71 / -0.79) | -3.72 [-4.62, -2.84]* (-2.82 / -4.62) | -2.07 [-2.98, -1.19]* (-2.50 / -1.63) |
| Logan Pass | 2 | unpaced | +1.28 [+1.08, +1.48]* (+1.16 / +1.40) | -0.28 [-0.56, +0.01] (-0.28 / -0.27) | -0.27 [-0.75, +0.21] (-0.34 / -0.20) | +0.10 [-1.17, +1.39] (+0.25 / -0.06) | -0.79 [-2.38, +0.78] (-1.36 / -0.22) |
| Logan Pass | 2 | 30 | +1.36 [+1.15, +1.57]* (+1.36 / +1.36) | -0.34 [-0.64, -0.02]* (-0.41 / -0.26) | -0.13 [-0.56, +0.30] (-0.28 / +0.02) | -0.71 [-1.87, +0.43] (-0.19 / -1.23) | -1.36 [-2.98, +0.24] (-1.86 / -0.86) |
| Logan Pass | 3 | unpaced | +1.28 [+1.08, +1.48]* (+1.16 / +1.40) | -0.29 [-0.50, -0.08]* (-0.34 / -0.24) | -0.43 [-0.88, +0.00] (-0.44 / -0.42) | -0.72 [-1.97, +0.49] (-1.05 / -0.40) | -2.21 [-3.68, -0.75]* (-2.54 / -1.88) |
| Logan Pass | 3 | 30 | +1.36 [+1.15, +1.57]* (+1.36 / +1.36) | -0.15 [-0.37, +0.07] (-0.31 / +0.01) | -0.10 [-0.52, +0.33] (-0.36 / +0.16) | -0.85 [-2.15, +0.45] (-1.22 / -0.48) | -1.28 [-2.71, +0.13] (-1.56 / -1.00) |
| Logan Pass | 2+3 | both | +1.32 [+1.13, +1.50]* (+1.26 / +1.38) | -0.26 [-0.43, -0.09]* (-0.34 / -0.19) | -0.23 [-0.58, +0.10] (-0.35 / -0.11) | -0.55 [-1.53, +0.43] (-0.55 / -0.54) | -1.41 [-2.50, -0.34]* (-1.83 / -0.99) |
| Rising Wolf | 2 | unpaced | +1.21 [+0.92, +1.51]* (+1.16 / +1.26) | -0.56 [-1.06, -0.07]* (-0.68 / -0.45) | -0.67 [-1.29, -0.05]* (-0.66 / -0.68) | -2.19 [-4.10, -0.22]* (-0.98 / -3.41) | -2.80 [-4.49, -1.12]* (-2.28 / -3.32) |
| Rising Wolf | 2 | 30 | +1.26 [+0.97, +1.56]* (+1.22 / +1.30) | -0.48 [-0.92, -0.06]* (-0.59 / -0.37) | -0.40 [-1.07, +0.28] (-0.32 / -0.48) | -1.33 [-3.16, +0.56] (-1.32 / -1.33) | -2.03 [-3.68, -0.37]* (-2.46 / -1.60) |
| Rising Wolf | 3 | unpaced | +1.21 [+0.92, +1.51]* (+1.16 / +1.26) | -0.70 [-1.04, -0.33]* (-0.26 / -1.13) | -0.73 [-1.30, -0.15]* (-0.34 / -1.12) | -2.91 [-4.80, -1.06]* (-1.49 / -4.32) | -2.89 [-4.14, -1.66]* (-2.82 / -2.96) |
| Rising Wolf | 3 | 30 | +1.26 [+0.97, +1.56]* (+1.22 / +1.30) | -0.51 [-0.88, -0.13]* (-0.25 / -0.77) | -0.46 [-1.09, +0.17] (+0.08 / -1.00) | -2.37 [-4.20, -0.56]* (-0.83 / -3.90) | -2.79 [-4.08, -1.53]* (-2.30 / -3.28) |
| Rising Wolf | 2+3 | both | +1.24 [+0.95, +1.52]* (+1.19 / +1.28) | -0.56 [-0.86, -0.27]* (-0.45 / -0.68) | -0.56 [-0.99, -0.15]* (-0.31 / -0.82) | -2.20 [-3.68, -0.73]* (-1.16 / -3.24) | -2.63 [-3.75, -1.52]* (-2.46 / -2.79) |

| course | rules | pacing | balance | knock | tree | startf | spread |
|---|---|---|---|---|---|---|---|
| Numa Woods | 2+3 | both | +0.04 [-0.04, +0.14] (+0.01 / +0.07) | -0.11 [-0.25, +0.03] (-0.14 / -0.09) | +0.00 [-0.01, +0.01] (+0.00 / +0.01) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.28 [+0.13, +0.44]* (+0.29 / +0.28) |
| Iceberg Lake | 2+3 | both | +0.01 [-0.02, +0.03] (+0.01 / +0.00) | -0.03 [-0.15, +0.09] (-0.07 / +0.01) | -0.05 [-0.25, +0.14] (-0.01 / -0.10) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | -0.08 [-0.20, +0.05] (-0.07 / -0.08) |
| Hidden Lake | 2+3 | both | -0.06 [-0.18, +0.09] (+0.01 / -0.12) | -0.69 [-1.04, -0.34]* (-0.72 / -0.67) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | +0.01 [+0.00, +0.04] (+0.03 / +0.00) | +0.16 [+0.06, +0.26]* (+0.08 / +0.25) |
| Logan Pass | 2+3 | both | -0.00 [-0.23, +0.21] (-0.17 / +0.16) | -0.23 [-0.53, +0.07] (-0.19 / -0.27) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | -0.04 [-0.09, +0.00] (-0.05 / -0.03) | -0.01 [-0.18, +0.16] (-0.10 / +0.09) |
| Rising Wolf | 2+3 | both | -0.08 [-0.23, +0.07] (-0.12 / -0.03) | -0.31 [-0.54, -0.09]* (-0.14 / -0.49) | -0.17 [-0.54, +0.18] (-0.05 / -0.30) | -0.01 [-0.03, +0.00] (+0.00 / -0.02) | +0.06 [-0.13, +0.26] (-0.11 / +0.23) |

Shortcuts a heat by fork, all cells:

| Fork | Control | `mind` | `clear` | `chase` |
|---|---|---|---|---|
| Numa Woods | 1.22 | 1.23 | 4.20 | 3.56 |
| Iceberg Lake | 5.51 | 5.48 | 6.48 | 6.10 |
| Hidden Lake, first | 1.68 | 1.68 | 3.25 | 1.68 |
| Hidden Lake, second | 7.02 | 7.02 | 7.68 | 7.37 |
| Logan Pass | 1.54 | 1.54 | 2.86 | 1.54 |
| Rising Wolf | 2.35 | 2.33 | 3.57 | 2.33 |

- **Numa Woods is the only course where riders mostly miss the shortcut today and `chase` can act.** On Iceberg Lake 5.5 of 8 already take it, on Hidden Lake's second fork 7.0 of 8. There is little left to gain.
- **Falls:** no cost in any cell, on any course. All intervals hold zero.
- **Finish:** faster in all twelve cells, clear of zero and with the same sign in both blocks: 1.10, 0.32 and 0.08 s.
- **Overtakes:** no change clear of zero in any cell. The largest cell drop is -0.46/km (Numa Woods, rules 3 at 30, [-1.09, 0.17]).
- `clear` on the two new courses: a small overtakes cost on Iceberg Lake (-0.57 [-1.02, -0.11]) and a large one on Hidden Lake (-3.72 [-4.62, -2.84]).

**Falls by stretch on Numa Woods, a heat (`mind` / `clear` / `chase`):** beside the fork 0.19 / 0.07 / 0.07; in the shortcut 0 / 0.07 / 0.09; first 100 m after the rejoin 0.10 / 0.16 / 0.16; before the row equal at 1.93. As in the first analysis, the level total hides a move: `chase` minus `mind` is -0.13 [-0.19, -0.07]* beside the fork and +0.09 [0.01, 0.19]* in it.

**Riders stuck in the Numa Woods shortcut.** 6 of 1,424 entrants fell there from lost balance, 36 times between them (`clear`: 3 of 1,681, 26 times; `mind`: 0 of 493). Two of those riders fell 11 and 12 times. A player would see that as a broken rider. It is rare, but the entrance causes it.

## 4. What a rider gains

Same rider, same seed, arm against `mind`. The choice to send is made before the row changes anything, so for the first rider sent this is close to a fair comparison. For later ones it depends a little on the first. Groups after a comma ("not in without") are also split by what happened later or in the other race: read those as description only.

### `entry-chase` (negative seconds and negative places are better; all four cells)

Row 0 of Hidden Lake, Logan Pass and Rising Wolf are left out: nobody was sent.

| course | row | rules | group | riders a heat | enter: with / without | finish, s | blocks | place change | blocks | place without / with | better / worse | win without / with | falls each | place at the row |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Numa Woods | 0 | both | not sent | 5.72 | 0.22 / 0.16 | -0.43 [-0.57, -0.29]* | -0.41 / -0.44 | +0.34 [+0.29, +0.40]* | +0.36 / +0.32 | 4.37 / 4.71 | 0.23 / 0.40 | 0.149 / 0.107 | -0.02 [-0.04, +0.00] |  |
| Numa Woods | 0 | both | not sent, in now, in before | 0.83 | 1.00 / 1.00 | -0.35 [-0.60, -0.11]* | -0.15 / -0.55 | +0.31 [+0.10, +0.51]* | +0.49 / +0.10 | 3.78 / 4.09 | 0.17 / 0.35 | 0.284 / 0.187 | -0.02 [-0.07, +0.04] |  |
| Numa Woods | 0 | both | not sent, in now, out before | 0.45 | 1.00 / 0.00 | -2.24 [-2.76, -1.74]* | -2.07 / -2.47 | -0.48 [-0.84, -0.13]* | -0.37 / -0.62 | 4.66 / 4.19 | 0.46 / 0.29 | 0.050 / 0.133 | +0.11 [+0.02, +0.22]* |  |
| Numa Woods | 0 | both | not sent, out now, in before | 0.06 | 0.00 / 1.00 | +1.52 [+0.21, +2.76]* | +1.47 / +1.54 | +1.16 [+0.27, +2.04]* | +0.44 / +1.56 | 4.20 / 5.36 | 0.16 / 0.68 | 0.160 / 0.040 | -0.20 [-0.59, +0.09] |  |
| Numa Woods | 0 | both | not sent, out now, out before | 4.38 | 0.00 / 0.00 | -0.28 [-0.43, -0.13]* | -0.28 / -0.28 | +0.42 [+0.35, +0.50]* | +0.42 / +0.42 | 4.45 / 4.87 | 0.22 / 0.42 | 0.134 / 0.090 | -0.03 [-0.05, -0.01]* |  |
| Numa Woods | 0 | both | sent | 2.28 | 1.00 / 0.15 | -2.78 [-3.06, -2.48]* | -2.87 / -2.69 | -0.86 [-1.00, -0.72]* | -0.93 / -0.79 | 4.83 / 3.97 | 0.55 / 0.21 | 0.064 / 0.171 | +0.03 [-0.02, +0.09] | 4.80 |
| Numa Woods | 0 | both | sent, in anyway | 0.34 | 1.00 / 1.00 | -1.05 [-1.44, -0.68]* | -1.06 / -1.04 | -0.08 [-0.40, +0.21] | -0.08 / -0.09 | 4.09 / 4.01 | 0.28 / 0.34 | 0.168 / 0.153 | +0.01 [-0.08, +0.09] | 4.44 |
| Numa Woods | 0 | both | sent, not in without | 1.94 | 1.00 / 0.00 | -3.08 [-3.40, -2.77]* | -3.26 / -2.93 | -0.99 [-1.17, -0.83]* | -1.12 / -0.88 | 4.96 / 3.96 | 0.60 / 0.18 | 0.045 / 0.174 | +0.03 [-0.02, +0.10] | 4.87 |
| Iceberg Lake | 0 | both | not sent | 6.90 | 0.72 / 0.68 | -0.22 [-0.32, -0.11]* | -0.28 / -0.15 | +0.05 [+0.02, +0.08]* | +0.05 / +0.05 | 4.55 / 4.60 | 0.22 / 0.26 | 0.122 / 0.120 | -0.01 [-0.04, +0.02] |  |
| Iceberg Lake | 0 | both | not sent, in now, in before | 4.65 | 1.00 / 1.00 | -0.07 [-0.16, +0.03] | -0.13 / -0.00 | +0.13 [+0.07, +0.19]* | +0.12 / +0.14 | 4.12 / 4.26 | 0.20 / 0.27 | 0.150 / 0.138 | -0.00 [-0.03, +0.03] |  |
| Iceberg Lake | 0 | both | not sent, in now, out before | 0.35 | 1.00 / 0.00 | -3.47 [-4.20, -2.65]* | -3.95 / -2.96 | -1.66 [-2.06, -1.23]* | -1.86 / -1.44 | 5.42 / 3.76 | 0.75 / 0.09 | 0.007 / 0.201 | -0.06 [-0.23, +0.13] |  |
| Iceberg Lake | 0 | both | not sent, out now, in before | 0.03 | 0.00 / 1.00 | +3.27 [+1.93, +4.56]* | +4.46 / +2.76 | +1.50 [+0.67, +2.15]* | +1.67 / +1.43 | 4.40 / 5.90 | 0.10 / 0.70 | 0.100 / 0.000 | +0.00 [-0.33, +0.33] |  |
| Iceberg Lake | 0 | both | not sent, out now, out before | 1.88 | 0.00 / 0.00 | -0.03 [-0.18, +0.12] | -0.00 / -0.06 | +0.13 [+0.03, +0.25]* | +0.21 / +0.06 | 5.44 / 5.57 | 0.18 / 0.24 | 0.072 / 0.063 | -0.02 [-0.07, +0.02] |  |
| Iceberg Lake | 0 | both | sent | 1.10 | 1.00 / 0.73 | -0.99 [-1.40, -0.59]* | -0.86 / -1.11 | -0.30 [-0.50, -0.10]* | -0.30 / -0.30 | 4.20 / 3.90 | 0.39 / 0.29 | 0.145 / 0.157 | -0.03 [-0.11, +0.05] | 4.56 |
| Iceberg Lake | 0 | both | sent, in anyway | 0.81 | 1.00 / 1.00 | -0.14 [-0.48, +0.19] | +0.14 / -0.44 | +0.09 [-0.11, +0.30] | +0.16 / +0.01 | 3.77 / 3.86 | 0.30 / 0.34 | 0.177 / 0.152 | -0.00 [-0.10, +0.09] | 4.60 |
| Iceberg Lake | 0 | both | sent, not in without | 0.29 | 0.99 / 0.00 | -3.29 [-4.23, -2.33]* | -3.89 / -2.78 | -1.35 [-1.85, -0.89]* | -1.71 / -1.05 | 5.36 / 4.01 | 0.62 / 0.14 | 0.059 / 0.169 | -0.10 [-0.26, +0.05] | 4.43 |
| Hidden Lake | 1 | both | not sent | 6.58 | 0.91 / 0.87 | -0.03 [-0.04, -0.01]* | -0.02 / -0.03 | +0.04 [+0.02, +0.06]* | +0.04 / +0.04 | 4.48 / 4.52 | 0.03 / 0.08 | 0.127 / 0.119 | +0.00 [-0.01, +0.01] |  |
| Hidden Lake | 1 | both | not sent, in now, in before | 5.74 | 1.00 / 1.00 | +0.00 [-0.00, +0.01] | +0.00 / +0.01 | +0.06 [+0.04, +0.08]* | +0.05 / +0.07 | 4.49 / 4.55 | 0.02 / 0.07 | 0.138 / 0.128 | +0.01 [-0.00, +0.02] |  |
| Hidden Lake | 1 | both | not sent, in now, out before | 0.22 | 1.00 / 0.00 | -0.92 [-1.14, -0.69]* | -0.94 / -0.91 | -0.52 [-0.88, -0.20]* | -0.69 / -0.40 | 4.64 / 4.11 | 0.43 / 0.20 | 0.011 / 0.034 | -0.11 [-0.28, +0.05] |  |
| Hidden Lake | 1 | both | not sent, out now, in before | 0.01 | 0.00 / 1.00 | +0.78 [+0.00, +1.22] | +0.78 / +0.00 | +0.50 [+0.00, +1.00] | +0.50 / +0.00 | 3.00 / 3.50 | 0.00 / 0.50 | 0.000 / 0.000 | +0.00 [+0.00, +0.00] |  |
| Hidden Lake | 1 | both | not sent, out now, out before | 0.61 | 0.00 / 0.00 | -0.02 [-0.07, +0.03] | -0.01 / -0.02 | +0.06 [-0.03, +0.15] | +0.08 / +0.04 | 4.36 / 4.42 | 0.06 / 0.10 | 0.073 / 0.065 | -0.01 [-0.06, +0.04] |  |
| Hidden Lake | 1 | both | sent | 1.42 | 1.00 / 0.90 | -0.33 [-0.41, -0.26]* | -0.37 / -0.30 | -0.19 [-0.28, -0.10]* | -0.17 / -0.21 | 4.57 / 4.39 | 0.19 / 0.09 | 0.115 / 0.154 | -0.02 [-0.05, +0.02] | 4.97 |
| Hidden Lake | 1 | both | sent, in anyway | 1.27 | 1.00 / 1.00 | -0.26 [-0.33, -0.19]* | -0.32 / -0.18 | -0.12 [-0.19, -0.05]* | -0.14 / -0.10 | 4.51 / 4.39 | 0.15 / 0.08 | 0.128 / 0.159 | +0.00 [-0.03, +0.04] | 4.96 |
| Hidden Lake | 1 | both | sent, not in without | 0.14 | 0.97 / 0.00 | -1.01 [-1.37, -0.66]* | -0.81 / -1.16 | -0.78 [-1.26, -0.32]* | -0.44 / -1.03 | 5.16 / 4.38 | 0.48 / 0.14 | 0.000 / 0.103 | -0.21 [-0.39, -0.04]* | 5.00 |

| A rider that `chase` sent | Numa Woods (912) | Iceberg Lake (440) | Hidden Lake (566) |
|---|---|---|---|
| At least two places better / worse | 33% / 8% | 21% / 12% | 7% / 1% |
| More than 1 s faster / slower | 71% / 9% | 43% / 26% | 19% / 0% |
| On the podium, without / with | 31% / 47%, +16 points [13, 20]* | 42% / 50%, +8 [3, 14]* | 35% / 39%, +4 [1, 7]* |
| Wins, without / with | 6.4% / 17.1%, +10.7 [8.1, 13.4]* | 14.5% / 15.7%, +1.1 [-3.4, 5.8] | 11.5% / 15.4%, +3.9 [1.7, 6.3]* |

- **Would the rider notice?** On Numa Woods yes: nearly three seconds, close to one place, and a much better chance of a podium. On Iceberg Lake sometimes: three in four of those riders take the shortcut anyway, and gain nothing clear by lining up. The other quarter gains 3.3 s and 1.35 places. On Hidden Lake no.
- **What it costs the others:** 0.34, 0.05 and 0.04 places. Places are shared out, so this must balance the gain. In time they lose nothing: they are 0.43, 0.22 and 0.03 s faster. I cannot say why.
- One gain is another's loss. The places and wins say who benefits, not that the heat is better.

### `entry-clear` (same signs)

| course | row | rules | group | riders a heat | enter: with / without | finish, s | blocks | place change | blocks | place without / with | better / worse | win without / with | falls each | place at the row |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Numa Woods | 0 | both | not sent | 4.87 | 0.22 / 0.14 | -0.71 [-0.88, -0.53]* | -0.66 / -0.76 | +0.39 [+0.32, +0.46]* | +0.37 / +0.42 | 4.55 / 4.94 | 0.25 / 0.43 | 0.104 / 0.053 | -0.01 [-0.04, +0.01] |  |
| Numa Woods | 0 | both | sent | 3.13 | 1.00 / 0.17 | -2.96 [-3.25, -2.67]* | -2.86 / -3.05 | -0.61 [-0.72, -0.50]* | -0.62 / -0.61 | 4.42 / 3.81 | 0.45 / 0.21 | 0.158 / 0.236 | -0.00 [-0.03, +0.03] | 4.12 |
| Numa Woods | 0 | both | sent as leader | 0.78 | 1.00 / 0.24 | -2.67 [-3.14, -2.21]* | -2.35 / -2.98 | -0.30 [-0.52, -0.09]* | -0.05 / -0.53 | 2.03 / 1.73 | 0.34 / 0.17 | 0.492 / 0.627 | -0.01 [-0.07, +0.04] | 1.00 |
| Numa Woods | 0 | both | sent from behind | 2.35 | 1.00 / 0.14 | -3.05 [-3.35, -2.75]* | -3.02 / -3.08 | -0.72 [-0.86, -0.58]* | -0.81 / -0.63 | 5.21 / 4.50 | 0.48 / 0.22 | 0.048 / 0.107 | +0.00 [-0.04, +0.05] | 5.15 |
| Iceberg Lake | 0 | both | not sent | 5.87 | 0.74 / 0.67 | -0.40 [-0.56, -0.24]* | -0.41 / -0.39 | +0.07 [+0.01, +0.12]* | +0.06 / +0.07 | 4.68 / 4.75 | 0.29 / 0.34 | 0.088 / 0.076 | -0.00 [-0.03, +0.03] |  |
| Iceberg Lake | 0 | both | sent | 2.13 | 1.00 / 0.72 | -1.07 [-1.36, -0.78]* | -1.07 / -1.06 | -0.18 [-0.32, -0.04]* | -0.17 / -0.19 | 4.00 / 3.82 | 0.34 / 0.25 | 0.227 / 0.260 | -0.03 [-0.08, +0.03] | 3.72 |
| Iceberg Lake | 0 | both | sent as leader | 0.81 | 1.00 / 0.64 | -1.07 [-1.49, -0.67]* | -1.19 / -0.96 | -0.29 [-0.50, -0.08]* | -0.33 / -0.25 | 2.17 / 1.88 | 0.34 / 0.18 | 0.480 / 0.591 | -0.04 [-0.13, +0.05] | 1.00 |
| Iceberg Lake | 0 | both | sent from behind | 1.32 | 1.00 / 0.76 | -1.06 [-1.42, -0.72]* | -0.99 / -1.13 | -0.12 [-0.30, +0.07] | -0.07 / -0.16 | 5.12 / 5.01 | 0.34 / 0.29 | 0.072 / 0.057 | -0.02 [-0.09, +0.05] | 5.40 |
| Hidden Lake | 0 | both | not sent | 7.00 | 0.32 / 0.13 | -0.32 [-0.45, -0.19]* | -0.26 / -0.38 | +0.06 [+0.03, +0.09]* | +0.07 / +0.06 | 4.56 / 4.62 | 0.30 / 0.35 | 0.115 / 0.101 | -0.06 [-0.11, -0.01]* |  |
| Hidden Lake | 0 | both | sent | 1.00 | 1.00 / 0.74 | -1.24 [-1.53, -0.94]* | -1.14 / -1.34 | -0.44 [-0.66, -0.23]* | -0.46 / -0.42 | 4.08 / 3.64 | 0.41 / 0.21 | 0.195 / 0.295 | -0.33 [-0.45, -0.20]* | 3.85 |
| Hidden Lake | 0 | both | sent as leader | 0.23 | 1.00 / 0.67 | -1.36 [-1.95, -0.82]* | -0.92 / -1.90 | -0.38 [-0.75, -0.04]* | -0.29 / -0.50 | 3.26 / 2.87 | 0.38 / 0.21 | 0.278 / 0.422 | -0.41 [-0.65, -0.17]* | 1.00 |
| Hidden Lake | 0 | both | sent from behind | 0.78 | 1.00 / 0.76 | -1.20 [-1.52, -0.87]* | -1.21 / -1.19 | -0.46 [-0.71, -0.21]* | -0.52 / -0.41 | 4.32 / 3.86 | 0.42 / 0.21 | 0.171 / 0.258 | -0.30 [-0.44, -0.17]* | 4.68 |
| Hidden Lake | 1 | both | not sent | 4.57 | 0.93 / 0.87 | -0.21 [-0.36, -0.08]* | -0.14 / -0.28 | +0.12 [+0.05, +0.18]* | +0.09 / +0.15 | 4.39 / 4.51 | 0.31 / 0.38 | 0.123 / 0.085 | -0.04 [-0.10, +0.02] |  |
| Hidden Lake | 1 | both | sent | 3.43 | 1.00 / 0.89 | -0.72 [-0.90, -0.54]* | -0.67 / -0.78 | -0.16 [-0.24, -0.07]* | -0.12 / -0.19 | 4.64 / 4.48 | 0.33 / 0.28 | 0.128 / 0.178 | -0.16 [-0.22, -0.10]* | 4.53 |
| Hidden Lake | 1 | both | sent as leader | 0.63 | 1.00 / 0.88 | -2.03 [-2.40, -1.66]* | -1.94 / -2.15 | -1.12 [-1.43, -0.83]* | -1.06 / -1.21 | 3.02 / 1.90 | 0.53 / 0.13 | 0.310 / 0.595 | -0.40 [-0.54, -0.26]* | 1.00 |
| Hidden Lake | 1 | both | sent from behind | 2.80 | 1.00 / 0.89 | -0.43 [-0.62, -0.23]* | -0.35 / -0.51 | +0.06 [-0.04, +0.16] | +0.11 / +0.01 | 5.01 / 5.07 | 0.28 / 0.31 | 0.087 / 0.084 | -0.11 [-0.17, -0.05]* | 5.33 |
| Logan Pass | 0 | both | not sent | 7.00 | 0.27 / 0.15 | -0.33 [-0.51, -0.14]* | -0.41 / -0.24 | -0.05 [-0.09, -0.00]* | -0.06 / -0.04 | 4.53 / 4.48 | 0.40 / 0.37 | 0.123 / 0.127 | -0.03 [-0.08, +0.02] |  |
| Logan Pass | 0 | both | sent | 1.00 | 1.00 / 0.48 | +0.17 [-0.31, +0.64] | +0.18 / +0.15 | +0.34 [+0.02, +0.65]* | +0.40 / +0.27 | 4.29 / 4.63 | 0.34 / 0.47 | 0.140 / 0.113 | -0.04 [-0.20, +0.12] | 5.87 |
| Logan Pass | 0 | both | sent as leader | 0.03 | 1.00 / 0.20 | -1.04 [-2.82, +1.62] | +1.62 / -1.70 | -0.60 [-1.50, +1.50] | +1.50 / -1.12 | 3.80 / 3.20 | 0.60 / 0.30 | 0.000 / 0.200 | -1.10 [-2.50, +1.00] | 1.00 |
| Logan Pass | 0 | both | sent from behind | 0.97 | 1.00 / 0.49 | +0.20 [-0.29, +0.68] | +0.16 / +0.23 | +0.36 [+0.04, +0.68]* | +0.39 / +0.33 | 4.31 / 4.66 | 0.33 / 0.47 | 0.144 / 0.110 | -0.02 [-0.16, +0.14] | 5.99 |
| Rising Wolf | 0 | both | not sent | 7.00 | 0.37 / 0.27 | -0.51 [-0.83, -0.20]* | -0.48 / -0.55 | +0.04 [-0.01, +0.09] | -0.03 / +0.11 | 4.50 / 4.54 | 0.39 / 0.41 | 0.126 / 0.122 | -0.05 [-0.10, +0.01] |  |
| Rising Wolf | 0 | both | sent | 1.00 | 1.00 / 0.47 | -0.91 [-1.48, -0.35]* | -0.21 / -1.61 | -0.28 [-0.64, +0.07] | +0.20 / -0.76 | 4.51 / 4.23 | 0.42 / 0.37 | 0.115 / 0.145 | -0.23 [-0.42, -0.05]* | 5.35 |
| Rising Wolf | 0 | both | sent as leader | 0.01 | 1.00 / 1.00 | +1.22 [-1.21, +2.43] | +1.22 / +0.00 | +0.50 [-1.50, +1.50] | +0.50 / +0.00 | 3.00 / 3.50 | 0.33 / 0.67 | 0.333 / 0.000 | -0.17 [-1.00, +0.25] | 1.00 |
| Rising Wolf | 0 | both | sent from behind | 0.98 | 1.00 / 0.46 | -0.94 [-1.52, -0.37]* | -0.25 / -1.61 | -0.29 [-0.64, +0.06] | +0.19 / -0.76 | 4.53 / 4.24 | 0.42 / 0.37 | 0.112 / 0.147 | -0.23 [-0.43, -0.05]* | 5.42 |

Under `clear` a leader that is sent gains 2.7 s on Numa Woods and wins more. That is the string-out the first analysis suspected.

## 5. Against the control, and rule R4

Falls and overtakes are arm / control. Marks: falls at most 1.05, overtakes at least 0.95.

### `entry-chase`

| rules | pacing | course | falls | ratio | blocks | P400 / P400u | overtakes/km | ratio | blocks | P400 / P400u | finish | reading |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced | Numa Woods | 2.89 / 2.76 | 1.047 [0.926, 1.197] | 1.046 / 1.048 | 0.53 / 0.55 | 28.68 / 28.45 | 1.008 [0.976, 1.043] | 1.005 / 1.012 | 1.00 / 1.00 | -1.17 [-1.44, -0.91]* |  |
| 2 | 30 | Numa Woods | 2.67 / 2.76 | 0.967 [0.871, 1.078] | 0.969 / 0.966 | 1.00 / 0.91 | 28.48 / 28.45 | 1.001 [0.970, 1.034] | 0.984 / 1.018 | 1.00 / 1.00 | -1.07 [-1.34, -0.81]* |  |
| 3 | unpaced | Numa Woods | 2.52 / 2.53 | 0.996 [0.925, 1.069] | 0.967 / 1.023 | 1.00 / 0.89 | 28.32 / 28.41 | 0.997 [0.975, 1.021] | 1.006 / 0.988 | 1.00 / 1.00 | -1.15 [-1.39, -0.91]* |  |
| 3 | 30 | Numa Woods | 2.49 / 2.53 | 0.984 [0.891, 1.108] | 0.950 / 1.015 | 0.99 / 0.85 | 28.15 / 28.41 | 0.991 [0.969, 1.014] | 1.009 / 0.973 | 1.00 / 1.00 | -1.03 [-1.25, -0.81]* |  |
| 2 | unpaced | Iceberg Lake | 4.32 / 4.64 | 0.931 [0.872, 0.995] | 0.964 / 0.900 | 1.00 / 1.00 | 27.87 / 28.27 | 0.986 [0.964, 1.009] | 0.971 / 1.001 | 1.00 / 1.00 | -0.40 [-0.58, -0.24]* |  |
| 2 | 30 | Iceberg Lake | 4.46 / 4.64 | 0.961 [0.902, 1.025] | 1.000 / 0.925 | 1.00 / 0.99 | 28.40 / 28.27 | 1.005 [0.981, 1.030] | 1.019 / 0.990 | 1.00 / 1.00 | -0.42 [-0.60, -0.25]* |  |
| 3 | unpaced | Iceberg Lake | 4.50 / 4.74 | 0.949 [0.882, 1.024] | 0.913 / 0.987 | 1.00 / 0.99 | 29.32 / 29.20 | 1.004 [0.986, 1.022] | 0.998 / 1.010 | 1.00 / 1.00 | -0.33 [-0.50, -0.17]* |  |
| 3 | 30 | Iceberg Lake | 4.76 / 4.74 | 1.004 [0.935, 1.082] | 0.963 / 1.047 | 0.99 / 0.87 | 29.66 / 29.20 | 1.016 [0.999, 1.033] | 1.017 / 1.015 | 1.00 / 1.00 | -0.25 [-0.43, -0.08]* |  |
| 2 | unpaced | Hidden Lake | 4.78 / 4.81 | 0.994 [0.966, 1.022] | 0.983 / 1.004 | 1.00 / 1.00 | 25.80 / 25.73 | 1.003 [0.996, 1.010] | 1.000 / 1.006 | 1.00 / 1.00 | -0.10 [-0.14, -0.07]* |  |
| 2 | 30 | Hidden Lake | 4.76 / 4.81 | 0.990 [0.963, 1.017] | 0.988 / 0.992 | 1.00 / 1.00 | 25.78 / 25.73 | 1.002 [0.995, 1.009] | 0.999 / 1.005 | 1.00 / 1.00 | -0.10 [-0.13, -0.06]* |  |
| 3 | unpaced | Hidden Lake | 4.53 / 4.52 | 1.002 [0.981, 1.024] | 0.996 / 1.009 | 1.00 / 1.00 | 28.70 / 28.72 | 0.999 [0.993, 1.005] | 1.002 / 0.997 | 1.00 / 1.00 | -0.07 [-0.10, -0.05]* |  |
| 3 | 30 | Hidden Lake | 4.53 / 4.52 | 1.002 [0.982, 1.024] | 0.996 / 1.009 | 1.00 / 1.00 | 28.74 / 28.72 | 1.001 [0.995, 1.007] | 1.004 / 0.998 | 1.00 / 1.00 | -0.07 [-0.10, -0.05]* |  |
| 2 | unpaced | Logan Pass | 4.26 / 4.26 | 1.000 [0.986, 1.015] | 1.000 / 1.000 | 1.00 / 1.00 | 24.82 / 24.84 | 0.999 [0.997, 1.001] | 0.998 / 1.000 | 1.00 / 1.00 | -0.00 [-0.01, +0.01] |  |
| 2 | 30 | Logan Pass | 4.24 / 4.26 | 0.995 [0.981, 1.010] | 0.991 / 1.000 | 1.00 / 1.00 | 24.80 / 24.84 | 0.998 [0.996, 1.000] | 0.996 / 1.000 | 1.00 / 1.00 | +0.00 [-0.02, +0.03] |  |
| 3 | unpaced | Logan Pass | 4.19 / 4.20 | 0.998 [0.989, 1.005] | 0.995 / 1.000 | 1.00 / 1.00 | 26.50 / 26.50 | 1.000 [0.997, 1.002] | 1.001 / 0.998 | 1.00 / 1.00 | +0.01 [-0.00, +0.02] |  |
| 3 | 30 | Logan Pass | 4.20 / 4.20 | 1.000 [0.988, 1.012] | 0.991 / 1.010 | 1.00 / 1.00 | 26.46 / 26.50 | 0.998 [0.994, 1.001] | 0.997 / 0.999 | 1.00 / 1.00 | +0.02 [+0.00, +0.04]* |  |
| 2 | unpaced | Rising Wolf | 11.43 / 13.00 | 0.879 [0.834, 0.926] | 0.835 / 0.926 | 1.00 / 1.00 | 36.66 / 37.15 | 0.987 [0.957, 1.017] | 0.976 / 0.998 | 1.00 / 0.99 | -0.46 [-0.72, -0.20]* |  |
| 2 | 30 | Rising Wolf | 11.52 / 13.00 | 0.886 [0.846, 0.927] | 0.835 / 0.940 | 1.00 / 1.00 | 36.65 / 37.15 | 0.987 [0.959, 1.015] | 0.982 / 0.992 | 1.00 / 0.99 | -0.48 [-0.73, -0.25]* |  |
| 3 | unpaced | Rising Wolf | 11.61 / 12.01 | 0.967 [0.932, 1.002] | 0.969 / 0.964 | 1.00 / 1.00 | 38.43 / 38.26 | 1.004 [0.983, 1.026] | 1.004 / 1.005 | 1.00 / 1.00 | -0.17 [-0.36, +0.02] |  |
| 3 | 30 | Rising Wolf | 11.53 / 12.01 | 0.960 [0.924, 0.997] | 0.952 / 0.967 | 1.00 / 1.00 | 38.42 / 38.26 | 1.004 [0.981, 1.027] | 1.009 / 0.999 | 1.00 / 1.00 | -0.20 [-0.39, -0.01]* |  |

### `entry-clear`

| rules | pacing | course | falls | ratio | blocks | P400 / P400u | overtakes/km | ratio | blocks | P400 / P400u | finish | reading |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced | Numa Woods | 2.78 / 2.76 | 1.007 [0.891, 1.148] | 0.977 / 1.034 | 0.89 / 0.74 | 26.77 / 28.45 | 0.941 [0.909, 0.974] | 0.909 / 0.974 | 0.15 / 0.32 | -1.63 [-1.93, -1.33]* | overtakes over the line as a point estimate |
| 2 | 30 | Numa Woods | 2.67 / 2.76 | 0.967 [0.868, 1.085] | 0.962 / 0.973 | 1.00 / 0.90 | 27.18 / 28.45 | 0.955 [0.924, 0.987] | 0.933 / 0.978 | 0.74 / 0.60 | -1.52 [-1.83, -1.22]* |  |
| 3 | unpaced | Numa Woods | 2.54 / 2.53 | 1.004 [0.924, 1.094] | 0.992 / 1.015 | 0.98 / 0.82 | 27.61 / 28.41 | 0.972 [0.948, 0.997] | 0.968 / 0.976 | 1.00 / 0.95 | -1.68 [-1.93, -1.44]* |  |
| 3 | 30 | Numa Woods | 2.44 / 2.53 | 0.964 [0.895, 1.038] | 0.975 / 0.955 | 1.00 / 0.98 | 27.74 / 28.41 | 0.977 [0.953, 1.001] | 0.986 / 0.966 | 1.00 / 0.98 | -1.55 [-1.78, -1.33]* |  |
| 2 | unpaced | Iceberg Lake | 4.29 / 4.64 | 0.925 [0.853, 1.002] | 0.973 / 0.880 | 1.00 / 1.00 | 27.36 / 28.27 | 0.968 [0.941, 0.997] | 0.963 / 0.973 | 1.00 / 0.87 | -0.55 [-0.77, -0.32]* |  |
| 2 | 30 | Iceberg Lake | 4.73 / 4.64 | 1.019 [0.941, 1.104] | 1.090 / 0.954 | 0.93 / 0.73 | 27.64 / 28.27 | 0.978 [0.951, 1.005] | 0.977 / 0.978 | 1.00 / 0.96 | -0.65 [-0.92, -0.38]* |  |
| 3 | unpaced | Iceberg Lake | 4.48 / 4.74 | 0.945 [0.870, 1.030] | 0.900 / 0.991 | 1.00 / 0.99 | 28.68 / 29.20 | 0.982 [0.963, 1.002] | 0.982 / 0.983 | 1.00 / 1.00 | -0.65 [-0.84, -0.44]* |  |
| 3 | 30 | Iceberg Lake | 4.64 / 4.74 | 0.979 [0.908, 1.058] | 0.963 / 0.996 | 1.00 / 0.94 | 29.16 / 29.20 | 0.999 [0.977, 1.021] | 1.010 / 0.988 | 1.00 / 1.00 | -0.59 [-0.79, -0.39]* |  |
| 2 | unpaced | Hidden Lake | 4.07 / 4.81 | 0.846 [0.761, 0.942] | 0.872 / 0.820 | 1.00 / 1.00 | 22.49 / 25.73 | 0.874 [0.833, 0.917] | 0.894 / 0.855 | 0.00 / 0.00 | -0.46 [-0.68, -0.26]* | **overtakes miss** (interval) |
| 2 | 30 | Hidden Lake | 4.17 / 4.81 | 0.867 [0.777, 0.966] | 0.839 / 0.895 | 1.00 / 1.00 | 22.51 / 25.73 | 0.875 [0.834, 0.916] | 0.890 / 0.860 | 0.00 / 0.00 | -0.45 [-0.68, -0.21]* | **overtakes miss** (interval) |
| 3 | unpaced | Hidden Lake | 3.71 / 4.52 | 0.821 [0.734, 0.916] | 0.838 / 0.804 | 1.00 / 1.00 | 24.61 / 28.72 | 0.857 [0.820, 0.896] | 0.892 / 0.823 | 0.00 / 0.00 | -0.43 [-0.55, -0.30]* | **overtakes miss** (interval) |
| 3 | 30 | Hidden Lake | 3.70 / 4.52 | 0.819 [0.735, 0.908] | 0.829 / 0.808 | 1.00 / 1.00 | 24.37 / 28.72 | 0.849 [0.810, 0.889] | 0.899 / 0.800 | 0.00 / 0.00 | -0.41 [-0.54, -0.28]* | **overtakes miss** (interval) |
| 2 | unpaced | Logan Pass | 3.99 / 4.26 | 0.937 [0.830, 1.054] | 0.920 / 0.953 | 1.00 / 0.95 | 24.91 / 24.84 | 1.003 [0.954, 1.056] | 1.008 / 0.998 | 1.00 / 0.97 | -0.28 [-0.56, +0.01] |  |
| 2 | 30 | Logan Pass | 4.11 / 4.26 | 0.965 [0.865, 1.075] | 0.925 / 1.005 | 1.00 / 0.91 | 24.09 / 24.84 | 0.970 [0.925, 1.016] | 0.988 / 0.952 | 0.96 / 0.78 | -0.33 [-0.64, -0.02]* |  |
| 3 | unpaced | Logan Pass | 3.76 / 4.20 | 0.895 [0.799, 0.997] | 0.894 / 0.897 | 1.00 / 0.99 | 25.77 / 26.50 | 0.972 [0.927, 1.019] | 0.962 / 0.982 | 0.98 / 0.81 | -0.28 [-0.49, -0.07]* |  |
| 3 | 30 | Logan Pass | 4.10 / 4.20 | 0.976 [0.882, 1.082] | 0.908 / 1.049 | 1.00 / 0.89 | 25.61 / 26.50 | 0.966 [0.919, 1.015] | 0.952 / 0.981 | 0.91 / 0.73 | -0.13 [-0.35, +0.09] |  |
| 2 | unpaced | Rising Wolf | 10.76 / 13.00 | 0.828 [0.783, 0.874] | 0.785 / 0.872 | 1.00 / 1.00 | 34.46 / 37.15 | 0.928 [0.875, 0.985] | 0.950 / 0.903 | 0.06 / 0.23 | -1.03 [-1.48, -0.58]* | overtakes over the line as a point estimate |
| 2 | 30 | Rising Wolf | 11.12 / 13.00 | 0.855 [0.807, 0.905] | 0.811 / 0.902 | 1.00 / 1.00 | 35.32 / 37.15 | 0.951 [0.901, 1.006] | 0.947 / 0.955 | 0.52 / 0.50 | -0.96 [-1.37, -0.56]* |  |
| 3 | unpaced | Rising Wolf | 10.88 / 12.01 | 0.906 [0.856, 0.956] | 0.940 / 0.873 | 1.00 / 1.00 | 35.52 / 38.26 | 0.928 [0.882, 0.976] | 0.965 / 0.890 | 0.04 / 0.22 | -0.87 [-1.21, -0.51]* | overtakes over the line as a point estimate |
| 3 | 30 | Rising Wolf | 11.07 / 12.01 | 0.922 [0.869, 0.976] | 0.959 / 0.886 | 1.00 / 1.00 | 36.05 / 38.26 | 0.942 [0.897, 0.988] | 0.988 / 0.895 | 0.25 / 0.38 | -0.71 [-1.10, -0.32]* | overtakes over the line as a point estimate |

### `mind` (no entrance)

| rules | pacing | course | falls | ratio | blocks | P400 / P400u | overtakes/km | ratio | blocks | P400 / P400u | finish | reading |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced | Numa Woods | 2.86 / 2.76 | 1.036 [0.983, 1.099] | 1.062 / 1.014 | 0.82 / 0.68 | 28.50 / 28.45 | 1.002 [0.987, 1.015] | 1.005 / 0.998 | 1.00 / 1.00 | -0.02 [-0.10, +0.05] |  |
| 2 | 30 | Numa Woods | 2.78 / 2.76 | 1.007 [0.966, 1.049] | 1.008 / 1.007 | 1.00 / 0.96 | 28.30 / 28.45 | 0.995 [0.982, 1.009] | 0.994 / 0.995 | 1.00 / 1.00 | +0.06 [-0.03, +0.17] |  |
| 3 | unpaced | Numa Woods | 2.58 / 2.53 | 1.020 [0.980, 1.065] | 1.033 / 1.008 | 1.00 / 0.89 | 28.36 / 28.41 | 0.998 [0.987, 1.010] | 0.988 / 1.009 | 1.00 / 1.00 | -0.03 [-0.14, +0.08] |  |
| 3 | 30 | Numa Woods | 2.49 / 2.53 | 0.984 [0.944, 1.026] | 0.992 / 0.977 | 1.00 / 1.00 | 28.61 / 28.41 | 1.007 [0.998, 1.018] | 1.011 / 1.004 | 1.00 / 1.00 | -0.04 [-0.15, +0.07] |  |
| 2 | unpaced | Iceberg Lake | 4.56 / 4.64 | 0.983 [0.946, 1.023] | 1.022 / 0.946 | 1.00 / 1.00 | 28.18 / 28.27 | 0.997 [0.987, 1.006] | 1.000 / 0.994 | 1.00 / 1.00 | -0.08 [-0.17, -0.00]* |  |
| 2 | 30 | Iceberg Lake | 4.50 / 4.64 | 0.970 [0.941, 0.998] | 0.991 / 0.950 | 1.00 / 1.00 | 28.38 / 28.27 | 1.004 [0.995, 1.013] | 1.002 / 1.005 | 1.00 / 1.00 | -0.05 [-0.14, +0.04] |  |
| 3 | unpaced | Iceberg Lake | 4.71 / 4.74 | 0.994 [0.963, 1.027] | 0.983 / 1.004 | 1.00 / 1.00 | 29.20 / 29.20 | 1.000 [0.993, 1.007] | 1.001 / 1.000 | 1.00 / 1.00 | +0.02 [-0.04, +0.10] |  |
| 3 | 30 | Iceberg Lake | 4.67 / 4.74 | 0.985 [0.960, 1.013] | 0.979 / 0.991 | 1.00 / 1.00 | 29.39 / 29.20 | 1.007 [0.997, 1.016] | 1.013 / 1.000 | 1.00 / 1.00 | -0.01 [-0.08, +0.06] |  |
| 2 | unpaced | Hidden Lake | 4.80 / 4.81 | 0.998 [0.985, 1.010] | 0.992 / 1.004 | 1.00 / 1.00 | 25.70 / 25.73 | 0.999 [0.996, 1.002] | 0.998 / 1.000 | 1.00 / 1.00 | -0.01 [-0.03, +0.00] |  |
| 2 | 30 | Hidden Lake | 4.80 / 4.81 | 0.998 [0.989, 1.007] | 0.996 / 1.000 | 1.00 / 1.00 | 25.72 / 25.73 | 1.000 [0.996, 1.003] | 0.999 / 1.000 | 1.00 / 1.00 | -0.01 [-0.03, +0.01] |  |
| 3 | unpaced | Hidden Lake | 4.53 / 4.52 | 1.002 [1.000, 1.007] | 1.000 / 1.004 | 1.00 / 1.00 | 28.72 / 28.72 | 1.000 [1.000, 1.001] | 1.000 / 1.000 | 1.00 / 1.00 | +0.00 [-0.00, +0.00] |  |
| 3 | 30 | Hidden Lake | 4.53 / 4.52 | 1.002 [1.000, 1.007] | 1.000 / 1.004 | 1.00 / 1.00 | 28.72 / 28.72 | 1.000 [1.000, 1.001] | 1.000 / 1.000 | 1.00 / 1.00 | +0.00 [-0.00, +0.00] |  |
| 2 | unpaced | Logan Pass | 4.26 / 4.26 | 1.000 [0.986, 1.015] | 1.000 / 1.000 | 1.00 / 1.00 | 24.82 / 24.84 | 0.999 [0.997, 1.001] | 0.998 / 1.000 | 1.00 / 1.00 | -0.00 [-0.01, +0.01] |  |
| 2 | 30 | Logan Pass | 4.24 / 4.26 | 0.995 [0.981, 1.010] | 0.991 / 1.000 | 1.00 / 1.00 | 24.80 / 24.84 | 0.998 [0.996, 1.000] | 0.996 / 1.000 | 1.00 / 1.00 | +0.00 [-0.02, +0.03] |  |
| 3 | unpaced | Logan Pass | 4.19 / 4.20 | 0.998 [0.989, 1.005] | 0.995 / 1.000 | 1.00 / 1.00 | 26.50 / 26.50 | 1.000 [0.997, 1.002] | 1.001 / 0.998 | 1.00 / 1.00 | +0.01 [-0.00, +0.02] |  |
| 3 | 30 | Logan Pass | 4.20 / 4.20 | 1.000 [0.988, 1.012] | 0.991 / 1.010 | 1.00 / 1.00 | 26.46 / 26.50 | 0.998 [0.994, 1.001] | 0.997 / 0.999 | 1.00 / 1.00 | +0.02 [+0.00, +0.04]* |  |
| 2 | unpaced | Rising Wolf | 11.43 / 13.00 | 0.879 [0.834, 0.926] | 0.835 / 0.926 | 1.00 / 1.00 | 36.66 / 37.15 | 0.987 [0.957, 1.017] | 0.976 / 0.998 | 1.00 / 0.99 | -0.46 [-0.72, -0.20]* |  |
| 2 | 30 | Rising Wolf | 11.52 / 13.00 | 0.886 [0.846, 0.927] | 0.835 / 0.940 | 1.00 / 1.00 | 36.65 / 37.15 | 0.987 [0.959, 1.015] | 0.982 / 0.992 | 1.00 / 0.99 | -0.48 [-0.73, -0.25]* |  |
| 3 | unpaced | Rising Wolf | 11.61 / 12.01 | 0.967 [0.932, 1.002] | 0.969 / 0.964 | 1.00 / 1.00 | 38.43 / 38.26 | 1.004 [0.983, 1.026] | 1.004 / 1.005 | 1.00 / 1.00 | -0.17 [-0.36, +0.02] |  |
| 3 | 30 | Rising Wolf | 11.53 / 12.01 | 0.960 [0.924, 0.997] | 0.952 / 0.967 | 1.00 / 1.00 | 38.42 / 38.26 | 1.004 [0.981, 1.027] | 1.009 / 0.999 | 1.00 / 1.00 | -0.20 [-0.39, -0.01]* |  |

| | `chase` | `clear` | `mind` |
|---|---|---|---|
| R4 as written, all 20 cells here | **Passes** | Fails: overtakes under 0.95 in 8 (Hidden Lake 4, Rising Wolf 3, Numa Woods 1) | No cell over a line |
| R4 as written, its own twelve cells (Logan Pass, Rising Wolf, Numa Woods) | **Passes**, eight of them because nothing happens | Fails in 4 | - |
| As amended (N1) | No miss | **Miss shown on Hidden Lake, all four cells** (0.849 to 0.875) | No miss |
| All 20 cells pass at 400 seeds: P400 / P400u | 0.52 / 0.36 | 0.00 / 0.00 | 0.82 / 0.57 |
| The twelve cells where `chase` acts | 0.52 / 0.36 | 0.00 / 0.00 | 0.82 / 0.59 |

- **`mind` alone misses nowhere**, so no result here is excused or spoiled by it.
- **The whole risk for `chase` is one number:** falls on Numa Woods, rules 2 unpaced, 1.047 (P400u 0.55). `mind` is at 1.036 in the same cell (0.68). Pooled over the four Numa Woods cells `chase` is at 0.999 [0.936, 1.070] and `mind` at 1.012 [0.985, 1.043].
- `chase` has a wider spread of falls than `mind`, because of the rare stuck rider. That is why its chance is lower although its average is not.
- Its overtakes look safe: P400u is 0.99 or more in every cell.
- Garden Wall is not in this run. It has no entrance row, and it is `mind`'s own weak cell **[read, `an-entry.md`]**. A full set of 20 cells with Garden Wall would do worse than the chances above, with or without the entrance.

## 6. Does the field close up? No. But it no longer strings out

### `entry-chase` minus `mind` (positive margin, top4 and first-last mean a wider field)

| course | rules | pacing | margin | top4 | first-last | lead | within30 | close | snowP | rangeP | tow |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Numa Woods | 2+3 | both | +0.03 [-0.21, +0.27] (-0.13 / +0.18) | +0.06 [-0.18, +0.31] (-0.07 / +0.20) | +0.33 [-0.04, +0.68] (+0.07 / +0.59) | +0.15 [-0.07, +0.36] (+0.19 / +0.10) | -0.006 [-0.013, +0.001] (-0.005 / -0.007) | -1.74 [-2.37, -1.10]* (-1.67 / -1.80) | +0.18 [-0.66, +1.04] (+0.25 / +0.11) | -0.24 [-0.60, +0.11] (-0.18 / -0.31) | -5.55 [-6.94, -4.16]* (-6.47 / -4.63) |
| Iceberg Lake | 2+3 | both | -0.03 [-0.17, +0.12] (+0.05 / -0.10) | +0.05 [-0.13, +0.23] (+0.01 / +0.10) | +0.01 [-0.31, +0.32] (-0.03 / +0.05) | +0.00 [-0.17, +0.18] (+0.05 / -0.04) | -0.000 [-0.005, +0.005] (+0.004 / -0.005) | -0.46 [-0.96, +0.04] (-0.53 / -0.40) | -0.32 [-0.94, +0.30] (-0.39 / -0.24) | +0.36 [+0.08, +0.66]* (+0.23 / +0.50) | -1.09 [-2.06, -0.12]* (-0.61 / -1.56) |
| Hidden Lake | 2+3 | both | -0.04 [-0.09, +0.00] (-0.00 / -0.08) | -0.04 [-0.10, +0.02] (+0.02 / -0.09) | +0.06 [+0.03, +0.10]* (+0.11 / +0.02) | +0.07 [+0.01, +0.12]* (+0.07 / +0.06) | -0.002 [-0.004, -0.001]* (-0.003 / -0.001) | -0.00 [-0.16, +0.15] (+0.01 / -0.01) | +0.06 [-0.11, +0.24] (+0.09 / +0.04) | +0.00 [+0.00, +0.00] (+0.00 / +0.00) | -0.41 [-0.65, -0.18]* (-0.27 / -0.54) |

`margin` is second minus first, `top4` fourth minus first, `first-last` last minus first, in seconds. `within30` is the share of time within 30 m of another rider. `close` is close passes, `snowP` passes on snow, `rangeP` passes at the range.

### `entry-clear` minus `mind` (same signs)

| course | rules | pacing | margin | top4 | first-last | lead | within30 | close | snowP | rangeP | tow |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Numa Woods | 2+3 | both | +0.32 [+0.03, +0.61]* (-0.04 / +0.67) | +0.44 [+0.14, +0.75]* (+0.18 / +0.69) | +0.97 [+0.46, +1.48]* (+0.87 / +1.08) | -0.62 [-0.89, -0.37]* (-0.52 / -0.73) | -0.025 [-0.034, -0.017]* (-0.029 / -0.022) | -2.79 [-3.48, -2.11]* (-3.17 / -2.42) | -1.72 [-2.65, -0.79]* (-2.37 / -1.07) | -0.52 [-0.92, -0.11]* (-0.53 / -0.50) | -7.49 [-9.04, -5.93]* (-9.05 / -5.92) |
| Iceberg Lake | 2+3 | both | +0.02 [-0.18, +0.22] (+0.10 / -0.06) | +0.14 [-0.09, +0.38] (+0.11 / +0.17) | -0.17 [-0.57, +0.21] (-0.08 / -0.27) | -0.33 [-0.57, -0.09]* (-0.29 / -0.37) | -0.005 [-0.011, +0.000] (-0.007 / -0.004) | -0.75 [-1.32, -0.17]* (-0.69 / -0.81) | -1.28 [-2.08, -0.46]* (-1.23 / -1.33) | +0.13 [-0.23, +0.48] (+0.04 / +0.23) | -2.11 [-3.23, -1.03]* (-2.28 / -1.95) |
| Hidden Lake | 2+3 | both | +0.17 [-0.01, +0.34] (+0.27 / +0.07) | +0.13 [-0.10, +0.35] (+0.25 / +0.01) | +0.49 [+0.15, +0.81]* (+0.42 / +0.55) | -0.72 [-1.01, -0.43]* (-0.74 / -0.71) | -0.020 [-0.029, -0.012]* (-0.017 / -0.023) | -3.00 [-3.84, -2.13]* (-2.50 / -3.49) | -4.27 [-5.35, -3.20]* (-3.44 / -5.11) | -1.60 [-2.35, -0.87]* (-1.02 / -2.19) | -8.69 [-10.46, -6.97]* (-7.74 / -9.63) |
| Logan Pass | 2+3 | both | -0.09 [-0.27, +0.09] (-0.13 / -0.05) | +0.01 [-0.25, +0.27] (+0.13 / -0.11) | +0.02 [-0.52, +0.52] (-0.28 / +0.31) | -0.06 [-0.45, +0.33] (-0.15 / +0.03) | -0.006 [-0.016, +0.004] (-0.004 / -0.008) | -2.41 [-3.58, -1.23]* (-2.10 / -2.71) | -0.57 [-2.27, +1.09] (-0.38 / -0.76) | -0.53 [-1.40, +0.33] (-0.72 / -0.33) | -8.36 [-10.79, -5.95]* (-8.34 / -8.38) |
| Rising Wolf | 2+3 | both | +0.16 [-0.06, +0.38] (+0.11 / +0.20) | +0.19 [-0.11, +0.50] (+0.23 / +0.16) | +0.30 [-0.31, +0.92] (-0.19 / +0.79) | -0.64 [-1.13, -0.15]* (-0.23 / -1.03) | -0.011 [-0.020, -0.003]* (+0.001 / -0.024) | -3.65 [-5.07, -2.23]* (-3.25 / -4.05) | -3.30 [-5.58, -0.99]* (-1.60 / -5.00) | -0.66 [-1.38, +0.04] (-0.47 / -0.84) | -7.21 [-10.09, -4.39]* (-6.18 / -8.25) |

### `entry-chase` minus `entry-clear` (what leaving out riders with nobody to catch does)

| course | rules | pacing | short | finish | falls | ovt | shoves |
|---|---|---|---|---|---|---|---|
| Numa Woods | 2+3 | both | -0.64 [-0.78, -0.50]* (-0.49 / -0.79) | +0.49 [+0.35, +0.63]* (+0.39 / +0.59) | +0.04 [-0.10, +0.17] (+0.02 / +0.05) | +1.08 [+0.65, +1.53]* (+1.48 / +0.69) | +0.85 [+0.29, +1.44]* (+0.99 / +0.70) |
| Iceberg Lake | 2+3 | both | -0.38 [-0.51, -0.24]* (-0.26 / -0.49) | +0.26 [+0.12, +0.39]* (+0.22 / +0.29) | -0.03 [-0.21, +0.16] (-0.10 / +0.04) | +0.60 [+0.21, +0.99]* (+0.52 / +0.68) | +0.19 [-0.28, +0.66] (+0.60 / -0.23) |
| Hidden Lake | 2+3 | both | -1.88 [-2.10, -1.66]* (-1.78 / -1.97) | +0.35 [+0.23, +0.47]* (+0.29 / +0.42) | +0.74 [+0.35, +1.12]* (+0.69 / +0.79) | +3.76 [+2.87, +4.66]* (+2.88 / +4.64) | +1.99 [+1.13, +2.87]* (+2.47 / +1.51) |

| course | rules | pacing | margin | top4 | first-last | lead | within30 | close | snowP | rangeP | tow |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Numa Woods | 2+3 | both | -0.29 [-0.49, -0.09]* (-0.09 / -0.48) | -0.37 [-0.65, -0.11]* (-0.25 / -0.49) | -0.65 [-1.09, -0.23]* (-0.80 / -0.50) | +0.77 [+0.53, +1.02]* (+0.70 / +0.84) | +0.019 [+0.013, +0.026]* (+0.024 / +0.015) | +1.05 [+0.51, +1.59]* (+1.50 / +0.61) | +1.90 [+1.21, +2.60]* (+2.62 / +1.18) | +0.27 [-0.04, +0.59] (+0.35 / +0.19) | +1.93 [+0.74, +3.12]* (+2.57 / +1.29) |
| Iceberg Lake | 2+3 | both | -0.05 [-0.24, +0.14] (-0.06 / -0.04) | -0.09 [-0.27, +0.10] (-0.10 / -0.07) | +0.18 [-0.14, +0.51] (+0.05 / +0.32) | +0.33 [+0.12, +0.54]* (+0.34 / +0.33) | +0.005 [+0.000, +0.010]* (+0.011 / -0.001) | +0.29 [-0.14, +0.73] (+0.17 / +0.41) | +0.97 [+0.32, +1.60]* (+0.84 / +1.09) | +0.23 [-0.10, +0.57] (+0.20 / +0.27) | +1.03 [+0.21, +1.84]* (+1.67 / +0.39) |
| Hidden Lake | 2+3 | both | -0.21 [-0.38, -0.04]* (-0.27 / -0.15) | -0.17 [-0.38, +0.06] (-0.23 / -0.10) | -0.42 [-0.75, -0.09]* (-0.31 / -0.53) | +0.79 [+0.49, +1.08]* (+0.81 / +0.77) | +0.018 [+0.010, +0.027]* (+0.014 / +0.022) | +3.00 [+2.11, +3.86]* (+2.52 / +3.48) | +4.33 [+3.25, +5.42]* (+3.53 / +5.14) | +1.60 [+0.87, +2.35]* (+1.02 / +2.19) | +8.28 [+6.59, +9.99]* (+7.47 / +9.09) |

- **The prediction holds in its weak form only.** Passing is equal on all three mid-course entrances: ratio to `mind` 0.999 [0.981, 1.017], 1.001 [0.988, 1.013], 1.001 [0.998, 1.006]. It does not rise. The data rule out a rise or fall of more than about 2% on Numa Woods.
- **The field does not close up.** The winning margin is unchanged (+0.03, -0.03, -0.04 s, none clear). First to last leans wider on Numa Woods (+0.33 s [-0.04, 0.68]) and is wider by a hair on Hidden Lake (+0.06 s*). Against the control it is clearly wider on Numa Woods: +0.39 s [0.05, 0.73] first to last (t interval).
- Two things still get thinner on Numa Woods: close passes (-1.7 of a heat's total*) and tow time (-5.6 s*). Both are smaller losses than under `clear`.
- **Against `clear` the difference is real on Numa Woods:** +1.08 overtakes/km, +0.77 lead changes, 0.29 s less winning margin, all clear and with the same sign in both blocks.
- **Why, as far as the rows show.** Take the leaders that `clear` sent, and follow the same rider in all three heats:

| Leader at the row | Mean finishing place: `mind` / `clear` / `chase` | Wins: `mind` / `clear` / `chase` | Takes the shortcut: `mind` / `clear` / `chase` |
|---|---|---|---|
| Numa Woods (311) | 2.03 / 1.73 / 2.44 | 49% / 63% / 35% | 24% / 100% / 24% |
| Iceberg Lake (325) | 2.17 / 1.89 / 2.29 | 48% / 59% / 43% | 64% / 100% / 65% |

  Under `clear` the leader gets away. Under `chase` riders from behind catch it: +0.41 places [0.22, 0.59] on Numa Woods, +0.11 [-0.01, 0.24] on Iceberg Lake. This fits the thought behind the rule. **[inferred]** The passes won that way seem to make up for passes lost elsewhere. The rows do not say who passed whom, or where, so I cannot show it.
- More riders in the shortcut no longer means fewer passes: per extra shortcut on Numa Woods, -0.01/km [-0.24, 0.21] under `chase` and -0.38 [-0.57, -0.19]* under `clear`.

## 7. Is it worth building?

| | Numa Woods | Iceberg Lake | Hidden Lake | Logan Pass, Rising Wolf |
|---|---|---|---|---|
| Extra shortcuts a heat | +2.33 | +0.61 | +0.35 | 0 |
| Mean finish of the field | -1.10 s | -0.32 s | -0.08 s | 0 |
| A rider that was sent | -2.8 s, -0.86 places | -1.0 s, -0.30 places | -0.3 s, -0.19 places | nobody sent |
| Different winner than without it | 44% of heats | 30% | 8% | 0 |
| Falls, overtakes | no change | no change | no change | none |
| Marks safe? | Overtakes yes. Falls close in one cell | Yes | Yes | As `mind` |

**Where it can act.** An entrance row exists on 8 of the 14 courses, mid-course on 3 **[read, brief]**. `chase` sent nobody at any of the three start rows raced. At the other start rows I expect the same **[inferred]**. So it acts on 3 of 14 courses, and shows clearly on one.

**The answer to the question behind the run:** yes, a selective entrance exists that keeps both marks on tuning seeds and changes something a player would notice. But only on Numa Woods.

**My recommendation: build the trial with this rule, on its own switch.** Reasons, and the case against:

| Choice | For | Against |
|---|---|---|
| **Build the trial with `chase`** | First rule to pass R4 as written. Large, repeatable gain on Numa Woods. It meets the maintainer's decision that the trial works out a way in. The reason is easy to tell a player: "there was a rider to catch and the way was clear". It adds an act on a course where learned trees do nothing | It acts on 3 of 14 courses and not on Logan Pass or Rising Wolf. It lowers the chance to pass all marks at 400 seeds from about 0.57 to 0.36 (these 20 cells). It is the third rule tried on the same seeds. A graph version decides later than this stand-in |
| **Leave the entrance out of this package** | The safest way to the marks. Less to build and check. Nothing depends on it | The trial then does nothing a player can see. The one selective rule that works stays unused |
| **Something else: look at the stuck rider first** | Nearly all of the falls risk is a rider that falls again and again in the shortcut (6 of 1,424). If that can be stopped, the weak cell goes from 1.047 to about 1.00 **[estimate]**, and a visible fault goes away | The cause may sit in frozen code this package may not touch. I did not trace it |

If it is built, I suggest: (a) trace the stuck rider on Numa Woods seed 81 (rules 2, unpaced) and seed 56 (rules 3, 30) before fresh seeds are registered; (b) add Numa Woods to whatever is shown to the maintainer, since the usual two courses show nothing; (c) judge falls and overtakes with the entrance off as well, so that a miss can be placed.

**Say this plainly in the pull request: a fixed rule per fork and rider gives the same result as any trial this stand-in models.** The rows here come from two comparisons in plain JavaScript: is anyone further to the side, is anyone ahead. This run shows that the behaviour is worth having. It shows nothing about a graph doing it better.

## Not verified

- **The `chase` and `clear` rules, `linedUpAt`, `asked` and `finishes`.** No verification report existed. I read the code and checked that the rows agree with it.
- **Fresh seeds.** Seeds 1 to 100 were used to find all three rules. No mark is judged here.
- The graph version: its delay, its cost, and whether it would send the same riders.
- That `chase` sends nobody at the start rows that were not raced: Many Glacier, Piegan Shoulder and Josephine Bowl.
- The count of 8 of 14 courses, taken from the brief.
- Who passed whom and where; why riders not sent get faster; why riders get stuck in the shortcut.
- That a last-placed rider is refused for want of a rider within 80 m. The rows do not give the reason for a refusal.
- That a player would notice. I judge that from seconds, places and shortcuts. No browser was opened.
- Garden Wall and Lake McDonald with this code (no entrance row there), no 60 pacing, no held-out seed.
- `note()` counts places a few frames after the turn looked when the engine is paced, so a place can be off by one at 30 **[read, code]**.

## Commands

In `<scratch>/p1b/an-entry2-work/`: `node geo.mjs` (fork positions; builds courses, races nothing), then `python3 -I` on `sound2.py` (section 1), `main2.py` (sections 2, 3, 6; `main2.out`), `marks2.py` (section 5; `marks2.out`), `riders2.py` (sections 3, 4, 6; `riders2.out`), `extra2.py` (podiums, t intervals, stuck riders), `extra3.py` (seed 81, leaders), `mk2.py` (this file). `load2.py` and `stats2.py` are shared. The t intervals agree with the bootstrap to about 0.02. No worktree was changed.
