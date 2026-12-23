# Job: work 2, piece T (shared ground for the paced comparison)

Read `common.md` first. You are a **builder**.

- **Your checkout:** branch `claude/relate-decisions` (pull request #432), at or after commit
  `53fa118`. **Your branch:** `claude/relate-pace-t`. Create it from that checkout and push only
  there.
- **The design:** `work2-design.md`, beside this file. It was written by one designer and corrected
  by a fresh checker. Read all of it once; you build only what its section "5. The build" lists
  under **"T. Shared ground"**. It cites report files of the orchestrator's machine as sources
  (`B/writes.md`, `an-holds2.md` and the like). You cannot open them and do not need them. Code
  lines it cites were read at an earlier commit: find the code by what it says, not by the line
  number.

## What work 2 is for, in four lines

The comparison that judges a mind against its control paces a heat at 60 or 30 drawn frames, but
charges no time for the race worker and steps the race 60 times a second, where the game steps
twice a frame at 60 frames (1/120 s) and three times at 30 (1/90 s). So a mind gets 200 ms where
the game gives 100 to 133 ms, and "paced" proves less than it claims. Work 2 puts a simulated race
worker behind the game's own client and host and races paced cells with the game's steps. Piece T
is the ground the other pieces stand on. Pieces A (a measuring page) and B (the simulated worker)
start from your head as soon as you report, so the names and shapes you export matter.

## Build

Exactly the files and behaviour the design lists for T:

- new `scripts/relate/heat-field.mjs`, `scripts/relate/field-loop.mjs`,
  `scripts/relate/turn-trace.mjs`; edits to `scripts/relate/heat-runner.mjs`; new
  `tests/turn-trace.test.js`;
- the field-making half of `heatSetup` moved out so a page can import it without reading files;
- the draw loop (countdown `frame()`, ticks, `frame()`, story) with ticks per draw as an argument;
- the trace format, its check and its comparison (the first difference is named);
- a `dt` for `runHeat`, which is fixed at 1/60 s today;
- the player's view for the storyteller, so a Node heat with no player does not throw.

Tests, as the design lists them: `heatSetup` gives the same entries as before on all 14 courses;
the game's own `stepRace`, run in Node through `fromMain` of `tests/main-source.js`, has the same
order of ticks, `frame()` and story as your loop in the countdown and in the race, for frames of
1/60, 1/30, 0.0334 and 0.12 s; `runHeat` without a `dt` is exactly as before.

## Must not change

- Any golden heat, the golden trace, or any `unpaced` result. Prove it: `node --test
  tests/golden-heats.test.js tests/heat.test.js tests/rival-policy.test.js` and one comparison of
  your own (same command before and after your change on seeds 1 to 10, two courses, equal output).
- `src/` at all. Piece T is tooling and tests. If you find you need a change under `src/`, stop
  and report.
- `scripts/relate/compare.mjs`, `comparison-plan.mjs`, `mind-measures.mjs`, `effects.mjs`,
  `marks.mjs`, `measure-plan.mjs`, `experiment-plan.mjs`, `minds-runner.mjs`: other workers are
  editing them now. If T cannot be built without one of them, stop and report which and why.

## One measurement, once `runHeat` takes a `dt`

Nobody knows yet whether the frozen control races differently at the game's steps. Race the
**control alone** (v2 on rules 2, v3 on rules 3; no mind, no Relate) on seeds 1 to 100 at `dt` 1/60,
1/90 and 1/120 s on Logan Pass, Rising Wolf, Lake McDonald, Garden Wall and Numa Woods. Report, per
course and rule set, falls a heat, overtakes per kilometre and mean finish time at each step, and
the paired difference from 1/60 s with a 95% interval. Say how many heats are identical. This is a
report, not a mark: nothing has to come out any particular way, and you change nothing in response.
If a step other than 1/60 s cannot be raced without touching frozen policy code, say so and stop
there.

## Report

As `common.md` says, and in "For the orchestrator" add an **interface note** for pieces A and B:
every export you added (module, name, arguments, what it returns), the trace format in ten lines,
and anything in the design that you found wrong or had to read differently.
