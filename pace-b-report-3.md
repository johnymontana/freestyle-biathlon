# Piece B, third hand-off: head `fb7cde8f63464472d173055edeec1aee7aa11a15` on `claude/relate-pace-b`, pushed

Answers your 22:20 and 22:44 messages. pace-t2 at f42f416 is merged. All my long-form proofs, 1 to 5, 7 and 9, were raced again on the merge and hold; 6 and 8 are in the tests. `pnpm test`, one command alone on the machine: 2,063 tests, **2,061 pass, 0 fail**, 1 skipped, 1 todo.

My message with head 399bad8 crossed with yours. It already had the moved start, `tx` and `pair`, and **the 63/37 mix you ask for again: its section 2 has the full table**. In short: learned trees save 1.17 falls a heat [0.90, 1.43] at 1x and 0.92 [0.59, 1.24] at 4x with the mix, against 1.20 and 1.08 flat. Nothing since then changes those heats.

## What you asked

**1. Start of a trace.** It begins with the race, by the rule in `turn-trace.mjs`. I found no reason for earlier messages to be in it.

**2. Can a loading message still be open at the start? No.** `start()` now throws if one is, with a test. It cannot happen in `runMindHeat`: loading costs no simulated time, and the runner waits until the minds and then the heat graph are open before the first draw.
- Run [run]: 1x, 4x and three times 4x, seeds 1-4, rules 3: 9 loading messages sent in each heat, 0 open at the first draw, 0 in the trace.
- The replay waits in the same way before its first advance, and says so in the code.
- **What this leaves out:** the real game may start its countdown with the heat graph or the world still loading, as A's builder warns. Neither A's page nor my worker models that, so no trace covers it.

**3. `compareTraces(...).text`** is what my tests and proofs now print. `firstDifference` is no longer used in my files.

**4. Held-out seeds.** `runMindHeat` with a `device`, and `runDrawnHeat`, refuse a seed of 100001 or above, with a test that races none. **Two limits I chose, for you to confirm:**
- A registered run can pass `heldOut: true` (in `device`, or in the options of `runDrawnHeat`). Without this the judging runs of piece D could not be raced.
- `runMindHeat` **without** a device still takes any seed. `compare.mjs` uses it for the registered 400-seed blocks, and refusing there would break the judging of #432. `runHeat`, which races the flat control, is T's file and has no guard.

## What I ran on the merge [run]

| Proof | Result |
| --- | --- |
| 1a: zero delay against unpaced | 60 of 60 pairs equal |
| 1b: in T's loop, 60 and 30 | 40 of 40; with heat graph and stories 40 of 40. T's loop at 1/60 s: 0 of 20, as before |
| 2: tape without Relate | 8 of 8 |
| 3: silent minds | 24 of 24 rows |
| 4: again with 8 threads on 4 cores | 8 of 8 digests equal |
| 5: second on an engine against first on a fresh one | 8 of 8 |
| 7: replay | 8 of 8 no difference; 8 of 8 moved answers stopped by name |
| 9: `compare.mjs`, rules 2 and 3, unpaced and 30, against BASE | 4 of 4 byte-equal |

- `tests/slow-worker.test.js`: 15 of 15, 68 s alone (the aim was 60).
- The trace test files passed as part of the full run. `pnpm format:check` passes.
- **One new real page heat**, A's d2f22e0 merged with my head in a scratch clone: Rising Wolf, rules 3, seed 2, 4x, 30 draws, 5 turns a second, whole heat. 3,767 draws (2,392 of 3 ticks, 1,374 of 4, 1 of 5), 3,715 messages: **no difference**, answers compared. Chromium build 1243, not the pinned one.
- My three earlier page recordings are now refused ("draw 0 has no index"), as the fixer said. A must record again.

## Not verified

- The new page heat had no late turn and no error. An earlier recording with two errors replayed on 399bad8, but not on this head. No page trace with a late turn, at 6x or at 60 draws has been replayed by me.
- `pnpm build`, `offline`, `size`, `perf` and e2e were not run again: nothing under `src/` changed since 468c330.
- Whether the learned-trees effect holds under A's measured times is still open.

## For you

- `tests/slow-worker.test.js` has no entry in `scripts/test-shards.mjs`. That file is outside my list, so I left it. At about 70 to 80 s here it probably needs one to keep the CI shards even.
- The head is ready to name to A's builder.
