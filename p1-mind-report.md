# Report: mind fixer of #432 (M4, M5, graph G2, M6)
Everything below was run by me unless marked [read] or [inferred].

## 1. Outcome
- One measured result changed: M4 makes the learned-tree effect slightly smaller. Falls a heat, on minus off, Rising Wolf, tuning seeds 1-100, rules 2+3: unpaced -1.07 -> -0.97 [-1.29, -0.66]; at 30 -1.12 -> -1.02 [-1.35, -0.69]. It is still clear of zero in every cell.
- Four findings given. M5, M4 and G2 are fixed. M6 (a note) was evaluated and NOT adopted: it missed its first condition. None shown wrong, none unreproduced.
- Full `pnpm test` on the final head: 2062 tests, 2060 pass, 0 fail, 1 skipped, 1 TODO (the known relatedb/relate#2165 test).

## 2. What changed
Branch `claude/relate-p1-mind`, BASE 53fa118, START 552342d, head 8152072fcfa2ae932cba4d9511e0f2741e962425.

| Commit | What |
|---|---|
| 657447e09d991c4f2eebc163934a3faa034ac441 | merge of G (42ec11d), no conflict |
| 552342d9358611a5bfba738f60c17f5e410f4122 | merge of F (aeed851), no conflict. The four named test files: 105 pass, 0 fail |
| 36ce446e8e842864a3775ff32b41baefd811ff37 | M5 |
| a515fe848555a2ff7e85abe77ce7e1767723554a | M4 |
| 3649911aa33232b40891e2096aff6a245d82d126 | G2 |
| 8152072fcfa2ae932cba4d9511e0f2741e962425 | G2 side effect: comment and test only |

START..head, 9 files, +534 -74: `src/relate/minds.js`, `src/rivals/perceive.js`, `scripts/relate/stand-in.mjs`, `scripts/relate/comparison-plan.mjs`; tests mind-defaults (new), mind-trees, perceive, holds, comparison-plan. Nothing under `tests/fixtures` or `src/assets`. `statements/holds.js`, `statements/mind.js` and `record.js` are untouched, so I did not merge `claude/relate-p1-limits`.

## 3. Checks
- Focused tests: M5 274, M4 278, G2 279 pass; 0 fail each.
- Frozen policies against main c73508c (3 courses, seeds 1,2): 97 heats, 0 differ, at 36ce446, a515fe8 and 3649911.
- On my block, both rules, unpaced and 30: silent mind = control in 8, 8 and 12 heats (M5, M4, G2); the same numbers of tapes replay without Relate, 0 differ.
- `pnpm size`, all JS of 581.6 KiB: START 578.8, M5 578.7, M4 579.2, head 578.9. Format, build and offline pass.

## 4. Findings

| Id | Grade | Reproduced | Result |
|---|---|---|---|
| M5 | should fix | by mutation of the new code; the original evidence [read] | fixed, 36ce446 |
| M4 | should fix | yes, both reported cases and on tuning seeds | fixed, a515fe8 |
| Graph G2 | should fix | yes, for the intent; F had already cured the strike | fixed, 3649911 |
| M6 | note | yes | not adopted |

### M5
The defaults are one frozen, exported object, `MIND` in `src/relate/minds.js`. I included `luck: 0`, since it changes the draws a mind makes. `openMinds` and the comparison's built mind take them from it. F had already left `runMindHeat` without defaults except `trunks`/`entry = null`, so I left it alone. `LEFT_OFF` and `PRESENT` stay literals. A field now has a read-only `steers`.

`tests/mind-defaults.test.js` pins the values, opens a field in each of the three ways, and lets the `openMinds` call in `src/main.js` name only lines, event, world, rate, callMs and brains. A new harmless option there must be added to that list. Each mutation was caught by that file:
- `knows='down'` in `openMinds`
- `knows:'none'` in the text of `main.js`
- `teach='falls'` in the runner
- `hazards:true` in the built arm
- `MIND` spread whole, which undoes `--map off`
- `hazards:true` in `MIND` itself

### M4
I took way (a). `field.holds()`, which each drive already calls every tick, notes the rider's place when events have arrived; the start of a turn does the same, so no event is "past the mark". `perceive()` judges another rider's strike or tree fall from those places. Events from before the field opened are not learned by sight. A missing place throws. The stand-in judges by a copy of the places; its `asRaced` arms keep the old rule.

Tests in mind-trees, all four failing on START and passing now: seven made-up scenes at 5 and 2 turns a second, down to the graph; the same after a failed read; events before opening; three whole heats, lessons equal to the places in both directions. START failed with one lesson where none was expected (81 m, and separately the fork). Five mutations caught.

The reviewer's script on 21121 and 21120 at 30: a wrong hold each on START, no output after.

Count, seeds 22351-22375, rules 2+3, unpaced+30, 100 heats a side:

| | 5 turns/s before | after | 2 turns/s before | after |
|---|---|---|---|---|
| lessons by sight | 1736 | 1784 | 1828 | 1890 |
| unseen | 60 | 0 | 123 | 0 |
| seen, not learned | 40 | 0 | 93 | 0 |
| holds on unseen | 58 | 0 | 102 | 0 |

Falls a heat, tuning seeds 1-100, 95% bootstrap over seeds (a seed's two rule sets stay together):

| Cell | off | on before | on after | on-off before | on-off after |
|---|---|---|---|---|---|
| unpaced, both | 12.465 | 11.400 | 11.495 | -1.065 [-1.390, -0.740] | -0.970 [-1.290, -0.655] |
| unpaced, rules 2 | 12.85 | 11.41 | 11.37 | -1.44 [-2.00, -0.90] | -1.48 [-2.04, -0.95] |
| unpaced, rules 3 | 12.08 | 11.39 | 11.62 | -0.69 [-1.10, -0.28] | -0.46 [-0.88, -0.05] |
| 30, both | 12.505 | 11.390 | 11.485 | -1.115 [-1.445, -0.795] | -1.020 [-1.350, -0.690] |
| 30, rules 2 | 12.92 | 11.49 | 11.43 | -1.43 [-1.94, -0.93] | -1.49 [-1.97, -1.00] |
| 30, rules 3 | 12.09 | 11.29 | 11.54 | -0.80 [-1.25, -0.35] | -0.55 [-0.99, -0.11] |

- After minus before: +0.095 [-0.030, 0.220] unpaced, +0.095 [-0.010, 0.205] at 30. Not clear of zero. The loss is all under rules 3.
- Mind over control (12.505), after: falls 0.919 [0.891, 0.948] and 0.918 [0.892, 0.945]; overtakes 0.999 [0.978, 1.019] and 0.995 [0.974, 1.015].
- Control and off: 0 seeds differ before/after in all four cells.
- Cost of a tick, silent, 5 runs in turn, medians: second (warm) heat 0.162 -> 0.172 ms, first heat 0.251 -> 0.288 ms. The runs overlap. A silent mind never drops places, so this may overstate the cost [inferred].

### Graph G2
`poison.mjs`, failed records START -> 3649911: sawSnow 4 -> 4, recordStrike 16 -> 16, intends 148 -> 16. An intent is now passed on by the counter that bounds strikes (`HAND_ONS`, 12) and then counts as dropped. One replaced by a newer intent is not counted. On START the new test fails with 0 dropped where 1 is expected. 12 heats on my block (11,845 events) equal before and after. The comments now say what happens.

**The side effect you passed on:** not cured, on purpose. With a worker, a good strike or intent of the same turn is let go with the bad one, because the worker does not say which part failed. Later ones are kept. On the page the good strike is written at once. Both are tested.

### M6: not adopted
Variant, in a scratch worktree: on writing a strike, the nearest piste trunk within 3 m and 2 m gives the middle (d and x), stored on the `Trunk` and returned by `mind.turnAhead`; `clear` and `aim` unchanged. In 3 sample heats all 18 holds lay on a trunk's middle.

Falls, variant minus today, unpaced, seeds 1-100: both rules **-0.160 [-0.415, 0.095]**, so the first condition failed and I stopped. At 30, Garden Wall, Numa Woods and seeds 26-100 of the count were not raced. Rules 2 alone +0.07 [-0.28, 0.42]; rules 3 alone -0.39 [-0.73, -0.05].

The counts did improve (seeds 1-25, unpaced, both rules, 50 heats):

| | today | variant |
|---|---|---|
| holds | 460 | 455 |
| prevented / caused / either | 77 / 6 / 25 | 76 / 0 / 15 |
| held tree struck once the hold was in force | 20 | 8 |
| tree at 1,129 m struck by a holder | 7 of 92 | 0 of 87 |
| then 1,146 m struck, knowing it | 4 of 28 | 0 of 31 |
| then 1,146 m struck, not knowing it | 9 of 57 | 14 of 56 |

So it does what it was meant to at the tree itself, but fewer falls overall is not shown. A possible reason is the last row: more riders cleared the first tree and met the next, unknown one [inferred, small counts].

### The four counts of a turn
Each finished turn is in exactly one. **Unread**: its decision read gave nothing or threw. **Failed**: it had a decision, but its look at the snow threw or the write did not complete, including when only an older waiting record failed. **Nothing to record**: neither it nor any waiting record had anything to write. **Committed**: everything waiting was written, so a turn with nothing of its own counts here if it wrote an older record. The 90% mark therefore means "left nothing unwritten", not "wrote something of its own".

### Sentences no longer true
- `CONTRIBUTING.md`, Rider minds: "Its intent passes to the next record." Now at most twelve times, then dropped and counted. The strikes pass on too, which it does not say.
- Record 0060: "`scripts/relate/minds-runner.mjs` has the same defaults." It has none; they are `MIND`.
- Record 0060, incomplete: the paragraph on dropped records names only strikes; the intent now follows the same rule.
- Record 0060, out of date: "794 of 800 heats of the built graph" matching the stand-in, and the stand-in's effect figures, were raced with the old view rule.
- M6 makes nothing untrue.

### Known gap
`seen` in `perceive()`, which feeds feelings, is still judged at the turn, as you ruled.

## 5. Not verified
- Nothing in a browser: no frame check, e2e, real worker delay or Battery saver on a device. `pnpm perf` and coverage were not run.
- M4 effect on courses other than Rising Wolf, or on falls at two turns a second.
- Frozen policies, silent and tape checks were not repeated on 8152072, whose only source change is a comment.
- Test times alone: mind-defaults 4.3 s; mind-trees 178 s, against 147 s at START (that run overlapped the start of the full suite). `scripts/test-shards.mjs` has no entry for mind-trees or minds-equal: the join fixer should add them.

## 6. For the orchestrator
- A second verifier should look first at `notePlace` in `minds.js`: it relies on the drive asking for holds every tick, before riders move. No test covers the game's steps of 1/90 or 1/120 s.
- For M6, you may want to ask the maintainer whether "caused 6 -> 0" is worth having without a proven drop in falls. By the agreed rule it is not adopted.
- No held-out seed and no pursuit start was raced. Seeds used: 1-100, my block, and 21120/21121 for M4 only.


---

## Earlier message of the same fixer (M4 figures)

p1-mind: M4 figures (run by me; Rising Wolf, START 552342d against 3649911; the later 8152072 is comment and test only).
Count, 100 heats a side (seeds 22351-22375, rules 2+3, unpaced+30): unseen lessons 60 of 1736 -> 0 of 1784 at 5 turns/s, 123 of 1828 -> 0 of 1890 at 2; seen but not learned 40 -> 0 and 93 -> 0; holds on unseen lessons 58 -> 0 and 102 -> 0.
Falls a heat, on minus off, tuning seeds 1-100, both rules, bootstrap over seeds: unpaced -1.07 [-1.39, -0.74] -> -0.97 [-1.29, -0.66]; at 30 -1.12 [-1.45, -0.80] -> -1.02 [-1.35, -0.69]. The effect is 0.095 falls a heat smaller at both pacings (after minus before [-0.03, 0.22] unpaced, [-0.01, 0.21] at 30: not clear of zero).
After, mind over control: falls 0.919 unpaced, 0.918 at 30; overtakes 0.999 and 0.995. Control and off: no seed differs before/after in all 4 cells.
8152072 tests and documents what is let go together: with a worker, a good strike of the same turn as an intent that cannot be written goes with it, a later one stays. I did not cure that, because the worker does not say which part failed. M6 is being evaluated.
