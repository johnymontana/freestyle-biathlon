# Work 3: feelings with causes, and belief history. Survey and design proposal

Commit read, at the start and at the end: `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a` (`/home/user/wt/p1-build2`, head of #432). No race, test, build or browser was run. No engine ran a statement, so **all Cypher here is an untested draft**.

Tags: **[code]** read in the code, file and line. **[report]** read in a report or issue. **[rows]** counted by me from race rows saved by the census experiment (tuning seeds 1 to 100, 30 frames, scripts in `p3/src/`). **[inferred]** my reasoning. Paths are under the worktree. `code.md`, `history.md`, `session.md` are the three `p3/read-*.md` reports. "The rule" is the ordinary tactic picker, `src/rivals/tactics.js`.

## Findings first

1. **Feelings change no outcome, and moving the thresholds will not fix that.** The moves they ask for are ones the rule already makes.
2. **The rule is blind to who is who.** Of 5,702 knockdowns in 1,800 control heats, 15.5% were by a crew-mate and 11.8% by a listed rival. Chance alone gives about 17% and 12.5% **[rows]**. This is the opening: let ties decide *whom* a rider attacks, spares or helps.
3. **The Two Medicine falls look like a trap in the shortcut, not a feeling.** The baked line runs 2.0 m off the middle of the last shortcut, where balance starts to drain at 2.2 m. A rider adds its own lane, up to 1.6 m, so some riders *aim* outside the safe strip, and once they fall they keep falling. The aim alone does not explain it: 60 of 755 control riders who entered fell there, and the first shortcut of Hidden Lake has the same offset with 0 falls in 336 entries **[rows]**. What starts the first fall has not been traced. A mind can learn the repeat falls, with a hold that already exists. [corrected by the checker]
4. That lesson can be the first *change of mind* that steers a rider. It is not the first belief that acts: ice and well beliefs still silence a feeling or allow `recover` (`think.js:189,205-211`), and #432's learned trees already steer, though they are strikes and not beliefs **[code]**. [corrected by the checker]

## 1. The state today

**With feelings switched off, some heats differ, but no table shows it.**
- Three courses, feelings on against off: no repeatable change in falls, overtakes or shoves **[report]** session.md section 2.
- Five courses where feelings were the only thing acting, 1,000 heats: falls +0.06 a heat [-0.05, 0.18], shoves -0.00 [-0.12, 0.11] **[report]** code.md.
- The 0.087% counts changed tactics. It is not evidence of an effect.

**Why they do so little:**

| Move asked for | What the rule already does |
|---|---|
| Shove a rival beside me | Shoves anyone beside it, at the same aggression of 0.5. `tactics.js:153` **[code]** |
| Follow a respected rider | Drafts anyone within 20 m. `tactics.js:162` **[code]** |
| Block a rival behind me | In the comparison, where no player rides: blocks the next rider behind, whoever it is, above aggression 0.4. In the game the director names *the player* as `hold` for every rider ahead of the player, so those riders block nobody else, unless leading with the player out of sight. Within 3 s of the player and in the last 20% of the course it stops changing the name. `director.js:90-110`, `tactics.js:147,165-166` **[code]** [corrected by the checker] |

- So in the comparison a grudge block is new mainly for riders 05 and 08, who are at or under 0.4, and after a mistake roll. In a game heat it is also new for every rider ahead of the player, so code.md's higher rating holds there **[inferred]**. **The comparison and the game differ here.** [corrected by the checker] The comparisons race with the director on (`compare.mjs:99`) **[code]**.
- A feeling move is dropped if the rule has chosen anything but `settle` (`intent.js:188`) **[code]**.
- No seed reaches a threshold: grudge 0.35 against 0.6, respect 0.68 against 0.7. `feelings.js:34-35`, `think.js:19-21` **[code]**

**Written and never acted on [code]:** `Crew`, `CREW`, `FEELS.trust`, `wins`, `losses`, the `Cause` nodes, every `Revision`. `mind.grudges`, `beliefHistory` and `changedMind` have no caller in the game (code.md, tables).

**A block helps its target.** The comment in `tactics.js` says it leaves the rider behind "no tow". But a blocker 2 to 16 m ahead and dead centre gives a full tow (`towShare`, `src/speed.js`) **[code]**.

## 2. The checkboxes

### (a) Rivalries act in one ordinary heat

**Where it stands.** Not done, by the maintainer's test.

| Way | What it is | Verdict |
|---|---|---|
| A1. Lower thresholds or raise seeds | Same moves, more often | No. It repeats the rule. An earlier version changed 13 times as many tactics and raised Lake McDonald falls 7% **[report]** #405 |
| A2. More weight in each turn | A feeling may override a draft or slingshot | No. It interrupts racing moves, the cause #405 gave for those falls. It also depends on a turn landing in the second or two when riders are side by side |
| **A3. A standing tie** | The graph names one feud and the riders to spare. The tie lasts for seconds and is applied each time *the rule* decides | **Recommended** |

**How A3 works.** An intent may carry `ties`: `{ kind: 'feud' | 'truce' | 'tow', rider, until, why }`. The field keeps them as it keeps holds. The rule decides 2 to 5 times a second whatever the frame rate (`policy.js`, `interval`) **[code]**. So a tie bends every decision, even if the mind spoke seconds ago. That should survive 30 frames **[inferred]**. Two things are not settled: how long `until` is, since section 3 asks the graph only when a cause is written and nothing would renew a tie that lasts seconds; and whether the old `feel()` moves stay on beside ties. If they stay, an arm with `feud` off still has grudge moves. [corrected by the checker]

*Feud* (one rival at a time):
- With several riders in reach, shove that one.
- Pass him close. The rule's slingshot swings 1.9 m out, beyond the 1.2 m reach of a shove. Against a feud target ride about 1.05 m out, just clear of the 0.9 m contact width. The rule's own shove then has its chance on the way through. **The margin is thinner than a rider can hold:** the useful strip is 0.9 to 1.2 m, and the rider's own wobble, added to a tactic's aim (`follow.js:108`), has a spread of (1 - skill) x 1.2, so 0.12 to 0.48 m for skills 0.9 to 0.6 (`policy.js:313,386`). By arithmetic a rider of skill 0.6 to 0.8 is inside the strip only a quarter to a half of the time, and one of 0.9 about four fifths; the rest is a bump or a miss **[inferred]**. [corrected by the checker] Constants: `tactics.js` `pullOut`, `race.js` `shove.across`, `heat.js` `contact.across` **[code]**
- A rider below aggression 0.5 never shoves. With the feud target in its wake it moves 1.9 m aside, so he loses the tow. This is the opposite of a block.
- No feud move with traffic beside, a known tree or ice near, on a fork, or within 120 m of one.

*Truce* (crew-mates, and allies after one fair pass):
- Do not shove or block him. If a non-mate is also in reach, shove that one, but only on the other side or nearer than the mate: Race gives a shove to the *nearest* rider on the pressed side, whoever was meant (`heat.js:494-516`) **[code]**. The same holds for a feud target. [corrected by the checker]
- This gives respect a job the rule does not already do.

**A listed rivalry counts from the start.** The threshold for a feud is a tie or a cause, not 0.6. A wrong suffered in this heat outranks a listed rivalry.

**How many pairs can meet.** Rival pairs at normal difficulty: 06-11, 07-08, 07-10, 09-12 and 05-12 **[code]** cast print. Riders 05 and 12 are also crew-mates, so truce wins there. A comparison races 8 of 9 eligible riders: about 3.1 of the other four pairs a heat. That is the comparison. A game heat has at most seven rivals beside the player (`field.js:12`): about 2.3 pairs [corrected by the checker]. With five rivals it is about 1.1, with three about 0.3 **[inferred]**, arithmetic. So also add rivalries in `docs/cast` until each eligible rider has one outside its crew. **Each added rivalry also changes the start gate:** the seed 0.35 meets `GRUDGE = 0.35`, so that pair stops trading tips (`gossip.js:16,64-65`) **[code]**. A comparison before and after the cast edit therefore changes two things; make the edit first and give it to both arms. [corrected by the checker]

**What would be noticed.**
- Table: knockdowns and shoves by tie. Control today: 0.37 knockdowns a heat between listed rivals and 0.49 between crew-mates **[rows]**. Feud should raise the first. Truce should take the second near zero. If nothing else moved, truce would save up to 0.49 falls a heat, about 7% on the census courses **[inferred]**.
- Player: two rivals keep meeting; team-mates leave each other alone.
- Do not expect places. A rider that never shoves finishes level: -0.06 places [-0.15, 0.04] **[report]** `an-contests-skeptic.md`.

**How to show it.** Arms `feud`, `truce`, `tow` and `edge` (below), each off alone, and `bare`, all off. Whole field, plus split field for place and time. Outcomes: shoves and knockdowns by tie, read from `heat.events`; falls; overtakes; finish time and place. Unpaced, 60 and 30, rules 2 and 3 (60 races as unpaced until work 2, so 30 carries the claim. The 30 cells also leave out the worker's delay, `CONTRIBUTING.md:101`, so the claim must be raced again at the cadence work 2 measures [corrected by the checker]). A feature passes if its own event count moves with an interval clear of zero in every pacing, on tuning seeds and then on held-out seeds. Emitted intents do not count.

### (b) Crew nodes and `FEELS.trust`

| Way | Verdict |
|---|---|
| B1. Remove both | Honest and cheap. Leaves crew as a flag |
| **B2. Use Crew, remove trust** | **Recommended** |
| B3. Use trust when hearing a tip | No. The gate already derives trust from failed tips (`gossip.js:98`) **[code]**. A second, stored number would compete |

- Crew can earn a reader in one query: *someone from his crew hurt someone from mine*. A `mate` flag cannot answer it, but the crew name each rival already carries in JavaScript can (`feelings.js:45`), in one filter over the kept causes. That is part 3. [corrected by the checker]
- Trust seeds at 0.8 for every mate and never changes **[code]**. Towing could read it, but it would add nothing to grudge. Remove `trust`, `wins` and `losses`. The inspector and one test (`tests/feelings.test.js:165-169`) read trust. `losses` is written by `resent`, which `tests/mind.test.js:244-256` checks and `scripts/relate/gossip.mjs:46` uses. Change those too. [corrected by the checker]
- **Noticed:** a rider goes after the crew-mate of the rider who knocked its friend down. Shown with the `feud` arm, and a second arm, `crew-feud` off, which keeps only direct wrongs.

### (c) Towing a crew-mate

Not built **[report]** code.md.

| Way | Verdict |
|---|---|
| C1. The rider behind prefers a crew-mate's wake | No. The rule already drafts anyone within 20 m |
| **C2. The rider ahead gives the tow** | **Recommended** |
| C3. Both agree to work together | No. It needs two minds to share state. Work 4, if at all |

**C2.** A crew-mate is 8 to 20 m behind (a wake ends at 20 m and fades from 16, `speed.js:102`, so 30 m gives no tow [corrected by the checker]), nobody else is between, and the rider ahead has no one to draft. It rides on the mate's line, stays tucked and does not boost. The tow ends when the mate is within 6 m, after 6 s, or 150 m before a range or a fork. It then waits 10 s. A mate who shoved this rider in this heat gets none.

- **Partly there already.** The rule's `block` is this same move: ride dead ahead of the rider behind, tucked, within 12 m. By section 1 it already gives that rider a full tow, mates included. What C2 adds is 12 to 20 m, riders at or under aggression 0.4, and no boost. A cheaper build is the existing `block` tactic aimed at the mate with boost held back. No graph query is needed: a fixed rule on the crew list gives the same race. [corrected by the checker]
- **Cost.** Boost replaces the tuck bonus, so it is worth 15 - 6 = 9 m/s of target speed to a tucked rider (`speed.js:7-8,21-22`) **[code]** [corrected by the checker]. Holding it back costs the leader time, but the boost is saved, not lost.
- **Noticed:** two crew-mates ski as a train.
- **Shown by:** seconds of tow received from a crew-mate, and the gap between mates at the finish. This needs a new counter for whose wake it is. Split field: the towed mate's time and the tower's time, reported separately.
- **Build it last.** It may cost places. If the pair gains nothing together, say so.

### (d) Belief revisions that cross the changed-mind line

**Where it stands.** Never reported. The reader exists. `mind-sample.mjs:85` calls it for one rider and prints one example **[code]**.

| Way | Verdict |
|---|---|
| D1. Only count | Meets the checkbox. History would still decide nothing |
| **D2. Count, and give one crossing a decision** | **Recommended.** The belief is "the baked line through this shortcut is safe". See (f) |
| D3. Turn hazard lanes back on so ice beliefs steer | No. Measured, no gain **[report]** `an-holds.md` section 4 |

**The count.** Take it with `edge` off, or the lesson of (f) would make the crossings it is meant to find [corrected by the checker]. Extend `mind-sample.mjs` with `--course` and `--rules`, for every rider. Report four numbers apart: a real reversal of an existing belief; a first crash (stored as "from 0", so it always counts as crossing, `history.js` `from ?? 0`); a tip; "nothing there".

**Expect** about none on courses 1 to 7, which have no ice or wells **[report]** `p2/hazards.md`, and few elsewhere. A first sighting moved a scouted belief by more than 0.15 in 0 of 1,186 cases **[report]** #380. These are counts, not effects.

### (e) The budgets of `mind.crews` and `mind.react`

**Where it stands.** Partly out of date. The test's allowance was doubled on 2026-12-22 (`tests/feelings.test.js:80-86`) **[code]**. Recent logs fit: crews at most 7.8 of 12 ms, react at most 10.0 of 24. The tightest is now `mind.restoreCauses`, 10.4 of 12 **[report]** code.md. One loaded host took 39 ms for react, which would still fail.

| Way | Verdict |
|---|---|
| E1. Raise the factor again | No. A bigger number for a busy machine is not a limit |
| **E2. Compare with a reference** | **Recommended.** Move the three timings to `tests/timing/` and judge each against a fixed Relate transaction timed in turn with it. `tests/timing/shortcut.test.js` does this, and its ratio stayed between 1.13 and 1.26 with and without load **[code]** its header |
| E3. Make the statements cheaper | Do the easy part too. Merge `mind.crews` into `mind.loadRivals`, so a mind has one seeding statement fewer. `mind.loadRivals` has no budget (`statements/mind.js:204-210`), so give the merged statement one, or the merge drops a timing check [corrected by the checker] |

Slow devices matter more. With the browser slowed four times, `mind.react` took medians of 10.1 and 6.6 ms, over a few calls **[report]** session.md section 6. Keep writes to rare events: a wrong, a fair pass, a fall in a shortcut. Fair passes are the common one, with some 60 overtakes a heat on 2.5 km **[inferred]**. If they break the 90% mark, write one only when it would change a tie.

**Shown by:** the timing file, with and without processor load. No rider notices.

### (f) Two Medicine under rules 3

**The cause.** Three facts, each new to this survey:

1. *Nearly all the extra falls are inside the last shortcut.* The mind has 50 more falls in 100 heats. 49 are balance falls there, and 42 of those are a rider's second or later fall in it **[rows]**.
2. *Fallen riders are not failing to get back. They hold their distance.* They fall 2.5 to 4.5 m out, always on the right, every 1.32 s (median) **[rows]**. That is the 0.5 s before a reset plus 0.8 s of protection (`race.js` `wipeout`) **[code]**: they fall again as soon as they can.
3. *They are aiming there.* On this fork the fast and safe baked lines sit at +2.0 m for its whole length, the show line for 86% of it. The strip is 2.2 m (`speed.js` `branch`). Each rider adds a fixed lane of up to 1.6 m and a wobble (`policy.js` `LANE_SPREAD`; `follow.js` `aim`) **[code]**. On Bowman Lake and Reynolds Creek all the falls are on the baked side too. Not everywhere: Piegan Shoulder's are on both sides, and on Mount Brown 94 to 99% are on the fast line's side while the safe line mostly runs on the other. There the fast line itself reaches +4 m, outside the strip, for 21% of the shortcut **[rows], [code]**. [corrected by the checker]

So the rider does not try to get back, which corrects code.md's account. The baked offset is not the only condition: Many Glacier and Hidden Lake have it with few or no such falls, and I did not find out why.

**Why the mind has more.** Probably luck in which riders draw a wide lane. Anything that changes the race earlier reshuffles those draws **[inferred]**. Under rules 2 the same shortcut gives the mind 24 *fewer* falls **[rows]**. It was one of 56 checks **[report]**.

**The size of the trap.** Repeat falls in shortcuts, control, rules 3 **[rows]**:

| Course | Repeat falls / all falls, 100 heats |
|---|---|
| Reynolds Creek | 783 / 1,297 (60%) |
| Bowman Lake | 412 / 795 (52%) |
| Mount Brown | 418 / 910 (46%) |
| Piegan Shoulder | 149 / 465 (32%) |
| Two Medicine | 209 / 719 (29%) |
| Many Glacier, Hidden Lake, Iceberg Lake, Josephine Bowl | 6 or fewer |

| Way | Verdict |
|---|---|
| F1. Forbid feeling moves near forks | No. In all 11 heats the race parted about 350 m earlier or more **[report]** code.md |
| F2. Correct the bake or the rule | The real repair, but it moves golden heats and the frozen control. Maintainer's choice |
| **F3. The rider learns it** | **Recommended.** Falling there, or seeing a rival fall there, flips its belief that the line is safe. It then holds the middle |

**How F3 works.** The rider starts with the belief that its baked line is safe on that fork. A balance fall there sets it to 0.1, linked to the fall. The next turn on that fork reads it and takes a `band` hold of ±1.8 m to the exit. `hold()` and `heldSteer()` already accept a fork's line, and the band moves an aim that lies outside it (`holds.js`) **[code]**. One lesson is not one write: the fall's `Seen` node must be written as well, because a turn now records only events some statement reads (`minds.js:522-523`) [corrected by the checker]. The decision lasts until a place. **It arrives late, though:** one turn sees and records the fall, the next reads it, and it acts 12 ticks later: about 0.6 s at 30 frames, against 1.3 s between falls. So expect one or two falls after the first where turns are slower **[inferred]**. The read should be a column of the turn's one read, not a second statement: only `mind.turn` and `mind.turnAhead` get the quick retry (`minds.js:461-466`) **[code]**. A course is ridden once, so the lesson serves only the rest of that shortcut and riders behind who saw the fall, until work 6 keeps it between heats. [corrected by the checker]

**Noticed.** A rider falls once or twice and then stays up, instead of seven times running. Ceiling: 29% to 60% fewer falls on those five courses, if each lesson worked at once and nothing else changed.

**Shown by.** Arm `edge` off, on those five courses plus the comparison set. None of the five is in the comparison set. There the trap is rare: without an entry band, about 3% of riders who enter on Logan Pass, 2 to 3% on Rising Wolf, 0 of 511 on Numa Woods **[report]** `an-holds.md:249-251`. So no hard mark would show the effect, and which courses judge it must be fixed first [corrected by the checker]. Outcomes: repeat falls in shortcuts, all falls, finish time and place, overtakes.

**Say plainly in the pull request:** a fixed rule, "keep within 2 m in a shortcut", would do at least as well. What the graph adds is who taught it, and in work 4 the chance to tell others.

## 3. What the graph does that plain structures would not

| Part | Honest answer |
|---|---|
| Grudge and respect numbers | A map serves |
| Is he my crew-mate? | A set serves. `social.team` is one already |
| Riders near me now | An array serves. Join it in JavaScript |
| "The edge of this shortcut threw me" | A map serves for the decision. The graph adds the reason |
| **Whose crew hurt whose** | A filter over an array serves: `social.causes` and `social.fresh` hold every cause with rider and victim, and `social.rivals` every crew (`feelings.js:42-52,85`). The query's gain is the reason it returns, and any chain longer than this one [corrected by the checker] |
| **What changed my mind, and who showed me** | Earns its place once the chain has two or more links: scouted, then seen, then fell. With tips in work 4 it can cross riders |

For a query to earn its place, it must choose, and return the path it walked as the reason. Draft of the feud choice:

```
MATCH (me:Self)-[:CREW]->(mine:Crew)<-[:CREW]-(hurt:Rival)
      <-[:HURT]-(e:Cause)<-[:BECAUSE]-(who:Rival)-[:CREW]->(theirs:Crew)<-[:CREW]-(r:Rival)
WHERE e.anger > 0 AND theirs.id <> mine.id
RETURN r.id AS target, who.id AS by, hurt.id AS victim, e.seq AS seq, e.t AS t
```

- In words: "I go after Hollis because Ilse, his team-mate, hurt mine."
- Two shorter walks sit beside it: he hurt me; he is my listed rival. The statement ranks all three and returns the best first. `who` himself needs his own branch, since a path may not use one `CREW` link twice.
- It needs one new link, `(:Cause)-[:HURT]->(victim)`. Today the victim is only a property.
- **A fixed rule over those arrays would choose the same rider.** Say so in the pull request, as for (f). [corrected by the checker]
- **It need not run every turn.** The answer changes only when a cause is written. Run it at opening and inside the record that wrote the cause, and return the rows with the commit. That costs no extra message in a race, but `recordTurn` must return the rows (`record.js:302`), the page path without a worker needs the same, and a record that fails leaves the old tie. [corrected by the checker]

## 4. The build split

**Start from #432 merged.** `minds.js`, `think.js` and `record.js` are being changed by works 1b and 4, so one piece alone touches them.

| Piece | Owns | Statements | Tests |
|---|---|---|---|
| **P1 Ties** | new `src/rivals/ties.js`; `src/rivals/intent.js` | none | new `tests/ties.test.js`; `tests/intent.test.js` |
| **P2 Feelings graph** | `src/relate/feelings.js`, `mind.js`, `inspect.js`; `statements/feelings.js`, `mind.js`, `inspect.js` | new `mind.stances`; `react`, `defendMate`, `cleanPass` gain `HURT`; `loadRivals` takes crews and listed rivals; `mind.crews` and `trust` go | `tests/feelings.test.js`, `tests/mind.test.js`, `tests/inspect.test.js`, `tests/relate-batches.test.js` (counts `CREW` links), `tests/race-client.test.js` (seeds through `crewSteps`) [corrected by the checker] |
| **P3 The lesson of the edge** | new `src/relate/edge.js`, new `statements/edge.js`; `src/rivals/perceive.js`, `src/rivals/holds.js` (one new cause, `edge`) | `mind.trustLine` (seed), `mind.lostLine` (belief, revision, link to the fall), `mind.lineAhead` (read, only on a shortcut) | new `tests/mind-edge.test.js`; `tests/holds.test.js`, `tests/perceive.test.js` |
| **P4 Measuring** | `scripts/relate/`: `comparison-plan.mjs`, `minds-runner.mjs`, `mind-measures.mjs`, `split-field.mjs`, `mind-sample.mjs`, `compare.mjs`, `effects.mjs`, new `stand-in-ties.mjs` | none | `tests/comparison-plan.test.js`, `mind-measures.test.js`, `split-field.test.js` |
| **P5 Cast and timings** (timings after P2) | `docs/cast/`, generated `src/rivals/cast.js`, new `tests/timing/feelings.test.js` | none | `tests/cast.test.js`, the timing file |
| **P6 Wiring** (after P1 to P3) | `src/relate/minds.js`, `think.js`, `record.js`, `race-host.js`; `statements/capture.js`, `scripts/relate/explore-capture.js`: a saved tape keeps the whole intent (`replay/file.js:78`), but `capture.loadIntents` copies named fields and would drop `ties` without an error [corrected by the checker] | registers the new ones | `tests/mind-loop.test.js`, `mind-record.test.js`, `race-client.test.js`, `heat-capture.test.js`, `distribution.test.js` |
| **P7 Record** | an amendment to ADR 0056, `CONTRIBUTING.md` | | `tests/adr.test.js` |

**Order that saves work.** Build P1 and P4 first, with ties and bands from a JavaScript stand-in, as work 1 did for trees. Race it on tuning seeds. Build only what moves something. **P1 and P4 alone cannot race it.** Something must keep a tie and apply it, which is `holders` in `minds.js`, and `openMinds` takes no source of ties. The existing `entry` source cannot stand in for the edge band either: `holdsFor` gives its bands no `line`, so they apply on the piste only (`think.js:47-57`, `holds.js:35`) **[code]**. So the first step is P1, P4 and the part of P6 in `minds.js` and `think.js`. [corrected by the checker]

**Switches.** `openMinds` takes `feud`, `truce`, `tow` and `edge`, each also in `perRider` so a field can be split.

**Must not change:**
- The frozen `baseline`, `v2` and `v3`. Ties are applied where the mind's inputs already enter, after the rule has made its random draws.
- A silent mind has no ties and no bands, and races exactly as its control.
- Ties, times and reasons go on the intent, so a tape replays with Relate absent. Old tapes replay the same.
- Everything stays in the lazy chunk behind `?relate=1`, out of `Glacier-Rush.html`.
- No mind reads another. The crew query uses only what this rider saw.
- Range tactics, recovery and tree holds outrank a tie.
- Predicates on row variables stay in `WHERE`. Warm new statements once at seeding.

## 5. Risks and unknowns

All on tuning seeds 1 to 100. The first three need no new graph code.

| Risk | Cheapest measurement that settles it |
|---|---|
| Listed rivals seldom come near each other | One observer over control heats: seconds a heat each pair spends within 20 m, and how often within shove reach. Three courses, 100 seeds. **Do this first** |
| **Fewer stuck riders means fewer overtakes.** Each one is passed by most of the field. Reynolds Creek has 1.6 such riders a heat **[rows]**. The mark is 95% | Stand-in band after a first fall, on the five courses, counting overtakes |
| **Truce lowers overtakes.** With a filled payoff table, 1.4 fewer shoves a rider went with 0.40 fewer passes of 8.0 **[report]** `an-contests.md`. Truce might remove about 0.5 shoves a rider, so perhaps 2% **[inferred]**. Both figures are per rider [corrected by the checker] | Stand-in truce on the five comparison courses |
| Feud passes cause bumps and falls | Stand-in feud: falls by cause, against the 5% mark |
| The band does not hold a rider at full speed or off a jump | Trace two riders from the table in session.md section 4 (seeds 29 and 75) with the band on |
| `mind.stances` is slow with 500 causes | Time it in Node on the mind that `tests/feelings.test.js` builds |
| Extra writes break the 90% mark at 4× | The frames check on the P6 branch |

**Stop rules.** If feud does not raise contact between the named pairs in the stand-in, do not build its graph part: report it and return to the design. The same goes for tow.

## 6. Questions for the maintainer

**Q1. The shortcut trap is in the baked line and the frozen policy. May a mind fix it by learning?** Evidence: section (f). The plan says to trace the falls to a feeling or recovery intent and fix it there. There is no such intent.
- *Option 1 (recommended):* the rider learns it from a fall. The control keeps the fault, so the mind will look much better on five courses. The pull request says a fixed rule matches it.
- *Option 2:* the race lane corrects the bake or the lane width. Every race improves, golden heats move, and the mind then has nothing to learn here.
- *Option 3:* option 1 now, option 2 after gate #30.

**Q2. May some rivals start the first heat with a grudge against the player?** The cast has a `stance` toward the player, and three eligible riders (06, 07, 12) are written as `rival`. Nothing reads it. It is the shortest way for a player to notice a rivalry, but it makes a first heat rougher.
- *Option 1 (recommended):* yes, at Normal and Expert, not at Relaxed.
- *Option 2:* only after the player shoves someone, as now.
- *Option 3:* leave it to work 7, with the on-screen reasons.

The seed numbers sit in `feelings.js`, since the vault holds only links. I read the permission to edit seeded feelings as covering both.

## 7. Out of scope

- **Tips, `SHOWS`, lies, who tells whom, trust in a teller.** Work 4. Keep respect at 0.65 and grudge at 0.35 where the gate expects them (`gossip.js:15-16`) **[code]**, or its audience changes silently.
- **Feelings that outlast a circuit, or a session.** Work 6.
- **Reasons on screen, and the `decisionPath` rewrite.** Work 7. Work 3 returns the path and puts it on the intent.
- **Payoffs and the shortcut trial.** Decisions 10 and 13. The band helps work 1b's stuck riders on Numa Woods, so offer it there first if 1b needs it.
- **Ice, wells and hazard lanes.** Measured, no gain.
- **Correcting the bake, the rule, the race's balance numbers or the comment on `block`.** Not this lane, unless Q1 says so.
