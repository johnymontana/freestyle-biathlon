# Analysis of exp-attrib-1: which source of a mind's intents costs overtakes or adds falls

Run 51278280683, commit 1db89a2. Cells read: all 8 race cells (rules 2 and 3, unpaced and 30, seeds 1-50 and 51-100). None is missing.

## Outcome in ten lines

1. **The arms can be trusted.** `bare` equals the control in every race field of all 1,200 heats. The five shared columns equal `exp-arms-1` in every field. No rider unfinished, no turn late or in error.
2. **Route lanes (`map`) are the only source with a repeatable effect on falls:** 2.2 to 2.9 fewer per heat on Rising Wolf. They are also the largest single contributor in three of the four cells at risk, but clear as an overtakes cost at both pacings only on Rising Wolf, rules 3 (-1.86 per km).
3. **The three new switches show no repeatable effect.** No interval for hazard lanes, feelings or the recover intent is clear in both blocks at both pacings.
4. **Overtakes, Logan Pass, rules 2** (gap -1.34 per km): route lanes about half, payoffs under a third, feelings nothing, a quarter left over. Only the route part is clear of zero, and only just. The gap itself comes from seeds 51-100.
5. **Overtakes, Rising Wolf, rules 3** (gap -1.98): route lanes account for nearly all of it.
6. **Overtakes, Rising Wolf, rules 2** (gap -1.73): **not explained.** No source is clear, and the six add up to +0.94, the wrong sign.
7. **Falls, Lake McDonald, rules 2** (gap +0.26): route lanes give +0.24, but this comes mostly from the unpaced cell (+0.39 against +0.09 at 30). Nothing else shows.
8. **No arm clears the risk everywhere except `map`:** with routes off, all 12 cells pass both marks as point estimates. Then the tree falls come back.
9. **Feelings and the recover intent cost nothing measurable here.** Added to the control, their effects stay inside both marks in every cell, intervals included. That is an estimate: no arm raced them alone.
10. **They also give nothing measurable.** Feelings change 10 to 19 of 100 heats on Rising Wolf. A mind with only these two would probably race close to its control, and fail the "would anyone notice" test.

## How to read this

- All figures are **[run]** by the scripts under "Commands" unless marked **[read]** or **[estimate]**.
- "Mind minus arm" is the effect of the source. Negative falls are good. Positive overtakes are good. Falls are per heat, whole field.
- Intervals are paired 95% bootstraps over 100 seeds, 20,000 draws. `*` marks one clear of zero. "Blocks" are seeds 1-50, then 51-100.
- Ratios are to the control. Marks: falls at most 1.05, overtakes at least 0.95. These are tuning seeds, so nothing here judges a mark.
- Each arm removes one source from the full mind. It does not show what that source does alone.
- The columns `v2`, `mind`, `map`, `what-if` and `payoffs` are the same races as `exp-arms-1`. **The new information is `hazards`, `feelings`, `recover` and `bare`.** Agreement with `an-arms.md` on the others is not a second confirmation.

## 1. Harness checks

| check | result |
|---|---|
| Seeds 1 to 100 once each, all columns in every row | yes, 12 of 12 |
| `bare` equals the control in all 16 race fields, lanes ridden and fall events included | **1,200 of 1,200 heats** |
| `bare` intents | 0 |
| The full mind differs from the control (so the check can fail) | 1,200 of 1,200 heats |
| `v2`, `mind`, `map`, `what-if`, `payoffs` equal `exp-arms-1`, every field, counters included | 1,200 of 1,200 each |
| Riders unfinished; heats without 8 riders | 0; 0 |
| Turns late, missed, skipped, in error; records failed; observations dropped | 0 in every mind column |
| Control the same at both pacings | 600 of 600 |
| Means recomputed against `report.json` | 1,080 checked, 0 differ |

No mind column has every turn "on time": 1,025 of 3.37 million in the full mind are finished but not counted as on time. I did not look into why. None is late or missed.

**Heats where an arm is the same race as the mind**, of 100, in the order r2 unpaced, r2 30, r3 unpaced, r3 30:

| arm | Logan Pass | Rising Wolf | Lake McDonald |
|---|---|---|---|
| map | 0, 0, 0, 0 | 0, 0, 0, 0 | 0, 0, 0, 0 |
| what-if | all 100 | 0, 0, 0, 0 | all 100 |
| payoffs | 1, 3, 4, 7 | 4, 5, 2, 9 | 0, 1, 3, 2 |
| hazards | all 100 | 0, 0, 1, 0 | all 100 |
| feelings | 77, 78, 89, 78 | 81, 86, 87, 90 | 47, 37, 43, 46 |
| recover | all 100 | 16, 17, 20, 28 | all 100 |

So on Logan Pass and Lake McDonald only route lanes, payoffs and feelings can account for anything. The trial, hazard lanes and the recover intent have exactly zero effect there.

## 2. What each source changes

### Falls per heat, mind minus arm

| source | rules | course | unpaced | blocks | 30 | blocks | pacings averaged |
|---|---|---|---|---|---|---|---|
| map | 2 | Logan Pass | -0.24 [-0.52, +0.05] | -0.28, -0.20 | -0.13 [-0.40, +0.14] | -0.18, -0.08 | -0.18 [-0.40, +0.04] |
| map | 2 | Rising Wolf | -2.37 [-3.09, -1.64]* | -1.96*, -2.78* | -2.20 [-2.91, -1.48]* | -2.16*, -2.24* | -2.29 [-2.79, -1.78]* |
| map | 2 | Lake McDonald | +0.39 [+0.09, +0.70]* | +0.14, +0.64* | +0.09 [-0.20, +0.38] | +0.32, -0.14 | +0.24 [+0.04, +0.45]* |
| map | 3 | Logan Pass | -0.16 [-0.43, +0.10] | -0.24, -0.08 | +0.04 [-0.20, +0.27] | +0.18, -0.10 | -0.06 [-0.27, +0.14] |
| map | 3 | Rising Wolf | -2.86 [-3.60, -2.11]* | -2.14*, -3.58* | -2.92 [-3.56, -2.29]* | -2.54*, -3.30* | -2.89 [-3.39, -2.38]* |
| map | 3 | Lake McDonald | +0.16 [-0.11, +0.42] | +0.24, +0.08 | +0.12 [-0.10, +0.35] | +0.12, +0.12 | +0.14 [-0.04, +0.33] |
| what-if | 2 | Rising Wolf | +0.04 [-0.74, +0.83] | +1.02, -0.94 | +0.68 [-0.06, +1.44] | +1.30*, +0.06 | +0.36 [-0.20, +0.94] |
| what-if | 3 | Rising Wolf | +0.37 [-0.34, +1.11] | +1.34*, -0.60 | +0.32 [-0.35, +0.98] | +1.12*, -0.48 | +0.34 [-0.14, +0.83] |
| payoffs | 2 | Logan Pass | -0.06 [-0.34, +0.22] | +0.02, -0.14 | -0.16 [-0.44, +0.13] | -0.22, -0.10 | -0.11 [-0.31, +0.09] |
| payoffs | 2 | Rising Wolf | -0.30 [-1.05, +0.48] | -0.10, -0.50 | -0.30 [-0.99, +0.40] | -0.18, -0.42 | -0.30 [-0.81, +0.21] |
| payoffs | 2 | Lake McDonald | +0.10 [-0.22, +0.41] | +0.04, +0.16 | +0.00 [-0.38, +0.38] | +0.04, -0.04 | +0.05 [-0.23, +0.32] |
| payoffs | 3 | Logan Pass | +0.13 [-0.11, +0.37] | +0.14, +0.12 | +0.38 [+0.16, +0.61]* | +0.42*, +0.34* | +0.26 [+0.08, +0.43]* |
| payoffs | 3 | Rising Wolf | +0.40 [-0.24, +1.04] | +0.48, +0.32 | -0.54 [-1.24, +0.15] | -0.62, -0.46 | -0.07 [-0.56, +0.41] |
| payoffs | 3 | Lake McDonald | -0.11 [-0.39, +0.16] | +0.04, -0.26 | +0.03 [-0.36, +0.41] | +0.04, +0.02 | -0.04 [-0.31, +0.21] |
| hazards | 2 | Rising Wolf | +0.12 [-0.46, +0.73] | +0.16, +0.08 | +0.10 [-0.51, +0.72] | +0.40, -0.20 | +0.11 [-0.32, +0.56] |
| hazards | 3 | Rising Wolf | +0.01 [-0.59, +0.61] | +0.16, -0.14 | +0.21 [-0.36, +0.78] | +0.84*, -0.42 | +0.11 [-0.32, +0.54] |
| feelings | 2 | Logan Pass | -0.03 [-0.09, +0.02] | -0.02, -0.04 | +0.01 [-0.04, +0.06] | +0.02, +0.00 | -0.01 [-0.04, +0.03] |
| feelings | 2 | Rising Wolf | -0.08 [-0.24, +0.08] | -0.14, -0.02 | -0.10 [-0.33, +0.12] | -0.18, -0.02 | -0.09 [-0.23, +0.04] |
| feelings | 2 | Lake McDonald | -0.01 [-0.14, +0.13] | +0.00, -0.02 | +0.02 [-0.14, +0.17] | +0.12, -0.08 | +0.01 [-0.10, +0.11] |
| feelings | 3 | Logan Pass | +0.01 [-0.02, +0.04] | +0.00, +0.02 | -0.01 [-0.08, +0.06] | +0.00, -0.02 | +0.00 [-0.04, +0.04] |
| feelings | 3 | Rising Wolf | +0.02 [-0.18, +0.24] | +0.08, -0.04 | -0.18 [-0.39, -0.01]* | -0.10, -0.26 | -0.08 [-0.24, +0.07] |
| feelings | 3 | Lake McDonald | -0.13 [-0.27, +0.00] | -0.10, -0.16 | +0.02 [-0.11, +0.15] | -0.02, +0.06 | -0.06 [-0.14, +0.04] |
| recover | 2 | Rising Wolf | -0.10 [-0.31, +0.09] | +0.16, -0.36* | -0.08 [-0.38, +0.20] | +0.06, -0.22 | -0.09 [-0.29, +0.09] |
| recover | 3 | Rising Wolf | -0.06 [-0.23, +0.11] | -0.20, +0.08 | +0.02 [-0.15, +0.21] | +0.00, +0.04 | -0.02 [-0.14, +0.12] |

### Overtakes per km, mind minus arm

| source | rules | course | unpaced | blocks | 30 | blocks | pacings averaged |
|---|---|---|---|---|---|---|---|
| map | 2 | Logan Pass | -0.66 [-1.48, +0.17] | -0.57, -0.75 | -0.64 [-1.36, +0.13] | -0.07, -1.20* | -0.65 [-1.27, -0.00]* |
| map | 2 | Rising Wolf | -0.19 [-2.09, +1.77] | -0.74, +0.36 | -1.07 [-2.75, +0.59] | -0.49, -1.64 | -0.63 [-1.99, +0.74] |
| map | 2 | Lake McDonald | +0.91 [+0.30, +1.51]* | +0.85, +0.96* | +0.48 [-0.17, +1.09] | +0.65, +0.31 | +0.69 [+0.23, +1.14]* |
| map | 3 | Logan Pass | -0.04 [-0.84, +0.78] | +0.73, -0.81 | -0.24 [-1.08, +0.58] | +0.71, -1.20* | -0.14 [-0.86, +0.59] |
| map | 3 | Rising Wolf | -1.86 [-3.24, -0.51]* | -1.22, -2.50* | -1.86 [-3.30, -0.42]* | -1.57, -2.16* | -1.86 [-3.02, -0.73]* |
| map | 3 | Lake McDonald | +0.55 [+0.08, +1.03]* | +0.58, +0.52 | +0.47 [-0.02, +0.95] | +0.14, +0.79* | +0.51 [+0.14, +0.87]* |
| what-if | 2 | Rising Wolf | +1.05 [-0.81, +2.95] | +0.88, +1.22 | +0.61 [-1.01, +2.24] | -0.32, +1.54 | +0.83 [-0.51, +2.19] |
| what-if | 3 | Rising Wolf | -0.04 [-1.58, +1.48] | +0.08, -0.17 | -0.13 [-1.84, +1.55] | +0.58, -0.84 | -0.09 [-1.39, +1.22] |
| payoffs | 2 | Logan Pass | -0.24 [-0.89, +0.40] | -0.08, -0.40 | -0.55 [-1.26, +0.17] | +0.02, -1.11* | -0.39 [-0.90, +0.11] |
| payoffs | 2 | Rising Wolf | +0.34 [-1.43, +2.09] | -0.56, +1.23 | +0.75 [-0.56, +2.08] | +0.19, +1.31 | +0.54 [-0.55, +1.65] |
| payoffs | 2 | Lake McDonald | -0.28 [-0.86, +0.31] | -0.09, -0.47 | -0.26 [-0.93, +0.39] | -0.38, -0.15 | -0.27 [-0.75, +0.20] |
| payoffs | 3 | Logan Pass | +0.26 [-0.33, +0.84] | +0.38, +0.14 | +0.01 [-0.67, +0.65] | +0.74, -0.73 | +0.13 [-0.35, +0.62] |
| payoffs | 3 | Rising Wolf | -0.96 [-2.27, +0.42] | -0.80, -1.12 | -0.18 [-1.24, +0.88] | -1.17, +0.81 | -0.57 [-1.43, +0.28] |
| payoffs | 3 | Lake McDonald | -0.57 [-1.13, -0.03]* | -0.35, -0.80* | +0.07 [-0.35, +0.51] | +0.35, -0.21 | -0.25 [-0.65, +0.14] |
| hazards | 2 | Rising Wolf | -0.22 [-1.29, +0.96] | -1.43*, +1.00 | +0.66 [-0.66, +1.94] | -0.19, +1.50 | +0.22 [-0.63, +1.07] |
| hazards | 3 | Rising Wolf | -0.93 [-1.88, +0.07] | -0.59, -1.27 | -0.33 [-1.42, +0.71] | -1.20, +0.54 | -0.63 [-1.39, +0.11] |
| feelings | 2 | Logan Pass | -0.01 [-0.10, +0.08] | -0.01, -0.02 | +0.07 [-0.06, +0.23] | +0.14, -0.01 | +0.03 [-0.05, +0.12] |
| feelings | 2 | Rising Wolf | +0.07 [-0.32, +0.52] | -0.30, +0.44 | +0.04 [-0.37, +0.49] | +0.03, +0.04 | +0.06 [-0.17, +0.32] |
| feelings | 2 | Lake McDonald | +0.30 [+0.07, +0.56]* | +0.43*, +0.17 | -0.01 [-0.16, +0.15] | -0.08, +0.07 | +0.15 [+0.01, +0.30]* |
| feelings | 3 | Logan Pass | -0.01 [-0.05, +0.04] | +0.00, -0.01 | -0.01 [-0.12, +0.12] | +0.07, -0.08 | -0.01 [-0.06, +0.06] |
| feelings | 3 | Rising Wolf | +0.19 [-0.01, +0.45] | +0.18, +0.20 | -0.01 [-0.33, +0.24] | +0.13, -0.14 | +0.09 [-0.10, +0.27] |
| feelings | 3 | Lake McDonald | +0.08 [-0.07, +0.23] | +0.02, +0.14 | -0.10 [-0.27, +0.07] | -0.01, -0.18 | -0.01 [-0.12, +0.10] |
| recover | 2 | Rising Wolf | +0.08 [-0.30, +0.52] | -0.01, +0.17 | -0.24 [-0.74, +0.33] | -0.19, -0.30 | -0.08 [-0.44, +0.35] |
| recover | 3 | Rising Wolf | +0.29 [-0.27, +0.92] | -0.11, +0.70 | -0.41 [-0.93, +0.03] | -0.02, -0.80* | -0.06 [-0.44, +0.33] |

Sources missing from a course have exactly zero effect there. The other eight measures are in the appendix.

### How many intervals are clear of zero

Clear, then (clear in both blocks with the same sign), then how many cells can differ at all. The first total covers the ten measures the brief names. The second adds eight more. The measures overlap heavily, and nothing is corrected for the number of tests.

| measure | map | what-if | payoffs | hazards | feelings | recover |
|---|---|---|---|---|---|---|
| falls | 5 (4) of 12 | 0 (0) of 4 | 1 (1) of 12 | 0 (0) of 4 | 1 (0) of 12 | 0 (0) of 4 |
| overtakes/km | 4 (0) of 12 | 0 (0) of 4 | 1 (0) of 12 | 0 (0) of 4 | 1 (0) of 12 | 0 (0) of 4 |
| shortcuts | 0 (0) of 6 | 4 (4) of 4 | 0 (0) of 8 | 0 (0) of 4 | 0 (0) of 0 | 0 (0) of 2 |
| tree falls | 4 (4) of 4 | 0 (0) of 4 | 0 (0) of 4 | 0 (0) of 4 | 0 (0) of 4 | 0 (0) of 4 |
| knockdown falls | 1 (0) of 12 | 0 (0) of 4 | 1 (1) of 12 | 1 (0) of 4 | 0 (0) of 12 | 0 (0) of 4 |
| other falls | 0 (0) of 12 | 0 (0) of 4 | 2 (0) of 12 | 0 (0) of 4 | 0 (0) of 6 | 0 (0) of 4 |
| shoves | 0 (0) of 12 | 1 (0) of 4 | 1 (1) of 12 | 0 (0) of 4 | 0 (0) of 12 | 2 (0) of 4 |
| tow s | 3 (1) of 12 | 4 (2) of 4 | 1 (0) of 12 | 0 (0) of 4 | 0 (0) of 12 | 1 (0) of 4 |
| time spread s | 4 (4) of 12 | 0 (0) of 4 | 1 (0) of 12 | 0 (0) of 4 | 2 (0) of 12 | 1 (0) of 4 |
| first to last s | 5 (4) of 12 | 0 (0) of 4 | 0 (0) of 12 | 0 (0) of 4 | 0 (0) of 12 | 0 (0) of 4 |
| total so far | 26 (17) of 106, chance 5, by t 25 | 9 (6) of 40, chance 2, by t 9 | 8 (3) of 108, chance 5, by t 7 | 1 (0) of 40, chance 2, by t 1 | 4 (0) of 94, chance 5, by t 2 | 4 (0) of 38, chance 2, by t 3 |
| recovery overtakes | 4 (2) of 12 | 0 (0) of 4 | 2 (0) of 12 | 0 (0) of 4 | 0 (0) of 12 | 0 (0) of 4 |
| score spread | 8 (5) of 12 | 0 (0) of 4 | 1 (0) of 12 | 0 (0) of 4 | 1 (0) of 12 | 0 (0) of 4 |
| lead changes | 0 (0) of 12 | 0 (0) of 4 | 0 (0) of 12 | 0 (0) of 4 | 1 (0) of 12 | 0 (0) of 4 |
| first to second s | 2 (0) of 12 | 0 (0) of 4 | 1 (0) of 12 | 0 (0) of 4 | 2 (1) of 12 | 0 (0) of 4 |
| passes on snow | 5 (0) of 12 | 0 (0) of 4 | 1 (0) of 12 | 0 (0) of 4 | 1 (0) of 12 | 0 (0) of 4 |
| close passes | 4 (0) of 12 | 2 (0) of 4 | 2 (0) of 12 | 0 (0) of 4 | 0 (0) of 12 | 0 (0) of 4 |
| range passes | 5 (0) of 12 | 0 (0) of 4 | 0 (0) of 12 | 1 (0) of 4 | 3 (0) of 11 | 0 (0) of 4 |
| within 30 m | 5 (1) of 12 | 0 (0) of 4 | 0 (0) of 12 | 0 (0) of 4 | 1 (1) of 12 | 0 (0) of 4 |
| total so far | 59 (25) of 202, chance 10, by t 58 | 11 (6) of 72, chance 4, by t 11 | 15 (3) of 204, chance 10, by t 13 | 2 (0) of 72, chance 4, by t 2 | 13 (2) of 189, chance 9, by t 7 | 4 (0) of 70, chance 4, by t 3 |

- **`map`** is far above chance. **`what-if`** is above chance because of shortcuts and tow.
- **`payoffs`** is a little above chance (15 against 10). Two of its three both-block results are one event: the +0.38 falls on Logan Pass, rules 3, at 30 are all knockdowns.
- **`hazards`** and **`recover`** are at or below chance.
- **`feelings`** has 13 clear by bootstrap against about 9 by chance, but only 7 by a paired t test. Few heats change, so the bootstrap is too narrow there. That is chance level.

**Clear in both blocks and at both pacings** (the test for a finding):

| source | effect | rules 2: unpaced, 30 | rules 3: unpaced, 30 |
|---|---|---|---|
| map | falls, Rising Wolf | -2.37, -2.20 | -2.86, -2.92 |
| map | tree falls, Rising Wolf | -2.40, -2.23 | -2.87, -2.78 |
| map | first to last, Logan Pass, s | -2.09, -1.76 | -1.17, -1.42 |
| map | time spread, Logan Pass, s | -0.68, -0.60 | -0.43, -0.51 |
| map | score spread, Logan Pass, points | +421, +433 | +717, +619 |
| what-if | shortcuts, Rising Wolf | -1.04, -1.03 | the same lists |
| what-if | tow, Rising Wolf, s | not in both blocks | +6.80, +4.82 |

Nothing from payoffs, hazards, feelings or recover is on that list. Shortcut lists are the same under both rule sets, so that is one result, not two.

**The trial's falls disagree between blocks.** Averaged over the four Rising Wolf cells they are +1.20 (clear) on seeds 1-50 and -0.49 on seeds 51-100; together +0.35 [-0.08, +0.79]. An increase of up to about 0.8 cannot be ruled out.

## 3. The cells at risk

"Left over" is the gap minus the sum of the six effects. It is what the sources do only in combination, plus noise.

| rules | pacing | course | measure | control | gap | map | what-if | payoffs | hazards | feelings | recover | sum | left over |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | unpaced | Logan Pass | overtakes/km | 24.84 | -1.31 [-2.08, -0.55]* | -0.66 [-1.48, +0.17] | 0 | -0.24 [-0.89, +0.40] | 0 | -0.01 [-0.10, +0.08] | 0 | -0.92 [-2.10, +0.30] | -0.40 [-1.39, +0.55] |
| 2 | 30 | Logan Pass | overtakes/km | 24.84 | -1.36 [-2.25, -0.47]* | -0.64 [-1.36, +0.13] | 0 | -0.55 [-1.26, +0.17] | 0 | +0.07 [-0.06, +0.23] | 0 | -1.11 [-2.36, +0.18] | -0.25 [-1.17, +0.61] |
| 2 | unpaced+30 | Logan Pass | overtakes/km | 24.84 | -1.34 [-2.08, -0.59]* | -0.65 [-1.27, -0.00]* | 0 | -0.39 [-0.90, +0.11] | 0 | +0.03 [-0.05, +0.12] | 0 | -1.01 [-1.96, -0.05]* | -0.33 [-1.12, +0.45] |
| 2 | unpaced | Rising Wolf | overtakes/km | 37.15 | -1.64 [-3.68, +0.49] | -0.19 [-2.09, +1.77] | +1.05 [-0.81, +2.95] | +0.34 [-1.43, +2.09] | -0.22 [-1.29, +0.96] | +0.07 [-0.32, +0.52] | +0.08 [-0.30, +0.52] | +1.13 [-4.03, +6.61] | -2.77 [-7.47, +1.63] |
| 2 | 30 | Rising Wolf | overtakes/km | 37.15 | -1.82 [-3.83, +0.14] | -1.07 [-2.75, +0.59] | +0.61 [-1.01, +2.24] | +0.75 [-0.56, +2.08] | +0.66 [-0.66, +1.94] | +0.04 [-0.37, +0.49] | -0.24 [-0.74, +0.33] | +0.74 [-3.63, +5.30] | -2.57 [-6.56, +1.41] |
| 2 | unpaced+30 | Rising Wolf | overtakes/km | 37.15 | -1.73 [-3.58, +0.08] | -0.63 [-1.99, +0.74] | +0.83 [-0.51, +2.19] | +0.54 [-0.55, +1.65] | +0.22 [-0.63, +1.07] | +0.06 [-0.17, +0.32] | -0.08 [-0.44, +0.35] | +0.94 [-2.43, +4.46] | -2.67 [-5.99, +0.58] |
| 3 | unpaced | Rising Wolf | overtakes/km | 38.26 | -2.16 [-3.88, -0.46]* | -1.86 [-3.24, -0.51]* | -0.04 [-1.58, +1.48] | -0.96 [-2.27, +0.42] | -0.93 [-1.88, +0.07] | +0.19 [-0.01, +0.45] | +0.29 [-0.27, +0.92] | -3.31 [-7.17, +0.62] | +1.16 [-2.18, +4.37] |
| 3 | 30 | Rising Wolf | overtakes/km | 38.26 | -1.80 [-3.70, +0.07] | -1.86 [-3.30, -0.42]* | -0.13 [-1.84, +1.55] | -0.18 [-1.24, +0.88] | -0.33 [-1.42, +0.71] | -0.01 [-0.33, +0.24] | -0.41 [-0.93, +0.03] | -2.92 [-6.64, +0.76] | +1.12 [-1.67, +3.93] |
| 3 | unpaced+30 | Rising Wolf | overtakes/km | 38.26 | -1.98 [-3.60, -0.36]* | -1.86 [-3.02, -0.73]* | -0.09 [-1.39, +1.22] | -0.57 [-1.43, +0.28] | -0.63 [-1.39, +0.11] | +0.09 [-0.10, +0.27] | -0.06 [-0.44, +0.33] | -3.11 [-5.78, -0.44]* | +1.14 [-1.15, +3.44] |
| 2 | unpaced | Lake McDonald | falls | 4.58 | +0.21 [-0.11, +0.53] | +0.39 [+0.09, +0.70]* | 0 | +0.10 [-0.22, +0.41] | 0 | -0.01 [-0.14, +0.13] | 0 | +0.48 [-0.08, +1.06] | -0.27 [-0.69, +0.14] |
| 2 | 30 | Lake McDonald | falls | 4.58 | +0.30 [-0.12, +0.73] | +0.09 [-0.20, +0.38] | 0 | +0.00 [-0.38, +0.38] | 0 | +0.02 [-0.14, +0.17] | 0 | +0.11 [-0.51, +0.73] | +0.19 [-0.22, +0.62] |
| 2 | unpaced+30 | Lake McDonald | falls | 4.58 | +0.26 [-0.07, +0.57] | +0.24 [+0.04, +0.45]* | 0 | +0.05 [-0.23, +0.32] | 0 | +0.01 [-0.10, +0.11] | 0 | +0.29 [-0.14, +0.73] | -0.04 [-0.34, +0.26] |
| 2 | unpaced | Rising Wolf | falls | 13.00 | -2.68 [-3.45, -1.90]* | -2.37 [-3.09, -1.64]* | +0.04 [-0.74, +0.83] | -0.30 [-1.05, +0.48] | +0.12 [-0.46, +0.73] | -0.08 [-0.24, +0.08] | -0.10 [-0.31, +0.09] | -2.69 [-5.00, -0.28]* | +0.01 [-1.94, +1.93] |
| 2 | 30 | Rising Wolf | falls | 13.00 | -2.23 [-2.97, -1.49]* | -2.20 [-2.91, -1.48]* | +0.68 [-0.06, +1.44] | -0.30 [-0.99, +0.40] | +0.10 [-0.51, +0.72] | -0.10 [-0.33, +0.12] | -0.08 [-0.38, +0.20] | -1.90 [-4.11, +0.37] | -0.33 [-2.25, +1.54] |
| 2 | unpaced+30 | Rising Wolf | falls | 13.00 | -2.46 [-3.13, -1.78]* | -2.29 [-2.79, -1.78]* | +0.36 [-0.20, +0.94] | -0.30 [-0.81, +0.21] | +0.11 [-0.32, +0.56] | -0.09 [-0.23, +0.04] | -0.09 [-0.29, +0.09] | -2.29 [-3.96, -0.65]* | -0.16 [-1.58, +1.25] |
| 3 | unpaced | Rising Wolf | falls | 12.01 | -2.37 [-3.09, -1.66]* | -2.86 [-3.60, -2.11]* | +0.37 [-0.34, +1.11] | +0.40 [-0.24, +1.04] | +0.01 [-0.59, +0.61] | +0.02 [-0.18, +0.24] | -0.06 [-0.23, +0.11] | -2.12 [-4.36, +0.14] | -0.25 [-2.21, +1.68] |
| 3 | 30 | Rising Wolf | falls | 12.01 | -2.52 [-3.25, -1.80]* | -2.92 [-3.56, -2.29]* | +0.32 [-0.35, +0.98] | -0.54 [-1.24, +0.15] | +0.21 [-0.36, +0.78] | -0.18 [-0.39, -0.01]* | +0.02 [-0.15, +0.21] | -3.09 [-5.10, -1.12]* | +0.57 [-1.07, +2.23] |
| 3 | unpaced+30 | Rising Wolf | falls | 12.01 | -2.44 [-3.06, -1.83]* | -2.89 [-3.39, -2.38]* | +0.34 [-0.14, +0.83] | -0.07 [-0.56, +0.41] | +0.11 [-0.32, +0.54] | -0.08 [-0.24, +0.07] | -0.02 [-0.14, +0.12] | -2.60 [-4.15, -1.06]* | +0.16 [-1.22, +1.55] |

The last rows (falls on Rising Wolf) are there for contrast: there the six do add up to the gap.

Point shares of the gap, pacings averaged. These are rough: only the entries marked `*` come from an effect clear of zero.

| cell | gap | map | what-if | payoffs | hazards | feelings | recover | left over |
|---|---|---|---|---|---|---|---|---|
| Overtakes, Logan Pass, rules 2 | -1.34 | 48%* | 0 | 29% | 0 | -2% | 0 | 25% |
| Overtakes, Rising Wolf, rules 2 | -1.73 | 36% | -48% | -31% | -13% | -3% | 5% | 154% |
| Overtakes, Rising Wolf, rules 3 | -1.98 | 94%* | 4% | 29% | 32% | -5% | 3% | -57% |
| Falls, Lake McDonald, rules 2 | +0.26 | 94%* | 0 | 20% | 0 | 2% | 0 | -16% |

- **Logan Pass, rules 2.** The gap is -0.36 on seeds 1-50 and -2.31 on seeds 51-100. Route lanes follow it (-0.32, -0.97), and so do payoffs (-0.03, -0.76). With routes off, overtakes are still 0.66 and 0.73 per km below the control. Only payoffs and feelings can act there then. Feelings change few heats, so payoffs are the likelier cause, but this run cannot separate them.
- **Rising Wolf, rules 2.** The gap is -4.27 (clear) on seeds 1-50 and +0.81 on seeds 51-100. Switching off any one source does not close it. Switching off the trial, payoffs, hazard lanes or (barely) feelings widens it as a point estimate. The left-over (-2.67) has an interval from -5.99 to +0.58, so the sources may interact or this may be noise. Do not name a culprit.
- **Rising Wolf, rules 3.** The route share is clear at both pacings and has the same sign in both blocks. It is clear alone only on seeds 51-100. Part of it is fewer passes around riders who have just fallen or missed a shot (-1.89 and -2.85 per heat, or -1.05 and -1.58 of the -1.86 per km). So part goes with saving falls, as `an-arms-skeptic.md` says.
- **Lake McDonald, rules 2.** The gap in falls is not clear of zero itself (+0.26 [-0.07, +0.57]). All of it is knockdowns (+0.31, clear). The one clear route result is unpaced; at 30, the cell that misses the mark, no source explains the gap (+0.09, +0.00, +0.02, left over +0.19).

**Do the six add up?** On falls on Rising Wolf the point estimates do: left over is -0.16 and +0.16, with intervals of about 1.4 either way. On overtakes the left-over intervals are 1.5 to 6.6 per km wide, so the question cannot be settled at 100 seeds.

## 4. Each arm against the control

"Miss" is past the mark as a point estimate. "Near" is within 0.01 of it on the passing side. On Logan Pass and Lake McDonald the `what-if`, `hazards` and `recover` arms are the full mind's race, so read the `mind` rows for them.

| column | rules | pacing | course | falls ratio | overtakes ratio | point estimate |
|---|---|---|---|---|---|---|
| mind | 2 | unpaced | Logan Pass | 0.965 [0.897, 1.038] | 0.947 [0.917, 0.978] | **overtakes miss** |
| mind | 2 | unpaced | Rising Wolf | 0.794 [0.742, 0.850] | 0.956 [0.903, 1.013] | overtakes near |
| mind | 2 | unpaced | Lake McDonald | 1.046 [0.976, 1.121] | 1.025 [0.990, 1.061] | falls near |
| mind | 2 | 30 | Logan Pass | 0.986 [0.917, 1.062] | 0.945 [0.911, 0.981] | **overtakes miss** |
| mind | 2 | 30 | Rising Wolf | 0.828 [0.779, 0.881] | 0.951 [0.899, 1.004] | overtakes near |
| mind | 2 | 30 | Lake McDonald | 1.066 [0.974, 1.169] | 1.019 [0.987, 1.053] | **falls miss** |
| mind | 3 | unpaced | Logan Pass | 0.998 [0.933, 1.065] | 0.998 [0.967, 1.030] |  |
| mind | 3 | unpaced | Rising Wolf | 0.803 [0.749, 0.859] | 0.944 [0.901, 0.988] | **overtakes miss** |
| mind | 3 | unpaced | Lake McDonald | 0.980 [0.913, 1.049] | 0.995 [0.972, 1.020] |  |
| mind | 3 | 30 | Logan Pass | 1.036 [0.977, 1.099] | 0.989 [0.954, 1.025] |  |
| mind | 3 | 30 | Rising Wolf | 0.790 [0.738, 0.845] | 0.953 [0.905, 1.002] | overtakes near |
| mind | 3 | 30 | Lake McDonald | 1.009 [0.933, 1.093] | 0.996 [0.976, 1.017] |  |
| map | 2 | unpaced | Logan Pass | 1.021 [0.967, 1.080] | 0.974 [0.943, 1.004] |  |
| map | 2 | unpaced | Rising Wolf | 0.976 [0.926, 1.028] | 0.961 [0.904, 1.023] |  |
| map | 2 | unpaced | Lake McDonald | 0.961 [0.893, 1.026] | 0.982 [0.955, 1.009] |  |
| map | 2 | 30 | Logan Pass | 1.016 [0.968, 1.068] | 0.971 [0.943, 0.998] |  |
| map | 2 | 30 | Rising Wolf | 0.998 [0.940, 1.059] | 0.980 [0.921, 1.042] |  |
| map | 2 | 30 | Lake McDonald | 1.046 [0.966, 1.138] | 0.997 [0.968, 1.027] | falls near |
| map | 3 | unpaced | Logan Pass | 1.036 [0.988, 1.087] | 0.999 [0.976, 1.024] |  |
| map | 3 | unpaced | Rising Wolf | 1.041 [0.979, 1.105] | 0.992 [0.949, 1.037] | falls near |
| map | 3 | unpaced | Lake McDonald | 0.945 [0.885, 1.004] | 0.970 [0.953, 0.987] |  |
| map | 3 | 30 | Logan Pass | 1.026 [0.981, 1.074] | 0.998 [0.972, 1.024] |  |
| map | 3 | 30 | Rising Wolf | 1.033 [0.971, 1.098] | 1.002 [0.961, 1.043] |  |
| map | 3 | 30 | Lake McDonald | 0.983 [0.913, 1.061] | 0.975 [0.955, 0.995] |  |
| what-if | 2 | unpaced | Rising Wolf | 0.791 [0.743, 0.841] | 0.928 [0.874, 0.983] | **overtakes miss** |
| what-if | 2 | 30 | Rising Wolf | 0.776 [0.730, 0.825] | 0.934 [0.882, 0.989] | **overtakes miss** |
| what-if | 3 | unpaced | Rising Wolf | 0.772 [0.719, 0.827] | 0.945 [0.903, 0.989] | **overtakes miss** |
| what-if | 3 | 30 | Rising Wolf | 0.764 [0.717, 0.811] | 0.956 [0.916, 0.998] | overtakes near |
| payoffs | 2 | unpaced | Logan Pass | 0.979 [0.908, 1.057] | 0.957 [0.926, 0.988] | overtakes near |
| payoffs | 2 | unpaced | Rising Wolf | 0.817 [0.759, 0.878] | 0.947 [0.892, 1.002] | **overtakes miss** |
| payoffs | 2 | unpaced | Lake McDonald | 1.024 [0.969, 1.081] | 1.038 [1.007, 1.068] |  |
| payoffs | 2 | 30 | Logan Pass | 1.023 [0.957, 1.095] | 0.967 [0.936, 0.999] |  |
| payoffs | 2 | 30 | Rising Wolf | 0.852 [0.797, 0.909] | 0.931 [0.878, 0.985] | **overtakes miss** |
| payoffs | 2 | 30 | Lake McDonald | 1.066 [1.006, 1.133] | 1.032 [0.998, 1.066] | **falls miss** |
| payoffs | 3 | unpaced | Logan Pass | 0.967 [0.906, 1.031] | 0.988 [0.961, 1.017] |  |
| payoffs | 3 | unpaced | Rising Wolf | 0.769 [0.714, 0.826] | 0.969 [0.925, 1.015] |  |
| payoffs | 3 | unpaced | Lake McDonald | 1.004 [0.948, 1.064] | 1.021 [0.998, 1.046] |  |
| payoffs | 3 | 30 | Logan Pass | 0.945 [0.891, 1.002] | 0.989 [0.959, 1.019] |  |
| payoffs | 3 | 30 | Rising Wolf | 0.835 [0.778, 0.895] | 0.958 [0.910, 1.007] | overtakes near |
| payoffs | 3 | 30 | Lake McDonald | 1.002 [0.947, 1.062] | 0.993 [0.974, 1.013] |  |
| hazards | 2 | unpaced | Rising Wolf | 0.785 [0.738, 0.834] | 0.962 [0.912, 1.016] |  |
| hazards | 2 | 30 | Rising Wolf | 0.821 [0.770, 0.874] | 0.933 [0.881, 0.987] | **overtakes miss** |
| hazards | 3 | unpaced | Rising Wolf | 0.802 [0.748, 0.859] | 0.968 [0.925, 1.013] |  |
| hazards | 3 | 30 | Rising Wolf | 0.773 [0.719, 0.829] | 0.962 [0.913, 1.012] |  |
| feelings | 2 | unpaced | Logan Pass | 0.972 [0.904, 1.045] | 0.948 [0.918, 0.979] | **overtakes miss** |
| feelings | 2 | unpaced | Rising Wolf | 0.800 [0.748, 0.854] | 0.954 [0.902, 1.010] | overtakes near |
| feelings | 2 | unpaced | Lake McDonald | 1.048 [0.979, 1.120] | 1.011 [0.977, 1.045] | falls near |
| feelings | 2 | 30 | Logan Pass | 0.984 [0.913, 1.062] | 0.942 [0.909, 0.978] | **overtakes miss** |
| feelings | 2 | 30 | Rising Wolf | 0.836 [0.786, 0.889] | 0.950 [0.899, 1.003] | **overtakes miss** |
| feelings | 2 | 30 | Lake McDonald | 1.061 [0.971, 1.162] | 1.020 [0.988, 1.052] | **falls miss** |
| feelings | 3 | unpaced | Logan Pass | 0.995 [0.932, 1.061] | 0.998 [0.967, 1.031] |  |
| feelings | 3 | unpaced | Rising Wolf | 0.801 [0.748, 0.856] | 0.939 [0.897, 0.983] | **overtakes miss** |
| feelings | 3 | unpaced | Lake McDonald | 1.009 [0.947, 1.074] | 0.992 [0.969, 1.016] |  |
| feelings | 3 | 30 | Logan Pass | 1.038 [0.976, 1.104] | 0.989 [0.955, 1.025] |  |
| feelings | 3 | 30 | Rising Wolf | 0.805 [0.751, 0.862] | 0.953 [0.905, 1.002] | overtakes near |
| feelings | 3 | 30 | Lake McDonald | 1.004 [0.929, 1.089] | 1.001 [0.980, 1.022] |  |
| recover | 2 | unpaced | Rising Wolf | 0.802 [0.749, 0.858] | 0.954 [0.900, 1.012] | overtakes near |
| recover | 2 | 30 | Rising Wolf | 0.835 [0.783, 0.889] | 0.958 [0.906, 1.011] | overtakes near |
| recover | 3 | unpaced | Rising Wolf | 0.808 [0.754, 0.864] | 0.936 [0.891, 0.983] | **overtakes miss** |
| recover | 3 | 30 | Rising Wolf | 0.789 [0.735, 0.843] | 0.964 [0.916, 1.012] |  |

- **`map` off:** no miss in 12 cells. Falls on Rising Wolf return to 0.976 to 1.041 of the control. The skeptic's caution on the earlier run still applies: with this many checks and wide intervals, 12 of 12 is fragile.
- **Trial off:** misses overtakes on Rising Wolf in three of four cells.
- **Payoffs off:** clears Logan Pass overtakes (0.957, 0.967), but misses Rising Wolf overtakes under rules 2 at both pacings, and Lake McDonald falls at 30 stay at 1.066.
- **Hazards off:** Rising Wolf, rules 3 rises to 0.968 and 0.962. Rules 2 at 30 falls to 0.933.
- **Feelings off, recover off:** each stays within 0.015 of the full mind's ratio in nearly every cell. Changes in the "miss" label there are cells crossing the line by a few thousandths. They are not findings.

## 5. What a quieter mind would cost

**Feelings** (pacings and rule sets averaged):

| course | falls | overtakes/km | shoves | tow, s | heats changed of 100 |
|---|---|---|---|---|---|
| Logan Pass | -0.01 [-0.03, +0.02] | +0.01 [-0.04, +0.06] | +0.03 [-0.05, +0.11] | -0.10 [-0.23, +0.03] | 11 to 23 |
| Rising Wolf | -0.09 [-0.21, +0.02] | +0.07 [-0.06, +0.22] | +0.07 [-0.07, +0.20] | -0.02 [-0.25, +0.18] | 10 to 19 |
| Lake McDonald | -0.03 [-0.09, +0.04] | +0.07 [-0.02, +0.16] | -0.03 [-0.35, +0.28] | +0.25 [-0.59, +1.06] | 53 to 63 |

- No cost found. The one clear overtakes result (+0.30, Lake McDonald, rules 2, unpaced) is a gain, clear in one block, and -0.01 at 30.
- Feelings do not even change the number of shoves measurably.

**The recover intent** (Rising Wolf only; it never arises on the other two):

- Falls -0.06 [-0.15, +0.03]. Overtakes -0.07 per km [-0.38, +0.25]. It changes 72 to 84 of 100 heats somewhere, but the number of falls in only 52 of 400.
- Tow -0.53 s per heat [-0.98, -0.16] and shoves -0.16 [-0.33, -0.01], averaged over all four cells. Both are tiny and neither repeats cell by cell. Treat them as leads at most.
- Overtakes at 30 are -0.24 and -0.41, unpaced +0.08 and +0.29. None is clear.

**Would a mind with only these two sit away from the control?** Adding both effects to the control **[estimate, assumes the effects add]**:

| rules | course | falls: unpaced | falls: 30 | overtakes: unpaced | overtakes: 30 |
|---|---|---|---|---|---|
| 2 | Logan Pass | 0.993 [0.979, 1.004] | 1.002 [0.990, 1.014] | 0.999 [0.996, 1.003] | 1.003 [0.998, 1.010] |
| 2 | Rising Wolf | 0.986 [0.966, 1.005] | 0.986 [0.955, 1.015] | 1.004 [0.990, 1.020] | 0.994 [0.977, 1.014] |
| 2 | Lake McDonald | 0.998 [0.968, 1.028] | 1.004 [0.970, 1.038] | 1.014 [1.003, 1.026] | 1.000 [0.993, 1.007] |
| 3 | Logan Pass | 1.002 [0.995, 1.010] | 0.998 [0.980, 1.014] | 1.000 [0.998, 1.002] | 1.000 [0.995, 1.004] |
| 3 | Rising Wolf | 0.997 [0.973, 1.021] | 0.987 [0.964, 1.008] | 1.013 [0.997, 1.030] | 0.989 [0.974, 1.003] |
| 3 | Lake McDonald | 0.972 [0.941, 1.000] | 1.004 [0.976, 1.034] | 1.004 [0.997, 1.011] | 0.996 [0.988, 1.003] |

- **No sign that it would.** Every interval is inside both marks.
- **What this does not show.** In the full mind the route lane decides most turns. In a quiet mind the rule steers, riders stand elsewhere, and feelings or recovery may matter more. Only a race of that mind can tell. A `feelings + recover only` column would settle it cheaply.
- **What the quiet design gives up.** The 2.2 to 2.9 falls per heat that route lanes save on Rising Wolf, and the tighter field on Logan Pass. Something learned has to bring its own effect.
- **What it gains.** The largest contributor to the overtakes shortfall goes. Dropping hazard lanes costs nothing visible: falls +0.11 [-0.21, +0.43], overtakes -0.20 [-0.88, +0.45] on Rising Wolf. Dropping the refusal gives back about one shortcut per heat there. Dropping payoffs has no visible cost.
- **By the project's own test, feelings and the recover intent are not done.** With either off, a comparison table shows no repeatable difference in falls, overtakes, shortcuts or gaps.

## Not verified

- A mind with only feelings and the recover intent. No column raced it. Section 5 is an estimate.
- Whether sources interact. No arm switches off two sources, only one or all six.
- Whether payoffs or feelings cause the overtakes still missing on Logan Pass with routes off.
- Anything on held-out seeds, at 60 through a real page, on other courses, or with learning between heats on.
- Finish time and position per rider: the rows do not hold them. Time spread and first-to-last gap are used instead.
- `hazards` stops hazard lanes only. A believed hazard still shapes the planned route **[read]** `attrib-check-1.md`. "The rider ignores hazards" was not measured.
- `map` off lets more hazard lanes through on Rising Wolf **[read]** `attrib-check-1.md`, so it is the least clean arm there.
- Why some finished turns are not counted as on time.
- Intervals are not corrected for the number of tests. The bootstrap is too narrow where few heats change (feelings on Logan Pass and Rising Wolf).

## Commands

```
cd <scratch>/p1b/an-attrib-work
python3 -I check.py    # section 1; saves A.pkl            -> check.out
python3 -I q.py        # sections 2 to 5, 18 measures      -> q.out
python3 -I extra.py    # section 5, pooled figures         -> extra.out
python3 -I extra2.py   # shares of the gap, routes-off     -> extra2.out
python3 -I report.py   # writes this file from report.tpl
```

`lib.py` holds the measures and the bootstrap (seed 622).

## Appendix: the other measures, mind minus arm

### shortcuts

| source | rules | course | unpaced | blocks | 30 | blocks | pacings averaged |
|---|---|---|---|---|---|---|---|
| map | 2 | Rising Wolf | +0.01 [-0.05, +0.07] | +0.04, -0.02 | -0.01 [-0.05, +0.03] | -0.02, +0.00 | +0.00 [-0.04, +0.04] |
| map | 2 | Lake McDonald | -0.01 [-0.03, +0.00] | -0.02, +0.00 | +0.00 [+0.00, +0.00] | +0.00, +0.00 | -0.01 [-0.01, +0.00] |
| map | 3 | Rising Wolf | +0.01 [-0.05, +0.07] | +0.04, -0.02 | -0.01 [-0.05, +0.03] | -0.02, +0.00 | +0.00 [-0.04, +0.04] |
| map | 3 | Lake McDonald | -0.01 [-0.03, +0.00] | -0.02, +0.00 | +0.00 [+0.00, +0.00] | +0.00, +0.00 | -0.01 [-0.01, +0.00] |
| what-if | 2 | Rising Wolf | -1.04 [-1.22, -0.87]* | -1.18*, -0.90* | -1.03 [-1.21, -0.86]* | -1.20*, -0.86* | -1.03 [-1.21, -0.87]* |
| what-if | 3 | Rising Wolf | -1.04 [-1.22, -0.87]* | -1.18*, -0.90* | -1.03 [-1.21, -0.86]* | -1.20*, -0.86* | -1.03 [-1.21, -0.87]* |
| payoffs | 2 | Rising Wolf | +0.05 [-0.01, +0.11] | +0.08, +0.02 | +0.04 [-0.04, +0.12] | +0.08, +0.00 | +0.04 [-0.01, +0.10] |
| payoffs | 2 | Lake McDonald | +0.01 [+0.00, +0.03] | +0.00, +0.02 | +0.01 [+0.00, +0.03] | +0.00, +0.02 | +0.01 [+0.00, +0.03] |
| payoffs | 3 | Rising Wolf | +0.05 [-0.01, +0.11] | +0.08, +0.02 | +0.04 [-0.04, +0.12] | +0.08, +0.00 | +0.04 [-0.01, +0.10] |
| payoffs | 3 | Lake McDonald | +0.01 [+0.00, +0.03] | +0.00, +0.02 | +0.01 [+0.00, +0.03] | +0.00, +0.02 | +0.01 [+0.00, +0.03] |
| hazards | 2 | Rising Wolf | -0.02 [-0.14, +0.10] | +0.06, -0.10 | -0.02 [-0.11, +0.06] | +0.04, -0.08 | -0.02 [-0.12, +0.07] |
| hazards | 3 | Rising Wolf | -0.02 [-0.14, +0.10] | +0.06, -0.10 | -0.02 [-0.11, +0.06] | +0.04, -0.08 | -0.02 [-0.12, +0.07] |
| recover | 2 | Rising Wolf | -0.02 [-0.05, +0.00] | -0.02, -0.02 | +0.00 [+0.00, +0.00] | +0.00, +0.00 | -0.01 [-0.03, +0.00] |
| recover | 3 | Rising Wolf | -0.02 [-0.05, +0.00] | -0.02, -0.02 | +0.00 [+0.00, +0.00] | +0.00, +0.00 | -0.01 [-0.03, +0.00] |


### tree falls

| source | rules | course | unpaced | blocks | 30 | blocks | pacings averaged |
|---|---|---|---|---|---|---|---|
| map | 2 | Rising Wolf | -2.40 [-3.06, -1.74]* | -2.16*, -2.64* | -2.23 [-2.86, -1.60]* | -2.32*, -2.14* | -2.31 [-2.75, -1.88]* |
| map | 3 | Rising Wolf | -2.87 [-3.56, -2.16]* | -2.16*, -3.58* | -2.78 [-3.37, -2.20]* | -2.50*, -3.06* | -2.83 [-3.29, -2.37]* |
| what-if | 2 | Rising Wolf | -0.07 [-0.71, +0.59] | +0.42, -0.56 | +0.42 [-0.24, +1.08] | +0.68, +0.16 | +0.17 [-0.28, +0.64] |
| what-if | 3 | Rising Wolf | +0.11 [-0.54, +0.78] | +0.74, -0.52 | +0.32 [-0.27, +0.91] | +1.04*, -0.40 | +0.21 [-0.24, +0.67] |
| payoffs | 2 | Rising Wolf | -0.08 [-0.78, +0.63] | +0.24, -0.40 | -0.25 [-0.89, +0.40] | +0.00, -0.50 | -0.17 [-0.65, +0.32] |
| payoffs | 3 | Rising Wolf | +0.29 [-0.27, +0.85] | +0.44, +0.14 | -0.29 [-0.91, +0.31] | -0.06, -0.52 | +0.00 [-0.42, +0.42] |
| hazards | 2 | Rising Wolf | +0.16 [-0.41, +0.76] | +0.16, +0.16 | +0.06 [-0.51, +0.66] | +0.20, -0.08 | +0.11 [-0.32, +0.55] |
| hazards | 3 | Rising Wolf | -0.29 [-0.85, +0.28] | -0.14, -0.44 | +0.23 [-0.29, +0.75] | +0.88*, -0.42 | -0.03 [-0.41, +0.36] |
| feelings | 2 | Rising Wolf | -0.04 [-0.19, +0.10] | -0.06, -0.02 | -0.05 [-0.23, +0.15] | -0.12, +0.02 | -0.04 [-0.15, +0.07] |
| feelings | 3 | Rising Wolf | -0.02 [-0.23, +0.18] | +0.06, -0.10 | -0.15 [-0.35, +0.01] | -0.08, -0.22 | -0.09 [-0.24, +0.06] |
| recover | 2 | Rising Wolf | -0.09 [-0.30, +0.09] | +0.14, -0.32* | -0.17 [-0.41, +0.05] | -0.08, -0.26 | -0.13 [-0.31, +0.03] |
| recover | 3 | Rising Wolf | -0.06 [-0.19, +0.05] | -0.08, -0.04 | +0.03 [-0.14, +0.23] | +0.04, +0.02 | -0.01 [-0.13, +0.10] |


### knockdown falls

| source | rules | course | unpaced | blocks | 30 | blocks | pacings averaged |
|---|---|---|---|---|---|---|---|
| map | 2 | Logan Pass | -0.25 [-0.52, +0.03] | -0.26, -0.24 | -0.09 [-0.35, +0.18] | -0.14, -0.04 | -0.17 [-0.38, +0.04] |
| map | 2 | Rising Wolf | +0.01 [-0.26, +0.29] | +0.10, -0.08 | -0.02 [-0.30, +0.26] | +0.06, -0.10 | -0.01 [-0.22, +0.21] |
| map | 2 | Lake McDonald | +0.39 [+0.11, +0.68]* | +0.18, +0.60* | +0.04 [-0.24, +0.31] | +0.24, -0.16 | +0.21 [+0.03, +0.41]* |
| map | 3 | Logan Pass | -0.14 [-0.39, +0.11] | -0.20, -0.08 | +0.08 [-0.14, +0.30] | +0.16, +0.00 | -0.03 [-0.21, +0.15] |
| map | 3 | Rising Wolf | -0.05 [-0.31, +0.21] | -0.10, +0.00 | -0.10 [-0.35, +0.15] | -0.02, -0.18 | -0.07 [-0.26, +0.10] |
| map | 3 | Lake McDonald | +0.20 [-0.05, +0.45] | +0.34, +0.06 | +0.11 [-0.11, +0.34] | +0.12, +0.10 | +0.15 [-0.03, +0.34] |
| what-if | 2 | Rising Wolf | +0.12 [-0.18, +0.42] | +0.34, -0.10 | +0.28 [-0.04, +0.60] | +0.48*, +0.08 | +0.20 [-0.04, +0.45] |
| what-if | 3 | Rising Wolf | +0.26 [-0.03, +0.55] | +0.34, +0.18 | +0.08 [-0.21, +0.37] | +0.08, +0.08 | +0.17 [-0.06, +0.39] |
| payoffs | 2 | Logan Pass | -0.04 [-0.30, +0.23] | +0.02, -0.10 | -0.12 [-0.39, +0.16] | -0.18, -0.06 | -0.08 [-0.27, +0.12] |
| payoffs | 2 | Rising Wolf | -0.26 [-0.53, +0.00] | -0.48*, -0.04 | -0.02 [-0.25, +0.21] | -0.10, +0.06 | -0.14 [-0.32, +0.04] |
| payoffs | 2 | Lake McDonald | +0.18 [-0.13, +0.49] | +0.04, +0.32 | -0.03 [-0.31, +0.25] | +0.06, -0.12 | +0.07 [-0.14, +0.29] |
| payoffs | 3 | Logan Pass | +0.12 [-0.12, +0.36] | +0.14, +0.10 | +0.38 [+0.16, +0.60]* | +0.42*, +0.34* | +0.25 [+0.07, +0.42]* |
| payoffs | 3 | Rising Wolf | +0.03 [-0.23, +0.29] | -0.10, +0.16 | -0.10 [-0.33, +0.13] | -0.36*, +0.16 | -0.04 [-0.23, +0.15] |
| payoffs | 3 | Lake McDonald | +0.03 [-0.21, +0.27] | +0.10, -0.04 | +0.05 [-0.23, +0.33] | +0.10, +0.00 | +0.04 [-0.15, +0.23] |
| hazards | 2 | Rising Wolf | -0.07 [-0.28, +0.14] | -0.12, -0.02 | +0.08 [-0.12, +0.29] | +0.12, +0.04 | +0.01 [-0.14, +0.14] |
| hazards | 3 | Rising Wolf | +0.25 [+0.06, +0.44]* | +0.14, +0.36* | +0.05 [-0.13, +0.22] | +0.00, +0.10 | +0.15 [+0.02, +0.28]* |
| feelings | 2 | Logan Pass | -0.03 [-0.09, +0.02] | -0.02, -0.04 | +0.01 [-0.04, +0.06] | +0.02, +0.00 | -0.01 [-0.04, +0.03] |
| feelings | 2 | Rising Wolf | -0.03 [-0.09, +0.02] | -0.04, -0.02 | -0.05 [-0.12, +0.01] | -0.06, -0.04 | -0.04 [-0.10, +0.01] |
| feelings | 2 | Lake McDonald | -0.01 [-0.13, +0.12] | +0.02, -0.04 | +0.03 [-0.13, +0.18] | +0.12, -0.06 | +0.01 [-0.09, +0.11] |
| feelings | 3 | Logan Pass | +0.01 [-0.02, +0.04] | +0.00, +0.02 | -0.02 [-0.10, +0.05] | -0.02, -0.02 | -0.01 [-0.04, +0.04] |
| feelings | 3 | Rising Wolf | +0.03 [-0.02, +0.08] | +0.00, +0.06 | -0.03 [-0.07, +0.00] | -0.02, -0.04 | +0.00 [-0.03, +0.03] |
| feelings | 3 | Lake McDonald | -0.13 [-0.27, +0.00] | -0.10, -0.16 | +0.01 [-0.11, +0.14] | -0.04, +0.06 | -0.06 [-0.15, +0.03] |
| recover | 2 | Rising Wolf | -0.01 [-0.08, +0.06] | +0.00, -0.02 | +0.04 [-0.07, +0.16] | +0.06, +0.02 | +0.01 [-0.06, +0.09] |
| recover | 3 | Rising Wolf | +0.00 [-0.11, +0.10] | -0.12, +0.12* | -0.02 [-0.09, +0.05] | -0.04, +0.00 | -0.01 [-0.10, +0.07] |


### other falls

| source | rules | course | unpaced | blocks | 30 | blocks | pacings averaged |
|---|---|---|---|---|---|---|---|
| map | 2 | Logan Pass | +0.01 [-0.08, +0.10] | -0.02, +0.04 | -0.04 [-0.11, +0.02] | -0.04, -0.04 | -0.01 [-0.09, +0.05] |
| map | 2 | Rising Wolf | +0.02 [-0.06, +0.10] | +0.10, -0.06 | +0.05 [-0.03, +0.14] | +0.10, +0.00 | +0.04 [-0.02, +0.09] |
| map | 2 | Lake McDonald | +0.00 [-0.09, +0.08] | -0.04, +0.04 | +0.05 [-0.01, +0.12] | +0.08, +0.02 | +0.03 [-0.03, +0.07] |
| map | 3 | Logan Pass | -0.02 [-0.10, +0.05] | -0.04, +0.00 | -0.04 [-0.11, +0.02] | +0.02, -0.10* | -0.03 [-0.10, +0.03] |
| map | 3 | Rising Wolf | +0.06 [-0.03, +0.15] | +0.12, +0.00 | -0.04 [-0.12, +0.03] | -0.02, -0.06 | +0.01 [-0.04, +0.06] |
| map | 3 | Lake McDonald | -0.04 [-0.12, +0.01] | -0.10, +0.02 | +0.01 [-0.04, +0.06] | +0.00, +0.02 | -0.01 [-0.06, +0.02] |
| what-if | 2 | Rising Wolf | -0.01 [-0.18, +0.15] | +0.26*, -0.28* | -0.02 [-0.18, +0.13] | +0.14, -0.18 | -0.01 [-0.17, +0.12] |
| what-if | 3 | Rising Wolf | +0.00 [-0.21, +0.18] | +0.26*, -0.26 | -0.08 [-0.21, +0.04] | +0.00, -0.16 | -0.04 [-0.18, +0.09] |
| payoffs | 2 | Logan Pass | -0.02 [-0.10, +0.06] | +0.00, -0.04 | -0.04 [-0.11, +0.01] | -0.04, -0.04 | -0.03 [-0.09, +0.02] |
| payoffs | 2 | Rising Wolf | +0.04 [-0.05, +0.14] | +0.14, -0.06 | -0.03 [-0.17, +0.11] | -0.08, +0.02 | +0.01 [-0.09, +0.10] |
| payoffs | 2 | Lake McDonald | -0.08 [-0.25, +0.05] | +0.00, -0.16 | +0.03 [-0.26, +0.32] | -0.02, +0.08 | -0.03 [-0.24, +0.16] |
| payoffs | 3 | Logan Pass | +0.01 [-0.05, +0.07] | +0.00, +0.02 | +0.00 [-0.04, +0.04] | +0.00, +0.00 | +0.01 [-0.04, +0.04] |
| payoffs | 3 | Rising Wolf | +0.08 [-0.02, +0.18] | +0.14, +0.02 | -0.15 [-0.28, -0.03]* | -0.20*, -0.10 | -0.04 [-0.12, +0.05] |
| payoffs | 3 | Lake McDonald | -0.14 [-0.30, -0.02]* | -0.06, -0.22 | -0.02 [-0.31, +0.26] | -0.06, +0.02 | -0.08 [-0.28, +0.10] |
| hazards | 2 | Rising Wolf | +0.03 [-0.05, +0.10] | +0.12*, -0.06 | -0.04 [-0.20, +0.09] | +0.08, -0.16 | -0.01 [-0.10, +0.07] |
| hazards | 3 | Rising Wolf | +0.05 [-0.05, +0.15] | +0.16*, -0.06 | -0.07 [-0.16, +0.01] | -0.04, -0.10 | -0.01 [-0.09, +0.06] |
| feelings | 2 | Rising Wolf | -0.01 [-0.06, +0.03] | -0.04, +0.02 | +0.00 [+0.00, +0.00] | +0.00, +0.00 | -0.01 [-0.03, +0.01] |
| feelings | 2 | Lake McDonald | +0.00 [-0.03, +0.03] | -0.02, +0.02 | -0.01 [-0.03, +0.00] | +0.00, -0.02 | -0.01 [-0.03, +0.01] |
| feelings | 3 | Logan Pass | +0.00 [+0.00, +0.00] | +0.00, +0.00 | +0.01 [+0.00, +0.03] | +0.02, +0.00 | +0.01 [+0.00, +0.01] |
| feelings | 3 | Rising Wolf | +0.01 [+0.00, +0.03] | +0.02, +0.00 | +0.00 [+0.00, +0.00] | +0.00, +0.00 | +0.01 [+0.00, +0.01] |
| feelings | 3 | Lake McDonald | +0.00 [+0.00, +0.00] | +0.00, +0.00 | +0.01 [+0.00, +0.03] | +0.02, +0.00 | +0.01 [+0.00, +0.01] |
| recover | 2 | Rising Wolf | +0.00 [-0.03, +0.03] | +0.02, -0.02 | +0.05 [+0.00, +0.11] | +0.08, +0.02 | +0.03 [+0.00, +0.06] |
| recover | 3 | Rising Wolf | +0.00 [-0.03, +0.03] | +0.00, +0.00 | +0.01 [+0.00, +0.03] | +0.00, +0.02 | +0.01 [-0.01, +0.03] |


### shoves

| source | rules | course | unpaced | blocks | 30 | blocks | pacings averaged |
|---|---|---|---|---|---|---|---|
| map | 2 | Logan Pass | +0.48 [-0.75, +1.73] | +1.02, -0.06 | +0.96 [-0.19, +2.13] | +1.02, +0.90 | +0.72 [-0.24, +1.70] |
| map | 2 | Rising Wolf | -1.02 [-2.63, +0.59] | -0.78, -1.26 | -0.68 [-2.24, +0.89] | -0.56, -0.80 | -0.85 [-2.08, +0.42] |
| map | 2 | Lake McDonald | +1.02 [-0.96, +2.98] | +2.00, +0.04 | +0.96 [-1.01, +2.94] | +2.24, -0.32 | +0.99 [-0.48, +2.50] |
| map | 3 | Logan Pass | +0.26 [-0.65, +1.15] | +0.80, -0.28 | +0.00 [-1.07, +1.03] | +0.18, -0.18 | +0.13 [-0.73, +0.94] |
| map | 3 | Rising Wolf | -0.48 [-1.59, +0.65] | -0.40, -0.56 | -0.94 [-2.08, +0.21] | -1.12, -0.76 | -0.71 [-1.51, +0.15] |
| map | 3 | Lake McDonald | +1.34 [-0.23, +2.91] | +0.64, +2.04* | +1.09 [-0.51, +2.67] | -0.18, +2.36* | +1.22 [-0.02, +2.43] |
| what-if | 2 | Rising Wolf | +1.55 [-0.06, +3.17] | +1.86, +1.24 | +0.73 [-0.79, +2.27] | +0.78, +0.68 | +1.14 [-0.09, +2.38] |
| what-if | 3 | Rising Wolf | +1.37 [+0.16, +2.59]* | +2.26*, +0.48 | -0.20 [-1.51, +1.06] | -0.90, +0.50 | +0.58 [-0.40, +1.56] |
| payoffs | 2 | Logan Pass | -0.09 [-1.12, +0.94] | +0.98, -1.16 | -1.89 [-3.05, -0.70]* | -2.06*, -1.72* | -0.99 [-1.75, -0.20]* |
| payoffs | 2 | Rising Wolf | -0.44 [-1.95, +1.05] | -1.42, +0.54 | +0.55 [-0.75, +1.83] | -0.54, +1.64 | +0.06 [-1.00, +1.13] |
| payoffs | 2 | Lake McDonald | -0.99 [-3.07, +0.99] | -0.40, -1.58 | -1.08 [-3.11, +0.92] | -0.10, -2.06 | -1.03 [-2.52, +0.42] |
| payoffs | 3 | Logan Pass | +0.50 [-0.29, +1.28] | +0.36, +0.64 | +0.13 [-0.77, +1.01] | +0.80, -0.54 | +0.32 [-0.32, +0.94] |
| payoffs | 3 | Rising Wolf | -0.25 [-1.26, +0.79] | +0.30, -0.80 | -0.41 [-1.50, +0.64] | -1.76*, +0.94 | -0.33 [-1.11, +0.45] |
| payoffs | 3 | Lake McDonald | -0.16 [-1.83, +1.52] | -0.46, +0.14 | +0.36 [-1.09, +1.78] | +0.24, +0.48 | +0.10 [-1.20, +1.38] |
| hazards | 2 | Rising Wolf | -0.70 [-1.71, +0.33] | -1.48*, +0.08 | +0.62 [-0.63, +1.86] | +0.18, +1.06 | -0.04 [-0.82, +0.74] |
| hazards | 3 | Rising Wolf | -0.07 [-0.87, +0.76] | +0.22, -0.36 | -0.10 [-0.91, +0.71] | -0.54, +0.34 | -0.09 [-0.64, +0.48] |
| feelings | 2 | Logan Pass | -0.06 [-0.22, +0.08] | +0.00, -0.12 | +0.09 [-0.10, +0.31] | +0.12, +0.06 | +0.01 [-0.11, +0.15] |
| feelings | 2 | Rising Wolf | +0.17 [-0.25, +0.61] | -0.02, +0.36 | +0.09 [-0.24, +0.44] | +0.18, +0.00 | +0.13 [-0.11, +0.38] |
| feelings | 2 | Lake McDonald | +0.09 [-0.66, +0.87] | +0.12, +0.06 | -0.54 [-1.33, +0.18] | -0.50, -0.58 | -0.23 [-0.77, +0.29] |
| feelings | 3 | Logan Pass | +0.05 [-0.02, +0.13] | +0.04, +0.06 | +0.02 [-0.13, +0.18] | +0.02, +0.02 | +0.04 [-0.04, +0.12] |
| feelings | 3 | Rising Wolf | +0.02 [-0.18, +0.23] | -0.14, +0.18 | +0.00 [-0.20, +0.18] | -0.04, +0.04 | +0.01 [-0.16, +0.16] |
| feelings | 3 | Lake McDonald | +0.31 [-0.13, +0.81] | +0.00, +0.62 | +0.03 [-0.53, +0.58] | +0.10, -0.04 | +0.17 [-0.11, +0.47] |
| recover | 2 | Rising Wolf | -0.19 [-0.46, +0.04] | -0.28, -0.10 | -0.14 [-0.52, +0.24] | -0.18, -0.10 | -0.17 [-0.36, +0.03] |
| recover | 3 | Rising Wolf | +0.17 [+0.02, +0.35]* | +0.10, +0.24* | -0.48 [-0.89, -0.13]* | -0.56*, -0.40 | -0.15 [-0.37, +0.04] |


### tow s

| source | rules | course | unpaced | blocks | 30 | blocks | pacings averaged |
|---|---|---|---|---|---|---|---|
| map | 2 | Logan Pass | +0.76 [-1.71, +3.29] | -0.41, +1.93 | +0.72 [-1.57, +3.13] | +0.39, +1.06 | +0.74 [-1.15, +2.69] |
| map | 2 | Rising Wolf | -0.58 [-3.59, +2.42] | -0.45, -0.72 | -2.67 [-5.95, +0.66] | -2.48, -2.86 | -1.63 [-4.04, +0.77] |
| map | 2 | Lake McDonald | +7.49 [+3.75, +11.25]* | +6.66*, +8.32* | +4.21 [-0.32, +8.56] | +6.57, +1.85 | +5.85 [+2.48, +9.11]* |
| map | 3 | Logan Pass | +2.23 [+0.00, +4.44]* | +2.22, +2.24 | +2.30 [-0.20, +4.77] | +2.34, +2.26 | +2.27 [+0.29, +4.21]* |
| map | 3 | Rising Wolf | -1.08 [-3.64, +1.38] | -0.22, -1.95 | -0.83 [-3.32, +1.66] | +0.36, -2.01 | -0.95 [-2.90, +1.01] |
| map | 3 | Lake McDonald | +4.03 [+0.43, +7.66]* | +2.65, +5.40* | +3.49 [-0.10, +7.01] | +1.17, +5.82* | +3.76 [+0.97, +6.49]* |
| what-if | 2 | Rising Wolf | +4.65 [+1.01, +8.39]* | +4.92*, +4.38 | +3.75 [+0.39, +7.17]* | +1.66, +5.84* | +4.20 [+1.39, +7.06]* |
| what-if | 3 | Rising Wolf | +6.80 [+3.84, +9.89]* | +7.81*, +5.79* | +4.82 [+1.73, +7.85]* | +4.98*, +4.66* | +5.81 [+3.48, +8.16]* |
| payoffs | 2 | Logan Pass | -0.04 [-1.98, +1.90] | -1.46, +1.37 | -2.64 [-4.71, -0.59]* | -2.21, -3.07* | -1.34 [-2.89, +0.23] |
| payoffs | 2 | Rising Wolf | -1.21 [-4.13, +1.54] | -1.60, -0.82 | +1.38 [-1.14, +3.92] | -1.34, +4.10* | +0.08 [-1.80, +1.95] |
| payoffs | 2 | Lake McDonald | +2.23 [-2.69, +7.17] | +2.74, +1.72 | +0.43 [-4.25, +5.09] | +1.91, -1.06 | +1.33 [-2.40, +5.04] |
| payoffs | 3 | Logan Pass | +1.05 [-0.62, +2.70] | +0.63, +1.47 | -0.38 [-2.14, +1.35] | +0.33, -1.08 | +0.34 [-0.87, +1.57] |
| payoffs | 3 | Rising Wolf | +0.89 [-1.86, +3.72] | +0.42, +1.36 | +0.13 [-2.14, +2.41] | -0.61, +0.88 | +0.51 [-1.33, +2.38] |
| payoffs | 3 | Lake McDonald | +2.24 [-1.22, +5.68] | +1.82, +2.66 | +1.95 [-1.36, +5.26] | +2.64, +1.27 | +2.09 [-0.47, +4.60] |
| hazards | 2 | Rising Wolf | -1.21 [-2.96, +0.60] | -2.25, -0.17 | +0.62 [-2.01, +3.35] | -1.85, +3.09 | -0.30 [-1.88, +1.32] |
| hazards | 3 | Rising Wolf | +0.55 [-1.35, +2.53] | +0.26, +0.83 | +0.53 [-1.46, +2.54] | -0.78, +1.84 | +0.54 [-0.89, +1.99] |
| feelings | 2 | Logan Pass | -0.07 [-0.32, +0.15] | -0.05, -0.10 | -0.03 [-0.25, +0.20] | -0.03, -0.03 | -0.05 [-0.22, +0.12] |
| feelings | 2 | Rising Wolf | -0.03 [-0.71, +0.59] | -0.27, +0.20 | -0.23 [-0.85, +0.33] | +0.07, -0.53 | -0.13 [-0.55, +0.24] |
| feelings | 2 | Lake McDonald | -0.12 [-2.02, +1.72] | +1.73, -1.97 | -0.28 [-1.96, +1.26] | -0.21, -0.34 | -0.20 [-1.57, +1.16] |
| feelings | 3 | Logan Pass | -0.01 [-0.15, +0.09] | +0.00, -0.03 | -0.27 [-0.70, +0.07] | -0.25, -0.29 | -0.14 [-0.36, +0.04] |
| feelings | 3 | Rising Wolf | +0.26 [-0.24, +0.86] | +0.24, +0.28 | -0.09 [-0.39, +0.14] | -0.04, -0.14 | +0.08 [-0.26, +0.43] |
| feelings | 3 | Lake McDonald | +1.05 [-0.27, +2.41] | +0.07, +2.02 | +0.34 [-0.94, +1.59] | +0.90, -0.21 | +0.69 [-0.21, +1.61] |
| recover | 2 | Rising Wolf | -0.43 [-1.30, +0.48] | -0.43, -0.44 | -0.49 [-1.28, +0.21] | +0.22, -1.20* | -0.46 [-1.08, +0.17] |
| recover | 3 | Rising Wolf | -0.11 [-0.79, +0.45] | -0.68, +0.45 | -1.09 [-2.10, -0.24]* | -0.46, -1.72* | -0.60 [-1.21, -0.07]* |


### time spread s

| source | rules | course | unpaced | blocks | 30 | blocks | pacings averaged |
|---|---|---|---|---|---|---|---|
| map | 2 | Logan Pass | -0.68 [-0.87, -0.50]* | -0.66*, -0.70* | -0.60 [-0.80, -0.39]* | -0.71*, -0.48* | -0.64 [-0.81, -0.48]* |
| map | 2 | Rising Wolf | -0.29 [-0.64, +0.07] | -0.04, -0.53* | -0.05 [-0.34, +0.25] | -0.08, -0.03 | -0.17 [-0.41, +0.08] |
| map | 2 | Lake McDonald | +0.03 [-0.13, +0.19] | +0.09, -0.03 | +0.09 [-0.08, +0.26] | +0.05, +0.12 | +0.06 [-0.07, +0.18] |
| map | 3 | Logan Pass | -0.43 [-0.60, -0.27]* | -0.53*, -0.34* | -0.51 [-0.68, -0.33]* | -0.54*, -0.48* | -0.47 [-0.62, -0.32]* |
| map | 3 | Rising Wolf | -0.09 [-0.35, +0.17] | -0.36*, +0.18 | +0.03 [-0.27, +0.32] | +0.14, -0.08 | -0.03 [-0.24, +0.17] |
| map | 3 | Lake McDonald | -0.13 [-0.27, +0.01] | -0.12, -0.14 | -0.09 [-0.23, +0.04] | -0.08, -0.10 | -0.11 [-0.22, +0.00] |
| what-if | 2 | Rising Wolf | -0.14 [-0.45, +0.17] | +0.10, -0.38 | +0.15 [-0.14, +0.44] | +0.33, -0.04 | +0.00 [-0.20, +0.20] |
| what-if | 3 | Rising Wolf | -0.15 [-0.41, +0.12] | -0.30, +0.01 | -0.12 [-0.40, +0.16] | +0.19, -0.43 | -0.13 [-0.32, +0.05] |
| payoffs | 2 | Logan Pass | +0.04 [-0.10, +0.19] | +0.16, -0.07 | +0.01 [-0.13, +0.15] | -0.02, +0.04 | +0.03 [-0.08, +0.13] |
| payoffs | 2 | Rising Wolf | +0.06 [-0.25, +0.37] | +0.24, -0.12 | -0.01 [-0.29, +0.26] | -0.02, -0.01 | +0.02 [-0.17, +0.22] |
| payoffs | 2 | Lake McDonald | +0.06 [-0.09, +0.21] | +0.07, +0.06 | +0.04 [-0.15, +0.22] | -0.02, +0.10 | +0.05 [-0.07, +0.17] |
| payoffs | 3 | Logan Pass | -0.06 [-0.18, +0.05] | -0.12, -0.01 | +0.00 [-0.08, +0.09] | +0.03, -0.03 | -0.03 [-0.10, +0.04] |
| payoffs | 3 | Rising Wolf | +0.30 [+0.03, +0.56]* | +0.33*, +0.26 | +0.01 [-0.26, +0.29] | +0.32, -0.29 | +0.16 [-0.03, +0.34] |
| payoffs | 3 | Lake McDonald | +0.03 [-0.08, +0.13] | -0.02, +0.07 | -0.05 [-0.15, +0.04] | -0.01, -0.08 | -0.01 [-0.10, +0.07] |
| hazards | 2 | Rising Wolf | +0.07 [-0.21, +0.34] | +0.06, +0.08 | -0.02 [-0.30, +0.26] | +0.06, -0.09 | +0.02 [-0.15, +0.21] |
| hazards | 3 | Rising Wolf | +0.09 [-0.13, +0.29] | +0.05, +0.12 | -0.04 [-0.28, +0.20] | +0.15, -0.22 | +0.02 [-0.13, +0.18] |
| feelings | 2 | Logan Pass | -0.03 [-0.06, -0.00]* | -0.04, -0.01 | +0.01 [-0.01, +0.03] | +0.02, -0.00 | -0.01 [-0.03, +0.01] |
| feelings | 2 | Rising Wolf | -0.01 [-0.13, +0.10] | -0.06, +0.03 | +0.01 [-0.07, +0.10] | +0.00, +0.03 | -0.00 [-0.07, +0.08] |
| feelings | 2 | Lake McDonald | -0.08 [-0.16, -0.02]* | -0.06, -0.10* | +0.02 [-0.05, +0.08] | -0.01, +0.05 | -0.03 [-0.08, +0.01] |
| feelings | 3 | Logan Pass | -0.00 [-0.01, +0.00] | +0.00, -0.00 | +0.00 [-0.01, +0.01] | +0.01*, -0.01 | +0.00 [-0.01, +0.01] |
| feelings | 3 | Rising Wolf | -0.04 [-0.12, +0.03] | -0.04, -0.04 | +0.02 [-0.03, +0.06] | +0.04*, -0.01 | -0.01 [-0.05, +0.02] |
| feelings | 3 | Lake McDonald | +0.00 [-0.03, +0.03] | -0.03, +0.03 | -0.01 [-0.04, +0.03] | -0.02, -0.00 | -0.00 [-0.03, +0.02] |
| recover | 2 | Rising Wolf | +0.03 [-0.05, +0.11] | -0.01, +0.06 | +0.02 [-0.05, +0.09] | -0.02, +0.05 | +0.02 [-0.03, +0.08] |
| recover | 3 | Rising Wolf | +0.03 [-0.04, +0.09] | +0.05*, -0.00 | +0.10 [+0.00, +0.21]* | +0.04, +0.16* | +0.06 [-0.00, +0.13] |


### first to last s

| source | rules | course | unpaced | blocks | 30 | blocks | pacings averaged |
|---|---|---|---|---|---|---|---|
| map | 2 | Logan Pass | -2.09 [-2.71, -1.46]* | -2.00*, -2.17* | -1.76 [-2.43, -1.13]* | -2.05*, -1.48* | -1.93 [-2.47, -1.40]* |
| map | 2 | Rising Wolf | -0.71 [-1.78, +0.39] | -0.15, -1.26* | +0.14 [-0.80, +1.07] | +0.04, +0.24 | -0.28 [-1.03, +0.46] |
| map | 2 | Lake McDonald | -0.06 [-0.59, +0.46] | +0.03, -0.15 | +0.26 [-0.32, +0.85] | +0.26, +0.27 | +0.10 [-0.30, +0.50] |
| map | 3 | Logan Pass | -1.17 [-1.73, -0.62]* | -1.54*, -0.80* | -1.42 [-1.98, -0.87]* | -1.54*, -1.30* | -1.29 [-1.79, -0.80]* |
| map | 3 | Rising Wolf | -0.51 [-1.29, +0.28] | -1.27*, +0.25 | -0.04 [-0.93, +0.85] | +0.10, -0.19 | -0.28 [-0.90, +0.34] |
| map | 3 | Lake McDonald | -0.55 [-1.00, -0.09]* | -0.50, -0.60 | -0.18 [-0.63, +0.27] | -0.20, -0.17 | -0.37 [-0.74, +0.00] |
| what-if | 2 | Rising Wolf | -0.39 [-1.36, +0.59] | +0.15, -0.93 | +0.69 [-0.21, +1.60] | +1.09, +0.29 | +0.15 [-0.49, +0.78] |
| what-if | 3 | Rising Wolf | -0.45 [-1.25, +0.36] | -0.72, -0.18 | -0.61 [-1.46, +0.24] | +0.29, -1.50* | -0.53 [-1.10, +0.06] |
| payoffs | 2 | Logan Pass | +0.01 [-0.42, +0.43] | +0.39, -0.38 | +0.09 [-0.36, +0.53] | +0.05, +0.12 | +0.05 [-0.28, +0.37] |
| payoffs | 2 | Rising Wolf | +0.14 [-0.83, +1.11] | +0.77, -0.49 | +0.03 [-0.86, +0.89] | -0.09, +0.14 | +0.08 [-0.52, +0.68] |
| payoffs | 2 | Lake McDonald | +0.20 [-0.29, +0.69] | +0.24, +0.17 | +0.17 [-0.46, +0.76] | +0.04, +0.30 | +0.18 [-0.24, +0.60] |
| payoffs | 3 | Logan Pass | -0.10 [-0.42, +0.23] | -0.25, +0.06 | +0.08 [-0.17, +0.34] | +0.11, +0.05 | -0.01 [-0.23, +0.21] |
| payoffs | 3 | Rising Wolf | +0.77 [-0.02, +1.57] | +0.88, +0.65 | -0.40 [-1.21, +0.39] | +0.29, -1.09* | +0.19 [-0.38, +0.75] |
| payoffs | 3 | Lake McDonald | +0.02 [-0.33, +0.36] | -0.07, +0.10 | +0.00 [-0.33, +0.32] | -0.03, +0.04 | +0.01 [-0.27, +0.27] |
| hazards | 2 | Rising Wolf | +0.04 [-0.89, +0.95] | +0.00, +0.07 | +0.07 [-0.78, +0.91] | +0.06, +0.08 | +0.05 [-0.49, +0.60] |
| hazards | 3 | Rising Wolf | +0.02 [-0.62, +0.65] | +0.09, -0.05 | -0.25 [-1.00, +0.49] | -0.03, -0.47 | -0.11 [-0.61, +0.36] |
| feelings | 2 | Logan Pass | -0.06 [-0.18, +0.02] | -0.12, -0.01 | +0.03 [-0.01, +0.07] | +0.05, -0.00 | -0.02 [-0.06, +0.02] |
| feelings | 2 | Rising Wolf | -0.04 [-0.34, +0.29] | -0.11, +0.04 | +0.01 [-0.27, +0.31] | -0.10, +0.13 | -0.01 [-0.24, +0.25] |
| feelings | 2 | Lake McDonald | -0.18 [-0.42, +0.02] | -0.11, -0.26 | -0.01 [-0.19, +0.20] | -0.03, +0.02 | -0.09 [-0.24, +0.06] |
| feelings | 3 | Logan Pass | +0.01 [-0.01, +0.03] | +0.00, +0.02 | -0.01 [-0.07, +0.03] | +0.02, -0.04 | -0.00 [-0.03, +0.02] |
| feelings | 3 | Rising Wolf | -0.08 [-0.35, +0.16] | -0.08, -0.07 | +0.08 [-0.06, +0.23] | +0.13*, +0.04 | +0.00 [-0.13, +0.13] |
| feelings | 3 | Lake McDonald | -0.05 [-0.15, +0.05] | -0.12*, +0.02 | +0.01 [-0.09, +0.11] | -0.05, +0.07 | -0.02 [-0.10, +0.06] |
| recover | 2 | Rising Wolf | +0.04 [-0.16, +0.26] | -0.04, +0.13 | -0.00 [-0.27, +0.28] | -0.13, +0.12 | +0.02 [-0.17, +0.23] |
| recover | 3 | Rising Wolf | +0.12 [-0.01, +0.27] | +0.12*, +0.12 | +0.26 [-0.03, +0.61] | +0.04, +0.48* | +0.19 [+0.01, +0.41]* |
