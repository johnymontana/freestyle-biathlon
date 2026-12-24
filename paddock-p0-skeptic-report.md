# Skeptic's report: the news experiment of work 4

## 1. Outcome
**Six claims: 3 hold, 3 hold with a caveat, 0 not supported, 0 refuted.** The reading that feelings or a chain earn something of their own is refuted.

- **Build on:** telling riders of struck trees saves about 3 falls a heat on Rising Wolf. It survives a slow device's delays and costs no overtakes.
- **Do not build on feelings or chains.** One plain shout to every rider within **300 m** does the same: `news-mixed-chain` minus that shout is **-0.06 falls [-0.17, 0.06]**. The shout also publishes about half the rows, stands long delays better, and does better when only half the field takes part.
- **No result here needs a graph.** What a graph adds is a reason path, and nothing in falls, time or place.
- **It is one course, mostly two trees.** Mount Brown and Iceberg Lake gain about 0.2 a heat.
- **For #432:** on Iceberg Lake the *hold* steers riders into the neighbouring tree. I showed this by removing the hold.

Figures are **[run]** by me unless marked. "Pooled" averages rules 2 and 3 for each seed first. Brackets are 95% bootstrap intervals over seeds. Minus means fewer falls a heat.

## 2. What changed
Nothing. HEAD `d18edc4`, BASE `53fa118` (the merge base agrees). `git status --short` is empty and both scratch worktrees are removed.

## 3. Verdicts

| Claim | Verdict | Theirs (seeds 1-100) | Mine (fresh) |
| --- | --- | --- | --- |
| 1. Telling saves ~3 falls on Rising Wolf | **holds** | at 30: all -3.34, chain -3.10, near200 -2.69. Unpaced: -3.38, -3.13, -2.77 | at 30, 100 seeds: **-3.23 [-3.56, -2.91], -3.11 [-3.45, -2.78], -2.71 [-3.00, -2.42]**. Unpaced, 50 seeds: -3.32 [-3.67, -2.97], -3.14 [-3.52, -2.76], -2.92 [-3.23, -2.61] |
| 1b. `news-sight` is the game's mind | **holds** | 596 of 600 heats | all four exceptions traced to rounding |
| 2. `mixed-chain` beats near200 | **holds with a caveat** | -0.41 at 30, -0.36 unpaced | at 30: -0.41 [-0.56, -0.25]. Unpaced, 50 seeds: -0.22 [-0.45, 0.02], could not tell. **Fully explained by reach** |
| 3. Little or nothing on other courses | **holds with a caveat** | Mount Brown -0.26, Iceberg -0.18 (chain) | -0.21 [-0.33, -0.10], -0.16 [-0.27, -0.06]. Garden Wall's small gain did not repeat in the one cell I raced |
| 4. It survives delay | **holds**, for the shout better than for the chain | chain keeps about 0.85 at 1.4 s a hop | at 2 s: chain 0.69, near200 0.88, near300 0.86 |
| 5. Hard marks hold | **holds with a caveat** | no cell over a line | none over in the cells I raced. I raced only 5 of the 20 judged cells (Rising Wolf, all four; Garden Wall, one) |

Written beforehand as refuting: for 1, an interval that includes zero or leaves out their figure; for 2, an interval that includes zero, or a reach-matched plain rule within 0.3; for 5, a cell outside a mark, or "clean" overtakes wholly below 0.95. The second condition of claim 2 was met, so the gain is real but its explanation is not feelings.

**Their rows.** My own sums from the saved rows give the same means for every figure I compared (Rising Wolf, Garden Wall, Mount Brown, Iceberg Lake).

### Item 1: the headline and `news-sight`
- Both halves of my seeds agree (chain -3.20 and -3.02), and so do the rule sets (-3.16 and -3.06). 96 of 100 seeds gain. Without the three best seeds it is -2.98.
- **The odd heats:** I traced all four (Rising Wolf rules 2 unpaced, seeds 45, 75, 100; Garden Wall rules 2 at 30, seed 77). The graph stores a tree's place to the millimetre and the stand-in keeps the full number. The first steering difference is 0.00003 to 0.0002. With the stand-in's rows rounded to the millimetre, every tick equals the mind in all four. Their guess is now shown.

### Item 2: does anything need a graph?
**(a)** Yes, `mixed-chain` minus `near200`, named in advance, is below zero at 30: -0.41 [-0.56, -0.25].

**(b)** Nothing is left once reach is matched. I chose R on tuning seeds 1-12 by riders told, not by falls: 300 m. (I had planned seeds 1-20.) On my block at 30:

| | near200 | **near300** | mixed-chain | all |
| --- | --- | --- | --- | --- |
| Passages at an unseen struck tree that had been told | 82% | **93%** | 93% | 97% |
| In force 60 m before the tree | 73% | **84%** | 83% | 89% |
| Strike to in force, median | 0.62 s | **0.64 s** | 0.86 s | 0.65 s |
| Falls against sight | -2.71 | **-3.06 [-3.38, -2.74]** | -3.11 | -3.23 |

- Chain minus near300: rules 2 -0.04 [-0.18, 0.11]; rules 3 -0.07 [-0.23, 0.09]; mean finish 0.00 s [-0.03, 0.04].
- near300 minus near200 is -0.35 [-0.48, -0.22]. A hundred metres more of shouting is worth what feelings plus seven hops are worth.
- near300 published about 16 rows a heat and the chain 29 (24 tuning heats).
- near300 was not raced unpaced.

**(c) What a composed graph could add.** Only the reason path, and answers for the screen.
- *Would the path be true of the stand-in?* Yes, for the news that armed the hold. The stand-in keeps the whole chain of the earliest usable message. Example (seed 23297, rules 2): 06 strikes the tree at 1669 m at 78.9 s; news goes 06, 09, 02, 12; rider 12 goes round.
- 44% of trees gone round under the chain rule came by more than one hop.
- *Two limits.* The path tells how the news came, not why the rider was saved: a shout would have reached about as many. And the first teller had itself struck the tree in only about half the cases (1,171 against 1,276 that only saw it), so the text must separate "saw" from "struck".
- Under the simple shout every path has one hop. **The chain exists because the rule withholds the direct message.**

### Item 3: one course, a few trees
Rising Wolf at 30, tree falls against sight, by tree:

| | 1129 m | 1382 m | 1654 m | 1669 m | All falls without 1382 and 1669 |
| --- | --- | --- | --- | --- | --- |
| near200 | -0.38 | -1.23 | +0.04 | -1.09 | **-0.38 [-0.62, -0.15]** (14% left) |
| near300 | -0.50 | -1.23 | +0.06 | -1.32 | -0.51 [-0.77, -0.26] (17%) |
| mixed-chain | -0.47 | -1.18 | +0.01 | -1.42 | **-0.52 [-0.77, -0.28]** (17%) |

Other courses, all falls against sight (at 30, 50 seeds, rules pooled; Garden Wall is rules 2 unpaced, 100 seeds):

| | near200 | near300 | mixed-chain | all |
| --- | --- | --- | --- | --- |
| Mount Brown | -0.16 [-0.27, -0.07] | -0.25 [-0.37, -0.14] | -0.21 [-0.33, -0.10] | -0.24 [-0.37, -0.12] |
| Iceberg Lake | -0.07 [-0.14, 0.00] | -0.15 [-0.25, -0.05] | -0.16 [-0.27, -0.06] | -0.24 [-0.38, -0.12] |
| Garden Wall | +0.03 [-0.09, 0.15] | - | +0.01 [-0.09, 0.11] | 0.00 [-0.10, 0.10] |

- Their figure for the chain in that Garden Wall cell was -0.21 [-0.35, -0.07], outside my interval. Do not quote a Garden Wall gain from it.
- **The honest sentence:** "Telling removes about three falls a heat on Rising Wolf, five sixths of them at two trees that are struck again and again. It removes about a fifth of a fall on Mount Brown and Iceberg Lake, at one tree each, and nothing dependable elsewhere."

### Item 4: time
**What the model applies [read, `news.mjs`, `minds.js`, `scheduler.js`; checked in traced heats]:**
1. Strike to the teller's next turn: 0 to 0.27 s. A turn came every 16 ticks at 30.
2. A fixed 12 ticks (0.2 s) from that turn's start, for each hop.
3. The wait for the hearer's next turn: 0 to 0.27 s.
4. 12 more ticks before the decision acts. The hold then steers only from 60 m before the tree.

In three heats checked tick by tick no told rider read news less than 12 ticks after the strike, and heats were identical until a told rider steered. In all fresh heats no turn was read or recorded off its tick.

Rising Wolf at 30, 50 seeds, pooled. The delay is for each hop, from the start of the teller's turn. Falls against sight, and the share of the gain left:

| Delay | near200 | near300 | mixed-chain |
| --- | --- | --- | --- |
| 0.2 s (as raced) | -2.65 | -3.12 | -3.20 |
| 0.5 s | -2.50 (94%) | - | -2.96 (92%) |
| 1 s | -2.42 (91%) | - | -2.76 (86%) |
| 2 s | -2.33 (88%) | -2.69 (86%) | -2.21 (69%) |
| 4 s (added later) | -1.44 (54%) | -1.93 (62%) | **-1.03 (32%)** |
| Two turns a second, against sight at that rate | -2.92 | - | -3.17 |

- **Half the gain is gone at about 3 s a hop for the chain** (interpolated) and just past 4 s for near200 (inferred). For near300 it is beyond 4 s.
- With long delays the chain is *worse* than the shout: +0.48 [0.16, 0.83] against near300 at 2 s, +0.90 [0.61, 1.19] at 4 s.
- Battery saver's two turns a second costs little.
- This is delay only. Turns lost on a slow device were not modelled.

**Rows in one turn** (tuning seeds 1-10, both rules, 20 heats a rule, about 46,500 turns each):

| | Turns reading more than 2 rows | Of turns with any mail | Most read | Most published |
| --- | --- | --- | --- | --- |
| near200 | 0.29% | 20% | 6 | 2 |
| near300 | 0.32% | 21% | 7 | 2 |
| mixed-chain | 0.24% | 12% | 10 | 2 |

No turn in those heats published more than 2. Over 200 fresh heats the chain's most was 3 published, 9 links and 10 read. The rare burst of 6 to 10 rows is what a slow device must batch.

### Item 5: hard marks and passes
Ratios to the control. "Clean" leaves out passes where either rider fell or missed in the 5 s before; I count a fall or a missed shot, as `compare.mjs` does, not a missed gate.

| Rising Wolf at 30, 100 seeds | Falls | Overtakes | Clean overtakes |
| --- | --- | --- | --- |
| rules 2: sight | 0.931 | 0.993 [0.968, 1.018] | 0.990 [0.962, 1.018] |
| rules 2: near200 | 0.706 | 0.990 [0.964, 1.017] | 1.015 [0.985, 1.046] |
| rules 2: near300 | 0.680 | 0.994 [0.967, 1.021] | 1.022 [0.993, 1.053] |
| rules 2: chain | 0.677 | 0.990 [0.963, 1.018] | 1.021 [0.991, 1.052] |
| rules 2: all | 0.668 | 0.993 [0.966, 1.021] | 1.022 [0.993, 1.054] |
| rules 3: sight | 0.927 | 1.015 [0.993, 1.036] | 1.025 [1.004, 1.047] |
| rules 3: near200 | 0.709 | 1.005 [0.982, 1.030] | 1.035 [1.009, 1.062] |
| rules 3: near300 | 0.677 | 1.009 [0.985, 1.035] | 1.040 [1.015, 1.067] |
| rules 3: chain | 0.671 | 1.006 [0.983, 1.031] | 1.037 [1.012, 1.063] |
| rules 3: all | 0.659 | 1.009 [0.985, 1.035] | 1.040 [1.014, 1.066] |

- **The worry does not show here.** Passes handed over by falls drop a little and passes between riders on their feet rise by the same amount. Leaving out passes within 5 s on *either* side of a mistake gives 1.04 to 1.05.
- Lowest overtakes ratio I raced: near200, rules 2, unpaced, 0.976 [0.938, 1.017] (50 seeds).
- **Garden Wall, rules 2, unpaced, 100 fresh seeds:** sight **0.944 [0.869, 1.028]**, near200 0.953 [0.875, 1.038], chain 0.947 [0.870, 1.030], all 0.944 [0.869, 1.026]. That is 340 falls for sight against 360 for the control. The tuning-seed 1.063 did not repeat. It is still a noisy cell, and close enough to 1.05 that the later hold fixes or re-baked lines could matter.

### Item 6: half the field
Half the riders tell and listen, half do neither, halves swapped (Rising Wolf at 30, 50 seeds, pooled, a rider):

| | mixed-chain | near300 |
| --- | --- | --- |
| Listeners minus others: falls | -0.24 [-0.31, -0.18] | **-0.37 [-0.45, -0.30]** |
| finish time, s | -0.50 [-0.71, -0.29] | -0.71 [-0.91, -0.52] |
| place | -0.25 [-0.41, -0.10] | -0.30 [-0.46, -0.15] |
| Others against themselves in an all-sight heat: falls | +0.03 [-0.01, 0.07] | +0.04 [0.00, 0.09] |
| the same: finish time, s | +0.07 [-0.04, 0.18] | +0.05 [-0.10, 0.20] |
| the same: place | +0.13 [0.05, 0.20] | +0.15 [0.07, 0.23] |

- The others lose about 0.15 of a place, which is only what the listeners gain. They are not clearly slower.
- The chain loses more here because relays are missing. Their larger chain figures (-0.37 falls, -0.68 s) had deaf riders still telling.
- **Would a player notice?** Not from places: a third of a place is invisible in one heat. No heat had a player, so this is a reading. What would show is at the two trees. Three rules 3 heats, falls at 1382 m and 1669 m together:
  - seed 23291: 6 under sight, 2 under near300;
  - seed 23310: 4, then 2;
  - seed 23350: 8, then 2, with 18 trees gone round.

  One rider hits each tree and the rest swing round it, where today a pile forms. Without a caption or a mark, a player sees better skiing and not that anyone was told.

### Item 7: the other paddock reads (my reading)

| Read | What these results support |
| --- | --- |
| `whoKnows` | Closest to the telling that works: "who is short of this tree and has not been told?" It could save vain deliveries. No falls, since telling everyone is as good or better |
| `tipChain` | The reason on screen. Decides nothing. Mostly one hop under a plain shout |
| `playerBlind` | Best honest use on screen: warn the player of a tree rivals know. Untested; needs a heat with a player |
| `crewKnowledge` | No use for deciding: telling crew only had 37% of the gain [read]. A results-card line at most |
| `feudTriangles` | None. Leaving out resented riders only costs falls |
| `disputed` | None. No false news exists in these heats |

## 4. The addendum (Mount Brown and Iceberg Lake)
**1. Where does the chain earn anything that telling everyone does not?** Nowhere I measured. Chain minus `news-all` in falls:
- Rising Wolf +0.13 [0.03, 0.23]
- Mount Brown +0.03 [0.00, 0.07]
- Iceberg Lake +0.08 [0.02, 0.16]

It never beats all, and it matches near300: Mount Brown +0.04 [0.01, 0.08], Iceberg -0.01 [-0.05, 0.03]. "Worse than all" holds, at a smaller size on Mount Brown. The one thing it has is a longer path to show.

**2. The shift on Iceberg Lake is the hold, not the telling. Shown.**
- The three trees stand almost in line, at offsets 7.20 m (1746 m), 7.50 m (1768 m) and 8.44 m (1794 m). The hold aims 2.2 m inside the last, at 6.24 m; the other side lies beyond the 9.3 m edge. It starts 60 m before, so the rider crosses the line of the other two. `heldSteer` looks only at trees it holds.
- *Traced, seed 23292, rules 3, rider 09, told.* The policy keeps it near x = 8.8, clear of 1768 m. The hold steers it to 7.36 at 1767 m, and it falls there. With only that rider's hold on 1794 m removed, it passes 1768 m and falls at 1794 m.
- *Same under sight, nobody told:* seed 23291, rules 3, rider 11.
- *Repeated.* Chain: **12 of 12** sampled falls at the neighbours vanish without the hold, and all 12 riders then hit 1794 m. Sight: **8 of all 12** do the same; the other 4 hit the neighbour either way.
- So the hold swaps one fall for another here. Telling only makes more riders hold.
- **For #432:** `src/rivals/holds.js` is unchanged between BASE and `a85a87d`, the branch head I fetched [read], so the fault should still be there. I raced only BASE's hold. A fix would check the chosen side against other known or visible trees on the way.

**3. Yes, I could recompute the falls-by-tree table** from events I raced (50 fresh seeds, falls a heat). The pattern repeats:

| Iceberg Lake | Control | Sight | Chain | All | Chain minus sight |
| --- | --- | --- | --- | --- | --- |
| 1746 m | 0.01 | 0.02 | 0.05 | 0.09 | +0.03 [-0.01, 0.07] |
| 1768 m | 0.02 | 0.10 | 0.42 | 0.50 | +0.32 [0.22, 0.43] |
| 1794 m | 1.87 | 1.67 | 1.15 | 0.94 | -0.52 [-0.67, -0.38] |

About two thirds of what is saved at 1794 m comes back at the neighbours (they had 78% for the chain). Mount Brown, 1990 m: 1.11, 0.80, 0.60, 0.57.

## 5. Simpler explanations tested
- **Chance:** sight with every rider's draws replaced when news first took force: -0.28 [-0.79, 0.21] and 0.00 [-0.52, 0.49]. Chain minus their average: -3.06 [-3.49, -2.60]. Not chance.
- **Fork trap:** counting only falls on the piste gives the same differences on Rising Wolf (-2.71, -3.06, -3.11).
- **How many, not who:** this explains all of the chain's gain over the shout.
- **Gone at 30:** no.

**Harness.** No fault that touches a claim. Default control and mind at BASE equal their saved rows in 4 of 4 heats I compared; the first worker reports 24 of 24 [read]. The swapped halves were opposite and no rider of the off half was told.

## 6. Not checked
- Near300 unpaced, on Garden Wall, or shuffled variants of anything.
- Logan Pass, Lake McDonald, Numa Woods; Garden Wall at 30 or under rules 3; Mount Brown and Iceberg Lake unpaced.
- `friends`, `crew`, `soon`, `open`, `again` on fresh seeds.
- A player in the heat, a pursuit start, lost turns, engine time, a browser.
- The later hold fixes, or the re-baked lines. Differences near 0.1 to 0.2 falls (Mount Brown, Iceberg Lake, Garden Wall) are small enough for either to change them.
- `pnpm test` and the experiment's own tests: I did not run them, or mutate its code to see them fail.

## 7. For the orchestrator
- **Wording I would accept:** "Riders who tell everyone within 300 m of a struck tree have about three fewer falls a heat on Rising Wolf. Who is a friend, and passing news on, add nothing measurable."
- **The question for the maintainer** is not "which feelings rule" but: is a reason path on screen worth a graph that lives through the heat, when one plain shout races as well or better? If feelings must decide who is told, say openly that this is for the story and gains no falls.
- **Fix the hold first.** It helps today's mind without any news, and it limits what news can earn on Iceberg Lake.
- **One measurement that would settle most:** near300 with the corrected hold and re-baked lines, on Rising Wolf, Mount Brown and Iceberg Lake.
- **Changes to my plan after seeing results:** the 4 s delay, near300 at 2 s, and near300 on the two small courses. Adding `news-all` there answered your later message.
- **Seeds used up:** 23291 to 23390 (23341 and above only on Rising Wolf at 30 and Garden Wall). 5,300 fresh heats, 4,700 with minds. That exceeds the brief's guide of about 3,000. Bootstrap 20,000 draws, generator start 20261223.
