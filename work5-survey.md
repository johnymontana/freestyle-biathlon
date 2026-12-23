# Work 5, Inspect: survey and design

## Outcome

- **The gap is real, and larger than #430 says.** In a simulated race worker, opening the overlay changed 13 of 13 heats on #432's code and 6 of 6 on `main`. On #432, the `field.watch()` call that attaching the debug tools makes is enough on its own to change 7 of 7 heats at 4×, with no read sent. [run]
- **Waiting between turns does not fix it.** #432 already waits. The read still goes to the race worker and delays the next turn.
- **Proposal: a second "mirror" worker.** It receives each write after the race worker has committed it, and answers every inspection read. In my prototype the race worker's message stream was identical, message for message, in **13 of 13 heats**. Intents, events and finish times matched too. [run]
- **Work 5 cannot change a race result, and must not.** It shows only behind debug flags. No player and no comparison table will notice it.
- **The overlay does not show why a rider went round a tree.** #432 never writes that decision to the graph. A query that returns the walked path took 0.28 and 0.48 ms in two samples. [run]

Nothing was pushed and no tracked file changed. `main` is `c73508c`; #432 is `53fa118`.

## State today

| Item | True? | How shown |
| --- | --- | --- |
| Reads share the race worker and can change the heat | **True on `main` and #432** | Table below [run] |
| Opening the inspector can time out a turn | **Only at the edges** | It reads while the race is paused or finished. A read still running on resume could delay a turn. [inferred] |
| "Read from a snapshot" | **The engine has no snapshot call** | Relate 1.7.0 has `openBundle` and `cloneBundle`, which take bundle bytes, and nothing that exports a live store. [read] |
| 3 ms goal met only with the ×6 factor | **True for three reads, not all** | With factor 1, on both branches: full `graph.world` 6.7 to 6.8 ms, `graph.mind` 4.3 to 6.0, `inspect.snow` 6.2 to 7.9. The rest passed. [run] |
| Screenshots in the pull request | **Missing from #407's text** | I took a desktop and a 360 px capture of #432. |

**Not in the issue:**

1. `graph.world` failed even the ×6 budget once on `main` (22.9 ms against 18), with four test files running in parallel. It passed when run serially. [run]
2. On a slow device the overlay is nearly blank. In simulation at 4×, 2,706 of 2,884 reads (94%) hit the 8 ms limit. At 1× it was 10%. [run]
3. The inspector has no "current decision" view. Its tabs are Snow, Tips, Rivals, Plan, Episodes and Graph. It joins revisions to beliefs in JavaScript and never shows the witnessed event behind a crash. [read]
4. `graph.mind` draws no `Revision`, `Seen` or `Cause` nodes, so causes are invisible. [read]
5. #432 leaves an intent that only carries holds out of `INTENDS` (`minds.js:755`). So the graph never holds "go round this tree". [read]
6. With `watch()` on, extra `:Seen` rows push older ones past the cap of 32. In the mirror this dropped rows marked as used. #432's own `watch()` probably does the same to the race graph. [run on the mirror, inferred for the race graph]
7. The explorer stops its heat at 6 s and races only rules 2. In my Rising Wolf run (seed 1) the first tree hold came at 54.8 s, so it would have no learned tree to show. [read, run]
8. At 360 × 780 one panel and the next heading fit, and the overlay covers the HUD. On desktop it covers part of the range panel. [run]

### Does the overlay change the heat?

**Method:**
- The game's real client, host, `minds.js` and heat session ran on a simulated clock.
- 8 minds, normal difficulty, tuning seeds, whole heats.
- The overlay's scheduling is my copy of `graph-overlay.js` without a page.
- Service times are Node medians scaled so `mind.turn` takes 2.1 ms at 1× and 8.3 ms at 4×. That "1×" is about twice as slow as this machine's browser.

Heats on #432:
- Rising Wolf, rules 2, seeds 1 to 3, and rules 3, seeds 4 and 5, each at 1× and 4×, 30 draws.
- Garden Wall, rules 3, seeds 1 and 2, at 4×, 30 draws.
- Rising Wolf, rules 2, seed 1, at 1×, 60 draws.

| Arm, on #432 | Same message stream | Same events, 1× | Same events, 4× | Turns, 4× | Reads unavailable |
| --- | --- | --- | --- | --- | --- |
| Closed | reference | reference | reference | 12,411 | none sent |
| `watch()` only | 0/13 | 4/6 | 0/7 | 9,711 (−22%) | none sent |
| Overlay, shared worker | 0/13 | 0/6 | 0/7 | 9,025 (−27%) | 10% at 1×, 94% at 4× |
| **Overlay, mirror** | **13/13** | **6/6** | **7/7** | **12,411** | **0** |

On `main` (Rising Wolf, rules 2, seeds 1 to 3, 30 draws, 1× and 4×), closed twice was identical 6/6 and open differed 6/6. My model gives `main` far too many missed turns at 4×, so use only the same-or-different result there.

**Real Chromium, production build, 1×, 3-D drawing suppressed, 25 race seconds, one run per arm unless noted [run]:**

| | #432 closed (two runs) | #432 open | `main` closed | `main` open |
| --- | --- | --- | --- | --- |
| Turns | 337, 337 | 335 | 178 | 174 |
| Late or missed | 0 | 0 | 0 | 0 |
| Turns' `record` messages | 183, 181 | **335** | n/a | n/a |

On this machine no turn timed out. The extra records are the visible sign of `watch()`.

## What a player or a table would notice

| Feature | What changes | What the graph adds over plain data |
| --- | --- | --- |
| Mirror | Nothing in a race, which is its purpose. At 4× the overlay goes from about 6% of reads answered to all of them. | Nothing. It is isolation. |
| Why view | A developer sees "went round this trunk; saw Noor hit it at 54.3 s", with the path lit in the graph and the spot marked on the snow. | One query returns the reason and the nodes and links it walked. A `Map` of strikes could give the same sentence, but not the walk that proves it. |
| Belief history with causes | The chain of changes, each with its rider or witnessed event. | The walk `WAS`, `BEFORE*0..7`, `BECAUSE` in one read. An array per belief would do for one chain. |
| Explorer | Developers only. | Any question, without new code. |

Measure work 5 by identity with the overlay closed, the share of reads answered, and reasons that match the decision taken. A falls or overtakes comparison would only show that identity held.

## Design in pieces

### A. Mirror worker

**Files:** new `src/relate/mirror.js` and `tests/mirror.test.js`; `src/relate/debug.js`; small hooks in `src/relate/minds.js` and `src/main.js`.

**Builds:**
- When a debug flag is set, start a second race worker as the race loads. A mirror cannot join a heat late.
- Copy the parameters when a write is sent. Forward them only after the race worker reports the commit. This covers `seed`, `openBundle`, `create`, writing `call`s, `writeSteps`, `record`, committed transactions (both graphs of a pair) and `free`.
- Never forward reads, rolled-back trials or failed writes.
- Keep one handle map from race graph to mirror graph.
- Replace `watch(true)` with a tap. The race record stays as it is with debug off, and traffic goes only to the mirror. Send it for the selected rider only, and never as `:Seen` rows.
- Give the mirror no 8 ms limit, and count its page time apart from the 2 ms frame budget.
- If the mirror fails or falls behind, the panel says so and the race goes on. With no worker available, inspection is off.

**Trap:** `gossip.js` spreads the engine (`{...engine}`). A wrapper whose methods are not enumerable silently loses the paddock. This happened to my prototype.

**Tests:** each write type; an aborted pair; a timed-out write; a mirror that dies mid-heat. The mirror graph must equal the race graph node for node, apart from `NEAR` and the live fields on `Self`. My prototype passed 70 of 70 comparisons on Rising Wolf (40 s) and on Garden Wall (30 s). [run]

**Must not change:** the shipped race worker, any message to it, or a race without debug flags.

**Costs:**
- **Memory:** both sets of graphs in one engine took 101 to 138 MiB, against about 59 for the race alone on Rising Wolf. A separate instance starts at 18 MiB, or 29 to 33 with a course pack open. Expect about 60 MiB more, only with debug flags. [run, last figure inferred]
- **Page:** about 0.04 ms per forwarded message, without the copy made at sending. [run]
- **Size:** #432 already uses 99.5% of the all-JavaScript budget (578.7 of 581.6 KiB). 2.9 KiB remain for all of work 5.

### B. Proof of identity

**Files:** new `tests/inspect-identity.test.js` and `tests/browser/inspect.spec.js`.

1. **Node, on work 2's simulated worker.** The same seed closed and open must give the same race-worker messages, `heat.intents`, events, splits and finish times. Cover rules 2 and 3, 60 and 30 draws, 1× and 4×, with panel switches, rider switches, a pause with the inspector, and a resume.
2. **A test that must fail.** The same check with reads sent to the race worker has to report a difference. Otherwise the proof proves nothing.
3. **Browser.** With the overlay open, the race worker receives no `graph.*` or `inspect.*` message and no traffic in any record, and the heat replays from its tape.

**Harness trap:** let the page's promises drain before every simulated draw, even when no reply is due. Without this my closed and mirror arms differed falsely.

### C. The reason, returned by the walk

**Files:** new `src/relate/statements/why.js` and `tests/why.test.js`; `src/relate/inspect.js`; `src/relate/statements/inspect.js`; the debug catalog lines in `src/relate/race-host.js`.

**Builds:** a Why tab for the rider's last decision. The key comes from the intent's own `cause` (`heat`, `seq`, `trunk`), which the deciding query returned. JavaScript formats the row and adds no facts. Show how the rider knew at the time beside how it knows now, since "saw" can later become "crashed".

**Tests:** every kind of reason against a seeded graph. Removing any link on the path must remove the reason. Every hold in a raced heat must resolve to a path.

### D. Explorer

**Files:** `scripts/relate/explore-store.js`, `explore.js`, `explore.html`, `tests/explore.test.js`.

**Builds:** choice of rules (3 by default) and of the second at which the heat stops; a "why this rider went round a tree" example; the new reads. `explore-capture.js` already conflicts with both drafts, so leave it alone.

### E. Panels, reads and captures

**Files:** `graph-overlay.js`, `graph-overlay.css`, `graph-reads.js`, `graph-view.js`, `statements/graph-view.js`, `tests/graph-view.test.js`, `tests/graph-layout.test.js`; a new capture script.

**Builds:** causes in the mind panel with the walked path lit; one panel at a time on a phone; an empty-career message; screenshots at desktop size and 360 px. Return only needed `Self` fields, because today the whole baked line (`lineLanes`) crosses with every read.

### Headline Cypher

```cypher
MATCH walk = (me:Self)-[k:LEARNED]->(s:Strike)-[:AT]->(p:Trunk)-[:ON]->(at:Spot)
WHERE s.heat = $heat AND s.seq = $seq AND p.key = $trunk
OPTIONAL MATCH by = (s)-[:BY]->(who)
RETURN nodes(walk) + CASE WHEN who IS NULL OR who = me THEN [] ELSE [who] END AS nodes,
       relationships(walk) + coalesce(relationships(by), []) AS edges,
       k.how AS how, who.id AS rider, s.t AS t
```

It took 0.28 and 0.48 ms (Node medians of 30 after 5 warm-ups, two riders, Rising Wolf, rules 2, seed 1, 85 s). The belief-history walk took about 1.0 ms. Both ran while other jobs were running. For the showcase, time them on an idle machine and again inside the browser's mirror worker.

## Order and dependencies

1. **A, D and E's layout can start once #432 merges.** A's design does not depend on works 2 to 4, but it touches `minds.js`, so land it between their pull requests.
2. **B needs work 2's simulated worker.** If work 2 is late, a harness like mine is small enough to stand in.
3. **C's tree and belief reasons need only #432.** Its grudge and crew reasons wait for work 3.
4. **Paddock chains wait for work 4.** Work 4 also breaks a shortcut: `unchangedGraph` never re-reads the paddock during a race. It needs a publish count instead.
5. **Work 7 should reuse C's statements.** Draft #409 builds its reason path in JavaScript (`decisionPath`), which the plan forbids. Neither draft edits the overlay files. #408 changes one line of `statements/inspect.js`.

## Questions for the maintainer

1. **What counts as proof of an identical heat?** Two real-time heats differ anyway, because frame lengths differ.
   - (a) Exact identity on the simulated clock, plus a browser check that the race worker receives nothing extra.
   - (b) A statistical comparison in browsers.
   - **I recommend (a).** It is exact, and it catches what (b) would miss.
2. **Does the 3 ms read goal still matter once reads leave the race worker?**
   - (a) Keep it at 3 ms unscaled.
   - (b) Keep the calibrated test as a regression check, and set a new goal: every panel answers within a second at 4×.
   - **I recommend (b).** The 3 ms protected the riders' turns, and the mirror now does that.
3. **Is about 60 MiB more memory acceptable behind the debug flags?**
   - (a) Yes, on any device.
   - (b) Desktop only, with inspection refused on phones.
   - **I recommend (a), with a clear message if the worker fails.** Reconsider if work 7 wants live graphs for players.

## What would make this wrong

| Risk | Cheapest experiment |
| --- | --- |
| The mirror falls behind at 4×. I estimate 55 to 90% load if all eight riders' traffic is sent. | Log commit-to-mirror delay in the simulated worker, for one rider's traffic and for all eight. About an hour's work before A is built. |
| A second busy worker slows the race worker on a device with few cores. The simulation assumes a free core. | The browser frame test at 4×, mirror on and off: compare `mind.turn` answer times. |
| Works 2 to 4 add a write the mirror does not forward. | The node-for-node equality test, run in every later pull request. |
| Copying large records costs the page too much. | Page time per draw at 4×, mirror on and off. |

## Not verified

- The mirror has not run in a browser, and its delay behind the race was not measured.
- Pausing, inspecting and resuming was not raced.
- Browser runs were at 1× only. No phone, Safari or Firefox.
- Browser tests used the preinstalled Chromium (build 1243), not the pinned one (1260).
- The simulated 1× and 4× times are scaled from Node, not measured per statement in a browser.
- Falls differ between arms in the shared-worker heats, but there are far too few heats to call that an effect.
- I did not run the full test suite. On #432, six related files passed 58 of 58.
- The prototype and screenshots exist only in this machine's scratch directory and will be lost with it. The design above is enough to rebuild the prototype.