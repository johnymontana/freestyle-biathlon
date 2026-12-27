# Contributing to Glacier Rush

For bugs, open an [issue](https://github.com/johnymontana/freestyle-biathlon/issues) with the course number, steps, expected and actual result, browser, device and input method. Include a screenshot or a short clip when it clarifies a visual problem. Follow [Security](SECURITY.md) for sensitive reports.

## Develop locally

Follow the [quick start](README.md#quick-start). Use Node.js 22.12+ and pnpm 10. The package is private to prevent accidental npm publishing. Vite uses the WebAssembly build of Rollup. The checked-in assets are ready to use.

1. Make a branch for a focused change. Review the [architecture overview](README.md#architecture) and relevant [decision records](docs/adr/).
2. Add regression coverage under [tests](tests/). The tests use Node’s built-in runner. For example, `node --test tests/motion.test.js` exercises skier poses without a browser.
3. Use the existing Prettier configuration. Run `pnpm exec prettier --write` with the paths you changed. Avoid reformatting generated terrain and cue files.
4. Run the same checks as [CI](.github/workflows/ci.yml).

```sh
pnpm format:check
pnpm test
pnpm build
pnpm offline
```

For the [helicopter](docs/blender.md#helicopter), keep the exported anchors aligned with the contact model. Check the rotors in chase view, instruments in the cockpit and skids in the downward view.

For changes to the skier or equipment, follow the [Blender editing guide](docs/blender.md). Include the generator changes and regenerated GLB together. Keep working `.blend` files local. Use `/scripts/skier.html` on the dev server to compare the same pose and camera angle before and after the change.

For wildlife and vegetation, see [editing Blender libraries](docs/blender.md#wildlife-and-forest). Use `/scripts/nature.html` to check variants, motion and both tree detail levels. Check the pause menu’s wildlife and forest guides in a real run.

## Playtest a change

Try the affected feature on the relevant courses. A short regression pass covers these cases.

- Start a new Heli-Ski Tour at West Glacier. Check the flight map, land at Hidden Lake Overlook and choose either course. Finish, fly from the pickup and resume from the last marked stop. Check that Quick Run leaves the saved tour intact.
- For flight changes, also try a level pad, a slope (08 Piegan Shoulder), a whiteout (12 Mount Brown) and the toe-in (13 Rising Wolf) on Standard, and one leg each on Assisted and Expert. Fly a flight school step, open the leg briefing and the logbook, force a strike, and check that `?flight=1` still flies the old rules. Run `pnpm flight:report -- --rules 2`. The [pilot grades](docs/gameplay.md#pilot-grades) list what each site adds.
- On Logan Pass, charge the first ramp, link tricks, land and take a forest fork. Reach a target range and check hits and misses.
- On Rising Wolf, carve across the moguls. Press I, loop a highlight, switch cameras and return to the same point in the race.
- For race changes, race a heat such as `?run=13&rivals=3`, and the same course with **Ride alone**: pick a rider, start from the line-up card, check the HUD places and a range, then watch the finish flow to the results and try **Skip**. For shooting changes, also try the graded range alone (`?rivals=0`) and in a heat, and the old range with `?range=1`.
- Open the map, scout a course and check the elevation profile. For UI changes, check touch controls and a narrow screen.
- For asset or packaging changes, try `pnpm preview` and open `Glacier-Rush.html` directly offline. Return to the main menu from flight and skiing. Check that the title image changes, the course stays selected and the browser reports no asset failures. For artwork changes, compare the same scene in portrait and landscape.

### Capture a heat for a bug report

Add `capture=1` to a heat’s address, for example `?run=13&rivals=7&capture=1`. The pause menu and the results panel then offer **Save heat log**, which downloads `glacier-rush-heat-<course id>-<seed>.json`. The file holds the build, the course `id` and `run`, the rules version, the seed, the start, the graphics profile, the browser family, every rider with its persona, and the heat’s events, splits and standings in order. It holds no player name, settings, storage contents or input recording, and nothing is sent anywhere. Attach it to the issue. A capture taken from the pause menu has the standings so far and `settled: false`. The course, rules, seed, start, policy and penalties are enough to race the rivals again, but not the player, whose input is not recorded. Format 2 adds the intent log and identifies the minded policy. Format 1 still loads with an empty log. See [ADR 0052](docs/adr/ADR/0052.md).

For an interactive view, run `pnpm dev` and open [the graph explorer](http://localhost:5173/scripts/relate/explore.html). It opens the Rising Wolf pack read-only. Choose **Heat capture**, pick the saved JSON and press **Open graph**, or choose **Paddock** or **Rider mind** to inspect a seeded field six seconds into a simulation. The duel example uses a short sample heat if you have no file. The example career and feud use illustrative data. All of these graphs stay in memory, separate from your saved career.

Choosing a named read runs it and shows its parameters, rows and `EXPLAIN` plan. Use `explore.links` to see the graph. You can edit Cypher on this dev page only, the exception to ground rule 3 in #23. Each query has a five-second timeout and returns at most 1,000 rows. Neither game build includes the page.

Load a capture into an in-memory relate as the heat event graph (ADR 0029) and print the standard heat queries: the event count, events by kind, standings at the last common split, gaps, passes, duels, intents and the result. It also prints each hold an intent carries, and who decided to go round a struck tree and why. `--json` prints the same as JSON.

```sh
node scripts/relate/load-capture.mjs glacier-rush-heat-rising-wolf-123456.json
```

With the [Relate CLI](https://github.com/relatedb/relate) 1.6+ on `PATH`, `--out` also writes an on-disk store to explore. Keep it out of Git.

```sh
node scripts/relate/load-capture.mjs glacier-rush-heat-rising-wolf-123456.json --out heat.rl
relate query --database heat.rl --read-only --mode jsonl \
  'MATCH (e:Event)-[:PASSED]->(b:Rider) MATCH (e)-[:BY]->(a:Rider) RETURN e.t, a.name, b.name ORDER BY e.t'
```

## Measure a frame

Add `?perf=1` to a run to keep the performance monitor open with draw calls, triangles, shader programs, textures and geometries from `renderer.info`, counted with the shadow pass, and the time each frame spends in five phases: simulate (the race or heat), minds (rider policies), pose, placement and render. Tests read the latest frame from `window.glacierPerf`.

The bench draws the same frames every time. `?bench=<course>&rivals=N&seed=S` takes a course id or run number and up to seven rivals. It races a seeded heat of baseline riders, skips to 4 s after the start and steps 1/60 s a frame whatever the display does. The first 30 frames warm up unmeasured. It follows the first rider with the chase camera for 20 s, then puts a JSON report in `window.benchReport`. Rivals are full-detail skiers. Add `quality=0|1|2` for the profile (Balanced by default), `ground=0` to skip their terrain query, `shadows=0` to stop their shadows, `seconds`, `start` and `warmup` to move the window, and `heats` to draw several heats in turn.

`node scripts/bench.mjs` runs the bench in headless Chromium at 960 × 540 after `pnpm build`. By default it runs Logan Pass and Rising Wolf with 0 and 7 rivals at 1× and 4× CPU slowdown on the machine's GPU, and prints a table. `--gpu software` uses SwiftShader, which gives the same counts on any machine but takes about 0.7 s a frame with seven rivals, so pair it with a short `--seconds`. Use `--runs 2` to check repeatability, `--out` to keep the JSON and `--url` for a running dev server. The table shows the mean of each phase over the drawn frames; pages that are not cross-origin isolated read a clock coarsened to about 0.1 ms. Quote frame times with the hardware, browser and viewport.

CI holds the frame to a baseline with `node scripts/bench.mjs --gate`: seven rivals on Logan Pass and Rising Wolf, on software WebGL at 640 × 360. Draw calls, triangles, programs and textures may grow 10%, and draw calls by no more than 40. Render time is reported but not gated, because software WebGL says nothing about a real GPU.

The gate times simulate, minds and pose apart from the drawn frames, whose phase means swing with the runner. After the frames the page runs the same seeded heat again without drawing, in 15 rounds of 240 frames that alternate with a fixed calibration workload, and keeps the fastest round of each. Each phase is held to its baseline ratio to the calibration and fails above 1.5× it. A slower or busier runner slows both, so it cannot fail the gate by itself; a phase that does more work still does. The bench makes its page cross-origin isolated, for a 5 µs clock in place of 0.1 ms.

The ratio depends on the processor, so the baseline's CPU figures come from the CI runner. Each CI run uploads its reports as the `frame-reports` artifact. When a change is meant to cost more, download that artifact from the pull request's run, for example with `gh run download <run id> -n frame-reports`, run `node scripts/bench.mjs --gate --update --from frame-reports.json`, and say why in the pull request. Without `--from`, `--update` runs the bench on this machine, about four minutes, and rewrites only the counts in `scripts/frame-baseline.json`: it keeps the runner's CPU ratios, unless a run has none yet.

`tests/e2e/frames.e2e.js` runs with `pnpm test:e2e`. It draws ten bench heats in one page, on the web build and on the offline file. Geometries and textures over heats 7–10 may not exceed their level over heats 2–5. The lowest and highest JS heap over heats 7–10 may be at most 5% above those over heats 2–5. After a collection the heap still swings by about 15% between heats, the same way every run, so a single heat says little. `--gate` fixes every other option. It also forces a WebGL context loss: the run pauses with a notice and resumes once the context returns. If the context never returns, Main menu still works.

`pnpm perf` times the CPU hot paths in Node, including an eight-rider heat on Logan Pass and on Rising Wolf, where the snowpack adds ski contact. It divides each time by a calibration unit, the median time of a fixed workload from `src/frame-trial-heat.js` measured by `scripts/calibration.mjs`, and fails above 3× the ratio in `scripts/perf-baseline.json`. The `Heat.update` test in `tests/heat.test.js` uses the same unit: eight riders on Rising Wolf must average under a 400th of it per update, so the limit follows the runner's speed. Portable maths made an update 1.1 to 1.5 times as costly as native maths, depending on the processor.

### Rider minds

A turn reads the current traffic against the private graph, then records what the rider saw for the next turn. See [ADR 0053](docs/adr/ADR/0053.md). The twelve-tick deadline covers the decision. After the decision the turn makes one record: the events that some statement of the race reads, crashes, snow, trees it learned were struck, the outcome of its last tactic and its new intent. The page sends the record to the race worker as one message and the worker commits it whole or not at all ([record.js](src/relate/record.js)). The rider’s bookkeeping on the page moves only after the commit. A record that fails joins the next turn’s. When more than three are waiting, the oldest is dropped and its observations are counted. Its struck trees pass to the next record. One that can never be written would hold up all the others, so it is let go after sixteen failing turns and counted as dropped once. A dropped record’s intent passes on too, if the next record has none of its own. The traffic in view is written only while a debug view is attached. Without a race worker, the page writes the same record a statement at a time, paced over frames.

By default a rider’s mind does three things:

- It decides to go round a tree on the piste that it learned, in this heat, was struck. It learns of a strike by hitting the tree itself, or by seeing another rider hit it or go down after hitting it, up to 80 m ahead or 20 m behind. The turn that saw the strike writes it to the rider’s own graph with its record, and the rider’s next turn is the first to read it back (`mind.turnAhead` in [holds.js](src/relate/statements/holds.js), sent in place of `mind.turn` only while a tree the rider knows of may be ahead). The answer says whose strike it was, when, and how the rider knows. The decision is a hold ([holds.js](src/rivals/holds.js)) that lasts until the rider is past the tree. It changes the steer only where the rider would pass too near. The way round also keeps clear of the trees beside the struck one, and the rider keeps the side it began.
- It acts on its feelings about another rider: it blocks, shoves, drafts or stands down.
- It recovers between the rule’s own decisions when it is unsteady or down on snow it believes is bad, or has been down long enough to get up.

A course is ridden once, so what a rider learns helps only those still above the tree. Where riders strike no tree on the piste there is nothing to learn, and the heat is the same with tree learning off. Rule-policy heats have about 10 tree falls each on Rising Wolf, 1.5 on Garden Wall and 0.03 on Numa Woods, and none on Logan Pass or Lake McDonald. Use Rising Wolf and Garden Wall to test the learning, and the others to test that nothing changed.

These options of `openMinds` ([minds.js](src/relate/minds.js)) and `runMindHeat` change that. Comparisons and tests need them. The game passes none of them.

| Option           | Default     | What it does                                                                                                                                                                                                                                                         |
| ---------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `knows`          | `'saw'`     | How a rider learns of a struck tree. `'none'` turns the learning off and `'own'` leaves only the rider’s own strikes. `'down'` adds a rider still lying at a tree ahead. `'marks'` adds the mark of a strike, which stays off because the game does not draw one yet |
| `teach`          | `'strikes'` | Every strike teaches. With `'falls'` only one that brought the rider down                                                                                                                                                                                            |
| `routes`         | `false`     | Lanes along the cheapest route on the rider’s private map. Its gain came from the prices every rider starts with, not from what one learned                                                                                                                          |
| `hazards`        | `false`     | Lanes round ice and wells the rider believes in. On Rising Wolf they changed neither falls nor overtakes measurably                                                                                                                                                  |
| `trials`, `veto` | `false`     | The trial of a shortcut in a rolled-back transaction, and refusing the fork it comes out against. Refusals cost the riders time                                                                                                                                      |
| `payoffs`        | `false`     | Choosing a tactic by what it earned against this rival. The outcomes are still recorded. Acting on them won no place, and in one experiment on tuning seeds riders overtook less often with it                                                                       |

[ADR 0060](docs/adr/ADR/0060.md) describes the learned trees, the holds and these options, with the figures behind them. [ADR 0054](docs/adr/ADR/0054.md) describes the routes and the payoffs, and [ADR 0055](docs/adr/ADR/0055.md) the trial. Run `node --test tests/mind-trees.test.js tests/mind-holds.test.js tests/holds.test.js tests/mind-turn.test.js tests/mind-record.test.js tests/minds-equal.test.js` to check the default mind, and `node --test tests/mind-map.test.js tests/learn.test.js tests/shortcut.test.js` for the parts behind options. `minds-equal` takes a minute or two on four cores. It checks that the graph and a plain JavaScript list of struck trees in its place race the same heats, event for event.

For a headless comparison of what the rider learns, pass `routes: true` and `map: 'blind'` to `runMindHeat`. Without `routes` no default turn reads the map’s prices. The piste planner still follows the public course geometry, line speed and gates. It omits scouting factors at startup and makes the usual reprice calls with empty factors. With `hazards` and `trials` on, beliefs still reach the emergency dodge and shortcut trial. Compare with `routes: true` and `map: true` on the same heats to measure the effect of belief prices on the piste.

After `pnpm build`, run `pnpm test:browser` with Playwright’s Chromium, WebKit and Firefox installed. It runs `pnpm test:career` against the Vite dev server first, then `pnpm test:frames` against the build. CI runs the first in the `career` job and the second in `browser`. The frame test races a `?rivals=7&run=13&perf=1&capture=1` Quick Run, the page every visitor gets, in headless Chromium on software WebGL, with the page thread slowed 4× through the DevTools protocol, for 60 s of race time. It reads the Relate time of every frame from `window.glacierRelate`. At 4× require a median below 3.5 ms, a 95th percentile below 7 ms and fewer than 2% late turns (#399). At 1× and 6× keep the 4 ms median and 8 ms 95th percentile limits. The monitor times message handling on the page. One dedicated worker runs the course, heat and mind graphs. The output reports missed turns, per-statement times and worker time between draws separately. It lists each decision read by name with its median, 95th percentile, timeouts and retries, the first `mind.turnAhead` of the race, and the records that carried a struck tree. From the heat log it saves at the end it also prints who decided to go round a struck tree, and how long before reaching it. Those lines are diagnostics: many a first minute teaches a rider nothing, so no check depends on them. With a worker the 2 ms frame budget counts only the page’s message time. A turn’s calls follow one another without waiting for a drawn frame and the next turn starts once they have finished. Worker time still counts against the decision deadline, which a slow round trip can miss. Chromium’s DevTools slowdown targets the page thread. Set `THROTTLE=1` or `THROTTLE=6` for the other slowdowns. It takes several minutes and needs a browser, so `pnpm test` does not run it.

The joint 4× check races at least two 60 s heats, and up to six until it has 150 finished turns. Over all of them at least 90% of the turns with something to record must commit all of it, and under 2% of decisions may be late. It checks each heat’s frame budgets independently and pooled. Turns with nothing to record are counted apart, and every finished turn must be in exactly one count. A turn that had nothing of its own to write but carried a record an earlier turn could not write counts by whether that write succeeded. So the share says how often a rider’s graph caught up, not how many turns had news. The other rates print the same figures without the 90% mark. The joint 6× check also prints the seven committed mind snapshots after the timed window. Missing records can leave experience unwritten even when decisions are timely.

Read the 4× result as a regression check, not as what a phone would do. It runs in Battery saver, where a rider may start two turns a second. Every other graphics setting allows five (`rateFor` in [scheduler.js](src/relate/scheduler.js)). The race clock also falls far behind real time. In GitHub’s run of commit `53fa118`, the first 60 s of race took 965 s with loading and drew 619 frames, about ten for each second of race. The worker then has far more real time to answer than on a phone, so the check can understate late turns. A page that keeps real time is planned for judging that (decision 18 in #430). In that run’s two samples, 490 of 490 turns that had something to write committed all of it, 179 finished turns had nothing to write, no record failed and none of 669 decisions was late.

For each of 4× and 6×, report the dedicated worker result alongside a second run with `SLOW_RACE_WORKER=1 THROTTLE=4 pnpm test:frames` or `SLOW_RACE_WORKER=1 THROTTLE=6 pnpm test:frames`. Chromium rejects a CPU throttle command on a dedicated worker. The supplemental test loads the same built race module and WASM into an isolated renderer, times a calibration loop there and uses a message port for the worker protocol. This measures both threads under load with a different transport. The test measures the slowdown it gets before and after each heat, on the page and in that renderer if it is slowed. Where a reading before the heat is low, more is asked of the throttle, up to twice the rate, and the heat is still judged by the rate it is named for. Include late and missed decisions, retries, timeouts by statement and any 6× miss.

Run `pnpm test` without competing workloads when checking timing. The Node suites run one file at a time. CI shares the uninstrumented files among six runners and coverage among twelve with `scripts/test-shards.mjs`. Each runner processes one file at a time. A new test file is placed without an entry there. If CI warns that a shard passed half its limit, add the slow file’s measured seconds to that script. The uninstrumented suite includes the shortcut trial’s limits at the median: 1.5 times a fixed Relate transaction that runs in turn with it, and a 40th of the calibration unit. A third limit bounds the share of trials that use over 2.5 times their median CPU time, less the reference’s share, because a median misses a slowdown of a minority. A large minority of trials, up to about two in five, can still pass with each of them up to about twice as slow as it should be. At twice as slow, some runs fail and others pass. Run it alone with `pnpm test:timing`. Coverage still checks the transaction effects and full checksum after 1,000 trials.

`scripts/relate/compare.mjs` races whole heats side by side, one kind in each column. The `mind` column holds the mind the game opens, `--mind built`, unless you say otherwise. `--mind present` puts the mind from before the learned trees there: it follows its map’s route, takes lanes round ice and wells, tries and refuses shortcuts, acts on payoffs and learns of no tree. The game does not use it. `--knows` and `--teach` take the levels in the table above and set how the built mind learns, for its column and for every arm that does not set them. An arm is a further column with one thing changed, named in `--ablate`:

| Arm                                      | With             | What it changes                                                                                                                                |
| ---------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `trunks`                                 | `--mind built`   | Tree learning off. This is the on and off comparison of the learned trees                                                                      |
| `knows-own`, `knows-down`, `knows-marks` | `--mind built`   | How a rider learns of a struck tree. `knows-own` races the same heats as `trunks`, because a rider never comes back to a tree it struck itself |
| `teach-falls`                            | `--mind built`   | Only a strike that brought the rider down teaches. It often races the same heat as the default                                                 |
| `present`                                | `--mind built`   | The whole earlier mind                                                                                                                         |
| `map`, `knowledge`, `payoffs`, `what-if` | `--mind present` | One part of the earlier mind off. In that order: its routes, what it believes in the map’s prices, acting on payoffs and the shortcut trial    |
| `repeat`, `placebo`                      | Either           | Nothing. `repeat` is the same mind again, `placebo` the same mind with other random draws                                                      |

An arm that would switch off nothing is refused, with “would race the same heats twice”: `map` on the built mind, for example, `knows-saw`, or `trunks` with `--knows none`. **Name the courses.** On Logan Pass and Lake McDonald, two of the tool’s three default courses, no rider can hit a tree on the piste, so `trunks` and every `knows-` and `teach-` arm equals `mind` there even when everything works. Use `--courses rising-wolf` or `--courses rising-wolf,garden-wall`. On Garden Wall few riders hit a tree, so a handful of seeds can show no difference. `--candidate on` puts JavaScript in the graph’s place, as earlier experiments did.

`node scripts/relate/compare.mjs` races the same eight cast riders with and without minds on Logan Pass, Rising Wolf and Lake McDonald. Start with `--seeds 10`. The default is 100 seeds across up to 12 workers, with progress on stderr. Use seeds 1 to 100, and see the measurement workflow below for held-out seeds. The default `--rules 2` uses policy v2. Run `--rules 3` as well for the graded range and policy v3. The JSON report names the control in `control` and retains the original `v2` results key for either rule policy. Set `--seed-start` and `--seeds` for a range or `--seed-list 5,2,8` for an ordered list. Use `--workers 1` for a serial run or `--senses off` to race minds that see no snow.

Add `--courses rising-wolf --ablate trunks,knows-marks,teach-falls` to race each seed three more times, changing one thing about the learning at a time. The report compares shortcut entries, landed shoves, towing time, winners, falls and race quality. For each rider and station where both heats put that rider on the piste, it also compares the first lane actually ridden. A sustained detour can change several observations. Use `--json` for the first differing lane and shortcut in each pair. To split a long run, save the rule and mind heats with `--save-baseline FILE`, then reuse them with `--baseline FILE --ablate trunks` and the same code, courses, settings and ordered seeds. To measure the parts the game does not use, run `--courses rising-wolf --mind present --ablate map,knowledge,payoffs,what-if`. The `map` arm keeps the graph for shortcut trials. `mapLaneChanges` counts the differing lanes of that pair and is unavailable without it.

Add `--courses rising-wolf --split trunks,knows-marks,teach-falls` to measure what one feature does for the riders who have it. With `--mind present` the names are `map`, `knowledge`, `payoffs`, `what-if` and `placebo`. `present` cannot be split. For each name and seed it races two heats in which every rider has a mind. Half the riders are as in the `mind` column and half as in the arm, chosen as every other slot of the start grid, and then the halves swap. The arm means exactly what it means in `--ablate`, for those riders only. The report calls the first half on and the second off. Both halves meet the same heat, so position can move and much of the noise between two heats cancels. The report lists the riders of each half and gives their mean position, finish time, falls, gate misses, overtakes made and suffered, passes on snow, shortcuts and score, then the on minus off difference with a 95% t interval over seeds. A split difference compares riders who race each other: it is not what the whole field would gain. `placebo` shows the noise floor of the earlier mind. On the built mind it often changes no finish time, because the draws of a turn are read only when payoffs are acted on. On Rising Wolf (rules 2, unpaced, seeds 1–10) it changed no finish time and no number of falls, though on seed 8 the riders towed for a different time. There it says little about chance. Both halves have the full mind, but the half that is off draws other random numbers for its minds, so any difference is chance and its mean must be compatible with zero. A placebo interval that excludes zero much more often than one time in twenty means the intervals are wrong. The spread it shows is the least chance makes, not the most: a feature can disturb a heat more than the draws do. So judge a feature by its own interval, never by being larger than the placebo. `placebo` works with `--ablate` too, for the whole field. `repeat` also gives both halves the full mind, but with the same draws, so its two heats are the same and its difference must be exactly zero. It checks that heats repeat and says nothing about noise, so leave it out unless you doubt that. Splitting needs `--learning off`. Run `node scripts/relate/effects.mjs DIR` on results from `fetch-measure.mjs`, or on a folder with your own `report.json` and `--save-baseline` file `baseline.json`. It sets the whole-field and split-field differences of each feature side by side for falls, overtakes, passes, finish time, position and shortcuts, and marks each interval that excludes zero, except one without width, which a few seeds can give by chance. It gives no verdict and never counts intents.

With `--mind present`, add `knowledge` to the ablations to keep public route prices for the whole heat. Other uses of beliefs, including emergency diversions and fork trials, stay active. Compare `mind` against `knowledge` for the effect of belief prices, then `knowledge` against `map` for the remaining effect of planning. These are paired differences. The outcome of a heat can depend on interactions among the decisions.

Compare `--fps unpaced` with `--fps 30`. For the built mind `--fps 60` races the same heats as `unpaced`, because the page is charged no engine time. The heat always steps at 60 Hz. The paced runs call the field every one or two ticks and model a race worker that answers within the draw and costs the page nothing. Neither the 1 ms call budget nor the 2 ms frame budget ever holds a turn back. Worker time, message transit and the browser's statement timeout are outside this model, so its turns come round faster than a real worker's. Do not compare it with paced results from before the rider's one record a turn, which charged measured engine time to the page. No measured time enters a heat, so a paced heat repeats exactly from its seed. `repeat` races the `mind` column again and must show no difference: one points to a run that does not repeat. Use the separate browser tests for actual page and worker timings.

The **Race engine frame measurements** workflow runs the full paired matrix on a frozen revision, one runner per ruleset, frame rate, course and block of seeds. It starts from a push to an open pull request, under five rules:

- **Commit the plan last.** A run starts only when the last commit of the push is an ordinary commit that changes `scripts/relate/measure-plan.json` and nothing else but the ledger. Writing the same plan another way is no change.
- **A merge never starts a run,** and neither does a force-push or a re-run of the `plan` job.
- **A plan id is used once,** for tuning seeds too. An id that any earlier version of the plan had, on this branch or any other branch on GitHub, is refused. So is one that an earlier run raced.
- **The ledger only grows.** `scripts/relate/held-out-blocks.json` lists every held-out block. A block that any earlier version listed, on any branch, stays spent, even if its entry was deleted or its run never started. Never remove an entry.
- **Held-out seeds run only from a pull request into `main`.** Tuning plans may use another base. When one push reaches two pull requests, only the first of the two runs can start.

Branches can be rewound, squashed or deleted, so the `plan` job also asks GitHub which ids and seeds earlier runs of the workflow raced. It starts nothing if it can't read them. When an earlier run raced a held-out plan that no ledger lists any more, it refuses every plan with held-out seeds, names the lost one and asks for its entry back. GitHub doesn’t keep runs for ever, and anyone with write access can delete one. So still don't rewind a branch that ran a plan, and merge its ledger entry before deleting it. Never delete a run that raced held-out seeds.

To start a run:

1. Merge and push everything else first. Then edit `scripts/relate/measure-plan.json`. Give it an `id` no plan has had and set `blocks`, `seeds`, `rules`, `fps`, `courses` and `ablate`. A block can set its own `seeds`, `ablate`, `fps` and `courses` in place of the plan’s, with at most 100 seeds. A plan has at most 256 cells, GitHub’s limit for one matrix. `"ablate": []` races only the rule policy and the full mind. The optional `split` lists features for `--split`, raced on the first block only. `flags` accepts `difficulty`, `learning`, `map`, `riders` and `senses`. `learning` can only be `off`: no mind in this build keeps what it learned from one heat to the next, so the gate refuses `on`. The arms are those of `compare.mjs` for the mind the game opens, such as `trunks`. An arm that this mind equals already, such as `map` or `payoffs`, is refused. The `repeat` arm runs only in the paced cells.
2. The block labelled `tuning` stays within seeds 1–100. For any other block choose fresh seeds above 500000 and add them to `scripts/relate/held-out-blocks.json` in the same commit, with the plan's id in `plan`. List a range once, however many blocks share it. The plan’s blocks must cover the whole range without a gap or an overlap. A block that shares even one seed with a range listed for another plan, or listed before the push, is refused. With more than 100 held-out seeds a plan must have the whole registered shape described below, unless it has `second` or `sixty`. Keep `purpose` and `measured` to letters, digits and plain punctuation. Square brackets and double colons are refused because the runner could read a command in them.
3. Commit the two files, run `git fetch origin`, then check with `node scripts/relate/measure-plan.mjs --before origin/<branch>`. It lists the cells the push would start and what `marks.mjs` would miss. It can't see earlier runs on GitHub; the `plan` job checks those. It needs the full history: in a shallow clone run `git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'` first.
4. Push. A push that leaves the plan unchanged, one that first adds the file and a pull request from a fork start nothing. The `plan` job says why. If it refused or started nothing, use a new id, and a new block if the push recorded one. For a first block of 400 seeds on the same code that is not enough: the old entry still counts, so the new one must name it in `after` and say why in `reason`. Never push the refused plan again under its old id with other settings: the newest version of an id is taken for the plan that ran, and a second block or a 60 fps follow-up is then refused until the plan file holds the raced version again, in a commit of its own. To repeat cells that failed on the runner, use **Re-run failed jobs**, not **Re-run all jobs**. GitHub runs no pull request workflow while the branch conflicts with its base.
5. Run `node scripts/relate/fetch-measure.mjs <id> --out DIR` once cells finish. It needs `gh` and `unzip`, keeps cells it already has and names those still missing. At most eight cells run at a time. Artifacts last 90 days.
6. For the two outcome marks, run `node scripts/relate/marks.mjs DIR`.

The outcome marks (#430) are judged on 400 held-out seeds: falls per heat at most 1.05 times the rule policy’s and overtakes per kilometre at least 0.95 times. A cell is one ruleset, pacing and course, and it misses when either mark misses. What is raced falls into three groups:

- **Judged:** rules 2 and 3, unpaced and at 30 fps, on the courses in `COMPARISON_COURSES` (`scripts/relate/measure-plan.mjs`). They are Logan Pass, Rising Wolf, Lake McDonald, Garden Wall and Numa Woods, so there are 20 cells.
- **Checked:** the race at 60 fps, on the first 100 of the held-out seeds. No other hundred counts in their place. It has no verdict of its own, because its heats are the unpaced heats. `marks.mjs` compares everything saved for both sides of each heat. If one heat of the mind differs there is no verdict until the 60 fps cells have been raced on all 400 seeds and judged like the others. See the 60 fps follow-up below.
- **Reported:** the other nine courses, at all three pacings, and the arm `trunks` (the mind without tree learning), on the first 100 seeds. `marks.mjs` prints the courses in a second table. They never change the verdict, but without them the plan is not the registered one and gets none.

A runner takes at most 100 seeds, so register the 400 as one range and split it into four blocks. `HELD_OUT_START` stands for the first seed. The first block also races the arm `trunks`, the 60 fps check and all 14 courses:

```json
{
  "start": HELD_OUT_START, "seeds": 400, "date": "2026-12-23", "plan": "p1-final",
  "measured": "The outcome marks of package 1",
  "code": "CODE_KEY", "race": "RACE_KEY"
}
```

```json
"blocks": [
  {
    "label": "held-out-1",
    "start": HELD_OUT_START,
    "fps": ["unpaced", 60, 30],
    "courses": [
      "logan-pass", "rising-wolf", "lake-mcdonald", "garden-wall", "numa-woods",
      "hidden-lake", "reynolds-creek", "many-glacier", "two-medicine", "bowman-lake",
      "piegan-shoulder", "josephine-bowl", "mount-brown", "iceberg-lake"
    ],
    "ablate": ["trunks"]
  },
  { "label": "held-out-2", "start": HELD_OUT_START + 100 },
  { "label": "held-out-3", "start": HELD_OUT_START + 200 },
  { "label": "held-out-4", "start": HELD_OUT_START + 300 }
],
"seeds": 100,
"rules": [2, 3],
"fps": ["unpaced", 30],
"courses": ["logan-pass", "rising-wolf", "lake-mcdonald", "garden-wall", "numa-woods"],
"ablate": []
```

Write the sums out as numbers. `node scripts/relate/code-key.mjs` prints the two keys on a clean checkout of the code that will be raced. The plan and the ledger are in neither key, so run it before you edit them. `node scripts/relate/fill-plan.mjs first p1-final --start SEED --date YYYY-MM-DD` writes this plan and this entry, keys included. It starts nothing.

**One first block for the same code.** A miss may not be raced again on fresh seeds until it passes. The code key covers every tracked file, and ties a verdict to one commit. The race key covers only what can change a heat or its judgement: `src/`, `scripts/relate/`, `package.json`, the lockfile and the workflow, without the plans, the ledger, documents and styles (`RACE` in [code-key.mjs](scripts/relate/code-key.mjs)). When the ledger ever listed another first block of 400 seeds with the same race key, the gate starts nothing and `marks.mjs` gives no verdict. Only a run that a broken runner left without a verdict may be raced again. The new entry then names the earlier plan in `after` and says why in `reason`, in at least 20 characters. The gate and `marks.mjs` print the earlier block, its keys and the reason before anything else.

Copy into the pull request, word for word, every line of these that a tool prints:

- `SECOND FIRST BLOCK: ...` when the same racing code was raced again, with its reason.
- `Earlier first block: ...` when an earlier block raced other racing code. Any edit under `src/` or `scripts/relate/` changes the race key, a comment too, so the reader must be able to judge what changed.
- `Registered later: ...` or `RACED AGAIN LATER: ...` when another block for this code was registered after the one that is judged.
- `Rehearsal: ...`, `Held-out plan: ...` or `Second block of ...` for each other held-out plan that the ledger or its history lists, with its seeds and code key. Several on the same code add up to a look at the marks, and one of 100 seeds shows the learned trees.

Manual starts are never named, so say them yourself. After `Registered later: ...`, check on GitHub that the later plan never raced. Nothing in the repository can show that.

A retry that the gate refused never raced, but its entry stays in history. When history lists the real first block before it, that block keeps its verdict and the retry is named. When it does not, for example because the first entry was lost and put back later, `marks.mjs` gives the first block no verdict. To mend that, give the refused retry's entry `"after"` with the first plan's id and a `"reason"` that says it never raced, in a commit that changes only the ledger.

`marks.mjs` pools the blocks of each cell and prints each ratio with a 95% interval. Each cell is judged on the ratio alone, the mean over seeds for the mind divided by the mean for the rule policy. It exits 0 when every cell passes and 1 when any misses. It gives a verdict only on the full shape: exactly 400 held-out seeds from one registered range, every judged cell on every held-out block, the 60 fps check on every judged course, the reported courses and the arm `trunks` on the first 100 seeds, eight riders, normal difficulty, cross-heat learning off, and the map and senses on. On anything less it prints the ratios as information, names what is missing and exits 2. It also exits 2 when a cell raced a setting its plan does not name, a cell or seed is missing or repeated, cells come from different commits, code or plans, the keys are not those of the ledger entry, the control is not v2 under rules 2 or v3 under rules 3, the control’s and the mind’s rows have changed places, an arm lacks a heat, the engine of the minds failed in any heat (see below), or the rule policy’s heats differ between frame rates. The mind must be the registered one, which `RACED` in `measure-plan.mjs` writes out. It reads the registered range from `held-out-blocks.json` and every earlier version of it, so run it on a checkout that has the entry and its full history. That checkout must hold the code that raced: `marks.mjs` compares its own two keys with those in `measure.json` and gives no verdict when they differ, or when a file other than the plan and the ledger has changes. `--ledger FILE` reads another ledger without its history and without that check. That is a trial and never a verdict to report: it prints `TRIAL`, exits 10 in place of 0 and 11 in place of 1, and its `--json` has `"trial": true` and `"verdict": null`. Add `--markdown` for a pull request or `--json` for a script. Tuning blocks and feature arms are not judged.

**A second block for a cell that missed.** With 20 cells and two marks each, a mind exactly level with the rule policy misses somewhere by luck in a good share of runs. So one or two cells that miss are raced on one more registered block of 400 fresh seeds and judged on all 800 together. Three or more are a miss outright. A cell that still misses is a miss and gets fixed. There is no third block. Report both blocks, whatever they say.

1. Change nothing on the branch after the first run except the plan and the ledger. Both runs must race the same code, and any other tracked file counts, even a document or a test. `node scripts/relate/code-key.mjs` prints the `code` of a clean checkout. It must equal `code` in a `measure.json` of the first run. The gate starts no second plan on other code, or with other settings than the first plan.
2. Write a plan with a new `id` and the `second` that `marks.mjs` printed. It lists exactly the cells that missed. The plan has four blocks of 100 seeds and the `flags` of the first plan. It has no `rules`, `fps`, `courses`, `ablate` or `split`. `node scripts/relate/fill-plan.mjs second p1-final-second --of p1-final --start SEED --date YYYY-MM-DD --cell garden-wall:2:unpaced` writes it with its entry:

   ```json
   {
     "id": "p1-final-second",
     "second": { "of": "p1-final", "cells": [{ "course": "garden-wall", "rules": 2, "fps": "unpaced" }] },
     "blocks": [
       { "label": "second-1", "start": SECOND_START },
       { "label": "second-2", "start": SECOND_START + 100 },
       { "label": "second-3", "start": SECOND_START + 200 },
       { "label": "second-4", "start": SECOND_START + 300 }
     ],
     "seeds": 100,
     "flags": { "learning": "off" }
   }
   ```

3. Register the 400 seeds in the same commit, with `"plan": "p1-final-second"`, `"secondOf": "p1-final"` and the same `code` and `race` as the first entry. The first plan’s entry must already be in an earlier push, and it can have only one second block.
4. Check, push and fetch as before, into another folder. Then run `node scripts/relate/marks.mjs DIR --second SECOND_DIR`. It shows each cell on the first 400 seeds, the second 400 and all 800, and exits 0 or 1. It exits 2 if the second run is not the one this rule allows, for example if it raced other code, other settings or other cells than those that missed.

**A 60 fps follow-up.** When a judged 60 fps heat is not the unpaced heat, `marks.mjs` names it and gives no verdict. Race the ten 60 fps cells (five courses, two rulesets) on all 400 seeds of the same block:

```json
{
  "id": "p1-final-sixty",
  "sixty": { "of": "p1-final" },
  "blocks": [
    { "label": "sixty-1", "start": HELD_OUT_START },
    { "label": "sixty-2", "start": HELD_OUT_START + 100 },
    { "label": "sixty-3", "start": HELD_OUT_START + 200 },
    { "label": "sixty-4", "start": HELD_OUT_START + 300 }
  ],
  "seeds": 100,
  "flags": { "learning": "off" }
}
```

`node scripts/relate/fill-plan.mjs sixty p1-final-sixty --of p1-final` writes it. It spends no new seed, so it gets no ledger entry: commit the plan alone. It races 40 cells, the control and the mind only, once, on the code and settings of the first plan. Fetch it into another folder and run `node scripts/relate/marks.mjs DIR --sixty SIXTY_DIR`. There are now 30 judged cells, and one, two or three misses are counted over all 30. A second block may list 60 fps cells. Judge that with both options: `node scripts/relate/marks.mjs DIR --sixty SIXTY_DIR --second SECOND_DIR`.

**Run book for the outcome marks.** `SEED` is a first seed of your choice above 500000. Work in a full clone, never a shallow one. The code is merged first and judged after, on a pull request of its own that holds nothing but the plan and the ledger. The maintainer chose this order for #432 on 2026-12-25: a missed mark holds up no merge, and what it shows is mended in new code, which has a first block of its own.

1. Merge the pull request with the code once its checks and its review pass. Use a merge commit, so that every earlier version of the plan and the ledger stays in the history of `main`.
2. Branch from that merge commit, `MERGE`, and not from a later `main`.
3. Open a pull request into `main` with an empty commit. The plan comes in later pushes: one that is there when the pull request opens starts nothing, and its id is spent.
4. Rehearse, register, race and judge there. Merge it, with a merge commit too, after the last verdict.

```sh
git fetch origin '+refs/heads/*:refs/remotes/origin/*'
git switch -c BRANCH MERGE
git status --short --untracked-files=all   # prints nothing
node scripts/relate/code-key.mjs           # note both keys: those of the merged code
git commit --allow-empty -m "Open the pull request of the judged run"
git push -u origin BRANCH                  # then open the pull request into main
```

The plan and the ledger are in neither key, so every commit of this branch keeps both. Other work may go into `main` meanwhile, as the run races the branch and not its merge.

From the first block until the last verdict:

- Push nothing but commits of the plan and the ledger to the branch: no guide, no test, no merge of `main`. Any other commit bars the second block and the 60 fps follow-up.
- Change none of the plan, the ledger and `.github/workflows/mind-frames.yml` in `main`. GitHub reads the workflow from the merge with `main`, and runs nothing while the branch conflicts with it.
- Never push a plan commit to another branch first. It then never starts.
- Keep result folders outside the checkout. With a new file in it, `marks.mjs` and `learning-mark.mjs` give no verdict. A change hidden with `git update-index --assume-unchanged` is one they cannot see, so never use that.
- Rewind and delete no branch, and rehearse directly before the first block. A run lost in between then costs ten seeds, not 400.
- After every push open the `plan` job and read its first line. The local check cannot see earlier runs, so it is not the last word.
- Judge before you merge the pull request of the run, and never squash it. A squash puts a refused retry and its first block into one commit, and then neither came first.
- Repeat failed cells with **Re-run failed jobs**, never **Re-run all jobs**.

Every plan goes out the same way, with `BRANCH` the branch of that pull request:

```sh
git diff --stat                            # only the files named below
git commit -am "Register ID"
git fetch origin
node scripts/relate/measure-plan.mjs --before origin/BRANCH
git push origin HEAD:BRANCH                # spends the seeds
```

**An exit code counts only beside its line.** This holds for `marks.mjs` and for the two interval tools, `learning-mark.mjs` and `paired-check.mjs`. Exit 0 is a pass only with a line that begins with `PASS`, and exit 1 a miss only with one that begins with `MISS`. Node also exits 1 when a program cannot start. Exit 1 without that line is a crash: nothing was judged. Look for the line in the plain output, without `--json` or `--markdown`.

Before the push the check must print `Comparison: the plan changed in the last commit of this push.`, the two keys you noted, the number of cells below and `Not checked here: the earlier runs on GitHub.` If it prints `Refused` or `No comparison`, do not push: take the commit back.

1. **Rehearse** on ten seeds that lie outside every block you will register: `node scripts/relate/fill-plan.mjs rehearsal p1-rehearsal --start SEED --date YYYY-MM-DD`. Two files, `144 cells`, `This is a rehearsal, which judges nothing.` It bars no first block. Fetch it with `node scripts/relate/fetch-measure.mjs p1-rehearsal --run RUN_ID --out ../results/p1-rehearsal`, which must end with the commit and no `missing` line, and run `node scripts/relate/marks.mjs ../results/p1-rehearsal`. It must exit 2, and its last line must be exactly:

   ```text
   No verdict: the marks also need 400 held-out seeds (this plan has 10), 60 fps on the first 100 held-out seeds of logan-pass (this plan has 3 of them), 60 fps on the first 100 held-out seeds of rising-wolf (this plan has 3 of them), 60 fps on the first 100 held-out seeds of lake-mcdonald (this plan has 3 of them), 60 fps on the first 100 held-out seeds of garden-wall (this plan has 3 of them), 60 fps on the first 100 held-out seeds of numa-woods (this plan has 3 of them), the reported courses at all three pacings on the first 100 held-out seeds: hidden-lake and reynolds-creek and many-glacier and two-medicine and bowman-lake and piegan-shoulder and josephine-bowl and mount-brown and iceberg-lake, the arm trunks on the first 100 held-out seeds.
   ```

   Then run both interval tools on the same folder. `SEED` is the first seed of the rehearsal's ledger entry:

   ```sh
   node scripts/relate/learning-mark.mjs ../results/p1-rehearsal
   node scripts/relate/paired-check.mjs ../results/p1-rehearsal --from SEED --seeds 3
   ```

   Both must exit 2. The first prints one line and no figures: `No verdict: plan p1-rehearsal has no registered range of 400 seeds. Learned trees are judged once, on the first block. ` and then which block is the first of this code, or that there is no one such block. The second prints its figures, since it was asked for three seeds, and says `INFORMATION ONLY, NOT A REGISTERED BLOCK` above them and `No verdict: information only.` at the end. So the first interval tool reads no heat of a rehearsal, and the first block is the first real folder that it reads.

   Any other message is a fault in the chain. Mend it and rehearse again on ten other seeds. A cell that says `seed ... is held out` got no leave from the workflow.

2. **First block:** `node scripts/relate/fill-plan.mjs first p1-final --start SEED --date YYYY-MM-DD`. Two files, `144 cells`, and no line about a missing verdict. A line about another block or plan comes first: copy it.
3. **Read it** on the newest plan commit, after a full fetch: fetch into `../results/p1-final` as above, then `node scripts/relate/marks.mjs ../results/p1-final`. Exit 0 is a pass, 1 a miss, 2 no verdict. Add `--markdown` for the pull request.

   The same folder carries the mark for the learned trees: fewer falls on Rising Wolf with tree learning on than off, with the whole 95% interval below zero, unpaced and at 30 fps. Two separately written programs work it out. Give each the first block’s folder alone, never beside a rehearsal, a follow-up or a second block:

   ```sh
   git status --short --untracked-files=all   # prints nothing
   node scripts/relate/code-key.mjs           # the two keys of the plan's ledger entry
   node -p 'require("./scripts/relate/held-out-blocks.json").find((e) => e.plan === "p1-final").start'
   node scripts/relate/learning-mark.mjs ../results/p1-final
   node scripts/relate/paired-check.mjs ../results/p1-final --from START   # the number just printed
   ```

   - **Check the checkout first,** with the first two commands. `learning-mark.mjs` refuses to judge from any code but the registered one. `paired-check.mjs` reads no ledger, so an edited copy of it would give a verdict like any other.
   - **Never give `learning-mark.mjs` a `--ledger`.** Without it, the tool finds the first block as `marks.mjs` does, in the ledger and its history. With it, the result is a trial, as for `marks.mjs`.
   - **They agree** when the means are equal, digit for digit, each end of an interval differs by no more than 0.05, and both give the same verdict. Two sound bootstraps differ a little by chance. On real tuning heats of this shape no end differed by more than 0.01, and on the noisiest made-up ones by 0.045, so explain a gap above 0.01 too. Compare Garden Wall and Numa Woods in the same way. They are printed and never judged.
   - **When the verdicts differ there is no verdict** until the pull request explains the difference. That can happen with neither at fault when an upper end lies within that chance of zero.
   - The agreement checks the arithmetic, not the heats: both read the same files, and share the check of the engine’s counters.

   Six things can go wrong:

   - **A cell is missing,** of any course that raced the arm. `learning-mark.mjs` names it and refuses: `... did not race the arm trunks on seeds ...` or `... lacks garden-wall ...`. `paired-check.mjs` may still say `PASS` when the cell is not of Rising Wolf. That is no agreement. Re-run the failed jobs, fetch again and run both again. Never judge the rest.
   - **The checkout lacks the ledger entry.** `learning-mark.mjs` refuses with `record block ... for plan p1-final`, while `paired-check.mjs`, which reads no ledger, gives a verdict. Check out the newest plan commit.
   - **`--from` is mistyped.** `paired-check.mjs` refuses with `seed ... is outside the block ...`, while `learning-mark.mjs` gives a verdict. Copy the number again. With `--from` below 500001, where no seed is held out, it exits 2 on any folder and prints information at most, never `PASS` or `MISS`.
   - **A cell does not say which code raced it.** Both refuse a `measure.json` without the code keys. Fetch the folder again.
   - **The engine of the minds failed.** A mind whose engine fails races on by the rule policy or its last choice, and its heat looks like any other. `marks.mjs` and both interval tools read the counters of every heat with minds, in every cell of the folder ([engine-counts.mjs](scripts/relate/engine-counts.mjs)). They exit 2 and name the cell and the count when a heat has an error, an unread decision, no turn or no counters, and when the late and missed decisions of the mind or of an arm reach 2% of its turns in a cell. A run without a page has none of these. Above a verdict each prints what it counted. Find out why before you race anything again.
   - **The block replaces one that started nothing,** so its entry has `after`. `learning-mark.mjs` refuses with `... is a retry after plan ...`, while `paired-check.mjs` prints `PASS` or `MISS`. Such a block can settle the falls and overtakes marks only. The learned trees then have no verdict, whatever `paired-check.mjs` prints: stop there and ask the maintainer, with the run that started nothing as the evidence.

4. **60 fps follow-up,** only if `marks.mjs` asks for `sixty`: `node scripts/relate/fill-plan.mjs sixty p1-final-sixty --of p1-final`. The plan file alone, `40 cells`. Read it with `--sixty ../results/p1-final-sixty`.
5. **Second block,** only for the one or two cells that `marks.mjs` printed after `"second"`: `node scripts/relate/fill-plan.mjs second p1-final-second --of p1-final --start SEED --date YYYY-MM-DD --cell garden-wall:2:unpaced`. Two files, `4 cells` for each cell. The gate cannot know which cells missed, so copy them exactly. A cell at 60 fps needs step 4 first. Read it with `--second ../results/p1-final-second`, beside `--sixty` if there was a follow-up.

If a registered block started nothing, its seeds are lost. Register new ones under a new id with `--after p1-final --reason "..."`, where `p1-final` is the block that started nothing. Such a block can settle the falls and overtakes marks only. The learned trees then have no verdict, whatever `paired-check.mjs` prints: stop there and ask the maintainer, with the run that started nothing as the evidence.

**After a lost run.** A run is lost when its branch was rewound or deleted and no ledger lists its block. The `plan` job then refuses the next block, say `p1-retry`, which is spent as well. Three commits mend it:

1. Put the lost entry back as the `plan` job names it, in a commit of the ledger alone, and push it.
2. Give the entry of `p1-retry` `"after": "p1-final"` and a `"reason"` that says it never raced, in another commit of the ledger alone, and push it.
3. Register the new block with `--after p1-retry --reason "..."`. The gate then names both earlier blocks. It refuses `--after p1-final`, because the refused retry counts too.

A block with `after` is judged by `marks.mjs`, but `learning-mark.mjs` refuses it, as the learned trees are judged on the first block only. Then only a ruling in the pull request can settle that mark.

Each cell saves the comparison as `report.json`, the per-heat rule and full-mind observations as `baseline.json`, and the commit, both keys of its code and the plan as `measure.json`. Someone who can dispatch workflows can instead give the first of 100 fresh seeds above 500000 in `held-out-start`, which races the comparison courses on them and on seeds 1–100 in 60 cells. A block the ledger ever listed, or an earlier run raced, is refused. Add the new block to the ledger at once with `"plan": null`, because GitHub’s record of the run expires. Leave the field empty to measure browser frames.

#### Experiment branches

An experiment compares unfinished work on tuning seeds, one GitHub runner per cell, from a work branch without a pull request. It proves nothing about the outcome marks: `marks.mjs` gives no verdict on its results. Use a measurement plan for those.

1. Edit `scripts/relate/experiment-plan.json`. It has the fields of a measurement plan. Give it a new `id` that starts with `exp-`. Each block stays within seeds 1–100. `ablate`, `split` and `flags` may name arms and options that only your branch has, except `--baseline`, `--workers` and others the plan or the workflow sets.
2. Commit the plan on its own, after the code it measures. Only the last commit of a push counts. It must have one parent, change the plan and give it a new `id`. The id of the committed example, `exp-example`, never starts anything, so the example can be put back afterwards.
3. Check with `node scripts/relate/experiment-plan.mjs --branch claude/relate-exp-<name>`, which lists the cells the push would start or says why it starts none.
4. Push with `git push origin HEAD:claude/relate-exp-<name>`. The `plan` job of the **Relate experiment** workflow logs the same answer. An invalid plan fails that job.
5. Wait for the run to finish, from the commit you pushed. This also ends when a cell fails. It gives up when no run has appeared after ten minutes, or after eight hours:

   ```sh
   sha=$(git rev-parse HEAD) state=
   for try in $(seq 480); do
     now=$(gh api "repos/{owner}/{repo}/actions/workflows/relate-experiment.yml/runs?head_sha=$sha" \
       --jq '.workflow_runs[0].status') && state=$now
     if [ "$state" = completed ] || { [ -z "$state" ] && [ "$try" -ge 10 ]; }; then break; fi
     sleep 60
   done
   echo "${state:-no run found}"
   ```

6. Run `node scripts/relate/fetch-measure.mjs <id> --out DIR`. It works while cells are still running and names those missing. Artifacts last 14 days. Use a new folder for each run, because cells already in `DIR` are kept, and add `--run RUN_ID` if the id has run more than once.

A plan has at most 24 cells, ten of which run at once, and a cell at most 100 seeds and 120 minutes. `--learning on` races on one worker, so give it fewer seeds. Pushing the same plan commit to another experiment branch runs it again. So does a `git revert` that brings back an earlier id. A squash merge has one parent, so a squash of a new plan alone starts it. One that brings code beside the plan is refused.

The seed limit binds the plan, not the code on your branch. A plan cannot pass a seed outside the limit to a program, nor a flag or arm holding a whole number above 20000, an exponent (`2e4`) or a hexadecimal number (`0x10`). A race cell fails and uploads nothing unless its results name exactly the seeds it was given. A script with other seeds written in it could still race them and report the right ones, and only reading the script would show that. Never commit one.

- `"script": "split"` runs `scripts/relate/split.mjs` in place of `compare.mjs`. It gets the same arguments, so it must take `--seed-start` and the rest, print a JSON report whose `seeds` lists every seed in order and write `{ "baseline": [...] }` to the `--save-baseline` file, with one list of heats per course and a `seed` in each heat. It must be an ordinary file, not a link.
- `"frames": [1, 4, 6]` adds a cell for each slowdown that builds the game and runs `pnpm test:frames`. Its result is `frames.log`, kept even when a frame budget is missed and the cell fails. The 1× cell took 12 minutes in the first run. A plan with only `id`, `purpose` and `frames` races nothing else.
- On a branch named `claude/relate-exp-verify-<name>`, a block may use seeds 20001–29999 instead. Keep those for checking a finished choice, and never tune on them.

#### Other measurements of the minds

Ordinary CI runs a separate minded quality report for the default graded field. A missed band is visible there and does not fail the job.

Cross-heat learning defaults to off. `--learning on` needs a build with cross-heat recall and fails if the field cannot remember. It uses one worker and an independent session per arm, in course and seed order. Include `learning` in `--ablate` to compare against fresh minds. Within a heat, what a tactic earned is recorded in either learning mode, but acted on only with `payoffs: true`.

The executor diagnostics count a held intent once, with shares over all turns. `payoffTacticChanges` counts learned choices that changed the rule tactic, and `pisteVetoes` counts trials applied to inputs that allowed forks. Both are 0 for the built mind and matter only with `--mind present`. There the `what-if` arm compares actual shortcut entries. `grudgeTacticChanges` counts blocks and shoves that replaced the rule tactic. `respectTacticChanges` counts changes to draft or to stand down against a teammate.

To inspect a heat, run `node scripts/relate/mind-sample.mjs --heats 3 > glacier-rush-heat-sample.json`. It races seven minds alongside an average scripted player on Rising Wolf. The first heat goes to the capture file for `node scripts/relate/load-capture.mjs glacier-rush-heat-sample.json`. Each heat prints query timings, write counts and WebAssembly memory to stderr. Growth starts when all seven minds have opened and measures the high-water mark of the shared instance.

To isolate the cost of retaining belief changes, repeat the same command with `--history off` in a fresh process. Compare the per-rider revision counts, writes, query times and memory. Both runs update the rider’s current beliefs. The history run also prints an example belief and its surviving revisions. [ADR 0056](docs/adr/ADR/0056.md) describes how each mind remembers events across a Circuit and keeps the reasons for a change of belief. Run `node --test tests/feelings.test.js tests/mind-history.test.js tests/race-client.test.js` to exercise both histories and the worker.

The first test in `tests/mind-history.test.js` starts with a fresh WebAssembly instance. At 500 observations, 50 chains of eight revisions must fit within 3 MiB of growth. This temporary limit for Relate 1.7.0 includes space allocated for committed writes. Keep reporting the 2,000-observation result and revisit the original goal of under 1 MiB when the engine can reuse more of that space (#31, #380).

Run `node --test tests/circuit/memory.test.js` for the separate `mind-memory` CI check. It uses a fixed field on Rising Wolf for three passes over the same twelve heats in each of two fresh processes. One records revisions and one updates only the current beliefs. Both keep the course and WASM instance, carry Circuit causes within each pass and close the seven minds between heats. The first heat with history must grow by less than 20 MiB after opening the field. Over three heats history can add at most 25% to growth. On both repeats each heat must match its earlier counts of turns, revisions, restored causes and struck trees written down. The test fails if no rider wrote one.

The repeats check for leaks in bytes, not pages. After each heat has closed its minds, `census` in [the allocator probe](scripts/relate/memory-probe/README.md) counts what Relate still has in use. No heat may leave over 16 KiB more than the same heat a pass earlier. On GitHub at commit `53fa118`, the first repeated heat with history left 2,112 bytes more than the same heat a pass earlier, and no other repeat left more than 800. A deliberate leak of ten small rows per heat left 63 KB. With the course closed as well, under 128 KiB may remain. That run left 54,888 bytes with history and 46,528 without. Page counts cannot show this. The allocator adds pages whenever no free block is long enough for a request, even with tens of MiB free, and WASM memory never shrinks. The test prints page growth for each pass and limits all 36 heats together to 22.5 MiB, the first heat’s 20 plus room for one more copy of the longest log. A Relate upgrade that changes the allocator makes the census throw. Recheck its layout then.

`movesShare` is the fraction of all mind turns that overrode the rule tactic or supplied a different lane to the follower. It counts each intent once. It does not count holds, so going round a struck tree is **not** in this figure. The reason rows count the log, including explicit returns to the rule. Silent turns count only in the denominator. Headless turns are awaited without a time budget, so use the frame test for live late and skipped counts. `pnpm relate:quality -- --policy mind` gives the race-quality bands for a minded field.

### Inspect a race

Run `pnpm dev` and open [Rising Wolf with both debug views](http://localhost:5173/?run=13&rivals=7&minds=debug&graphs=debug). The flags work independently in the web build.

- With `minds=debug`, pause and choose **Rider minds**. Pick a rider and a section. In replay, press F2 or tap **Rider minds** to view the snapshot from the pause or finish.
- With `graphs=debug`, press F3 to hide or reopen the graphs. Page Up and Page Down change riders. F6 cycles graphs and F7 selects a node. Tap a node to pin it and see its properties. Selecting a spot also marks it on the snow.
- On a controller, hold Back and press A to toggle the graphs or B to inspect a replay. While holding Back, use D-pad up and down to change riders, left to change panels and right to select a node. A tap of Back opens or exits replay.

See [ADR 0058](docs/adr/ADR/0058.md) for the read limits, graph lifetimes and separation from the developer query page.

## Golden heats

`tests/fixtures/golden-heats/` holds one seeded eight-rider heat per course under rules 1, one file per course id. Later rules versions keep their own sets: `golden-heats-v2/` for rules 2, `golden-heats-v4/` for trick and boost economy v2 ([ADR 0040](docs/adr/ADR/0040.md)), which only simulation and tests run, and `golden-heats-v2-policy-v2/` for the cast on rider policy v2. The graded range has two sets on Logan Pass, Lake McDonald and Rising Wolf (grades 1, 7 and 13): `golden-heats-v3-policy-v3/` for the cast under rules 3, and `golden-heats-v1b-policy-player/` for the scripted novice, average and expert players under rules `1b`, whose shots go through the aim, breath and sight clicks that no rival uses. Each also pins every rider's hits, spares, pulse, targets and time at each range. The sets for rules 1 and 2 must also match exactly, with no tolerance. `tests/golden-heats.test.js` compares a fresh run with each: counts, finishing order and passes exactly, time within 0.25 s and score within 1%. When a change to `src/race.js`, `src/ski-contact.js`, `src/freestyle.js`, `src/wildlife.js`, `src/snowpack.js`, `src/heat.js` or `src/rivals/policy.js` is meant to alter results, run `node scripts/relate/golden.mjs --write` and commit the changed files in the same pull request. Say in the description what changed. Without `--write` the script prints which courses differ from the saved heats, with the same tolerances as the test. A heat that has not finished after 900 race seconds stops the script with an error rather than being saved.

Golden heats must give the same bits on every platform, so the simulation and course building use [portable-math.js](src/portable-math.js) rather than `Math.sin`, `Math.exp`, `**` and the other approximated functions ([ADR 0045](docs/adr/ADR/0045.md)). `tests/portable-math.test.js` fails on a native call in any module a heat or `makeCourse` reaches. `tests/golden-trace.test.js` traces one heat tick by tick, under rules 2 and rules 4 on the same course, against `tests/fixtures/golden-trace/`, and `--write` refreshes that trace too. When it fails on another machine, its message names the first course section or tick that differs, with the values there. Run the command it prints, `node scripts/relate/trace.mjs --at N` or `--course SECTION BLOCK`, on your machine and compare.

## Frozen rival policies

The rider policies `baseline`, `v2` and `v3` are frozen: rider minds are compared against them, and a rider whose mind is silent races as its control, `v2` under rules 2 and `v3` under rules 3. The golden heats guard the policies in every checkout, and the silent-mind tests in `tests/intent.test.js` race silent fields against their controls.

Before merging a Relate change, update your checkout from `main` and race it against a checkout of `main` with no mind bound:

```sh
node scripts/relate/frozen-policies.mjs --compare ../main --jobs 4
```

It races every course at five seeds in each configuration the script lists, and every golden heat. It compares the exact position, speed, counters, tactic and inputs of every rider on every tick, the event log and splits, and the finish. It lists each heat that differs, says when a course, its baked lines or the cast changed, and ends with the number of heats that differ. Put that line in the pull request. A Relate change should print 0: put any behaviour that moves a heat behind a mind, a new policy or a new rules version instead.

The baked lines are an input of the race, so after a re-bake most `v2` and `v3` heats differ. To show that the policy code did not change, copy your checkout, put `main`’s `src/assets/lines/` and `src/assets/packs/` back in the copy, commit there and compare that with `main`. It should print 0.

## Golden map logs

`tests/map-golden.test.js` draws each 2D map surface through the Atlas into a stub canvas context from `tests/map-calls.js` that records every call and style change, rounded to 0.01 px. Its scenes cover the course map for Logan Pass and Rising Wolf at the park, course and close zooms, the probe, the in-race map, a trail section, the flight chart, both minimaps, the course card, a phone-sized map, every overlay in both units and both colour sets, and the cockpit's map. The relief painter is stubbed, so pixels never enter the logs. The test compares a hash of each log with `tests/fixtures/map-golden.json`. When a change is meant to alter what a map draws, run `node tests/map-golden.test.js --write` and commit the changed fixture with it. Say in the description which scenes changed and why. To see what changed, run the test with `MAP_GOLDEN_DUMP=<dir>` before and after the change and diff the two folders.

The [map style guide](docs/cartography/style.md) has the palette, the scale bands and a short guide to [adding a map layer](docs/cartography/style.md#adding-a-map-layer).

## Course lint

`tests/course-lint.test.js` builds a graph of every course from [lattice.js](src/relate/lattice.js) and runs six rules from `src/relate/statements/course-lint.js` over it:

- `gate-reach`: each gate can be reached from the gate before it on the same line.
- `start-finish`: the centre lane at the start reaches the centre lane at the finish.
- `fork-passable`: each forest fork can be entered from the piste, ridden through and left again.
- `gem-tree`: no crystal sits within a tree's radius plus 1 m.
- `jump-ice`: no jump lands on icy cells. The landing window is `landingWindow` in [freestyle.js](src/freestyle.js): the touchdown span from the same `jumpLanding` and `cruiseSpeed` functions that `Race` uses, padded by half a station. The [snowpack](src/snowpack.js) grooms the same window.
- `gate-tree`: no tree stands within 1.5 m of a gate's centre line.

The violations that existing courses already have are listed in `tests/fixtures/course-lint-known.json`, and the test fails on any difference from that list. Don't move gates, crystals or trees just to make the lint pass. When a course or rule change fixes or adds a violation on purpose, update the fixture in the same pull request and say why.

## Baked lines and course packs

Each course ships three [baked lines](docs/assets.md#rebuild-the-baked-lines) in `src/assets/lines/` and a read-only [Relate pack](docs/assets.md#rebuild-the-course-packs) in `src/assets/packs/`. Both record the `latticeHash` of the course lattice they came from. When a change to a course, the snow, the features, [lattice.js](src/relate/lattice.js), the speeds or the `branch` table in [speed.js](src/speed.js) or `STEP` in [terrain.js](src/terrain.js) changes the lattice, `tests/lines.test.js` and `tests/packs.test.js` fail with a reminder. Run `pnpm relate:bake`, then `pnpm relate:packs`, and commit the regenerated files with the change. When a line moves, the golden heats of policies `v2` and `v3` move with it: refresh them with `node scripts/relate/golden.mjs --write`. The packs need the `relate` CLI 1.6 or later; say which version built them in the description. Normal builds and tests use the tracked files and need no CLI.

## Credits check

`tests/provenance.test.js` checks that every asset in the [release inventory](scripts/release.mjs) has a source in `scripts/relate/provenance.json`, that every third-party source's credit lines appear in [credits.txt](public/credits.txt) and that every listed source is still used. A source name in `assets` that matches no entry in `sources` fails the check too. When you add, replace or remove a shipped asset, update `provenance.json` in the same pull request: `sources` holds each source's name, licence, whether it is third-party and its credit lines, and `assets` maps asset path patterns (`*` matches anything) to source names. Leave an unknown licence empty rather than guessing, and say so in the description.

## Open a pull request

Explain the change, link any issue and list the checks you ran. Include before and after captures for visible changes. For performance work, include course, hardware, browser, viewport and measurements. Record substantial new architecture choices in the [Relate vault](docs/adr/README.md#add-a-record).

Keep the lockfile in sync with dependencies. Include the origin, license and transformation steps for new data, art or sounds. Update [credits](public/credits.txt), the [credits check](#credits-check), [art notes](ART.md) and [asset instructions](docs/assets.md) where relevant. Keep local caches, raw source downloads, video captures and generated builds out of the pull request.
