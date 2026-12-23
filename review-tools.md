# Review of #432: the tools that measure and judge

Read `common.md`, then `review-common.md`, then this. You are a **reviewer**; you push nothing.
Your finding ids start with **T**.

**A wrong pass is the worst thing these tools can do.** After this review they judge the held-out
seeds once, and that verdict decides a merge.

## Your area

- `scripts/relate/`: `compare.mjs`, `comparison-plan.mjs`, `minds-runner.mjs`, `stand-in.mjs`,
  `mind-measures.mjs`, `split-field.mjs`, `effects.mjs`, `experiment-plan.mjs` and `.json`,
  `measure-plan.mjs` and `.json`, `marks.mjs`, `fetch-measure.mjs`, `held-out-blocks.json`, and any
  helper these import that the pull request adds;
- `.github/workflows/relate-experiment.yml` and `mind-frames.yml`;
- their tests (`tests/comparison-plan.test.js`, `experiment-plan.test.js`, `measure-plan.test.js`,
  `marks.test.js`, `mind-measures.test.js`, `split-field.test.js`, `minds-equal.test.js` if it is
  there).

The rules they must enforce are in `review-common.md` under "the hard marks". Read `CONTRIBUTING.md`
for how they are meant to be used, and judge both against those rules.

## How to work here

- A results folder has one folder for each cell of a plan, with `measure.json` (the commit, the plan,
  the cell), `report.json` and `baseline.json` **(claim)**. `tests/marks.test.js` builds such folders
  from made-up numbers. Do the same outside the checkout. No race is needed for `marks.mjs`, so
  held-out seed numbers in made-up folders are fine.
- The gates read git history. Try them in a scratch clone, never in your checkout. The measurement
  gate needs the full history and every branch of GitHub, `origin/main` among them, so bring those
  over (first make your checkout complete, as `review-common.md` says):

  ```sh
  git clone --no-hardlinks <checkout> <scratch>/gate
  git -C <scratch>/gate fetch origin '+refs/remotes/origin/*:refs/remotes/origin/*'
  ```

  The clone's `origin` is your own checkout, not GitHub. Both gates read the committed plan at `HEAD`,
  not the working tree, so commit each bad plan there. `node scripts/relate/experiment-plan.mjs --branch <name>` says
  what pushing HEAD to that branch would start: the last commit must have one parent, change
  `scripts/relate/experiment-plan.json` and give it a new `id` that starts with `exp-`.
  `node scripts/relate/measure-plan.mjs` alone checks the plan at HEAD and lists its cells. With
  `--before <commit>` it also makes the checks of a push from that commit **(claims)**. Push nothing, and do not start a workflow.

## Check at least

1. **`marks.mjs`.** Try to get a pass when a judged cell misses, or a verdict where there should be
   none:
   - a missing cell; a missing seed; a seed twice;
   - results of two commits, or of two plans, mixed;
   - a comparison course shown as only reported, or a reported course that changes the verdict;
   - 60-frame cells that differ from the unpaced ones in one field of one seed;
   - ratios at exactly 1.05 and 0.95, and a hair to each side.

   Then the second block of decision 14. Try to use it for a cell that passed; for only one of two
   that missed; after three misses; twice; with fewer than 400 seeds; with other settings; with
   different code. Say what the tool compares to decide that two runs raced the same code, and try to
   pass it with different code. Work one ratio over 400 seeds and one pooled over 800 out by hand.
2. **The gates.** Try to get a comparison started on seeds a gate must refuse: held-out seeds through
   the experiment path; verification seeds on a branch not named for them; more seeds or cells than
   allowed; a held-out block that is unregistered, already spent, or only partly covered; a plan
   commit that changes other files too (find out what the tool promises there, and whether that is
   enough). Read how a plan's values reach the workflows: only validated values, passed through
   `env`, quoted, with read-only permissions and actions pinned to a commit.
3. **The mind column and the arms.** With no `--candidate` flag, is the `mind` column the built mind
   with the game's defaults? Is each arm that mind with exactly one thing changed? Race a heat of each
   arm and compare what differs. Is an arm equal to the mind refused? Do the headers and the saved
   settings say what was raced? Can saved heats of one mind be reused for another? At `53fa118`
   `--candidate on` mislabelled its arms (payoffs and the trial were raced off while the report did
   not say so, and `present` was not the earlier mind) **(claim)**: check that this is fixed.
4. **The built graph equals the stand-in.** Find the test that proves it. It is required, so its
   absence is a finding. How many heats does it race, on which courses, rules, pacings and levels of
   knowledge? What exactly does it compare, and what does it leave out? Change the graph path in your
   copy (ignore one kind of strike; shift a tree by a metre) and see that the test fails. Then race a
   few pairs yourself on your seed block, on Rising Wolf and Garden Wall, with your own comparison of
   events. In the script of `review-common.md` the stand-in heat is
   `mind({ trunks: (heat) => trunkMemory(heat, { knows: 'saw', teach: 'strikes' }) })`, with
   `trunkMemory` from `scripts/relate/stand-in.mjs`. Its own default is `teach: 'falls'`, while the
   built mind's is `'strikes'` **(claims)**.
5. **The measures.** Recount falls, falls at trees, overtakes per kilometre, finish times and
   shortcuts from the events of three heats with your own code, and compare with what `compare.mjs`
   reports for the same seeds. Check that nothing the tools print presents a count of intents, holds
   or rows learned as an effect.
6. **The statistics** (ratios, paired differences, intervals) in `marks.mjs`, `effects.mjs` and
   `split-field.mjs`: read the definitions, and recompute one interval of each by hand. Say whether
   any tool here gives the registered on-against-off result (falls on Rising Wolf, rules 2 and 3
   together, 200 heats, 95% interval), or whether that must be worked out separately.
7. **The registered run.** Could the plan that `review-common.md` describes be written and accepted
   with these tools as they stand? That is: four blocks of 100, five judged courses at unpaced and
   30, 60 frames on the first 100, all 14 courses and the arm with tree learning off on the first
   100. In your scratch clone, write such a plan with made-up seed numbers outside the registered
   blocks, and let the checker list its cells. If it refuses, say why. Then remove one refusal at a
   time from `marks.mjs` and `measure-plan.mjs` in your copy (six or more) and see that a test fails.

## Run in full

The test files named above, once on the unchanged checkout.

## Add to the report

A table of every attempt in checks 1 and 2: what you tried, what should happen, and what the tool did
(its message and exit code). Name each attempt that got through in a finding.
