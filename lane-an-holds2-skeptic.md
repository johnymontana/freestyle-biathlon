# Independent check of an-holds2.md (exp-holds-2)

## Verdict: holds

Every figure I recomputed agrees, to within 0.01 on point estimates and 0.04 on interval ends. The data is sound and the rules are applied as written. What needs changing is wording: four readings say more than the data does, and a few results in the data are not in the report.

The decision point stands as the report puts it: `saw` with strikes passes R1 by the letter and by a thin margin; the narrow levels cannot be told apart; `marks` is the first large step.

## Fresh seeds

Rising Wolf, rules 3, at 30, verification seeds 20621 to 20632, two commands of six. `--json` saves means per command, not rows per seed, so there is no paired interval here.

| Falls a heat | Seeds 20621-26 | Seeds 20627-32 | All 12 | Tuning seeds, same cell |
|---|---|---|---|---|
| saw - trunks | **+0.17** | -0.67 | -0.25 | -0.56 |
| marks - trunks | -1.67 | -2.00 | -1.83 | -3.04 |
| Repeat tree falls: saw - trunks | 0.00 | -1.33 | -0.67 | -0.85 |
| Repeat tree falls: marks - trunks | -2.33 | -3.17 | -2.75 | -3.50 |
| Control, falls | 8.83 | 10.00 | 9.42 | 12.01 |

- **The direction repeats for marks**, in both sixes. **For saw it repeats over the twelve but not in the first six.**
- Twelve seeds show a direction at most. Both savings are smaller than on the tuning seeds. Drawing 12 of the 100 tuning seeds gives saw -1.83 to 0.67 and marks -4.67 to -1.50, so both results are within what twelve seeds can do.
- **These twelve seeds are poor in falls:** the control fell 9.42 times a heat against 12.01 on the tuning seeds. That is mostly luck of the draw. An earlier skeptic's saved heats (`an-overtakes-skeptic-data/`) give the control 11.47 (standard error 0.37) on seeds 20601 to 20660, the same twelve included, and 12.45 (0.29) under rules 2 on 80 seeds, against 13.00. With fewer falls there is less to save, so the smaller savings above are no sign that the effect shrinks. The tuning seeds may still be about 0.5 richer in falls than others; not shown.
- Overtakes a km, all 12: saw -0.32, marks +0.28. Finish: -0.11 s and -0.48 s. No turn of the candidate was late, skipped, missed or in error.
- This tests one of the two rule sets, and not strikes, the level that passes R1.

## Method

All figures here are **[run]** unless marked. My own script (`an-holds2-skeptic-work/s.py`, `t.py`, `u.py`), written before I opened any of the analyst's scripts. Paired by seed; for pooled figures each seed's cells are averaged first, so 100 units, not 200. Intervals: paired t, beside a bootstrap over seeds (20,000 draws, own seed). For ratios to the control: delta method beside a bootstrap. On the pooled Rising Wolf figures the t and bootstrap ends differ by 0.02 falls or less.

Sign: column minus `trunks`; negative falls = knowing trunks helps.

## Claim, analyst's figure, mine

| Claim | Analyst | Mine (paired t) | Agree? |
|---|---|---|---|
| All 8 cells; seeds 1-50 and 51-100, each once, same row for all 8 columns; flags in `measure.json` match the cell name | yes | yes | yes |
| Control = `exp-holds-1` control | 800 of 800, 19 fields | 800 of 800, 19 fields | yes |
| Control = `exp-arms-1` control (Rising Wolf, the one shared course) | not checked | 400 of 400, 16 shared fields | adds to it |
| Control the same unpaced and at 30 | yes | 400 of 400 | yes |
| `mind`, `trunks`, control = `exp-entry-1` | 800 of 800 each | 800 of 800 each | yes |
| No unfinished rider; no turn late, skipped, missed, in error; no payoff intent; no entrance | none | none | yes |
| saw, Rising Wolf at 30 | -0.98 [-1.32, -0.64], blocks -1.18 / -0.78 | -0.98 [-1.33, -0.63], -1.18 / -0.78 | yes |
| strikes | -1.12 [-1.45, -0.81], -1.29 / -0.96 | -1.125 [-1.46, -0.79], -1.29 / -0.96 | yes |
| down | -0.96 [-1.28, -0.65], -1.05 / -0.87 | -0.96 [-1.29, -0.63], -1.05 / -0.87 | yes |
| marks | -3.15 [-3.54, -2.75], -3.31 / -2.98 | -3.145 [-3.55, -2.74], -3.31 / -2.98 | yes |
| heard | -4.16 [-4.53, -3.78], -4.28 / -4.03 | -4.155 [-4.54, -3.77], -4.28 / -4.03 | yes |
| late-off | -1.20 [-1.51, -0.88] | -1.195 [-1.52, -0.88] | yes |
| Unpaced: saw, strikes, down, marks, heard | -0.94, -1.07, -1.14, -3.52, -4.28 | -0.945, -1.07, -1.14, -3.525, -4.275 | yes |
| Repeat tree falls at 30: saw, marks, heard | -1.08, -3.51, -4.50 | -1.08, -3.51, -4.495 | yes |
| Finish at 30: saw, marks | -0.31 s, -0.93 s | -0.309 [-0.46, -0.16], -0.926 [-1.10, -0.75] | yes |
| Overtakes ratio to `trunks` at 30: saw, strikes, down, marks, heard | 1.007, 1.006, 1.007, 1.017, 1.013 | 1.0069, 1.0058, 1.0066, 1.0171, 1.0133 | yes |
| Step strikes - saw at 30 | -0.14 [-0.28, -0.01], no block clear | -0.145 [-0.287, -0.003], no block clear | yes |
| Step down - saw at 30 (called nothing) | +0.02 [-0.12, 0.17] | +0.02 [-0.13, 0.17] | yes |
| Step marks - saw; marks - down; marks - strikes | -2.17; -2.19; -2.02 | -2.165 [-2.54, -1.79]; -2.185; -2.02 | yes |
| Step heard - marks | -1.01 [-1.29, -0.73] | -1.01 [-1.29, -0.73] | yes |
| Step late-off - saw | -0.21 [-0.43, -0.00] | -0.215 [-0.429, -0.001] | yes |
| Garden Wall at 30: saw, strikes, down (called null) | -0.05, -0.05, -0.06 | -0.05 [-0.14, 0.04], -0.05 [-0.14, 0.04], -0.06 [-0.15, 0.03] | yes |
| Garden Wall at 30: marks, heard | -0.22, -0.23 | -0.22 [-0.33, -0.11], -0.225 [-0.35, -0.10] | yes |
| Redrawn, reaches 1.0: saw, strikes, down | 46%, 78%, 41% | 46%, 78%, 41% | yes |
| Two runs together, saw at 30; difference | -0.90 [-1.12, -0.67]; -0.15 [-0.60, 0.29] | -0.90 [-1.14, -0.67]; -0.155 [-0.62, 0.31] | yes |
| Rules 3 alone, both pacings: difference between the runs | 0.50 [0.04, 0.96] | 0.50 [0.03, 0.97] | yes |
| Rules 2 minus rules 3 at 30: saw, down, strikes | -0.84, -1.00, -0.65 | -0.84 [-1.54, -0.14], -1.00 [-1.75, -0.25], -0.65 [-1.35, 0.05] | yes |
| Repeats of an earlier fall by trunk (1669 / 1382 / 1129 m): trunks, saw, marks, heard | 1.87/2.03/0.95; 1.75/1.30/0.69; 1.01/0.01/0.17; 0.17/0.01/0.17 | the same, with my own matching of falls to places | yes |

**Cells on or over a mark (falls against the control, Garden Wall, rules 2).** No overtakes cell is near its mark (lowest 0.985).

| Cell, column | Analyst | Mine: ratio (delta method) | Paired difference, falls a heat | Agree? |
|---|---|---|---|---|
| unpaced, saw | 1.061 [0.992, 1.135] | 1.0606 [0.987, 1.134] | +0.22 [-0.04, 0.48] | yes |
| unpaced, strikes | 1.063 [0.997, 1.138] | 1.0634 [0.990, 1.137] | +0.23 [-0.03, 0.49] | yes |
| unpaced, down | 1.061 [0.992, 1.137] | 1.0606 [0.985, 1.136] | +0.22 [-0.05, 0.49] | yes |
| unpaced, late-off | 1.0496 [0.979, 1.126] | 1.0496 [0.974, 1.126] | +0.18 [-0.09, 0.45] | yes |
| unpaced, trunks | 1.061 [0.992, 1.137] | 1.0606 [0.986, 1.135] | +0.22 [-0.04, 0.48] | yes |
| 30, trunks | 1.052 [0.991, 1.120] | 1.0523 [0.988, 1.117] | +0.19 [-0.04, 0.42] | yes |

Overtakes in the same six cells: 1.002 to 1.021 of the control, all intervals include 1 (0.976 at the low end).

**Reading of the fields against the code.** Correct [read]. The control is policy v2 on rules 2 and v3 on rules 3 (`RULE_POLICY`), under the key `v2`. `trunks` keeps the store and hands out no row (`read: false`). `repeatTreeFalls` counts a fall at a trunk that *any* earlier tree strike touched, fall or not, so it holds falls that a mind taught by falls could not avoid; the report says this. `knownTreeFalls` includes knowledge that came too late; the report says this.

## Wrong or overstated

Nothing is wrong. Four readings are too strong.

1. **"Leave `down` out. It adds a source and nothing measurable."** Its own table has `down` minus `saw` at -0.20 [-0.34, -0.05] unpaced. Strikes against `down` cannot be separated: -0.165 [-0.36, 0.03] at 30, +0.07 [-0.14, 0.28] unpaced, -0.05 [-0.21, 0.11] over both. Fair wording: at 30, the pacing R1 names, `down` adds nothing; there is no evidence that strikes is the better of the two.
2. **"The wait costs little."** The interval of that step is [-0.43, -0.00] on an effect of 0.98, so the wait may cost anything from nothing to 0.4 falls. The run does not show it is small.
3. **`heard` minus `marks` (1.01) as what is left for package 4.** Two things change in that step: how far news travels, and the one-turn wait (`rows()` serves `heard` on the turn itself; `marks` waits). The report notes elsewhere that `heard` has no wait, but not beside this step. A graph would wait a turn. The effect is probably small at 1669 m, where the news is old **[inferred]**, but 1.01 is a ceiling, not a forecast.
4. **"78% of draws reach 1.0" is the chance around the measured mean, taking it as true.** It is not the chance that the true saving is 1.0 or more, and it ignores that three levels were tried. If all three truly saved 0.9, at least one would pass the 1.0 line in 38% of runs like this (0.8: 18%; 1.0: 61%). The report's estimate that joins both runs (1.04) comes to 1.05 [0.81, 1.28] here: the bar sits inside it.

## Missing

1. **One seed decides whether `saw` passes.** Dropping any one seed moves `saw` between 0.94 and 1.03, and `down` between 0.92 and 1.01. The report gives this range only for strikes (1.08 to 1.17).
2. **Garden Wall, `saw`, rules 2 at 30: the pooled -0.05 hides opposite signs.** Block 1 is +0.18 [0.01, 0.35] falls (worse), block 2 is -0.28 [-0.49, -0.07] (better); the two differ by 3.4 standard errors. It is starred in the table and not mentioned in the text. Strikes and `down` show the same, because they race nearly the same heats there. Unpaced shows nothing of it (-0.04 / -0.06), so chance is the likely cause. "No effect" there should read "no stable effect".
3. **The field closes up.** Rising Wolf, against `trunks`, clear at both pacings: first to last -1.74 s [-2.25, -1.23] with marks and -2.12 s [-2.60, -1.64] with heard at 30; lead changes rise in every arm, +0.23 a heat (saw) to +0.40 (heard). This is something a player would notice, and closer to what the maintainer asked for than a fall count alone. The narrow levels do not close the field (first to last for saw +0.04 s [-0.32, 0.40]).
4. **Shoves.** Marks add 0.47 a heat [0.01, 0.93] on Rising Wolf at 30; saw takes away 0.32 [0.03, 0.62] on Garden Wall at 30, 0.38 unpaced. Small, near the line, probably of no consequence.
5. **The quiet mind overtakes slightly less than the control** on Rising Wolf, rules 3 at 30: 0.986 [0.972, 0.999] (bootstrap; the t interval ends at 1.000). The report prints it and does not say it. No mark is near.
6. **No position evidence is possible from this run:** all eight riders have the feature in every column. A rider-level test needs half on, half off.

## How many intervals

The report's tables hold about 924 intervals in section 2, 924 in section 3, 168 ratio and finish intervals in section 6 and 20 in section 4: about **2,040**. If nothing were real, about **100** would exclude zero. They are far from independent (pacings, pools, nested levels), so this is an order of size.

- In sections 2 and 3, 775 of 1,848 exclude zero by my count (495 and 280), almost all of them falls, tree falls, repeats and finish for real effects.
- Overtakes: 7 of 504 exclude zero, against 25 expected by chance. "No level costs overtakes" is well supported: for saw at 30 the interval is -0.28 to +0.80 a km on about 37.
- The large steps (marks, heard) are many standard errors from zero and survive any correction. **Strikes over saw (t = 2.0) and late-off over saw (t = 2.0) do not.** The rules 2 against rules 3 gap (t = 2.4) and the rules 3 disagreement with `exp-holds-1` (t = 2.1) do not either; the report already declines to build on both.

## Not verified

- The analyst's traces (12 heats) and what they say about 1669, 1654 and 1129 m. I confirmed only the counts by trunk.
- The stand-in code of round H3. No verification report existed when I looked (12:17 UTC).
- P400 was checked for the Garden Wall cells only by a normal approximation: 0.28, 0.24, 0.29, 0.51 and 0.44 against 0.28, 0.23, 0.30, 0.51 and 0.46.

## Commands

`python3 -I s.py`, `t.py`, `u.py`, `r.py` in `<scratch>/p1b/an-holds2-skeptic-work/`. The race is the command in my brief, seeds 20621 to 20626 and 20627 to 20632, three workers. Nothing in any worktree was changed.
