# Package 1, the join: batch 2, part 1

For the fixer on `claude/relate-p1-join` (head `bfa54d4c775ef652be691af61d05288b2ba7616c`, which is also the
head of pull request #432). Two heads have passed their independent checks and `main` has moved. Part 1
joins those now. Part 2 follows when three more heads have passed theirs (the way round neighbouring trees,
the browser checks' third round, the comparison tools' third round); the orchestrator names each head then.

Push to `claude/relate-p1-join` only. No force. Do not move `claude/relate-decisions`, open no pull
request, post nothing on GitHub, start no workflow, register no block and race no seed from 500001 up.

## 1. Merge, in this order

1. `claude/relate-p1-marks3` at `12af537634338b1943284f7b53432ebad9ac2a12`: the judging tools after their
   last small round. Their verifier's verdict: "Fit for a held-out run" (`p1-marks3-verify-report-6.md` on
   this branch). This head already holds your head and the second interval tool (`656aa7a2`), so the merge
   may be a fast-forward. Its shard layout is the one to keep.
2. `claude/relate-p1-mind` at `115357ff0555dfaf8b99bfb33d6d19bec597cc8b`: the mind's fourth round. The
   reviewer of the area `graph` re-checked it against `672cd206` and passed it: no must fix, no should fix
   (`review2-graph-report-2.md`). The fixer's own report says `tests/mind-trees.test.js` takes about 15 s
   longer.
3. `main` at `61d8c693732dc19469730275f7e918e15794f8fe`: it brings the fix of the freeze after the finish
   screens are skipped (`src/finish/finale.js`, `tests/finish.test.js`, outside this lane).

Fetch each branch by name. Where a merge conflicts, keep both sides' intent and say in your report which
file, which lines and what you chose. `scripts/relate/paired-check.mjs` must stay byte for byte that of
`656aa7a2`, and nothing under `src/` may differ from what the three heads bring: after the merges,
`git diff --stat 115357ff HEAD -- src` must show only what `main` brings (name the files).

## 2. One ruling to apply: the 95th-percentile limit of `mind.turnAhead`

In `tests/timing/record.test.js` the limit for `turnAhead` in `P95` is 1/15 of a calibration unit. The
mind's fixer measured that it fails by chance under load (10 of 20 runs beside four busy processes), and
that 1/10 holds both ways. The reviewer measured again and agrees: worst alone 0.026 of a unit, worst
beside four busy processes 0.061 (20 runs each); with a planted delay on every third `turnAhead`, 14 ms and
11 ms fail 1/10 in 4 of 4 runs, 8 ms in 3 of 4, and 6 ms in none. This is a calibration by measurement,
not a loosening to get green. Do this:

- Change that one number to 1/10.
- Rewrite the comment above `P95` so that every sentence of it is true with the new number. The reviewer
  names two that are not: "The read of known trunks must run alone" (it was there because of 1/15) and "Up
  to a unit of 140 ms or more" (for `turnAhead` that is now roughly the edge: 14 ms gave 0.120 at a unit
  near 137 ms). Put the measured shares in the comment: the fixer's (alone, worst 0.032 in 45 runs; beside
  four busy processes, worst 0.083 in 20; a planted 14 ms on every third call, 0.237) and the reviewer's
  (above), and say what the limit does not catch: a read only just over the game's 8 ms stop.
- Show it still bites: plant 14 ms on every third `turnAhead`, run the file four times, and report the
  failures; then 6 ms, four times. Remove the plant.
- Change no other limit and no other test.

## 3. The shard table

Part 2 brings three more heads with new tests, so do not measure the whole table now. Do only what is
needed for the table's own test to pass after these merges (an entry for each new or renamed test file, at
the wall time its fixer reported or, where none was reported, one you measure alone). Raise no limit and add
no runner in part 1; say in your report how full the fullest unit runner and coverage runner are.

## 4. Checks

`pnpm format:check`; `pnpm test` as one command, with its totals; `pnpm build`, `pnpm offline` and
`pnpm size`, with the JavaScript total against its budget; `git status --short` empty. If a test fails,
find the cause. Never skip, delete or loosen a test to get green; a timing test that fails under load is a
failing test, and you report it with its measurements.

## 5. Report

At most 3,000 characters, to the orchestrator: the new head (full id); each merge (fast-forward or merge,
conflicts and choices); the ruling (the comment's new text in full, the two planted runs); the checks with
their totals; how full the runners are; what you could not do; and "Not verified". Mark each statement
[run], [read] or [inferred].
