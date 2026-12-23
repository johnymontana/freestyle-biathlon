# Second review of #432: the tests and CI

Read this after `review2-common.md` and before `review-r1-tests-report.md`, whose findings are S1 to
S12. Your own ids are `tests-1`, `tests-2` and so on.

## Your area

- everything under `tests/` that the pull request adds or changes;
- `.github/workflows/ci.yml`, and the test scripts in `package.json`;
- `scripts/test-shards.mjs`, which shares the test files out among CI's runners by the seconds
  written in its table, and its test `tests/test-shards.test.js`;
- `scripts/calibration.mjs`, `scripts/perf.mjs` and `assertBudget` in `scripts/relate/engine.mjs`,
  which turn a time into a limit;
- what `AGENTS.md`, `CONTRIBUTING.md` and `scripts/relate/memory-probe/README.md` say about tests.

Other reviewers judge whether the mind, the tools and the browser build are right. You judge whether
the tests would notice if they were not.

**One exception to the reading rule.** The maintainer allows no raised limit "without measurements in
the pull request". For check 2 only, and after you have written down what the repository itself says,
you may search the description of #432 for the measurements:
`gh api repos/johnymontana/freestyle-biathlon/pulls/432 --jq .body`.

## Check at least

1. **The first round's twelve findings**, each decided by running something. For S1 to S5, repeat the
   code change or script of the report in your copy, then try a second way to cause the same fault. For
   S2 that means a build and the browser test, once, with the report's change; the `browser` reviewer
   tries other ways of losing decisions. The lines may have moved; search for the code.

2. **Nothing was skipped, deleted or loosened.** Go through both diffs:

   ```sh
   P='tests package.json .github scripts/test-shards.mjs scripts/calibration.mjs scripts/perf.mjs'
   git diff origin/main...HEAD -- $P
   git diff 53fa118..HEAD -- $P
   ```

   Look for:
   - removed tests, removed or weakened assertions, `skip`, `todo` and `only`, tests stopped early by a
     condition;
   - raised limits and timeouts, retries, samples that are thrown away and taken again;
   - a clock, a frame rate or an engine that the test now controls where it used the real one: what can
     the test no longer see, and does another test see it?
   - jobs made not to fail (`continue-on-error`, `|| true`, a step that only reports);
   - tests that name an option to keep an old behaviour: is the same check made for the mind the game
     opens?
   - renamed tests: does the name say what the test checks?

   For each, find the reason and the measurements, and judge them. A raised limit whose measurements
   are neither in the repository nor in the pull request breaks a rule that does not bend.
   Give one table of all of them, the justified included, and mark those new since `53fa118`.

3. **The timing limits.** The rule: a limit is a multiple of a reference timed in the same run, with
   measurements behind it. `tests/timing/` holds three such files.
   - For each limit, read how it was derived and which figure it binds (median, 95th percentile,
     share). Does `tests/timing/record.test.js` assert the reading that `review2-common.md` gives under
     "Statement times", or something else?
   - Run each file at least six times on the idle machine, and four times with every core busy.
     Report every run and the room under each limit.
   - In your copy, slow the timed code: every call, then only some calls. Report how much slower it
     gets before a test fails. A limit that an implementation several times slower still passes is a
     finding.
   - Other tests hold statements to a declared number of milliseconds through `assertBudget`. Find
     what a declared limit becomes there, which of these tests the pull request adds or changes, and
     what happens to them when the machine is busy.
   - Some tests state no limit but exercise code that reads the clock
     (`git grep -n 'performance.now' -- src/relate`; `tests/race-client.test.js` is one). Find those this
     pull request changes whose result can depend on it. Run each ten times idle and ten times with every
     core busy, and report every failure.

   ```sh
   git grep -lE 'assertBudget\(|calibrationUnit|calibrate\(' -- tests      # files that hold times
   for i in 1 2 3 4 5 6; do for f in tests/timing/*.test.js; do
     node --test --test-reporter=tap "$f" >> <scratch>/timing-idle.log; done; done
   # busy: start one of these for each core, run the loop again, then stop them
   node -e 'for (;;);' &
   ```

4. **Each new test fails when the thing it guards is removed.** Plant the fault in your copy, check that
   the test passed there before, and run only that test file. Do it for every test file that is new
   since `53fa118`:
   `git diff --diff-filter=A --name-only 53fa118..HEAD -- 'tests/*.test.js'` (leave out any that `main`
   has). Choose the likeliest wrong code, not the easiest to catch. Some that matter most:
   - the graph and its JavaScript stand-in race the same heat (`minds-equal`): return one wrong,
     missing or slightly moved row from the graph, and let no rider hold for a tree;
   - what steers the mind is the same in the game, the runner and the tools (`mind-defaults`): change
     it in one of the three places only;
   - a turn's record is whole or absent (`record-abort`, `mind-record`): let a statement that wrote
     nothing pass;
   - the control is the right frozen policy, and each arm races its own mind (`compare-control`,
     `compare-arms`);
   - nothing of Relate loads without `?relate=1` (`relate-off`, `distribution`);
   - the counts of late, missed and unread decisions that the browser marks rest on.

   Then do the same for `measure-plan`, `experiment-plan` and `holds`, which the first round read only in
   part, and one more older file. Check too that no test passes because it never reached its assertions:
   an empty list, a heat without a strike, a promise nobody awaited, a helper process whose failure is
   ignored.

5. **The memory test.** `CONTRIBUTING.md` says what a deliberate small leak leaves behind. The first
   round did not check that. Make a leak of about that size in your copy, and in a second run leave one
   mind open, and see whether `tests/circuit/memory.test.js` fails.

6. **Every test file runs in CI, with room.** This lists what the shards hand out, any file handed out
   twice, and the test files that no shard has:

   ```sh
   for suite in unit coverage; do
     [ $suite = unit ] && job=unit || job=coverage-tests
     n=$(node -e 'const j = require("yaml").parse(require("fs").readFileSync(".github/workflows/ci.yml",
       "utf8")).jobs; console.log(j[process.argv[1]].strategy.matrix.shard.length)' $job)
     for k in $(seq "$n"); do node scripts/test-shards.mjs $suite $k/$n; done |
       tr ' ' '\n' | sort > <scratch>/$suite.txt
     uniq -d <scratch>/$suite.txt
   done
   git ls-files | grep -E '\.(test|spec|e2e)\.m?js$' | sort | comm -23 - <scratch>/unit.txt
   ```

   Name the job that runs each file the last command prints. Find any job that can pass without running
   its tests. The required `verify` check must fail unless every unit shard passed (decision 24): follow
   what happens to it when a shard fails, is skipped or is cancelled. A file missing from the
   table counts as one or two seconds: find every file that takes far longer than the table says. Report
   each shard's real time against its limit, from your commit's run (`R` as in `review2-common.md`):

   ```sh
   gh api "$R/actions/runs/<run id>/jobs?per_page=100" --jq '.jobs[] |
     [.name,.conclusion,((.completed_at|fromdate)-(.started_at|fromdate))] | @tsv'
   ```

7. **Tests and the seed rule.** Does any test that the pull request adds race a seed of 100001 or
   above, or take one from a tool? If you see one about to, stop it and report it. The guard against
   held-out seeds behaves differently inside its GitHub workflow and outside it: do its tests check
   both, and give the same result on your machine as in CI?

8. **The golden files.** Say exactly what `git diff origin/main...HEAD --stat -- tests/fixtures src/assets`
   prints. No golden heat, golden trace, baked line or course pack may be in it.

9. **CI for this commit.** Every job of every workflow, its conclusion, and the cause of each that did
   not succeed or was skipped. Name the jobs whose green only means "it ran". Decision 8 in issue #430
   allows one named failure of `smoke`; decision 9 had its cause fixed in a pull request of its own
   **(claim)**, so treat a red `smoke` as red.

10. **The guides.** Check each sentence about running tests, about the timing limits, the number of CI
    runners and the memory test against the code. Run each test command the guides give.

## Run in full

- `pnpm format:check`, then one whole `pnpm test` as one command, alone on the machine. Report the
  totals of tests, passes, failures, skips and todos, name each skip and todo, and say whether each is on
  `main` too. Compare the total with the sum over CI's unit shards.
- `pnpm test:timing`, on Node 22 and, if you can get it, on Node 24.
- `node --test tests/circuit/memory.test.js`, compared with the log of the CI job `mind-memory`.
- `pnpm build`, then the 4x browser check once on unchanged code with short heats, to compare your changed
  build with. If the unchanged build fails at that length, lengthen both. The `browser` reviewer runs the
  check in full. `SLOW_RACE_WORKER=1` slows the race worker as well:

  ```sh
  CHROMIUM_KEEP_GL_SWITCHES=1 SLOW_RACE_WORKER=1 THROTTLE=4 RACE_SECONDS=20 pnpm test:frames
  ```

Say which Node version you used. CI uses Node 24, and the guide allows 22.12 and later. A newer Node may
print the totals with another sign than `#`.

## Add to the report

The table of check 2, the figures of check 3 (each run, not only the mean), the faults you planted with
the test that caught each or did not, and the job list of check 9.
