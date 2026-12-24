<!-- The piece T fixer's report on its fourth round (S2, N1, N5, N6 of the third verification). A claim until verified. Received 2026-12-24 01:29 UTC. -->

# Piece T, fourth round

**All asked items are done. Head: f03ca5f1427d0030657257e7c2f3bd9462827e23 on `claude/relate-pace-t2`.** `pnpm test`: 2,051 tests, 2,049 pass, 0 fail. The one change in behaviour is the difference reported when only the order of riders in `finishes` differs (N6). Trace format, refusals and exports are as at a6ca1d1. Every figure was run by me unless marked.

## Commits on a6ca1d1
| Commit | Item |
| --- | --- |
| 1d4e385efc530aec7de747325b659c23776ba797 | S2, test only |
| 4e04b0b9beba8395bb4a34fb0a937c7941ad484f | N1, tests only |
| f31ee4a70fb8ef063570c9da083c3794b3abcf90 | N6 |
| f03ca5f1427d0030657257e7c2f3bd9462827e23 | N5, comment only |

## What changed
- **S2.** New test in `tests/heat-field.test.js`: "a test that names its seeds can make a heat of no other". It is the verifier's test: no name is refused, 3 and 5 are made, and 2, 4 and 6 throw. All four loosenings now fail it.
- **N1.** All three faults have a test. The third took two lines.
- **N6.** The verifier is right: the draw belonged to the other rider. The text now names the first rider of the expected list who stands elsewhere, with that rider's own draw:
  - now: `finish 3 (r4) in draw 2: index is 4, not 3; only the order of the riders in the list differs`
  - before, same pair: `finish 3 (r4) in draw 1: rider is "r5", not "r4"`

  In this case `field` is `index` (it was `rider`), and `expected` and `actual` are the two places in the list. There is still no `riders` count. I changed the one assertion that expected `field: 'rider'`; the test now holds the whole text. No caller outside the tool's own tests uses that field [inferred, from the verifier's list of callers].
- **N5.** The header now says an open message has no gap, no place and no error, and its `took` and `receive` are 0. It adds that `reached`, `began` and `ended` may be set, as the worker may have had it in hand.

## No change asked: do I agree?
- **N2** (message 0 moved to draw -1 is accepted): yes. The header allows it for a writer made too early, and a comparison names it.
- **N3** (an open message anywhere is accepted): yes. An answer can be missing at any point, and the default text says that answers were not compared.
- **N4** (without delays, only `gap` and `place` dropped is accepted): yes. Nothing is left to tell it from a message never answered; `answers: true` shows it.
- **N7** (a renamed rider counts as two): yes. One rider is missing and another is extra.

## Planted faults, one at a time in scratch copies
The unbroken copy passes 28 of 28.

| Fault | Test that failed |
| --- | --- |
| S2: `seed < 100001` | "a test that names its seeds…" |
| S2: a seed not above the first named | the same |
| S2: first name only | the same |
| S2: no names needed | the same |
| S2, mine: a seed not above the last named | the same |
| S2, mine: a seed not below the first named | the same, and "a pursuit from par…" |
| N1: null check for the first entry only | "a damaged trace is refused…" |
| N1: upper limit on `draw` dropped | "a damaged trace is refused…" (a format 1 trace) |
| N1: last of two finishes at one instant named | "a finish that only one trace holds…" |
| N6: draw of the rider in its place | "riders who differ in the finish…" |
| N6: sentence on the order left out | the same |
| N6: order difference missed | the same |

## Hand-off checks, on f03ca5f1
- `pnpm format:check`: `All matched files use Prettier code style!`
- `pnpm test`, one command, alone on the machine: `# tests 2051`, `# pass 2049`, `# fail 0`, 1 skipped, 1 expected TODO, 1,116 s.
- `git diff --stat 42adbcc7 HEAD -- src tests/fixtures`: prints nothing.
- `git diff --stat a6ca1d1 HEAD`:
```
 scripts/relate/turn-trace.mjs    | 17 ++++++++++++-----
 tests/heat-field.test.js         | 14 ++++++++++++++
 tests/turn-trace-compare.test.js | 30 ++++++++++++++++++++++++++----
```
- Each file alone, three times, all passing:

| File | Tests | Seconds |
| --- | --- | --- |
| `turn-trace.test.js` | 20 | 10.4, 10.4, 10.6 |
| `turn-trace-compare.test.js` | 23 | 3.5, 3.6, 3.5 |
| `heat-field.test.js` | 5 | 0.4, 0.5, 0.5 |

## Not verified
- The merge with A or B at this head, and any browser test.
- The frozen-policy comparison was not repeated: no code a heat runs has changed since a6ca1d1.
- `pnpm build`, `offline`, `size`, `perf`; Node 24.

Seeds I chose: tuning seeds only. The suite races the repository's own [read].
