# Check of an-attrib.md (exp-attrib-1)

## Verdict: holds, with three corrections to the wording and one omission that matters for the design

Every figure I recomputed agrees, and the arms can be trusted. The corrections:

1. **Omitted: route lanes gain overtakes on Lake McDonald.** +0.60 per km [+0.30, +0.90], about 2.8% of the control, positive in all four cells and clear in both blocks. A quiet mind gives this up. The report's list of what it gives up leaves it out.
2. **"Mostly from the unpaced cell" (falls, Lake McDonald) is not supported.** The two pacings do not differ clearly. Over all four cells routes add +0.19 falls [+0.05, +0.33].
3. **"Inside both marks, intervals included" (the quiet mind) is too strong.** Those intervals leave out interactions between sources, which this run cannot rule out.
4. **Rising Wolf overtakes: "explained" under rules 3, "not explained" under rules 2 is a weaker contrast than it reads.** The route effects under the two rule sets do not differ clearly.

All numbers are **[run]** unless marked. Mine come from `load.py`, `an.py`, `extra.py` and `extra3.py` in `<scratch>/p1b/an-attrib-skeptic-work/`. I wrote them before opening the analyst's scripts. Intervals are paired t over 100 seeds unless marked b (bootstrap, seed 90417, 20,000 draws). "Mind minus arm" throughout.

## Pairing and fields

| check | result |
|---|---|
| Seeds 1-50 and 51-100 in the right blocks, once each, all nine columns in every row | yes, 24 of 24 course blocks |
| `bare` equals the control in all 16 fields; `bare` intents | 1,200 of 1,200; 0 |
| Full mind differs from the control | 1,200 of 1,200 |
| Control the same at both pacings | 600 of 600 |
| Control, mind, `map`, `what-if`, `payoffs` equal `exp-arms-1` in every field | 1,200 of 1,200 each |
| `what-if`, `hazards`, `recover` the same race as the mind on Logan Pass and Lake McDonald | all 800 each |
| Unfinished riders; turns late, missed, skipped, in error; records failed | 0 |
| My means against `report.json` (falls, overtakes, shoves, tow, shortcuts) | 1,080 checked, 0 differ |

The report reads the fields as the code writes them **[read]**. The column named `v2` is policy v3 under rules 3 (`compare.mjs`, `RULE_POLICY`); `report.json` says so too. Overtakes are all passes divided by course length. Recovery overtakes are passes where either rider fell or missed a shot shortly before.

## Claims

| claim | analyst | mine | agree? |
|---|---|---|---|
| Logan Pass, rules 2, unpaced, overtakes (miss) | 0.947 [0.917, 0.978] | 0.947 [0.916, 0.978] | yes |
| Logan Pass, rules 2, 30, overtakes (miss) | 0.945 [0.911, 0.981] | 0.945 [0.909, 0.981] | yes |
| Rising Wolf, rules 3, unpaced, overtakes (miss) | 0.944 [0.901, 0.988] | 0.944 [0.900, 0.988] | yes |
| Lake McDonald, rules 2, 30, falls (miss) | 1.066 [0.974, 1.169] | 1.066 [0.968, 1.163] | yes |
| Rising Wolf, rules 2, unpaced, overtakes (near) | 0.956 [0.903, 1.013] | 0.956 [0.899, 1.013] | yes |
| Rising Wolf, rules 2, 30, overtakes (near) | 0.951 [0.899, 1.004] | 0.951 [0.897, 1.005] | yes |
| Rising Wolf, rules 3, 30, overtakes (near) | 0.953 [0.905, 1.002] | 0.953 [0.904, 1.002] | yes |
| Lake McDonald, rules 2, unpaced, falls (near) | 1.046 [0.976, 1.121] | 1.046 [0.973, 1.119] | yes |
| Every arm's miss and near labels, section 4 | as listed | same labels; feelings, rules 2, 30, Rising Wolf is 0.9499 | yes |
| map: falls, Rising Wolf, four cells | -2.37, -2.20, -2.86, -2.92 | same, all clear in both blocks | yes |
| map: overtakes, Rising Wolf, rules 3 | -1.86 [-3.02, -0.73] | -1.86 [-3.03, -0.70] | yes |
| map: first to last, Logan Pass, rules 2 / 3 | -1.93 / -1.29 s | -1.93 [-2.47, -1.38] / -1.29 [-1.80, -0.79] | yes |
| what-if: shortcuts, Rising Wolf | -1.03 [-1.21, -0.87] | -1.03 [-1.21, -0.86] | yes |
| what-if: tow, Rising Wolf, rules 2 / 3 | +4.20 / +5.81 s | +4.20 [+1.32, +7.08] / +5.81 [+3.45, +8.17] | yes |
| what-if: falls, Rising Wolf (null; blocks disagree) | +0.35 [-0.08, +0.79]; +1.20, -0.49 | same; blocks differ by 1.69 [0.87, 2.50] | yes |
| what-if: overtakes, Rising Wolf (null) | +0.83, -0.09 | +0.83 [-0.55, +2.21], -0.09 [-1.43, +1.25] | yes, but wide |
| payoffs: falls, Logan Pass, rules 3, 30 | +0.38 [+0.16, +0.61] | +0.38 [+0.15, +0.61], both blocks | yes |
| payoffs: overtakes, Logan Pass, rules 2 (null) | -0.39 [-0.90, +0.11] | -0.39 [-0.91, +0.12] | yes |
| payoffs: falls, Lake McDonald, rules 2 (null) | +0.05 [-0.23, +0.32] | +0.05 [-0.22, +0.32] | yes |
| hazards: falls, Rising Wolf (null) | +0.11 [-0.21, +0.43] | +0.11 [-0.21, +0.43] | yes |
| hazards: overtakes, Rising Wolf (null) | -0.20 [-0.88, +0.45] | -0.20 [-0.88, +0.47] | yes |
| feelings: overtakes, Lake McDonald, rules 2, unpaced | +0.30 [+0.07, +0.56] | +0.30 [+0.05, +0.55] | yes |
| feelings: falls, Rising Wolf (null) | -0.09 [-0.21, +0.02] | -0.09 [-0.20, +0.03] | yes |
| feelings: overtakes, Rising Wolf (null) | +0.07 [-0.06, +0.22] | +0.07 [-0.07, +0.22] | yes |
| recover: tow, Rising Wolf | -0.53 [-0.98, -0.16] | -0.53 [-0.95, -0.11] | yes |
| recover: falls / overtakes, Rising Wolf (null) | -0.06 / -0.07 | -0.06 [-0.15, +0.04] / -0.07 [-0.39, +0.25] | yes |
| Gap, Logan Pass, rules 2, overtakes | -1.34; route -0.65 | -1.34 [-2.09, -0.59]; route -0.65 [-1.29, -0.01] | yes |
| That gap comes from seeds 51-100 | -0.36, -2.31 | same; blocks differ by 1.95 [0.49, 3.41] | yes |
| Gap, Rising Wolf, rules 2, overtakes; sum of six | -1.73; +0.94 | -1.73 [-3.61, +0.15]; +0.94 [-2.60, +4.47] | yes |
| Gap, Rising Wolf, rules 3, overtakes | -1.98 [-3.60, -0.36] | -1.98 [-3.62, -0.34] | yes |
| Gap, Lake McDonald, rules 2, falls | +0.26; route +0.24 | +0.26 [-0.07, +0.58]; route +0.24 [+0.03, +0.45] | yes |
| Falls there "mostly from the unpaced cell" | +0.39 against +0.09 | figures same; difference +0.30 [-0.14, +0.74] | **not supported** |
| Routes off passes both marks in all 12 cells | yes | yes (closest: falls 1.046 and 1.041) | yes, fragile |
| Quiet mind estimate, 24 ratios | table | same to 0.001 | figures yes, **reading too strong** |

## Wrong or overstated

1. **Outcome 7.** The unpaced route effect is not clearly larger than the paced one. The four Lake McDonald route effects on falls are +0.39, +0.09, +0.16 and +0.12, all positive, and the pooled +0.19 has the same sign in both blocks (+0.20, +0.17). A small steady cost fits the data better than an unpaced-only one. What stands: at 30 alone nothing is clear.
2. **Outcome 9.** The quiet-mind intervals add two leave-one-out effects to the control. They hold only if the sources do not interact. The report says the effects are assumed to add, but "intervals included" suggests more safety than that. The part the six sources leave unexplained runs from -6.0 to +0.7 per km on Rising Wolf, rules 2, against a mark of about 1.9 per km. Only a race of that mind settles it, as the report itself says.
3. **Outcomes 5 and 6.** The route effect on Rising Wolf overtakes is -1.86 under rules 3 and -0.63 under rules 2. The difference is -1.23 [-2.90, +0.44], not clear of zero. Averaged over both rule sets it is -1.25 [-2.22, -0.27]. So routes may well cost overtakes under rules 2 too. "No source is clear" is right; it does not show that routes are innocent there.
4. **"Part of it" understates the recovery passes.** On Rising Wolf, rules 3, passes around riders who had just fallen or missed are -1.32 per km [-1.88, -0.75] of the -1.86, about 70%. The rest is -0.54 [-1.44, +0.35], not clear of zero. Most of that overtakes cost goes with there being fewer falls to pass.
5. **"All 12 cells pass" with routes off.** The report calls it fragile. In a joint resampling of the seeds it happens in 9% of draws (0.7% for the full mind). It should not be read as a forecast for the 400 held-out seeds.

## Missing

1. **The Lake McDonald gain (above).** Per cell: +0.91, +0.48, +0.55, +0.47. Tow rises too, by +4.80 s a heat [+2.56, +7.05], clear in both blocks. With routes off, overtakes under rules 3 are clearly below the control there: 0.970 [0.953, 0.987] and 0.975 [0.955, 0.995]. They pass the mark. The figures are in the report's tables but not in its text. `an-arms-skeptic.md` already raised both Lake McDonald effects, and says older held-out cells did not repeat them **[read]**. So it is a lead on tuning seeds, not a settled gain.
2. **Route effects have opposite signs by course.** Rising Wolf: falls down, overtakes down. Lake McDonald: falls up, overtakes up. The report never pools courses, so no figure hides this, but it does not say it.
3. **How large a hidden effect could be.** Feelings and recover are tight: pooled overtakes intervals are within about 1% of the control. Hazard lanes and the trial are not. In single Rising Wolf cells the hazard interval reaches -1.9 per km, about the whole 5% mark, and the trial's reaches +3.0. "Nothing measurable" is right for hazards; "no effect" would not be.
4. **On Rising Wolf the `map` arm has 44% more hazard intents than the mind** (31,154 against 21,704). This only shows what the arm switches, not an effect. The report lists it as unverified reading; the saved rows confirm it.
5. **Turns not counted as on time.** 1,025 in 1,200 heats, never more than 2 in a heat. The counter only rises when the policy asks on the exact due tick **[read]** `minds.js`. Turns still open when a rider or heat finishes would fit, but I did not prove it. Harmless either way: none is late or missed.

## How many intervals, and chance

The report's count covers 18 measures: 809 single-cell intervals that can differ from zero. About 40 would clear zero by chance.

| source | intervals | chance | clear, bootstrap (analyst / mine) | clear, t (analyst / mine) | clear in both blocks (t, mine) |
|---|---|---|---|---|---|
| map | 202 | 10 | 59 / 58 | 58 / 58 | 25 |
| what-if | 72 | 4 | 11 / 11 | 11 / 11 | 6 |
| payoffs | 204 | 10 | 15 / 15 | 13 / 13 | 3 |
| hazards | 72 | 4 | 2 / 2 | 2 / 2 | 0 |
| feelings | 189 | 9 | 13 / 15 | 7 / 7 | 2 |
| recover | 70 | 4 | 4 / 4 | 3 / 3 | 0 |

Outside `map` and `what-if`, 25 of 535 are clear by t, against 27 by chance. So the report is right to claim nothing for those four sources. The measures overlap and the shortcut lists repeat across rule sets, so the chance figures are rough. The report also prints averaged, block and ratio intervals, which are not in this count.

## Not done

- No race on fresh seeds, as instructed. An independent checker raced the switches on seeds 20101 to 20110 **[read]** `attrib-check-1.md`.
- I did not recompute every appendix cell one by one; I compared counts, averages and the cells above.
- Nothing here judges a mark: these are tuning seeds.
