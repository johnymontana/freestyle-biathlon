**Verdict: FAIL, on one small blocker in the candidate's arms (B1). `exp-built-1` can start before it is fixed: the plan does not use the candidate.**

Commit 42ec11de5ceced7bfb43be65942e88cbd4a549e1, BASE 53fa118c. Node 22.24.0 unless said otherwise. 4 cores.

- The graph and the stand-in race the same heats. On my own seeds 20 of 20 pairs have equal events and finishes. Intents were compared in full in the four pairs I dumped, and are equal.
- `--candidate on --payoffs off` races BASE's heats exactly.
- The off side (`--ablate trunks`) races and changes `knows` alone.
- The throw in the measures cannot stop the plan's `mind` and `knows-marks` columns on Rising Wolf. I raced all 800 of those heats: the largest view held 8 strikes (it throws at 11), 4 trunks (6) and 62 edges (300).
- Not right: with the candidate, `map`, `what-if` and `knowledge` still race the mind column twice, while the usage text says such arms are refused. No test covers how `compare.mjs` wires up its arms.

[run] = I ran it, [read] = read in code, [inferred] = reasoned.

## Requirements

| | State | How shown |
|---|---|---|
| R1 | built | Header prints knows saw, teach strikes, five others off. Falls and tree falls equal the `exp-built-0` artifacts in 400 of 400 Rising Wolf heats [run] |
| R2, R3 | built | Options printed, arms raced [run]. `placebo`: see N1 |
| R4 | built | Unit test; options read [run] |
| R5 | built for the built mind; **not for the candidate** (B1). `trunks,knows-own` together: S1 | [run] |
| R6 | built | All four refused on the built mind, each changes a heat with `--mind present` [run] |
| R7 | in part (not graded) | Header names all. JSON lacks `routes, payoffs, trials, hazards, veto` for the built mind, and `routes, trials, hazards, veto` for the candidate [run] |
| R8, R9 | built, with `--payoffs off` | Item 3 [run] |
| R10 | built | Test, two mutations caught |
| R11, R12, R14 | built | Recounted by my own script on 4 heats, all equal [run] |
| R13 | built | Asserted per rider in the test [run] |
| R15 | built | [read] |
| R16-R18 | built | 32 of 32 pass; only `heat` and `trunk` are left out of the intents |
| R19, R20 | built | The stand-in was changed, not the graph. 794 of 800 recounted by me from the artifacts: equal. The six: Rising Wolf rules 2 unpaced seeds 45, 75, 100; rules 2 at 30 seeds 37, 99; Garden Wall rules 2 at 30 seed 77 [run] |
| R21 | not needed | no pair differs |
| R22 | built | Also my own: `present` equals c323f62 in 4 more heats (events, finishes, intents); a tape replayed in a second process that cannot load Relate, 1021 events equal [run] |
| R23 | built | Garden Wall rules 3 seed 4 has no holds (2 pairs prove little; disclosed). The other 18 have 2 to 29 |
| R24 | **not built** | Item 6 |
| R25 | built | Logan Pass, Lake McDonald, Numa Woods: `trunks` finishes equal `mind` in every heat of my cells [run] |
| R26 | built | grep and reading |
| R27-R29 | built | Item 5; `experiment-plan.mjs` unchanged |
| R30 | built | `checkPlan` accepts the columns with `ablate: []` [run] |
| R31, R32 | built | Report states the flags. Its proof D figures for Rising Wolf seed 1 (9, 1, 10/9, 7) equal mine at rules 2, 30; it does not state that pacing |
| R33 | built | See "What I ran" |
| R34, R39 | held | `git diff --stat BASE HEAD -- src docs tests/fixtures .github package.json` prints nothing |
| R35 | held | No assertion weakened. Tests per file, BASE to HEAD: comparison-plan 7 to 14, experiment-plan 16 to 17, mind-measures 10 to 14, holds 28 to 29, split-field 14 to 14 |
| R36, R37 | held | [read] |
| R38 | built | `gossip.mjs --seeds 1` prints the same as 145d453e; BASE differs [run] |

Review faults: **T6** cured (BASE exits 1, HEAD races). **T7** cured (BASE's unequal pairs not re-raced by me). **T8** cured for the built mind (at BASE all four arms equalled `mind`, 1 heat). **T9** cured in part (B1). **T10** in part. **L1** confirmed, and `knowledge` too. **L2** confirmed. **L3** item 1. **L4** the report says so. **L5** corrected, not loosened.

## Findings

**B1, blocker. The candidate accepts arms that change nothing, and the usage text says it refuses them.** `scripts/relate/comparison-plan.mjs:224` (the `same` table) and `compare.mjs:42` ("An arm equal to the candidate as flagged is refused"; the sentence was already there at BASE).
- Evidence [run]: `compare.mjs --candidate on --ablate map,what-if,knowledge --courses rising-wolf --seed-start 3 --seeds 1 --rules 2 --save-baseline F`: all three rows equal `mind` in every field. Numa Woods seed 2: the same.
- Graded blocker because T9 is one in the brief, your ruling asks for the refusal, and the sentence is false. The builder disclosed `map` and `what-if`, not `knowledge` or the splits.
- Fix: in `aroundCandidate`, refuse `map`, `knowledge` and `what-if` with the `OFF_ALREADY` message, for `--split` too, and refuse `--split payoffs` under `--payoffs off`. Add a test.

**S1, should fix. Two columns of one run can be the same heats.** `--ablate trunks,knows-own` (and `--split`) on the built mind is accepted. Equal in 10 of 10 heats [run]. Fix: refuse the pair, as `entry` with `entry-off` is.

**S2, should fix. No test sees whether `compare.mjs` races the arms it names.** Each of these passes `tests/split-field.test.js`, the only test that runs the tool [run]:
- every arm raced as `arms.mind` (line 384);
- graphs never read (line 294);
- `decided` dropped (line 186);
- the header always saying "on".

This test passes at HEAD in 15 s and fails on each of the four [run]: run `compare.mjs --courses rising-wolf --seed-start 3 --seeds 1 --rules 2 --ablate trunks,knows-marks --save-baseline F`, then assert
- the output matches `/mind built \(knows saw, teach strikes, routes off, .*payoffs off\)/`;
- `mind.decided.length` and `mind.trunksKnown.saw` are above 0;
- `trunks.decided` and `trunks.trunksKnown` are null;
- `knows-marks.trunksKnown.mark` is above 0;
- `trunks.finishes` differs from `mind.finishes`.

**S3, should fix before the held-out run. `trunksIn` throws away a whole job** (`mind-measures.mjs:170`). Item 1.

**S4, should fix. No entry in `scripts/test-shards.mjs`.** Item 6. Disclosed.

**N1, note. `placebo` is almost no noise floor for the built mind.** It equalled `mind` in 8 of 10 built-mind heats; with `--mind present` it differed in 2 of 2 [run]. With payoffs off the per-turn draw decides nothing; only the scouted beliefs still vary [read]. A placebo interval near zero here does not show that chance is small. Say so in the usage text.

**N2, note.** The committed `experiment-plan.json` (`exp-arms-1`) names the four old arms, so racing it again needs `"mind": "present"`.

## Your six items

**1. The throw. The experiment can start.** Largest count in any one view, all with `records.failed` 0 [run]:

| Heats | trunks (throws at 6) | strikes (11) | edges (300) |
|---|---|---|---|
| Rising Wolf, seeds 1-100, rules 2 and 3, unpaced and 30, `mind` (400) | 4 | 6 | 61 |
| the same, `knows-marks` (400) | 4 | **8** | 62 |
| the same, `teach-falls`, unpaced only (200) | not tabulated | 5 | not tabulated |
| Rising Wolf, my seeds 20931-20960, unpaced, mind and marks (120) | 4 | 6 | 60 |
| Garden Wall, 20931-20940 (40) | 1 | 2 | 49 |
| Mount Brown, 20931-20940 (40) | 1 | 2 | 47 |
| Josephine Bowl, 20931-20940 (40) | 1 | 2 | 50 |
| Iceberg Lake, 20931-20940 (40) | 2 | 2 | 46 |
| Numa Woods, Logan Pass, Lake McDonald, 20931-20933 (36) | 0 | 0 | not tabulated |

- **Trunks:** no course can reach the limit. The most trees on the piste in one of the fixed 80 m views is 4 (Rising Wolf, Iceberg Lake), over all 14 courses.
- **Strikes:** nothing rules out 11, but it is rare. In the 400 marks heats the largest view held 6 strikes in 8 heats, 7 in 4 and 8 in 1. The whole field struck trees at most 8 times in one view.
- The plan's `mind` and `marks` columns on Rising Wolf are settled, as heats repeat exactly. Not raced: `teach-falls` at 30, and most of Garden Wall's seeds; I expect no throw there [inferred].
- **When it is passed** (limit lowered to 4 in a scratch copy) [run]: the worker's error ends the main process with exit 1. `report.json` is empty and no baseline is written, so every finished course and seed is lost. The message is "more in the graph of rider-12 at station 112 than one view shows": no course, no seed. On GitHub that cell uploads nothing [read].
- **Sound fix:** read the graph with a named statement without a LIMIT, for example `MATCH (:Self)-[k:LEARNED]->(s:Strike)-[:AT]->(p:Trunk) RETURN p.key, p.d, p.x, s.seq, k.how, k.t ORDER BY p.d, s.seq`. I used it beside `graph.mind` in every heat above and the counts agreed. At the least, name the course and seed in the error.
- **Under `src/`:** what a rider decides from (`mind.turnAhead`) has no such limit. Only the debug view uses `graph.mind`; past the limit it silently draws the first 6 trunks and latest 11 strikes. No race effect [read].

**2. Arms that change nothing.** `map` and `what-if` confirmed equal (B1). Every arm of each mind raced on Rising Wolf seed 3 and Numa Woods seed 2, rules 2, unpaced [run]:
- Candidate, always equal to `mind`: `map`, `what-if`, `knowledge`; the splits of those three; `--split payoffs` under `--payoffs off`; `repeat` by design.
- Candidate, equal to each other: `trunks` = `knows-own` (the usage text says to leave it out). `entry` with `entry-off` is refused.
- Built mind: `trunks` = `knows-own`, as arms and as splits. `repeat` by design. `placebo` mostly (N1).
- Present mind: none but `repeat`.
- By chance or course, not by design: where no tree is struck, every built arm but `present` (and at times `placebo`) equals `mind`.

**3. The old rows.**
- Default: the flag says `on` on both sides. At BASE no arm passed it on, so payoffs were really **off**. At HEAD they are **on**.
- A plain `--candidate on` does **not** race the same heats: 6 of 6 differ. Example, Rising Wolf rules 2 at 30 seed 20938: overtakes/km 28.9 at BASE, 40.0 at HEAD.
- BASE's default equals HEAD with `--payoffs off` in 6 of 6 heats by events, finishes and intents, and in one `compare.mjs` cell with 0 fields different.
- With `--payoffs off` on both sides: 4 cells (Rising Wolf and Numa Woods, rules 2 and 3, at 30, arms `trunks,entry-clear,knows-marks`) and 2 more (`knows-heard,late-off,entry-chase,hazards` under marks and strikes): 0 fields differ but the new `decided`.
- **No saved figure depends on it.** The `--candidate on` experiments ran on code from before piece F, where the flag worked. `exp-holds-1` had payoffs on; `exp-holds-2`, `exp-entry-1` and `-2`, both censuses and `exp-verify-quiet-1` set `payoffs: off` [read from their branches]. `exp-built-0` had no candidate.
- `trials` was on then and is off now. In 5 of 5 heats (Rising Wolf and Garden Wall, flags of `exp-holds-2`, tuning seeds 11-14) HEAD repeats 145d453e exactly [run].

**4. The judging tools.** `compare.mjs --seeds 2 --seed-start 1 --rules 2|3 --fps unpaced --courses rising-wolf --learning off --save-baseline … --json`. For `marks.mjs` I relabelled the seeds in a scratch copy as a registered block; no held-out seed was raced.
- `marks.mjs`, exit 2: `No verdict: built-t-r2-unpaced-100001-off raced --candidate off, not left out as its plan says`. With that key removed it stops in turn at `--mind built`, `--knows saw`, `--teach strikes`. With all four removed it prints its tables.
- Smallest cure: add `candidate: 'off', mind: 'built', knows: 'saw', teach: 'strikes'` to `DEFAULTS` in `measure-plan.mjs:37` [inferred from the removal].
- `measure-plan.mjs` reads plans, not result files. `checkPlan` accepts the built form, and `trunks`, `knows-marks`, `present`. It refuses the flags `mind` and `knows` ("flags has an unknown key: mind").
- It **still accepts `map,what-if`**, which `compare.mjs` then refuses, so a held-out block could be registered and its job fail. Cure: pass `mind: 'built'` to `comparisonArms` and `splitArms` there.

**5. The plan.** Accepted: 8 jobs, `exp-built-1-r2-unpaced-1` to `exp-built-1-r3-30-51`.
- Refused as they should be: a block past 100; seeds, exponents and hex in `knows`, `teach`, `mind`; arms with a space, a semicolon or `$(…)`; `seed-start` and `seed-list` flags; 30 cells; 101 seeds.
- Time: one seed of the r3-30 cell took 116 s, 131 s CPU. Three seeds of r2-30 on 3 workers took 120 s, so about 33 min for 50 seeds here. From GitHub's own job times (`exp-built-0` up to 9.4 min, `exp-holds-2` up to 34 min for 700 mind heats) I estimate 47 to 60 min: under 90, though above the builder's upper figure of 48.
- Every arm changes something in the mind column. Heats that differ from `mind` on Rising Wolf: `knows-marks` 399 of 400; `teach-falls` 110 of 200 (Garden Wall 2 of 60); `trunks` in all 4 heats of my cells; `present` in all 20 heats of my cells. On Logan Pass and Lake McDonald only `present` can differ. `teach-falls` is the weak arm.

**6. The new test.** Alone: 73 s wall, 278 s CPU (Node 24: 81 s, 303 s). Under coverage: 115 s wall, 446 s CPU. This machine runs `mind-loop` in 54 s (table 57) and `split-field` in 66 s (table 70). The entry `'minds-equal.test.js': [100, 130]` is sound. With the table of `claude/relate-prefix`: four unit shards of at most 288 s, nine coverage shards of at most 275 s, both under the 300 s warning. **Nine hold it.** Unlisted, it lands in a coverage shard already at 258 s.

## Mutations

- **Survived and matter:** the four of S2.
- **Survived, harmless:** `mind` dropped from `baselineKey` (the other fields still tell the minds apart); `onDone` before the turns stop; `gossip.mjs` without `PRESENT` (no test runs it).
- **Caught by `minds-equal`** (seeds cut to 3 and 23): `news()` empty; trunk 1 m off; rows usable a turn early (through the test's `late: false`); graph never asked ahead; marks treated as `down`; built mind teaching by falls; `asRaced` as default; both sides learning nothing; rows given on a fork; `present` without veto.
- **Caught by `holds`:** first trunk and not the nearest. `minds-equal` alone misses it.
- **Caught by the unit tests:** `present` without trials; `trunks` also changing payoffs; both refusals removed; `knows` and `teach` dropped from the key; `asRaced` dropped; candidate payoffs always on; candidate also learning from the graph; `decided` at every turn, and at the last; `knownTreeFalls` ignoring when; `since` 0; `trunksIn` stopping after one view, taking the least sure way, limits doubled.

## Equality on fresh seeds

20 pairs, seeds 20931-20934: Rising Wolf and Garden Wall under both rules and pacings, four at `marks` (one on Mount Brown), one each on Mount Brown, Josephine Bowl, Iceberg Lake and Numa Woods. 12 pairs had holds, 1 to 32 each. No effect size was claimed, so I tested none.

Known in time: the code takes the tick of the first intent that carried the hold, and asks whether the trunk was then more than 60 m ahead.

## What I ran

- `pnpm test`: 2048 tests, 2046 pass, 0 fail, 1 skipped, 1 todo (relate#2165), 17 m 49 s.
- `pnpm format:check`, `pnpm build`, `pnpm offline` pass; `distribution` 8 of 8.
- `frozen-policies.mjs --compare BASE`: 911 heats on 14 courses, 0 differ.
- The checkout is clean, scratch worktrees removed, nothing pushed or posted. No held-out seed and no pursuit start raced.

## Known open, not graded

- **T1** holds, wider by `mind`, `knows`, `teach`.
- **T6, rest:** holds [read].
- **T8, rest:** holds. The list in `dispatchPlan` is refused when `compare.mjs` reads it, so every job started by hand would fail [run on the arm list].
- **T11** holds [read]. **T12** holds: `start: pursuit` passes the gate [run].
- **T13:** `--learning on` now stops at once ("needs a mind field with cross-heat learning support"), so it can produce no result [run].
- **Piece F's faults:** `records.failed` was 0 in all 1,016 heats of the limits census and in the 40 heats of my equality pairs. I did not look into them further.

## Not verified

- Any time on a GitHub runner; coverage under Node 24.
- `knows-down` in an equality pair.
- `teach-falls` at 30 against the limits; Garden Wall beyond 10 of my seeds and 30 tuning seeds.
- T7's unequal pairs at BASE.
- `pnpm size` (nothing shipped changed), e2e and browser tests.
- The cure for `marks.mjs` as an edit.

## For the orchestrator

- I graded B1 a blocker by the letter of `verify.md`. If you hold the candidate to be retired, it is a should fix.
- Start `exp-built-1` when you like. Do S3 before the held-out run.
