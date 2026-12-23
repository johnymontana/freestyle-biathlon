# Review of #432: the browser, the two builds and the guides

Read `common.md`, then `review-common.md`, then this. You are a **reviewer**; you push nothing.
Your finding ids start with **B**.

## Your area

- `src/relate/world.js`, `pack.js` and whatever loads the minds in the page; the race worker as the
  build ships it; the one change in `src/main.js`;
- the Vite and build configuration, `scripts/offline.mjs`, `scripts/size-budget.mjs` and its budget
  file, if changed;
- `tests/browser/`, `tests/circuit/`, `tests/distribution.test.js`, and `tests/e2e/` if changed;
  `scripts/relate/memory-probe/`, which the memory test counts with;
- the guides and records: `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `docs/gameplay.md`,
  `docs/balance.md`, and in `docs/adr/` the records the pull request adds or edits.

**One exception to the reading rule of `review-common.md`:** the guides ask that a refreshed budget or
baseline be explained in the pull request. If one was refreshed, then for check 4 only, and last, you
may read the description of pull request #432
(`gh api repos/johnymontana/freestyle-biathlon/pulls/432 --jq .body`).

## Check at least

1. **Everything of Relate stays behind `?relate=1`, in the lazy chunk, and out of
   `Glacier-Rush.html`.** Build both distributions yourself (`pnpm build`, `pnpm offline`). Follow the
   imports from the entry module. Without `?relate=1`, does the page fetch anything of Relate? Search
   the offline file for the names of the statements this pull request adds. Read what
   `tests/distribution.test.js` asserts and whether it would notice the new statements and modules:
   force one into the offline file in your copy and see. That test runs in the `unit` jobs of CI, and
   the `verify` job builds both distributions and checks the size **(claim)**. Compare with their logs.
2. **`src/main.js`.** `git diff origin/main...HEAD -- src/main.js` must show only the place where the
   mind's frame call sits in `stepRace` (decision 7). Say exactly what it shows, and what each changed
   line does in the countdown, in the race and after the finish.
3. **The marks at four times slowdown, and memory.** Read the browser tests and the jobs that run them:
   `browser`, `frames` and `mind-memory` in `ci.yml`, and the workflow "Race engine frame
   measurements" (`mind-frames.yml`).
   - Do they measure what the marks say? Is the race worker slowed too, how is that confirmed, and
     what slowdown did it reach? Over how many turns? Which percentile, of what? In which heat?
     What is counted as late, and what as committed, and what is left out of each?
   - Are the limits in the tests the marks' limits?
   - What did they measure **for this commit**, from the job logs?

   How to read them **(claims)**: the marks are judged from the job `measure (4)` of that workflow,
   which slows page and worker. `measure (1)` slows nothing. `measure (6)` is reported only. CI's
   `browser` job slows the page and not the worker. In the log of `measure (4)`, the block that begins
   `4x records {` pools the samples, one figure to a line (search with about 15 lines of context):
   `samples`, `turns`, `finished`, `onTime`, `late`, `missed`, `committed`, `failed`, `empty`,
   `unread`, `dropped`, `commitPercent`, `median`, `p95`. The line `4x decision deadline` gives the late share.
   Each sample also prints its own figures. CI's `frames` job is a different check, of draw counts and
   CPU phases. Recompute the shares yourself from the counts.
4. **The size budget.** What changed, by how much, and is the reason stated where the guides require
   it? If the budget file is unchanged, say how much room each line of `pnpm size` has left.
5. **The guides and records.** Take each statement they make about rider minds: what a mind does by
   default, which options exist, which commands to run and what they print, what is measured and how.
   Check each against the code, and run the cheap commands. This covers sentences the pull request
   did not touch but made false. **A guide or record that says something the code does not do is a
   blocker.** Check the new decision record against `docs/adr/README.md` (front matter, typed links,
   index row), check whether the records on routes, payoffs and the trial (0054 and 0055) tell a reader
   that these are off by default, and run `node --test tests/adr.test.js`.
6. **A heat in a real browser.** Serve `dist/` (`pnpm preview`) and open `?relate=1&rivals=7&run=13`
   (Rising Wolf) with the repository's Playwright. Let the heat run to the finish, or for at least a
   minute of race time. Read the monitor's Relate line (key G) and the console for errors. Look for a
   rider that goes round a struck tree. Then open `?relate=1&rivals=3&run=1` (Logan Pass), the same
   page without `relate=1`, and `Glacier-Rush.html` from disk with the network off: each must start
   and race without an error.

## Run in full

`pnpm build`, `pnpm offline`, `pnpm size`, `node --test tests/distribution.test.js tests/adr.test.js`,
`pnpm test:e2e`, and the memory test (`node --test tests/circuit/memory.test.js`). Then, with nothing
else running, `THROTTLE=1 pnpm test:frames` and `THROTTLE=4 SLOW_RACE_WORKER=1 pnpm test:frames`. The
last two on your machine are **indicative only**: judge the marks from GitHub's logs, and report your
own figures beside them with the browser build and processor count. A large disagreement is a finding
to describe, not a verdict.

## Add to the report

- A table of the marks of check 3: the mark, the test's limit, what GitHub measured (job id), what you
  measured, and one line on what the figure does not show.
- A list of the guide statements you checked, grouped by file, with every false or outdated one as a
  finding that quotes the sentence and the code line that contradicts it.
