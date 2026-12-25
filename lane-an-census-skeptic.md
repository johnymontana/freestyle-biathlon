# Check of the census analysis (an-census.md)

## Verdict: holds in part

The figures hold. Every headline number I recomputed agrees to the printed digit or within resampling noise. Five statements around the figures do not hold or say more than the data. Two of them bear on decisions:

- **The chance of passing falls much further than the report says if the final run also races unpaced.** 0.54 becomes 0.17, where the report says "somewhat". The maintainer's marks apply to every pacing.
- **`marks` is not used a turn sooner than `saw` in these runs.** The report took that from a report on older code.

All figures here are **[run]** unless marked. Intervals are paired t intervals over 100 seeds. I also drew a bootstrap with another seed; it differs in the star only where said. My scripts share no code with the analyst's, and I wrote them before looking in the analyst's folder. No race was run: the brief for this check says the machine has no room.

## Soundness

| Check | Result |
|---|---|
| Seeds | 1 to 100, once each, in order, in all 254 course, rule set, pacing and column groups; blocks not mixed |
| Unfinished, late, skipped, errors, missed, failed records | 0 in every column |
| Control's falls by cause add up to its falls | all 4,600 control rows; tree falls match their list in all |
| Courses without trees (Bowman Lake, Hidden Lake, Many Glacier, Reynolds Creek, Two Medicine) | mind, trunks, knows-marks and knows-heard identical in 200 of 200 heats each, ridden lanes included |
| `exp-holds-2` against `exp-entry-1`: control, mind, trunks | 800 of 800 heats identical each |
| Control at 30 against unpaced (older courses) | identical, 1,400 of 1,400 |
| What the arms switch | as the report says, except the timing of `marks` (below) |

## Claims

"Pooled" is the mean of rules 2 and 3 by seed.

| Claim | Analyst | Mine | Agree? |
|---|---|---|---|
| Control tree falls a heat, rules 2 / 3: Rising Wolf | 10.76 / 9.80 | 10.76 / 9.80 | yes |
| Iceberg Lake; Mount Brown | 1.88 / 2.01; 1.44 / 1.68 | same | yes |
| Garden Wall; Josephine Bowl | 1.53 / 1.38; 1.37 / 0.96 | same | yes |
| Piegan Shoulder; Numa Woods | 0.14 / 0.05; 0.03 / 0.02 | same | yes |
| Seven courses have no tree | 0 trees | 0 trees in the course data | yes |
| Two Medicine, rules 3, falls against control | 1.070 [1.014, 1.135] | 1.070 [1.008, 1.131]; sign-flip p = 0.024 | yes |
| Garden Wall, rules 2, quiet mind, falls | 1.052 [0.992, 1.119] | 1.052 [0.988, 1.117] | yes |
| Garden Wall, rules 2, mind, falls | 1.039 [0.978, 1.104] | 1.039 [0.974, 1.103] | yes |
| No cell shows a miss, 28 cells, either mind | none | none | yes |
| `saw`, falls, pooled: Rising Wolf | -1.12 [-1.45, -0.81] | -1.13 [-1.46, -0.79] | yes |
| Mount Brown | -0.18 [-0.29, -0.06] | -0.18 [-0.30, -0.06] | yes |
| Iceberg Lake | -0.12 [-0.17, -0.07] | -0.12 [-0.17, -0.07] | yes |
| Null at `saw`: Garden Wall | -0.05 [-0.14, +0.04] | -0.05 [-0.14, +0.04] | figure yes; blocks disagree |
| Null at `saw`: Josephine Bowl | -0.04 [-0.10, +0.01] | -0.05 [-0.10, +0.01] | yes |
| Null at `saw`: Piegan Shoulder | nil | +0.005 [-0.005, +0.015]; 1 heat of 200 differs | yes |
| `marks`: Rising Wolf, Mount Brown, Iceberg Lake | -3.15, -0.54, -0.34 | -3.15, -0.54, -0.34, all clear | yes |
| `marks`: Garden Wall, Josephine Bowl | -0.22, -0.10 | -0.22 [-0.33, -0.11], -0.10 [-0.18, -0.02] | yes |
| Null at `marks`: Piegan Shoulder; Josephine Bowl rules 3 | no saving; +0.00 | +0.015 [-0.002, +0.032]; 0.00 [-0.11, +0.11] | yes |
| `heard`: Rising Wolf, Mount Brown, Iceberg Lake | -4.16, -0.53, -0.41 | -4.16, -0.53, -0.41 | yes |
| `heard`: Garden Wall, Josephine Bowl | -0.23, -0.12 | -0.23, -0.12, both clear | yes |
| Null at `heard`: Piegan Shoulder; Josephine Bowl rules 3 | no saving; -0.02 | +0.015; -0.02 [-0.15, +0.11] | yes |
| Finish at `saw`, first three | -0.32, -0.09, -0.04 s | -0.32, -0.09, -0.04 s, all clear | yes |
| No level costs overtakes | none clear | none clear | yes |
| Quiet mind, mean falls ratio of 28 cells | 1.003 [0.995, 1.012] | 1.003 [0.995, 1.012] | yes |
| Quiet mind, mean overtakes ratio | 1.001 [0.998, 1.003] | 1.001 [0.998, 1.003] | yes |
| Repeats: Rising Wolf, Iceberg Lake, Mount Brown | 52-56%, 51-53%, 36-46% | same | yes |
| Two Medicine: heats that differ in falls; stuck riders | 11; 28 against 35 | 11; 28 against 35, nearly all in the last fork | yes |
| Recommended set passes: level / measured / uncertain | 0.98 / 0.77 / 0.53 | 0.98 / 0.76 / 0.54 | yes, at 30 only |
| The same without Garden Wall | 0.86 | 0.85 | yes |

## Wrong or overstated

1. **"`marks` is also used one turn sooner than `saw`" is false for these runs.** The report cites `holds2.md`, which describes an earlier stand-in. Commit 145d453, which all three experiments raced, changed it: its message says a mark "is now first read on the rider's next turn". In `stand-in.mjs` marks are learned in `perceived()`, after the turn's record, like `saw` **[read]**. Only `heard` is there on the turn itself. So on the census courses the step from `saw` to `marks` is knowledge alone, which makes it a cleaner result than the report allows. On Rising Wolf and Garden Wall it also changes the teaching rule.
2. **Unpaced cells would lower the joint chance a lot, not "somewhat".** Five of the eight recommended courses were raced unpaced. Adding those ten cells (26 in all) gives 0.97 for a level mind, 0.18 with the measured ratios and 0.17 with their uncertainty, against 0.98, 0.76 and 0.54. The main reason is Garden Wall, rules 2, unpaced: the mind is at 1.063 [0.990, 1.137], over the line, and the report never gives that figure. Numa Woods, rules 2, unpaced is at 1.036. Without Garden Wall the other 22 cells pass in 0.99, 0.82 and 0.52, against 0.85 with uncertainty at 30 only. No unpaced data exist for the other three courses.
3. **"Say beforehand that no effect is expected" on Garden Wall and Josephine Bowl at `saw` goes too far.** The intervals allow a saving of 0.14 and 0.10 a heat, about what Iceberg Lake shows. The data say "not shown", not "none".
4. **"No tree was ever struck twice in a heat, so there was nothing to learn" (Piegan Shoulder, Numa Woods) is not what was measured.** The measure counts tree *falls* at a tree struck before. Strikes without a fall are not in the rows. On Piegan Shoulder riders did learn trees, in 19 of 200 heats, and the `marks` arm raced differently in 14. What holds is: no tree fall there could have been avoided by learning, and none was.
5. **"About 200 intervals" is low.** I count 134 in section 3 and 116 distinct ones in section 4, so 250 before the pooled ones.

## Missing

- **Garden Wall at `saw` lives in one block.** Pooled over rules: seeds 1-50 +0.09 [-0.01, +0.19], seeds 51-100 -0.19 [-0.32, -0.06]. The blocks differ by 0.28 ± 0.17. The report shows this under rules 2 but its pooled table hides it.
- **Mount Brown at `saw` is weaker in the second half:** -0.27 [-0.40, -0.14], then -0.09 [-0.30, +0.12]. The gap between blocks is not itself clear. One heat with 8 more falls accounts for much of the noise under rules 2.
- **Against the control the gains are not the same as against the quiet mind.** Pooled falls, mind minus control: Rising Wolf -1.13, Mount Brown -0.46 [-0.89, -0.03], Iceberg Lake -0.10 [-0.19, -0.00], Garden Wall 0.00, Josephine Bowl +0.01. On Mount Brown -0.28 of the -0.46 is the quiet mind, itself not clear, so it must not be credited to trees.
- **Finish time is left out of the list of courses where the quiet mind looks unlike the control.** Mount Brown, rules 3: -0.26 s [-0.52, -0.01]. Reynolds Creek, pooled: +0.05 s [+0.00, +0.10]. Both are small and one or two such are expected by chance.
- **`heard` beats `marks` on Iceberg Lake too:** -0.07 [-0.13, -0.01]. Small beside Rising Wolf's -1.01, so "much only on Rising Wolf" stands.
- **The recommended set leaves out six courses, while the maintainer's mark says "on every course".** The report defends leaving out Two Medicine but does not ask whether the mark allows a chosen set. That is the maintainer's to confirm.

## How many intervals would be clear by chance

- Section 3 (arms against the quiet mind): 134 intervals, 68 clear by t. About 7 expected by chance. The pattern is real, though the intervals are not independent.
- Section 4 (falls, overtakes and finish against the control, duplicates removed): 116 intervals, 9 clear. About 6 expected. Outside Rising Wolf this is close to what chance gives.
- The three claims at `saw` survive a correction for five courses: sign-flip p is under 0.0001, 0.003 and under 0.0001.
- Two Medicine, rules 3 is one of 56 ratio checks. At p = 0.024 it is well within chance, but it cannot be cleared by that. The report's advice to check it on verification seeds is right.

## Not verified

- No race on verification seeds, so nothing here is new evidence about any course.
- That Two Medicine is luck. I confirmed where the extra falls are, not why.
- The built mind, which reads the graph. All of this is the stand-in.
- Numa Woods with teaching by strikes: not raced.

## Commands

In `<scratch>/p1b/an-census-skeptic-work/`: `node flat.mjs`, `node trees.mjs`, `python3 -I stats.py > stats.out`, `python3 -I extra.py > extra.out`, `node more.mjs`, `python3 -I more.py` (run once more with Garden Wall taken out of its list for the 22-cell figure).
