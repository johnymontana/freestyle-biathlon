# Work 7, "What a player sees": survey and design

## 1. Outcome

- **The mark works in the real graph.** Reading marks (`knows: 'marks'` on #432) gives **2.50 fewer falls a heat than learning by sight [1.88, 3.13]** on Rising Wolf. Against no tree learning it is 3.69 fewer [2.96, 4.40]. The JavaScript stand-in had promised about the same.
- **A mark in the bark cannot be seen.** The boughs reach the snow and the trunk stands in a hollow about 1.1 m deep. In my prototype the scar was invisible at 15 m. The mark has to be on the crown and on the snow uphill of the tree.
- **#409 explains reasons the default mind no longer has.** On #432 the only frequent reason that steers is `held` (going round a struck tree), and #409 has no caption for it.
- **Decision 20's grudge did nothing in my runs.** I seeded it at 0.65 and confirmed it in the graph. In 40 heats with a scripted player, no grudge move at the player ran.
- Nothing was pushed and no tracked file changed. All code was scratch, in clones outside the checkout.

**Conditions for every race figure, unless stated:** commit `53fa118` plus scratch hooks, Rising Wolf, 30 frames a second, normal difficulty, eight riders, tuning seeds, 95% bootstrap intervals paired by seed.

## 2. State today

`main` lacks `reasons.js`, `thoughts.js`, `tells.js`, `dossier.js` and `retelling.mjs` **[run]**. The gaps below are therefore in the draft (`40305f5`), not on `main`.

| Checkbox | Still true? | How shown |
|---|---|---|
| Path returned by the query as nodes and relationships | Yes | `decisionPath` builds steps from templates **[read]**. #432's `turnAhead` and `becauseOf` return values **[read]**. Relate accepts `nodes()` and `relationships()` inside the turn's read **[run]** |
| Every kind of path tested against the graph | Yes | #409's `reasons.test.js` covers tip, grudge, crash and surprise. Its follow test checks only kind and text. Recall, payoff, piste and shadow have none **[read]** |
| Replay rebuilds text from a validated path | Yes | A tape with a made-up path (`validPath` false) and the text "Any words at all" read back unchanged, and its words became a replay moment **[run]** |
| Retelling: 191 falls against 191 | Taken from #409, not re-run | The cause now looks structural, see below |
| Ghost export of reasons (#85 step 5) | Blocked | #81 is open; `ghost.js` and `tests/import.test.js` do not exist **[run]** |

**Where the issue needs correcting**

- **Retelling cannot change falls as built [inferred].** Tips carry snow beliefs. #432 races with `hazards: false`, so ice and well beliefs no longer steer. The gossip and paddock code never mentions trunks **[read]**. Retelling matters only once work 4 publishes struck trees.
- **Rider 04 is also marked `rival`** toward the player in the cast; decision 20 names 06, 07 and 12.
- **Rider 12 can only block.** Its aggression is 0.45 and a grudge shove needs 0.5 **[read]**.

#409's own 28 tests for reasons, replay, dossier, rivalry, tells and paddock pass on its branch **[run]**.

## 3. What a player or a table would notice

### The mark

Rules 2 and 3 pooled, seeds 1–12 and 26–37 (48 pairs):

| Riders read marks | Falls a heat, against learning by sight | Finish, s | Overtakes/km |
|---|---|---|---|
| to 80 m (as built) | -2.50 [-3.13, -1.88] | -0.81 [-1.10, -0.51] | -0.35 [-1.38, 0.69] |
| to 80 m, only with a clear line to mid-crown | -2.19 [-2.79, -1.56] | -0.56 [-0.87, -0.25] | -0.57 [-1.78, 0.76] |
| to 40 m | -1.79 [-2.48, -1.13] | -0.64 [-0.97, -0.31] | -1.13 [-2.45, 0.34] |
| to 25 m | -0.54 [-1.21, 0.15] | -0.18 [-0.47, 0.11] | +0.32 [-0.82, 1.56] |

- Learning by sight against none: -1.14 [-1.74, -0.58], 50 pairs.
- **40 m differs by rule set:** rules 2 -0.92 [-1.79, 0.08], rules 3 -2.67 [-3.58, -1.75], 24 pairs each.
- Garden Wall, Mount Brown and Iceberg Lake had 4–5 seeds a cell. That is too few to read.

**What can be seen [run]**, from a prototype on one 7.6 m spruce, desktop 1280×720 and phone 390×844:

- 15 m and 25 m: broken boughs on the snow and a darker, snow-free crown are plain.
- 40 m: visible, with the crown clearly darker than its neighbours.
- 60 m: about 40 px tall on desktop and hard to tell apart. On the phone I could not find it, probably because the player's own skier covers a tree dead ahead.
- 80 m: I could not pick it out.

### The reasons

| Per heat, scripted player in the field | Average player, 24 heats, both rules | Expert player, 16 heats, rules 3 |
|---|---|---|
| Struck trees a rider decided to go round | 8.4 | 6.9 |
| ...where the hold actually changed the steering | 5.4 (median 0.5 s) | 3.6 |
| `recover` intents that ran | 7.8 | 6.7 |
| Grudge moves that ran | 0.04 | 0 |
| Respect moves that ran | 0.16 | 0.25 |
| Hazard, map, payoff or piste intents | 0 | 0 |
| Shoves on the player | 0.96 | 1.19 |
| Shoves on the player with the seeded grudge | 1.00 | 1.25 |

- **Captions must fire on the steering, not the decision.** About four in ten holds never move the skis.
- **Shoves on the player come from the ordinary rule.** A caption blaming a grudge would be false.

### What only the graph gives

- **Mark:** a list of struck trees steers a rider equally well. The graph adds the reason with the place: who struck it, when, and how this rider knows.
- **Captions, dossier, line-up:** formatting. The graph adds that the evidence comes from the same walk as the decision.
- **Rivalry web and tip chains:** a multi-hop walk across riders. Plain code can do it, less directly.

### Costs

Timed in Node on an idle machine, 400 samples, a mind with 5 trunks and 12 strikes **[run]**:

| Turn read | Median, ms | p95, ms |
|---|---|---|
| Values, as built | 0.51 | 0.65 |
| Raw path, no "who" | 0.72 | 0.82 |
| Path plus who struck it | 1.35 | 1.45 |
| Separate grudge path read | 0.58 | 0.66 |

- The declared budget is 1 ms. The test allows six times that, so 1.35 ms passes the test but misses the goal.
- A raw path returns the whole `Self` node, including its lane array. Slice it off.
- **Size is a blocker.** #432 is at 578.7 of 581.6 KiB for all JavaScript. #409's body shows it adding about 11 KiB (488.7 to 499.6).
- I did not measure frame cost or memory.

## 4. The design in pieces

**A. Struck trees as data.** New `src/rivals/strikes.js`; `src/rivals/perceive.js`; the default in `src/relate/minds.js`.
- A pure function turns `tree` events into `{ t, seq, tree }`. Across 3,017 strikes, each lay within 0.81 m along the course and 0.14 m of the trunk's edge. Piste trees stand at least 6 m apart, so the match is unambiguous **[run/read]**.
- It also holds the one rule for when a mark can be read: distance plus line of sight, in portable maths. Perception and drawing both use it.
- Riders read piste trees only, so draw marks only there. The player's own strikes count too.
- *Tests:* mapping, no reading through a crest, a silent mind equals its control. *Measure:* the table above on 100 seeds.

**B. Drawing the mark.** New `src/relate/strike-marks.js`; a small hook in `src/forest.js` and `src/world.js`.
- Darken the struck tree through its existing tint value, which needs no new shader. Lay broken boughs on the snow 1–4 m uphill as one instanced mesh.
- The API is `show(set)`: the full set of struck trees, never "add one", so seeking works in both directions.
- *Must not change:* the offline file or any collision. *Shows it works:* captures at 25, 40 and 60 m on desktop and 360–390 px, beside an unmarked tree.

**C. Marks and reasons on the tape.** `src/replay.js`, `src/replay/file.js`, `src/replay/heat-moments.js`.
- Store strikes with tape times. At time `t`, show those with `at <= t`; strikes before the tape starts show from 0. The heat's event list is not saved to file today, so it cannot be the source.
- On reading, drop any reason that fails `validPath` and rebuild text and moment titles from the path.
- *Tests:* seek forward and back gives the same set; a tape without the columns reads as now; the forged tape above is refused.

**D. Reasons from the query.** `statements/holds.js`, `statements/mind.js`, `statements/capture.js`, `think.js`, a reworked `reasons.js`, `rivals/intent.js`, `rivals/minded.js`.
- Add the missing kind: `Trunk <-AT- Strike <-LEARNED- Self`, plus `BY`. Captions: "Going round the tree Ilse hit", "I hit this tree", "Someone hit this tree".
- Log the reason when the hold first changes the steering.
- Remove hazard, map, payoff, piste, recall and shadow until a race uses them. Dead kinds cost bytes and need tests.
- *Tests:* each kind is checked step by step against the graph at that turn; switching captions on leaves the heat identical.

**E. Thoughts in replay.** `src/replay-ui.js`, `src/replay/thoughts.js`, `thoughts.css`.
- Keep #409's panel. Two fixes: it hides a reason when the intent expires, but holds outlast intents; and its marker should be B's mark.

**F. Why a rival is rough with you.** `src/relate/rivalry.js`, `dossier.js`, `src/rivals/tells.js`, `src/hud/name-tags.js`.
1. *Line-up card:* the `stance` slot already exists, and the cast already has an unused `stanceReason` ("Will not share a crowd, least of all with someone new"). Show it only for riders whose graph holds the grudge.
2. *During the heat:* the name tag has an empty icon slot reserved for #209. Use it for grudge moves only, with one short notice.
3. *Replay and results:* the caption and one dossier line.
- Work 3 should seed the grudge with a `Cause` node of kind `cast`. Then one query returns the reason for authored and earned grudges alike.
- Tells delay an attack by half a second, so they change the race. Measure them on against off.

**G. Wiring.** `src/main.js`, `vite.config.js`, the size budget, and an ADR. One builder, last.

## 5. Order, dependencies and the draft

1. **A** can start when #432 merges.
2. **B, C and D** side by side, once A's row shape is fixed.
3. **E** after C and D. **F** after work 3; its web and tip chains after work 4.
4. **G** last. Ghost export waits for #81.

**Merging #409** (trial merges, aborted):

| Into #409 | Files in conflict | Conflict hunks |
|---|---|---|
| `main` | 9 | 11 |
| #432 | 24 | 69, of which 16 in `minds.js` |

- Do not merge it. Port files onto a fresh branch.
- **Keep:** the thoughts panel, tape packing, `validPath`'s approach, dossier, rivalry panel, tells and their tests.
- **Redo:** `decisionPath`, `recordReason`, everything in `minds.js` and `think.js`.
- **Leave for works 4 and 6:** gossip, paddock and saved-memory changes.
- Its ADR 0059 clashes with a different 0059 on `main`.

**Headline Cypher** (the 1.35 ms form, inside `mind.turnAhead`). Time it with `assertBudget` in Node, then in the race worker at 1× and 4×.

```cypher
MATCH (me)-[k:LEARNED]->(s:Strike)-[:AT]->(p:Trunk)
WHERE p.run IN $runs AND p.line = $line AND p.d > $d AND p.d <= $to
WITH me, p, k, s ORDER BY k.sure, s.heat, s.seq
WITH me, p, head(collect(s)) AS s
MATCH way = (p)<-[:AT]-(s)<-[:LEARNED]-(me)
OPTIONAL MATCH by = (s)-[:BY]->(who)
RETURN {d: p.d, x: p.x, nodes: nodes(way)[0..2], rels: relationships(way),
        by: relationships(by), who: who.id}
```

## 6. Questions for the maintainer

1. **What should the mark look like?**
   - (a) Natural: shed snow and broken boughs, with riders reading it only as far as a player can, about 40 m to start.
   - (b) A bright patrol pole or ribbon, readable at 80 m.
   - *I recommend (a).* It keeps about 1.8 of the 2.5 falls and needs no explaining. Choose (b) if the larger effect matters more than the look.
2. **The grudge against the player rarely gets a chance to act. What should it be?**
   - (a) Work 3 loosens when a grudge may act, until it shows on against off.
   - (b) It stays a line on the card only.
   - *I recommend (a).* A card promising a rivalry that never happens is worse than none.
3. **May the JavaScript budget rise for this work?** About 3 KiB is left. *I recommend yes,* after dropping the dead reason kinds, with the measured figure in the pull request.

## 7. What would make this wrong

- **The mark is not legible in motion.** I judged still frames at the lowest graphics setting. *Cheapest check:* a 10-second clip at 25 m/s on a phone; ask three people which tree was hit.
- **40 m is too short under rules 2.** That interval touches zero. *Check:* 100 seeds at 40, 50 and 60 m with line of sight, before B is built.
- **The effect dies on a slow device.** Use work 2's delays on the 40 m arm.
- **The path query costs too much in the worker.** *Fallback:* values in the turn, and the path read once when a hold first steers, about 4–5 reads a heat. That bends the plan's rule, so it needs agreement.

## 8. Not verified

- Marks against the frozen v2 or v3 control, the hard marks, unpaced and 60 frames a second.
- Any course but Rising Wolf to a useful sample.
- Real players: scripted ones may sit where grudges cannot act.
- The prototype on other tree types, other light or higher graphics settings; anything at 360 px.
- Browser timing, frame cost, memory, and #409's size on today's `main`.
- #409's screens in a browser; I read its code and ran its tests only.
- I did not run the full `pnpm test`, since no code is handed over.