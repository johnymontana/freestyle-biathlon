# Direction A: the graph explains, lists decide

> One of five reports written on 2026-12-25 for the rethink of the graph's part (issue #430, decisions 35 and 38).
> It is one reader's report: a claim, not a checked result. The comment on #430 was checked against the sources by
> independent checkers; where the two differ, the comment is the checked text.
> Known corrections to this report:
> - Section 3, the question over a Circuit ("whose crash taught the rider who then beat me"): "Graph really better" is not shown. A near twin, run for the memory report over an invented career of 500 heats, gave the same answer in 303 characters of JavaScript against 241 of query, and JavaScript was faster.

**Outcome: no, not as the case for shipping Relate to players. Yes, as a small developer showcase.** The claim I could defend: "Every reason shown for a rival's move is a path in that rival's own graph, checked against the race log, and the same graphs answer questions nobody coded in advance." Plain data could supply the same captions.

**One correction to the idea.** For trees, the graph's read makes the decision today and returns the reason in the same walk. If a list decided, the reason would only be attached. Keep that read.

"My check" [run]: 8 heats (Rising Wolf seeds 1-6, Garden Wall 1-2; rules 3, 30 frames, 8 riders) in a checkout whose `src` equals #432's. Scripts: `rethink-script-explain-count.mjs`, `rethink-script-explain-ask.mjs`.

## 1. What exists

| What | Who sees it | Walk or template |
|---|---|---|
| Monitor's Relate line (`src/performance.js`) | player pressing G | Neither: source and milliseconds |
| Banner stories (`stories.js`) | player | Four kinds found by queries, worded by template; lead changes and the player's passes by JavaScript |
| Results story (`result-story.js`, `heat-session.js`) | player | Seven queries on the heat graph; JavaScript ranks and words them |
| Tree reason: `why` from `mind.turnAhead` (`statements/holds.js:66-83`) | **nobody** | Walk. It reaches the intent log as the hold's `cause` |
| Overlay (`graph-overlay.js`), inspector (`inspect.js`) | `graphs=debug`, `minds=debug` | Queries; no reason for a decision |
| Explorer (`scripts/relate/explore*`, dev server) | developer | Free Cypher; races only six seconds, too short for a struck tree |
| `capture.becauseOf` (`statements/capture.js`) | command line | Walks rider, intent, hold, strike, who struck |
| Paddock (`paddock.js`, `gossip.js`) | nobody | Game calls `offers` only |

[read] Players already see graph queries, but about passes. **No screen explains a rival's move.**

**Draft #409:** `decisionPath` in `src/relate/reasons.js` builds the path in JavaScript after the decision. Deleting the `Tactic` node leaves the reason unchanged, and forged paths passed its check (`work7-survey-check.md`, 2 and 3C). Work 7 (4.4) keeps only the replay card, rewritten. Work 5's design admits "A `Map` could give any single sentence below", and looking during a race changes it. [read]

## 2. Which explanations would be true

| Feature | Sentence | Path | Walked by the decision? |
|---|---|---|---|
| Tree, by sight | "Going round the tree Ilse hit" | `Self-LEARNED->Strike-AT->Trunk`, `Strike-BY->Rival` | **Yes.** Two hops and a branch, though one write stored them together |
| Telling | "...Mika told it" | The same, plus a link to the teller (missing) | Could be. One hop of news under the plain shout |
| Mark | "Going round a struck tree" | The same without `BY`: no who, no when | Could be |
| Memory | "Remembers this tree from an earlier heat" | The same, `Strike.heat` earlier | Could be |
| Shoving back | "Shoving Ilse back" | `Rival-BECAUSE->Cause` | No: it "hands back what it has just written" |
| Sparing a crew-mate | "Left Ilse alone: same crew" | One hop, walked once at the start | No, and it explains something that did not happen |

**Checking against the tape.** Trees: the strike's number, rider, place and earlier time must match a `tree` event. In my check **42 of 42** holds matched [run]. Shoving back: an earlier shove by that rider. Not checkable today: that a teller told, that a mate was spared, or an earlier heat's strike.

**Two traps.**
- Show the caption when the skis turn, not when the rider learns: about half the riders that knew of a tree and passed clear never steered for it (24 of 50) [run].
- A teller had struck the tree itself in only about half the cases (paddock skeptic, item 2), so say "told", not "hit".

## 3. Questions after a heat

| Question | Pattern | Hops | Plain JavaScript | Verdict |
|---|---|---|---|---|
| Who knew of the tree at 1382 m before arriving, and how? | `(r)-[:LEARNED]->(e)-[:AT]->(:Trunk)` | 2 | Filter, 1-3 lines | Same |
| Who hit a known tree unaware? | `(r)<-[:BY]-(e)-[:AT]->(p)`, no earlier `LEARNED` to `p` | 2 + 2 | 2-3 lines | Same |
| Who went round because of whose crash? | `becauseOf` | 4 | Flat map over holds, 2-4 lines | Same |
| Whom did 07 shove, and who shoved back? | `(a)<-[:BY]-(x)-[:ON]->(b)<-[:BY]-(y)-[:ON]->(a)` | 4 | Nested loop, 3-5 lines | Graph a little clearer |
| Did shoves go round in a ring? | The same, three riders | 6 | Triple loop, 5-6 lines | Graph clearer. **One ring in 8 heats** |
| How did news reach 12? | `HEARD_FROM*1..7` | 1-7 | Parent map, 5 lines | Graph clearer, only if news travels in chains, which gains nothing |
| Whose crash taught the rider who then beat me, over a Circuit? | strike, learner, `BEAT`, me | 4-5, across heats | 10-15 lines plus saved data [inferred] | **Graph really better** |
| Anything nobody planned | Typed in the explorer | any | New code each time | **Graph really better**, for a developer |

I ran the first five both ways [run]. Row counts agreed over the 8 heats; I did not compare contents. Medians: graph 0.14-0.51 ms, JavaScript 0.003-0.06 ms. I added the `AT`, `LEARNED` and `ON` links to a loaded heat graph (about 6 ms): no composed graph holds struck trees today.

## 4. Would anyone notice

| Place | Files outside the lane |
|---|---|
| Replay caption | `src/replay.js`, `src/replay-ui.js`, `src/main.js` |
| Results card, "what the field learned" | None if it joins the HTML of `heat-session.js`; perhaps `src/style.css` |
| Live sign over a rival | `src/hud/name-tags.js`, `src/main.js`; needs the maintainer's word |

**How often.** Clear turns round a struck tree (steer changed by over 0.2 for 0.1 s): 21 in six Rising Wolf heats, 0 to 8 a heat for the whole field; 1 in two on Garden Wall [run]. Seven of 14 courses have no tree a rider can hit (#430, decision 11): **no tree captions there**. Also, 36 passes within about 4 m of a struck tree were by riders who knew nothing of it [run].

**For #209:** after one replay with captions and one without, "Why did that rider turn there? What had happened earlier?"

**Without people:** share of clear turns with a caption; share of captions the tape confirms; share that vanish when a link is cut; time of each read at 4x slowdown (mine: about 2 ms [inferred]).

## 5. What it would take

**Needs:** from work 7, the log of reasons, the caption card and the tape check (4.1-4.3, part of 4.6). From work 5, the Why and History views (piece C), run **only after the finish**; that avoids the mirror worker, its costliest part [inferred]. From work 4, only the idea of riders publishing rows: here, the strikes they learned.

**Drops:** live overlay and mirror; chains, feuds, disputes; tells, dossier, rivalry panel; captions for ties. Telling, marks and memory are judged on falls, not here.

**Pull requests: three.**
1. Reasons and replay captions; no race changes. This tests the idea.
2. Learned strikes join the heat graph; one results card.
3. Why and History after the finish; an explorer that opens a whole heat.

**Size.** The draft's 7.7 KiB does not fit in 2.5, but 3.3 of it is the rivalry panel, dossier and tells, which go. Log, card, check and hooks are about 2.6 KiB by work 7's estimates (7), so the first pull request alone is at or just over the limit. All three: perhaps 4 to 5 KiB [inferred]. Lazy chunks count too. `AGENTS.md` allows a refresh with a stated reason.

**Hard marks:**
- Every caption matches a tape event, on 50 heats.
- Cutting `LEARNED` or `AT` removes the caption; cutting `BY` removes only the name.
- Every clear turn made by a hold has its caption, or is counted as held back.
- Races with the log on and off are identical; replay works with Relate absent.
- Each read within 250 ms at 4x (decision 31).
- People: three of five trace a move to its cause (gate #30). **If they do not, stop after the first pull request.**

## 6. The strongest case against it

Captions need no graph. The reason is a few plain fields on the tape, shown with Relate absent. A list gives the same sentence, 3.77 MB lighter, and within one heat JavaScript answers the same questions faster. The maintainer's own test, "with the feature switched off, does a rider do something different", gets a no by design. Gate #30 goes further: if no graph-shaped decision changes what riders do, "the minds are lookups and the 3.77 MB is not earned". Choosing A means striking or rewording that line openly.

**What would answer it:** players who trace a cause with captions and cannot without; and a Circuit question on screen that they care about. The second is direction C; A works best as the way to show C.

## What I could not check

- Whether players notice or care; browser, phone or real 4x timings.
- Rates: eight tuning heats, before the neighbouring-tree fix, which will change the turns.
- Told, marked and remembered reasons: not in the built mind; judged from the designs.
- Sizes (no build made) and the Circuit question (not run).
