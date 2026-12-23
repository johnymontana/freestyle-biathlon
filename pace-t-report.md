# Report: work 2, piece T

## 1. Outcome

- Piece T is built and pushed to `claude/relate-pace-t` at `42adbcc`. Nothing under `src/` and none of the off-limits scripts changed.
- No golden heat or `unpaced` result moved. 911 frozen-policy heats and a 10-seed comparison came out identical before and after **[run]**.
- **`pnpm test` was not fully green: 1 failure in 2,017 tests.** It is a timing-sensitive test in `tests/race-client.test.js`. A neighbouring test in that file also failed in 2 of 8 runs on untouched `53fa118`.
- The control races differently at the game's steps: 0 of 2,000 paired heats are identical. The mean shifts are small, and the clearest is more balance falls at 1/120 s.
- **The design is wrong in one place:** the game's order is not the Node runner's order at the Go signal. This affects a test planned for piece B (section 6).

## 2. What changed

Branch `claude/relate-pace-t`, one commit, `42adbcc`, on top of `53fa118`.

| File | What and why |
| --- | --- |
| `scripts/relate/heat-field.mjs` (new) | The field-making half of `heatSetup`, with no file reads, so a page can import it |
| `scripts/relate/field-loop.mjs` (new) | One drawn frame in `stepRace`'s order, the player's view, and the story's part of a frame |
| `scripts/relate/turn-trace.mjs` (new) | The trace format, its writer, its check and its comparison |
| `scripts/relate/heat-runner.mjs` | Uses `heat-field.mjs` and re-exports what moved; `runHeat` takes `dt`, default 1/60 |
| `tests/turn-trace.test.js` (new) | 14 tests, about 14 s |

No open pull request that I checked (#432, #409, #408) touches these files **[run]**.

## 3. What I ran

All on `42adbcc` unless noted. "Before" is a clean clone of `53fa118`.

| Check | Result |
| --- | --- |
| `golden-heats`, `heat`, `rival-policy`, `turn-trace` tests | 99 pass, 0 fail |
| `compare.mjs --courses logan-pass,rising-wolf --seeds 10 --workers 4 --rules 2 --json`, before and after | Byte-equal, 8,213 bytes. The "after" run includes the unpaced mind |
| `frozen-policies.mjs --compare <before> --jobs 4` | `911 heats compared on 14 courses, 0 differ` |
| Digest of `heatSetup` on 14 courses × 16 settings (224 setups, seed 7, each raced 5 s), before and after | Identical. The after digest was taken on the working tree just before the commit |
| `pnpm format:check` | `All matched files use Prettier code style!` |
| `pnpm test`, alone on the machine | tests 2017, pass 2014, **fail 1**, skipped 1, and one expected TODO; exit 1 |
| `pnpm build`, `pnpm offline` | Both exit 0; `Verified 258 versioned assets and complete offline release.` |
| `pnpm size` | All ok. All JS is at **99.5%** of its budget (578.7 of 581.6 KiB) |

**The failure.** The test is "a story window beyond committed passes and splits saves a worker poll without hiding new rows" (`race-client.test.js:284`). It expected `session.flush()` to give `true` and got `false`.
- `flush` skips once the page has spent 2 ms on messages, measured in real time **[read]**. I take a slow moment to be the cause **[inferred]**.
- That one test alone failed 0 of 25 times both before and after.
- The whole file failed 2 of 8 times before (its "early splits save a poll…" test) and 0 of 8 after.
- I changed nothing in it.

**One-off trials**, Rising Wolf, rules 2, seed 1, eight real minds behind the real client and host:
- With a fixed page clock, a heat at 30 draws traced twice had no difference, handled answers included. That was 2,862 draws, 4,678 messages and a 1.36 MB trace.
- With the real page clock, the two traces differed from message 416.
- Headless Chromium 159 loaded all three modules from the Vite dev server.

## 4. Findings and measurements

### The control at the game's steps [run]

Raced on `42adbcc`: v2 on rules 2, v3 on rules 3, with no mind and no Relate. Tuning seeds 1 to 100, eight riders, normal difficulty, mass start, no pacing, 3,000 heats. Differences are paired by seed against 1/60 s with 95% t intervals. An asterisk marks an interval that excludes 0.

| Course | Rules | Step | Falls a heat | Difference | Overtakes per km | Difference | Mean finish (s) | Difference |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Logan Pass | 2 | 1/60 | 4.26 | | 24.84 | | 83.38 | |
| | | 1/90 | 4.13 | -0.13 [-0.59, 0.33] | 25.30 | +0.46 [-0.84, 1.76] | 83.25 | -0.13 [-0.44, 0.17] |
| | | 1/120 | 4.34 | +0.08 [-0.41, 0.57] | 25.68 | +0.84 [-0.54, 2.23] | 83.51 | +0.12 [-0.18, 0.43] |
| Rising Wolf | 2 | 1/60 | 13.00 | | 37.15 | | 90.86 | |
| | | 1/90 | 12.83 | -0.17 [-0.92, 0.58] | 35.13 | -2.02 [-4.37, 0.33] | 90.42 | -0.44 [-0.91, 0.02] |
| | | 1/120 | 13.35 | +0.35 [-0.44, 1.14] | 36.56 | -0.59 [-3.03, 1.84] | 90.91 | +0.04 [-0.43, 0.52] |
| Lake McDonald | 2 | 1/60 | 4.58 | | 21.18 | | 114.71 | |
| | | 1/90 | 4.61 | +0.03 [-0.72, 0.78] | 21.15 | -0.02 [-1.02, 0.97] | 114.38 | -0.33 [-0.64, -0.03]* |
| | | 1/120 | 5.01 | +0.43 [-0.44, 1.30] | 20.42 | -0.75 [-1.78, 0.28] | 114.57 | -0.14 [-0.45, 0.17] |
| Garden Wall | 2 | 1/60 | 3.63 | | 23.50 | | 100.53 | |
| | | 1/90 | 3.65 | +0.02 [-0.50, 0.54] | 23.70 | +0.21 [-1.17, 1.59] | 100.38 | -0.15 [-0.70, 0.41] |
| | | 1/120 | 4.09 | +0.46 [-0.02, 0.94] | 24.64 | +1.14 [-0.12, 2.41] | 100.93 | +0.40 [-0.07, 0.88] |
| Numa Woods | 2 | 1/60 | 2.76 | | 28.45 | | 87.57 | |
| | | 1/90 | 2.70 | -0.06 [-0.45, 0.33] | 27.52 | -0.94 [-2.64, 0.77] | 87.42 | -0.15 [-0.52, 0.21] |
| | | 1/120 | 2.85 | +0.09 [-0.31, 0.49] | 27.96 | -0.49 [-2.10, 1.12] | 87.89 | +0.32 [-0.06, 0.70] |
| Logan Pass | 3 | 1/60 | 4.20 | | 26.50 | | 100.05 | |
| | | 1/90 | 4.11 | -0.09 [-0.52, 0.34] | 26.96 | +0.46 [-0.86, 1.78] | 99.84 | -0.21 [-0.42, 0.01] |
| | | 1/120 | 4.29 | +0.09 [-0.38, 0.56] | 26.64 | +0.13 [-1.23, 1.49] | 100.05 | 0.00 [-0.23, 0.23] |
| Rising Wolf | 3 | 1/60 | 12.01 | | 38.26 | | 113.83 | |
| | | 1/90 | 12.17 | +0.16 [-0.63, 0.95] | 35.55 | -2.71 [-4.52, -0.91]* | 113.29 | -0.54 [-0.97, -0.11]* |
| | | 1/120 | 12.13 | +0.12 [-0.60, 0.84] | 37.83 | -0.43 [-2.55, 1.70] | 113.34 | -0.49 [-0.86, -0.12]* |
| Lake McDonald | 3 | 1/60 | 4.58 | | 22.02 | | 135.53 | |
| | | 1/90 | 4.58 | 0.00 [-0.73, 0.73] | 21.57 | -0.45 [-1.31, 0.41] | 135.25 | -0.28 [-0.46, -0.10]* |
| | | 1/120 | 4.93 | +0.35 [-0.56, 1.26] | 21.03 | -1.00 [-1.87, -0.13]* | 135.30 | -0.24 [-0.42, -0.05]* |
| Garden Wall | 3 | 1/60 | 3.44 | | 24.40 | | 122.58 | |
| | | 1/90 | 3.26 | -0.18 [-0.71, 0.35] | 24.27 | -0.13 [-1.40, 1.14] | 122.37 | -0.21 [-0.70, 0.29] |
| | | 1/120 | 3.59 | +0.15 [-0.40, 0.70] | 24.56 | +0.16 [-1.13, 1.46] | 122.36 | -0.22 [-0.69, 0.25] |
| Numa Woods | 3 | 1/60 | 2.53 | | 28.41 | | 110.21 | |
| | | 1/90 | 2.70 | +0.17 [-0.19, 0.53] | 28.18 | -0.22 [-1.63, 1.19] | 110.32 | +0.11 [-0.20, 0.43] |
| | | 1/120 | 2.58 | +0.05 [-0.32, 0.42] | 28.86 | +0.45 [-0.96, 1.86] | 110.41 | +0.20 [-0.15, 0.55] |

- **Chance.** 7 of 60 intervals exclude 0; about 3 would by chance if the cells were independent, which they are not.
- **Pooled over the five courses.** I chose this after seeing the table.
  - Balance falls at 1/120 s rise by 0.30 a heat [0.10, 0.49] from 0.68 on rules 2, and by 0.25 [0.05, 0.46] from 0.70 on rules 3.
  - All falls at 1/120 s: +0.28 [0.00, 0.56] on rules 2, +0.15 [-0.14, 0.45] on rules 3.
  - Mean finish at 1/90 s: 0.24 s quicker on rules 2, 0.23 s on rules 3.
- **A likely cause [inferred].** One rider thinks per tick (`thinkerAt` in `src/rivals/policy.js` **[read]**), so eight riders each think every 133 ms at 1/60 s but every 67 ms at 1/120 s.
- No policy code had to be touched to race the other steps.

## 5. Not verified

- The cause of the balance falls, and of the test failure.
- Rules 3 in the before/after `compare.mjs` run. `frozen-policies` covers the control on rules 3, but no rules 3 mind heat was compared.
- `pnpm perf`, the e2e tests and the browser frame tests were not run. No shipped code changed.
- In the browser I loaded the modules only; no heat was raced on a page.
- Beyond tests with a stand-in session, the story and heat graph were traced on one seed and one course.
- The loop with Pursuit or interval starts.

## 6. For the orchestrator

### Where the design is wrong or was read differently

1. **Order at the Go.** The design says Node's "`frame()`, then ticks" equals the game's order. In the draw where the countdown ends, the game calls `frame()` before the ticks and not after. The next draw runs its ticks first, so two batches of ticks pass without a `frame()`.
   - On Rising Wolf (rules 2, seed 1, one tick a draw) my loop and `runMindHeat` gave the same 2,851 turns, events and 53 intents, but the first intent took effect one tick later (1,378 against 1,377).
   - B's "no delay equals `unpaced`, intents alike" test must therefore keep `runMindHeat`'s old order. Do not route `unpaced` through `fieldLoop`.
2. **The page clock must be simulated.** The heat graph's flush reads real page time, so traces do not repeat without B's `{ now, cost }`.
3. **Shipped size.** B's edit to `race-client.js` has under 3 KiB of headroom, less than the design assumed.

### Decisions I took

- With no player, the loop goes on to the last finish, as Node heats do today.
- `storyTurn` is an addition, so that A and B do not each copy `tellStory`. A test compares it with the game's own.
- A Pursuit's preliminary heat inside `startFor` still steps at 1/60 s.

### Interface note for A and B

**`heat-field.mjs`**
- `fieldSetup(course, settings, lines)` → `{ make, options, startType, lines }`. Use `start: { type: startType }` for mass and interval starts; a Pursuit needs `heatSetup`.
- `needsLines(policy)` → boolean.
- `fieldFor(run, seed, riders)`, `entriesFromPersonas(personas)` and `POLICIES` are as before, and still exported by `heat-runner.mjs`.

**`heat-runner.mjs`**
- `runHeat(course, entries, { …, dt = 1/60 })`. A dt of 1/120 or 1/90 matches the loop's `(1/60)/2` and `(1/30)/3` bit for bit.

**`field-loop.mjs`**
- `ticksIn(dt)` → the game's tick count: 2, 3, 4 and 11 for 1/60, 1/30, 0.0334 and 0.12 s.
- `playerView(heat, rider?)` → the heat with a player (default `riders[0]`). Open `openHeatSession` on this view too.
- `fieldLoop(heat, { player, tick, frame, stop, story })` → `step(dt, ticks?)`, which returns the ticks run. It is synchronous: deliver answers between steps. Pass `() => field.frame()` and `() => field.stopTurns()`.
- `storyTurn(engine, view)` → `{ stories, attach(session), tell() }`. Pass `() => story.tell()` as `story`.

**`turn-trace.mjs`**
- `traceWriter(heat, { options, commit, engine })` → an object with:
  - `draw(dt, ticks)`, called **before** each step
  - `sent(message)` → its entry, whose costs and worker times you may set until `finish`
  - `handled(id, { error, took, reached, began, ended, receive })`, called before the page reacts
  - `finish(field.stats)` → the checked trace
- `checkTrace(trace)` returns the trace or throws what is wrong.
- `firstDifference(expected, actual, { answers })` → `null` or `{ part, index, draw, field, expected, actual, text }`. The earliest draw wins and counts come last. By default it ignores when answers were handled. **Pass `answers: true` for proof 1**, or a moved answer that changes nothing else goes unnoticed.
- Also `TRACE_FORMAT`, `messageDigest(message)`, `messageName(message)` and `plain(value)`.

**The trace format**
1. `format`: 1.
2. `heat`: `{ course, seed, rules, options, commit, engine }`; commit and engine are not compared.
3. `draws`: `[{ dt, ticks, tick, clock }]`, the last two being the heat's after the draw.
4. `messages`, in the order sent: `op`, `name`, `digest`, `graph` (numbered by first use), `draw` (-1 is before the first).
5. Each also has `send` and `receive` (page ms), `reached`, `began` and `ended` (or null), and `took`.
6. Each also has `gap` and `place` (both null if never answered) and `error` (or null).
7. `intents`, `events`, `splits`: the heat's own lists.
8. `finishes`: `[{ rider, time }]`.
9. `counts`: turns, finished, onTime, late, missed, retries, errors, skipped, queueSkips, records.
10. Digests leave out message, graph and transaction ids; non-finite numbers are stored as text.

A dead engine (`failed: true`) has no place in the format. A's refusal of slow draws is not in `checkTrace`.

### For the maintainer

The golden heats and quality bands rest on 1/60 s, which the game never uses. At 1/120 s the control has about 40% more balance falls on these five courses. Nothing was changed in response.
