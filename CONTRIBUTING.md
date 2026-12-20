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
- On Logan Pass, charge the first ramp, link tricks, land and take a forest fork. Reach a target range and check hits and misses.
- On Rising Wolf, carve across the moguls. Press I, loop a highlight, switch cameras and return to the same point in the race.
- Open the map, scout a course and check the elevation profile. For UI changes, check touch controls and a narrow screen.
- For asset or packaging changes, try `pnpm preview` and open `Glacier-Rush.html` directly offline. Return to the main menu from flight and skiing. Check that the title image changes, the course stays selected and the browser reports no asset failures. For artwork changes, compare the same scene in portrait and landscape.

### Capture a heat for a bug report

Add `capture=1` to a heat’s address, for example `?run=13&rivals=7&capture=1`. The pause menu and the results panel then offer **Save heat log**, which downloads `glacier-rush-heat-<course id>-<seed>.json`. The file holds the build, the course `id` and `run`, the rules version, the seed, the start, the graphics profile, the browser family, every rider with its persona, and the heat’s events, splits and standings in order. It holds no player name, settings, storage contents or input recording, and nothing is sent anywhere. Attach it to the issue. A capture taken from the pause menu has the standings so far and `settled: false`. The course, rules, seed, start, policy and penalties are enough to race the rivals again, but not the player, whose input is not recorded. The format is defined in `src/heat-capture.js` and [ADR 0040](docs/adr/ADR/0040.md).

Load a capture into an in-memory relate as the heat event graph (ADR 0029) and print the standard heat queries: the event count, events by kind, standings at the last common split, gaps, passes, duels and the result. `--json` prints the same as JSON.

```sh
node scripts/relate/load-capture.mjs glacier-rush-heat-rising-wolf-123456.json
```

With the [Relate CLI](https://github.com/relatedb/relate) 1.6+ on `PATH`, `--out` also writes an on-disk store to explore. Keep it out of Git.

```sh
node scripts/relate/load-capture.mjs glacier-rush-heat-rising-wolf-123456.json --out heat.rl
relate query --database heat.rl --read-only --mode jsonl \
  'MATCH (e:Event)-[:PASSED]->(b:Rider) MATCH (e)-[:BY]->(a:Rider) RETURN e.t, a.name, b.name ORDER BY e.t'
```

## Golden heats

`tests/fixtures/golden-heats/` holds one seeded eight-rider heat per course, one file per course id, and `tests/golden-heats.test.js` compares a fresh run with it: counts, finishing order and passes exactly, time within 0.25 s and score within 1%. When a change to `src/race.js`, `src/ski-contact.js`, `src/freestyle.js`, `src/wildlife.js`, `src/snowpack.js`, `src/heat.js` or `src/rivals/policy.js` is meant to alter results, run `node scripts/relate/golden.mjs --write` and commit the changed files in the same pull request. Say in the description what changed. Without `--write` the script prints which courses differ from the saved heats, with the same tolerances as the test. A heat that has not finished after 900 race seconds stops the script with an error rather than being saved.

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

Each course ships three [baked lines](docs/assets.md#rebuild-the-baked-lines) in `src/assets/lines/` and a read-only [Relate pack](docs/assets.md#rebuild-the-course-packs) in `src/assets/packs/`. Both record the `latticeHash` of the course lattice they came from. When a change to a course, the snow, the features, [lattice.js](src/relate/lattice.js) or `STEP` in [terrain.js](src/terrain.js) changes the lattice, `tests/lines.test.js` and `tests/packs.test.js` fail with a reminder. Run `pnpm relate:bake`, then `pnpm relate:packs`, and commit the regenerated files with the change. The packs need the `relate` CLI 1.6 or later; say which version built them in the description. Normal builds and tests use the tracked files and need no CLI.

## Credits check

`tests/provenance.test.js` checks that every asset in the [release inventory](scripts/release.mjs) has a source in `scripts/relate/provenance.json`, that every third-party source's credit lines appear in [credits.txt](public/credits.txt) and that every listed source is still used. A source name in `assets` that matches no entry in `sources` fails the check too. When you add, replace or remove a shipped asset, update `provenance.json` in the same pull request: `sources` holds each source's name, licence, whether it is third-party and its credit lines, and `assets` maps asset path patterns (`*` matches anything) to source names. Leave an unknown licence empty rather than guessing, and say so in the description.

## Open a pull request

Explain the change, link any issue and list the checks you ran. Include before and after captures for visible changes. For performance work, include course, hardware, browser, viewport and measurements. Record substantial new architecture choices in the [Relate vault](docs/adr/README.md#add-a-record).

Keep the lockfile in sync with dependencies. Include the origin, license and transformation steps for new data, art or sounds. Update [credits](public/credits.txt), the [credits check](#credits-check), [art notes](ART.md) and [asset instructions](docs/assets.md) where relevant. Keep local caches, raw source downloads, video captures and generated builds out of the pull request.
