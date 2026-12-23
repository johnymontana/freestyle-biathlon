# Job brief: piece G, the comparison tool races the built mind

For the **verifier** of this piece (read `common.md`, `verify.md`, then this), and later its **fixer** (`common.md`,
`fix.md`, then this). Where this brief and the role file differ, this brief wins.

- **Branch:** `claude/relate-p1-g`. Your prompt names the commit to work on (HEAD).
- **BASE:** `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a`. Read `git diff BASE...HEAD`.
- **Builder's report:** in your prompt, or beside this file as `p1-g-report.md`. The verifier opens it only when
  `verify.md` says so. If it is nowhere, say so and go on.
- **Plan file:** `exp-built-1` is on purpose **not on the branch**. It is in your prompt or beside this file as
  `p1-g-plan.json`; if not, rebuild it from R27 and say so.

What is said of `42ec11d` was read while the builder was still working: a claim, to check at HEAD. "(inferred)" was
reasoned, not run.

## 1. The one test

> With the feature switched off, does a rider do something different, and would a player or a comparison
> table notice? If not, it is not done, however many tests pass.

Here: does each arm switch what its name says, does the table show it, and are its heats those of the mind that ships?
Counts of intents, holds or rows are never evidence.

## 2. Words

- **Mind:** a rival's private Relate graph and its code. **Intent:** what a turn of the mind asks the rider to do,
  from 12 ticks after the turn began.
- **Hold:** an entry on an intent that stands until a place on the course is passed: `avoid` for a tree, `band` for a
  shortcut's entrance. It is a *decision* ("decided to go round", never "went round").
- **The control:** the frozen rule policy the mind is compared with (`v2` under rules 2, `v3` under rules 3). The tool
  calls its column `v2` under both.
- **Arm:** the mind with one thing changed. **Mind column:** the mind the arms are compared with.
- **Built mind:** the mind the game opens. It learns of struck trees from its graph. **Quiet mind:** the same mind
  with that learning off (`knows: 'none'`).
- **The stand-in:** `scripts/relate/stand-in.mjs`, plain JavaScript that models the graph's rows of known trees with
  `trunkMemory(heat, ...)`. **The candidate** (`--candidate on`) is the mind fed by it.
- **`knows`**, how a rider learns of a struck tree. Each level includes the ones before: `none`; `own` (its own
  strikes); `saw` (and those it saw happen); `down` (and riders it passes lying at a tree); `marks` (and marks left on
  struck trees in view). The stand-in also has `heard` (everybody's strikes).
- **`teach`:** `falls` (a strike teaches only if the rider fell) or `strikes` (every strike teaches).
- **Present mind:** the mind before tree learning: `knows: 'none'`, and `routes`, `payoffs`, `trials`, `hazards`,
  `veto` all `true`: the "six old options".
- **Tuning seeds:** 1 to 100. **Your block:** the fresh verification seeds your prompt names.

## 3. Background

The first experiments (`exp-holds-1`, `exp-holds-2`, `exp-entry-1`) raced the stand-in. Piece F, part of BASE, then
put the learning in the graph and made it the default: `knows: 'saw'`, `teach: 'strikes'`, the five other old options
`false`, in `openMinds` (`src/relate/minds.js`) and again in `runMindHeat` (`scripts/relate/minds-runner.mjs`). G owes
a tool that races that mind by default, and a proof that the graph's heat is the stand-in's heat, event for event.

**Decided, so not findings:** `saw` with `strikes` ships; `down` and `marks` are options, off; no entrance or trial
comes from the graph; payoffs are recorded and not acted on; where nobody strikes a tree there is nothing to learn.

**Known results** (tuning seeds 1 to 100):

- Tree falls a heat in the control: Rising Wolf about 10, Garden Wall 1.5, Numa Woods 0.03, Logan Pass and Lake
  McDonald none.
- `exp-built-0` (GitHub run 51357337354, code of `53fa118`) raced the built mind, `exp-holds-2` (run 51300559795, arm
  `teach-strikes`) the stand-in. On Rising Wolf and Garden Wall, rules 2 and 3, unpaced and 30, 794 of 800 heats have
  the same falls, overtakes and mean finish (claim, no second reader). The other six differ because only the graph
  rounded (inferred).

**G at `42ec11d`:**

- New flag `--mind built|present`, `built` without `--candidate`. `comparisonArms` in
  `scripts/relate/comparison-plan.mjs` makes the arms.
- `trunkMemory` now rounds, takes the nearest trunk, sorts, and gives no rows on a shortcut. Its new option `asRaced:
  true` keeps what the experiments raced, and `--candidate on` uses that.
- New option `onDone(field, heat)` of `runMindHeat`, called before the graphs close.
- `trunksIn`, `learnedFrom`, `decisions` in `mind-measures.mjs` fill the new measures.

## 4. Decisions and judging rules that bear on G

From issue #430 and the judging rules registered for pull request #432 on 2026-12-23. G's arms must serve these.

- **Decision 5:** 400 held-out seeds for the control and the full mind; on-against-off arms on 100 seeds.
- **Decision 11:** the map is judged on courses with trees on the piste; Garden Wall and Numa Woods join the set. The
  others are reported as "nothing to learn, no effect".
- **Decision 13:** #432 merges with learned trees only, the trial of shortcuts off.
- **Decision 14:** up to two cells that miss are raced on 400 more seeds and judged on all 800; more are a miss.
- **Decision 15:** learning by sight ships now. Reading a mark at a struck tree is an option until work 7.
- **The judged mind:** learned trees on; payoffs, trial and marks off. Five courses, rules 2 and 3, unpaced and 30: 20
  cells. Falls at most 105% and overtakes a kilometre at least 95% of the control's means. The 60-frame heats of the
  first 100 seeds must equal the unpaced ones heat for heat.
- **The on/off mark, word for word:** "The same mind with tree learning switched off, on the first 100 seeds, whole
  field, same heats otherwise. It passes when learning lowers falls a heat on Rising Wolf, with the 95% interval of
  the paired difference (on minus off, rules 2 and 3 together, 200 heats) wholly below zero, unpaced and again at 30
  frames. Falls are all falls in the heat, as `compare.mjs` counts them." And: "Counts of holds or of rows learned are
  not evidence and are not used." (The interval is a bootstrap over heats.)

So **G's arm `trunks` is the registered off side: it must change `knows` alone.** An effect of tree learning is read
as mind minus `trunks`, never against the control. No worker races or registers a held-out seed. Typing one into a
plan that the gate must refuse is allowed.

## 5. What to attack first

A review of BASE found these faults. **Each is a claim about the base to test, not a result.** Check it at BASE, then
at HEAD. Say: cured, not cured, or in part.

- **T6, the off side cannot be raced (blocker).** The command below exits 1 at BASE ("`--ablate trunks requires
  --candidate on`"). At HEAD it must race, as the built mind with `knows: 'none'` and nothing else changed.

```sh
node scripts/relate/compare.mjs --courses rising-wolf --seed-start 1 --seeds 1 --rules 2 --ablate trunks
```

- **T7, no whole-heat proof (blocker).** No test at BASE races the built mind against the stand-in. The reviewer raced
  16 pairs on Rising Wolf and Garden Wall: finishes and scores equal in 16, events strictly equal in only 6. Five
  of the other ten were looked at: `d, x, ax, speed, closing` differ, by at most 0.00065. Cause (inferred): only
  `src/rivals/perceive.js` rounds. At HEAD an exact test must exist, and your own pairs must be exactly equal.
- **T8, arms that change nothing (blocker).** At BASE `--ablate map,payoffs,what-if,knowledge` is accepted; all four
  race the mind column's heats. At HEAD each must be refused with a reason, or change something.
- **T9, wrong labels under `--candidate on` (blocker).** At BASE the header prints "payoffs on" but no arm sets
  payoffs, so they are off. `present` lacks payoffs and trials, and even learns trees from the graph. `payoffs` and
  `what-if` equal the candidate and are not refused. At BASE `tests/comparison-plan.test.js` asserts the wrong
  `present`. The cure: every switch named in each arm. See it without racing, in each checkout:

```sh
node -e "import('./scripts/relate/comparison-plan.mjs').then((m) => console.log(m.comparisonArms(
  { candidate: 'on', learning: 'off', map: 'on', ablate: 'payoffs,what-if,present' })))"
```

- **T10, the report hides what was raced (should fix).** At BASE neither the printed header nor the JSON `settings`
  name `knows`, `teach`, `routes`, `payoffs`, `trials`. At `42ec11d` the header had them all, the JSON only `mind`,
  `knows`, `teach`. The builder's task did not ask for this: report what is missing, do not grade it.

**Leads of this brief's writer**, at `42ec11d`:

- L1. Under `--candidate on`, `what-if` and `map` were still accepted though their options equal the candidate's.
  `knowledge` changed only prices nobody reads there (inferred). That part of T9 was not cured.
- L2. On the built mind `--ablate trunks,knows-own` was accepted. No rider acts on its own strike (it lies behind), so
  both may race the same heats. Race one Rising Wolf seed; if equal, the tool should say so.
- L3. `trunksIn` **throws** when 80 m of course hold 6 or more trunks, 11 or more strikes or 300 or more edges. One
  throw kills a job of 50 seeds: a blocker if the plan can meet it. How near does Rising Wolf with `knows-marks` come?
- L4. The equality test uses the **new** stand-in, not the `asRaced` one the experiments raced. So it does not alone
  carry their figures over to the built mind. Does the report say so (R19)?
- L5. `tests/comparison-plan.test.js` expects more of `present`, and no longer that some arms require `--candidate on`.
  `tests/split-field.test.js` now names `--mind present`. Corrected or loosened (R35)?

Then break the graph's path, and try to smuggle a seed or a command through a plan file (section 8).

## 6. Requirements

### The mind column and its arms

- **R1.** Without `--candidate`, the mind column is the mind with the defaults of `openMinds`: `saw`, `strikes`, the
  five other old options off.
- **R2.** `--knows none|own|saw|down|marks` and `--teach falls|strikes` set the mind column and every arm that does
  not set its own.
- **R3.** Arms: `trunks` (`knows: 'none'`); `knows-own`, `-saw`, `-down`, `-marks`; `teach-falls`, `teach-strikes`;
  `present` (all six old options). `repeat` and `placebo` keep their meaning.
- **R4.** **Each arm differs from the mind column in one thing.** `present` is the one named exception.
- **R5.** An arm that equals the mind column as flagged is refused with the tool's message ("would race the same heats
  twice"). Example: `--ablate knows-saw`, or `--knows marks --ablate knows-marks`.
- **R6.** The old switches `map`, `knowledge`, `payoffs`, `what-if` are decided one by one. Where one makes no
  difference it is refused, with a message that says what is off by default now; beside options that give it meaning
  (the present mind) it keeps working. The report lists the decisions.
- **R7.** The printed header and the saved JSON name every resolved switch. (Not in the builder's task: see T10.)

### The candidate stays what it was

- **R8.** `--candidate on` keeps the stand-in as its source, with every flag and arm it had (`heard`, `late`, the
  entrance settings and the rest).
- **R9.** **Every heat `--candidate on` raced at BASE it races at HEAD, event for event** (section 7). Exceptions:
  arms whose label was wrong at BASE (T9), and new report fields.

### Saved baselines

- **R10.** `--save-baseline` and `--baseline` refuse to mix the built mind with the stand-in, or two levels of `knows`
  or `teach`. Check `baselineKey`. A test shows it.

### Measures

- **R11.** Filled for the built mind: `treeFalls`, `repeatTreeFalls`, `falls`, `fallsByCause`, `overtakesPerKm`,
  `meanFinish`, `shortcuts`, `finishes`.
- **R12.** `knownTreeFalls` and `trunksKnown` (rows learned, by how) come from the rider's graph, read once after the
  heat through a named statement (the graph view's `graph.mind`; if another, the report says why), never from a second
  JavaScript copy.
- **R13.** On the equality heats these two agree, rider by rider, between graph and stand-in.
- **R14.** New for the built mind: `decided`, one entry for each hold a rider took for a tree: `{ rider, d, how, t }`,
  `t` being the heat clock when the hold was first on an intent, from the intent log.
- **R15.** All three are diagnostics; the usage notes say so, and nothing calls them an effect.

### The equality test, `tests/minds-equal.test.js`

- **R16.** It races the default built mind against the same mind with `trunks: trunkMemory(heat, { knows: 'saw',
  teach: 'strikes' })` on Rising Wolf and Garden Wall, rules 2 and 3, unpaced and 30, two tuning seeds each: 16 pairs.
  At `42ec11d`: Rising Wolf seeds 3 and 6, Garden Wall 4 and 23 (claim).
- **R17.** Compared: every heat event in order (kind, rider, time, place, cause) and every finish. Intents too, except
  those `cause` fields of a hold that the stand-in cannot know; the test lists which and why. At `42ec11d` only `heat`
  and `trunk` were left out. Places are rounded to the millimetre on both sides *before* the race, with no
  tolerance after it. On both sides a rider can use what a turn perceived from its next turn, never the same turn.
- **R18.** Level `marks` with each `teach`, on four pairs.
- **R19.** Where a pair differed, the builder found the first differing event and its cause, and decided which side is
  right by what a rider could perceive and the graph can hold; the graph's path ships. Stand-in wrong: it was changed,
  and the report says which experiments' figures that touches (`exp-holds-2` and the census of courses, raced at
  `145d453`) and by how much. Graph wrong: fixed under `src/` in its own commit, with a test that fails without it,
  listed under "Changes outside my files" with the heats that showed it, never papered over in the stand-in.
- **R20.** Known candidates for a difference, each to be excluded or handled: rounding on one side only; more than 32
  events in one look (one side keeps the newest 32); two strikes merged into one trunk by different rules (less than 3
  m along and 2 m across; first in reach or nearest); a rider on a shortcut (the graph reads only its own snow); one
  strike learned twice.
- **R21.** If a pair still differs for a reason that can be named and not removed, the test asserts what does hold,
  the report names pair, event and reason, and nothing calls the two "equal".
- **R22.** The same file also shows: a **silent mind** (every engine call returns nothing) races exactly as its
  control on the same heats; the **tape** of a built-mind heat replays with Relate absent to the same events, once
  through a file on disk; and the arm **`present`** races the mind of commit `c323f62`, from before piece F.
- **R23.** The equality heats contain holds for trees on both courses. A pair without any proves nothing.
- **R24.** The file has a place in the CI shard table (`scripts/test-shards.mjs`) that fits its run time (none yet at
  `42ec11d`); an unlisted file counts as 1 or 2 s. The report says how long the file takes alone.
- **R25.** Where nobody strikes a tree, the built mind races exactly as the quiet one: Logan Pass and Lake McDonald
  always, Numa Woods except in the rare heat with a strike. (In the one-seed job of section 8, `mind` and `trunks` must
  have the same `finishes` there.)
- **R26.** No test uses a seed outside the tuning seeds or the fixed seeds its file had before.

### Plans for GitHub runners

- **R27.** `exp-built-1`: built mind against the control; five courses (`rising-wolf`, `garden-wall`, `numa-woods`,
  `logan-pass`, `lake-mcdonald`), rules 2 and 3, unpaced and 30; seeds 1 to 100 in two blocks of 50 (starts 1 and 51);
  arms `trunks, knows-marks, teach-falls, present`; flag `learning: off`. Not committed. One job races all five
  courses: 2 rule sets x 2 pacings x 2 blocks = 8 jobs.
- **R28.** The report shows the plan's check, its commands, and the minutes a job should take, from one heat's cost.
  The workflow stops a job after 120 minutes; if a job passes 90, the plan is split in two files.
- **R29.** `scripts/relate/experiment-plan.mjs` may change only to let the new flags and arms through. It must not
  widen seeds or branches: ids start with `exp-`; at most 24 jobs of at most 100 seeds; tuning seeds only (20001 to
  20999 only on `claude/relate-exp-verify-*` branches); no seed hidden in a flag.
- **R30.** The held-out form (`scripts/relate/measure-plan.mjs`, plan `measure-plan.json`), built mind and control
  only: the report says only whether the tool accepts the columns. No held-out seed is named.

### Proofs the report owes (at most 80 heats)

- **R31.** (A) `--candidate on` unchanged: Rising Wolf and Numa Woods, rules 2 and 3, at 30, seeds 1 and 2, arms
  `trunks,entry-clear,knows-marks`, HEAD against BASE, every field of every column equal. That holds only with
  `--payoffs off` at HEAD (section 7); the report must say which flags each side had.
- **R32.** (B) The equality result, pair by pair. (C) The cost of one job: CPU seconds for one Rising Wolf seed with
  the built mind and the plan's arms. (D) The measures of two built heats, checked by hand against events and graphs.
- **R33.** Before the report, everything in section 9 passes.

### Rules

- **R34.** Untouched: `src/rivals/holds.js`, `src/heat.js`, `src/race.js`, `src/speed.js`, `src/main.js`, the frozen
  policies, `docs/adr/`, the golden files (`tests/fixtures/golden-*`), the baked lines and packs. Nothing under `src/`
  changes except as R19 allows.
- **R35.** No assertion is weakened. A test of an old behaviour keeps its assertions and names the old option. The
  report shows the old and the new assertion of each changed test side by side.
- **R36.** Nothing new reads the course's list of trees for a rider. At `saw`, `down` and `marks` no rider learns of a
  tree beyond its view: 80 m ahead, 20 m behind.
- **R37.** Words in code, notes and report: a hold is a decision, not a turn of the skis; a course is ridden once;
  learned trees are judged against `trunks`; counts are diagnostics.
- **R38.** `scripts/relate/gossip.mjs` passes the old options, now off by default. Piece F handed this file to G, so
  its change is expected. Check that it races the mind it says it races.
- **R39.** #432 uses 578.7 of its 581.6 KiB for all JavaScript. If G changed `src/`, run `pnpm build`, `pnpm size`.

## 7. Testing `--candidate on`, HEAD against BASE

`common.md` forbids `--candidate on` comparisons from `53fa118`: the labels are wrong. **Checking that HEAD gives the
same heats is allowed; reading its numbers for meaning is not.**

**The trap** (T9). At BASE payoffs were off whatever the header said. At HEAD the default, `on`, turns them on.

- Compare with **`--payoffs off` on both sides**. The `mind` column and the arms `trunks`, `entry*`, `knows-*`,
  `teach-*`, `late-*` and `hazards` must be equal.
- One run of BASE with the default flags must equal HEAD with `--payoffs off`: then only the label changed.
- Leave out `present` and `payoffs`: wrong at BASE, they differ on purpose.
- `trials` is off on both sides, but was on when the experiments raced (`145d453`, `veto` off). HEAD against BASE
  cannot show whether that matters: what does the report say of it?

In each checkout, on seeds of your block, two courses at least and both rule sets:

```sh
node scripts/relate/compare.mjs --candidate on --payoffs off --learning off --courses rising-wolf \
  --seed-start <s> --seeds 1 --rules 2 --fps 30 --ablate trunks,entry-clear,knows-marks \
  --save-baseline <scratch>/<side>.json --json > <scratch>/<side>-report.json
```

The second course is `numa-woods`. Once, on one course and rule set, race also `--knows marks --teach strikes --ablate
knows-heard,late-off,entry-chase,hazards`. In the saved file `baseline` holds one list a course, one row a seed, one
key a column. Compare field by field, apart from fields new at HEAD (`decided`). Rows hold totals, so also compare
full event lists of four heats at least, with the script of section 8, one with a fork (Numa Woods, `entry-clear`).

## 8. Your own races

This script races one heat of any arm in any checkout. It was only run with `-` (prints the options): **it has not
raced a heat yet**.

```js
// node arm.mjs <absolute checkout> <out.json or -> <course> <seed> <rules> <fps> <arm> '<flags>' ['<stand-in>']
import { writeFileSync } from 'node:fs'
const [dir, out, id, seed, rules, fps, arm, flags = '{}', standIn] = process.argv.slice(2)
const root = 'file://' + dir + '/'
const { courseWorld, mindEngine, runMindHeat } = await import(root + 'scripts/relate/minds-runner.mjs')
const { grid, heatSetup } = await import(root + 'scripts/relate/heat-runner.mjs')
const { comparisonArms } = await import(root + 'scripts/relate/comparison-plan.mjs')
const { trunkMemory } = await import(root + 'scripts/relate/stand-in.mjs')
const { rows } = await import(root + 'scripts/relate/engine.mjs')
const { makeCourse } = await import(root + 'src/geo.js')
const plan = { learning: 'off', map: 'on', ...JSON.parse(flags), ...(arm !== 'mind' && { ablate: arm }) }
const options = comparisonArms(plan)[arm]
if (standIn) options.trunks = (heat) => trunkMemory(heat, JSON.parse(standIn))
console.log(id, seed, rules, fps, arm, options) // read it
if (out === '-') process.exit()
const course = makeCourse(grid, id)
const engine = await mindEngine({ worker: true })
const world = await courseWorld(engine, course)
const base = { seed: Number(seed), rules }
const setup = heatSetup(course, { ...base, riders: 8, difficulty: 'normal', policy: 'mind' })
const entries = setup.make()
const text = `MATCH (:Self)-[k:LEARNED]->(s:Strike)-[:AT]->(p:Trunk)
  RETURN p.d AS d, p.x AS x, s.seq AS seq, k.how AS how, k.t AS at ORDER BY p.d, s.seq`
let graphs = null // stays null at BASE
const { heat, field } = await runMindHeat(course, entries, {
  ...base, start: setup.start, fps, engine, world, lines: setup.lines, brains: entries.brains,
  ...setup.options, ...options,
  onDone(f) { graphs = Object.fromEntries(f.minds().map((m) => [m.id, rows(m.mind.handle, { name: 'own', text })])) },
})
const finish = heat.standings().map((r) => [r.id, r.finishedAt, r.race.score])
const { events, intents } = heat
writeFileSync(out, JSON.stringify({ events, finish, intents, graphs, records: field.stats.records }))
await world.free()
```

- Built mind: `mind '{"mind":"built"}'`. Quiet or present mind: `trunks` or `present` in place of `mind`.
- The same mind on the stand-in's rows: `mind '{"mind":"built"}' '{"knows":"saw","teach":"strikes"}'`.
- Another level: `mind '{"mind":"built","knows":"marks","teach":"falls"}'`, and the same two for the stand-in.
- Candidate: `mind '{"candidate":"on","payoffs":"off"}'`.

Traps:

- Pass `fps` as the **string** `'30'`. The number 30 races at 60.
- `runMindHeat` defaults to rules `'2'` and **silently ignores an option it does not know**. To see that the feature
  was on, count holds in `heat.intents`.
- At BASE the stand-in does not round and will not equal the graph. The flag `mind` is unknown there: the arm `mind`
  is then the built mind by the runner's defaults, and `trunks` is refused.
- Never use a pursuit start: `heatSetup` then races a held-out seed.

**Equality pairs.** Your own seeds and your own reader of the JSON files, not the test's helpers. Both courses, rule
sets and pacings: 8 pairs or more, 2 of them at `marks`. Print for each whether events, finishes and intents are
equal, and the number of holds. An unequal pair is a blocker unless the report names that reason.

**Mutations** (in `<scratch>/mut`, one at a time). Each of these three must make the equality test fail:

1. A strike is never recorded in the graph (for example `news()` in `src/relate/minds.js` returns `[]`).
2. A trunk is stored a metre off (for example `d + 1` in `strike()` in `src/relate/record.js`).
3. A hold is taken a turn early: what a turn perceived is used by that same turn. (If you cannot do this in the graph's
   path, give the test's `trunkMemory` the option `late: false`, which makes that side early, and say so.)

Add mutations in G's own code, each needing some failing test: `present` without `trials`; `trunks` that also changes
`payoffs`; the equal-arm refusal removed; `mind`, `knows` or `teach` dropped from `baselineKey`; `decided` counting a
hold at every turn; `knownTreeFalls` ignoring *when* the row was learned; `asRaced` dropped from `--candidate on`.

**Recount by hand, on two heats** (one Rising Wolf, one Garden Wall), against the row `compare.mjs --save-baseline`
writes for the same seed, rules and pacing:

- `decided`: from `intents`, each rider's different `avoid` holds (by `d` and `x`), once each, at the first intent
  that carries it, with its `cause.how` and `t`.
- `trunksKnown`: from `graphs`, each rider's *trunks* (not strikes), once each, by the surest way it knows them
  (`crashed`, then `saw`, then `mark`).
- `knownTreeFalls`: each `fall` event with cause `tree` at a trunk the rider learned of *before* it struck, even too
  late to use. `knownInTimeTreeFalls` counts those known in time: what moment does the code take for that? The graph
  does not log its reads.

**The plan** (R27 to R29). Start no run, push nothing. In a scratch clone at HEAD, detached, replace
`scripts/relate/experiment-plan.json` with the plan and commit only that. Then run `node
scripts/relate/experiment-plan.mjs --branch claude/relate-exp-built-1`. It reads the last commit, which must not be a
merge. Expect 8 jobs named like `exp-built-1-r2-unpaced-1`. The gate does not know arms by name, `compare.mjs` does.
So also run one job's command with `--seeds 1` and time it: 50 seeds on three workers must stay under 90 minutes (an
estimate, as your machine is not GitHub's). Then try bad plans: a block above seed 100; a seed inside `knows`, `teach`
or `mind`; an arm holding a space, a semicolon or `$(...)`; a second `--seed-start` through a flag; more than 24 jobs.

**How much to race, on which seeds.** G claims no size of an effect. So your block serves only the equality pairs and
section 7, and you need not race all of it, whatever `verify.md` says. Tuning seeds serve all else: T6, L2, L3, the
recounts, the one-seed job, one cell of proof A repeated. In all about 150 heats of some 7 s each.
`tests/minds-equal.test.js` races 58 heats, about 5 minutes on four cores (claim); a name pattern does not shorten it.
For mutations you may cut its list `SEEDS` to seeds 3 and 23 in the copy. Run it unbroken first.

## 9. Tests to run

`pnpm format:check`, then `node --test` on: `tests/comparison-plan.test.js tests/experiment-plan.test.js
tests/mind-measures.test.js tests/holds.test.js tests/minds-equal.test.js tests/split-field.test.js
tests/mind-trees.test.js tests/mind-holds.test.js tests/mind-loop.test.js tests/mind-record.test.js
tests/perceive.test.js tests/golden-heats.test.js`, and any other test file the diff changes. The verifier adds
`tests/measure-plan.test.js`, which uses the arms. Time `tests/minds-equal.test.js` alone once (R24).

## 10. Faults that belong to piece F

G was made from piece F *as first built*. F's later fixes cure these; 1 and 3 need a record that **fails** to be
written:

1. After a failed record, a source of trunks from outside can teach a rider earlier than its graph would.
2. No test fails if the runner teaches by `falls` and the game by `strikes`.
3. A strike that can never be written blocks later records, and `state.furthest` has no test of its own.

Comparisons have no time limit, so no record should fail: check that `records.failed` is 0 in your heats. A fault is
F's if it reproduces at BASE and lies in lines of `src/relate/` or `tests/mind-trees.test.js` that G does not
touch. Report it as "piece F, not graded", and whether it can change a heat.

## 11. Known open, not this piece

Not graded, and the fixer leaves them alone. The verifier says in one line each whether it holds at HEAD.

- **T1.** `marks.mjs` refuses real results: the saved settings hold `candidate: "off"`, which `DEFAULTS` in
  `measure-plan.mjs` lacks. G's new settings widen the gap: list their names.
- **Rest of T6.** `measure-plan.mjs` cannot name courses or pacings for one block, and `effects.mjs` has no pooled
  falls interval over rules 2 and 3 together (200 heats), which the on/off mark needs.
- **Rest of T8.** `CONTRIBUTING.md` still describes the arms `map`, `knowledge`, `payoffs`, `what-if`, and
  `dispatchPlan` in `measure-plan.mjs` still asks for them. Once G refuses them, every job of a comparison started by
  hand on GitHub fails. Confirm it. (Its own check calls `comparisonArms` without `mind` and refuses none.)
- **T11.** The commit that carries an experiment plan may also change code. **T12.** A plan with `flags: { "start":
  "pursuit" }` passes the gate (never race one). **T13.** A run with `learning: on` may carry a verdict.

## 12. For the fixer

**You may edit:** `scripts/relate/comparison-plan.mjs`, `compare.mjs`, `mind-measures.mjs`, `stand-in.mjs`,
`minds-runner.mjs`, `gossip.mjs` and `experiment-plan.mjs` (R29's limit) in that folder; the first six test files of
section 9; `scripts/test-shards.mjs`. Under `src/` only a defect of the graph's path that an unequal pair showed, as
R19 says.

**Not:** what R34 names, `CONTRIBUTING.md`, `measure-plan.mjs`, `marks.mjs`, `effects.mjs`, the faults of sections 10
and 11.

After a fix in `stand-in.mjs`, `comparison-plan.mjs`, `minds-runner.mjs` or `src/`, run again the equality test,
section 7 on four heats at least (tuning seeds, unless you were given a block), and the plan's check. If a fix moves a
heat of the built mind, say so first in your report. Do not rename arms or JSON fields, or change the plan.
