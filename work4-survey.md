# Work 4, the paddock earns its place: survey and design proposal

Commit read, at start and end: `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a` (`/home/user/wt/p1-build2`). Nothing was raced, tested or built.

A second agent checked this file on the same commit. What it changed is marked "[corrected by the checker]"; the evidence is in `survey-check.md`, and the first version in `survey-before-check.md`.

Tags: **[code]** read in the code, paths from the worktree, `st/` = `src/relate/statements/`. **[rep]** read in a report: RC = `p4/read-code.md`, RH = `p4/read-history.md`, RS = `p4/read-session.md`, H2 = `p1b/an-holds2.md`, H1 = `p1b/an-holds.md`. **[inf]** my inference. **[cnt]** counted with `p4/sources/reach.mjs`, which only reads the cast and seed feelings. Untagged sentences are proposals.

Words: a *mind* is one rider's private graph. The *paddock* is the public graph of the field. A *strike* is a rider hitting a tree; a *trunk* is the tree struck. *At 30* means 30 drawn frames a second.

## The proposal in five lines

1. Make the paddock carry **news of struck trees during the heat**. It is the only candidate with a large measured ceiling.
2. **Feelings decide who is told.** Friends are told anywhere, others only within shouting distance, a resented rider never. Riders pass news on, so it reaches others by a chain.
3. **Before building, race the audience rules and a real delay in the JavaScript stand-in.** Both the audience and the delay may decide how much of the 4.2 falls survives: news that needs two or more hops is slower than any delay the estimate covered. [corrected by the checker]
4. **Lies need more than a lower threshold.** Without a lie nothing in the game can be false, so `disputed` and the walk to a false tip's origin stay empty however long the paddock lives. But a lie about a tree, as first drafted here, would move no rider that looks, and the walk would change no trust. See (d). [corrected by the checker]
5. **The countdown's snow tips will probably show no effect.** Re-measure them honestly, then ask the maintainer (section 6).

## 1. The state today

**By the maintainer's test, switching the paddock off changes almost nothing.**

- The game calls one read, `offers`, in the countdown only (`src/relate/gossip.js:167`, `:130`). [code]
- A tip reaches the hearer as a belief about snow (`gossip.js:99`). Lanes round believed ice are off by default (`src/relate/minds.js:267`). A believed hazard can now only call off a grudge or respect tactic, or prompt a recovery (`src/relate/think.js:189`, `:208`). [code]
- In two heats with the default mind, tips on and off gave the same events and intents. [rep RS] A hint, not proof.

**Written and never acted on**

- All claims beyond those offered. A rider publishes up to 40 (`st/mind.js:325-338`) and offers 2 or 5 (`gossip.js:70`). [code]
- `SHARED_WITH`, `SHOWS` and `HEARD_FROM` in the paddock, and what rivals tell the player (`gossip.js:170-174`). [code]
- `FEELS.trust`: only the debug panel reads it. [rep `p3/read-code.md`]

**Four facts that shape the design**

1. **No false belief exists without a lie.** Scouting recalls only real hazard cells (`src/relate/mind.js:49-70`), with the same limits that the disproof uses (`mind.js:42-43`, `senses.js:70-72`). [code] So a claim can be doubted only if somebody lied. [inf] In an earlier study none ever was. [rep RS]
2. **No lie can happen in a first heat.** It needs a grudge above 0.8 (`gossip.js:63`); seeds stop at 0.35 (`feelings.js:35`). [code]
3. **Friends are few.** In a comparison's field of eight cast riders, a rider has 1.5 friends of 7 on average. In the game, with seven rivals and the player, it is 1.3 of 6 rivals [corrected by the checker]. Passing news on through friends alone reaches 3.0 of 7. Leaving out only resented riders reaches all 7 through others. 12% of ordered pairs are resented. [cnt] These are the feelings at the start. In the heat each clean pass a rider suffers adds 0.04 respect (`st/feelings.js`, `mind.cleanPass`), so a neutral rider passed four times by the same rival counts it as a friend at 0.65; a shove adds 0.3 grudge [code]. How many friends there are late in a heat was not counted [corrected by the checker].
4. **A rider in a fork is never given trunks** (`minds.js:704`). [code] The tree at 1669 m stands 23 m after a fork, and the whole gain of being told over seeing a mark is that tree. [rep H2]

## 2. Each checkbox

### The core: news of a struck tree (serves a, b, c)

**What it is worth.** Told at once of every strike that ended in a fall (that arm did not teach the others) [corrected by the checker], the field has 4.16 fewer falls a heat on Rising Wolf at 30 [3.78, 4.53]. Sight alone saves 0.98 to 1.12. [rep H2] The built graph at the level of sight races the stand-in's heat in 794 of 800 heats, so the stand-in is a fair model of that level [rep `p1b/an-built0.md`] [corrected by the checker]. The 4.16 is a stand-in's ceiling: no delay, no audience, no engine cost. Elsewhere it is 0.53 on Mount Brown, 0.41 on Iceberg Lake, 0.23 on Garden Wall, 0.12 on Josephine Bowl and nothing on the rest. [rep RS]

**The path of one piece of news**

1. The striker's or a witness's turn commits its record. `recordTurn` runs in the worker (`src/relate/record.js`). [code] In the same transaction, only when the record holds a strike, it reads back the public rows and the rider's feelings and returns them.
2. The page picks the candidate audience from those feelings and from who is near.
3. One paddock write adds the claim and links the listeners who do not have it yet. It returns their ids.
4. At a listener's next turn, and only if it has mail, one paddock read returns the news with its chain. One small record puts it into the listener's own graph. The turn's ordinary read then finds the trunk.
   - **Do not build it this way round.** [corrected by the checker] It puts a read and a write before the decision, inside the 12 ticks the decision has (0.13 s at the game's 90 Hz, `minds.js:37-40` [code]). One record takes 35 ms at the median and 77 ms at the 95th percentile at 4× [rep `p1b/writes.md:166`]. Deliver between turns instead: one worker message that reads the news and commits it to the listener's graph, so that the turn still sends one read. The paired transaction of the countdown (`gossip.js:92-112`) is the pattern.
5. The hold follows as for a tree it saw, and lasts until the rider is past it.

**Speed.** [corrected by the checker] With eight riders at 30, a turn comes every 0.27 s in the headless model only, where the worker answers within the draw. In a browser at 10 to 11 draws a second the gap was 1.0 s at 1× and 1.6 s at 4×; nobody has measured a browser at 30. [rep `p1b/writes.md:132`] In the headless model: half a turn for the teller (0.13), the fixed 12 ticks proposed in (b) (0.2), half a turn for the listener (0.13) and 12 ticks for the decision to act (0.2) make about 0.67 s for the first hop and about 0.33 s for each further hop. [inf] About 3.6 to 3.8 repeat falls a heat stay in reach whether riders need 1 or 2 s of notice (an estimate for news told to all at once). [rep H1] A first hop fits that range. Two or three hops plus the time to get round the tree do not, and nothing covers them. P0 must race it.

**Writes.** One paddock write per strike passed on, one small record per piece of mail. Most turns have neither. [inf] Two things are not settled: whether a rider tells once, at the moment it learns, or again to each rider that later comes within range; and how often the screen's reads (`playerBlind`, `disputed`) run. [corrected by the checker]

### (a) Every read feeds a decision or the screen

**Where it stands.** One of seven reads is called. The worker already registers all of them (`src/relate/race-host.js:45`). [code]

**Ways.** A: one small job per read, all on struck trees. B: all six on screen, which is cheap but changes no race. C: one big "advice" read each turn, which costs every turn a second read and hides which part did the work.

**Recommend A**, with this split:

| Read | Use | Kind |
|---|---|---|
| `whoKnows` | Asked about one strike: who of my audience neither knows it nor was told? It is the condition inside the `tell` write, and a read for the results card. The named read is then not called in the heat, and it sees only what riders published, not what they know [corrected by the checker] | decision: whom to tell, but by another statement |
| `tipChain` | The chain that arrives with each piece of news, and the walk to a lie's origin (d). Both are new statements (`paddock.news`, `paddock.falseOrigin`); the named read is not called [corrected by the checker] | decision and reason |
| `disputed` | A rider holding a told tree that another rider found missing lets go of it, and does not pass it on | decision |
| `playerBlind` | Live: "Three rivals know of a tree ahead. Nobody has told you." | screen |
| `crewKnowledge` | Results: "Iceline knew of the tree at 1382 m and kept it in the crew". This is after the heat, and the box asks for a live heat [corrected by the checker] | screen |
| `feudTriangles` | A caption when one of a pair attacks the rider both resent. **Not honest as it stands:** most shoves come from the frozen rule, not from the grudge, so the caption would name a cause that did not act. A use that decides: two riders who resent the same third tell each other anywhere [corrected by the checker] | screen |

The written rivalries already form 1.0 triangle a heat with eight cast riders, 0.64 in the game with seven [corrected by the checker] [cnt], but `SHOWS` needs a public act (`src/relate/paddock.js:42`) [code], so the paddock never learns of them. Load them as public at the start and set the read's limit just under 0.35. This amends ADR 0057.

**Also show the player what it is told.** A neutral rival within shouting distance tells the player too: "Wren: tree hit on the left, 140 m". Every rival starts neutral towards the player (`feelings.js:25-41`). [code]

**What would be noticed.** Fewer repeat strikes on Rising Wolf. Rivals go round a tree they never saw struck, and a caption says who told them.

**Show it.** Arm `tips` (nothing is delivered) against the full mind. For the screen: a captured heat. How often a read returned a row is a count; it shows only that the read is alive.

### (b) Alive during the heat

**Where it stands.** Built once in the countdown, then idle (`gossip.js:130`; ADR 0057: "The paddock receives no race-frame writes"). [code] A new ADR must refine that line.

**The premise is half right.** A live paddock gives longer chains. It does not by itself give disputes (section 1, fact 1). [inf]

**Ways**

- **A. Push news as it is learned.** One write per new fact, none on other turns.
- **B. Rebuild every few seconds.** Simple, but the spike took 46 ms for eight riders [rep RH], and news would be seconds old. Median time from strike to repeat is 2.4 to 3.3 s. [rep RS]
- **C. Riders read the live paddock instead of being told.** Fastest. But then feelings and trust decide nothing, and the public graph would replace the mind.
- **D. No paddock: the page carries each row from mind to mind.** [corrected by the checker] The same audience and delay give the same race. It cannot answer `disputed`, name an origin or tell the player who knows. So the arm `tips` measures telling, not the paddock, and the pull request must say so, as decision 12 does for the shortcut trial.

**Recommend A.** Details:

- Open the paddock with its riders and rivalries on the loading screen, where minds are seeded (`minds.js:307-331`), not in 16 countdown steps.
- Writes must be safe to repeat: `MERGE`, not the `CREATE` of `loadClaims` and `loadShows` (`st/paddock.js:36`, `:56`). [code]
- News may be used only from a fixed number of ticks after **the tick at which the teller's turn began** (start with 12), and who is near is judged from the places at that tick. Counting from when it was sent, or judging after the record commits, would still let the worker's speed decide the race. [corrected by the checker] The tape stores intents, so replay needs none of this (`minds.js:211-235`). [code]
- Ask for piste trunks while in a fork too, once a told one lies beyond its exit. Holds are kept by place and start to act when the rider is back on that snow (`src/rivals/holds.js:67`, `:93`). [code]
- A retold strike must keep the public identity heat and event number. Trunk keys are private to each mind. [rep RC]

**Show it.** Arm `no-retell` (first hop only) against full. The difference is what chains are worth.

### (c) What is published depends on feelings

**Where it stands.** Feelings pick who is offered 2, 5 or no claims. All 40 are public regardless (`gossip.js:60-81`). [code]

**Ways**

- **A. Audience by feeling and distance.** Friends (respect 0.65 or more) are told anywhere. (Use the feelings at the start, or a tie of crew, ally or mentor. Otherwise being overtaken four times makes a friend; see section 1, fact 3.) [corrected by the checker] Others are told only within shouting distance; start at 80 m either way. A rider sees 80 m ahead and 20 m back today (`src/rivals/perceive.js:14`) [code]. A resented rider (0.35 or more) is not told.
  - **Shouting over 80 m adds almost nothing to sight by itself.** [corrected by the checker] A rider on the piste within 80 m behind a strike already sees it (`perceive.js`, `strikesIn` with `inView`) [code]. Knowing of riders that lie at a tree within 80 m as well changed falls by +0.02 [-0.12, 0.17] [rep H2]. What A adds is friends far away, riders in a fork, and passing news back up the hill from rider to rider.
- **B. Everyone except those I resent.** Largest saving. Feelings then touch 12% of pairs, and those hear it one hop later from someone else. **So B would fail this checkbox by the maintainer's test**: with feelings off, almost nothing changes. [corrected by the checker]
- **C. Friends only.** Feelings matter most, but at most 3.0 of 7 riders ever hear.

**Recommend A, subject to the stand-in.** A player can follow it: friends by radio, strangers by shouting. It also makes chains necessary. Write the rule down before racing: take A if it saves at least 1.0 fall a heat more than sight on Rising Wolf at 30 with the interval clear of zero; otherwise take B, and say plainly that feelings then decide next to nothing, or bring it to the maintainer [corrected by the checker].

Publish only what has an audience. A claim nobody is told stays in the mind. That removes the top-40 load and most countdown writes. The price: `whoKnows`, `disputed` and `playerBlind` then miss every rider that knows and told nobody. Either these reads speak only of what was said aloud, or a rider also publishes "I know of it" without an audience. [corrected by the checker]

**What would be noticed.** A resented rider hits a tree its rival knew about.

**Show it.** Arm `feelings-flat`: every rider treats all others as neutral when it tells. This changes three things at once: who is told, how many are told, and lies, which need a grudge. Race it with lies off on both sides, and add an arm `feelings-shuffled`, with the same number of friends and resented riders but other ones, to show that it matters who they are. [corrected by the checker] Compare each rider's repeat strikes, split by how many friends it has in the field. Also a split field, half the riders deaf to news and then swapped. Only this shows places and overtakes, since in whole-field arms everybody gains.

### (d) No 'bluff' label; find the liar by walking the chain

**Where it stands.** The label is written at `gossip.js:31`, accepted at `paddock.js:57`, and returned by `tipChain` (`st/paddock.js:91`). No query starts from a failed claim. [code]

**First, lies must exist.** Two riders are aggressive enough (above 0.7), and their written rivals give 1.3 lying pairs a heat with eight cast riders, 0.95 in the game with seven [corrected by the checker]. [cnt] I propose that such a rider lies at its written grudge of 0.35, not 0.8. The maintainer has allowed tuning grudge thresholds.

**What a lie is in a race.** A tree that is not there, placed on the listener's line.

- **Such a lie moves nobody that looks.** [corrected by the checker] A rider starts to steer for a hold 60 m before the tree (`src/rivals/holds.js:19`). Every cast rider sees 70 to 100 m ahead (`senses.js:10-13`, counted over the cast). So it can see that no tree stands there before it would turn. If it is told to look only on arrival, it swerves for a tree that is plainly absent. A lie could fool a rider only where it cannot look, such as just after a fork.
- **When a liar lies is not said.** A lie on a course where no tree is ever struck would add falls there, so every judged course would have to be judged with lies on.

It must have its own identity, not the real strike's. `recordStrike` files a later true sighting under the trunk already held for that event number (`st/holds.js:32`, `:39`), so a moved copy would corrupt the truth. [code for the rule, inf for the harm]

**Ways**

- **A. Walk from the failed claim.** The rider reaches the spot and sees no tree. It publishes its doubt. A read starts at its failed claim, follows `HEARD_FROM` to the first teller, and returns the chain. The page hands the row back.
- **B. Blame the last teller** (`mind.failedTips`, today). Needs no paddock, but blames a friend who passed it on.
- **C. Keep the origin on every copy.** Cheaper, a plain field. The draft in section 3 already does this: `paddock.news` returns `origin` and `chain`, and the mind stores the chain. Then nothing is left for the walk in A to find. To keep A, the news must return the teller only. [corrected by the checker]

**Recommend A.** In the hearer's own graph, trust in the origin falls and the friend keeps its trust.

- **The trust numbers first proposed here do not work.** [corrected by the checker] They were: use `FEELS.trust` (seeds 0.25, 0.5 and 0.8, `feelings.js:49`), ignore a first teller under 0.2, take 0.1 for each failure. A direct victim is a rival (all cast rivalries are mutual [cnt]), so it drops to 0.15 and stops listening, but there the first teller is the last teller and no walk is needed. A rider who heard the lie through a friend trusts the liar at 0.5 or 0.8. After one failure it still believes it. So the walk would change nothing for the only riders it is for.
- Use instead: one lie traced to a rider is enough for the rest of the heat. The hearer keeps the names of riders found lying, and the news read leaves out chains that start with one of them.
- The survey of work 3 recommends removing `FEELS.trust` (`p3/survey.md`, part (b)). The rule above does not need it.

**What would be noticed.** A rider swerves for nothing, then ignores that liar's next warning, even through a friend. Results: "Bram's warning was false. It reached Noor through Elias." (With the first trust numbers Noor, who is neutral to Bram, would have gone on believing Bram.) [corrected by the checker]

**Show it.** Arm `no-lies`, and arm `blame-last` (way B). Expect the table to show nothing on falls: too few events. [inf] The evidence is what riders visibly did on paired seeds: the line taken at the false spot, and at the liar's next warning. If neither differs at 30, say so.

### (e) The falls result of #60

**Where it stands.** 41 falls against 54 over 20 seeds; 40 against 44 without seed 19. The no-tips arm also gained 0.7 grudge on both sides, which starts attacks. [rep RH; `scripts/relate/gossip.mjs:44-47`, `think.js:19`, code]

**Ways.** A: the same pair and feelings, with tips dropped at delivery in one arm. B: the same over a whole field, closer to play. C: the same pair with news of struck trees; Wren goes first and Tobin 20 s later, so #60's promise is tested with facts riders act on.

**Recommend all three, reported apart.** Run A on today's mind, and once with the old hazard, route and trial options on, which the old figure used. Rules 2 and 3, unpaced and at 30. Expect A to be near zero on today's mind: even perfect knowledge of the snow changed falls by -0.28 [-0.73, 0.17] against a mind steering by public prices, in the older code [corrected by the checker]. [rep RS] Whatever comes out, correct #60, #406 and #430.

### (f) Exchanges that finish in a real countdown

**Where it stands.** Never counted. A full field has 39 to 49 exchanges after 16 build steps. On slow software drawing, about 10 draws a second, between 0 and 18 finish. [rep RC] The exchange goes teller by teller, so most riders never speak. [rep RC, inf]

**Ways.** A: count, then batch by listener, so 8 steps and not about 44. B: carry on after Go, where the writes compete with the first turns. C: exchange on the loading screen, so the countdown loses its purpose.

Note that the paired headless run of #406 made 36 deliveries on seed 1, and the count over today's cast gives 39 to 49 due. The difference is not explained. [corrected by the checker]

**Recommend A.** Batching needs `mind.listen` to take several tellers, and that file (`st/mind.js`) had no owner in the build split. [corrected by the checker] Add `stats.exchanges = { due, finished, toPlayer }`. The CI browser cannot draw at 60 or 30, so measure on a small page that drives the real worker and minds from a timer at 16.7 and 33.3 ms, with no 3D. Report 1×, 4× and 6×. If question 1 ends the snow exchange, report the count once and stop.

### Measuring all of it

- Courses for the effect: Rising Wolf, Garden Wall, Mount Brown, Iceberg Lake. Name the others as "nothing to tell". The hard marks still apply on all five comparison courses, Logan Pass, Lake McDonald and Numa Woods included [corrected by the checker].
- Rules 2 and 3, unpaced and at 30. Until work 2 charges the worker's delay, a "60" run is the unpaced heat again [rep, plan file] and no separate evidence. The 30 cells charge no engine time either: the headless worker answers within the draw [rep `p1b/writes.md:132`]. All the extra calls of this design would look free. So a claim at 30 needs work 2 first, or a browser run that shows how late the news arrives. [corrected by the checker]
- Outcomes: falls, repeat strikes by tree, overtakes per km, finish time and place, first-to-last gap.
- Held-out seeds only for the final judgement, by decisions 5 and 14.
- The number of tips sent, chains built or intents marked "told" is never an effect.

## 3. What the graph does that plain data would not

**Honest answer: for one struck tree told once, a map would serve.** The stand-in is one, and shows the gain. The 4.2 falls are evidence for sharing knowledge, not for a graph.

| Question | Plain data | When a graph query earns its place |
|---|---|---|
| Trees ahead I was told of | An array | Never by itself |
| Who still needs telling | A set per strike | When the condition also spans crews, feuds and copies. Marginal |
| How did this reach me? | A pointer chain | When the walk returns the chain as the reason, and it is acted on and shown |
| Who started this lie? | A pointer chain | When it runs from a failed claim over other riders' claims and changes trust in a rider the hearer never spoke to |
| Known in my crew and nowhere else | Nested loops | A pattern over riders, claims and listeners. Yes |
| Three know, the player does not; two resent a third | Counting loops | Yes, for the same reason |
| Disputed ahead of me | Join of eight lists | Yes. 0.35 to 0.44 ms as built (#406), 0.08 ms in the first trial, against 14.7 to 18.3 ms when joined from minds in JavaScript on another host [corrected by the checker] [rep RH]. That is speed, not an effect |

The showcase claim should be narrow: **the same walk that decides also explains.** News and chain come from one query result, the hold carries the chain, and the caption prints it. **As drafted this is not true:** [corrected by the checker] the turn decides on `mind.turnAhead`, which would return a chain stored as a property. Store the way it came as links in the hearer's own graph, `(:Strike)-[:HEARD_FROM {hop}]->(:Rival)`, and let `turnAhead` walk them.

Draft of the headline read (not run; check the dialect first):

```cypher
// paddock.news  $to: the listener, $since: the last tick it read, $by: the latest it may use
MATCH (me:Rider)<-[h:SHARED_WITH]-(c:Claim)
WHERE me.id = $to AND h.tick > $since AND h.tick <= $by AND c.kind = 'tree'
MATCH path = (c)-[:HEARD_FROM*0..7]->(o:Claim)
WHERE NOT (o)-[:HEARD_FROM]->()
RETURN c.key AS key, c.heat AS heat, c.seq AS seq, c.d AS d, c.x AS x, c.struck AS struck,
       c.rider AS teller, o.rider AS origin, [n IN nodes(path) | n.rider] AS chain
ORDER BY key
```

The mind stores teller and chain on its own strike, as links and not as a list [corrected by the checker]. `mind.turnAhead` then returns them in `why`, which `holdsFor` copies to the hold's cause unchanged (`think.js:40-46`). [code]

## 4. The build split

**Before anything.** #432 must be merged: every file of P0, P2 and P3 exists in this form only on its branch. Works 1b and 3 also change `minds.js`, `think.js`, `record.js`, `race-host.js` and `comparison-plan.mjs`, so P2 and P3 cannot run beside them. [corrected by the checker]

**Order.** P0 first: it fixes the audience rule. Agree row shapes, then P1, P2, P4 and P5 side by side, then P3, then P6.

**P0. Stand-in with audience and delay.** Owns `scripts/relate/stand-in.mjs`, `scripts/relate/comparison-plan.mjs`, their tests. New levels: friends, friends plus shouting, all but resented; each with and without retelling, with a delay per hop, and with feelings shuffled. [corrected by the checker]

**P1. Public graph.** Owns `st/paddock.js`, `src/relate/paddock.js`, `tests/paddock.test.js`.
- New statements: `paddock.tell` (write), `paddock.news`, `paddock.doubt` (write), `paddock.falseOrigin`. Changed: `whoKnows`, `disputed`, `playerBlind`, `crewKnowledge` for tree claims, `loadShows` with `MERGE`.
- `publication()` stops accepting 'bluff'. A lie reads like any first-hand claim.
- Tests: a repeated tell adds nothing; a chain of three; a lie found through a friend; no row gives a lie away; 2 ms a read.

**P2. The mind's side.** Owns `st/holds.js`, `st/mind.js` (for `listen` and `publishClaims`) [corrected by the checker], `src/relate/record.js`, `src/relate/race-host.js`, `tests/mind-holds.test.js`, `tests/mind-record.test.js`.
- New: `mind.publishStrikes` (read, inside the record), `mind.doubtStrike` and `mind.distrust` (writes, only in a record). Changed: `mind.recordStrike` takes teller and chain; `mind.turnAhead` returns them, only while the rider knows the tree no better way, and skips doubted trees.
- The first three columns of `turnAhead` stay equal to `mind.turn`.

**P3. The courier.** Owns new `src/relate/news.js`, plus `src/relate/minds.js`, `src/relate/think.js`, `tests/news.test.js`, `tests/mind-trees.test.js`.
- Audience rule, outbox with retry on the next turn, mail before the decision, fixed delivery tick, `drop` for a disputed tree, the "no tree here" look, switches `tips`, `retell`, `lies`, `feelings-flat`, and a per-rider `hears`.
- Tests: tips off races exactly as the mind of work 1; the same seed gives the same heat; the tape replays without Relate, nested chain included.

**P4. Countdown.** Owns `src/relate/gossip.js`, `tests/gossip.test.js`, a new timer page under `scripts/relate/`, and the countdown part of `tests/browser/frame-budget.spec.js`. Batches by listener and counts exchanges.

**P5. Measurement.** Owns `scripts/relate/gossip.mjs`, `compare.mjs`, `split-field.mjs`, `experiment-plan.json`; takes `comparison-plan.mjs` over from P0. Passes the new switches through `minds-runner.mjs`. Fills `crashesHeard` and its neighbours, null today (`compare.mjs:191-194`). [code]

**P6. Screen and records.** Owns `src/relate/stories.js`, `src/relate/result-story.js`, a small hook in `src/main.js`, `src/relate/graph-reads.js`, `docs/gameplay.md`, a new ADR refining 0057.
- The overlay assumes the paddock is still after Go (`graph-reads.js:42`). [code]
- `src/main.js` is outside the lane. Today only #408, #409 and #432 are open, all in this lane (`gh api`). Check again first.

**Unchanged by every piece**
- `src/rivals/policy.js`, `tactics.js`, and the baseline, v2 and v3 policies.
- A silent mind races exactly as its control.
- Everything stays behind `?relate=1`, in the lazy chunk, out of `Glacier-Rush.html`.
- No relate reads another. Each statement runs on one graph; the page carries rows. The teller's news comes from its own graph, never from `heat.events`.
- Cypher only as named constants, predicates on row variables in `WHERE`, small batches.

## 5. Risks and unknowns

All on tuning seeds 1 to 100.

| Risk | Cheapest measurement |
|---|---|
| The feelings-based audience leaves too little of the 4.2 falls | P0: three rules and `heard`, Rising Wolf, rules 2 and 3, at 30 |
| Delay per hop costs more than I estimate | P0: the chosen rule at 0, 0.5 and 1.0 s a hop |
| Told riders avoid falls but lose overtakes. An older no-trees test cut them to 0.88 to 0.92 of the control; the later run held 0.996 to 1.004 [rep RS] | Same P0 heats, overtakes column, plus the split field |
| One course and three trees carry the result [rep H2] | Report by tree; add Mount Brown and Iceberg Lake |
| Rejoining riders still get no usable news | Eight traced heats with repeats at 1669 m |
| News before the decision makes turns late. The mark is under 2% at 4×; the last local check had 2 late of 294 before any of this [rep `p1b/writes.md`] [corrected by the checker] | The same browser heats: late turns, and the tick at which each piece of news could be used |
| Slow devices miss the 90% mark. A paddock write waits in the same queue as turns [rep RC] | One 4× and one 6× browser heat on Rising Wolf. Count an unfinished `tell` as an unfinished write of that turn |
| Memory grows with writes. A first heat was 9.75 MiB on the current write path [rep `p1b/writes.md`], limit 20 | One `mind-sample` heat with news on |
| Lies raise falls, or a hold dropped late swerves the rider | Arm `no-lies`, Rising Wolf, 100 seeds; one fixture heat |
| The draft walk is refused or slow | One statement on a fixture graph |
| Work 7's marks take most of the gain: telling adds 1.0 [0.73, 1.29] over marks, as a ceiling [rep H2] | P0: chosen rule with marks on |
| A disproved belief of 0.1 still stops a challenge (`think.js:189` ignores confidence) [code] | Fix, then `frozen-policies` and one paired run |

## 6. Questions for the maintainer

**1. If snow tips in the countdown change nothing over 100 clean seeds, what is the countdown exchange for?** Ask only once (e) has run.
- Evidence so far: 2 (e).
- A. Keep it as something the player hears before the start, and say it changes no race.
- B. Let riders steer by told snow again, against decision 11 and with a low ceiling.
- C. Retire it. News of struck trees takes over #60's promise.
- **Recommend C.** It removes most countdown work and leaves one clear story. Whether news of struck trees passes your test is not known until it has been raced with an audience and a delay. C also empties checkbox (f) and changes what #60 promised, so it is yours to decide. [corrected by the checker]

**2. When work 7 draws marks on struck trees, must telling still show a gain on top of marks?**
- Evidence: over marks, telling is worth at most about 1.0 fall a heat on Rising Wolf, nearly all at one tree after a fork, and almost nothing elsewhere. [rep H2, RS]
- A. Judge telling now, against sight, and only report it again in work 7.
- B. Require a gain on top of marks as well.
- C. Keep only one of the two.
- **Recommend A.** They are two ways to learn the same fact; each should be shown against a rider that has neither.

The rest (audience rule, lies, `trust`, screen) is for the orchestrator. The full list is in `survey-check.md`. [corrected by the checker]

## 7. Out of scope

- **Drawing or reading marks on trees.** Work 7, decision 15.
- **News that lasts across heats, retelling between circuit heats, an `unreliable` ranking.** #379, works 6 and 7.
- **Trees inside forks.** The mind stores piste trees only (`record.js`, `strike`). [code]
- **Steering by believed ice, wells or powder.** Decision 11.
- **Charging the worker's delay in paced runs** (work 2). **Grudge and respect tactics, towing** (work 3).
- **Better dodging at 1129 m,** where riders that knew still fell [rep H2]: a fault of the hold, not the news.
