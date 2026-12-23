## 1. Outcome

Verdict: blockers found
- The feature works. On Rising Wolf, learned trees lower falls by about one a heat, unpaced and at 30 frames, with both intervals well below zero [run].
- Garden Wall shows a small gain that is clear only unpaced. Numa Woods and Logan Pass race identically on and off [run].
- Frozen policies did not move: 0 of 480 heats differ in my script, 0 of 911 in the repository's tool [run].
- Blocker O1: `compare.mjs` and `measure-plan.mjs` both refuse the registered on-against-off arm.
- Blocker O2: the guide and ADRs 0054 and 0055 describe steering that is now off, and nothing documents learned trees.
- No falls or overtakes ratio of mine is past a mark.

## 2. What changed

Nothing. Reviewed `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a` (`git rev-parse HEAD`). `git status --short` is empty. Both scratch worktrees are removed.

## 3. What I ran

**Design, written before racing any seed of my block.**
- 8 riders, normal difficulty, mass start, fresh minds; rules 2 and 3; unpaced and 30.
- Rising Wolf on seeds 21501-21700 (200). Garden Wall, Numa Woods and Logan Pass on 21501-21600 (100 each).
- Arms: control; on (`runMindHeat` defaults); off (`knows: 'none'`); and jolt (on, with rider 1 moved 0.05 m sideways at the start, unpaced only) to show chance.
- Primary figure: Rising Wolf falls, on minus off, rules 2 and 3 together, reported at 100 and 200 seeds.
- No change was made after the first result. Total: 6,000 heats.

**Bootstrap.** Resample seeds with replacement 20,000 times and take the 2.5% and 97.5% points of the recomputed statistic. For the pooled figure, one seed's value is the mean of its rules 2 and rules 3 differences, so both stay together. For ratios, each draw is mean(on)/mean(control).

**Other runs**
- Own frozen-policy script: `baseline` and `v2` under rules 2, `v3` under 3 and 1b. Six courses (Logan Pass, Rising Wolf, Garden Wall, Numa Woods, Iceberg Lake, Mount Brown), seeds 1-20. It compares every event, split and rider record of `53fa118` with `origin/main` `c73508c`, which is also the merge base: 480 heats, 459,918 events, 0 differ.
- `frozen-policies.mjs --compare <main> --jobs 3`: "911 heats compared on 14 courses, 0 differ", exit 0.
- Mutation: follower gain `0.6` to `0.6001` in `src/rivals/policy.js:369`, Rising Wolf only: "66 heats compared, 47 differ", exit 1.
- `node --test tests/golden-heats.test.js tests/golden-trace.test.js`: 11 pass, 0 fail. `tests/intent.test.js tests/mind-holds.test.js`: 69 pass, 0 fail. These ran beside other jobs.

## 4. Findings

### O1, blocker: the tools cannot race the registered learned-trees comparison
- **Where:** `scripts/relate/comparison-plan.mjs:115-117`; `checkPlan` in `scripts/relate/measure-plan.mjs`.
- **What is wrong:** `--ablate trunks` is refused without `--candidate on`. That flag swaps the built mind for the stand-in, and `measure-plan.mjs` does not know it. So the hard mark "learned trees on against off" cannot be raced with the built mind, on a runner or by plan. This breaks criterion 5.
- **How I showed it:**
```
node scripts/relate/compare.mjs --courses rising-wolf --seed-start 1 --seeds 1 --rules 2 --ablate trunks,placebo
  Error: --ablate trunks requires --candidate on
```
Calling `checkPlan` on a tuning plan with `ablate: ['trunks']` gives the same error. Adding `flags: {candidate: 'on'}` gives "flags has an unknown key: candidate".
- **What would settle it:** an arm that is the built mind with `knows: 'none'`, accepted by both tools, with a test that it equals `runMindHeat(..., { knows: 'none' })`.

### O2, blocker: the guide and records describe a mind the game no longer opens
- **Where:** `docs/adr/ADR/0054.md:40`, `docs/adr/ADR/0055.md:32,42`, `CONTRIBUTING.md:81`. All three files are edited by this pull request.
- **What is wrong:** they say in the present tense that a rider plans a route with Dijkstra once a second and follows it, picks moves by payoff, and refuses a fork after a trial. `src/relate/minds.js:264-268` sets `routes`, `payoffs`, `trials`, `hazards` and `veto` to false, and the `openMinds` call in `src/main.js:1410` overrides none of them. Neither the guides nor ADRs 0051-0059 mention struck trees, holds or these defaults. This is a false statement in a guide or record.
- **How I showed it:** in 400 Rising Wolf heats of the built mind (seeds 21501-21600, both rules, both pacings), the intents by reason were recover 7,728, rule 7,676, held 3,757, respect 882, grudge 440. There were none for `map`, `payoff`, `piste` or `hazard`, and no route, ranking or trial statement was called. To repeat, count `heat.intents` by `reason` and list `field.stats.calls` in the script of `review-common.md`. `grep -niE "struck|trunk" CONTRIBUTING.md AGENTS.md docs/adr/ADR/005[1-9].md` finds nothing about it.
- **What would settle it:** say in those places that these parts are off by default and which option turns each on, and describe learned trees in a record and in "Rider minds".

### O3, should fix: three arms switch off what is already off
- **Where:** `SWITCHES` in `scripts/relate/comparison-plan.mjs`; `CONTRIBUTING.md:95`.
- **What is wrong:** without `--candidate`, the arms `map`, `payoffs` and `what-if` set options to the value they already have. They race the same heat again and report a difference of zero, which reads as "no effect". The guide says each switches off a decision, and `checkPlan` accepts them for a held-out plan.
- **How I showed it:** `node scripts/relate/compare.mjs --courses rising-wolf --seed-start 3 --seeds 2 --rules 2 --ablate map,payoffs,what-if --save-baseline f.json --json`. In `f.json` every field of the three arms equals `mind` on both seeds (timing fields left out).
- **What would settle it:** refuse an arm equal to the built mind, as the tool already does for the candidate, or turn these into arms that switch the part on.

### O4, note: some avoided trees lead straight to the next one
On Rising Wolf (200 seeds, four cells) riders took 7,582 holds. A strike counts when the same rider hits within 4 m along and 3 m across of the held tree.

| | strikes at the held tree |
| --- | --- |
| off only | 1,391 |
| on only | 215 |
| both | 250 |
| neither | 5,726 |

This is counted only where the learning rider held, so it describes behaviour and is not an effect size. Heats 1 and 2 below show a rider clearing the tree at 1,129 m and hitting the one at 1,146 m.

### O5, note: Numa Woods under rules 2 is the cell to watch
Its falls ratio is 1.025 unpaced [0.942, 1.104]. If that is the true value, 400 seeds would miss 1.05 about one time in ten; if the truth is 1.00, almost never [inferred]. Learned trees play no part, because on and off are equal there.

### Feature effect: on minus off, a heat, 95% interval

| Course, rules, pacing | Seeds | Falls | Falls at trees | Overtakes/km | Mean finish, s |
| --- | --- | --- | --- | --- | --- |
| Rising Wolf 2 unpaced | 200 | -1.16 [-1.46, -0.86] | -1.16 [-1.45, -0.87] | 0.05 [-0.43, 0.53] | -0.25 [-0.39, -0.12] |
| Rising Wolf 3 unpaced | 200 | -1.13 [-1.40, -0.86] | -1.18 [-1.45, -0.93] | 0.39 [-0.01, 0.80] | -0.31 [-0.43, -0.19] |
| Rising Wolf 2 at 30 | 200 | -0.96 [-1.29, -0.63] | -0.97 [-1.30, -0.66] | 0.11 [-0.37, 0.59] | -0.28 [-0.42, -0.15] |
| Rising Wolf 3 at 30 | 200 | -1.02 [-1.30, -0.76] | -1.07 [-1.33, -0.81] | 0.10 [-0.28, 0.48] | -0.22 [-0.34, -0.11] |
| Garden Wall 2 unpaced | 100 | -0.13 [-0.27, 0.00] | -0.13 [-0.25, -0.02] | -0.24 [-0.52, -0.01] | -0.05 [-0.19, 0.08] |
| Garden Wall 3 unpaced | 100 | -0.12 [-0.27, 0.02] | -0.09 [-0.21, 0.02] | 0.03 [-0.16, 0.23] | 0.00 [-0.12, 0.12] |
| Garden Wall 2 at 30 | 100 | -0.10 [-0.26, 0.04] | -0.15 [-0.28, -0.03] | -0.01 [-0.24, 0.22] | -0.10 [-0.23, 0.03] |
| Garden Wall 3 at 30 | 100 | -0.07 [-0.18, 0.04] | -0.05 [-0.15, 0.05] | 0.06 [-0.21, 0.33] | -0.02 [-0.12, 0.07] |
| Numa Woods, Logan Pass, all cells | 100 | 0 | 0 | 0 | 0 |

**Registered figure** (Rising Wolf falls, rules 2 and 3 together):
- First 100 seeds, 200 heats an arm: unpaced -1.04 [-1.34, -0.75]; at 30, -0.94 [-1.27, -0.61].
- All 200 seeds: unpaced -1.14 [-1.35, -0.94]; at 30, -0.99 [-1.21, -0.78].
- The registered run is very likely to pass [inferred].

Garden Wall pooled falls: unpaced -0.13 [-0.23, -0.02]; at 30, -0.09 [-0.18, 0.01].

**Places.** Rising Wolf riders that held (1,078 to 1,153 a cell) gained 0.03 to 0.07 of a place and finished 0.30 to 0.43 s sooner. The finish intervals all exclude zero; the place interval at rules 3, 30 frames does not.

**What a player would notice.** About one fall fewer in 12.5 across the field. Falls were fewer in 462 of 800 paired heats, equal in 184 and more in 154. The 0.05 m jolt alone changes a heat's falls by about 3 (root mean square), so one heat does not show the gain. A single rider going round a tree is visible.

### Marks: on over control

| Cell | Heats an arm | Falls ratio | Overtakes ratio |
| --- | --- | --- | --- |
| Rising Wolf 2 unpaced | 200 | 0.901 [0.875, 0.927] | 0.998 [0.981, 1.016] |
| Rising Wolf 3 unpaced | 200 | 0.902 [0.878, 0.926] | 1.020 [1.005, 1.036] |
| Rising Wolf 2 at 30 | 200 | 0.900 [0.873, 0.926] | 0.997 [0.979, 1.013] |
| Rising Wolf 3 at 30 | 200 | 0.917 [0.895, 0.939] | 1.003 [0.989, 1.017] |
| Garden Wall 2 unpaced | 100 | 0.969 [0.898, 1.047] | 0.981 [0.957, 1.003] |
| Garden Wall 3 unpaced | 100 | 0.997 [0.936, 1.063] | 0.991 [0.970, 1.010] |
| Garden Wall 2 at 30 | 100 | 0.980 [0.924, 1.042] | 0.996 [0.976, 1.018] |
| Garden Wall 3 at 30 | 100 | 0.992 [0.932, 1.055] | 1.001 [0.982, 1.018] |
| Numa Woods 2 unpaced | 100 | 1.025 [0.942, 1.104] | 1.006 [0.988, 1.023] |
| Numa Woods 3 unpaced | 100 | 0.978 [0.943, 1.008] | 1.005 [0.991, 1.020] |
| Numa Woods 2 at 30 | 100 | 1.025 [0.989, 1.069] | 1.003 [0.988, 1.018] |
| Numa Woods 3 at 30 | 100 | 0.981 [0.950, 1.008] | 0.997 [0.985, 1.006] |
| Logan Pass, four cells | 100 | 0.995 to 1.002 | 0.996 to 1.000 |

Control tree falls a heat: Rising Wolf 10.2 to 10.4, Garden Wall 1.7 to 1.9, Numa Woods 0.01, Logan Pass 0.

### Single heats
"Parted" is the first tick at which anything in the field differed between on and off.

1. Rising Wolf, rules 2, unpaced, 21501, rider-12, tree at 1,129 m struck by rider-06 at 51.25 s. Hold from 51.77 s, 71 m out. Parted at 54.70 s, 13 m before the tree. On passed 2.1 m clear, then hit the tree at 1,146 m. Off hit both. Finish 93.63 s against 93.67.
2. Rising Wolf, rules 3, unpaced, 21503, rider-10, same place. Hold 3 m out; parted at 60.67 s, 0.1 s before the tree. On cleared it at 1.73 m, then hit 1,146 m. Off hit both. Finish 105.98 against 106.88.
3. Rising Wolf, rules 2, 30, 21502, rider-02. Parted at 50.17 s, 19 m before. On passed 2.1 m clear with no fall; off fell at 50.75 s. On still finished later, 93.38 against 88.30.
4. Rising Wolf, rules 3, 30, 21504, rider-02. Parted at 60.23 s, 0.8 s before. On passed clear; off fell at 61.07 s and struck again at 62.97 s. Finish 108.62 against 115.03.
5. Garden Wall, rules 3, 30, 21522, rider-05. Parted at 73.35 s, 0.7 s before. On passed 2.0 m clear; off fell at 74.03 s. Finish 118.60 against 121.92.
6. No help: Rising Wolf, rules 2, unpaced, 21510, rider-09. Hold only 5 m out; on fell at 79.60 s, off at 79.92 s. The heats had parted at 47.62 s.
7. No help: Garden Wall, rules 3, unpaced, 21516, rider-10. The hold came 2 m past the tree; both arms fell at 76.22 s.

### Checks that held
- All riders finished in all 6,000 heats, with no late, skipped, missed or failed turn and no dropped record.
- 60 frames equals unpaced: 40 of 40 heats, in events and intents (four courses, both rules, seeds 21501-21505).
- 30 differs from unpaced: on Rising Wolf only 5 of 400 heats are equal.
- Where nobody struck a tree in the off heat, on and off are equal event for event (every such heat).
- My harness agrees with `compare.mjs` on falls and finishes to its 1 ms rounding, for control and mind (8 heats each, rules 3, both pacings).
- The control has no pacing input in the tool. Its rows matched mine in both pacing runs, with another arm raced beside it.
- No golden fixture, baked line or pack is in the diff.
- `placebo` is a weak chance arm, as documented: it changed 10 of 40 heats.

## 5. Not verified

- The other ten courses' on-against-off effect, and 60 frames beyond those 40 heats.
- That the built graph equals the stand-in, browser frame and memory marks, and the full `pnpm test`.
- Tape replay without Relate and a silent mind, beyond the existing tests in `tests/intent.test.js`.
- Why the mind with learning off falls slightly less than the control on Rising Wolf, rules 2, 30 frames: -0.30 [-0.50, -0.12]. It may be chance among many cells.

## 6. For the orchestrator

- I raced with my own script because of O1, so my figures do not depend on `compare.mjs`.
- I graded O2 a blocker because `review-common.md` lists a false statement in a guide or record as one. The code itself matches criterion 2.
- The tools reviewer should look at O1 and O3 together.
- Seeds raced: 21501-21700, and tuning seeds 1-20. None at 100001 or above.


---

## Addendum sent by the same reviewer a minute later

Addendum to my outcomes report on #432, answering your note on `placebo`. I read the note only after sending the report. No figure or grade changes.

- **What my figures rest on:** none rests on `placebo`. The intervals are paired bootstraps over seeds. My separate measure of chance is the jolt arm: the built mind with rider 1 moved 0.05 m sideways at the start, unpaced only.
- **Placebo claim, checked by racing [run]:** I raced on against placebo on tuning seeds 1-10, Rising Wolf and Garden Wall, rules 2 and 3, unpaced: 40 pairs. The race changed in 10 of 40 and the number of falls in 3 of 40. So the arm is not inert, but a quiet placebo says little about how far chance can move a heat. I did not trace which draws cause the changes.
- **Jolt, for comparison [run]:** on Rising Wolf (200 seeds a rule set) it changes a heat's falls by about 3 (root mean square), with a mean change of 0.10 [-0.31, 0.52] under rules 2 and -0.06 [-0.48, 0.38] under rules 3. On minus off is -1.16 and -1.13 there.
- **Not done:** I did not race your redraw of the riders' random streams from the first action. The jolt starts at the gate, so it does not test whether the off arm was lucky after the two heats part. The off arm's falls are close to the control's on Rising Wolf (ratio 0.976 to 1.000 over the four cells), which gives no sign of an unlucky off arm.
