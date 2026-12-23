# Job brief: the MIND FIXER, three findings about learned trees

You are a **fixer**. Read `common.md`, `fix.md`, this file, then your short starting message. Where
they differ, `common.md` always holds, then the starting message, then this file, then `fix.md`.

Settle three findings of an independent review: **M4** (a rider learns of strikes it could not see),
**M5** (nothing ties the mind the game races to the mind the tools measure) and **M6** (a rider may
be steered across the tree it avoids). The orchestrator's rulings below bind you.

The test of `common.md` holds: with the feature off, does a rider do something different that a player
or a comparison table would notice? The two counts asked for below check correctness only.

Facts were read at `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a` (**BASE**, the head of pull request
#432, `claude/relate-decisions`) or at the branch named. "(claim)": not checked.

## 1. Words

- **Mind**: a rival's private Relate graph and its code, behind `?relate=1`. **Built mind**: the one
  the game opens. **Silent mind**: one that never decides; it must race exactly as its control.
- **Control**: the frozen policy a mind is compared with: `v2` under rules 2, `v3` under rules 3.
- **Turn**: one look and one decision of a mind, at most five a second, two on Battery saver. An
  **intent**, the decision, takes effect 12 ticks later.
- **Tick**: one step of the heat, 1/60 s in Node; the game makes two or three a drawn frame.
- **Unpaced**: every read is answered at once. **30**: paced as at 30 drawn frames a second.
- **Strike**: a rider hits a tree (event `tree`). Often a fall follows (event `fall`, cause `tree`).
- **Lesson**: a strike written to a rider's graph, with `how`: `crashed` (its own) or `saw`.
- **Hold**: a decision that lasts until a place is passed: here, go round a tree.
- **Tape**: a heat's list of intents (`heat.intents`). `tapedMinds` races from it without Relate.
- **Stand-in**: `trunkMemory` in `scripts/relate/stand-in.mjs`, JavaScript that keeps the graph's
  rows. `tests/minds-equal.test.js` requires both to race the same heat.
- **Cell**: one course, one rule set, one pacing. **Tuning seeds**: 1 to 100. **Your block**: the
  verification seeds in your starting message, for showing a result and never for choosing.

## 2. Start

Your one branch is `claude/relate-p1-mind`, new, from BASE. Merge into it, each with its own merge
commit, the two commits your starting message names, in this order:

```sh
git checkout -b claude/relate-p1-mind 53fa118c0928a57b3c9550d31c4c5a46e5f4d95a
git merge --no-ff --no-edit <commit of claude/relate-p1-g>     # 42ec11d when this was written
git merge --no-ff --no-edit <commit of claude/relate-p1-f>     # aeed851 when this was written
```

- Piece **G** makes `compare.mjs` race the built mind, with an off side (`--ablate trunks`), and
  adds `tests/minds-equal.test.js`. Piece **F** hardens how strikes are written.
- A trial merge of these commits had no conflict. If yours has one: in `minds-runner.mjs` keep G's
  `onDone` and F's options without defaults; in `minds.js` and `mind-trees.test.js` start from F,
  elsewhere from G. Keep every test case of both.
- Run the focused tests of section 7, then push. This commit is **START** in `fix.md`: your "before".

**Order:** M5, M4, any later finding graded blocker or should fix, then M6. Push each when its checks
pass and name the commit in a short `send_message` to session_id `"@parent"` (if that fails, go on).
Later findings come in the starting message or a later one: fix each or show it wrong with a run, one
commit each.

## 3. Files

**You may change:** `src/rivals/` `perceive.js`, `minded.js`, `holds.js`, `intent.js`; `src/relate/`
`minds.js`, `think.js`, `record.js`, `statements/holds.js`; `scripts/relate/` `minds-runner.mjs`,
`stand-in.mjs`, and `comparison-plan.mjs` for M5 only; and their tests.

**You may not change:** `src/main.js` (decision 7 of issue #430), `src/heat.js`,
`src/rivals/policy.js`, `AGENTS.md`, `CONTRIBUTING.md`, anything under `docs/`, golden files, baked
lines or packs, budgets, limits, and every other comparing or judging tool. Report each sentence of a
guide or of record 0060 (`docs/adr/ADR/0060.md` on `claude/relate-p1-adr`) that your work made
untrue: a **docs fixer** corrects them. M4 as ruled makes none of 0060 untrue; M5 touches
"`scripts/relate/minds-runner.mjs` has the same defaults"; for M6 see section 6.

A new test file slower than 5 s needs an entry in `scripts/test-shards.mjs`. The **join fixer**, who
merges your branch later, adds it: you report the file's time, run alone. The open drafts #408 and
#409 belong to this lane and do not stop you.

## 4. M5: one definition of the mind the game races

**Evidence.** At BASE the defaults stand in `openMinds` (`minds.js`), again in `runMindHeat`
(`minds-runner.mjs`), and since G a third time in `comparison-plan.mjs` (`LEFT_OFF`, `BUILT_FLAGS`, and
`sources` inside `comparisonArms`). They agree today. With `knows` changed to `'down'` in
`openMinds` every focused test passed, although the race changed on seeds 21102 and 21104. With
`knows: 'none'` added to the call in `src/main.js` (near line 1410) 114 tests passed.

**Fixed means:**

1. The defaults of the steering options are written once, frozen and exported, in
   `src/relate/minds.js`: `map: true, knows: 'saw', teach: 'strikes', routes: false, payoffs: false,
   trials: false, hazards: false, veto: false, trunks: null, entry: null, history: true`. Decide
   about `luck: 0` (tooling only) and say so. The other options do not steer and stay out.
2. `openMinds`, `runMindHeat` and G's built mind take them from there. F at `aeed851` already
   removed the second copy: its `runMindHeat` hands on the options without defaults, all but
   `trunks = null` and `entry = null` (functions there, called to make the source). Check this at
   your merged head, leave what is right alone, and say so.
3. A test fails if any of the three departs from it.
4. A test reads `src/main.js` as text and fails if its `openMinds` call names a steering option.

**Traps.**

- Write `knows = MIND.knows` in the parameter list (`MIND` is only a suggested name). Do not write
  `{ ...MIND, ...options }`: F's runner passes `undefined` for what its caller left out, and a
  spread lets `undefined` win.
- `comparisonArms` spreads `steers` *after* `map: map === 'on'`. A definition spread in whole would
  bring `map: true` and silently undo `--map off`. Keep the flag working, with a test. The exact
  shape of an arm is pinned in `tests/comparison-plan.test.js`: keep those assertions.
- `BUILT_FLAGS` keeps its name and shape (`{ knows, teach }`): `compare.mjs` uses it, and so will
  the join fixer.
- `LEFT_OFF` also serves `--candidate on`, which repeats past experiments, and `PRESENT` is the mind
  before tree learning. Neither may follow a change of the definition: keep both as literals.
- Pin the values once as literals in the test (comparing the definition with itself proves nothing),
  then show that each of the three resolves to them. For `openMinds` that needs
  one read-only property of the field, or the like; weigh its bytes. For `runMindHeat`,
  `onOpen(field, heat)` runs before the first tick; throw from it to end there.
- The text test must find exactly one call `openMinds(engine, heat, {`, read to its closing bracket,
  and refuse a spread as well as a named option. Make the check a function of the text, so that the
  test can feed it an altered copy.

**Mutations to show caught**, in scratch copies: `knows = 'down'` in `openMinds`; `knows: 'none'` in
the text of `src/main.js`; `teach = 'falls'` in the runner; one of your own in `comparisonArms`.

## 5. M4: a strike seen is a strike in view when it happened

**Ruling:** fix it by design. Do not redefine "saw".

**The criterion**, from the review: "**Learned trees.** With `?relate=1`, a rider's own graph
records each strike on a tree that the rider made or saw, within what a rider can see (`VIEW` in
`src/rivals/perceive.js`). On a turn the rider asks its graph which struck trees lie ahead, and goes
round them. Nothing else on its map steers it. A choice made for a place lasts until the rider has
passed the place. What a turn perceives is usable from the rider's next turn, not the same one. The
reason given for a choice comes from the row the graph returned, not from a template in JavaScript."

**Evidence.** `inView` in `perceive()` tests an event against the rider's place on its *next turn*,
when it may have closed in on the tree or left a fork. In 50
heats (Rising Wolf, rules 3, seeds 21101 to 21125, unpaced and 30) 28 of 961 `saw` lessons had
neither strike nor fall in view when it happened, and 22 of 542 holds rested on them. Furthest 85.4
m; longest wait from strike to lesson 0.52 s. The reviewer's script, word for word:

```js
const root = 'file://' + process.argv[2] + '/', seed = +process.argv[3], fps = process.argv[4]
const { courseWorld, mindEngine, runMindHeat } = await import(root + 'scripts/relate/minds-runner.mjs')
const { grid, heatSetup } = await import(root + 'scripts/relate/heat-runner.mjs')
const { makeCourse } = await import(root + 'src/geo.js')
const course = makeCourse(grid, 'rising-wolf'), engine = await mindEngine({ worker: true })
const world = await courseWorld(engine, course)
const s = heatSetup(course, { seed, riders: 8, rules: '3', difficulty: 'normal', policy: 'mind' }), en = s.make()
const at = []
const { heat } = await runMindHeat(course, en, { seed, rules: '3', start: s.start, fps, engine, world,
  lines: s.lines, brains: en.brains, ...s.options,
  each(h) { while (at.length < h.events.length) at.push(new Map(h.riders.map((r) => [r.id, [r.race.d, r.race.line?.i ?? -1]]))) } })
const seen = (id, e) => { const [d, line] = at[e.seq].get(id); return line === e.line && e.d - d <= 80 && d - e.d <= 20 }
for (const i of heat.intents) for (const h of i.holds ?? []) {
  const e = heat.events[h.cause.seq]
  const fall = heat.events.find((f) => f.seq > e.seq && f.rider === e.rider && f.kind === 'fall')
  if (e.rider !== i.rider && !seen(i.rider, e) && !(fall?.cause === 'tree' && fall.t < i.t && seen(i.rider, fall)))
    console.log(i.rider, 'holds trunk', e.d.toFixed(1), 'struck at', e.t.toFixed(2), 'when it was at [d, line]', at[e.seq].get(i.rider), 'hold at', i.t.toFixed(2))
}
process.exit(0)
```

`node r.mjs <checkout> 21121 30` printed `rider-09 holds trunk 1129.2 struck at 65.17 when it was at
[d, line] [ 1047.72, -1 ] hold at 65.78` (81.4 m). `node r.mjs <checkout> 21120 30` printed
`rider-09 holds trunk 1669.5 struck at 102.77 ... [ 1645.63, 2 ] hold at 103.25` (on fork 2; the
dots are the reviewer's). Unless your starting message gives you those seeds, find cases on tuning
seeds (section 8).

**What today's rule accepts** (`strikesIn` in `perceive.js`; the strike must be on the piste, line
-1):

| Way | `how` | Judged now | After your fix |
| --- | --- | --- | --- |
| 1. own strike, or own fall from a tree | `crashed` | no view test | the same |
| 2. another's `tree` event in view (`teach: 'strikes'`) | `saw` | at the turn | at the event's tick |
| 3. another's `fall` with cause `tree` in view; teaches the strike behind it (`strikeOf`), in view or not | `saw` | at the turn | at the *fall's* tick |
| 4. level `down`: a rider still lying at a tree ahead | `saw` | a state at the turn | the same |
| 5. level `marks`: the scar of a strike ahead | `mark` | a state at the turn | the same |

Keep this list. The levels (`knows`) add up: `none`; `own` is way 1; `saw` adds 2 and 3; `down` adds
4; `marks` adds 5. In view: on the watcher's line, at most 80 m ahead or 20 m behind. `VIEW` does not
change.

**Hard limits.** Nothing the control races changes. No random draw. A tape still replays without
Relate. Exact, by tick, never interpolated. The same in the page and in Node, at every pacing and
rate. No native `Math` function that `tests/portable-math.test.js` refuses.

### Ways to do it

**(a) A small log of places for each rider: recommended.** `holding()` in `src/rivals/minded.js`
calls `mind.holds?.(rider, heat)` on every tick, in every phase, just after the policy's own drive.
At that moment the rider stands where the last tick left it, and all that tick's strikes and falls
are already in `heat.events` (`Heat.update` runs every drive first, then moves the riders and logs).
So keep a mark, the number of events at the last look. If the list has grown, append `{ to:
heat.events.length, d: race.d, line: race.line?.i ?? -1 }` and move the mark. The place for event
number `seq` is that of the first entry with `to > seq`. For an event past the mark it is the
rider's place now, which is exact too: a turn starts between two ticks. Start the mark
at the number of events when the field is bound. Cost: one comparison a rider and tick, an entry only
on ticks with events. The place is that at the *end* of the event's tick, as in the reviewer's script.

**(b) Test each new strike or fall on its tick** and keep the numbers of those in view. Same cost,
but the view test moves into the tick path, and the stand-in would have to trust its answer.
(`heat.hear` runs in mid-tick, when only some riders have moved: do not use it.)

(a) keeps the rule in `perceive.js`. The choice is yours: take a simpler exact way if you find one,
and say why.

### Traps

- **`field.frame()` is not once a tick**: it is once a drawn frame. Do not sample there.
- **Turns fail and records wait.** A turn whose read fails looks again from the same `since`. Drop
  an entry only when no later turn can ask for its events.
- **It cuts both ways.** A rider who saw a strike from the piste, then entered a fork, *does* learn.
- **The start.** The game opens minds while a heat may already run. An event from before the first
  mark has no place: it is not learned by sight. Do not guess.
- **The stand-in must change with the graph.** `trunkMemory` judges view itself, from `witnessed.at`
  (the turn's place, set in `turn()` of `minds.js`). Give `witnessed` a field with a *copy* of the
  places (it can wait with a record) and let the stand-in judge from those. Keep `witnessed.at` and,
  with `asRaced: true` (what `--candidate on` races), the old rule.
- **Never fall back silently** to the turn's place where the log is missing. `tests/perceive.test.js`
  and `feelings.test.js` call `perceive()`, and `tests/holds.test.js` a stand-in's `observe()`, by
  hand and without places. Let them pass places, or an empty log (every event past the mark); keep
  every assertion. "over a heat a rider is told of the strikes the stand-in teaches it" needs the
  real places of its heat.
- **`stage()` in `tests/mind-trees.test.js`** places riders by hand and never drives them. There
  events lie past the mark and use the rider's place now. So in tests 1 to 3 below, sample between
  the strike and the move: call `field.holds(watcher)` (tests pass no heat: use the one `openMinds`
  has), or drive the rider. `round()` moves the clock 0.25 s, but at `rate: 2` a rider thinks every
  0.5 s: move the clock further, or it fails with "no rider thinks".
- **Leave `seen` alone.** It feeds feelings and keeps today's rule: they are not to change here, and
  `minds-equal` pins digests of heats with the old mind. Say so in the report.

### Tests that must exist

1. Made-up heat: a strike 81 m ahead that is under 80 m ahead at the next turn. Not learned.
2. Made-up heat: a strike on the piste while the watcher is on a fork that it leaves before its next
   turn. Not learned. Add the mirror case: seen from the piste, then onto a fork. Learned.
3. Tests 1 and 2 each with `rate: 5` and `rate: 2` in `openMinds`, and as whole turns, down to what
   is written to the graph.
4. A whole heat: the set of `saw` lessons equals the set worked out from places the test itself
   records after every `heat.update`, in both directions. Explain any exception in the test (known
   as `crashed` already; the heat's last turn).
5. A strike whose turn's read fails is still judged by its own tick on the turn after.
6. Show each of 1, 2 and 4 failing on START's code (`fix.md`, section 4).

### Measure

- **The count** (section 8), before and after, on your block, 25 seeds: Rising Wolf, rules 2 and 3,
  unpaced and 30 (100 heats), at five turns a second and again at two. After: 0 unseen.
- **On against off:** Rising Wolf, tuning seeds 1 to 100, rules 2 and 3, unpaced and 30, before and
  after. Give falls a heat for control, on and off, and the paired on minus off with a 95% bootstrap
  interval: both rule sets pooled for each pacing (200 heats), and each alone.
  Control and off (`knows: 'none'`) must be equal before and after. The reviewer had (25 seeds,
  rules 3) on minus off -0.88 [-1.71, -0.05] unpaced, -1.00 [-2.20, 0.20] at 30. The effect may
  shrink: say so plainly.
- **Cost a tick:** `lab.mjs silent`, before and after in turn, five times each, nothing else
  running. Report medians. Add no timing limit.

## 6. M6: steer round the trunk, or round the place where the striker slid off

**Ruling:** evaluate on tuning seeds. Adopt only if clearly better; else leave the code and report.

**Evidence.** The reviewer took 282 holds off the tape one at a time and raced each heat again
(Rising Wolf, rules 3, unpaced, 21101 to 21125): 57 strikes prevented, 4 caused, 11 either way, 210
neither. Falls up to 38 m past the tree: 38 with the hold, 67 without. Caused: 21112
rider-05, 21107 rider-06, 21113 rider-08 and rider-11, all at the tree near 1129 m. On 21113
rider-08 was steered from offset -4.4 to -5.7 and struck the far edge.

**Why, from the code.** `collide()` in `src/ski-contact.js` pushes the striker to the edge of the
trunk, and the event's `ax` is its offset there. `mind.recordStrike` (`statements/holds.js`) stores
that as `x` of the `Trunk`, and `mind.turnAhead` returns it. `heldSteer` (`src/rivals/holds.js`) aims
2.2 m to either side of it (`HOLDS.aim`) when the pass would be nearer than 1.7 m (`HOLDS.clear`). A trunk's half-width is 0.53 to 0.73 m, so from the edge
one side has about 1.3 m less room than the other. The tree at 1129 m has its middle at -4.92 and
half-width 0.67, so it spans -5.59 to -4.26.

**Neither the graph nor the event holds the middle.** It is only in the course's list:
`lattice.trees` has `{ d, x, radius, trunk, line }` for each tree. The variant would look up the
tree *of a strike the rider has learned* as it writes that strike, store the middle on the `Trunk`
and return it by the same `mind.turnAhead` query. On Rising Wolf, Garden Wall and Numa
Woods no two trees near the piste stand closer than 13 m, so the nearest to the strike is the right
one; refuse a match further off than a strike can be. A rider may use the place of a tree it has
learned of, never of one it has not (the maintainer: "The map's benefit must come from what a rider
learned, not from prices that already know the course"), and the reason comes from the query that
walked the graph. If adopted, two sentences of record 0060 become untrue: the place comes "never
from the course's list of trees", and it is "at the edge of the trunk and not its centre".

**The variant:** steer round the middle, `clear` and `aim` unchanged; try no other number. Build it in
a scratch worktree. Another fixer (`claude/relate-p1-limits`) also edits `statements/holds.js`: follow
your starting message on merging it.

**Method**, tuning seeds only; "today" is your last pushed commit:

1. **The count**, first look: `replay.mjs ... remove` on Rising Wolf, unpaced, rules 2 and 3, seeds
   1 to 25, for today's hold and the variant.
2. **Rising Wolf**, seeds 1 to 100, rules 2 and 3: falls a heat, variant minus today, paired, both
   rules pooled (200 heats), unpaced and again at 30. **If either interval is not wholly below zero,
   stop: not adopted.**
3. Only then Garden Wall and Numa Woods the same way, and the count on seeds 26 to 100.

**Adopt only if all hold:** both Rising Wolf intervals are wholly below zero; "caused" on seeds 1 to
100 is not higher than today's; on neither other course is a pooled interval wholly above zero.
Then change the stand-in the same way, so that `tests/minds-equal.test.js` passes for the right
reason; add a test with the tree at 1129 m; repeat all of M4's tests and measurements. Otherwise the
branch holds no trace of the variant, and the report has the figures.

## 7. Checks before every push

```sh
pnpm install --frozen-lockfile
pnpm format:check
node --test tests/perceive.test.js tests/mind-trees.test.js tests/holds.test.js \
  tests/mind-holds.test.js tests/intent.test.js tests/mind.test.js tests/mind-loop.test.js \
  tests/mind-record.test.js tests/minds-equal.test.js tests/comparison-plan.test.js \
  tests/experiment-plan.test.js tests/feelings.test.js tests/portable-math.test.js \
  tests/golden-heats.test.js <your new files>
git diff --stat 53fa118 -- tests/fixtures src/assets          # must print nothing
node scripts/relate/frozen-policies.mjs --compare <a checkout of origin/main, installed> \
  --courses rising-wolf,logan-pass,garden-wall --seeds 1,2 --jobs 4      # 0 differ
pnpm build && pnpm offline && pnpm size
```

On your block, rules 2 and 3 (section 8):

- **Silent mind against control**: `lab.mjs silent`. Every line `equal`.
- **Replay without Relate** (its import throws): `replay.mjs` on files of `lab.mjs race`, both
  pacings. `differ` must be 0.

And:

- **Size.** All JavaScript is 578.7 of 581.6 KiB at BASE. Report it before and after every change
  under `src/`. If a change cannot fit, stop and report; never raise the budget.
- **Before the last push**, the whole `pnpm test` once, alone on the machine (about 25 minutes at
  BASE, about 35 with G's new test).
  `tests/race-client.test.js` fails now and then at BASE and is another fixer's: rerun it alone, report.

## 8. Scripts

Save these outside the checkout. **They have raced no real heat yet**: try each on one tuning seed,
and mend it if it is wrong. Give the checkout as an absolute path. They
use a mass start; a pursuit start races a held-out seed.

`lab.mjs` races minded heats and saves them, or races silent ones against the control. `told`: what
was sent to be written. `places`: where every rider stood at the end of a strike's or fall's tick.

```js
// node lab.mjs <checkout> race|silent <out.json> <course> <rules> <fps> <turns a second> <first seed> <heats>
import { writeFileSync } from 'node:fs'
const [dir, mode, out, id, rules, fps, rate, first, n] = process.argv.slice(2)
const root = 'file://' + dir + '/'
const { courseWorld, mindEngine, runMindHeat } = await import(root + 'scripts/relate/minds-runner.mjs')
const { grid, heatSetup, runHeat } = await import(root + 'scripts/relate/heat-runner.mjs')
const { makeCourse } = await import(root + 'src/geo.js')
const course = makeCourse(grid, id), engine = await mindEngine({ worker: true })
const world = await courseWorld(engine, course), heats = []
for (let seed = +first; seed < +first + +n; seed++) {
  const setup = (policy) => heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy })
  const s = setup('mind'), entries = s.make(), told = [], places = {}
  let done = 0
  const db = { ...engine, record(handle, message, samples) {
    for (const r of message.records) for (const k of r.strikes) told.push([message.mind.id, k.seq, k.how])
    return engine.record(handle, message, samples)
  } }
  let began
  const { heat } = await runMindHeat(course, entries, { seed, rules, start: s.start, fps, rate: +rate,
    engine: db, world, lines: s.lines, brains: entries.brains, ...s.options,
    onOpen() { if (mode === 'silent') db.call = db.record = async () => null; began = performance.now() },
    each(h) { for (; done < h.events.length; done++) if (['tree', 'fall'].includes(h.events[done].kind))
      places[done] = Object.fromEntries(h.riders.map((r) => [r.id, [r.race.d, r.race.line?.i ?? -1]])) } })
  if (mode === 'silent') {
    const ms = (performance.now() - began) / heat.ticks, c = setup(rules === '3' ? 'v3' : 'v2')
    const plain = runHeat(course, c.make(), { seed, rules, start: c.start, ...c.options }).heat
    const same = JSON.stringify(plain.events) === JSON.stringify(heat.events)
    console.log(seed, same ? 'equal' : 'DIFFERENT', ms.toFixed(5), 'ms a tick')
  } else heats.push({ course: id, rules, seed, events: heat.events, intents: heat.intents, told, places })
}
if (mode === 'race') writeFileSync(out, JSON.stringify(heats))
process.exit(0)
```

`count.mjs`: M4's count. `unseen` must be 0 after. `missed` was in view and not learned: explain it.

```js
// node count.mjs <checkout> <file from lab.mjs>...
import { readFileSync } from 'node:fs'
const [dir, ...files] = process.argv.slice(2)
const { strikeOf } = await import('file://' + dir + '/src/rivals/perceive.js')
const n = { heats: 0, lessons: 0, unseen: 0, holds: 0, unseenHolds: 0, missed: 0 }, show = []
for (const h of files.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')))) {
  const should = new Set(), riders = Object.keys(Object.values(h.places)[0] ?? {})
  for (const e of h.events) {
    const strike = e.kind === 'tree' ? e : e.kind === 'fall' && e.cause === 'tree' ? strikeOf(h.events, e) : null
    if (strike?.line !== -1) continue
    for (const id of riders) {
      const [d, line] = h.places[e.seq][id]
      if (id !== e.rider && line === e.line && e.d - d <= 80 && d - e.d <= 20) should.add(id + '@' + strike.seq)
    }
  }
  const got = new Set(h.told.filter((k) => k[2] === 'saw').map(([id, seq]) => id + '@' + seq))
  const bad = [...got].filter((k) => !should.has(k)), missed = [...should].filter((k) => !got.has(k))
  const held = new Set(h.intents.flatMap((i) => (i.holds ?? []).filter((x) => x.cause?.how === 'saw').map((x) => i.rider + '@' + x.cause.seq)))
  n.heats++, (n.lessons += got.size), (n.unseen += bad.length), (n.missed += missed.length), (n.holds += held.size)
  n.unseenHolds += bad.filter((k) => held.has(k)).length
  for (const k of bad) show.push(['unseen', h.seed, k])
  for (const k of missed) show.push(['missed', h.seed, k])
}
console.log(JSON.stringify(n)), show.forEach((s) => console.log(...s))
```

`replay.mjs`: the replay without Relate, and with `remove` M6's count. `caused`: the rider struck
that tree with the hold and not without. `prevented`: the reverse.

```js
// node replay.mjs <checkout> <file from lab.mjs> [remove]
import { register } from 'node:module'
import { readFileSync } from 'node:fs'
register('data:text/javascript,' + encodeURIComponent(
  "export async function resolve(s, c, next) { if (s.startsWith('@relate/')) throw Error('Relate is absent'); return next(s, c) }"))
await import('@relate/relate-wasm').then(() => { throw Error('hook failed') }, (e) => { if (e.message !== 'Relate is absent') throw e })
globalThis.__RELATE__ = false
const [dir, file, remove] = process.argv.slice(2), root = 'file://' + dir + '/'
const { grid, heatSetup } = await import(root + 'scripts/relate/heat-runner.mjs')
const { Heat } = await import(root + 'src/heat.js')
const { makeCourse } = await import(root + 'src/geo.js')
const { tapedMinds } = await import(root + 'src/relate/minds.js')
const tally = { heats: 0, differ: 0, holds: 0, neither: 0, prevented: 0, caused: 0, either: 0 }
function race({ course: id, seed, rules }, intents) {
  const course = makeCourse(grid, id), s = heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy: 'mind' })
  const entries = s.make(), heat = new Heat(course, entries, { seed, rules, start: s.start, ...s.options })
  tapedMinds(heat, intents, entries.brains)
  while (!heat.done) heat.update(1 / 60, new Set(), 0)
  return heat
}
for (const h of JSON.parse(readFileSync(file, 'utf8'))) {
  const again = race(h, h.intents)
  tally.heats++
  if (JSON.stringify([again.events, again.intents]) !== JSON.stringify([h.events, h.intents])) tally.differ++
  if (!remove) continue
  const holds = new Map(h.intents.flatMap((i) => (i.holds ?? []).map((x) => [[i.rider, x.d, x.x].join(), { rider: i.rider, d: x.d, x: x.x }])))
  for (const k of holds.values()) {
    const less = h.intents.map(({ holds, ...i }) => {
      const left = holds?.filter((x) => i.rider !== k.rider || x.d !== k.d || x.x !== k.x)
      return left?.length ? { ...i, holds: left } : i
    })
    const struck = (events) => events.some((e) => e.kind === 'tree' && e.rider === k.rider && e.line === -1 && Math.abs(e.d - k.d) < 3 && Math.abs(e.ax - k.x) < 2)
    const [on, off] = [struck(h.events), struck(race(h, less).events)], what = on ? (off ? 'either' : 'caused') : off ? 'prevented' : 'neither'
    tally.holds++, tally[what]++
    if (what === 'caused') console.log('caused', h.seed, k)
  }
}
console.log(JSON.stringify(tally))
```

**The table.** One cell; repeat for `--rules 3`, for `--fps 30`, and in the before copy:

```sh
node scripts/relate/compare.mjs --courses rising-wolf --seed-start 1 --seeds 100 --rules 2 \
  --fps unpaced --ablate trunks --workers 4 --save-baseline <out>/after-2-u.json --json > /dev/null
```

`pair.mjs` in `fix.md` reads these files (columns `v2` for the control, `mind` for on, `trunks` for
off), but one file at a time and with a t interval. Extend your copy: join the seed differences of
both rule sets and take the 2.5th and 97.5th percentile of 10,000 resampled means, from a seeded
generator. Never pool two pacings.

**Time**, at 6.7 s of CPU a minded heat (claim; measure your first ten) and four cores: M4's count
(25 seeds, two rates, two sides), 400 minded heats, 11 min; M4's table, two sides, 1,600 minded and
800 control heats, 45 to 100 min; M6 steps 1 and 2, 500 minded heats and about 1,100 replays, 40 to
75 min; step 3, 1,900 and 3,400, 2 to 3 hours.

The scripts use one core each: start four at once, one a cell, in the background, in pieces under an
hour. If time runs out, drop M6, not M4's figures.

## 9. What your report adds

Besides `common.md` and `fix.md`:

- each merge, its commit and any conflict;
- **M4:** the count, the table and the cost a tick, before and after; which way you chose and why;
- **M5:** each mutation and the test that caught it; what F and G had already settled;
- **M6:** both counts, the paired table, adopted or not, and by which condition;
- `pnpm size` before and after; each new test file's time; untrue sentences; what is not verified.
