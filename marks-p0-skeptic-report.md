# Skeptic's report: the reading-distance experiment of work 7

Every figure is **[run]** by me unless marked [read] or [inferred]. Fresh seeds are 23191-23290, all 100, mass start, normal difficulty, eight riders. "Pooled" averages rules 2 and 3 for each seed first. Intervals are 95%, paired by seed, 20,000 resamples, generator start 20261223. Differences are falls a heat against the mind that learns by sight; minus is fewer. "30" is 30 drawn frames.

## 1. Outcome

**Of seven claims, two hold (1 and 4), five hold with a caveat, none is refuted. The recommendation built on them does not hold as worded.**

- **Build on this:** marks read to 40 m save about 2.2 falls a heat on Rising Wolf and about 0.3 on the other three courses, and no cell comes near a hard mark.
- **Do not accept "readable from at least 25 m".** At two turns a second (the Battery saver setting) 25 m saved **0.00 falls [-0.19, 0.20]**. Neither report raced that. The bar must be 40 m.
- **Fix how a hold picks its path first.** The Iceberg Lake loss at 80 m is a fault of holds, and it already costs the sight mind.
- **Say how narrow the gain is.** All of it on Rising Wolf comes from three trees, and about half from one.

## 2. What changed

Nothing. HEAD `08272ae`, BASE `53fa118`, second branch `89e0439` (its merge base with HEAD is `56ab680`). `git status --short` is empty, nothing was pushed, and my two scratch worktrees are removed.

## 3. Verdicts

| # | Claim | Verdict | Their figure | Mine, fresh seeds |
|---|---|---|---|---|
| 1 | Rising Wolf, 30: 25 / 40 / 80 m | **holds** | -1.87 / -2.18 / -2.31 | -1.97 [-2.24, -1.69] / -2.16 [-2.45, -1.86] / -2.15 [-2.47, -1.82] |
| 1 | The same, unpaced | **holds, slightly smaller** | -2.46 / -2.62 / -2.64 | -2.09 [-2.36, -1.82] / -2.30 [-2.60, -1.99] / -2.43 [-2.72, -2.13] |
| 2 | 40 against 80 m, five turns | **holds** | 0.13 [-0.07, 0.34] | -0.01 [-0.24, 0.21] |
| 2 | 40 against 80 m, two turns | **caveat: smaller** | 0.54 [0.31, 0.79] | 0.31 [0.06, 0.57] |
| 3 | The arm is what a rider could see | **caveat** | not modelled | section 4 |
| 4 | No arm near a hard mark | **holds** | falls 0.69-0.81, overtakes 0.987-1.014 (Rising Wolf) | section 5 |
| 5 | The 1382 m tree gives more than half | **caveat: about half** | "more than half" | section 6 |
| 6 | Other courses, pooled at 30 | **caveat: smaller at 25 m** | -0.12 / -0.35 / -0.25 | -0.07 [-0.10, -0.03] / -0.31 [-0.38, -0.24] / -0.24 [-0.32, -0.18] |
| 7 | Readers beat non-readers | **caveat: small for a player** | place -0.28, -0.70 s, -0.30 falls | -0.26 [-0.35, -0.18], -0.59 s [-0.70, -0.48], -0.29 [-0.33, -0.25] |

**What would have refuted each, written before any fresh heat**
1. A fresh interval that touches zero. For the size: their figure outside my interval. At 30 all three are inside. Unpaced, theirs at 25 and 40 m lie just outside.
2. The two-turn interval touching zero.
3. More than 10% of first reads through another tree's crown, or a loss above 0.5 falls once those are refused. The first happened, the second did not. By my own rule that refutes "eyes" taken literally; I grade it a caveat because the race cost was only 0.10 falls.
4. A cell outside a mark.
5. Without the tree, an interval touching zero or under 25% of the gain left.
6. A wrong sign, or a single heat showing another cause.
7. No threshold was written, only their three figures.

**Rule sets and halves.** On Rising Wolf every distance is clear under rules 2 alone, rules 3 alone and in both halves of the seeds, at both pacings.

**Their own rows.** I recomputed these from the saved rows with my own code and they agree: falls against sight at both pacings, 40 against 80 m, the two-turn figures, all Rising Wolf, Garden Wall, Iceberg Lake and Mount Brown hard-mark ratios, and the split field.

**25 against 40 m at 30** was clear in the report (0.30 [0.07, 0.56]). On my seeds it is 0.19 [-0.04, 0.41], not clear.

### Two turns a second, Rising Wolf at 30

| Arm | Fresh, pooled | Rules 2 | Rules 3 |
|---|---|---|---|
| 25 m | **0.00 [-0.19, 0.20]** | 0.06 [-0.17, 0.31] | -0.06 [-0.30, 0.19] |
| 40 m | -1.34 [-1.58, -1.11] | -1.02 [-1.35, -0.69] | -1.66 [-1.97, -1.35] |
| 80 m | -1.65 [-1.94, -1.38] | -1.55 [-2.01, -1.10] | -1.75 [-2.06, -1.43] |

- I added the 25 m arm. As a check I raced it on tuning seeds 1-100 with the experimenter's own tool: -0.38 [-0.55, -0.20]. So it is worth little or nothing: at most about a quarter of what 40 m gives.
- **Why:** the first read comes 16 m before the tree on average, too late to turn. At the 1382 m tree repeat falls stay at 1.24 a heat (sight 1.33); at 40 m they drop to 0.12.
- Phones default to Balanced, five turns [read, `src/settings.js`]. Two turns apply when a player picks Battery saver. But with seven or eight minds a slow device also thinks less often, and no pacing here charges for that.

## 4. Eyes or a ceiling?

**What a reading rider may use [read, `perceive.js`, `mark-sight.mjs`]**
- Every strike on a piste tree leaves a mark at once, whether or not the rider who hit it fell. The mark never fades.
- It is read only by a rider on the piste, ahead of them, up to the distance raced, at the moment of a turn and not between turns. It is then remembered.
- It is used from the next turn, and acts 12 ticks after that turn starts.
- The rider gets the exact place, not who or when.
- The ground can hide it. **Other trees cannot.** The side it is seen from does not matter.
- Sight, the reference, also looks through ground and trees, up to 80 m.

**How often a rider reads what a player could not see.** I treated each unmarked crown as a cone and asked whether it covers the middle of the marked crown, from the rider's eye. Share of first reads that were covered, fresh seeds at 30:

| Course | 25 m | 40 m | 80 m |
|---|---|---|---|
| Rising Wolf | 17% | 20% | 34% |
| Iceberg Lake | 0% | 32% | 65% |
| Garden Wall | 0% | 4% | 7% |
| Mount Brown | 0% | 0% | 1% |

- At 1382 m 5% were covered at 40 m and 42% at 80 m. That fits the look report, where this spruce comes clear at about 42 m.
- **It costs little on Rising Wolf.** With covered marks refused, 40 m gives -2.06 [-2.35, -1.76]: 0.10 worse than without the rule [-0.02, 0.22].
- **I did not race that rule on Iceberg Lake,** where it matters most. There the first clear view of the 1794 m tree comes at 30 m, not 34 m, and distance matters much there (25 m -0.07, 40 m -0.50).

**So:** the 40 m arm is close to a rider's eyes on Rising Wolf. **The 80 m arm is a ceiling for both looks,** because neither can be told at 80 m [read]. The patrol look is told to 60 m, and nobody raced 60 m at two turns or off Rising Wolf.

I looked at the phone sheet and approach strip for the 1382 m tree. The natural mark at 40 m is visible but slight; at 25 m it is plain. Those are still frames and a model's eyes, as in the look report. **40 m is therefore the edge of what is legible, not a comfortable distance.**

## 5. Hard marks and overtakes

**No cell is outside, in 12 cells of course, rules and pacing: Rising Wolf at 30, unpaced and at two turns, the other three courses at 30.** All ratios are to the control.

Worst cells for the three distances:
- **Falls:** 0.963 [0.833, 1.119], Mount Brown, rules 3, 25 m. That interval includes the mark; the fork fault there makes it wide.
- **Overtakes:** 0.978 [0.956, 1.001], Rising Wolf, rules 2, unpaced, 80 m. On Garden Wall, rules 2, 30, it is 0.979 to 0.982, and sight alone is already at 0.975 [0.960, 0.990]. Marks do not cause that one.

**Rising Wolf at 30, pooled**

| Arm | Falls | All overtakes | Without passes within 5 s after a fall or miss |
|---|---|---|---|
| Sight | 0.920 [0.892, 0.948] | 1.000 [0.983, 1.018] | 1.006 [0.990, 1.024] |
| 25 m | 0.759 [0.730, 0.788] | 1.007 [0.988, 1.027] | 1.027 [1.009, 1.047] |
| 40 m | 0.743 [0.715, 0.772] | 1.001 [0.983, 1.019] | 1.031 [1.015, 1.049] |
| 80 m | 0.744 [0.713, 0.776] | 0.999 [0.981, 1.018] | 1.025 [1.007, 1.044] |

**By rule set, 30**

| Arm | Rules 2: falls / overtakes / without mistakes | Rules 3: falls / overtakes / without mistakes |
|---|---|---|
| Sight | 0.908 / 1.000 / 1.017 | 0.933 / 1.000 / 0.996 |
| 25 m | 0.771 / 1.008 / 1.034 | 0.745 / 1.006 / 1.021 |
| 40 m | 0.751 / 0.991 / 1.034 | 0.734 / 1.012 / 1.029 |
| 80 m | 0.737 / 0.984 / 1.019 | 0.751 / 1.014 / 1.029 |

- **Unpaced, pooled, 25 / 40 / 80 m:** all overtakes 0.995 / 0.992 / 0.989; without mistakes 1.018 / 1.016 / 1.016.
- **Garden Wall, Iceberg Lake, Mount Brown at 30, pooled, 40 m:** all overtakes 0.984 / 1.001 / 1.014; without mistakes 0.983 / 1.011 / 1.020.
- **What kind of pass is lost:** on Rising Wolf at 40 m, about 0.6 passes a kilometre near a mistake go and about as many elsewhere come (+0.64 [0.39, 0.90] against sight). The total does not move.
- The count without mistakes flatters the feature a little: fewer falls leave more time that counts as clean. I did not correct for that.
- The loss seen with trees remembered from ten heats (0.938) does not appear here. Falls drop far less.

## 6. One tree

**With marks at the 1382 m tree refused** (riders still learn it by sight), Rising Wolf at 30:

| Distance | Full gain | Left without marks at 1382 m |
|---|---|---|
| 25 m | -1.97 | **-0.90 [-1.15, -0.66]** (46%) |
| 40 m | -2.16 | **-1.04 [-1.31, -0.77]** (48%) |
| 80 m | -2.15 | about -0.91 [-1.20, -0.62] (42%), by leaving out falls there, not raced |

**Leaving out falls at three trees** (1129, 1382, 1669 m) leaves +0.04, +0.18 and +0.12 at 25, 40 and 80 m: no gain. "The two trees after it" could also mean the next two on the course, 1410 and 1423 m; those change nothing, as almost nobody falls there.

**Repeat falls a heat, fresh:**

| Tree | Control | Sight | 25 m | 40 m | 80 m |
|---|---|---|---|---|---|
| 1129 m | 1.01 | 0.71 | 0.47 | 0.17 | 0.19 |
| 1382 m | 2.08 | 1.28 | 0.07 | 0.03 | 0.04 |
| 1669 m | 1.79 | 1.83 | 1.28 | 1.29 | 1.36 |

**Is it mostly one badly placed tree, learned sooner?** About half, yes. The rest is two more trees. The step from 25 to 40 m is almost all the 1129 m tree. On each other course one tree carries most of it [read, the second report]. The feature repairs a few trees that stand on the line most riders take. That is real, but it is not general tree sense.

## 7. The other courses

Falls against sight at 30, pooled, fresh:

| Course | 25 m | 40 m | 80 m |
|---|---|---|---|
| Garden Wall | -0.09 [-0.16, -0.03] | -0.20 [-0.30, -0.11] | -0.21 [-0.30, -0.12] |
| Iceberg Lake | -0.07 [-0.11, -0.04] | -0.50 [-0.61, -0.39] | -0.15 [-0.22, -0.08] |
| Mount Brown | -0.04 [-0.10, 0.03] | -0.23 [-0.34, -0.13] | -0.38 [-0.55, -0.23] |

- On Mount Brown the gain stays on piste falls alone (40 m: -0.24 [-0.35, -0.15]).
- 40 m beats 80 m on the pool by only 0.06 [0.00, 0.12] (theirs 0.11). Without Iceberg Lake, 80 m is better by 0.08 [0.03, 0.15].

**Iceberg Lake: reproduced, and it is the hold, not the mark.**

- **Reading to 80 m, seed 3, rules 3.** Rider 11 skis at 8.4 m right of the middle and has read the mark at 1794 m. The hold turns them in towards 6.2 m, the only side allowed. They are at 7.8 m with 8 m to go to the unmarked tree at 1768 m, which stands at 7.5 m, and hit it. Reading to 40 m, the same rider starts to turn only after 1768 m and passes clean.
- **Sight alone does the same.** Seed 23205, rules 2, no marks: riders 11 and 07 see the 1794 m tree struck, turn in, and both hit 1768 m. With no tree learning both pass 1768 m and hit 1794 m. Seed 23229 shows it for riders 10 and 05.
- **Falls a heat at 1768 m:** no learning 0.02, sight 0.11, 25 m 0.15, 40 m 0.16, 80 m 0.48. Sight against no learning: +0.09 [0.05, 0.14], against sight's whole gain there of 0.15.
- **Changing only the hold removes it.** In a scratch copy a hold waits while another tree stands in its path (six lines). Then:

| Iceberg Lake, falls a heat | Sight | 40 m | 80 m |
|---|---|---|---|
| Hold as built | 4.46 | 3.97 | 4.32 |
| Hold that waits | 4.38 | 3.87 | **3.75** |

With it, 80 m beats 40 m by 0.12 [0.06, 0.19]. This is a diagnosis, not a design: it reads the course's list of trees, which a mind may not do today.

## 8. Half the field

- Readers finish 0.26 places and 0.59 s ahead and fall 0.29 times less each.
- They win 212 of 400 heats (205 of 400 in the experiment's rows) and take 634 of 1,200 podium places, where 200 and 600 would be even.
- **A player would not notice places or times [inferred].** What a player could notice is the whole field: about 9 falls in a heat instead of 11, and riders visibly going round one tree that others hit.

## 9. Simpler explanations tested

- **Chance:** new random draws from the tick where 40 m first parts from sight move falls by 0.03 [-0.30, 0.35]. 40 m minus those heats: -2.18 [-2.54, -1.83]. One set of draws, Rising Wolf at 30.
- **A leak:** in 200 of 200 Rising Wolf heats the 40 m arm first differs from sight only after a mark was read.
- **Moved, not saved:** new falls at trees nobody had struck rise slightly at 40 m on Rising Wolf (+0.15 [0.01, 0.29]). The net gain already counts them.
- **The tool:** my own reading rule and runner gave the same falls, overtakes and finish times as the saved rows in 28 of 28 tuning heats. The default and no-learning minds equal BASE in 4 of 4 heats. The `src/` change is null by default [read].
- **A list would steer as well [inferred].** Nothing here is evidence for a graph over a plain list.

## 10. The recommendation

**The evidence carries "natural look, read to 40 m". It does not carry "if it can be told from at least 25 m".** The case for a brighter look is also weaker than 80 m suggests, since no look reaches 80 m.

What I would put to the maintainer:

> A natural mark that rivals read to 40 m takes about 2 falls a heat off Rising Wolf (11 to 9), half of it at one tree, and about 0.3 on three other courses. Overtaking does not change. 40 m is the edge of what we could tell on a phone screen. If players can tell it only from 25 m, it still works at normal settings on Rising Wolf, does little elsewhere, and does almost nothing on Battery saver. May we build the natural mark, once a person confirms on a real phone that it can be told at 40 m?

**Conditions for the build**
1. A person confirms 40 m on a phone, in motion. If it fails, make the natural mark stronger or use both looks before shortening the distance.
2. Drawing and reading share one rule, with other trees in the way as well as the ground.
3. The hold's path is repaired first, or Iceberg Lake is named as a known cost. It hurts the sight mind today.

**One measurement that would settle most:** 40 and 60 m with other trees in the way, at two turns, on Rising Wolf and Iceberg Lake. That is the real choice between the looks.

## 11. Not checked

- 60 m on fresh seeds or at two turns; the rule for other trees in the way off Rising Wolf; the repaired hold on any other course.
- The other courses unpaced or at two turns; Numa Woods, Logan Pass and Lake McDonald (read only).
- Marks at 1382 m refused at 80 m (worked out from falls, not raced).
- The camera behind the player, which sees a little differently from the rider's eye; crowns as cones are an approximation.
- Real devices, a real person's eye, a player in the field, pursuit starts, held-out seeds.
- The repository's test suite: no code is handed over.

## 12. For the orchestrator

- **Raced:** 6,372 heats with minds and 800 of the control, plus 428 filled from sight where no piste tree was struck, plus 200 on tuning seeds with the experimenter's tool and about 50 for checks and traces. That is over your guide of 3,000, because the list asked for more. I cut nothing you listed except the 80 m arm without the 1382 m tree, which is worked out and not raced.
- **Interrupted once:** the race job reached its two-hour limit and was resumed from its files. No row was damaged, and every cell has all 100 seeds.
- **Added after seeing results:** the 25 m two-turn check on tuning seeds. The repaired hold was added after the Iceberg trace but before its fresh rows.
- **Seeds used up:** 23191 to 23290, all of them.
