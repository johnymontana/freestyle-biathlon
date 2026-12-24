# p1-mind, third round: S1 and N1 done, tests only; nothing failed
Pushed: `claude/relate-p1-mind` at **672cd206d337ce1bae72ea557e50babc5b2064a9**. Everything is run by me unless marked. No heats were raced beyond what the tests race; no seeds used.

`pnpm test`, once, alone, at that commit: `# tests` 2079, `# pass` 2077, `# fail` 0 (1 skipped, 1 known TODO), exit 0. `pnpm format:check` passes. `git diff --stat 692b383 HEAD`: `tests/mind-measures.test.js` and `tests/mind-record.test.js` only, +54 -9.

## 1. S1 (12bd1aed32782613b8beab5a17449aaca24a2a0a)
The verifier's fix is right and is in: `[3, 'mark', 90.5, 2.5, 8]`, `at: 7.5`.

I had rewritten three tests in that file:
- **"the trees a rider knew ..."**: weak as reported, fixed.
- **"a graph with more strikes and trees ..."** (40 strikes): the same weakness, since time rose with the number. Each strike's time is now unrelated to its number, they are written in order of time, and the earliest is expected. It also checks `source` now, which it did not before.
- **"a graph that cannot be read throws ..."**: holds no strikes, so not affected.

## 2. N1 (672cd206d337ce1bae72ea557e50babc5b2064a9)
Two subtests in "the intent of a dropped record is written by the next one". They share its run, so no further heat is raced. The run has 6 replaced intents, and the test fails if there are none.
- "one that waits does not take the place of a newer one": after each of up to 15 rounds, the time on `INTENDS` equals the newest intent a turn made of its own.
- "one that a newer one replaced does not count as dropped": `dropped` equals the observations in records that were sent and never written (25).

## Planted faults, each in a scratch copy, none committed

| Fault | What failed |
|---|---|
| `at: there[0].t` in `mind-measures.mjs` | both `trunksIn` tests above (8 for 7.5; 5 for 3) |
| my own: the last strike's source, not the surest | the 40-strike test |
| the older intent overwrites the newer | the first subtest only (14.1 for 14.5) |
| a replaced intent counted as dropped | the second subtest only |

A failed subtest also marks its parent test as failed. The right code passes all of them.

## 3. N7: left without a test
A test would add nothing. The declared 2 is in milliseconds and the timing file judges shares of a calibration unit, because the machines differ.
- **Strict** (median at or below the declared figure): fails on correct code. The verifier's idle medians ran from 1.5 to 2.3 ms.
- **With slack**: `assertBudget`, the helper for declared budgets, allows six times the figure. A declared 1 would pass as well, so it would not hold the 2.
- **Pinned** (`budgetMs === 2`): only repeats the constant.

Nothing shipped reads the value, and the median and p95 limits already hold what matters.

## 4. For the later fix round (nothing changed now; proposals, not run)
- **N2, an intent waiting at the close is not counted.** In `dropBacklog` in `minds.js`, add 1 if any waiting record has an intent. One in all and not one a record, because the newest replaces the others. Test: two failed turns with an intent, then `close()`: `dropped` rises by the observations plus 1; and with two different intents waiting, still by 1.
- **N3, the comment at `HAND_ONS`.** The verifier is right and my earlier report was incomplete. Replace its last two sentences with: "A worker does not say which part of a record failed, so a good strike or intent of the same turn is let go with a bad one. On the page each part is written alone, strikes first, so there a bad strike still takes a good intent with it, and a bad intent takes no strike. What is from a later turn is kept." Test: the page half of the existing "with a worker a strike of the same turn ..." test, the other way round: one bad strike, a good intent of the same turn, both paths, `dropped` 2.
- **N6, `intend()` called directly would write `charge` or `ease`.** Refuse any name outside `TACTIC_NAMES` in `intend()` in `record.js`, before the call. Not in the Cypher: `mind.intends` deletes the old `INTENDS` first, so a `WHERE` that finds no tactic would lose the old intent without an error. `record.js` runs in the race worker, and importing `src/rivals/intent.js` there would bring `tactics.js` and `race.js` with it [read], so the list may need a small file of its own; check `pnpm size`. Test: `intend()` rejects both names and the earlier intent is still in the graph.

## 5. Times
Wall seconds, each file alone, three times:

| File | Before (692b383) | After (672cd20) |
|---|---|---|
| mind-measures | 2.34, 1.53, 1.78 | 1.82, 1.94, 1.93 |
| mind-record | 62.0, 62.5, 61.3 | 65.1, 66.3, 63.7 |

`mind-record` looks 3 s slower, but the changed test accounts for 11 ms of it (median 344 -> 355 ms). The rest is spread over tests I did not touch, so I read it as drift of this machine between the two sets [inferred]; I did not alternate the runs. The change should not use up the fullest runner's 3 s.

## Not verified
No browser, CI or coverage. Build, offline, size, frozen policies, silent mind and tapes were not repeated, since nothing under `src/` or `scripts/` changed.
