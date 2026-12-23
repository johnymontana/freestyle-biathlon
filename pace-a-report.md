# Report: work 2, piece A, part 1

I have read your 18:33 message and `pace-t-verify-report.md`. The answers to its five points are in section 6.

## 1. Outcome

- **Part 1 is built and pushed** to `claude/relate-pace-a` at `2cce96a`. Part 2 (proofs 1 and 2) is not started, because no commit of piece B was named. **Both proofs are open.**
- **Both marks hold at 4x and 30 draws [run].** At 5 turns a second: 9 late of 10,161 turns (0.09%), 2,346 of 2,346 records committed. At 2 turns a second: 1 late of 3,134 (0.03%), 1,904 of 1,904 committed.
- The page kept real time in all 38 measured heats, at 1x, 4x and 6x. None was refused.
- **Test 1: Node raced the same heat in 38 of 38.**
- The slow device costs turns, not lateness. At 30 draws a rider gets 2.01 turns a second at 4x, against 2.73 at 1x (26% fewer).
- **Today's frame test fails at 1x on this machine, and fails the same way at BASE** (section 5).

BASE `42adbcc`. Intel Xeon 2.60 GHz, 4 processors, a virtual machine. Node 22.24.0, Relate 1.7.0. Chromium 159.0.8154.112, which is not the build the repository pins (section 7).

## 2. What changed

`git diff --stat BASE..HEAD` lists only these five files, all in `tests/browser/`. Nothing under `src/` changed.

| File | What and why |
| --- | --- |
| `race-worker-cpu.js` | Exports `raceFrame` and `calibrate`. `raceFrame` returns `{ origin, before, after, factor }`; `inspect: false` switches off the hook that looks inside messages at 6x |
| `pace.html` | The page |
| `pace-harness.js` | Builds the heat, drives T's loop from `requestAnimationFrame`, records |
| `pace-worker.js` | Wraps the shipped race worker and notes when each message was taken up and answered |
| `pace.spec.js` | Server, browser, slowdown, files, checks, marks |

Commits: `7664f21`, `fdbb879`, `54f5db5`, `2cce96a`. The 38 heats ran on `54f5db5`. `2cce96a` adds your points 1 to 3; a full 4x heat and the smoke heat passed on it.

## 3. What I ran

| Check | Result |
| --- | --- |
| `pnpm test` at `2cce96a` | 2,017 tests, 2,015 pass, **0 fail**, 1 skipped, 1 todo |
| `pnpm format:check`, `pnpm build`, `pnpm offline` | exit 0 |
| `pace.spec.js` with no settings | 4 pass |
| `BROWSERS=chromium pnpm test:career` | 8 pass |
| `pace-worker`, `pace-harness` or `pace.html` in `dist/` or `Glacier-Rush.html` | none |
| `compare.mjs`, Logan Pass and Rising Wolf, unpaced, seeds 1 to 4, rules 2 and rules 3, BASE against `54f5db5` with the `2cce96a` edits uncommitted | same results; only the order of progress lines differs |
| Other open pull requests touching `tests/browser` | only #432 |

`pnpm size` was not run: no shipped code changed.

## 4. Measurements [run]

All with 8 minds, normal difficulty, mass start, tuning seeds 1 to 3. No control was raced, so nothing here compares a mind with one.

### The marks at 4x, rules 3

RW is Rising Wolf, LP Logan Pass. Brackets give the lowest and highest single heat. Missed, failed, unread and dropped were 0 in every row, so commit share is 100% in every heat.

| Draws | Turns/s | Heats | Turns = finished | Late | Late share | Retries | Committed | Empty |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 5 | 6 (RW, LP) | 10,161 | 9 | 0.09% [0.00, 0.16] | 18 | 2,346 | 7,815 |
| 30 | 2 | 3 (RW) | 3,134 | 1 | 0.03% [0.00, 0.09] | 13 | 1,904 | 1,230 |
| 60 | 5 | 3 (RW) | 5,623 | 15 | 0.27% [0.10, 0.53] | 25 | 2,221 | 3,402 |
| 60 | 2 | 3 (RW) | 3,286 | 23 | 0.70% [0.57, 0.81] | 30 | 1,945 | 1,341 |

- 6x, 30 draws, 5 turns, 6 heats: 44 late of 8,334 (0.53% [0.33, 0.85]), 2,240 of 2,240 committed.
- 1x, 14 heats: 0 late.
- Rules 2, one heat each: 0 late at 1x, 0 at 4x, 8 of 1,055 at 6x.
- **What makes an answer slow.** 128 decisions took over 100 ms from sending to handling. All 128 waited in the worker's queue, behind a heat graph write (most of them) or a story read. None was slow in its own query. If lateness ever has to come down, that traffic is the place to look.

### Keeping time

| Setting | Heats | Draws/s reached | Long draws, most in a heat | Longest draw | Slowdown, page | Slowdown, worker |
| --- | --- | --- | --- | --- | --- | --- |
| 1x, 30 and 60 | 15 | 30.00, 60.00 | 0% | 34, 17 ms | 1 | 1 |
| 4x, 30 | 10 | 29.93-29.99 | 0.15% | 117 ms | 4.0-5.0 | 4.1-5.9 |
| 4x, 60 | 6 | 59.79-59.98 | 0.26% | 83 ms | 4.2-5.0 | 4.3-4.6 |
| 6x, 30 | 7 | 29.61-29.93 | 0.85% | 183 ms | 6.5-7.3 | 6.4-7.6 |

- Race seconds equal wall seconds within 0.1 s in every heat.
- **At 30 draws about 63% took 3 ticks and 36 to 37% took 4** (3.0% or less took more, at 6x). At 60, over 99.7% took 2. The comparison's flat 3 ticks is therefore not what a page does: the browser's time stamps step by 0.1 ms, so a third of draws are 33.4 ms.
- A draw that misses one callback at 30 lasts 50.0 ms, on the edge of the limit. Counting those as well, the worst heat has 1.68%.
- The slowdown overshoots: "4x" is really about 4.5. Unslowed, the calibration loop takes 6.0 to 8.0 ms here.

### Times in ms: median / 95th percentile / maximum (count), then lowest and highest median by heat

Rules 3, 30 draws, 5 turns a second, 6 heats per column.

| | 1x | 4x | 6x |
| --- | --- | --- | --- |
| Decision, sent to handled | 1.4/2.5/7.4 (13,768) 1.3-1.6 | 8.3/15.8/254 (10,161) 7.0-10.7 | 11.7/28.1/915 (8,334) 11.0-13.3 |
| Record, sent to handled | 4.9/12.2/34 (2,935) 4.5-6.5 | 31.8/92.1/292 (2,346) 26-36 | 44.7/124/371 (2,240) 40-52 |
| Record, part no statement accounts for | 0.5/0.9/4.5 | 2.7/6.0/18 | 3.5/8.5/22 |
| Transit to a free worker | 0.18/0.32/16 | 1.30/2.60/20 | 1.80/3.86/42 |
| Transit back to a free page | 0.20/0.33/22 | 1.33/2.91/21 | 1.84/4.18/23 |
| Page cost, send | 0.1/0.2/15, mean 0.07 | 0.6/1.3/6.6, mean 0.60 | 0.8/2.0/11, mean 0.85 |
| Page cost, receive | 0.0/0.1/2.9, mean 0.03 | 0.1/0.8/3.3, mean 0.18 | 0.1/1.2/8.1, mean 0.24 |
| Page busy a draw | 0.7/1.8/15 | 3.8/11.3/103 | 5.2/16.2/162 |
| My recording a draw | 0.1/0.3/2.8 | 0.1/1.3/15 | 0.1/1.8/30 |
| Stopped decision reads | none | 12.3/14.7/14.7 (18) | 12.8/17.7/19.9 (139) |
| Stopped, first attempt | 0 of 13,768 | 18 (0.18%) | 139 (1.67%) |
| Stopped, second attempt | - | 0 of 18 | 0 of 139 |
| Turns per rider per second | 2.73 [2.68-2.79] | 2.01 [1.47-2.43] | 1.65 [1.31-2.09] |
| Gap between a rider's turns, s | 0.27/0.27 | 0.30/0.67 | 0.33/0.90 |

Turns per second divide by each rider's whole race, range included. The longest gap, about 26 s, I take to be a range stop [inferred].

**Statements that ran to the end**, same heats:

| Statement | 1x | 4x | 6x |
| --- | --- | --- | --- |
| mind.turn | 1.0/1.8/5.9 (13,591) | 5.0/10.7/22 (10,101) | 7.0/14.0/32 (8,274) |
| mind.turnAhead | 2.0/3.3/6.0 (177) | 12.5/19.7/21 (60) | 14.1/23.1/27 (60) |
| mind.sawSnow | 2.5/4.2/8.6 (2,195) | 15.7/28.8/45 (1,836) | 20.8/40.1/70 (1,679) |
| mind.reviseLocal | 2.2/3.9/6.9 (893) | 15.9/29.8/43 (824) | 21.0/42.0/65 (793) |
| mind.report | 2.6/3.9/5.4 (502) | 15.3/27.1/48 (449) | 20.5/37.1/58 (521) |
| mind.witness | 1.7/2.6/4.1 (417) | 10.9/17.8/32 (341) | 14.8/27.5/38 (388) |
| mind.cleanPass | 2.7/4.2/5.5 (310) | 17.0/29.0/48 (271) | 22.3/43.4/65 (309) |
| mind.defendMate | 3.0/4.4/5.7 (105) | 18.0/35.8/44 (101) | 25.6/51.3/70 (101) |
| mind.react | 2.7/3.9/4.2 (100) | 17.4/29.4/34 (100) | 21.7/42.5/53 (107) |
| mind.recordStrike | 5.3/7.5/7.7 (80) | 26.4/52.1/64 (73) | 39.9/77.0/93 (85) |
| stories (whole message) | 5.4/10.0/18 (998) | 33.9/63.7/91 (955) | 42.1/81.0/173 (625) |
| heat graph write (whole message, all rules 3 heats) | 2.0/4.4/22 (11,966) | 26.0/91.2/304 (3,186) | 62.8/225/870 (530) |

- **The 8 ms limit is loose.** At 4x good answers to `mind.turn` ran up to 22 ms.
- **Start exchange:** in 6 heats, 292 offers were read at 1x, 51 at 4x and 38 at 6x. Slow devices pass far fewer tips before the Go.
- **Stories:** 42 story polls were stopped at the limit in the six 4x heats.
- **Second-renderer method at 1x** (one heat against the same seed on a dedicated worker): transit doubles, 0.37 and 0.43 ms against about 0.2. Decision answers take 2.1 ms against about 1.4.

## 5. Overlap with today's frame test

**The page reproduces it at 4x for the statements with enough samples, but not at 1x, where the frame test is slower.** Milliseconds, median/95th percentile (count), stopped attempts included on both sides, 2 turns a second.

| | 4x frame test, samples 1 and 2 | 4x page, 30 draws | 1x frame test* | 1x page, 60 draws |
| --- | --- | --- | --- | --- |
| mind.turn | 6.4/12.9 (239), 6.3/12.4 (204) | 6.4/12.1 (3,073) | 1.3/2.2 (266) | 1.2/2.0 (1,180) |
| mind.record | 36.3/82.4 (175), 26.6/59.0 (149) | 25.8/64.9 (1,904) | 6.2/19.2 (209) | 3.8/8.7 (671) |
| mind.sawSnow | 15.3/29.4 (162), 14.2/24.6 (135) | 14.9/26.4 (1,721) | 3.1/7.7 (189) | 2.2/4.0 (595) |
| mind.reviseLocal | 15.4/28.6 (107), 14.7/24.2 (85) | 14.8/28.1 (825) | 2.6/6.9 (116) | 2.0/3.7 (294) |

- **Over 15% apart:** `mind.record` in sample 1 at 4x, and the last three rows at 1x.
- **Reasons, partly shown.** A record there holds more statements (2.3 and 2.0 at 4x, against 1.8 here). And drawing in software competes for the processor: with four busy processes beside my page at 1x, the 95th percentile of `mind.sawSnow` rose from 3.9 to 7.8 ms, as in the frame test. Medians moved only about 5 to 15%, so the rest of the median gap is **unexplained**.
- The dev server's worker is not slower than the built one here.
- The frame test's worker reached only 2.7x and 3.4x at 4x, so the agreement at 4x may partly be two differences cancelling.
- First reads stopped at 4x: 9 of 439 there, 13 of 3,134 here.
- Other differences: the frame test has the built worker, the shipped pack, seven minds and a player, and stops after 60 race seconds.

**Results of the frame test itself:**
- `THROTTLE=1`: **fails**, "no time for an exchange before the start": 11 gate steps where over 16 are required. **BASE in a second clone fails identically, also with 11.** *The 1x column comes from that BASE clone with this one assertion logged instead of enforced, in scratch only.
- `THROTTLE=4 SLOW_RACE_WORKER=1`: passes, 2 late of 439, 324 of 324 committed.
- `RACE_SECONDS=20 THROTTLE=6 SLOW_RACE_WORKER=1`: passes.

## 6. Test 1, and your five points

Test 1 rebuilds the field in Node, steps the recorded draws and replays the recorded intents without Relate. Draws, intents, events, splits, finishes and clock must be equal. **38 of 38 match**, and so does the full 4x heat on `2cce96a`. It can fail: moving one intent is named, and dropping any one of the 34 intents of a 4x heat changed the race in 14 cases. The other 20 made no difference to the race.

1. **Zero-length draw.** The page never makes one. It counts from one callback's time stamp to the next and never pauses; if no time passed, the time goes to the next draw. Tested.
2. **A player who is home.** The page has no player. The measured heat runs to the last rider's finish, and it gives up at 900 race seconds.
3. **`answers: true`.** Test 1 runs without Relate, so it compares no messages or answers, and its output says so. Proof 1 must pass `answers: true`.
4. **Draw of a Go event.** Test 1 uses the draw only to order and word a difference, so equality does not depend on it. Run it again once the fix is merged.
5. **Same step for mind and control.** No comparison is reported here.

## 7. Not verified

- **Proofs 1 and 2.** Nothing yet shows that a simulated worker reproduces these recordings, or that the page follows the game's own page.
- The pinned Chromium. This machine has an older build, and its rules forbid installing another. I pointed Playwright at it from a preload file outside the checkout.
- That preload made `motion allocates under 15.7 KB` in `tests/poses.test.js` fail in my first `pnpm test`. It fails every time with the preload and passes every time without, at BASE too. The run in section 3 is without it.
- Refusal on a real run was tried only at 30x: two heats refused, their files written, the third not raced, exit 1.
- **Limits of the machine.** This is a virtual machine with a shared processor, not a player's device. No phone was measured. The slowdown acts on each renderer's main thread; heat and low memory are not modelled. The page draws no scene, so busy time leaves drawing out. These figures are indicative.

## 8. Interface note for piece C

**Files.** `rising-wolf-rules3-seed1-4x-30draws-5turns-frame.json` is T's trace, and the same name with `.measure.json` is the measure. The last part is `dedicated` or `frame`. A shortened heat adds `-20s`, a refused one `-REFUSED`. Sizes: trace 0.9 to 2.2 MB, measure 0.7 to 1.8 MB.

**In the trace.** `reached`, `began` and `ended` are ms on the page's clock.
- `began` is when the worker took the message up; `ended` is just before it posted the answer. `ended - began` is the service time.
- **`reached` is estimated where `idle` is false**: sent plus the heat's median transit, at most `began`.
- T's format turns a non-finite number into text; the measure refuses one.

**The measure.** Times in ms unless stated.

| Field | Meaning |
| --- | --- |
| `slowdown, fps, rate, worker, seconds, date` | Settings; `seconds` null for a whole heat |
| `machine` | browser, node, cpus, model, commit (`+` if uncommitted), engine |
| `calibration.page`, `.worker` | `before`, `after`, `factor` |
| `time` | `ok, draws, fps, long, longShare, longestMs` |
| `clock` | `step` of both clocks, pings `before` and `after` (`offset, rtt, medianRtt, when`), `drift`, `bound` |
| `wall`, `told` | Wall-clock seconds; stories told |
| `draws[i]` | `at, end` (page clock), `busy` without my recording, `own` (my recording since the last draw), `delta` (seconds before the clamp) |
| `graphs[g]` | Whose graph `g` is: a rider id, `heat` or `paddock` |
| `messages[i]` | Same number as in the trace, below |
| `stats` | `worker, failed, calls, recorded, deferrals, exhaustedWrites`; `calls` mixes stopped attempts with good ones |

`messages[i]`:
- `sent`, `handled`: page clock.
- `sample`: the statement's own time, for `call` only, else null.
- `calls`: a record's `[statement, ms]` list.
- `steps`: statement names of a `seed`, `readSnapshot` or `writeSteps`.
- `idle`: found the worker free. `free`: its answer found the page free.
- `shared`: another request was open at the worker meanwhile. It was never true in the one heat I checked.
- `stopped`: hit the time limit. `attempt`: 1 or 2.

Example, trace and measure joined: `{op:"record", name:"record", graph:1, draw:91, send:0.1, receive:0.1, reached:8825.27, began:8825.27, ended:8831.37, gap:91, place:1, error:null, took:4.5, sent:8825.1, handled:8831.5, sample:null, calls:[["mind.sawSnow",3.9]], shared:false, idle:true, stopped:false, attempt:1, free:true}` (digest left out; `free` was added after this heat).

**Clocks.** Both step by 0.1 ms, coarse beside a 1x page cost, so use means there. The bound was up to 0.10 ms at 1x (0.20 in the second renderer), 0.65 at 4x and 0.90 at 6x; drift was 0.30 or less. A transit can come out at -0.03 ms.

**Heat graph writes and story polls have no time per statement**, only `took` for the whole message, because the shipped host does not report one. Piece C must model those messages whole or by their `steps`.

**What was sent**, as counts over all heats: rules 3 at 1x (14 heats) / 4x (15) / 6x (6), then rules 2 at 1x / 4x / 6x (1 each).

| | Rules 3 | Rules 2 |
| --- | --- | --- |
| mind.turn | 33,422/21,987/8,394 | 2,359/1,657/1,090 |
| mind.turnAhead | 486/303/79 | 43/27/33 |
| [record] | 7,448/8,416/2,240 | 866/757/548 |
| mind.sawSnow | 5,726/7,228/1,679 | 720/646/493 |
| mind.reviseLocal | 2,379/3,300/793 | 314/286/256 |
| mind.report | 1,233/1,261/521 | 129/126/101 |
| mind.witness | 951/950/388 | 88/96/63 |
| mind.cleanPass | 709/772/309 | 61/74/52 |
| mind.react | 243/268/107 | 25/25/14 |
| mind.defendMate | 205/231/101 | 16/27/13 |
| mind.recordStrike | 217/348/85 | 21/21/26 |
| mind.intends | 64/78/21 | 5/4/3 |
| mind.crashed | 1/0/0 | 0/0/0 |
| [stories] | 2,410/2,349/625 | 174/157/29 |
| [writeSteps] | 11,966/3,186/530 | 762/125/28 |
| heatGraph.appendOne | 10,390/3,422/761 | 655/173/41 |
| heatGraph.appendEvent | 1,509/3,315/1,116 | 132/233/111 |
| heatGraph.loadSplits | 3,826/1,663/313 | 257/93/17 |
| heatGraph.linkPassed | 820/911/322 | 72/85/47 |
| heatGraph.insertEvent | 112/120/48 | 8/8/8 |
| [begin] | 792/257/86 | 56/25/13 |
| [commit] | 792/246/81 | 56/24/12 |
| [abort] | 0/11/5 | 0/1/1 |
| paddock.offers | 694/156/44 | 49/18/6 |
| mind.failedTips | 680/137/38 | 48/17/5 |
| mind.listen | 680/135/38 | 48/17/5 |
| paddock.delivered | 680/132/35 | 48/16/4 |
| paddock.loadShows | 680/127/34 | 48/16/4 |
| mind.firstTips | 172/86/27 | 15/9/5 |
| mind.reviseTips | 30/3/0 | 2/1/0 |
| paddock.loadClaims, loadOffers, mind.publishClaims, publishFeelings, each | 112/120/48 | 8/8/8 |

One `[seed]` a heat opens the paddock with 13 statements: riderId, spotKey, claimKey, spotStation, riderCrew, loadRiders, disputed, tipChain, whoKnows, crewKnowledge, feudTriangles, playerBlind and offers.

- **Same statements under both rule sets**, but for `mind.crashed`, seen once.
- **Under 100 samples, rules 3, all draws pooled.** 1x: intends, reviseTips, crashed, the seed. 4x: intends, firstTips, reviseTips, crashed (none), abort, the seed. 6x: turnAhead, recordStrike, begin, commit, insertEvent, and everything in the exchange.
- `mind.crashed` was seen once in 38 heats, so "a statement with no measured time stops the run" will stop some run. It needs a fallback.

## 9. Note for the workflow

- **Commands,** one runner per slowdown:
  `THROTTLE=1 DRAWS=60 TURNS=5 RULES=3 COURSES=rising-wolf,logan-pass SEEDS=1,2,3 PACE_OUT=$RUNNER_TEMP/pace node --test tests/browser/pace.spec.js`
  Repeat with `DRAWS=30`. For the slow runners use `THROTTLE=4` or `THROTTLE=6` with `DRAWS=30`, and add `THROTTLE=4 TURNS=2`, since decision 18 judges both rates.
- **Install:** `pnpm install --frozen-lockfile`, then `pnpm exec playwright install --with-deps chromium`. **No build is needed.**
- **Time:** 2.0 to 2.6 minutes a heat; all 38 took 88 minutes.
- **Upload:** the whole `PACE_OUT` folder, 2 to 4 MB a heat, also when the step fails.
- **Exit code:** 1 for a missed mark, a refused heat or a failed check, always after the files are written. 0 otherwise.
- **Same runner:** all heats of a slowdown, their replay in Node, and the frame test if the two are compared. Run nothing beside them.
- Do not write into the checkout during a run: the dev server would reload the page.

**For `CONTRIBUTING.md`:** "`node --test tests/browser/pace.spec.js` races eight minds in real time on a page that draws no scene, and checks that Node races the same heat. Set `THROTTLE=4 DRAWS=30 TURNS=5 COURSES=rising-wolf SEEDS=1,2,3 PACE_OUT=<folder outside the checkout>` to judge late turns and committed records on a slow device; repeat with `TURNS=2` for Battery saver. Leave the machine idle meanwhile: a heat that cannot keep its draw rate is refused."

## 10. For the orchestrator

**Decisions I took**
- A heat that fails another check is not pooled in the marks, and the run fails.
- After the last draw the page waits for answers still on their way and files them in the last gap, so every message is closed. Piece B's replay should do the same.
- The shortening setting is `RACE_SECONDS`, as in the frame test.
- `THROTTLE` above 1 always slows the worker too.

**Where the brief or the design differs from what I found**
- The design expects 3 ticks a draw at 30. A page gives 3 or 4, about 63 to 37, so its deadline is often nearer 100 ms than 133.
- The design expects no late turns at 4x. There are a few, all from queueing behind the heat graph.

**To decide:** whether the frame test's 1x check on gate steps should stay as it is, given that it fails at BASE on a machine like this one.

The recordings stay on this machine and go when it does.
