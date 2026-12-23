# Track J: the judging tool follows decisions 11 and 13 to 15

**Outcome.** The tool now judges 20 cells on five courses, reports other courses apart, checks the 60 fps race against the unpaced one, and pools a second block for one or two missed cells. Branch `wip/p1-marks2`, four commits on c323f62. Its tests pass on Node 22 and 24. No heat was raced on held-out or verification seeds and none was registered. Nothing has run on GitHub.

**One thing blocks a verdict today.** [run] `compare.mjs` on this base records `candidate: "off"` in every report. `DEFAULTS` in `measure-plan.mjs` does not know that setting, so `marks.mjs` would refuse every real cell ("raced --candidate off, not left out as its plan says"). The brief says to leave `DEFAULTS` alone. It must be brought in line with `compare.mjs` before the final run, or 400 seeds are raced without a readable verdict. The fault is older than this track.

## What a plan may say

**A first plan.** A block may now set `fps` and `courses` as well as `seeds` and `ablate`:

```json
{ "id": "p1-final", "seeds": 100, "rules": [2, 3], "fps": ["unpaced", 30],
  "courses": ["logan-pass", "rising-wolf", "lake-mcdonald", "garden-wall", "numa-woods"], "ablate": [],
  "blocks": [
    { "label": "held-out-1", "start": N, "fps": ["unpaced", 60, 30], "courses": ["...all 14..."], "ablate": ["trunks"] },
    { "label": "held-out-2", "start": "N+100" }, "..." ] }
```

**A second plan.** It has no `rules`, `fps`, `courses`, `ablate` or `split`:

```json
{ "id": "p1-final-second", "seeds": 100, "flags": { "learning": "off" },
  "second": { "of": "p1-final", "cells": [{ "course": "garden-wall", "rules": 2, "fps": "unpaced" }] },
  "blocks": [ "four held-out blocks of 100" ] }
```

Its ledger entry has one new field: `"secondOf": "p1-final"`. That is how the checks know a second of a second, or a rival second block, once the first plan is gone from the file.

## Steps

**First block**

1. After the other builder's merge, settle the points under "After the merge". Push everything else first.
2. From the worktree root: `node (orchestrator scratch)/p1b/plans/fill-final.mjs <first seed> <YYYY-MM-DD>`. It writes the plan and the ledger entry.
3. Commit both files together, last. `git fetch origin`, then `node scripts/relate/measure-plan.mjs --before origin/<branch>`. It must list **144 cells** and name no gap.
4. Push. The `plan` job says whether it starts.
5. `node scripts/relate/fetch-measure.mjs p1-final --out DIR`, until nothing is missing.
6. `node scripts/relate/marks.mjs DIR` (`--markdown` or `--json`). Exit 0 pass, 1 miss, 2 no verdict.

**Second block**, only if one or two cells miss

1. **Change no tracked file but the plan and the ledger after the first run**, not even a document. `node scripts/relate/code-key.mjs` must print the `code` found in `DIR/*/measure.json`.
2. `node .../plans/fill-second.mjs <first seed> <YYYY-MM-DD> <course:rules:fps> [<course:rules:fps>]`, with the cells `marks.mjs` printed. The `flags` in `second-template.json` must equal the first plan's.
3. Commit, check, push and fetch as above, into DIR2 (4 cells a missed cell).
4. `node scripts/relate/marks.mjs DIR --second DIR2`.

## Cells

Final template: 84 on the first block (14 courses x 3 pacings x 2 rule sets) and 60 on the other three, so **144**, limit 256. [estimate] About 20 runner-hours, near 3 hours at eight at a time, scaled from the 65-minute mean of the older cells in `plan400.md`.

## What is compared

- **60 fps check.** For each seed raced at 60, all that `compare.mjs` saved of the control's heat (`v2`) and the mind's heat (`mind`), by hash of the whole object: times, scores, overtakes, falls and causes, lanes ridden at each station, shortcuts, shoves, tow, quality measures, turn and intent counts. Nothing is left out. Feature arms are not compared.
- **Same code.** Each runner hashes `git ls-tree -r HEAD` (mode, content hash and path of every tracked file) without `measure-plan.json` and `held-out-blocks.json`, and refuses if the checkout has any change or extra file. The key goes into `measure.json` as `code`. `marks.mjs` requires one key inside a run, and the same key in both runs. The Node version is not in the key: runners take the newest Node 24.
- **Same settings.** Every setting `compare.mjs` recorded, except which heats (seeds, courses, rules, fps, arms) and where output went.

## Refusals

[run] I turned each check off in a scratch copy and ran the tests. All below were caught, except the "unknown key" row, which has a test but which I did not turn off (it is the old shared `only` helper). My first round was invalid (the edit broke the syntax), so I fixed the script and repeated it. That round left six checks of `marks.mjs` uncaught: five now have tests, and I removed one that could never fire.

New or changed in the plan (`tests/measure-plan.test.js`):

| Message | Test |
| --- | --- |
| `block X: fps / courses must be a list / repeats an entry / has an unknown entry` | a block can race pacings and courses of its own |
| `the plan has N cells, and GitHub starts at most 256 jobs from one matrix` | a plan has no more cells than one matrix can start |
| `secondOf must be the id of the first plan` | a plan holds only known fields and values |
| `second.of must be the id of the first plan` | a second plan is refused unless... |
| `second.cells must list 1 to 2 cells` | same |
| `second.cells has a cell that is not judged` | same |
| `second.cells lists a cell twice` | same |
| `a plan cannot be the second block of itself` | same |
| `second.of must name a plan with one range of 400 seeds` | same |
| `plan X is itself a second block, and there is no third` | same |
| `plan X already has a second block, raced by plan Y` | same |
| `record one range of 400 seeds for plan X ... with "secondOf"` | same |
| `a second plan has 4 held-out blocks of 100 seeds and no other` | same |
| `a second plan has an unknown key: rules` (fps, courses, ablate, split) | same |
| `... has plan X as the second block of Y, so it needs "second"` | same |
| At the push: `was not registered before this push`, `is itself a second block`, `already had a second block` | a second block starts once... |
| `the checkout has changes that HEAD does not hold` (code key) | the code key changes with any tracked file... |

New in `marks.mjs` (`tests/marks.test.js`):

| Message | Test |
| --- | --- |
| `does not have the key of its code`, `raced different code` (inside a run) | results that do not belong together... |
| `did not report X and it alone` | same |
| `the 60 fps race is not the unpaced race: the mind differs on rules R, C, seed S` | the 60 fps cells must equal... |
| `plan X is the second block of plan Y: give that plan's folder first` | a second block counts only as... |
| `is not a second block`; `is the second block of another plan` | same |
| `gives no verdict, as it lacks ...` | same |
| `no cell of plan X missed`; `N cells ... missed, which is a miss outright` | same |
| `raced C, which did not miss`; `left out C, which missed` | same |
| `the two plans raced different code`; `raced --K a and plan Y b` | same |
| `--second is given once` | same |

A missing or repeated seed and a missing cell use the old messages, tested for both blocks. The untouched older checks of `measure-plan.mjs` keep their tests; I did not turn those off one by one.

## Choices to know about

1. **One runner per course**, as the brief asks. With learning on, a rider therefore starts each course fresh. Before, what it learned carried across the courses of a cell. The order of a plan's courses no longer counts as a change.
2. **A manual start** now has 60 cells instead of 12, since it follows the comparison set.
3. **A reported course whose 60 fps race differs** is stated in the report but does not stop the verdict. The brief says reported courses never do. Incomplete or inconsistent evidence on one (a missing cell, a control that differs between pacings) is still refused.
4. **If a judged 60 fps heat differs**, the tool says those cells must be raced on 400 seeds and judged. It cannot judge them yet: with any difference it gives no verdict. That would need a new rule for 30 cells.
5. **400 is exact.** 500 seeds gives no verdict.
6. **At the push** I added three checks beyond the brief, read from history, so that editing the ledger cannot free a second block. The gate does not compare code or settings; `marks.mjs` does, after the seeds are spent. Step 1 of the second block guards that.
7. **Old results.** `fetch-measure.mjs` still finds cells named the old way but lists the new names as missing. `marks.mjs` refuses them, as they have no `code`.

## After the merge

- `DEFAULTS`: must hold every setting `compare.mjs` records by default (`candidate` today), or no real cell can be read. Add a test in that direction: today's only checks the reverse.
- `FLAGS`: must allow what names the built mind. `candidate`, `payoffs`, `entry` and the like are refused now.
- `marksGaps`: refuses a verdict for any flag not at its default except learning. If the built mind needs a flag, it must be the value required.
- `checkRace` passes only `learning` and `map` to `comparisonArms`. [run] `trunks` is refused: "--ablate trunks requires --candidate on".
- `dispatchPlan` still names the old arms.
- `planCells` passes `flags` through, and the `compare` job adds only `--workers`, `--save-baseline`, `--json`.
- **Re-run:** both fill scripts with the real arm and flags, then `measure-plan.mjs --before` (expect 144 cells, no gap), then one real tuning cell through the workflow and `marks.mjs`. It should stop only for "no held-out block", so also check that its recorded settings match `DEFAULTS`.

## Checks

- [run] `flock ... node --test tests/marks.test.js tests/measure-plan.test.js tests/comparison-plan.test.js`: 53 of 53 on Node 22.24.0. After the last edit to `marks.mjs`, `tests/marks.test.js` again: 13 of 13.
- [run] Node 24.24.0: 40 of 40 (plan and comparison plan), 13 of 13 (marks, after the last edit).
- [run] `pnpm format:check` clean. `actionlint` 1.7.7 with `shellcheck` 0.10.0: exit 0.
- [run] Templates, in a throwaway clone with `map` in place of `trunks` and stand-in seeds 999000001 and 999001001 (never raced): 144 and 8 cells accepted, no gap named, and the same code key before and after both plans.
- [run] The workflow's compare step, from the YAML, on tuning seed 1 of Logan Pass, rules 2: exit 0, `code` written.
- [run] `exp-arms-1` (tuning seeds, three courses) wrapped as a scratch folder with relabelled seeds: all 600 pairs of heats at 60 fps equal the unpaced ones in every field, and every ratio agrees with my own sums to 2e-16. It exits 2, as it lacks two courses and 300 seeds. The wrapper wrote the settings itself, so this does not exercise the `candidate` problem.

## Not verified

- Anything on GitHub: a 144-job matrix, the `code` field from a real runner, fetching the new names.
- The built mind, the arm `trunks` and its flags.
- A verdict (exit 0 or 1) on real data: only synthetic folders have the full shape.
- Runner time of a cell with one course.
- The full `pnpm test`, build and browser checks: not run, as the brief says.

## Note for the ADR

`secondOf` in the ledger and the code key over all tracked files are lasting choices. Rejected: `baselineKey` as the key, because it covers only `src`, `scripts/relate`, the lockfile and the terrain, and also hashes seeds and settings; and comparing commits, because the plan itself changes them.
