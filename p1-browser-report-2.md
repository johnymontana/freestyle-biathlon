<!-- The browser fixer's report on its second round (nine items from the verifier). A claim until verified. Received 2026-12-24 01:15 UTC. -->

# Report, second round: browser checks (nine items)

Figures are [run] by me unless marked. Browser heats use the game's own random seeds.

## Outcome
- All nine items are fixed and pushed. Head: 3920337eda181d3b3f196d1640992a5e6cafe2a3. The verifier was right on every one.
- **One gap: nothing ran on Playwright's own Chromium 1260.** My standing instructions forbid `playwright install`. I used build 1243 with the GL switch kept and dropped.
- **New: at 6x, 2 of 4 samples were refused here** as slowed too little. The run still passed. See "Limits".

Commits: e0d8884b46034e2d67dcf6941bdfe9906d893dec (V1, V2, V4, N1-N4), 802e3c66029edc4ee10f1741f361e34eac809b8d (U1-U3), 3920337 (one print).
The long runs were made at 802e3c6. 3920337 changes only a printed line; after it I ran 1x (12 s race) and 4x (15 s race), both pass.

## The items

**1. V1, countdown.** The pacing and `tipDraws` are gone. At THROTTLE=1 the page's WebGL draw calls are empty from the line-up card to Go, so the countdown takes its three real seconds. The false comments are gone; the new one also says what the check cannot see: drawing itself holding the gate up on a real graphics card.

Gate at THROTTLE=1, 12 s races. Cells: steps / tips to rivals.

| Build | Switch kept | Switch dropped | Verdict, both |
|---|---|---|---|
| unchanged | 61 / 38 | 59 / 36 | pass |
| P, slow publication | 13 / 0 | 12 / 0 | fail, "no time for an exchange before the start" |
| L, slow replies | 11 / 0 | 11 / 0 | fail, same |
| `hear()` returns null | 18 / 0 (1 to the player) | 18 / 0 (1) | fail, "no rival was told a tip before the start" |
| 500 ms inside the engine | 13 / 0 | 13 / 0 | fail, "no time..." |

Frames in the last 3 s before Go: 159 to 181 (180 is 60 Hz).

Assertions:
- `gateMs.length > 16` and the 16.7 ms peak: unchanged.
- "A tip was delivered" is now "a rival was told a tip": stricter.
- `tipDraws <= 180` guarded against slow steps inside the engine. Real time guards that now (last row).

**2. V2.** A tip counts for a rival only if its committed transaction also had the rival listen to at least one fact. The player's tips are printed apart.

**3. V4.** A heat refused after its race is held to the 2% limit before it is left out.

**4. N1.** Pooling, limits and the sampling loop are in `tests/browser/frame-marks.js`, the only copy; the spec uses it. `tests/frame-marks.test.js` has 7 tests.

| Mutation | Caught by test |
|---|---|
| unread left out of the denominator | 2 |
| unread counted as committed | 2 |
| missed left out of the numerator | 3, 7 |
| 0.02 made 0.2 | 3, 7 |
| guard of 150 removed | 4 |
| share over all turns | 1, 2, 3, 4 |
| also: `<` made `<=`; refused heat not judged; refused heat pooled; 90% made 80% | 3; 7; 6, 7; 2 |

**5. N4.** The pooled table has no `first` column. I had made the same slip with `lastFrames`; 3920337 mends it.

**6. N2, N3.** The comment on `slowdown()` states both limits.

**7. U1.** The counts are now called `ridersInTimeAtLeast` and `metHeldAtLeast`. A line starting "TOO LOW ON PURPOSE" says what is left out, that it was about a quarter over whole heats, and that times can be off by a second.

**8. U2.** My old figures are withdrawn. Cause: I raced without the engine's `worker: true`, so the pacing read the real clock and the same command gave different heats each time. With it, two runs of rules 3, seeds 1 to 6 were identical, and the counts match the verifier's.

| Heats, Rising Wolf, 30 draws a second | Decisions | In time | Counted before (too late) | Counted now (too late) | In time, left out | Error p95 before / now | Largest now |
|---|---|---|---|---|---|---|---|
| rules 3, seed 4 | 14 | 13 | 14 (1) | 10 (0) | 3 | - | 0.02 s |
| rules 2 and 3, seeds 1-12 | 203 | 188 | 192 (7) | 144 (0) | 44 | 0.62 / 0.12 s | 0.63 s |
| rules 2 and 3, seeds 24041-24070 | 596 | 524 | 559 (38) | 398 (0) | 126 | 0.66 / 0.19 s | **1.10 s** |

The comment above `IN_TIME` now gives these totals and says 0.6 s is no safe bound.

Command: `node tree-truth.mjs <checkout> <rules> <first seed> <last seed>`. The script is not committed. Its core:
```js
// get(p) imports p from the checkout; names come from minds-runner.mjs, heat-runner.mjs, geo.js,
// heat-capture.js and tests/browser/tree-log.js
const course = makeCourse(grid, 'rising-wolf')
const engine = await mindEngine({ worker: true }), world = await courseWorld(engine, course)
// for each seed:
const setup = heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy: 'mind' })
const entries = setup.make(), path = {}
const { heat } = await runMindHeat(course, entries, { seed, rules, start: setup.start, engine, world,
  lines: setup.lines, brains: entries.brains, ...setup.options, fps: '30',
  each: (h) => h.riders.forEach((r) => (path[r.id] ??= []).push([h.clock, r.race.d])) })
const { holds } = treeLog(JSON.parse(JSON.stringify(captureHeat(heat))))
// true lead of a hold h: (first [clock, d] in path[h.rider] with d >= h.d)[0] - h.t
```
"Before" is the same with `tree-log.js` of ea7b680.

**9. U3.** `tests/tree-log.test.js`, one test, your made-up heat. It fails with the events left out, with the margin at 0, and with the old `met` rule. **Time: 0.2 s**, no shard entry needed. `frame-marks.test.js` takes 0.1 s, `mind-late.test.js` 2.2 s.

## Full runs, 60 s, switch kept

| Run | turns | finished | on time | late | missed | unread | failed | committed | empty | median / p95 ms | s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 4x, both slowed, 2 samples | 805 | 805 | 802 | 0 | 0 | 0 | 0 | 571 | 234 | 0.3 / 2.4 | 463 |
| 6x, both slowed, 1 pooled | 336 | 336 | 335 | 0 | 0 | 0 | 0 | 249 | 87 | 0.3 / 3.9 | 540 |
| 1x | 431 | 431 | 429 | 0 | 0 | 0 | 0 | 292 | 139 | 0.1 / 0.7 | 228 |

All pass. 1x gate: 61 steps, 38 tips to rivals. Slowdown at 4x: 3.86 to 4.32, none refused.

## Other checks
- `pnpm test`: 2,061 tests, 2,059 pass, 0 fail, 1 skipped, 1 todo, 1,368 s.
- Frozen policies against 97371ae2: 911 heats on 14 courses, 0 differ.
- `dist/` is identical, file by file, to the build at my start.
- `format:check`, `build`, `offline`, `size` pass. All JS is at 99.5% of its budget.

## Limits (V3, for the fixer who joins)
- **Longest path that still passes:** 9 raced samples at joint 4x (6 pooled, 3 refused after their race). With ordinary turn counts it is 5 (2 + 3). At 6x, 1x and page-only 4x it is 4 (1 + 3).
- **One sample here:** about 230 s at 4x; about 265 s at 6x [inferred from 540 s for two raced and one refused before its race].
- **Refusals at 6x:** worker readings of 5.08 (before a race) and 4.94 (after one), against 5.10 needed. Single pairs ran from 4.43 to 7.08. With the switch kept, drawing takes more of the four processors and the reading scatters [inferred]. A fourth refusal in one run fails the check, so watch GitHub's 6x job. I did not touch the 0.85.

## CONTRIBUTING.md sentences now untrue (V5)
1. Line 106, "fewer than 2% late turns (#399)" -> "fewer than 2% of decisions late or missed (#399)".
2. Line 106, address `?relate=1&rivals=7&run=13&perf=1` -> add `&capture=1`.
3. Line 106, "the first `mind.turnAhead` of the race" -> "the first read of each name in each heat".
4. Line 106, "who decided to go round a struck tree, and how long before reaching it" -> add "about", and "The counts of riders in time are lower bounds: they leave out decisions under about 0.6 s before the tree."
5. Line 108, "at least 90% of the turns with something to record must commit all of it, and under 2% of decisions may be late" -> "at least 90% of the finished turns with something to record must commit all of it, a turn whose decision could not be read counting against it, and under 2% of decisions may be late or missed".
6. Line 108, "races at least two 60 s heats, and up to six until it has 150 finished turns" -> add "It measures the slowdown of page and race worker before and after each heat. A heat below 0.85 of the rate asked for is not pooled and is raced again, up to three times in all; if it was raced, it is still held to the 2% limit."
7. Line 110, "times a calibration loop there" -> "times a calibration loop there and on the page, before and after each heat".
8. Missing, line 106: "At 1× the page draws nothing until Go, so that the countdown takes three real seconds on any machine. In it the start gate must take more than 16 steps and tell at least one rival a tip."

Line 196, "The 1× cell took 12 minutes in the first run", is history; I have no newer GitHub time.

## Not verified
- Chromium 1260, GitHub's runners, Node 24, WebKit, Firefox.
- The tree log against true positions in a browser heat, or on another course.
- 4x with only the page slowed, at this head.
- The full-length runs and `pnpm test` at 3920337 itself (made at 802e3c6).

A second verifier should start with the 1x check on 1260, then the 6x refusals.
