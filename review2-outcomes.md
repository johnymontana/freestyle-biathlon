# Second review of #432, area `outcomes`: what the feature does to a race

Read `common.md`, `review2-common.md`, this file, then `review-r1-outcomes-report.md`.

Find out for yourself whether riders that learn of struck trees race differently from riders that do not,
and whether anything moved that must not. **Race everything on your own machine.** The first round's
report holds figures: write down your design before you open it.

## 1. Learned trees on against off

**Design.** Fix it before you see a result, report it as written, and report any later change. Do not
tune, and do not choose seeds or courses after seeing results. Use the seed block named in your prompt,
from its first seed; if it holds fewer than 200, use all and say so. At least:

| Runs | Courses | Seeds | Rules and pacing | Columns | Heats |
| --- | --- | --- | --- | --- | --- |
| A | Rising Wolf | 200 | 2 and 3, unpaced and 30 | control, mind, `trunks` | 2,400 |
| B | Garden Wall | first 100 | the same four cells | the same | 1,200 |
| C | Numa Woods | first 100 | rules 2, unpaced and 30 | the same | 600 |
| D | Logan Pass | first 20 | the four cells | the same | 240 |
| E | Rising Wolf, Garden Wall | first 20 | rules 2 and 3 at 60 | the same | 240 |

That is 4,680 heats, one to two and a half hours with `--workers 3`. Time two seeds first. If you must
cut, cut C, then B to 50 seeds; cut A last. The command is in `review2-common.md`: one call for each rule
set, pacing and number of seeds, with a `--save-baseline` file each.

Add your own measure of chance: how much a heat's fall count changes when something unrelated to trees
does. `placebo` is one such arm; find out how many heats it changes before you lean on it.

**Analysis: your own code on the saved rows**, not `effects.mjs`, `learning-mark.mjs` or
`paired-check.mjs`. Pair by seed. For each course, rule set and pacing give, with a 95% interval:

- *the feature:* mind minus `trunks` for falls, falls at trees, overtakes per kilometre and mean finish;
- *against the control:* mind minus control, and the mind's mean over the control's mean for falls and for
  overtakes per kilometre. **A report, not a verdict:** 100 or 200 seeds are too few to judge a mark
  (decision 5). Say what a ratio near or past a mark makes likely for the registered run;
- *without learning:* `trunks` minus control, for the same measures. If they differ, what in the mind
  causes it?
- *the learned share:* the maintainer asks that the benefit come from what a rider learned, not from
  prices that already know the course. From the lines above, how much of the mind's gain over the control
  is learned? If there is no gain, say so;
- *the registered figure:* Rising Wolf, falls a heat, mind minus `trunks`, rules 2 and 3 together, unpaced
  and at 30, on your first 100 seeds and on all 200.

The interval is a percentile bootstrap that **resamples seeds**: draw as many seeds as there are, with
replacement, take everything raced on each drawn seed (both rule sets where they are pooled), recompute
the figure, at least 10,000 times. For a ratio, recompute the ratio of means in each draw.

A whole field's mean place never changes, so compare places rider by rider, from `finishes`, for the riders
that took a hold, and say beside the figure that it covers only those.

**Say plainly** where the feature shows a difference and where it does not, and what a player would notice
in one heat: in how many pairs falls were fewer, equal and more, beside your measure of chance. If the
registered figure shows no effect or the wrong sign at either pacing, that bears on a hard mark: grade it
by how clearly your data show it.

Only then compare with the first round's tables. Its seeds and code were others: do not pool the two. Say
where they disagree by more than their intervals allow.

## 2. The heats themselves

With your own script (`review2-common.md` has one to start from), follow single riders in **at least six
heats**, over both rule sets, both pacings and both courses with struck trees, chosen by a rule you write
down first. Find a rider whose intent carries a hold (`heat.intents`, field `holds`). Show from events and
positions what it did at the tree, and what the same rider did with learning off. Give the tick at which
the two heats first differ and how far before the tree that was. Look for cases where the hold did not
help, or the rider missed one tree and hit the next. Check that the strike named as the hold's cause is in
the event log, at that tree, before the turn that used it.

Check on all the heats you have:

- every rider finishes; no turn is late, skipped, missed or in error (the rows and `field.stats` count them);
- **60 drawn frames equal unpaced, heat for heat**, in every column (runs E against A and B), and for at
  least eight heats event for event with your script; find out how often a heat at 30 differs;
- the control's rows are the same at every pacing and whichever arm is raced beside it;
- where nobody strikes a tree on the piste, on and off are equal, event for event;
- `compare.mjs` and your script give the same falls and finish times for the same heats, for the control,
  the mind, and `trunks` against `{ knows: 'none' }`.

## 3. What must not move

**The frozen policies.** Make a second checkout at `origin/main`
(`git worktree add --detach <scratch>/main origin/main`, then `pnpm install --frozen-lockfile` there).
With your own short script, race heats without minds in both, on **all 14 courses** (`lines` in
`src/geo.js`), tuning seed 1: `baseline` and `v2` under rules 2, `v3` under rules 3 and 1b, 56 heats a
side. `simulate(course, settings)` in `scripts/relate/heat-runner.mjs` of each checkout returns
`record`, with events, splits and riders. Pass `difficulty: 'normal'` for `v2` and `v3`, not for
`baseline`, which refuses it. Everything must be equal. If `main` is past the merge base, compare with the
merge base too. Then the repository's own tool, which races seeds 1 to 5 (840 heats a side). Read it whole
first. The list leaves out only `golden`, whose Logan Pass pursuits first race a seed above 100000; the
test files below race those heats.

```sh
C=baseline,v2,v3,v2-rules-1,v3-rules-1b,baseline-rules-1,baseline-rules-3,rival-rules-1
C=$C,v3-pursuit,v3-showoff,v2-game,v3-game
node scripts/relate/frozen-policies.mjs --compare <scratch>/main --configs $C --jobs 4
# after changing one number of a rival policy in your copy <scratch>/mut:
node scripts/relate/frozen-policies.mjs --compare <scratch>/main <scratch>/mut --courses rising-wolf --jobs 4
node --test tests/golden-heats.test.js tests/golden-trace.test.js
git diff --stat origin/main...HEAD -- tests/fixtures src/assets/lines src/assets/packs
```

The second command asks whether the tool, itself part of this pull request, notices a change. Report how
many heats each comparison raced and every difference.

**A silent mind.** On three courses, both rule sets, both pacings, five seeds of your block, a field whose
minds say nothing must race exactly as the control: events, splits, finishes, scores, and each rider's
position at every tick. One way, with `race` of the script in `review2-common.md`:

```js
const call = engine.call
let asked = 0
const mute = () => { engine.call = async () => { asked++; throw new Error('no answer') } }
const silent = await race('mind', { onOpen: mute }, '30').finally(() => (engine.call = call))
// asked must be large, and no intent in silent.heat.intents may name a tactic or hold a place
```

Try a second kind of silence too, such as minds that answer every turn with nothing.

**Tapes.** Race the mind on two courses with struck trees, both rule sets, both pacings, five seeds each.
Save `heat.intents` as JSON. Re-race each heat **in another process that has no Relate** and compare events,
splits, finishes, scores and intents. Where a hold changed what a rider did, a tape stripped of its `holds`
must give another heat. The core of the second process:

```js
delete globalThis.WebAssembly                  // Relate cannot run without it
globalThis.__RELATE__ = false
// then import heatSetup and grid (scripts/relate/heat-runner.mjs), makeCourse (src/geo.js),
// Heat (src/heat.js) and tapedMinds (src/relate/minds.js) from the checkout
const setup = heatSetup(course, { ...base, policy: 'mind' })   // the same base as the raced heat
const entries = setup.make()
const heat = new Heat(course, entries, { seed: base.seed, rules: base.rules, start: setup.start, ...setup.options })
tapedMinds(heat, savedIntents, entries.brains)
while (!heat.done) heat.update(1 / 60, new Set(), 0)
```

## 4. The first round's findings, O1 to O5

- **O1:** `compare.mjs` must race the registered comparison with the built mind **and** the plan check must
  accept it. For the second, use a script that races nothing: `fillPlan` of `fill-plan.mjs` makes a plan,
  `checkPlan` and `planCells` of `measure-plan.mjs` judge it and list the arguments for `compare.mjs`. Do
  those arguments, with the seeds changed to a tuning seed, race the mind and arm of section 1?
- **O2:** hold the sentences that say what riders do, or how large the effect is, against your own heats:
  "Rider minds" in `CONTRIBUTING.md`, records 0051 to 0055 and 0060, and `docs/gameplay.md`. A figure
  given there must say what was raced and on which seeds.
- **O3:** race every arm name `compare.mjs` accepts on two tuning seeds of Rising Wolf. For one equal to
  the mind there, say whether it can differ on others.
- **O4:** count again, on runs of your own, how often a rider that goes round one tree hits the next.
- **O5:** run C.

## Add to the report

Your design as first written, the seeds and the number of heats of each step; one table of the feature's
effect and one of the ratios to the control, each cell with its interval and number of heats; the
registered figure on its own line; your measure of chance; the single heats, two or three lines each; the
bootstrap in two lines. Remove your copies when you finish.
