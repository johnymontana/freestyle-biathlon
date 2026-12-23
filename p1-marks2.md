# Job brief: the judging tool follows the maintainer's decisions 11, 13, 14 and 15 (track J)

This is **the job brief** in the words of `verify.md` and `fix.md`, and the verifier's brief for this job:
where it and `verify.md` differ, this file wins. A verifier reads `common.md`, `verify.md`, this file, and
last the builder's report, `p1-marks2-report.md`. A fixer reads `common.md`, `fix.md` and this file.
Sections 1 to 4 and 7 bind both; 5, 6 and 8 are the verifier's work.

- **Branch:** `claude/relate-p1-marks2`. The prompt names the commit (HEAD).
- **BASE:** `c323f62c33e9ae84c31b2e189bccdfdbb4d613b7`, an ancestor of `53fa118` on
  `claude/relate-decisions` (pull request #432). Between the two only one unrelated line of this track's
  files changed, in `CONTRIBUTING.md`: findings made at `53fa118` apply to BASE.
- **Beside this file:** `p1-marks2-templates.md`, the plan templates (section 6, task 6).
- The branch lacks two later pieces of #432: learned trees as the mind's default (F) and new comparison
  arms (G). Their faults are not this track's.

> **NEVER REGISTER, RACE OR NAME A REAL HELD-OUT BLOCK. NEVER PUSH A PLAN FILE TO ANY BRANCH: A PUSH CAN
> START A RUN THAT SPENDS SEEDS FOR GOOD. NEVER START A WORKFLOW. TRY THE GATES ONLY IN A SCRATCH CLONE
> THAT CANNOT PUSH.** Section 2 quotes the registered blocks so that you keep away from them. In made-up plans,
> ledgers and folders use seeds from **999000001** up. Nothing may race those either.

## 1. What the tool is, and its words

From held-out seeds it decides, once, whether #432 has met its hard marks on falls and overtakes. **A wrong
pass is the worst thing it can do.**

- **Cell:** one course, one rule set and one pacing (`unpaced`, 60 or 30 drawn frames a second). It is raced
  in parts, one runner and one folder for each block of at most 100 seeds. The code and the counts below
  (256, 144, 8) call each part a cell too.
- **Control:** the frozen policy the mind is compared with, v2 under rules 2 and v3 under rules 3. Saved
  rows call it `v2` under both.
- **Plan:** `scripts/relate/measure-plan.json`. **Ledger:** `scripts/relate/held-out-blocks.json`, the
  list of held-out ranges registered or spent, each for one plan id.
- **Gate:** `scripts/relate/measure-plan.mjs`. It checks the plan and decides whether a push starts the
  `compare` job of `.github/workflows/mind-frames.yml`, one runner for each entry of `planCells(plan)`.
  Alone it checks the plan committed at HEAD and lists the cells. With `--before <commit>` it also makes
  the checks of a push from that commit. `--ci` is the workflow's own form.
- **Fetching:** `scripts/relate/fetch-measure.mjs` downloads one folder a cell, with
  `measure.json` (commit, code key, plan, cell), `report.json` (settings, seeds, means) and
  `baseline.json` (one row a seed, sides `v2` and `mind`).
- **Verdict:** `scripts/relate/marks.mjs <folder>`: exit 0 pass, 1 miss, 2 no verdict. `marksGaps` in
  `measure-plan.mjs` says what a plan lacks for a verdict.
- **Arm:** the mind with one thing changed. `trunks` is the mind with tree learning off.

## 2. The standard: decisions and registered rules

Decisions of the maintainer in issue #430, shortened except 14:

- **5.** The 5% marks are judged in every cell on 400 registered held-out seeds. Arms stay at 100.
- **11.** Garden Wall and Numa Woods join the comparison courses.
- **13.** #432 merges with learned trees only, the shortcut trial off. (Decision 10: payoffs off.)
- **14, in full:** "A cell that misses on the 400 held-out seeds is raced on one more registered block of
  400 fresh seeds and judged on all 800 together. A cell that still misses is a miss and gets fixed. At
  most two cells may use this in one run; three or more misses count as a miss outright. Both blocks are
  reported, and the rule is written down before the run."
- **15.** A rider goes round trees it hit or saw hit, and the effect is reported course by course.

Registered for #432 in a comment on issue #430, 2026-12-23, 14:32 UTC, word for word:

> **What is judged.** The mind as the game will race it behind `?relate=1` once #432 merges: learned trees
> on (a rider goes round a tree it struck or saw struck), with payoffs, the shortcut trial and reading marks
> off (decisions 10, 13 and 15). The control is v2 under rules 2 and v3 under rules 3.
>
> **Seeds.** A fresh block, 1200001 to 1200400. If decision 14 comes into play, the second block is 1200401
> to 1200800. [...]
>
> **Falls and overtakes against the control (hard marks).**
> - 20 cells: Logan Pass, Rising Wolf, Lake McDonald, Garden Wall and Numa Woods, each under rules 2 and
>   rules 3, unpaced and at 30 drawn frames a second, on all 400 seeds.
> - A cell passes when the mind's falls a heat are at most 105% of the control's and its overtakes per
>   kilometre at least 95%, each as the mind's mean over the control's mean across the cell's heats.
>   `scripts/relate/marks.mjs` gives the verdict from that ratio alone; no cell is judged by eye.
> - 60 frames a second: the same 20 cells on the first 100 seeds must equal the unpaced heats, heat for
>   heat. [...] If one heat differs there is no verdict, and the 60-frame cells are raced on all 400 seeds
>   and judged like the others.
> - A miss follows decision 14 exactly: one or two cells that miss are raced on the second block and judged
>   on all 800 seeds; three or more are a miss outright; both blocks are reported.
>
> **All 14 courses.** Raced on the first 100 seeds at all three pacings with the control, the mind and the
> mind without tree learning, and reported course by course. The nine courses outside the comparison set are
> never judged. [...]
>
> **If the code moves after the run.** The merged head may differ from the judged commit only by guides, the
> plan and ledger files and a merge of main, and I then show equal heats on tuning seeds between the two
> commits. Anything else means a new run on a new block.

A third hard mark, tree learning on against off on the first 100 seeds, is computed elsewhere: this tool
must let its arm be planned and never let it touch the verdict. "[...]" marks a cut; the whole comment is on
the issue (`gh api --paginate repos/johnymontana/freestyle-biathlon/issues/430/comments`).

## 3. What the track had to build

Every refusal and check of BASE stays, unless an item here changes it. A plan is untrusted input:
validated values only, passed through `env`, quoted.

**A. Blocks with their own pacings and courses**

- A1. A block may carry `fps` and `courses` beside the `seeds` and `ablate` it could carry. The plan's
  values are the defaults.
- A2. `planCells` gives one runner for each block, rule set, pacing and course of that block. At most 100
  seeds a runner.
- A3. Cell names stay unique; `fetch-measure.mjs` and the workflow's matrix handle them.
- A4. A plan of more than 256 cells (GitHub's limit for one matrix) is refused with a clear message.

**B. The shape that gives a verdict**

- B1. The comparison set is `logan-pass`, `rising-wolf`, `lake-mcdonald`, `garden-wall`, `numa-woods`,
  defined in one place (`COMPARISON_COURSES`).
- B2. A verdict needs one registered range of exactly 400 held-out seeds for the plan; rules 2 and 3;
  unpaced and 30 on all 400 seeds; every comparison course in every held-out block at both pacings and both
  rule sets; and 60 frames on at least 100 of those seeds, for every comparison course and both rule sets.
- B3. **The 60-frame check.** For every seed with a 60-frame cell, the control's rows and the mind's rows
  at 60 equal the unpaced rows of the same course, rule set and seed in every field of the per-seed rows.
  Only fields that record where output was written may be left out, and the report names the fields.
- B4. If any row differs: no verdict, exit 2. The message names the first cell and seed that differ, and
  says that the 60-frame cells must then be raced on all 400 seeds and judged like the others.
- B5. If all are equal, the output says **once** that the 60-frame cells equal the unpaced cells on N
  seeds and carry their verdicts.
- B6. **Reported courses.** A plan may race courses outside the set on any held-out block. `marks.mjs`
  prints them in a second table, "Reported, not judged", with the same columns and their seed counts. They
  never change the verdict or the exit code. A cell of a comparison course never lands in that table.
- B7. The flags check (`DEFAULTS` in `measure-plan.mjs`, used by `marksGaps` and `marks.mjs`) stays as it
  was. The report lists what in `measure-plan.mjs` needs a second look after piece G is merged: the flags a
  plan may set, the arm names it lets through, the arguments the `compare` job builds.

**C. The second block (decision 14): the plan and the gate**

- C1. A plan may carry `"second": { "of": "<id of the first plan>", "cells": [{ "course": "...",
  "rules": 2, "fps": "unpaced" }, ...] }`.
- C2. It races exactly the listed cells, not a cross product; the control and the mind only, no arms; on
  four blocks of 100 that tile one ledger entry of exactly 400 seeds, registered for the second plan's id.
- C3. Refused: more than two cells; a cell that is not one of the 20 judged; the same cell twice; an `of`
  that names no plan with a ledger entry of 400 seeds; a plan that is the second of a second.
- C4. The second plan races with the first's settings (`flags`, the field, the difficulty). The gate no
  longer sees the first plan, so `marks.mjs` compares what each run recorded and refuses a difference.
- C5. **The same code.** Both runs race the same code, though their commits differ in plan and ledger. That
  does not fool the check, and different code does not pass it: for example a key over every tracked file
  but those two, computed on the runner, written into each cell's result and compared by `marks.mjs`. The
  report says exactly what is compared.

**D. Judging: `node scripts/relate/marks.mjs <first folder> --second <second folder>`**

- D1. Without `--second`, one or two missed cells: exit 1. The verdict line names them, says that decision
  14 allows one second block for them, and prints the `cells` list for the second plan. A cell misses when
  either of its marks misses, and counts once.
- D2. Without `--second`, three or more missed cells: exit 1. It says this is a miss outright and that no
  second block applies.
- D3. With `--second`, exit 2 unless: the second folder's plan is the second of the first folder's; its
  cells are exactly those that missed, and they are one or two; the code is the same; the second range is
  complete (every seed once, every cell).
- D4. Each such cell is then judged on all 800 seeds together. The ratio is defined as at BASE, the mean
  over seeds for the mind over the mean for the control. It passes only if **both** marks pass on the 800.
- D5. For each such cell the first 400, the second 400 and the 800 are printed side by side.
- D6. The overall verdict is a pass when every other cell passed on the first 400 (those are not judged
  again) and every second-block cell passes on the 800. Exit 0 or 1.
- D7. No third block: a first folder that is itself a second is refused, and so is a second `--second`.
- D8. `--markdown` and `--json` carry all of it: both blocks, the pooled figures, which rule decided.

**E. Tests** on small made-up folders, at least one for each:

- E1. Own `fps` and `courses` in `planCells`; a plan over 256 cells; the five-course shape.
- E2. A 60-frame cell equal to unpaced, and one that differs in one field of one seed.
- E3. A reported course that would miss and does not change the verdict.
- E4. One, two and three misses on the first block.
- E5. A second block that turns a miss into a pass on 800, and one that does not.
- E6. A second block for a cell that did not miss; for one of two missed cells; with three cells; with
  different code; with a seed missing; with a seed twice; a second of a second.
- E7. On the pooled 800, a pass and a miss by a hair, for each mark.
- E8. Every refusal has a test that fails when the refusal is removed. The report says which.

**F. Guide and templates**

- F1. The part of `CONTRIBUTING.md` on this path (under "Rider minds", from "The **Race engine frame
  measurements** workflow" to "Experiment branches") describes judged and reported courses, the 60-frame
  check, and decision 14 with the steps to register and judge a second block. Nothing else there changes.
- F2. Final template: id `p1-final`; rules 2 and 3; four blocks of 100. The first races all 14 courses at
  unpaced, 60 and 30 with the arm `trunks`; the others race the five comparison courses at unpaced and 30
  with no arm. By count: 14 × 3 × 2 + 3 × 5 × 2 × 2 = **144 cells**.
- F3. Second template: id `p1-final-second`, one or two cells given as `course:rules:fps`.
- F4. `trunks` may not pass the checks here, because piece G is not in the branch. The builder proves the
  templates with an arm that does, and says what to run again after the merge.

**G. The report** also holds an example of each plan form, the steps to register, start and read both blocks,
every refusal with its message and test, the fields compared at 60, and what is not verified.

## 4. Files

May change:

- in `scripts/relate/`: `measure-plan.mjs`, `fetch-measure.mjs`, `marks.mjs`, and new files (at commit
  6a3e309 there is one, `code-key.mjs`) **(claim, the builder was still working)**;
- `measure-plan.json` there (it stays small and valid and names no held-out seed) and
  `held-out-blocks.json` there (its form only, no seeds registered);
- the `plan` and `compare` jobs of `.github/workflows/mind-frames.yml`;
- `tests/marks.test.js`, `tests/measure-plan.test.js` and new test files; the one part of `CONTRIBUTING.md`.

A fixer leaves the two JSON files alone, as `fix.md` says: a push that changes the plan can start a run once
the branch has a pull request. The templates are not in the repository: write a corrected one in the report.

Must not change:

- anything under `src/`;
- `scripts/relate/comparison-plan.mjs`, `compare.mjs`, `minds-runner.mjs`: **they belong to piece G**;
- `scripts/relate/experiment-plan.mjs` and `.github/workflows/ci.yml`;
- in the workflow: top-level `permissions: contents: read` (the `plan` job also had `actions: read` at
  BASE, to list earlier runs), actions pinned to commits, `persist-credentials: false`.

A fix that needs one of these is written out in the report and not made.

## 5. Findings of the review of #432 to test again

A reviewer reported these at `53fa118`. **They are claims about the code before this track, not results.**
Reproduce each in `<scratch>/base` with `results()` of `tests/marks.test.js`, as the reviewer
did, then try the same case at HEAD with folders of your own (task 1).

**Meant to be cured here. Still there at HEAD: a finding.**

- **T2. Pass without two judged courses.** The test file's own `full` plan at BASE (three courses, 400
  seeds, three pacings) exits 0 with `PASS: all 36 checks`, silent on Garden Wall and Numa Woods. At
  HEAD that folder, and one lacking either course alone, must exit 2.
- **T3. A reported course changes the verdict.** All 14 courses, all level except one non-judged course
  with 40 falls against 20 under rules 2 unpaced: exit 1, `MISS: 1 of 168 checks`. At HEAD: exit 0, with
  that course in the second table.
- **T4. No 60-frame rule.** The mind's falls set to 3 in every 60-frame heat, against 20 unpaced: exit 0,
  PASS. One seed changed in one cell: the same. At HEAD both must exit 2. And 60 frames on the first 100
  seeds alone, too little at BASE (`the marks also need 60 fps`), must now be enough.
- **T5. No decision 14, and a retry passes silently.** Four parts:
  - (a) No plan or tool gave a verdict over two blocks. `--second` is the answer.
  - (b) A second plan `demo2`, ordinary and of full shape, on 400 fresh seeds, with the first plan's range
    also in the ledger: exit 0, PASS, and no mention of the first block.
  - (c) The code digest `key` in `baseline.json` is ignored: another key in the 30-frame cells passes.
  - (d) A plan of only the missed cell got no verdict.

  Run (b) at HEAD. At 6a3e309 it may still pass **(claim, read, not run)**. The builder was asked for no
  refusal there: say so, but report it as a finding with the smallest fix (for example, name the ledger's
  other 400-seed ranges).
  For (c), what counts is whether *different code* can pass at HEAD.
- **T6, this track's part.** `courses` or `fps` on one block was refused (`a block has an unknown key`).
  At HEAD "14 courses and 60 frames on the first 100" must be possible.

**Known open, not this piece. Say whether each still reproduces at HEAD. Do not grade the builder for it.**

- **T1.** `compare.mjs` saves `candidate: "off"` in its settings. `DEFAULTS` does not name it, and
  `marks.mjs` refuses any saved setting that neither plan nor `DEFAULTS` names, so every real result gets no
  verdict. The builder had to leave that check alone (B7). Shown: in the `settings` object of `results()`
  add `candidate: 'off'`; exit 2, `... raced --candidate off, not left out as its plan says`. **It hides
  everything behind it**: leave it out of your other folders.
- **T6, the rest.** `node scripts/relate/compare.mjs --courses rising-wolf --seeds 1 --rules 2 --ablate
  trunks` exits 1 with `--ablate trunks requires --candidate on`, before it races, and the gate refuses the
  arm too. Piece G brings it. No tool pools rules 2 and 3 into the registered 200-heat interval.
- **T11, note.** The gate starts a plan whose commit also edits code (tried with `src/relate/think.js`).
- **T12, note.** `flags: {"start":"pursuit"}` passes the gate in `experiment-plan.mjs`, not this track's
  file. Check that `measure-plan.mjs` refuses it.
- `dispatchPlan` (the manual start) still races `map`, `knowledge`, `payoffs` and `what-if`. They change
  nothing in the mind built at `53fa118`; in the older mind of this branch they still do.

## 6. The verifier's tasks

They replace the number of mutations in `verify.md`. Keep one table of tasks 1 to 3: what you tried, what
should happen, what the tool did. **A refusal counts only if its message names the fault you put in**: HEAD
refuses a folder without a code key, for example, whatever else is wrong with it.

Machine time is about two hours **(estimate)**: some 30 mutations at a minute or two, one full `pnpm test`
(16 minutes on GitHub), 144 heats in task 7 (under 10 minutes). Short of time, go 1 to 4, 7a, 5, 6, 7b, 8.

**Task 1. Get a wrong pass.** Write your own folder builder, from what `readCell` in `marks.mjs` reads and
`planCells` returns; try it before you use the builder's test helpers. Give your own ledger with
`--ledger FILE`. First build one good folder of the full shape and see exit 0. Then change one thing at a
time. **Failure: exit 0 in 1a to 1g, or exit 1 where 2 is due** (all but 1a and 1d).

- 1a. One judged cell misses: each mark, each pacing, each course at least once.
- 1b. A missing cell folder; a missing seed; a seed twice; a seed from another range; an empty folder.
- 1c. A plan with fewer courses, rule sets or pacings, for the plan and for one block only.
- 1d. A comparison course that misses shown under "Reported, not judged", or in neither table.
- 1e. A 60-frame cell that differs from unpaced: in one field no mark reads, in the control only, in the
  mind only, in one seed; 60 frames on 99 seeds; on a block where the unpaced cell is missing.
- 1f. Two commits, two plans, two code keys, or no code key in one folder.
- 1g. Rows that disagree with the cell's own `report.json`.

Rounding, on 400 seeds and on 800:

- 1h. Exactly 1.05 and exactly 0.95 pass. A hair inside passes, a hair outside misses. Ratios are rounded
  to nine decimals first, as at BASE, so 1.0500000001 passing is not a finding.

Say what happens, and judge whether it can mislead:

- 1i. Rows of mind and control swapped, or equal.
- 1j. The registered rule says the **first** 100 seeds at 60 frames, B2 at least 100 of them. Race 60 on the
  last block. If that is accepted, report it as a note.
- 1k. If 60 differs, the rule says to race it on all 400 seeds and judge it like the others. Build that
  folder. If it can never get a verdict, report that as an open point: B4 asks only for the message.

**Task 2. Misuse the second block.** Each must exit 2 (or be refused by the gate) unless marked otherwise.
**Failure: a verdict, or a pass.**

- 2a. For a cell that passed; for one of two that missed; after three misses; with three cells; when
  nothing missed; for a reported course; for a 60-frame cell.
- 2b. Twice: `--second` given twice; a second of a second; the second folder as the first argument; the
  same folder as both; another second plan for the same first plan.
- 2c. Fewer than 400 seeds; a seed missing or twice; seeds that overlap the first range or any range in the
  ledger by one seed.
- 2d. Other settings: `flags` for riders, difficulty and learning.
- 2e. **Different code.** In a scratch clone compute the key, change one byte of a file under `src/`, commit,
  compute again: it must change. The same for a file under `scripts/`, the lockfile and a file mode. A commit
  of only the plan or the ledger must **not** change it. Then give two made-up folders different keys:
  refused. Say what the key cannot see (installed packages, the runner's Node) and whether that could matter.
- 2f. Must work: the second plan's cells in another order. `"fps": "30"` as a string against `30` as a
  number: refused or equal, but never a cell raced and then not found.
- 2g. **By hand.** For one cell with unequal control means in the two blocks, work out the ratio on 800
  seeds: the mind's mean over all 800 divided by the control's mean over all 800. It must equal the tool's
  figure. Build one cell where the mean of the two blocks' ratios would give the other verdict.
- 2h. A cell that missed on falls alone, and on the 800 meets falls but misses overtakes: must exit 1.
- 2i. D5 and D8 on the text, `--markdown` and `--json` of one pass and one miss: both blocks and the 800 are
  there, and exit code and words agree.

**Task 3. The gate.** Work in a clone that cannot push:

```sh
git clone --no-hardlinks <your checkout> <scratch>/gate
git -C <scratch>/gate fetch origin '+refs/remotes/origin/*:refs/remotes/origin/*'
git -C <scratch>/gate remote set-url --push origin no-push
git -C <scratch>/gate checkout --detach <HEAD>
(cd <scratch>/gate && pnpm install --frozen-lockfile)      # not a link: a link makes the tree unclean
```

Your checkout needs its full history first (`verify.md`, "Set up"). The gate reads **commits**, so commit
each bad plan and run `node scripts/relate/measure-plan.mjs --before <the commit before it>`.
That earlier commit counts as pushed; what follows it is the push. "No comparison: ..." also
exits 0. Do not run `--ci` by hand: the tests do that against a made-up server. **Failure: "Comparison: ..."
for a plan that must be refused or start nothing, or more cells than the plan lists.**

- 3a. The refusals of C3 and A4, each as a commit.
- 3b. A held-out range that is unregistered, partly covered, registered for another plan, spent, or spent
  with its old entry removed; seeds 101 to 100000; more than 100 seeds in a block; the tuning label on
  held-out seeds; an id used before.
- 3c. A second plan whose first plan was never pushed; one that adds `rules`, `fps`, `courses`, `ablate` or
  `split`, at the top or on a block; one without `second` whose ledger entry has `secondOf`; the reverse.
- 3d. A merge as the last commit; a plan changed first and code last. Both start nothing.
- 3e. A right second plan after a pushed first plan starts, and lists 4 or 8 cells, no others.
- 3f. Read the workflow: every value from the plan passes through checked outputs and quoted `env`, none is
  an expression inside a `run:` line; permissions, pins and credentials as in section 4; the code key is
  computed before the job writes a file. With 256 cells of the longest names and arms, is `CELLS` below
  131,072 bytes, Linux's limit for one environment value? Run `actionlint` (1.7.7, from
  github.com/rhysd/actionlint releases), or say that you could not get it.
- 3g. `selectCells` and `findCells` in `fetch-measure.mjs`: the new names, those of older runs, and one id
  that begins with another (`p1-final`, `p1-final-second`), never mixed in a folder.

**Task 4. What stayed.** List every refusal at BASE, from the code (`need(...)` and each "no" of
`pushedPlan`, `decide`, `checkRuns`) and from the tests in `<scratch>/base`. Show for each that it still
fires at HEAD, or which item of section 3 changed it. **Failure: one that is gone without such an item.**
Known and allowed: 36 cells became 256; one cell holds one course; the order in `courses` is no change of
the plan. Read every removed or changed assertion of both test files.

**Task 5. The tests.** In `<scratch>/mut`, remove or invert each **new** refusal, one at a time, in
`marks.mjs`, `measure-plan.mjs` and `code-key.mjs`. Run the file that should catch it, `tests/marks.test.js`
or `tests/measure-plan.test.js`, and the other if it does not. **A refusal that no test guards is a
finding.** If another check catches the same case, it is doubled: a note. Also try: judge a second-block
cell on the second 400 only; pool as the mean of two ratios; compare only the two marks' fields at 60, or
only the first seed; judge reported courses; let three cells through; leave the ledger out of the key's
exceptions; leave `src/` out of the key.

**Task 6. The templates.** `p1-marks2-templates.md` holds `final-template.json`, `final-ledger-entry.json`,
`second-template.json`, `second-ledger-entry.json`, `fill.mjs`, `fill-final.mjs` and `fill-second.mjs`.
Write them by name into `<scratch>/templates`. Then put the clone of task 3 back to HEAD
(`git reset --hard <HEAD>`) and, from its root, never in your checkout:

```sh
node <scratch>/templates/fill-final.mjs 999000001 2026-12-23
git commit -am 'try the final plan' && node scripts/relate/measure-plan.mjs --before HEAD~1
```

- 6a. As it stands the gate should refuse the arm `trunks` (F4): show it. Then put `placebo` (it only draws
  other random numbers) in its place, amend, and check again: **144 cells**, and no line "marks.mjs will give
  no verdict".
- 6b. Compare the listed cells with section 2: every judged cell on all four blocks, 60 frames and all 14
  courses on the first 100, the arm there and nowhere else.
- 6c. On top of that commit run `fill-second.mjs 999000401 2026-12-23 garden-wall:2:unpaced
  rising-wolf:3:30`, commit, and check with `--before HEAD~1`: 8 cells.
- 6d. Both commits changed only the plan and the ledger.
- 6e. Follow the guide's steps (F1) in the clone, up to the push. Say where a reader goes wrong.

If the file is missing, build both plans from F2 and F3, and say so.

**Task 7. Rows that a race really wrote.** Every test uses made-up rows; so T1 got through. The mind's
real rows also hold counts such as `turns`, `skipped` and `late`. If one differs between unpaced and 60 in
the same heat, the 60-frame check would refuse a good run after its seeds are spent. On older code
(`6da3eeb`, three courses, both rule sets, seeds 1 to 100) all 600 pairs were equal in every saved field
**(claim)**. The mind to be judged is not on this branch: race **tuning seeds only** in a copy at `53fa118`
(`git worktree add --detach <scratch>/p432 53fa118`, then install).

```sh
node scripts/relate/compare.mjs --courses rising-wolf --seeds 6 --rules 2 --fps unpaced --workers 3 \
  --save-baseline <scratch>/u.json --json > <scratch>/u-report.json      # then 60 and 30, to new names
```

- 7a. Repeat with `--rules 3`, and both on `garden-wall`. Compare `v2` and `mind` of each seed between
  unpaced and 60 as text (`JSON.stringify`). All must be equal: name every field that differs. At 30 some
  `mind` rows must differ, or you compare nothing.
- 7b. Build a folder from these files for HEAD, with a plan and ledger of one block of 6 made-up seeds.
  Change only the seeds: in the rows, in `seeds` and in the settings (add `seed-start`, as a string).
  `marks.mjs` should stop at T1. Take `candidate` out: it should print ratios and exit 2, naming only what so
  small a plan lacks. Does anything else in a real report stop it?

**Task 8. After the merge.** In the clone of task 3, put back to HEAD, merge `53fa118` (no push). Report
conflicts, and run the two test files on the result.

## 7. Checks to run

- `node --test tests/marks.test.js tests/measure-plan.test.js tests/comparison-plan.test.js
  tests/experiment-plan.test.js`, on Node 22 and, if there is one, Node 24.
- The hand-off checks of `verify.md` step 3, once, without `pnpm size` if nothing under `src/` changed. The
  builder was told to skip the full `pnpm test`: yours is the first.
- Step 6 of `verify.md`: with an empty diff under `src/`, `scripts/relate/heat-runner.mjs` and
  `minds-runner.mjs`, this track cannot reach a race. Show that and move on to the commands on skipped or
  loosened tests and on seeds. Seeds such as 940001 in the tests are made up: nothing races them.
- Step 5 of `verify.md`: skip it (the track raced nothing), except its question for tools: could a result
  mislead whoever decides from it? Leave any block of verification seeds unraced.

## 8. Grades for this job

- **Blocker:** a wrong verdict; a verdict where there should be none; a refusal that can be got round; a
  held-out run that starts when it must not; a refusal of BASE lost; a check that would refuse every good
  real run (task 7a), T1 aside; a false statement in the report or the guide that a mark depends on.
- **Should fix:** a new refusal that no test guards; guide steps that do not work; words and exit code that
  disagree.
- **Note:** the rest.

Put the table of attempts in the report, and make every attempt that got through a finding.
