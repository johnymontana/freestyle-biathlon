# Review of #432: what the feature does to a race, on seeds nobody has used

Read `common.md`, then `review-common.md`, then this. You are a **reviewer**; you push nothing.
Your finding ids start with **O**.

You measure for yourself whether a rider that learns of struck trees races differently from one that
does not, and you check that the frozen policies did not move. **You race everything on your own
machine.** Do not push an experiment branch and do not start a run on GitHub.

## 1. Your own on-against-off comparison

**Seeds.** The block named in your prompt, and no other seed above 100. Nobody has raced it. Decide the
design before you look at any result, write it down, and report it with any change you made later. Do
not tune, and do not pick seeds or courses after seeing results.

**Design it yourself**, with at least:

- the control, the built mind, and the arm with tree learning switched off. Add any other arm you
  judge telling: the same mind with other random draws (`placebo`) shows what chance alone changes;
- **Rising Wolf and Garden Wall**, two courses where riders strike trees, and at least one course where
  they do not. Issue #430 (decision 11) says there are none to hit on Logan Pass and Lake McDonald, and
  names Iceberg Lake, Mount Brown and Josephine Bowl as further courses with strikes: check from your
  own control heats what is true of the courses you chose;
- rules 2 and rules 3, unpaced and at 30 drawn frames a second;
- all seeds of your block, or 100 if it holds more. If time forces you to cut, cut courses before
  seeds, and Rising Wolf last.

`review-common.md` gives the command (one call for each rule set and pacing, all your courses in it)
and a script. The saved rows say nothing of holds, so use the script to follow single riders. First
race two seeds of one cell, time them and work
out how long your design takes. Four courses, two rule sets, two pacings, 100 seeds and four columns
are 6,400 heats, roughly two hours with three workers, going by GitHub's figures.

**Analyse the saved heats with your own code**, not with the repository's tools, paired by seed: falls,
falls at trees, overtakes per kilometre, mean finish time and finishing place.

- *The feature's effect:* the mind against the arm without tree learning.
- *The marks:* the mind against the control, as differences and as the ratios the marks use (the
  mind's mean over the control's mean).

Give each with a 95% interval (a bootstrap over seeds, at least 10,000 draws), per course, rule set and
pacing. For Rising Wolf also give the registered figure: falls a heat, on minus off, rules 2 and 3
together, unpaced and again at 30. A mean place over the whole field is the same in every heat, so
compare places rider by rider, for example for the riders that took a hold.

**Say plainly** where the feature shows a difference and where it does not, and how its size compares
with what a player would notice in one heat. A ratio past a mark in one of your cells is not a miss of
the mark: about 100 seeds are few, which is why decision 5 judges on 400. Report it with its interval,
and say what it makes likely for the registered run. If the effect on Rising Wolf is absent, or points
the wrong way, at either pacing, that is a finding against a hard mark: grade it by how clearly your
data show it.

**Check the heats themselves, not only the sums.** In at least six heats, over both rule sets and both
pacings, find riders that held for a tree. Show from the events and intents what they did there, and
what the same rider did in the same heat with learning off. Include cases where it did not help. The
two heats part at the first difference, so say how long before the tree they were still the same.

**Check also, on the heats you have:**

- the unpaced and the 30-frame heats of the mind differ, and heats at 60 frames equal the unpaced ones
  (race a few);
- every rider finishes;
- no turn is late, skipped or in error (`runMindHeat` also returns `field`, whose `stats` hold the
  counts);
- the control's heats are the same whatever the pacing and whichever arms are raced beside it;
- where nobody strikes a tree, the heats with learning on and off are equal, event for event.

## 2. The frozen policies

Make a second checkout at `origin/main` outside your own
(`git worktree add --detach <scratch>/main origin/main`, then `pnpm install --frozen-lockfile` there).
Race heats **without any mind** at both commits: `baseline` and `v2` under rules 2, `v3` under rules 3,
and `v3` under rules 1b, on six courses of your choice, twenty tuning seeds each, eight riders. Every
event of every heat must be equal, and every rider's finish. Do this with a short script of your own
(`simulate` in `scripts/relate/heat-runner.mjs` of each checkout returns a heat's record with its
events). Pass `difficulty: 'normal'` for `v2` and `v3` and leave it out for `baseline`, which refuses
one **(claim)**. If `main` has moved past the merge base of the pull request, also compare with the merge
base, so that a change that came from `main` is not blamed on this pull request.

Then run the repository's own tool for it:

```sh
node scripts/relate/frozen-policies.mjs --compare <scratch>/main --jobs 4
```

It compares each tick **(claim)**. It is part of this pull request, so also show that it notices a
change: alter one number in a rival policy in a scratch copy and run it on one course
(`--compare <scratch>/main <scratch>/mut --courses rising-wolf`; without the second path it takes the
checkout the script itself is in).

Finally run `node --test tests/golden-heats.test.js tests/golden-trace.test.js` on the reviewed commit.

Report how many heats were compared and every difference.

## Add to the report

- Your design as you wrote it before the first result, and the seeds you raced.
- One table of the feature's effect and one of the marks' ratios, each cell with its interval and its
  number of heats.
- The six heats, a few lines each.
- The bootstrap code, or its definition in two lines, so that someone else can repeat the figure.
- Remove your copies when you finish.
