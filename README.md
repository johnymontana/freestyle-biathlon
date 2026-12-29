<p align="center">
  <img src="src/assets/art/grinnell.webp" alt="A skier in a vermilion jacket carves through powder at sunrise while an orange and ivory helicopter flies past Grinnell Point above Swiftcurrent Lake" width="100%">
</p>

<h1 align="center">🏔️ Glacier Rush</h1>

<p align="center">
  <strong>Heli-ski. Freestyle. Biathlon.</strong><br>
  Fly a helicopter onto the peaks of Montana’s Glacier National Park, drop into one of 14 backcountry courses on real elevation data and chase a perfect run, all in the browser.
</p>

<p align="center">
  <a href="https://github.com/johnymontana/freestyle-biathlon/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/johnymontana/freestyle-biathlon/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: Apache 2.0" src="https://img.shields.io/badge/license-Apache%202.0-0a7bbb"></a>
  <img alt="Node.js 22.12+" src="https://img.shields.io/badge/node-22.12%2B-3c873a">
  <img alt="Three.js" src="https://img.shields.io/badge/three.js-WebGL%202-111111">
  <img alt="Vite" src="https://img.shields.io/badge/vite-static%20%2B%20offline-646cff">
  <img alt="14 courses" src="https://img.shields.io/badge/courses-14-e8572a">
</p>

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> ·
  <a href="#heli-ski-tour">Heli-Ski Tour</a> ·
  <a href="#race-rivals">Race rivals</a> ·
  <a href="docs/gameplay.md">Player guide</a> ·
  <a href="docs/gameplay.md#explore-the-terrain">14 courses</a> ·
  <a href="#3d-models">3D models</a> ·
  <a href="#deploy-to-vercel">Deploy to Vercel</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

| 🚁 Fly                                                                                                   | 🎿 Ride                                                                                                                           | 🎯 Shoot                                                                                                                                                                                     | 🎬 Relive                                                                                       |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Take off from West Glacier, read the instruments and set both skids inside the lime ring at a ski start. | Carve terrain built from USGS elevation data, link flips and grabs off XL jumps and pick a line through powder, ice or the trees. | Lie prone, then stand, and shoot five targets 50 m away. Hold your breath, read the wind and click the sight; the ranges get harder course by course, and a practice range teaches each one. | Scrub the last eight seconds, loop highlights and switch between six cameras down to ⅛× speed. |

Play with **touch**, **keyboard and mouse** or a **gamepad**, online or [fully offline](#play-on-a-phone-or-tablet). No account, API key or map service needed.

## Quick start

Use Node.js 22.12 or later, pnpm 10 and a browser with WebGL 2, Web Audio and `DecompressionStream`. All game assets ship in the repository. You can play without an account, API key or map service.

```sh
git clone https://github.com/johnymontana/freestyle-biathlon.git
cd freestyle-biathlon
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL Vite prints, usually [127.0.0.1:5173](http://127.0.0.1:5173/). The [title screen](docs/gameplay.md#choose-how-to-play) offers two ways onto the mountain.

- **Heli-Ski Tour → New tour** starts at West Glacier. Fly to any ski start, earn a landing grade and ski down. **Continue tour** returns to your last marked stop.
- **Quick Run** starts on skis with five rivals, or three on a phone. Choose **Ride alone** beside your rider for a run by yourself. Choose a course on the title map or bookmark its [permanent link](docs/gameplay.md#explore-the-terrain). Both `?run=13` and `?run=rising-wolf` select Rising Wolf and make Quick Run the default for Enter or gamepad A. Your tour stays saved.
- **Circuit** races a field of AI rivals through three-heat events for medals, tier by tier.

## Heli-Ski Tour

![Chase view in fast cruise above Lake McDonald under the autopilot to Hidden Lake Overlook](docs/screenshots/bearhat-flight.webp)

_Fast cruise on the autopilot to Hidden Lake Overlook. The orange arrow on the mini-map shows where the nose points. The cyan arrow shows where the helicopter is moving._

Wait for the rotors to spin up. Hold **W** or push the left stick up to climb. Use **A / D** to turn the nose and the arrow keys or right stick to pitch and bank. **M** opens the flight map. Press **T** to let the autopilot fly to a hover near the pad; you always land yourself. Follow the lime double ring to **Hidden Lake Overlook**, the shared start for **01 Logan Pass** and **02 Hidden Lake**.

| Check the approach in the cockpit                                                                                                                   | Look down to place both skids                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| ![Cockpit in fast cruise with the nose at 034° and the lime bearing caret to its right above the panel's moving map](docs/screenshots/cockpit.webp) | ![Downward camera showing both skid marks inside the lime ring with the touchdown timer at 59 percent](docs/screenshots/settling.webp) |

New to flying? **Heli-Ski Tour → Flight school** teaches it in about five minutes. Each landing site has a [pilot grade](docs/gameplay.md#pilot-grades) from 1 to 14 that sets its wind, its ring and its new problem, from a calm level shelf to a toe-in on a summit. **Game settings → Play → Handling** eases or stiffens the air. The landing sites are fictional, and heli-skiing is not allowed in the real park.

Press **C** to cycle cameras. Brake against drift, lower the helicopter gently and hold both skids inside the ring for one second. Pick a descent or take off again. After the finish, choose **Fly to next run** to board at the pickup. [Fly your first leg](docs/gameplay.md#heli-ski-tour) · [Check the touchdown limits](docs/gameplay.md#land-and-choose-a-run) · [Improve your grade](docs/gameplay.md#landing-grade-and-progress)

## On the mountain

![The skier in a backflip above frozen Hidden Lake with Bearhat Mountain beyond, in the replay's side camera](docs/screenshots/hidden-lake-grab.jpg)

_02 Hidden Lake · A backflip off the first jump, seen from the in-game [replay camera](docs/gameplay.md#instant-replay) with its controls along the bottom._

| 04 Many Glacier · Race toward Swiftcurrent Lake                                                                                                  | 02 Hidden Lake · Scout the route in 3D                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| ![Chase view of the skier and a rival above the first gate with Swiftcurrent Lake beyond](docs/screenshots/many-glacier.jpg)                     | ![Hidden Lake route, two shooting ranges and a matching point on the elevation profile](docs/screenshots/hidden-lake.jpg)               |
| **04 Many Glacier · Find the bullseye**                                                                                                          | **13 Rising Wolf · Replay a mogul field**                                                                                               |
| ![Two targets hit and a 600-point bullseye at the first Many Glacier range](docs/screenshots/target-range.jpg)                                   | ![Side view of the skier absorbing a mogul beside a list of replay highlights](docs/screenshots/rising-wolf-replay.jpg)                 |
| **01 Logan Pass · Race up to seven rivals**                                                                                                      | **01 Logan Pass · Finish on the podium**                                                                                                |
| ![Logan Pass heat in sixth of eight with two closing arrows on the bottom edge for rivals 4 m and 14 m behind](docs/screenshots/heat-field.webp) | ![The top three riders on the podium beside the Logan Pass finish arch with their names along the bottom](docs/screenshots/podium.webp) |

| The course map · Contours, forest, trails and roads                                                                                           | The flight chart · The route in legs                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| ![Many Glacier on the course map, with contours, forest, trails and Swiftcurrent Lake around the race line](docs/screenshots/course-map.webp) | ![Flight chart with the route from West Glacier to 01 Logan Pass and the course list](docs/screenshots/flight-map.webp) |

The [maps](docs/gameplay.md#map-keys-units-and-colours) use real park data in metric or US units. They are not for navigation. [Map credits and data dates](docs/cartography/credits.md).

- **Try the [first jump](docs/gameplay.md#try-the-first-jump).** Hold Space on approach, release at takeoff and tap Q, E and R. Tap Space again in the green window. A perfect landing earns 3,750 points for that combination and triggers Rush.
- **[Pick a line](docs/gameplay.md#off-piste-progression).** Go through a cyan arch for crystals and an XL jump. On runs 08–14, read the snow above the speedometer. Turn early on ice and carry speed through powder.
- **[Clear both ranges](docs/gameplay.md#graded-range).** Shoot prone at the first and standing at the second, at five targets 50 m away. Steady your breath, read the wind flags and click the sight. The ranges get harder course by course, and each miss sends you round a penalty loop. Add `?range=1` to keep the [old range](docs/gameplay.md#shooting-ranges) for one more release.
- **[Watch it back](docs/gameplay.md#instant-replay).** Press I for the last eight seconds or choose **Watch replay** at the finish. Loop a highlight, switch between six cameras and slow playback to ⅛×.

## Race rivals

Twelve AI riders in four crews race the same course in lanes beside you, each with their own colours, signature trick and habits. They race every **Quick Run** except a Time Challenge, unless you choose **Ride alone**. Set how many under **Game settings → Play → Field size**, or with `?rivals=N` (up to 7). Choose another event under **Quick Run event** there, or play the **Circuit**.

- **[Pick a rider](docs/gameplay.md#racing-rivals).** Ride in your own kit or one rider's colours, then check the line-up card before the countdown.
- **[Race by the full rules](docs/gameplay.md#racing-rivals).** Riders bump, draft, shove and fall. Each missed target sends you round the penalty loop. The HUD shows your place and the gaps, the mini-map shows the field and the announcer calls the race by name.
- **[Six formats](docs/gameplay.md#event-formats).** Race, Show Off, Pursuit, Sprint, Time Challenge against your ghost, and the Individual.
- **[Finish](docs/gameplay.md#racing-rivals).** A close finish plays as a slow-motion photo finish. Then come the results board with awards, the podium and the results.

| Action                      | Keyboard and mouse on skis                            |
| --------------------------- | ----------------------------------------------------- |
| Carve, tuck, brake          | A/D, W, S or arrow keys                               |
| Jump, time a landing, boost | Space, Space again, hold Shift                        |
| Air tricks                  | Q, E, R, F, Z, X, C, V                                |
| Aim and shoot               | Point the mouse and click, or arrows and Space        |
| Map, summit names, pause    | M for map, N for names, P or Escape to pause          |
| Replay                      | I to enter or exit, H for highlights, 1–6 for cameras |

## Play on a phone or tablet

![Logan Pass in landscape with a Cork 720 loaded and the Land button lit for a timed landing](docs/screenshots/logan-touch.jpg)

Choose **How to play → Practice moves** for a five-step drill. Drag the stick to carve, tuck or brake. Hold Jump on a ramp, swipe up for a backflip, then tap Land when it turns lime. At the range, hold the target, then lift inside the ring to fire. Choose **Practice** on the title screen to shoot the graded range without skiing. See [touch and controller setup](docs/gameplay.md#touch-and-controller-setup) for hand placement, tilt and the two flight sticks.

For the finest terrain detail, choose **Game settings → Graphics → Ultra** before starting a run or opening the scout. Tap the race timer or press **G** to check the [performance monitor](docs/gameplay.md#performance-monitor). The [winter scenery guide](docs/gameplay.md#winter-surfaces) explains what changes with each setting.

For [offline play](docs/gameplay.md#play-offline), open the production site over HTTPS and choose **Game settings → Save → Save for offline play**. On iPhone, you can also [add the game to your Home Screen](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios). Launch from the icon online and check for **Ready offline** before leaving coverage. Allow room for [two copies](docs/assets.md#download-and-storage) during updates. Progress, personal bests and settings stay in local storage when available.

**For gameplay only.** The park elevation and mapped landmarks are real. Flight guidance, landing sites, courses, jumps, ranges, wildlife encounters and snow conditions are fictional. Never use the game for navigation.

## Build and test

| Command               | Result                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`           | Run the Node.js test suite, including the [course lint](CONTRIBUTING.md#course-lint), [golden heats](CONTRIBUTING.md#golden-heats) and [credits check](CONTRIBUTING.md#credits-check)                                                                                                                                                                                        |
| `pnpm relate:heats`   | Simulate AI heats on every course and write `.cache-assets/relate/heats.json`                                                                                                                                                                                                                                                                                                |
| `pnpm relate:balance` | Print the [balance report](docs/balance.md) for simulated heats (after `pnpm relate:heats`)                                                                                                                                                                                                                                                                                  |
| `pnpm relate:bake`    | Rebake each course's fast, safe and show [lines](docs/assets.md#rebuild-the-baked-lines) into `src/assets/lines/`                                                                                                                                                                                                                                                            |
| `pnpm relate:packs`   | Rebuild the read-only [course packs](docs/assets.md#rebuild-the-course-packs) in `src/assets/packs/` (needs the `relate` CLI 1.6+; run after `relate:bake`)                                                                                                                                                                                                                  |
| `pnpm relate:bench`   | Run the [Relate benchmark suite](docs/assets.md#relate-measurements) in Node (`-- --quick` for a short pass)                                                                                                                                                                                                                                                                 |
| `pnpm relate:quality` | Print the [race-quality](docs/balance.md#race-quality) measures of simulated heats against their bands (`-- --gate` as CI runs it)                                                                                                                                                                                                                                           |
| `pnpm cast`           | Regenerate `src/rivals/cast.js` from the [cast vault](docs/cast/README.md); `pnpm cast:cards` renders the rider portraits                                                                                                                                                                                                                                                    |
| `pnpm flight:report`  | Fly from the base to each drop with the headless test pilot and print a table of arrivals and grades, on Standard under rules 1. `-- --rules 2` flies every Handling level and adds settling, torque clamps, autopilot over-torque and terrain-warning seconds, clearance, whiteout seconds, the score parts and any strikes, then climbs out from every site. CI flies both |
| `pnpm format:check`   | Check source formatting with Prettier                                                                                                                                                                                                                                                                                                                                        |
| `pnpm build`          | Build a static site in `dist/`                                                                                                                                                                                                                                                                                                                                               |
| `pnpm preview`        | Serve the most recent web build locally                                                                                                                                                                                                                                                                                                                                      |
| `pnpm offline`        | Create `Glacier-Rush.html` in the project root                                                                                                                                                                                                                                                                                                                               |
| `pnpm size`           | Check the web build and offline file against the [size budgets](scripts/size-budget.json) (after `build` and `offline`)                                                                                                                                                                                                                                                      |
| `pnpm perf`           | Time terrain decoding, course building and two full races; fail above 3× the [baseline](scripts/perf-baseline.json)                                                                                                                                                                                                                                                          |
| `pnpm test:e2e`       | Race seeded heats of five rivals on Logan Pass and Rising Wolf in both builds, with Relate on and off and on a phone, and check standings, replay, a plain Quick Run with rivals and alone, and Relate on a slow, broken or absent connection in headless Chromium (after `build` and `offline`; run `pnpm exec playwright install chromium` once). `?e2e&seed=N` lets the test step the race itself; see `src/e2e.js` |
| `pnpm test:browser`   | Run the career store tests in Chromium, WebKit and Firefox and the rider-minds frame budget (needs a local Playwright install and, for the budget, `build`)                                                                                                                                                                                                                  |
| `pnpm test:coverage`  | Run the suite with coverage and list weakly covered files                                                                                                                                                                                                                                                                                                                    |

Serve the complete `dist/` directory from a static host, including under a subdirectory. For a disconnected test, run `pnpm preview` after `pnpm build`. On localhost choose **Game settings → Save → Save for offline play**, wait for **Ready offline**, then close the tab and reopen the same URL offline. Separately, run `pnpm offline` and open `Glacier-Rush.html` directly with the network disabled. The file needs no installation. In both versions try a flight, the full map and a ski start. Return to the main menu and check that another title scene loads offline. Both include [LICENSE](LICENSE) and [credits.txt](public/credits.txt). The [scenery layers](docs/assets.md#regional-scenery) are already packed in the repository. Node and pnpm suffice for both builds.

## 3D models

### Helicopter

The [helicopter GLB](src/assets/models/helicopter.glb) includes the cockpit, rotors and landing gear. Press **C** in flight to cycle through chase, cockpit and downward views. See the [Blender guide](docs/blender.md#helicopter) to rebuild the model and check the skid contacts.

### Skier model

![Side replay view of the skier tucking past an elk above Many Glacier, showing the harness, poles and ski edges](docs/screenshots/quick-turn.webp)

_04 Many Glacier · [Inspect a turn](docs/gameplay.md#watching-the-skier) with the replay camera._

Run `pnpm dev` and open [the skier viewer](http://127.0.0.1:5173/scripts/skier.html) on Vite’s port. Drag to orbit and scrub a turn, trick or landing. Watch the jacket fold at the waist, the trousers gather at the knees and the skis flex under load. The viewer uses the same model, materials and pose solver as the game.

Both builds use the checked-in [skier.glb](src/assets/models/skier.glb). Blender is only needed for authoring. The [Blender guide](docs/blender.md) shows how to generate the editable scene, change the skier and equipment, then export and test the result in Three.js.

### Wildlife and forest

| Bowman Lake · Wildlife guide                                                                                         | Bowman Lake · Forest guide                                                                |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| ![Three gray wolves in the Watch pack preview with the lake and forest behind them](docs/screenshots/wolf-pack.webp) | ![A snow-covered subalpine fir in the in-game forest guide](docs/screenshots/forest.webp) |

Pause a run to [watch a wolf pack](docs/gameplay.md#wildlife-crossings) or [inspect the trees](docs/gameplay.md#winter-forests) along that course. Eleven animal species share the mountain. Wait for the last wolf to cross before turning back in.

Open the [wildlife and forest viewer](http://127.0.0.1:5173/scripts/nature.html) on the same dev server. Choose any of the 11 animal species or 10 plants. Press **Play** to watch a stride, wingbeat or gust of wind. Try all four wolf coats, or compare the near and middle versions of a tree.

The [wildlife](src/assets/models/wildlife.glb) and [forest](src/assets/models/forest.glb) libraries are compressed Blender exports. Three.js places each foot on the terrain and animates branches across thousands of instances. See [editing animals and trees](docs/blender.md#wildlife-and-forest) to make changes.

## Deploy to Vercel

1. Push the project to GitHub. In [Vercel’s import screen](https://vercel.com/new), import [johnymontana/freestyle-biathlon](https://github.com/johnymontana/freestyle-biathlon) or your fork.
2. Use the repository root and the **Vite** preset. [vercel.json](vercel.json) installs dependencies with `pnpm install --frozen-lockfile`, runs `pnpm build` and publishes `dist/`. The game needs no environment variables or external services. [Analytics](#analytics) is optional.
3. Deploy and open `/?run=13` and `/?run=rising-wolf` on the deployed domain. Both should select Rising Wolf. Open **Scout course**, start a run and check the terrain and sound. Confirm `/credits.txt` and `/LICENSE` are available.

For a CLI preview, run `pnpm dlx vercel` from the project root and select the existing project if prompted. Run `pnpm dlx vercel --prod` when ready to publish. The [upload rules](.vercelignore) exclude local builds, recordings, source rasters and caches.

Course links use the root page with a query parameter. Keep missing assets as 404s. Only content-hashed files in `/assets/` receive the one-year cache policy. [The build check](scripts/check-dist.mjs) checks the hashed assets, course ridge plans, regional layers, all four Blender models, flight audio and the complete offline manifest. Personal bests and audio preferences stay in browser storage on each origin, so localhost, preview URLs and the production domain have separate records.

### Analytics

A build on Vercel counts page views with [Vercel Web Analytics](https://vercel.com/docs/analytics). To turn it on, open the project in the Vercel dashboard, choose **Analytics**, click **Enable** and redeploy. Until then the script is a 404, which the game ignores.

Each visit sends one page view once the title screen is up: the page address with its query (such as `?run=13`), the referring page and the version of the script. Vercel adds the time, the approximate location, the browser and the device. It sets no cookies. The game sends no custom events, records or settings. Visits to preview deployments are sent too.

Local builds, the dev server and `Glacier-Rush.html` contain none of this. The build turns it on when Vercel sets `VERCEL=1`, which needs the project's system environment variables to be exposed. `WEB_ANALYTICS=1` or `WEB_ANALYTICS=0` overrides it. See [ADR 0067](docs/adr/ADR/0067.md).

### Protect against bots and runaway cost

[vercel.json](vercel.json) holds one firewall rule. On `freestyle-biathlon.vercel.app` it denies the large files in `/assets/` to pages on other sites, judged by the `Referer` header. Requests without that header pass. The rule does nothing on any other domain, so change the host and the pattern in it if the game moves. After a release, check it on production:

```sh
f=https://freestyle-biathlon.vercel.app/$(curl -s https://freestyle-biathlon.vercel.app/sw.js | grep -oE 'assets/[^"]+\.bin' | head -1)
curl -sI "$f" | head -1                                                  # 200
curl -sI -e https://freestyle-biathlon.vercel.app/ "$f" | head -1        # 200
curl -sI -e https://example.com/ "$f" | head -1                          # 403
```

If either of the first two is not 200, roll back the deployment and remove `routes` from `vercel.json`.

The project's owner sets the rest, in this order. Steps 1 to 3 are under **Firewall → Rules** in the dashboard and take effect after **Review Changes → Publish**. The commands do the same from a [linked checkout](https://vercel.com/docs/cli/link).

1. **AI Bots: Deny.** Under **Bot Management**, configure **AI Bots** and set **AI Crawlers** and **AI Assistants** to **Deny**. Leave the assistants on **Allow** if people should be able to ask one about the game's page.
2. **Bot Protection: Log.** Set it to **Log** and watch **Firewall → Traffic** for a week or so. Change it to **Challenge** only if the matches are not players.
3. **Rate limit `/assets/`.** Add a rule: **Request Path** starts with `/assets/`, then **Rate Limit**, fixed window, 60 seconds, 1,200 requests, by IP. Start with **Log** and then choose **Too Many Requests (429)**. Do not go much lower: one new player asks for over 250 assets within minutes, because the browser saves the game for offline play. Raise it if a school or an event shares one address.
4. **Spend budget (Pro only).** In the team's **Settings → Billing → Spend Management**, choose **Add Budget → Project**, set an amount and turn on **Pause production deployments**. Without the pause, a budget only sends notices. Vercel checks every few minutes, so set it below the most you would pay. A paused game answers 503 until you resume the project by hand, and existing previews keep serving. A project budget counts usage before the plan's monthly credit.

```sh
vercel firewall managed-rulesets update ai-bots --group ai-crawlers --action deny --yes
vercel firewall managed-rulesets update ai-bots --group ai-assistants --action deny --yes
vercel firewall managed-rulesets update bot-protection --action log --yes
vercel firewall rules add "Rate limit assets" \
  --condition '{"type":"path","op":"pre","value":"/assets/"}' \
  --action rate_limit --rate-limit-window 60 --rate-limit-requests 1200 \
  --rate-limit-keys ip --rate-limit-action log --yes
vercel firewall diff
vercel firewall publish

# Later, once the log shows no players over the limit
vercel firewall rules update "Rate limit assets" --rate-limit-action rate_limit --yes
vercel firewall publish

# Pro only; choose your own project name and amount in USD
vercel billing budgets set --project <project> --amount <amount> --pause
```

**During an attack only,** open **Firewall → ⋯ → Enable Attack Mode** for 1, 6 or 24 hours, or run `vercel firewall attack-mode enable --duration 1h`. Every browser must then pass a check before it reaches the game, and the check lasts an hour. A tab left open longer may fail to load a course until it is reloaded. Vercel already mitigates ordinary DDoS attacks without this.

| Protection                            | Hobby                                                     | Pro                                                         |
| ------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------- |
| Custom rules, such as the hotlink one | Free, 3 for each project                                  | Free, 40 for each project                                   |
| AI Bots and Bot Protection            | Free                                                      | Free                                                        |
| Rate limiting                         | 1 rule, one of the 3; 1,000,000 allowed requests included | $0.50 to $0.80 for each million allowed requests, by region |
| Attack Mode                           | Free                                                      | Free                                                        |
| Spend budget with pause               | Not available                                             | Free                                                        |

Requests that the firewall denies, challenges or rate limits [are not billed](https://vercel.com/docs/vercel-firewall/vercel-waf/usage-and-pricing#free-features-usage) as CDN requests or data transfer. Limits and prices are Vercel's as of 29 December 2026; check [the firewall](https://vercel.com/docs/vercel-firewall/vercel-waf/usage-and-pricing), [regional prices](https://vercel.com/docs/pricing/regional-pricing) and [Spend Management](https://vercel.com/docs/spend-management). See [ADR 0068](docs/adr/ADR/0068.md).

## Architecture

The browser runs the simulation, draws the mountain with Three.js and mixes sound with Web Audio. Vite bundles the game. The only server needed for development is Vite’s local server.

![Architecture: input, elevation data and Blender assets feed flight, the race simulation and the course lattice; those drive the Three.js world, Web Audio, the replay tape, baked lines and the Relate course packs that the web build opens for a heat](docs/architecture.nifdi.svg)

_Edit [the diagram](docs/architecture.nifdi.svg) in [nifdi](https://nifdi.app/) or with its local MCP server (`npx -y @nifdi/mcp`). The SVG holds the editable model, so keep the `.nifdi.svg` name._

| Area                   | Where to start                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Browser                | [main.js](src/main.js) handles input, menus, the HUD and animation frames. It splits elapsed time into steps of at most 1/90 s. [title-art.js](src/title-art.js) chooses the [title illustration](ART.md#title-screen) on entry. See [ADR 0025](docs/adr/ADR/0025.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Controls and graphics  | [controls.js](src/controls.js) and [flight-controls.js](src/flight-controls.js) map devices to ski and flight inputs. [touch.js](src/touch.js) owns gestures, tilt and the scope. [graphics.js](src/graphics.js) budgets drawing separately from race updates.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Installed app          | [Vite](vite.config.js) builds a versioned file list for the [offline worker](src/offline-worker.js). Test installation on HTTPS or with `pnpm preview` on localhost.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Geography              | [terrain.js](src/terrain.js) decodes the elevation grid. [geo.js](src/geo.js) samples each route. The [atlas](src/atlas.js) and [survey](src/survey.js) share this geography.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Tour                   | [flight-motion.js](src/flight-motion.js) and [touchdown.js](src/touchdown.js) sample [flight ground](src/flight-ground.js) independently of the [moving terrain mesh](src/flight-terrain.js). [tour-records.js](src/tour-records.js) saves stops, grades and finished lines. Flight rules 2, the default, loads [flight-rules2.js](src/flight-rules2.js) lazily; `?flight=1` flies the frozen rules 1. [flight-grades.js](src/flight-grades.js) holds each site's pilot grade and [flight-air.js](src/flight-air.js) its wind. [logbook.js](src/logbook.js) counts landings and ratings. See [ADR 0024](docs/adr/ADR/0024.md) and [ADR 0049](docs/adr/ADR/0049.md).                                                                                                                                                                        |
| Simulation             | [race.js](src/race.js) owns progression, scoring and shooting, with its rules versions in `RULESETS`. [speed.js](src/speed.js) holds the rider's ground-speed model. [snowpack.js](src/snowpack.js) and [ski-contact.js](src/ski-contact.js) model the backcountry surface and its effect on the skier. The graded range keeps its model in [marksmanship.js](src/marksmanship.js), [range-grades.js](src/range-grades.js) and [range-bank.js](src/range-bank.js) ([ADR 0050](docs/adr/ADR/0050.md)). Heats use [portable-math.js](src/portable-math.js) so a seed races the same on every device ([ADR 0045](docs/adr/ADR/0045.md)).                                                                                                                                                                                                      |
| Heats and rivals       | [heat.js](src/heat.js) steps several races as one heat, [formats.js](src/formats.js) configures the six formats and [rivals/policy.js](src/rivals/policy.js) drives the AI riders from the [cast](docs/cast/README.md). [rivals/field.js](src/rivals/field.js) picks the rules version and loads them for a heat: a Quick Run that is not ridden alone, a Time Challenge or the [Circuit](src/circuit.js). [finish/](src/finish/) runs the photo finish, results board, awards and podium. The Node scripts in [scripts/relate](scripts/relate/) use the same code with [Relate](docs/adr/ADR/0027.md) for the [balance report](docs/balance.md), course lint, golden heats and credits check. See [ADR 0036](docs/adr/ADR/0036.md).                                                                                                       |
| Course graph and packs | [lattice.js](src/relate/lattice.js) turns a course into a grid of stations every 10 m with fast, safe and show costs. [planner.js](src/relate/planner.js) finds the cheapest paths and the bake writes them to [baked lines](src/assets/lines/), which [lines.js](src/relate/lines.js) loads without Relate. For a heat whose rivals have minds the web build opens the course's [read-only pack](src/assets/packs/) through [world.js](src/relate/world.js) and [pack.js](src/relate/pack.js), once the course is on the screen in the first such heat and beside its loading later, or builds the graph in the page when the pack is missing. On a device that is quick enough ([quick.js](src/relate/quick.js)) it gives each rival a [mind](src/relate/minds.js) ([ADR 0051](docs/adr/ADR/0051.md)), and it keeps the [career](src/relate/career-worker.js) in a worker ([ADR 0047](docs/adr/ADR/0047.md)). `?relate=0`, a browser set to save data and the offline file leave all of this out. See [ADR 0028](docs/adr/ADR/0028.md) and [ADR 0062](docs/adr/ADR/0062.md). |
| Rendering              | [world.js](src/world.js) draws the course, terrain, [weather](src/weather.js) and wildlife. [Regional data](src/scenery-data.js) adds visual detail to the race and scout views. [motion.js](src/motion.js) solves the skier’s pose. [rider.js](src/rider.js) applies it to the [Blender rig](docs/blender.md) and [tailoring.js](src/tailoring.js) adds fabric detail and reflections.                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Wildlife and forest    | [nature.js](src/nature.js) creates independent animals from the Blender library. [gait.js](src/gait.js) bends legs and tails. [scene-assets.js](src/scene-assets.js) shares the tree textures and [plant meshes](src/flora.js) between flight and [ski forests](src/forest.js). See [ADR 0021](docs/adr/ADR/0021.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Replay and sound       | [replay.js](src/replay.js) samples the run for playback with [independent cameras](src/replay-camera.js). [audio.js](src/audio.js) mixes music, flight and ski sounds and announcer cues. In a heat, [audio/](src/audio/) places rival sounds, switches the music stems with the race and calls riders by name ([ADR 0033](docs/adr/ADR/0033.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

The [architecture decision records](docs/adr/) explain these choices. Read them on GitHub or follow [AGENTS.md](AGENTS.md) to query the Markdown vault with Relate.

## Contributing and licensing

Start with [Contributing](CONTRIBUTING.md) for checks and playtesting. See [Security](SECURITY.md) for private reporting.

The original game code is licensed under [Apache 2.0](LICENSE). Third-party code, fonts, imagery and geographic data retain their respective terms. See the [credits and license texts](public/credits.txt), [data sources and rebuild instructions](docs/assets.md) and [art provenance](ART.md).
