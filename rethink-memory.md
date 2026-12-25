# Direction C: memory across heats

> One of five reports written on 2026-12-25 for the rethink of the graph's part (issue #430, decisions 35 and 38).
> It is one reader's report: a claim, not a checked result. The comment on #430 was checked against the sources by
> independent checkers; where the two differ, the comment is the checked text.
> No correction to this report is known.

**Honest claim:** on Rising Wolf, rivals that remember trees from earlier heats fall far less, and that is a claim about **memory as such**, not about a graph. A database adds safe keeping. A graph adds only questions across riders, which no screen shows today.

Paths are those of #432's head (`bfa54d4c`). "Check" is `work6-survey-check.md`, "design" is `work6-design.md`.

## 1. What exists

- **The career store works, but nothing in the game shows it.** After the whole field finishes, a worker writes one transaction: places, times, head-to-head counts, up to 30 moments, range results, rival traits [read, `career-write.js`]. It keeps 500 heats.
- `nemesis`, `headToHead`, `lastFive` and `specialists` have no caller in `src/` [run, grep]. The guide says: "The game does not show this history yet" (`docs/gameplay.md:625`).
- It stores no struck trees, and no shoves as such [read, `career-write.js:14-52`].
- **A Circuit event is three heats on one course**, plus free retries [read, `circuit.js:14-27`]. Grudges and respect from witnessed events already carry between its heats, fading over five, in page memory (`feelings.js`). Trees do not.
- **Draft #408** adds recall, player habits and whole-mind restore, saved as one JSON string no query can look inside. Recall is no better than "jump at a ramp" (+0.77 falls [-0.53, 1.93]). Decision 27 leaves all three out (check).
- **Plan, not built:** PR 1 carries trees within an event; PR 2 through the career, for good at Normal and Expert, not at Relaxed (decision 26).
- **PR 1's memory between heats is itself a list:** rows in a page object, written into each new mind (design, piece A). Only PR 2 puts memory in a database.

## 2. What it changes, and is it good for the game?

Rising Wolf, eight riders, 30 frames, rules 2 and 3 (check):

| | Falls a heat | Overtakes / control |
| --- | ---: | --- |
| Control | 12.49 | 1 |
| Learning within the heat (#432) | 11.28 | 1.011 |
| Ten earlier heats | 4.47 | 0.938 [0.921, 0.955] |
| Same, trees shifted 40 m | 11.84 | 1.060 |

- Memory's own share is **-6.81** [-7.18, -6.43]. One earlier heat: -2.77, overtakes 0.975 [0.944, 1.009] (seeds 1-50).
- **Elsewhere it is small.** Ten heats save 1.05 falls on Mount Brown, 0.84 on Iceberg Lake, 0.70 on Garden Wall. Seven of 14 courses have no tree a rider can hit (#430, decision 11).
- **Overtakes.** Most lost passes surround falls; 2% to 5% of ordinary passing goes too.
- **Bands.** 12.49 falls is 1.56 a rider and 4.47 is 0.56; the band is 0.3 to 1. It is judged on four riders, so this is no verdict.
- **The player's chances are unmeasured.** Rivals finish 2.07 s sooner than #432's, so the player's field gets harder. The Circuit simulator races only v2 and v3 [read, `circuit.mjs:8`]. *Cheapest measurement:* scripted average and novice players on Rising Wolf, seeds 1-100, three-heat sequences, memory on and off; read win rate, place and attempts to medal. It is too strong if the average player's win rate leaves its band (0.25 to 0.4 for four riders) or median attempts exceed three.
- **Would a Circuit player notice?** Most rivals would have a memory: 4.3 of 5 in the semi-final and 4.6 in the final had raced earlier in the event; on a phone 2.3 and 2.6 of 3 [run, 4,000 simulated line-ups at Normal, random places, no retries]. But "fewer rivals fall" is an absence; I doubt a player sees it [inferred].
- **How to show it:** a line-up note ("Wren remembers 3 trees here"), a caption as she goes round one, one results line.

## 3. What else could last

| Memory | Evidence | Cheapest experiment | What a player sees |
| --- | --- | --- | --- |
| **Player's habits** | 0 of 30 heats changed. The draft barely acts on them | Script a player who always takes the left fork; a list-backed rival covers it. Seeds 1-100, one fork course. Dead if the player's place, time and side blocked do not move | "She knew I'd go left": legible, unproven |
| **Rivalry from events** | Mild grudge rules did nothing. A strong one gave 0.30 to 2.00 shoves on the player, costing each of three riders 1.2 s and 0.38 of a place | The strong rule, only for riders the player knocked down in the last heat. Dead if shoves on the player rise by under 0.5 a heat | A shove with a true cause. Needs shoves stored |
| **Lasting payoffs** | Falls -0.08 [-0.5, 0.3], overtakes -1.9 [-3.7, -0.1] (not checked) | Decision 10's re-test, on tuning seeds only | Nothing. Expect to close it |
| **Veterans and newcomers** | Not raced. Follows from the tree figures | Half the field remembers, half does not, then swap. Dead if the halves' falls and places do not differ | A named specialist and a contrast within one heat. Best value of the four; needs no storage if the cast sets it |

## 4. Graph or list

A JSON list of trees should race the same heats [inferred; no list arm was raced]. I filled a synthetic 500-heat career with trees. Its 1,801 tree memories are 143 KiB of JSON [run].

**What the database adds:** a heat saved whole or not at all, off the main thread; one writer across tabs; migrations; one format to back up. A player notices only when something would have been lost.

**Questions of two hops or more:**

| Question | Use |
| --- | --- |
| Whose crash taught whom? | **Player-facing:** "Five rivals learned a tree from your crash" |
| Who learned from my crashes and now leads me head to head? | **Player-facing**, as an occasional results line |
| Who beat me on courses where I fell at a tree they had struck before? | Curiosity |
| Who beats my nemesis? | Curiosity |
| Longest chain of wins from me to a rider I never beat (#72) | A novelty; most needs a walk |

I ran the first, second and fourth both ways. **Answers were identical**; the graph took 0.2 to 1.8 ms, plain lists 0.1 to 0.4 ms [run, Node, synthetic data]. The gain is shorter questions that can be inspected, not new answers or speed.

## 5. Risks and rules

- **Tape.** It needs no trees: it stores each intent with its holds, and `tapedMinds` replays those without Relate [read, `minds.js:234-262`]. To *explain* a move, the hold must also carry the earlier heat's number and the striker.
- **iPhone.** One iPhone 15 Pro only: commit about 1 ms, reopening 10,300 nodes 59 to 66 ms, engine start 0.5 to 1.4 s (ADR 0047). The store opens at the first results today, so a visit's first heat would start without memory unless it opens earlier. Low Power Mode and private browsing are unmeasured.
- **Loss.** Safari deletes site data after seven days of browser use without a visit, so "for good" may mean "this week". If the private file system fails, the store falls back to IndexedDB, then to no career.
- **WASM growth** follows writes. Seeding adds a batch a mind; the 20 MiB-a-heat test has not run with carried trees.
- **Stale trees** add falls (+0.56 [0.13, 1.01] at 40 m). Store the course fingerprint and drop trees when it changes. The pending line fix also moves which trees are struck, so **every figure above must be re-raced on it.**
- **Overtakes counts (decision 25).** After ten heats: 1.044 outside 5 s of a mistake, which rises by itself as falls drop, and 0.979 corrected. On seeds 1-50 the corrected count was 0.952 against a mark of 0.95. **It could fail.**

## 6. What it would take

0. **Tuning-seed experiment, no PR:** on the fixed lines, race memory on, off, a list arm, the half-and-half field and the scripted player. Stop here if the player gains nothing visible.
1. **PR 1, event memory**, with the caption and line-up note the design leaves out. About 72 runner-hours held out (design's estimate).
2. **PR 2, career trees**, about 207 runner-hours, and probably a larger size budget. Only if people notice PR 1.
3. **PR 3, history on screen:** nemesis, "taught by your crash", forget. The nemesis line needs no new memory and could go first.

**Marks:** falls at most 1.05 of the control; both overtakes counts at least 0.95; on against off at 60 and 30 frames and on the slow device; real places beat shifted ones; the frame, late-turn, memory and silent-mind marks. **Add two:** a scripted player's win rate stays in band, and people can say what a rival remembered.

## 7. The strongest case against it

The benefit sits on one course in the Circuit's last tier. It makes rivals better by removing the falls that let a player pass them, and a player sees mostly that something did not happen. A small JSON list would do it without the engine's 3.77 MB, so it cannot justify Relate at gate #30. *What would answer it:* a blind session in which people name something a rival remembered, a win rate that stays in band, and a cross-rider line that players mention unprompted.

## What I could not check

- No heats raced: the list arm, the player's chances, two carried heats and anything on the fixed lines are open.
- Browser and phone.
- How often real players repeat a course, which decides what career memory is worth.
- I found no on-against-off figure for the grudges a Circuit already carries.
