# Claims of the builder of piece B

This belongs to `pace-b-verify.md`, part 4. **Do not read on until part 9 of that file says "open".**

All figures here are **claimed**: they come from the builder's four reports and from commit messages, and nobody has checked them.
Where nothing else is said: Rising Wolf, eight riders, normal difficulty, mass start, hand-set times. "Flat" means every draw at 30
takes 3 ticks; "mix" means 37% of draws take 4. Intervals are 95% over seeds. The commit is the one the figure was raced at.

| # | Claim (all claimed) |
| --- | --- |
| C1 | Proof 1a: zero delay equals the unpaced heat in 60 of 60 pairs (Rising Wolf, Logan Pass, Garden Wall, rules 2 and 3, seeds 1 to 10): intents, events, splits, finishes, scores, counts. Raced at `468c330`, again at `fb7cde8` |
| C2 | Proof 1b: in T's loop zero delay equals the instant engine in 40 of 40 pairs, and 40 of 40 with heat graph and stories. Same commits |
| C3 | T's loop at 1 tick of 1/60 s equals today's unpaced heat in 0 of 20. In the three looked at, the first intent takes effect one tick later |
| C4 | Proof 2: 8 of 8 heats with 242 to 421 late turns replay from the tape without Relate (rules 2 and 3, 60 and 30, seeds 1 and 2) |
| C5 | Proof 3: 24 of 24 silent rows equal the control's digests (Rising Wolf and Logan Pass, seeds 4 and 5, 60, 30 and unpaced, both silences). With a worker that answers nothing, a paced field starts exactly one turn |
| C6 | Proof 4: 8 of 8 trace digests equal with 8 threads on 4 cores. Proof 5: 8 of 8 raced second equal those raced first |
| C7 | Proof 7: 8 of 8 heats replay from their own trace with no difference, answers compared; 8 of 8 with a moved answer stop and name the message |
| C8 | Proof 9: `compare.mjs` on two courses, seeds 1 to 10, rules 2 and 3, unpaced and 30: 4 of 4 outputs byte-equal to BASE. In the first report BASE is `42adbcc` |
| C9 | A real page heat replays exactly at `fb7cde8`: rules 3, seed 2, 4x, 30 draws, 5 turns a second, whole heat, 3,767 draws (2,392 of 3 ticks, 1,374 of 4, 1 of 5), 3,715 messages. It had no late turn and no error. Chromium build 1243, not the pinned one |
| C10 | Three earlier page heats replayed at `210bff6` (one with two errors, one at 2 turns a second); none had a late turn. HEAD's format refuses those files. No page trace with a late turn, at 6x or at 60 draws has been replayed |
| C11 | `pnpm test`, one command: 2,063 tests, 2,061 pass, 0 fail, 1 skipped, 1 todo, at `fb7cde8`. No full run is reported for HEAD |
| C12 | `tests/slow-worker.test.js` has 15 tests and takes 68 s alone at `fb7cde8`; the message of `abf609e` gives 70.5 s, and 102.8 s under coverage |
| C13 | The client's chunk grew by 50 raw bytes. All JS 578.7 KiB at `42adbcc`, 578.4 at `468c330`, of 581.6. `build`, `offline` and `size` were not run again later, as nothing under `src/` changed since |
| C14 | Learning about struck trees saves falls, flat, seeds 1 to 100, `468c330`, both rule sets: on minus off -1.20 [-1.50, -0.90] at 1x and -1.08 [-1.36, -0.79] at 4x. Rules 2: -1.03 and -1.05. Rules 3: -1.37 and -1.10. Effect at 4x minus at 1x +0.13 [-0.20, 0.45] |
| C15 | The same with the mix, at `32b5110`: -1.17 [-1.43, -0.90] at 1x and -0.92 [-1.24, -0.59] at 4x. Rules 2: -1.48 and -1.02. Rules 3: -0.85 and -0.81. Effect at 4x minus at 1x +0.25 [-0.07, 0.57] |
| C16 | Falls of the control, flat 12.83 (rules 2) and 12.17 (rules 3), equal to piece T's figures; with the mix 12.87 and 11.44. The mix raises the control's overtakes a kilometre by 2.32 [0.62, 4.03] |
| C17 | Overtakes a kilometre, on minus off, both rule sets: flat +0.57 [0.18, 0.96] at 1x and +0.64 [0.20, 1.07] at 4x; with the mix +0.40 [-0.13, 0.93] and +0.29 [-0.21, 0.78], so not shown. Mean finish: flat -0.36 s and -0.32 s, mix -0.26 s and -0.26 s, no interval holding zero |
| C18 | With zero delay the effect is -1.42 [-1.71, -1.13]; with every 4x time tripled -0.55 [-0.79, -0.31]. Against zero delay the effect at 4x is smaller by 0.35 [0.04, 0.65]; with the times tripled it is smaller than at 4x by 0.53 [0.20, 0.85] |
| C19 | Falls of seeds 1, 2, 3, flat, for a check to the digit. Rules 2: control 10 17 8; on 1x 11 16 10; off 1x 11 17 9; on 4x 10 16 11; off 4x 10 17 9. Rules 3: control 14 13 7; on 1x 10 12 11; off 1x 14 13 17; on 4x 12 12 15; off 4x 14 13 17 |
| C20 | The same with the mix (the builder used `mixedDraws(0.37)`). Rules 2: control 12 16 10; on 1x 7 14 15; off 1x 12 16 14; on 4x 10 11 9; off 4x 12 16 10. Rules 3: control 11 13 10; on 1x 10 11 5; off 1x 11 13 5; on 4x 10 11 9; off 4x 11 13 10 |
| C21 | No turn was late at 1x or 4x with the hand-set times, in all heats of C14 and C15. Turns a rider a second, on arm, rules 2 and 3: 3.16 and 2.55 at 1x, 2.37 and 1.95 at 4x. Retried reads a heat about 76 at 4x, missed turns about 3 |
| C22 | At 4x most of the distance to a struck tree is used up waiting for turns, not for answers: strike to hold 844 ms in the median against 533 at 1x (rules 2). Never became a hold: 28% against 17% |
| C23 | One worker takes all messages in turn: no two services overlap, and a read behind a write or a story begins as that ends |
| C24 | The hand-set times of heat graph writes and stories are far too short at 4x. With piece A's medians and 95th percentiles in the table (six heats, rules 3, seeds 1 to 6, mix): 1.86 turns a rider a second against the page's 2.01, 4 late of 10,005, and all 8 decisions over 100 ms had queued. Whether learning still saves falls under those times is open |
| C25 | A write's cost on a page grows with the events it carries; the table draws it by rank alone. The page sent about 212 writes a heat at 4x, the simulated worker 175 |
| C26 | Loading: 9 messages in each heat, 0 open at the first draw, 0 in the trace. `start()` throws if one is open. Neither piece models a game that starts its countdown with the heat graph or the world still loading |
| C27 | A device run refuses a seed of 100001 or above "with no way round" (message of `abf609e`). The third report still describes a `heldOut: true` that lets one through: that commit says it took it out. `runMindHeat` without a device and `runHeat` have no such check |
| C28 | The test file has no entry in `scripts/test-shards.mjs`. With its real seconds the files no longer fit three unit and eight coverage shards, and `tests/test-shards.test.js` fails (message of HEAD) |
| C29 | Neither channel lets a message overtake another. This is a choice of the builder, not in the brief's formula |
| C30 | A page's trace replays if its options are passed (`fps`, `rate`); only course, seed and rules are checked against the trace. A trace has one `took` for a whole record, which a replay spreads evenly over the statements; that reaches only reported times. Notes 1 and 2 for piece A in the first report were withdrawn in the second |
| C31 | Statements sent in a default heat and their counts (the table in the first report, seeds 1 to 5, zero delay, 30 frames). Statements with a value set "by the nearest one" were not sent in those 20 heats |
| C32 | "For piece D": the places each figure is read from (the table in the first report), among them a turn's gap from first attempts and a decision's age as `max(12, handledTick + 1 - tick)` |
| C33 | The full mind against the control, falls, flat, seeds 1 to 100, both rule sets, `468c330`: -1.01 [-1.39, -0.63] at 1x and -0.98 [-1.36, -0.60] at 4x (first report) |
| C34 | The effect of learning on falls with the mix minus the same effect flat, seeds 1 to 100, both rule sets: +0.04 [-0.38, 0.45] at 1x and +0.16 [-0.29, 0.61] at 4x, so no difference shown (second report) |
| C35 | `pnpm test` at HEAD, one command alone: 2,063 tests, 2,061 pass, 0 fail, 1 skipped, 1 todo; `pnpm format:check` passes (fourth report) |
| C36 | Alone, `tests/slow-worker.test.js` takes 70.5 s plain and 102.8 s under `pnpm test:coverage`; `heat.test.js` 34.5 and 64.3; `rival-range.test.js` 22.7 and 66.4. Scaled as the trace tool's entry was, the shard entry would be `[53, 88]`; with it `tests/test-shards.test.js` fails 2 of 6 ("unit 1: 302 s", 285 allowed) (fourth report) |
| C37 | Against `fb7cde8` only `scripts/relate/minds-runner.mjs` (the refusal) and `tests/slow-worker.test.js` (its test) differ at HEAD, and no race changes (fourth report) |

**What the builder says it did not verify:** the model of time against a real worker beyond the page heats above; a dead engine in mid-heat (built, no test); a page trace with a late turn, at 6x or at 60 draws; the page's busy time but for one test; that a message's cost delays other answers (it does not here);
60 frames with delays outside the proofs; pursuit and interval starts, learning across heats and other comparison arms with a device; `pnpm perf`, `test:e2e` and `test:frames`, though a shipped file changed; whether evenly spaced long draws, as a browser makes them, race otherwise than the hashed ones.
