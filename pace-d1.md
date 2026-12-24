# Job brief: piece D1, the comparison races on a named device

Read `common.md` first: seeds, evidence, git and checks. Where this brief is stricter, it wins.

Marks: **checked**, a verifier's figure; **reported**, a builder's; **read**, read in code by this brief's writer; **tried**, one heat run by that writer on a throwaway merge: a hint, not evidence.

## 1. The job in ten lines

1. `scripts/relate/compare.mjs` compares rivals that have a graph (the **mind**) with the same rivals without one (the **control**).
2. In its paced columns, `--fps 60` and `--fps 30`, every answer of the graph arrives at once. A real page waits for a worker.
3. Piece B built that wait: a simulated race worker, the `device` of `runMindHeat`. No command uses it yet.
4. You give `compare.mjs` the option `--device`, and make a paced run without one an error.
5. You race the control with the draws and ticks of the mind beside it.
6. You put the device and its times' identity in the report, the saved-baseline key and the cell's name.
7. You add figures that explain a paced cell, such as late turns and trees learned too late.
8. You give experiment plans devices, and a `delays` step that records browser traces on GitHub.
9. Measured times do not exist yet (piece C). You race with hand-set times, and every output calls them **stale**.
10. Unpaced runs, the control's old heats, the frozen policies and `src/` stay byte for byte.

**Not yours (piece D2):** `measure-plan.mjs`, `measure-plan.json`, `marks.mjs`, `fill-plan.mjs`, `learning-mark.mjs`, `paired-check.mjs`, `.github/workflows/mind-frames.yml`, the judge's refusal of stale times, and judging 60 on all seeds. Do not touch them. **Not yours (piece C):** `scripts/relate/delays.mjs`, `worker-delays.json`. You build the place for that file.

## 2. Where you start

You start from **one commit of branch `claude/relate-pace-b`. The orchestrator names it in your start message.** It should hold B's worker, the final trace tool (T) and #432 with the comparison tool as at `761407e0` or later. This brief was written before it, from B `f8926441`; T `a6ca1d1b`; the comparison tool `761407e0`; #432 joined `a85a87de`; A's browser page `d2f22e0a` (branch `claude/relate-pace-a`, not in your base).

**Check these first.** If a named thing is gone, read the code, do the nearest thing that keeps the rule, and report it.

| Look for | In `scripts/relate/` |
| --- | --- |
| `runMindHeat` with both `device` and `onDone`; `runDrawnHeat`; `deviceTick` | `minds-runner.mjs` |
| `slowWorker`, `handSetTimes`, `mixedDraws`, `DEVICES` (`none`, `1x`, `4x`), `NO_DELAY` | `slow-worker.mjs` |
| `runHeat` with `dt` | `heat-runner.mjs` |
| `guardSeed`, and no `refuseHeldOut` left | `held-out.mjs`, `minds-runner.mjs` |
| `raceControl`, `raceField`, `raceMinds`, `raceSplit`, `named`, `stripe` | `compare.mjs` |
| `comparisonArms`, `splitArms`, `baselineKey` | `comparison-plan.mjs` |
| `checkPlan`, `planCells`, `checkRacedArms`, `decide` | `experiment-plan.mjs` |
| `checkTrace`, `compareTraces` | `turn-trace.mjs` |

**Then, before you design anything: does `onDone` work with a device?** In it `compare.mjs` reads each rider's graph, through `trunksIn(engine, rider)`. At `f8926441` the device path (`raceOnDevice`) never called it. A plain call fails **[tried]**: with a device `mind.handle` is the worker's number, not a graph, so `trunksIn(engine, …)` throws `db.execute is not a function`; `sim.client` throws `Unknown race statement`, as the worker's catalog (in `src/`) lacks `measures.learnedStrikes`. Part D has a cure.

Before you change anything, save an unpaced and an `--fps 30` run for rules 2 and for rules 3 (seeds 1 to 2, `--ablate trunks`), each in its own folder outside the checkout with the same relative names: `--save-baseline baseline.json --json >report.json`. `--json` prints averages; the rows of each heat are only in the `baseline` field of `baseline.json`. Its `key` hashes the source, so it differs after D1 by design. Save the table `effects.mjs` prints for each folder.

## 3. What exists [read]

**A cell today.** `compare.mjs` takes `--fps unpaced|60|30` (default `unpaced`). It races the control, the mind and each arm of `--ablate` or `--split`, with one engine a worker thread (`stripe`). It prints text tables, or with `--json` `{ control, settings, switches, seeds, report }`. `settings` holds every option that has a value, so one without a default leaves old output unchanged.

**The control today.** `raceControl` calls `runHeat` without `dt`: 1/60 s whatever `--fps` says, so the same heat in every column.

**The mind today.** `raceField` passes `fps` to `runMindHeat`. A paced mind has the game's budgets, no delay, and steps 1/60 s too.

**The saved baseline.** `--save-baseline FILE` writes `{ key, baseline }`. `baselineKey` hashes the settings, the seeds and every source file of `src/` and `scripts/relate/`. **It silently ignores a setting it does not know**, so a baseline of one device would be taken for another. A source change already refuses an old one; keep that.

**B's device.** `runMindHeat(course, entries, { …, fps, device })`, with `device` = `{ times, busyMs, trace, replay, answer, stories, draws }`. `times` is a table of functions (`DEVICES['4x']`, `handSetTimes('4x', { scale: 3 })`). `scale` multiplies times and leaves the timeout rates. The heat then draws and steps as the game does: at 60, two ticks of 1/120 s a draw; at 30, three of 1/90 s. A comparison cell leaves `stories` and `busyMs` at their defaults, with the heat graph and the stories on.

The result has `device: { messages, trace, told }`; the comment above `slowWorker` lists a message's fields. `runDrawnHeat(course, entries, draws, options)` races a control through a list of draws.

**The times are hand-set.** There is no `6x`. At 4x, heat graph writes and stories are far too short (median/p95: writes 10/25 ms, the page 26/91; stories 9/18, the page 34/64) **[reported]**. Hence tuning only.

**Statements without a time** stop a device. The built mind sends none. The old mind does: `present` stopped at `map.reprice`, payoffs at `mind.rank`, trials at `mind.shortcut` **[tried]**.

**Readers of results.** `effects.mjs` groups cells by feature, rules, fps and course, and refuses cells whose other settings differ. `fetch-measure.mjs` knows cell names by its patterns `CELL` (judged) and `EXPERIMENT`. `marks.mjs` and `learning-mark.mjs` refuse a setting the plan does not name.

**Plans.** `experiment-plan.mjs` checks `experiment-plan.json` and makes the cells. The job that decides has no installed packages: nothing it imports may need one. `relate-experiment.yml` runs them on a push to `claude/relate-exp-*`.

## 4. What to build

### Part A. The device and the columns (F2)

New module `scripts/relate/devices.mjs`. It alone turns a name into a device, and piece C's file plugs in there.

- For a name and an `fps` it gives `name`, draws, ticks, `times`, `source` (`none`, `hand-set`, later `measured`), `id` and `stale`.
- `id` is a short hash of the table's plain data and its scale. Export what you need from `slow-worker.mjs`.
- The plan's gate must read names and rules without installed packages.
- Piece C adds a table with `source: 'measured'`. Leave one function to extend, with a comment on what C must return. Invent no file format.

Options of `compare.mjs`, both **without a default**:

| Command | Meaning |
| --- | --- |
| `--fps 60\|30 --device 1x\|4x` | that slowdown |
| `--fps 30 --device 4x-by3` | every 4x time three times as long |
| `--fps 60\|30 --device none` | the game's ticks, no delay |
| `--fps 60\|30 --device instant` | the old paced cell, bit for bit |
| `--stale-delays on` | "I know these times are hand-set" |

**The columns** (decision 17): 60 and 30 at `1x` are judged, later (D2). `unpaced` and 30 at `4x` are reported beside them; a feature must also show on 30 at `4x`. 30 at `6x`, and 60 and 30 at `none`, are for diagnosis.

**What happens to each command of today:**

| Today | After D1 |
| --- | --- |
| No `--fps`, or `--fps unpaced` | Same heats, same bytes, same baseline key fields |
| `--fps 60` or `--fps 30` alone | Refused: name a device, `--device 1x` or `4x`; `--device instant` races what this command raced before |
| `--fps 30 --device instant` | The old heats: no `device` passed on, no `dt` for the control |
| `--fps unpaced --device …` | Refused: a device needs a draw rate |
| `--device 6x` | Refused: no times until measured |
| Unknown device | Refused, with the list |
| `1x`, `4x`, `4x-by3` without `--stale-delays on` | Refused: hand-set times; the message names the option |
| `--stale-delays` with `none`, `instant` or unpaced | Refused: no times to be stale |
| A device with `--mind present`, arm `present` or `--candidate on` | Refused: statements without a time, or sources outside the worker. `instant` races them |
| A saved folder or `report.json` of before | Read as before by every reader |

`instant` is not `none`: `none` steps 1/120 or 1/90 s and is another heat.

Allowed on a device are the built mind's arms: `trunks`, `knows-*`, `teach-*`, `repeat`, `placebo`, and `--split` of these. Race each once at 30 and `4x`; report any that stops for a missing time. Refuse by the arm's switches, not by a list of names. The command and the plan's gate call one check.

**Accepted when** each row is a test or a shown command, and refusals come before the engine opens.

### Part B. The control (F4)

The control keeps today's entries, start and options, stepped through the **same draws** as the mind of its cell. One function in `devices.mjs` gives both races the draws for a seed.

- For `none`, `1x`, `4x`, `4x-by3`: `runDrawnHeat` with those draws, or `runHeat` with `dt: deviceTick(fps)`. For even draws they are equal **[tried]**. Show it on seeds 1 to 10.
- For `unpaced` and `instant`: today's call, untouched.
- A control has no worker, times or trace, so its rows are equal bytes at 30 `none`, `1x`, `4x` and `4x-by3`.

The ticks change the control: at 1/120 s it has 23 more bumps a heat [18, 28] **[checked]**. Never compare mind and control at different ticks.

**Draws are even.** A real page at 30 mixes draws of 3 and 4 ticks. B's builder recommends `mixedDraws(0.37)`; it moved the control's own overtakes a kilometre by +2.32 [0.62, 4.03] **[reported]**. The orchestrator has not chosen. Build even draws; one place changes it for both. The draws belong in the `id`.

### Part C. The report, the key and the name (F3)

**Report.** Only for a cell with a device, add a top-level `device` block to the JSON: `{ name, fps, tick, ticks, source, id, stale }`. For `instant` it holds no times. The text header names the device and, for hand-set times, says `STALE: hand-set times, for tuning only` and the `id`. The error of `named` names the device. The saved baseline file gets the same block beside `key`.

**Key.** `baselineKey` takes the device's name, the `id` and `stale`. It adds them only when a device is named, so the hashed text of an unpaced run is unchanged.

**Name of an experiment cell:**

`<plan>-r<rules>-<fps>-<device>[-stale]-<start>`, for example `exp-delay-1-r3-30-4x-stale-1`.

An unpaced cell keeps its name. `stale` is there because a folder is often all a reader sees. The `id` is only in the report and the key. D2 may later use `<plan>-r<rules>-<fps>-<device>-<course>-<start>-<learning>`; change nothing for that.

**Readers you change:**

- `effects.mjs`: a cell's pacing is its rate and device. Take `device`, `stale-delays` and `save-trace` out of the settings that must agree, or a folder with unpaced and device cells, normal under decision 17, is refused. Cells of two devices, or of two `id`s, are never pooled. The table says `30 fps, 4x, stale`. An old cell still prints `30 fps`. Sort old and new pacings in a fixed order. Pass over a `delays` folder like a frames folder.
- `fetch-measure.mjs`: the pattern `EXPERIMENT` learns the new names and `delays-1`, `delays-4`, `delays-6`. Leave `CELL` alone.

`marks.mjs` and `learning-mark.mjs` will refuse a device cell. Right until D2. Show it once.

**Accepted when** an old folder prints the same table, byte for byte, as at your start commit, and a `4x` run refuses a baseline of `1x`.

### Part D. What a paced cell reports beside the outcomes (F6)

The design gives these figures to D2; the orchestrator moved them here.

First make the graphs readable after a heat on a device. A cure that worked **[tried]**: `slowWorker` hands `raceHost` a thin wrapper of the engine. After the race a new tooling method, `graphOf`, sends one call with the rider's handle; the wrapper notes which graph arrives and runs nothing. `trunksIn(engine, …)` then reads that graph directly. It read all eight riders and left the trace identical. **The order:** `sim.finish(stats)`, `sim.stop()`, `field.stopTurns()`, `await sim.during(field.settle())`, then `onDone` with every `graphOf` awaited through `sim.during()`, then close. Before `stop()` a message is timed, joins `messages`, and stops the heat if its name has no time; without `during()` nothing delivers its answer **[read]**. If B's merge has a way that passes test 11, keep it.

Add a `pacing` block to each mind and arm row, and to the report, **only for cells with a device**. Not for `instant`, whose bytes must stay, nor for split arms, which have no such row.

| Figure | From | New? |
| --- | --- | --- |
| Late turns, share of turns | `watchMoves`, `moveSummary` (`lateShare`) | exists |
| Missed turns, share | `watchMoves` (`missed`) | share is new |
| Reads tried twice | `field.stats.retries` | new in the report |
| Records committed whole, share of turns with any | `moveSummary` (`commitShare`) | exists |
| Turns a rider a second | turns over the riders' summed race times (`finishTimes`) | new |
| Gap between a rider's turns, ms, median and p90 | `sent` of one rider's successive first reads (`attempt` 1 of the decision read) | new |
| Age of a decision when it took effect, ms, median and p95 | see below | new |
| Time to answer a decision, ms, median and p95 | last `handled` minus first `sent` | new |
| Observations dropped | `watchMoves` (`observationsDropped`) | exists |
| Strikes a rider sent to its graph, and those committed | `strikes` of its `record` messages, once a rider and `seq`; committed: in a message answered without an error | new |
| Metres left when a hold round a struck tree began, median | first intent whose `holds` has `cause.kind === 'trunk'` with that `seq`; the place from `lineObserver` | new |
| Those trees by class | begun 60 m or more before (`HOLDS.before`), later, already held for an earlier strike, never | new |

- **Age.** An intent takes effect 12 ticks after its turn (`LAG`), or on the first tick after a late answer. So the age is the larger of 12 and `handledTick + 1 - tick`, times the tick **[read]**. Check it on the intents of a heat with late turns. Leave missed turns out: a decision that was never read never took effect.
- Leave out trees already passed when the rider learned of them; say how many.
- **Medians do not add up.** Keep small histograms in the rows, so pooled cells give a true median. State the bin width.
- The messages are large: reduce them inside the worker thread.
- Above these figures the report says: **"These explain an outcome. None is evidence of an effect."** `common.md` says what evidence is. Give these figures no arm-minus-column interval.
- Without delay "0 late" proves nothing: write "no delay".

**Accepted when** a test shows a small heat's figures equal to a count by hand from its messages and intents.

### Part E. The plan and the workflow (F5)

**A plan names its columns.** `fps` takes `"unpaced"` or a rate with a device: `"60-1x"`, `"30-1x"`, `"30-4x"`, `"30-4x-by3"`, `"60-none"`, `"30-none"`, `"60-instant"`, `"30-instant"`. Not a second list. A block may set its own `fps`, which replaces the plan's. `checkPlan` refuses bare `60` and `30` with what to write. **`planCells` must still take them and give the old names**: `fetch-measure.mjs` calls it on the plan in an old `measure.json`, to find its cells and name the missing.

- `"staleDelays": true` is needed when a column has hand-set times, and refused when none has.
- `device`, `stale-delays` and `save-trace` join `RESERVED`, so `flags` cannot set them.
- `planCells` writes `--device` and `--stale-delays on` into the arguments, as name and value pairs.
- The gate makes every refusal of part A too, **before any heat**, by the command's own checks, as `checkRacedArms` does. No second copy of a rule. `checkRacedArms` skips any other `script`: refuse a paced column there unless the script's source has `stale-delays`, as `seed-start` is looked for today.
- `repeat` is raced on every paced column and not on unpaced, as now.
- `--check` compares the report's device, `id` and stale mark with the cell. A report without them fails a device cell.
- The committed `experiment-plan.json` was raced already, with the old mind. Write its paced columns as `"60-instant"` and `"30-instant"`, the heats it raced. Keep its `id`, so nothing starts.

**The `delays` step.** `"delays": [1, 4, 6]` in a plan gives one cell, so one runner, a slowdown: `<plan>-delays-1` and so on. Each runs A's page:

`THROTTLE=<n> DRAWS=<d> TURNS=5 RULES=3 COURSES=rising-wolf,logan-pass SEEDS=1,2,3 PACE_OUT=<dir> node --test tests/browser/pace.spec.js`

- At 1x: 60 draws, then 30. At 4x and 6x: 30. That is 24 heats of 2.0 to 2.6 minutes **[reported]**: up to 31 minutes a cell.
- Setup: packages and the pinned Chromium, as the frames steps have it. No build is needed **[reported]**.
- The page exits 1 for a missed mark or a refused heat, **after** writing its files **[reported]**. Run both rates even if the first fails, then fail the step. Upload the recordings and a `delays.log` all the same, heats with `REFUSED` in their name too.
- The page marks its recordings `+` (changed checkout) when `git status --porcelain` prints anything **[read]**. `measure.json`, `delays.log` and `PACE_OUT` must lie in the checkout, or the upload's folders shift. So the step first adds all three to `.git/info/exclude`.
- Uploads are 2 to 4 MB a heat **[reported]**.
- **The page is not in your base.** The gate refuses `delays` when `tests/browser/pace.spec.js` is not in the commit, and when `relate-experiment.yml` in that commit has no step with `id: delays` (match the text: no YAML package is there). Test the step with a small stand-in for the page.

You may change this workflow and no other (this is the leave that `common.md` asks for: the file is new on this lane's own line, and no pull request of another lane changes it). Keep what `tests/experiment-plan.test.js` holds: no `${{` inside `run`, the same action pins, the upload last.

**Accepted when** every refusal is tested through `decide`, and the test runs the workflow's new steps as it does the others.

## 5. Tests (F7)

Put them in their module's test file, plus new `tests/devices.test.js` and, for raced ones, `tests/compare-device.test.js`. Races use few riders, rising-wolf or logan-pass, and tuning seeds. `onlySeeds` from `tests/only-seeds.js` holds the heats a test races itself; it does not reach a child process, so a test that starts `compare.mjs` names its seeds in the command. For **each** row plant the fault, show it fail, take it out, show it pass.

| # | Test | Plant this fault |
| --- | --- | --- |
| 1 | a paced run without a device is refused; the message names the options | fall back to `instant` |
| 2 | the saved-baseline key covers the device, the times and the stale mark | drop the device from the hashed settings; then the `id` |
| 3 | `repeat` changes nothing at 30 and `4x` | let the order of the arms, or a shared random stream, reach the times |
| 4 | the same command twice gives the same bytes, also with 1 and 3 workers | put a wall-clock time in the row |
| 5 | an unpaced and an `instant` cell equal the same heats raced in the test by today's calls, as `compare-heats.test.js` does, and have no `pacing` block. No fixture of digests: each later change of the mind would break it | give the unpaced control a `dt`; add an empty `pacing` |
| 6 | a device changes the mind's row and nothing in the control's: equal bytes at `none`, `1x`, `4x` | pass times or `busyMs` into the control's draws |
| 7 | the control steps like its mind: same tick, for both rates and both rules | control at 1/60 s |
| 8 | the gate refuses an unknown device, a device on unpaced, a bare rate, `6x`, hand-set times without `staleDelays`, an arm the device cannot race, a paced column for a script that takes no device, `delays` without the page, and `delays` without the workflow's step | take out each check |
| 9 | hand-set times say stale in the text header, the JSON, the cell's name, and a saved trace's name and `options`; the key differs from the same numbers called measured | drop the mark in one place at a time |
| 10 | a trace recorded in a cell replays to the same heat | move one answer by a draw |
| 11 | the riders' graphs are read after a heat on a device, and reading them changes neither heat nor trace | read before the trace is finished; read the wrong rider's graph |
| 12 | each figure of part D equals a hand count | age from `sent` of the second attempt; a strike counted twice |
| 13 | an old folder gives the old table; unpaced, 30 `1x` and 30 `4x` cells of one plan are read together, each with its own rows, never pooled | group by rate alone; compare `stale-delays` as a setting |
| 14 | `fetch-measure.mjs` takes the new names, still takes the old, refuses `30-9x`; `planCells` gives the plan `exp-arms-1` as raced, with bare rates, its old names (`exp-arms-1-r2-30-1`) | the old pattern; `planCells` throws on a bare rate |
| 15 | changing one number of the times changes the `id` | hash the name only |

For test 10 add `--save-trace DIR`: one trace for each heat of a mind or arm on a device, its name with course, seed, rules, pacing (with `stale`) and arm. The trace's `options` hold the arm's switches and the `device` block (`source`, `id`, `stale`): piece C will read measured traces of the same format, and these must not pass for one. It is refused without a simulated worker (so also for `instant`), split arms save none, and it is not part of the key. Replay with `device.replay`; `compareTraces(a, b, { answers: true }).text` must say no difference.

**Today's tests that pass `--fps` without a device** need one: `compare-heats`, `compare-failure`, `split-field`, and the plans in `experiment-plan` (`tests/<name>.test.js`). Use `instant` where a test guards old behaviour; say which got what. Change no expected figure. Fixtures of old results stay without a device.

**Test times.** Time each new test file alone, three times, plain and under coverage. **Report the times. Add no entry to `scripts/test-shards.mjs`**: the unit shards had about 3 s to spare, and B's own entry broke `tests/test-shards.test.js` **[reported]**. Aim for under 40 s a file.

## 6. What must not change, and what is ruled out (F8)

**Must not change:**

- Any file under `src/`. If you need one, stop and report it.
- The frozen policies, the golden heats and their files.
- The heats and output bytes of every unpaced cell; the old paced heats under `instant`.
- D2's files (section 1).
- The seeds rule: 1 to 100 for everything raced. `held-out.mjs` stays; no option goes round `guardSeed`.
- Times, delivery of answers and replay in `slow-worker.mjs`. You may add exports and the reading of graphs.

**Ruled out, with the reason:**

| Do not | Why |
| --- | --- |
| Hold back a whole turn for some draws | Real lateness comes from queues, retries and records |
| Race the comparison in browsers | A heat takes over two minutes and does not repeat |
| Copy the minds, scheduler or client into tooling | A copy drifts |
| Use a device with 1/60 s ticks | The game does not tick so (part B) |
| Bring back an option for held-out seeds | B's was taken out for good |
| Read `placebo` as noise | It changes the mind's luck, so it is another mind |
| List pairs of equal arms | `refuseEqual` finds them from what is raced |
| Quote "0 late" or a count of turns or holds as an effect | They describe the work |
| Let a run whose engine failed write a cell | Keep the throw of `raceField` on `stats.failed` |
| Give `device` a default | The judge would refuse every unpaced report for a setting its plan lacks |

**A known gap, not yours to close.** Until D2, a judged plan with `60` or `30` sends `compare.mjs` no device and is refused. So no judged plan may be registered from this branch before D2. Report that.

## 7. Measurements to make and hand over

Run timed things alone on the machine.

**M1. Time of one heat (F10).** Rising Wolf, eight riders, rules 2 and 3, seeds 1 to 5, one worker: the control and the mind at unpaced, 60 `1x`, 30 `none`, 30 `1x`, 30 `4x`, 30 `4x-by3`. Give median and range. Expect about 6 s for a mind on a device **[reported]**.

**M2. The cost of the full run (F10).** 100 seeds, five courses (rising-wolf, logan-pass, lake-mcdonald, garden-wall, numa-woods), two rule sets, four columns (unpaced, 60 `1x`, 30 `1x`, 30 `4x`). That is 12,000 heats with one arm. Give runner-hours from M1, for three workers on a GitHub runner, and time one seed on each course. Expect about 5: 1,000 heats took 25 minutes on four threads **[reported]**.

**M3. The small run that shows it works.** Rising Wolf, rules 2 and 3, seeds 1 to 10, at 30 `none`, `1x`, `4x`, `4x-by3`, with `--ablate trunks`. Give each cell's part D figures and the control's equal digests. Ten seeds prove no effect: claim none.

**M4. The plan of the design's Experiment 2 (F5).** You cannot push an experiment branch. Hand over this file, checked by `checkPlan` as for branch `claude/relate-exp-delay-1`:

```json
{
  "id": "exp-delay-1",
  "purpose": "How much delay learned trees can stand, at 30 draws with hand-set times. Tuning only, stale times.",
  "blocks": [{ "label": "tuning", "start": 1 }], "seeds": 100, "rules": [2, 3],
  "fps": ["30-1x", "30-4x", "30-4x-by3"],
  "staleDelays": true, "courses": ["rising-wolf"], "ablate": ["trunks"], "flags": { "learning": "off" }
}
```

6 cells of 300 heats (control, mind, `trunks`): 1,800 heats. Print each cell's name, arguments and time by M1. It must fit in 120 minutes. Give a second small plan with `"delays": [1, 4, 6]`, for when the page is there.

B raced this by script (**reported**, both rules, falls a heat, mind minus `trunks`): -1.20 [-1.50, -0.90] at 1x, -1.08 [-1.36, -0.79] at 4x, -0.55 [-0.79, -0.31] at three times 4x. Your base has a later mind: tune nothing to match.

**M5. Words for the documents (F11).** Report, do not edit. Give old and new wording for each place:

- `CONTRIBUTING.md`, the comparison section. Untrue from now on: "Compare `--fps unpaced` with `--fps 30`"; that `--fps 60` equals unpaced; that the heat always steps at 60 Hz. Its experiment section needs the columns, `staleDelays` and `delays`.
- `AGENTS.md`, the rider-minds lines: `node scripts/relate/compare.mjs --seeds 10` stays valid. It lacks a line on devices, and its list of tests to run while iterating needs `tests/devices.test.js` and `tests/compare-device.test.js` (decision 23).
- The head comments of `compare.mjs` and `minds-runner.mjs` are yours to correct in the code.

## 8. Hand-off checks

In this order, on your last commit, nothing else running:

1. `pnpm format:check`.
2. Each changed or new test file alone.
3. `pnpm test`, once, as one command. Give the totals; #432's tool had 2,119 tests, 0 failing **[reported]**.
4. `node scripts/relate/frozen-policies.mjs --compare <folder> --jobs 4`, with `<folder>` a second checkout of your start commit, packages installed (it takes no commit id): no heat differs. T's run had 0 of 911 differing **[checked]**.
5. `pnpm build` and `pnpm offline`.
6. `git diff --stat <your start commit>`: nothing under `src/`, none of D2's files, one workflow.
7. The runs of section 2 again, same names, in new folders. Unpaced: `report.json`, the `baseline` field and the effects table are equal, byte for byte. Paced, now with `--device instant`: the `baseline` field is equal; only the report's `device` block and setting and the table's name for the pacing may differ.

## 9. The report

At most **9,000 characters**, in the sections `common.md` asks for. First lines: the head commit, what is done, what is not. Every figure carries its commit, seeds, rules, rate, device, and stale where it applies. M4's plans, M5's words, planted faults and test times follow under "Annex", outside the count. Commit none of it.

**End with this list (F9).** A fresh verifier will test each claim by running it. Give each one's command and what it printed.

1. An unpaced run gives the report and `baseline` field of the start commit, rules 2 and 3 (`key` differs by design).
2. `--fps 30 --device instant` gives the `baseline` field of the old `--fps 30`.
3. Each refusal of part A comes before an engine opens and says what to write.
4. The control's rows are equal at 30 `none`, `1x`, `4x` and `4x-by3`, and equal `runHeat` with that `dt`: only the ticks differ from unpaced.
5. The mind's rows differ between `none` and `4x`.
6. The same command twice, and with one and three workers, gives the same bytes.
7. `repeat` equals the mind's column at 30 `4x`.
8. A baseline of another device, or of other times, is refused.
9. Stale is said in the header, the JSON, the cell's name and a saved trace.
10. A trace saved by a cell replays to the same heat.
11. Every rider's graph is read after a heat on a device; heat and trace are the same without it.
12. Each part D figure equals a count made from the messages by other code.
13. An old folder prints the same effects table; unpaced and device cells are read together, never pooled.
14. The gate refuses every plan of test 8, without installed packages.
15. The plan of M4 passes the gate, with 6 cells and 1,800 heats.
16. The `delays` step uploads its recordings when the page exits 1; the gate refuses it without page or step.
17. No frozen-policy heat changed, and nothing under `src/`.
18. No seed outside 1 to 100 was raced by you.
