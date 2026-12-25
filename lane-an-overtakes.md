# Analysis O: is the mind's shortfall in overtakes the price of its fewer falls?

## Outcome

- **No, not on this evidence.** Preventing falls in the control, and changing nothing else, does not lower overtakes: 0.06 overtakes lost per fall prevented on Rising Wolf, rules 2, 95% interval -0.43 to 0.54 [run]. The mind's 2.1 fewer falls would then cost 0.1 overtakes a heat, at most 1.1, of a shortfall of 2.3 [estimate]. H1 is not the main cause. It is not excluded as a part.
- **The planned routes are the best-supported cause.** Switching only the routes off gives back 2.05 of the 2.29 lost overtakes a heat on Rising Wolf, rules 2 (0.71 to 3.39), and about 1.0 of 1.5 on Logan Pass, rules 2 (0.25 to 1.65) [read]. On Logan Pass falls do not change at all, so falls cannot be the reason there. How a route costs a pass is not shown.
- **The shortfall is small, and 86% was the draw of seeds.** Those 30 "fresh" seeds are seeds 1-30 of the saved 1-100, and the unpaced mind races them exactly as before. Seeds 1-30 give 0.861, seeds 31-100 give 1.001 [read]. Over 200 seeds and three pacings the ratio is 0.965 (0.933 to 1.001) [read].
- **Counting only clean passes would hide dullness.** A control with fewer falls and nothing else changed scores 1.03 to 1.11 on clean passes, because fewer passes get labelled fall-linked. Make it one clean pass in ten duller and three of four such fields still pass at 0.95 [run].
- H3 (tactics): payoffs cost about 1 overtake a heat under rules 3 on Rising Wolf and Lake McDonald; no such cost is shown under rules 2 [read]. H4 (spread): not supported on Rising Wolf.

| Hypothesis | Share of the Rising Wolf, rules 2 shortfall (2.29 a heat, 0.03 to 4.57) | Verdict |
|---|---|---|
| H1 falls | about 0.1; between a gain of 0.9 and a loss of 1.1 [estimate] | not the main cause |
| H2 routes | 2.05 (0.71 to 3.39) [read]; includes any part that runs through falls | supported as "routes"; "riders line up" is not shown |
| H3 payoffs | -0.95 (-2.16 to 0.23), so no cost shown [read] | not under rules 2; yes under rules 3 |
| H4 spread | finish spread +0.03 s (-0.30 to 0.35) [run] | not supported |

The rows overlap and do not add up to 100%.

## Two corrections to the brief

1. **`recoveryOvertakes` does not count gate misses.** `compare.mjs` line 70 reads events of kind `miss`. That kind is a missed shot at a range (`src/race.js` line 1217). A missed gate is `gate-miss` (line 1617). On Rising Wolf, rules 2, the control has 38 missed shots a heat and 15 gate misses [run]. Candidate (b) therefore drops many range passes.
2. **The saved rows are the present mind when unpaced.** Falls and overtakes match the 2026-12-23 rows on 30 of 30 seeds in all six cells, and my Rising Wolf, rules 2 heats match on 100 of 100 seeds for the control, the mind and routes off [run].

## Labels and data

[run] = a heat I raced. [read] = computed here from saved rows. [estimate] = arithmetic across the two. Intervals are 95% bootstraps over seeds. "Overtakes" are per heat unless marked per km.

Raced unpaced, tuning seeds only: Rising Wolf rules 2, seeds 1-100; Logan Pass rules 2, seeds 1-88, 91 and 92 (control, mind and routes off); all three courses under rules 3, seeds 1-50. **Lake McDonald rules 2 was not raced.**

## 1. Saved rows

Three pacings averaged per seed, 200 seeds [read]:

| Course | Rules | Falls, mind - control | Overtakes, mind - control | Slope, control | Slope, mind | Slope, paired | Explained by paired slope | Left at equal falls |
|---|---|---|---|---|---|---|---|---|
| Logan Pass | 2 | -0.04 | -1.50 (-2.33, -0.67) | 1.21 (0.55, 1.83) | 1.11 | 0.16 (-0.57, 0.99) | -0.01 (-0.08, 0.10) | -1.50 (-2.34, -0.68) |
| Rising Wolf | 2 | -2.11 | -2.29 (-4.57, -0.03) | -0.03 (-0.68, 0.67) | 1.27 | 0.50 (-0.18, 1.23) | -1.05 (-2.67, 0.37) | -1.25 (-3.76, 1.49) |
| Rising Wolf | 3 | -2.42 | -1.17 (-3.02, 0.81) | -0.80 (-1.46, -0.09) | 0.31 | -0.13 (-0.85, 0.59) | 0.30 (-1.38, 2.13) | -1.47 (-4.15, 1.09) |
| Lake McDonald | 2 | 0.18 | 0.82 (-0.57, 2.16) | 0.14 (-0.43, 0.70) | -0.04 | 0.34 (-0.82, 1.74) | 0.06 (-0.18, 0.38) | 0.75 (-0.67, 2.09) |
| Lake McDonald | 3 | -0.11 | -0.10 (-1.13, 0.92) | -0.13 (-0.52, 0.23) | -0.29 | 0.40 (-0.30, 1.18) | -0.04 (-0.21, 0.05) | -0.06 (-1.13, 0.96) |

- Logan Pass, rules 3: -1.09 overtakes (-2.11, -0.09) with falls +0.11. All cells, pacings and blocks are in `q1.txt`.
- On Rising Wolf the control's own slope explains nothing (+0.07, -1.37 to 1.49). The paired slope would explain just under half, but its interval includes zero.
- Tuning and held-out agree that no slope on Rising Wolf, rules 2 is clearly above zero in the control or in the pairs. The control's sign flips: -0.49 tuning, +0.46 held-out. A slope across seeds also mixes in how close each field is, so the prevention test in section 2 is stronger.
- Gate misses are not in the saved rows, so that part of question 1 cannot be answered from them.

## 2. Event by event

**Prevention test**, Rising Wolf rules 2, seeds 1-100 [run]. A share of the control's falls is prevented at random at the moment of the fall; the rider stays up, with balance at least 0.6 and 2.4 s of protection.

| Field | Falls - control | Overtakes - control |
|---|---|---|
| 1 in 5 prevented, stream a | -3.15 | -0.23 (-2.25, 1.86) |
| stream b | -2.93 | +1.81 (-0.41, 4.17) |
| stream c | -2.15 | -1.21 (-3.23, 0.64) |
| 2 in 5 prevented | -5.25 | -1.19 (-3.58, 1.22) |
| The mind | -2.68 | -2.95 (-6.71, 0.98) |

Pooled: 0.06 lost per fall prevented (-0.43, 0.54). On the first 57 seeds alone it is 0.47 (-0.07, 1.05), so a skeptic should repeat it. Stream a removes nearly the same falls as the mind: tree falls go from 10.8 to 8.1, against 8.0 for the mind.

**Clean overtakes, ratio of mind to control, falls only** [run]:

| Cell | 5 s | 10 s | 20 s | 40 s | By order |
|---|---|---|---|---|---|
| Rising Wolf, rules 2 | 0.977 (0.917, 1.042) | 0.992 (0.932, 1.055) | 0.979 (0.914, 1.052) | 0.961 (0.890, 1.039) | 0.963 (0.898, 1.034) |
| - per km, control / mind | 28.4 / 27.8 | 26.4 / 26.2 | 22.4 / 22.0 | 19.4 / 18.6 | 22.7 / 21.9 |
| - falls prevented (stream a) | 1.057 | 1.070 | 1.107 | 1.142 | 1.105 |
| Rising Wolf, rules 3 (50 seeds) | 0.940 (0.883, 0.999) | 0.945 (0.887, 1.005) | 0.945 (0.884, 1.007) | 0.883 (0.808, 0.963) | 0.927 (0.864, 0.993) |
| Logan Pass, rules 2 (90 seeds) | 0.949 (0.908, 0.990) | 0.960 (0.915, 1.006) | 0.966 (0.913, 1.021) | 1.000 (0.946, 1.056) | 0.963 (0.914, 1.013) |
| Logan Pass, rules 3 (50 seeds) | 1.014 | 1.015 | 1.013 | 1.026 | 1.017 |
| Lake McDonald, rules 3 (50 seeds) | 1.007 | 1.009 | 1.005 | 1.008 | 1.003 |

- On Rising Wolf, rules 2 the ratio is above 0.95 on every falls-only definition, but every interval includes 0.95. The fair yardstick is the row with falls prevented, not 1.00, and the mind is 7 to 16% below stream a (the other streams give 1.03 to 1.11 at 10 s).
- Per unit of time in which neither rider of a pair has just fallen (10 s), the mind passes at 0.938 of the control's rate (0.885, 0.994). Preventing falls leaves that rate at 1.003 (0.975, 1.033).
- Adding misses changes the answer with the definition: 0.905 to 0.983 with missed shots, 0.998 to 1.105 with gate misses. The mind also misses fewer gates (13.3 against 15.2).
- Overtakes *linked* to a fall within 10 s: 1.49 per fall in the control, 1.63 in the mind. By order: 2.00 and 2.38. These are labels. The prevention test says most of those passes, or others in their place, happen anyway.

## 3. Which feature

Saved arms, 200 seeds, three pacings [read]. The held-out folders hold the arms too. Values are mind minus the arm with the feature off:

| Feature | Rising Wolf r2: falls | overtakes | Rising Wolf r3: overtakes | Logan r2: overtakes | Logan r3: overtakes | Lake r2: overtakes | Lake r3: overtakes |
|---|---|---|---|---|---|---|---|
| Routes (map) | -2.18 | **-2.05 (-3.39, -0.71)** | **-1.38 (-2.62, -0.15)** | **-0.95 (-1.65, -0.25)** | **-1.00 (-1.87, -0.13)** | **+1.94 (0.93, 2.90)** | 0.80 (-0.01, 1.60) |
| Learned prices | -0.15 | 0.12 | -0.04 | -0.09 | **-0.60 (-1.08, -0.10)** | -0.01 | -0.03 |
| Payoffs | 0.03 | 0.95 (-0.23, 2.16) | **-1.26 (-2.23, -0.30)** | -0.28 | **-0.54 (-1.10, -0.01)** | -0.38 | **-0.98 (-1.67, -0.28)** |
| Shortcut trial | 0.09 | -0.23 | -0.07 | -0.09 | **-0.55 (-1.06, -0.05)** | 0.13 | -0.21 |

Bold: interval excludes zero. No correction for 24 tests; the routes row is the only consistent one, and it has the opposite sign on Lake McDonald.

- **Routes off brings both back on Rising Wolf, rules 2:** falls +0.07 (-0.33, 0.48) and overtakes -0.25 (-2.49, 1.99) from the control.
- **Overtakes lost per fall avoided:** 2.05 / 2.18 = about 0.9 for the routes, against -0.03 for the control's slope and 0.06 when falls are prevented [estimate]. They do not match.
- That recovery comes from the paced cells and the held-out block. On tuning seeds, unpaced, routes off recovers only 0.35 (-3.17, 3.75) [run].
- **Lake McDonald, rules 2, by cause** [read]: unpaced falls go from 4.58 to 4.79 (tuning) and 4.89 to 5.12 (held-out). Knockdowns rise in both blocks (2.68 to 3.04, 2.74 to 2.90). Balance falls go down in one block and up in the other. Routes off brings falls back when unpaced (on minus off +0.24, 0.03 to 0.46), but over three pacings it is +0.12 (-0.02, 0.26). A lead, not a finding.
- **More turns do not move overtakes clearly.** At 30 frames a second, `writes` minus `base`: Rising Wolf rules 2 -1.81 per km (-4.30, 0.70), Lake McDonald rules 2 -1.08 (-2.25, 0.07), Logan Pass rules 3 +1.13 (0.12, 2.17); the other three cells include zero [read].

## 4. The other hypotheses

- **H2.** A rider holding a planned lane makes 0.16 clean snow passes per km, against 2.47 when not holding one (control 2.23) [run]. This cannot be read as cause: a lane is only ridden when no attack is on. Holding covers 11% of the distance on Rising Wolf and 18% on Logan Pass. `lanesPerStation` on Rising Wolf, rules 2, seeds 1-100 is -0.04 (-0.08, -0.00) [read]: barely changed. The switch-off test in section 3 is the usable evidence.
- **H3.** On Rising Wolf, rules 2, a payoff turned a slingshot into a draft at 9.3 decisions a heat, about 7% of slingshot decisions. A pass followed within 5 s 42% of the time, against 53% for slingshots kept [run]. The situations may differ. **The control's matching heat cannot answer this:** the two heats diverge early, so there is no matching moment. The payoffs row above is the better test.
- **H4.** Rising Wolf, rules 2: median gap +0.38 m (-0.39, 1.13), time within 14 m -1.8% (interval includes zero), finish spread +0.03 s [run]. On Logan Pass, rules 2 the mind's field is *tighter*, by 0.49 s (0.27, 0.71), and still passes less.

## 5. Ways to judge

"Duller" removes one clean pass in ten at random. A level mind passes every measure in every cell about 100% of the time at 400 seeds.

**Saved rows, 200 seeds, 18 cells** [read]:

| Measure | Cells where the present mind passes | Present mind passes all 18 at 400 seeds | Duller level mind passes all | Duller level mind, single cell at worst |
|---|---|---|---|---|
| (a) all overtakes | 18 of 18 (lowest 0.956) | 47% | 0% | 20% (Rising Wolf r2) |
| (b) without `recoveryOvertakes` | 15 of 18; fails Logan Pass r2 at all pacings (0.940, 0.932, 0.945) | 1% | 0% | 0% |

**Raced seeds, unpaced, five cells** [run]. Ratio, and chance of passing at 400 seeds:

| Cell | (a) | (b) | (c) 10 s | (c) by order | (d) with 10 s |
|---|---|---|---|---|---|
| Logan Pass r2 | 0.951, 54% | 0.919, 0% | 0.961, 84% | 0.963, 86% | 0.951, 63% |
| Rising Wolf r2 | 0.956, 66% | 0.966, 84% | 0.992, 100% | 0.963, 76% | 0.992, 100% |
| Logan Pass r3 | 1.006, 100% | 1.008, 100% | 1.015, 100% | 1.017, 100% | 1.015, 100% |
| Rising Wolf r3 | 0.946, 37% | 0.943, 26% | 0.945, 32% | 0.927, 2% | 0.945, 32% |
| Lake McDonald r3 | 1.000, 100% | 0.999, 100% | 1.009, 100% | 1.003, 100% | 1.000, 100% |
| All five | 13% | 0% | 27% | 1% | 20% |

**The harder test: a field that falls less *and* is duller** (Rising Wolf r2, falls prevented, then one clean pass in ten removed) [run]. Chance it wrongly passes at 400 seeds, streams a / b / c / 2 in 5:

| (a) | (b) | (c) 10 s | (c) 20 s | (c) by order |
|---|---|---|---|---|
| 0 / 43 / 0 / 0% | 33 / 100 / 0 / 99% | 95 / 100 / 0 / 100% | 100 / 100 / 1 / 100% | 100 / 100 / 3 / 100% |

What each lets through and catches:

- **(a)** catches a duller mind in nearly every case, whether or not it falls less. It would also fail a mind for a real loss caused by fewer falls, but no such loss was found.
- **(b)** catches dullness in a mind with level falls, and is the strictest on Logan Pass. It lets a low-fall duller mind through, and it drops range passes by mistake (see corrections).
- **(c)** catches dullness only when falls are level. Where the mind falls less it gives a head start of 3 to 17%, which hides a 10% loss.
- **(d)** equals (a) where falls are level, so it is strict there. On Rising Wolf it has the weakness of (c), in the cell it was meant to settle.

## 6. Where the mind passes less

- **Logan Pass, rules 2, 750-1250 m** is the clearest place: 2.3 fewer clean passes a heat (-0.82 and -1.51 in the two 250 m blocks, both intervals clear of zero). With routes off, most of that is gone (+0.08 and -0.38). The loss is in passes where a rider is on a shortcut line (-2.12), although the number of shortcuts taken is unchanged [run; shortcut count read]. Start here.
- **Rising Wolf, rules 2, first 250 m:** -0.94 clean passes (-1.58, -0.23), about the same with routes off.
- **Rising Wolf shortcuts:** passes with a rider on a shortcut line fall by 4.7 a heat, because the trial cuts shortcuts by about one a heat. This is mostly a move, not a loss: with the trial off those passes return but passes on open snow drop, and the total does not recover (57 seeds; the 200-seed table agrees).
- These are places picked after looking at the data. Treat them as leads.

## Not verified

- Lake McDonald, rules 2, event by event: not raced. No (c) or (d) figure exists for it.
- No event data at 60 or 30 frames a second. Measures (c) and (d) are unpaced only.
- Rules 3 rests on 50 seeds a course, Logan Pass rules 2 on 90 to 92. That run was stopped by its time limit; each heat is complete and independent.
- The trial-off event run stopped at 57 usable seeds because **I stopped it by mistake**. The 200-seed saved arms cover the same question.
- The prevention test was run only on Rising Wolf, rules 2. A prevented fall is not identical to a fall a route avoids: the rider also gets balance and protection. The estimate that applies it to the 200-seed, three-pacing shortfall assumes it carries over.
- Why routes cost passes. "Riders line up" is not demonstrated.
- The paced saved rows come from the older build. Only the unpaced ones were shown identical to the present mind.

What would settle most of it: the prevention arms on Rising Wolf rules 3 and Logan Pass, and control, mind and routes-off events at 30 frames a second, on seeds 1-100.

## Commands

From `<worktrees>/an-overtakes/scripts/relate/scratch` (branch `wip/an-overtakes`); output in `<scratch>/p1b/an-overtakes-data/`:

```
python3 -I q1.py                                   # q1.txt: sections 1, 3 (causes, exp-o)
python3 -I q3.py                                   # q3.txt: section 3 table
python3 -I q2.py rising-wolf 2                     # q2-*.txt: sections 2, 4, 6 (other cells: add control,mind,map)
python3 -I q2b.py rising-wolf 2                    # q2b.txt: prevention test
python3 -I q2b.py rising-wolf 2 control,trials,none
python3 -I q2b.py logan-pass 2 control,mind,map
python3 -I q5.py saved ; python3 -I q5.py raced ; python3 -I q5b.py    # section 5
# heats, from the worktree root, each under flock <worktrees>/.cpu.lock
node scripts/relate/scratch/record.mjs --out FILE --courses rising-wolf --rules 2 --first 1 --count 50 --arms control,mind,map,supp20
```
