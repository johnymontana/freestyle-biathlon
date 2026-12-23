**Verdict: pass with findings** (no blocker, 3 should-fix, 7 notes)

HEAD 42adbcc7ce7ad3dcd204ba8afaa5229d144c6309 (branch claude/relate-pace-t). BASE 53fa118c (merge-base confirmed). Node 22.24.0 unless said.
- The loop runs a draw in the game's order in every case I ran: 20 whole heats beside the real `stepRace`, no differing draw.
- Nothing moved: 911 frozen heats, 4,032 field set-ups and all unpaced control and mind heats are equal at BASE and HEAD, rules 2 and 3.
- The trace comparison is correct for every field it compares, except that it names draw 0 for the Go events (they happened in draw 90). Its tests would miss most faults in it.
- The builder's control table repeats to the digit. The cause the report infers for the extra balance falls is not the main one: it is rider contact, not thinking rate.
- The failing race-client test is caused by real page time. Shown by forcing it, and by curing it.

Marks: [run], [read], [inferred].

## 1. Requirements

| Requirement | State | How shown |
| --- | --- | --- |
| Three new modules, heat-runner edit, new test file | built | diff lists exactly these 5 files [run] |
| Field-making half moved, no file reads | built | heat-field.mjs; import-walk test passes [run]. I loaded nothing in a browser |
| Draw loop, ticks a draw an argument | built; the argument is untested | field-loop.mjs; S2 |
| Trace format, check, first difference named | built, one wrong draw | S1 |
| `dt` for `runHeat`, default unchanged | built | equal heats; mutation caught [run] |
| Player's view for the storyteller | built | test passes; also ran in my traced mind heats [run] |
| Test: same entries on 14 courses | built | it races only 2 s. My 4,032 set-ups (14 courses, rules 1/2/3, 5 policies, 5 formats and none, player level, difficulty; pursuit from par) digest equal at BASE and HEAD, b0b0156a… [run] |
| Test: order beside `stepRace`, 4 frame lengths, countdown and race | built | passes; item 1 [run] |
| Control measured at three steps, seeds 1-100 | built | all 3,000 heats raced again; figures agree [run] |
| Interface note | built | `(1/60)/2 === 1/120` and `(1/30)/3 === 1/90` hold [run] |

Must not change:
- `git diff --stat 53fa118 42adbcc -- src tests/fixtures` and the eight named scripts: prints nothing [run].
- No test line removed, no skip, no Cypher added, no held-out seed in the diff [run].
- Open pull requests #432, #409, #408 touch none of the files [run].

## 2. Findings

No blocker. What could have found one: the order in 20 heats, BASE against HEAD in five ways, a real mind heat traced six times, 33 mutations, 3,900 control heats.

**S1, should fix. Go events are given draw 0.** turn-trace.mjs:250, `draws.findIndex((d) => d.clock >= t)`.
- The heat clock is 0 through the countdown and still 0 on the Go tick, so all 8 Go events of a mass start map to draw 0. True draw at 30 frames: 90 [run].
- This breaks the comment at line 229 ("a cause is named before what followed from it"). I changed a message in draw 20 and a Go event: the comparison named the Go event [run].
- Practical harm is small: a Go event holds only the start grid, which no mind can move [read]. 60 other events, 53 intents, 70 splits and 8 finishes all got the right draw [run].
- Fix: for t = 0 use the first draw with clock > 0, or the draw before it if that draw's tick rose by its full `ticks`. Better: the writer stores list lengths at each draw.

**S2, should fix. The tests do not guard the comparison that proof 1 will rest on.** The code is right today, but these faults pass tests/turn-trace.test.js [run]:
- not comparing a message's `draw`, `graph`, answer `place` or `error`; a draw's `ticks`; `rules`
- a digest that leaves out `steps` or `records`
- `missed` or `queueSkips` dropped from the counts
- `>=` made `>` in line 250; message before intent within one draw
- `ticksIn(dt)` used in place of the `ticks` argument

Fix: one small hand-made trace (4 draws of dt 1, clocks 1 to 4, 3 messages, 1 intent, 1 event), then assert `[part, index, field, draw]` for one change of each field; `messageDigest` with two different `steps` and two different `records`; `step(1/60, 5)` runs 5 ticks. My version passes at HEAD and catches all of these but the two counts, which need one line each.

**S3, should fix. The report's likely cause (`thinkerAt`) should not be passed on.** See item 4. The report marks it [inferred].

Notes:
- **N1.** `firstDifference` ignores a moved, swapped or failed answer unless `answers: true` is given [run]. The report says so. A default that is silent about this is a trap for A and B.
- **N2.** `tx` and `pair` are dropped with no trace. A call inside a transaction and the same call outside have one digest; so do `begin` with and without a pair [run]. Numbering them by first use, as `graph` is, would cure it.
- **N3.** The game can step a zero-length draw: `dt` is clamped from 0 (main.js `tick`), and `resume()` and `closeCard()` set `last = performance.now()`, which a frame's time stamp may precede [read]. `stepRace(0)` calls `frame()` and the story with no ticks; the loop throws and `checkTrace` refuses [run]. Piece A must avoid or allow it.
- **N4.** With a player, `step()` returns 0 for ever once that player is home. The game then steps the field outside `stepRace` (finale.js, 1/90 s steps) [read]. Neither loop nor trace covers that part; `while (!heat.done) step()` would hang.
- **N5.** `storyTurn` starts its mark at 0 (field-loop.mjs:60). On an engine that has already worked 5,000 ms, the first flush is told 5,000 [run]. Harmless with a race worker, which uses its own page time; a page engine loses one flush [read].
- **N6.** Moved code with no test in turn-trace, formats, heat, rival-field, rival-range, range-gate, range-stats or heat-capture [run]: format start, solo format, format misses, removal of the player's brain, `pursuit` and `penalties` passed to `startFor`. I looked at no older version of this gap, but the code is moved unchanged. The `pursuit` one matters: dropped, `--pursuit par` would race a held-out seed.
- **N7.** The loop test's file has no pursuit or interval start. I ran interval; it holds.

## 3. The five items

**1. Order of a drawn frame.** `stepRace` reads the phase once, before its ticks (main.js 3188-3237) [read]. F = minds' frame, t = tick, Y = story, S = stopTurns. Raced beside `fieldLoop`, seed 22001, Rising Wolf rules 3 and Garden Wall rules 2, mass start and interval start with the player fourth away [run]:

| Draw | 1/60 | 1/30 | 0.0334 | 0.12 |
| --- | --- | --- | --- | --- |
| before the Go | F t2 Y | F t3 Y | F t4 Y | F t11 Y |
| the Go | F t2 Y | F t3 Y | F t4 Y | F t11 Y |
| race | t2 F Y | t3 F Y | t4 F Y | t11 F Y |
| player finishes | up to 2 t, S Y | up to 3 t, S Y | up to 4 t, S Y | up to 11 t, S Y |
| after | S Y | S Y | S Y | S Y |

- Equal draw for draw, clocks and events too, including a run with random lengths from 1 to 120 ms. So the builder is right: two batches of ticks pass at the Go with no frame between.
- Riders already home, and a player home with up to 7 others still out: equal. Player still counting while others ski: equal, the frame stays before the ticks.
- No player: counts until the first rider is away, stops at the last finish. The game has no such case.
- Pause, range card, start hold: the game does not call `stepRace` at all [read]; the caller simply does not step. Only the zero-length draw differs (N3).
- Against `runMindHeat` (Rising Wolf, rules 2, seed 1, one tick a draw): 2,851 turns, 53 intents, same events, first intent at tick 1378 against 1377. The report is right [run].

**2. Nothing moved [run].**
- Full events, splits, intents and final state, control and default mind, unpaced, rules 2 and 3, Rising Wolf and Garden Wall, seeds 22001-22008: 64 heats a side, byte-equal. The mind acted: 1,151 intents.
- `compare.mjs`, rules 3, both courses, seeds 22009-22013: byte-equal (8,249 bytes). The builder's rules 2 command: byte-equal (8,213 bytes).
- `frozen-policies.mjs`: 911 heats on 14 courses, 0 differ.

**3. The trace.** A real eight-mind heat through the game's client and host with heat graph and stories: Rising Wolf, rules 3, seed 22001, 30 draws; 3,776 draws, 4,594 messages, 53 intents [run].
- Reported, at the right draw: every field of intents, splits and finishes; every field of events (draw wrong for Go events only); a message's op, name, digest, graph, draw; a draw's dt, ticks, clock; course, seed, rules, options; every count. Broken lists, ticks, gaps and places are refused by `checkTrace`.
- Only with `answers: true`: gap, place, error.
- Never compared: `send`, `receive`, `took` (safe: they steer a heat only through which draw a message goes out in, and that is compared); `reached`, `began`, `ended` (safe for proof 1; proof 3 must compare them itself); `commit`, `engine` (safe if whoever reads the result prints them).
- Not in the trace: answer contents, `tx` and `pair` (N2), a dead engine.
- Fixed page clock: two heats on fresh engines byte-equal; a second heat on a used engine has no difference.
- Real clock: no difference in one pair (rules 3), but a difference at message 421, draw 99 against 100, in both pairs of another set (rules 2, busy machine). So a real clock can make them differ, as reported.

**4. The control at the game's steps [run].** Seeds 22001-22030, no mind, 900 heats, 0 of 600 pairs with the same event sequence. Mean at 1/60 s, then change at 1/90 | 1/120, 95% paired intervals. LP Logan Pass, RW Rising Wolf, LM Lake McDonald, GW Garden Wall, NW Numa Woods.

| Cell | Falls a heat | Overtakes per km | Mean finish, s |
| --- | --- | --- | --- |
| LP r2 | 4.60, -0.20±0.54, +0.67±0.93 | 24.10, +0.05±2.85, +1.52±2.00 | 83.85, -0.36±0.49, +0.27±0.54 |
| LP r3 | 4.77, -0.07±0.70, +0.23±0.89 | 26.42, +0.98±3.41, +2.60±2.96 | 100.07, +0.05±0.43, +0.15±0.46 |
| RW r2 | 12.17, -0.03±1.10, +0.93±1.42 | 37.28, +0.35±4.56, -2.00±4.12 | 90.77, -0.48±1.05, +0.02±1.06 |
| RW r3 | 11.97, +0.17±1.76, +0.10±1.28 | 35.98, -0.37±3.40, -1.65±3.50 | 113.22, +0.33±0.73, -0.03±0.70 |
| LM r2 | 5.13, -0.67±1.47, -0.37±1.62 | 22.37, -0.31±1.73, -0.59±1.69 | 114.37, +0.15±0.63, +0.30±0.67 |
| LM r3 | 4.87, -1.00±1.48, -0.33±1.80 | 22.82, -0.61±1.70, -1.41±1.55 | 134.99, -0.05±0.26, +0.28±0.34 |
| GW r2 | 3.70, -0.20±1.07, 0.00±1.21 | 23.80, +0.20±3.02, -0.04±2.37 | 100.83, -0.63±1.40, -0.38±1.17 |
| GW r3 | 3.40, -0.07±0.85, -0.47±0.85 | 23.53, +0.28±2.52, -0.29±2.32 | 121.89, +0.18±1.00, 0.00±1.04 |
| NW r2 | 3.30, -0.50±0.66, -0.70±0.73 | 31.62, -4.17±2.88*, -2.58±2.88 | 88.40, -0.60±0.66, -0.63±0.65 |
| NW r3 | 3.03, -0.17±0.67, -0.30±0.89 | 30.28, -2.27±2.56, -0.67±2.72 | 110.67, -0.54±0.65, -0.39±0.65 |

One of 60 intervals leaves out 0. Falls by cause at 1/120 against 1/60, averaged over the five courses for each seed:

| | rules 2, my 30 | rules 3, my 30 | rules 2, seeds 1-100 | rules 3, seeds 1-100 |
| --- | --- | --- | --- | --- |
| balance, all | 0.81 +0.08 [-0.31, 0.47] | 0.81 +0.09 [-0.32, 0.49] | 0.68 +0.30 [0.10, 0.49] | 0.70 +0.25 [0.05, 0.46] |
| balance, credited to another rider | 0.33 +0.22 [0.08, 0.36] | 0.32 +0.23 [0.09, 0.36] | 0.33 +0.31 [0.21, 0.41] | 0.34 +0.27 [0.17, 0.37] |
| balance, not credited | 0.49 -0.14 [-0.51, 0.23] | 0.49 -0.14 [-0.51, 0.23] | 0.35 -0.01 [-0.18, 0.15] | 0.35 -0.01 [-0.18, 0.15] |
| knockdown | 2.51 -0.09 [-0.42, 0.23] | 2.47 -0.18 [-0.48, 0.12] | 2.50 -0.05 [-0.22, 0.12] | 2.41 -0.08 [-0.25, 0.10] |
| tree | 2.46 +0.12 [-0.22, 0.46] | 2.33 -0.06 [-0.31, 0.19] | 2.46 +0.04 [-0.12, 0.19] | 2.24 -0.03 [-0.16, 0.11] |
| bumps | 117 +22 [14, 30] | 110 +22 [14, 29] | 116 +23 [18, 28] | 113 +19 [15, 24] |

No landing falls anywhere.

- **Agreement.** On seeds 1-100 my rerun gives the builder's table and pooled intervals to the digit. On fresh seeds, "about 40% more balance falls" is **undecided**: my intervals hold both zero and the claim. The narrower statement is **confirmed**: falls credited to a bump or shove rise by about two thirds on my seeds and about 85% on theirs, and bumps by about a fifth. The uncredited falls hide it: on Logan Pass all I listed are one rider falling again and again off the narrow line of the first fork (up to 7 times).
- **Cause.** `Heat.contact` (heat.js) logs a new bump and takes balance whenever a pair not touching on the last tick touches on this one. Finer ticks let the same two riders part and meet again more often. Two riders steering into each other bump 2.8 times at 1/60 and 3.7 at 1/120 in 4 s, with slightly more balance lost (0.61 against 0.66).
- **Test of the cause**, scratch copies, seeds 1-40, 400 heats each, 1/120 against 1/60 (intervals over course-and-seed pairs). Both variants leave the 1/60 heats I checked unchanged (30 of 30):

| 1/120 s with | bumps | credited falls | all balance falls |
| --- | --- | --- | --- |
| nothing changed | +19.0±4.6 | +0.32±0.11 | +0.24±0.22 |
| thinking held to 1/60 s turns | +19.9±5.2 | +0.27±0.10 | +0.16±0.19 |
| a pair must be apart 1/60 s before a new touch | +7.3±4.4 | +0.09±0.08 | -0.06±0.18 |

So contact explains most of it and thinking rate little. This is a property of the shipped game, not of piece T.

**5. tests/race-client.test.js at BASE [run].**

| Load | Runs | "a story window beyond…" | "early splits save a poll…" | other 16 |
| --- | --- | --- | --- | --- |
| alone | 40 | 0 failed | 4 failed | 0 |
| 8 busy-loop Node processes on 4 cores | 25 | 0 failed | 1 failed | 0 |
| 3 ms added to every message copy | 4 | 4 failed | 4 failed | 0 |

- Cause: both tests call `session.flush(0)` and expect `true`. With a worker engine, `flush` in heat-session.js replaces that 0 with real page time since the last flush, and heat-graph.js returns `false` from 2 ms on (`FLUSH_SKIP_MS`). Any slow moment (first compile, garbage collection) does it, so load is not even needed.
- Fix: `t.mock.method(performance, 'now', () => 0)` as the first line of both tests, as the watchdog test in the file already does with its own clock. With it, 18 of 18 pass even with the 3 ms added. Nothing is weakened: the tests check polls and rows, and their wait after a flush comes from the fixed `took`. The skip rule itself deserves its own test: clock moved 2 ms, `flush` gives `false`, then `true`.

## 4. Mutations

33 in all. By turn-trace.test.js, 11 caught: frame also after the Go's ticks; no stop at the finish; story before frame; whole dt a tick; countdown ends with the last rider; story mark frozen; default player ignored; `runHeat` ignores dt; place not reset; finishes not compared; and wrong ticks through the same loop tests. Survived there: those in S2 and N6; old range for minds and the player's lane (both caught by other test files); story told while not skiing, and the heat's `tick` not compared (little harm: the clock is compared).

## 5. What I ran

- `pnpm test`, idle: 2,017 tests, 2,015 pass, 0 fail, 1 skipped, 1 todo. format:check, build, offline, size: exit 0; all JS 99.5% of budget.
- golden-heats, heat, rival-policy, turn-trace: 99 pass. turn-trace on Node 24.24.0: 14 pass.
- Scratch copies removed, `git status --short` empty, nothing pushed or posted. One slip: a shell redirect of mine left an untracked file `0` in the checkout during the frozen-policies run, so its header says "uncommitted changes". No tracked file changed; the file is deleted.

## 6. Not verified

- The modules in a browser, `pnpm perf`, e2e and frame tests, and the hand-off checks on Node 24.
- A pursuit start in the loop (interval stands in for it), and `tick()` in main.js, which I only read.
- Failed or timed-out answers in a real heat: none occurred, so `error` was checked by editing a trace.
- Whether the unexplained rest of the extra bumps has a second cause.
- The builder's figures for the single test run alone (0 of 25).

## 7. For the orchestrator

- My block was raced once for item 4. Some of its seeds were used again for equality checks (items 1 to 3), which test no claim about size. The cause was tested on tuning seeds. No held-out seed was raced.
- `unpaced` must keep `runMindHeat`'s own order, as the builder says.
- For the maintainer: contact costs more balance the finer the step, so a player at 60 frames sees more bump falls than the golden heats and quality bands (1/60 s) show.


---
Correction sent afterwards by the same verifier:

Two corrections to my piece T report; the verdict and findings stand. Section 4: turn-trace.test.js caught 10 of the 33 mutations, not 11, and 23 survived there (2 of those are caught by other test files). Section 2: the real mind heat was traced eight times, not six. My final message carries the corrected text.
