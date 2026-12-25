# Evidence sheet

> One of five reports written on 2026-12-25 for the rethink of the graph's part (issue #430, decisions 35 and 38).
> It is one reader's report: a claim, not a checked result. The comment on #430 was checked against the sources by
> independent checkers; where the two differ, the comment is the checked text.
> Known corrections to this report:
> - Part 2, item 4: "snow sightings and their history were 80%" is 57% sightings and 23% history of those beliefs in the same count.
> - Part 1, learned trees: six measurements by people who did not build it are on file, not four; they span 0.8 to 1.4 fewer falls.
> - The plain list stood in for the rows of struck trees only; the rest of the mind still ran on its graph.
> - It leaves out results that the comment has: the plain rule that steers round any tree in view (the lane's first study, `rethink-source-hazards.md` and its skeptic's report), the fixed entry line into the shortcut, one earlier heat of memory, the sham arm of the ties experiment and the mind without tree learning. The table of figures this report started from did not have them.

**Outcome.** The table's figures are nearly all right. One statement is wrong and matters most: "Nobody has raced a list arm". For #432 it has been done, and the list gives the same heats. The graph in #432 stores the trees and returns the reason; it chooses nothing a list would not.

Paths: `src/` and `docs/` are those of #432's head (`bfa54d4c`); the reports named are on this branch.

## Part 1. The table [read, unless marked]

Unless a row says otherwise, an independent checker ran the figure on verification seeds.

| Row | Verdict |
| --- | --- |
| Learned trees: figures | Confirmed (#430 work 1; `p1-mind-verify-report.md` §4, seeds 22461-22560; Garden Wall: `review-r1-outcomes-report.md`, 21501-21600). **But -1.39 / -1.24 is the largest of four independent results.** Others, unpaced / at 30: -1.14 / -0.99 (200 seeds, same outcomes report), -0.99 / -1.04 (`p1-mind-verify-report-2.md` §11), -0.95 / -0.90 (20 seeds, `review2-mind-report.md`). Say "about 1 fall in 12" |
| Learned trees: "Nobody has raced a list arm" | **Wrong.** `tests/minds-equal.test.js` races graph against list in 20 heats (4 with marks on): same events, finishes and intents. All pass in CI on bfa54d4c [run: read the job log]. An independent verifier got 20 of 20 on own seeds (`p1-g-verify-report.md`). ADR 0060 says "A plain list for each rider would steer as well" |
| Learned trees: cut link | Confirmed, 7 heats (`review2-graph-report.md` §4). It shows the read is used, no more |
| Ties | Confirmed (skeptic §3, seeds 23091-23190, at 30). "A player sees one in 1 heat in 3 to 5" claims too much: the 1 in 3 is a mate's shove that *no longer happens*; the visible returned shove is about 1 in 5. |
| Grudge | Confirmed for the average player. Raced without minds, rules 3, one untuned version |
| Telling | Confirmed (skeptic items 2, 3; seeds 23291-23390). At 30 only; the 300 m shout was never raced unpaced |
| Marks | Confirmed (skeptic §3, 6, 7; seeds 23191-23290). "[inferred]" belongs to the first quoted sentence only |
| Memory: ten heats | Confirmed (check §2a, seeds 22741-22840). **12.49 to 4.47 mixes two effects.** Against #432's own mind (11.28), memory saves 6.81 |
| Memory: one heat | Confirmed, but tuning seeds 1-50, and against #432's mind |
| Memory: wrong places | **Too broad.** Shifted 40 m: +0.56 falls. Mirrored: -0.99. Moved 750 m: nothing clear |
| Recall, habits | Confirmed (check §3; tuning seeds, unpaced, rules 2). Recall is "no better" on falls |
| Payoffs | Confirmed, but **two experiments**: 0.00 places is 400 heats, tuning and verification seeds, no Relate; -0.45 overtakes/km is 20 cells of tuning seeds. Both computed by skeptics |
| Shortcut trial | Confirmed (`trial-verify-report.md`), over four courses. The table omits that the trial changes races (below) |
| Paddock reads | **`offers` is not one of the six; the game calls none of the six** [run: search of `src/`]. "The other three have none" is slightly strong: the skeptic allows `crewKnowledge` a results-card line. `playerBlind` is untested |

**Left out of the table**
1. Trial on minus off, Numa Woods, 30 seeds: +2.38 shortcuts a heat, finish 1.08 s sooner; two cells on the wrong side of the hard marks.
2. Seven of 14 courses have no tree a rider can hit (#430, decision 11).
3. A hold prevented 42 strikes and caused 3 in 25 heats (`review2-mind-report.md`).
4. Ties under rules 3 alone, which the game races: -0.16 [-0.34, 0.02], not clear.
5. The strong grudge costs a novice player 0.18 more falls.
6. The chain does worse than the shout when news is slow: +0.48 falls at 2 s a hop.
7. Ten heats of memory also cost 2% to 5% of ordinary passing.

## Part 2. What the graph does in #432

**1. From strike to steer** [read]
- *Perceive (JavaScript).* `strikesIn` (`src/rivals/perceive.js`) finds strikes the rider made or saw, 80 m ahead to 20 m behind. `news()` (`minds.js:627`) drops known ones.
- *Write.* `mind.recordStrike` (`statements/holds.js`) merges strikes within 3 m by 2 m into one `Trunk {key, run, line, d, x}`, and writes `Strike {heat, seq, t, fall}`, `(Self)-[:LEARNED {how, sure, t}]->(Strike)-[:AT]->(Trunk)`, `(Strike)-[:BY]->(Rival or Self)` and, for a new trunk, `(Trunk)-[:ON]->(Spot)`.
- *Read, next turn.* If a stored trunk is still ahead, `mind.turnAhead` replaces `mind.turn`. Its deciding pattern:
  `MATCH (me)-[k:LEARNED]->(s:Strike)-[:AT]->(p:Trunk) WHERE p.run IN $runs AND p.line = $line AND p.d > $d AND p.d <= $to`
  **Two hops**, then an optional third, `(s)-[:BY]->(who)`, for the reason only.
- *Back:* every trunk in the next 200 m as `{d, x, why: {how, rider, t, seq, heat, trunk}}`.
- *Then JavaScript:* `holdsFor` makes one hold a trunk with `why` as its cause; it takes effect 12 ticks after the turn began; `heldSteer` (`src/rivals/holds.js`) steers.

**2. What the query decides**
- Which stored trunks lie ahead (a distance filter, which `holdsFor` repeats), and which known strike is given as the reason. The write decides which strikes share a trunk. Nothing else.
- The two hops select nothing: a mind has one `Self`, and every trunk was written with a `LEARNED` strike. Reading `Trunk` alone by distance would give the same places [inferred].
- JavaScript decides what is learned, whether to ask, which tree comes first, whether to act (within 60 m, and only if passing nearer than 1.7 m), the side, the aim (2.2 m) and the end (5 m past). `how`, `rider` and `t` never affect steering.

**3. The plain list**
- I wrote one: 26 lines, using the game's own `perceive`. Six Rising Wolf heats (seeds 11-13, rules 2 and 3, two of them at 30): **6 of 6 the same events and finishes**, 51 holds each side. In four compared in full, the intents and reasons were also equal, apart from the graph's own names for heat and trunk. All six differ from learning off. [run: `rethink-script-evidence-list.mjs`]
- The older stand-in matched in 794 of 800 heats; a skeptic traced four of the six exceptions to millimetre rounding.
- *Lost:* queries over the strikes (debug view, captures) and joins to other parts of the mind. *Not lost:* the reason, which the list also gives, and the tape, which already stores each hold's cause without Relate.
- On a slow device a list has no read or write to wait for, so it might act sooner there [inferred].
- **The graph does not record the avoidance itself.** An intent that only carries holds is not written (`minds.js:825-838`). No player-facing screen reads the cause.

**4. Stored, but read by no race decision** [read]
- The map: `MCell`, `MGLIDE`, `CutCell`, `MCUT`. Loaded for each rider, queried only to warm up at seeding.
- The plan: `Step`, `THEN`. Even `lineLanes`, which each turn returns, is used only by hazard lanes, which are off.
- Belief history: `Revision`, `WAS`, `BEFORE`, and its `BECAUSE`.
- `Payoff`, `Context`, `Scar`, `INTENDS`, `Crew`, `CREW`; `FEELS.trust`, `wins`, `losses`.
- `LEARNED.t`, `Strike.fall`, `Trunk-ON->Spot`.
- `Cause`: not read in the heat; the page carries its rows to the next Circuit heat.
- Still used: ice and well beliefs (getting up, and a check on contests) and `FEELS` grudge, respect and mate (one hop). With tree learning off, the mind falls about as often as the control: 12.61 against 12.51.
- In my six heats, strikes were 164 of 8,018 statements written (2%); snow sightings and their history were 80% [run].

**5. Cost** (ms, median / p95)

| | Normal speed | 4x slowdown, in the worker |
| --- | --- | --- |
| `mind.turn` | 0.5 (review, live) | 5.0 / 10.7 |
| `mind.turnAhead` | 1.1 / 1.6 (CI log, bfa54d4c); 1.0-1.5 live | 12.5 / 19.7 |
| `mind.recordStrike` | 2.1 / 2.8 (CI); 4.1 live | 26.4 / 52.1 |
| Whole record | 2.0 / 2.5 usual, 11.7 / 13.9 busy (CI) | 31.8 / 92.1, sent to handled |

- The 4x column is the builder's (`pace-a-report.md` §4), **not independently confirmed**.
- *Statements:* one deciding read a turn. Of 16,013 turns, 2% used the wider read; 32% wrote a record, averaging 1.5 statements; 68% had nothing to write [run].
- *Budgets:* no new turn once Relate has cost the frame 2 ms (`scheduler.js`); a read is stopped at 8 ms (`engine.js`). With the worker, the page pays only for messages.
- *Page at 4x:* 0.3 / 2.5 a frame, 0 late of 791 turns (independent, `p1-browser-verify-report-2.md`); GitHub 0.6 / 3.4, 0 of 669. #430 calls this lateness evidence weak: the race ran far slower than real time. In real time, 9 late of 10,161 (builder).
- *Lost turns:* a slow device loses turns rather than being late. At 30 draws a rider gets 2.73 turns a second at 1x and 2.01 at 4x, of 5 allowed (builder).

## What I could not check
- A phone, any browser run of my own, or how many turns are skipped.
- Saved race rows: I compared the table with reports, not raw data.
- List against graph with worker delay, or outside Rising Wolf and Garden Wall on the current code.
- The fix for holds near neighbouring trees, which is not in this checkout.
