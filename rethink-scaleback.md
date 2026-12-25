# Direction D: scale back to what works

> One of five reports written on 2026-12-25 for the rethink of the graph's part (issue #430, decisions 35 and 38).
> It is one reader's report: a claim, not a checked result. The comment on #430 was checked against the sources by
> independent checkers; where the two differ, the comment is the checked text.
> Known corrections to this report:
> - Section 3, Port: its test cannot be #432's own heats, because #432's minds also act on feelings and on what they believe of the snow. It needs a mind that does nothing but learn trees to compare with.
> - Section 4: "1.2 to 1.4 fewer falls" is 0.8 to 1.4 over the six measurements on file.
> - Section 4, quality bands: a later report on #432's head (2026-12-24, three courses, the control not raced beside it) meets 15 of 24.
> - "The common brief" is the table of figures the five readers started from. It is not published.
> - Section 3, Port: it does not weigh the plain rule that steers round any tree in view or the fixed entry line into the shortcut (the comment's section 2). Both moved races more than what the port would carry over, each at a cost against a hard mark.

**The evidence favours Port, with Freeze as the first step: finish and merge #432, stop building, then rebuild learned trees as plain JavaScript.** A list races the same heats, so a port should keep the effect and can reach every player, though it serves the game and not the lane's purpose of showing a graph database.

**One correction to the common brief.** "Nobody has raced a list arm" is wrong for learned trees. `scripts/relate/stand-in.mjs` is that list, and `tests/minds-equal.test.js` holds it to the graph's heats [read]. A verifier found 20 of 20 pairs equal (`p1-g-verify-report.md`) [read]. I raced 9 more (Rising Wolf, seeds 11 to 15, rules 2 and 3, 30 frames): events, finishes and intents equal in 9 of 9, each with 3 to 13 holds [run]. The list replaced only the tree rows; the rest of the mind still ran.

## 1. What Relate costs today

Head is `bfa54d4c`. "CI" is its runs 51493888052 and 51493888092.

| Cost | Figure |
| --- | --- |
| WASM | 17.3 MB raw, 5.79 MB gzip [run]; 3.83 MB Brotli (#28 comment; #30 says 3.77). The size build is 2.71 MB but 1.4 to 1.6 times slower, so it was declined [read] |
| Course pack | 100 to 206 KB each, one a visit [run] |
| Relate JavaScript | 58 KB Brotli over all lazy chunks, 13 KB of it the minds chunk (`main` build of 22 Dec, 947c84b) [run]. Without `?relate=1` a visit fetches none of this on #432; `main` still fetches four small files (#430) [read] |
| JavaScript budget | 579.1 of 581.6 KiB used (CI) [read] |
| Memory | First heat adds 8.5 MiB (limit 20), 36 heats 13.4 to 14.7 (limit 22.5) (CI) [read]. One mind grew 2.25 MiB over 500 updates (#31) [read] |
| Frame, 4× slowdown | Marks: median under 3.5 ms, p95 under 7. With the worker slowed too: 0.7 and 3.9. The other 4× job: 0.2 and 6.3, close to the mark (CI) [read] |
| Code | `src/relate` 10,378 lines, `src/rivals` mind parts 834, `scripts/relate` 11,633 [run] |
| Cypher | 258 named statements, about 95 of them for minds and the paddock [run] |
| Tests | 28 mind files (10,320 lines; 602 s unit, 708 s coverage) and 16 for the comparison and judging tools (6,029 lines; 351 s and 511 s) [run] |
| CI | The two runs took 202 runner-minutes. Mind-only jobs (frame, memory, quality) took 88; the tests above add about 36 [run] |
| Fixed time limits | 58 `assertBudget` calls in 19 files, 30 of them in mind tests; each allows six times a millisecond budget. Four are not about Relate [run] |

## 2. Where Relate earns its place without minds

| Part | Relate when the game runs? | Would a player miss it if minds went? |
| --- | --- | --- |
| Baked lines and lattice | No: baked with Relate, shipped as JSON | No; rivals and par use the lines without minds |
| Course lint, course graph, balance and heat tools, ADR vault | No, tooling | No |
| Course packs | Yes | No. Only minds and the debug views read the open world |
| Heat graph (duel and comeback captions, results story) | Yes, flag only | It is independent of minds. ADR 0029 says a list answers one rider's questions as well |
| Career store | Yes, flag only | It records and backs up. `nemesis`, `lastFive` and `specialists` are called only by tests, so a player sees a status line and two buttons |

[read: `src/main.js` 1398-1550, `src/relate/lines.js`, ADR 0028, 0029, 0047.] Relate's firm value is in tooling, where size costs players nothing.

## 3. Three ways to scale back

**Freeze.** Merge #432, the line fix and the trial, then stop.
- *Player:* the line fix reaches everyone (1.8 fewer falls a heat over 14 courses, and rivals harder to beat on some). Learned trees and the trial need `?relate=1`.
- *Lost:* nothing built; the upkeep stays.
- *Work:* what #432 already needs, then two judged runs. The trial could be dropped: an always-yes rule gives the same heat in 17 of 18.

**Port.** Learned trees first; then, if wanted, the 300 m shout (-3.06 falls on Rising Wolf in the experiment) and marks.
- *Already JavaScript:* what a rider sees (`perceive.js`), the steering (`holds.js`, `minded.js`), turning rows into holds (`holdsFor` in `think.js`) and the turn clock.
- *In Cypher:* two statements in `statements/holds.js`. `recordStrike` merges strikes at one trunk and keeps the surest source. `turnAhead` returns trunks within 200 m with the reason. The stand-in does both in plain JavaScript.
- *Rules:* v2 and v3 are frozen, so this is a new policy with its own golden heats. With no strikes seen it must equal v3 (v2 under rules 2). Its oracle exists: it must race #432's heats event for event.
- *Gains:* works in `Glacier-Rush.html`, with no WASM or worker.
- *Lost:* the stored record of each turn, belief history, open queries and the inspector. The list keeps who, how and when, so a caption still works.
- *Cost:* it changes the default game, so it needs its own held-out run, the quality bands, a look at par, and a balance check. I expect a few hundred lines plus tests [inferred].

**Remove.** Take minds out.
- *Deletes:* about 6,400 source lines (minds, paddock, debug views, mind parts of `src/rivals`), the 28 test files, the mind CI jobs and 30 of the 58 time limits. Most comparison tools would go too.
- *Frees for a default player:* nothing. The WASM leaves the build only if the heat stories and career go as well.
- *Lost:* learned trees, the trial and the port's oracle. If wanted at all, do it after a port.

## 4. Gate #30

The maintainer chooses: on by default in the web build (the working default), by device tier, or hold.

| Evidence asked for (#30, #63) | Today |
| --- | --- |
| Comparison tables | Tuning and verification seeds only; #432 is not judged |
| Quality bands (#399, all must pass) | Not met: 24 or 25 of 30 on 22 Dec, with an older mind |
| Frame cost at 4× | Passes in CI |
| Phones | One iPhone 15 Pro, a benchmark of 20 Dec, not today's minds. No Android |
| Download on a preview | I found no measurement |
| Blind legibility test, playtest | Not done |
| A graph-shaped decision | Weak: the hold is read from the graph, but a list gives the same heat. Map routes and payoffs are off |
| Something only the graph delivers, shown to a player | Not built |

**Recommendation: hold.** Ship no Relate to players by default now. Learned trees do not need it and act mostly on one course, and the shortcut trial is nearly a fixed rule. So the download is not earned yet. Keep Relate in tooling and behind the flag. Reopen the gate for a feature that a player notices and a list cannot give.

*For shipping:* (1) it runs: within the frame marks at 4×, and heats replay without Relate; (2) minds do change Rising Wolf: 1.2 to 1.4 fewer falls; (3) reasons and history share one store, which would suit an explainer or a long career.
*Against:* (1) a list races the same heats; (2) about 4 MB and a worker for a gain on one course in 14, with small ones elsewhere; (3) nothing only a graph gives is on screen, and no player has been asked.

*Only a person can supply:* phones (#27: a mid-range and a budget Android, and battery saver), the blind test and playtest (#209, four of five players), the rights review (#75), and the decision.

## 5. What lasts whatever is chosen

- **Comparison and judging tools:** paired heats, on-against-off arms, split fields, intervals over seeds.
- **Held-out discipline:** registered blocks, seeds from 500001 up.
- **Fork trap:** a fault in the baked lines that felled rivals with or without minds; repeat falls in forks go to 0.00 on 14 courses.
- **Hold fault:** going round one tree can steer into its neighbour; any port needs the fix.
- **Where learning can matter:** seven of 14 courses have no tree a rider can hit; the gain sits at a few trees on Rising Wolf.
- **What does not pay:** payoffs, recall, habits, friendship chains.
- **Found on the way:** the finish-screen freeze (#438), contact that depends on the time step (#436), and reproducible engine reports (#31).

## 6. The strongest case against scaling back

The lane was meant to show what a graph does that a list does not, and the tests so far mostly asked list-shaped questions: is there a struck tree ahead? Equal heats there say little about long memory or questions across many riders, where hand-written joins grow with every question. The explainer, the likeliest win, was never put before a player. Two results would answer this: a playtest in which three of five players trace a rival's move to an earlier event and care; or a decision over two or more links that changes falls, places or passes on tuning seeds, where the best one-lookup rule does not match it.

## What I could not check

- My equality run hit its time limit after 9 of 14 pairs; Iceberg Lake was not reached.
- No port exists; its size, speed and equality at the game's own step are inferred.
- Test seconds come from the shard table and are partly estimates. The state of the upstream engine defect that gate #30 names: no access.
- Whether #432 passes its held-out run. If it fails, Port loses its basis too.
