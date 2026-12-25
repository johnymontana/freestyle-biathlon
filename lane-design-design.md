# Package 1: one design, to be built (second version)

Status: design, revised after three judges. The first version is `design-v1.md`; `design-changes.md` has one line per finding.
No heat and no engine was run for this. Every statement marked **untested** is a draft.

Paths. `H/` is `<worktrees>/p1-holds` at a65fa04, the code designed against. `W/` is
`<worktrees>/p1-writes` at 66c77e9. `H2/` is `<worktrees>/p1-holds2` at 310628f. `B/` is
`<scratch>/p1b`. `JM` is `B/design/judge-marks.md`, `JB` is `B/design/judge-build.md`.
Figures are **[read]** with a place, **[estimate]**, or **[arithmetic]**: worked out by `B/design/work-design2/way4.mjs` from the
prices the seed would load, with no heat and no engine.
"r2" and "r3" are rules 2 and 3. "Unpaced" and "30" are drawn frames a second. A "cell" is one course, one rule set, one pacing.

**Experiment reports.** `B/an-attrib.md` arrived while this was written (08:24 UTC, 2026-12-23) and is applied in section 6. Its skeptic, `B/an-attrib-skeptic.md`, had not
arrived, so what it decides is provisional. `B/an-holds.md`, `B/an-holds-skeptic.md` and `B/holds2.md` did not exist. Rules R0 to R4 are therefore open.

**The package is now two parts with a switch each.** The trunk part (lines 1 to 7 below) can be built and judged alone.
The shortcut entrance (lines 8 to 11) is likely to miss a hard mark, and ships only if it passes section 6, R4.

## 1. The design in fifteen lines

1. Trees stand on some pistes. A rival who sees another rider hit one remembers which tree, for the rest of the heat, and who it was.
2. It remembers a tree it hit itself too. In one heat that shows nothing, since it does not come back; it is kept for package 6.
3. If the experiments support it, and only once the mark is drawn, a rival also learns from the mark a crash left in the snow.
4. When it next comes near that tree it steers round it. It does not swerve for trees nobody has hit.
5. It starts to steer 60 m before the tree and lets go 5 m after it.
6. Its graph can say why: "I went round this one because I saw that rider hit it at 41 seconds".
7. It no longer follows a route laid out by prices that every rider starts the heat with.
8. Before some shortcuts there is a jump, and a rider in the air cannot steer. Where to be before the jump is a public fact.
9. On its own map the rival compares two times: through the shortcut, if it is across before take-off, and down the piste.
10. If the shortcut is quicker it moves over early. The comparison is done in a transaction that is thrown away. We expect "yes" for every rider.
11. It never decides to stay out of a shortcut. If it finds no gain, it rides as it would have.
12. It still writes down how each tactic against each rival turned out.
13. It does not act on that yet. One heat is too short to learn it (package 6 tries again).
14. Grudges, respect and team mates work as before, and so does getting up from bad snow.
15. Where no tree stands on the piste there is nothing to learn, and we say so.

## 2. What the graph holds

### Exists today and stays

| Part | Where | Use after this package |
| --- | --- | --- |
| `(:Self)`, `(:Rival)`, `FEELS` | `H/src/relate/statements/mind.js` | Unchanged |
| `(:Spot {key, run, station, lane})` | same | A trunk is tied to one |
| `(:Belief)-[:ABOUT]->(:Spot)`, `Revision` | same, `history.js` | Unchanged. Feeds `recover`, the paddock and inspection |
| `(:MCell)-[:MGLIDE]->(:MCell)`, `(:CutCell)`, `MCUT` | `statements/map.js` | The trial plans on it. Nothing else in a race does |
| `(:Payoff)-[:IN\|OF\|AGAINST]->` | `statements/learn.js` | Written, not acted on |
| `(:Seen {seq})`, `Cause {heat, seq}`, `Scar` | `mind.js`, `feelings.js`, `learn.js` | Unchanged |

### New

| Label or relationship | Properties | Meaning | Who reads it |
| --- | --- | --- | --- |
| `(:Trunk)` | `key` (unique), `run`, `line`, `d`, `x` | A struck place on the piste, at the first strike this rider learned of | `mind.turnAhead`, `mind.recordStrike`, `graph.mind` |
| `(:Trunk)-[:ON]->(:Spot)` | | Ties it to the place the beliefs use | `graph.mind`, the `?relate=1` overlay (piece E) |
| `(:Strike)` | `heat`, `seq` (indexed), `t`, `fall` | The `tree` event that taught it. `fall` is the event number of the fall it led to, or null | `mind.turnAhead`; `fall` by package 3, and by the overlay now |
| `(:Strike)-[:AT]->(:Trunk)` | | Which trunk | `mind.turnAhead` |
| `(:Strike)-[:BY]->(:Rival or :Self)` | | Whose strike. **Absent when the rider only saw a mark** | `mind.turnAhead`, as an optional match |
| `(:Self)-[:LEARNED]->(:Strike)` | `how`, `sure`, `t` | How this rider knows. `how` is `crashed`, `saw`, `mark` or `told`. `sure` is its place in that list, 0 the surest | `mind.turnAhead` |
| `(:Fork)` | `i`, `run`, `side`, `enter`, `from`, `across` | A shortcut that needs lining up for before a jump. A public fact, loaded at seeding | `mind.wayIn`, `mind.turnAhead` |
| `(:CutCell)-[:OPENS]->(:Fork)` | | The first cell of the strip on the rider's map belongs to this fork | `mind.wayIn` |
| `(:Self)-[:MEANS_TO]->(:Fork)` | `saves`, `t` | What the trial concluded: this rider has a way in, and by how many seconds it is quicker | `mind.turnAhead` |

- **`OPENS` starts at the cell, not at the fork.** `mind.tryLine` prices every edge that comes *into* a `CutCell`, whatever its type
  (`H/src/relate/statements/shortcut.js`). An edge from the fork would be priced too and would fail `tests/shortcut.test.js`. This way round no old statement changes.
- **`heat` on `Strike`** is `mind.social.heat`, as on `Cause`. `seq` alone repeats every heat, so package 6 would have had to re-key it.
- **Trunk key:** `run:line:d:x`, the first strike's `d` and `x` in whole millimetres. Two riders who learn of different first strikes may name one trunk differently. That is right: each graph is private.
- `told` is in the vocabulary and nothing in package 1 writes it.
- Dropped since the first version, because nothing read them: `Strike.fell`, `Fork.takeoff`, `MEANS_TO.lane`, `MEANS_TO.weight`, `hits`.

**The place of a trunk is the edge the rider slid off.** `collide()` pushes the rider clear before it
logs `tree` (`H/src/ski-contact.js:173-186`), so the stored `x` is 0.5 to 0.8 m from the centre
[read, `B/holds-verify-1.md`]. Keep it: it is what the rider met, and reading the true centre would mean reading the
course's trees. A pass 1.7 m from the edge on the far side leaves about 1 m to the centre, and an aim
of 2.2 m about 1.4 m. The place is fixed at the first strike, so `samePlace` in
`H/src/rivals/holds.js` keeps matching the hold already taken.

**Two strikes, one trunk.** Track H merges strikes within 3 m along and 1.5 m across
(`SAME`, `H/scripts/relate/stand-in.mjs`). Piste trunks stand at least 13.1 m apart [read, `B/holds.md`]. But one
trunk struck on both sides can give edges 2 x 0.8 = 1.6 m apart, which 1.5 m splits in two. Use 2 m
across, in the stand-in and the graph together. What fixes it is the widest trunk. A split trunk is
harmless (two holds at one place), so this does not invalidate `exp-holds-1`.

**Only trunks on the piste** (`line = -1`), as raced. The schema has `line` so forks can follow later.

### What `perceiveRace()` must newly report

`src/rivals/perceive.js` reports `fall` but not `tree`, and its rows have no cause and no `x`.
An event that was out of view when it happened is never seen again.

Add one output, `strikes: [{ seq, how, mine, rider, line, d, x, t, fall }]`:

- **Own.** Each `tree` event of the rider since the last look. `how: 'crashed'`, `mine: true`.
- **Seen.** Each `tree` event of another rider since the last look, inside the same view as every other
  event: 80 m ahead, 20 m behind, own snow (`VIEW`). `how: 'saw'`.
- **A fall with cause `tree`**, own or in view, reports the strike before it (`strikeOf`, moved here
  from the stand-in, which re-exports it) with `fall` set to the fall's own `seq`. A rider hit in the air falls only on landing.
  So a fall in view can teach a trunk whose strike was just out of view. The stand-in does the same. It is what an onlooker would conclude.
- **A mark** (only if that level ships). Each earlier strike of the heat on the rider's own snow, 0 to
  80 m ahead of it now. `how: 'mark'`, and **`rider`, `t` and `fall` are null**: a scar in the bark does not say who or when. The bound is `VIEW.ahead`.
- **The option `teach`** is `'strikes'` or `'falls'` (rule R3). With `'falls'`, a strike is reported only once it has a `fall`.

`WITNESSED` does not change, so `Seen` rows and feelings do not change. The function stays plain and reads `heat.events` only.

`minds.js` keeps, per rider, the set of `seq`, `how` and `fall` it has already recorded, so a mark is
written once. This is bookkeeping, like `state.since`. No decision reads it.

## 3. The statements that decide

Order of a turn after this package:

1. `perceiveRace` and, in the page, nothing else.
2. **`mind.turn` or `mind.turnAhead`** (one read). With payoffs on, `mind.choice` goes in the same step.
3. The decision: `intentFrom`, then `holdsFor` from the rows, then `carrying`. It takes effect 12 ticks after the turn began.
4. The senses, as now.
5. **The trial**, if a new fork has become the rider's next one and it has not been tried: one rolled-back transaction. It is the last wait
   before the crash and report queues are emptied. On the first leg it has already run on the loading screen (3.4).
6. **The record**, one transaction, all or nothing: now also `mind.recordStrike` and `mind.meansTo`.

Gone from the turn by default: `map.replan`, `mind.rank`, `mind.shortcut`, `map.reprice`.

Common checks for every new statement: it parses on Relate 1.7.0; it is reachable by name in
`H/src/relate/race-host.js`; its predicates on rows are in `WHERE` (relatedb/relate#2165); its
parameters are scalars or one short list (relatedb/relate#2209); **it runs once in the seed's warm-up**, outside the race timeout, as `mind.turn` does
today (`H/src/relate/mind.js`). Warm `mind.turnAhead` always, `mind.tryLine` and `mind.wayIn` when the trial is on. Leave `mind.shortcut` out of the warm-up unless `veto` is on.

One inline map does read a row variable: `MERGE (p:Trunk {key: coalesce(known, $key)})`. It sees one row, and #2165 needs about 128, so it is safe. It must stay at one row.

### 3.1 Schema and seeding (untested)

```js
// statements/holds.js (new file)
export const schema = [
  statement('mind.trunkKey', 'CREATE CONSTRAINT trunk_key FOR (p:Trunk) REQUIRE p.key IS UNIQUE', 'schema', null),
  statement('mind.strikeSeq', 'CREATE INDEX strike_seq FOR (s:Strike) ON (s.seq)', 'schema', null),
]
// One call per fork that needs lining up for. No measured course has two.
export const loadFork = statement(
  'mind.loadFork',
  `MATCH (c:CutCell) WHERE c.entry = $entry
   WITH c ORDER BY c.station LIMIT 1
   CREATE (c)-[:OPENS]->(:Fork {i: $i, run: $run, side: $side, enter: $enter, from: $from, across: $across})`,
  'write',
  null,
)
```

It runs after `map.loadCut`, in the seed, and only when the trial is on. The first version sent a list and grouped by it. Grouping by a map has no precedent in the code; one call per fork needs none.

### 3.2 `mind.recordStrike` (new, write, untested)

One call per strike, inside the turn's record. Most turns have none.

```js
// $d, $x: where the rider was left standing. $key, $spot, $station, $lane: names for a new place.
// $mine: this rider's own strike. $rider: another rider's id. Both false and null for a mark, with $t and $fall null.
// $along, $across: how near two strikes are one trunk. $now: when this rider learned it.
export const recordStrike = statement(
  'mind.recordStrike',
  `MATCH (me:Self)
   OPTIONAL MATCH (near:Trunk)
   WHERE near.run = $run AND near.line = $line
     AND abs(near.d - $d) < $along AND abs(near.x - $x) < $across
   WITH me, near ORDER BY abs(near.d - $d), near.key
   WITH me, head(collect(near.key)) AS known
   MERGE (p:Trunk {key: coalesce(known, $key)})
     ON CREATE SET p.run = $run, p.line = $line, p.d = $d, p.x = $x
   FOREACH (_ IN CASE WHEN known IS NULL THEN [1] ELSE [] END |
     MERGE (spot:Spot {key: $spot})
       ON CREATE SET spot.run = $run, spot.station = $station, spot.lane = $lane
     MERGE (p)-[:ON]->(spot))
   MERGE (s:Strike {heat: $heat, seq: $seq})
   SET s.t = coalesce(s.t, $t), s.fall = coalesce(s.fall, $fall)
   MERGE (s)-[:AT]->(p)
   MERGE (me)-[k:LEARNED]->(s)
     ON CREATE SET k.how = $how, k.sure = $sure, k.t = $now
     ON MATCH SET k.how = CASE WHEN $sure < k.sure THEN $how ELSE k.how END,
                  k.sure = CASE WHEN $sure < k.sure THEN $sure ELSE k.sure END
   WITH me, s
   OPTIONAL MATCH (r:Rival) WHERE r.id = $rider
   FOREACH (_ IN CASE WHEN $mine THEN [1] ELSE [] END | MERGE (s)-[:BY]->(me))
   FOREACH (o IN CASE WHEN r IS NULL THEN [] ELSE [r] END | MERGE (s)-[:BY]->(o))
   RETURN s.seq AS seq`,
  'write',
  null,
)
```

- **A mark says only what a mark can say.** No `BY`, no time, no fall. If the same rider later sees or is told of that strike, the edge and the time are added then.
- **"Mine" is a flag, not a missing name.** The first version filed an unknown rider as the rider itself.
- **First row:** written. No row: fail the record, so it goes to the next turn with the rest.
- **What the code does:** raises `state.furthest` to the trunk's `d` once the record is committed (3.3).
- **Precedent:** `FOREACH` with `MERGE` over an optional node is in `mind.report` (`H/src/relate/statements/learn.js`). **Check first:** `MERGE` on a `coalesce()` key; `MERGE` on a node inside a `FOREACH`; `MERGE` between two bound nodes.
- **Assert when a mind opens:** every other rider in the heat is a `Rival`, the player included (seeded from `heat.riders`). A missing one would leave a seen strike with no name.
- **Fallback:** a read that finds `near.key`, then the write, both inside the record.
- One call per strike and not one `UNWIND`: two new strikes at one trunk in a batch may both miss it.

### 3.3 `mind.turnAhead` (new, read, untested): the holds, with their reasons

It is `mind.turn` with two more columns, so a turn still sends one read.

```js
export const turnAhead = statement(
  'mind.turnAhead',
  `MATCH (me:Self)
   RETURN
     COLLECT { MATCH (b:Belief) WHERE b.st IN $window AND b.run IN $runs
               RETURN b {.st, .lane, .kind, .conf} } AS beliefs,
     me.lineLanes[$s..$end] AS lanes,
     COLLECT { MATCH (me)-[f:FEELS]->(r) WHERE r.id IN $near
               RETURN f {id: r.id, .grudge, .respect, .mate} } AS feelings,
     COLLECT { MATCH (me)-[k:LEARNED]->(s:Strike)-[:AT]->(p:Trunk)
               WHERE p.run IN $runs AND p.line = $line AND p.d > $d AND p.d <= $to
               OPTIONAL MATCH (s)-[:BY]->(who)
               WITH p, k, s, who ORDER BY k.sure, s.heat, s.seq
               WITH p, head(collect({how: k.how, rider: who.id, t: s.t, seq: s.seq, heat: s.heat, trunk: p.key})) AS why
               RETURN {d: p.d, x: p.x, why: why} } AS trunks,
     COLLECT { MATCH (me)-[m:MEANS_TO]->(f:Fork)
               WHERE f.run IN $runs AND f.enter > $d AND f.enter <= $to
               RETURN {from: f.from, to: f.enter, side: f.side, across: f.across,
                       fork: f.i, saves: m.saves, t: m.t} } AS ways`,
  'read',
  1,
)
```

- **When.** Only while something may be ahead: `race.d < state.furthest`. `state.furthest` is one number, the farthest of (a) the entrance of a fork the rider has a
  way into and (b) every trunk it has recorded. Otherwise the turn sends `mind.turn`, exactly as today, and it goes back to `mind.turn` once past. So a rider that learned nothing pays the wider read only until its first fork.
- **`$to`** is `$d` + 200 m, `HORIZON` in `H/src/relate/think.js`: at about
  32 m/s, a typical racing speed at these trees [estimate], it is 6 s, more than two turns at 4x.
- **Each entry of `trunks`** is one place to go round. The place and the reason come from one walk: rider, how it learned, strike, whose, trunk.
  `why` is the surest way it knows, then the earliest. **For a mark, `rider` and `t` come back null**, and the line reads "someone hit this earlier".
- **Each entry of `ways`** carries its reason too: this fork, so many seconds quicker than the piste on the rider's own map.
- **What the code does:** `holdsFor` makes one `avoid` per entry with `cause: { kind: 'trunk', how, rider, t, seq, heat, trunk }` and one `band` per way with
  `cause: { kind: 'entry', fork, t, saves }`. `hold()` keeps extra cause keys already. It sorts by distance first, since `COLLECT` promises no
  order. It looks nothing up. When to steer, which side and which trunk first stay in `heldSteer`, as raced.
- **Dialect.** Aggregation with `ORDER BY` inside `COLLECT { }` is already in `graph.paddock` (`statements/graph-view.js`), and `mind.choice` builds maps that hold values of other rows. **New, so check first:**
  `OPTIONAL MATCH` inside `COLLECT { }`, and `who.id` of a missing node giving null.
- **Fallback:** the last two columns as their own read, `mind.holds`, sent in the same frame. That costs one more message on those turns.
- `minds.js` compares `statement !== turnRead` to allow the immediate retry of a decision read. Both names must count there.

**Timing.** What a turn learns goes into its record. The rider's next turn reads it, and it acts 12
ticks later. At 30 the worst case is about 0.74 s, or 24 m at 32 m/s [estimate, from 0.27 s between a rider's turns headless, `B/writes-verify-1.md`; no browser that draws 30 times a second was measured].
At 4x it is about 2 to 3.4 s [estimate, from 284 turns in 60 s for 7 riders, `B/writes-work/gh/exp-arms-1/exp-arms-1-frames-4/frames.log`].
At 4x a strike or mark first seen 80 m ahead is often acted on too late. Trees learned earlier are not affected.

**The H2 stand-in is optimistic about marks.** It lets a rider use a mark on the very turn it sees it
(`H2/scripts/relate/stand-in.mjs`). A graph written once a turn cannot. Correct the stand-in to one turn later before reading a marks arm, or read that arm as an upper figure.

### 3.4 The trial (its own switch)

**What it is, plainly.** Which side, how far across and from where are public facts loaded at seeding. The trial checks one thing: on this rider's own
map, given that it must be across before take-off, is the shortcut quicker than the piste, and by how much? We expect "yes" for every rider. The rollback protects nothing
else today: it starts to matter only when other riders in the way are priced, or when there is more than one door.

**For which forks.** Signed shortcuts whose last jump lands a rider with less than the follower's own
40 m approach left: `enter - takeoff - 90 < 40` (`entranceRows` in the stand-in; `FORK_APPROACH` in
`H/src/rivals/follow.js`). The 90 m is a traced flight length [read, stand-in comment]. This picks one fork each on
Logan Pass, Rising Wolf and Numa Woods, and none on Lake McDonald or Garden Wall [read, `B/holds.md` note 11; checked by `B/design/work-judge-build/forks.mjs`]. On other
forks no trial runs and the rider's own draw decides, as in the control.

**When.** As soon as the fork is the rider's next one, once per fork.

- **First leg** (Logan Pass, entrance 177 m; Rising Wolf, 182 m): at the end of opening each mind, on the loading screen. `src/main.js` already waits for the minds before the start.
  The result is written there too. No race budget is spent, and nothing in `main.js` or `gossip.js` changes.
- **Later legs** (Numa Woods, entrance 865 m, jump 760 m): on the first turn after the range before it. The range is at 689 m [arithmetic], so the rider is about 70 m before the jump.
- **`mind.turnAhead` still returns the way only within 200 m of the entrance**, as the stand-in does. So the band starts when the stand-in's does, and the answer no longer depends on how slow the machine is.
  On Numa Woods at 4x it can still come late: one turn to try, one to read. The frame-budget page must print how many riders held the band before the jump.

**The map change that makes it a question at all.** Today the strip is entered from the station just
before the fork. But a rider in the air cannot change lane. So a seeding option `door` is `'sign'` (today's cell) or `'takeoff'` (the cell at the take-off station, on the fork's side: lane 2 or 6).

- The low-level default is `'sign'`, so `createMind` callers and today's tests change nothing. `openMinds` passes `'takeoff'` when the trial is on and `veto` is off, and `'sign'` when `veto` is on.
  Only the picked forks get the take-off door. One test per setting.
- With `veto: true` the arm `present` is therefore today's mind, map and all. The old trial cannot run on a take-off door: on Rising Wolf the gate moves from station 18 to 7, behind a rider at 110 m.
- `map.loadCut` is unchanged; only its parameter is. Once the marks are judged, the old trial, `present` and the option go together.

**The price of the door.**

- `unit` is **today's**: `(end - gate) x step / (stations + 2)` with `gate` just before the fork (`crossing()`, `H/src/relate/map.js`). It must not be worked out from the take-off station:
  that would raise every strip edge (Rising Wolf 0.208 to 0.287 s) and count the flight twice [read, `JB` S6].
- `door = unit + flight + $traffic / 2.0`.
- `flight` = this persona's piste seconds from the take-off station to today's gate station, straight down the **centre lane**, with no belief charged.
- It is worked out once per persona at seeding, inside `map.js` where the piste prices are, and kept on the page with the fork. `traffic` is 0 unless section 6 turns it on.

**Why the centre lane.** In the air the rider touches no snow, so the slower snow of the side lane is not met. On Logan Pass this choice decides the answer, so it is stated here and not hidden:

| 12 riders of the cast, heat seeds 1 to 10, every lane of the start [arithmetic] | Quicker by the shortcut, with scouted beliefs | Saving, lowest / middle | Side-lane price instead |
| --- | --- | --- | --- |
| Logan Pass | 760 of 760 | 0.13 / 0.47 s | **0 of 760** |
| Rising Wolf | 760 of 760 | 0.92 / 2.06 s | 760 of 760 |
| Numa Woods, from the first range, centre lane | 120 of 120 (all lanes: 1,520 of 1,520, scouted or not) | 0.35 / 1.21 s | 120 of 120 |

What riders really saved by going was 0.62 s on Logan Pass, 1.95 on Rising Wolf and 3.63 on Numa Woods [read, `B/an-contests.md` section 6]. So the centre-lane price is near the truth on two courses and too low on the third;
the side-lane price has the wrong sign on Logan Pass. With no beliefs at all the answer is also yes for all (lowest 1.11, 1.57 and 1.89 s). The Logan Pass margin is thin, and the pull request says so.

**What the transaction does.** One worker message, `trial`, built as `record` is. It takes facts, never statement text.
The function lives in its own module, `src/relate/trial.js`, which imports nothing of the game (`shortcut.js` imports `race.js` and `terrain.js`, which the worker must not load).
With no worker (headless runs, the page fallback) `minds.js` runs the same function through the paced engine.

1. **Writes:** `mind.tryLine` (exists) opens the entrance: one edge gets the door price. The strip's other edges already have theirs.
2. **Asks:** `mind.wayIn` (new, untested), in place of `map.trialRoute`:

```js
export const wayIn = statement(
  'mind.wayIn',
  `MATCH (a:MCell {id: $from}), (b:MCell {id: $to})
   CALL apoc.algo.dijkstra(a, b, 'MGLIDE>|MCUT>', 'cost') YIELD path, weight
   WITH a, b, weight AS through, nodes(path) AS ns
   UNWIND ns AS n
   MATCH (n)-[:OPENS]->(f:Fork)
   CALL apoc.algo.dijkstra(a, b, 'MGLIDE>', 'cost') YIELD weight
   RETURN f.i AS fork, weight - through AS saves`,
  'read',
  1,
)
```

3. **Returns:** one row if the cheapest way to the merge goes through the shortcut: which fork, and how much quicker than the piste. No row if the piste is as quick.
4. **Rolls back**, always (`{ rollback: true }`, as `whatIf` does now).

**What the code does with it.** A row becomes `way: { fork, saves }` in this turn's record, or in the loading step's own commit:

```js
export const meansTo = statement(
  'mind.meansTo',
  `MATCH (me:Self) MATCH (f:Fork) WHERE f.i = $fork
   MERGE (me)-[m:MEANS_TO]->(f)
   SET m.saves = $saves, m.t = $t
   RETURN f.i AS fork`,
  'write',
  null,
)
```

The next `mind.turnAhead` returns it, and the rider holds a band from `f.from` to `f.enter`,
at least `f.across` metres to the side. No row means no hold and **no refusal**. The `piste` intent is no longer made.

**When the trial fails.** The 8 ms limit stays on in a rolled-back transaction (`H/src/relate/engine.js`), so it can time out at 4x. `minds.js` catches a timeout, a null or a throw and **goes on to the record with no way**.
The fork counts as tried only once the record that carries the answer is settled. If that record is dropped after three turns, the way moves to the next record, as an intent does in `W/`.

- `across` is 6.5 m and `from` is 175 m out: track H's values, from the contests study, seeds 1 to 20
  [read, `B/an-contests.md` section 7]. That study's best single setting was 150 m; keep 175 because `exp-holds-1` races it.
- Do not test for "take" by counting hops, as `whatIf` does. A take-off entry skips about 11 stations and the
  test would always say "stay" [read, `B/design/check-visible.md` section 4].
- Dropped from the price: ice in the fork, recovery, scars. The ice charge was the wrong part, and riders told to stay
  lost 1.33 s [0.81, 1.84] [read, `B/an-contests-skeptic.md` section 5].

**Check first, before anything else in piece D is built.** The table above, again, on the engine: a row for every persona, both map grids and every start slot, on the three courses.
If some rider gets no row, do not tune the price. Report it: that rider simply rides on its own draw, and equality with the stand-in is asked only of riders with a row.
Also check: `CALL` after an `UNWIND` and a `MATCH`. A node taken from a list and used in `MATCH` has a precedent in `graph-view.js`. If the second `CALL` fails, send the piste time as its own read in the same transaction.

**Cost.** Today: 5 messages; `mind.shortcut` 1.4 ms, `mind.tryLine` 0.9, `map.trialRoute` 0.8 at 1x, and 8, 5 and 5 ms
at 4x, median, 7 trials a minute [read, both `frames.log`]. After: 1 message, about 2.5 ms at 1x and 15 at 4x [estimate: `tryLine` and two plans]. On Logan Pass and Rising Wolf none of it falls in the race.

**What it is worth, plainly.** A fixed rule, "before these jumps ride 6.5 m to the fork's side", gives the same race. The pull request says so.

### 3.5 `mind.choice` for payoffs

The statement exists and is finished (`H/src/relate/statements/learn.js`, `choice`). Its first row is the
choice, with its evidence. It agreed with the JavaScript in 4,800 of 4,800 cases, at 0.71 ms median against 1.04 for `mind.rank` [read, `B/payrank.md`].

- **Payoffs on** (package 6): `choose()` runs beside the decision read, with *this* turn's contest and
  roll. `chosenIntent()` turns the row into an intent: the rule needs none. `intentFrom` takes that
  intent in the three places where it calls `learnedIntent` now. `priorRank`, `rank()` and
  `learnedIntent()` leave the race. No score is computed in JavaScript.
- **A missing answer means the rule decides.** A paced call that is not the decision read waits a draw before its retry, and its second failure throws. Here it is caught, and the turn goes on with no choice.
- Once `mind.rank` goes, no race statement walks `IN`, `OF` or `AGAINST`: `mind.choice` finds a row by its joined key. Package 6 should know the payoff graph is then a keyed table.
- `ready: false` means the evidence is too thin. The row then names the rule.
- **Payoffs off** (now): no `mind.rank` and no `mind.choice`. `mind.report` still runs inside the record.

| While off | Cost at 1x | Cost at 4x |
| --- | --- | --- |
| Nothing | 0 | 0 |
| **Record only (chosen)** | 88 calls a minute x 1.7 ms, in the worker | 84 x 10 ms, in the worker |
| Rank as today | +27 x 0.9 ms, one message each | +15 x 4.9 ms, one message each |

[read, both `frames.log`; medians.] "Record only" sends no extra message. It is kept so package 6 has outcomes to
carry over, and so its test starts from recorded heats. If the 4x record needs room, this is the first thing to drop.

## 4. What the graph does here that a list would not

**For package 1 alone, a list would do.** A per-rider array of struck places and a constant per fork would
make the same riders ski the same heat. The stand-in is that array, and section 11 requires the graph to
match it event for event. So nothing in this package can show a graph riding better than a list. We should say this before a judge does.
The case rests on the reasons, and on the question over captures below.

What the graph already does in this package:

- **One walk gives the action and the reason.** The row that makes the rider steer carries whose strike it was
  and how the rider knows. An array can hold the same fields if someone copies them in.
- **Knowledge keeps its source.** A trunk seen, then hit, has two strikes and one surest reason. The history is still there. A mark keeps its own ignorance: no name, no time.
- **A comparison on the rider's own map, then nothing left behind.** Honest size: one price from public facts, two plans, one answer that is "yes" for every rider we can work out. The rollback earns its keep only when other riders are priced.
- **One question over a whole field's heat.** Which riders went round a tree because of one crash? Captures already hold the heat's events, riders and intents. With holds linked to the event that caused them (section 9),
  the answer is one path, `Event <-BECAUSE- Hold <-HOLDS- Intent -BY-> Rider`. This is the best evidence the package can show, and it is the headline query of the pull request.

What it makes possible next, not claimed now: the reason on screen (3, 5, 7); a rider told by a team mate, with
who told whom (4); trunks that outlive the heat (6); a trial over more than one door.

**What we must not claim.** That the graph makes riders faster than an array would. That the trial finds
something a rule per fork would not. That the trial works out *where* to go. That snow, forks and feelings sit on the same places: trunks and beliefs do, through `Spot`; the others do not.
That riders learn on courses with no trees on the piste.

## 5. The mind's defaults after this package

| Source of intents | After | Why |
| --- | --- | --- |
| Route lanes (`routes`) | **Off** | Maintainer's decision. The gain, 2.2 to 2.9 falls a heat on Rising Wolf, came from prices all riders start with; learning added 1% [-15, 15]. It cost overtakes there (-1.86 a km, r3) [read, `B/an-arms.md`, `B/an-arms-skeptic.md`] |
| Lanes round believed ice and wells (`hazards`) | **Off** (R5 applied) | On Rising Wolf they changed falls by +0.11 [-0.21, 0.43] and overtakes by -0.20 a km [-0.88, 0.45] [read, `B/an-attrib.md` section 5]. Better snow knowledge gave little: oracle against public -0.32 falls [-0.97, 0.34] on two courses, though -0.63 s [-1.17, -0.10] [read, `B/an-hazards-skeptic.md`]. They never act on Lake McDonald or Logan Pass. Garden Wall is still to be read in `exp-holds-1` |
| The trial's refusal (`veto`) | **Off**, removed from production | Refusals cost 1.33 s to the riders refused, and about 2.4 s on Garden Wall [read, `B/an-contests-skeptic.md`, `B/an-hazards-skeptic.md`] |
| The trial and its entrance (`trials`) | **Own switch. On only if R4 passes in every cell** | It raises entry from 21-25% to 73-99% [read, `B/an-contests.md`], and the saved data say it is likely to miss a mark (section 8) |
| Payoffs (`payoffs`) | **Off**, still recorded | 0.00 places [-0.07, 0.06], -0.02 s over 400 paired heats [read, `B/an-contests-skeptic.md`] |
| Feelings | **On** | Package 3 builds on them. No effect is claimed: on three courses they change no measure repeatably, and cost nothing measurable [read, `B/an-attrib.md`] |
| Recover | **On** | It is the only use of a snow belief left in a race. Falls -0.06 [-0.15, 0.03] on Rising Wolf, nothing elsewhere [same]. No effect is claimed |
| Holds from trunks | **On** | Riders without minds who saw a strike: -2.00 falls a heat [-2.56, -1.44], overtakes 1.011 of control, Rising Wolf, r3 [read, `JM`; re-run]. On the full mind, -2.77 [-3.54, -1.99] and overtakes 0.00 a km, but there riders knew every strike at once [read, `B/an-hazards-skeptic.md`] |

Three things to know:

- `H/scripts/relate/minds-runner.mjs` has its own defaults (`routes = true`, `payoffs = true`). Changing only
  `openMinds` would leave every comparison racing the old mind. Change both.
- `treeSight()` in `H/src/relate/think.js` reads `lattice.trees`. It is what a rider can see now, and with routes and
  hazards off only `feel()` uses it, to avoid a contact beside a tree. It predates this package. No hold and no new
  statement reads it. **The limit "no statement or module may read the course's list of trees" is not met by that old
  line.** The choice is the maintainer's: see "For the orchestrator" in section 6.
- With routes off, snow no longer needs map prices. Today `mind.map` alone decides whether the record reprices (`H/src/relate/record.js`), and the trial still needs `mind.map`.
  So the mind gets a flag, `reprices` (true when `routes` or `veto` is on), passed to the worker through `mindView`. `pricedAtOnce` asks for it too, so the record writes `mind.sawSnow`; and
  `repriceMany` (`H/src/relate/pricing.js`), the one place that crashes, disproofs and gossip all go through, returns at once without it. The priced path stays behind `routes: true` for the `present` arm and its tests.

## 6. Decision rules, written before the results

"Block" is seeds 1-50 or 51-100. "Clear" is a 95% interval that excludes zero. "Pooled" is r2 and r3 together. Tuning seeds only.
Where a report and its skeptic differ, the skeptic wins. One cell at 100 seeds is uncertain by about +-0.65 to 0.75 falls [read, `B/an-arms.md`], so a pooled pair by about +-0.5.

**Which column answers what.**

| Question | Column of `exp-holds-1` | Why |
| --- | --- | --- |
| Does the mind we would ship meet the marks? | **`payoffs`** against the control | It is the only candidate that does not act on payoffs |
| Does a mind with trunks and no entrance meet the marks? | **`entry`** against the control | It still acts on payoffs. A reading, not a verdict |
| What did one part cause? | The candidate (`mind`) minus that part's arm | Both act on payoffs, so the difference is the part |

The H2 run repeats the causes with `--payoffs off`, and that run decides where the two differ. A trunk effect is never read as mind against control: other sources and the entrance sit in between.

**R0. Garden Wall first.** If falls in the `payoffs` column are over 1.05 in any Garden Wall cell, nothing is registered until the source is found. `exp-attrib-1` cannot find it:
it raced Logan Pass, Rising Wolf and Lake McDonald only [read, `<worktrees>/x-attrib/scripts/relate/experiment-plan.json`]. It needs an attribution run that includes Garden Wall and Numa Woods. No fork entrance acts on Garden Wall, so R4 cannot fix it.

**R1. Do trunk holds ship at all?** Yes if, for the candidate minus `trunks` on Rising Wolf at 30:

- falls are lower by at least 1.0 a heat, pooled, clear, with the same sign in both blocks;
- overtakes are at least 95% of the `trunks` arm;
- Garden Wall is not clearly worse in falls.

1.0 is twice the pooled noise of about 0.5. If R1 fails at `saw` with `falls`, try `strikes` (R3), then `marks`, each one turn late. If only `heard` would pass, no level this package may ship does: stop, and tell the maintainer that the map needs package 4.

**R2. Which level of knowledge?** Start at **`saw`**. The level `own` races like the arm `trunks`: the same rider strikes the same trunk twice 0.00 to 0.03 times a heat [read, `JM` S3; re-run]. Own strikes are kept for package 6.
Take `marks` only if it saves at least 0.7 more falls than `saw` on Rising Wolf, pooled, clear, same sign in both blocks, and does not clearly add falls or lose overtakes on Garden Wall. 0.7 is one cell's noise.

- The maintainer asked for "hit or saw hit", so `saw` needs only R1, not a gain over `own`. The 0.7 bar governs `marks` alone.
- `marks` counts only from a run where a mark waits one turn (section 3.3).
- **`marks` is off by default until package 7 draws the mark.** No mark is drawn today; a player would see a rider avoid a tree for no visible reason. Shipping it undrawn is not mine to decide (below).
- `heard` is a ceiling and never ships here. If `heard` minus `marks` is under 0.7, tell package 4 there is little left for it to win on falls.
- The rule uses Rising Wolf because on Garden Wall the dodge saved 0.20 [-0.41, 0.01] [read, `B/an-hazards-skeptic.md`]. Garden Wall can veto. It cannot promote.

**R3. Does a strike without a fall teach?** Yes, unless the arm `teach-strikes` is clearly worse than `teach-falls` in falls, or drops
overtakes under 95% of control where `teach-falls` did not. It needs no gain: a rider that hits a tree has learned
where it is, and the simpler story should win a tie. The answer sets the `teach` option of `perceiveRace` and nothing else.

**R4. The fork entrance.** It is on by default only if, in the `payoffs` column, **falls are at most 1.05 and overtakes at least 0.95 in every cell of Logan Pass, Rising Wolf and Numa Woods** (r2, r3; unpaced, 30: twelve cells, both measures).
On a miss, the arm `entry` says whether the entrance is the cause.

1. All pass: on.
2. A miss, and without the entrance that cell passes, or moves back by more than its miss: **off by default**. Trunks go on alone. The trial is built, tested and reported as working and as missing the mark. The maintainer chooses from the list below.
3. A miss, and the entrance is not the cause: look for the cause first. **Nothing is registered meanwhile.**

There is no rule per course and no rule chosen after seeing which course missed. Neither "only when clear" nor "only some" is built unless the maintainer asks.

**What the trial may weigh:**

| Input | Build it? | Why |
| --- | --- | --- |
| Riders seen heading for the same gap | Only if the maintainer picks option (b) | Never raced. See its likely effect below |
| The rider's own flight length | No | On two of three courses the fork's jump is the first, so no flight has happened yet |
| Known trunks on the way in | No | None stands there on a measured course [read, `B/design/check-realist.md` finding 3]. If one did, a trunk hold already wins over a band |
| Ice in the fork, scars, risk | No | Measured as wrong or useless (section 3.4) |

**R5. Hazard lanes** stay off unless the arm `hazards` saves at least 0.7 falls on Rising Wolf or Garden Wall, pooled, clear, in
both blocks, with overtakes at 95% or more. If they return, the pull request says part of that is scouting, not learning.

**R6. Feelings and recover** stay on unless an attribution run shows one of them, alone, moves a mark cell from pass to miss.
Then report it to the maintainer. Package 3 owns feelings; do not cut them here silently.

**What the results decide so far.** From `B/an-attrib.md`, before its skeptic, on the old mind (routes on), seeds 1 to 100:

| Rule | Reading | Decision |
| --- | --- | --- |
| R5, hazard lanes | Falls on Rising Wolf at 30: +0.10 [-0.51, 0.72] (r2), +0.21 [-0.36, 0.78] (r3). The rule asks for -0.7, clear | **Off.** Garden Wall was not raced; `exp-holds-1` may still reopen it there |
| R6, feelings and recover | No cell goes from pass without the source to miss with it. No effect is clear in both blocks at both pacings | **On.** Told to the maintainer: by the project's own test they are not done, since switching either off changes nothing a table can show |
| Defaults for routes and payoffs | Routes off: no miss in 12 cells. Payoffs on or off: no repeatable effect | As decided |
| R0 to R4 | Not covered by that experiment | Open |

Two warnings it gives this design:

- **Dropping the refusal has a price on Rising Wolf.** With the old trial off, one more shortcut is taken a heat, and overtakes miss in three of four cells (0.928, 0.934, 0.945; 0.956). The effect itself is not clear (+0.83 a km [-0.51, 2.19] for having it, r2).
  It points the same way as section 8: more riders in the fork, fewer passes. It applies to the design even with the entrance off.
- **The overtakes gap on Rising Wolf, r2, is unexplained.** No one source closes it, and the sources may interact. So "routes and payoffs off" is not known to fix it.

### For the orchestrator

**1. The entrance against the marks.** The maintainer decided that the trial works out a way in, and that the two marks hold in every cell. The saved data say these two are likely to conflict (section 8). This should go to the maintainer now, not after the run.

| Option | What it costs |
| --- | --- |
| (a) Ship trunks; the trial stays built and off by default, reported as working and missing the marks | The trial has no visible act in a default game. The maintainer's trial decision is not met |
| (b) Race "only when the way is clear" once: 0.5 s for each rider in view ahead on the fork's side | One more run, and a rule never raced. One rider ahead would turn 61% of Logan Pass answers to "no gain", **none on Rising Wolf**; three riders 23% there [arithmetic, scouted riders]. So it may help falls on Logan Pass and can hardly help overtakes on Rising Wolf. At the start, "riders ahead" is mostly the start slot |
| (c) Send only some of the riders | Measured, and it does not save the passes: on Rising Wolf at 30, 4.4 shortcuts a heat gave overtakes of 0.893, and 6.0 gave 0.875 [read, `B/design/work-visible/price.txt`] |
| (d) Ship the entrance and accept a miss | A hard mark is missed knowingly. Only the maintainer can do that |

I would take (a) unless R4 passes. It keeps both marks reachable and claims nothing false.

**2. Marks in the snow before package 7 draws them.** Ship `marks` undrawn (riders seem to know things for no visible reason), or wait (the saving waits too). I would wait.

**3. `treeSight()`.** Accept it as sight and say so (free), or drop the check from `feel()` and measure again (a code change and a run). I would accept it.

**4. An attribution run with Garden Wall and Numa Woods**, needed at once if R0 fires. Starting it now costs a run; waiting costs its duration later. It should race the quiet mind (feelings and recover only, no trunks, no entrance) as a column: no arm so far shows it, and `B/an-attrib.md` can only estimate it.

**5. The H2 run's settings.** `--payoffs off`, five courses, r2 and r3, unpaced and 30, arms `trunks`, `entry`, `hazards`, `teach-strikes`, `knows-marks`, `knows-heard`, with marks one turn late. Without `--payoffs off` it again describes a mind we do not ship.

**6. The held-out plan.** Which 400 seeds; five courses; and whether 60 is listed. #430 names three pacings, `B/plans/final-template.json` has them, and 60 races exactly as unpaced in this harness.

**7. Misses by luck.** With 40 checks at 400 seeds, a mind truly equal to the control can still miss one (section 8). What happens then should be agreed before the run.

## 7. Pre-registration

| Feature | Primary measure | Direction, smallest effect that counts | Off arm | Courses | Limits that must also hold |
| --- | --- | --- | --- | --- | --- |
| **Map** (trunks learned) | Falls a heat | Fewer, at least 1.0, pooled over r2 and r3 | `trunks`: strikes recorded, `mind.turnAhead` sent, its trunk rows thrown away | Rising Wolf decides. Garden Wall, Numa Woods reported. Logan Pass, Lake McDonald: "nothing to learn, no effect" | Overtakes at least 95% of the off arm |
| **Trial** (way in) | A shortcut taken, per heat | More, at least 1.0 | `what-if` (`trials: false`) | Logan Pass, Rising Wolf, Numa Woods together. Others: "no such jump, no effect" | Falls at most 1.05 and overtakes at least 0.95 of the off arm; mean finish time not clearly worse |
| **Payoffs** | None in package 1 | | | Package 6 registers it | |

- **If the entrance ships off**, `what-if` is an arm with it *on*, and the trial's row is reported as a feature that is built and not in the default mind.
- **The trial's +1.0 is met by construction.** The study's entry rates suggest 4 to 6 [estimate]. It shows the switch works, not that the act is worth having. The limits are what a reader should look at.
- **Which seeds.** Feature arms run on the **first 100 of the registered 400**. Seeds 1 to 100 will have chosen the level, the entrance and the defaults, so an effect measured on them is flattered.
- **Pacing.** Unpaced and 30, and a feature must pass at **each**. 60 races exactly as unpaced here; the pull request says so and does not count it as a third result.
- **The new plan** names: courses Logan Pass, Rising Wolf, Lake McDonald, Garden Wall, Numa Woods; r2 and r3; unpaced and 30; arms `trunks`, `what-if`, and `repeat` (the default mind raced again). The template's arms `map` and `knowledge` switch nothing a rider does once routes are off:
  `comparison-plan.mjs` should refuse them then. `payoffs` is dropped.
- Secondary, map: falls with cause `tree`, first and repeat tree falls apart, overtakes a km. Secondary, trial: finish
  time, missed gates. When everyone goes in, nobody gains places, so place is not expected to move [read, `B/an-contests-skeptic.md` section 4].
- A feature counts if the interval is clear and the mean reaches the smallest effect. Counts of intents, holds or trunks known appear nowhere as evidence.

**Learned share of the map.** Before: 1% [-15, 15] of the old route effect came from what the rider learned [read, `B/an-arms-skeptic.md`]. After, no rider starts with a trunk, so all the information is learned.
That says where the information came from. It does not say it did anything, so do not print it as "100%". The two figures measure different things. Show instead:

1. **Where the saving falls.** Split tree falls into first strikes at a trunk and repeat strikes. If learning is the cause, only repeats go down. The study shows that signature: when every rider knew, repeats went from 5.15 to 0.62 a heat and first strikes from 4.35 to 4.65; when riders knew what they saw, 5.15 to 2.98 and 4.35 to 4.45 [read, `JM` S9; re-run]. Report the share of the saving that is repeats.
2. **Nothing happens before something is learned.** Mind and `trunks` are the same event for event until the first learned trunk is acted on. Count the heats in which this holds. It must be all of them.
3. Two tests: a freshly seeded mind has no `Trunk`; with none learned a rider takes no `avoid` hold.

A decoy arm (the same trunk moved a fixed distance sideways) would close the last doubt, that any steering at that time would do. Not built: 1 and 2 already separate learning from steering in general, and it costs an arm. Build it if a reviewer asks.

## 8. The two marks

Falls at most 1.05 x control, overtakes at least 0.95 x, point estimate, 400 held-out seeds. Five courses, two rule sets, two pacings: **20 cells and 40 checks**.
The plan today names three courses [read, `B/plan400.md`].

Nearest evidence for the mind without its entrance: the present mind with steering off. On tuning seeds all 12 cells passed (falls 0.945 to 1.046, overtakes
0.961 to 1.002), but on resampling at least one check failed in 90% of draws [read, `B/an-arms-skeptic.md`]. That mind still had the
trial's refusals, payoffs and hazard lanes.

**What the entrance did when riders were sent early** [read, `JM` B1 and B2, scripts re-run; r3 only; most minded runs also steered by routes, on both sides of the "sent minus not sent" rows]:

| Course, how | Falls against control | Overtakes against control |
| --- | --- | --- |
| Logan Pass, whole field, no minds, 40 fresh seeds | **1.26**, +1.15 +-0.91 | 1.04 |
| Numa Woods, same | **1.18**, +0.45 +-0.69 | 0.98 |
| Rising Wolf, same | **1.11**, +1.30 +-1.29 | **0.920**, -5.2 +-6.5 passes |
| Rising Wolf, half field, full minds, 30, seeds 1-40 | | **0.875**; sent minus not sent -7.2 [-11.3, -3.3] |
| Same, unpaced | | **0.891** |
| Rising Wolf, fresh seeds, 30 / unpaced | | 0.976 / **0.847** |
| Logan Pass, half field, sent minus own draw, unpaced / 30 | +0.80 [0.24, 1.40] / +0.01 to +0.33 | 0.948 at 30 |

Forecasts, all **[estimate]**. Bold is a likely or possible miss.

| Course | Control falls r2 / r3 [read] | Falls, with entrance | Falls, without | Overtakes, with | Overtakes, without | What could break it |
| --- | --- | --- | --- | --- | --- | --- |
| Logan Pass | 4.26 / 4.20 | **1.0 to 1.3** | 1.02 to 1.04 | **0.94 to 0.99 (r2)**, 0.97 to 1.0 (r3) | same | The entrance. And r2 overtakes: with routes off on 60 fresh seeds 0.942 [0.913, 0.969] [read, `B/an-overtakes-skeptic.md`] |
| Rising Wolf | 13.00 / 12.01 | 0.85 to 1.04 | 0.80 to 0.95 | **0.87 to 0.98** | **0.94 to 1.0** | The entrance. Without it, the dropped refusal: routes off gave 0.961 and 0.980 (r2) with refusals still on, and they may be worth 0.02. Under r3 about 0.5 overtakes also go with each fall prevented |
| Lake McDonald | 4.58 | no entrance | 0.94 to 1.05 | no entrance | 0.97 to 1.0 | **r2 at 30 stood at 1.046** with steering off. If that is the truth, 400 seeds pass it about 6 times in 10 |
| Garden Wall | 3.65 / 3.51 | no entrance | **1.0 to 1.45, unknown** | no entrance | **0.90 to 1.0** | See below |
| Numa Woods | 2.65 / 2.33 | **1.0 to 1.2** | about 1.0 | **0.90 to 1.0** | **0.90 to 1.0 (r2)** | The entrance, and r2 overtakes at 0.896 with routes off |

(Control figures: `B/an-arms.md`; Garden Wall and Numa Woods: `JM` S8, which also gives overtakes a km: 23.6 / 24.4 and 28.7 / 28.8.)

- **The saving on Rising Wolf may look small in the total.** Steering off is level with the control (0.976 to 1.041). Learned trunks saved 2.00 when riders saw 120 m ahead; the build sees 80 m. In 25 of 26 repeat strikes checked on the holds branch the rider held nothing: it was over 80 m back, on a fork, or the strike had caused no fall [read, `B/holds-verify-1.md`]. The entrance adds 0 to 1.3 falls back. So the trunk effect is reported against its own arm.
- **Garden Wall.** Every saved arm without route steering is far worse: routes and trial off 1.45 (r3, 20 seeds), routes off 2.10 (r3) and 1.88 (r2) [read, `JM` B3; re-run]. In the nearest arm the excess is tree falls (+1.15 of +1.25). Learned trunks cannot win it back: only 0.15 to 0.7 tree falls a heat there are at a trunk already struck.
  Those arms kept hazard lanes and payoffs, which this design turns off. Whether that is enough is unmeasured. R0 stops the package if not.
- **Low counts.** On Garden Wall the allowance is about 0.18 falls. A mind truly equal to the control would miss one falls cell there about one time in 14, and a Numa Woods cell about one in 30 to 100 [estimate, from the spreads of earlier arms]. Over 40 checks, at least one miss by luck is perhaps one in five to one in three for an equal mind, and more for one that is a little worse.
  This is not a request to change the mark. The report must show the interval beside each miss.
- If the truth on Logan Pass is 1.10, a cell of 100 tuning seeds passes about 3 times in 100 [read, `JM` B2]. So R4 is likely to end at outcome 2.

## 9. Tape and replay

**What an intent stores.** `holds: [...]` on the intent, only when there are some, as track H built it:

- `{ kind: 'avoid', line, d, x, cause: { kind: 'trunk', how, rider, t, seq, heat, trunk } }`
- `{ kind: 'band', line, from, to, lo, hi, cause: { kind: 'entry', fork, t, saves } }`

**Reason.** A turn with nothing but holds is logged with reason `map` today. Add the reason `held` to `REASONS`. `map` means a
route lane, and a missed read clears a `map` intent (`hasRoute`, `H/src/relate/minds.js`), which a hold does not want. Behaviour follows from
`holds` being present, not from the reason, so tapes written with `map` replay as before. Keep `piste`, `map` and `payoff` for old tapes.

**Replay.** `tapedMinds` hands each logged intent to `hold.take`, which stores its holds until the rider is past the place. `heldSteer` is a plain
function of the race and the hold. Relate is not needed. Nothing changes here. A hold taken on tick n is on the tape at tick n.

**In the air** a hold keeps steering, as raced. About a fifth of the gain from steering round trees in view came from this
[read, `B/an-hazards-skeptic.md`]. Turning it off would be a new experiment.

**The capture gap, and the showcase.** `capture.loadIntents` and `capture.intentLog` list their fields, and `scripts/relate/explore-capture.js` (it is under
`scripts/`, not `src/relate/` as the brief has it) copies a fixed list. All three drop `holds`. A property cannot hold a map, so holds become nodes, each tied to the event that caused it (untested):

```js
export const intentSeq = statement('capture.intentSeq',
  'CREATE INDEX intent_seq FOR (i:Intent) ON (i.seq)', 'schema', null)

// $holds: [{intent, n, kind, line, d, x, side, from, to, lo, hi, cause, how, rider, t, event, fork, saves, trunk, drop}]
// event: the seq of the strike, or null for a way in. It is not kept as a property: the edge says it.
export const loadHolds = statement('capture.loadHolds',
  `UNWIND $holds AS h MATCH (i:Intent) WHERE i.seq = h.intent
   CREATE (i)-[:HOLDS]->(b:Hold {n: h.n, kind: h.kind, line: h.line, d: h.d, x: h.x, side: h.side,
     from: h.from, to: h.to, lo: h.lo, hi: h.hi, cause: h.cause, how: h.how, rider: h.rider,
     t: h.t, fork: h.fork, saves: h.saves, trunk: h.trunk, drop: h.drop})
   WITH b, h
   OPTIONAL MATCH (e:Event) WHERE e.seq = h.event
   FOREACH (x IN CASE WHEN e IS NULL THEN [] ELSE [e] END | CREATE (b)-[:BECAUSE]->(x))`, 'write', 10)

export const intentLog = statement('capture.intentLog',
  `MATCH (i:Intent)-[:BY]->(r:Rider)
   RETURN i.tick AS tick, i.t AS t, r.id AS rider, i.reason AS reason, i.tactic AS tactic,
          i.lane AS lane, i.target AS target, i.expiry AS expiry, i.seq AS seq,
          COLLECT { MATCH (i)-[:HOLDS]->(h:Hold) WITH h ORDER BY h.n RETURN properties(h) } AS holds
   ORDER BY seq`, 'read', 5)

// The headline query: who went round a tree because of which crash, and when each first acted.
export const becauseOf = statement('capture.becauseOf',
  `MATCH (e:Event)<-[:BECAUSE]-(h:Hold)<-[:HOLDS]-(i:Intent)-[:BY]->(r:Rider)
   RETURN e.seq AS strike, e.t AS struckAt, h.how AS how, r.id AS rider, min(i.t) AS firstActed
   ORDER BY strike, firstActed`, 'read', 5)
```

- `captureSteps` flattens the holds into rows; absent fields are `null`. `load-capture.mjs` prints kind, place, cause and the headline query.
- `properties(...)` is used in `mind.react` already. `h {.*}` has no precedent, so it is not used. Check that the native CLI runs the same text, and that `Event` has an index on `seq` before the holds load.
- For a mark, `BECAUSE` in a capture points at the strike. The capture is the heat's own record, kept by the game. The rider's private graph still has no name for it.
- One round trip through the tape *file* with holds in it goes with the holds test: only copies in memory were raced so far.

## 10. Cost

Measured, 7 riders, 60 s on GitHub, Rising Wolf, final writes code [read, `B/writes-work/gh/exp-arms-1/exp-arms-1-frames-{1,4}/frames.log`]. "After" is **[estimate]**, assuming the same number of turns.

| | 1x now | 1x after | 4x now | 4x after |
| --- | --- | --- | --- | --- |
| Turns | 394 | same | 284 | same or a few more |
| Decision reads | 394 | 394 | 289 | 289 |
| Records | 317 | 317 | 231 | 231 |
| `map.replan` | 211 | 0 | 239 | 0 |
| `mind.rank` | 27 | 0 | 15 | 0 |
| Trials x messages | 7 x 5 | 0 in the race, 7 x 1 while loading | 7 x 5 | 0 in the race |
| **Messages a second** | **16.4** | **11.9** | **13.5** | **8.7** |
| **Messages a turn** | **2.5** | **1.8** | **2.8** | **1.8** |
| Decision read, median | 1.1 ms | 1.1, or about 1.5 with `turnAhead` | 5.2 ms | 5.2, or about 7 |
| Record, median | 6.1 ms | about 4 | 35 ms | about 24 |

- On Numa Woods the trial falls in the race: one message a rider, once.
- The record falls because `mind.recordSnow` (24 ms at 4x) becomes `mind.sawSnow` (13.3 ms) and `map.reprice` (9.6 ms, 31 calls) stops. This needs the `reprices` flag of section 5.
- `mind.recordStrike`: about 2 ms at 1x and 12 at 4x, like `mind.sawSnow`. With `saw`, perhaps 1 to 3 riders write one per tree strike. With `marks`, up to
  about one write per rider per strike: at 13 falls a heat, under 100 a heat over the field, or under 1 a second. All in the worker.

**The 4x marks.**

| Mark | Now | Expected |
| --- | --- | --- |
| Page median under 3.5 ms | 0.7 | about the same |
| Page p95 under 7 ms | 4.5 and 5.4, two GitHub readings [read, `B/writes.md`, `B/writes-verify-1.md`] | a little lower. At 4x `map.replan` sends were 74 of about 218 ms on the slowest frames, but at 1x almost all of it was `mind.turn` (82.8 against 2.3), so part of the cost may move to whichever message goes first |
| Late turns under 2% | 0 | 0 to 1%. The wider read is the risk |
| 90% of finished turns commit all writes | 231 of 231 with work, 53 empty | same, given that a failed trial cannot lose the record (3.4) |

**The risk is the 8 ms timeout.** `mind.turn` has a 5.2 ms median and 12.6 ms p95 at 4x, and timed out 5 times in 289, each retried in time [read, same log]. `mind.turnAhead` is wider. It is sent only while something may be ahead (3.3).
On Rising Wolf, the frame-budget course, that is still the first 182 m if the entrance is on, and later whenever a rider knows a trunk further down. Bar for the
build: at 4x, over at least two samples, no late turn, and timeouts of the decision read at most double today's. Over that, split off `mind.holds`. Time the first call of `mind.turnAhead` and `mind.wayIn` at 4x on their own, to show that the warm-up works.

**Not in the monitor.** The page marks count Relate messages only. The strike scan each turn and the holds each tick are plain JavaScript outside it. They are small by reading; time them once.

**Memory.** At most one node per strike and place, plus four relationships: a few dozen small nodes a rider. Well under 0.1 MiB a mind [estimate]. The first heat
grows 9.75 MiB against 20 [read, `B/writes.md`]. No repricing also means fewer writes to the log. The per-heat census in `tests/circuit/memory.test.js` must still pass.

**Size.** All JavaScript is at 574.4 of 581.6 KiB [read, `B/writes.md`], before track H's code. About 3 to 4 KiB more is likely [estimate], with the old and the new trial both present. If it does not fit, the old trial goes first, which means dropping `present` earlier; else the budget is raised with a reason in the pull request.

**What still needs the plan, and what can go.**

- *Needs it:* the trial plans over `MCell`, `MGLIDE`, `CutCell`. The graph view and inspection draw `MCell`. If the entrance ships off, nothing in a default race plans on the map.
- *Stops running:* `map.replan` in a race, price updates from snow.
- *Kept behind options:* `replan`, `repriceMany`, `recordSnow`, the `follow` branch of `steer()`, the old trial and its door. The arm `present` needs them until the marks are judged.
- *Can go after the merge:* those, `mind.rank`, `rank()`, `learnedIntent()`, `mind.shortcut`. Removing them moves tests, so it is a separate change.

## 11. Build plan

| # | Piece | Files | Needs |
| --- | --- | --- | --- |
| A | Merge the writes fixes (66c77e9) into the holds branch, then H2. One small conflict in `minds.js` | merge only | |
| B | Perception: `strikes`, `teach`, and `mark` behind an option; `strikeOf` moves here and `stand-in.mjs` re-exports it, so no other file changes its import | `src/rivals/perceive.js`, one line of `scripts/relate/stand-in.mjs`, `tests/perceive.test.js` | A |
| C | Graph: schema, `recordStrike`, `turnAhead`, `loadFork`, `meansTo`. The record: parts `strikes` and `way` in `hasWork`, `observations`, `applyRecord`; the `reprices` flag in `mindView`, `pricedAtOnce` and `repriceMany` | new `src/relate/statements/holds.js`; `record.js`, `pricing.js`, `mind.js`, `race-host.js`; new `tests/mind-holds.test.js` | A |
| D | Trial. **First step: the check of 3.4 on the engine, every persona, grid and slot.** Then `door`, the flight price, `wayIn`, `trial()` and its worker message | new `src/relate/trial.js`; `map.js`, `statements/shortcut.js`, `race-client.js`, `race-worker.js`; `tests/shortcut.test.js`, new `tests/trial.test.js` | A |
| E | Capture, headline query, and the overlay read of `Trunk` and `Strike` | `statements/capture.js`, `statements/graph-view.js`, `scripts/relate/explore-capture.js`, `load-capture.mjs`, their tests | A; the overlay part needs C |
| F | Wiring: turn order, the trial on the loading screen and in the turn, catching its failure, `state.furthest`, holds from rows, defaults, reason `held`, `mind.choice`, and the trial without a worker | `minds.js`, `think.js`, `learn.js`, `src/rivals/intent.js`, their tests | B, C, D |
| G | Harness: runner defaults, `mindEngine` fakes `trial` as it fakes `record`, arms, the `--candidate` flags and tree-fall columns read from the graph, equivalence | `minds-runner.mjs`, `comparison-plan.mjs`, `compare.mjs`, `mind-measures.mjs`, `stand-in.mjs`, `tests/comparison-plan.test.js`, new `tests/minds-equal.test.js` | F. The `mindEngine` part goes to F's author first |
| H | Browser frames at 1x and 4x, memory, size, distribution, guides | `tests/browser/frame-budget.spec.js` (new names, and how many riders held the band before the jump), `tests/distribution.test.js`, `CONTRIBUTING.md` | F |
| I | **The built mind on seeds 1 to 100, all 20 cells, final arms** | no file | G, H |
| J | Register the 400 seeds and race | orchestrator only | I |

**I is a gate.** The experiments race a stand-in: no engine cost, a different moment of learning. The 400 seeds are registered only if every point estimate in I passes and none of R0, R1 and R4 is open.

**At the same time:** B, C, D and E. Overlaps to settle first: `race-host.js` belongs to C, and D gives it two lines (`wayIn`, only in a rolled-back transaction, and the `trial` operation). `mind.js` belongs to C, which adds D's warm-up line. The `loadFork` step is added in `map.js`, which belongs to D: C gives the statement's name and parameters. E's overlay waits for C's labels.
F is one person's job, since it is all in `minds.js`.
**Trunks first:** D and the trial half of F can be left out or finish later without holding up the rest.

**Tests each piece needs.**

- **B.** Own strike; strike in view and out of view; a strike in the air followed by a fall; a fall in view whose strike was not; `teach: 'falls'` drops a strike with no fall; a mark at 79 and 81 m, with no rider and no time; none on another line; same result twice; `seen` unchanged.
- **C.** Each statement alone. Two strikes one trunk, both sides of it. `saw` then `crashed` keeps `crashed`; the reverse too. A mark has no `BY` and no `t`, and the row says so; `saw` after `mark` adds both. The row's reason names the strike, the rider and the trunk. A second strike beside a known trunk leaves no stray `Spot`.
  A turn whose only news is a strike is not empty. A failed record leaves nothing and is written whole next turn. `mind.turn` and `mind.turnAhead` agree on the first three columns. `reprices: false` writes `mind.sawSnow` and never `map.reprice`, also after a crash, a disproof and a tip.
- **D.** The whole graph is unchanged after a thousand trials (existing checksum). A rider past the take-off gets no row. The saving equals the difference of two plans made by hand. A row for every rider of the cast. Silent on Garden Wall and Lake McDonald. One test per setting of `door`.
- **E.** Holds survive load and read-back in order. The headline query finds the riders of a made-up heat, by hand. An old capture without holds loads. The overlay draws a trunk and its strike, each with a key.
- **F.** A turn with nothing ahead sends the same read as today, and returns to it after the last known place. No `map.replan`, `mind.rank` or `piste` intent by default. **A trial that throws, and a trial that never answers, each still leave one whole record.** A dropped record carries its way on. The trial runs once a fork. A missed read leaves holds alone. A missing choice leaves the rule. Payoffs on: the first row is the intent.
- **G. The main one:** *a heat raced on graph rows equals the heat raced on stand-in rows, event for event*, at the shipped level, r2 and r3, Rising Wolf and Numa Woods, unpaced and 30.
  Round both to the millimetre first, as `perceive` does. The stand-in must learn at the same moment (strikes and marks: after the record). Until that holds, the experiment does not describe this code. About 16 minded heats, 5 to 10 s each [estimate]: give the file its own place in the test shards.
- **G also:** a silent mind equals its control; the tape replays with Relate absent, once through a file; `present` equals today's mind.
- **H.** `tests/distribution.test.js` looks for `mind.recordStrike` and `mind.turnAhead` in the offline file by name.

**What moves in existing tests, and why it is not loosening.** The rule: a test that names an old behaviour keeps its assertions and names the old option. Where it is a whole-heat check, **the same check is added for the default mind**, so the long runs (1,000 turns, no errors, "frame" equals "due", page path equals worker path) cover the mind that ships.

| Test | Change | Why |
| --- | --- | --- |
| `tests/shortcut.test.js`: "a belief in ice... cuts the take rate by half", "real scouting... changes a fork entry to a piste veto" | Name `veto: true`. Add "never refuses" for the default | The maintainer removed the refusal |
| same: "a busy turn skips the trial...", the two suspended-trial tests, "each Hidden Lake fork..." | Name `veto: true`. Add the same for the new trial | They drive the old trial |
| same: the pricing tests of `mind.shortcut`; `tests/shortcut.js`; `tests/gossip.test.js` | Unchanged: the default door is `'sign'` | Still true |
| `tests/mind-loop.test.js`: "an eight-rider minds heat on Rising Wolf..." | Name the old options for the intents and calls it lists. Add the default mind | Reasons `hazard` and `map`, and four calls, go from the default |
| same: "a permanently slow write...", "snow and the route survive..." | Name `routes: true`. Add the default | They count `map.replan` |
| same: "a rider that believes in ice... rides another lane" | Name `hazards: true` | It tests the option |
| `tests/mind-record.test.js`: "a record that can never be written..." | Name `routes: true`. Add the default | It counts `map.replan` |
| same: "a turn sends its decision read..." | Name the old options. Add the default: one read, one record, no more than one trial a fork | It also asserts `mind.recordSnow`. The new bound is tighter |
| `tests/mind-map.test.js`: "a remembered good line pulls the rider right...", "sparse draws retain the route..." | Name `routes: true` | They test the option |
| `tests/mind-turn.test.js`, `tests/payoff-choice.test.js` | Name `payoffs: true` where a race acts on them | Same |
| `tests/comparison-plan.test.js` | The arms' exact contents change with the defaults | The new contents are listed as strictly |
| `tests/graph-view.test.js` | Two labels more | An addition |
| `tests/intent.test.js` | `REASONS` gains `held` | An addition |
| `tests/timing/shortcut.test.js` | Kept for the old trial. The new trial is timed beside it under the same limit | Never raise it |

**Golden files that must not move: all of them.** `tests/fixtures/golden-heats*`, `golden-trace`, and the baked lines and packs. No heat without a mind reaches this code. If one moves, stop.

## 12. Rules check

- **Frozen policies; silent mind equals control; replay without Relate:** no policy file is touched. Both are tests in G.
- **Behind `?relate=1`, lazy, out of `Glacier-Rush.html`:** new code is in `src/relate/`, `src/rivals/perceive.js`, `holds.js`, `intent.js`. `tests/distribution.test.js` checks the new names.
- **Cypher as named constants through the gateways; small parameters:** yes.
- **Row predicates in `WHERE`:** yes, with one inline map that reads a row variable, on a single row (section 3).
- **One committed record per turn:** yes. The trial is a separate rolled-back transaction, and cannot cost the turn its record.
- **No relate reads another:** a rider learns from heat events in its view. No mind reads a mind.
- **No test skipped or loosened:** section 11 gives each change and its reason.
- **Seeds 1 to 100 only:** all rules in section 6 use them. The 400 held-out seeds are registered by the orchestrator, once.
- **Counts are not evidence:** no measure in section 7 counts intents, holds or trunks known.
- **Report faithfully:** sections 4, 5, 8 and 15 state what is weak.
- **Post nothing to GitHub:** nothing posted.
- **Stay in the lane; no edit to `main.js`, `race.js`, `heat.js`, `speed.js`, `policy.js`, `tactics.js`, `marksman.js`:** none needed.
- **No edit to `docs/adr/`:** notes are in section 13.
- **From the brief: no reading of the course's list of trees:** true of everything new. `treeSight()` is an older exception (section 5).
- **From the brief: riders act only on what they learned or on public facts:** trunks are learned, and a mark teaches only a place. Fork, side, jump and entrance are on the map every rider starts with. The pull request says so.

**Text for the pull request:** "A rival goes round a tree only after it hit it or saw it hit. It starts a heat knowing the course map, including where shortcuts and jumps are. For a shortcut behind a jump, a rolled-back transaction on the rider's own map checks that going in is quicker, given that it must be across before take-off. Which side and how far are public facts, and the answer was yes for [count from the engine check] riders. A fixed rule per fork would give the same result."
If the entrance ships off, add: "It is off by default because it missed [mark, course, figure]."

## 13. ADR notes

**Decision.** A mind's decision about a place lasts until the rider is past the place. A rider keeps struck trunks in its own graph with the strike, who struck if it knows, and how it
learned. The decision read returns what to hold and why, from one walk. The trial compares two times and never refuses. Payoffs are recorded and not acted on.
It refines ADR 0051 (an intent may carry holds; "a mind never steers" now has an exception: a hold changes the steer last) and ADR 0029.

**Alternatives rejected.**

| Alternative | Measurement or reason |
| --- | --- |
| Follow a planned route over starting prices | -2.2 to -2.9 falls on Rising Wolf, 1% of it learned; -1.86 overtakes a km (r3) |
| Put the trunk's price on the map and replan | On coarse maps the trunk at 1382 m sits on the wrong lane; lane edges do not clear a trunk [read, `B/design/check-realist.md` findings 4 to 6] |
| Dodge every tree in view | -8.5 falls, but 2.5 to 3.7 fewer overtakes a km, and needs the list of trees |
| Refuse shortcuts by price | +1.33 s to those refused; the price does not rank riders |
| Act on payoffs within a heat | 0.00 places over 400 paired heats |
| Several doors at take-off, one per cell, and let the path choose | More edges to stage, and the band still comes from the public width. The answer stays nearly constant |
| A trunk as a belief: `(:Belief {kind: 'trunk'})-[:ABOUT]->(:Spot)` | It would bring revisions, publishing and the inspector's reads. But a belief is about a cell and has one source: a trunk needs an exact place and many strikes, each with its own source. A new kind would also reach pricing, publishing and revision, whose effects nobody traced. `Trunk` and `Belief` meet at the same `Spot`, so package 4 or 5 can still join them |
| A plain array per rider | Would race the same in this package. Rejected for what packages 3 to 7 need, not for a result |

**Consequences.** Fewer messages a turn. One more read shape. The map is planned on once per fork, or not at all if the entrance is off. Riders on courses without piste trees gain nothing. Tapes gain a reason and `holds`; old tapes replay.

## 14. What later packages inherit

- **3 (feelings with causes).** `Strike-BY->Rival` names who hit the tree, not who pushed them. A shove, the strike it led to and the fall after it are three events with three numbers. `Strike.fall` gives the number of the fall, so a strike can be joined to a `Seen` fall. Joining it to a shove is package 3's work.
- **4 (paddock).** `how: 'told'` and `sure: 3` are reserved. A told trunk needs four things: a read of the teller's trunks (`mind.publishClaims` reads only beliefs), a claim that carries `d` and `x` (`paddock.loadClaims` does not), a write in the listener, and the teller in `mind.turnAhead`'s reason. H2's `heard` arm is the ceiling. No mind reads another.
- **5 (inspect).** `mind.turnAhead` returns the reason with the keys of trunk and strike. The same pattern, without the distance limits, is the "why" view. `cause` on the tape gives it for replays with no Relate.
- **6 (lasting memory).** `Strike` carries `heat` and `seq`, and `Trunk` is keyed by run, so both could be carried over. A rider's own strikes begin to matter there. `mind.choice` is wired; turn `payoffs` on with a table that lasts. It finds a payoff by a joined key, so today that is a keyed table, not a walk.
- **7 (what a player sees).** Draw the mark a strike leaves; until then `marks` stays off. `cause` holds keys (`heat`, `seq`, `trunk`, `rider`), and the relationships between them are always the same: `LEARNED`, `AT`, `BY`. Package 7 writes the path out from those; `cause` alone is not yet the path.

## 15. Not verified

- **No statement here was run or parsed.** The riskiest are `OPTIONAL MATCH` with aggregation inside `COLLECT { }` (3.3), `MERGE` with a `coalesce` key (3.2) and a second `CALL` after a `MATCH` (3.4). Each has a fallback.
- **The table in 3.4 is arithmetic**, a shortest path in JavaScript over the prices `mapSteps` would load. It is not Relate. It covers the 12 riders of the cast, not other personas or a human's grid. The Logan Pass answer turns on one choice, the lane whose price stands for the flight.
- Every "after" figure in section 10, and every forecast in section 8, is an estimate. Nothing raced the mind this design ships.
- The entrance under rules 2: no saved run has it. And its evidence with minds all had route steering on.
- Whether hazard lanes or payoffs explain the falls on Garden Wall. If neither does, R0 stops the package. On Rising Wolf neither has a repeatable effect, which is not encouraging.
- What dropping the refusal costs in overtakes on Rising Wolf once routes are off. No arm switches off both.
- Whether, on Numa Woods at 4x, the trial and the next read finish in time for the rider to cross before the jump.
- The real pace of a rider's turns in a browser that draws 30 times a second.
- The one-turn wait for a mark at the levels H2 races. I read its code, not a result.
- Why the whole field sent into a shortcut falls more elsewhere. The study did not find out.
- The 90 m flight is from traces on four forks. A slower rider may land elsewhere.
- That `mind.report` still gets its outcomes with payoffs off and `contest()` not called. Read, not tested.
- Whether track H's code and this fit the size budget together.
- `exp-holds-1` and H2's report: absent, so R0 to R4 are not applied. `B/an-attrib.md` was applied without its skeptic; if the skeptic differs, the skeptic wins and R5 and R6 must be read again.
- Not read, or only in part: `B/an-marks.md`, `p1/code-map.md`, the body of `B/an-overtakes.md` (its skeptic was read), ADRs 0052 to 0059.
