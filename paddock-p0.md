# Job: work 4, first measurement: is news of struck trees worth carrying? (experiment)

Read `common.md` first. You are an **experimenter**: you extend a JavaScript model, race it on
tuning seeds and report. You build nothing that ships.

- **Your checkout:** branch `claude/relate-decisions` (pull request #432), at `53fa118` or later.
  **Your branch:** `claude/relate-paddock-exp`. It may not exist yet: `git fetch origin
  claude/relate-decisions`, then `git switch -c claude/relate-paddock-exp FETCH_HEAD`. Note
  `git rev-parse HEAD` as **BASE** for your report, and push only to your branch.
- **Background, optional:** `work4-survey.md`, beside this file, is the checked survey of the whole
  work. It cites report files of another machine (`P/...`, `p1b/...`, `H2`, `survey-check.md`). You
  cannot open them and do not need them. Where it and this brief differ, this brief is right; the
  differences are listed near the end.

## The question

Riders who cannot see a tree being struck ride into the same tree seconds later. If riders told
each other, fewer would. **Who has to be told, and how soon, for that to change a race?** A graph
that carries the news (the "paddock") would be built only after your answer.

The one test, in the maintainer's words: "with the feature switched off, does a rider do something
different, and would a player or a comparison table notice? If not, it is not done, however many
tests pass." Evidence is falls, overtakes, finish time and position, plus what a rider visibly did.
Counts of intents, messages or rows are never evidence (decision 6).

## Words

- **Mind:** one rider's private graph. **Paddock:** the public graph of the field, today built in
  the countdown and idle after the start. The game calls only one of its reads, `offers`.
- **Strike:** a rider hits a tree (event kind `tree`). It may or may not fall. **Trunk:** the tree.
- **Hold:** a decision that lasts until a place on the course, here "pass this trunk on one side".
  It starts to steer 60 m before the trunk (`HOLDS.before` in `src/rivals/holds.js`).
- **Turn:** one rider's think. On a turn a rider reads its graph, decides, then records what it
  perceived. The decision acts 12 ticks after the turn began (`LAG` in `src/relate/minds.js`). A
  tick is 1/60 s in the comparison, so 12 ticks are 0.2 s.
- **Sight:** what the mind does today at BASE. A rider learns a trunk that it struck, or that it saw
  another rider strike within 80 m ahead or 20 m behind on its own snow. A strike without a fall
  teaches too. The rider's next turn is the first that can use it.
- **The stand-in:** `scripts/relate/stand-in.mjs`, a JavaScript model of the graph of learned trees.
  It raced design candidates before the graph was built. Racing a candidate rule in plain
  JavaScript, off by default and never shipped, is the cheap way to learn whether a design can
  change a result before anyone builds it in the graph.
- **At 30 / unpaced:** `--fps 30` draws every second tick, so riders think less often. `unpaced`
  thinks on every tick's draw. These are the two pacings to race.
- **Control:** the frozen policy, v2 on rules 2 and v3 on rules 3. It is the `v2` column of
  `scripts/relate/compare.mjs`, whatever the rules.

## What is known

All on tuning seeds 1 to 100, eight cast riders, normal difficulty. Treat as claims.

1. **The stand-in is a fair model.** At the level of sight, the built graph (`bd5ed17`, the code of
   `53fa118` plus a plan file) raced the same heat as the stand-in in 794 of 800 heats.
2. **Sight is worth about 1 fall a heat; telling everyone about 4.** Rising Wolf at 30, both rule
   sets pooled, against a mind that knows no trunks (stand-in at `fa322f1`): sight saves 1.12
   falls a heat [0.81, 1.45]; every rider told at once saves 4.16 [3.78, 4.53].
3. **So the room for news is about 3 falls a heat.** Everyone told at once, minus sight, on the
   same heats, rules pooled:

   | Course | Pacing | Falls | Repeat tree falls | Overtakes per km |
   | --- | --- | --- | --- | --- |
   | Rising Wolf | 30 | -3.03 [-3.39, -2.66] | -3.29 [-3.60, -2.98] | +0.28 [-0.22, 0.77] |
   | Rising Wolf | unpaced | -3.21 [-3.58, -2.83] | -3.37 [-3.68, -3.06] | +0.04 [-0.49, 0.59] |
   | Garden Wall | 30 | -0.17 [-0.28, -0.07] | -0.15 [-0.20, -0.10] | +0.06 [-0.12, 0.26] |
   | Garden Wall | unpaced | -0.20 [-0.30, -0.10] | -0.16 [-0.22, -0.10] | +0.11 [-0.03, 0.24] |

   That ceiling had no delay and no audience, and was taught only by strikes that ended in a fall.
   Taught by every strike it might reach about 0.4 more; that was never raced. It also skipped the
   one-turn wait that sight has, which by itself was worth 0 to 0.4 falls. It is a ceiling, no forecast.
4. **Three trees carry it.** Repeat tree falls a heat on Rising Wolf, four cells averaged:

   | Trunk | Sight | Everyone told | Why sight fails |
   | --- | --- | --- | --- |
   | 1669 m | 1.73 | 0.17 | 23 m after the third fork (1393 to 1646 m) rejoins. A rider in the fork is on other snow and sees nothing on the piste |
   | 1382 m | 1.30 | 0.01 | probably followers more than 80 m back (inferred) |
   | 1129 m | 0.69 | 0.17 | the same; the rest is a weakness of the hold near a gate |

   The trunk at 1654 m stands 8 m after the rejoin and leaves no room to dodge, even when known.
5. **Where there is nothing to tell.** Control tree falls a heat, rules 2 / rules 3: Rising Wolf
   10.76 / 9.80, Garden Wall 1.53 / 1.38, Numa Woods 0.03 / 0.02, Logan Pass and Lake McDonald none.
   Outside the comparison set, telling everyone against no knowledge saved 0.53 a heat on Mount
   Brown and 0.41 on Iceberg Lake (at 30).
6. **Shouting over 80 m should add almost nothing to sight.** A listener on the piste within 80 m
   behind has already seen the strike. Also noticing riders lying at a tree in view changed falls by
   +0.02 [-0.12, 0.17] at 30 (-0.20 [-0.34, -0.05] unpaced). So a gain must come from friends far
   away, riders inside a fork, and news passed back up the hill.
7. **News is a race against the clock.** The median time from a strike to the repeat was 2.4 s
   (rules 2) and 3.3 s (rules 3) on Rising Wolf, 40 control heats each. An estimate says 3.6 to 3.8
   repeats a heat are within reach with 1 to 2 s of notice, for news told to all at once. Nothing
   covers chains.
8. **Friends are few.** Counted over the fields that seeds 1 to 100 really draw. At normal difficulty
   the eight riders come from nine of the twelve in the cast: riders 01, 03 and 04 never start. At the
   start, `circuitFeelings` (`src/relate/feelings.js`) gives a rider 1.4 friends among 7 others:
   respect of 0.65 or more (crew-mate, ally or mentor, either way round) and no grudge of 0.35 or
   more. Respect of 0.65 and trust of 0.8 name the same pairs, so "trusts" and "respects" are one
   rule. Passing on through friends reaches 2.4 of 7. Rider-11 has no friend at all. Resented pairs
   (grudge 0.35 or more) are 14% of ordered pairs; leaving out only those reaches all 7 through
   others. Friends and resentment are both mutual. Only one friendship crosses crews, 02 with 08, so
   "crew" and "friends" are nearly the same rule. Crew-mates 05 and 12 resent each other.

Fixed by the maintainer (issue #430):

- **Decision 15:** a mark left at a struck tree is not read until work 7 draws it. Race news on top
  of **sight**, never on top of marks (stand-in level `marks`).
- **Decision 19:** no rule learns its way round the fork trap (a fault in the baked line that makes
  a rider fall again and again inside a shortcut). Such falls are no effect of news.
- **Decision 11:** courses stay as they are; learning is judged where trees stand on the piste.
- No relate reads another. A rider learns from the paddock only what was published, and who is told
  is decided from the teller's own feelings and from public places on the course.

## Build

Experiment tooling and tests only. Nothing under `src/`. Suggested shape:

- **`scripts/relate/stand-in.mjs`:** `trunkMemory` takes an option `news`, default `null`. With null
  it behaves exactly as today.
- **new `scripts/relate/news.mjs`:** the audience rules as small pure functions, the named arms, and
  the observer for the measures below.
- **`scripts/relate/comparison-plan.mjs` and `compare.mjs`:** the fewest lines that let
  `--ablate news-...` race those arms and save the measures. **Another worker is editing
  `compare.mjs`, `comparison-plan.mjs`, `effects.mjs`, `mind-measures.mjs` and `minds-runner.mjs`
  now.** Leave the last three alone if you can, aim for under 20 changed lines in the first two, and
  list every changed line in your report.
- **new `scripts/relate/news-report.mjs`:** reads saved cells and prints the tables.
- **new `tests/stand-in-news.test.js`,** and `tests/comparison-plan.test.js` where arms are listed.

**Do not use `--candidate on`** (`common.md` says why). You do not need it. An arm that is only
`{ trunks: (heat) => trunkMemory(heat, { knows: 'saw', teach: 'strikes', news }) }` inherits every
other setting from the defaults of `runMindHeat`, which are the built mind's. `openMinds` then turns
the graph's own trees off for that arm. Merge the news arms into `switches` in `comparisonArms`,
outside `around()`, and refuse them together with `--candidate on`. In `raceField` of `compare.mjs`
the riders' brains are `entries.brains` and the arm's source is `sources.memory`; its `also` argument
runs after every tick.

### How news travels in the model

1. A rider that learns a trunk **by itself** (it struck it or saw it struck) has news once that
   turn's record is written, which is when the source's `observe` is called. It tells of a trunk
   once. Being told of it first does not stop it from telling when it later learns it by itself,
   unless it has already told.
2. **The clock starts at the tick on which the teller's turn began,** and the places of all riders
   are taken at that tick. Otherwise the speed of the engine would decide the race. `rows()` gets
   the same `witnessed` object that `observe()` gets later, so you can note `heat.ticks` and the
   places there, keyed on that object. Check that `rows()` really runs on the tick the turn began,
   in both pacings, and report any case where it does not. `inForce` in `mind-measures.mjs` shows
   how to recover the start.
   Put told rows through the store's `learn()` with source `told`, so that `learned()` and the tree
   measures built on it keep working, but let `rows()` return none before it is usable. A told
   row that the rider has since learned by itself follows sight's rule instead.
3. The news can be used from `delay` ticks later, **12 by default**, and never before the record is
   written. A listener has it on its first turn that begins at or after that tick; the hold then
   acts 12 ticks later. This is the "one turn" a published row costs.
4. **Passing on:** `hops` 1 means only first-hand news is told. 2 means a listener passes it on
   once. 7 means until nobody new is reached. The listener's clock starts at the tick of the turn on
   which it first had the news, its own feelings choose its audience, and it never tells anyone
   already in the chain. If one trunk arrives twice, keep the earliest usable, then the shorter
   chain, then the lower rider id. Keep the whole chain: "who told whom" is the reason a graph would
   return.
5. Nobody is told who is past the trunk or has finished. A listener that knows the trunk already
   keeps its own surer source, and the message counts as wasted.
6. Only trunks on the piste. A listener inside a fork is told, and its hold waits for the piste.
7. Feelings are those of the start: `circuitFeelings(null).seed(persona, others)`, called as
   `openMinds` calls it. In a real heat respect grows by 0.04 for each clean pass suffered, so four
   passes make a neutral rival a "friend". Do not model that, but count how many pairs a heat reach
   four passes: it tells a builder whether a fixed tie and live respect differ.
8. No lies. Draw no number from the heat's random streams. A shuffle uses its own seeded generator
   (`randomFrom` in `src/botany.js`), so a heat repeats from its seed.

### The arms

A name such as `-pass` is short for the arm above it with that ending: `news-friends-pass`.

| Arm | Who is told | Hops |
| --- | --- | --- |
| `news-sight` | nobody. **The reference for every comparison** | - |
| `news-now` | everyone, no delay: the stand-in's level `heard`, taught by strikes. The ceiling | - |
| `news-all` | everyone, with the 12 ticks. The ceiling for a published row | 1 |
| `news-crew` | crew-mates the teller does not resent | 1 |
| `news-friends`, `-pass`, `-chain` | friends, anywhere | 1, 2, 7 |
| `news-near80`, `-pass` | riders within 80 m of the teller along the course, either way, on any snow | 1, 2 |
| `news-near200` | the same within 200 m | 1 |
| `news-soon` | riders who will reach the trunk within 8 s at their present speed (use at least 8 m/s) | 1 |
| `news-open`, `-pass` | everyone the teller does not resent | 1, 2 |
| `news-mixed`, `-pass`, `-chain` | friends anywhere, others within 80 m, resented riders never | 1, 2, 7 |

`news-mixed` is the survey's proposal: friends by radio, strangers by shouting. `news-open` is the
survey's fallback. It is there to be measured, but **it cannot be the design by itself**: work 4
asks that feelings decide who is told, and here they touch only 14% of pairs, who can hear it one
hop later. The same is true of `news-all`, `news-near...` and `news-soon`, which use no feelings.

Variants for the best one or two rules only:

- **shuffled:** the same web of friends and resentments with the riders' names permuted by a shuffle
  seeded from the heat's seed. If it saves as much, it matters how many are told and not who.
- **delay** 0, 42 and 84 ticks a hop (0, 0.7 and 1.4 s). Riders on a slow browser think only every
  1.0 to 1.6 s, so the long delays are the honest warning.
- **again:** the teller tells riders who come to qualify on its later turns, while they are still
  short of the trunk.
- **half the field deaf, then the other half:** two arms, with the halves from `gridHalves` in
  `scripts/relate/split-field.mjs`. Deaf riders still tell. Only this shows position: when everyone
  can hear, places cannot move on average.
  `passObserver`, `splitHeat`, `splitDifference` and `estimate` in the same file do the sums.

### What each heat must save

`--save-baseline` already keeps, per heat and arm: falls with their events, tree falls, repeat tree
falls, overtakes per kilometre, each rider's finish time and turns. Add one field, `news`, **only on
news arms**, so that other rows stay byte for byte as they were:

- **Strikes on the piste:** the number of events of kind `tree` with `line` -1, falls or not. Step 5
  below needs it for `news-sight`.
- **Passages at a tree nobody showed you.** One passage is a rider that crosses a trunk's distance
  on the piste after another rider had struck that trunk in this heat, and that had itself neither
  struck it nor seen it struck. For each: trunk, rider, whether it had been told, when the news came
  into force and how far before the trunk, the chain, whether it struck the trunk, whether it fell,
  and whether it **went round**.
- **Went round** means: a hold on that trunk, known only by news, asked for a steer on at least one
  tick in the last 60 m, and the rider passed without striking it. One way to observe it without
  touching the race: wrap `brain.holds` as `watchMoves` in `mind-measures.mjs` wraps `brain.lane`.
  `src/rivals/minded.js` calls it just after the policy has set `rider.input.steer`. At that moment
  the pure function `heldSteer` can be asked about that one hold, with the follower settings that
  `minded.js` makes from `formed(persona).skill`. If that proves wrong, choose another definition
  and say so.
- **Falls inside shortcuts after a rider's first in the same shortcut** (fall events whose `line` is
  the index of a glade of type `shortcut` in `course.glades`), so that you can also report
  falls without them (decision 19).
- **Costs:** turns that published, trunks published, links from a trunk to a listener, deliveries,
  wasted deliveries, chain lengths, and the most of each in one turn.
- Overtakes made by each rider, for the half-deaf arms.

## Prove it before you race it

1. Before any edit, save `compare.mjs` results for Rising Wolf and Garden Wall, seeds 1 to 3, rules
   2 and 3, unpaced and 30. After your edits the same commands must give equal `v2` and `mind` rows.
   The `key` in the file changes with any script; compare the rows.
2. `news-sight` against the `mind` column: nearly every heat equal (about 99 in 100). Explain any
   other result before going on.
3. Unit tests: with `news: null` the stand-in is unchanged; each audience rule on a small field;
   delay and hops tick by tick; nobody hears before the delay, after the trunk, or twice; the same
   seed gives the same heat twice; a heat without a strike on the piste is the same under every arm.
4. One heat by hand: print a repeat at 1669 m under `news-sight`, and the same seed under
   `news-all`, with who struck, who told whom, when it came into force, and what the rider did.

## Measure

Seeds 1 to 100 only, `--riders 8`, normal difficulty, `--learning off` (both are defaults). One
command a cell, for example:

```sh
node scripts/relate/compare.mjs --courses rising-wolf --seeds 50 --seed-start 1 --rules 2 \
  --fps 30 --ablate news-sight,news-now,news-all --json \
  --save-baseline <scratch>/rw-2-30-1/baseline.json > <scratch>/rw-2-30-1/report.json
```

Make the folder first. Put every arm of a cell in one command: `--save-baseline` cannot be combined
with `--baseline`, and the JSON report alone does not hold each arm's heats. Run cells in the
background, one at a time, with `--workers` set to your number of cores. Do not change any file
under `src/` or `scripts/relate/` between cells you mean to pair.

**Time.** On a 4-core GitHub runner with three workers a minded heat took 1.5 to 3 s of wall time. Time
ten heats first and plan from that. All arms of the table in one cell of 100 seeds are 1,700 minded
heats, about 45 to 85 minutes; run them as two commands, seeds 1 to 50 and 51 to 100. The whole plan is
about 20,000 minded heats, perhaps 8 to 17 hours. Commit and push the tooling once it is proven and
before the long runs, so that a session that ends early loses only heats.

**Order.** If time runs short, stop from the bottom and say what is missing.

1. **Rising Wolf at 30, all arms of the table,** rules 2 and 3. This alone answers the main question.
2. **Rising Wolf at 30, the variants,** for the best rule that uses feelings, and for the best rule
   of all if that is another. Name the choice and your reason before you race the variants. Best means
   the most falls saved against `news-sight`, rule sets pooled.
3. **Rising Wolf unpaced, all arms of the table,** rules 2 and 3.
4. **Garden Wall, all arms of the table,** all four cells, those at 30 first.
5. **Logan Pass, Lake McDonald and Numa Woods.** News can act only after a strike on the piste. Race
   `news-sight` on all 100 seeds, four cells. Race the other rules only on the seeds in which
   `news-sight` had a strike on the piste (`--seed-list`, which replaces `--seeds` and
   `--seed-start`), plus ten others as a check that they are identical. A heat without a strike has
   the reference's result under every rule; say that this is how you filled those cells.
6. **Extra, no mark judged:** Mount Brown (`mount-brown`) and Iceberg Lake (`iceberg-lake`) at 30, both
   rule sets, `news-sight`, `news-all` and the best rule.

For every rule, against `news-sight`, paired by seed, with a 95% interval, each cell and both rule
sets pooled: falls a heat, falls without repeats inside shortcuts, tree falls, repeat tree falls
(also by trunk on Rising Wolf), overtakes per kilometre, and mean and winning finish time. Position
comes from the half-deaf arms. Pool by averaging the two rule sets for each seed first. Show seeds 1
to 50 and 51 to 100 apart. Then, over passages at trees never seen struck: how many riders were told
in time, how many went round, and the share that struck the tree, under the rule and under
`news-sight`. The two sets of passages differ, so give this as a description.

**Both hard marks apply to every rule,** against the control column: falls at most 1.05 of the
control's and overtakes per kilometre at least 0.95, in all 20 cells (five courses, two rule sets,
two pacings). Tuning seeds judge no mark. Report each ratio with its interval and name every cell
over a line. One is known: on Garden Wall, rules 2, unpaced, the built mind is at 1.063
[0.991, 1.136] on these seeds, without any news. Say for each rule whether it is better or worse
there than `news-sight`.

**The bar, written down before racing:** a rule is worth building if, on Rising Wolf at 30 with the
rule sets pooled, it saves at least **1.0 fall a heat more than sight**, the interval excludes zero,
both halves of the seeds have the same sign, and no cell misses a hard mark where `news-sight` does
not. This bar is the survey's proposal, not a decision. Report against it and leave it unchanged.
You are trying over a dozen rules on one set of seeds, so the best will look a little better than it
is. Say so.

**How to read each rule.** Falls a heat on Rising Wolf at 30, rule sets pooled, decide. Every line is a
difference paired by seed, with its interval:

| Compare | What it tells |
| --- | --- |
| rule minus `news-sight` | The interval includes zero, or the rule is worse: it **fails the one test**, unless finish time or position moves clearly; then say which. Clear of zero but under 1.0: a real but small effect, not worth a build by the bar. 1.0 or more: meets the bar if its other conditions hold |
| `news-mixed` minus `news-near80`, and the same with `-pass`; `news-open` minus `news-all` | What the feelings change. If the interval includes zero, feelings do not decide anything here, however many falls the rule saves |
| best feelings rule minus its shuffled twin | Whether it matters who the friends are |
| `-pass` minus one hop, `-chain` minus `-pass` | What passing on is worth. If nothing, there is no chain to show |
| `news-all` minus `news-now` | What the delay costs |

## What to work out from the results

1. **Which rules pass the one test, and by how much.** Give each rule's share of both ceilings:
   (rule minus sight) divided by (`news-all` minus sight), and by (`news-now` minus sight). Say what
   passing on adds, and which trunk each gain comes from. If no rule that uses feelings passes, say
   so in the first line. That is a result, not a failure.
2. **What the graph adds.** Be plain: a list of rows that the page carries from rider to rider, with
   the same audience and delay, gives the same race. Your model is such a list. So a gain here is
   evidence for telling, not for a graph. What the graph can add is the chain, returned with the
   news by the query that walked it, and answers across riders. Say for each rule what chain it
   would return and how often it is longer than one hop.
3. **What it costs.** Rows published and read, a heat and a turn, and the most in one turn, for each
   rule. The 30 cells charge no engine time, so extra calls look free here; never claim otherwise.
   Known limits: on a device four times slower one record took 35 ms at the median and 77 ms at the
   95th percentile; a turn has 12 ticks for its decision, 0.13 s at the game's 90 steps a second.
4. **A build proposal,** in pieces that touch different files, for builders who come after. Section 4
   of the survey is a first draft; correct it with what you measured. For each piece: files, what it
   builds, its Cypher written out (as text in your report, not in the code), its tests, and the
   measurement that shows it works. Try a draft statement in a scratch script through
   `scripts/relate/engine.mjs` if you can, and say which you ran. The proposal must respect:
   - **Deliver between turns,** in one worker message that reads the news and writes it to the
     listener's graph. The countdown's paired transaction (`hear` in `src/relate/gossip.js`) is the
     pattern. A read and a write before the decision would make turns late.
   - Loads during the heat use `MERGE`. `loadClaims` and `loadShows` in
     `src/relate/statements/paddock.js` use `CREATE` today and are not safe to repeat.
   - `mind.turnAhead` (`src/relate/statements/holds.js`) is asked for trunks only while the rider is
     on the piste (`wide` in `src/relate/minds.js`). A told trunk beyond a fork's exit must be asked
     for from inside the fork. The trunk at 1669 m depends on it.
   - The chain is stored as links in the listener's graph and walked by the read that decides, so
     that the reason comes from the query. Stored as a property, it does not.
   - Each cross-rider read feeds a decision or something on screen **in a live heat**. The results
     card does not count. Say which of `disputed`, `tipChain`, `whoKnows`, `crewKnowledge`,
     `feudTriangles` and `playerBlind` your best rule would really use, and which have no honest use.
   - Works 1b (the shortcut trial) and 3 (feelings) also change `minds.js`, `think.js`, `record.js`
     and `race-host.js` in `src/relate/`. Say which pieces must wait for them. Work 3 may remove
     `FEELS.trust`: do not build on it.
5. **Two or three questions for the maintainer,** only where the choice is truly theirs, each with
   options, your recommendation and the measurements that bear on it. Likely ones: what to do if
   only rules without feelings reach the bar; and whether a small gain on one course is worth a
   graph that lives through the race.

## Where this brief departs from the survey

- The survey suggests racing the chosen rule with marks on. **Do not** (decision 15).
- Its counts of friends (1.5 of 7, a reach of 3.0, 12% resented) are averages over every possible
  field of eight from the twelve cast riders. Fact 8 has the fields your heats draw.
- It discusses lies about trees. **Race none.** Every cast rider sees 70 to 100 m and starts to
  steer at 60 m, so a rider that looks finds no tree there before it would turn. A lie could fool
  only a rider that cannot look, such as one just out of a fork. Leave `disputed` and the search for
  a liar out of your proposal, or say plainly that nothing measured supports them.
- It says to switch to the rule "everyone except those I resent" if its own rule misses the bar.
  That switch is not automatic. Report it as a question.
- Its delays (0, 0.5 and 1.0 s a hop) are replaced by the ones above.

## Must not change

- The policies `baseline`, `v2` and `v3`, everything under `src/`, golden heats and the golden
  trace, `package.json`, and every default of every script. Show `git diff --stat BASE` in your
  report.
- What existing arms and flags race, and the saved rows of arms without news.

## Report

As `common.md` says. Your report has about 12,000 characters, so put the full tables (every arm,
every cell, intervals, both halves of the seeds) in one file, `scripts/relate/news-results.md`. Add
it as the **last commit, alone**, so that it can be left out of a merge. This is the one exception
to "commit no scratch files"; keep the raw heats out. The message itself carries:

- **Outcome:** the best rule that uses feelings, its falls against sight on Rising Wolf at 30, its
  share of `news-all`, and whether it meets the bar.
- One table of all rules on Rising Wolf at 30, rule sets pooled: falls, repeat tree falls, overtakes
  per kilometre and finish against `news-sight`, share of `news-all`, unseen struck trees gone
  round, rows published and read a turn, worst ratio to the control over all cells raced.
- One line for each other course, then the variants: shuffled, delays, again, half-deaf (position).
- What the graph adds, the build proposal and the questions, as above.
- Every changed line in the shared scripts, how long the new test file takes, and what you did not
  race.
