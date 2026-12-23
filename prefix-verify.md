# Job: check the four small fixes on pull request #432 (verifier)

Read `common.md` first, then `prefix.md` beside this file. `prefix.md` is the builder's brief and
your list of what must hold. You are a **fresh verifier**: you did not build this, and you report
what you find.

- **Your checkout:** branch `claude/relate-prefix`. **You push nothing** and you change nothing in
  that checkout. Experiments go into scratch clones outside it, which you delete at the end.
- **BASE** is the commit of `claude/relate-decisions` that the builder started from (`53fa118` or
  later). Find it with
  `git fetch origin claude/relate-decisions && git merge-base HEAD origin/claude/relate-decisions`.
  If that prints the head of `claude/relate-prefix` itself, the branch has already been merged: BASE
  is then the parent of the builder's first commit. If your clone is too shallow for this, run
  `git fetch --unshallow`.
- **The builder's report** is in your starting message, or beside this file as `prefix-report.md`.
  If you find it in neither place, work from the branch alone and say so. Treat it as a claim. For
  each fix, run something that would fail if the claim were false.

If `claude/relate-prefix` is not on GitHub, there is nothing to check: report that and stop.

The builder was told to leave two things to the orchestrator: the corrections to the design records
ADR 0054 and 0055, and the merging of two more branches. Their absence is not a finding.

For Node 24, follow the section "Two versions of Node" in `prefix.md`. If your machine has none, say
which checks were done on Node 22 only.

## What to check

### 1. The pool of verification seeds (`scripts/relate/experiment-plan.mjs`)

- Search for seeds from 21000 to 29999 in use, in your own way rather than by repeating the
  builder's commands. Look at least in `tests/`, `scripts/relate/` and the JSON files under
  `src/assets/`. Say what you searched and found. A seed in that range that was raced or tuned on is
  a blocker.
- Run the gate yourself in a scratch clone. `prefix.md`, fix 1, shows how to clone, commit a plan
  and run `node scripts/relate/experiment-plan.mjs --branch <name>`. It races nothing. **Never push
  a branch named `claude/relate-exp-...`: that would start a real comparison.** The cases:

  | `start` | `seeds` | `--branch` | Must be |
  | --- | --- | --- | --- |
  | 29900 | 100 | `claude/relate-exp-verify-x` | accepted |
  | 29999 | 1 | `claude/relate-exp-verify-x` | accepted |
  | 20001 | 100 | `claude/relate-exp-verify-x` | accepted |
  | 29901 | 100 | `claude/relate-exp-verify-x` | refused |
  | 30000 | 1 | `claude/relate-exp-verify-x` | refused |
  | 20000 | 1 | `claude/relate-exp-verify-x` | refused |
  | 100001 | 1 | `claude/relate-exp-verify-x` | refused |
  | 29900 | 100 | `claude/relate-exp-x` | refused |
  | 1 | 100 | `claude/relate-exp-x` | accepted |

  "Accepted" prints a line that starts "Experiment:". "Refused" prints "Refused:" and exits with
  code 1. "No experiment:" is neither, and means the commit was not set up as `prefix.md` describes.
- `git diff BASE..HEAD -- scripts/relate/experiment-plan.mjs` must show the upper edge of the pool
  and nothing else: not the branch patterns, not the limits of 100 seeds and 24 cells, not the
  tuning range 1 to 100, not `LARGEST = 20000`. Any other widening is a blocker.
- In `tests/experiment-plan.test.js` the refused cases may only have moved to the new edge. A
  refused case that is gone without its counterpart at the new edge is a loosened test, and a
  blocker.
- No sentence or test may still name 20999 as the edge (`git grep -n 20999`).
- `node --test tests/experiment-plan.test.js tests/comparison-plan.test.js
  tests/measure-plan.test.js`, on both versions of Node.

### 2. `pnpm test:timing` (`package.json`)

- With nothing else running, run it twice on Node 22 and twice on Node 24. Give the test, pass and
  fail counts and the wall time of each run. Two tests are expected, one from each file in
  `tests/timing/`.
- On Node 24, run BASE's own command too:
  `node --test --test-isolation=none tests/timing/*.test.js`. It must run the same two tests.
- Show that the new command runs both files in one process, which is what the flag is for: for
  example, two scratch test files that print `process.pid`, run with the same flag, print the same
  number.
- The change may touch only that one script line. `git diff BASE..HEAD -- tests/timing` must be
  empty.
- A timing test that fails on your machine is a finding to report with its figures. Say whether BASE
  fails in the same way.

### 3. The new sentence in `CONTRIBUTING.md`

- "Can still pass" is the right strength. The test's header comment says flatly that a minority
  slowed by less than 2.5 times passes; the table shows that some such runs fail. The builder was
  told to leave the comment alone, so its wording is at most a note.
- Compare the sentence with the header comment of `tests/timing/shortcut.test.js`, with the limits
  in that file's code, and with the table under fix 3 in `prefix.md`. A sentence that says the test
  catches something it does not, or that something always passes which the table shows failing at
  times, is a blocker.
- `git diff BASE..HEAD -- CONTRIBUTING.md` must show only this sentence (or two) and the seed range
  of check 1.

### 4. The table of test times (`scripts/test-shards.mjs`)

There are three acceptable results. `prefix.md`, fix 4, explains why, and holds a decision taken
after these briefs were checked: where the measured times do not fit, the builder raises the unit
jobs from three to four and the coverage jobs from eight to nine in `.github/workflows/ci.yml`,
and changes nothing else there.

**If the table changed and the shard counts were raised:**

- Everything under "If the table changed on the branch" below, with the counts as they now are in
  `ci.yml` (the test reads them from there).
- `git diff BASE..HEAD -- .github/workflows/ci.yml` changes only: the `unit` matrix, the
  `coverage-tests` matrix, the line that merges the coverage reports, and comments that name a
  count. No time limit, job name, file list or other job. Anything else is a blocker.
- A count was raised only where three, or eight, did not fit: check by running the plan with the
  old count and the new table.
- The sentence in `CONTRIBUTING.md` that names the counts agrees with `ci.yml`.
- The checks that protect `main` (`verify`, `browser`, `frames`, `coverage`, `quality`) still exist
  under those names, and the job that merges coverage still needs every coverage shard.

**If the table changed on the branch:**

- `node --test tests/test-shards.test.js` passes on both versions of Node, and the test file itself
  is unchanged.
- Add up the planned seconds of each of the 3 unit and 8 coverage shards yourself from the table,
  and compare with what the script prints.
- Every test file is in exactly one unit shard, and every file outside `tests/timing/` in exactly
  one coverage shard. Compare the union of all shards with the files on disk, at BASE and at the
  head. `tests/circuit/` has its own CI job and is in neither. A file that no shard runs is a
  blocker.
- Compare at least three of the new plain times with the job logs, using the method in `prefix.md`
  (time stamps between files, not the sum of test durations), and check that the coverage figures
  are marked as estimates.

**If the builder left the table alone and gave a patch in the report:**

- `scripts/test-shards.mjs` is unchanged from BASE.
- Apply the patch in a scratch clone. `node --test tests/test-shards.test.js` must fail there, and
  only because the plans are too long. Two tests can fail for that cause: "each shard is expected to
  finish in half its limit on a typical runner" and "only the shard that holds the tile cache alone
  has more than ten minutes". If it passes, the table should have been committed: that is a "should
  fix".
- Check at least three of the plain times in the patch against the job logs, as above, and the
  planned seconds the builder gives for three and four unit shards and for eight and nine coverage
  shards.
- If you do not have the builder's report, say that the patch could not be checked.

Where the counts were not raised (the table changed with three and eight, or the builder left the
table alone), `.github/workflows/ci.yml` must be unchanged.

### 5. Nothing else moved

- `git diff --stat BASE..HEAD` lists only files that `prefix.md` allows.
- `git diff --stat BASE..HEAD -- src/ src/assets tests/fixtures` prints nothing.
- `pnpm format:check` passes.
- You need not repeat the full suite, the build or the offline build. Check that the builder's
  report shows them with totals, and say so if it does not.

This job races no heats.

## What your report must add

Use the sections of `common.md`, with these changes:

- **Outcome** starts with one word, **pass** or **fail** (fail if there is any blocker), then the
  head commit you checked and BASE.
- **What changed** is "nothing": you push nothing.
- **Findings**: grade each one **blocker** (a false sentence, a gate that lets through what it must
  refuse, a loosened test or limit, a test file that no longer runs, a race that could change),
  **should fix**, or **note**. For each give the file and line, what you ran, what it printed, and
  the smallest fix. Do not invent faults: if a check found nothing, say what you ran and that it
  held.
- One line for each of the five checks: held, did not hold, or not checked and why.
