# Frame, late-turn and record figures for the built mind at 53fa118 (from CI, orchestrator's read)

Source: workflow "Race engine frame measurements", run 51356130541 on pull request #432 at
`53fa118` (the base with the wiring piece), jobs measure (1), (4), (6); logs saved in
`p1b/exp-o/frames-53fa/measure-{1,4,6}.log`. Test: `tests/browser/frame-budget.spec.js`, seven
rider minds, 60 s raced, the worker slowed with the page.

| Slowdown | Page ms a frame, median / p95 | Turns finished | Late | Missed | Records committed / failed / empty | Finished turns that committed all writes |
| --- | --- | --- | --- | --- | --- | --- |
| 1x | 0.1 / 2.5 | 366 | 0 | 0 | 255 / 0 / (rest empty) | 100% |
| 4x (two samples) | 0.6 / 3.4 | 669 | 0 | 0 | 490 / 0 / 179 | 100% |
| 6x | 0.4 / 4.6 | 301 (300 finished) | 0 | 1 (one decision read failed; `unread: 1`) | 222 / 0 / 77 | 100% |

Marks in #430: at 4x page median under 3.5 ms and p95 under 7 ms; late turns under 2% over at
least 150 turns; at least 90% of finished turns commit all their writes. All met at this commit.

In the worker at 4x: `mind.record` median 23.9 ms, p95 68.5 ms; `mind.recordStrike` (inside the
record) median 23 ms, p95 70 ms over 19 calls; `mind.turn` median 5.8 ms, p95 12.4 ms;
`mind.turnAhead` median 10 ms, p95 13.4 ms over 8 calls.

To say plainly in the pull request:
- One 4x sample reports `skipped: 70` beside 329 turns: turn slots in which no decision started.
  Skipped turns are not late turns and no mark counts them.
- The test runs the Battery saver setting (`quality: 0`, so riders think twice a second, not five
  times) and draws about ten frames for each second of race (588 frames for 60 s at 1x). Its race
  clock falls behind real time when a frame runs longer than 0.12 s; by how much is not measured.
  So it can understate late turns. Work 2 builds a page that keeps real time (decision 18). Phone measurements (#27) are the maintainer's.
