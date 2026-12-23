# Piece A on the trace tool at `f42f416`

**Head: `d2f22e0` on `claude/relate-pace-a`, pushed.** It holds the merge commit `d4f074a` and one small change to `pace.spec.js`. Everything you asked for passes. I am ready for part 2 when you name the simulated worker's head.

**1. New recordings: test 1 holds in 4 of 4 [run].** Rising Wolf, seed 1, 30 draws, 5 turns a second, whole heats recorded after the merge: 1x and 4x, rules 2 and rules 3. No saved trace was edited to pass. My format 2 traces from before `f42f416` are now refused and I no longer use them. The 38 recordings of part 1 are format 1 and still readable.

**2. `{ minds: false }` does what my check needs and hides nothing my old form compared [run].** `pace.spec.js` now uses it. My old form also emptied messages and counts, so the same two lists are left out, and the text now says so. I changed one thing at a time in a new 4x recording:

| Change | Result |
| --- | --- |
| An event's place, a split's time, a finish time or a draw's clock, by 1e-9 | named |
| An intent's tick, a draw's length or its ticks | named |
| An intent or a message lost | refused as a damaged trace; my old form could not notice the lost message |
| A message's digest, or a count | not noticed, as intended: proof 1 covers those |

**3. The header's rule fits my page, except for one phrase.** It says the writer is made "once the graphs are open". The paddock graph is not open by then: it opens inside the countdown, and its `paddock.riderId` is the first message of every trace. I suggest "once the world, the minds and the heat graph are open; the paddock opens in the countdown and is in the trace". The rest fits what my page does.

**Checks on `d2f22e0` [run]:**
- `pnpm test`, as one command, nothing else running: 2,046 tests, 2,044 pass, 0 fail, 1 skipped, 1 todo.
- `turn-trace.test.js` 19 or 20 and `turn-trace-compare.test.js` the other, 39 of 39 together.
- `pnpm format:check` passes.
- Not run again: `build`, `offline` and the frame test. They passed on `5185095`, or on `5c79fbb` for `offline`; since then only the trace tool, its tests, the shard list and `pace.spec.js` changed.

Tuning seed 1 only. No held-out seed was raced by me beyond what the repository's own suite races.
