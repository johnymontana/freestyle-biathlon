# Piece A: new head and your three answers

**Head: `5c79fbb` on `claude/relate-pace-a`, pushed.** It merges `b9e3bfb` (merge commit `5eb5ee1`) and adds two lines to `pace-harness.js`. **One statement in my report was wrong: the overlap at 4x (answer 2).** I am ready for part 2 when you name B's head. All figures below were run by me: Rising Wolf, rules 3, seed 1.

## 1. Test 1 after the merge: holds
- No difference in two old recordings (trace format 1: Rising Wolf at 4x, Logan Pass at 1x), nor in 8 new heats (format 2).
- I changed a Go event in a new recording. The comparison now names draw 88 at 4x and draw 89 at 1x, where it named draw 0 before. Old recordings still name draw 0, and the text says the draw is inferred.
- **Why I changed the harness:** format 2 can number a graph first through a `begin`'s `pair`. The measure's `graphs` list now names those graphs too.
- **For piece C:** new traces are format 2. Messages may hold `tx` and `pair`, and draws hold `lengths`.

## 2. Frame test at 1x with `CHROMIUM_KEEP_GL_SWITCHES=1`: passes
- **At BASE it makes 26 gate steps, more than 16, and passes.** Without the switch it made 11 and failed. The wrapper on these machines was the cause, so the check can stay as it is.
- **My overlap table was taken without the switch, so I ran BASE again with it at 1x and 4x. Please replace the table with this one.** Milliseconds, median/95th percentile, 2 turns a second:

| | 4x frame test, samples 1 and 2 | 4x page, 30 draws | 1x frame test | 1x page, 60 draws |
| --- | --- | --- | --- | --- |
| mind.turn | 8.2/14.6, 6.7/13.6 | 6.4/12.1 | 1.3/2.3 | 1.2/2.0 |
| mind.record | 36.0/85.4, 31.0/73.3 | 25.8/64.9 | 5.1/12.7 | 3.8/8.7 |
| mind.sawSnow | 17.8/29.6, 16.8/28.7 | 14.9/26.4 | 2.8/5.3 | 2.2/4.0 |
| mind.reviseLocal | 19.2/32.0, 16.3/31.1 | 14.8/28.1 | 2.5/5.2 | 2.0/3.7 |

- **The page does not reproduce the frame test within 15%.** Its medians are lower in every row. The frame test is 5 to 40% slower at 4x and 8 to 34% slower at 1x. I withdraw "the page reproduces it at 4x".
- Competition from software drawing is a likely part of the cause, not a proven one. The page may therefore be somewhat kind to a device that also draws.
- The 4x run passes: 0 late of 647 turns, 491 records committed, 25 gate steps in each sample.

## 3. My page does not depend on the switch: no corrected column needed
- The page never passes `--use-angle=swiftshader`. I compared Chromium's real command line with the setting on and off, for both ways the page starts it: **identical**.
- Two heats per setting, 30 draws, 5 turns:

| | Decision, sent to handled: median | 3-tick draws | 4-tick draws |
| --- | --- | --- | --- |
| 1x, without | 1.3, 1.5 ms | 62.8, 62.5% | 37.2, 37.5% |
| 1x, with | 1.1, 1.4 ms | 63.4, 64.0% | 36.6, 36.0% |
| 4x, without | 7.9, 9.6 ms | 63.2, 63.0% | 36.6, 36.8% |
| 4x, with | 7.7, 7.9 ms | 63.3, 62.8% | 36.6, 37.1% |

- The average of the medians is about 11% lower with the switch, just past your tenth. With identical command lines that is noise between runs.
- **That noise matters for piece C.** The same heat at 4x, raced six times over the day, gave medians from 7.7 to 10.1 ms. Do not build a time or a limit on a single heat. Proof 3's 15% on medians needs several heats pooled on each side.

## Checks on `5c79fbb`
- Tests: 2,037 of 2,039 pass, 0 fail, 1 skipped, 1 todo. I ran the suite as three parallel parts and then `tests/timing` alone, not as one `pnpm test`.
- `format:check`, `build` and `offline` pass. Nothing under `src/` differs from BASE.
- No held-out seed was raced.
