# Review of #432: the tests and CI

Read `common.md`, then `review-common.md`, then this. You are a **reviewer**; you push nothing.
Your finding ids start with **S**.

## Your area

- everything under `tests/` that the pull request adds or changes, `tests/timing/` included;
- `.github/workflows/ci.yml` and `package.json`;
- `scripts/test-shards.mjs`, which shares the test files out among CI's runners;
- `scripts/calibration.mjs` and `scripts/perf.mjs`, if changed.

**One exception to the reading rule of `review-common.md`:** the maintainer's rule is that no limit is
raised "without measurements in the pull request". So for check 1 only, and after you have written
down what the repository itself says, you may read the description of pull request #432
(`gh api repos/johnymontana/freestyle-biathlon/pulls/432 --jq .body`) to see whether it holds the
measurements.

## Check at least

1. **Nothing was skipped, deleted or loosened.** Go through
   `git diff origin/main...HEAD -- tests package.json .github/workflows/ci.yml` for:
   - removed tests, removed or weakened assertions, and `skip`, `todo` or `only` marks;
   - raised limits, raised timeouts, and retries;
   - jobs made not to fail (`continue-on-error`, `|| true`, a step that only reports);
   - tests that now name an option to keep an old behaviour: is the same check made for the new
     default?

   For each one, find the stated reason and the measurements, and judge whether they justify it. A
   raised limit whose measurements are neither in the repository nor in the pull request is a
   blocker. Give a table of all of them, the justified ones included.
2. **The timing tests.** Read how each limit was derived. On the idle machine, run the calibration and
   each timing test the pull request touches at least five times, and report the spread and the room
   under the limit. A limit that a wrong, slower implementation would still pass is a finding: try
   some in your copy (every trial slower; only some trials slower) and report how much slower it can
   get before a test fails. Also run each timing test a few times while the machine is loaded, and
   report what happens.
3. **Every test file runs in CI.** Compare the test files in the tree with what
   `node scripts/test-shards.mjs unit <k>/3` and `... coverage <k>/8` hand out **(claim: three unit and
   eight coverage runners, see `ci.yml`)** and with the other jobs. Count test files outside `tests/`
   too (`git ls-files | grep -E '\.(test|spec|e2e)\.m?js$'`). Find any file that no job runs,
   and any job that can pass without running its tests. Check in the logs of this commit's CI run that
   the new test files ran, and how long the shards took against their timeouts.
4. **The golden files.** `git diff origin/main...HEAD --stat -- tests/fixtures src/assets` must show no
   golden heat, golden trace, baked line or pack changed. Say exactly what it shows.
5. **What would six new tests still pass on?** Pick six across the areas (the graph statements, the
   record, a rider's decisions, the tape, the measuring tools, the browser or memory check). For each,
   ask what wrong code it would still pass on, and try the likeliest wrong code in your copy.
6. **The state of CI for this commit.** Every job of every workflow and its conclusion. For any job that
   did not succeed, the cause from its log. For any that was skipped, why. Name the jobs whose green
   only means "it ran". Decision 8 in issue #430 allows one named flaky failure of `smoke`. Decision
   9 says the cause was fixed on `main`, so treat a red `smoke` as red and find its cause.

## Run in full

- `pnpm format:check` and one whole `pnpm test` on the idle machine: report the totals of tests,
  passes, failures, skips and todos, and name each skip and todo.
- The timing tests alone. At `53fa118` the script `pnpm test:timing` used a flag that Node 22 refuses
  (`--test-isolation=none`) **(claim)**. If it fails that way, report it and run
  `node --test --test-concurrency=1 tests/timing/*.test.js` instead.
- The memory test, `node --test tests/circuit/memory.test.js`: compare it with the log of the CI job
  `mind-memory`.

Say which Node version you used. CI uses Node 24, and the guide allows 22.12 and later.

## Add to the report

The table of check 1, the figures of check 2 (each run, not only the mean) and the job list of check 6.
