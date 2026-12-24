# Do the two computations agree on the judged folder shape?

**Yes, at 39b62224.** On a first-block folder of the judged shape, filled with 100 real tuning seeds, both tools read to the end. Their means are equal, no interval end differs by more than 0.01, and both say PASS on Rising Wolf, exit 0 [run]. On 12 made-up folders with a known answer both are right every time [run].

**But the first tool stops working when the next round of plan code is merged. This blocks the judged run.** `claude/relate-p1-marks3` (f19170e0, and its newer head 048d315c) no longer exports `everListed` from `measure-plan.mjs`, and `learning-mark.mjs` imports it. Git reports no conflict in either file. After the merge the tool dies on import with **exit 1, which is also the code for a miss** [run].

These are tuning seeds. Every figure below judges nothing. No heat was raced, neither tool was changed, nothing was committed or pushed.

## What must change

1. **Blocking. Owner: `learning-mark.mjs`, together with whoever merges marks3.** Import `ledgerHistory` in place of `everListed`, and pass `ledgerHistory(openRepo(root)).entries`. In a scratch copy of the merged tree these two lines were enough: same figures and verdict on the real folder with `--ledger` [run]. `tests/learning-mark.test.js` fails at import on that tree too [run], so CI would show it. I did not run the patched tool without `--ledger`. Its owner should also decide whether to use the new `precedes`, as `marks.mjs` does.
2. **Before the block is registered. Owner: orchestrator.** Merge `paired-check.mjs` into the judged branch. It is only on the local branch `claude/relate-p1-interval2`, and `scripts/relate/` is in both code keys. The merge with marks3 has one conflict, in `scripts/test-shards.mjs` [run].
3. **Owner: orchestrator.** The run book in `CONTRIBUTING.md` names neither interval tool. Add the commands of part 5.
4. **`paired-check.mjs`: nothing that blocks.** Optional: refuse a folder in which no cell has code keys, and a heat of a mind with no turns. The first tool refuses both.

## 1. Made-up folders with a known answer

Twelve folders of all 144 cells, planned by the real `fillPlan('first')` and `planCells`. "Exact interval" is the law of the resampled mean worked out by convolution, with no random draw. All means are exact in both tools, for every course they share. **The largest gap between two ends, on any course, is 0.045**, on a course with made-up falls of about 12 a side. No verdict is wrong [run].

| case | pacing | sum | exact interval | first tool | second tool | means equal to the made-up sum | right verdict at the pacing | verdicts, exits | agree.mjs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| clear pass, noisy (-1.2) | unpaced | -212 | -1.7 to -0.415 | -1.695 to -0.41 | -1.71 to -0.435 | both | below zero (0.07% at or above 0) | PASS 0, PASS 0 | 0 |
| clear pass, noisy (-1.2) | 30 | -209 | -1.71 to -0.37 | -1.72 to -0.38 | -1.725 to -0.35 | both | below zero (0.13% at or above 0) | PASS 0, PASS 0 | 0 |
| no effect, noisy | unpaced | 4 | -0.72 to 0.755 | -0.71 to 0.7501 | -0.72 to 0.77 | both | not below zero (52.43% at or above 0) | MISS 1, MISS 1 | 0 |
| no effect, noisy | 30 | 2 | -0.735 to 0.74 | -0.745 to 0.755 | -0.735 to 0.725 | both | not below zero (51.53% at or above 0) | MISS 1, MISS 1 | 0 |
| the other way, noisy (+1.2) | unpaced | 277 | 0.77 to 2.01 | 0.765 to 2.02 | 0.775 to 2 | both | not below zero (100.00% at or above 0) | MISS 1, MISS 1 | 0 |
| the other way, noisy (+1.2) | 30 | 133 | 0.01 to 1.32 | 0 to 1.32 | 0.01 to 1.315 | both | not below zero (97.69% at or above 0) | MISS 1, MISS 1 | 0 |
| every pair one fall fewer | unpaced | -200 | -1 to -1 | -1 to -1 | -1 to -1 | both | below zero (0.00% at or above 0) | PASS 0, PASS 0 | 0 |
| every pair one fall fewer | 30 | -200 | -1 to -1 | -1 to -1 | -1 to -1 | both | below zero (0.00% at or above 0) | PASS 0, PASS 0 | 0 |
| every pair equal | unpaced | 0 | 0 to 0 | 0 to 0 | 0 to 0 | both | not below zero (100.00% at or above 0) | MISS 1, MISS 1 | 0 |
| every pair equal | 30 | 0 | 0 to 0 | 0 to 0 | 0 to 0 | both | not below zero (100.00% at or above 0) | MISS 1, MISS 1 | 0 |
| edge: 3 of 100 seeds one fall fewer | unpaced | -6 | -0.07 to 0 | -0.07 to 0 | -0.07 to 0 | both | not below zero (4.76% at or above 0) | MISS 1, MISS 1 | 0 |
| edge: 3 of 100 seeds one fall fewer | 30 | -6 | -0.07 to 0 | -0.07 to 0 | -0.07 to 0 | both | not below zero (4.76% at or above 0) | MISS 1, MISS 1 | 0 |
| edge: 4 of 100 seeds one fall fewer | unpaced | -8 | -0.08 to -0.01 | -0.08 to -0.01 | -0.08 to -0.01 | both | below zero (1.69% at or above 0) | PASS 0, PASS 0 | 0 |
| edge: 4 of 100 seeds one fall fewer | 30 | -8 | -0.08 to -0.01 | -0.08 to -0.01 | -0.08 to -0.01 | both | below zero (1.69% at or above 0) | PASS 0, PASS 0 | 0 |
| passes unpaced, no effect at 30 | unpaced | -200 | -1 to -1 | -1 to -1 | -1 to -1 | both | below zero (0.00% at or above 0) | MISS 1, MISS 1 | 0 |
| passes unpaced, no effect at 30 | 30 | 0 | 0 to 0 | 0 to 0 | 0 to 0 | both | not below zero (100.00% at or above 0) | MISS 1, MISS 1 | 0 |
| rules 2 lose 3 falls, rules 3 gain 1 | unpaced | -200 | -1 to -1 | -1 to -1 | -1 to -1 | both | below zero (0.00% at or above 0) | PASS 0, PASS 0 | 0 |
| rules 2 lose 3 falls, rules 3 gain 1 | 30 | -200 | -1 to -1 | -1 to -1 | -1 to -1 | both | below zero (0.00% at or above 0) | PASS 0, PASS 0 | 0 |
| pairs of a seed opposed (no spread by seed) | unpaced | -200 | -1 to -1 | -1 to -1 | -1 to -1 | both | below zero (0.00% at or above 0) | PASS 0, PASS 0 | 0 |
| pairs of a seed opposed (no spread by seed) | 30 | -200 | -1 to -1 | -1 to -1 | -1 to -1 | both | below zero (0.00% at or above 0) | PASS 0, PASS 0 | 0 |
| edge, noisy: mean near two standard errors | unpaced | -180 | -1.6 to -0.195 | -1.585 to -0.185 | -1.595 to -0.2 | both | below zero (0.64% at or above 0) | MISS 1, MISS 1 | 0 |
| edge, noisy: mean near two standard errors | 30 | -38 | -0.895 to 0.52 | -0.885 to 0.52 | -0.89 to 0.51 | both | not below zero (30.07% at or above 0) | MISS 1, MISS 1 | 0 |
| edge, noisy, another draw | unpaced | -105 | -1.25 to 0.195 | -1.24 to 0.19 | -1.26 to 0.185 | both | not below zero (7.73% at or above 0) | MISS 1, MISS 1 | 0 |
| edge, noisy, another draw | 30 | -185 | -1.605 to -0.24 | -1.595 to -0.24 | -1.605 to -0.245 | both | below zero (0.44% at or above 0) | MISS 1, MISS 1 | 0 |
12 folders of 144 cells, three to fourteen courses compared in each. Largest gap between two ends, any course: 0.0449. Rows wrong: 0

Two cautions:

- **0.045 is close to the 0.05 allowed.** This made-up data is about twice as noisy as real Rising Wolf rows. On real rows the largest gap is 0.01.
- **An upper end next to zero can still split the tools.** One sample moved through zero a fall at a time:

| sum | first, upper end | second, upper end | share of resamples at or above 0, exact | verdicts | agree.mjs |
| --- | --- | --- | --- | --- | --- |
| -50 | 0.010000 | 0.015 | 3.22% | MISS, MISS | 0 |
| -51 | 0.005000 | 0.01 | 2.89% | MISS, MISS | 0 |
| -52 | 0.000000 | 0.005 | 2.65% | MISS, MISS | 0 |
| -53 | -0.005000 | 0 | 2.38% | PASS, MISS | 1 |
| -54 | -0.014875 | -0.005 | 2.16% | PASS, PASS | 0 |
| -55 | -0.015000 | -0.01 | 1.98% | PASS, PASS | 0 |
| -56 | -0.020000 | -0.015 | 1.85% | PASS, PASS | 0 |

At -53 the tools give different verdicts, as in the earlier study, and `agree.mjs` exits 1. The interval code of both tools is the same as then. By the rule this is no verdict until explained. The tuning rows are far from it: their nearest upper end is -0.65.

## 2. Real heats in the judged shape

Falls a heat, learning on minus off, rules 2 and 3 together, 200 pairs a row [run].

| Course | Pacing | Sum | Mean, both tools | First tool, 95% interval | Second tool, 95% interval | Exact ends | Verdict, both |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Rising Wolf | unpaced | -194 | -0.97 | -1.295 to -0.66 | -1.285 to -0.65 | -1.285 to -0.655 | PASS |
| Rising Wolf | 30 | -204 | -1.02 | -1.355 to -0.695 | -1.345 to -0.685 | -1.355 to -0.69 | PASS |
| Garden Wall | unpaced | -10 | -0.05 | -0.12 to 0.02 | -0.12 to 0.015 | -0.12 to 0.02 | not judged |
| Garden Wall | 30 | -11 | -0.055 | -0.14 to 0.025 | -0.14 to 0.025 | -0.14 to 0.025 | not judged |
| Numa Woods | unpaced | 0 | 0 | 0 to 0 | 0 to 0 | not run | not judged |
| Numa Woods | 30 | 0 | 0 | 0 to 0 | 0 to 0 | not run | not judged |

- **Verdicts:** PASS and exit 0 from both. `agree.mjs` exits 0.
- **Two other checks.** The sums also come out of the untouched experiment files with `jq`, counted from the lists of causes. The exact ends come from the convolution.
- Falls a heat on Rising Wolf: 11.495 on and 12.465 off unpaced, 11.485 and 12.505 at 30.
- Garden Wall's interval includes zero at both pacings, so it shows no effect here. On Numa Woods, Logan Pass and Lake McDonald not one of the pairs differs in falls.
- The 30 real cells alone and the full 144 cells give the same figures.
- **Without `--ledger`, as the judged run will be read:** from a scratch clone at 39b62224 with the entry in its ledger file (not committed), the result is the same.
- **As the experiment saved them,** both tools refuse the files, exit 2.

### Everything made up or repeated

The same list is in `real-144/README.txt` and `real-30/README.txt`.

1. **Seed numbers.** 999000001 to 999000100 are labels for tuning seeds 1 to 100.
2. **The plan** `reshaped-tuning`. It is what `fillPlan('first')` returns, never registered or raced.
3. **The ledger entry,** given with `--ledger`.
4. **The code keys.** They are the real keys of cc565eda, the commit that raced, but worked out now.
5. **`measure.json`.** The experiment mark and the branch name are left out. Name, label, arguments and plan are new.
6. **The cells.** Each joins two experiment cells of 50 seeds and takes one course of five.
7. **`report.json` and the key of `baseline.json`.** Written now by `compare.mjs` of 39b62224 with only its racing replaced. On the experiment's own twelve cells the same script gave back all 60 saved course reports, the settings and the switches exactly [run].
8. **Only in `real-144`: 54 cells of the nine other courses** repeat two real heats fifty times.
9. **Only in `real-144`: 60 cells of the three later blocks** repeat the rows of seeds 1 to 100, without the arm.

No figure in the table rests on 8 or 9.

## 3. Does this prove anything?

**Yes, for the computation.** The falls, their pairing by seed, the arm, the rules and the pacing are all real. What is made up is labels and the wrapping.

**It does not prove the path:** the gate, 144 runners, the artifacts and the download. It also used the mind at cc565eda, not the final one.

**The smallest real run that settles the path is the rehearsal already in the marks3 run book:** all 144 cells, ten registered seeds above 500000 (3, 3, 2 and 2 a block), pushed through the real gate and fetched with `fetch-measure.mjs`. Nothing smaller tests all cell names. Neither interval tool can judge it, by design. Expect exactly this (tried on made-up rows in the merged tree) [run]:

- `paired-check.mjs DIR --from SEED --seeds 3`: figures, "INFORMATION ONLY" and exit 2.
- `learning-mark.mjs DIR`, once mended: "plan ... has no registered range of 400 seeds" and exit 2. So the first tool's reading of cells from CI stays untested until the judged run. Its cells differ from mine only in how they were written, so I think that risk is small [inferred].

The newer `compare.mjs` (branches compare2 and mind) adds two fields, `history` and `luck`, to the switches. Neither tool refuses them [run].

## 4. Refusals

80 kinds of folder, each through both tools [run]. On 46 both give the same exit code. On 34 one judges and the other refuses. In none do both judge and differ. `agree.mjs` exits 2 on all 34.

| Input | First tool | Second tool | Can the registered run meet it? |
| --- | --- | --- | --- |
| only the four judged cells | 2: the arm trunks on seeds 999000001-999000100 lacks garden-wall and numa-woods. The rule judges rising-wolf and prints garden-wall and numa-woods beside it | 0: PASS | No, unless someone fetches by hand |
| Garden Wall: one cell missing | 2: garden-wall, rules 2, unpaced did not race the arm trunks on seeds 999000001-999000100 | 0: PASS (beside: NOT COMPUTED. garden-wall, unpaced: seed 999000001 was raced under rules 3 and not under rules 2) | **Yes**: a failed job or a part fetch. The rule wants Garden Wall printed, so fetch again |
| Garden Wall missing altogether | 2: the arm trunks on seeds 999000001-999000100 lacks garden-wall. The rule judges rising-wolf and prints garden-wall and numa-woods beside it | 0: PASS | As above, but six cells would have to be missing |
| Bowman Lake (never judged): one unpaced cell missing | 2: bowman-lake, rules 2, unpaced did not race the arm trunks on seeds 999000001-999000100 | 0: PASS | **Yes**: any reported course. Re-run the failed job, fetch again |
| one cell marked as an experiment | 0: PASS | 2: cell made-up-r2-unpaced-rising-wolf-999000001-off is of an experiment, not of a comparison | No: the measurement workflow never writes the mark |
| every cell marked as an experiment | 0: PASS | 2: cell made-up-r2-30-bowman-lake-999000001-off is of an experiment, not of a comparison | No, as above |
| the plan is not in the ledger | 2: record block 999000001-999000100 for plan made-up in scripts/relate/held-out-blocks.json in the same push | 0: PASS | **Yes, by a wrong checkout.** The first tool is right |
| the ledger names another start | 2: record block 999000301-999000400 for plan made-up in scripts/relate/held-out-blocks.json in the same push | 0: PASS | No: the gate checks it before racing |
| the ledger entry is for other code | 2: plan made-up raced code cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc (race key dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd), a... | 0: PASS | No: the gate checks it before racing |
| an earlier first block on the same racing code, not named | 2: plan made-up is a new first block for racing code that already had one: plan older on seeds 998999001-998999400, race key ddddddddddddddddddddddddddddddddddddddddddddd... | 0: PASS | Only if a block is registered twice. The gate refuses it. The second tool cannot see it |
| a retry: the entry says after an earlier first block | 2: plan made-up is a retry after plan older. Learned trees are judged once, on the first block. The first block of this racing code is plan older, seeds 998999001-998999400 | 0: PASS | Only after a broken first run. The first tool then gives no verdict on this mark at all; the second does. The rule says no second try, so the first is right |
| --from is the second hundred | 0: PASS | 2: rising-wolf, unpaced, rules 2: seed 999000001 is outside the block 999000101 to 999000200 | **Yes, by a typing error** |
| --from is one seed late | 0: PASS | 2: rising-wolf, unpaced, rules 2: seed 999000001 is outside the block 999000002 to 999000101 | **Yes, by a typing error** |
| no cell has code keys | 2: made-up-r2-30-bowman-lake-999000001-off does not have the keys of its code | 0: PASS | No: the workflow stops first |
| a later block that also raced trunks | 0: PASS | 2: rising-wolf, unpaced, rules 2: seed 999000101 is outside the block 999000001 to 999000100 | No: fill-plan.mjs puts the arm on the first block alone |
| a tuning block that raced trunks | 0: PASS | 2: rising-wolf, unpaced, rules 2: seed 1 is outside the block 999000001 to 999000100 | No: the plan has no tuning block |
| the seeds of a judged cell in another order | 0: PASS | 2: cell made-up-r2-unpaced-rising-wolf-999000001-off does not report the 100 seeds from 999000001 that it was given | No: compare.mjs sorts them |
| a setting neither tool knows, in Garden Wall cells alone | 2: made-up-r2-30-garden-wall-999000001-off raced --pursuit on, not left out | 0: PASS (beside: NOT COMPUTED. cell made-up-r2-unpaced-garden-wall-999000001-off has a setting the rule does not know: pursuit on) | No: one compare.mjs writes all cells |
| a setting neither tool knows, in a 60-frame cell | 0: PASS | 2: cell made-up-r2-60-rising-wolf-999000001-off has a setting the rule does not know: pursuit on | No, as above |
| the switches say the arm learned (knows saw) | 2: made-up-r2-unpaced-rising-wolf-999000001-off raced the column trunks with knows saw, not none | 0: PASS | No: one compare.mjs. The second tool does not read `switches`; it reads trunksKnown in each heat |
| no switches in the report | 2: made-up-r2-30-bowman-lake-999000001-off raced the column mind with knows undefined, not saw | 0: PASS | No, as above |
| the wrong control recorded | 0: PASS | 2: cell made-up-r2-unpaced-rising-wolf-999000001-off raced rules 2 against the control v3 | No, only by hand |
| a heat of the mind without turns | 2: made-up-r2-unpaced-rising-wolf-999000001-off has in the column mind a heat without minds, on seed 999000004 | 0: PASS | Hardly: only if the engine died in a heat. The first tool catches it. The second does not |
| a report that contradicts its heats, for Garden Wall | 2: made-up-r2-unpaced-garden-wall-999000001-off reports other falls with the trees on on garden-wall than its saved heats give | 0: PASS (beside: NOT COMPUTED. cell made-up-r2-unpaced-garden-wall-999000001-off reports 12 falls a heat with learning on, but its saved heats give 11) | No: a cell is written whole |
| a report that contradicts its heats, for Bowman Lake | 2: made-up-r2-unpaced-bowman-lake-999000001-off reports other falls with the trees on on bowman-lake than its saved heats give | 0: PASS | No, as above |
| a report that contradicts its heats, for Rising Wolf at 60 frames | 0: PASS | 2: cell made-up-r2-60-rising-wolf-999000001-off reports 12 falls a heat with learning on, but its saved heats give 11 | No, as above |
| a Garden Wall heat without falls | 2: made-up-r2-unpaced-garden-wall-999000001-off lacks the falls of seed 999000004 | 0: PASS (beside: NOT COMPUTED. cell made-up-r2-unpaced-garden-wall-999000001-off, seed 999000004, learning on: null is not a count of falls) | No, as above |
| a Garden Wall cell lacks a heat | 2: made-up-r2-unpaced-garden-wall-999000001-off reports other seeds than it saved for garden-wall | 0: PASS (beside: NOT COMPUTED. cell made-up-r2-unpaced-garden-wall-999000001-off reports other seeds than it saved) | No, as above |
| falls that do not match their causes | 0: PASS | 2: cell made-up-r2-unpaced-rising-wolf-999000001-off, seed 999000004, learning on: 11 falls, but 10 falls by cause | No, only by hand |
| one heat has no control | 0: PASS | 2: cell made-up-r2-unpaced-rising-wolf-999000001-off has no heat of the control for seed 999000004 | No, only by hand |
| the heats of rules 2 copied into rules 3, equal means | 0: PASS | 2: cell made-up-r2-unpaced-rising-wolf-999000001-off and cell made-up-r3-unpaced-rising-wolf-999000001-off raced different heats, but their baseline.json have one key | No, only by hand |
| the unpaced heats copied into 30, equal means | 0: PASS | 2: cell made-up-r2-30-rising-wolf-999000001-off and cell made-up-r2-unpaced-rising-wolf-999000001-off raced different heats, but their baseline.json have one key | No, only by hand |
| a 60-frame baseline.json cut short | 0: PASS | 2: cannot read baseline.json of cell made-up-r2-60-rising-wolf-999000001-off: Unexpected end of JSON input | Only a broken download. Fetch again |
| a later cell without report.json | 0: PASS | 2: cannot read report.json of cell made-up-r2-30-logan-pass-999000101-off: ENOENT: no such file or directory, open '<folder>/cells/made-up-r2-30-logan-pass-999000101-off/... | Only a broken download. Fetch again |

A 35th case is the merge fault above: the first tool exits 1 without judging and the second judges. **The registered run will meet it unless the first tool is mended.**

**In short, the registered run can meet four:** a missing cell, the wrong checkout, a wrong `--from`, and the merge fault. A broken download is a fifth, unlikely one. In none of them does a wrong verdict stand if both tools are run and `agree.mjs` exits 0.

**Both read (PASS), 14 kinds:** the first block, whole (144 cells); the first block as the code of f19170e0 plans it; only the first block of 100 seeds, five courses (30 cells); only the twelve cells of the three courses; Bowman Lake missing altogether; the cells at 60 frames missing; a later block missing; an earlier first block on other racing code; the first 100 seeds as two blocks of 50; a tuning block without the arm; a second arm in the first block (placebo); another arm alone in a later block (placebo); a stray file beside the cells; a hidden part folder.

**Both refuse (exit 2), 32 kinds:** a judged cell missing; Rising Wolf missing under rules 3, both pacings; the second block alone; the second block, beside the first; the 60-frame follow-up alone; the 60-frame follow-up beside the first; the rehearsal (f19170e0); two whole first blocks of two plans; Rising Wolf under rules 3 from another plan; one plan, its text changed in a judged cell; one plan, its text changed in a Bowman Lake cell; two commits: a judged cell; two commits: a cell of a later block; the code key of one cell differs; the race key of one cell differs; one cell without code keys; the arm on 99 seeds and not on the hundredth; a seed missing in a judged cell; a seed twice in a judged cell; a seed outside the block; knows own in one judged cell; a field of 6 in one judged cell; a setting neither tool knows, in every cell; the plan sets learning on; a judged cell without the arm; one heat without the arm; on and off exchanged in heats and report; a report that contradicts its heats; a judged heat without falls; a judged baseline.json cut short; a judged cell twice, under another folder name; an empty folder beside the cells.

Changed since the earlier study: exchanged sides, two plans, and code keys that differ between cells are now refused by both. An experiment's mark, a missing plan entry for this code, and a retry are new.

## 5. How to judge the registered run

Use a full clone at the newest plan commit, the results folder outside it, and the first block's folder alone. `BRANCH` is the pull request's branch. `p1-final` is the plan id of the run book.

```sh
git fetch origin '+refs/heads/*:refs/remotes/origin/*' && git checkout --detach origin/BRANCH
git status --short --untracked-files=all          # must print nothing
node scripts/relate/fetch-measure.mjs p1-final --run RUN_ID --out ../results/p1-final   # no "missing" line
jq '.[] | select(.plan == "p1-final") | .start' scripts/relate/held-out-blocks.json      # 1200001, as registered
node scripts/relate/learning-mark.mjs ../results/p1-final                   # no --ledger
node scripts/relate/paired-check.mjs ../results/p1-final --from 1200001     # the number jq printed
# then compare the two outputs line by line: equal means, interval ends within the measured gap, the same verdict
```

- **`--ledger` is never given.** With it the first tool does not look at the ledger's history.
- **Believe an exit code only beside its line** "PASS:" or "MISS:". Exit 1 with neither is a crash.
- If a cell is missing, re-run the failed jobs and fetch again. Do not judge the rest.
- If `agree.mjs` exits 1, there is no verdict until the pull request explains the difference.

**The pull request may say:**

- Two separately written programs read the same saved heats and gave the same means, ends within the measured gap, and the same verdict.
- Both intervals for Rising Wolf at both pacings, and both for Garden Wall and Numa Woods as printed and not judged.
- The tools were tried beforehand on tuning seeds in the same folder shape.

**It may not say:**

- That the agreement confirms the heats. Both read the same files from `compare.mjs`, so a fault in racing or counting would be in both.
- That Garden Wall or Numa Woods passed or failed, or that Garden Wall shows an effect if its interval reaches zero in either tool.
- That the second tool checked the registration. It trusts `--from`.
- Any figure of this report as evidence for the mark.

## How it was run

- Both tools: worktree `(a local worktree)` at 39b62224eeb100dd01977cba402dee7ff0fe5c03, clean before and after.
- Merged tree: the `git merge-tree` result of 39b62224 with 048d315c for `scripts/`, with three files from compare2 (761407e0) and `src/` from mind (672cd206). It is my approximation of the coming commit, not a real merge.
- All in `(the orchestrator's scratch folder)/round2/`: `build-real.mjs`, `fold.mjs`, `known.mjs`, `walk.mjs`, `exact-real.mjs`, `refusals2.mjs`, `rehearse.mjs`, `lib2.mjs`, outputs in `out/`, folders `real-30/` and `real-144/`. The made-up folders, the clone and the merged tree were deleted. `refusals2.mjs` needs `f19/` (scripts and src of f19170e0), `rehearse.mjs` needs `soon/` (the merged tree), and `exact-real.mjs` needs `rows/`, which `build-real.mjs build` writes.
- My first run of the refusals was wrong: my script changed a flags object that `fillPlan` shares between plans. I fixed the script and ran all 80 again.

## Not done

- No folder from CI in this shape: none exists here.
- The full test files of the two tools were not run at 39b62224.
- The first tool, mended, was not run without `--ledger` on the merged tree.
- The refusals were not run on the merged tree, only at 39b62224.
