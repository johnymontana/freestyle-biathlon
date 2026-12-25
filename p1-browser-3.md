# Job brief: the browser checks of #432, third fix round

Written on 2026-12-25 for the fixer of the browser checks. You continue on your own branch,
`claude/relate-p1-browser`, from `3920337eda181d3b3f196d1640992a5e6cafe2a3`. Merge nothing into it.
The verifier of your second round found no blocker and three things to fix. Its report is
`p1-browser-verify-report-3.md`: read it first, completely. Its figures are **claims** until you
have seen them yourself.

## The items

**R1. Under load the check fails by refusal alone.** A sample that measured less than 0.85 of the
slowdown asked for is refused, and a fourth refusal fails the check. The verifier's first readings
of a fresh browser at 6x, with four busy processes beside it, were low on the page in 8 of 8
launches (pinned Chromium) and 6 of 8 (the other build); alone, 0 of 12 and 0 of 24 on the page and
up to 6 of 24 in the worker. So on a busy machine the check fails without the mind having done
anything wrong. The cure it tried, which loosens no mark: when a reading before the race is low,
raise the rate asked for and read again on the same page, until the reading reaches 0.85 of the
mark's rate; then race at that rate. Keep the reading after the race as it is, and keep 0.85.
With the rate asked raised from 6 to 10 it had 0 of 6 low readings under the same load.
- Build that. The marks stay at the rate the check is named for: a sample counts for "4x" or "6x"
  only if it measured at least 0.85 of that rate before and after the race, whatever was asked of
  the browser to get there. Put a ceiling on the rate asked for and say what happens at the ceiling
  (the sample is refused, as now).
- The printed line of each sample says the rate asked for and the rates measured, so that a reader
  of the log sees when a rate was raised.
- Show it: the verifier's way to reproduce is four `node -e 'for(;;);'` processes and
  `THROTTLE=6 SLOW_RACE_WORKER=1 pnpm test:frames`. Report refusals and the verdict over at least
  six launches loaded and six alone, at 6x, and two each at joint 4x, before and after your change.
- A sample raced at a raised rate must not be judged more gently: say in your report what the
  measured slowdown of each counted sample was.

**M1. Faults in the marks' arithmetic that no test catches.** Eight planted faults survived (the
list is in the report's section 4). The verifier tried two small tests that catch all eight:
`marksFor` at (1), (4, page only), (4) and (6); and `pool` on two samples that hold 100 down to 1,
expecting a median of 51 and a 95th percentile of 96. Add them to `tests/frame-marks.test.js`, plant
each of the eight faults and see it fail. The three notes below M1 (`>=` made `>` at 90%, the lower
bound on waiting dropped, refusals reset by a good sample): add a test for each, or say why not.

**M2. The tree log's test.** Nine planted faults survived (section 5). Add to the made-up heat of
`tests/tree-log.test.js` a second tree, a dropped hold and a tree nobody reaches, and whatever else
the nine need. Plant each and see it fail.

**The comment on the countdown.** The verifier notes that nothing drawn by WebGL is exercised from
the line-up card to Go, so the 16.7 ms page peak is judged under less load than before, and that the
code's comment admits the graphics-card part but not the peak. Make the comment say both.

## Not yours

Change nothing under `src/`, `docs/`, `.github/`, no `AGENTS.md`, no `CONTRIBUTING.md`, and not
`scripts/test-shards.mjs`. Give instead: the sentences of the guides that your change makes untrue
with the wording you propose (the verifier's corrected sentence 8 is already with the writer of the
guides), and the wall time of every test file you add or lengthen, three plain runs each.

## Rules

`common.md` holds the rules that do not bend. Above all: never loosen, skip or delete a test to get
green; a mark's limit does not move in this round; never race a seed from 500001 up (your tuning
seeds are 1 to 100). Push only to `claude/relate-p1-browser`, no force. Open no pull request and
post nothing on GitHub.

## Report

By message to the orchestrator, at most 6,000 characters, outcome first: the head's full commit id;
R1 with the before and after table; M1 and M2 with the faults planted and caught; `pnpm test` once
(tests, pass, fail), format, build, offline and size; what you did not run.
