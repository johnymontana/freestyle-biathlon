# Skeptic's check of an-arms.md (exp-arms-1, commit 6da3eeb)

## Verdict: holds in part

**The arithmetic holds.** I recomputed every headline figure with my own loader, my own seed (771203, 20,000 draws) and a second method (paired t; delta method for ratios; Fieller for the share). No point estimate differed. Interval ends moved by at most about 0.03 falls.
**The main conclusions hold.** Steering on the planned route is the only feature that saves falls. Learned prices add nothing measurable to that. No benefit from payoffs was found.
**Some readings need correcting before the report steers a design:**

1. The overtakes "cost" of steering on Rising Wolf is mostly fewer passes around riders who have just fallen. It is largely the other side of saving falls.
2. Steering has a second repeatable effect the report never names: it widens the score spread.
3. "Falls and overtakes do not move" (trial) is too strong. The two blocks disagree sharply.
4. The size of the fall saving is quoted without the weakest older cell (-1.37).

All figures are **[run]** by the scripts under "Commands" unless marked **[read]**. Falls are per heat, overtakes per km. "60" means unpaced = 60.

## Claims checked

| claim | analyst | mine | agree? |
|---|---|---|---|
| Seeds 1-100 once each, blocks not mixed, same columns in every row | yes | yes, all 12 cells; every rider finished | yes |
| 60 cells equal unpaced | 3,000 of 3,000 | 3,000 of 3,000, every field | yes |
| Control identical across pacings | yes | 600 of 600 | yes |
| Control column is the real control | v2 / v3 | `report.json` says v2 under rules 2, v3 under rules 3; `raceControl` uses it | yes |
| Repeat equals mind | 1,200 of 1,200 | 1,200 of 1,200, every field | yes |
| Unpaced equals the older run | all | 600 of 600 per column; the older 60 and 30 mind cells: 0 identical | yes |
| Rules 2, 60, Logan Pass overtakes | 0.947 [0.916, 0.978] | 0.947, t [0.916, 0.978] | yes |
| Rules 2, 30, Logan Pass overtakes | 0.945 [0.909, 0.981] | 0.945, t [0.909, 0.981] | yes |
| Rules 3, 60, Rising Wolf overtakes | 0.944 [0.901, 0.988] | 0.944, t [0.900, 0.988] | yes |
| Rules 2, 30, Lake McDonald falls | 1.066 [0.975, 1.167] | 1.066, t [0.968, 1.163] | yes |
| Four near-mark cells | 0.951, 0.953, 0.956, 1.046 | 0.951, 0.953, 0.956, 1.046 | yes |
| map, Rising Wolf falls (r2 60, r2 30, r3 60, r3 30) | -2.37, -2.20, -2.86, -2.92 | same; t from -6.1 to -9.0; clear in both blocks | yes |
| map, Logan Pass first to last | -1.17 to -2.09 s | same; clear in both blocks, all four cells | yes |
| map, Rising Wolf rules 3 overtakes | -1.86, -1.86 | -1.86 [-3.26, -0.46], -1.86 [-3.33, -0.39] | figure yes, reading no |
| knowledge, shortcuts | +0.25, +0.17 | same; t = 3.6, 3.1 | yes |
| knowledge, Logan Pass rules 3, 30 falls "clear" | +0.19 [+0.01, +0.38] | t [-0.003, +0.383]; sign-flip p = 0.066 | **no, borderline** |
| payoffs, Logan Pass rules 3, 30 falls | +0.38 [0.16, 0.61] | +0.38 [0.15, 0.61], p = 0.0014 | yes |
| payoffs, Lake McDonald rules 3, 60 overtakes | -0.57 [-1.12, -0.03] | -0.57 [-1.13, -0.02] | yes, barely clear |
| trial, shortcuts | -1.04, -1.03 | same | yes |
| trial, tow | +3.75 to +6.80 s | same; t = 2.2 to 4.4 | yes |
| Null: knowledge, Rising Wolf falls | -0.33 to +0.15 | same; pooled -0.02 [-0.41, +0.38] | yes |
| Null: map, shortcuts | about 0 | same | yes |
| Null: payoffs, falls | 1 of 12 clear | same; pooled Rising Wolf -0.18 [-0.57, +0.20] | "none found", not "none" |
| Null: trial, falls | +0.04 to +0.68 | same; pooled +0.35 [-0.08, +0.79], blocks +1.20 and -0.49 | **overstated** |
| Learned share, pooled | 1% [-15, 15] | 0.7%, bootstrap [-16, 15], Fieller [-16, 15] | yes |
| Learned share, four cells | 14, -7, -2, -1% | 14, -7, -2, -1% | yes |
| Steering off: both marks met in 12 of 12 | yes | yes; falls 0.945 to 1.046, overtakes 0.961 to 1.002 | yes, but fragile |
| Steering off: 10 of 12 cells reach past a mark | 10 | 10 | yes |
| knowledge arm misses overtakes in 4 of 12 | 4 | same 4 cells | yes |
| Count of clear intervals (map, knowledge, payoffs, trial) | 59, 8, 15, 11 | bootstrap 59, 10, 15, 11; t 58, 7, 13, 11 | yes, bar 2 or so on the edge |
| Clear in both blocks | 25, 4, 3, 6 | 25, 4, 3, 6 | yes |
| Frame cells | table in section 7 | all figures match the logs; limits match the test file | yes, incomplete |

## Are the fields what the report says?

- **falls:** all `fall` events of all eight riders. The causes add up to it in every row. Correct.
- **overtakes per km:** every change of order over the whole heat, divided by course length. It includes passes at the range (13 to 17 a heat) and passes where either rider fell or missed in the last 5 s (11 to 25 a heat). The report defines both parts but does not split its overtakes findings by them. That matters (below).
- **shortcuts:** `fork` events with branch `shortcut`, one per rider and fork. Scenic and air lines are not in it. Correct.
- **finish time:** the rows hold no finish time. Correct.

## Wrong or overstated

1. **Steering's overtakes cost on Rising Wolf, rules 3.** The -1.86 per km splits as follows:

   | pacing | passes near a recent fall or miss | all other passes |
   |---|---|---|
   | 60 | -1.05 [-1.78, -0.32] | -0.81 [-1.98, +0.35] |
   | 30 | -1.58 [-2.32, -0.84] | -0.28 [-1.41, +0.86] |

   Only the first part is clear. In the older held-out cells that part is negative in all four too (pooled -1.8 a heat [-2.6, -1.0]). So part of this cost comes with any design that saves the same falls. Listing it as a price of steering itself misleads. The split does not prove cause: per seed, the two effects correlate only 0.2 to 0.35.

2. **Trial: "falls and overtakes do not move".** Averaged over the four Rising Wolf cells, falls are +1.20 [+0.58, +1.81] on seeds 1-50 and -0.49 [-1.04, +0.06] on seeds 51-100. The blocks differ by 1.69 (t = 4.1). The report shows the split but its summary hides it. The older held-out cells give +0.02 to +0.21, so no effect is still the best guess. The honest wording is "not shown; up to about 0.8 more falls cannot be ruled out".

3. **Size of the fall saving, "2.2 to 2.9".** The older held-out cell at rules 2, 30 gave **-1.37 [-2.09, -0.65]**. The report quotes the other three (-2.50, -3.11, -2.75) and not this one. The effect is real in all eight cells. A fair range is 1.4 to 3.1, pooled -2.4 held-out and -2.6 here.

4. **"Rising Wolf overtakes sits on the mark."** True for the mark. But overtakes are also clearly below the control: 0.951 [0.915, 0.987] averaged over the four cells. The same holds for Logan Pass under rules 2: 0.946 [0.916, 0.976]. The report never says these are real losses, only that the 5% mark is not settled.

5. **"With steering off, the mind passes both marks in all 12 cells."** True of the point estimates only. When I resample the seeds, at least one of the 24 checks fails in 90% of draws. For the full mind it is 99%. Do not read 12 of 12 as a safer design.

6. **"Payoffs show no benefit."** None was found. On Rising Wolf one cell can only see about 0.7 falls or 1.1 to 1.8 overtakes per km. One cell to watch, not a finding: rules 3, 30, Rising Wolf falls are -0.54 here and -0.54 in the older held-out cell, neither clear. It is +0.40 at 60.

## Missing

1. **Steering widens the score spread.** On Logan Pass it is +421 to +717 points, clear in both blocks in all four cells. That meets the report's own test for a finding. On Rising Wolf it is +509 to +631, clear in all four cells. The older held-out cells repeat it (+524 [380, 668] and +586 [431, 742]). It appears only as "8 (5)" in the count table.

2. **The Logan Pass shortfall under rules 2 is not about falls.** Overtakes with no recent fall or miss are 0.912 [0.864, 0.960] of the control at 60 and 0.913 at 30. That is worse than the headline 0.947. Falls are level there. No single arm brings overtakes back to the control: steering off gives 0.974 and 0.971, the other arms 0.936 to 0.967. Against that, the older held-out ratios were 0.999 and 0.977.

3. **Most falls on two courses cannot be changed by the mind.** On Logan Pass and Lake McDonald about 70% of the control's falls also happen in the mind's race, to the same rider at the same instant, mostly in the first 15 to 23 s. On Rising Wolf it is about 4%. So a 5% mark there rests on 1.2 to 1.5 falls a heat. Lake McDonald, rules 2, 30: 1.74 against 1.44 once the common falls are removed.

4. **The rule sets are the same race early on.** About 75% of falls on Logan Pass and Lake McDonald are identical under rules 2 and 3, and all shortcut lists are identical for every column. The report says this for the mind's 60 cells only. It does not weaken the Rising Wolf result: the effects there are uncorrelated between rule sets (0.01 to 0.07).

5. **Small opposite signs on Lake McDonald.** Averaged over its four cells, steering adds falls there (+0.19 [+0.05, +0.33]) and overtakes (+0.60 [+0.30, +0.90], clear in both blocks). The older held-out cells do not repeat either (+0.02 and +0.15). The report calls both unsettled, which is right. The fall increase is missing from its list of costs, and this is the course where the falls mark is at risk.

6. **Frame cells: cut-off statements.** At 4x, 11 statements timed out and 8 were retried. At 6x it was 17 and 13. Turns skipped were 78, 98 and 62. The report shows only zeros for late, missed and errors. These counts are better than before at 4x (21 timeouts) and 6x (44).

## How many intervals, and chance

- The count table covers 864 intervals (18 measures, 4 arms, 12 cells). In 186 of them mind and arm never differ, so they cannot exclude zero. That leaves 678, where chance gives about 34. I find 95 by bootstrap and 89 by t.
- By arm, bootstrap against chance: map 59 against 10, knowledge 10 against 10, payoffs 15 against 10, trial 11 against 4. The report's "11 of 216" is too high for the trial, whose real count is 72.
- Clear in both blocks with the same sign: chance gives about 1 in all. Observed 38. Two of the three for payoffs are one event (all of the +0.38 falls are knockdowns).
- The measures overlap heavily, so these counts are a guide only. The report prints about 475 intervals. None is corrected.

## Not verified

- I did not run any race, or check that the held-out unpaced cells would be the same on the new code.
- The section 5 table (old against new at 30) was not recomputed row by row. I checked only which races are identical and the older held-out effects.
- Why early falls are the same in mind and control. I observed it only.
- The joint chances (90% and 99%) resample these 100 seeds. They describe this sample, not a forecast for the 400-seed block.

## Commands

In `<scratch>/p1b/an-arms-skeptic-work/`: `load.py` (reads the cells), `integ.py` (seeds, identity), `q1.py` (ratios), `q2.py` (18 measures), `q3.py` (share, overtakes split, joint risk), `q4.py` (pooled, blocks), `q5.py` and `q6.py` (older held-out cells, common falls). I read the analyst's scripts only after these had run.
