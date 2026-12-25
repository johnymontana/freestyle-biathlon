# Proposal: what the rider learned decides

One of four independent proposals for package 1 of issue #430. No simulation was run for it.

**Labels.** [run] is my own script over saved rows. [read] names the report or file. [estimate] is a judgement.
Scripts are in `<scratch>/p1b/design/work-learned/`. `HZ` is
`<scratch>/p1b/hz/out`. Unless a line says otherwise, a figure comes from **tuning seeds**
(1 to 40 for the hazards rows, 1 to 20 or 1 to 40 for the contests rows, 1 to 100 for the paired rows).
Code is named as `file:line` in `<worktrees>/p1-writes` at `9886727`.
"r2" and "r3" are rules 2 and rules 3. A bracket after a figure is a 95% interval.

**Unverified evidence I rest on.** The hazards study has data and tables but no finished report. The contests report is
nearly final, but its "Not verified" section is still empty. Section 11 lists what would overturn this proposal.

## 1. The idea in ten lines

1. When a rider hits a tree, everyone behind sees it, and the hole stays in the snow. Riders remember that place.
2. The next rider's private map gets dearer at that place, by what a fall costs and how likely it looks. Its route bends.
3. The rider goes round the hole on the side its route chose, and keeps to that until it is past, even in the air.
4. A rider who has seen nothing goes where the rule goes. Nobody plans on ice or public prices any more.
5. The shortcut trial stops asking "is it icy in there?" It asks "how do I get in?", and tries each way in the graph.
6. So a rider who would land from a jump right on top of the fork moves across early and gets in.
7. How often a way worked for this rider changes the answer next time. In one heat there is mostly one try, so this is a small part.
8. Payoffs are chosen by the query, in the decision itself, from what the rider tried and what it watched others try.
9. Within one heat I expect the map to show clearly on Rising Wolf, the trial on Logan Pass and Rising Wolf, and the payoffs not to show.
10. Between heats, the same three lessons carry over. That is where most of the learned gain is, and it belongs to the comparison with learning on.

## 2. Mechanism, per feature

### 2.0 What is wrong with what riders learn today

The present map learns the wrong things. All [read], `p1b/hz/` tables, seeds 1-40 control and 1-20 mind:

- **Ice does no harm.** Falls within 2 s of crossing ice go from 0.0091 to 0.0084 a crossing when the ice is taken away. The map
  charges ice at up to double (`src/relate/pricing.js:9`).
- **Wells only stand beside trees.** Removing wells from the physics does not reduce falls. Removing trees removes 9.45 falls a heat on Rising Wolf r3.
- **Perfect snow knowledge adds nothing.** It changes falls by -0.28 [-0.73, +0.17] against public prices alone.
- **What hurts is ignored.** `crash` accepts only balance falls (`src/relate/minds.js:75`), and the comment above it says so.
  Tree falls never reach the mind.

So "make knowledge count for more" cannot work with this knowledge. The lesson has to be about something that knocks riders down.

### 2.1 The map: trouble spots

**The lesson.** A *trouble spot* is a place on the piste where a rider hit a tree. A mind learns one in four ways:

| How | Source value | From what | When it can happen |
|---|---|---|---|
| It hit the tree itself | `crashed` | its own `fall` event with cause `tree` | rarely matters in a heat: 0.03 of 5.15 repeat falls a heat are the same rider [run] |
| It saw it happen | `saw` | another rider's fall within 80 m ahead or 20 m behind, on the same snow (`VIEW`, `src/rivals/perceive.js`) | in the heat |
| It saw the mark | `saw` | the hole left by an earlier fall in this heat, when it comes within 80 m ahead on the same snow | in the heat |
| It was told | `told` | gate gossip, trust-weighted (`src/relate/gossip.js:86`) | from the second heat on |

The mark is new. It is computed from `heat.events`, which holds only what has happened in this heat. It never reads the tree list.
A rider therefore cannot know of a tree nobody has hit. The mark uses the same view distance as a witnessed fall, so a rider sees nothing it could not have seen.

**What the graph holds.** One more belief kind, using the present shape so that revisions, gossip and disproof keep working:

```
(:Belief {key:'trouble@<spot>', kind:'trouble', run, st, lane, d, x, conf, hits, clean, source, t})-[:ABOUT]->(:Spot)
(:Belief)-[:HEARD_FROM]->(:Rival)      // if told
(:Belief)-[:VICTIM]->(:Rival)          // who fell there; the "why" for a story or an inspector
(:MCell {..., trouble})                // seconds, added to the price of the cell the spot blocks
```

`d` and `x` are the logged place of the fall in metres. That is close enough to steer by: the median distance from the trunk is 0.33 m
across and 0.3 m along, and the ninth decile 0.67 m and 0.6 m [run, `spots.py`, `where.py`, Rising Wolf r3].
Falls within 3 m along and 1.5 m across of a known spot add to its `hits` instead of making a new one.

**The price is in seconds, not a multiplier.** The price added to a blocked cell is

```
conf x hits / (hits + clean + 1) x (seconds a fall costs)
```

- *Seconds a fall costs* is `wipeout.recovery`, 1.6 s (`src/race.js:166`), a public rule of the game. It is a low figure: removing all trees
  gives 2.78 s a rider for 9.45 falls over eight riders, about 2.4 s a fall [run, `repeat.py`].
- *hits and clean* are counts: falls known there, and the rider's own clean passes within 2.2 m. In the first heat `clean` is almost always 0.
- *Moving across* costs 0.048 s a metre in the map's own price (`src/relate/map.js:117`). Going round costs at most 4.4 m, so about 0.2 s.

The route therefore goes round when the chance of a fall is above about 13%. **No threshold is set by hand**; it follows from two prices the map already holds.
On Rising Wolf, of the riders still to come after a first hit, at least 17% also hit that trunk (counting all seven others as still to come, so the true
share is higher) [run, `spots.py`]. On Garden Wall it is at least 3%. After one hit the formula says 50%. That is too high for Garden Wall, where some riders will
go round for nothing, at up to 0.2 s each. `clean` corrects it over several heats, not in one. I accept that and say so.

**Which statement decides.** `map.replan` (`src/relate/statements/map.js`, the shortest route over the rider's own priced piste). It is the present statement.
What changes is what moves it. With no trouble spot ahead it is not called at all, and the rider asks for no lane.

**When it runs in a turn.**

1. `turn` takes its snapshot. New: `marksIn(heat.events, race, state.known)` returns the marks in view that this mind has not recorded. It is plain JavaScript over events.
2. The decision is read (`mind.turn`) and the intent is made from what the graph held before this turn, as now.
3. The record is written in one transaction. New part: `trouble`, written and priced by one statement, `mind.trouble`.
4. If the mind holds a trouble spot within the next 200 m, and that set has changed or the rider has moved more than one lane since the last plan, `map.replan` runs.
   Today it runs every second whatever the rider knows (`minds.js:594`).
5. The next turn turns the route into an intent.

Steps 1 to 5 take two turns and the 12-tick lag: about 0.4 s unpaced and 0.5 s at 30 fps [estimate from 5 turns a second, and 0.83 to 0.85 of them at 30 fps, read in `design-inputs.md`].
At 28 m/s that is 14 m of the 80 m view. The control-side test below started its move at most 60 m out.

**What comes out.** A new kind of intent on a second channel, the *course channel*:

```
{ reason: 'trouble', round: [{ d, x, side }, ...up to 3], until: d of the last spot }
```

`side` is the side of the spot on which the planned route passes. A spot the route runs through gives no entry. Neither does a spot whose lesson
added nothing to the price, so a route that merely happens to pass beside it moves nobody.
The list holds up to three because spots can be close together (1654 m and 1669 m on Rising Wolf), closer than two turns apart.

**How long it lives.** Until the rider passes the spot, however long that takes and however few turns it gets. A later turn may add spots. It may not flip the side
of a spot closer than 1.6 seconds' travel. This is what makes the effect survive sparse turns: one decision, made once, is enough.

**How the policy acts on it.** A wrapper in `src/rivals/minded.js`, outside the frozen policy. `minded()` returns a drive that calls the inner drive first and then:

```js
const drive = (rider, heat, dt) => {
  inner(rider, heat, dt)
  const r = rider.race
  const spot = mind.round?.(rider, heat)          // nearest live entry within clamp(1.6 * speed, 20, 60) m, or null
  if (!spot || r.line || r.phase !== 'ski' || inRunIn(r)) { last = rider.input.steer; return }
  const at = spot.x + spot.side * CLEAR           // CLEAR = 2.2 m
  const go = pursue(r, at, Math.max(6, spot.d - r.d))
  const want = spot.side > 0 ? Math.max(rider.input.steer, go) : Math.min(rider.input.steer, go)
  last = rider.input.steer = clamp(want, last - slew, last + slew)
}
```

- It is one-sided. A rider already passing clear on that side is not touched. Its tactic, draft or pass carries on.
- It has the last word over gates and fork approaches, and it works in the air. That matters: 46% of tree falls come within 2 s of being airborne, and a further large
  part on the approach to a fork or just after one, where the policy overrides lanes [read, hazards tables].
  Today's lane intent is ignored in all three places (`src/rivals/follow.js:82`, `:112`, `:119`).
- `pursue`, `CUT` and `SLEW` come from `follow.js` (add `export`; no behaviour changes). The physics steers a rider in the air already (`src/ski-contact.js`, `ride`).
- With no live entry the wrapper changes nothing and draws nothing, so a silent mind races exactly as its control.
- 2.2 m, 1.6 s and the 20 to 60 m bounds are the settings the saved experiment used. I did not tune them, and the builder must not either.

**What stops.** `steer()` (`src/relate/think.js:44-84`) loses both its outputs: the `map` lane from public prices and the `hazard` lane from ice and wells.
Ice and wells are still seen and recorded, because later packages show beliefs, but `effect` in `pricing.js:9` drops them.
The price of powder and good lines stays in the map, so it still helps choose the side.

**What stays in JavaScript, and why.** Which marks are in view (perception must be the same with a tape and must not need an engine). The per-tick steering
(it runs 90 times a second). Holding an intent until its place is passed (the tape replays it with Relate absent). The choice itself is in the graph.

**Files.** `src/rivals/perceive.js` (add `cause` and `x` to a witnessed fall; add `marksIn`), `src/relate/minds.js` (`crash` at :75, `crashes` at :639, `turn` at :504, `holders` at :83),
`src/relate/record.js` (kind list :16, a `trouble` part, `hasWork`, `observations`), `src/relate/pricing.js`, `src/relate/statements/mind.js` and `record.js` (`mind.trouble`),
`src/relate/statements/map.js` (`map.reprice` adds `+ coalesce(c.trouble, 0)`), `src/relate/think.js`, `src/rivals/intent.js`, `src/rivals/minded.js`, new `src/rivals/round.js`.

Draft of the new statement (to be profiled by the builder):

```cypher
// mind.trouble   $spots: [{key, spot, station, lane, d, x, conf, source, victim, cell}]
UNWIND $spots AS f
MERGE (s:Spot {key: f.spot}) ON CREATE SET s.run = $run, s.station = f.station, s.lane = f.lane
MERGE (b:Belief {key: f.key})
  ON CREATE SET b.kind = 'trouble', b.run = $run, b.st = f.station, b.lane = f.lane,
                b.d = f.d, b.x = f.x, b.hits = 0, b.clean = 0, b.conf = 0
SET b.hits = b.hits + 1, b.t = $t, b.source = f.source,
    b.conf = CASE WHEN f.conf > b.conf THEN f.conf ELSE b.conf END
MERGE (b)-[:ABOUT]->(s)
WITH b, f
OPTIONAL MATCH (r:Rival) WHERE r.id = f.victim
FOREACH (_ IN CASE WHEN r IS NULL THEN [] ELSE [1] END | MERGE (b)-[:VICTIM]->(r))
WITH b, f, b.conf * b.hits / (b.hits + b.clean + 1.0) * $fall AS secs
MATCH (c:MCell) WHERE c.id = f.cell
SET c.trouble = CASE WHEN secs > coalesce(c.trouble, 0) THEN secs ELSE c.trouble END
WITH c, b MATCH (c)<-[e:MGLIDE]-()
SET ...the same price expression as map.reprice, plus c.trouble
RETURN b.key AS key, b.hits AS hits, b.conf AS conf
```

### 2.2 The trial: try each way in

**What the trial gets wrong.** [read, `p1b/an-contests.md` section 6 and 8, seeds 1-20 and 1-40, r3]

- It vetoes on ice, and its prediction runs backwards: r = -0.12 with the real saving. Every group it told to stay would have saved time by going.
- Riders it holds back lose 1.57 s [1.19, 1.96] and 0.52 places.
- Perfect hindsight about *whether* to go would add 0.17 s on average. There is nothing to win there.
- *How to get in* is worth a lot. On Logan Pass, Rising Wolf and Numa Woods, 21 to 25% of riders get in today. With an early move that no tactic can pull back, 73 to 99% do.

**Why riders miss, and how a rider can know it.** They land from the jump before the fork about 15 m from the entrance, too far across [read, same report, section 7].
I checked whether the public course map shows that. It does. This is the distance from the last jump to the entrance against today's entry rate, for the 15 forks in the contests study [run, `node runway.mjs`; rates read from its section 5]:

| Last jump to entrance | Forks | Get in today |
|---|---|---|
| 82 to 125 m | nine | 20, 91, 21, 21, 25, 23, 48, 64, 68% |
| 134 to 188 m | six | 96, 90, 96, 100, 100, 94% |

One fork breaks the pattern (Hidden Lake 2, 98 m, 91%). A jump and a signed fork are both on the course map every rider starts with.
How far *this rider* flies is not. That is the part to learn.

**What the graph holds.**

```
(:Self {flight, flights})                                   // metres this rider's flights cover, and how many it has measured
(:Way {name:'late'|'early'|'stay'})
(:Try {key: run+fork+way, tries, got})-[:BY]->(:Way)        // this rider's own attempts, by fork; 'told' ones carry HEARD_FROM
(:CutCell)..., (:MCell)...                                  // the present staged shortcut (map.loadCut)
```

- `flight` is learned. The mind measures each flight from its own take-off and landing. The starting value, with weight 1, is the rider's take-off speed times the
  jump's hang time from the race's own jump table, that is, what its training would tell it. By the first fork no rider has measured one. By the second, it has two or three.
- `Try` holds what happened: a rider that meant to go in and did, or did not.

**Which statement decides.** `mind.wayIn`, inside the transaction that is rolled back. For each way it stages the price of the entrance edge, asks for the shortest route,
and the cheapest route is the answer. First row is the choice:

1. Metres of snow the rider needs to get across: `|6.5 x side - x| x speed / 13` (13 m/s is the policy's own cut speed, `follow.js:17`).
2. Metres it will have: *late* has the snow between landing and the entrance, `gap - flight`; *early* also has the snow before the jump.
3. The chance of getting in, by way: the share of the needed snow it has, held to 0..1, then pulled towards its own record: `(2 x share + got) / (2 + tries)`.
4. The price of the entrance: `chance x fork + (1 - chance) x piste + the cost of moving across early`, in seconds. The fork's dry time is the present public figure (`map.js:59`).
5. A fall this rider has had inside this fork adds `wipeout.recovery x falls / (tries + 1)`. Ice adds nothing.

The transaction still ends in a rollback, so the feature is still "try it on the graph and take it back". It now tries three things and can say *go this way*.

**When.** Once per approach, on the first turn with 175 m or less to the entrance (today 78 m, `shortcut.js:25`), and its result is applied on that turn, not the next.
From 200 m riders miss gates (0.07 to 0.14 a rider); from 150 or 175 m they do not [read, contests section 7].
At 30 fps a request made at 200 m arrived with 174 m or more to go for half the riders and 168 m for nine in ten [read, section 7], so one made at 175 m should arrive near 150 m, which is the best setting found.

**What comes out.** On the course channel: `{ reason: 'shortcut', fork: i, at: 6.5 x side, until: fork.enter }`. It lives until the entrance.
*Late* gives no intent: the rule already does that. *Stay* gives the present `piste` veto, and I expect it almost never.

**How the policy acts on it.** `holders.inputs` (`minds.js:102`) returns the rider's present tactic with its aim replaced:
`{ name: prior.name, inputs: { ...prior.inputs, aim: { at } } }`. This is the pattern the veto uses today at `minds.js:129`, and the pattern the contests study raced.
The tuck, boost and shove of the tactic stay. Gates still override it. A `trouble` entry has the last word over both.

**Files.** `src/relate/shortcut.js`, `src/relate/statements/shortcut.js`, `src/relate/minds.js` (:547, :600), `src/relate/record.js` (`flight` and `tried` parts), `src/rivals/intent.js`.

### 2.3 The payoffs: chosen in the query, from more evidence

**What changes.**

1. `mind.choice` (`src/relate/statements/learn.js`, already on the branch) is called with this turn's contest, beside `mind.turn`. Its first row is the choice.
   `rank` after the turn, and the check that last turn's contest still holds (`minds.js:548-555`), go away.
2. A rider also learns from contests it *watched*: a shove or a pass on the same snow within view, scored the same way after the same delay, with half the weight of its own.
   Today a rider ends a heat with about 1.8 rows holding two or more samples [read, contests study].
3. The table first asks "does this move pay here?", for all rivals together, and adds the rival's own row only as it fills: `mean = (n x own + 2 x everyone) / (n + 2)`.
   The opponent-by-tactic pattern in the race today is at chance level (0.25% against 0.20%), while the tactics themselves do differ [read, contests study].
4. The situation gains one value that has structure: *the other rider is in the air or has just landed*. 97% of knockdowns hit such a rider [read, hazards anatomy].

**What comes out.** The present `payoff` intents (`src/rivals/learn.js`, `chosenIntent`), with the present 0.5 s life and the same executor checks.

**Honest expectation.** This makes the payoffs timely and better informed. It does not give them something to win. See sections 3 and 4.

## 3. Why it will show

### 3.1 Map

**Headroom, from an experiment that is close to this mechanism.** The hazards data has v3 riders, no minds, who steer round trunks with the last word. Seeds 1-40, r3, arm minus control [run, `python3 -I repeat.py HZ`]:

| Which trunks a rider knows | Rising Wolf falls | Overtakes ratio | Mean finish (s) | Garden Wall falls | Numa Woods falls |
|---|---|---|---|---|---|
| hit while it was up to 120 m behind ("saw") | -2.00 [-2.56, -1.44] | 1.011 | -0.56 [-0.84, -0.29] | -0.10 [-0.24, 0.04] | 0.00 |
| hit by anyone earlier in this heat ("heard") | **-4.15 [-4.80, -3.50]** | **1.013** | -1.13 [-1.45, -0.81] | -0.23 [-0.39, -0.06] | 0.00 |
| every trunk in its view | -8.28 [-8.97, -7.58] | 0.936 | -2.89 | -1.27 | -0.05 |
| every trunk on the course | -8.20 [-8.85, -7.55] | 0.942 | -2.72 | -1.35 | -0.05 |

My design lies between the first two rows and near the second, because a mark can be seen by every rider who comes later.

**How much there is to learn in one heat** [run, `repeat.py`, seeds 1-40, control]:

| Course | Rules | Tree falls a heat | First at that trunk | Later ones, learnable | Later by 1 s or more |
|---|---|---|---|---|---|
| Rising Wolf | 3 | 9.50 | 4.35 | **5.15** | 4.83 |
| Rising Wolf | 2 | 11.28 | 5.40 | **5.88** | 5.45 |
| Garden Wall | 3 | 1.30 | 1.07 | 0.23 | 0.17 |
| Garden Wall | 2 | 1.32 | 1.18 | 0.15 | 0.07 |
| Numa Woods | 2, 3 | 0.03 | 0.03 | 0.00 | 0.00 |
| Logan Pass, Lake McDonald | 2, 3 | no trees | | 0 | 0 |

So: **inside one heat the map can honestly show on Rising Wolf, a little on Garden Wall, and nowhere else measured.**
I looked for lessons in the other falls and found none. Knockdowns on Logan Pass cluster at two landings (near 165 m and 810 m), but where one follows another at the same place it comes within 1.5 s (all but 0.05 a heat), too soon to learn from.
Balance falls on Lake McDonald happen inside the first fork (90%) and repeat within 1.5 s too [run, `knock.py HZ`].

**Expected effect, map on minus map off, falls a heat, Rising Wolf** [estimate]:

| | Unpaced | 60 | 30 |
|---|---|---|---|
| r3 | -3.5 | -3.4 | -3.2 |
| r2 | -4.0 | -3.8 | -3.6 |

I take about 80 to 85% of what "heard" won, for the two turns it takes to act. The r2 figure scales with 5.88 against 5.15; no dodge arm was raced on r2.
The fall-off at 30 fps is small because the decision is made once and held, and a mind at 30 fps now gets about 0.84 of its turns.
Later falls are also spread out: the middle gap between two hits on one trunk is 3.3 s, and 11% of gaps are under 1 s [run, `spots.py`, r3].

**It would be zero if** marks are not seen before the rider commits (view or latency far worse than I assume); if riders going round one trunk hit another one
(many on Rising Wolf stand within 20 m of the next [run, `forks.mjs`]); if the wrapper loses to something I have not seen; or on any course with no repeated trunk. The first three are caught by experiment 1.

**What the current map does by comparison.** Its route wins 2.4 to 3.0 falls a heat unpaced and 1.7 to 2.4 at 30 fps on Rising Wolf [read, `p1/paired-results.md`, both seed blocks pooled], from public prices.
I give that up. My figure must beat it, or the design is worse for the player even if it is purer.

### 3.2 Trial

**Headroom** [read, contests study]: at 30 fps, minded riders sent in early gain -0.28 places [-0.44, -0.12] and -0.70 s [-0.98, -0.43] over the same riders without it (Numa Woods, Rising Wolf, Logan Pass; 120 paired heats, split-field).
By course: Numa Woods -1.66 s, Rising Wolf -0.45 s (not clear), Logan Pass -0.01 s. Entry at 30 fps was 87 to 89% on Logan Pass and 98 to 100% on the other two.

**Expected effect on shortcuts taken by a minded rider, first signed shortcut, trial on minus off** [estimate]:

| | Unpaced | 60 | 30 |
|---|---|---|---|
| Rising Wolf | +65 points | +65 | +60 |
| Logan Pass | +50 points | +50 | +45 |
| Lake McDonald | 0 | 0 | 0 (94% get in already) |

The measured rises were 73 and 64 points at 150 m. I take off a little for riders whose graph says *late* and for late verdicts.
Finish time: about -0.5 s a rider at 30 fps over Rising Wolf, Numa Woods and Logan Pass; nothing on Logan Pass alone.

**It would be zero if** the "way in" sum picks *late* where it fails. The sum depends on how well a rider guesses its flight. If the start value is 15 m short, every fork looks reachable.
A unit test on the 15 forks catches this before any race (section 9).

**What is learned here, honestly.** In one heat, on the first shortcut, almost nothing: the choice comes from the public map and the rider's idea of its own flight.
That is *reasoning in the graph*, not learning. The study's authors say a constant per fork would do as well, and they are right for one heat.
The measure of the graph's worth is that it is right on forks nobody wrote a constant for, and leaves alone the ones where an early move does harm (Two Medicine +0.54 s, Mount Brown +0.53 s, Bowman Lake +0.21 s at the rejoin [read]). All three have a gap of 134 m or more, so *late* should win there.

### 3.3 Payoffs

**Headroom: none in results** [read, contests study, r3, 200 paired heats]. With a table learned in the heat and read at the right moment: place -0.02 [-0.12, 0.08], time -0.10 s [-0.25, 0.06].
A table filled from 300 heats: +0.11 places [-0.01, 0.22]. The one real effect is on contact: about one shove fewer a heat with a full table, 0.12 with a table learned in the heat.
Under r2, a whole field with a filled table falls 0.10 [0.05, 0.15] times less a rider.

**Expected effect, falls by knockdown a heat, r2, payoffs on minus off** [estimate]: -0.2 unpaced, -0.2 at 60, -0.1 at 30, inside one heat. About -0.7 with tables carried over many heats (0.10 a rider for seven riders).
The noise between two runs of the same paced mind is about 0.3 falls a heat [read, `paired-results.md`]. **So I expect the payoffs to miss the hard mark inside one heat**, with this design or any other I can support. Section 10 and the returned `unmeetable` field say what the maintainer can choose.

## 4. Pre-registration table

Fixed before any tuning seed is raced with the new code.

| Feature | Primary measure | Direction | Smallest effect I call real | Arm that switches it off | Field | Secondary measures |
|---|---|---|---|---|---|---|
| Map | falls per heat, Rising Wolf, r2 and r3 separately | fewer | -1.5 a heat, interval clear of 0, at each of unpaced, 60 and 30 | `map` (`routes: false`): the mind still sees, records and prices trouble; it makes no route and no `round` | whole-field | tree falls split into first and later at a trunk; overtakes per km; mean finish; falls on Garden Wall |
| Trial | share of minded riders who take the first signed shortcut, Rising Wolf and Logan Pass (a shortcut taken) | more | +25 points, interval clear of 0, at each pacing | `what-if` (`trials: false`) | split-field, halves swapped | finish time and place; falls a rider; overtakes per km; gates missed before the fork |
| Payoffs | falls per heat by knockdown, r2, the three gate courses pooled | fewer | -0.3 a heat, interval clear of 0, at each pacing | `payoffs` (`payoffs: false`) | whole-field | shoves given; place, split-field; falls of all causes |

Why -1.5 for the map: it is about half of what I expect, and more than twice the half-width of the paired interval at 100 seeds on this course (0.5 to 0.7 [read, `paired-results.md`]).
It is also close to what the present public-price route still wins at 30 fps in its weakest cell, so a "real" result cannot be a step back.

Stated now so it cannot be claimed later: the map should do **nothing** on Logan Pass, Lake McDonald and Numa Woods. A large difference there means something other than learning is at work.

## 5. The learned share

**The definition.** Three kinds of knowledge, kept apart in the report:

- *Given*: what every rider starts with. The course map: line, gates, jumps, fork signs.
- *Scouted*: private, before the race, drawn by skill. Ice, wells, powder, good lines.
- *Learned*: from an event in the race. Its source is `crashed`, `saw` or `told`, and its time is after the start (or, with learning on, from an earlier heat).

**By construction, the map's effect is all learned.** A `round` intent exists only if a trouble belief exists, and a trouble belief exists only if a rider fell there.
But a sceptic should not accept "by construction". So the pull request reports four checks:

1. **The deaf arm** (`knowledge`, `map: 'blind'`). Riders write every lesson, but the lesson does not reach the price (the present mechanism, `pricing.js:19`, extended to `trouble`).
   Everything else runs. Unpaced, this arm must be **the same race, event for event, as the map-off arm**. If it is, no given or scouted knowledge moves a rider. If one event differs, the claim is false.
   One limit: once a lesson makes a rider go round, scouted powder and public gates still help choose the side. What it goes round, and that it goes round at all, is learned.
   Learned share = (deaf minus on) / (map off minus on), reported with an interval for the paced cells.
2. **The mirrored arm.** The lesson is stored at `-x`: the same moment, the same distance down, the same amount of steering, the wrong side of the piste.
   If swerving as such helps, this arm wins too. I expect it to win nothing (within 0.7 falls). The learned *place* must matter, not the *moving about*.
3. **First and later falls.** The first fall at a trunk cannot be avoided by learning from falls. So first falls must stay near 4.35 (r3) and 5.40 (r2) a heat, and later ones must drop.
   In the saved data that is what happens: with "heard", first 4.35 to 4.65, later 5.15 to 0.62 [run, `repeat.py`]. With "every trunk in view", first falls drop to 0.78, which is the sign of knowledge nobody learned.
   This is the strongest single check, because it needs no trust in the arms.
4. **The ceiling.** "Knew every tree" is worth -8.2. In-heat learning is expected to win around 40% of that. The report says so.

**The obvious objection: why not just look at the trees?** Riders could steer round every trunk in view and save 8.3 falls. I leave it out for two reasons.
It teaches nothing, so it would bury the learned part. And it costs passes: overtakes fall to 0.936 of the control on Rising Wolf, under the 0.95 mark, where learned avoidance gives 1.013 [run].
Riders bunch less when nobody ever falls or hesitates. If the maintainer wants that reflex anyway, it is a policy change, not a mind.

**For the trial** the pull request reports a split, not a share: (a) trial on against off; (b) trial on against a plain rule, "always move across early" (`early-all`, no Relate); (c) with learning on, heat 1 against heat 5.
(a) minus (b) is what weighing adds. The gain from heat 1 to heat 5 is what learning adds. I expect (b) to be about as good as the trial on Rising Wolf and Logan Pass, and worse on forks with a long run-up.

**What belongs to the comparison with learning on.** On Rising Wolf, 81% of all tree falls in a heat are at a trunk that was already hit in the single heat before, and 93% in the three before. On Garden Wall it is 32% and 59% [run, `spots.py`, consecutive seeds standing in for consecutive heats].
So a field that remembers one heat could avoid about four falls in five. In-heat learning reaches about half. The first heat pays for the lesson; the second collects.

## 6. The two at-risk marks

### Overtakes on Rising Wolf, rules 2

- **Fewer falls is not the reason passes are lost.** An arm that simply cancels a share of falls keeps overtakes at 0.997 [0.967, 1.029] with 3.15 fewer falls. It loses 0.07 [-0.61, 0.71] passes for each fall prevented [read, `p1b/an-overtakes-data/q2-rising-r2.txt`, 100 tuning seeds].
- **The loss is at the forks.** Passes that involve a fork go from 15.09 to 10.35 a heat with the mind: -4.74 [-6.16, -3.36]. With the route off but the trial still on, it is -5.06. So the route is not the cause, and the shortcut veto is the main suspect [read, same file].
- **This design removes the veto and sends riders in.** It should give those passes back. It may not give back all: if nearly every rider takes the shortcut, there are fewer passes between a rider in and a rider out. I do not know which way that nets out. It is the largest unknown here.
- **It removes the lanes from public prices.** Overtakes also fell with map lanes on Logan Pass [read, overtakes notes].
- **Learned avoidance itself costs no passes**: 1.013 on Rising Wolf r3 [run].
- Expected ratio on Rising Wolf r2: 0.96 to 1.02 [estimate], from 0.86 today in the 30-seed run and 0.956 in the 100-seed tuning block [read, `an-marks.md`]. If experiment 2 shows a field that all goes in passes less, limit the trial's early move to riders who have someone within tow range *behind* them, and say so.

### Falls on Lake McDonald, rules 2

- This course has no trees, wells or ice on its piste, so **a rider can learn nothing there**. Yet map lanes on it add falls: +0.24 [0.03, 0.46] a heat unpaced [read, overtakes notes, tuning seeds]. They come from public prices that see small differences on clear snow.
- In this design no trouble means no route, and no route means no lane. The map-on and map-off races are the same race there. That removes the cost.
- Its shortcut has a 188 m run-up and 94% entry, so the trial should say *late*, which is no intent.
- Expected ratio: 1.00 to 1.02 [estimate]. What is left is feelings and payoffs. A mind level with the control still passes all the falls cells only a third of the time at 100 seeds, and needs about 400 [read, `an-marks.md`]. The plan already uses 400.

### Where I could make a mark worse

- Rising Wolf falls: the early lane cost +0.04 [-0.12, 0.21] falls a rider at 150 m and +0.24 [0.04, 0.44] at 175 m [read]. The course has room (ratio near 0.8 today).
- Logan Pass falls (1.02 to 1.07 in some r3 cells today): the early lane showed -0.02 [-0.13, 0.09] a rider at 150 m [read]. No worse, but no help.

## 7. Rules check

| Rule | How it is kept |
|---|---|
| Frozen policies | `policy.js`, `tactics.js`, `marksman.js` are not edited. `follow.js` gains the word `export` on two constants. The wrapper is only in `minded()`. |
| A silent mind races as its control | With nothing held, the wrapper returns before touching `input.steer`, and nothing draws from `rider.random`. The present silent-mind tests cover it on both rules; add a trunk course. |
| Replays from its tape without Relate | The course channel is logged to `heat.intents` like the rest: `{tick, t, rider, reason, round | at, fork, until}`. `tapedMinds` (`minds.js:161`) feeds it to the same `holders`, and the brain's new `round` method reads the holder. The tape stores the decision, never the belief. |
| Behind `?relate=1`, lazy, out of the single file | `src/rivals/round.js` is imported by `minded.js` only, which loads with the flag. `tests/distribution.test.js` gains its name. |
| Cypher as named constants through the gateways | `mind.trouble`, `mind.wayIn`, `mind.tried` in `src/relate/statements/`. |
| Row predicates in `WHERE`; small batched parameters | As drafted. At most a handful of spots a turn. |
| No relate reads another relate | Marks come from `heat.events`, not from another mind. Tips go through the paddock as published rows. |
| No test skipped or loosened | Tests that assert the retired lanes are replaced by tests as strict for the new intents. Section 9 names them. The pull request must list each. |
| Seeds | Tuning on 1 to 100. Nothing here was chosen from held-out rows. |
| A count of intents is no evidence | Every primary measure is a fall, a fork taken or a finish. |
| No edits to `main.js`, `race.js`, `heat.js`, `speed.js` | None needed. |
| 5 turns a second, one start a frame, 2 ms, 12 ticks | Unchanged. |
| How the rider came to know | `source` on every trouble belief, `victim` and time beside it. Way-in: public map, own flights, own tries. |
| No threshold tuned by hand | Going round: fall seconds against crossing seconds. Way in: snow needed against snow left. The 2.2 m, 1.6 s and 6.5 m settings are taken from saved experiments and frozen. |

## 8. Cost

Engine medians at 1x: `mind.turn` 0.6 ms, `map.replan` 0.4, `mind.rank` 0.8, `mind.choice` 0.71, `map.reprice` 1.4, recording snow 1.6 [read, writes track and `payrank.md`].

| Per turn | Before | After |
|---|---|---|
| Decision reads | `mind.turn` | `mind.turn`; plus `mind.choice` on turns with a contest |
| After the decision | record; `map.replan` once a second; `mind.rank` on contest turns | record; `map.replan` only with a trouble spot ahead and something changed |
| Trial, once a fork | 3 statements in one transaction at 78 m | `mind.wayIn` and up to 3 route reads in one transaction at 175 m |
| In the record | snow and its price | snow without a price; `mind.trouble` on the turns that learn one |

- **Fewer replans.** Today about one a second a rider. After, none on courses without falls into trees, and perhaps one every two to three seconds on Rising Wolf [estimate].
- **How often a rider learns a spot.** At most about 4 to 5 trunks are hit in a Rising Wolf heat, so 4 or 5 writes a rider in a heat, against about 170 snow sightings now.
- **Time at 1x** [estimate]: a contest turn goes from about 0.6 + 0.4 x 0.2 + 0.8 to 0.6 + 0.71 ms of reads. Other turns drop by the replan. `mind.trouble` should cost what `mind.recordSnow` does, about 1.6 ms, in the worker.
- **At 4x**: reads in the decision path grow from about 2.4 to about 5.2 ms on contest turns, all in the worker, against a 133 ms deadline.
- **Frame marks at 4x.** Today the page median is 0.8 ms and the p95 5.4 ms, against 3.5 and 7 [read]. The largest page costs on slow frames were sending `map.replan` and sending the record. This design sends fewer replans and adds one small message on contest turns. I expect p95 between 5.0 and 5.6 ms [estimate].
  The wrapper is a few multiplications for each rider a tick. `marksIn` walks the falls of the heat, at most a few dozen.
- **Risk.** The trial's transaction now applies on its own turn, so it sits in the decision path once a fork: about 4 statements, 10 ms at 4x in the worker [estimate]. One rider at a time, but at the first fork all seven arrive within a few seconds.
- **Commit mark.** One record in one transaction stays. The record gets smaller. Turns that lose a write (0.8% at 4x) should not rise.

## 9. Build plan

| # | Piece | Files | Needs | Tests |
|---|---|---|---|---|
| A | The course channel: `courseIntent()`, holders, logging, tape, the wrapper | `src/rivals/intent.js`, `minded.js`, `round.js` (new), `follow.js` (`export`), `src/relate/minds.js` `holders`, `statements/capture.js` | none | A hand-written `round` takes a rider past a trunk it otherwise hits: on snow, in the air, before a fork, past a gate. Side never flips late. Silent equals control on both rules. Tape replays the race with Relate absent. Rejects malformed intents. |
| B | Marks and falls as perception | `src/rivals/perceive.js` | none | No mark before the fall. None on other snow. None beyond 80 m. Never reads `course.trees` (give it a course whose tree list throws). |
| C | Trouble in the graph | `record.js`, `pricing.js`, `statements/mind.js`, `statements/record.js`, `statements/map.js`, `gossip.js` (priority only) | none | Price equals the formula. Two hits at one trunk are one belief. Own fall beats a tip. Page and worker write the same graph. A blind map stores it and prices nothing. |
| D | The way in | `shortcut.js`, `statements/shortcut.js` | none | On the 15 forks of the contests study, *early* wins on the nine where the run-up is short and *late* on the others, except Hidden Lake 2, which is allowed either. Graph unchanged after rollback (present checksum test). A rider who failed twice *late* goes *early*. |
| E | Payoff choice in the decision; watched contests | `learn.js`, `statements/learn.js`, `src/rivals/learn.js` | none | `mind.choice` agrees with a JavaScript reference on random tables. Shrinkage as given. A watched shove counts half. |
| F | Join them in a turn; retire `steer()` lanes, last-turn ranking and the ice trial | `minds.js`, `think.js` | A to E | `mind-loop`, `mind-turn`, `mind-map`, `mind-measures`, `learn`, `intent` tests that name `map` and `hazard` lanes are rewritten to assert the new behaviour just as strictly. |
| G | Arms and measures | `scripts/relate/comparison-plan.mjs`, `minds-runner.mjs`, `compare.mjs` | track M's split-field work | `mirrored` and `early-all` arms. First and later falls by place in the report (the trunk is matched here, in the measuring script only). |

A, B, C, D and E touch different files, apart from `minds.js` (A edits `holders` only, F the rest) and `intent.js` (A only; D and E state what they need). They can be built at the same time. F and G follow.
Golden heats do not change: they race without minds. If one moves, stop.

**First day.** Build A and B, with a stand-in mind in JavaScript that holds every mark it has seen and picks the nearer side. That is the whole effect without Relate. Race it before C exists (experiment 1). If it fails, the graph work is not started.

## 10. Experiments

All on GitHub runners, tuning seeds 1 to 100, learning off unless stated.

**1. Do riders who saw the mark go round it, at 30 fps?** Whole-field.
- Cells: Rising Wolf r2 and r3, Garden Wall r3, Lake McDonald r2; unpaced and 30.
- Arms: mind, `map`, `knowledge` (deaf), `mirrored`.
- Kills the idea if: on Rising Wolf at 30 fps the map wins fewer than 1.5 falls in either rule set; or `mirrored` wins more than half as much; or first falls drop as much as later ones; or map-on overtakes are below 0.95 of map-off.
- Kills the claim, not the feature, if the deaf and map-off races differ unpaced.

**2. Does the way-in trial draw riders in, and what does it do to passes?** Split-field with halves swapped, plus one whole-field cell for overtakes.
- Cells: Rising Wolf r2 and r3, Logan Pass r3, Numa Woods r3, Lake McDonald r2; unpaced and 30.
- Arms: mind, `what-if`, `early-all`.
- Kills the idea if: at 30 fps fewer than 25 points more riders get in on Rising Wolf or Logan Pass; or the finish gain over Rising Wolf, Numa Woods and Logan Pass is under 0.2 s; or falls rise by more than 0.1 a rider; or whole-field overtakes on Rising Wolf r2 are under 0.95 of the control.
- If `early-all` equals the trial on every course, the trial's weighing is decoration in one heat. Report it.

**3. Everything together, and learning on.** Whole-field.
- Cells: the three gate courses, r2 and r3, at 30, with learning off, arms mind and `payoffs`. Then Rising Wolf and Garden Wall r3 as series of five heats with learning on and `learning` as the off arm.
- Kills the between-heats claim if: heat 5 has not at least 1.5 fewer falls than heat 1 on Rising Wolf.
- Settles the payoffs if: knockdown falls differ by less than 0.3 a heat pooled. Then the options below go to the maintainer.

**What I expect `exp-arms-1` to show** (running now on the present mind): map on against off -1.5 to -3 falls on Rising Wolf, and nothing or a small harm elsewhere; the trial fewer shortcuts and no better outcome; payoffs nothing.
If it shows that turning the trial off does *not* bring back Rising Wolf's fork passes, my account of the overtakes loss is wrong, though the design can still stand.

**If the payoffs miss the mark, the maintainer's choices** (I propose no change to a mark):
1. Judge them with learning on, over a series of heats, where filled tables do reduce shoves and, on r2, falls.
2. Keep them for what a player sees (who a rider avoids and why), and say in the pull request that they do not change results.
3. Give the race something to learn first: riders whose counter to a tactic differs. That is a race design task outside this package.

## 11. Not verified

- **The main number is borrowed.** -4.15 is for v3 riders without minds, told at once, on r3, with the steering inside the follower. Mine is a wrapper outside it, acts about half a second later, and runs in minded races. I have not raced it. No dodge arm exists on r2.
- **The mark as a thing one can see.** The game does not draw a hole where a rider fell. The mind would see something the player cannot. The rule is fair (same view distance, only past events) but a visible mark would make it honest on screen. That needs `src/world.js`, outside this lane, so it is a request, not a part.
- The hazards tables behind "ice is harmless" and the anatomy of tree falls come from an unfinished study. If its final report finds that ice does cause falls, ice prices should come back as a scouted effect, reported apart from the learned one.
- That the wrapper's slew limit matches the follower's closely enough. The inner follower keeps its own last value, so there can be a small step when the wrapper lets go.
- 6.8% of tree falls on Rising Wolf r3 are logged more than 3 m from the trunk [run, `where.py`], because a rider who hits a tree in the air goes down where it lands. Those marks will be a little off. I have not corrected for it.
- The rider's starting idea of its flight. I found the jump table in the policy but did not check that it gives metres good enough for the sum in 2.2. The test in piece D decides.
- Whether a field that nearly all takes the first shortcut passes less. Nobody has measured it whole-field.
- The share of the present mind's lost fork passes that is due to the veto. The data shows the route is not the cause. It does not isolate the trial from feelings.
- Costs at 4x are sums of medians, not measurements. The p95 is the tight one.
- Garden Wall and Numa Woods are not gate courses. If the gate stays at Logan Pass, Rising Wolf and Lake McDonald, **the learned map can show on one course in three**, and the pull request must say so.
- "Consecutive seeds stand in for consecutive heats" ignores that a field with memory rides differently, so 81% and 93% are upper figures.
- I read the writes branch while its own verifier was still at work.
