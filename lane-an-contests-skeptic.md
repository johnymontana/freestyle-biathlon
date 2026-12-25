# Skeptic on analysis C: learned payoffs and the shortcut trial

Verification seeds 20401 to 20460, plus seed 20500 for one smoke run. Everything ran on `wip/sk-contests`, from `wip/an-contests` at 4a21240 (base a19ce3f, older than current `main`).
Labels: **[run]** I raced it. **[data]** I re-read the analyst's race files. **[read]** from code. Unless a line says otherwise, splits are "a rider with the feature minus the same rider without it", heats are the unit, and intervals are 95%.

## Outcome

- **The two design conclusions stand on fresh seeds.** Payoffs win no place or time, even when timely. The trial's "stay" costs time, and a fixed firm lane does better.
- **The shortcut advice has a cost the analyst understates: falls.** With all eight riders sent, falls rise by 0.12 a rider [0.06, 0.18], from 0.72. In the split field with full minds at 30 fps they rise by 0.11 [0.01, 0.22]. The analyst's own stop rule was "falls rise by more than 0.1 a rider". Settle that before building.
- **The "without" rider in the shortcut split is not today's rider.** He enters 38 to 45% of the time, not about 20%, because sent riders pull others in with them.
- **"What works against whom is chance" is too strong for contact.** There is a small pattern that repeats on fresh seeds. It is too small to win anything.
- **The report's figures match the files.** I found no wrong headline number, and three small labelling slips (below).

## 1. Payoffs, applied in the decision, win no place or time: HOLDS

Rules 3, unpaced, no Relate, five courses, 40 seeds, 200 paired heats **[run]**
`node split.mjs learn,table:tried-r3,greedy:tried-r3 3 20401 40` and `node split.mjs own:own-r3,pair:own-r3,never:shove 3 20401 40`, read with `splitstat.mjs`

| Rider with, minus without | Place, analyst | Place, mine | Finish (s), analyst | Finish (s), mine |
|---|---|---|---|---|
| Learns in the heat | -0.02 [-0.12, 0.08] | +0.02 [-0.08, 0.12] | -0.10 [-0.25, 0.06] | +0.06 [-0.09, 0.20] |
| Table from randomised heats | +0.11 [-0.01, 0.22] | -0.03 [-0.14, 0.09] | +0.13 [-0.04, 0.30] | -0.04 [-0.21, 0.13] |
| Best mean in that table | +0.01 [-0.09, 0.11] | -0.04 [-0.14, 0.06] | -0.02 [-0.20, 0.15] | -0.07 [-0.23, 0.10] |
| Best mean in the rider's **own** record (new) | | +0.06 [-0.05, 0.16] | | +0.01 [-0.16, 0.18] |
| Own record against this opponent (new) | | +0.03 [-0.08, 0.14] | | -0.00 [-0.18, 0.17] |
| Never shoves | +0.05 [-0.15, 0.24] (50 heats) | -0.06 [-0.15, 0.04] (200 heats) | -0.02 | -0.06 [-0.21, 0.10] |

- **The null is tight.** Both seed blocks together (400 heats) give -0.00 places [-0.07, 0.06] and -0.02 s [-0.12, 0.08] for learning in the heat (bootstrap over seeds, `sk-boot.mjs`). A gain of 0.1 places is excluded.
- **I closed a hole.** The analyst's "upper bound" pooled all riders into one table, but a mind learns only from its own races. Tables built per rider win nothing either.
- The filled table's lean towards worse places did not repeat. Treat it as chance.
- The loss of shoves repeats: -0.96 to -1.16 a rider with a filled table. Learning in the heat gives -0.07 [-0.16, 0.02].
- **Falls are the one open thread.** The best-mean table lowered falls by 0.07 [0.02, 0.13] on my seeds, and by 0.04 [0.01, 0.08] over both blocks. The randomised table did not (-0.01 [-0.05, 0.02] over both), nor did whole fields under rules 3.
- **Lake McDonald leans the same way in both blocks for learning in the heat:** -0.14 s [-0.23, -0.04] and -0.11 falls [-0.20, -0.03]. It is one course of five, picked after the fact. The analyst calls its minded result there chance; "unproven" is fairer.
- **At 30 fps the feature was barely exercised.** The analyst's minded runs made 8.3 payoff choices a heat at 30 fps, and 2.3 on Rising Wolf, against 16.0 unpaced there **[data]**. The null at 30 fps is weak on its own. The unpaced null carries the claim.

## 2. What works against whom is indistinguishable from chance: HOLDS WITH A CAVEAT

Randomised heats, rules 3 **[run]** `node record.mjs explore 3 20401 60`, `node sk-inter.mjs`, `node sk-carry.mjs` (analyst's seeds 1-100 against mine)

| Share of variance beyond context, tactic and person | Analyst's seeds | Mine | r between the two blocks |
|---|---|---|---|
| Passing, by opponent | 0.25% (chance 0.20%), p 0.15 | 0.36% (0.32%), p 0.27 | 0.15, 27 cells |
| Contact, by opponent | 0.28% (0.19%), p 0.05 | 0.46% (0.31%), p 0.045 | **0.74**, 9 opponents |
| Passing, by the rider's own identity (not tested by the analyst) | 0.26% (0.20%), p 0.11 | 0.50% (0.33%), p 0.01 | 0.40, 27 cells |
| Contact, by the rider's own identity (not tested by the analyst) | 0.23% (0.12%), p 0.01 | 0.32% (0.19%), p 0.055 | **0.75**, 6 riders |

- Passing by opponent is chance, as claimed.
- Contact is not pure chance. Shoving rider-06 goes worse than average and shoving rider-12 better, in both blocks. rider-06 is himself the best shover in both.
- **It is tiny.** The largest cell is about 0.04 of gain against a spread of 0.66 for one outcome. A rider would need hundreds of outcomes to see it, and holds one to three.
- The p-values treat outcomes in one heat as independent, so they lean towards finding something. The repeat across blocks is the better evidence.
- The conclusion (the cast needs structure before learning can pay) stands.

## 3. A firm lane wins places and time at 30 fps: HOLDS WITH A CAVEAT (falls, and what "without" means)

Full minds, rules 3, 30 fps, 175 m and 6.5 m, 40 seeds a course **[run]** `node mindsplit.mjs firm,firmall 3 30 20401 40 numa-woods,rising-wolf`

| All sent, minus no trial | Analyst | Mine |
|---|---|---|
| Numa Woods, place / finish / falls | -0.66* / -1.66 s* / +0.07 | -0.74* / -1.69 s* / **+0.17 [0.06, 0.30]** |
| Rising Wolf, place / finish / falls | -0.19 / -0.45 s / +0.08 | -0.51* / -0.63 s* / +0.05 |
| Both, place | | -0.62 [-0.78, -0.46] |
| Both, finish | | -1.16 s [-1.45, -0.87] |
| Both, falls | | **+0.11 [0.01, 0.22]** |

\* The interval excludes zero. I did not rerun Logan Pass with minds, where the analyst found no gain. The analyst's -0.28 places and -0.70 s average that course in.

- **Falls.** Both blocks together give +0.09 [0.02, 0.17] on these two courses. The analyst wrote +0.04 [-0.03, 0.11] with Logan Pass included.
- **Spill-over the report does not mention.** In the analyst's own 30 fps files the riders *without* the lane entered 45% of the time (Logan Pass 54%, Rising Wolf 51%, Numa Woods 32%), against 19 to 25% today **[data]** `node sk-boot.mjs`. Mine: 43%. So the split understates the gain over today, and partly explains "Logan Pass gains nothing". Read these figures as "sent against dragged along".
- **Side effect not reported.** Sent riders shove more: +0.28 a heat in the analyst's data and +0.26 in mine, mostly on Rising Wolf (+0.6 to +0.7).

One rider changed at a time, no Relate, 20 seeds **[run]** `node worth.mjs logan-pass,rising-wolf,numa-woods,mount-brown,josephine-bowl,iceberg-lake 20401 20; node gain.mjs`

| Fork | Entry today to firm, analyst | Entry, mine | Rejoin (s), analyst | Rejoin (s), mine |
|---|---|---|---|---|
| Numa Woods | 21 to 99% | 22 to 97% | -2.84 | -3.02 [-3.41, -2.62] |
| Rising Wolf | 25 to 99% | **43** to 97% | -1.53 | -1.31 [-1.59, -1.03] |
| Josephine Bowl | 48 to 86% | 42 to 76% | -1.42 | -1.58 [-2.09, -1.06] |
| Iceberg Lake | 68 to 97% | 73 to 99% | -0.96 | -1.09 [-1.48, -0.69] |
| Logan Pass | 21 to 73% | 21 to 68% | -0.36 | -0.37 [-0.58, -0.16] |
| Mount Brown | 90 to 99% | 88 to 98% | +0.53 | +0.79 [0.31, 1.26], falls +0.59 [0.34, 0.85] |

Leaving Mount Brown out of the lane is right. A cut at "seven in ten" is fragile: Iceberg Lake falls on either side of it by seed block, and gains in both.

## 4. If every rider gets the lane (the design as recommended): NEW, the analyst listed it as not verified

Firm lane at 150 m and 6.5 m for all eight, against today's race of the same seed, no Relate, 40 seeds a course **[run]** `node sk-whole.mjs numa-woods,rising-wolf,logan-pass,many-glacier 20401 40`

| Course | Entry | Finish, mean rider (s) | Falls a rider |
|---|---|---|---|
| Numa Woods | 19 to 98% | -2.48 [-2.87, -2.09] | +0.06 [-0.03, 0.14] |
| Rising Wolf | 37 to 100% | -1.58 [-2.10, -1.05] | +0.16 [0.00, 0.33] |
| Logan Pass | 21 to 98% | -0.43 [-0.83, -0.03] | +0.14 [0.03, 0.26] |
| Many Glacier | 18 to 86% | -0.97 [-1.29, -0.65] | +0.11 [0.00, 0.22] |
| All | 24 to 95% | -1.36 [-1.60, -1.13] | **+0.12 [0.06, 0.18]** |

- The whole field gets faster. Passes do not change clearly (-0.13 [-0.42, 0.16]), and missed gates before the fork rise by 0.01.
- Falls go from 0.72 to 0.84 a rider. Only about 0.03 of that is near or in the fork, so most of it comes elsewhere in the race. I did not find out why.
- When everyone goes, nobody gains places. A whole-field comparison will show time and falls only.

## 5. The trial's "stay" costs time, and its price does not rank riders: HOLDS

- **Following against being sent, riders told to stay**, 30 fps, Rising Wolf and Numa Woods **[run]** `node trialstat.mjs`: +1.33 s [0.81, 1.84] and +0.53 places [0.29, 0.78] (n = 268). Analyst: +1.31 s and +0.47. Rising Wolf alone, unclear in the analyst's run, now shows +0.87 s [0.06, 1.68].
- **A weakness in the analyst's question 6, now closed.** The price came from a heat with minds, but the "real saving" came from a different heat without minds. That alone could hide a link. I priced the fork, then sent or held the same riders in the same minded heat, unpaced, 20 seeds **[run]** `PRICE=1 node mindsplit.mjs firmall,stayall 3 unpaced 20401 20 rising-wolf,numa-woods; node sk-priced.mjs`

| Same heat | r, price with saving at rejoin | r, with finish | Told to go saves (rejoin) | Told to stay saves by going (rejoin) |
|---|---|---|---|---|
| Rising Wolf | 0.34 (analyst 0.31) | 0.08 | 3.06 s | 2.18 s [1.73, 2.62] |
| Numa Woods | 0.09 (analyst 0.12) | -0.05 | 3.57 s | 3.16 s [2.62, 3.71] |

  95 to 97% of riders told to stay were better off going. The weak signal on Rising Wolf is real, and still never makes "stay" right.
- "Does not predict" is fair at the finish. At the rejoin, Rising Wolf (and in the analyst's data Piegan Shoulder) shows a weak link. The pooled negative r mixes courses and says nothing about the trial.

## 6. No go-or-stay verdict can be worth much: HOLDS WITH A CAVEAT

- Perfect hindsight at the rejoin adds 0.22 s over my six forks: Mount Brown 0.70, Josephine Bowl 0.26, Logan Pass 0.24, Numa Woods 0.08, Rising Wolf 0.05, Iceberg Lake 0.00 **[run]** `node oracle.mjs`. Analyst: 0.17 over fifteen forks, Mount Brown 0.92. In the same minded heats it adds 0.02 s.
- **Caveat 1: the bound is for time at the rejoin only.** At the finish, hindsight "adds" up to 1.7 s, but that is mostly race noise nobody could foresee. Falls are not bounded at all.
- **Caveat 2: it compares only "firm lane" with "held on the piste".** On Mount Brown, Two Medicine and Bowman Lake today's behaviour beats the firm lane. Choosing between those two has a rejoin ceiling of 1.13 to 1.37 s on Mount Brown and 0.85 s on Two Medicine. A fixed list of forks collects most of the average part.

## Checks on the report and the scripts

- Rows in every result file: no missing seed and no doubled seed in any figure used. The doubled Rising Wolf and Logan Pass sweep rows are merged correctly by `sweepstat.mjs`.
- I compared the headline figures and tables with the saved outputs in `an-contests-data/out/` and they agree. My own bootstrap of the payoff and minded split files gives the same means and nearly the same intervals.
- Arms do what they say **[read]**: halves are true complements, the off riders have only the named feature off, sent riders get the lane and held riders the piste.
- Slips, none of which changes a conclusion:
  - Section 7 says seeds 1-20 and 160 rider-races a cell. The yielding-lane rows and "today" for Numa Woods and Many Glacier use seeds 1-40 (320).
  - Section 6 says "what the same rider then saved". It was a different heat (see 5).
  - `knows.mjs` says in its comment that it races the riders early and held. It does not.

## What I would change in the design

1. Build the fixed lane, and make falls a hard mark for it. Find out where the extra 0.12 falls come from first.
2. Judge it against today's race with the whole field, not only a split field.
3. Do not build payoffs for results. Judge them by contact.

## Not verified

- Payoffs under rules 2, including the drop of 0.10 falls a rider with a whole field of filled tables. I queued it and dropped it for time.
- Payoffs with full minds, at any frame rate. My payoff runs had no Relate.
- Logan Pass with minds on fresh seeds, the 150 m lane with full minds, and anything at 60 fps.
- The other nine forks in the value table, the sweep of 12 lane settings, and the price on the six courses other than Rising Wolf and Numa Woods.
- Why falls rise when everyone is sent.
- Current `main`, where a jump may now clear a crossing animal. That could change falls.

## Where things are

Branch `wip/sk-contests` (a72fc73, b410a82, 25a8668), not pushed. The worktree is removed. Race files: `<scratch>/p1b/sk-contests-data/` (`whole.mjs` there reads the whole-field file; it imports `lib.mjs` from the removed worktree, so check the branch out at `<worktrees>/sk-contests` first). To rerun, set `SCRATCH_OUT` to that folder with its trailing slash.
The queue was slow, so this took about two and a half hours, not 90 minutes. Locked chunks took 5 to 10 minutes.
