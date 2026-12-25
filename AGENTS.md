# Working on Glacier Rush

This guide applies throughout [johnymontana/freestyle-biathlon](https://github.com/johnymontana/freestyle-biathlon). Start with the [README](README.md), [player guide](docs/gameplay.md) and [contribution guide](CONTRIBUTING.md).

## Set up and verify

Use Node.js 22.12+ and pnpm 10. Run `pnpm install --frozen-lockfile`, then `pnpm dev`. The Vite URL accepts permanent numbers (`?run=13`) and IDs (`?run=rising-wolf`). No API keys, Python, GIS tools or database are needed for normal builds.

- Run `pnpm format:check`, `pnpm test`, `pnpm build` and `pnpm offline` before handing off changes. Use `node --test tests/replay.test.js` or another focused file while iterating.
- CI also runs `pnpm size`, `pnpm perf`, `pnpm test:e2e` and `pnpm test:coverage`. Run the first three locally when a change could affect bundle size, simulation speed or start-up. When growth or a slowdown is intended, refresh the budget with `node scripts/size-budget.mjs --update` or the baseline with `node scripts/perf.mjs --update`, and say why in the pull request.
- Timing limits are stated in calibration units, not milliseconds. `scripts/calibration.mjs` times a fixed workload from `src/frame-trial-heat.js`; `pnpm perf` divides by it and fails above 3× the baseline, and the `Heat.update` test in `tests/heat.test.js` must stay under a 400th of a unit for eight riders. The shortcut trial in `tests/timing/shortcut.test.js` is also held to 1.5 times a fixed Relate transaction, because the unit follows WASM speed only loosely. Raise a share only with measurements in the pull request.
- For visible changes, try Logan Pass (`?run=1`) and Rising Wolf (`?run=13`). Check a carve, a jump, a landing, a range and replay. Verify the affected touch controls on a narrow viewport. Report what you tested and any gaps.
- For packaging changes, preview `dist/` with `pnpm preview`. Open `Glacier-Rush.html` directly with the network disabled. Both builds must carry `LICENSE` and `public/credits.txt`.
- For [Vercel](README.md#deploy-to-vercel), keep web build inputs in `.vercelignore`’s allowlist. The build checks the hashed assets and regional maps. Keep mutable files outside `dist/assets/` and local `.vercel/` settings out of Git. See [ADR 0016](docs/adr/ADR/0016.md).

## Code boundaries

- `src/main.js` owns browser events, modes and the render loop. Keep scoring, phase transitions and timing in `src/race.js`. Inject randomness for repeatable race tests.
- `src/terrain.js` projects into local metres. East increases x and south increases z. `src/geo.js` and `src/descents.js` define routes. Each course has a permanent `id` and a permanent one-based `run` number. Never reuse either or derive them from list order. Keep `region` and `west` with the route. See [ADR 0015](docs/adr/ADR/0015.md) and extend [the compatibility tests](tests/course-identity.test.js) when adding courses.
- `src/snowpack.js` supplies the surface to rendering and `src/ski-contact.js`. Check contact, joint reach and landing recovery in `src/motion.js` when changing snow or skier geometry.
- `src/world.js` renders the scene. Preserve the ability to seek in `src/replay.js` without mutating race state, repeating scoring or re-rolling wildlife. Capture new pose inputs if replay needs them.
- Keep game assets local. Import them through Vite so both builds work. Track the processed assets in `src/assets/`, including `geo/glacier.bin`, the GLBs in `models/`, audio and cue sheets. See [asset regeneration](docs/assets.md) and [art provenance](ART.md). Keep source rasters, editable scenes, captures, caches and generated distributions out of Git. Update credits and [`scripts/relate/provenance.json`](CONTRIBUTING.md#credits-check) when adding, replacing or removing a shipped asset.

## Use the Relate development tools

The heat, rival policy and scripts below run in Node tooling and tests. The game never imports `scripts/relate/` or `src/relate/planner.js`; the planner waits for Relate 3 to wire it in. It uses `src/heat.js`, and loads `src/rivals/policy.js` with the baked lines from `src/relate/lines.js` only for a heat: a Quick Run heat behind `?rivals=N` (0–7) or another format's field, a Time Challenge and the Circuit. The formats are in `src/formats.js`. The rules versions are `RULESETS` in `src/race.js`. The graded range is the default: a heat with rivals races `3` and a run alone `1b`, and `?rules=1` keeps a heat on `1b`. `?range=1` keeps the old range for one release, as `2` in a heat and `1` alone or with `?rules=1`; `?range=2` still selects the graded range (see `rulesFor` in `src/rivals/field.js`, [ADR 0036](docs/adr/ADR/0036.md) and [ADR 0050](docs/adr/ADR/0050.md)). Version `4`, trick and boost economy v2 ([ADR 0040](docs/adr/ADR/0040.md)), runs in simulation and tests only; the game never starts it. Relate runs in the game only behind `?relate=1` in the web build: the course pack, the rider minds, the heat event graph behind the stories, and the career store, all below. See [ADR 0027](docs/adr/ADR/0027.md) and [ADR 0028](docs/adr/ADR/0028.md).

- The rival cast lives in the `docs/cast/` vault ([README](docs/cast/README.md)). Edit a rider's note, run `pnpm cast` to regenerate `src/rivals/cast.js`, and run `node --test tests/cast.test.js`. Rider ids are permanent like course ids.
- `src/heat.js` steps several `Race` instances as one heat with a shared clock, events, splits and passes. It must not import `three`, the DOM or audio. `src/rivals/policy.js` holds the frozen `baseline` rider policy. Golden heats depend on it, so add a new policy rather than changing it. `src/speed.js` holds the rider's ground-speed model, which `Race`, the lattice and the course lint share. Policy `v2` (#152) is the `rival` policy with the tactics in `src/rivals/tactics.js`; it has its own golden heats, and the race-quality gate races it. Policy `v3` (#323) skis as `v2`, shoots the graded range with `src/rivals/marksman.js` and takes the range tactics of `src/rivals/tactics.js` (#324), which it logs as `tactic` heat events; the game races it in rules 3 heats, and its golden heats are on three courses (#328).
- Keep Cypher in `src/relate/statements/` as named constants and reach Relate only through `scripts/relate/engine.mjs` or `src/relate/engine.js`. Put predicates that read row variables in `WHERE`, not in inline properties (relatedb/relate#2165).
- `src/relate/lattice.js` turns a course into stations every `STEP` metres (defined in `src/terrain.js`) with fast, safe and show costs in `PROFILES` order, and `latticeHash` fingerprints it. `src/relate/planner.js` plans over it and `scripts/relate/bake.mjs` writes `src/assets/lines/<id>.json`, which `src/relate/lines.js` loads without Relate. Keep `src/freestyle.js` free of lattice imports; `landingWindow` adds its own half-station pad.
- `scripts/relate/packs.mjs` writes one read-only bundle per course to `src/assets/packs/`. In the web build, `src/relate/world.js` opens the current course's pack on the loading screen through a lazy import of `src/relate/pack.js`, only with `?relate=1`, and frees it at the menu. A missing or stale pack falls back to building the graph in the page. `__RELATE__` compiles all of this out of `Glacier-Rush.html`, and `tests/distribution.test.js` checks that.
- After a change to a course, the snow, the features, the lattice or `STEP`, run `pnpm relate:bake` then `pnpm relate:packs` and commit the results. `tests/lines.test.js` and `tests/packs.test.js` fail on a stale `latticeHash`. After a change to the graded range or its shooters alone, `node scripts/relate/bake.mjs --par 3,1b` refreshes only those pars. Re-bake after a change to rules 2 contact, tow, holds or wipeouts too: no test catches a stale rules 2 par (`rulesPar`). The packs need the `relate` CLI 1.6+; normal builds do not.
- With `?relate=1`, every heat with a field, including the Circuit, races the minded policy in `src/rivals/minded.js`. Each rival has a private relate. `src/relate/minds.js`, `think.js` and `scheduler.js` let one rider think at a time and skip a turn when Relate has spent 2 ms of the page’s time. With the race worker that counts only messages, a turn’s calls follow one another and its writes are one record (`src/relate/record.js`). Without it they are paced across frames. Intents from `src/rivals/intent.js` take effect after twelve ticks or when a late turn resolves. Preserve the draws of v2 and v3 so a silent mind races exactly as its control: v2 under rules 2, v3 under rules 3. Tapes store intents and their holds so `tapedMinds` can re-race the heat without Relate. See [ADR 0051](docs/adr/ADR/0051.md) and [rider minds](CONTRIBUTING.md#rider-minds).
- `MIND` in `src/relate/minds.js` is the mind the game opens. A rider that hit a tree on the piste in this heat, or saw one hit, goes round it from its next turn on. That choice is a hold (`src/rivals/holds.js`), which lasts until the rider is past the tree and is the only choice of a mind that changes the policy’s steer. Its other intents name a tactic, from how the rider feels about another or to recover. The map’s routes, lanes round ice and wells, the shortcut trial and acting on payoffs are off, and stay for comparisons. See [ADR 0060](docs/adr/ADR/0060.md).
- With no mind bound, `baseline`, `v2` and `v3` race exactly as on `main`. Before merging a Relate change, run `node scripts/relate/frozen-policies.mjs --compare <checkout of main> --jobs 4` and put its last line in the pull request. The golden heats and the silent-mind tests in `tests/intent.test.js` guard the policies between merges. See [frozen rival policies](CONTRIBUTING.md#frozen-rival-policies).
- Run `node --test tests/intent.test.js tests/mind.test.js tests/mind-loop.test.js tests/mind-holds.test.js tests/mind-late.test.js tests/mind-measures.test.js tests/holds.test.js tests/perceive.test.js` while iterating. Before handing off add `tests/mind-*.test.js tests/minds-equal.test.js tests/capture-holds.test.js tests/crash-source.test.js tests/payoff-choice.test.js tests/record-abort.test.js tests/relate-batches.test.js tests/relate-off.test.js`, which race whole heats for several minutes, and `pnpm test:timing` alone. For the comparison and judging tools run `node --test tests/code-key.test.js tests/compar*.test.js tests/engine-counts.test.js tests/experiment-plan.test.js tests/fill-plan.test.js tests/first-block.test.js tests/held-out.test.js tests/learning-mark.test.js tests/marks.test.js tests/marks-real.test.js tests/measure-plan.test.js tests/memory-census.test.js tests/paired-check.test.js tests/split-field.test.js`, and for the browser frame check’s own arithmetic `tests/frame-marks.test.js tests/tree-log.test.js`. After changing a runner in CI or `scripts/test-shards.mjs` run `tests/test-shards.test.js`. Compare minds with v2 using `node scripts/relate/compare.mjs --seeds 10`. Run `pnpm test:frames` after `pnpm build` for the browser frame budget.
- The career store (ADR 0047) runs in `src/relate/career-worker.js`, opens at the first heat's results only with `?relate=1`, and is compiled out of `Glacier-Rush.html`. `fieldDone` in `src/main.js` writes each heat once the field has finished. Backup and restore go through `src/relate/rows.js`, which validates a file as untrusted input before any engine sees it. Run `node --test tests/career-store.test.js tests/career.test.js tests/rows.test.js` while iterating and `pnpm test:career` (Chromium, WebKit and Firefox, from a local Playwright install) after changing the worker, the lock or the fallbacks.
- `pnpm relate:quality -- --range` judges the graded range: the reference shooters in `scripts/relate/shooter.mjs` and policy v3's field at every grade, against the `range` bands of `scripts/relate/quality-bands.json`. Run it after changing `src/range-grades.js`, `src/marksmanship.js`, `src/rivals/marksman.js` or the range tactics.
- `pnpm relate:heats -- --courses all --seeds 5` simulates heats (`--rules 3` on the graded range), and `pnpm relate:balance` reports on them. See the [balance report](docs/balance.md).
- `pnpm test` runs the [course lint](CONTRIBUTING.md#course-lint), [golden heats](CONTRIBUTING.md#golden-heats) and [credits check](CONTRIBUTING.md#credits-check). When a change to the race, skier contact, tricks, wildlife, snow, heat or rival policy is meant to alter results, run `node scripts/relate/golden.mjs --write`, which also refreshes the golden trace in `tests/fixtures/golden-trace/`, and say why in the pull request.
- Code a heat or `makeCourse` reaches uses `src/portable-math.js`, never `Math.sin`, `Math.exp`, `**` or another approximated native function ([ADR 0045](docs/adr/ADR/0045.md)). `tests/portable-math.test.js` fails on a native call. When the golden trace differs on another machine, run the `node scripts/relate/trace.mjs --at N` or `--course SECTION BLOCK` command its message prints on both machines and compare. Never move gates, crystals or trees to make the lint pass. Update `tests/fixtures/course-lint-known.json` only when a violation changes on purpose.
- Run `node --test tests/heat.test.js tests/rival-policy.test.js tests/golden-heats.test.js tests/balance.test.js tests/course-graph.test.js tests/course-lint.test.js tests/provenance.test.js` while iterating. For the lattice, lines and packs add `tests/lattice.test.js tests/planner.test.js tests/lines.test.js tests/packs.test.js tests/relate-pack.test.js tests/relate-world.test.js tests/distribution.test.js`. To check pack loading in a browser, open `?relate=1&run=13` and read the monitor's Relate line (G).

## Edit the tour and helicopter

- Read [ADR 0024](docs/adr/ADR/0024.md) and the [flight controls and landing rules](docs/gameplay.md#heli-ski-tour). Keep physical clearance in `src/flight-ground.js` independent of the moving mesh in `src/flight-terrain.js`. Use `src/scene-assets.js` to share the tree atlases and decoded forest geometry across modes.
- Keep site IDs in `src/flight-sites.js` stable for `src/tour-records.js`. A drop may serve several courses. Check the shared Hidden Lake Overlook, the separate pickup after each finish and resume from a marked stop. Quick Run and replay must leave the tour intact.
- Follow the [Blender helicopter guide](docs/blender.md#helicopter). Commit `scripts/helicopter.py` and the exported GLB together. Keep camera and panel anchors aligned with `src/helicopter-views.js`. Match rotor pivots and skid endpoints to `src/airframe.js` for the contact checks in `src/touchdown.js`.
- Flight rules 1 is frozen ([ADR 0049](docs/adr/ADR/0049.md)): `?flight=1` must fly exactly as before, and its tests stay unmodified. Put new flight behaviour in `src/flight-rules2.js` or a module it imports, which the game loads lazily for every tour flight unless `?flight=1`, and keep `Flight`, `Autopilot` and `Touchdown` to thin hooks into it. The Handling setting scales the air and the help, never the landing limits. Use no `Math.random` in the air or on the ground.
- Flight rules 2 by file:
  - Air and power: `src/flight-air.js` (wind, gusts and vertical air as pure functions), `src/flight-power.js` (power, torque, ground effect, settling), `src/flight-motion.js` (the shared step and cruise).
  - Sites and landings: `src/flight-grades.js` (the pilot grade table by site id), `src/flight-zones.js`, `src/flight-landing2.js` (slope and toe-in), `src/flight-strikes.js`, `src/flight-whiteout.js`, `src/flight-score2.js`.
  - People and progress: `src/flight-group.js`, `src/flight-lines.js` (all words for the briefing and radio), `src/flight-briefing.js`, `src/flight-radio.js`, `src/flight-school.js`, `src/logbook.js`, `src/flight-records.js` (storage keys and their checks).
  - What the player sees, feels and hears: `src/flight-instruments.js`, `src/flight-feel.js`, `src/flight-camera.js`, `src/flight-model.js`, `src/flight-pads.js`, `src/flight-dressing.js`, `src/flight-markers.js`, `src/flight-snow.js`, `src/flight-plumes.js`, `src/flight-figures.js`, `src/flight-mountain.js`, `src/audio/flight-cues.js` and `src/audio/flight-sound.js`. These read the flight and never write to its motion.
- A change to a grade, a limit, a key or a score part also changes the tables in the [player guide](docs/gameplay.md#flight-rules-2).
- Run `node --test tests/flight-*.test.js tests/helicopter-*.test.js tests/autopilot.test.js tests/touchdown.test.js tests/heli-ski-tour.test.js tests/tour-records.test.js tests/logbook.test.js`. `pnpm flight:report -- --rules 1` must stay byte-identical unless new terrain data lies under a route (see the note in [ADR 0049](docs/adr/ADR/0049.md)); check `--rules 2` arrivals after tuning (CI flies it in the `pilot` job). Inspect all three views and touch controls in portrait and landscape. Check controller selection at landing and results.

## Edit the range and the finish

- The graded range ([ADR 0050](docs/adr/ADR/0050.md)) runs only where the ruleset has `range: 2`. Keep rules 1 and 2 byte for byte. `src/marksmanship.js` holds aim, hold, wind and impacts in target units, `src/range-grades.js` the grade of each course by permanent id, `src/range-bank.js` the bank and lane layout; none of them imports `three`, the DOM or audio. `src/sight-view.js` holds the sight shift for the camera. Range sounds are synthesized from `src/audio/range-cues.js`, and the prone and standing poses come from `Race.rangePose`.
- Run `node --test tests/marksmanship.test.js tests/range-grades.test.js tests/range-bank.test.js tests/range-cues.test.js tests/sight-view.test.js tests/poses.test.js tests/formats.test.js`. In the browser, try `?run=1` and `?run=13` with the mouse, a controller and touch, a heat with `&rivals=3`, and the old range with `&range=1`.
- The rider select and line-up card live in `src/prerace/`, and the finish flow, results board, awards and podium in `src/finish/`. `src/finish/flow.js` is a clock with no DOM; skipping or slow motion must never change a result. Run `node --test tests/prerace.test.js tests/finish.test.js tests/hud-field.test.js`.

## Edit the maps

- Read the [map style guide](docs/cartography/style.md) and [ADR 0048](docs/adr/ADR/0048.md). `src/carto/` draws every 2D map from layer lists in `compose.js`. It must not import `three` or touch the page; `src/atlas.js`, `src/flight-maps.js` and `src/run-map.js` own canvases and events, and `src/relief.js` schedules the tiles. All of it loads after the title screen, off the entry chunk.
- Keep colours, widths and type in `src/carto/style.js` and unit conversion in `src/carto/units.js`. State stays in metres. Maps only display: they never change courses, races or replays.
- A new layer needs a key entry, a row in [the credits](docs/cartography/credits.md) and a golden scene. Follow [Adding a map layer](docs/cartography/style.md#adding-a-map-layer).
- Run `node --test tests/carto-*.test.js tests/map-*.test.js tests/course-map.test.js tests/ski-minimap.test.js tests/flight-atlas.test.js`, then `node --test tests/e2e/maps.e2e.js` after `pnpm build` and `pnpm offline`. Regenerate the map logs with `node tests/map-golden.test.js --write` only for an intended change.
- Look at the course map at each zoom, the profile, the ski and flight mini-maps, the flight chart, the cockpit and the run map, on desktop and a 390 px phone, in both units and both colour sets.

## Edit the title screen

Keep the [artwork](ART.md#title-screen), `src/title-art.js` and the CSS selectors in `src/style.css` in sync. The [release inventory](scripts/release.mjs) uses the same names. Run `node --test tests/distribution.test.js` and check every crop on desktop and phone. Verify one scene downloads on a fresh web visit, dialogs keep it stable and returning from flight or skiing picks a different scene even offline. See [ADR 0025](docs/adr/ADR/0025.md).

## Edit the skier

- Read the [Blender guide](docs/blender.md) and [ADR 0020](docs/adr/ADR/0020.md). Normal builds use the tracked GLB. Running `scripts/skier.py` without `--source` replaces both the local `.cache-assets/skier.blend` and the GLB. Save manual work under a separate name first.
- Keep the generator and exported model in sync. Preserve bone names, rest lengths, mesh names and shape keys used by `src/motion.js` and `src/rider.js`. Check material names, vertex colours and UVs against `src/tailoring.js`. Keep deformation reproducible from a single replay frame.
- Run `node --test tests/poses.test.js tests/motion.test.js tests/replay.test.js`. With `pnpm dev`, inspect both sides of a carve, a grab and a landing at `/scripts/skier.html` before the course checks above. Check boot contact, pole clearance and the same pose after seeking backwards.

## Edit wildlife and trees

- See the [Blender library guide](docs/blender.md#wildlife-and-forest) and [ADR 0021](docs/adr/ADR/0021.md). The authoring recipes in `scripts/nature/` feed `scripts/nature.py`. Save custom scenes separately before rebuilding. Use `--source` to export one edited scene. Track the recipes and compressed GLBs together.
- A rider's jump may clear a crossing animal only where the ruleset has `leaps` (`1b` and `3`, [ADR 0059](docs/adr/ADR/0059.md)). Each species' `clear` height in `src/wildlife.js` follows its model, so check it when an animal's size changes.
- Preserve animal pivots, the `Rings` UVs and bind metadata used by `src/nature.js` and `src/gait.js`. Check foot contact, gaze, the climbing goat, pack variants, wing motion and replay. Keep the forest’s two variants, both detail levels, `Wind` UVs and atlas order. Rebuild [distant silhouettes](ART.md#winter-vegetation) when the outline changes.
- Run `node --test tests/forest.test.js tests/wildlife.test.js tests/poses.test.js tests/replay.test.js`. Inspect `/scripts/nature.html` on the dev server and both guides in the pause menu.

## Use the Relate ADR vault

Read relevant [architecture decision records](docs/adr/README.md) before changing a shared contract, format, data pipeline or cross-cutting design. The Markdown is the source of truth for the decisions. Inspect the current implementation and tests for actual behavior. `status` records review, `availability` records implementation.

Browse [the notes](docs/adr/ADR/) directly or install the [Relate CLI](https://github.com/relatedb/relate) 1.6+. Run `relate --version` from the repository root. No database setup is needed. Read [ontology.yaml](docs/adr/ontology.yaml) or inspect it with the CLI.

```sh
RELATE_PREVIEW=ontology relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl 'CALL db.ontology.get()'
```

Find implemented terrain decisions, read the replay decision by its string ID, then find records that depend on or refine the terrain grid.

```sh
relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl \
  'MATCH (a:ADR {area: "terrain", availability: "implemented"}) RETURN a.name, a.title ORDER BY a.name LIMIT 20'

relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl \
  --param 'id="0006"' 'MATCH (a:ADR {name: $id}) RETURN a.title, a.status, a.availability, a.body'

relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl \
  'MATCH (a:ADR)-[r]->(b:ADR {name: "0002"}) RETURN a.name, a.title, type(r) ORDER BY a.name LIMIT 20'
```

Find the records that govern a file by its repository path.

```sh
relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl \
  --param 'file="src/replay.js"' 'MATCH (a:ADR) WHERE $file IN a.governs RETURN a.name ORDER BY a.name LIMIT 20'
```

For a lasting design change, follow the [template and review procedure](docs/adr/README.md#add-a-record). Choose the next unused ID above the highest `docs/adr/ADR/NNNN.md`. Use a quoted four-digit `name`, `status: proposed` and the appropriate `availability`. Link evidence, add a row to the index and point typed links at existing records, for example `DEPENDS_ON: ["[[ADR/0002]]"]`.

Use `REFINES` for compatible changes and `SUPERSEDES` for replacements. Preserve earlier notes and only update their decision status after maintainer review. Edit Markdown directly, run `node --test tests/adr.test.js` and verify the links with read-only queries. Keep generated Relate state, logs and locks out of Git.
