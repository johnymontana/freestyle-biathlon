# Review of #432: what a rider decides and how it races

Read `common.md`, then `review-common.md`, then this. You are a **reviewer**; you push nothing.
Your finding ids start with **M**.

## Your area

- `src/relate/minds.js`, `think.js`, `scheduler.js`, `senses.js`, `feelings.js`, `lanes.js`,
  `lattice.js`, `shortcut.js`;
- `src/rivals/intent.js`, `perceive.js`, `minded.js`, `holds.js`, `learn.js`, and every other change
  under `src/rivals/`, `policy.js` included;
- the tape code (`tapedMinds` in `src/relate/minds.js`);
- `src/relate/world.js` and the one change in `src/main.js`, as far as they decide which mind the game
  races;
- their tests (`tests/mind-*.test.js`, `intent.test.js`, `perceive.test.js`, `holds.test.js`,
  `learn.test.js` and the like).

Where to start **(claims)**: `openMinds` in `src/relate/minds.js` holds the options and their
defaults. The game calls it from `openFieldMinds` in `src/main.js`, and the tools from `runMindHeat`
in `scripts/relate/minds-runner.mjs`. The strikes a turn learns of come from `perceive()`. `holdsFor`
in `think.js` turns the graph's rows into holds, and `heldSteer` in `src/rivals/holds.js` steers.

## Check at least

1. **The mind the game races is the mind the tools measure.** List the options the game passes when it
   opens minds, the options `runMindHeat` passes, and the defaults of `openMinds`. Show every
   difference and say whether it can change a race.
2. **A silent mind races exactly as its control.** Race it yourself on tuning seeds of your choice,
   rules 2 and rules 3, two courses, and compare every heat event with the control's.
   `tests/intent.test.js` shows several ways to make a mind silent. Also break it on purpose in your
   copy (one extra random draw, say) and see that the test fails.
3. **A heat replays from its tape with Relate absent.** Record heats in which riders took holds for
   trees. Replay them from the tape in a process where every import of `@relate/relate-wasm` throws,
   and compare events and intents. `tests/intent.test.js` and `tests/mind-trees.test.js` show the
   replay call. Pass the tape through JSON once.
4. **What a rider may know.** It learns only of strikes it made or could see when they happened (the
   view limits), never of a later one, and uses what a turn perceived only from its next turn. Try
   to find a path by which knowledge arrives early or from out of view: other snow (a fork), a turn
   that was missed, a late answer, a record that failed and was written later, a rider lying down,
   the finish.
5. **A hold.** When does it start, what does it steer, when does it end? Can it outlive its place? Can
   holds pile up? Can a hold steer a rider off the piste, into another tree or past a gate? What
   happens to it when the rider falls or takes a fork? Use real heats: find riders that took a hold
   and follow them event by event.
6. **Off means off.** Everything listed as off by default is really off: name the statements a default
   heat sends. Switching each option on alone changes only what it names.
7. **Determinism and portability.** No wall clock and no `Math.random` in anything a heat reaches. The
   portable-math rule holds (`tests/portable-math.test.js`; check that it covers the new files). Race
   one seed twice, unpaced and at 30 frames, and compare every event.
8. **Mutations.** For the main paths, change the code in your copy and see whether a test fails: let a
   hold last a fixed time; let a rider use a row on the same turn; let it learn of a strike out of
   view; let the reason come from a constant instead of the row.
9. **Your own small comparison.** On your seed block, Rising Wolf, rules 3, unpaced and at 30, race the
   mind with learning on and off, 20 seeds or more. This is to find riders for check 5 and to see that
   the switch changes the race. The outcomes reviewer measures the size of the effect.

## Run in full

The test files named above, plus `tests/portable-math.test.js` and `tests/golden-heats.test.js`, once
on the unchanged checkout. Then the heats and mutations above.

## Add to the report

- The three lists of options from check 1 side by side.
- For check 5, at least four riders: course, rules, pacing, seed, rider, the strike it learned of and
  when, when the hold began and ended, and what the rider did at the tree. Say where a hold made
  things worse, if you find one.
- How many heats you compared in checks 2, 3 and 7, and how many events differed.
