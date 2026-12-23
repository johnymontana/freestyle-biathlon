# Piece B, second hand-off: head `399bad806df4e84c002fcda0b8ac19ed34a3fb69` on `claude/relate-pace-b`, pushed

- pace-t2 at b9e3bfb is merged. Proofs 4, 5 and 7 hold again. `pnpm test`, alone: 2,054 tests, 2,052 pass, 0 fail, 1 skipped, 1 todo. format:check passes. No file under `src/` changed since 468c330.
- **Real page traces replay exactly: 3 of 3 [run].**
- **The 63/37 draw mix keeps the learned-trees effect**: -1.17 falls a heat at 1x, -0.92 at 4x.
- **Queue: yes. Measured costs: not yet**, my table is hand-set.
- pace-t2 has since moved to f42f416, and pace-a to d2f22e0. You named b9e3bfb, so I merged neither and have not read them.

## 1. The replay check, and a fault of mine you should know about

- **Builder A's recordings would all have been refused by 468c330.** A's page starts its trace at the first draw; mine started when the client was ready, and my first report told A to do the same. **Disregard conventions 1 and 2 of that report's note for piece A.** A trace now begins with the first draw, as A's page has it. A needs no change.
- A replay also ends where its trace ends, so A's shortened heats (`RACE_SECONDS`) replay.
- The check on each sent message now includes `tx` and `pair`. Format 1 is still taken, with its own graph numbering, so A's older files can be used.
- The answers A files in the last gap are delivered before the replay's trace is closed.

**Proofs on the final worker code [run]:** Rising Wolf, rules 2 and 3, 60 and 30, seeds 1-2, 242 to 421 late turns a heat. Proof 4 (8 threads on 4 cores): 8 of 8 digests equal. Proof 5: 8 of 8. Proof 7: 8 of 8 "no difference", and 8 of 8 moved answers stopped by name. Tape replay: 8 of 8. The last commit after them changes tests only.

`compareTraces` printed: compared are heat, draws (dt, ticks, tick, clock, lengths), events, splits, finishes, intents, messages (name, op, graph, draw, digest, tx, pair, gap, place, error) and counts. Not compared: send, receive, reached, began, ended, took, commit, engine.

**A real browser [run].** I merged A's branch (2cce96a) with mine in a scratch clone and recorded on this machine: Chromium build 1243, not the pinned one, with the launch path changed in scratch only. All on Rising Wolf at 30 draws; each compared with answers.

| Heat | Draws | Messages | Ticks 3 / 4 / 5 | Stopped reads | Result |
| --- | --- | --- | --- | --- | --- |
| 1x, rules 3, seed 1, 5 turns/s, 30 s | 991 | 1,754 | 631 / 360 / 0 | 0 | no difference |
| 4x, rules 2, seed 2, 2 turns/s, 30 s | 990 | 959 | 632 / 357 / 1 | 0 | no difference |
| 4x, rules 3, seed 3, 5 turns/s, whole heat | 3,831 | 3,683 | 2,400 / 1,428 / 3 | 2 messages with errors | no difference |

This is a smoke check, not A's proof 1. None of the three had a late turn, 6x and 60 draws were not tried. It used the worker code of 210bff6, which is the head's.

To replay a page's trace, take options from it: `runMindHeat(course, entries, { …, fps: String(t.heat.options.fps), rate: t.heat.options.rate, device: { replay: t } })`.

## 2. Draw lengths as an input

- `device.draws: (i, seed) => ({ dt, ticks })`; default today's flat 3. `mixedDraws(0.37)` gives 33.4 ms draws (4 ticks) in that share and 33.3 ms (3 ticks) in the rest, chosen by a hash of seed and draw number, so every arm and the control get the same draws.
- `runDrawnHeat(course, entries, draws, options)` races the control through them.
- The hash scatters the long draws at random. A browser's rounding would space them more evenly; I did not test whether that matters.

**Rising Wolf, 30 draws, tuning seeds 1-100, hand-set times, 800 heats and 200 control heats, raced at 32b5110 [run].** The flat figures are the earlier ones. Falls a heat, 95% intervals over seeds:

| Rules | Draws | Control | 1x off / on | On - off, 1x | 4x off / on | On - off, 4x |
| --- | --- | --- | --- | --- | --- | --- |
| 2 | flat | 12.83 | 12.84 / 11.81 | -1.03 [-1.48, -0.58] | 12.83 / 11.78 | -1.05 [-1.49, -0.61] |
| 2 | mix | 12.87 | 12.86 / 11.38 | -1.48 [-1.87, -1.09] | 12.90 / 11.88 | -1.02 [-1.48, -0.56] |
| 3 | flat | 12.17 | 12.54 / 11.17 | -1.37 [-1.82, -0.92] | 12.36 / 11.26 | -1.10 [-1.48, -0.72] |
| 3 | mix | 11.44 | 11.23 / 10.38 | -0.85 [-1.21, -0.49] | 11.40 / 10.59 | -0.81 [-1.21, -0.41] |
| **both** | flat | 12.50 | 12.69 / 11.49 | -1.20 [-1.50, -0.90] | 12.60 / 11.52 | -1.08 [-1.36, -0.79] |
| **both** | **mix** | 12.15 | 12.04 / 10.88 | **-1.17 [-1.43, -0.90]** | 12.15 / 11.23 | **-0.92 [-1.24, -0.59]** |

- **Effect with the mix minus effect flat**, both rule sets: +0.04 [-0.38, 0.45] at 1x, +0.16 [-0.29, 0.61] at 4x. No difference shown; the intervals are too wide to exclude one of about 0.5.
- Effect at 4x minus at 1x, with the mix: +0.25 [-0.07, 0.57].
- **Overtakes a km, on minus off:** with the mix +0.40 [-0.13, 0.93] at 1x and +0.29 [-0.21, 0.78] at 4x. Flat it was +0.57 [0.18, 0.96] and +0.64 [0.20, 1.07]. So the gain in overtakes is **not shown** with the mix.
- Mean finish, on minus off, mix: -0.26 s [-0.42, -0.10] and -0.26 s [-0.41, -0.12].
- **The mix changes the control itself:** overtakes a km +2.32 [0.62, 4.03]; falls -0.34 [-0.94, 0.25]; finish +0.31 s [-0.05, 0.67]. Mind and control must therefore share the draws, and marks measured flat do not carry over.
- Timing: median age of a decision 122 ms in place of 133 (p95 133). 0 late in all 800 heats. Turns a second as before.

Falls of seeds 1-10, mix: 2 control `12 16 10 14 15 13 11 12 13 10`; 2 on 1x `7 14 15 11 14 13 9 11 9 13`; 2 off 1x `12 16 14 12 15 13 12 12 13 11`; 2 on 4x `10 11 9 14 13 13 7 11 12 9`; 2 off 4x `12 16 10 15 15 13 8 12 13 10`; 3 control `11 13 10 14 10 15 9 13 9 9`; 3 on 1x `10 11 5 8 10 9 10 13 7 8`; 3 off 1x `11 13 5 9 10 12 11 13 9 9`; 3 on 4x `10 11 9 14 10 12 11 11 7 9`; 3 off 4x `11 13 10 14 10 15 9 13 9 9`.

**My view for your decision:** the mix is what a page does and it costs nothing extra to race, so I would use it at 30. Every 30 figure must then be raced again, the control included.

## 3. Does every message queue in one worker?

**Yes for the queue.** Each message of the heat goes through one list and one "worker free" time: reads, records, the exchange, heat graph writes and story polls, one at a time in arrival order. As in the shipped host, a message waiting for another's transaction holds nothing up. A new test checks that no two services overlap and that a read behind a write or a story begins as that one ends.

**No for the measured costs.** My hand-set values for those two are far below A's at 4x: writes 10/25 ms against 26/91, stories 9/18 against 34/64 (median/p95). So queueing was too rare in my earlier runs. What it takes is piece C's table; the worker needs no change.

To see whether that is all, I put A's medians and p95s into the table, in scratch. Six heats a row, rules 3, seeds 1-6, 30 draws, mix **[run]**; the page's figures are read from A's report (4x: 6 heats, two courses):

| | Turns a rider a second | Late | Reads that waited behind a write / a story | Decisions over 100 ms, all of them queued |
| --- | --- | --- | --- | --- |
| Hand-set, 1x | 2.53 | 0 of 13,543 | 0 / 0 | 0 |
| A's times, 1x | 2.70 | 0 of 14,551 | 0 / 0 | 0 |
| A's page, 1x | 2.73 | 0 | not given | not given |
| Hand-set, 4x | 1.94 | 0 of 10,404 | 0 / 1 | 0 |
| **A's times, 4x** | 1.86 | 4 of 10,005 (0.04%) | 60 / 75 | 8 of 8 |
| A's page, 4x | 2.01 | 9 of 10,161 (0.09%) | not given | 128 of 128 (all settings pooled) |

- The pattern is the page's: a few late turns, every slow decision queued. Turns a second are within 8% of it.
- A limit for piece C: a write's cost grows with how many events it carries, and the table draws it by rank alone. The page sent about 212 writes a heat at 4x, my worker 175 with A's times. If proof 3 fails at the tail, look there first.
- With A's times I raced no on-against-off arms, so whether the learned-trees effect holds under them is **open**.

## 4. Not verified, and small things

- Proofs 1a, 1b, 3 and 9 were not raced again in long form. Short forms of 1a, 1b and 3 are in the tests and pass; the path without a `device` did not change since 468c330 **[read]**.
- `pnpm build`, `offline`, `size`, `perf` and the e2e tests were not run again: nothing shipped changed.
- In one focused run before the last commit, "early splits save a poll…" in `tests/race-client.test.js` failed, the known timing-sensitive test. It passed in the full run.
- **`tests/slow-worker.test.js` now takes about 83 s alone**, over the 60 s aim. The replay test is the longest; say if you want it cut.
- Seeds raced: 1 to 100 only.
