**2026-12-23, 14:32 UTC. How #432 will be judged, written down before any held-out seed is raced.**

Nothing has been measured on these seeds. The run starts only after the independent review has no open blocker, so that the judged code is the reviewed code.

**What is judged.** The mind as the game will race it behind `?relate=1` once #432 merges: learned trees on (a rider goes round a tree it struck or saw struck), with payoffs, the shortcut trial and reading marks off (decisions 10, 13 and 15). The control is v2 under rules 2 and v3 under rules 3.

**Seeds.** A fresh block, 1200001 to 1200400. If decision 14 comes into play, the second block is 1200401 to 1200800. No run, test or script has used either. Tuning used seeds 1 to 100 and checks used 20001 to 20999.

**Falls and overtakes against the control (hard marks).**
- 20 cells: Logan Pass, Rising Wolf, Lake McDonald, Garden Wall and Numa Woods, each under rules 2 and rules 3, unpaced and at 30 drawn frames a second, on all 400 seeds.
- A cell passes when the mind's falls a heat are at most 105% of the control's and its overtakes per kilometre at least 95%, each as the mind's mean over the control's mean across the cell's heats. `scripts/relate/marks.mjs` gives the verdict from that ratio alone; no cell is judged by eye.
- 60 frames a second: the same 20 cells on the first 100 seeds must equal the unpaced heats, heat for heat. (Since a turn's record moved to the race worker, 60 frames and unpaced run the same race; work 2 changes that.) If one heat differs there is no verdict, and the 60-frame cells are raced on all 400 seeds and judged like the others.
- A miss follows decision 14 exactly: one or two cells that miss are raced on the second block and judged on all 800 seeds; three or more are a miss outright; both blocks are reported.

**Learned trees on against off (hard mark).**
- The same mind with tree learning switched off, on the first 100 seeds, whole field, same heats otherwise.
- It passes when learning lowers falls a heat on Rising Wolf, with the 95% interval of the paired difference (on minus off, rules 2 and 3 together, 200 heats) wholly below zero, unpaced and again at 30 frames. Falls are all falls in the heat, as `compare.mjs` counts them. The interval is a bootstrap over heats, computed twice by separate code.
- The rule rests on Rising Wolf because it is the one comparison course where riders fall at piste trees many times a heat (about ten in the control). Garden Wall (about 1.5 a heat) and Numa Woods (one heat in forty) are printed with their intervals beside it. From the tuning seeds I expect a small effect on Garden Wall and none on Numa Woods, and the pull request will say what was found either way.
- Overtakes, finish time and place are reported for the same heats. Counts of holds or of rows learned are not evidence and are not used.

**All 14 courses.** Raced on the first 100 seeds at all three pacings with the control, the mind and the mind without tree learning, and reported course by course. The nine courses outside the comparison set are never judged. Two of them, Mount Brown and Iceberg Lake, showed an effect of learning on tuning seeds, so they are worth reading.

**The other hard marks** (a silent mind equals its control; no golden heat moves; frame cost, late turns and committed records at four times slowdown; memory) come from CI and the frames workflow on the same commit.

**If the code moves after the run.** The merged head may differ from the judged commit only by guides, the plan and ledger files and a merge of main, and I then show equal heats on tuning seeds between the two commits. Anything else means a new run on a new block.

**Added 2026-12-23, 17:39 UTC, still before any heat of either block has been raced: how the interval of the on-against-off mark is computed.**
- A pair is one heat raced twice with the same course, seed, rule set and pacing: once with tree learning on, once with it off. Its difference is the falls in the heat with learning on minus the falls with learning off.
- For Rising Wolf, the 200 pairs of rules 2 and rules 3 (the first 100 seeds under each) are one sample at each pacing. The figure reported is their mean.
- The interval is a percentile bootstrap: 10,000 resamples of the 200 pairs, drawn with replacement by a generator with a fixed seed; the mean of each resample; the 2.5th and 97.5th percentiles of those means. The mark holds at a pacing when the upper end is below zero.
- Two workers compute it with separately written code, the second without seeing the first's code or figures. Their means must agree exactly and their interval ends to within 0.05 falls a heat (resampling noise is far smaller). If they disagree, or their upper ends lie on different sides of zero, there is no verdict until the pull request explains the difference.
- Garden Wall and Numa Woods are computed the same way and printed beside Rising Wolf. They are not judged.

**Amended 2026-12-23, 18:16 UTC, still before any heat of either block has been raced: the bootstrap resamples seeds, not single pairs.**
- A seed is raced under rules 2 and under rules 3, and those two pairs share the seed's draw of the field, so they may not be independent of each other. The method must not assume that they are.
- Each of the 10,000 resamples therefore draws 100 seeds with replacement and takes both pairs of every seed drawn (200 pairs a resample, as before). The mean of each resample and the 2.5th and 97.5th percentiles are as written above. This replaces "resamples of the 200 pairs" in the paragraph above and "a bootstrap over heats" in the rule itself.
- Nothing else changes: the same pairs, the same mean, the same two separate computations and the same agreement rule.
- Why now: the independent reviewer of outcomes computed its intervals this way on its own seeds, which showed me the assumption in my wording.

---
_Generated by [Claude Code](https://claude.ai/code)_
