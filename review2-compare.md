# Second review, area `compare`: the tools that race one thing against another

Read `common.md`, then `review2-common.md`, then this, then `review-r1-tools-report.md`. Your finding
ids are `compare-1`, `compare-2` and so on.

These tools say what a feature is worth. The worst fault here is a comparison that races something other
than what its report says: two columns that are the same mind, or an arm that differs in more than its
name. Every figure of this pull request, on tuning or held-out seeds, comes out of `compare.mjs`.

## Your area

In `scripts/relate/`:

- `compare.mjs` (races the columns, prints and saves the result), `comparison-plan.mjs` (turns the
  command line into minds and arms, and refuses what it should);
- `minds-runner.mjs` and `heat-runner.mjs` (race one heat with and without minds), `stand-in.mjs` (plain
  JavaScript that hands a rider the rows its graph would give);
- `mind-measures.mjs` (what is counted), `split-field.mjs` (half the riders with a feature, half
  without), `effects.mjs` (reads saved results), `gossip.mjs`;
- `experiment-plan.mjs` and `.json` with `.github/workflows/relate-experiment.yml` (comparisons on tuning
  seeds, started by a push to a work branch), and `fetch-measure.mjs`, which downloads results.

Tests: `comparison-plan`, `compare-arms`, `compare-control`, `minds-equal`, `mind-defaults`,
`mind-measures`, `split-field`, `experiment-plan` (each `tests/<name>.test.js`).

**First-round findings.** The report covered two areas that are now apart.

| Finding | Yours | The `judging` reviewer's |
| --- | --- | --- |
| T7, T8, T9, T10, T12 | all of it | |
| T6 | the arm `trunks` in `compare.mjs`; what `effects.mjs` can and cannot give | the plan, and the registered interval |
| T11 | the experiment gate | the measurement gate |
| T13 | the placebo; what `--learning on` does | whether such a run can carry a verdict |
| T1 to T5 | | all of it |

Decide each of yours afresh. Its "Attempts: gates" rows that begin "Experiment", and the "Checks that
held" on the mind column, the measures and saved baselines, are yours to repeat too.

## Check at least

1. **The mind column is the mind the game opens.** Read the one call of `openMinds` in `src/main.js` and
   what it leaves to the defaults. Then race the same seeds twice, with `compare.mjs` and with the script
   of `review2-common.md`, whose `race('mind')` names no option (`field.steers` says what steered it).
   Compare every rider's finish time, and the control's with `race('v2')` or `race('v3')`. Do this under
   rules 2 and 3, unpaced and at 30. In your copy, change one default in `src/relate/minds.js`, then one
   option in the call in `src/main.js`: does a test fail each time?

2. **Each arm changes one thing, and only that.** This prints the options without racing:

   ```js
   // node arms.mjs <absolute path of the checkout>
   const { comparisonArms } = await import('file://' + process.argv[2] + '/scripts/relate/comparison-plan.mjs')
   console.log(comparisonArms({ learning: 'off', map: 'on', mind: 'built', ablate: 'trunks' }))
   ```

   Options are not yet heats: follow them through `compare.mjs` and `runMindHeat` to `openMinds`. In your
   copy, make `compare.mjs` race every arm as the mind. Does a test fail?

3. **An arm that switches off nothing, and two arms that are equal, are refused.** An unknown name
   (`--ablate zz`) makes the tool list the names it takes. Do this for the default mind, for `--mind
   present` and for `--candidate on`, and for `--split` as well as `--ablate`; repeat with `--knows`,
   `--teach` and the candidate's own flags (header of `compare.mjs`) at each value. For every name:
   - refused: is the reason in the message true?
   - accepted: race it on Rising Wolf, two seeds or more, and compare its rows with `mind` **and with
     every other arm's**, field by field. Where rows are equal, find out whether that is chance, a course
     without the thing, or the same mind twice. `repeat` is meant to be equal.

   Then hold other places that name arms against this: the committed `experiment-plan.json`, the plan a
   start by hand makes (`dispatchPlan` in `measure-plan.mjs`), the plans `fill-plan.mjs` writes, and the
   examples in the guide. Would `compare.mjs` race each of them?

4. **The report says what was raced.** From the printed header, from `--json` (`control`, `settings`,
   `switches`) and from the saved file, could a reader who has nothing else name the mind, the control and
   every switch of every arm? Try `--mind present`, `--candidate on`, `--map off`, `--senses off` and
   `--split`. Then try to reuse one mind's saved heats for another with `--save-baseline` and
   `--baseline`: other mind, other `--knows`, rules, pacing, seed order, changed code.

5. **The graph gives the same heat as the stand-in.** `tests/minds-equal.test.js` is meant to prove it.
   How many heats, on which courses, rules, pacings and ways of knowing? What does it compare, what does
   it leave out, and could it pass on heats in which no rider went round a tree? In your copy break the
   graph's side (ignore strikes the rider only saw; put a tree a metre off; make a row usable one turn
   early) and see whether it fails. Then break both sides alike and say what still notices. Race eight
   pairs or more of your own on your seeds, on Rising Wolf and Garden Wall, comparing whole events. The
   stand-in heat is

   ```js
   const { trunkMemory } = await import(root + 'scripts/relate/stand-in.mjs')
   await race('mind', { trunks: (heat) => trunkMemory(heat, { knows: 'saw', teach: 'strikes' }) })
   ```

   `trunkMemory` has defaults of its own and an option `asRaced`: read what they do, and which rows
   `--candidate on` races.

6. **The measures.** Recount falls, falls at trees, overtakes per kilometre, shortcuts and finish times
   from the events of four heats with your own code, and compare with the rows `compare.mjs` saved. After
   a heat `trunksIn` reads what each rider learned: does reading it change a heat; can it leave something
   out without saying so; can a heat that really occurs make it throw, and what is then left of a run of
   50 seeds? Is anything printed that presents a count of intents, holds, decisions or known trees as an
   effect?

7. **The statistics.** Race 10 seeds with `--ablate trunks,placebo --split trunks`, save the two files as
   `report.json` and `baseline.json` in one folder, and run `effects.mjs` on it. Recompute one
   whole-field and one split-field interval with your own code. Are units (a rider or a heat), sign and
   pooling as the tool says? What does the placebo tell a reader about chance for this mind, and do the
   tool and the guide say so? Feed `effects.mjs` cells that do not belong together: two commits, two
   settings, one seed twice.

8. **The experiment gate.** It reads the committed plan at `HEAD`, so work in a scratch clone:

   ```sh
   git clone --no-hardlinks <checkout> <scratch>/gate && cd <scratch>/gate
   # edit scripts/relate/experiment-plan.json: a new "id" that starts with exp-, then
   git commit -am "Try a plan"
   node scripts/relate/experiment-plan.mjs --branch claude/relate-exp-try
   ```

   This starts nothing: it says what a push would start. Try to get past it with held-out seeds in any
   field and any spelling; seeds 20001 to 29999 on a branch whose name does not begin
   `claude/relate-exp-verify-`; too many seeds or cells; overlapping blocks; a pursuit start, which races
   a second heat on the seed plus 100000; a plan commit that also changes code; a merge. Say what the gate
   cannot see, and whether the guide says it. In the workflow: are values validated, passed through `env`
   and quoted; are permissions read-only and actions pinned to commits?

9. **The guard on held-out seeds in these tools.** Do not test it with a held-out seed: if it failed, you
   would have raced one. In your copy, lower the seed at which held-out seeds begin (`held-out.mjs`) to 50
   and ask for seed 60, by `--seed-start` and by `--seed-list`. Does each runner of your area refuse before
   a heat starts? Which script that races heats never asks the guard?

10. **The guides.** In `CONTRIBUTING.md`, "Rider minds", from the table of options to "Compare `--fps
    unpaced` with `--fps 30`", and "Experiment branches"; the headers of the tools; the line on comparing
    minds in `AGENTS.md`; what `docs/adr/ADR/0060.md` says of the runner and the stand-in. Take each
    sentence that says what a tool does or refuses, and run it.

Then remove one refusal or switch at a time from `comparison-plan.mjs` and `experiment-plan.mjs` in your
copy, eight or more in all, and see that a test fails.

## Run in full

The eight test files above, once on the unchanged checkout with nothing else running. `minds-equal` races
many heats and takes some minutes.

## Add to the report

- A table of every arm name for each of the three minds: refused or accepted, and if accepted, in how many
  of your heats its rows differed from `mind`, and from which other arm they never differed.
- A table of every attempt at the experiment gate: what you tried, what should happen, what it did (its
  message and exit code).
