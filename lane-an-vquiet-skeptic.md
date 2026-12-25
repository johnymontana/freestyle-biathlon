# Check of an-vquiet.md (exp-verify-quiet-1)

**Verdict: holds in part. Every headline figure is right. The main conclusion (no miss, both minds inside both marks on these two courses) holds. Two readings are overstated and one pattern is missing.** I raced nothing. All figures are [run], from my own scripts over the saved cells, unless marked otherwise. These seeds judge no mark.

1. All figures I recomputed agree, to 0.001-0.002 on interval limits, with a different seed and with a paired t interval.
2. Overstated: "selection explains the tuning figure". Selection explains that some cell reached 1.061. It does not comfortably explain the drop to 0.932 (about 6 in 1,000) or to 0.955 for the quiet mind (about 3 in 100).
3. Missing: the saving against the control is mostly an unpaced one. At 30, Garden Wall falls are 0.981 [0.954, 1.007], not clear of level. Unpaced they are 0.948 [0.921, 0.975].
4. Missing warning: section 6 ranks `knows-marks` above `mind` on verification seeds. Choosing marks because of it would be tuning on them.

## Claims recomputed

| claim | analyst | mine (t interval) | agree? |
|---|---|---|---|
| Mind falls, Garden Wall r2 unpaced | 0.932 [0.897, 0.967] | 0.932 [0.896, 0.967] | yes |
| same, r2 at 30 | 0.974 [0.941, 1.007] | 0.974 [0.940, 1.007] | yes |
| same, r3 unpaced | 0.965 [0.931, 1.000] | 0.965 [0.931, 1.000] | yes |
| same, r3 at 30 | 0.987 [0.953, 1.024] | 0.987 [0.952, 1.023] | yes |
| Mind falls, Numa Woods, four cells | 0.990 / 0.985 / 1.010 / 0.994 | same | yes |
| Mind overtakes, 8 cells | 0.997 to 1.004, lowest limit 0.984 | same | yes |
| Quiet falls, 8 cells | 0.955 to 1.013, highest limit 1.046 | same | yes |
| Quiet falls, Garden Wall pooled (called null) | 0.989 [0.967, 1.012] | 0.989 [0.967, 1.012] | yes |
| Mind falls, Garden Wall / Numa Woods pooled | 0.964 [0.942, 0.988] / 0.995 [0.981, 1.009] | 0.964 [0.941, 0.988] / 0.995 [0.981, 1.008] | yes |
| Seeing strikes, Garden Wall: falls | -0.092 [-0.135, -0.052] | -0.092, t = -4.4 | yes |
| same: tree / repeat tree falls | -0.098 / -0.082 | -0.098 / -0.082 | yes |
| same: overtakes a km (called null) | -0.01 [-0.08, +0.07] | -0.007 [-0.084, +0.069] (bootstrap) | yes |
| Marks: falls / tree / repeat | -0.199 / -0.211 / -0.211 | same, t = -7.2 / -9.5 / -12.9 | yes |
| Marks: overtakes (called null) | -0.01 [-0.10, +0.08] | -0.010 [-0.097, +0.074] (bootstrap) | yes |
| Marks beat seeing: falls | -0.107 [-0.146, -0.069] | -0.107 [-0.146, -0.069] (bootstrap) | yes |
| Tree learning, Numa Woods: falls changed | 0 of 1,600 heats | 0 of 1,600 | yes |
| Highest of 20 cells for a level mind | 1.046; 1.061 or more 0.22 (quiet 0.19) | 1.046; 0.21 (quiet 0.19) | yes |
| Forecast, ratios as truth | 0.999 / 0.983 | 0.999 / 0.983 | yes |
| Forecast, ratios uncertain | 0.98 / 0.91 | 0.980 / 0.908 | yes |
| Other 12 cells (tuning seeds, uncertain) | 0.91 | 0.917 (quiet 0.931) | yes |
| Rising Wolf tuning saving | 0.96 | 0.963 [0.648, 1.277] | yes |
| "Selection explains the tuning figure" | yes | only in part, see below | **no** |

No cell is missing and none sits on a mark. The nearest is quiet falls, rules 3 at 30: 1.05 lies 2.2 standard errors above 1.013.

**Data checks.** 3,200 rows (400 seeds in each of 8 cells). No seed missing or twice in the four blocks. All four columns in every row. Every folder's rules, pacing and first seed match its arguments. The control unpaced equals the control at 30 in 1,600 of 1,600 heats, in every saved field. 0 unfinished, late, skipped, missed or in error. On Numa Woods `mind`, `trunks` and `knows-marks` differ only in heats where a rider had learned a struck tree (seeds 20215, 20362, 20536, 20815, 20850, 20853, 20870; 20815 and 20870 differ only between `knows-marks` and the other two). Outcomes differ only in 20215 and, unpaced, 20853.

**Against the code.** `v2` is the control (v3 under rules 3). `trunks` keeps the store of struck trees but gives riders nothing from it. `knows-marks` changes the level only. `--teach strikes` applies to all three. The report reads all of these correctly. Overtakes are counted for the whole field, divided by course length.

## Overstated

1. **"Selection explains the tuning figure."** I drew 20 cells of 100 seeds with no difference between tuning and fresh, picked the highest, kept draws where it was on Garden Wall, and raced that cell again on 400 seeds. The expected fresh-over-tuning ratio is 0.95. Seen: 0.879 for `mind` (0.6% of draws as low or lower) and 0.900 for the quiet mind (2.7%). Section 4 says the gap is "expected when one side was picked for being high; the fresh side happens to be low as well". That undersells it. Part of the `mind` gap may be the changed teaching rule; the quiet mind has no such change. The practical risk: seeds may vary more between blocks than the forecast assumes. It does not reverse the conclusion. With tuning and fresh seeds pooled (500), the forecast with uncertain ratios is 0.98 for the mind and 0.93 for the quiet mind.
2. **"Same direction in both rule sets and pacings"** is not four confirmations. The two pacings share seeds and control, and their learning effects correlate at 0.52 to 0.59. The two rule sets correlate at about 0. Count it as about two. The four blocks are the better evidence, and they agree.
3. **"No player would notice it"** has no measurement behind it. Seeing strikes changes the winner in 9% of Garden Wall heats (marks 12%). That is mostly reshuffling, not a benefit, but it is not "nothing visible".
4. "Knockdown falls unchanged" is fair pooled (+0.01), but the rules 3 at 30 cell is +0.07 [-0.01, +0.14], too wide to call unchanged.

## Missing

1. **The pacing gap.** Garden Wall, both rule sets, falls against the control:

   | | unpaced | at 30 | unpaced minus at 30, falls a heat |
   |---|---|---|---|
   | `mind` | 0.948 [0.921, 0.975] | 0.981 [0.954, 1.007] | -0.119 [-0.212, -0.025] |
   | quiet | 0.976 [0.949, 1.002] | 1.003 [0.978, 1.028] | -0.100 [-0.192, -0.008] |

   The pooled 0.964 hides this. Tree learning itself is the same at both pacings (-0.10 and -0.08). The gap comes from the rest of the mind. At 30 say "level", not "fewer falls". I found this by looking, so treat it as a lead.
2. **A warning about marks.** `knows-marks` must be chosen, if at all, on tuning seeds (`exp-holds-2`). The same goes for the "all 500" column, which mixes tuning and verification seeds. I found no sign that anything was tuned on these seeds.
3. **How many intervals.** The report prints 351, of which 16 are empty (all zeros) and 87 are starred. At 5% about 17 of 335 would be starred by chance if nothing were real, though many overlap. Most stars (57) are in section 6, where the effects are strong. Against the control, 32 ratios are printed, 24 distinct because the two minds are alike on Numa Woods; about 1 would be clear by chance, 2 are. The mind's (t = -3.6) survives a correction for 24 tests; the quiet mind's (t = -2.5) does not, as the report says.
4. Small effects not mentioned: seeing strikes cuts tow time by 0.35 s a heat [0.09, 0.61], in all four blocks. On Numa Woods rules 3 the score spread rises by about 1% (t = 2.1 to 2.4). Both are what chance gives among this many measures.

No cost on one course is hidden by a gain on the other, and no clear effect lives in one block only. The savings against the control under rules 3 are absent in the last block (falls 1.020, both pacings).

## Commands

In `<scratch>/p1b/an-vquiet-skeptic-work/`: `python3 -I load.py`, then `stats.py > stats.out`, `more.py`, `more2.py`, `more3.py`, `fc500.py`.

Not checked: event-level tree strikes that ended in no fall (the rows do not keep them), and the built mind.
