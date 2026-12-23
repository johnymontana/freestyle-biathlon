# Job: work 1b, the shortcut trial (build it, prove it)

Read `common.md` first. You are the only **builder** of this piece. A fresh verifier checks your
branch afterwards on another machine.

- **Your checkout:** branch `claude/relate-decisions` (pull request #432), at or after commit
  `53fa118`. Take its head as you find it, note the commit, and do not merge later changes.
- **Your branch:** `claude/relate-trial`, created from that checkout. Push only there.
- Every fact marked [arithmetic] below was added up from the map prices in JavaScript, with no
  engine. The Cypher below is a draft that has never been parsed or run. Your first step runs it.

## 1. The goal, as a test a player could apply

In a mass-start heat with minds on Numa Woods, a rider with a clear way and a rival ahead in view
moves across before the jump at 760 m and takes the shortcut Silver Chute, where the same rider with
the trial switched off mostly rides past it. Its graph says why: this fork, so many seconds quicker
on its own map. A leader does not do it, nor does a rider with somebody between it and the fork's
side. On Logan Pass and Rising Wolf, from a mass start, heats with and without the trial are the same.

Until now this was raced with plain JavaScript in place of the graph. After this job the answer comes
from the rider's own graph, and **the heat must be the heat that JavaScript rule races, event for
event**, for every rider the trial gives a way.

**Never claim that the graph rides better than a rule.** A fixed rule per fork gives the same result.
Your report says so, and so will the pull request (decision 12).

### Words

- **Piste, fork, shortcut**: a course has three places where a side line (a fork) leaves the main run
  (the piste). Some forks are signed shortcuts. In code a fork is a `glade`; `i` is its index.
- **Entrance**: before some shortcuts there is a jump, and a rider in the air cannot steer. To get in
  it must be across before the jump. The entrance is a stretch (`from` to `to`, `to` being the fork's
  `enter`), a `side` (1 or -1) and a width (`across`, metres).
- **Row**: one entrance as handed to a rider's decision: `{ from, to, side, across }`.
- **Band**: the hold a rider takes from a row (`kind: 'band'` in `src/rivals/holds.js`): it keeps at
  least `across` metres to the fork's side from `from` to `to`.
- **Door**: the edge of the rider's map graph by which a route enters a shortcut's chain of cells.
- **Trial**: a transaction on the rider's own graph that opens the door at a price, compares the two
  ways to the merge, and is always rolled back.
- **Way**: what is kept of a trial that said yes: this rider, this fork, so many seconds quicker.
- **Stand-in**: the plain JavaScript that gave riders their rows in the experiments, `entrances` in
  `scripts/relate/stand-in.mjs`. **Chase**: its rule, `entrances(heat, { chase: true })`.
- **Station**: a map row every 10 m (`STEP`). Lanes 0 to 8 run across the piste, 4 is the centre. A
  skilled rider's map has every station; others have a **coarse map** with every second one.

## 2. What is known (tuning seeds 1 to 100, mass starts, the stand-in)

Experiment `exp-entry-2`, GitHub run 51313420598, commit `00872f2` on branch
`claude/relate-exp-entry2`; its reading was checked by a second analyst.

- Three rules were raced. Sending every rider, or every rider with a clear way, missed a hard mark.
  Chase kept both marks in all 20 cells: falls 0.879 to 1.047 of the control's, overtakes 0.986 to
  1.016. The closest: Numa Woods, rules 2, unpaced, 289 falls against 276. The line is 289.8, so one
  more fall in 100 heats would miss it. Chase was thought up after these same seeds failed the other
  two rules, and no fresh seed has been raced.
- Chase minus no entrance, all four cells of a course together:

| Course | Shortcuts a heat | Mean finish, s | Falls a heat | Overtakes a km |
| --- | --- | --- | --- | --- |
| Numa Woods | +2.33 [2.18, 2.48] | -1.10 [-1.26, -0.94] | -0.04 [-0.21, 0.15] | -0.03 [-0.56, 0.49] |
| Iceberg Lake | +0.61 [0.50, 0.73] | -0.32 [-0.44, -0.21] | -0.10 [-0.30, 0.10] | +0.03 [-0.34, 0.39] |
| Hidden Lake | +0.35 [0.26, 0.44] | -0.08 [-0.10, -0.06] | -0.01 [-0.10, 0.07] | +0.04 [-0.07, 0.15] |
| Logan Pass, Rising Wolf | 0, every heat equal | 0 | 0 | 0 |

- A rider sent on Numa Woods gains 2.8 s and 0.86 places (1.08 under rules 2, 0.64 under rules 3).
  Riders not sent lose 0.34 places. "No fall is caused" is too strong: a rise of 5% on Numa Woods is
  not ruled out. Inside the shortcut and the 100 m after it falls rise by 0.15 a heat, and beside it
  they drop by 0.13.
- Only mass starts were raced, on those five courses.

**The saved heats** can be downloaded until 2027-01-06 with the repository's own tool (needs `gh` and
`unzip`):

```sh
node scripts/relate/fetch-measure.mjs exp-entry-2 --run 51313420598 --out <scratch dir>
```

Each of the eight folders `exp-entry-2-r{2,3}-{unpaced,30}-{1,51}` holds `baseline.json`. Its key
`baseline` is one list per course, in the order numa-woods, iceberg-lake, hidden-lake, logan-pass,
rising-wolf. Each heat has `seed` and four columns: `v2` (the control, which is v3 under rules 3),
`mind` (no entrance), `entry-clear` and `entry-chase`. A column has `linedUpAt`
(`[{ rider, row, d, place }]`: who was given which row and where), `finishes`, `falls`,
`fallsByCause`, `overtakesPerKm`, `meanFinish`, `shortcuts`. These come from `measure()` in
`scripts/relate/compare.mjs`, which is not exported, so count them the same way from `heat.events`: falls
are the events of kind `fall`; overtakes those of kind `overtake`, divided by `Number(course.km)`;
shortcuts those of kind `fork` with `branch === 'shortcut'`, as `rider + '@' + line`. `finishes` is
rounded to a thousandth of a second and the `d` of `linedUpAt` to 0.1 m: round yours before you compare.
If the download is refused, use the figures in this brief and say so.

## 3. Decided. Do not reopen

1. **The trial is a pull request of its own** (decision 13). #432 merges with the trial off; yours
   follows, judged on its own 400 held-out seeds, which only the orchestrator registers and races. On
   your branch the default becomes **on** (`trials = true` in `openMinds`). `trials: false` is the mind
   it is judged against.
2. **Who lines up is the rule chase, exactly as in `stand-in.mjs`.** On the rider's first turn inside
   the row (`from <= d < to`), and only then: nobody in its view who has yet to pass the entrance is
   further to the fork's side than it is, and somebody in its view is more than `passMargin` (2 m,
   `src/heat.js`) ahead, past the entrance or not. The answer is kept for the heat. At the edges:
   - Both comparisons are strict. A rider exactly level across does not block, and one exactly 2 m
     ahead is no rival. A rider that is down counts in both. The side is `lateral * side`, in metres,
     unrounded.
   - "In its view" is `ridersInView()` in `src/relate/minds.js` and nothing else: the same snow, phase
     `ski`, up to 80 m ahead and 20 m behind. A rider still shooting or waiting to start is not in view.
   - The place and the view are those of the moment the turn **began**, also when its read comes back
     many ticks later. A turn whose read failed asks nothing, and the next turn is then the first.
3. **The graph says whether and where; what the rider sees this turn says when.** Without a way there
   is no row and no refusal: the rider rides on its own draw. The old `piste` intent is not made.
4. **All trials run on the loading screen, one for each fork and rider, when the mind is opened.** None
   runs in a race. On Numa Woods the row begins at 690 m and the range is at 689 m, so a trial on the
   first turn after the range would be read one turn too late; on Hidden Lake the row begins at 999 m,
   before the range at 1010 m. Nothing is lost by asking early: with the defaults no price on a rider's
   map moves during a race (`reprices` is false).
5. **That trial has no 8 ms limit**, since nothing is racing. One try. All of a rider's forks go in one
   request, and the ways are written last, together. If any part throws, nothing is written and that
   rider has no way at **any** fork; one warning is printed for the heat, the heat goes on, and the
   other riders keep theirs. The answer cannot come late: `src/main.js` waits for `openMinds` before
   the countdown.
6. **`PRESENT`** (`tests/present-mind.js`) stays exactly the old mind. Payoffs, hazard lanes and
   reading marks stay off.
7. **Mass start on Logan Pass and Rising Wolf: nobody lines up.** Not a defect. Find why in the code,
   state it, keep it.
8. **Every fork that has a row is covered.** Eight of the 14 courses have one (Hidden Lake has two).
   Many Glacier, Piegan Shoulder and Josephine Bowl have one on the start straight, and no experiment
   has raced them. Put no list of courses and no per-course switch in the code. Count who is sent there
   (proof B). The orchestrator races all eight courses before any held-out judgement.
9. **No price is tuned** to change the trial's answer.
10. **The fork trap is not yours to cure** (decision 19, check 4 below). Change no baked line, course or
    frozen policy, and give the mind no rule that learns its way round it.

## 4. Files

**You may edit:**
- New: `src/relate/trial.js`, `src/relate/entrance.js`, `tests/trial.test.js`,
  `tests/mind-trial.test.js`.
- Under `src/relate/`: `minds.js`, `mind.js`, `map.js`, `think.js`, `engine.js`, `race-host.js`,
  `race-client.js`, `statements/holds.js`, `statements/shortcut.js`. `race-worker.js` only if
  `race-host.js` cannot do it; say why.
- Existing tests: `shortcut`, `timing/shortcut`, `mind-trees`, `mind-holds`, `mind-loop`,
  `mind-record`, `mind-turn`, `mind-map`, `payoff-choice`, `race-client`, `relate-engine` (all
  `tests/<name>.test.js`). Only to add tests, or where the new default changes what a test names: then
  the test keeps its assertions, names `trials: false`, and the same check is added for the default.
  Show old and new side by side in the report. If the whole suite shows another test that fails only
  because of the new default, treat it the same way, unless it is in the next list.

**Not to be edited:** anything under `scripts/`; `tests/browser/`, `tests/circuit/`,
`tests/present-mind.js`, and the tests `distribution`, `comparison-plan`, `experiment-plan`,
`mind-measures`, `holds`; `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `docs/`, the size
budget, `.github/`; `src/main.js`, `src/race.js`, `src/heat.js`, `src/speed.js`; in `src/rivals/`:
`policy.js`, `tactics.js`, `marksman.js`, `holds.js`, `follow.js`, `perceive.js`, `intent.js`. No golden
file, baked line or pack moves. `src/relate/record.js` needs no change.

Other workers are changing `scripts/relate/compare.mjs`, `comparison-plan.mjs`, `effects.mjs`,
`mind-measures.mjs`, `minds-runner.mjs` and the browser and circuit tests right now, and small fixes
may land in `minds.js`. So your edits to those scripts are **none**: write each line they need in your
report. Keep your changes to `minds.js`, `think.js` and `mind.js` small and in one place each, reformat
nothing around them, and list every function you changed there. If a forbidden test fails because of
your work, leave it and report the exact failure and the line it needs.

## 5. Check first, before you build anything

Use a scratch script outside the checkout, with the draft statements of section 6 as local constants,
run through `mindEngine()` of `scripts/relate/minds-runner.mjs`. Only check 4 races heats.

**Check 1.** Does each statement parse and run on Relate 1.7.0? The doubtful form is the second `CALL`
after an `UNWIND` and a `MATCH` in `mind.wayIn`. If it fails, send the piste's time as a read of its own
in the same transaction and subtract in JavaScript. (`replan` in `src/relate/map.js` uses the statement
`shortest`, which returns `weight`.)

**Check 2.** The answers: every rider of the cast (`cast` in `src/rivals/personas.js`, both map grids),
scouting as in a race (`mindSeed(seed, id)`), heat seeds 1 to 3, every start slot of an eight-rider
field for a first fork, the centre lane at the range for a later one. Expected [arithmetic; all lanes of
the map were used for start lanes, not the eight slots, so counts there may differ]:

| Course, fork index | From station | Take-off station | Today's gate station | Yes, with scouted beliefs | Least / middle saving, s |
| --- | --- | --- | --- | --- | --- |
| Numa Woods, 1 | 68 | 76 | 86 | 36 of 36 | 0.72 / about 1.4 |
| Iceberg Lake, 1 | 70 | 78 | 90 | 36 of 36 | 1.70 / 2.2 or more |
| Hidden Lake, 2 | 101 (coarse 100) | 107 (106) | 117 (116) | **35 of 36** | -0.01 / 0.4 to 0.7 |
| Hidden Lake, 0 | 0 | 5 (4) | 13 (12) | not all: the far lane cannot get across in time, and some coarse-map riders find the piste quicker | |
| Logan Pass, 0 | 0 | 7 (6) | 17 (16) | all | 0.13 / 0.5 |
| Rising Wolf, 0 | 0 | 7 (6) | 18 | all | 0.92 / 1.8 or more |
| Many Glacier, 0 | 0 | 7 (6) | 19 (18) | all | 0.15 / 0.4 to 0.6 |
| Piegan Shoulder, 0 | 0 | 8 | 20 | all | 1.53 / 1.7 or more |
| Josephine Bowl, 0 | 0 | 7 (6) | 19 (18) | all | 1.70 / 2.0 or more |

**Check 3.** How far the experiment describes this code: which riders did it send that the trial would
not? Run the trial for the whole cast, heat seeds 1 to 100, at the three mid-course entrances (Numa
Woods 1, Iceberg Lake 1, Hidden Lake 2). Expected [arithmetic]: yes everywhere on Numa Woods and Iceberg
Lake (least 0.27 and 1.40 s). On Hidden Lake one rider only is ever told no, by 0.012 s: `rider-06`, at
heat seeds 2, 10, 14, 18, 19, 21, 25, 26, 29, 30, 36, 37, 39, 40, 42, 44, 45, 46, 55, 56, 58, 61, 63, 69,
71, 72, 77, 80, 82, 84, 86, 88, 90, 91, 93 and 98. The experiment sent it there all the same at seeds
18, 40, 44, 45, 55, 86, 98 (rules 2; 98 unpaced only) and 10, 26, 37, 63 (rules 3). That is 11 of the 236
different pairs of seed and rider it sent at that entrance. Confirm or correct this from the engine.

**Check 4. Riders that fall again and again inside the Numa Woods shortcut, and the fork trap.** This is
an open item of issue #430 and gets a heading of its own in the report.

*What the saved heats hold* (counted again for this brief). Of 1,424 riders that entered that shortcut
under chase, sent or not (912 were sent), six fell in it, 36 times in all. The issue says "1,424 sent";
it is 1,424 entered.

| Seed | Rules, pacing | Rider | Sent? | Falls in the shortcut | Where (m) | Offset from its middle (m) |
| --- | --- | --- | --- | --- | --- | --- |
| 81 | 2, unpaced | rider-05 | yes | 12 | 973 to 1119 | -2.9 to -3.5 |
| 56 | 3, 30 | rider-05 | yes | 11 | 997 to 1119 | -3.2 to -3.6 |
| 47 | 2, unpaced | rider-08 | yes | 4 | 984 to 1106 | -2.7 to -3.9 |
| 22 | 2, unpaced and again at 30 | rider-05 | yes | 3 and 3 | 984 to 1129 | -2.9 to -3.8 |
| 10 | 2, 30 | rider-12 | no | 3 | 984 to 1121 | -3.2 to -3.6 |

All are falls from lost balance. No rider of the control (486 entries) or of the mind without an entrance
(493) fell there, but at a rate of 6 in 1,424 about two would be expected in 490, so that proves little.

*The fork trap* (decision 19; traced today on Two Medicine, rules 3). Inside a shortcut balance drains
when a rider is more than 2.2 m from the middle (`branch.shortcut.narrow`, `src/speed.js`). A rider aims
at the baked line plus a lane of its own, drawn for each leg up to 1.6 m either side (`LANE_SPREAD`,
`chooseLeg` in `src/rivals/policy.js`), plus a wobble. Where the baked line runs 2.0 m off the middle, a
rider with a wide lane on that side aims outside the strip, falls, stands up in the same place and falls
again every 1.3 to 1.7 s. With no mind at all, 47 of 82 riders there with a lane over 1.2 m to that side
fell, and 16 of the 673 others. It is being fixed in the baked lines, in a separate pull request after yours.

*Why Numa Woods is suspect* (read from `src/assets/lines/numa-woods.json`): in this fork (index 1, 865 to
1135 m) the baked `safe` line runs at -2 m for the whole fork (stations 87 to 113; in the file's `lane` list
15 is that offset and 16 the middle, and `x` is metres from the piste's centre). `fast` does so only at
stations 87 to 91 and `show` at 87 to 89; then both run on the middle. The falls lie at -2.7 to -3.9 m,
the same side. So the likely answer is: these riders drew the `safe` line and a wide lane to the
negative side, which is the same trap. **Nobody has checked which line or lane they drew. You do.**

*What to do.*
- Race these again and trace them: at least seed 81 (rules 2, unpaced) and seed 56 (rules 3, 30), better
  all six cases. Set the options yourself with `runMindHeat` (recipe in section 8): `trials: false`,
  `trunks: (heat) => trunkMemory(heat, { knows: 'saw', teach: 'falls' })`,
  `entry: (heat) => entrances(heat, { chase: true })`, everything else at the default. The falls must
  come out as in the table. If they do not, race them with a script in a second clone at `00872f2` (on
  branch `claude/relate-exp-entry2`), and say so. The defaults there are the old mind's, so name
  `routes`, `payoffs`, `hazards` and `veto` as `false` beside `trunks` and `entry`, and leave `trials` out.
- For each fall: distance, offset from the middle, cause, steer, the line and lane drawn for that leg,
  the holds the rider still has, and whether `heldSteer` returned a value on the ticks before it. To read
  the drawn line and lane, add a log line to `policy.js` **in a scratch clone only**.
- For comparison, list in all your traced Numa Woods heats, the 8 heats of proof A among them, every rider
  that entered this fork: line, lane, sent or not, fell or not. Say how often a `safe` rider with a wide
  negative lane falls, sent and not sent, and whether being sent makes such an entry more frequent.
- If you want proof of cause: in the scratch clone only, put the `safe` line on the middle of this fork
  (stations 87 to 113: `lane` 16, and 2 added to `x`) and race the traced heats again. Do the
  repeated falls go? Commit nothing of it.

*Then decide.*
- The band is **meant** to last past the take-off: it runs to the entrance at 865 m, as raced, and
  applies on the piste only. That alone is no reason to stop.
- **Stop, build nothing and report** if a band still changes the steer inside the shortcut or after
  865 m, or if the falls happen while it does. That would change the rule that was raced, which is the
  orchestrator's to decide.
- Otherwise the cause lies in the line, the shortcut or the frozen follower: change nothing, say
  plainly whether it is the fork trap, and go on building.

**If check 2 or 3 goes wrong:** some riders without a way is no failure: do not touch the price, report
who; they ride on their own draw, and equality is asked only of riders with a way. But if on Numa Woods or
Iceberg Lake more than one rider in ten gets no way, or engine and table disagree by more than rounding,
find out why. If it is not a mistake in your script, **stop and report**.

## 6. What to build

### 6.1 The public facts and the rule: `src/relate/entrance.js`

Plain JavaScript, no engine.

- `doorsOf(heat)`: the forks a rider must line up for. A port of `entranceRows(heat)` in the stand-in: a
  glade of type `shortcut` whose last piste jump before `enter` gives `enter - jump - 90 < 40`; none when
  `heat.ruleset.branches` is false. Each entry: `{ i, run, side, enter, from: Math.max(0, enter - 175),
  across: 6.5, takeoff }`, `takeoff` being that jump's distance. Take every distance from `heat.course`
  and the race's items, as the stand-in does, not from the lattice, which rounds. Keep the order of the
  glades: the stand-in's `linedUpAt` names a row by its index in that list, not by the fork's `i` (Hidden
  Lake row 1 is fork 2, Numa Woods row 0 is fork 1). Say in a comment that 90 is a traced flight in
  metres and 40 the approach within which the follower lines up for a fork.
- `linesUp(way, at, riders)`: the chase rule on a snapshot; `at` is `{ d, lateral }`, `riders` those in
  view as `ridersInView` gives them. Import `passMargin`.

Do not import the stand-in: two copies are what makes the equality test mean something.

### 6.2 The door on the map and its price: `map.js`, `mind.js`

Today a fork's chain of cells (`CutCell`) is entered from the station just before the fork, where a rider
from the jump is still in the air. A door is entered from the take-off.

- `mapSteps(lattice, persona, beliefs, doors = [])`: a fork in `doors` is entered from the cell at the
  take-off, `cellId(Math.floor(takeoff / STEP / stride) * stride, side)`, with `side` as `forkSpan` gives
  it. Only the `entry` given to `map.loadCut` changes. `first`, `last`, `to` and `unit` stay those of
  `crossing()`. Then one `mind.loadFork` for each door. Every other fork stays as it is.
- With `doors` given, leave out the warm-up of `mind.shortcut` and `map.trialRoute`: nothing in such a
  race sends them. With `doors` empty the seed is exactly today's, statement for statement.
- The door's price is `unit + flight`. `flight` is the persona's dry time (`pistePrices` in `map.js`, no
  belief) from the take-off station to today's `gate` station, straight down the **centre** lane, ten
  metres at a time. A rider in the air touches no snow of the side lane. On Logan Pass this choice
  decides the answer (with the side lane's price nobody there would go): say so in the comment and in the
  report. Do not work `unit` out from the take-off station: that would count the flight twice.
- A function that gives one trial's facts: `{ fork, from, to, key, price }`. `key` is the entrance cell's
  `CutCell` key, `entry + ':' + (first - 1)`. `to` is the cell after the merge, as in `approach()` in
  `shortcut.js`. `from`: for fork 0, the station at or before the rider's `race.d` and the mapped lane
  nearest to its `race.lateral` as it stands on the start line (the heat is made before `openMinds`); for
  fork `i` above 0, the station at or before `course.ranges[i - 1]`, centre lane.
- `createMind` and `seedSteps` take `doors` (default `[]`) and hand it on.

### 6.3 The statements (drafts)

In `statements/holds.js` (its schema list is called `holdsSchema`; `Fork` needs no schema):

```js
// One call for each fork a rider must line up for before a jump. All of it is on the public map.
export const loadFork = statement('mind.loadFork',
  `MATCH (c:CutCell) WHERE c.entry = $entry
   WITH c ORDER BY c.station LIMIT 1
   CREATE (c)-[:OPENS]->(:Fork {i: $i, run: $run, side: $side, enter: $enter, from: $from, across: $across})`,
  'write', null)

export const meansTo = statement('mind.meansTo',
  `MATCH (me:Self) MATCH (f:Fork) WHERE f.i = $fork
   MERGE (me)-[m:MEANS_TO]->(f)
   SET m.saves = $saves, m.t = $t
   RETURN f.i AS fork`,
  'write', null)
```

and one more column at the end of `mind.turnAhead`, its first four unchanged:

```
COLLECT { MATCH (me)-[m:MEANS_TO]->(f:Fork)
          WHERE f.run IN $runs AND f.enter > $d AND f.enter <= $to
          RETURN {from: f.from, to: f.enter, side: f.side, across: f.across,
                  fork: f.i, saves: m.saves, t: m.t} } AS ways
```

In `statements/shortcut.js`:

```js
export const wayIn = statement('mind.wayIn',
  `MATCH (a:MCell {id: $from}), (b:MCell {id: $to})
   CALL apoc.algo.dijkstra(a, b, 'MGLIDE>|MCUT>', 'cost') YIELD path, weight
   WITH a, b, weight AS through, nodes(path) AS ns
   UNWIND ns AS n
   MATCH (n)-[:OPENS]->(f:Fork)
   CALL apoc.algo.dijkstra(a, b, 'MGLIDE>', 'cost') YIELD weight
   RETURN f.i AS fork, weight - through AS saves`,
  'read', null)
```

`OPENS` goes from the cell to the fork, never the other way: `mind.tryLine` prices every edge that comes
into a `CutCell`. Do not test whether the route took the shortcut by counting hops as the old `whatIf`
does: a take-off door skips about ten stations and that test would always say no. `readTurn` returns
`ways` beside `trunks`, sorted by `to`.

### 6.4 The trial: `src/relate/trial.js`, `engine.js`, `race-host.js`, `race-client.js`

- `tryFork(engine, handle, { fork, from, to, key, price })`: one transaction, always rolled back: price
  the door (`mind.tryLine`), ask (`mind.wayIn`). Returns `{ fork, saves }`, or null when the piste is as
  quick. A row for another fork than the one asked about is an error.
- `tryForks(engine, handle, { forks, t })`: `tryFork` for each, then the ways found written with
  `mind.meansTo` in **one** committed transaction, none if there is nothing to write. Returns the ways
  that are in the graph.
- The module imports statements and nothing of the game, since the race worker loads it.
- `engine.transaction` gets an option, `untimed`: true lifts the statement limit for a rolled-back
  transaction, as a committed one has it lifted already. The limit returns at the end in every case, also
  after a throw. Without the option nothing changes, so the old trial keeps its 8 ms.
- `connectRace` gets `trial(handle, { forks, t })`, one message, built like `record`. `raceHost` answers
  `op === 'trial'` like `op === 'record'`: facts in, never statement text. `mind.loadFork` joins the names
  a seed may use. `mind.wayIn` and `mind.meansTo` stay out of the list a message can name, as
  `mind.recordStrike` does.
- Without `engine.trial` (headless runs, the page without a worker) `minds.js` calls `tryForks` on the
  plain engine, not on the paced one: no frame is running yet.

### 6.5 The wiring: `minds.js`, `think.js`

- `trials = true` by default. A rider tries forks when `own.map && own.trials && !veto`, there are doors,
  and no outside `entry` is given. **An outside `entry` takes the trial's place**, as an outside `trunks`
  takes the graph's: no door, no trial, no way. So `openMinds(..., { entry })` races what it races today.
  `trials` stays a per-rider switch (`perRider`).
- The old trial (`whatIf`, `approach`, `state.avoid`, `decision.piste`) runs only with `trials` and
  `veto` both on. Its doors are the old ones (`doors: []`).
- After each `createMind`, before the next, run that rider's trials. All of it must be over before
  `let mark = clock.frame()`, so no race frame is charged for it. Catch a throw (decided point 5). A null
  from a failed engine is left to today's handling.
- Per rider, `state.ways`: `{ fork, from, to, asked: false }` for each way **the graph holds**. This only
  says when to ask. The row itself, its side, width and saving come from the read. `state.furthest` stays
  for trunks only.
- In a turn: `door` is the way not yet asked with `from <= snap.d < to`. The read is `mind.turnAhead` when
  a known trunk may be ahead, as today, **or** when there is a `door`. So a fork costs a rider one wider
  read, plus one for each missed.
- `witnessed.riders` is filled today only for an outside `trunks` or `entry`. Fill it when there is a
  `door`, too, at the same place, before the first `await`. Left empty, nobody is ever sent.
- After the read, and only if it gave a decision: `door.asked = true`; if the read's `ways` hold that fork
  and `linesUp(way, snap, witnessed.riders)`, the way goes to `holdsFor` as an entry. A missed read is not
  an answer.
- A read sent for a `door` while the rider is on a fork's own snow (`snap.line`) must not bring in trunks:
  today such a turn sends `mind.turn` and has none. No course has a row that begins on another fork, but
  keep it right.
- `holdsFor`: an entry with a `fork` gets `cause: { kind: 'entry', fork, saves, t }`. One without keeps
  `{ kind: 'entry' }`. Add no other key: `scripts/relate/explore-capture.js` refuses unknown ones. `from`,
  `to` and `across` must reach the hold unrounded.
- `stats.ways`: `{ tried, failed, ms: [], found: [{ rider, fork, saves }], asked, given: [{ rider, fork, d }] }`.
  `tried` and `failed` count pairs of rider and fork (a throw fails all the forks of that rider), `ms` has
  one entry a rider, `asked` counts the ways answered, `d` is the turn's distance. Diagnostics, never
  evidence of an effect.
- Keep the comments at the top of `minds.js` and at the options true.

### 6.6 The tape: nothing new to build

The trial, its answer and the ways are never recorded. The tape holds what the rider decided: the logged
intent of that one turn, with `holds: [{ kind: 'band', line: -1, from, to, lo or hi, cause: { kind:
'entry', fork, saves, t } }]`, at the tick it took effect. On replay `tapedMinds` hands that intent to
`hold.take`, which keeps the band until the rider is past `to`, and `heldSteer` steers by it. So a replay
asks no graph, runs no trial and judges no rule, and `tapedMinds` must not import or need any of your new
modules. A turn that was asked and sent nobody leaves nothing on the tape.

## 7. Tests (the least you write)

`scripts/relate/minds-runner.mjs` names `trials = false` itself, and you may not change it. **So every
test and proof that races through `runMindHeat` must pass `trials: true`.** Tests that call `openMinds`
get the new default.

`tests/trial.test.js` (engine, no whole heat):

1. The whole graph is unchanged after a thousand `tryFork` calls (the checksum of
   `tests/shortcut.test.js`), and after one that throws between the price and the question.
2. The saving equals the difference of two plans made by hand (`mind.tryLine` and `map.trialRoute`, then
   the piste alone), and the door's price equals `unit` plus a flight summed by the test itself.
3. A way for every rider of the cast on Numa Woods, Iceberg Lake, Logan Pass, Rising Wolf, Many Glacier,
   Piegan Shoulder and Josephine Bowl. For Hidden Lake a list of who has none, as your check found it.
4. No way for a rider placed past the take-off, or too far across to reach the door. No door, no `Fork`
   and no trial on Garden Wall and Lake McDonald, or under a ruleset without branches.
5. `doorsOf` equals `entranceRows` on all 14 courses, every number exactly.
6. `doors: []` gives today's seed, statement for statement. With a door only that fork's entrance moves,
   and the interior prices stay.
7. `linesUp` against the stand-in's `entrances(heat, { chase: true })` on made-up heats: abreast; a rival
   30 m ahead, 30 m behind, 1.9, exactly 2 and 2.1 m ahead; one between the rider and the side, also one
   that is down; one exactly level across; one past the entrance; nobody in view; both sides of the
   course. In a field: riders at 79 and 81 m ahead, and one ahead that is still at the range.
8. `untimed`: the calls to `setStatementTimeout` in order, also after a throw; without it, unchanged.
9. The worker: `trial` by message gives the same ways and the same graph as `tryForks` directly.
   `mind.wayIn` and `mind.meansTo` by name are refused.

`tests/mind-trial.test.js` (a field; made-up heats where a real one is not needed):

10. Default: one trial for each rider and door while opening. No `mind.tryLine`, `mind.wayIn`,
    `mind.meansTo`, `mind.shortcut` or `map.trialRoute` once the heat runs, and no `piste` intent.
    `trials: false`: no door, no trial, and `mind.turnAhead` only for trunks.
11. The wider read is sent on the first turn inside the row and not for that fork again. The band is on
    the intent of **that** turn, with its cause. The answer is taken once: a rival that shows up later
    changes nothing. **With an engine that holds the read back for some ticks** (as the slow engines of
    `tests/mind-turn.test.js` do) while the riders move, so that the view when the read returns would give
    the other answer: the answer is the one of the moment the turn began. No whole headless heat can show
    this, since there every read returns before the heat moves on.
12. A missed read inside the row is no answer. The rider is asked on its next turn.
13. A trial that throws for one rider, and an engine that fails while opening: the heat still races to its
    end. In the first case, on a Numa Woods heat where that rider was sent: it has no way, the others have
    theirs, and the heat equals the stand-in's with that rider's rows withheld.
14. An outside `entry` takes the trial's place. `trials` for one rider through `perRider`.
15. **Equality with the stand-in**, whole heats, seeds where somebody lines up (section 8): Numa Woods
    rules 2, Hidden Lake rules 3 (one seed each, unpaced), Logan Pass rules 2. Compared as in proof A,
    with its rule against empty pairs: the test asserts that a band was given on Numa Woods and Hidden
    Lake, and that none was on Logan Pass.
16. A default heat on Numa Woods replays from its tape through JSON with Relate absent: same events,
    finishes and intents.
17. `PRESENT` sends what it sent before: the old trial, old doors, `piste` intents. No `Fork` in its graph.

`tests/timing/shortcut.test.js`: leave the old trial's limits as they are. The new trial makes two plans
from much further out and no frame waits for it, so the old limit is not its limit. Add a test of its own
beside it, by the same method, with a limit set from at least 20 runs and the figures in the comment. Its
name must contain "takes under", so that the coverage run skips it.

**Then make at least twelve wrong versions of your code, one at a time, and show a test fails on each.**
Among them: the transaction commits; the way is written without a trial; asked every turn; judged on a
view taken after the read; the margin at 0; "clear" left out; a missed read counts as an answer; `from`
10 m late; the wrong side; the door at the old gate; the limit not put back; a trial left out for the
rider's second fork; the outside entry and the trial both on. Restore the file after each.

## 8. Proofs

Tuning seeds 1 to 100 only. Eight riders, difficulty normal, each course's world, as `raceField` in
`scripts/relate/compare.mjs` sets a heat up. The comparison tool cannot name these minds yet and must not
be used with `--candidate on` (`common.md`), so use a scratch script. The old limit of 125 heats was set
by a shared machine and is gone; still race what is named here and do not grow it into a comparison.

```js
// from scripts/relate/: minds-runner.mjs has mindEngine, courseWorld, runMindHeat;
// heat-runner.mjs has grid, heatSetup; stand-in.mjs has entrances, trunkMemory
const engine = await mindEngine({ worker: true })
const course = makeCourse(grid, 'numa-woods') // src/geo.js
const lattice = courseLattice(course) // src/relate/lattice.js
const world = await courseWorld(engine, course)
const setup = heatSetup(course, { seed, riders: 8, rules: '2', difficulty: 'normal', policy: 'mind' })
const entries = setup.make()
const { heat, field } = await runMindHeat(course, entries, {
  seed, rules: '2', start: setup.start, engine, world, lattice, lines: setup.lines,
  brains: entries.brains, fps: 'unpaced' /* or '30' */, ...setup.options,
  trials: true, // or trials: false with entry: (heat) => entrances(heat, { chase: true })
})
```

**A. Equality.** Built (`trials: true`) against `trials: false` with the stand-in's `entry`, everything
else at the default. **Give the stand-in's rows only to riders the trial gave a way** (a wrapper in your
script that filters by `stats.ways.found` of the built heat, raced first), and count the rows it held
back. If it held back none, the plain stand-in was raced: say so. Rules 2 and 3, unpaced and 30, two
seeds a course: 24 pairs. Seeds where the experiment sent somebody in all four cells: Numa Woods 1 and 9;
Iceberg Lake 2 and 5; Hidden Lake 10 and 18 (there `rider-06` was sent, at 10 under rules 3 and at 18
under rules 2, and the trial should tell it no). Who is sent may differ a little from the experiment,
which gave riders their knowledge of trees from the stand-in; proof C repeats that setting. Compare with a
reader of your own: every event in order with all its fields, every finish, every intent. Of an intent only `fork`, `saves` and `t` in the cause of a band may differ.
- **A pair in which nobody was sent proves nothing.** A trial that never finds a way would hold back every
  row and make every pair equal. So print for each pair the riders with a way, the riders sent on each
  side with their distance (`stats.ways.given`, `linedUpAt()`), and the rows held back. Call a pair equal
  only if at least one band was given and the two lists are the same, once `row` (an index in the list of
  rows) is matched to `fork` and your `d` is rounded to 0.1 m. Rows held back must be those of
  riders your check found without a way, and no others.
- What this proof can catch: another moment, place or view of the judgement, another width, side or
  stretch, a second answer, a wider read that changes the decision, a trial that wrongly says no. What it
  cannot: a trial that always says yes (tests 1 to 4 do that), a view taken after the read (test 11), a
  rule written wrongly in both copies, and anything that only happens when a statement is cut short on a
  slow device.

**B. The start straight.** Logan Pass and Rising Wolf, rules 2 and 3, unpaced and 30, one seed: built,
stand-in and `trials: false`, all three equal. For one heat of each print, for every rider, the turn it was
asked on: its distance, the largest gap to a rider ahead in view, the answer. Say in two or three
sentences, with lines of code, why nobody goes. Then Many Glacier, Piegan Shoulder and Josephine Bowl,
rules 3, unpaced, one seed: built against stand-in, and `trials: false` where somebody was sent. If time
allows, count who is sent there over seeds 1 to 10 (the built mind alone). Report who was sent, first in
your summary if anybody was: no mark has been measured there, and the default would ship it. (These rows
begin at 16, 28 and 19 m, so the field has had time to spread a little.)

**C. The heats that were raced.** `trials: true` with
`trunks: (heat) => trunkMemory(heat, { knows: 'saw', teach: 'falls' })`, which is what the experiment had,
unpaced: the 12 heats below. `finishes` (download), falls, overtakes a kilometre, shortcuts, and who was
given the entrance and where must equal the saved `entry-chase` column. Explain each heat that differs.

| Course, seed | Rules | Riders given the entrance, at metre | Falls | Overtakes a km | Mean finish, s | Shortcuts |
| --- | --- | --- | --- | --- | --- | --- |
| Numa Woods 1 | 2 | 12 at 691.7, 11 at 691.7, 08 at 692.1 | 2 | 23 | 85.6667 | 4 |
| Numa Woods 1 | 3 | 12 at 691.7, 11 at 691.9, 08 at 691.6 | 3 | 24.5 | 108.5646 | 5 |
| Numa Woods 9 | 2 | 09 at 691.8, 11 at 691.7, 12 at 691.7 | 3 | 24.5 | 83.7958 | 4 |
| Numa Woods 9 | 3 | 11 at 691.9, 09 at 691.7 | 2 | 28.5 | 106.8271 | 5 |
| Iceberg Lake 2 | 2 | 10 at 735.2, 12 at 738.2 | 3 | 20.5 | 86.1667 | 5 |
| Iceberg Lake 2 | 3 | 02 at 736.4, 08 at 735.6 | 4 | 24 | 108.7292 | 7 |
| Iceberg Lake 5 | 2 | 05 at 738.2, 12 at 734.6 | 3 | 25 | 85.9500 | 6 |
| Iceberg Lake 5 | 3 | 12 at 736.7, 07 at 734.4 | 2 | 27 | 108.8167 | 5 |
| Hidden Lake 2 | 2 | 12 at 999.4 | 5 | 28.4810 | 70.7875 | 7 |
| Hidden Lake 2 | 3 | 12 at 1001.6, 11 at 1000.1 | 3 | 17.7215 | 88.4833 | 10 |
| Hidden Lake 9 | 2 | 09 at 1001, 07 at 999.3 | 4 | 24.0506 | 70.1979 | 9 |
| Hidden Lake 9 | 3 | 12 at 1000.5, 02 at 1001.6, 09 at 1001 | 5 | 28.4810 | 87.1833 | 7 |

**D. It does something.** The built heats of A at unpaced and the same heats with `trials: false` (12 more):
shortcuts, mean finish, falls and overtakes a kilometre, heat by heat. This shows that the effect exists and
which way it points, nothing about its size: say so. The size is in section 2.

**E. Other starts.** In the game's Circuit, Numa Woods is a pursuit and Iceberg Lake a sprint (an interval
start) (`COURSE_FORMATS` in `src/formats.js`). One pair as in A for each, rules 3 (4 heats): `heatSetup` takes
`format: 'pursuit'` or `'sprint'` and gives the start and options. **For the pursuit also pass
`pursuit: 'par'`:** the default races an earlier heat on seed + 100000, which is a held-out seed. Report who
was asked and who went. Change nothing for it. Four heats show that it runs, not what it is worth, so "the
trial in the Circuit's formats" stands under "Not verified" all the same.

**F. Tape and silence.** One default heat of Numa Woods and one of Hidden Lake replayed from a file with
Relate absent, equal in every event. A mind that says nothing equals its control on Numa Woods, rules 2
(`v2`) and rules 3 (`v3`), the way `tests/intent.test.js` makes silent minds.

**G. Cost in Node**, with nothing else running: the whole trial and each of its statements, median and 95th
percentile over the cast, for each of the six forks of the five raced courses; loading a mind with and
without doors; `mind.turnAhead` with a way against `mind.turn`.

If a pair of A, B or C differs: find the first event that differs and its cause. What was raced is right,
unless a rider could not have known it. Fix your code. If you cannot remove a difference, name it, and
call nothing equal.

**H. In a browser, optional and indicative only.** The marks are judged from GitHub's runners. After
`pnpm build`: `THROTTLE=4 SLOW_RACE_WORKER=1 node --test tests/browser/frame-budget.spec.js` races Rising
Wolf (15 to 30 minutes). For Numa Woods set `RUN = 9` in a scratch clone. Wanted, at 1x and 4x: what the
trials add to the loading screen, for each mind and in all; that every rider the trial gives a way in
Node has it at the start; timeouts, retries, late and missed turns of the wider read just after the
range, against `trials: false`; and **whether it still works when slow**: on Numa Woods the row begins
70 m before the jump, some two seconds, and at 4x a rider's turns are about 1.5 s apart [estimate; the test
runs the Battery saver setting, two turns a second at most]. For
each rider given the entrance: where its band took effect, how far across it was at 760 m, and whether it
entered. What you do not run goes under "Not verified".

## 9. Before you hand off

The commands in `common.md`, `pnpm size` included, and
`node --test --experimental-test-isolation=none tests/circuit/memory.test.js` (CI spells the flag `--test-isolation=none`, which Node 22 refuses with "bad option"; the older spelling works on Node 22 and 24). Show that `src/relate/trial.js` imports
nothing of the game. If `pnpm size` is over its budget, report every line and leave the budget alone. Show
`git diff --stat` against the commit you started from.

## 10. What the report must add

`common.md` allows about 12,000 characters, so use tables. Put first anything that stopped you, and any
rider sent on the three courses nobody raced.

- Check 4: is it the fork trap or not, with the line and lane of each traced rider.
- Your table of check 2 beside the one above, the count of check 3, and which statement forms worked.
- For each pair of A, B, C and E: equal or not, rows held back, riders given a way, asked and sent.
- This sentence, with your counts: "A fixed rule for each fork gives the same heats. The trial said yes to
  [n] of [m] riders." And where it said no, what that changed.
- Existing tests you changed, old and new assertion side by side; the wrong versions and the test that
  caught each.
- Still open: mass starts only were raced for the marks; Numa Woods falls at 1.047 against 1.05; no fresh
  seed; repeated falls in the Numa Woods shortcut; three courses that no experiment raced.
- Notes for a decision record (do not write one under `docs/adr/`): the trial on the loading screen, the
  take-off door and its centre-lane price, the rule beside the graph, with what each replaced.
- **What the trial's pull request still needs, by file**, each with the exact line where you can. At least:
  - `scripts/relate/minds-runner.mjs`: `trials = true`; `mindEngine({ worker: true })` answers `trial` as it
    answers `record`.
  - `scripts/relate/comparison-plan.mjs`: `--candidate on` must name `trials: false`, so that every heat
    raced before is raced again; an arm for the built mind with the trial off; what the arm `what-if` now
    means; which column counts as "lined up" for the built mind (`stats.ways.given`).
  - `scripts/test-shards.mjs`: the seconds of each new test file that takes over 5 s, or 10 s under coverage.
  - `tests/distribution.test.js`: `mind.loadFork`, `mind.meansTo`, `mind.wayIn`.
  - `tests/browser/frame-budget.spec.js` and `tests/circuit/`: the list in proof H, and the labels `Fork`,
    `OPENS`, `MEANS_TO` in the memory census; the size budget.
  - `CONTRIBUTING.md`, `AGENTS.md`, `docs/gameplay.md`: what the default mind now does.
