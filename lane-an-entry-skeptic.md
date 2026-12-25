# Check of `an-entry.md` (exp-entry-1)

**Verdict: holds in part.**

- Every headline figure repeats from my own script, and R4 as written still says "off".
- On twelve fresh seeds the Rising Wolf overtakes cost of `entry-clear` did not repeat. It had the opposite sign (+7.7 a km). So that cost is less sure than the report says. The Numa Woods cost is solid on the tuning seeds and was not raced again.
- "All the loss is in one measure" is wrong: lead changes and closeness drop too.
- "Falls: no cost" on Logan Pass is a net figure that hides more falls in the fork and after it.
- The chances of passing at 400 seeds are too optimistic (0.55 rather than 0.82 without Garden Wall), and "miss shown" is too strong for Numa Woods falls.
- Leaving the entrance out is still the outcome of the rule. Numa Woods alone (0.941, rules 2 unpaced) is enough for it, whatever is true on Rising Wolf.

Figures are **[run]** from `<scratch>/p1b/an-entry-skeptic-work/` unless marked. I did not open the analyst's scripts. Method: paired by seed, bootstrap of 20,000 draws with another seed, and a paired t interval beside it. The two methods agree to about 0.01 for ratios. Positive falls and negative overtakes are costs.

## Claims recomputed

| Claim | Analyst | Mine | Agree? |
|---|---|---|---|
| 8 cells, seeds 1-100 once each, no duplicate | yes | yes, 2,000 heats | yes |
| Control = `exp-holds-1` / `exp-holds-2` | 2,000 / 800 equal | 2,000 of 2,000 / 800 of 800 | yes |
| Control = `exp-arms-1` on the three shared courses | not checked | 1,200 of 1,200 | adds to it |
| Control unpaced = control at 30 | 1,000 of 1,000 | same | yes |
| `mind`, `trunks` = `exp-holds-2` | 800 of 800 each | same | yes |
| Entrance arms = `mind` on Lake McDonald and Garden Wall | 800 of 800 each | same | yes |
| `entry-all` = old `payoffs` column | 1,998 of 2,000 | same | yes |
| No late, skipped, missed or failed turn | 0 | 0 | yes |
| `entry-clear` overtakes, Rising Wolf r2 unpaced | 0.928 [0.875, 0.985] | 0.928, t [0.872, 0.983] | yes |
| same, r3 unpaced | 0.928 [0.882, 0.976] | 0.928, t [0.880, 0.976] | yes |
| same, r3 at 30 | 0.942 [0.897, 0.988] | 0.942, t [0.896, 0.989] | yes |
| same, r2 at 30 | 0.951 [0.901, 1.006] | 0.951, t [0.898, 1.004] | yes |
| same, Numa Woods r2 unpaced / 30 | 0.941 / 0.955 | 0.941 t [0.908, 0.974] / 0.955 t [0.924, 0.987] | yes |
| same, Rising Wolf pooled | 0.937 [0.898, 0.978] | 0.937, t [0.897, 0.977] | yes |
| `entry-clear` falls, twelve cells | 0.83 to 1.01 | 0.828 to 1.007 | yes |
| `entry-clear`: all twelve pass at 400 | about 0.001 | 0.0001 to 0.0004; 0.003 if the true ratio is uncertain | yes, in order of size |
| Garden Wall falls r2, `mind` unpaced | 1.061 [0.992, 1.136] | 1.061, t [0.987, 1.134] | yes |
| Garden Wall falls r2, quiet mind unpaced / 30 | 1.061 / 1.052 | 1.061 t [0.986, 1.135] / 1.052 t [0.988, 1.117] | yes |
| `entry-all` falls, Logan Pass, four cells | 1.434, 1.308, 1.436, 1.333 | same; lowest t limit 1.153 | yes |
| `entry-all` overtakes, Rising Wolf, four cells | 0.909, 0.906, 0.861, 0.861 | same; highest t limit 0.968 | yes |
| `entry-all` falls, Numa Woods, four cells | 1.141, 1.134, 1.154, 1.150, "miss shown" | same ratios; t [0.948, 1.335], [0.941, 1.327], [0.996, 1.312], [0.994, 1.306] | figures yes, "shown" no |
| `mind` passes all 20 / 16 without Garden Wall | 0.23 / 0.82 | 0.23 / 0.82 by the same method; 0.19 / 0.55 with uncertain ratios | method overstates |
| Clear minus `mind`: shortcuts | +1.32, +1.24, +2.97 | +1.32, +1.24, +2.97 | yes |
| Clear minus `mind`: finish | -0.26, -0.56, -1.59 s | -0.26 t [-0.44, -0.09], -0.56 [-0.86, -0.27], -1.59 [-1.79, -1.39] | yes |
| Clear minus `mind`: overtakes/km | -0.55, -2.20, -1.12 | -0.55 t [-1.55, 0.46], -2.20 [-3.71, -0.69], -1.12 [-1.68, -0.56] | yes |
| Clear minus `mind`: falls (called no cost) | -0.23, -0.56, -0.07 | -0.23 t [-0.58, 0.12], -0.56 [-0.99, -0.14], net | net yes, see 2 |
| All minus `mind`: falls | +1.60, +0.51, +0.35 | +1.60 t [1.10, 2.11], +0.51 [-0.03, 1.05], +0.35 [0.01, 0.69] | yes |
| All minus `mind`: finish | -0.37, -2.16, -3.10 s | same, all clear | yes |
| All minus `mind`: overtakes/km, Logan Pass (called null) | -0.06 | -0.06, null | yes |
| Trunk rows, Rising Wolf: falls / tree falls / finish | -0.96 / -1.02 / -0.31 s | -0.96 t [-1.28, -0.65] / -1.02 / -0.31 | yes |
| Falls after the rejoin, Logan Pass: none / clear / all | 0.24 / 0.36 / 1.10 | same | yes |
| Falls in the first 100 m, everyone minus none | +1.84 | +1.84 t [1.64, 2.05] | yes |
| Outermost starter enters under `clear` / without | 800 / 378 of 800 | 800 / 378 | yes |
| Other seven riders' extra shortcuts | +0.80, +0.70 | +0.80, +0.70 | yes |
| Numa Woods new / lost / both entrants; win 12.2% to 22.0% | 1,230 / 42 / 451 | same | yes |

The reading of the fields matches the code. The control is policy v3 under rules 3 although the key says `v2`. The arms differ only in `entry`. `linedUp` counts riders ever given a row, and `startFalls` counts falls at or before 100 m.

## Wrong or overstated

1. **"All the loss is in one measure" (section 8, third option) is wrong.** Under `entry-clear`, against `mind`, all four cells pooled:

   | | Rising Wolf | Numa Woods |
   |---|---|---|
   | Lead changes a heat | -0.63 t [-1.13, -0.14], 5.55 to 4.91 | -0.63 t [-0.89, -0.36], 3.80 to 3.17 |
   | Share of time within 30 m (`within30`) | -0.011 t [-0.021, -0.002] | -0.025 t [-0.034, -0.017] |
   | First to last at the finish | +0.30 s, not clear | +0.97 s t [0.46, 1.49] |
   | Shoves | -2.6, clear | -2.1, clear |

   The report never mentions lead changes, `within30` or first to last. Its own table has the wider spread on Numa Woods (+0.28 s, starred) without a word on it. The race gets thinner, not only the overtakes count. This strengthens "leave it out" and weakens the case for relaxing the mark.
2. **"Falls: no cost" on Logan Pass is a net figure that hides a cost.** Before the fork and beside it there are 0.65 fewer falls a heat (t [-0.96, -0.34]). In the fork and the 100 m after the rejoin there are 0.28 more (t [0.03, 0.53]). From the entrance on, leaving out riders beside the fork, there are 0.42 more (t [0.12, 0.71]). Both have the same sign in both blocks. The report shows these stretches one at a time, each "not clear". On Numa Woods the fork and rejoin add 0.12 (t [0.02, 0.23]). Part of this is only where riders are: a rider in the fork cannot fall beside it. The net is still no cost. I chose these sums after seeing the data.
3. **0.82 and 0.23 are not chances of passing.** They take the measured ratio as the truth; the report says so, but still leads with them. If the ratios themselves are drawn again from the 100 seeds, `mind` passes all 20 cells in 0.19 of draws and the 16 outside Garden Wall in **0.55**, not 0.82. Section 8 uses the 0.82 as an argument.
4. **"Miss shown" on Numa Woods falls (`entry-all`) is too strong.** All four calls rest on the two-block rule alone. Every interval holds 1.05, and under rules 2 every interval holds 1.00. If the arm were truly equal to the control, that rule would still call a falls miss there in 8 to 10 of 100 draws per cell, and somewhere among the twelve cells in about 40 of 100. "Over the line, pooled 1.145 t [1.01, 1.28]" is what the data show. The Logan Pass falls misses and Rising Wolf overtakes misses are solid.
5. **"What it gave them" on Numa Woods (win 12% to 22%) is not a gain from the entrance.** One rider wins each heat, so the wins move between riders. Riders are picked by having entered, which the report says. Section 8 still lists it as a benefit under "Position". An entrant's own win rate goes down, 24.5% to 19.9%, as more enter.
6. Small: "the knockdowns after the rejoin go back to near the level without an entrance" is 0.36 against 0.24 on Logan Pass, half as many again, not clear of zero (t [-0.01, 0.26]).

## Missing

- **No count of tests.** The report prints about 800 intervals that are not trivially zero. About 40 would exclude zero by chance; 345 are starred, so the pattern is not chance, but single stars are weak. Over twelve pooled headline tests (three courses by shortcuts, finish, falls, overtakes), a strict correction keeps the shortcuts, the finish gains and the Numa Woods overtakes cost. The Rising Wolf overtakes cost (t = 2.9, p about 0.005) sits on the edge, and the Rising Wolf fall saving (p about 0.01) does not survive.
- **The Rising Wolf overtakes cost lives mostly in seeds 51-100** (-1.16 / -3.24). The body says so; the opening does not.
- **How few distinct heats there are.** On Logan Pass `mind` has 223 distinct results in 400 heats and the control 200. "800 of 800" start-slot heats rest on 200 seed and course pairs.
- `mind` and the quiet mind on Numa Woods: the 7 of 400 heats that differ differ only in intent counts. Every outcome is equal in 400 of 400.
- The `clear` rule still has no verification report (`holds3.md` is absent), as the analyst says. I read the rule and it does what the report says. I did not test it.

## Fresh seeds

Seeds 20641 to 20652, rules 2 at 30, two commands of six with the run's flags, `--workers 3`. **Twelve seeds show a direction at most.** Arm minus `mind`, in brackets the two sixes:

| | Logan Pass, clear | Logan Pass, all | Rising Wolf, clear | Rising Wolf, all |
|---|---|---|---|---|
| Shortcuts a heat | +0.83 (+1.00 / +0.67) | +5.75 (+5.83 / +5.67) | +0.33 (+0.17 / +0.50) | +4.92 (+4.83 / +5.00) |
| Falls | -0.17 (-0.50 / +0.17) | **+2.75** (+2.33 / +3.17) | -0.42 (-1.33 / +0.50) | +0.08 (-1.00 / +1.17) |
| Falls, first 100 m | -0.08 (-0.17 / 0.00) | **+2.08** (+1.50 / +2.67) | -0.08 (0.00 / -0.17) | 0.00 |
| Overtakes/km | +0.46 (-0.58 / +1.50) | +0.42 (+1.75 / -0.92) | **+7.69 (+6.39 / +8.98)** | -2.13 (-5.37 / +1.11) |
| Mean finish, s | -0.17 (+0.73 / -1.07) | -0.82 (-0.63 / -1.00) | **+0.25 (+0.12 / +0.37)** | -1.64 (-1.70 / -1.58) |

- **Repeats:** `entry-all` sends nearly everyone, crushes the start on Logan Pass, costs falls there and is faster on both courses. `entry-clear` has no start crush, adds shortcuts and does not add falls. Exactly one rider a heat lines up.
- **Does not repeat: the Rising Wolf overtakes cost of `entry-clear`.** It has the opposite sign, and a large one, in both sixes: 40.5 a km against 32.8 for `mind` and 33.8 for the control. On the 100 tuning seeds in this cell, a draw of twelve gives +7.7 or more about once in 1,000 draws; allowing for error on both sides the gap is 3.1 standard errors. It is the largest surprise of about ten comparisons I made. Adding the twelve to the hundred gives -0.36 a km instead of -1.33, and a ratio to the control of 0.975 instead of 0.951.
- The Rising Wolf finish gain of `entry-clear` also has the other sign here. That is well inside what twelve seeds can do.
- This is the cell where the tuning data were weakest (-1.33 [-3.16, 0.56], ratio 0.951). It says nothing on rules 3 or unpaced, where the tuning cost is clear. It does not show there is no cost. It does mean the size of the Rising Wolf cost, and so the 1-in-1,000 figure, should not be leaned on. The Numa Woods cost was not raced here.


## Not verified

- The fresh race printed totals per six seeds, not per seed, so I cannot say whether one heat drives the +7.7.
- Which rider lined up (no trace), and why other riders follow. 
- The analyst's exact stretch limits. My stretches use the fork's entrance and exit, and the totals match.

## Commands

`node extract.mjs`, `node geo.mjs`, `node numa.mjs`, then `python3 -I` on `mine.py`, `scan.py`, `who2.py`, `extra.py`, `fresh.py`, `fresh2.py`, all in the work folder.
