# Piece G: the comparison races the built mind, and the stand-in is proved equal to it

Branch `wip/p1-build-g`, from `53fa118`. Nothing under `src/` changed. No golden file moved.

## Outcome

- `compare.mjs` now races the mind the game opens, with every option named. **[run]**
- With the graph's rounding and merging, the stand-in races the built mind's heats event for event, intent for intent, in all 20 pairs. **[run]**
- The graph was right in every case. The stand-in was wrong, by small amounts, and is fixed. `--candidate on` still races the old rows, unchanged. **[run]**
- The plan `exp-built-1` passes the check and prints 8 cells of about 30 to 48 minutes. **[estimate]**
- **One thing blocks a green CI:** the new test does not fit in three unit shards. `.github/workflows/ci.yml` is not in my list. The lines are at the end.
- **I raced more heats than the brief's 80.** Proof A as specified is 80 heats by itself. See Departures.

## What was built

- **Mind column:** `--mind built` (default) or `present`. `--knows none|own|saw|down|marks` and `--teach falls|strikes` hold for the column and for each arm that does not set them.
- **Arms:** `trunks`, `knows-*`, `teach-*`, `present`, `repeat`, `placebo`. An arm equal to the column is refused. Under `--knows none` or `own`, so are `trunks`, `knows-own` and `teach-*`: a rider is past every tree it struck itself.
- **Old switches:**

| arm | with the built mind | with `--mind present` | checked |
| --- | --- | --- | --- |
| `map` | refused | works | `map: false` on the built mind gave the same heat **[run, 1 heat]** |
| `knowledge` | refused | works | `map: 'blind'` gave the same heat **[run, 1 heat]** |
| `payoffs` | refused | works | sets the option the column already has **[read]** |
| `what-if` | refused | works | the same **[read]** |

  The message says what is off by default now and names `--mind present`. With `--mind present` each of the four changed a heat (Rising Wolf seed 2, rules 2, at 30). **[run]**
- **Candidate:** each arm names `payoffs`, `trials` and the rest, so the header is what raced. `--payoffs on` now really acts on payoffs, so **its heats can differ from today's**. With `--payoffs off` nothing changed (proof A).
- **Saved baselines** refuse to mix built, present, candidate, levels and teachings. Tested.
- **Measures:** `knownTreeFalls` and `trunksKnown` for the built mind come from each rider's own graph, read once after the heat through the existing statement `graph.mind`. The reader throws if a view is full and may hide something.
- **`decided`** is new per heat: one entry for each hold taken for a tree. It is a decision, not a turn of the skis. It is a diagnostic, like the counts above, and no evidence of an effect.
- **`gossip.mjs`** now names the old mind.

## Where the stand-in differed from the graph

The graph keeps places to the millimetre; the stand-in did not. With only the rounding taken out again, 8 of 8 pairs in a small version of the test differ, and at the same first events as with all the old behaviour. **[run]** This is the verifier's 0.0000001 m. I did not race its heat: that seed is in the verification pool.

Six smaller differences, found by reading and fixed too: the nearest trunk and not the first within reach; the order of learning within one look; rows sorted by distance; no rows on a fork; the strike's time and not the fall's; a mark that names no rider. **[read, unit test]**

**For the experiments already raced:** their stand-in heats are not heat for heat the built mind's. On the same tuning seeds, 794 of 800 heats of `exp-holds-2` have the built mind's falls, overtakes and mean finish. Of the six that differ, five are on Rising Wolf and one on Garden Wall. **[read, `an-built0.md`]** So its figures move by at most those six heats. The census has no such count here. It raced the same rows at the same commit, so it carries the same small error. **[read]**

The experiments also left `trials` on by default (145d453); today's candidate has it off since piece F. **[read]** A candidate heat today is therefore not promised to repeat one of theirs.

## Proofs

| proof | result | |
| --- | --- | --- |
| A. `--candidate on` unchanged against `53fa118`: Rising Wolf and Numa Woods, rules 2 and 3, at 30, seeds 1 and 2, three arms, payoffs off | 40 columns, 1,912 fields, 0 differ. Only `decided: null` is added | **[run]** |
| B. Equality test | 32 of 32 pass: 20 pairs, 8 silent minds equal the control, 2 tape replays (one through a file), 2 `present` heats equal to `c323f62` | **[run]** |
| B. Wrong versions | old rows: caught. No rounding: caught. Latest time learned in place of the first: caught. `present` without trials: caught | **[run]** |
| C. One seed of Rising Wolf, rules 2, at 30, control, mind and 4 arms, one worker | 53.5 s CPU, 61 s elapsed, other jobs running. Control and mind alone: 20.8 s. So about 8 s a mind heat | **[run]** |
| D. Measures recounted by a separate script from events, graphs and intents | Rising Wolf seed 1, rules 2: 9 tree falls, 1 known, trunks 10 crashed and 9 saw, 7 decisions. Garden Wall seed 23, rules 3: 2, 0, 4 and 6, 5. All equal | **[run]** |
| gossip.mjs, `--seeds 2` | equal to `c323f62`, different from `53fa118` | **[run]** |

- Garden Wall, rules 3, seed 4 has no holds, so its two pairs say little. The other 18 pairs have 2 to 29 holds. **[run]**
- Causes are compared but for two fields, `heat` and `trunk`: the graph's own names, which the stand-in does not have. The test checks that the graph's holds do have them.
- `present` is checked by digest. A later change meant to alter how heats play out moves it, as it moves the golden heats.

## The plan

`(orchestrator scratch)/p1b/plans/exp-built-1.json`, not committed. `experiment-plan.mjs --branch claude/relate-exp-built-1` accepts it in a scratch clone. **[run]** Eight cells, each of this form, for rules 2 and 3, unpaced and 30, starts 1 and 51:

    compare.mjs --seeds 50 --seed-start 1 --rules 2 --fps unpaced --courses rising-wolf,garden-wall,numa-woods,logan-pass,lake-mcdonald --ablate trunks,knows-marks,teach-falls,present --learning off

**Time:** `exp-built-0` raced the same courses and seeds with one mind column in 6 to 9.5 minutes a cell. **[read]** Five mind columns: about 30 to 48 minutes. **[estimate]** Under 90, so not split.

**Held-out form:** `measure-plan.mjs` accepts built mind and control only (`ablate: []`, five courses, `learning: off`), 6 cells. **[run, starting at seed 1]** It also still accepts `map`, which `compare.mjs` now refuses, and it refuses the flag `knows`. No held-out seed was named or raced.

## Tests

- New file `tests/minds-equal.test.js`: 96 s alone under the lock, 365 s of CPU on 4 cores. **[run]**
- New tests in `comparison-plan` (7), `mind-measures` (4), `experiment-plan` (1) and `holds` (1).
- Final run, lock held alone: `minds-equal` 32 of 32. Then `holds`, `comparison-plan`, `experiment-plan`, `mind-measures`, `split-field`, `measure-plan`, `marks`, `test-shards`, `mind-trees`, `mind-holds`, `mind-loop`, `mind-record`, `perceive`, `golden-heats` and `capture-holds`: 236 of 236. `pnpm format:check` passes. **[run]**

Existing tests changed:

- `comparison-plan`, "the arms around the candidate...": `present` was routes, hazards and veto; it now also expects payoffs, trials and knows. Stricter.
- `comparison-plan`, same test and the flags test: `trunks`, `present`, `--knows`, `--teach` and the `knows-*`, `teach-*` arms without a candidate no longer throw, because they now exist. New tests cover them, and `entry`, `hazards`, `late-*` and `knows-heard` still throw.
- `holds`: 13 calls name `asRaced: true`. No assertion changed.
- `split-field`: the split on `payoffs` names `--mind present`. No assertion changed.

## Departures

- **Heats:** the brief allows 80. Proof A took 80. Proofs C, D, the arm checks, gossip and the smoke run took about 40 more, and the equality test about 60 a run, whole twice and in part five times. A scan of 60 control-only heats chose its seeds. All on tuning seeds 1 to 23.
- `tests/split-field.test.js` is outside my list. One line changed, because my refusal broke it.
- With `--candidate on`, `--ablate what-if` and `map` change nothing: the candidate has both off. I did not refuse them, since the brief keeps every arm of the candidate. Leave them out of plans.
- `payoffs` was off for the mind column before this piece. Only the header and the refusals changed.

## Not verified

- The six differing heats of `exp-holds-2` one by one, and any count for the census.
- `--payoffs on` with the candidate, in a real heat.
- Coverage time of the new test, and any time on a GitHub runner.
- `knows-down` in a pair: only `saw` and `marks` were paired.

## Not done

- A CI shard for the new test. Without an entry it counts as 1 s, so a unit shard runs about 100 s over its estimate. `mind-trees` and `mind-record` have the same gap already.
- Fix round 1 of piece F (`ce66e05`) is not merged: it blocked nothing. The equality test should be run again after that merge.

## For the other pieces

- **For the piece that owns `.github/workflows/ci.yml` and `scripts/test-shards.mjs`:** a fourth unit shard, `shard: [1, 2, 3, 4]`, and in `SECONDS`: `'mind-record.test.js': [56, 70]`, `'mind-trees.test.js': [64, 80]`, `'minds-equal.test.js': [100, 130]`. That gives 264 s a unit shard, under the 285 s the test allows; with three it is 352. Coverage would be 297 s in eight shards, so it needs a ninth (267). **[run, the arithmetic; the coverage seconds are estimates]**
- **For the piece that owns `scripts/relate/measure-plan.mjs`:** pass `mind: 'built'` to `comparisonArms` and `splitArms` in `checkPlan`, so a plan with an arm that would be refused stops at the check. Its built-in dispatch list (`map, knowledge, payoffs, what-if, repeat`) fails when raced now: use `trunks` and the like, or allow the flag `mind`.
- **For the piece that owns `scripts/relate/experiment-plan.json`:** the committed plan names the same old arms. It needs `"mind": "present"` in its flags to be raced again.
- **For the piece that owns `CONTRIBUTING.md`:** the paragraphs on `--ablate map,payoffs,what-if` and `--split map,...` need `--mind present`, and the new flags and arms need a line.

No fact here came from the user's memory notes.
