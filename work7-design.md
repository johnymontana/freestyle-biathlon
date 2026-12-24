# Work 7: what a player sees

Checked: `marks-p0-skeptic-report.md` or `work7-survey-check.md`. Reported: `marks-p0-a-report.md`, `marks-p0-b-report.md`, `marks-look-report.md` or #430. Read: in code at `a85a87d`, #432's head then. Estimate: mine, no run behind it. New: a name that does not exist yet. "The look prototype" is commit `1ac2e12`, "the mark experiment" `08272ae`; neither is merged. Every fall figure predates the hold's repair: race it again.

## 1. Outcome in ten lines

1. A tree on the piste that any rider strikes, the player included, carries a mark for the rest of the race.
2. A later rival reads that mark within 40 m, and only when nothing stands between.
3. One pure module decides what is marked and what can be read.
4. The rider learns the tree in its own graph as `how: 'mark'` and goes round it with the hold it has.
5. When a hold first moves a rider's skis, its reason goes on the tape, and replay shows it.
6. On Rising Wolf at 30 frames: 2.16 fewer falls a heat of eight riders [1.86, 2.45] at 40 m, against sight alone (checked).
7. At two turns a second 40 m still saves 1.34 [1.11, 1.58], and 25 m nothing: 0.00 [-0.19, 0.20] (checked).
8. In a split field, riders who read marks finish 0.26 places and 0.59 s ahead of those who do not (checked).
9. A player sees which trees were hit and rivals going round them, and can ask in replay why.
10. **Unproven:** that players notice or care; 40 m on a real phone in motion; the gain with crowns in the way on Iceberg Lake; any gain on top of telling (work 4) and memory (work 6).

A plain list would steer as well (reported, #430). The graph is here for the reason it returns.

## 2. What exists today

**On #432 (read).**

- `strikesIn` in `src/rivals/perceive.js` can report a mark, up to `VIEW.ahead` (80 m), on the piste only. It keeps number and place, and sets rider and time to null. No line of sight.
- `KNOWS` in `src/relate/minds.js` has the level `marks`, which also contains `down`. `MIND.knows` is `'saw'`, so reading is off, because nothing draws a mark (record 0060).
- `mind.turnAhead` returns each tree ahead with `why`: how, rider, t, seq, heat, trunk. `holdsFor` in `src/relate/think.js` copies it into the hold's `cause`, which travels in the intent on `heat.intents`. **So the deciding query's path already reaches the tape.** Nothing shows it.
- `heldSteer` in `src/rivals/holds.js` returns a steer or null, not which hold asked for it. `holding` in `src/rivals/minded.js` knows the tick a hold begins to steer. Some never do.
- `ReplayTape` keeps the heat's `events`, `intents` and `names`. A tape file has only the intents, and no `heatOffset`.
- `src/forest.js` copies the trees into the scene; nothing can change one afterwards.

## 3. The mark

### 3.1 The look

Natural: the crown at 0.45 of its light and broken boughs on the snow. Patrol: two crossed poles with bands of pink and near-black. Both are drawn by code: **no asset ships**, so no credit and no provenance entry. On stills, desktop and phone (390 px), natural is told to 40 m, patrol to 60 m, neither at 80 m. Each costs one draw call. All reported; nobody has looked on a phone.

**Working choice: natural, read to 40 m.** One constant, `LOOK` (new) in `src/rivals/legible.js`: `'natural'`, `'patrol'` or `'both'`. The mind reads by it and hands it to the drawing. For the phone check only, `?relate=1&marks=natural|patrol|both|none` changes what is drawn while reading is off. The override and an unchosen look are deleted before merge.

**What the answer changes:** `LOOK`, the part file that ships, and **the rule's target and reach** (3.2). The ground can hide the patrol marker while the crown is clear. So each look needs its own arm in piece 0 and its own agreement run. **What it does not change:** the graph, the tape, the captions and their tests.

**If natural fails at 40 m on the phone:** first `both` or a stronger crown, then patrol. A shorter distance comes last, raced again: at 25 m the first read comes 16 m before the tree on average, too late at two turns a second (checked).

Two faults to mend: boughs can look like ferns, so give them a snapped pale end uphill; patrol must be told by its bands, not colour alone.

### 3.2 The one rule

`src/rivals/legible.js`. Plain functions: no three, DOM or randomness; approximated functions only from `src/portable-math.js`.

| Export (all new) | What it says |
|-|-|
| `MARK` | `eye` 1.7 m, `step` 2 m, `match` 1.5 m, and for each tree type the crown's half-width at 0.1, 0.3, 0.5, 0.7 and 0.9 of its height, and the height of its middle (`mid`) |
| `LOOKS` | Each look's target and reach. `natural`: the crown at its `mid`, 40 m. `patrol`: 1 m above the snow, 0.5 m uphill of the trunk's edge, where the prototype plants it (read), 60 m. `both`: either of the two, each to its own reach |
| `treeOf(strike, trees)` | The nearest piste tree within `match` along the course, or null. They stand at least 13 m apart (read, `islands`) |
| `struckTrees(events, trees, clock)` | The trees marked at a heat time, once each, in course order. Only strikes on the piste (`line === -1`) |
| `legible(course, eye, strike, look = LOOK)` | Whether an eye at `{d, x, lift}` can read its mark |

`legible` answers yes when all of these hold:

1. The strike is ahead and within the look's reach.
2. The straight line from the eye to **the look's target** clears the snow at each `step`.
3. That line passes through no other tree's crown: nowhere is it nearer to the trunk than the crown's half-width at that height.

**A crown has its type's shape, not one cone.** Fir is a quarter narrower than spruce, whitebark widens to about 0.65 of its height, lodgepole and larch have a bare foot. The table has cedar, lodgepole, larch, spruce, fir and whitebark: all of `forestTypes` but krummholz, which never stands on a piste (read, `islands`). A half-width is a share of the tree's height times its `width`, the mean of two variants and two detail levels, straight between the five heights and nothing at the top. `mid` halves the outline's area: about 0.37 for spruce, 0.56 for whitebark, 0.63 for lodgepole. (Measured on the tracked models by the design's checker and me, unchecked.)

**Why the target matters.** At 40 m on Rising Wolf the ground hid 0 of 78 looks at a target 3 m up, but 50 of 78 at one 0.3 m up (reported). So the crown carries the natural mark. Never measured: the patrol marker's 1 m, or a small spruce's `mid`, about 1.5 m.

**Crowns do hide marks.** First reads through another crown at 40 m: 20% on Rising Wolf, 32% on Iceberg Lake, 4% on Garden Wall, none on Mount Brown. Refusing them leaves 2.06 [1.76, 2.35] fewer falls on Rising Wolf (all checked). Iceberg Lake was not raced so.

A trap. The experiment's `surfaceAt` from `src/range-bank.js` calls `Math.hypot` and `Math.atan2` (read), which `tests/portable-math.test.js` refuses. So `legible.js` adds up its three terms itself: `course.at`, `snowHeight` and `course.snow.sample`.

World metres. A line in distance and offset, as in the experiment, is about 1 m off a camera's at 40 m on a bend of 200 m radius (estimate). So eye, target and crowns are in world metres (`wx`, `wz`); the snow is asked at distance and offset.

**The course's trees only hide a mark.** As record 0060 says, the rider is told the strike's own `d` and `x`, and a tree nobody struck is never reported. The comment on `strikesIn` must say what the list is for.

**What the rule leaves out:** weather and light (the person's check covers them); other riders, gates, and scenery trees outside the piste. Beyond its reach the mark is still drawn, so a player may read it first.

Cost. Once a turn, only for marks in reach: rarely over three, each at most 19 snow samples (29 at 60 m) and a few crowns; under 0.05 ms on a desktop (estimates). A test times it in calibration units; the first run sets the share.

### 3.3 Holding the two to one answer

Three tests:

1. **The same set.** Node, piece C, `tests/strike-marks.test.js`: after every event of a heat the trees `strikeMarks` draws are those `struckTrees` returns, and `perceive` with the rule reports a mark for no other.
2. **The same shape.** Node, piece A: for each of the six types, both variants and both detail levels, `MARK`'s five half-widths are within 0.03 (a share of the height) of the model's, averaged over all sides, and `mid` within 0.05. The four forms lie within 0.025 of their mean (measured).
3. **The same picture.** Browser, each look's part alone, from a camera at a rival's eye, turned to the mark. The changed pixels, mark on against off, are counted in the scene as it is and with ground and other trees hidden; the ratio is how much of the mark shows. Rule yes: at least half must show; no: at most half. A view between 35% and 65% is grazing: printed, not judged, at most 15% of views. Rising Wolf and Iceberg Lake, two sets of views each:
   - **Grid:** every piste tree at 15, 25 and 40 m (and 60 m for patrol), at offsets -4, 0 and 4 m. A crown hides about 6% of these on Rising Wolf and none on Iceberg Lake (rough, by the design's checker).
   - **Ridden:** where riders of piece 0's tuning heats were when a mark first came within reach, in seed order: 40 hidden by a crown and 40 clear, in `tests/fixtures/mark-eyes.json` (new). Iceberg Lake adds an eye 8.4 m right, 40 m before the 1794 m tree, the offset of the skeptic's rider (checked).

   **Bar on each course: 95% of the judged "yes" views and, apart, 95% of the judged "no" views, at least 30 of them, 20 a crown's.** Fewer is a miss. **The same rule with crowns left out must miss the bar**. A short set with ten crown-hidden views runs in CI, the full set by hand. On a miss fix the rule: one factor beside the table can narrow crowns too thin to hide.

### 3.4 Where and when it is drawn

- Live: from the first strike until the player finishes, in a heat with `?relate=1` whose minds opened. Minds stop there too (read, `stopTurns`), so nobody reads an undrawn mark.
- In replay, from pull request 1 on: the trees struck up to the playhead.
- In forks: not drawn; riders neither learn nor avoid fork trees.
- **At every quality setting:** `src/forest.js` keeps every tree on the course (read). Never in the offline file, without `?relate=1`, or on a map.

### 3.5 What a rider learns

The tree at the strike's place, by `mind.recordStrike` with `how: 'mark'`, from the next turn on. #432 built this; work 7 switches `MIND.knows` to `'marks'` and gives `strikesIn` the rule. No statement changes.

- The level also contains `down`: a rider still lying at a tree teaches it. That adds 0.01 falls (reported); on against off measures both.
- A tree has one mark, but `strikesIn` reports one a strike, and `mark` ranks above `told`: at the next strike there, a told rider would lose who told it. So **a mark adds nothing to a tree the rider already knows, from any source or heat**: for a mark, `covers` in `minds.js` compares the place (`d`, within `SAME_TRUNK.along`), not the strike's number. Of several new marks at one tree in a turn, the first counts. The steering is the same.
- A rider that knows a tree only from its mark tells nobody (work 4). The player's strike counts like any other.

## 4. Reasons on screen and in replay

### 4.1 From the query to the caption

1. `mind.turnAhead` returns the tree and `why`. The hold keeps `why` as its `cause`.
2. When a hold first steers its rider, `holding` in `minded.js` calls `mind.acted(rider, heat, hold)` (new). The holder in `minds.js` adds a row to `heat.reasons` (new): `{rider, t, line, d, x, cause}`, once for each rider and place.
3. `ReplayTape` keeps `heat.reasons` as it keeps `heat.intents`: the heat's own list.
4. `src/relate/captions.js` (new) turns rows into captions when a replay opens.

At the first steer: a decision comes up to 200 m early and may never steer. Not a heat event: that would shift the strikes' numbers.

`tapedMinds` runs the same drive, so a re-race from the tape writes the same rows without Relate. `hold.reset()` empties `heat.reasons` and what "once for each rider and place" is kept in. `heldBy` (new) in `holds.js` returns `{steer, hold}`, and `heldSteer` returns its `steer`. If the repaired hold weighs several trees, the row names the nearest it steers round.

### 4.2 The words

| `cause`, looked at in this order | Caption |
|-|-|
| `carried: true`, from work 6, whatever `how` is | "Remembers this tree from an earlier heat" |
| `saw` | "Going round the tree X hit" |
| `mark` | "Going round a struck tree" |
| `told`, with work 4's `teller` Y | "Going round the tree X hit. Y told it" |
| `told`, the teller hit it (`teller` is `rider`) | "Going round a tree. X hit it and told" |

When X is the player, `saw` and `told` say "the tree you hit". If the player is also the teller, the second sentence goes.

**A mark says neither who nor when.** The cause can still hold a name: a rider that read a mark and is told of the strike later keeps `mark`, the surer way, while the strike gains its rider. The caption shows neither.

### 4.3 Where it shows

**In replay**: a Reasons button (key T, unused in `ReplayView.key` today) opens a small card with the followed rider's name and caption, which fades 3 s after the steer. With nobody followed: the nearest rider that has one.

**During the race**: no caption (section 10).

**At most one reason a rider in two seconds.** `captionsOf(tape)` (new) goes through the whole list once and drops a row within 2 s of the same rider's last kept row, so seeking either way shows the same.

### 4.4 What of draft #409 is kept

| Part | Kept? | Why |
|-|-|-|
| Thoughts button and card (`src/replay/thoughts.{js,css}`) | Adopted, rewritten as `src/relate/captions.{js,css}` | It hid a reason when the intent expired although the hold lasted. With the style imported `?inline` as in `inspect.js`, `vite.config.js` stays as it is |
| One reason in two seconds | Adopted, moved from recording to building | Same limit, safe under seeking |
| Tape rows for reasons in `src/replay/file.js` | Adopted in part: names, offset, rows | It read them unchecked; 4.6 checks them |
| The 200 KB test | Adopted | #430 asks for it |
| Tells (`src/rivals/tells.js`) | Held (piece G) | It delays a move by 0.5 s, so it changes races |
| `decisionPath`, `explain`, `recordReason` | Dropped | Templates, not the query's path |
| `validPath`, and `because` on an intent | Dropped for `checked` (4.6) and `cause` | The first checked only the shape; the second repeats `cause` |
| `mind.surprise` and crash reasons | Dropped | They explain feelings, which steer nothing |
| "Thoughts" rows in the moments list; the snow marker | Dropped | They bury passes and falls; the mark is the marker |
| Rivalry panel, dossier, stances | Dropped until a grudge shows an effect | No card, icon or notice before (work 3's check) |
| Gossip, paddock, memory; `retelling.mjs`; its record 0060 | Dropped | Works 4 and 6 replace them; 5.4; #432 uses that number |

#409 is closed with this table when pull request 1 opens (decision 2).

### 4.5 Kinds of path no race makes today

These get **no caption and no test**. The record lists them:

| Kind | Why none today | What brings it back |
|-|-|-|
| hazard (ice, wells); map route | `hazards` and `routes` are off: no measurable effect, or not learned | that option passing a mark |
| payoff, recall | `payoffs` is off: won no place | a payoff table across heats that passes |
| `crashed` | nobody meets its own tree twice in a heat; from an earlier heat it is `carried` | nothing planned |
| piste, shadow (the trial) | `trials` and `veto` are off | work 1b, with its caption |
| a shortcut's entrance | no such hold by default, and `holdsFor` writes its cause itself | work 1b, once its deciding query returns the reason, with a caption, a row format and a check |
| grudge, respect | no effect on the player is shown | work 3's stronger form, if it passes |
| surprise | explains a feeling, steers nothing | nothing planned |

Tested: `saw`, `mark`, `told`, `carried`. The test runs `mind.turnAhead` on a seeded graph: all the hold names must lie on that walk.

### 4.6 The tape

**Times: compare without clamping.** A strike is drawn if its `t` is at or before `position + tape.heatOffset`. `tapeTime` clamps to the tape's end and would draw strikes after the player's finish on the last frame: nine marks for seven on one heat (checked).

**In a file** the header gains optional keys, written only when there are reasons: `reasons`, `strikes` (the `tree` events: seq, rider, t, line, d, ax), `names`, `heatOffset`. A tape without minds stays byte for byte as today, in both format versions.

**A reason from a file is checked against the strikes on that tape**, by `checked(row, tape)` (new) in `captions.js`:

- a `carried` cause is looked at first. It belongs to an earlier heat, so only its place is checked: `captions.js` itself finds a piste tree of `course.snow.trees` within `SAME_TRUNK` of the row (section 7);
- otherwise `cause.seq` is a strike on the tape, on the piste, at or before the row's `t`, and the row's place is within `SAME_TRUNK` (3 m along, 2 m across; in `src/relate/record.js`) of it;
- for `saw` and `told` the cause names the strike's rider. For `mark`, `rider` and `t` are ignored (4.2);
- `teller` is on the tape and is not the rider who acts. **That it told is not checkable**: no tell is on the tape (the record says so);
- a row that fails, or of any other kind, is dropped.

Names are written as text, never as HTML. The game writes no tape files today: this serves the tests and a later ghost export. A file with flying birds reads wrongly today: open an issue.

Size. A row is about 150 bytes as JSON; seven riders, one row in two seconds, 100 s: about 52 KB (estimates) of 200.

## 5. Borders with works 3, 4, 5 and 6

### 5.1 Work 3, feelings

A grudge against the player acts only in a stronger, untuned form: 0.30 to 2.00 shoves on the player a heat (checked). If that lands, piece G comes **with** it. If not, G is not built.

### 5.2 Work 4, the paddock

| Work 4 gives | Work 7 gives |
|-|-|
| `teller` in the cause of a told hold (never `from`, which a band hold already has) | The caption with both names, and other words when the teller hit the tree itself |
| The warning line, once a tree, 150 m before it | The mark at that tree. **One language:** the line says "struck tree", and the tree looks struck |
| `playerAhead`, trees the player has not seen hit | Nothing: a mark in sight cancels no warning |

**With marks on, telling must be raced again** (6.5): both teach the same trees.

### 5.3 Work 5, the developer panel

Work 7 adds no engine operation for work 5's `mirror.js` and does not touch `src/relate/debug.js`. The Why panel and the caption both start from the hold's `cause`.

### 5.4 Work 6, memory across heats

**A tree struck in an earlier heat carries no mark.** If old ones were drawn, every rider could read them and memory would be worth nothing. The player guide says the course is made ready between heats. A rider that remembers goes round a whole tree; its caption says why.

Nothing waits for these two answers. **Question 1. Retelling across a Circuit gave 191 falls against 191 (reported).**

1. **Record it as no effect and leave it out. Recommended.** Works 4 and 6 now carry trees and measure that.
2. Race it again with trees after works 4 and 6.
3. Ship it as story only.

**Question 2. The ghost export of reasons (step 5 of #85), blocked by #81.**

1. **Leave the box open and hand over the checked file rows of 4.6. Recommended.**
2. Build an export now without ghosts, to be thrown away.
3. Drop it from #430.

## 6. Marks and measurement

Registered on #430 before any held-out seed. **No count of captions, holds or reads is evidence.**

### 6.1 The first experiment, before anything is built

It needs the repaired hold and the mark experiment's `legible` option with crowns.

- Question: with ground and crowns in the way, in the shapes of 3.2, does 40 m still pay at two turns a second, and does 60 m pay enough more to want a stronger look?
- Arms: control; sight (`knows: 'saw'`); marks at 40 m seen through everything; then under the full rule: the crown at 40 m (natural), the crown at 60 m (a stronger crown), the patrol marker at 60 m. If `both` is chosen, its rule is raced here first.
- Cells: Rising Wolf and Iceberg Lake; rules 2 and 3; 30 frames; five turns a second and two.
- Seeds: tuning seeds 1 to 100 on the stand-in; ten seeds of the built graph must race the same heats.
- Read: falls, both overtakes counts, finish time, mean distance of the first read. For the ridden views of 3.3, log each rider's eye when a mark first comes within reach, and what hides it.

| Result | What changes |
|-|-|
| Rising Wolf, 40 m, two turns: interval below zero | Go on as designed |
| It includes zero, 60 m does not | The look becomes `both` or patrol, reach 60 m; the phone check asks for 60 m |
| Both include zero at two turns | Give a rider with an unread mark in reach one extra turn. If that fails, ask the maintainer before building |
| 60 m clearly beats 40 m on both courses at both rates | Offer 60 m with patrol to the maintainer |
| Iceberg Lake: marks worse than sight | Stop. The hold is not repaired |
| Iceberg Lake: the full rule loses over a quarter of the open gain (its 1794 m tree is first clear at 30 m, checked) | Keep the rule and report it |

### 6.2 Hard marks (decisions 5, 14, 17 and 25)

Cells: Logan Pass, Rising Wolf, Lake McDonald, Garden Wall and Numa Woods; rules 2 and 3; 60 and 30 frames as played: **20 cells**, 400 held-out seeds each, the full mind of works 1 to 7 against the control (v2 under rules 2, v3 under rules 3).

**Memory and heats:** `memory` `event`, `heats` 3, the third heat judged, as work 6 registers it: a rider then carries the most, and overtakes are most at risk. The control races that heat alone. A single heat (`memory` `heat`, `heats` 1) is reported against the control on 100 verification seeds.

1. Falls ratio at most 1.05.
2. Overtakes more than 5 s from any fall or miss: at least 0.95.
3. Ordinary passing corrected for the extra clean time: at least 0.95.

The full overtakes count is printed. A cell that misses any mark is one missed cell; at most two may use a second block of 400. Work 6's `passing-mark.mjs` judges, taught this plan by piece F.

Before the repair, single heats on Rising Wolf at 30, 40 m: falls 0.743 [0.715, 0.772], overtakes 1.001 [0.983, 1.019]; no cell came near a bar (checked).

Unpaced and 4x slower at 30 (`30-4x`): reported on every course.

### 6.3 The reading mark

**On** is the full mind. **Off** is the same mind with `knows: 'saw'`, the existing arm `knows-saw`. Rising Wolf, first 100 seeds of the same block, **heat 1** of each sequence, rules 2 and 3 pooled, falls of the whole field, paired by seed. In heat 1 nobody carries a tree, so memory cannot hide or feign the gain. Heat 3, printed, shows what marks add to memory. 95% intervals by the bootstrap of `learning-mark.mjs`.

**It passes if the whole interval is below zero in each of four columns: 60, 30, 30-4x, and 30 at two turns a second.** The last is new: Battery saver thinks twice a second (read, `rateFor`). If only slow columns fail, change how often and how far ahead a rider looks (#430).

### 6.4 Who gains (decision 6)

Sections 6.4 to 6.6 race single heats. `--split knows-saw` on Rising Wolf, halves swapped on the same seed. Reported with intervals: place, finish time, falls, overtakes made and suffered. Before the repair: -0.26 places [-0.35, -0.18], -0.59 s [-0.70, -0.48], -0.29 falls [-0.33, -0.25] a rider (checked). Print the caveat: the other half's strikes make marks too.

### 6.5 With and without telling

Telling and marks, each on and off, on Rising Wolf and Garden Wall, 100 verification seeds, 30 frames, both turn rates. Reported, not judged. If telling adds nothing to marks, the maintainer decides what work 4 is kept for.

### 6.6 Course by course

All 14 courses are printed, on against off.

- **Nothing to gain:** seven courses, Logan Pass and Lake McDonald among them, have no tree a rider can hit; both arms must race the same heat. Numa Woods has almost no strikes.
- **Before the repair** (falls a heat at 40 m, 30 frames, checked): Rising Wolf -2.16, Iceberg Lake -0.50, Mount Brown -0.23, Garden Wall -0.20.
- Iceberg Lake, Mount Brown and Josephine Bowl are reported, never held out. On Rising Wolf also falls by tree at 1129, 1382 and 1669 m, which hold the gain (checked).

### 6.7 On-screen marks

| Mark | Bar | Judged by |
|-|-|-|
| Rule against picture | the bar of 3.3: 95% of "yes" and, apart, of "no" views | test in C |
| Captions a rider | none within 2 s of the last | test in D |
| Each caption against its hold | same strike, same rider, on 50 heats with no exception | test in D |
| Tape with reasons | added bytes under 200 KB for seven riders and 100 s | test in D |
| Page time at 4x, worker slowed too, marks drawn | median under 3.5 ms, p95 under 7 ms | `tests/browser/frame-budget.spec.js` |
| Memory | WebAssembly grows under 20 MiB a Rising Wolf heat with seven minds | `mind-memory`, `tests/circuit/memory.test.js` |
| A strike's frame | drawing a new mark takes under 2 ms at 4x | piece C |
| Late turns and records, at two and five turns | under 2% late, at least 90% committed | work 2's real-time page (decision 18) |
| Silent mind, frozen policies | unchanged | `tests/intent.test.js`, `frozen-policies.mjs` |

## 7. Slow devices, size and cost

Drawing. Placing the boughs takes about 8 ms a tree (reported), a visible hitch. So the spots of **every piste tree** are computed once, during loading and countdown, after the scene is loaded (step E1), one tree a frame. A strike or a seek then only writes instances.

**What loads where,** all behind `?relate=1`: the rule and the log of reasons with the minds chunk; `strike-marks.js` and the look's part in a lazy chunk once the minds have opened; `captions.js` with its style in another at the first replay of such a heat. Only the hooks in `forest.js`, `main.js` and `replay-ui.js` load always, behind `__RELATE__` where possible.

**A trap in the build.** `relateModule` in `vite.config.js` matches `/relate/`, not `/rivals/`. If a second chunk imports `src/rivals/legible.js`, it becomes a shared chunk outside `assets/relate/` that every visitor precaches. So neither the drawing nor `captions.js` imports it. `openMinds` returns `field.marks` (new), `{look, struckTrees}`; `captions.js` compares places itself, with `SAME_TRUNK` from `record.js`, which becomes a lazy chunk of its own.

Size. The budget for all JavaScript is 595,532 bytes, 581.6 KiB (read). #432 leaves about 2.4 KiB (reported, #430). Expected growth in KiB (estimates from the prototypes, Brotli): marks with one look 2.2; rule and log 0.7; captions, card and check 1.6; file rows 0.3; hooks 0.3. **Together about 5.1, or 6.1 with both looks;** tells 0.4.

The budget sums every chunk, lazy or not (checked). The pull request refreshes it (`node scripts/size-budget.mjs --update`) with the reason and each chunk's bytes before and after. `Glacier-Rush.html` holds none of the new modules.

## 8. Pieces

| Piece | Files it owns |
|-|-|
| 0 First experiment | on a branch from #432's repaired head, **never merged**: `scripts/relate/{mark-sight,mark-exp,mark-intervals,minds-runner}.mjs`, `tests/mark-sight.test.js`; the experiment's reading option carried over into `src/rivals/perceive.js` and `src/relate/minds.js` |
| A The rule | `src/rivals/legible.js` (new), `src/rivals/perceive.js`, `tests/legible.test.js` (new), `tests/perceive.test.js` |
| B The mind, in steps B1 and B2 | `src/relate/minds.js`, `src/rivals/minded.js`, `src/rivals/holds.js`, `scripts/relate/{minds-runner,stand-in}.mjs`, `tests/mind-reasons.test.js` (new), `tests/{mind-trees,mind-defaults,holds,minds-equal}.test.js` |
| C The drawing | `src/relate/{strike-marks,mark-boughs,mark-patrol}.js` (new), `src/forest.js`, `scripts/relate/marks-look.{mjs,py}` (new), `tests/strike-marks.test.js` (new), `tests/e2e/strike-marks.e2e.js` (new), `tests/fixtures/mark-eyes.json` (new) |
| D Captions and tape | `src/relate/captions.{js,css}` (new), `src/replay.js`, `src/replay/file.js`, `tests/{captions,replay-reasons}.test.js` (new), `tests/e2e/captions.e2e.js` (new) |
| E The page, in steps E1 and E2 | `src/main.js`, `src/replay-ui.js`, `tests/distribution.test.js`, `scripts/size-budget.json` |
| F Measures | `scripts/relate/{compare,comparison-plan,measure-plan,fill-plan,learning-mark,passing-mark,mind-measures}.mjs`, `scripts/relate/measure-plan.json`, `tests/{comparison-plan,experiment-plan,compare-arms,measure-plan,fill-plan,learning-mark,passing-mark,marks,marks-real,mind-measures,split-field}.test.js` |
| G Tells (held) | `src/rivals/tells.js` (new), `tests/tells.test.js` (new), `src/rivals/markers.js`, `src/hud/name-tags.js` |
| H Papers | one record in `docs/adr/ADR/` (new), `docs/adr/README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `docs/gameplay.md` |

**Files outside `src/relate`, `src/rivals` and `scripts/relate`:** `src/{forest,main,replay-ui,replay}.js`, `src/replay/file.js`, `scripts/size-budget.json`, the documents and the tests, `src/hud/name-tags.js` (G). If another open pull request changes any of these on the day, stop and tell the maintainer; this lane's own drafts #408 and #409 do not count.

### Piece A: the rule

Builds section 3.2. `perceive` gains the option `reads` (new), a function `(rider, strike)` that `strikesIn` asks for marks only. Without it `perceive` reads as today, and every test there stays.

Tests, `tests/legible.test.js`: 'a mark is read up to its look's reach before its tree and not past it', 'the patrol marker is hidden where the ground hides it, though the crown is clear', 'both looks are read where either is', 'a crest hides a crown behind it and flat snow does not', 'a crown between the eye and the mark hides it, one beside the line does not', 'a tree never hides its own mark', 'a rider in the air sees over what hides it on the snow', 'a strike in a fork or far from every tree marks nothing', 'the marked trees at a time are the same whatever was asked before', 'the crown of each type fits its drawn trees', 'a line under a lodgepole's crown is clear, and the same line through a spruce is not', 'a look costs less than its share of a calibration unit'. In `tests/perceive.test.js`: 'a hidden mark is not reported, and is once it comes into view', 'a tree nobody struck is never reported'.

Done when these and `tests/portable-math.test.js` pass. Must not change `situation`, `near`, `seen` or a strike that is not a mark. Needs: #432.

### Piece B: the mind

**Step B1:** `field.marks`, a few lines, with `MIND.knows` still `'saw'`, so no race changes. **Step B2:** `legible` as `reads` for every rider; the change to `covers` (3.5); `heldBy`; `acted` on the brain and in the holder that `tapedMinds` shares; `heat.reasons`. The stand-in uses the same rule and the same `covers`, so graph and list still race the same heats. **Last, after the phone check and in one push with F, or the suite is red between them:** `MIND.knows = 'marks'`. In `tests/minds-equal.test.js`, `RACES.standIn` fixes `knows: 'saw'` while the graph's side takes the default; let the stand-in take `MIND.knows`, and keep one job at `saw`. The stand-in's `asRaced` form keeps 80 m and one mark a strike, so 'a mark is learned on the turn it comes into view, and not from afar or from a fork' in `tests/holds.test.js` stays as it is.

Tests, `tests/mind-reasons.test.js`: 'a reason is logged once, on the tick its hold first steers', 'a hold that never steers logs none', 'the reason is the row the deciding query returned', 'every kind a race makes names only things on its walk in the graph', 'a heat re-raced from its tape logs the same reasons with Relate absent', 'a silent mind logs none and races as its control', 'logging changes no event of a heat'. In `tests/mind-trees.test.js`: 'a mark adds nothing to a tree the rider already knows' (told of, seen, read before or carried; each also after a second rider has hit it; the query still returns the teller). In `tests/mind-defaults.test.js` the expected `RACED.knows` changes. If planted strikes of 'each level learns from what it names and from all the one before it does' stand at no tree, they move to one, both forms quoted, and the watcher in `scar` moves to within reach of it, on a clear line; the expected sources stay.

Done when they pass with `tests/{intent,minds-equal,mind-loop,mind-holds,mind-record}.test.js` and `frozen-policies.mjs --compare` is clean against `main`. Must not touch `src/rivals/policy.js`, `tactics.js`, a statement, or what `heldSteer` returns. Needs: B1: A. B2: works 1b, 3, 4 and 6 merged, since all edit `minds.js`.

### Piece C: the drawing

Builds section 3 from the look prototype, with spots placed ahead and the two faults of 3.1 mended. For the phone check it prints the course distance in metres in a corner; that goes with the override. The hook in `forest.js` is the prototype's `woodland.shade`, behind `__RELATE__`.

Tests, `tests/strike-marks.test.js`: the prototype's last three, by their names (A covers the first), 'the trees drawn after every event are those the rule marks, and a rider is told of no other', 'spots are placed before the start and a strike places none', 'every look draws the same trees', 'dispose leaves the scene as it was', 'a strike after the player's finish is not drawn on the last frame', 'marks opened before the scene is loaded still show'. `tests/e2e/strike-marks.e2e.js`: 'what a rider reads is what a camera at its eye shows' (section 3.3; short in CI, all with `FULL=1`), 'a rule that ignores crowns fails the same views', 'in a replay a mark goes when you seek back before its strike, and returns', 'a mark shows at every graphics setting'. The handle these tests use to reach the marks is put on `window` only under `?e2e`.

**AGENTS.md on wildlife and trees** applies: keep the variants, detail levels, `Wind` UVs and atlas order; run its four test files; look at `/scripts/nature.html` and both guides. Model, skier and title screen are not touched.

Done when the agreement bar holds on both courses and the pull request has screenshots at 15, 25 and 40 m, desktop and 390 px. Must not move, add or resize a tree, or change a collision, a map or the tape. Needs: A; its Node tests are handed the function. Its browser tests need B1 and E1.

### Piece D: captions and tape

Builds 4.2, 4.3, 4.5 and 4.6. `captions.js` exports `captionsOf`, `captionAt`, `checked` and `replayCaptions` (all new).

Tests, `tests/captions.test.js`: 'each kind of cause has its sentence' (the player's tree and a teller that hit it too), 'a carried cause is captioned as carried, whatever its how', 'a mark names nobody and no time, also when its strike was told later', 'one reason a rider in two seconds, whatever the order of looks', 'a caption outlives its intent and fades three seconds after the steer', 'a kind without a sentence shows nothing', 'names are written as text'. `tests/replay-reasons.test.js`: 'captions are the same after seeking forwards and backwards, with Relate absent', 'a reason that no strike on the tape supports is dropped' (wrong number, later strike, other place, other rider), 'a mark whose strike gained a name is kept', 'a carried reason needs a tree at its place', 'a tape without reasons is byte for byte as before', 'seven riders with a reason every two seconds add under 200 KB to a tape of 100 seconds'. `tests/e2e/captions.e2e.js`: 'the reasons card opens by key and by touch and covers no control at 390 px'.

Done when all pass and one heat with a `saw` and a `mark` caption was watched. Must not change `tests/replay.test.js`, the format version, or a tape without minds. Needs: B for real rows; its pure half can start early.

### Piece E: the page

**Step E1, before the phone check:** in `openFieldMinds`, after the field opens, load the marks and hand them `field.marks`, with the flag `marks` from `debugFlags`, which goes to the drawing and never to `openMinds`. `src/main.js` runs `world.load(race)` and `openFieldMinds` in one `Promise.all`, so the minds may open before there is a scene: make the scene part and place the first spot only once `world.race` is this heat's race (in `follow()`, or after the `Promise.all`). In `stepRace`, beside `riderMinds.frame()`: `follow()`. When the run is replaced or the menu opens (`freeMinds`): dispose. In `openReplay`, attach the marks to the view; on exit, put the live set back. `ReplayView` gains `attach(extra)`: it calls `extra.draw(world)` before `world.render`, and `extra.close()`. A frozen replay redraws once after an attach. **Step E2, with D:** attach the captions too, and pass on keys the view does not use. A failure to load is logged and never reaches play. The race does not wait: strikes so far are drawn once loaded.

Tests, `tests/distribution.test.js`: the new chunks, `record.js`'s among them, in the list of lazy files; `strikeMarks`, `captionsOf` and the module names among what the offline file must not hold, and in no chunk every visit loads.

Done when `pnpm format:check`, `test`, `build`, `offline`, `size`, `perf`, `test:e2e` and `test:frames` pass, and Logan Pass and Rising Wolf were tried as `AGENTS.md` lists. Must not change `vite.config.js`, or anything without `?relate=1`. Needs: E1: B1 and C. E2: B2 and D.

### Piece F: measures

Builds `--rate 2` (new; `openMinds` has `rate`) as a column of its own in plans; the arm `knows-saw` in the registered plan beside `trunks`; this work's plan shape (`memory` `event`, `heats` 3, `knows` `marks`), accepted by the plan check and `passing-mark.mjs`; the four columns of 6.3 on heat 1 in `learning-mark.mjs`; falls by tree place; the distance of the first read, to check the instrument only.

**The default moves, old verdicts stay.** `RACED` in `measure-plan.mjs` keeps `knows: 'saw'`. `knows` becomes a plan flag that only this work's shape may set. The judges, and `COLUMNS` in `learning-mark.mjs`, take it from the plan. Without it a plan means `saw`, and its cells with the built mind pass `--knows saw`, since `compare.mjs` would now fill in `marks`. `checkPlan` in `scripts/relate/measure-plan.mjs` calls `comparisonArms` and `splitArms` with `mind: RACED.mind` and no `knows`; it passes the plan's `knows`, else `RACED.knows`, to both calls, so the tests in `tests/measure-plan.test.js` stay as they are. In `tests/marks-real.test.js`, 'the mind that is judged is the registered one, switch by switch', `MIND.knows` goes from `'saw'` to `'marks'`; quote both in the pull request. Two tests race the arm `knows-marks` beside the default mind, which is then refused as its twin: 'a plan can race the built mind …' in `tests/experiment-plan.test.js` and 'each arm of a comparison …' in `tests/compare-arms.test.js`. Both now name `knows` `saw`; their arms and assertions stay. The first does so only for the built mind: `--mind present` refuses `knows`. In `tests/comparison-plan.test.js`, `BUILT` holds `knows: 'saw'`, and these fail too: 'the mind column is the built mind …', 'half a field can learn of trees in another way …', 'an arm that would race the built mind twice …', 'two arms that would race the same heats as each other …', 'a report names every switch …' and 'a saved baseline is only for the same mind …'. Their helpers pass `knows: 'saw'` (not with `mind: 'present'`, which refuses it), with one new case for the new default; in 'a saved baseline …' the list of other levels names `saw` in place of `marks`. The refusals of `knows` `marks` in `tests/marks.test.js` and `tests/learning-mark.test.js` stay, for plans without the flag.

Tests: 'two turns a second is a cell of its own and never pooled with five', 'the reading mark passes only with four intervals below zero', 'the arm knows-saw reads no mark and still hears', 'no verdict for tuning seeds, a retry or another plan', 'a folder of an earlier plan keeps its verdict after the default moved'. In `tests/fill-plan.test.js`: 'the reading plan has its shape and the check accepts it'. In `tests/passing-mark.test.js`, on planted folders of this work's plan: 'a full folder gets a verdict, and one with another memory, heats or knows gets none'.

Done when ten tuning seeds fill every column and one folder gives one verdict twice. Must not loosen a mark. Needs: works 2 and 6 (their columns and `passing-mark.mjs`), B.

### Piece G: tells, only if work 3 calls for them

Builds the draft's `riderTells`: half a second before a mind's block or shove on the player, the rival's name tag shows a sign in its `tell()` slot (read), and the banner a line; none for the frozen rule's moves. It applies in `take`, so a tape repeats it. Two changes: its switch is in `MIND`, not in `src/main.js`, and it writes to a list of its own, which `markers.js` reads, not to `heat.events`. G takes over `minds.js` once B has merged.

Tests: the draft's three in `tests/tells.test.js`, and 'a heat without a mind's attack on the player is the same with tells on and off'. Measured on and off: shoves landed on the player, the player's falls and place, the field's falls and overtakes. Done when no hard mark moves outside its bar. Must not delay a move against another rival. Needs: work 3's form, B.

### Piece H: papers

**One record**, the next unused number on the day, `status: proposed`: "Draw a mark on a struck tree, and let a rider read what a player could see". It holds 3.2, 3.4, 4.1, 4.5, 4.6 and 5.4, and that a plain list would steer as well. `REFINES` 0060 (nothing draws a mark, reading is off) and 0006 (the tape gains reasons). `DEPENDS_ON` 0051 and 0045. Older records are not edited. Run `node --test tests/adr.test.js`.

**Lines that become untrue or incomplete** (decision 23: quote old and new):

- `AGENTS.md`, "Use the Relate development tools": what runs only behind `?relate=1` lacks marks and captions. In "With `?relate=1`, every heat with a field", "Tapes store intents so `tapedMinds` can re-race the heat" gains the reasons. After it, a new bullet: `src/rivals/legible.js` is the one rule for drawing and reading; run the agreement test after a change.
- `AGENTS.md`, its test list: add the five new Node test files of A to D. "Edit wildlife and trees": the hook `shade` is for marks only.
- `CONTRIBUTING.md`, the row `knows`: its default, "which stays off because the game does not draw one yet", and the bullet above.
- `docs/gameplay.md`: struck trees, that rivals read them too, and the Reasons button.

## 9. Order and dependencies

Work 7 **lands** after works 1 to 6. What truly depends on each:

- **1** (#432) with the hold repaired: everything. **1c**, the lines: figures only. **1b**, the trial: its own caption (4.5).
- **2**, fair comparison: F, for the slowed columns and the real-time page.
- **3**, feelings: G only. **5**, inspection: nothing.
- **4**, the paddock: the `told` caption and the run of 6.5.
- **6**, memory: the `carried` caption and `passing-mark.mjs`.
- 1b, 3, 4 and 6 also edit `minds.js`, and 4 and 6 `main.js`.

**Can start early, on its own branch:** piece 0 once the hold is repaired; A, C, B1, E1 and the phone check; the pure half of D. Not B2, E2, F.

**Order:** 0, A, C, B1, E1, C's browser tests, phone check, B2 with F, H, judged run: **pull request 1, the mark**. Then D and E2: **pull request 2, the captions**, which changes no race. E keeps `tests/distribution.test.js` and the size budget for both. Then G, **pull request 3**, if ever. The log of reasons is in the first: race code is judged once.

**Before the phone check no held-out seed is spent.**

## 10. What needs a person, and what needs the maintainer

Prepared: a preview build with the override, stills of each look, and this list.

**1. The phone check of the mark. Needed first.**

- Two phones, one about three years old, one newer. Open `?relate=1&rivals=7&run=13&marks=natural`. This build prints the course distance in metres in a corner. The trees that matter stand at 1129, 1382 and 1669 m; a full list is handed over.
- [ ] Record the screen. Ride behind the pack and stay on the piste. Only a tree that a rival hit before you came counts.
- [ ] On each phone ride three runs as it comes; one with **Settings, Graphics, Battery saver**; one each with **Pause, Weather**: **Snow squall**, **Valley mist** (dull light) and **Bluebird**, the last outdoors in the sun. Ride on until ten trees count.
- [ ] Judge from the recording at full speed. For each tree, stop where the corner reads 40 m less than the tree. Write down: tree, weather, setting, could the mark be told by then, any tree wrongly taken for marked. Skip a tree hidden there by the ground or another tree.
- [ ] Pass: on each phone at least eight of ten told, and no false one.
- [ ] For the choice: three runs each with `&marks=patrol` (stop at 60 m) and `&marks=both` (at 40 and 60).
- [ ] Does it look like a struck tree, or like a bush?

**2. Safari (phone and desktop) and Firefox.**

- [ ] Marks appear without a hitch, colours as in Chrome, no console error.
- [ ] In replay marks go when you seek back, and return; the card opens and closes.

**3. A controller.**

- [ ] In a replay: open and close the Reasons card, change riders, leave. If no button is free, it opens from the screen only.

**4. Touch on a narrow screen (390 px, upright and on its side).**

- [ ] The card covers no replay control and no caption of the replay. The button is at least 44 px.
- [ ] The race's touch controls cover no mark at 40 m.

**5. For #209's playtest.** Do not explain marks first:

- [ ] Did you notice anything about the trees? What does it mean? Did it change where you rode?
- [ ] Did you see a rival go round something? Why?
- [ ] After a replay with reasons: did a sentence surprise you, or seem wrong? Is it fair that rivals avoid a tree you hit?

**What needs the maintainer** (recommended in bold):

- **The look:** **natural**; patrol; both. After the phone check.
- **Does the player's own strike warn the rivals?** **Yes**, as in work 4; no.
- **Marks of earlier heats in a Circuit:** **not drawn**; drawn for all, which empties work 6.
- **A banner line when a rival within 30 m goes round a tree:** **no**; yes.
- **The size budget:** 5 to 6 KiB more. **Retelling and the ghost export:** 5.4.

## 11. Risks, largest first

1. **40 m fails on a real phone in motion.** All evidence is stills. See 3.1.
2. **The gain is already taken when marks arrive.** Telling and memory teach the same trees. *If 6.5 shows this:* tell the maintainer before spending held-out seeds.
3. **The repaired hold changes every figure:** piece 0 first.
4. **Overtakes,** bar 0.95. Garden Wall, rules 2, at 30: 0.979 to 0.982 with marks, 0.975 with sight alone (checked).
5. **The rule and the picture disagree** over scenery trees (whether they ever hide a mark within 40 m is unknown). *Under the bar:* add them if their list can be had without the page; else state the gap.
6. **A hitch at a strike** if spots are not ready.
7. **True but dull captions.** *Then:* show only `saw`, `told` and `carried`.
8. **Lead riders get nothing:** the first down meets no mark. For the playtest.

## 12. Not verified

- No test, build or race was run.
- Whether a crown, with its gaps, hides as much as its outline (3.3 answers it).
- Whether the repaired hold has one tree to name when it steers round several.
- The final shape of works 1b, 3, 4 and 6. The designs of 1b and 3 were not read.

## Rulings of the orchestrator (2026-12-24)

Written 2026-12-24, 01:42 UTC, on `draft-notes.md` (16 questions) and the last check (`check-3.md`);
rulings 1, 3, 9, 11, 12 and 15 reworded at 01:44 UTC after the text was read against them (`fix-4.md`).
They hold until the design is brought up to the commit it is built on; a ruling marked "for the
maintainer" is my working choice and goes on issue #430 as a question.

1. **How much of a crown must show.** (a): half, by one line to the middle of the crown. If the
   agreement test of 3.3 misses, the design's own remedy comes first (one factor beside the table
   for crowns too thin to hide); three lines only if that misses too.
2. **The bar for the agreement test.** (b): one run first on a course that the judged check does not
   use (Mount Brown), to see the spread; then the bar is written down before the judged run. A bar
   with no run behind it would be a guess.
3. **The cone and the drawn crown.** As the design has had it since its second check: a table of
   crown widths by tree type. (My first ruling here answered a question that check had overtaken;
   it is withdrawn.)
4. **Weather.** (a): the rule ignores it, and the pull request says so in plain words: in heavy snow
   a rival may read a mark that a player cannot see. For the maintainer.
5. **The player's own strike.** Yes. A tree the player struck carries a mark and is read like any
   other. This is the same answer as ruling 4 of work 4.
6. **A told rider that then reads the mark.** (a): the mark adds nothing to a strike the rider
   already knows. Who told it stays in the graph, and no statement changes.
7. **`marks` contains `down`.** (a): accepted and reported (0.01 falls).
8. **Two turns a second.** (a) for the reading mark, as designed. For the falls and overtakes
   marks: reported on the first 100 seeds, not judged, until the maintainer says whether Battery
   saver is a judged column. For the maintainer.
9. **Reasons in the live race.** Replay captions are pull request 2, as designed. A live sign is
   not built without the maintainer's word, because it draws in files outside this lane. The two
   live options (one line for a rival within 30 m ahead; a sign over the name tag, in the slot
   `tell()` has) stand in `draft-notes.md`, question 9, without a cost: the builder of pull request
   2 writes up what each costs before the maintainer is asked, with a clip.
10. **Holds that never steer.** Count once on the repaired hold, on tuning seeds, before piece D.
11. **One tree or a group.** A hold's cause is always one learned strike. Where the rider saw it
    or was told of it, the caption names that tree's place and who struck it, also when the way
    round clears its neighbours too. Where the rider read a mark, the caption stays the design's
    "Going round a struck tree": a mark says neither who nor when.
12. **`perceive.js`, and what may start early.** The design lets piece 0 and the pure pieces
    start early on their own branches. I hold them until #432 has merged, to keep the machines of
    the critical path free. That is a choice of order, not of design. Ownership of `perceive.js`
    is checked on the day a piece starts.
13. **Where the agreement test runs.** (a): a short form in `tests/e2e`, the full form by hand, with
    the full form's result in the pull request.
14. **One pull request or two.** Two: the mark changes races and is judged on held-out seeds; the
    captions change no race.
15. **The file format.** (b): the game writes no tape file today, so this work adds no keys to a
    file and does not adopt the draft's file reading. Reasons ride on the tape in memory, which is
    what replay needs. The boxes on #430 about a file (reasons checked when a file is read; the
    ghost export) stay open, with this reason beside them. Sections 4.4, 4.6 and 5.4 of the design
    are cut back to that when the design is brought up to its build commit. For the maintainer.
16. **Size.** Measured on the day. The drawing stays in the lazy chunk behind `?relate=1`. If the
    budget must grow, the pull request gives the reason and the figures.

**E2, "exactly when a camera would show it".** Cannot hold to the letter (weather, grazing views,
marks still drawn beyond the reach). The design's nearest form stands: one rule for drawing and
reading, with the measured agreement reported. The pull request says this plainly, and #430's
wording is corrected when the piece is built.

**The three open should-fix points of the last check (C1 to C3) and its two notes (C4, C5)** are
applied to the text as the checker wrote them, by a mechanical edit. The design is checked again,
against the code as it then stands, when it is brought up to the commit it is built on.
