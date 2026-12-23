# Second review of #432, area `mind`: how a rival learns and acts

Read `common.md`, `review2-common.md`, then this, then `review-r1-mind-report.md` (the first round's
report of this area). Your finding ids are `mind-1`, `mind-2` and so on; that report's are M1 to M6.

## Your area

- `src/rivals/`: `minded.js` (the policy a mind may speak through), `perceive.js` (what a rider sees),
  `holds.js` (steering round a tree), `intent.js`, `learn.js`, and every change to `policy.js`;
- `src/relate/minds.js` (opens the minds, runs the turns, replays tapes), `think.js` (rows to intents
  and holds), `scheduler.js`, `senses.js`, `feelings.js`, `lanes.js`, `lattice.js`, `shortcut.js`;
- `src/relate/world.js`, the call of `openMinds` in `src/main.js` and the change in its `stepRace`, as
  far as they decide which mind the game races and when it thinks;
- `scripts/relate/minds-runner.mjs`, which opens the minds for every tool;
- their tests, and the guide passages and records named in check 10.

The statements and the graph belong to `graph`, the comparison tools to `compare`, the size of the
effect to `outcomes`.

Where to start **(claims)**: within a turn, `perceive()` returns the strikes the rider may learn,
`readTurn` asks the graph, and `holdsFor` makes holds of its rows. `notePlace` notes where the rider was
at past events. `holding()` in `minded.js` applies the holds.

## Readings for this area, beside those in the common brief

- **By sight, after a fall (claim).** The pull request also lets a rider learn of a strike when the
  striker *came down* in its view, judged at the tick of the fall. Count such lessons apart from those
  where the strike itself was in view, and say whether this keeps to the reading of sight in the common
  brief.
- A rider that saw a strike and left the piste before its next turn still learns of it.
- What a rider witnesses for its **feelings** (`seen` in `perceive()`), and the levels `down` and
  `marks`, which are off, are judged from where the rider is at its turn.
- **Where a hold stands.** The pull request's choice is the place where the strike left the rider who
  struck the tree, not the trunk's middle. Find out whether the code does that, whether anything reads
  the course's own list of trees for it, and what the choice costs (check 6).
- **What can never be written.** One strike or intent that always fails must not keep the rider's later
  records out for good, and what is given up must be counted. Find out whether that holds.

## Check at least

1. **The mind measured is the mind the game opens.** List the options the game passes to `openMinds`,
   those `runMindHeat` passes, those of `compare.mjs`'s built mind, and the defaults. Show every
   difference and say whether it can change a race. Then move one side in your copy, once for each side
   (a default, the game's call, the runner, the comparison's arm), and see which test fails. (M5)
2. **A silent mind races exactly as its control:** two courses, rules 2 and 3, your seeds, every event
   and finish. Make the mind silent in at least two ways (`tests/intent.test.js` shows some). Break it
   on purpose, for example with one extra random draw or a changed steer when there is no hold.
3. **The frozen policies.** Read every change to `src/rivals/policy.js` and to anything `baseline`, `v2`
   or `v3` import. Race them against a checkout of `main`
   (`git worktree add --detach <scratch>/main origin/main`, then install there):
   `node scripts/relate/frozen-policies.mjs --compare <scratch>/main --courses rising-wolf,garden-wall --jobs 4`.
   The `outcomes` reviewer races every course.
4. **A tape replays with Relate absent.** Recipe below. Use heats with holds, both rule sets, unpaced and
   at 30, tapes that went through JSON, and some heats with late answers (check 7). Compare events,
   intents and finishes.
5. **What a rider may know.** Write your own audit: note every rider's distance and line at each event
   (say at which instant of the tick) and compare with what was learned and held. Look
   **both ways**: a strike learned that was not in view, and one in view that was never learned. The
   strikes learned are in `message.records[].strikes` of each `engine.record(handle, message)` call,
   which you can wrap; the holds are in `heat.intents`, each with its `cause`. The script under M4 checks
   only the holds. The seeds it names were that reviewer's: use your own. First run your audit on a copy
   of `53fa118`, on the same seeds: **an audit that finds nothing there cannot show that anything is
   gone.** Use 25 heats or more at each of five and two turns a second (`rate: 2`), some at 30. Then
   try other ways for knowledge to come early or wrongly: a fork, a missed turn, a failed record
   written later, a rider lying down, the start, the finish, strikes from before the mind opened, the
   order in which riders move within one tick.
6. **A hold.** When does it start, what does it steer, when does it end? Can it outlive its place, pile
   up, or steer a rider off the piste, into another tree or past a gate? What happens when the rider
   falls, takes a fork or enters a range? Follow real riders event by event. For M6, take each hold out
   of a heat's tape in turn, race the tape again, and count strikes at that tree: prevented, caused,
   struck either way, neither. Also count the holder's falls just past the tree. About 25 heats are
   enough; expect some 300 replays.
7. **Late, missed and failed turns.** Slow the engine down and follow a rider: wrap `engine.call` in
   `onOpen`, so that each call first waits for some `setImmediate`s, at `fps: '30'` (one passes for each
   drawn frame). `field.stats` then counts `late`, `missed` and `records`. Is a late intent still right
   where it takes effect? Does a kept hold survive a missed read? Is anything learned twice, lost, or
   acted on in the turn that saw it? Make one `engine.record` fail, then all of one rider's.
8. **Off means off.** Name the statements a default heat sends (the keys of `field.stats.calls`). Switch
   each off-by-default option on alone, and say what it adds and whether anything else changes.
9. **Determinism and portability.** No wall clock and no `Math.random` in what decides a heat. Race a
   seed twice, unpaced and at 30, and 60 against unpaced. Find out which files under `src/relate` and
   `src/rivals` `tests/portable-math.test.js` really reads, and check by hand those it does not.
10. **What the guides say a rider does.** Sentence by sentence against the code: "Rider minds" in
    `CONTRIBUTING.md`, its table of options and its figures for turns and distances; the `?relate=1`
    sentences in `docs/gameplay.md`; the rider-minds lines of `AGENTS.md`; records 0051, 0053, 0054,
    0055 with their notes, and 0060. Do comments in the code still fit it? (M3)
11. **M1 and M2.** Race the comparison with `--ablate trunks` (the common brief has the command) on a few
    seeds: do its two columns differ only in tree learning? Then ask for each of `map`, `knowledge`,
    `payoffs` and `what-if` in its own call, without `--mind present`, and report what happens.
12. **Mutations.** In your copy, one at a time: a hold that lasts a fixed time; a row used on the turn
    that saw it; the view judged from where the rider is now; the place log one tick late; the view 10 m
    longer; places kept from a rider's first look only; the reason a constant instead of the row; a hold
    applied while down. Add your own.
13. **Your own small comparison.** Rising Wolf, rules 3, unpaced and at 30, tree learning on and off, 20
    seeds or more of your block: to find riders for check 6 and see whether the switch changes a race.

## Recipe: replay without Relate

Save a heat's `intents`, `events` and finishes as JSON. Replay in a new process, started with
`node --import <scratch>/block.mjs <scratch>/replay.mjs`. `block.mjs` (Node 22.15 or later):

```js
import { registerHooks } from 'node:module'
registerHooks({
  resolve(name, context, next) {
    if (name.includes('relate-wasm')) throw new Error('Relate is absent')
    return next(name, context)
  },
})
```

Check once that a script that opens minds dies under it. The replay, with `root`, `course`, `seed`
and `rules` as in the common brief's script, but **without** importing `minds-runner.mjs`:

```js
globalThis.__RELATE__ ??= false          // before the imports
const { Heat } = await import(root + 'src/heat.js')
const { tapedMinds } = await import(root + 'src/relate/minds.js')
const s = heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy: 'mind' })
const entries = s.make()
const heat = new Heat(course, entries, { seed, rules, start: s.start, ...s.options })
tapedMinds(heat, tape, entries.brains)   // tape: the saved intents
while (!heat.done) heat.update(1 / 60, new Set(), 0)
```

To take out one hold, copy the tape and filter that entry's `holds`. Its intent stays.

## Run in full

On the unchanged checkout, alone on the machine, before the heats:

```sh
node --test --test-concurrency=1 tests/mind*.test.js tests/intent.test.js tests/perceive.test.js \
  tests/holds.test.js tests/learn.test.js tests/shortcut.test.js tests/feelings.test.js \
  tests/payoff-choice.test.js tests/relate-world.test.js tests/portable-math.test.js \
  tests/golden-heats.test.js tests/golden-trace.test.js
```

## Add to the report

- The lists of options from check 1 side by side.
- For check 5: heats, lessons, holds and faults each way, at your commit and at `53fa118`.
- For check 6: the four counts, and at least four riders: course, rules, pacing, seed, rider, the strike
  it learned of and when, when the hold began and ended, and what the rider did at the tree.
  Include any that a hold made worse.
- How many heats and events you compared in checks 2, 4 and 9, and how many differed.
