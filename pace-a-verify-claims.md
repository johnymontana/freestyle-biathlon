# Claims of the builder of piece A, part 1

This belongs to `pace-a-verify.md`, part 4. **Do not read on until part 9 of that file says "open".**

All figures here are **claimed**: they come from the builder's five reports and nobody has checked them.
Where nothing else is said: rules 3, 30 draws, 5 turns a second, six heats (Rising Wolf and Logan Pass,
seeds 1 to 3). Unslowed, the calibration loop took 6.0 to 8.0 ms on the builder's machine. Part 4 of
`pace-a-verify.md` says how to judge a time.

| # | Claim (all claimed) |
| --- | --- |
| C1 | All 38 heats kept real time; none was refused. Draws a second 30.00 and 60.00 at 1x, 29.93 to 29.99 at 4x and 30, 59.79 to 59.98 at 4x and 60, 29.61 to 29.93 at 6x. Most long draws in a heat 0%, 0.15%, 0.26%, 0.85%. Longest draw 34, 117, 83 and 183 ms. Race seconds equal wall seconds within 0.1 s in every heat |
| C2 | At 30 draws about 63% of draws take 3 ticks and 36 to 37% take 4. At 60 over 99.7% take 2 |
| C3 | Late turns: 4x and 30 at 5 turns a second, 9 of 10,161 (0.09%); at 2, 1 of 3,134 (0.03%). 4x and 60: 15 of 5,623 (0.27%) and 23 of 3,286 (0.70%). 6x: 44 of 8,334 (0.53%). 1x: none, in all 14 heats under rules 3. None missed in any 4x row; the report gives no count for 1x or 6x |
| C4 | Records committed at 4x and 30: 2,346 of 2,346 and 1,904 of 1,904; no failed, unread or dropped record in any 4x row; 6x 2,240 of 2,240 |
| C5 | Turns per rider per second 2.73 at 1x, 2.01 at 4x, 1.65 at 6x. Gap between a rider's turns, median 0.27, 0.30, 0.33 s |
| C6 | Decision, sent to handled, median/95th percentile: 1.4/2.5 ms at 1x, 8.3/15.8 at 4x, 11.7/28.1 at 6x. Record: 4.9/12.2, 31.8/92.1, 44.7/124 |
| C7 | Time of a statement in the worker, median/95th, 1x then 4x: `mind.turn` 1.0/1.8, 5.0/10.7; `mind.turnAhead` 2.0/3.3, 12.5/19.7; `mind.sawSnow` 2.5/4.2, 15.7/28.8; `mind.reviseLocal` 2.2/3.9, 15.9/29.8. The report has the rest: check every statement with 100 samples of yours |
| C8 | Transit to a free worker 0.18 ms at 1x, 1.30 at 4x, 1.80 at 6x; back to a free page 0.20, 1.33, 1.84. Mean page cost to send 0.07, 0.60, 0.85 ms; to receive 0.03, 0.18, 0.24 |
| C9 | Page busy a draw, median/95th: 0.7/1.8 at 1x, 3.8/11.3 at 4x, 5.2/16.2 at 6x. The recording itself costs 0.1 ms a draw in the median |
| C10 | Reads stopped at the limit: none at 1x; 18 (0.18%) at 4x, median 12.3 ms at the worker; 139 (1.67%) at 6x. No second attempt was stopped |
| C11 | A whole heat graph write, over **all** rules 3 heats (both draw rates, both rates of turns): median 2.0 ms at 1x, 26.0 at 4x, 62.8 at 6x. A whole story message, over the six heats: 5.4, 33.9, 42.1. All 128 decisions that took over 100 ms waited in the worker's queue behind those; none was slow in its own query (the report does not say which heats the 128 come from) |
| C12 | Rules 2 and 3 send the same statements, but for `mind.crashed`, seen once in 38 heats. The report lists the statements with under 100 samples; that list pools **all** rules 3 heats, both draw rates and both rates of turns. Far fewer tips pass before the Go on a slow device (offers read in 6 heats: 292, 51, 38) |
| C13 | The second-renderer method at 1x doubles transit (0.37 and 0.43 ms against about 0.2) and gives decision answers of 2.1 ms against 1.4 (one heat) |
| C14 | The page does not reproduce today's frame test within 15%: the frame test is 5 to 40% slower at 4x and 8 to 34% at 1x. This table is in the second report. It replaces the one in the first, whose conclusion for 4x the builder withdrew |
| C15 | Today's frame test passes at `5185095`: 26 gate steps at 1x; at 4x 0 late of 681, median of the monitor 0.4 and 0.7 ms, 95th percentile 3.1 and 3.3 ms. Without the switches the wrapper drops, it made 11 gate steps at 1x and failed, at BASE too |
| C16 | Test 1 held in 38 of 38 heats, in 8 more after the first merge and in 4 of 4 after the last |
| C17 | `{ minds: false }` leaves out the messages and the counts, and hides nothing that the older form of the check compared. A change of 1e-9 in an event's place, a split, a finish or a draw's clock is named, as is an intent's tick |
| C18 | Chromium 159.0.8154.112, not the pinned build. The page's results do not depend on `CHROMIUM_KEEP_GL_SWITCHES`: the real command lines are identical with and without it |
| C19 | One heat at 4x, raced six times, gave decision medians from 7.7 to 10.1 ms. No limit should rest on a single heat |
| C20 | No loading message is open when the race begins, also at 4x and 6x. The first message of every trace is `paddock.riderId` in draw 0. The Go comes 87 to 90 draws later at 30, 178 to 180 at 60 |
| C21 | Both clocks step by 0.1 ms. Error bound at most 0.10 ms at 1x (0.20 with the worker in the second renderer), 0.65 at 4x, 0.90 at 6x; drift 0.30 or less. "4x" is really about 4.5 (page 4.0 to 5.0, worker 4.1 to 5.9), "6x" 6.4 to 7.6 |
| C22 | Dropping any one of the 34 intents of a 4x heat changed the race in 14 cases and not in 20 |
| C23 | The game does not promise that the heat graph and the world are open at the first draw of the countdown (read in `src/main.js`, not run) |
| C24 | 2.0 to 2.6 minutes a heat, 2 to 4 MB, no build needed; exit code 1 for a missed mark, a refused heat or a failed check, always after the files are written |
