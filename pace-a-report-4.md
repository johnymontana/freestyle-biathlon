# Piece A: points 2 and 3 done

**Head: `5185095` on `claude/relate-pace-a`, pushed.** That is the commit my last message named badly. I am ready for part 2 when you name B's head.

**Point 2.** `pace.spec.js` now uses `compareTraces` and prints its text on success and on failure. In test 1 that text lists the message fields as compared, but both sides hold no messages there, because Node runs without Relate. The line says so in front of it.

**Point 3. The frame test passes on `5185095` (with pace-t2 merged), with `CHROMIUM_KEEP_GL_SWITCHES=1` [run]:**

| | Result | Gate steps (over 16 needed at 1x) | Late | Records committed |
| --- | --- | --- | --- | --- |
| `THROTTLE=1` | pass | 26 | 0 | - |
| `THROTTLE=4 SLOW_RACE_WORKER=1`, two samples | pass | 26, 25 | 0 of 681 turns | 487; the 90% mark passed |

At 4x the monitor's median was 0.4 and 0.7 ms, and its 95th percentile 3.1 and 3.3 ms, against marks of 3.5 and 7.

**Checks on `5185095`:** `format:check`, `build`, the frame test above, and one 20-second heat of `pace.spec.js` at 4x (4 of 4) pass. **I did not run `pnpm test` or `pnpm offline` again:** since `5c79fbb`, where they passed, only `pace-harness.js` and `pace.spec.js` changed, and neither uses them.

**Tuning seed 1 only. No held-out seed was raced.**
