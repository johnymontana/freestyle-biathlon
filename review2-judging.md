# Second review of #432: from held-out heats to a verdict

Read this after `review2-common.md` and before `review-r1-tools-report.md`. The first round had one
"tools" area. It is now two: yours is **T1 to T5, T11 and T13**, and of **T6** whether the registered
run can be planned, raced and computed. T7 to T10, T12, the arm itself and `effects.mjs` belong to
`compare`, as does what T13 says of the placebo. Your own ids are `judging-1`, `judging-2` and so on.

**A wrong pass is the worst thing these tools can do.** They judge the held-out seeds once, and that
verdict decides a merge. A tool that refuses a correct result is nearly as bad: it would be repaired
in sight of the figures.

## Your area

- In `scripts/relate/`: `measure-plan.mjs` (with `measure-plan.json`, the plan), `fill-plan.mjs`,
  `code-key.mjs`, `held-out-blocks.json` (the register, which the code calls the ledger), `held-out.mjs`
  and every runner that calls it, `fetch-measure.mjs`, `marks.mjs`, `learning-mark.mjs`,
  `paired-check.mjs`;
- `.github/workflows/mind-frames.yml`: its jobs `plan` and `compare`;
- their tests: list them with
  `git grep -lE 'measure-plan|fill-plan|code-key|held-out|fetch-measure|marks\.mjs|learning-mark|paired-check' -- tests`;
- the passages of `CONTRIBUTING.md` and `AGENTS.md` on held-out seeds, plans and marks.

Your criteria are `p1-judging-rules.md`, line by line, and "the hard marks" in `review2-common.md`.
Two more readings the pull request takes: once the 60-frame cells are judged there are 30 judged cells,
and "three or more misses" counts over all 30; and that 60-frame race reuses the first block's seeds, so
it spends no new ones.

## How to work here

**The gate** is `measure-plan.mjs`: it decides from git history whether a push starts a run. Try it in a
scratch clone that cannot push, with every branch in it (make your checkout complete first). The seed
numbers below are labels in files. Nothing here races them.

```sh
git clone --no-hardlinks <checkout> <scratch>/gate && cd <scratch>/gate
git remote set-url --push origin no-push
git fetch origin '+refs/remotes/origin/*:refs/remotes/origin/*'
git checkout -B rehearsal <commit> && pnpm install --frozen-lockfile
node scripts/relate/code-key.mjs
node scripts/relate/fill-plan.mjs first rehearse-1 --start 999000001 --date 2026-12-24
git commit -am 'plan'
node scripts/relate/measure-plan.mjs --before HEAD~1
```

`fill-plan.mjs` also writes `rehearsal <id> --start <seed> --date <date>` (the same shape on ten seeds,
meant to judge nothing), `sixty <id> --of rehearse-1`, and `second <id> --of rehearse-1 --start <seed>
--date <date> --cell garden-wall:2:unpaced`. Commit each before you check it. For a bad plan, edit the
two files by hand and commit.

**A results folder** has one folder a cell with `measure.json`, `report.json` and `baseline.json`. The
job `compare` and `fetch-measure.mjs` show what each holds; `planCells` in `measure-plan.mjs` gives the
cells. The tests build such folders from made-up numbers. Write a builder of your own, take the keys and
the plan from your clone, and run all three programs from there: `marks.mjs` and `learning-mark.mjs` read
the register and its history. `marks.mjs` judges only from a clean checkout whose keys the results name
**(claim)**; a trial on changed code needs `--ledger`, which is printed as no verdict.

**The held-out guard without racing.** Never test it by starting a held-out heat. In a copy of the code,
make the first statement in the constructor of `Heat` (`src/heat.js`)
`throw new Error('a heat was built, seed ' + seed)`. Then a runner either refuses the seed itself or
reaches your error, and nothing races. For each runner, first see your error with seed 1. Only then try
a held-out number. Give no runner a second checkout that lacks this line. A script that builds a `Race`
without a `Heat` never reaches your error: judge it by reading, and give it no held-out number.

## Check at least

1. **The rehearsal.** Take the plan `fill-plan.mjs first` writes through the whole path.
   - Compare its cells with the registered rules: courses, rules, pacings, seeds, and the arm with tree
     learning off. Is anything raced twice, missing or extra?
   - Fill that one folder with real rows. Run the listed `compare.mjs` commands as the job `compare` does,
     but **first change `--seed-start` and `--seeds` to two or three seeds of your block** (three seeds:
     about 760 heats). Race only the cells of the first block; the other cells hold no new rows. Then relabel and repeat the rows, in the same order in every cell, until every
     cell is full. The figures then mean nothing; only the reading counts.
   - Make each relabelled folder agree with itself: `measure.json` (plan, cell, arguments, keys), the
     settings, seed list and averages in `report.json`, and the `key` in `baseline.json`: 64 hex digits,
     which two cells share only when their settings and seeds are the same. A refusal that your
     relabelling caused is not a finding.
   - Give the **same folder** to `marks.mjs`, `learning-mark.mjs` and `paired-check.mjs --from 999000001`.
     Each must read it without a change made for one of them. Do the same with a
     60-frame follow-up and a second block.
2. **A wrong verdict from `marks.mjs`.** Repeat every attempt of the first report's table, then add:
   - control and mind swapped, in one cell and in all; the wrong control under rules 3; the arm's rows in
     the mind's place; a mind with another switch on;
   - a judged course shown as only reported, and a reported course that misses badly;
   - a 60-frame cell that differs in one field of one seed, on a judged and on a reported course; the 60-frame
     cells raced on another hundred seeds than the first;
   - ratios at exactly 1.05 and 0.95, and a hair to each side.
3. **Decision 14 and the 60-frame follow-up.** Try the second block for a cell that passed, for one of two that
   missed, after three misses, twice, with fewer than 400 seeds, with other settings, with other code, and
   judged on the second 400 alone. Try the follow-up when no 60-frame heat differs, twice, on another plan's
   seeds, and with 60-frame cells that then miss. Try both together.
4. **A second try on fresh seeds.** With a first block in the register, try to get another first block
   started or judged for the same code: after a change to a guide, a comment, a test or a style; with the old
   entry edited or removed, or present on another branch only; as two ranges of 200; by a manual start. What
   do the two keys of `code-key.mjs` cover? Find a change that alters a heat and leaves a key equal, and
   one that alters no heat and opens a new block. When an entry gives a reason (`after`, `reason`), do all
   output forms show it? Can a rehearsal ever give or replace a verdict, bar or stand in for a first block, or
   overlap a registered block? Is it told apart, wherever it is shown, from a judged run?
5. **The gate and the workflow.** Repeat the first report's table for measurements. Add: a plan commit that
   changes any third file; a merge, a rewritten branch, a re-run, a fork. The manual start
   (`dispatchPlan`, input `held-out-start`): can it race seeds that are set aside for the judged run? You can
   call that function, `decide` and `decideRun` without GitHub: `decideRun` also asks GitHub what earlier runs
   raced, through its last argument `get`, for which you can write a stand-in. `--before` on the command
   line does not ask. Judge a rewritten or deleted branch through `decideRun`. Read how a plan's values reach the shell, the permissions, and
   what happens when some cells fail and are run again.
6. **The guard.** List every script that builds a heat or takes a seed
   (`git grep -nE 'new Heat\(|new Race\(|runHeat\(|runMindHeat\(' -- scripts`). For each: is a held-out seed
   refused before a heat is built, also with several workers and for a derived seed? Which event sets the
   variable that opens the guard, and does a tuning plan or a manual start open it? Do the gate, the guard,
   the interval tools and the guides agree on where held-out seeds begin?
7. **The learned-trees mark.** Read both programs and check each against the amended rule: which pairs, how
   they are pooled, what is resampled, how often, which percentiles, which seeds. Do they share code? Write a
   short third computation of your own and compare all three on:
   - ordinary data, one seed with very many falls, rules 2 and 3 pulling opposite ways, and an upper end at
     or just beside zero;
   - a fault in one cell: a missing seed, a seed twice, on and off swapped, another arm in its place;
   - a folder that is not the first registered block: a second block, a 60-frame follow-up, a retry on
     fresh seeds, a rehearsal, a hundred-seed plan, tuning seeds; and `--from` with another block's first
     seed. Which program refuses, and what tells the person who judges when one does not?

   The means must agree exactly, the ends within 0.05, and the two upper ends must lie on the same side of
   zero; otherwise there is no verdict. What tells the person who judges that they do
   not, or that one refused?
8. **By hand:** one ratio over 400 seeds and one pooled over 800 where the two blocks have different
   control means.
9. **Judged code and merged code.** The rules let the merged head differ from the judged commit only by
   guides, the plan and register, and a merge of `main`, and equal heats on tuning seeds must then be shown
   between the two commits. Anything else means a new run on a new block. Is there a tool or a written step
   for that comparison? How would someone holding only the repository and the results
   find out that it differs by more? Is that written down?
10. **Do the tests notice?** In your copy, remove one refusal or change one constant at a time, at least
    fifteen, spread over all the scripts of your area. For each, name the test that fails, or report that none does.
11. **The guides,** sentence by sentence: follow the steps for a held-out run in your clone exactly as
    written, up to the push.

Also look at the register itself: does it, on any branch, list any seed of 1200001 to 1200800?
`git log --all --oneline -G'1200[0-9]{3}' -- scripts/relate/held-out-blocks.json scripts/relate/measure-plan.json`

## Run in full

The test files from the list above, once, on the unchanged checkout with full history. Then run them
again in your clone, once with the first plan committed and once more after the 60-frame follow-up and
the second block. A plan and its register entry must be the only files a run needs to change.

## Add to the report

A table of every attempt in checks 2 to 7: what you tried, what should happen, what the tool did (message
and exit code). Name each attempt that got through in a finding. Say which cells in check 1 held real rows.
