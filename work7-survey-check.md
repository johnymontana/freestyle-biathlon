# Second reading of the work 7 survey

## 1. Verdict

**The design stands with corrections.** Pieces A and B can go ahead once the two running mark experiments report. C, D, E, F and G must be rewritten before a builder starts.

1. **On #432 the reason already comes from the walk.** Cutting `LEARNED` or `AT` removes the tree and its reason. The new path query says nothing more and took 2.4 times as long here.
2. **The reason is already on the tape.** It is the hold's `cause`. A caption built from it is 315 bytes and needs no new query.
3. **The game never writes or reads a tape file.** `writeTape` and `readTape` have no caller in `src/` or `scripts/`, only tests. Most of piece C serves nothing a player can reach.
4. **Decision 20's grudge changed 0 of 12 heats when seeded at 0.65.** Loosening the gates hard changed 1 of 12. "Loosen when it may act" is not enough.
5. **Lazy loading cannot help the size budget.** It sums every chunk. The draft's work 7 parts weigh about 7.7 KiB; 2.9 KiB is left.

**Conditions.** Checkout: `main` at c73508c. Scratch clones: 53fa118 (#432), 40305f5 (#409), 8c2de1e (#408). I raced 56 heats with minds, all Rising Wolf, rules 3, 30 frames, Normal, eight riders, seeds within 1 to 100. No held-out seed, no pursuit start. No tracked file of the checkout changed; nothing pushed or posted on GitHub.

## 2. The claims

**State today**

| # | Claim | Grade | How |
|---|---|---|---|
| 1 | `main` lacks the draft's reason files | Stands | run |
| 2 | `decisionPath` builds steps from templates | Stands, partly | run. Teller, crash and grudge cause do come from links. Without `HEARD_FROM` the teller goes from the caption. But deleting the `Tactic` node leaves the reason unchanged, and without the `ABOUT` link the whole intent vanished |
| 3 | #432 returns values, not a path | Stands | read, run |
| 4 | Recall, payoff, piste and shadow paths are untested | Stands | read; searched the draft's tests |
| 5 | A forged tape reads back unchanged and becomes a moment | Stands | run: "Any words at all" came back as text and as a moment title |
| 6 | The draft's own 28 tests pass | Count wrong | run: 31 pass; 28 without `tells` |
| 7 | Retelling (191 against 191) looks structural | Holds for #432 only | read. #432 has `hazards: false`. The 191s come from #409's branch, where hazard beliefs still steer, so this does not explain them. A believed hazard can also still cancel a feeling or allow `recover` |
| 8 | Ghost export is blocked by #81 | Stands | run |
| 9 | Rider 04 is also marked `rival`, so the issue needs correcting | Fact right, correction wrong | run. 04 is eligible only at Relaxed, where nobody holds the grudge. At Normal and Expert exactly 06, 07 and 12 are |
| 10 | Rider 12 can only block | Stands | read: 0.45 against 0.5 |

**Effects**

| # | Claim | Grade | How |
|---|---|---|---|
| 11 | Falls saved by marks, by distance | Not checked | `marks-p0` is measuring it |
| 12 | What can be seen at each distance | Not checked | `marks-look` is measuring it |
| 13 | A strike names one tree | Stands | run: 981 piste strikes on five courses without minds, none ambiguous, at most 0.82 m along. The closest pair of piste trees on any course is 13.1 m apart, not 6 |
| 14 | Four in ten holds never steer | Could not check | 11 of 13 steered on two tapes; too few |
| 15 | Grudge moves at the player almost never run | Stands, stronger | run, section 3F |
| 16 | `held` is the frequent reason that steers | Stands | run on two tapes: 39 `recover`, 12 `held`, no other mind reason |

**Costs and draft**

| # | Claim | Grade | How |
|---|---|---|---|
| 17 | Path query 1.35 ms against 0.51 | Direction stands | run alone, 400 samples: as built 0.72 median / 1.10 p95; path without who 1.54 / 2.17; survey's headline 1.72 / 2.38. My machine is slower. The path without who cost 2.1 times here, 1.4 in the survey |
| 18 | "1.35 ms passes the test" | Wrong | read: `turnAhead` declares 1 ms, but I found no test that times it. `assertBudget` covers `mind.turn` only |
| 19 | A raw path leaks the whole `Self` | Stands | run: `lineLanes` is in it |
| 20 | 578.7 of 581.6 KiB; #409 adds about 11 | Stands | run: 578.7; #409 adds 11.5 over #408 |
| 21 | Merge conflicts 9 files/11 hunks and 24/69, 16 in `minds.js` | Stands | run, exact |
| 22 | ADR 0059 clashes | Stands | read |
| 23 | `stance` slot, unused `stanceReason`, empty tag slot | Stands | read |

## 3. The pieces

**A. Struck trees as data: keep.**
- On or off changes falls, if `marks-p0` confirms it. A plain list steers as well.
- It shares `minds.js` with D and with works 1b, 3, 4 and 5.

**B. Drawing the mark: keep, three additions.**
- `forest().update()` returns early when the camera has not moved (`src/forest.js`). `show(set)` must clear that, or a new mark can fail to appear while the camera is still [read].
- Guard the hook with `__RELATE__`, or it lands in `Glacier-Rush.html`.
- Nobody owns the caller. Live drawing needs `main.js` (G) and replay needs `replay-ui.js` (E), so B cannot be shown working alone.

**C. The tape: cut to the part in memory.**
- **What works today [run, two heats, #432].** With Relate blocked, the re-raced heat matched the original in all events and finish times. 200 sample times gave the same state forwards and backwards. All 13 hold causes matched a real strike.
- **Simpler source.** In the game the tape is in memory and holds `tape.events`. Marks are the piste `tree` events up to `t`; no new column is needed. The survey's "cannot be the source" is true only of files.
- **A trap.** `tapeTime()` clamps to the end of the tape. Rivals still racing after the player finishes would have their strikes drawn on the last frame. On seed 3 that gives 9 marks where 7 are right. Compare unclamped times.
- **`validPath` is not enough.** It checks shape only. Forged paths passed and read "Shoving you after that shove" and "Avoiding ice Buy_now_at_evil-example-com warned me about". Check a reason against the strikes: same `seq`, same rider.
- **Files, when ghost export needs them.** #432's file has no `heatOffset`, no names and no event log. A fresh race with the same seed also refused both files, because `writeTape` stores the moved positions of flying birds (golden eagle 96 against 0). This fault is outside the work's list.

**D. Reasons: replace the query with what exists.**
- `why` already returns how, who, when, `seq`, heat and trunk from the walk. Without `BY`, who becomes null. The survey's headline lost the same things for the same cuts.
- The checkbox asks for "nodes and relationships". If its form matters, read the path once, when a hold first steers. Do not pay for it every turn.
- Add a link-removal test for each kind. That proves what the checkbox is for.
- **Do not simply delete the unused kinds.** Checkbox 2 names hazard, recall, payoff, piste and shadow, and works 4 and 6 may bring some back. Leave them out of this build and list each under the work that revives it.
- **Missing kind:** a hold with cause `entry`, the shortcut entrance of work 1b.
- D omits `minds.js`, where the draft calls `recordReason`. So A and D cannot run side by side.

**E. Thoughts in replay: keep, one more fix.**
- A held intent carries `tactic: 'settle'` only as a placeholder. The draft's panel would print "settle" as the rider's plan.
- On the two tapes, steering began 0 to 1.7 s after the decision, so timing the caption by the steering is right.
- On or off changes the screen only. Say so.

**F. Why a rival is rough with you: not ready.**

I took 12 seeds with at least two of the three riders, average scripted player, and logged every turn with the player in view:

| What stopped it (2,472 turns) | Turns |
|---|---|
| Another rider was nearer | 1,254 |
| The gap was changing too fast | 797 |
| Beyond 40 m | 185 |
| Too far across | 178 |
| Outside block or shove range | 25 |
| **Would have acted, but another rider was within 40 m** | **21** |
| No contact or unsteady | 12 |
| Became an intent | **0** |

| Arm against no grudge | Heats changed | Ticks a move ran |
|---|---|---|
| Grudge 0.65, as built | 0/12 | 0 |
| Traffic rule off | 1/12 | 3 |
| Also: target the player first, and interrupt other tactics | 1/12 | 12 |

- With an expert player the loosest arm gave 5 intents in 6 heats and none ran.
- The main obstacle is speed difference, not the threshold. A visible grudge needs a move that brings the rider to the player. `ties-p0` already has such arms (`player-block`, `player-wait`).
- **Build no card, icon, notice or dossier line for the grudge until one of those shows an effect.** A card alone claims a rivalry the race does not have.
- At Normal with three rivals, 78% of heats include at least one of the three riders; with seven, all do [run, 1,000 line-ups].

**G. Wiring: must name its lines.** From the draft's diff, at 53fa118:
- the `openMinds` call, about 1410, for tells;
- after `riderMinds = field`, 1424, to read stances and load the marks;
- `holdLineup`, 1553, to pass `stance`;
- `fieldDone`, 1527, and `resultsPanel`, 2262, for the dossier;
- beside `riderMinds?.frame()`, 3217, to show marks live.

Without F, only 1424 and 3217 are needed [inferred].

**Size.** Each draft module minified and compressed alone [run]. The sums are approximate.

| Part | KiB |
|---|---|
| Reasons and their statement | 2.0 |
| Thoughts panel, style and `replay-ui` hook | 1.5 |
| Tape changes | 0.4 |
| Rivalry panel | 1.5 |
| Dossier and its statement | 1.4 |
| Tells | 0.4 |
| `main.js` | 0.4 |
| **Total** | **7.7** |

- The rest of #409 is mostly gossip and paddock, for works 4 and 6.
- A caption from the existing cause (0.3) plus the panel (1.5) leaves about 1 KiB for A and B. That may just fit [inferred], but earlier works will use the same space first.
- Lazy loading helps only the entry chunk, which has 38 KiB to spare.

**Order I would use:** A; then B with its two callers; then a small C, D and E as one piece by one builder; F after work 3 shows an effect. The survey's side-by-side order puts two builders in `minds.js`, and leaves B without a caller. Only #408, #409 and #432 are open. #409 also changes `replay.js`, `replay-ui.js`, `replay/file.js` and `main.js`, so close it when its replacement opens.

## 4. What the survey left out

- **#209:** a tell before every mind-driven block or shove on the player, and the four-of-five playtest.
- **#85:** at most one reason per rider in two seconds, under 200 KB a tape, and captions clear of the controls on a narrow screen.
- **Touch and controller access** to Thoughts; the draft adds a key and a button.
- **Blind testing.** The maintainer's checklist says the results screen already reveals whether minds are on. Marks and captions reveal it during the race.
- **A timing test for `turnAhead`,** which is missing today.
- **Retelling:** no proposal for the checkbox beyond waiting for work 4.

## 5. Questions for the maintainer

**Q1, the look: theirs, but wait for `marks-p0` and `marks-look`.** Then ask: "A natural mark saves X falls a heat and is legible to Y m. A patrol marker saves X2 and is legible to Y2 m. Which should players see?"

**Q2, the grudge: do not ask it as written.** Decision 20 already requires an effect on against off, so option (b) contradicts it. If every arm of `ties-p0` fails, ask: "No tested rule makes the grudge visible. Should we (a) drop it, or (b) let these riders give up time to wait for you, at a cost of N seconds?"

**Q3, the size budget: not theirs.** `AGENTS.md` lets a pull request refresh the budget when growth is intended and explained.

**One to add, only if D drops kinds for good:** "Checkbox 2 asks for tests of six kinds of path, and no race uses most of them. May each move to the work that revives it?" I recommend yes.

## 6. Not checked

- Marks against falls, and how the marks look: left to the two running experiments.
- Grudges on other courses, under rules 2, unpaced, or with a real player. Twelve seeds cannot rule out a small effect in the loosened arms.
- The survey's "shoves on the player" and "holds that steer" figures at its sample size.
- Browser timing, worker timing, frame cost, memory, and #409's screens.
- The size of pieces A and B: neither exists.
- The full `pnpm test`; no code is handed over.
