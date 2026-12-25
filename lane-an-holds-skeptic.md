# Skeptic's check of an-holds.md (exp-holds-1)

## Verdict

**Holds in part.** Every headline number I recomputed agrees. The decisions R0, R1, R4 and R5 stand. Five readings go further than the data:

1. "Payoffs: nothing measurable" is wrong. They cost passes, clearly and nearly everywhere.
2. "The start crush alone explains the Logan Pass miss" is not shown. The extra falls in and just after the shortcut explain it equally well.
3. "Numa Woods falls miss in 4 of 4 cells" is two results counted twice, each resting on three heats.
4. Garden Wall "level with the control" pools a rise under rules 2 with a drop under rules 3.
5. The trunk effect was only measured with the entrance on. The mind now proposed has it off.

My small race on 12 unseen seeds agrees on trunks (-1.42 falls). It does **not** show the entry band adding falls on Logan Pass: +0.33 [-1.28, 1.94], six heats up and five down.

All figures are **[run]** from my scripts in `<scratch>/p1b/an-holds-skeptic-work/` unless marked. Intervals are paired t (100 seeds); a bootstrap with another seed and 4,000 draws agreed to about 0.02 everywhere. Slash pairs are seeds 1-50 / 51-100.

## Claims recomputed

| Claim | Analyst | Mine | Agree? |
|---|---|---|---|
| Trunks, Rising Wolf at 30, falls | -0.82 [-1.12, -0.52] | -0.82 [-1.13, -0.52], -0.91 / -0.74 | yes |
| Same, both pacings | -1.00 [-1.22, -0.78] | -1.00 [-1.22, -0.77] | yes |
| Same at 30: repeats, finish, overtakes/km | -1.01, -0.33 s, +0.10 | -1.01 [-1.30, -0.72], -0.33 [-0.48, -0.18], +0.10 [-0.41, 0.62] | yes |
| Chance the R1 figure reaches 1.0 | 13% | 13% | yes |
| Trunks, Garden Wall, falls | -0.14 [-0.21, -0.08]; at 30 -0.07 | -0.14 [-0.21, -0.08]; at 30 -0.07 [-0.17, 0.02] | yes |
| Entry band, shortcuts a heat (Logan / Rising Wolf / Numa) | +6.41 / +5.62 / +6.71 | the same | yes |
| Entry band, falls | +1.53 / +0.56 / +0.30 | +1.53 [1.06, 2.00] / +0.56 [0.12, 1.01] / +0.30 [0.05, 0.55] | yes |
| Entry band, overtakes/km | +0.07 / -4.24 / -1.46 | +0.07 [-0.96, 1.11] / -4.24 [-5.71, -2.77] / -1.46 [-1.91, -1.01] | yes |
| Entry band, finish, s | -0.31 / -2.01 / -3.16 | -0.31 [-0.49, -0.12] / -2.01 [-2.35, -1.68] / -3.16 [-3.40, -2.92] | yes |
| Shipped mind misses in 12 of 20 cells | 12 | 12 (table below) | yes; see fault 3 |
| Start of Logan Pass, extra falls | +1.84 [1.64, 2.06], all naming another rider, 360 heats | +1.84 [1.64, 2.05], 782 of 782, 360 heats | yes |
| Numa Woods stuck riders | 13 riders, 2 to 13 falls each | 13 riders in 13 of 400 heats, 2 to 13 | yes; see fault 3 |
| Hazard lanes, falls | -0.11 (Rising Wolf), +0.10 (Garden Wall), null | -0.11 [-0.45, 0.23], +0.10 [-0.15, 0.34] | yes |
| Payoffs, "nothing measurable" | null | overtakes -0.45/km [-0.70, -0.21] over all 20 cells | **no** |
| Shipped minus today's: falls (Garden Wall / Rising Wolf / Logan / Numa) | -0.80 / +1.98 / +1.61 / +0.31 | the same; Numa [-0.02, 0.63] by t, [0.01, 0.64] by bootstrap | yes; Numa is borderline |
| Shipped minus today's: finish on Garden Wall | -1.75 s | -1.75 [-2.07, -1.43] | yes |
| Without the entrance: cells over the falls line | 1.061, 1.067, 1.063 | the same | yes |
| Without the entrance: all 20 pass at 400 seeds | about 2% | 2.1% | yes; see below |
| Rising Wolf tree falls left: first strikes / repeats | 4.81 / 4.53 | 4.81 / 4.53; same rider at the same trunk: 0 | yes |

### Every cell of the shipped mind that misses

Ratio to the control. Both methods agree on every reading.

| Cell | Measure | Ratio, paired t | Bootstrap | Blocks | Miss by |
|---|---|---|---|---|---|
| Logan r2 unpaced | falls | 1.434 [1.251, 1.618] | [1.268, 1.619] | 1.368 / 1.500 | interval |
| Logan r2 30 | falls | 1.308 [1.153, 1.462] | [1.169, 1.466] | 1.321 / 1.294 | interval |
| Logan r3 unpaced | falls | 1.436 [1.265, 1.606] | [1.273, 1.610] | 1.318 / 1.562 | interval |
| Logan r3 30 | falls | 1.333 [1.185, 1.481] | [1.195, 1.488] | 1.313 / 1.355 | interval |
| Rising Wolf r2 unpaced | overtakes | 0.909 [0.851, 0.968] | [0.855, 0.967] | 0.914 / 0.905 | both blocks |
| Rising Wolf r2 30 | overtakes | 0.906 [0.848, 0.963] | [0.851, 0.964] | 0.903 / 0.909 | both blocks |
| Rising Wolf r3 unpaced | overtakes | 0.860 [0.818, 0.903] | [0.820, 0.901] | 0.863 / 0.857 | interval |
| Rising Wolf r3 30 | overtakes | 0.861 [0.817, 0.906] | [0.819, 0.905] | 0.860 / 0.863 | interval |
| Numa r2 unpaced | falls | 1.141 [0.948, 1.335] | [0.968, 1.352] | 1.231 / 1.062 | both blocks |
| Numa r2 30 | falls | 1.134 [0.941, 1.327] | [0.962, 1.342] | 1.208 / 1.068 | both blocks |
| Numa r3 unpaced | falls | 1.154 [0.996, 1.312] | [1.016, 1.328] | 1.192 / 1.120 | both blocks |
| Numa r3 30 | falls | 1.150 [0.994, 1.306] | [1.012, 1.318] | 1.225 / 1.083 | both blocks |
| Numa r2 unpaced | overtakes | 0.908 [0.878, 0.938] | [0.879, 0.937] | 0.914 / 0.902 | interval |
| Numa r2 30 | overtakes | 0.911 [0.882, 0.939] | [0.883, 0.938] | 0.916 / 0.906 | interval |
| Garden Wall r2 unpaced | falls | 1.061 [0.987, 1.134] | [0.995, 1.137] | 1.133 / 0.989 | no miss; point only |

The same check on `mind` and `present` gives the analyst's readings in every cell. Two `present` cells on Garden Wall (falls, rules 3) are a miss by both blocks and not by interval.

### Pairing and code

- Seeds 1 to 100 once each in all 20 cells, block and arguments matching each cell's `measure.json`.
- Control identical across pacings: 1,000 of 1,000. Control and `present` equal to `exp-arms-1` on every field the two runs share: 1,200 of 1,200 each.
- No late, skipped, missed or failed turn in any column.
- Column meanings match the code [read, `comparison-plan.mjs`]: `v2` is the control (v3 under rules 3); `hazards` adds, the other arms remove; all but `payoffs` act on payoffs. `repeatTreeFalls` counts a trunk struck earlier by anyone, with or without a fall. `shortcuts` counts only the `shortcut` branch, which each course has at one fork.
- Identical heats: I count 5 on Rising Wolf and 232 on Garden Wall for `trunks` where the report has 6 and 236. I also compare the ridden lanes. It changes nothing.

## The small race (seeds 20601 to 20612, rules 2, at 30)

72 heats counting the control, 6 a command, about 5 minutes of CPU. Twelve seeds can show a sign and little more. This confirms no size.

| Claim | Saved, same cell | Fresh, 12 seeds | Heats lower / higher | Reading |
|---|---|---|---|---|
| Trunks cut falls on Rising Wolf | -0.85 | -1.42 [-2.70, -0.13] | 8 / 2 | same sign |
| ... tree falls | -0.88 | -1.58 [-2.81, -0.36] | 9 / 2 | same sign |
| ... repeat tree falls | -1.02 | -1.25 [-2.30, -0.20] | 8 / 1 | same sign |
| Entry band adds falls on Logan Pass | +1.25 | +0.33 [-1.28, 1.94] | 5 / 6 | **sign not shown** |
| ... falls before the first jump | +1.79 | +1.92 [1.18, 2.66] | 0 / 11 | same, clear |
| ... shortcuts | +6.41 | +6.50 [6.17, 6.83] | 0 / 12 | same |
| ... overtakes/km | -0.17 | +3.75 [1.25, 6.25] | 3 / 9 | not seen in the saved cell |

- The Logan Pass result does not contradict the saved one: its interval holds +1.25, and 8% of random sets of 12 saved seeds give +0.33 or less. The saved effect is clear in every cell and block, and I still believe it.
- The start crush came back at full size while the total hardly moved. Falls elsewhere on the course fell by 1.6 a heat. That is a second reason not to equate the crush with the miss (fault 2).


## Wrong or overstated

1. **Payoffs do something, and it is bad.** Outcome line 9 says "nothing measurable". Section 5 of the same report shows overtakes clearly lower on three courses.
   - Over all 20 cells payoffs cost 0.45 overtakes/km [-0.70, -0.21], in both blocks (-0.58 / -0.32), lower in 19 of 20 cells.
   - Passes on snow -1.03 a heat [-1.52, -0.54], shoves -0.64 [-0.97, -0.32]. Falls (-0.07 [-0.21, 0.06]) and finish (-0.05 s [-0.11, 0.02]) do not move.
   - "4 of 84 clear, as chance would give" counts cells one at a time and misses a small shift that repeats.
   - The decision (off) gets stronger. But `mind` and `entry` carry this cost, so their overtakes read slightly low as a guide to a mind without payoffs.
2. **The Logan Pass miss is not explained by the start alone.** The report says the cost comes "from the start, not from the shortcut", because taking out the extra start falls brings the ratio to 0.89-0.99.
   - Taking out the extra falls in the shortcut and the 100 m after it instead brings it to 0.99-1.00. That is the same arithmetic and just as good.
   - Gross, the band adds 1.84 falls at the start and 1.61 in and just after the shortcut. It removes 1.92 elsewhere, 1.01 of them at the jump.
   - So fixing only the start would leave the shortcut and rejoin falls, and may bring the jump falls back. An arm must race it. "The shortcut is not a bad bet" is right per rider, not for a full field.
3. **Numa Woods falls: four cells, two results, six heats.**
   - The pacings are near copies there: the paired differences correlate at 0.96, and the stuck riders are the same riders on the same seeds.
   - In the shipped column those are seeds 23, 45, 56 (rules 2) and 24, 50, 56 (rules 3), with 5 to 12 falls for the worst rider of each. Without the three heats with the largest excess, each cell reads 0.99 to 1.04.
   - The label "miss in both blocks" hangs on seed 56: without it three of the four cells are no miss.
   - The overtakes misses under rules 2 are solid. Under rules 3 falls are the only miss on this course, so a fair count is 10 firm misses and 2 fragile ones.
   - R4 is unchanged: Logan Pass and Rising Wolf settle it.
4. **Garden Wall is not simply level.** Shipped mind minus control in falls is +0.18 under rules 2 and -0.20 under rules 3. The difference is clear: 0.38 [0.03, 0.73]. The pooled -0.01 hides it. It is one of five such tests, so it may be chance. Still, rules 2 is where R0's risk sits.
5. **The Rising Wolf payoff cost is a rules 2 effect.** The pooled -0.85/km is -2.16 and -1.20 under rules 2, and +0.24 and -0.28 under rules 3.

## Missing

- **No column shows trunks without the entrance against no trunks.** Both sides of the R1 figure have about 8 riders in the first fork. R4 turns the entrance off. The effect could be larger or smaller then. The nearest reading is the arm `entry` (trunks on, entrance off, payoffs on) against the control on Rising Wolf: -1.11 falls [-1.51, -0.71], -1.22 at 30, repeats -1.00 [-1.29, -0.71]. That looks good for trunks, but it mixes in the other sources. The next run needs a `trunks` arm with the entrance off.
- **With the entrance, the shipped mind has no clear falls gain on Rising Wolf over the control:** -0.47 [-1.01, 0.06]. The report gives no pooled figure.
- **The pacings are not independent confirmation.** Differences between pacings correlate at 0.5 to 0.96. "Four of four cells" is closer to two.
- **The 2% joint chance needs a yardstick.** A mind exactly equal to the control passes all 20 cells at 400 seeds about 70% of the time by the same method. Letting the true ratios be as uncertain as they are gives 1%. The low figure comes from three noisy point estimates, two of them Numa Woods cells that rest on a few heats.
- **Null claims that are too wide.** Hazard lanes: R5's 0.7 is excluded when pooled, but a saving of up to 0.45 on Rising Wolf is not. On Numa Woods falls lean up with the lanes, +0.23 [-0.06, 0.51]. On Garden Wall shoves rise by 0.96 [0.12, 1.79]. The report mentions neither.
- **Tow falls with the band on Numa Woods** (-2.9 s [-4.2, -1.6]) and rises on Rising Wolf (+8.8 s). Overtakes drop on both. So "riders follow each other more and pass less" cannot be the general reason.
- **Learned trunks bring slightly more first strikes:** +0.10 [-0.00, 0.21]. A dodge now and then finds another tree. This is at the edge of noise.

## How many intervals, how many by chance

The report prints 842 intervals, 411 of them starred. If nothing were true about 42 would be clear, so the pattern as a whole is not chance. They overlap heavily (pools of cells, both pacings, columns sharing one control).

My own count, single cells, ten measures:

| Contrast | Tested | Clear | By chance | Clear in both blocks |
|---|---|---|---|---|
| trunks | 70 | 26 | 3.5 | 14 |
| entry band | 107 | 59 | 5 | 46 |
| hazard lanes | 112 | 1 | 6 | 0 |
| payoffs | 172 | 12 | 9 | 2 |
| shipped minus today's | 180 | 105 | 9 | 61 |

## Not verified

- Not recomputed: the avoidable-repeat estimates, bumps and balance from the traced heats, time per rider sent, and the entrant slopes with intervals (my Rising Wolf slope is -0.3 per entrant, as reported).
- I read the analyst's scripts only after having my own numbers, and only in part.

## Commands

In my work folder: `python3 load.py` (pairing), `same.py` (against exp-arms-1), `cells.py` (every cell, pooled effects), `deep.py` (places, stuck riders, R4, joint chance, counts), `more.py`, `loo.py` (leave one heat out), `crush.py`, `fresh.py` (the race). `all.sh` queued the race, one command per two seeds, each under the lock.
