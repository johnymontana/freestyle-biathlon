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

## Golden heats

`tests/fixtures/golden-heats.json` holds one seeded eight-rider heat per course, and `tests/golden-heats.test.js` compares a fresh run with it: counts, finishing order and passes exactly, time within 0.25 s and score within 1%. When a change to `src/race.js`, `src/ski-contact.js`, `src/freestyle.js`, `src/wildlife.js`, `src/snowpack.js`, `src/heat.js` or `src/rivals/policy.js` is meant to alter results, run `node scripts/relate/golden.mjs --write` and commit the new file in the same pull request. Say in the description what changed. Without `--write` the script prints how the saved heats differ from the current ones.

## Open a pull request

Explain the change, link any issue and list the checks you ran. Include before and after captures for visible changes. For performance work, include course, hardware, browser, viewport and measurements. Record substantial new architecture choices in the [Relate vault](docs/adr/README.md#add-a-record).

Keep the lockfile in sync with dependencies. Include the origin, license and transformation steps for new data, art or sounds. Update [credits](public/credits.txt), [art notes](ART.md) and [asset instructions](docs/assets.md) where relevant. Keep local caches, raw source downloads, video captures and generated builds out of the pull request.
