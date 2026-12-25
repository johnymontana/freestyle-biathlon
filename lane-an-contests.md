# Analysis C: can learned payoffs and the shortcut trial change a result?

Two agents did this work, either side of a machine restart. All runs are on `wip/an-contests` (from a19ce3f), seeds 1 to 100 only.
a19ce3f predates the change on `main` that lets a jump clear a crossing animal.

Labels: **[run]** = I ran the command shown. **[data]** = the predecessor's raw races, whose files I checked
(every line parses, no seed missing), analysed again by me with the command shown. **[read]** = from code or another report.

## Outcome

1. **Payoffs: no gain in results found, even when timely.** Applied in the decision itself, a table learned in the heat changes a rider's
   place by -0.02 [-0.12, +0.08] and time by -0.10 s [-0.25, +0.06] (rules 3, 200 paired heats). A table filled in advance from 300 heats is
   no better: +0.11 places [-0.01, +0.22], which leans worse. The tactics go about equally whoever the opponent is.
   The one effect is on contact: with a filled table riders shove about one time less a heat, and under rules 2 a whole field of them falls 0.10 times less
   a rider. Moving the ranking into the query fixes when it is read. It cannot give it something to win.
2. **The shortcut: a real prize, and the trial's veto throws part of it away.** On 8 of 15 forks fewer than 70% of riders get in today. On the four I traced, they land
   from a jump about 15 m before the fork, too far across to reach it. A firm lane from 150 to 175 m out lifts entry from 21-25% to 73-99% on
   Logan Pass, Rising Wolf and Numa Woods. At 30 frames a second a rider sent this way gains 0.28 places [0.12, 0.44] and
   0.70 s [0.43, 0.98] over the same rider without it (three courses, 120 paired heats).
3. **The trial's verdict makes that worse, not better.** Unpaced, riders told to stay lose 1.57 s [1.19, 1.96] and 0.52 places [0.30, 0.73] against being sent (1.31 s at 30 fps)
   anyway. Its predicted saving does not predict the real one (r between -0.22 and 0.31 on eight courses, 1,280 approaches).
4. **No go-or-stay verdict can be worth much.** A judge with perfect hindsight would beat "everyone goes" by 0.17 s on average.
   Only Mount Brown (0.92 s) leaves room for one.

So the gain is in *how to get in*, which is a fact of the course (landing point, side, width). A constant per fork would do it.
By the project's own test, that gain shows good steering, not what a graph database does.

## How to read the figures

- "Split field": four riders have the feature and four do not, then the halves swap on the same seed. Each figure is a rider with the feature minus
  the same rider without it. Heats, not riders, are the unit; intervals are 95%. Negative place and time are better.
- One rider's gain is partly another's loss, so a split-field place figure is not what the whole field would gain.
- Many comparisons were made. An isolated interval that just misses zero is expected by chance.
- In payoff runs called "no Relate", the payoff table is in JavaScript with the same scoring, lag and choice rule as the mind.
  A silent field raced identically to v3 (two courses) and v2 (one course), event for event **[run]** `node check.mjs`.

Commands are run in `<worktrees>/an-contests/scripts/relate/scratch/`. `$D` is
`<scratch>/p1b/an-contests-data`. The saved output of each analysis is in `$D/out/`.
Commands that made the races: `queue.sh`, `queue2.sh`, `$D/queue.log`, `$D/queue2.log`.

## Part 1: payoffs

### 1. Contests in a heat

Control heats, seeds 1-40, five courses, 200 heats per ruleset **[data]** `node contests.mjs silent 3; node contests.mjs silent 2 1; node held.mjs silent-r3-1 silent-r2-1`

| Per rider and heat | rules 3 (v3) | rules 2 (v2) |
|---|---|---|
| Separate contests | 9.3 | 9.6 |
| Repeat meeting, same opponent and context | 4.5 | 4.7 |
| Scored outcomes against a named opponent | 8.8 | 10.5 |
| Payoff rows held at the end, against an opponent | 5.9 | 6.8 |
| ... of which with 2 or more outcomes | 1.8 | 2.3 |
| ... of which with 3 or more outcomes | 0.7 | 0.9 |
| Opponent-contexts where two tactics were tried | 1.7 | 2.0 |
| Contest turns that pass the evidence floor | 29% | 31% |
| Contest turns where the table would pick another tactic | 16% | 17% |

By course, rules 3: contests 8.1 Logan Pass, 10.6 Rising Wolf, 10.9 Lake McDonald, 7.5 Numa Woods, 9.5 Garden Wall.
The rule chose shove in 52% of contests, slingshot 35%, draft 8%, undercut 4%.

Outcomes under the rule, rules 3, on the mind's own score:

| Tactic | n | Mean gain | Spread (sd) | Place won | Place lost |
|---|---|---|---|---|---|
| shove | 4,379 | -0.25 | 0.73 | 12% | 12% |
| slingshot | 6,692 | +0.06 | 0.56 | 15% | 4% |
| draft | 2,411 | +0.02 | 0.71 | 3% | 6% |
| undercut | 582 | -0.07 | 0.43 | 2% | 5% |

The spread of one outcome is about ten times the difference between passing tactics. One to three outcomes a row cannot tell them apart.

### 2. Is there anything to learn?

The fair test is the randomised heats, where the tactic is drawn by lot (rules 3, seeds 1-100, 500 heats) **[data]** `node contests.mjs explore 3`

| Question | Passing (26,679 outcomes) | Contact (14,228 outcomes) |
|---|---|---|
| Share of variance the tactic explains within a context | 0.37% (chance 0.03%, p 0.005) | 2.20% (chance 0.03%, p 0.005) |
| What opponent-and-tactic pairs add beyond both | 0.25% (chance 0.20%, p 0.11) | 0.28% (chance 0.19%, p 0.07) |
| Opponent-specific part, seeds 1-50 against 51-100 | r 0.27 | r 0.19 |

- **Tactics differ a little on average.** Slingshot beats undercut by about 0.08 to 0.11, and settle beats shove by 0.12 to 0.22. That is a fixed rule, not something to learn about a rival.
- **What works against whom is not distinguishable from chance** in passing or contact under rules 3. Under rules 2 (seeds 41-100) passing shows
  nothing (p 0.80). Contact shows a trace (0.52% against 0.27% by chance, p 0.01) that does not repeat between halves of the seeds (r 0.03)
  **[data]** `node contests.mjs explore 2 41`. The script's heading says "seeds 1-100" there; the file holds 41-100.
- **Traits do not predict it.** In the randomised heats no correlation with skill, risk, aggression or mistake rate reaches p < 0.05 (nine riders).
  The control heats show |r| of 0.73 to 0.77 for draft and slingshot with risk and aggression, but there the rule picked the tactic, and the link vanishes when it is drawn by lot.

### 3. Upper bound: a table filled in advance

Rules 3, no Relate, unpaced, seeds 1-40, five courses, 200 paired heats. Tables from seeds 41-100 **[data]**
`node splitstat.mjs $D/split-learn*r3-r3-1-16* $D/split-learn*r3-r3-17-24*`

| Rider with, minus without | Place | Finish (s) | Passes made minus suffered | Falls | Shoves given |
|---|---|---|---|---|---|
| Empty table, learns in the heat | -0.02 [-0.12, 0.08] | -0.10 [-0.25, 0.06] | +0.02 [-0.08, 0.12] | -0.03 [-0.07, 0.02] | -0.12 [-0.21, -0.03] |
| Table from control heats | +0.11 [0.01, 0.21] | +0.16 [0.01, 0.32] | -0.11 [-0.20, -0.01] | -0.02 [-0.06, 0.02] | -1.02 [-1.13, -0.91] |
| Table from randomised heats | +0.11 [-0.01, 0.22] | +0.13 [-0.04, 0.30] | -0.11 [-0.22, 0.00] | +0.03 [-0.03, 0.08] | -1.03 [-1.13, -0.92] |
| Best mean in that table, no exploration | +0.01 [-0.09, 0.11] | -0.02 [-0.20, 0.15] | -0.01 [-0.11, 0.09] | -0.01 [-0.06, 0.04] | -1.11 [-1.23, -0.99] |

- Whole field against payoffs off: finish time -0.09 [-0.27, 0.10], -0.03 [-0.24, 0.18], -0.05 [-0.30, 0.20], -0.08 [-0.31, 0.15] s, in the same order. No change.
- Whole field, falls and passes: the filled tables cost passes (-0.25 to -0.35 a rider, from 8.0), and one of the three lowered falls (-0.05 [-0.09, -0.01]; the others -0.02).
- Rules 2, same design **[data]** `node splitstat.mjs $D/split-learn_table_tried-r2*`: learning in the heat place -0.01 [-0.13, 0.12], finish -0.06 [-0.25, 0.12];
  table +0.13 [-0.02, 0.27], +0.04 [-0.17, 0.25]. **When all eight riders had the table, falls dropped by 0.10 a rider [0.05, 0.15], from 0.73,** with 1.4 fewer shoves
  and 0.40 fewer passes. This is the one result payoffs moved. It comes from shoving less, which a lower shove rate would also give.
- **What a player could see:** riders shove less. A rider shoves 2.7 times a heat, and a filled table removes about one of those. Learning within one heat removes 0.12.
- **The score misleads.** It rates a shove 0.12 to 0.22 worse than settling. Yet a rider who never shoves finishes no better: +0.05 places [-0.15, 0.24].
- **Forcing one tactic, right or wrong, barely matters** (rules 3, 50 paired heats, seeds 1-10) **[data]** `node splitstat.mjs $D/split-always*`: always draft
  +0.02 places [-0.23, 0.26]; always undercut +0.14 [-0.08, 0.36]. "Always slingshot" never differs from the rule, which already slingshots whenever it can.

By course, Rising Wolf leaned better with the tables that were applied without Relate (best mean -0.30 places [-0.55, -0.05]) and Lake McDonald worse
(randomised table +0.40 [0.21, 0.59]). With full minds the randomised table gave +0.09 [-0.17, 0.34] on Rising Wolf (below), so I treat the first as chance.

### 4. Timely but fresh, with full minds

Rules 3, seeds 1-40, 40 paired heats a course. Every rider has a full mind. The payoff table is read in the decision **[run]**
`node mindsplit.mjs fresh 3 30 1 40 logan-pass,rising-wolf,lake-mcdonald`, `node mindsplit.mjs fresh 3 60 1 40 lake-mcdonald`, `node mindsplit.mjs fresh,table:tried-r3 3 unpaced 1 40 rising-wolf`, read with `splitstat.mjs`

| Run | Place | Finish (s) | Falls | Shoves given | Payoff intents a heat |
|---|---|---|---|---|---|
| Fresh, 30 fps, Logan Pass, Rising Wolf, Lake McDonald | -0.09 [-0.22, 0.04] | -0.06 [-0.25, 0.14] | -0.03 [-0.09, 0.02] | -0.06 [-0.19, 0.07] | 8.3 |
| Fresh, 60 fps, Lake McDonald only | +0.09 [-0.09, 0.27] | -0.01 [-0.22, 0.20] | -0.06 [-0.22, 0.10] | -0.33 [-0.62, -0.05] | 36.2 |
| Fresh, unpaced, Rising Wolf | +0.02 [-0.29, 0.33] | +0.08 [-0.39, 0.54] | +0.09 [-0.06, 0.24] | +0.07 [-0.12, 0.26] | 16.0 |
| Filled table, unpaced, Rising Wolf | +0.09 [-0.17, 0.34] | +0.01 [-0.40, 0.41] | +0.03 [-0.09, 0.16] | -0.91 [-1.11, -0.70] | 75.6 |

No advantage shows within one heat. The 30 fps runs lean slightly better: Lake McDonald alone gives -0.17 s [-0.33, -0.01] and -0.07 falls [-0.14, 0.00], Logan Pass -0.18 places [-0.37, 0.02].
I read that as chance: the same course at 60 fps, with more than twice as many payoff choices, shows no gain in place or time, and Logan Pass leaned the other way without Relate (+0.13).
These runs cannot exclude a gain of up to about 0.2 places at 30 fps.

## Part 2: the shortcut

### 5. What a shortcut is worth

Rules 3, v3 riders without minds, seeds 1-20. One rider at a time is changed: 160 rider-races a fork, 15 forks on 14 courses. "Firm lane" holds 6.5 m to the fork's side
from 175 m out, and overrides the aim of a tactic such as a draft **[data]** `node gain.mjs; node oracle.mjs; node worthstat.mjs worth,worth3 firm`

The first four result columns compare the firm lane with what v3 does today. The next three compare it with being held on the piste.

| Course and fork | Entry today -> firm | Rejoin (s) | Finish (s) | Place | Falls in race | Saved against piste at rejoin (s) | Perfect hindsight adds (s) | Riders who lose by going |
|---|---|---|---|---|---|---|---|---|
| numa-woods 1 | 21 -> 99% | -2.84 [-3.24, -2.44] | -1.81 [-2.17, -1.45] | -0.64 [-0.82, -0.46] | +0.20 [-0.06, 0.46] | 3.63 | 0.19 | 3% |
| rising-wolf 0 | 25 -> 99% | -1.53 [-1.96, -1.09] | -0.71 [-1.57, 0.16] | +0.07 [-0.14, 0.29] | +0.06 [-0.13, 0.26] | 1.95 | 0.08 | 10% |
| josephine-bowl 0 | 48 -> 86% | -1.42 [-1.77, -1.07] | -1.42 [-2.07, -0.77] | -0.33 [-0.62, -0.03] | -0.01 [-0.20, 0.17] | 3.00 | 0.16 | 14% |
| iceberg-lake 1 | 68 -> 97% | -0.96 [-1.21, -0.70] | -0.66 [-1.07, -0.24] | -0.22 [-0.45, 0.01] | +0.06 [-0.05, 0.17] | 3.10 | 0.00 | 1% |
| many-glacier 0 | 23 -> 62% | -0.57 [-0.75, -0.38] | -0.46 [-1.00, 0.07] | -0.29 [-0.52, -0.06] | -0.13 [-0.28, 0.01] | 0.78 | 0.16 | 24% |
| hidden-lake 2 | 91 -> 99% | -0.55 [-0.68, -0.41] | -0.50 [-0.66, -0.34] | -0.29 [-0.43, -0.16] | 0.00 [-0.05, 0.05] | 0.97 | 0.04 | 21% |
| hidden-lake 0 | 20 -> 60% | -0.48 [-0.62, -0.33] | -0.27 [-0.64, 0.10] | -0.15 [-0.32, 0.02] | -0.18 [-0.31, -0.05] | 0.48 | 0.10 | 24% |
| piegan-shoulder 0 | 64 -> 86% | -0.44 [-0.71, -0.16] | -0.30 [-0.80, 0.21] | -0.03 [-0.25, 0.19] | 0.00 [-0.19, 0.19] | 1.47 | 0.35 | 19% |
| logan-pass 0 | 21 -> 73% | -0.36 [-0.61, -0.11] | -0.39 [-0.94, 0.16] | -0.11 [-0.34, 0.13] | -0.11 [-0.28, 0.05] | 0.62 | 0.25 | 36% |
| garden-wall 1 | 96 -> 97% | -0.10 [-0.26, 0.05] | +0.15 [-0.43, 0.73] | +0.09 [-0.22, 0.41] | +0.05 [-0.01, 0.11] | 7.67* | 0.03 | 1% |
| lake-mcdonald 0 | 94 -> 94% | -0.06 [-0.18, 0.06] | +0.06 [-0.16, 0.28] | +0.06 [-0.08, 0.19] | -0.11 [-0.25, 0.03] | 3.37 | 0.04 | 9% |
| reynolds-creek 1 | 100 -> 100% | 0.00 [-0.11, 0.12] | -0.08 [-0.31, 0.14] | +0.05 [-0.03, 0.13] | -0.04 [-0.23, 0.15] | 5.63 | 0.02 | 4% |
| bowman-lake 2 | 100 -> 100% | +0.21 [0.05, 0.38] | +0.27 [0.09, 0.45] | +0.03 [-0.07, 0.12] | +0.27 [0.04, 0.50] | 4.85 | 0.14 | 9% |
| mount-brown 1 | 90 -> 99% | +0.53 [0.05, 1.02] | +0.42 [-0.21, 1.05] | +0.02 [-0.18, 0.22] | +0.35 [0.06, 0.64] | 1.91 | 0.92 | 21% |
| two-medicine 2 | 96 -> 100% | +0.54 [0.24, 0.83] | +0.51 [0.21, 0.82] | +0.28 [0.07, 0.50] | -0.01 [-0.23, 0.20] | 3.86 | 0.09 | 6% |

\* Holding a rider on the piste at Garden Wall makes it fall 1.1 times near the fork, so 7.67 overstates the shortcut.

- **Every shortcut saves time on average against the piste** (2.89 s at the rejoin over all, 2.37 s at the finish).
- **The gain over today is where riders miss the entrance.** The rejoin is clearly faster on nine forks: the eight where under 70% get in today, and Hidden Lake 2. Elsewhere, where nine riders in ten already get in, the lane does nothing or harm:
  Two Medicine, Bowman Lake and Mount Brown all get slower at the rejoin.
- **For whom: everyone.** Skill hardly matters: r between skill and saving is -0.23 to +0.17 by fork. Risk matters on some (Rising Wolf r 0.44, Piegan Shoulder 0.41,
  Bowman Lake 0.35). But only one rider on one fork loses on average: Mount Brown, one rider, -0.4 s **[data]** `node forwhom.mjs`.
- **Snow:** a fall in the fork is what turns a saving into a loss (Mount Brown: -4.1 s with a fall, +3.5 s without). Falls there do not track believed ice:
  Reynolds Creek and Bowman Lake have no ice or wells in the fork and the most falls (1.32 and 0.93 a rider); Rising Wolf has ice 0.07 and 0.03 falls.

### 6. Does the trial know?

The trial's own figures at 200 m, from each rider's private map, against what the same rider then saved. Eight courses, seeds 1-20, 1,280 approaches.
Four courses are **[data]**; Piegan Shoulder, Mount Brown, Garden Wall and Iceberg Lake are **[run]** `node knows.mjs piegan-shoulder,mount-brown,garden-wall,iceberg-lake 1 20`.
Read with `node worthstat.mjs worth,worth3 firm; node needs.mjs`

| Course | Told to go | Predicted saving (s of route cost) | Real saving at rejoin (s) | r | Real saving if told to go / stay (s) |
|---|---|---|---|---|---|
| Rising Wolf | 56% | -0.21 | 1.95 | 0.31 | 2.45 / 1.26 |
| Piegan Shoulder | 76% | +0.81 | 1.47 | 0.30 | 1.77 / 0.56 |
| Numa Woods | 63% | +0.26 | 3.63 | 0.12 | 3.83 / 3.41 |
| Logan Pass | 100% | +1.63 | 0.62 | 0.03 | 0.62 / none |
| Garden Wall | 48% | -1.24 | 7.67 | -0.01 | 7.63 / 7.67 |
| Iceberg Lake | 34% | -1.54 | 3.10 | -0.08 | 2.97 / 3.16 |
| Mount Brown | 95% | +1.82 | 1.91 | -0.10 | 1.93 / 0.63 (8 riders) |
| Josephine Bowl | 53% | -0.08 | 3.00 | -0.22 | 2.28 / 3.75 |

Terciles of prediction over all eight: -2.22 predicted saved 3.61 s; 0.61 saved 2.86 s; 2.15 saved 2.28 s. The order is backwards, partly because courses differ.
At 78 m, where the trial asks today, it is no better (pooled r -0.23, against -0.21 at 200 m).
It carries a weak signal on Rising Wolf and Piegan Shoulder. On Mount Brown, where a good "no" would pay most, it says go to 95%.

- **Every group it tells to stay saved time on average by going.** On Piegan Shoulder and Mount Brown that is not certain: +0.56 s [-0.13, 1.25] and +0.63 s [-2.04, 3.30].
- **What moves the verdict:** mostly the rider's risk trait (r with the predicted saving 0.75 to 0.94 on seven of the eight courses),
  through the recovery charge, plus the scar and blocked-lane charge. Riders of one heat disagree in every heat on six courses, in 8 of 20 on Mount Brown, and never on Logan Pass.
- **Which part is wrong: the ice charge.** Riders who got in were charged 1.7 to 4.2 s for ice on the seven icy forks. The charge hardly tracks falls there (r -0.13 to 0.21; three of the seven had no falls at all).
  Without the ice and scar charges the mean is nearer the truth on five of the seven, worse on Mount Brown (4.03 against 1.93 s) and about level on Piegan Shoulder. It still does not rank riders (r -0.14 to 0.16).
- **What it would need to know:** whether *this* rider will fall in *this* fork. Even then hindsight adds at most 0.92 s (Mount Brown), and 0.00 to 0.35 s elsewhere.

### 7. How early, how far across?

Half the field set up early, halves swapped, seeds 1-20, rules 3, 160 rider-races a cell. Riders land 14.7 to 15.5 m before all four forks
**[data]** `node sweepstat.mjs`. I fixed this script: two chunks had raced one setting twice, and its intervals were too narrow.

Entry rate for the firm lane at 5.5 / 6.5 / 7.5 m across:

| Distance out | Logan Pass (today 21%) | Rising Wolf (25%) | Numa Woods (21%) | Many Glacier (19%) |
|---|---|---|---|---|
| 125 m | 62 / 62 / 66 | 91 / 94 / 96 | 99 / 99 / 99 | 41 / 45 / 47 |
| 150 m | 79 / 85 / 87 | 98 / 98 / 99 | 98 / 99 / 99 | 62 / 69 / 69 |
| 175 m | 81 / 81 / 82 | 99 / 99 / 98 | 99 / 99 / 98 | 64 / 71 / 78 |
| 200 m | 92 / 91 / 96 | 96 / 99 / 99 | 99 / 99 / 98 | 66 / 71 / 79 |

- **A lane that yields to tactics (the earlier proxy) is weak:** at any distance it gives 25-30% on Logan Pass, 31-39% on Rising Wolf, 22-29% on Many Glacier and 63-68% on Numa Woods. The draft pulls riders back.
- **Best setting: 150 m and 6.5 m.** No gates missed before the fork (at most +0.01). Falls in the race: -0.02 [-0.13, 0.09], +0.04 [-0.12, 0.21], +0.14 [-0.09, 0.38], -0.07 [-0.19, 0.05].
  Finish: -0.60 [-1.19, -0.01], -1.71 [-2.58, -0.84], -2.60 [-2.99, -2.20], -0.24 [-0.81, 0.33] s. Order as in the table. I picked this from 12 settings on these seeds, so expect a little less.
- **From 200 m riders miss gates:** 0.09 on Rising Wolf, 0.07 on Numa Woods and 0.14 on Many Glacier per rider at 6.5 m. All three intervals exclude zero.
- **A small cost in falls cannot be ruled out.** At 175 m and 6.5 m Rising Wolf showed +0.24 [0.04, 0.44].
- **At 30 frames a second it still works.** Asked for at 200 m, half the verdicts arrived with 174 m or more to go, and nine in ten with 168 m or more.
  Entry was 87-89% on Logan Pass and 98-100% on the other two among riders sent **[data]** `node trialstat.mjs $D/mind-r3-30.jsonl`.

### 8. A rider-level contrast

Full minds, rules 3, seeds 1-40, 40 paired heats a course. "Follows" applies the verdict as a firm lane from 175 m or as holding the piste. "All sent" ignores the verdict
**[data]** `node splitstat.mjs $D/mind-r3-unpaced.jsonl`, `node splitstat.mjs $D/mind-r3-30.jsonl` (arms `firm`, `firmall` and `draw`)

| Rider with, minus no trial | Place | Finish (s) | Falls |
|---|---|---|---|
| **30 fps**, follows, all three | -0.26 [-0.40, -0.13] | -0.45 [-0.65, -0.24] | +0.08 [0.01, 0.16] |
| **30 fps**, all sent, all three | -0.28 [-0.44, -0.12] | -0.70 [-0.98, -0.43] | +0.04 [-0.03, 0.11] |
| 30 fps, follows: Numa / Rising / Logan | -0.31* / -0.37* / -0.11 | -0.83* / -0.55* / +0.05 | +0.01 / +0.16 / +0.08 |
| 30 fps, all sent: Numa / Rising / Logan | -0.66* / -0.19 / +0.02 | -1.66* / -0.45 / -0.01 | +0.07 / +0.08 / -0.03 |
| Unpaced, follows, all three | -0.17 [-0.33, -0.00] | -0.47 [-0.71, -0.23] | +0.04 [-0.02, 0.09] |
| Unpaced, all sent, all three | -0.39 [-0.55, -0.23] | -0.87 [-1.13, -0.61] | +0.00 [-0.07, 0.08] |
| Unpaced, verdict as a lane that yields | -0.05 [-0.18, 0.08] | -0.06 [-0.26, 0.14] | +0.08 [0.03, 0.14] |

\* The interval excludes zero.

- **Logan Pass gains nothing** in either arm, though entries rise by a third of riders. Its shortcut is worth only 0.6 s.
- **The veto alone costs** (same rider, seed and half, following minus sent, for riders told to stay) `node trialstat.mjs $D/mind-r3-unpaced.jsonl`:

| Riders told to stay | n | Place | Finish (s) | Falls |
|---|---|---|---|---|
| Unpaced, Rising Wolf and Numa Woods | 261 | +0.52 [0.30, 0.73] | +1.57 [1.19, 1.96] | -0.09 [-0.23, 0.04] |
| 30 fps, Rising Wolf and Numa Woods | 245 | +0.47 [0.19, 0.75] | +1.31 [0.70, 1.93] | 0.00 [-0.14, 0.13] |

  On Rising Wolf at 30 fps alone the cost is not clear (+0.44 s [-0.54, 1.43]). On Numa Woods unpaced the veto does save 0.26 falls [0.06, 0.46] a rider, and still loses 1.7 s.

## Recommendations

**Payoffs.** Do not expect results from them and do not judge them by results. Two honest choices:
- Keep them for what a player can see: who a rider avoids shoving, and why. Expect about one shove fewer a heat with a table carried over from many heats, about 0.1 within one heat, and no change in place. Falls may drop a little under rules 2.
- Or give the race structure to learn first: riders whose counter to a given tactic truly differs. Test it with `explore` heats before writing any graph code.
  *Not worth building if* the "beyond both" share stays near chance (0.2 to 0.3%) in 500 randomised heats. I estimate it must reach several percent for a few outcomes a row to matter **[estimate]**.

**Shortcut.** Stop using the trial to say no.
- Send every rider with a firm lane from 150 m, 6.5 m to the side, on forks where fewer than about seven riders in ten get in today. Leave the other forks alone.
  Expect about 0.3 places and 0.5 to 0.7 s for one rider against others without it, mostly on Numa Woods and Rising Wolf, at 30 fps as well.
  *Not worth building if* a held-out split field at 30 fps shows less than 0.2 s, or falls rise by more than 0.1 a rider.
- This needs no graph. If the trial must decide something, let it choose *how* (which side of traffic, when to leave the draft) rather than *whether*, and measure against the fixed lane. I have not tested that.
- If a verdict is kept, drop the ice charge and test on Mount Brown, the only fork with room for one.

## Not verified

- **The best lane setting with full minds.** The minded runs used 175 m. 150 m was raced only without Relate. Run: `mindsplit.mjs` with `ahead: 150`, 30 fps, seeds 1-40, Rising Wolf, Numa Woods, Many Glacier, Josephine Bowl.
- **The firm lane at 60 fps.** Queued and withdrawn, since the lock's queue was about an hour long. Run: `node mindsplit.mjs firm,firmall 3 60 1 40 numa-woods,rising-wolf,logan-pass`.
- **Fresh payoffs at 60 fps beyond Lake McDonald**, and a filled table at 30 or 60 fps. Run: `node mindsplit.mjs fresh,table:tried-r3 3 60 1 40 rising-wolf,logan-pass`.
- **Whether Rising Wolf's lean towards the best-mean table is chance.** Run: `node split.mjs learn,greedy:tried-r3 3 41 60 rising-wolf` (the table comes from the same seeds, so it favours the table).
- **What the whole field does when everyone has the firm lane:** passes, bunching at the entrance, total falls. Every shortcut arm here was a split field or one rider. Run: `mindsplit.mjs` with halves `2,3`.
- **The shortcut under rules 2, and the trial's knowledge on the six courses not in the table of question 6.**
- **Learning across many heats** (a career). The filled table stands in for it, pooled over all riders rather than one rider's own record.
- **Anything on held-out seeds, or on current `main`** (animals and jumps changed after a19ce3f). All of this is tuning-seed evidence.
- **How it looks.** I raced heats headless and did not watch a rider set up for a fork.

## Commits on `wip/an-contests`

28c47f6, 8511614, 753086b, 4320046 (predecessor); 23253d0 (`gain.mjs`), 186be96 (`sweepstat.mjs` counts each seed once; `trialstat.mjs`, `held.mjs`), and the last one, which adds `oracle.mjs`.
