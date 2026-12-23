# Second reading of the work 5 survey (inspect)

## Verdict

**The design stands with corrections.** I rebuilt the mirror from the survey's text. On a simulated clock it left the heat identical in 4 of 4 heats. It also ran in real Chromium, which the survey had not tried.

Fix these before a builder starts:

1. **Pausing to inspect changes a heat, not "only at the edges".** At 4×, copying the minds in a pause changed the heat even though every read had finished long before the resume. Inspector reads must go to the mirror too, and test B must cover this.
2. **The proof holds only on a simulated clock.** If the mirror slows the race worker by 30%, or adds 4 ms to some draws, the heat differs. Neither proposed test would see that.
3. **`src/main.js` needs no edit.** The survey asks for "small hooks" there and does not name them. My build has none.
4. **The pieces share files**, with each other and with works 3 and 4. No piece owns `tests/distribution.test.js`, ADR 0058 or `CONTRIBUTING.md`.
5. **The size budget is not planned.** The mirror costs 0.9 KiB, which leaves 2.0 KiB for C and E, before works 1b to 4 take their share.
6. **C's test rule is wrong as written.** Removing the `BY` link does not remove the reason.

**Setup.** `main` is c73508c and #432 is 53fa118. I used tuning seeds 1, 2 and 4 only: about 52 simulated heats (some partial) and 6 partial browser heats. No held-out seed, no pursuit start. No tracked file changed and nothing was pushed.

**My simulator** uses the game's own client, host, minds, heat session, storyteller, `raceDebug` and overlay (stub page). It has 8 minds, 30 draws a second and 3 ticks a draw. Statement costs are Node medians × 1.6 at "1×" and × 6.4 at "4×". That makes its 1× faster than the survey's.

## Claims and grades

### State today

| # | Claim | Grade | How tested |
| --- | --- | --- | --- |
| 1 | Overlay reads share the race worker and can change the heat | **Stands** | [run] Table below |
| 2 | Opening it changed 13 of 13 heats (#432) and 6 of 6 (`main`), at 1× as well | **Direction stands, counts do not reproduce** | [run] The message stream always differed. At my 1×, intents and events stayed the same in every heat (#432 open 2 of 2, `main` open 1 of 1). At 4×, intents differed 3 of 3 and events 2 of 3 on #432; both differed 1 of 1 on `main` |
| 3 | `field.watch()` alone changes the heat at 4× | **Stands, not every time** | [run] Intents 3 of 3, events 2 of 3 |
| 4 | 22% to 27% fewer turns at 4× | **Not reproduced in simulation, but seen in a browser at 1×** | [run] Simulated: 1% to 4% fewer. Chromium at five turns a second: 792 closed, 597 with the shared overlay (−25%), one run each. The survey's 337 against 335 fits a lower think rate [inferred] |
| 5 | 94% of reads unavailable at 4×, 10% at 1× | **Direction stands** | [run] Mine: 77% to 79%, and 3% to 4% |
| 6 | #432's wait between turns does not fix it | **Stands** | [read] `debug.js` `frame()`; [run] |
| 7 | The inspector is a risk only if a read is still running on resume | **Wrong** | [run] See "The pause" |
| 8 | The engine cannot export a live store | **Stands** | [read] relate-wasm 1.7.0 `relate.d.ts` |
| 9 | At factor 1, `graph.world` and `graph.mind` miss 3 ms | **Stands** | [run] World 4.0 to 5.6 ms, mind 3.6 to 4.8 ms (once 8.0). A moving world window takes 1.1 to 2.0 ms |
| 10 | At factor 1, `inspect.snow` takes 6.2 to 7.9 ms | **Wrong here** | [run] 1.7 to 2.0 ms in three runs; the whole file passes at factor 1 on both commits. So two reads miss the goal, not three |
| 11 | `graph.world` once failed the ×6 budget on `main` | Could not check | I did not load the machine to provoke it |
| 12 | No decision view; causes joined in JavaScript; `graph.mind` draws no `Revision`, `Seen` or `Cause` | **Stands** | [read] `inspect.js`, `statements/graph-view.js` |
| 13 | An intent that only carries holds never reaches `INTENDS` | **Stands** | [read] `minds.js:755` |
| 14 | `watch()` pushes older `Seen` rows out of the race graph | **Stands, now shown** | [run] After one heat each mind held 3 to 15 `Seen` rows closed, and exactly 32 with `watch()` |
| 15 | The explorer stops at 6 s, on rules 2, before any tree hold | **Stands** | [read] 360 ticks; [run] first hold at 45.8 s for me, 54.8 s in the survey |
| 16 | On a phone one panel and the next heading fit | **Stands** | [run] 360 × 780 capture. It also covers the score, but I had the performance monitor on |
| 17 | Screenshots missing from #407's text | **Stands** | [read] in the part I read |

| #432, 30 draws | Closed: messages / turns | `watch()` | Shared overlay | Mirror overlay |
| --- | --- | --- | --- | --- |
| Rising Wolf, rules 2, seed 1, 4× | 3918 / 2380 | events differ, 2324 | events differ, 2291 | **identical** |
| Rising Wolf, rules 2, seed 2, 4× | 4133 / 2532 | events differ, 2504 | events differ, 2445 | **identical** |
| Garden Wall, rules 3, seed 1, 4× | 4832 / 2965 | intents differ, 2910 | intents differ, 2862 | **identical** |
| Rising Wolf, rules 3, seed 4, 1× | 4715 / 2448 | messages only | messages only | **identical** |

"Identical" means the same race-worker messages at the same times, and the same intents, events, splits and finish times.

### Mirror, costs, reason

| # | Claim | Grade | How tested |
| --- | --- | --- | --- |
| 18 | The mirror leaves the heat identical | **Stands on a simulated clock** | [run] 4 of 4 |
| 19 | The mirror graph equals the race graph | **Stands** | [run] Garden Wall, full heat: 11 of 11 graphs equal node for node and link for link, apart from `NEAR` and live `Self` fields |
| 20 | `gossip.js` spreads the engine, so hidden methods lose the paddock | **Stands, not silent** | [read] `publicGraph = { ...engine }`; [run] no paddock, and the console says `Start gate closed TypeError: engine.create is not a function` |
| 21 | About 60 MiB more memory | **Stands** | [run] A separate instance held 67 MiB after a full Rising Wolf heat (course graph built in the page). In Chromium, 51 MiB after 25 race seconds with the pack |
| 22 | Mirror 55% to 90% busy at 4× with all traffic | **Too high in my model** | [run] 18% to 20% with writes and overlay reads, 22% with one rider's traffic, 36% with all eight |
| 23 | The mirror may fall behind at 4× (unmeasured) | **It did not** | [run] Delay behind the commit: median 10 ms, 95th percentile 26 to 30, worst 64 to 83 |
| 24 | 2.9 KiB of JavaScript left | **Stands** | [run] `pnpm size`: 578.7 of 581.6 KiB |
| 25 | "A mirror cannot join a heat late" | **Wrong as a rule** | [inferred] It can, if the page keeps the committed writes and replays them on opening |
| 26 | The headline query takes 0.28 and 0.48 ms | **Stands** | [run] 0.18 and 0.27 ms. All 10 tree holds of one heat resolved to one path each |
| 27 | Belief history takes about 1.0 ms | Partly checked | [run] 0.15 to 0.24 ms, but on a chain of two revisions |
| 28 | Neither draft edits the overlay files; #408 changes one line of `statements/inspect.js` | **Stands** | [read] |
| 29 | #409 builds its reason path in JavaScript | **Stands** | [read] `decisionPath` in `reasons.js:90` |
| 30 | Six related test files pass 58 of 58 on #432 | **Stands** | [run] |

### The pause

Rising Wolf, rules 2, seed 1, paused at 20 s for 2 s. [run]

| Case | Intents and events |
| --- | --- |
| Pause only, 4× | same |
| Pause and copy 8 minds, reply cost near zero, 4× | same |
| Pause and copy 8 minds, reply cost 4.4 µs per KB × 4, 4× | **differ** |
| The same at 1× | same |
| The same at 4×, copies read from the mirror | same |

**Cause:** `riderMinds.frame()` does not run while paused. The first draw after the resume charges the page time of all those replies to one frame, passes the 2 ms budget and skips a turn. The reply cost is a Node measurement scaled up, not a browser one.

### Real Chromium [run]

Production build, 3-D drawing suppressed, Balanced profile, about 25 race seconds, one run per arm, run in pairs side by side.

| | Closed | Shared overlay | Mirror overlay |
| --- | --- | --- | --- |
| Turns | 792 | 597 | 745 |
| Records | 218 | 596, all with traffic | 221, none with traffic |
| `graph.*` reads to the race worker | 0 | 101 | **0** |
| Frames | 1354 | 1228 | 1279 |
| Late or missed | 0 | 0 | 0 |

The mirror drew about 6% fewer frames than closed. One run each cannot separate that from noise, but it is what correction 2 warns about.

### On a device four times slower

- **3 ms goal:** it fails by far. Node medians × 4 give about 20 ms for the world, 16 to 18 for the mind and 8 for the snow. [inferred]
- **Mirror answers in simulation at 4×:** median 22 to 25 ms, 95th percentile about 60, worst 80. [run]
- **Mirror answers in Chromium:** medians 17 to 29 ms at 1×. With only the page slowed 4×, medians 45 to 85 ms and 95th percentile up to 202. [run]
- **Memory:** it does not depend on speed.

### Can a heat differ without the proposed test noticing?

Yes. Rising Wolf, rules 2, seed 1, 4×, mirror on. [run]

- **Race worker 30% slower while the mirror is busy:** events differ (13 falls against 16).
- **4 ms added to draws in which a message was sent to the mirror:** events differ (12 falls against 16).

**How likely is it?** Two Relate instances on Node threads, pinned to 4, 2 and 1 cores, slowed each other's statements by 0% to about 10% at realistic load. Waiting to be scheduled was not measured, and a phone may behave differently.

So claim this: "looking sends the race worker nothing and leaves the simulated heat identical". Do not claim "a real device races the same heat".

## The design, piece by piece

**The maintainer's test.** With work 5 off, no rider acts differently and no player sees anything. Only a developer with a debug flag does. The survey says so plainly, and it is right.

**Decisions 1 to 20.** I found no contradiction. Two rules of `common.md` are touched, under A and C.

### A. Mirror worker: build it, with changes

- **Remove `src/main.js` from its files.** Wrap the engine in `raceEngine()` in `race-client.js`, by a lazy import when a debug flag is set. `debug.js` then takes `engine.mirror`. `main.js:1436` already passes the engine. [run]
- **Files to add:** `race-client.js`, `tests/distribution.test.js` (it fails on the new `mirror.js` chunk [run]), ADR 0058 (it says open panels spend part of the race's allowance) and `CONTRIBUTING.md`.
- **Send inspector reads to the mirror too.**
- **Copy the engine by property descriptors.** A plain spread freezes the `failed` getter, which `heat-session.js` reads. Add a test in which the *race* worker dies while the mirror is on.
- **"The panel says so" needs `graph-overlay.js`**, which belongs to E. Let A expose a status and E show it.
- **Size:** +0.9 KiB without the tap and the status. [run]
- **Simpler variant to weigh:** keep the committed writes in a list and start the mirror only when someone looks. That saves the memory until then. The list's size is not measured.
- **Plain data instead?** Copying rows to the page would do for fixed panels, but not for open questions over a whole graph.

### B. Proof: build it, with changes

- **Add:** pause, inspect and resume at 4× with a page cost for replies; a failing race worker; a non-zero delay in the mirror.
- **Compare message times as well as contents.**
- **Work 2's design has no debug tools in its loop** (`field-loop.mjs`) [read]. B must add that hook or bring its own loop. My stand-in was about 200 lines.
- **Report, do not gate:** turns and frames in a browser, closed against mirror, several runs each.

### C. The reason: build it, but say what it is

- **It is a second walk, on a copy, after the decision.** The deciding query `mind.turnAhead` returns `how, rider, t, seq, heat, trunk`, not the nodes it walked. The rule wants the path from the query that walked. Either label the tab "the graph confirms this reason", or let work 7's piece D return the path and show that. Decide before both are built.
- **Fix the test.** Removing `LEARNED`, `AT` or `ON` must remove the reason. Removing `BY` must remove only the name. Without `BY` my run still returned the row, with no rider. [run for `ON` and `BY`]
- **Expect few witnessed causes for beliefs.** In my heat no revision in any of the eight minds came from an event. The one mind I broke down had 54 "saw" and 3 "told". [run]
- **Plain data:** the hold already carries who, how and when, so a `Map` gives the same sentence. The survey says this too.
- **Shared files:** work 3's piece P2 edits `inspect.js` and `statements/inspect.js`. Work 3's P6 and work 4's P2 edit `race-host.js`. The survey names none of these, so C goes after works 3 and 4.

### D. Explorer: fine

It touches development files only and has no bundle cost. A default stop of 60 s suits Rising Wolf seed 1; other courses need their own.

### E. Panels: split it

- **E1, can start early:** phone layout, empty career, fewer `Self` fields, mirror status.
- **E2, after C:** causes and the lit path, because the path comes from C's statement.
- **Work 4** needs a change to `unchangedGraph` in `graph-reads.js`. Give that line to one of them.

### Order I would use

1. #432 merges, then D and E1.
2. A, between the pull requests that touch `minds.js`. Its edit there is the tap.
3. B's Node test, in A's pull request. A mirror without its proof should not merge.
4. C and E2, after works 3 and 4, and agreed with work 7.

The survey's order does not fully keep two builders out of one file: A and E meet in the overlay, C and E in the lit path, and C and works 3 and 4 in the files above.

## What the survey left out

- The Pause and Replay paths, listed as "not raced". They hold a real fault.
- Any size estimate per piece.
- Chunk list, ADR 0058 and `CONTRIBUTING.md`.
- A failing race worker with the mirror on.
- That the overlay opens by itself with `graphs=debug`; F3 hides it [run]. So everyone who uses the flag gets the changed heat.
- `inspect.js` still shows `trust`, which work 3 plans to remove.

## Questions for the maintainer

**The survey's question 1 (what counts as proof) is not one for the maintainer.** The issue asks for an identical heat, and only the simulated clock can show that. Tell them the limit: a real device is not proven.

**The survey's question 3 (memory) needs no decision now.** It is measured at 51 to 67 MiB, only with a debug flag, with a clear message on failure. Ask again if work 7 wants live graphs for players.

I would ask these:

1. **Work 5 changes nothing a player or a table can see. Is it accepted as a developer tool?**
   - (a) Yes. Its marks are: looking leaves the simulated heat identical, no debug message reaches the race worker, every panel answers. *Recommended.*
   - (b) Build only the mirror and its proof now, and put the reason view into work 7, where players see it. Less work and no duplicate reason code, but no "why" tab until then.
2. **What replaces the 3 ms read goal?** World and mind miss it unscaled today (4 to 6 ms on this machine).
   - (a) Keep the calibrated test as a regression check, and require an answer within 250 ms at 4×. Measured so far: 80 ms worst in simulation. *Recommended.* The survey's "one second" is loose, and it does not say whether it means the answer or the refresh.
   - (b) Keep 3 ms unscaled. The two reads must then return less.
3. **May the JavaScript budget rise for works 5 and 7 together?** 2.9 KiB is left and the mirror takes 0.9. Work 7's survey asks the same.
   - (a) Yes, with the measured figure in each pull request. *Recommended.*
   - (b) No. Then the reason view or the panels wait until something is removed.

## Not checked

- Phones, Safari, Firefox, and a browser with both workers slowed.
- Chromium was build 1243, not the pinned one. One run per arm.
- A real pause and resume in a browser.
- The mirror dying mid-heat, and an aborted pair or timed-out write as separate tests.
- Mirror memory over several heats.
- 60 draws a second.
- Replay from a tape with the mirror on.
- The full test suite.
- The survey's desktop capture and its loaded-machine failure of `graph.world`.
- My simulated costs are scaled from Node, so trust same-or-different more than the sizes.
- The simulator, prototype and captures are in this machine's scratch directory and will be lost with it.
