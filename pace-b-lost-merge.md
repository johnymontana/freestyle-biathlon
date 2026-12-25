# Piece B of work 2: the merge that was lost (the builder's account, 2026-12-25)

*Context: draft pull request #447, branch `claude/relate-pace-b`. The builder's session stopped on the account's usage limit on 2026-12-24 in the middle of a merge. It was reopened at the wrap-up of the lane on 2026-12-25 and came back on a fresh machine. What follows is the builder's answer, from its own record. Nobody else has seen that merge.*

Piece B: **my old checkout is gone. This is a fresh machine (cloned 15:06 UTC today), so I pushed nothing and rebuilt nothing.**

**Head on GitHub:** `404fe20cd8b6d29e7bb7abf10de4e68305cde1f7` on `claude/relate-pace-b`, unchanged.

**What step 1 showed:** clean working tree, HEAD at 404fe20c, no stash, no commit that GitHub lacks. There is no `claude/relate-pace-b-wip`: nothing was left to put on it.

**Tests on 404fe20c (from my record):** `pnpm test`, alone: 2,068 tests, 2,066 pass, 0 fail, 1 skipped, 1 todo. `pnpm format:check` passed. Proofs 4, 5 and 7 held in long form.

**Lost: step 2, the merge of #432 (bfa54d4c), never committed.** No test suite had been run on it. What I had, all small to redo:
- Three conflicts, in `heat-runner.mjs`, `minds-runner.mjs` and `test-shards.mjs`, resolved by keeping both sides.
- The guard: one function in `minds-runner.mjs` that calls `guardSeed` and then builds the heat, used by `runMindHeat` and `runDrawnHeat`. So the count of one in `tests/held-out.test.js` would stay true without editing it. That test was not run.
- `onDone` called on a device heat after its trace is closed.
- **The graph read after a device heat does fail** [run, on that merge]: `trunksIn` in an `onDone` gives `db.execute is not a function`; the same read without a device works. **Not mended.** My plan, untried: let `slowWorker` remember which real graph each handle number stands for, and give `onDone` a view of the field with the real graphs.

**Left unfinished:** the rest of step 2: that mend and its test, the shard entry, and every check at the merged head, #432's comparison included.

**Also lost with the old machine:** my scratch scripts, the per-heat results of the experiments (flat, 63/37 mix, zero delay, three times 4x) and the page recordings. The figures now exist only in the reports I sent you. Tuning seeds and commits are given there, so the heats can be raced again, but the scripts would have to be rewritten.
