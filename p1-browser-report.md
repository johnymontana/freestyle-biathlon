# Report: browser checks of a slow device (S2, W3, B7)

Every figure is [run] by me unless marked [read] or [inferred].

## 1. Outcome
- All three findings were still there at 97371ae. All three are fixed and pushed; the final head is ea7b6802645f109e429bdd3da448a8788656d1d6.
- The hard marks hold under the stricter count. Three full runs at 4x: 1,378 turns, 0 late, 0 missed, 0 unread, 0 failed records; page median 0.1 ms, p95 1.5 ms.
- No limit or count was lowered. Nothing under src/ or .github/ changed.
- The full `pnpm test` was not run: item 7 of the start brief lists narrower checks.

## 2. What changed (branch claude/relate-p1-browser, START 97371ae)
- 79724b1e631c868a0531727bdfee24a1c2fca950: S2
- 1f6110697ffc83a1d23efa7506f11a17e5b21f95: W3
- ea7b6802645f109e429bdd3da448a8788656d1d6: B7
- Files: tests/browser/frame-budget.spec.js, tests/browser/race-worker-cpu.js, tests/mind-late.test.js (new). 258 lines added, 35 removed.

| Id | Grade | Reproduced? | Result |
|---|---|---|---|
| S2 | blocker | hole seen in the code; the fault itself was run only against the new check | fixed in 79724b1 |
| W3 | ruling | yes: old reading gives 3.11 to 4.57 at one and the same throttle | fixed in 1f61106 |
| B7 | note | yes: 28 draws, 11 gate steps, fails | fixed in ea7b680 |

## 3. S2
**The counts, from src/relate/minds.js [read]**
- turns: decisions started (`start()`).
- onTime: a decision was ready on the tick it was due, 12 ticks after the start.
- late: the turn had not resolved on that tick. Counted once, whether an answer came later or not.
- missed: there was no decision to apply, because the read failed or came back empty.
- finished: the turn's work has ended, its record included. Each finished turn is in exactly one of the next four.
- committed: everything it had to record was written.
- failed: it decided, but its record, or the look at the snow before it, was not completed.
- empty: it decided and had nothing new to record.
- unread: its decision read failed or came back empty, so it recorded nothing.

**Turns put off on purpose are in neither missed nor unread [read]**
- A turn skipped because Relate had spent its 2 ms returns null from `pick()` in scheduler.js. `start()` is never called, so it is in `skipped` only.
- A read that timed out and was answered on its retry stays inside one `paced.call`. The turn then counts as on time or late by its tick.
- So every missed turn is a lost decision. One turn can be both late and missed (unanswered on its tick, then failed). It counts twice, which is the strict side.

**Change**
- `unread` is in the denominator of the committed share.
- `(late + missed) / turns < 0.02`, also in the 4x run that slows the page only.
- New per-sample checks: every started decision has an outcome, except at most seven still waiting; at most seven turns are unfinished.

**Faults, both slowed 4x, RACE_SECONDS=20, 2 samples**

| | turns | finished | onTime | late | missed | committed | failed | empty | unread | Failure |
|---|---|---|---|---|---|---|---|---|---|---|
| Reviewer's fault (every 2nd read) | 222 | 222 | 111 | 0 | 109 | 95 | 0 | 16 | 111 | "95 of 206 finished turns committed whole" |
| Every 20th read | 190 | not noted | not noted | 0 | 10 | 133 | 0 | 45 | 10 | "0 late and 10 missed decisions in 190 turns" |

The second is my own fault: its share is 93%, so only the 2% mark catches it.

**Unchanged build, both slowed 4x, 60 s, 2 samples a run, final head**

| Run | turns | finished | onTime | late | missed | committed | failed | empty | unread | median / p95 ms |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 442 | 440 | 440 | 0 | 0 | 337 | 0 | 103 | 0 | 0.1 / 1.5 |
| 2 | 460 | 458 | 458 | 0 | 0 | 368 | 0 | 90 | 0 | 0.1 / 1.5 |
| 3 | 476 | 476 | 476 | 0 | 0 | 361 | 0 | 115 | 0 | 0.1 / 1.5 |

A fourth run, on the S2 change alone (old slowdown reading): 491 turns, 489 finished and on time, 0 late, 0 missed, 383 committed, 0 failed, 106 empty, 0 unread, 0.2 / 2.0 ms.

**Unit test**: tests/mind-late.test.js, 2 tests, pass 2 / fail 0. With `if (h.ticks === p.due) stats.late++` deleted: pass 0 / fail 2, "a decision that was not there on its tick is not counted late".

## 4. W3
**Cause.** The old reading took the third-lowest of nine 5 ms slices, once, just after the page opened. Six fresh pages at a requested 4x read 4.16, 3.18, 4.24, 3.11, 3.59, 3.15. Repeats on those same pages read 3.16 to 4.57. The throttle itself was steady. The 2.79 you were told of may have been such a misreading [inferred].

**Change**
- New reading: the median of five pairs of 65 ms slices, full speed and throttled in turn.
- It is taken for the page AND the race worker, before the race and again after the figures are taken. The page was never measured before.
- Any reading below 0.85 of the rate: the sample is not pooled and another is raced, up to three spares, then the check fails. A low reading before the race costs only seconds.
- I did not raise the requested throttle, so the device stays the one the mark names.

**The new reading tracks the rate** (15 pairs each): 2 reads 1.97 to 2.20; 3 reads 3.14 to 3.39; 4 reads 4.15 to 4.57; 6 reads 6.10 to 6.75.

**It refuses a slow-down that is too small.** With the throttle really at 2.6 while 4 was asked: page 2.79, 2.80, 2.84, 2.81; worker 2.78, 2.79, 2.84, 2.81. All four refused; the check failed in 14 s.

**After: the six samples of the three runs**

| Run.sample | page before / after | worker before / after |
|---|---|---|
| 1.1 | 4.24 / 4.24 | 4.39 / 4.26 |
| 1.2 | 4.23 / 4.30 | 4.30 / 4.31 |
| 2.1 | 4.32 / 4.25 | 4.30 / 4.29 |
| 2.2 | 4.29 / 4.28 | 4.23 / 4.18 |
| 3.1 | 4.25 / 4.27 | 4.28 / 4.13 |
| 3.2 | 4.21 / 4.33 | 4.24 / 4.20 |

No real sample was refused.

**Job limit: left at 45 minutes.** A sample takes about 4 minutes here, so my times give no reason to raise it. claude/relate-p1-marks2 does not raise it either [read]. On GitHub a sample took about 16 minutes [read, reviewer's B4]. Two fit; a third, raced because one was refused after its race, would need about 48 and the job would time out red [inferred].

## 5. B7
**Cause.** A gate step is one move of the start gate: open the paddock, read and publish each of seven minds, link, then one exchange a step. It takes at most one step a drawn frame. The game counts at most 0.12 s of race time for a frame, so a machine that draws slowly fits few frames into the 3 s countdown. Here: 28 draws, 11 steps; an exchange needs a 17th. The check is there to prove that the gate gets as far as exchanging tips before the start.

**Change, only at THROTTLE=1**
- Until Go, a draw counts for at most 1/60 s, so every machine has the countdown of a 60 Hz screen.
- `gateMs.length > 16` stays as it was. The page peak limit of 16.7 ms stays too.
- New: at least one tip committed as delivered before the race clock moved.
- New: the steps up to the first tip must fit 180 draws at 60 Hz by their time in the worker. This is needed because draws now take longer in real time than they count for.

**Three passes**: 61, 59, 61 steps; 45, 43, 45 tips; the first tip needs 18 draws of 180; slowest step 13.8, 14.0, 11.3 ms.

**Four faults, each fails**

| Fault in the build | Steps | Tips | Failure |
|---|---|---|---|
| Gate ends after building | 16 | 0 | no time for an exchange before the start |
| Gate moves on every 12th frame only | 14 | 0 | the same |
| Exchange never delivers | 17 | 0 | no tip was delivered before the start (the old check would have passed 17) |
| Each publication takes 500 ms in the worker | 55 | 38 | the first tip takes 228 draws at 60 Hz |

## 6. Runs and browser
- Browser: Chrome for Testing 159.0.8154.112, build 1243, from /opt/pw-browsers/chromium. The repository pins build 1260. I used a preload script outside the checkout; nothing of it is committed. Node 22.24.0, 4 processors.
- Seconds a run: 4x final 420, 466, 476; 4x on S2 alone 484; 1x 216, 217, 216; 1x before the fix 202; S2 faults 240 and 267; B7 faults 66 to 71.
- Short runs of the final head (20 s): 6x both slowed, pass, 143 s, 86 turns, 0 late, 0 missed, slowdown 6.19 to 6.46; 4x page only, pass, 118 s, 97 turns, 0 late, 0 missed.
- `pnpm format:check` passes; `pnpm build` passes; mind-late and distribution tests: pass 10, fail 0.

## 7. Not verified
- `pnpm test`, `pnpm offline`, `pnpm size`: not run.
- I did not run the reviewer's fault against the old check here; his passing run is [read].
- GitHub's runners, the pinned build 1260, and full-length 6x and page-only runs with the new code.
- At 79724b1 and 1f61106 the normal-speed check still failed here on B7; I pushed them with that known.
- That a slow gate's message round trips are caught at 1x: the 180-draw check counts worker time only.

## 8. For the orchestrator
- CONTRIBUTING.md (rider minds, the paragraph on `pnpm test:frames`) still says "fewer than 2% late turns". It should say late or missed, and name the 0.85 rule. It was outside my files.
- The check still runs Battery saver on a race clock behind real time (decision 18). These figures do not change that limit.
- A second verifier should look first at the paced countdown in frame-budget.spec.js: it changes the times the game sees until Go, at normal speed only.
- Second: whether GitHub's readings after the race stay above 3.4. If they do not, samples are raced again and the 45 minutes may not be enough.
