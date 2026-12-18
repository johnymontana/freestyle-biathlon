# Glacier Rush

Fly a helicopter from West Glacier to a ski start, then race down one of 13 courses in Montana’s Glacier National Park. Link tricks on the way down, pick a line through the trees, then steady your aim at two five-target ranges. Play in a browser with touch controls, a keyboard and mouse, or a standard gamepad.

[Quick start](#quick-start) · [Player guide](docs/gameplay.md) · [Course profiles](docs/gameplay.md#explore-the-terrain) · [3D models](#3d-models) · [Deploy to Vercel](#deploy-to-vercel) · [Architecture](#architecture) · [Contributing](CONTRIBUTING.md)

![Skier and helicopter in front of Bearhat Mountain with Heli-Ski Tour and Quick Run on the title screen](docs/screenshots/title.jpg)

The title screen opens on a random view of [Bearhat Mountain](src/assets/art/bearhat.webp), [Grinnell Point](src/assets/art/grinnell.webp) or [Wild Goose Island](src/assets/art/wild-goose.webp). Each return to the main menu shows a different view. Your course selection and tour checkpoint stay independent of the artwork.

## Quick start

Use Node.js 22.12 or later, pnpm 10 and a browser with WebGL 2, Web Audio and `DecompressionStream`. All game assets ship in the repository. You can play without an account, API key or map service.

```sh
git clone https://github.com/johnymontana/freestyle-biathlon.git
cd freestyle-biathlon
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL Vite prints, usually [127.0.0.1:5173](http://127.0.0.1:5173/). Choose **Heli-Ski Tour → New tour**. Wait for the rotors to spin up, then hold **W** or push the left stick up to lift off. Use the arrow keys or right stick to accelerate and bank. Follow the double ring to Hidden Lake Overlook for **01 Logan Pass** or **02 Hidden Lake**. [Learn to fly, land and resume a tour](docs/gameplay.md#heli-ski-tour).

Choose **Quick Run** to ski immediately. Select another course from the title map or use its [permanent link](docs/gameplay.md#explore-the-terrain). Both `?run=13` and `?run=rising-wolf` select Rising Wolf and default to Quick Run on Enter or gamepad A. Quick Run leaves your tour intact.

## Play on a phone or tablet

![Airtime and landing ring with the touch controls on Logan Pass](docs/screenshots/logan-touch.jpg)

Choose **How to play → Practice moves** for a short drill. Drag the stick to carve, tuck or brake. Hold Jump on a ramp, swipe up for a backflip, then tap Land when it turns lime. At the range, drag to aim and lift to fire. Open **Game settings** from the sliders icon or pause menu for [hand placement, tilt, shooting, graphics and controller mappings](docs/gameplay.md#touch-and-controller-setup).

**Check performance during a run.** Tap the race timer or press **G** to show or hide FPS, frame times and the active graphics profile. The same switch lives under **Game settings → Graphics**. See [reading the monitor](docs/gameplay.md#performance-monitor) for the graph and adaptive settings.

For an installed game, open the production site over HTTPS in Safari and choose [Share → Add to Home Screen](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios). Launch from the icon while connected. Check **Game settings → Offline** for **Ready offline** before leaving coverage. In a regular browser tab, use **Save for offline play** to opt in. The download includes the helicopter, the whole park, radio and all 13 courses. Allow room for [two copies of the game](docs/assets.md#download-and-storage) during updates. Storage is local to this site and app. Browsers may free it when space runs low.

## On the mountain

| Many Glacier · Carve through the gates | Hidden Lake · Scout a line in 3D |
| --- | --- |
| ![Chase camera following the skier into the first gate above Many Glacier](docs/screenshots/many-glacier.jpg) | ![Course, elevation profile and shooting ranges over Hidden Lake](docs/screenshots/hidden-lake.jpg) |
| **Many Glacier · Shoot at the first range** | **Rising Wolf · Review a mogul section** |
| ![Two targets hit and a bullseye bonus on the live range](docs/screenshots/target-range.jpg) | ![Side camera and highlight list in instant replay](docs/screenshots/rising-wolf-replay.jpg) |

- **Fly between runs.** Use **M** or tap the mini-map to pause and choose a destination. Land softly and hold both skids inside a start ring for one second. The landing grade has its own personal best. Finish the race, then choose **Fly to next run** to depart from the pickup. **Continue tour** returns to the last marked stop.
- **Scout 13 courses.** Compare a shaded relief map with 3D previews of the same terrain. Look for the island in Hidden Lake, exposed rock at Reynolds Creek and forest openings above Bowman Lake. The [winter scenery](docs/gameplay.md#winter-surfaces) combines elevation surveys, aerial imagery and historical snow observations. Runs 8–13 progress from short mogul fields to steep descents with powder, ice and tree wells.
- **Build a combo.** Hold Space on approach to a jump, release at takeoff and tap Q, E and R in sequence. Tap Space again in the green landing window. Land three distinct tricks to trigger Rush.
- **Watch the tree line.** Eleven species include gray wolves that cross in packs, mountain goats on rock ledges and eagles overhead. Give crossing animals room for a bonus.
- **Settle in at the range.** Hit five targets with eight shots in 16 seconds. Hold Shift to steady your aim. A clean sweep earns 750 extra points.
- **Watch it back.** Press I to review the last eight seconds at half speed or choose **Watch replay** at the finish. Loop a highlight, switch between five cameras and slow playback to ⅛×. The recording lives in memory for the current run.

| Action | Keyboard and mouse |
| --- | --- |
| Carve, tuck, brake | A/D, W, S or arrow keys |
| Jump, time a landing, boost | Space, Space again, hold Shift |
| Air tricks | Q, E, R, F, Z, X, C, V |
| Aim and shoot | Mouse and click, or arrows and Space |
| Map, summit names, pause | M for map, N for names, P or Escape to pause |
| Replay | I to enter or exit, H for highlights, 1–5 for cameras |

See the [player guide](docs/gameplay.md) for touch controls, scoring, Glacier Radio, weather, wildlife and replay shortcuts. Tour progress, personal bests and sound levels use browser storage when available. Existing scores carry over automatically in the same browser and site.

**For gameplay only.** The park elevation and mapped landmarks are real. Flight guidance, landing sites, courses, jumps, ranges, wildlife encounters and snow conditions are fictional. Never use the game for navigation.

## Build and test

| Command | Result |
| --- | --- |
| `pnpm test` | Run the Node.js test suite |
| `pnpm format:check` | Check source formatting with Prettier |
| `pnpm build` | Build a static site in `dist/` |
| `pnpm preview` | Serve the most recent web build locally |
| `pnpm offline` | Create `Glacier-Rush.html` in the project root |

Serve the complete `dist/` directory from a static host, including under a subdirectory. For a disconnected test, run `pnpm preview` after `pnpm build`. On localhost choose **Game settings → Offline → Save for offline play**, wait for **Ready offline**, then close the tab and reopen the same URL offline. Separately, run `pnpm offline` and open `Glacier-Rush.html` directly with the network disabled. The file needs no installation. In both versions try a flight, the full map and a ski start. Return to the main menu and check that another title scene loads offline. Both include [LICENSE](LICENSE) and [credits.txt](public/credits.txt). The [scenery layers](docs/assets.md#regional-scenery) are already packed in the repository. Node and pnpm suffice for both builds.

## 3D models

### Helicopter

The [helicopter GLB](src/assets/models/helicopter.glb) includes the cockpit, rotors and landing gear. Press **C** in flight to cycle through chase, cockpit and downward views. See the [Blender guide](docs/blender.md#helicopter) to rebuild the model and check the skid contacts.

### Skier model

Run `pnpm dev` and open [the skier viewer](http://127.0.0.1:5173/scripts/skier.html) on Vite’s port. Drag to orbit and scrub a turn, trick or landing. Watch the jacket fold at the waist, the trousers gather at the knees and the skis flex under load. The viewer uses the same model, materials and pose solver as the game.

Both builds use the checked-in [skier.glb](src/assets/models/skier.glb). Blender is only needed for authoring. The [Blender guide](docs/blender.md) shows how to generate the editable scene, change the skier and equipment, then export and test the result in Three.js.

### Wildlife and forest

![Two gray wolves among snow-covered conifers](docs/images/wildlife-after.jpg)

*Blender render of the wolf pack and winter vegetation. [Compare the models before and after conversion](docs/blender.md#wildlife-and-forest).*

Open the [wildlife and forest viewer](http://127.0.0.1:5173/scripts/nature.html) on the same dev server. Choose any of the 11 animal species or 10 plants. Press **Play** to watch a stride, wingbeat or gust of wind. Try all four wolf coats, or compare the near and middle versions of a tree.

The [wildlife](src/assets/models/wildlife.glb) and [forest](src/assets/models/forest.glb) libraries are compressed Blender exports. Three.js places each foot on the terrain and animates branches across thousands of instances. See [editing animals and trees](docs/blender.md#wildlife-and-forest) to make changes.

## Deploy to Vercel

1. Push the project to GitHub. In [Vercel’s import screen](https://vercel.com/new), import [johnymontana/freestyle-biathlon](https://github.com/johnymontana/freestyle-biathlon) or your fork.
2. Use the repository root and the **Vite** preset. [vercel.json](vercel.json) installs dependencies with `pnpm install --frozen-lockfile`, runs `pnpm build` and publishes `dist/`. The game needs no environment variables or external services.
3. Deploy and open `/?run=13` and `/?run=rising-wolf` on the deployed domain. Both should select Rising Wolf. Open **Scout course**, start a run and check the terrain and sound. Confirm `/credits.txt` and `/LICENSE` are available.

For a CLI preview, run `pnpm dlx vercel` from the project root and select the existing project if prompted. Run `pnpm dlx vercel --prod` when ready to publish. The [upload rules](.vercelignore) exclude local builds, recordings, source rasters and caches.

Course links use the root page with a query parameter. Keep missing assets as 404s. Only content-hashed files in `/assets/` receive the one-year cache policy. [The build check](scripts/check-dist.mjs) checks the hashed assets, course ridge plans, regional layers, all four Blender models, flight audio and the complete offline manifest. Personal bests and audio preferences stay in browser storage on each origin, so localhost, preview URLs and the production domain have separate records.

## Architecture

The browser runs the simulation, draws the mountain with Three.js and mixes sound with Web Audio. Vite bundles the game. The only server needed for development is Vite’s local server.

```mermaid
flowchart LR
  Data[Elevation and land cover] --> Course[Terrain and courses]
  Course --> Map[Atlas and 3D scout]
  Data --> Flight[Flight and touchdown]
  Flight -->|Choose a run after landing| Race[Race simulation]
  Course --> Race
  Input[Keyboard, mouse, touch and gamepad] --> Flight
  Input --> Race
  Course --> World[Three.js world]
  Blender[Blender authoring] --> GLB[Skier, wildlife, forest and helicopter GLBs] --> World
  Flight --> World
  Flight --> Audio[Web Audio]
  Race --> World
  Race --> Audio
  Race --> Tape[Replay tape]
  Tape --> World
```

| Area | Where to start |
| --- | --- |
| Browser | [main.js](src/main.js) handles input, menus, the HUD and animation frames. It splits elapsed time into steps of at most 1/90 s. [title-art.js](src/title-art.js) chooses the [title illustration](ART.md#title-screen) on entry. See [ADR 0025](docs/adr/ADR/0025.md). |
| Controls and graphics | [controls.js](src/controls.js) and [flight-controls.js](src/flight-controls.js) map devices to ski and flight inputs. [touch.js](src/touch.js) owns gestures, tilt and the scope. [graphics.js](src/graphics.js) budgets drawing separately from race updates. |
| Installed app | [Vite](vite.config.js) builds a versioned file list for the [offline worker](src/offline-worker.js). Test installation on HTTPS or with `pnpm preview` on localhost. |
| Geography | [terrain.js](src/terrain.js) decodes the elevation grid. [geo.js](src/geo.js) samples each route. The [atlas](src/atlas.js) and [survey](src/survey.js) share this geography. |
| Tour | [flight-motion.js](src/flight-motion.js) and [touchdown.js](src/touchdown.js) sample [flight ground](src/flight-ground.js) independently of the [moving terrain mesh](src/flight-terrain.js). [tour-records.js](src/tour-records.js) saves stops, grades and finished lines. See [ADR 0024](docs/adr/ADR/0024.md). |
| Simulation | [race.js](src/race.js) owns progression, scoring and shooting. [snowpack.js](src/snowpack.js) and [ski-contact.js](src/ski-contact.js) model the backcountry surface and its effect on the skier. |
| Rendering | [world.js](src/world.js) draws the course, terrain, [weather](src/weather.js) and wildlife. [Regional data](src/scenery-data.js) adds visual detail to the race and scout views. [motion.js](src/motion.js) solves the skier’s pose. [rider.js](src/rider.js) applies it to the [Blender rig](docs/blender.md) and [tailoring.js](src/tailoring.js) adds fabric detail and reflections. |
| Wildlife and forest | [nature.js](src/nature.js) creates independent animals from the Blender library. [gait.js](src/gait.js) bends legs and tails. [scene-assets.js](src/scene-assets.js) shares the tree textures and [plant meshes](src/flora.js) between flight and [ski forests](src/forest.js). See [ADR 0021](docs/adr/ADR/0021.md). |
| Replay and sound | [replay.js](src/replay.js) samples the run for playback with [independent cameras](src/replay-camera.js). [audio.js](src/audio.js) mixes music, flight and ski sounds and announcer cues. |

The [architecture decision records](docs/adr/) explain these choices. Read them on GitHub or follow [AGENTS.md](AGENTS.md) to query the Markdown vault with Relate.

## Contributing and licensing

Start with [Contributing](CONTRIBUTING.md) for checks and playtesting. See [Security](SECURITY.md) for private reporting.

The original game code is licensed under [Apache 2.0](LICENSE). Third-party code, fonts, imagery and geographic data retain their respective terms. See the [credits and license texts](public/credits.txt), [data sources and rebuild instructions](docs/assets.md) and [art provenance](ART.md).
