# Work 6: recall and lasting memory. Survey and design

## 1. Outcome

- **Build lasting trees.** A rider that remembers trees from earlier heats on a course falls far less. On Rising Wolf, ten heats of memory cut falls from 11.04 to 4.81 a heat. One heat of memory cuts them to 8.35. **[run]**
- **It misses a hard mark there.** Overtakes on Rising Wolf fall to 0.926 of the control, against the 0.95 mark. Every lost overtake is a pass within 5 s of somebody's mistake; other passes are unchanged. The maintainer has to decide this (section 6).
- **Do not adopt the draft's recall, player habits or whole-mind restore.** Recall does no better than a fixed "aim for the ramp" rule. Habits changed 0 of 40 heats. The restore made riders slower on two of three courses.
- **Payoffs stay off.** A table lasting 20 heats won nothing and cost overtakes.
- **The draft would ship with learning on**, and its own comparison tool never exercised what it would ship.

I pushed nothing and changed no tracked file. The experiment scripts exist only in my scratch directory.

**Commits**

| Name here | Commit |
| --- | --- |
| `main` | `c73508c` |
| #432 | `53fa118` |
| Draft #408 | `8c2de1e` |

#432 moved to `97371ae` while I worked. I read its `minds.js` diff: it changes what happens to records that fail to write, and the stand-in's sources. I did not re-race on it.

**How the heats were raced**

- **#432 heats:** eight riders, normal difficulty, tuning seeds 1–50, 30 frames a second, rules 2 and 3 unless noted.
- **Draft heats:** rules 2, unpaced, seeds 1–50.
- **Intervals:** 95% bootstrap over paired heats.

## 2. State today

| Checkbox or claim | True? | How shown |
| --- | --- | --- |
| Rebase onto `main` | Open, and harder than it looks | **[run]** Trial merge: 7 conflicted files against `main`, 21 against #432. The worst is `minds.js` (11 hunks). Two are semantic, below |
| "Nothing on `main` carries learning between heats" | **Partly wrong** | **[read]** `circuitFeelings` carries witnessed grudges and respect between Circuit heats, in memory, through `riderMinds.remember()` (`src/main.js:992`). Beliefs, trees and payoffs are not carried |
| "`minds-runner.mjs` refuses `--learning on`" | True on #432, not on `main` | **[run]** #432 throws that error. On `main`, `compare.mjs` has no such option |
| "The game ships with learning on" | True of the draft only | **[read]** Its `main.js` creates the learning session whenever `?relate=1` has a career, with no switch |
| Restore under a real 100 ms | **Not met with real records** | **[run]** The named test took 83–91 ms for eight small records, and its limit is 100 × 6. Eight real records (70–81 KB after seven heats) added a median 438 ms in Node; 3 of 20 pairs were under 100 ms |
| Habits forced empty | True | **[read]** `validMind` rejects a record with habits |
| `PROD` statement catalogs | True, and partly on `main` already | **[run]** `main` has 6 such guards under `src/relate`; the draft adds more |
| Recall changes outcomes on a full field | Yes, but a fixed rule matches it | **[run]** Section 3 |
| Payoffs with a lasting table | Tested: no gain | **[run]** Section 3 |

**What the draft does [read]**

- **In the session:** up to 2,000 episodes a rider, searched with a vector index.
- **At the finish:** a record of up to 150 KB a rider (feelings, payoffs, scars, beliefs, revisions, 128 episodes).
- **How it is stored:** as **one JSON string on one node**. No query can look inside it, so it shows nothing a key-value store would not.

**What its comparison missed.** `compare.mjs --learning on` passes a session with no career. Only episode recall is then on, and the saved record is never loaded. #397 records one later run that used the real career code. I raced both forms.

**Two semantic merge conflicts**

- **Career schema 2 is taken.** `main` uses it for `SHOT`, the draft for `MindMemory`. Work 6 needs schema 3.
- **ADR 0059 is taken**, and the #409 draft uses 0060.

**A bug waiting in #432 for lasting trees [run].** A strike is keyed by heat number and event number. Outside a Circuit the heat number is always 1.

- I wrote a carried strike (event 7, tree at 300 m), then a new strike with the same event number at 380 m. The new tree was silently lost.
- `covers()` in `minds.js` compares event numbers only, so it has the same fault.
- It does no harm today, because nothing is carried.

## 3. What a player or a table would notice

### Lasting trees: yes

The rows went into each rider's real graph through #432's own `strike` statement, and the race read them with its own `mind.turnAhead`. "Off" is #432's mind, which learns within the heat only. "Ten heats" merges what the rider learned in ten separate earlier heats.

| Course | Falls, off | One earlier heat, on − off | Ten earlier heats, on − off | Overtakes at ten, against control |
| --- | ---: | --- | --- | ---: |
| Rising Wolf | 11.04 | −2.69 [−3.2, −2.2] | −6.23 [−6.8, −5.7] | **0.926** |
| Mount Brown | 8.37 | −0.24 [−0.5, 0.0]* | −0.97 [−1.3, −0.6] | 1.002 |
| Iceberg Lake | 4.59 | −0.16 [−0.3, −0.1]* | −0.82 [−1.0, −0.6] | 1.003 |
| Garden Wall | 3.56 | −0.02 [−0.2, 0.2]* | −0.64 [−0.9, −0.4] | 1.007 |

n = 100 pairs; * = 50 pairs, rules 3 only.

- **Finish time:** with ten heats of memory, Rising Wolf riders finish 1.9 s sooner than with it off.
- **Second heat of a course:** clear on Rising Wolf, small on Mount Brown and Iceberg Lake, nothing on Garden Wall.
- **No effect expected** on the seven courses with no tree a rider can hit.

**Real careers [run].** I raced ten careers of ten heats in a row on Rising Wolf, each rider carrying its own graph's trees.

| Heats of the career | Pairs | Falls, on − off |
| --- | ---: | --- |
| 1 | 10 | 0; all 10 identical, as they must be |
| 2–3 | 20 | −3.6 [−4.6, −2.5] |
| 8–10 | 30 | −5.7 [−6.8, −4.7] |

A Circuit event is three heats on one course **[read]**, so a player would meet this in the semi-final and final.

**The overtakes miss, Rising Wolf, n = 100**

| | Falls | Overtakes | Overtakes not within 5 s of a mistake |
| --- | ---: | ---: | ---: |
| Control | 12.53 | 69.4 | 46.3 |
| #432, no lasting trees | 11.04 | 68.8 | 46.3 |
| Three heats of trees | 5.90 | 65.6 (0.946) | 46.9 |
| Ten heats, only trees it struck itself | 5.35 | 64.9 (0.936) | 47.2 |
| Ten heats, all trees | 4.81 | 64.2 (0.926) | 46.8 |

Forgetting sooner, or keeping only a rider's own strikes, does not reach 0.95 either.

### Recall: no better than a fixed rule

Of the recalled moves, 87% to 99% were `jump`: line up with the ramp ahead. I replaced the vector query with a constant "jump when a ramp is in view".

| | Rising Wolf falls | Rising Wolf overtakes | Logan Pass falls |
| --- | --- | --- | --- |
| Recall − off | −1.68 [−2.4, −0.9] | −8.3 [−13.3, −3.3] | −0.24 [−0.9, 0.4] |
| Fixed rule − off | −2.30 [−3.3, −1.3] | −10.7 [−15.3, −6.0] | −0.16 [−0.8, 0.5] |
| Recall − fixed rule | +0.62 [−0.3, 1.5] | +2.4 [−2.1, 7.1] | −0.08 [−0.4, 0.2] |

- The draft's own two-rider demonstration does reproduce: falls went from 16 to 12 with learning, and from 15 to 23 without.
- It does not show that remembering was needed.

### The draft's whole saved mind: harmful

| Whole saved mind − off | Logan Pass | Lake McDonald | Rising Wolf |
| --- | --- | --- | --- |
| Shortcuts a heat | −1.4 | −4.5 | −0.5 |
| Finish time | +1.0 s | +2.0 s | −1.0 s |

- Refusals of a shortcut (`piste`) rose from none to 57 a heat on Logan Pass, and from none to 26 on Lake McDonald.
- **[inferred]** Carried beliefs make the old shortcut trial refuse. That trial is off in #432, but the case shows why each carried part needs its own on-against-off arm.

### Player habits: no effect

- A scripted average player and seven rivals raced 40 heats of Rising Wolf, with habits on and off.
- Rivals held habits in every heat, one habit intent was issued, and **40 of 40 heats were identical**.
- Saving habits would save something with no effect. Issue #205 is where they could earn one.

### Payoffs: keep off

I pooled 200 pairs: Rising Wolf under both rule sets, Logan Pass and Lake McDonald under rules 3. The lasting table covered 20 earlier heats and lost a tenth a heat.

| | Falls | Overtakes | Finish |
| --- | --- | --- | --- |
| Lasting table − payoffs off | −0.08 [−0.5, 0.3] | **−1.9 [−3.7, −0.1]** | −0.15 s [−0.37, 0.06] |
| Lasting table − one-heat table | +0.03 [−0.4, 0.4] | −1.4 [−3.1, 0.3] | +0.06 s [−0.1, 0.3] |

- Payoff moves rose from 20 to 70 a heat, so the table was in use.
- I used `mind.rank` with the JavaScript scorer, not `mind.choice`. #432 has a test that compares the two, and it passes.

### What only the graph gives

- **Avoiding a remembered tree:** a plain list per rider would race the same.
- **What the graph adds:** the reason comes back with the answer (whose strike, how the rider knows, which heat), from the query that found the tree. It can also answer questions across riders, such as whose crash taught whom. Claim no more than that.

### Costs

| Cost | Figure |
| --- | --- |
| All JavaScript, #432 | 578.7 of 581.6 KiB: **2.9 KiB left** |
| All JavaScript, the draft | 4.6 KiB more than its own base |
| `mind.turnAhead` over lasting trees (limit 1 ms) | median 0.55–0.70 ms; p95 1.4–4.8 ms over two runs |
| Seeding eight minds with trees | 28–37 ms in all |
| Rising Wolf trees after 50 heats, 12 riders | 82 nodes and 214 relationships in the career graph |

Times are from Node on this machine. I did not measure the frame budget or WebAssembly memory.

## 4. The design in pieces

**Principle:** keep trees in the career as nodes and relationships, never as a JSON string. Add another kind of memory only after its own arm shows an effect.

| Piece | Files | Builds | Tests | Must not change | Shows it works |
| --- | --- | --- | --- | --- | --- |
| **A. Career graph** | `career-shape.js`, `career-write.js`, `career-slot.js`, `career.js`, `rows.js`, `statements/career.js` | Schema 3: `(:Rider)-[:LEARNED {how}]->(:Strike)-[:AT]->(:Trunk)`, and `(:Strike)-[:BY]->(:Rider)`. One link per rider and tree. Written with the result in one transaction | Migration from schemas 1 and 2, backup and restore, forgetting one rider or all, 500 rows a call | Existing career rows, the single writer, backup limits | Node and link counts after 50 heats |
| **B. Trees in a mind** | new `lasting.js` and `statements/lasting.js`; `record.js`, `mind.js` | One seeding statement. Strikes keyed by a heat number that never repeats | The collision above as a regression test; a carried tree is avoided on the first turn | `mind.turnAhead` columns, v2 and v3 | Graph heats equal a plain-list stand-in, event for event |
| **C. Session** | new `lasting-session.js`; `minds.js`, `race-host.js`, `main.js` | Load within 100 ms or start fresh; save at the finish; `covers()` compares heat and event | Late load, restart during a save, failed save, forget during a heat, replay without Relate | A silent mind equals its control | First heats identical on and off |
| **D. Measurement** | `compare.mjs`, `minds-runner.mjs`, `mind-measures.mjs`, `comparison-plan.mjs` | `--learning on` races **careers of 3 and 10 heats**, in parallel by career. Reports by heat number, and overtakes with and without those after a mistake | Same result for any worker count | Existing arms | Heat 1 shows zero difference |
| **E. What the player sees** | `career-settings.js`, results or line-up card | "Forget this rival"; one line such as "Five rivals learned a tree from your crash" | Text comes from the query's row; 360 px view | Offline file | Screenshot |
| **F. One catalog** | `statements/mind.js`, `race-host.js`, new `statements/tools/` | Tool-only statements in files the game never imports; no `PROD` guards | Distribution test; every shipped statement is registered | Statement names | `pnpm size` |
| **G. Browser timing** | `tests/browser/` | Real start time with eight saved minds, no ×6 factor | Its own serial job | – | Median and worst added time under 100 ms |

**From the draft**

- **Keep:** the save queue and ordering in `career-slot.js`, the forget flow and its race-condition tests, the rule never to overwrite a memory that was not read, and the statements chunk split.
- **Redo:** storage, the seed path and `learning.mjs`.
- **Leave out:** `episodes.js`, `shadow.js`, `mind-memory.js`, `mind-record.js` and the recall branch of `think.js`.

Start a new branch from `main` after #432 and copy these parts over. I do not recommend merging the draft: 11 of the hunks are in the file #432 rewrote. This departs from decision 2's wording, so section 6 asks about it.

### Showcase Cypher

In the race, the existing `mind.turnAhead` needs no change; its `heat` value now names an earlier heat. Across riders, in the career graph:

```cypher
MATCH (who:Rider)<-[:BY]-(s:Strike)-[:AT]->(t:Trunk) WHERE t.run = $run
MATCH (s)<-[k:LEARNED]-(r:Rider) WHERE r <> who AND k.how = 'saw'
RETURN who.name AS teacher, count(DISTINCT t) AS trees, collect(DISTINCT r.name) AS taught
ORDER BY size(taught) DESC, trees DESC, teacher LIMIT 3
```

- **[run]** On trees learned in real Rising Wolf heats it named a top teacher with five trees and eight riders taught (23 heats loaded). With 50 heats loaded it took a median 1.2–1.9 ms in Node.
- For the pull request, time 60 warm reads in the career worker in Chromium after a 50-heat career, and give median and p95.

## 5. Order and dependencies

1. **D and F first**, once #432 merges. D also settles how the marks are read.
2. **A and B side by side**, then **C**, then **E and G**.
3. **Before any held-out seed**, repeat my tables on the merged code.

| Earlier work | What work 6 needs from it |
| --- | --- |
| 1 (#432) | Everything: trees, holds, one record a turn. **Required** |
| 1b | Overlaps in `minds.js` and `think.js`; land it before C |
| 1c | Moves the baked lines, so tree strikes and every figure here change. Re-measure |
| 2 | Realistic pacing and the slow-device column. Required to judge the marks |
| 3 | Decides which feelings are worth carrying. Not needed for trees |
| 4 | Adds `told` as a way to know a tree. A should accept it from the start |

No open pull request outside this lane changes these files. #408, #409 and #432 all change `src/main.js`.

## 6. Questions for the maintainer

**1. How should the overtakes mark treat passes gained because somebody fell?** With lasting trees, Rising Wolf reads 0.926 on all overtakes and 1.01 on those not within 5 s of a mistake.
- (a) For this feature, judge overtakes outside mistakes, and report the full count beside it. **Recommended:** fewer crashes are the point of the feature, and real passing does not drop.
- (b) Keep the mark as written. Lasting trees then cannot ship on Rising Wolf in any form I tried.
- (c) Exempt Rising Wolf only.

**2. How good may a returning field become?** After about eight heats on Rising Wolf, rivals fall under half as often and finish about 2 s sooner.
- (a) At Normal and Expert, riders remember for good. At Relaxed they learn within the heat only. **Recommended:** it matches decision 20 and protects new players.
- (b) All levels remember.
- (c) Memory lasts for one Circuit event only. That still shows an effect in heats 2 and 3.

**3. May work 6 drop recall, habits and the whole saved mind?** Decision 2 says to adopt the draft's code.
- (a) Drop them, leave #61's recall open with these figures, and move habits to #205. **Recommended.**
- (b) Ship recall and say plainly that a fixed rule matches it. It also lowers Rising Wolf overtakes to 0.87 of the same mind without it.
- (c) Redesign what an episode rewards first. That is new research, not adoption.

## 7. What would make this wrong

| Risk | Cheapest check |
| --- | --- |
| The line fix (1c) removes most tree strikes | Re-run off against ten heats on Rising Wolf, 50 seeds, on the 1c branch |
| Any extra steering helps, not the memory | An arm with the same number of trees at wrong places. **Not run; do this first** |
| Slow devices load too late or lose saves | Work 2's 4× column, plus piece G |
| Players rarely repeat a course | Count repeats in real careers; the three-heat Circuit is the floor |
| Recall fails only because of its rewards | Drop the `land` and `rush` rewards and race 50 seeds against the fixed rule |

## 8. Not verified

- **Browser:** no start time, frame cost, storage or screenshot was checked, and WebAssembly memory with lasting trees was not measured.
- **Pacing:** lasting trees and payoffs were raced only at 30, not unpaced. The draft was raced only unpaced and under rules 2.
- **Merged code:** none exists. My rows were loaded by script after each mind opened, not through a career store.
- **Payoffs:** not raced under rules 2 on Logan Pass or Lake McDonald, nor on Garden Wall or Numa Woods.
- **Habits:** one course and one scripted player level.
- **Cause of the lost shortcuts** in the draft's whole restore: inferred, not isolated.
- **Test failure:** in one run of four draft test files together, 2 of 28 failed, including "the nearest fifteen vote…" in `tests/learning.test.js`. That file then passed three times alone. I did not capture the reason; it may be a timing limit under load.
- **Full suites:** I did not run `pnpm test`. I ran `pnpm build`, `pnpm offline` and the size check on `main`, #432 and the draft; all passed.
