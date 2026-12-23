# Reading distance of marks: report for Rising Wolf

Every figure was run by me unless marked [read] or [inferred]. Unless stated: Rising Wolf, tuning seeds 1-100, eight riders, normal, mass start, 95% bootstrap intervals paired by seed. "Pooled" averages rules 2 and 3 per seed first. Differences are falls a heat against sight (`saw`); negative is fewer.

## 1. Outcome

- **The shortest distance raced, 25 m, already changes a race by rule 3:** -1.87 falls [-2.15, -1.60] at 30 frames. It is clear under rules 2 alone, under rules 3 alone, in both halves of the seeds, and unpaced (-2.46 [-2.77, -2.15]).
- **40 m gives -2.18 [-2.52, -1.83] and 80 m -2.31 [-2.65, -1.97].** At five turns a second 40 m against 80 m is not a clear difference: 0.13 [-0.07, 0.34].
- **At two turns a second (Battery saver) 80 m is clearly better:** 40 m gives up 0.54 falls [0.31, 0.79].
- No arm is near a hard mark on this course: falls ratios 0.69 to 0.81, overtakes ratios 0.987 to 1.014.
- **Whether it holds elsewhere is not in this report.** The second worker has Garden Wall, Numa Woods, Iceberg Lake and Mount Brown (30 and unpaced), and the Logan Pass and Lake McDonald check.

## 2. What changed

Branch `claude/relate-marks-exp`, last commit `08272ae`, BASE `53fa118`, tooling commit `56ab680`.
- `src/rivals/perceive.js`, `src/relate/minds.js`, `scripts/relate/minds-runner.mjs`: the `legible` hook, null by default.
- `scripts/relate/mark-sight.mjs`: the reading rule; run alone it prints the hidden-looks table.
- `scripts/relate/mark-exp.mjs`: the runner. `mark-intervals.mjs`: the sums; I added `repeatAt:<metres>` as a measure.
- `tests/mark-sight.test.js`: three tests.
- `scripts/relate/exp-rows/`: `marks-stage1.csv` (1,400 rows), `marks-stage2.csv` (1,800, with the unpaced rows), `marks-stage3.csv` (1,400), `marks-split-riders.csv` (3,200 rider rows).

Under `src/`, `git diff --stat 53fa118` shows only the two allowed files.

## 3. What I ran

**Proofs**
1. Hook unused: 72 of 72 heats hash the same as BASE.
2. `legible(80)` equals `marks`: 12 of 12 heats.
3. `m40g` against `saw`, 3 heats: all events before the first differing intent are equal, and that intent holds a tree learned from a mark.
4. Furthest mark read: 24.99, 39.96 and 80.00 m for the three arms (40 heats each). One story (rules 3, seed 2): rider-06 struck the tree at 1129 m at t 63.65; rider-07 read it at t 67.82 from 37.2 m; the hold was in force 24.2 m before; it passed clean at t 69.12.
5. `control` and `saw` give section 7's figures exactly: 13.00 and 12.01 falls; 11.49 and 11.29; all eight Rising Wolf ratios.
6. The hidden-looks table for a 3 m target matches the brief in every number. For a mark on the snow I get 50, 14 and 41 hidden at 40 m, where the brief has 51, 17 and 43.

**Checks:** `pnpm test`: 2006 tests, 2004 pass, 0 fail, 1 skipped, 1 todo (the relate#2165 case). `pnpm format:check` passes. The focused tests of section 6: 87 pass. All ran on the code of `56ab680`; later commits add only rows.

**Raced:** 4,400 heats with minds and 200 control heats in 2.3 hours, plus about 310 for proofs and descriptions. No row is filled. Nothing of my part was cut.

## 4. Findings

### The curve, 30 frames, five turns a second

| Arm | Pooled | Rules 2 | Rules 3 |
|---|---|---|---|
| none | +1.12 [0.79, 1.45] | +1.43 [0.93, 1.93] | +0.80 [0.36, 1.25] |
| down (0 m) | +0.01 [-0.09, 0.13] | -0.06 [-0.23, 0.11] | +0.09 [-0.06, 0.26] |
| m25g | -1.87 [-2.15, -1.60] | -1.67 [-2.03, -1.31] | -2.07 [-2.51, -1.63] |
| m40g | -2.18 [-2.52, -1.83] | -1.98 [-2.45, -1.53] | -2.37 [-2.81, -1.93] |
| m50g | -2.20 [-2.53, -1.86] | -1.85 [-2.32, -1.40] | -2.54 [-3.01, -2.08] |
| m60g | -2.21 [-2.55, -1.87] | -2.04 [-2.51, -1.59] | -2.38 [-2.86, -1.91] |
| m80g | -2.31 [-2.65, -1.97] | -2.08 [-2.55, -1.62] | -2.54 [-2.97, -2.11] |
| marks (80 m, no line of sight) | -2.29 [-2.63, -1.96] | -2.09 [-2.56, -1.63] | -2.50 [-2.93, -2.07] |

Halves, seeds 1-50 / 51-100: m25g -1.88 / -1.86; m40g -1.94 / -2.41; m50g -2.00 / -2.39; m60g -1.90 / -2.52; m80g -2.12 / -2.50. All intervals are below zero.

Other measures, pooled, against sight:

| Arm | Tree falls | Repeat tree falls | Overtakes/km | Mean finish, s |
|---|---|---|---|---|
| down | +0.01 [-0.09, 0.10] | +0.02 [-0.07, 0.12] | 0.00 [-0.21, 0.23] | +0.01 [-0.05, 0.06] |
| m25g | -1.88 [-2.14, -1.63] | -2.00 [-2.23, -1.78] | -0.06 [-0.46, 0.34] | -0.54 [-0.66, -0.41] |
| m40g | -2.23 [-2.56, -1.91] | -2.40 [-2.69, -2.12] | +0.20 [-0.22, 0.63] | -0.60 [-0.73, -0.47] |
| m50g | -2.30 [-2.62, -1.99] | -2.47 [-2.78, -2.17] | +0.41 [-0.04, 0.88] | -0.62 [-0.74, -0.49] |
| m60g | -2.28 [-2.62, -1.96] | -2.40 [-2.72, -2.09] | +0.43 [-0.01, 0.88] | -0.65 [-0.77, -0.52] |
| m80g | -2.38 [-2.71, -2.05] | -2.48 [-2.78, -2.17] | +0.15 [-0.32, 0.62] | -0.71 [-0.83, -0.59] |
| marks | -2.35 [-2.68, -2.03] | -2.46 [-2.76, -2.17] | +0.16 [-0.29, 0.63] | -0.72 [-0.84, -0.59] |

- **One distance against another, pooled:** 25 m is clearly worse than every longer one (by 0.30 [0.07, 0.56] against 40 m, 0.44 [0.18, 0.72] against 80 m). No difference among 40, 50, 60 and 80 m is clear.
- **One cell went the other way:** m25g under rules 3 had 0.48 fewer overtakes per kilometre than sight [-0.92, -0.05]. It is one of many comparisons, and its hard-mark ratio is 0.991.
- **Line of sight costs nothing measurable** (seeds 1-50). At 25, 40 and 50 m all 100 heats are identical with and without it. At 60 m 41 of 100 differ slightly, with the same falls. At 80 m the cost is -0.02 falls [-0.11, 0.06].

**Where the gain is.** Repeat falls a heat, 30 frames, pooled:

| Tree | none | saw | m25g | m40g | m80g |
|---|---|---|---|---|---|
| 1382 m | 2.04 | 1.27 | 0.07 | 0.01 | 0.01 |
| 1129 m | 0.95 | 0.67 | 0.42 | 0.20 | 0.16 |
| 1669 m | 1.99 | 1.87 / 1.85 | 1.33 | 1.34 | 1.29 |

(1669 m: 1.85 follows from the differences; `down` had 1.87.) The tree at 1382 m gives more than half of the gain. It stands 7.8 m from the middle, so a small move clears it, which is probably why 25 m is enough there [inferred]. Extra distance pays mainly at 1129 m.

### Unpaced

| Arm | Pooled | Rules 2 | Rules 3 |
|---|---|---|---|
| m25g | -2.46 [-2.77, -2.15] | -2.03 [-2.51, -1.58] | -2.88 [-3.24, -2.52] |
| m40g | -2.62 [-2.97, -2.27] | -2.13 [-2.62, -1.65] | -3.10 [-3.58, -2.63] |
| m80g | -2.64 [-2.97, -2.31] | -2.35 [-2.82, -1.88] | -2.93 [-3.37, -2.50] |

Both halves agree in sign. No difference between the three is clear (40 against 80 m: 0.03 [-0.21, 0.27]).

### Two turns a second, 30 frames, against `saw@2`

| Arm | Pooled | Rules 2 | Rules 3 |
|---|---|---|---|
| m40g@2 | -1.59 [-1.85, -1.32] | -1.35 [-1.74, -0.95] | -1.84 [-2.18, -1.50] |
| m80g@2 | -2.14 [-2.42, -1.86] | -1.82 [-2.24, -1.40] | -2.46 [-2.87, -2.07] |

25 m was not in the plan at two turns.

### Hard marks: ratio to the control, falls (at most 1.05) / overtakes (at least 0.95)

| Arm | Rules 2, 30 | Rules 3, 30 | Rules 2, unpaced | Rules 3, unpaced |
|---|---|---|---|---|
| m25g | 0.755 [0.722, 0.789] / 0.995 [0.965, 1.028] | 0.768 [0.728, 0.810] / 0.991 [0.969, 1.012] | 0.722 [0.685, 0.759] / 0.993 [0.964, 1.024] | 0.709 [0.674, 0.744] / 1.013 [0.992, 1.035] |
| m40g | 0.732 [0.697, 0.767] / 1.000 [0.972, 1.030] | 0.743 [0.705, 0.782] / 0.999 [0.975, 1.024] | 0.714 [0.674, 0.756] / 0.987 [0.955, 1.021] | 0.690 [0.651, 0.731] / 1.013 [0.988, 1.037] |
| m80g | 0.724 [0.692, 0.757] / 0.997 [0.966, 1.028] | 0.729 [0.694, 0.766] / 1.000 [0.979, 1.022] | 0.697 [0.659, 0.735] / 0.988 [0.954, 1.022] | 0.704 [0.669, 0.741] / 1.004 [0.981, 1.028] |

At two turns: m40g@2 0.812 / 0.988 (rules 2) and 0.809 / 1.000 (rules 3); m80g@2 0.776 / 0.991 and 0.758 / 1.014. No cell is outside. On tuning seeds this is no verdict.

### Chance

New draws from the tick where `m40g` parts from `saw` move falls by -0.06 [-0.41, 0.30] and -0.22 [-0.54, 0.09]; their mean by -0.14 [-0.43, 0.16]. m40g minus that mean: -2.04 [-2.35, -1.72]. Against the same redraws m25g is -1.73 [-2.02, -1.44] and m80g -2.17 [-2.47, -1.86], but those redraws start at m40g's tick, not theirs.

### Places

- **Split field, m40g, 30 frames, readers minus the others:** place -0.28 [-0.37, -0.20], finish -0.70 s [-0.84, -0.57], falls a rider -0.30 [-0.34, -0.26]. All three are clear under each rule set.
- **Another winner is no evidence.** It changes in 34 (rules 2) and 29 (rules 3) of 100 heats with m40g, but in 54 to 69 when only the draws change.
- **The field finishes closer together:** spread -1.61 s [-2.02, -1.19] with m40g.

### What riders visibly did (description only; seeds 1-20, 30 frames)

Trees gone round after reading the mark, a heat, and how many of those without a strike or a fall in the next 60 m:

| Arm | Rules 2 | Rules 3 |
|---|---|---|
| m25g | 7.65, 5.55 clean | 6.85, 5.60 clean |
| m40g | 9.30, 7.60 clean | 8.05, 6.60 clean |
| m80g | 11.75, 10.10 clean | 8.65, 7.35 clean |

Two passes with m40g, rules 2:
- Seed 16, rider-11, struck tree at 1129 m, 5.6 m left of the middle. The rider comes down 4.7 m left, almost in line with it, starts to drift right 30 m before, and passes about 4 m to its right.
- Seed 12, rider-02, same tree. The rider is 6.7 m left, starts to move 22 m before, crosses in front and passes about 1.9 m to its right.

### For the maintainer's choice, Rising Wolf only

- **Look (a), about 40 m:** 2.18 fewer falls than sight at 30 frames, 2.62 unpaced, 1.59 at two turns.
- **Look (b), 80 m:** 2.31, 2.64 and 2.14.
- **What (a) gives up:** 0.13 [-0.07, 0.34] at 30 frames and 0.03 [-0.21, 0.27] unpaced, neither clear; 0.54 [0.31, 0.79] on Battery saver, clear.
- Neither is near a hard mark here.
- How far each look can be told comes from the other job. If (a) reads only to 25 m it is still worth 1.87 at 30 frames. No distance was dropped; 50 and 60 m were raced at 30 frames only.
- m40g stands for look (a) only if the **crown** carries the mark.
- **My recommendation: look (a), provided the other courses agree and the other job finds it readable from at least 25 m.** The case for (b) is Battery saver.

### What would make this wrong

- **The gain is mostly one tree near the edge.** Cheapest check: the second worker's courses.
- **The survey disagrees at 25 m:** it had -0.54 [-1.21, 0.15]; on its own seeds I get -2.04 [-2.58, -1.52]. Its 40 and 80 m figures (-1.79, -2.50) are near mine (-2.04, -2.63) but not equal. Its hooks are lost, so I could not find the cause. Check: a second reader races m25g on a few seeds with a hook of their own.
- **Tuning seeds only.** Check: one held-out block.
- **Mass start only.** Check: one pursuit cell on permitted seeds.
- **3 m target, other trees not modelled.** Check: refuse marks behind another crown at 40 m.
- **No pacing charges a real device's time.** The two-turn result suggests slower thinking hurts 40 m more than 80 m. Check: repeat with work 2's delays.
- **No player in the field.** Check: scripted-player heats.

## 5. Not verified

- Every other course, and so rule 3's "holds elsewhere".
- 25 m at two turns; 50 and 60 m unpaced or at two turns; the split field for any arm but m40g.
- Held-out seeds, pursuit starts, 60 frames, real devices, a player.
- `pnpm build`, `offline` and `size` were not run, as the brief says.

## 6. For the orchestrator

- My stage 1 message gave some "about" figures from an incomplete run. The table above replaces them.
- I added one file the brief did not name in section 9, `marks-split-riders.csv`: the per-rider figures section 8 asks for.
- The redraw takes effect after the parting tick, as the snippet has it. Checked on one seed: equal up to the tick, different 0.3 s later.
- One cell: `node scripts/relate/mark-exp.mjs "$PWD" --arms control,saw,m40g --course rising-wolf --rules 2 --fps 30 --seeds 1-100 --out <scratch>/rows.csv`
- One figure: `E=scripts/relate/exp-rows; node scripts/relate/mark-intervals.mjs m40g saw falls $E/marks-stage1.csv,$E/marks-stage2.csv rising-wolf 2,3 30`
