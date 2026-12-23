# Job: can ties between riders change a race? First measurement of work 3 (experimenter)

Read `common.md` first. You are an **experimenter**: you build experiment tooling, race it on tuning
seeds, and say which designs are worth building. You are the only worker on this job. Nobody has
started it.

- **Your checkout:** branch `claude/relate-decisions` (pull request #432), at or after commit
  `53fa118`. **Your branch:** `claude/relate-ties-exp`. Create it from that checkout and push only
  there. Put `git rev-parse HEAD` of the starting point in your report as **BASE**.
- **Not this job:** the other boxes of work 3, such as counting changed beliefs and the time budgets of
  `mind.crews` and `mind.react`.
- **Background reading:** `work3-survey.md`, beside this file. Its sections 1, 2(a) to (c), 3, 4 and 5
  matter here. It cites report files of another machine (`code.md`, `an-....md`, `p3/...`), which you
  cannot open and do not need. Where it differs from this brief, this brief is newer.
- Code was read at `53fa118`. If a line number is off, find the code by what it says.

## 1. The question

Work 3 of issue #430 is "Feelings with causes, and belief history". Each rival with a mind holds a
grudge and a respect number for every other rider. They change no result today. Your job is to find
out, before anyone builds graph code, whether **ties** between two named riders can.

Every design faces one test, in the maintainer's words: "with the feature switched off, does a rider
do something different, and would a player or a comparison table notice? If not, it is not done,
however many tests pass."

Words used here:

- **The rule**: the ordinary tactic picker, `pick` and `choose` in `src/rivals/tactics.js`. Every
  rider uses it when its mind says nothing. It never looks at who the other rider is.
- **The control**: the same riders without minds. Policy v2 under rules 2, v3 under rules 3.
- **An arm** is one candidate rule switched on alone. **A cell** is one course under one rule set at one
  pacing.
- **A tie**: a standing relation of one rider to another that holds for the heat: crew-mate, listed
  rival, or "he shoved me". **Truce**, **feud**, **tow** and **the grudge against the player** are the
  four ways to act on one (section 4).
- **A stand-in**: `scripts/relate/stand-in.mjs` is a plain JavaScript model of the learned-tree graph.
  It raced design candidates before that graph was built. You do the same for ties: a rule in plain
  JavaScript, behind an option that is off by default and never shipped. It is the cheap way to learn
  whether a design can change a result.
- **The mind**: the default mind of this checkout, with a Relate graph per rider. It goes round trees it
  learned of. Its feelings still act as described below.

## 2. What is known

**Why feelings do nothing** (read in the code; survey section 1):

- `feel()` in `src/relate/think.js` acts at grudge 0.6 or respect 0.7. A listed rival starts at 0.35,
  an ally at 0.68, a crew-mate at 0.66 (`src/relate/feelings.js`). A shove suffered adds 0.3.
- The moves it asks for are ones the rule already makes. The rule shoves anyone beside it (aggression
  0.5 or more), drafts anyone within 20 m ahead, and blocks the rider behind it (aggression above
  0.4). A feeling's move is also dropped unless the rule chose `settle` (`src/rivals/intent.js`).
- Measured on five courses where feelings were all that acted, rules 2 and 3, 30 frames, seeds 1 to
  100, 1,000 heats: falls +0.06 a heat [-0.05, 0.18], shoves -0.00 [-0.12, 0.11], against the control.
- An earlier version in which feelings interrupted racing moves raised falls on Lake McDonald by 7%
  (pull request #405). So moving the thresholds is not the answer.

**The opening.** In 1,800 control heats (the nine courses outside the comparison set, seeds 1 to 100,
rules 2 and 3) riders were knocked down 5,702 times: 0.49 a heat by a crew-mate and 0.37 by a listed
rival. That is 15.5% and 11.8%, about what chance gives (17% and 12.5%). The rule ignores ties.

**What a check of the survey concluded:**

- None of the four is a decision only a graph can make. A crew list, a rival list and an array of the
  heat's shoves would choose the same rider. The graph's gain is the reason it returns with the
  answer. Say so plainly for each candidate, and claim no more.
- Truce is the best value: it needs only the crew list.
- A tie can only act while its two riders are close, so **measure first how long they are**.

**Ties do not need a fast mind.** The rule decides 2 to 5 times a second (every `1 / (2 + 3 * skill)` s)
whatever the frame rate. A tie applied at the rule's own decisions should not fade at 30 frames. That
is inferred, and you will test it.

### Who is tied to whom (cast at `53fa118`)

At normal difficulty nine riders are eligible. A field of eight draws eight of them.

| Rider | Crew | Aggression | Skill | Listed rivals in this field | Toward the player |
| --- | --- | --- | --- | --- | --- |
| 02 | old-growth | 0.75 | 0.90 | none | neutral |
| 05 | stillwater | 0.40 | 0.75 | 12 | neutral |
| 06 | chinook | 0.55 | 0.75 | 11 | **rival** |
| 07 | chinook | 0.85 | 0.70 | 08, 10 | **rival** |
| 08 | stillwater | 0.20 | 0.70 | 07 | wary |
| 09 | chinook | 0.60 | 0.80 | 12 | friendly |
| 10 | old-growth | 0.50 | 0.65 | 07 | neutral |
| 11 | iceline | 0.70 | 0.60 | 06 | friendly |
| 12 | stillwater | 0.45 | 0.85 | 05, 09 | **rival** |

- Listed-rival pairs: 06-11, 07-08, 07-10, 09-12, 05-12. About 3.9 of the five are in a field of
  eight. Riders 05 and 12 are also crew-mates: treat them as mates and never as rivals. That leaves
  about 3.1 pairs.
- Crew-mate pairs: 06-07, 06-09, 07-09, 02-10, 05-08, 05-12, 08-12. About 5.5 are in a field.
- Only a rider at 0.5 or more ever shoves. So a truce on shoves concerns 06, 07, 09, 02 and 10. In
  Stillwater nobody shoves, and only 12 can block.
- The tables come from `src/rivals/cast.js`, generated from the notes in `docs/cast/Rider/` by
  `pnpm cast`. Links are `ALLY`, `RIVAL` and `MENTORS` there; the crew is `MEMBER_OF`.

**Leave the cast as it is.** The maintainer allows editing the seeded feelings in `docs/cast` and tuning
the thresholds. You need neither. The survey suggests adding rivalries; that would also change which
riders trade tips at the start gate. If your figures say there are too few rival pairs, recommend it.

## 3. Decisions since the survey

**Decision 19: the fork trap is not yours.** On some courses the baked line runs 2.0 m off the middle
of a shortcut, and a rider more than 2.2 m from the middle, on either side, loses balance. Riders fall
there again and again, minds or no minds. It will be fixed in the baked lines in a separate pull
request. So:

- Build no rule by which a rider learns its way round that fault. The survey's "lesson of the edge"
  (section 2(f), piece P3, the `edge` arm) is cancelled, and so is its question Q1.
- **Never count falls saved there as an effect of ties.** An event's `line` is -1 on the piste and the
  fork's index on a fork. Report falls on the piste and on forks apart, with their causes. A candidate
  whose gain lies in balance falls on forks has shown nothing: a few riders' lane draws came out
  differently. On Two Medicine such redraws alone move about 36 falls in 100 heats.
- Riders stuck in a fork are also overtaken by most of the field, so overtakes move with them.

**Decision 20: a grudge against the player.** The cast marks riders 06, 07 and 12 as `stance: "rival"`
toward the player, and nothing reads it. At Normal and Expert these three start a heat with a grudge
against the player. At Relaxed nobody does. Only with `?relate=1`, and measured on against off like
any other feature. This answers the survey's Q2.

- `stance` is in the notes in `docs/cast/Rider/`, and in `src/rivals/cast.js` as `stance` and
  `stanceReason`.
- Difficulty names: the game's Relaxed, Standard and Expert are `easy`, `normal` and `hard` in
  `src/rivals/director.js`. At `easy` rider 12 is not in the field, and rider 04, who is, is also
  marked `rival`. At `hard` all three are eligible. Rider 04 is not in the field at `normal` or
  `hard`. If you key on `stance`, mention rider 04 so that the build cannot surprise anyone at Relaxed.
- **What stands for the player in Node.** The ordinary comparison has no player. But `heatSetup` in
  `scripts/relate/heat-runner.mjs` takes `level`: `'novice'`, `'average'` or `'expert'`. It replaces
  the first rider of the drawn field with a scripted player (`scripts/relate/players.mjs`), id `you`,
  `persona` null, no mind. With `riders: 8` that is a player and seven rivals, the game's largest
  field. Of the three riders, 2.3 are then in a heat on average, and all three in about 40 of 100.
- `compare.mjs` has no option for `level`, so your own runner passes it.
- The scripted player never shoves or blocks. It can only be the target. `heat.player` is null in such
  a heat: find the player by id.
- With a player the heat director (`src/rivals/director.js`) changes the control. It names the player
  as the rider to `hold` off for every rival ahead of the player. So **any** rival above aggression 0.4
  already blocks the player when he is 0 to 12 m behind and the rule finds no better move. Within 3 s
  of the player, and in the last 20% of the course, the director stops changing the name. A mass start
  begins within 3 s, so a rival holds nobody off until it has first been 3 s from the player; until
  then only the leader blocks. Measure what the control does to the player before you add anything.

## 4. What to build

Experiment tooling only: new files under `scripts/relate/` and one test file. Suggested:

- `scripts/relate/stand-in-ties.mjs`: who is tied to whom, the candidate rules, and what binds them.
- `scripts/relate/ties.mjs`: the runner. Options for courses, seeds, rules, pacing, player level,
  difficulty, arms and split. It writes one JSON line a heat, outside the checkout.
- `tests/stand-in-ties.test.js`.

Leave `compare.mjs`, `comparison-plan.mjs` and `minds-runner.mjs` alone: other works edit them, and you
can import what you need. **Change nothing under `src/`.** The survey says a race needs changes in
`src/relate/minds.js`. It does not, by the way below.

### How a tie reaches a rider without touching the game

`src/rivals/minded.js` gives each rider a **brain** with a `field`. At each decision the policy makes
all its random draws, picks a tactic, then calls `field.inputs(rider, view, heat, choice)`. `null` keeps
the rule's choice. `{ name, inputs }` replaces it. So a script can bind its own.

**Base A, the control plus ties. No Relate, cheap. Do most of the work here.**

```js
const setup = heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', level, policy: 'mind' })
const entries = setup.make()
// One field per heat, before the first update:
const field = { due: () => false, lane: () => null, holds: () => null, inputs: tieInputs }
for (const b of entries.brains.values()) b.field = field
runHeat(course, entries, { seed, rules, start: setup.start, each, ...setup.options })
```

With `inputs` always null this must race exactly as the control. It is also your observer: it receives
the view and the rule's choice at each decision. Pass `rules` as a string (`'2'`, `'3'`), `level` null
for no player. Give `heatSetup` no `start` option: a mass start is its default, and a pursuit first
races a heat at seed + 100000, a held-out seed.

**Base B, the default mind plus ties.** `runMindHeat` in `scripts/relate/minds-runner.mjs`, called as
`raceField` in `compare.mjs` calls it (engine from `mindEngine({ worker: true })`, `courseWorld`,
lattice, `lines`, `brains`, `fps: 'unpaced'` or `'30'`). Its `onOpen(field, heat)` runs after the minds
are bound and before the first update. There, give each brain a field that passes `due`, `lane` and
`holds` through and wraps `inputs`: call the mind's `inputs` first, always, then apply the tie to the
name that results (`own?.name ?? choice`). Leave any result other than a shove or block of the mind's
own as it is. Between the rule's decisions `choice` is undefined; if the mind returns null then, so do
you.

In both bases return the **name of the existing tactic** whose inputs you use (`block` for a tow,
`settle` for a swing aside): the mind reads the held name back. Count your arms in your own log. The
scripted player's `persona` is null, so guard every look-up of crew or rivals.

**Pacing.** Frame pacing only delays minds. In base A there are none, so unpaced and 30 are the same
heat: report one column. In base B race both. Leave out 60, which today races
exactly as unpaced.

**Order of authority.** A tie never acts when the choice is `recover`, `ease` or `charge` (the last two
are the approach to a graded range), nor when the rider is down or in the air. A truce comes before a
feud, a feud before a tow; the player ranks as a listed rival does. No tie move but a truce starts on
a fork or within 120 m before one. Forks are `heat.course.glades` (`enter`, `exit`), ranges are
`heat.course.ranges` (metres), and `race.line` is set on a fork.

### The candidates

Each is an arm that can be on alone. Constants: `shove` in `src/race.js`, `slipstream` in
`src/speed.js`, `contact` in `src/heat.js`, `TACTICS` in `src/rivals/tactics.js`.

**Truce: spare a crew-mate.**

- `truce-shove`. The rule chose `shove`. The race hits the **nearest** rider on the pressed side,
  whoever was meant (`shoves()` in `src/heat.js`). `view.beside` gives index `i` and `side` but no
  distance, so work it out from `heat.riders[i].race` as `shoves()` does. If the nearest is a mate, do
  not press that side. If a rider who is no mate is the nearest on the other side, shove him. Otherwise
  ask `pick(view, persona)` again on a copy of the view with `beside` empty, and use that tactic. `pick`
  draws nothing at random, and `rider.persona` will do for `persona`.
- `truce-block`. The rule chose `block`, and the rider it covers (`view.hold`, or for the leader
  `view.behind`) is a mate. Pick again on a copy without him (`hold` null, and for the leader `behind`
  null too). **A block may help its target:** the blocker sits dead ahead, which gives the rider behind
  a full tow (`towShare`). So sparing a mate a block may cost him. That is why this is an arm of its
  own.
- The existing stand-down (`execute` in `src/rivals/intent.js`, a `settle` intent with reason
  `respect`) has the same form, but falls back to `settle` and fires only at grudge 0.6 against that
  mate. If you have time, compare the two fallbacks: `settle` may waste a move and cost overtakes.
- The survey also spares allies. Leave that out: at normal difficulty the only ally or mentor links are
  02 with 08 and 05 with 12.

**Feud: go for one rider.** The target is the last rider who shoved this one in this heat, else a
listed rival. A mate is never a target. A shove counts from 0.6 s after it lands: at 30 frames a mind
takes about that long to see, record, read and act. Repeat the best arm at 1.2 s. Three arms, because
each is a different claim:

- `feud-target`. The rule chose `shove`, several riders are in reach, and the target is the nearest on
  his side: shove him. Safe and cheap, but it may seldom arise.
- `feud-pass`. The rule chose `slingshot` and the rider ahead is the target: pass 1.05 m out in place
  of 1.9 m, inside the 1.2 m reach of a shove. **Expect bumps:** contact begins at 0.9 m, and a rider's
  own wobble has a spread of 0.12 m at skill 0.9 and 0.48 m at skill 0.6. By arithmetic a rider of
  skill 0.6 to 0.8 is inside that 0.3 m strip a quarter to half of the time. Drop this arm if it adds
  more falls than shoves on the target.
- `feud-aside`. A rider below aggression 0.5, rule at `settle`, target 2 to 16 m behind and in its wake:
  move 1.9 m aside (`aim: { at }`, on the side `slingshot` would take), so that he loses the tow.

If a feud arm does something, race it once more with one more source of a target, ranked between the
other two: a rider seen to shove this one's crew-mate. The survey's one query across crews rests on
such events, so say whether the wider source changes any race.

**Tow: pull a crew-mate along** (`tow`). A mate is 8 to 20 m behind on the same snow, nobody is
between, and this rider has no one within 20 m ahead. Use the `block` tactic's inputs aimed at the
mate, and hold back boost: `tactics.block({ ...view, hold: view.behind })` with `boost: false`. End
when he is within 6 m, after 6 s, or 150 m before a range or fork, then wait 10 s. Never for a mate
who shoved this rider in this heat. Boost is worth 9 m/s of target speed over a tuck (15 against 6),
so the leader loses time but keeps the boost.

**The grudge against the player**, for 06, 07 and 12 only, in heats with `you`:

- `player-seed`, base B only: what the simplest build would do. In `onOpen`, call
  `resent(engine, mind, 'you', 0.6)` (exported by `src/relate/mind.js`) for each of the three riders'
  minds (`field.minds()` gives `{ id, mind }`). The mind's own `feel()` does the rest. A seed of 0.35,
  as for a listed rival, would do nothing until the player shoves first.
- `player-target`: as `feud-target` and `feud-pass`, with `you` as the target. Report the two parts
  apart if either does something. Rider 12 cannot shove.
- `player-block`: the rule is at `settle` and the player is 2 to 12 m behind, within 1.2 m across:
  block him, whoever the director named.
- `player-wait`: the player is 12 to 30 m behind, nobody is between, and the rule is at `settle` or
  `conserve`: hold back boost until he is within 12 m, then block. At most 6 s, then wait 10 s. It
  costs the rider time, but a player would see it.

**Two references:**

- `sham`: `truce-shove` applied to the wrong pairs. The real one can act on four pairs of riders who
  shove (06-07, 06-09, 07-09, 02-10). Take four other pairs among 02, 06, 07, 09, 10 and 11 that are
  neither mates nor listed rivals, and fix them before you race. Compare falls saved **per shove
  spared**, since the two arms spare different numbers. If the sham saves as many, the saving comes from
  fewer shoves, not from sparing mates.
- **One candidate of your own**, if the first measurement points to it. One idea: a rider below
  aggression 0.5, who never shoves, shoves back the one who shoved it.

### Tests

- With a field that always answers null, base A equals `v2` (rules 2) and `v3` (rules 3), with and
  without a player, by `frozenWatch` from `scripts/relate/frozen-policies.mjs`. `tests/intent.test.js`
  shows how it is used. Read its `result` once, at the end: it draws from the riders' streams.
- With every arm off, the wrapper in base B changes nothing.
- The same seed gives the same heat twice. At `easy` no grudge against the player exists.
- Each rule on a small hand-made view: when it acts, on whom, and when it must not.
- Keep the file short, with one course and one seed for the tests that open minds: the CI test jobs are
  nearly full. No existing test changes.

## 5. What to measure

Seeds 1 to 100 only. Rules 2 and 3. Eight riders, `normal`, mass start.

**Courses:** `logan-pass`, `rising-wolf`, `lake-mcdonald`, `garden-wall`, `numa-woods`, and two of your
choice with a reason. I suggest `hidden-lake` and `many-glacier`: 88% to 94% of falls there are
knockdowns, the most of any course measured, and repeat falls in forks are rare. Do not choose
`two-medicine`, `bowman-lake`, `reynolds-creek`, `mount-brown` or `piegan-shoulder`, which have the
fork trap.

**First reproduce the control.** Raced at commit `bd5ed17` (equal to `53fa118` but for a plan), or for
the last two courses in a census a few commits earlier. Seeds 1 to 100, no player. The knockdown,
balance and tree columns are totals over the 100 heats.

| Course | Rules | Falls a heat | Overtakes a km | Shoves a heat | Knockdown / balance / tree |
| --- | --- | --- | --- | --- | --- |
| Logan Pass | 2 | 4.26 | 24.84 | 21.04 | 366 / 60 / 0 |
| Logan Pass | 3 | 4.20 | 26.50 | 18.51 | 361 / 59 / 0 |
| Rising Wolf | 2 | 13.00 | 37.15 | 25.10 | 190 / 34 / 1,076 |
| Rising Wolf | 3 | 12.01 | 38.26 | 19.63 | 178 / 43 / 980 |
| Lake McDonald | 2 | 4.58 | 21.18 | 36.24 | 268 / 190 / 0 |
| Lake McDonald | 3 | 4.58 | 22.02 | 31.38 | 270 / 188 / 0 |
| Garden Wall | 2 | 3.63 | 23.50 | 25.47 | 190 / 20 / 153 |
| Garden Wall | 3 | 3.44 | 24.40 | 22.52 | 185 / 21 / 138 |
| Numa Woods | 2 | 2.76 | 28.45 | 21.67 | 237 / 36 / 3 |
| Numa Woods | 3 | 2.53 | 28.41 | 15.27 | 213 / 38 / 2 |
| Hidden Lake | 2 | 4.81 | 25.73 | 19.92 | 451 / 30 / 0 |
| Hidden Lake | 3 | 4.52 | 28.72 | 12.57 | 427 / 25 / 0 |
| Many Glacier | 2 | 5.23 | 24.26 | 21.52 | 459 / 64 / 0 |
| Many Glacier | 3 | 5.27 | 25.11 | 17.90 | 465 / 62 / 0 |

Falls are all `fall` events. Overtakes a km are all `overtake` events, at a range too, over
`Number(course.km)`. If yours differ, find out why before going on.

### Step 1. The ground: how often could a tie act?

Base A with a silent field, all seven courses, both rules. Once without a player, once with
`level: 'average'`. For each kind of pair (mates; listed rivals; a rider and the last one who shoved
it; each of 06, 07 and 12 with `you`; and **all other pairs, as the yardstick**), per heat and per pair
present:

1. Seconds, by tick, both skiing on the same snow: within 20 m along; in tow position (`towShare` above
   0); in shove reach (under 2 m along, at most 1.2 m across).
2. Chances, counted at the rule's decisions and as separate episodes. A shove chance: the other is in
   `view.beside` and `view.canShove`. A block chance: he is the nearest behind, 2 to 12 m. A close-pass
   chance: he is ahead and the rule chose `slingshot`. A tow chance: as defined in section 4.
3. What the control did at each chance: the tactic, and for a shove who was hit.
4. How often each candidate would have changed the choice. **This is the most any arm can do.** It is a
   count of chances, not evidence of an effect.
5. What came of it: shoves, knockdowns, bumps and overtakes between the two.

Shoves are `shove` events (`actor`, `victim`, `fell`). A knockdown is a `fall` event with cause
`knockdown` and `actor`. A bump is `bump` with `rider` and `other`. A pass is `overtake` with `rider`
and `passed`.

For the player, also report what the control does to him already: shoves, knockdowns and seconds
blocked by the three, against those by the other rivals of like aggression.

**Stop rule.** An arm that would change fewer than about 0.1 choices a heat cannot matter. Race it on 20
seeds on two courses to confirm, report it as dead, and move on.

### Step 2. Race the candidates in base A

Each arm on against off (off is the control) on the same seeds, all seven courses, both rules. This
order, so that the most useful results exist if you run out of time: `truce-shove`, `truce-block`,
`feud-target`, the player arms, `sham`, `tow`, `feud-pass`, `feud-aside`, your own. Try 20 seeds on two
courses first, and look at two or three heats event by event to see that the rule does what you meant.

Report for each arm:

- **What riders did:** shoves and knockdowns between tied riders, and between all others. A shove spared
  a mate may land on someone else, so give both. Blocks by a tied rider in seconds. Tows completed (he
  came within 6 m) and seconds of tow received from a mate. You need your own counter for whose wake it
  is: use `towShare` each tick.
- **Outcomes:** falls (piste and fork, by cause), overtakes per kilometre, mean finish time; for the
  player arms also the player's own falls, time and place, and those of the three riders.
- **Intervals:** `estimate()` in `scripts/relate/split-field.mjs` gives the 95% interval of a paired
  difference; `judge()` in `scripts/relate/marks.mjs` gives a ratio to the control with its interval.
  With this many cells about one interval in 20 excludes zero by luck. Trust an effect that has the
  same sign in most cells and is clear when pooled over courses, and say how you pooled.

**What decides each arm** (on minus off, pooled over the 14 cells, before the hard marks):

| Arm | Deciding measure | It fails when |
| --- | --- | --- |
| `truce-shove` | shoves and knockdowns between mates; then all falls, beside `sham` | the first do not clearly drop |
| `truce-block` | seconds a mate is blocked; then the mate's time and place | the first does not clearly drop |
| `feud-target`, `feud-pass` | shoves and knockdowns on the target; then his time and place | the first do not clearly rise |
| `feud-aside` | seconds of tow the target gets from this rider; then his time | the first does not clearly drop |
| `tow` | seconds of tow a mate gets; then the mate's time | either does not clearly improve |
| `player-*` | shoves, knockdowns and seconds blocked on `you` by the three; then his time and place | the first do not clearly rise |

If the first measure moves and no total does, the arm has a visible effect only: section 7, point 2
says what to write. An arm outside a hard mark when its cells are pooled fails, whatever else it does;
a single cell outside is a warning, as below.

**Split field**, for place and time: half the riders have the arm, half not, then the halves swap
(`gridHalves`, `splitHeat`, `splitDifference`, `passObserver` in `split-field.mjs`). In base A the tie
rule returns null for a rider in the off half. It fits the feud arms. For truce and tow it shows only
what the rider who gives it pays, because the mate who gains may be in the other half. For those, add
the spared or towed mate's own falls, time and place. Skip it for the player arms.

**The hard marks apply to every candidate, in every cell:** falls a heat at most 1.05 times the
control and overtakes a kilometre at least 0.95 times. For the player arms the control is the same
heat with the same scripted player and no ties. On 100 seeds this is a warning and not a verdict: on
these seeds the default mind had 1.063 times the control's falls on Garden Wall (rules 2, unpaced)
[0.991, 1.136]. An early stand-in for that mind showed the same excess, and on 400 fresh seeds it was
gone. Report the ratio and interval of each cell and name each one outside a mark. Truce may cost
overtakes: the survey guesses about 2% of the 5%. Its ceiling is about 0.4 to 0.5 falls a heat, if
nothing else moves.

### Step 3. Race the survivors in base B

Arms that did something visible in step 2, each alone and then all together, on top of the default
mind: the five comparison courses, both rules, unpaced and 30. Off is the default mind without ties.
Add `player-seed` here, with `level: 'average'`. Give each cell against the mind without ties, for the
effect, and against the control, for the hard marks: every arm, `player-seed` included. The question
is whether the effect survives beside the mind and at 30.

For a player arm that works, add `novice` and `expert` players and the `hard` difficulty in base A.

**Size.** Time three heats of each base first, plan from that, and use all cores (`worker_threads`, as
`compare.mjs` does, or one process a course). If the plan is too long, cut arms first, then the two
extra courses. Keep both rule sets, and 100 seeds for every arm you recommend. Say what you cut.

## 6. What must not change

- Everything under `src/`, `docs/cast`, the baked lines, packs and golden heats. No default of any
  script. `git diff --stat BASE..HEAD` may show only your new files. Paste it.
- No thresholds, no new Cypher in the repository, nothing a player's game loads.
- A tie rule draws no random number and reads only what the rider could see: the view, the riders on
  its own snow, and shoves up to 80 m ahead or 20 m behind it (`VIEW` in `src/rivals/perceive.js`).

## 7. What the report must add

Beyond the sections of `common.md`, and within its length. If space runs short, keep the two tables and
the verdicts, and give the worst and the pooled cells in place of every cell.

1. **The ground table**: pair kind by seconds in reach, chances and changed choices a heat, against the
   yardstick. Pool the courses, and name any course that stands out.
2. **A verdict table**, one row an arm: what riders did, falls, overtakes, time or place, worst cell for
   each mark, and **passes the one test / does not / cannot tell**. A tie that changes shoves between
   two riders but no total can pass, if a player would see it: say what the player would see, and how
   often in a heat.
3. **For each candidate, what a fixed rule would do as well, and what the graph would add.**
4. **The build, in pieces that touch different files**, for the candidates that pass and no others. Start
   from the survey's section 4 without P3. For each piece: files, what it builds, its tests, what it
   needs first. Settle these:
   - whether today's `feel()` moves stay beside ties, and how long a tie lasts;
   - what happens to `Crew` nodes and the `trust` number, which no decision reads. A truce needs only
     the `mate` flag that a mind reads today;
   - how decision 20 enters: which file turns `stance` and the difficulty into a tie;
   - the Cypher each piece needs, written as it would stand: named constants under
     `src/relate/statements/`, predicates on row variables in `WHERE`, and the reason returned as nodes
     and relationships. The survey's draft in its section 3 has never been run. It needs a link from a
     `Cause` to the rider who was hurt, which does not exist yet. Try your drafts in a scratch script
     outside the checkout, and mark any you did not run.
5. **What work 2 may change.** It will make the paced comparison charge a real device's delays. Say for
   each candidate whether it depends on when a mind's turn ends.
6. **What needs the maintainer**, at most three points, each with your recommendation.

Never write that an arm works because it was chosen often. If nothing passes the test, that is a full
result: say it in the first line.
