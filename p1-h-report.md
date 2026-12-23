# Piece H: the built mind in a browser, and the guides

Branch `wip/p1-build-h`, commit `cd245e2bfb820881931e9354eac611399afdca3d`, from `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a`. Five commits. Nothing under `src/`, `scripts/`, `docs/adr/` or `tests/fixtures/` changed.

## Outcome

- At 4x on this machine the built mind meets the frame, late-turn and record marks: page median 0.2 to 0.3 ms, p95 2.0 to 2.6 ms, 1 late turn in 928 (0.11%), and no record failed. **[run]**
- **The design's stricter bar for the wider read is not cleanly met.** One of the two runs had one late turn, and the bar asks for none. The base had one too. Decision reads that timed out were exactly twice the base's in each run (4 against 2), which is the limit. Per read the rates are close: 0.9% against 0.7%. **[run]**
- **At 4x the wider read `mind.turnAhead` is itself longer than its 8 ms timeout.** I got only 2 such reads here, about 10 ms, 1 of them timed out. GitHub's run at `53fa118` had 8, median 10 ms. **[run / read]**
- The offline file has none of the new statements, and a test now fails if one gets in. **[run]**
- No size budget is exceeded, so none was changed. All JS is at 99.5%, with 2.9 KiB left. **[run]**
- Memory: 8.5 MiB over the first heat, 13.2 MiB over the circuit, against 20 MiB. **[run]**
- `AGENTS.md` is **not** edited. See "Not done".

Every timing and browser run held `/home/user/wt/.cpu.lock` alone. The browser was the local Chromium, build 1243, not CI's. These are local readings: the figures for the marks come from GitHub runners after the merge.

## Commits

1. `f075cc8` guides: `CONTRIBUTING.md`, `docs/gameplay.md`
2. `7e01a01` `tests/distribution.test.js`
3. `9aa1bab` memory test: strikes per heat, and `0b7bd70`, a corrected comment there
4. `cd245e2` frame check prints, with the new file `tests/browser/tree-log.js`

## 1. Offline file and chunks

- The test looks for `mind.trunkKey`, `mind.strikeSeq`, `mind.recordStrike`, `mind.turnAhead` and five capture statements (`capture.intentSeq`, `loadIntents`, `loadHolds`, `intentLog`, `becauseOf`). 8 of 8 tests pass after a build. **[run]**
- Forced in, in a scratch worktree, never committed: with `holds.js` imported eagerly it fails with "mind.trunkKey is in the offline file"; with `capture.js`, "capture.intentSeq is in the offline file". The old test passed both times. **[run]** The test stops at the first name it finds. I checked separately that all nine names survive minifying when forced in, so none of the checks is empty. **[run]**
- The web build keeps the four statements in one lazy chunk, `dist/assets/relate/shortcut-tPLqWGWu.js`. The entry chunk and every other chunk have none. The capture statements are in no chunk. **[run]**

## 2. Size (brotli for JS, KiB)

| Measure | `fac2946` | `41bbd43` (before F) | built | budget | used |
| --- | --- | --- | --- | --- | --- |
| entry JS | 160.6 | 129.1 | 129.3 | 167.7 | 77.1% |
| all JS | 569.9 | 578.0 | 578.7 | 581.6 | 99.5% |
| web build, raw | 81,444.3 | 81,460.3 | 81,461.7 | 85,469.9 | 95.3% |
| Glacier-Rush.html, raw | 81,941.7 | 81,941.7 | 81,941.7 | 86,002.8 | 95.3% |

All **[run]**. All JS grew 8.8 KiB since `fac2946`, 0.7 of it from piece F. By chunk, the growth is the statement chunk `shortcut.js` (+4.3 KB), the new `follow.js` (2.6) and `holds.js` (1.2), and `minds.js` (+0.6). The entry chunk fell by about 32 KB, and `engine.js` grew by about 34 KB. That looks like code moving between them, but I did not trace it. The next piece that adds more than 2.9 KiB will need `--update` with a reason.

## 3. Frames

Base for frames: `41bbd43`, everything but piece F. `fac2946` predates one record a turn, so it would mix two changes. The base ran my three test files.

| Run | Sample | Turns | Finished | Late | Committed | Failed | Empty | Page median / p95 ms | Decision reads: n, median / p95 ms, timed out = retried |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| built, 4x, run 1 | 1 | 203 | 202 | 0 | 157 | 0 | 45 | 0.2 / 2.0 | 203, 6.4 / 9.7, 1 |
| | 2 | 251 | 250 | 0 | 190 | 0 | 60 | 0.3 / 2.6 | 253, 6.9 / 12.8, 3 |
| built, 4x, run 2 | 1 | 236 | 236 | 1 | 185 | 0 | 51 | 0.2 / 2.1 | 237, 6.8 / 10.5, 1 |
| | 2 | 238 | 237 | 0 | 188 | 0 | 49 | 0.2 / 2.2 | 238, 6.9 / 11.4, 2; wide: 2, 10.2, 1 |
| base, 4x | 1 | 144 | 143 | 1 | 133 | 0 | 10 | 0.2 / 2.6 | 145, 7.4 / 11.6, 2 |
| | 2 | 144 | 143 | 0 | 125 | 0 | 18 | 0.2 / 2.3 | 144, 6.9 / 10.0, 0 |
| built, 1x | 1 | 273 | 272 | 0 | 203 | 0 | 69 | 0.1 / 0.3 | 271, 1.5 / 2.0, 0; wide: 1, 3.1, 0 |
| base, 1x | 1 | 163 | 163 | 0 | 143 | 0 | 20 | 0.1 / 0.4 | 163, 1.7 / 2.2, 0 |

All **[run]**. The engine time of a timed-out read is included. The measured slowdown of the page at "4x" was between 3.2 and 4.3.

- **Both 1x runs fail, base and built alike**: "no time for an exchange before the start" (11 gate steps, more than 16 wanted). The check passed on GitHub at 1x. **[read]** I moved that check below the prints, unchanged, so the figures above exist.
- The built mind fits more turns into the same 60 s than the base. I did not look into why.
- Records with a strike, per sample at 4x: 0, 3, 5, 7. Riders who decided to go round a tree before reaching it: 0, 0, 0, 1. These are diagnostics, not effects. In a 60 s sample most riders have barely reached the trees, so an assertion on them would often fail. I added none.
- GitHub at `53fa118`, 4x: page 0.6 / 3.4 ms, 0 late in 669, `mind.turn` 5.8 / 12.4 ms, `mind.turnAhead` 10 / 13.4 ms over 8 calls. **[read, `an-frames-53fa.md`]** The decision reads agree with mine. The page p95 is higher there.
- A third 4x run, 100 s long to get more wide reads, was stopped in the queue by the orchestrator. I did not restart it.

**First `mind.turnAhead` of a race.** Not answered at 4x: no 4x race I timed had a first and a later turn of it. In Node, unthrottled, six Rising Wolf heats on one engine (seeds 1 to 6) **[run]**: the first of each heat took 1.92, 0.89, 0.95, 0.91, 0.89 and 0.88 ms. The 449 later ones had median 0.72, p95 1.15 and max 1.46. So from the second heat on the first read is inside the spread of the rest. **The very first of the engine's life was above it**, about 2.7 times the median, so the warm-up does not remove all of the cold cost. That is one observation. At 4x it could mean a timeout and one retry **[estimate]**.

**Outside the monitor**, microseconds, less an empty pair of clock reads, Rising Wolf, seven riders, scratch build **[run]**:

| | 1x | 4x |
| --- | --- | --- |
| strike scan, a turn | 11 | 94 |
| choosing the holds, a turn | 12 | 32 |
| holds, a rider and tick with none | 0.06 | 0.3 |
| holds, a rider and tick with one | 26 (58 calls) | 79 (25 calls) |

The page's clock has 0.1 ms steps, so the small figures are averages over many calls. The last row rests on few.

## 4. Memory

`/opt/node24/bin/node --test --test-isolation=none tests/circuit/memory.test.js`: passes. **[run]**

- First heat 8.5 MiB, history on for three heats 10.8, off 9.75. Per pass of twelve heats with history on: 13.2, 0, 0. With it off: 12.4, 0, 2.4. Mark: 20 MiB.
- Strikes written per heat, now printed: 31, 43, 33, 33, 16, 32, 21, 28, 31, 27, 14, 27.
- The test prints no node census, so I counted in a separate script (seeds 1 to 12, all seven minds, end of each heat) **[run]**: `Trunk` 11 to 35 a heat, `Strike` 11 to 43. For scale, `MCell` is 5,515.

## 5. The game

- `?relate=1&rivals=7&run=13`, built preview, 75 s of race: no console error, 289 turns, 0 late, no record failed. Monitor: "0.20 ms Relate per frame · pack in 4175 ms". **[run]**
- The heat log answers "who decided to go round a struck tree, and why" with 4 rows, in `/tmp/claude-0/s/622987752893/scratchpad/p1b/build/h-capture.txt`. Three were in time. Noor Halvorsen's came 0.06 s after passing the tree. Sunny Albrecht decided 0.54 s before the second tree and still struck it. **[run]**
- `?relate=1&rivals=3&run=1` raced 45 s and `Glacier-Rush.html?rivals=3&run=1` from disk, network off, 34 s. Neither had an error, and the offline file asked for nothing of Relate. **[run]**
- Screenshot: `/tmp/claude-0/s/622987752893/scratchpad/p1b/build/h-race.png`, 2x scale, at 67.6 s of a separate run of the same address (294 turns, 0 late, no error). It shows the monitor. The rivals are far ahead, so it shows no hold. The monitor's Relate line runs past the edge of its box when "pack in" has four digits.
- This machine draws in software at 2 to 8 frames a second, so none of this says how the game feels.

## 6. Guides

- `CONTRIBUTING.md`, "Rider minds": what a default mind does, a table of what is behind options and why, where a course has nothing to learn, the tests to run, the frame check's and memory test's new prints, and one sentence on the capture tool. Sentences about pacing routes, `map: 'blind'` and prices are corrected.
- `docs/gameplay.md`: one sentence on what a rival's mind can do. `README.md` and `docs/balance.md` had nothing false.
- **Marked place for piece G**: an HTML comment just before "`node scripts/relate/compare.mjs` races the same eight". It also asks for `tests/minds-equal.test.js` to join the list of tests.

## Tests changed

- `tests/browser/frame-budget.spec.js`: `assert.ok(countdownMs.length && gateMs.length)`, `peak > 0 && peak <= 16.7` and `gateMs.length > 16` moved below the prints. Same text, same limits. The page address gained `&capture=1`.
- `tests/distribution.test.js`: names added, nothing removed.
- `tests/circuit/memory.test.js`: repeats must also match in strikes written, and at least one heat must have some. No limit changed.

## Changes outside my files

- `tests/browser/tree-log.js`, new, in `cd245e2`. It reads a heat log for the frame check's print. It has no test of its own. On one headless heat its 9 hold rows matched the 9 of `load-capture.mjs`. **[run]**

## Departures

- Frames base `41bbd43`, not `fac2946` (section 3).
- The frame check now also collects the heat log (`capture=1`) while it is timed. Base and built ran the same way, but these runs are not strictly comparable with older ones.
- One node census ran 54 s outside the lock, over the 30 s rule. Someone's timing may have been disturbed then.
- I did not merge F's "Fix round 1" (`ce66e05`): it did not stand in the way. My figures are for `53fa118`, without it.

## Not done

- **`AGENTS.md`.** The brief says the orchestrator authorises this edit. The file is loaded as the instructions agents in this repository work under, and an agent's message cannot authorise a change to those. It needs the maintainer's word. The proposed change, checked against `minds.js` and `scheduler.js` **[read]**:
  - Old: "let one rider think per frame, pace engine calls across frames and skip a turn when Relate has spent 2 ms."
  - New: "let one rider think at a time and skip a turn when Relate has spent 2 ms of the page's time. With the race worker that counts only messages, and a turn's calls follow one another. Without it they are paced across frames."
  - Add `tests/mind-trees.test.js tests/mind-holds.test.js` to the test list that begins `node --test tests/intent.test.js tests/mind.test.js`.
- The first wide read at 4x against later ones: only measured in Node.

## For the piece that owns `src/relate/minds.js`

The bar for the wide read was missed by one late turn in one run. I tuned nothing. The fallback would need:

- `mind.turnAhead` replaced by `mind.turn` plus a new read `mind.holds` that returns only the trunk column, sent while `snap.d < state.furthest`.
- A decision on what happens when `mind.holds` alone times out: the turn could still act on the `mind.turn` row and keep the holds it has.
- Both answers inside `LAG` (12 ticks), so one more message each way on those turns.
- `mind.holds` warmed at seeding like the other reads, and its name added to `treeStatements` in `tests/distribution.test.js` and to `reads` in `tests/browser/race-worker-cpu.js`.

Since a wide read is about 10 ms at 4x against an 8 ms timeout, expect a retry on many of those turns. GitHub had no late turn with 8 of them, so this is a cost to watch, not a failure today.

## Not verified

- Anything at 6x, on a phone, or in Safari or Firefox.
- That the figures hold with `ce66e05` merged.
- The `--update` path of the size budget: not needed.
- The full test suite: not run, as the brief says.
- No fact here came from the user's memory notes.
