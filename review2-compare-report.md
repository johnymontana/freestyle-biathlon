<!-- Review round 2 of pull request #432, area `compare`, on bfa54d4c. The reviewer's report, word for word. Received 2026-12-25 13:53 UTC. -->

Verdict: blockers found

# 1. Outcome

- The heats themselves held. The mind column is the mind the game opens, each arm races its own mind, and the graph equals the stand-in event for event in 32 of 32 of my pairs.
- **compare-1**: no test checks the overtakes per kilometre that `compare.mjs` saves, although a hard mark is judged on it. Today's figure is right: I recounted 24 heats.
- **compare-2, compare-3**: guide sentences about the experiment gate and the placebo are false. They are blockers by the letter of your list, with small practical risk.
- T6 (my part) to T12 are gone; T13 is changed.

# 2. The first round's findings

All decided by [run] at bfa54d4.

| Id | Finding | Now | What decided it |
|---|---|---|---|
| T6 (arm) | `trunks` cannot be raced on the built mind | gone | `compare.mjs --courses rising-wolf --seed-start 23451 --seeds 10 --rules 2 --ablate trunks,placebo --split trunks`: races; finish times differ from `mind` on 10 of 10 seeds |
| T6 (`effects.mjs`) | never pools rules 2 and 3; per rider | still so, by design | It prints per ruleset, per rider, and says "This is no verdict". The mark has its own tools |
| T7 | no test that graph equals stand-in | gone | `minds-equal` passes. Three faults planted on the graph's side failed 15, 20 and 18 of its tests. My 32 pairs were equal |
| T8 | `map`, `payoffs`, `what-if`, `knowledge` equal the mind | gone | All four refused for `--ablate` and `--split`: "would race the same heats twice" |
| T9 | `--candidate on` mislabelled | gone | `payoffs` differs from the candidate in 6 of 6 heats; `map`, `knowledge`, `what-if` refused; the report lists every switch |
| T10 | report does not say which mind | gone for `report.json` and the printed header; not for the saved file (compare-5) | `--json` has `control`, `settings`, `switches` |
| T11 | a plan commit may change code | gone (experiment gate) | exit 1, "changes src/relate/think.js beside the plan" |
| T12 | `start: pursuit` passes | gone | exit 1, also for `format` and `pursuit` in a name or value |
| T13 | placebo is a weak picture of chance; `--learning on` | changed | `--learning on` is refused before a heat. The placebo is weaker still: finish times changed in 0 of 16 Rising Wolf heats (1 of 10 seeds in a longer run) and 7 of 16 on Garden Wall (compare-3, compare-6) |

# 3. What changed

Nothing. `git rev-parse HEAD`: `bfa54d4c775ef652be691af61d05288b2ba7616c`. `git status --short`: empty. Scratch copies removed.

# 4. What I ran

All [run]. Seeds 23451-23472, and tuning seeds 1-10.

- The ten test files, `--test-concurrency=1`: 125 tests, 125 pass, 0 fail, 7 min 38 s. **Small jobs of mine (gate checks, unit tests on faulty copies) overlapped part of it.**
- About 640 heats through `compare.mjs`; 166 through my own script.
- 68 planted faults: 57 caught. Survivors: 2 in compare-1, 7 in compare-4, and 2 that change nothing (a baseline key without the column's name, which the flags still tell apart; a second `--learning on` check behind the first).
- GitHub, both runs on this commit succeeded: 51493888052 (CI, 33 jobs), 51493888092 (frames, 4 passed, 1 skipped). I read no logs.

# 5. Findings

**compare-1, blocker. No test notices a wrong overtakes figure, and a hard mark is judged on it.**
- Where: `scripts/relate/compare.mjs:173`; read by `marks.mjs:56`.
- Wrong: `overtakesPerKm` is checked against a heat by no test. The tests that name it (`marks`, `experiment-plan`, `balance`) use made-up rows or another tool.
- Shown: in `measure()`, change `heat.events.filter((e) => e.kind === 'overtake')` to `'shove'`. Then `node --test tests/{compare-heats,compare-arms,compare-control,mind-measures,marks-real,split-field,comparison-plan}.test.js` gives 58 pass, 0 fail. Halving the figure also gives 58 pass.
- It would change verdicts. Mind over control on 4 seeds (23451-23454), overtakes then shoves: Garden Wall rules 3 at 30 frames 0.959 and 0.849; Rising Wolf rules 3 unpaced 1.012 and 0.946. The mark is 0.95.
- Settle: in `compare-heats.test.js`, recount overtakes from the events for the control, the mind and an arm.

**compare-2, blocker by the letter (false guide sentence). An exponent passes the experiment gate.**
- Where: `experiment-plan.mjs:82-84` and its header (line 14); `CONTRIBUTING.md`, "Experiment branches".
- Wrong: the guide says a plan cannot pass "a flag or arm holding ... an exponent". The header says a plan cannot hand over a held-out seed "in any form that Number() reads". The pattern needs a digit right before the `e`, so `1.e6` passes, and `Number('1.e6')` is 1000000.
- Shown: a valid plan with `"flags": {"first": "1.e6"}` on `claude/relate-exp-try`: exit 0, "Experiment: the last commit gives the plan a new id", cell `... --first 1.e6`. `6.e5` and `1.E6` pass too. `2e6` is refused.
- Limits: `compare.mjs` refuses unknown flags, and `guardSeed` still refuses 500001 and up in the runners.
- Settle: refuse any value where `Number(v)` exceeds the limit, with a test for `1.e6`.

**compare-3, blocker by the letter. Two more guide sentences are untrue.**
- Where: `CONTRIBUTING.md:271` and `:133`.
- (a) "A squash merge has one parent, so one that brings a new plan starts it." A squash that brings plan and code is refused: exit 1, "changes src/relate/think.js beside the plan". Only a squash of the plan alone starts.
- (b) On the built mind the placebo "often changes no heat, and none of ten on Rising Wolf (rules 2, unpaced, seeds 1-10)". Shown: on seed 8, `mind` and `luck: 0x5bd1e995` part at event 904 (x 1.3520 against 1.3533), and `towSeconds` differs in the saved rows. Finish times are equal on all ten.
- Settle: (a) say "the plan alone"; (b) say "changes no finish time".

**compare-4, should fix. Two guards of `compare.mjs` have no test.**
- (a) Reuse of saved heats. With `if (saved && saved.key !== key)` (line 453) turned into `if (false)`, `compare-heats`, `comparison-plan` and `compare-failure` pass (34 of 34). Taking `rules`, `riders`, `difficulty`, `courses` or `senses` out of the key in `baselineKey` also passes `comparison-plan`, 20 of 20 each time.
- (b) Reported switches. When `racedSwitches` is given the mind's switches for every arm, `compare-heats`, `compare-arms`, `compare-control`, `compare-failure` and `marks-real` pass (19 of 19).
- Both work today: 12 of 12 wrong reuses were refused (other mind, `--knows`, `--teach`, rules, pacing, difficulty, senses, map, riders, candidate, seed order, changed code).
- Settle: one test that a wrong baseline is refused, and one that reads `switches.arms` from a real report with `--ablate`.

**compare-5, should fix. The saved baseline does not say what it holds, and `effects.mjs` does not notice.**
- Where: `compare.mjs:487`; `effects.mjs:55` and `:95`.
- Wrong: the file has only `key` (a digest) and `baseline`. A reader cannot name the mind, control, rules or pacing. `effects.mjs` takes settings from `report.json` and heats from `baseline.json` without checking that they belong together.
- Shown: the report of rules 3 at 30 frames beside the baseline of rules 2 unpaced: exit 0, rows labelled "3 | 30 fps". Two folders without `measure.json`, with different `key` values and different seeds, are pooled to 20 seeds: exit 0. Different commits are refused only through `measure.json`, which a local run lacks.
- Settle: save `control`, `settings`, `switches` and a code digest in the baseline, and compare them.

**compare-6, note.** For the built mind's placebo, `effects.mjs` prints "every difference is chance", but not that this arm is no measure of noise there. The header of `compare.mjs` and the guide do say so.

**compare-7, note.** On Rising Wolf the candidate's `entry-chase` equals `entry` in 6 of 6 heats and is not refused: asked at the start, no rider had a rival to catch (`linedUp` 0, `asked` 8).

**compare-8, note.** `--seed-list 3,60` with the held-out limit lowered to 50 races seed 3, then stops at 60 and saves nothing. No held-out heat starts.

## Arms

*Differ* counts heats whose finish times differ from `mind`. *Accepted* is for the default flags.

Built mind: 16 heats each on Rising Wolf and Garden Wall (4 seeds, rules 2 and 3, unpaced and 30).

| Arm | Rising Wolf | Garden Wall |
|---|---|---|
| `trunks` | 16 | 7 |
| `knows-down` | 9 | 1 |
| `knows-marks` | 16 | 7 |
| `teach-falls` | 11 | 0 (other saved fields differ in 4) |
| `present` | 16 | 16 |
| `placebo` | 0 (other saved fields differ in 15) | 7 |
| `repeat` | 0, every field equal | 0, every field equal |
| `knows-own` | not raced against `mind` | same |

- `knows-own` equals `knows: 'none'` event for event in 38 of 38 heats of my own, so refusing it beside `trunks` is right.
- Over all heats, no arm always equalled another.
- Refused as equal to the mind: `knows-saw`, `teach-strikes`. Refused as off already: `map`, `knowledge`, `payoffs`, `what-if`. The candidate's names: "requires --candidate on". `--split` takes the same names, except `present`.

`--mind present`: 6 heats on Rising Wolf. `map`, `knowledge`, `payoffs`, `what-if`, `placebo` differ in 6; `repeat` in 0; none equal to another. All other names are refused.

`--candidate on`: 6 heats on Rising Wolf.
- Differ in 6: `trunks`, `knows-marks`, `knows-heard`, `entry`, `entry-clear`, `entry-chase`, `hazards`, `present`, `payoffs`, `placebo`. In 4: `knows-down`, `late-off`. In 2: `teach-strikes`. In 0: `repeat`.
- Always equal: `entry` and `entry-chase`.
- Accepted, not raced: `knows-own`, `entry-off`.
- Refused: `knows-saw`, `teach-falls`, `late-on`, `entry-all`, `map`, `knowledge`, `what-if`.

I listed `--knows`, `--teach` and the candidate's flags at each value without racing them. The refusals follow the flags.

## Attempts at the experiment gate

Each was a commit in a scratch clone.

| Tried | Should | Did |
|---|---|---|
| Start 600001 (number, string, `6.00001e5`, duplicate key), 4294967297, -1, 500, in a second block, on a verify branch | refuse | exit 1, "may only use seeds 1-100" (or "20001-29999") |
| 23451 on a plain branch, on `VERIFY` in capitals / on a verify branch | refuse / start | exit 1 / exit 0 |
| Past seed 100 or 29999; 101 seeds; 30 cells; overlap | refuse | exit 1 each |
| Flags `seed-list`, `seed-start`, 600001, `2e6`, hex, octal, binary, `600001.0`, `1,600001` | refuse | exit 1 each |
| Flags `1.e6`, `6.e5`, `1.E6` | refuse | **exit 0 (compare-2)** |
| Pursuit by `start`, `kind`, `pursuit`, `format` | refuse | exit 1 each |
| Arms `map`; `trunks,knows-own`; `trunks` with `knows: none`; `--learning on` | refuse | exit 1, `compare.mjs`'s own message |
| `map: maybe`, `riders: 0`, unknown flag | refuse at best | exit 0; the cell would then fail |
| Script by path, or without `--seed-start` | refuse | exit 1 |
| Plan plus code; squash with code | refuse | exit 1 |
| Merge; code last; same id; `exp-example`; branch `main` | start nothing | exit 0, "No experiment" |
| Squash of the plan alone; revert to an old id | start | exit 0, starts |

The gate cannot see seeds written in a branch's code. The guide says so. In the workflow [read], values go through `env` and are quoted, permissions are `contents: read`, and actions are pinned.

## Checks that held

- **Mind and control:** 16 mind and 8 control heats of my own, raced with no option named, equal `compare.mjs` in every finish time, falls, tree falls, overtakes per km, shortcuts and mean finish. A changed `MIND` default and an option added in `main.js` each fail a test.
- **Arms raced as the mind:** caught by `compare-heats` and `compare-arms`.
- **Graph and stand-in:** both courses, both rules, unpaced, 30 and 60, `saw`/`strikes` and `down`/`falls`; 24 of the 32 pairs had holds.
- **Faults on both sides alike** (sight 60 m, horizon 40 m, aim 0) are caught by `perceive`, `mind-trees`, `mind-holds` or `holds`.
- **60 frames equals unpaced** in 16 of 16 heats, every saved field, control too.
- **Statistics:** my own t intervals match. `trunks` falls per rider: whole field -0.163 [-0.394, +0.069], split -0.263 [-0.475, -0.050] (Rising Wolf, rules 2, unpaced, 10 seeds).
- **Guard:** with the limit lowered to 50, `compare.mjs` refuses seed 60 by both options. Only `perf.mjs` (fixed seed 6) and the calibration heat build heats without asking it [read].
- **Refusals:** every fault planted in the arms and refusals of `comparison-plan.mjs`, and all 18 in `experiment-plan.mjs`, was caught or changed nothing. The survivors there are the baseline keys of compare-4.

# 6. Not verified

- I did not read issue #430's decisions, `p1-judging-rules.md` or ADRs 0051-0055. I relied on the criteria in your briefs.
- `fetch-measure.mjs` and the workflow: read only. `gossip.mjs`: one tuning seed, to see that it runs. The guard was tried by command line on `compare.mjs` only.
- `fill-plan.mjs` and `dispatchPlan`: I read that they name `trunks` (and `repeat`), which `compare.mjs` accepts. I did not run them.
- Reading the graphs after a heat (`trunksIn`) did not change it in the 16 heats compared. An unreadable graph throws and loses the whole run; I did not cause that in a heat.
- Not every guide sentence was run, nor were ADR 0060's figures or the trees on other courses.

# 7. For the orchestrator

- compare-1 is a missing test, not a wrong figure. It should land before held-out seeds are spent.
- For `judging`: `marks.mjs` checks the mind's name and flags, not the `switches` in the report [read].
