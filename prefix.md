# Job: four small fixes on pull request #432 before its independent review (builder)

Read `common.md` first. You are a **builder**. A fresh verifier on another machine checks your
branch afterwards, against `prefix-verify.md`; you need not read that file.

- **Your checkout:** branch `claude/relate-decisions` (draft pull request #432), at or after commit
  `53fa118`. **Your branch:** `claude/relate-prefix`. Create it from that checkout and push only
  there.
- Right after creating the branch, note `git rev-parse HEAD`. This brief calls it **BASE**. Put it
  in your report.

## Why this job exists

Pull request #432 lets each rival learn struck trees in its own graph and go round them, and brings
the tools that measure it. An independent review of the whole pull request comes next. The four
faults below are already known, so the review should not have to find them again. **None of these
fixes may change a race.** They touch one tool script, its test, one package script, the guide and,
if it can be done, one table of test times.

Not your job, so do not go looking for them: the corrections to the design records ADR 0054 and
0055, and the merging of two more branches. The orchestrator does both, because they need a design
record that is not on GitHub yet.

You may change only these files:

- `scripts/relate/experiment-plan.mjs` and `tests/experiment-plan.test.js` (fix 1)
- `package.json`, one script line (fix 2)
- `CONTRIBUTING.md`, one range (fix 1) and one or two sentences (fix 3)
- `scripts/test-shards.mjs`, the table and its comment (fix 4)
- `.github/workflows/ci.yml` and one sentence of `CONTRIBUTING.md`, only for the two shard counts
  and only if fix 4 needs them (see the decision under fix 4)

`common.md` tells you to stop if another open pull request changes a file you need outside the
lane's folders. On 2026-12-23 the only open pull requests were #432 itself and the drafts #408 and
#409. Both drafts change `CONTRIBUTING.md`. They do not stop you: they belong to this lane and will
be replaced by new pull requests (decision 2). Repeat the check. If any **other** open pull request
changes one of the files above, leave out the fix that needs that file and report it.

Line numbers below were read at `53fa118`. If one is off, find the code by what it says. Do the
fixes in this order, one commit each.

## Fix 1. Widen the pool of verification seeds to 20001 to 29999

A branch named `claude/relate-exp-<name>` can start a comparison on GitHub's runners from a
committed plan, `scripts/relate/experiment-plan.json`. The gate `scripts/relate/experiment-plan.mjs`
decides which seeds a plan may race: 1 to 100 on any such branch, and on a branch named
`claude/relate-exp-verify-<name>` also a pool kept for checking a finished choice once. That pool is
`const VERIFY = { first: 20001, last: 20999 }` (line 29). It is nearly used up.

**First show that 21000 to 29999 is unused.** Search `tests/*.js` and `tests/timing/`, the names and
small JSON files of `tests/fixtures/`, `scripts/relate/` (with `held-out-blocks.json`), and the JSON
files under `src/assets/` for numbers in that range used as a seed. Leave out
`tests/fixtures/skyline.json`, which is one very long line. A first look at `53fa118` over the
tests and `scripts/relate/` found none: the hits were sample rates, distances, coordinates and the
refusal test below. Repeat it yourself and say what you searched and found. If a seed in the range
is in use, stop this fix and report it.

**Then change:**

- The constant: `last` becomes 29999.
- `tests/experiment-plan.test.js`, the test "only tuning seeds can be reached, or the verification
  pool on a branch for it" (about lines 135 to 178):
  - Accepted on a verify branch and refused on an ordinary one: keep `[20001, 100]` and
    `[20900, 100]`, and add `[29900, 100]`.
  - Refused on both: `[20901, 100]` and `[21000, 1]` are inside the new pool, so they become
    `[29901, 100]` and `[30000, 1]`. Add `[100001, 1]`. Keep every other entry, `[20000, 2]`
    included.
- `CONTRIBUTING.md`, about line 174: "seeds 20001–20999" becomes "seeds 20001–29999".
- Search the repository for `20999` and `21000` to find any other sentence or test that names the
  old edge.

**Leave alone:** which branches may use the pool, at most 100 seeds a block, at most 24 cells a
plan, the tuning range 1 to 100, and `const LARGEST = 20000`. `LARGEST` is a separate rule: no flag
or arm name may hold a whole number above it. It must stay below the pool. The other uses of 20001
in the tests concern the pool's lower edge, that rule or the held-out gate, and stay as they are.
Held-out seeds start at 100001 (`HELD_OUT` in `scripts/relate/measure-plan.mjs`), so the ranges do
not meet.

**Proof:**

1. `node --test tests/experiment-plan.test.js tests/comparison-plan.test.js
   tests/measure-plan.test.js`, on Node 22 and on Node 24 (see "Two versions of Node").
2. The gate itself, in a scratch clone outside your checkout. Commit the fix on your branch first: a
   clone holds only what is committed. The gate only prints what a push would start; it races
   nothing. **Never push a branch named `claude/relate-exp-...`: that push starts a real
   comparison.** Remove the clone's remote so that it cannot happen:

   ```sh
   git clone <your checkout> <scratch>/gate && cd <scratch>/gate && git remote remove origin
   ```

   Replace `scripts/relate/experiment-plan.json` with the plan below, commit it, and run
   `node scripts/relate/experiment-plan.mjs --branch <name>`. The gate reads the last commit, not
   the working tree, and compares it with its parent. So the plan must be committed, in an ordinary
   commit, with an `id` that differs from the parent's. For the next case, change the plan and
   `git commit --amend` in this clone.

   ```json
   {
     "id": "exp-gate-check",
     "blocks": [{ "label": "edge", "start": 29900 }],
     "seeds": 100,
     "rules": [3],
     "fps": ["unpaced"],
     "courses": ["logan-pass"],
     "ablate": []
   }
   ```

   | `start` | `seeds` | `--branch` | Expected |
   | --- | --- | --- | --- |
   | 29900 | 100 | `claude/relate-exp-verify-x` | accepted: "Experiment: ..." and one cell |
   | 29901 | 100 | `claude/relate-exp-verify-x` | "Refused: ...", exit code 1 |
   | 29900 | 100 | `claude/relate-exp-x` | "Refused: ...", exit code 1 |
   | 30000 | 1 | `claude/relate-exp-verify-x` | "Refused: ...", exit code 1 |
   | 100001 | 1 | `claude/relate-exp-verify-x` | "Refused: ...", exit code 1 |

   A line that starts "No experiment:" is neither an acceptance nor a refusal. It means the commit
   was not set up as described. Paste the output of each case.

## Fix 2. Make `pnpm test:timing` run on Node 22 as well as Node 24

`package.json` line 25 is
`"test:timing": "node --test --test-isolation=none tests/timing/*.test.js"`. Node 22.24.0 refuses
the flag: `node: bad option: --test-isolation=none`, exit code 9. `AGENTS.md` supports Node 22.12
and later.

The flag's older name is `--experimental-test-isolation=none`. Both Node 22.24.0 and Node 24.24.0
accepted that spelling when it was tried on `tests/timing/payoff.test.js` with no test selected. So
the expected fix is that one word. Check that it runs the same tests in one process on both. If it
does not, make the script choose the spelling by Node version in the smallest readable way, and say
so.

- Change only that script line. Leave `.github/workflows/ci.yml` alone. Its line 102 uses the newer
  spelling for a different test, `tests/circuit/memory.test.js`, on Node 24, where it works. CI does
  not call `pnpm test:timing`: it runs the two timing files inside the `unit` jobs.
- Change no limit, no test and no file list. `git diff` of this commit under `tests/` must be empty.

**Proof:**

1. "One process": in a scratch folder write two tiny test files that each print `process.pid`, and
   run them with the flag you chose, on each Node. Both must print the same number. Without the
   flag they print two.
2. With nothing else running, `pnpm test:timing` three times on Node 22 and three times on Node 24.
   For every run give the test, pass and fail counts and the wall time. Two tests are expected, one
   in `tests/timing/payoff.test.js` and one in `tests/timing/shortcut.test.js`. Copy the shortcut
   test's own summary line ("median trial ... ms, ... of a ... reference, ...") from one run on
   each Node. A failing timing test is a finding to report with its figures. Adjust nothing for it.

## Fix 3. Say in the guide what the shortcut timing limit still lets through

`tests/timing/shortcut.test.js` times the "shortcut trial", in which a mind tries a shortcut inside
a graph transaction and rolls it back. It holds three limits: the median trial under 1.5 times a
fixed Relate transaction run in turn with it, the median under a 40th of the calibration unit, and
few slow trials. The third takes the share of trials that use over 2.5 times their median CPU time,
less the same share of the reference transactions, and keeps it under 0.03.

`CONTRIBUTING.md` (about line 91, the paragraph that starts "Run `pnpm test` without competing
workloads") describes the three limits but not what passes them. Add that in one or two plain
sentences right after the sentence on the third limit: a large minority of trials, each up to about
twice as slow as it should be, can still pass. Make no other edit for this fix.

The sentence must agree with the test's header comment, which ends: "Fewer than that, or a minority
slowed by less than 2.5 times, still passes." ("Fewer than that" is fewer than one trial in twenty
at three times as long.) It must also agree with these figures, measured on Node 22 on an idle
machine by a verifier who slowed some of the trials on purpose (commit `5a47c21`, which is in #432):

| Trials slowed | By a factor of | Runs in which the test failed |
| --- | --- | --- |
| 1 in 10 | 1.5 | 0 of 2 |
| 1 in 10 | 2 | 1 of 2 |
| 1 in 5 | 1.5 | 0 of 2 |
| 1 in 5 | 2 | 2 of 2 |
| 1 in 3 | 1.5 | 0 of 2 |
| 1 in 3 | 2 | 1 of 2 |
| 2 in 5 | 1.6 | 0 of 3 |
| 2 in 5 | 1.8 | 1 of 3 |
| 2 in 5 | 2 | 1 of 3 |
| 2 in 5 | 2.3 | 3 of 3 |
| 1 in 10, 1 in 5, 1 in 3 | 2.4 and 3 | 12 of 12 |
| 1 in 20 | 3 | 2 of 2 |

So do not write that such a slowdown always passes, nor that everything under 2.5 times passes. The
header comment is blunter than the figures on that last point: write "can still pass", and leave the
comment as it is. Do not claim that the test catches anything it does not. The proof is the sentence
itself: quote it in your report beside the rows it rests on.

## Fix 4. Give the slow new test files their times in the shard table

`scripts/test-shards.mjs` shares the test files among three `unit` jobs and eight `coverage-tests`
jobs on GitHub. It uses the table `SECONDS`: for each slow file, seconds on a typical runner, plain
and under coverage. By its own comment, the table is for files that take at least 5 s plain or 10 s
under coverage. Any other file counts as 1 s and 2 s. Several new, slow test files have no entry, so
some jobs run longer than planned. In CI run 51356130572 (commit `53fa118`) nothing failed, but six
jobs passed half of their ten-minute limit: unit 1 (381 s) and 3 (357 s), and coverage 2, 3, 6 and 7
(321 to 375 s). All were planned at about 260 to 280 s.

**Expect a conflict, and do not force it.** `tests/test-shards.test.js` demands that every shard's
planned seconds plus 15 stay within half the job's limit, so at most 285 s for a ten-minute job.
Today the three unit shards plan 279, 279 and 278 s. A trial calculation with the four biggest
missing files and a corrected `intent` gives 338 s for each of the three unit shards, and 285 to
286 s for the coverage shards. In the coverage plan, `map-cache.test.js` (267 s) would then also get
other files beside it. Two tests in `tests/test-shards.test.js` would fail for this one
cause: "each shard is expected to finish in half its limit on a typical runner" and "only the shard
that holds the tile cache alone has more than ten minutes". Four unit shards would plan about 254 s
each and nine coverage shards at most 267 s.

**Decided by the orchestrator on 2026-12-23, after this brief was checked: if the measured entries
do not fit, the unit jobs go from three to four and the coverage jobs from eight to nine.** The
pull request adds slow tests, and more runners are the honest answer to that; no limit moves. So:

1. Work out the new entries, as described below.
2. Put them in the table and run `node --test tests/test-shards.test.js`.
3. If it passes with three and eight, commit the table and change nothing else.
4. If only those two tests fail, or one of them, raise the counts in `.github/workflows/ci.yml`:
   the `unit` matrix to `[1, 2, 3, 4]`, the `coverage-tests` matrix to `[1, ..., 9]`, the line that
   merges the reports to `coverage-{1,...,9}`, and the comments beside them that name a count.
   Change the one sentence of `CONTRIBUTING.md` that says the files are shared "among three runners
   and coverage among eight". The test reads the counts from `ci.yml`, so it needs no edit. Raise
   only the count that is needed: if three unit shards fit, leave them at three, and the same for
   coverage. Then run the test again; it must pass on both versions of Node. Commit the table and
   the counts together, with the planned seconds before and after in the message.
5. Change nothing else in `ci.yml`: no time limit, no job name, no file list, no other job. The
   checks that protect `main` are named `verify`, `browser`, `frames`, `coverage` and `quality`;
   none of them may be renamed or removed. Do not shrink a figure, leave out a file or loosen the
   test to make anything fit.
6. If the test still fails with four and nine, take all of fix 4 out again, commit nothing for it,
   and give the entries in your report as a patch with the planned seconds for each count you
   tried.

**How to get the unit times.** Read the logs of the three unit jobs of run 51356130572:

```sh
gh api repos/johnymontana/freestyle-biathlon/actions/jobs/158664047346/logs   # unit (1)
gh api repos/johnymontana/freestyle-biathlon/actions/jobs/158664046966/logs   # unit (2)
gh api repos/johnymontana/freestyle-biathlon/actions/jobs/158664046901/logs   # unit (3)
```

- A log prints test names, not file names. The files of a shard run one after another in
  alphabetical order. `node scripts/test-shards.mjs unit N/3` prints that list for the table as it
  stands; run it at `53fa118`, before you edit the table. Match each top-level test name to its
  file.
- Some names are built in a loop, for example `test(id + ' ridge mesh', ...)`, and the log shows them
  filled in ("logan-pass full ridge mesh"). Search the tests for the fixed part of such a name, or
  its time lands on the next file. A test name can also stand in more than one file: go by the order.
- A file's time is the time stamp of its last test line minus that of the previous file's last test
  line. **Do not add up the durations of its tests.** That misses work done while the file loads:
  the tests of `split-field.test.js` add up to 5 s, but the file took 74 s.
- Runners differ in speed. Over the files already in the table (`intent` left out), unit 1 took 0.99
  times the planned time, unit 2 0.72 times and unit 3 1.03 times. So times from units 1 and 3 can
  stand, and times from unit 2 must be divided by about 0.72.

A first reading gave the seconds below, as logged and not adjusted. Check them; do not copy them.

| File in `tests/` | Unit job | Seconds in the log | In the table now |
| --- | --- | --- | --- |
| `mind-trees.test.js` | 1 | 64 | missing |
| `mind-record.test.js` | 3 | 55 | missing |
| `intent.test.js` | 1 | 39 | 21 plain, 38 under coverage |
| `holds.test.js` | 1 | 33 | missing |
| `mind-holds.test.js` | 3 | 12 | missing |
| `measure-plan.test.js` | 2 | 9 | missing |
| `perceive.test.js` | 3 | 8 | missing |
| `marks.test.js` | 2 | 6 | missing |
| `timing/shortcut.test.js` | 2 | 5 | missing |
| `experiment-plan.test.js` | 3 | 5 | missing |

Look for any other file at 5 s or more. `scout.test.js` and `scenery-lakes.test.js` are not among
them: each took about 0.5 s, and the long gap before them belongs to `scenery-skyline.test.js` and
`scenery-integration.test.js`, which have entries. If your checkout has test files that `53fa118`
lacks, take their times from the newest finished CI run of the branch and name the run, or say that
there is none.

**The coverage times are estimates.** Coverage logs give no time per file, and you must not measure
coverage on your machine. Multiply the file's plain time by the middle ratio of coverage to plain
time among files of the same kind already in the table. For the files that race minds (`mind-loop`,
`mind-turn`, `mind`, `mind-history`, `payoff-choice`, `intent`, `shortcut`) the ratios run from 1.0
to 1.8 and the middle one is 1.15. For another kind of file choose comparable entries and name them.
Files under `tests/timing/` do not run under coverage: their second figure is 0. Say in the table's
comment which entries are estimates, to be replaced when they can be measured.

**Proof:**

- The planned seconds of every shard before and after, unit and coverage. The script prints them on
  stderr: `node scripts/test-shards.mjs unit N/3` and `node scripts/test-shards.mjs coverage N/8`.
- If the entries do not fit, also the plan with four unit shards and with nine coverage shards
  (`unit N/4`, `coverage N/9`; the script takes any total).
- That every test file is in exactly one unit shard and, apart from `tests/timing/`, exactly one
  coverage shard, before and after.
- `node --test tests/test-shards.test.js` on both versions of Node, with its output. If it fails with
  the new entries at three and eight, show that failure, and then the pass with the counts you
  raised.

## Two versions of Node

Your machine has Node 22. Several proofs also ask for Node 24, which GitHub's CI uses. Look for one
that is already there: `ls /opt` (for example `/opt/node24/bin/node`), `ls ~/.nvm/versions/node`, or
another version manager's list. Use it for one command at a time, for example
`PATH=/opt/node24/bin:$PATH pnpm test:timing`. If there is none, do not install one: say under "Not
verified" that the Node 24 runs were not done. Give the exact versions you used.

## What must not change

- No race. `git diff --stat BASE..HEAD -- src/ src/assets tests/fixtures` must print nothing. Paste
  the command and its empty output.
- No limit, budget or band. No test skipped, deleted or loosened.
- In `.github/workflows/ci.yml`, anything but the two shard counts, the merge line and their
  comments, as fix 4 allows. Every file not listed at the top. Paste `git diff --stat BASE..HEAD`
  and the whole of `git diff BASE..HEAD -- .github/workflows/ci.yml`.

This job races no heats and uses no seeds. The seed numbers above are only text for the gate.

## Before you push

Run the checks `common.md` lists: `pnpm format:check`, `pnpm test`, `pnpm build` and `pnpm offline`.
`pnpm size` is not needed, because no shipped code changes. `pnpm test` runs one file at a time and
takes many minutes (GitHub's three unit jobs together took about 16), so run it in the background
and with nothing beside it. For comparison, GitHub's run at `53fa118` had 2,003 tests: 2,001 passed,
0 failed, 1 is marked TODO (relatedb/relate#2165) and 1 is skipped because it needs the `relate`
command-line tool. After the build, also run
`node --test tests/marks.test.js tests/distribution.test.js` on Node 24. If a test fails that your
change cannot have touched, run that file alone, at your head and at BASE, and report both results.

## What your report must add

Beyond the sections in `common.md`:

- BASE, the head commit, and the Node versions used.
- For each fix: done, left out or handed over as a patch, with its proof.
- Fix 1: what you searched for used seeds, and what you found.
- Fix 2: a table of the runs of `pnpm test:timing`.
- Fix 3: the new sentence, word for word.
- Fix 4: the entries, where each figure comes from, the plan before and after, and, if it did not
  fit, the patch.
