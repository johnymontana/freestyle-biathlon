Verdict: PASS. No blocker, no should-fix, 5 notes.

HEAD a515fe848555a2ff7e85abe77ce7e1767723554a, BASE 552342d9358611a5bfba738f60c17f5e410f4122 (merge-base prints BASE). Every figure below is [run] by me unless marked [read] or [inferred]. Node 22.24.0, 4 cores.

# 1. In short
- M4 holds. My own audit finds 0 unseen holds and 0 missed strikes in 448 minded heats at HEAD. On 96 matching heats at BASE it finds 28 unseen holds and 25 missed strikes.
- THE EFFECT IS STILL THERE. Rising Wolf, 100 fresh seeds, rules 2 and 3 pooled, falls a heat, on minus off: unpaced -1.39 [-1.69, -1.10]; at 30, -1.24 [-1.55, -0.92]. The upper end is below zero at both pacings.
- M5 holds. All 13 faults I put in were caught, S4 (`knows` 'marks' or 'down') among them.
- Frozen policies: 911 heats on 14 courses, 0 differ. Full `pnpm test`: 2058 pass, 0 fail.
- All JavaScript is 579.2 of 581.6 KiB (BASE 578.8), so 2.4 KiB is left.

# 2. Requirements

## M5
| Requirement | State | How I know |
|---|---|---|
| Defaults once, frozen, exported | built | `MIND` in src/relate/minds.js. `luck` joins it [read]; mutations |
| openMinds and the built arm take them from MIND; the runner names none but `trunks`/`entry` = null | built | [read]; mutations |
| A test fails if any of the three departs | built | tests/mind-defaults.test.js, 5 pass, 4 s alone |
| Text test of the game's openMinds call | built | refuses a named option and a spread |
| `--map off` still works, with a test | built | mutation "spread MIND whole": 2 fail |
| `LEFT_OFF` and `PRESENT` stay literal; `BUILT_FLAGS` keeps its shape | built | [read] |

## M4
| Requirement | State | How I know |
|---|---|---|
| View judged at the strike's tick, or at the fall's | built | audit, section 3 |
| Own strikes always known | built | 0 of the riders' own piste strikes missed |
| Levels `down` and `marks` still judged at the turn; `seen` untouched | built | [read]; minds-equal pins the `present` digests |
| No silent fallback; events before the mind opened not learned by sight | built | two mutations, each caught |
| A failed turn is judged by its own tick later | built | mutation caught |
| Stand-in changed too; `asRaced` keeps the old rule | built | 4 `candidate` heats (seeds 22462-22463, rules 2 and 3, at 30) have the same events and intents at BASE and HEAD |
| Off arm unchanged | built | 4 `knows: 'none'` heats, same seeds: identical at BASE and HEAD |
| Fixer's tests 1 to 5 exist, at rates 5 and 2 | built | mind-trees.test.js, 22 pass |
| Reviewer's cases, seeds 21121 and 21120, rules 3, at 30 | fixed | one wrong hold each at BASE, nothing at HEAD |

## Must not change
- `git diff --stat BASE HEAD --` on src/main.js, src/relate/statements/, tests/fixtures, src/assets, src/heat.js, the policy files (policy, tactics, marksman, follow), docs, AGENTS.md and CONTRIBUTING.md prints nothing.
- No test file deleted or renamed; no skip, todo, only, retry or timeout added.
- I read every line taken out of a test. Each is a call that now also passes `places`, or `race()`/`stage()` gaining an option. No assertion was removed or loosened.
- tests/minds-equal.test.js is untouched by both commits.
- No Cypher added outside statements/.

# 3. The audit (my own code)
It records each rider's distance and line at the end of every tick with an event. It takes lessons from the committed records and holds from `heat.intents`. A strike counts as in view at the strike's tick, or at the tick of the fall that followed. View: same line, at most 80 m ahead or 20 m behind.

Same heats on both sides: seeds 22461-22472 (12), rules 2 and 3, unpaced and 30; 48 heats a course.

| | Holds | Unseen holds | Lessons "saw" | Unseen lessons | Missed |
|---|---|---|---|---|---|
| BASE Rising Wolf | 452 | 21 | 762 | 21 | 17 |
| BASE Garden Wall | 34 | 7 | 58 | 9 | 8 |
| HEAD Rising Wolf | 437 | 0 | 764 | 0 | 0 |
| HEAD Garden Wall | 27 | 0 | 59 | 0 | 0 |

HEAD, Rising Wolf, all 100 seeds (400 heats): 3,775 holds, 0 unseen; 6,903 lessons, 0 unseen, 0 missed. Two holds rest on the fall alone. No strike had to be excused as coming after a rider's last look. No turn failed or was missed in any of my heats.

# 4. The effect after M4
Rising Wolf, seeds 22461-22560, whole field of 8, 1,000 heats. Paired bootstrap over seeds, both rule sets of a seed kept together, 10,000 resamples, fixed-seed generator. The control has no pacing, so its heats serve both.

Pooled rules 2 and 3:

| Pacing | Measure | On / off / control | On minus off | On minus control |
|---|---|---|---|---|
| unpaced | falls | 11.22 / 12.61 / 12.51 | -1.390 [-1.685, -1.095] | -1.290 [-1.665, -0.920] |
| unpaced | falls at trees | 9.14 / 10.40 / 10.29 | -1.265 [-1.545, -0.980] | -1.150 [-1.485, -0.825] |
| unpaced | overtakes/km | 36.45 / 35.81 / 36.18 | 0.644 [0.158, 1.136] | 0.275 [-0.489, 0.942] |
| unpaced | mean finish, s | 101.76 / 101.98 / 102.06 | -0.221 [-0.359, -0.086] | -0.298 [-0.484, -0.124] |
| 30 | falls | 11.20 / 12.44 / 12.51 | -1.235 [-1.545, -0.920] | -1.305 [-1.680, -0.930] |
| 30 | falls at trees | 9.10 / 10.28 / 10.29 | -1.185 [-1.460, -0.910] | -1.190 [-1.510, -0.865] |
| 30 | overtakes/km | 35.85 / 35.60 / 36.18 | 0.253 [-0.239, 0.733] | -0.328 [-1.050, 0.353] |
| 30 | mean finish, s | 101.75 / 102.04 / 102.06 | -0.294 [-0.433, -0.161] | -0.306 [-0.470, -0.144] |

Falls, on minus off, each rule set alone:
- Rules 2: unpaced -1.63 [-2.05, -1.22]; at 30, -1.26 [-1.69, -0.84].
- Rules 3: unpaced -1.15 [-1.57, -0.73]; at 30, -1.21 [-1.62, -0.81].

Marks, mind over control:

| Pacing | Rules | Falls ratio | Overtakes ratio |
|---|---|---|---|
| unpaced | 2+3 | 0.897 [0.869, 0.925] | 1.008 [0.986, 1.027] |
| unpaced | 2 | 0.878 [0.842, 0.916] | 1.014 [0.985, 1.041] |
| unpaced | 3 | 0.916 [0.877, 0.957] | 1.001 [0.979, 1.023] |
| 30 | 2+3 | 0.896 [0.869, 0.924] | 0.991 [0.971, 1.010] |
| 30 | 2 | 0.886 [0.849, 0.924] | 0.989 [0.962, 1.016] |
| 30 | 3 | 0.906 [0.871, 0.942] | 0.993 [0.971, 1.014] |

M4 has not spent the effect. My figures are a little larger than the outcomes reviewer's (-1.14 and -0.99), but on other seeds, so this does not show that M4 enlarged it.

# 5. Mutations

## M5: 13 made, 13 caught (mind-defaults and comparison-plan tests)
- `MIND.knows` 'marks': 8 fail. 'down': 8 fail. `MIND.hazards` true: 5 fail.
- `openMinds` default written out as 'marks' or 'down': 2 fail each. This is S4, now caught.
- `knows: 'none'` in the src/main.js call: 1 fails. `...extra` in that call: 1 fails.
- Runner default `teach = 'falls'`: 1 fails.
- Built arm with `veto: true`: 2 fail. `MIND` spread in whole: 2 fail.
- `MIND` not frozen: 1 fails. Not frozen and changed at load: 3 fail.
- `field.steers` reports the defaults while hazards are forced on: 2 fail, both in mind-trees.

## M4: 13 valid, 12 caught
- Mind only, judged at the next noted place (late): 7 fail, 4 of them in minds-equal. The equality proof sees a fault in the mind alone.
- Stand-in only, last place used for all: 7 fail in minds-equal.
- Old rule put back: 5 fail. View line ignored: 5. View 10 m longer: 6. Fall judged at its strike: 2.
- Place not noted in `holds()`: 3. All but the last place dropped: 3. Places dropped by a failed turn: 1.
- No entry for "place unknown": 1. Start place taken as the present one: 1.
- Shared log one tick late: 3 fail in mind-trees, 0 in minds-equal (note N1).
- Survived: places never trimmed (note N2).
- My first version of the shared-log fault broke turns outright. I discarded it and count only the corrected one.

# 6. Findings, all notes

**N1. minds-equal cannot see a fault in the noted places.** The view rule is separate code in the graph's path (src/rivals/perceive.js) and the stand-in (`sawIt` in scripts/relate/stand-in.mjs). Both take the rider's places from one log, `notePlace` in src/relate/minds.js. With that log one tick late, all 32 minds-equal tests pass. The whole-heat test in mind-trees, which records its own places, fails. So the fault is guarded, by that test alone: keep it.

**N2. No test holds the trimming of `places`.** Removing the `state.places.filter(...)` line in `turn()` passes all 89 tests of mind-trees, perceive, holds and mind-holds. It matters little: one small entry a rider for each tick with events, freed with the field [read]. The list is trimmed whenever a turn starts. A mind that stops thinking keeps its entries until the field goes, bounded by the heat's events [read].

**N3. In minds-equal, "holds were taken" is a separate test after the comparisons, not a first assertion.** It passes, and sums over each course. Two of the 20 compared pairs have no hold (Garden Wall, rules 3, seed 4, both pacings); the other 18 have 2 to 29. This predates both commits.

**N4. `pnpm perf` cannot show M4's cost.** Its heat uses `baselineField`, with no minds [read]. I timed `heat.update` directly instead (section 7).

**N5. tests/mind-trees.test.js took 163 s run alone on my machine** and has no entry in scripts/test-shards.mjs. The join fixer needs this. I did not time it at BASE.

# 7. Other checks
- **Tape:** 108 heats replayed in separate processes where importing Relate throws: 106,261 events, 0 heats differ in events, intents, finishes or scores. All 60 Rising Wolf heats and 15 of 48 Garden Wall heats had holds.
- **Silent mind = control:** Rising Wolf, seeds 22461-22464, rules 2 and 3, unpaced and 30: 16 of 16 equal.
- **minds-equal at HEAD:** 32 pass, 0 fail.
- **Frozen policies** against origin/main c73508c: "911 heats compared on 14 courses, 0 differ".
- **Cost of a tick**, silent minds, rules 3, five alternating runs, ms per update: BASE 0.099 to 0.124, HEAD 0.081 to 0.093. No slowdown shown. I do not claim a speed-up: nothing in the change explains one, and BASE always ran first.
- **`pnpm perf`**, three runs each, alternating, idle. Heat of eight: BASE 617, 588, 459 ms; HEAD 655, 495, 468 ms. Per update: BASE 0.097, 0.073, 0.072; HEAD 0.077, 0.081, 0.066 (limit 0.1). One run on each side failed the 3x limit: BASE run 2, "build all courses" 3.23x; HEAD run 3, "ski Rising Wolf" 3.32x. Neither workload runs a mind, so I read both as noise on this machine [inferred].
- **tests/heat.test.js:** 45 pass. Limit test: 0.0568 ms, 0.00070 of a unit (limit 0.0025).
- **Memory test at HEAD:** 1 pass, 230 s. First heat grew 8.5 MiB; three heats 10.8 with history, 9.75 without. Growth a pass: 12.1, 1.25, 0 and 14.5, 0, 0 MiB. Most bytes left by a repeat: 1,696 (limit 16,384). It measures WASM, so it says nothing about the JavaScript list of places.
- **Hand-off at HEAD:** format:check clean. `pnpm test`, alone on the machine: 2060 tests, 2058 pass, 0 fail, 1 skipped (the Relate CLI query), 1 todo (relatedb/relate#2165), 1,583 s, exit 0. build, offline and size all ok. distribution.test.js 8 pass. Relate strings: 0 in Glacier-Rush.html, found in dist/assets/relate/.
- The checkout's `git status --short` is empty, my worktrees are removed, and nothing was pushed or posted. No seed of 100001 or above was used in any heat I set up.

# 8. Not verified
- The browser: real worker delay, late answers, the real frame loop.
- Two turns a second (Battery saver) with my own audit; only through the fixer's tests.
- The effect on courses other than Rising Wolf, and the audit beyond Rising Wolf and Garden Wall.
- Levels `down` and `marks` with my own audit; minds-equal covers `marks`.
- Node 24, and CI: GitHub shows no check runs for this commit.
- The fixer's focused totals (274 and 278 pass) as such. I ran the whole suite instead.

# 9. For the orchestrator
- Nothing here stands in the way of the held-out run for the learned-trees mark.
- Seeds 22461-22560 are now spent.
- I raced 12 seeds a cell in the audit, not the minimum of 10.
