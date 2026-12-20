# Map style

Every 2D map in Glacier Rush follows one style. [ADR 0048](../adr/ADR/0048.md) records the decision. The tokens live in [`src/carto/style.js`](../../src/carto/style.js), and map code takes every colour and weight from there. This page shows the tokens. If the two disagree, the module wins.

The base is a winter shaded relief on a light ground, shown as a lit sheet inside the dark game chrome. [proof-park.jpg](proof-park.jpg) and [proof-logan.jpg](proof-logan.jpg) show the direction. They are first-pass proofs, not final art.

## Rules

- Light from the north-west on every 2D map: north-west 0.7, west 0.15, north 0.15, at 45° above the horizon.
- North is up unless a surface says otherwise. The ski minimap defaults to a track-up strip, with north-up as a setting. A map that is not north-up shows a north mark.
- Metres first.
- One race-line colour: acid with an ink casing.
- Game colours mark game features only.
- Every colour code has a shape or pattern beside it.

The 3D world's sun stands in the south-west. Map light does not follow it. See the ADR.

## Layer order

Bottom to top. A layer never draws over a later one.

1. Relief
2. Cover (forest, rock)
3. Ice
4. Water
5. Contours
6. Human features (boundary, trails, roads, buildings)
7. Game features (race line, forks, ranges, pads, aircraft)
8. Lettering

## Palette

### Relief

| Token                | Hex       | Use                                 |
| -------------------- | --------- | ----------------------------------- |
| `relief.ramp` 950 m  | `#c3ced0` | Valley floor tint                   |
| `relief.ramp` 1800 m | `#dfe6e9` | Middle slopes                       |
| `relief.ramp` 2600 m | `#f4f6f7` | Summits and high snow               |
| `relief.light`       | `#fffdf4` | Lit slopes, a warm white            |
| `relief.shadow.low`  | `#7f919b` | Shadow in valleys                   |
| `relief.shadow.high` | `#55729f` | Shadow on summits, cooler and bluer |

Shadow strength grows with height from 0.6 to 1.0, so summits show more contrast than valleys.

The three lights give each pixel a light level: 0.5 on flat ground, so flat ground keeps its height tint and lettering reads on it, more on slopes facing the north-west and less on slopes facing away. `relief.gain` (1.25) scales the change from flat. `reliefRGB(height, light)` turns a height and a light level into a colour; `reliefTone` gives the same as hex.

Each band generalises the relief its own way (`relief.bands`). The park and district bands sample only the 40 m base and smooth it twice, so no 10 m inset is shaded there. Exaggeration makes up for the slope that smoothing removes.

| Band     | Metres per tile pixel | Smoothing passes | Heights from  | Exaggeration | Interim contours |
| -------- | --------------------- | ---------------- | ------------- | ------------ | ---------------- |
| park     | 80                    | 2                | 40 m base     | 3            | none             |
| district | 40                    | 2                | 40 m base     | 2            | none             |
| valley   | 10                    | 1                | `elevation()` | 1.2          | 100 m            |
| course   | 5                     | 0                | `elevation()` | 1            | 20 m and 100 m   |
| detail   | 1.25                  | 0                | `elevation()` | 1            | 20 m and 100 m   |

`relief.overview` is one 240 m tile of the whole park, the fallback of last resort while a band's tiles paint. The district band shades at 40 m rather than 80 m so the flight minimap, which sits in that band, is not magnified sevenfold on a high-density screen.

### Ground and water

| Token             | Hex       | Use                                                          |
| ----------------- | --------- | ------------------------------------------------------------ |
| `forest.multiply` | `#a9c0a0` | Multiplied over the relief                                   |
| `rock.fill`       | `#c9c4bb` | Cliffs, scree and bare rock                                  |
| `rock.line`       | `#6e675f` | Cliff lines                                                  |
| `ice.fill`        | `#eaf3f9` | Glaciers                                                     |
| `ice.edge`        | `#79a9c9` | Glacier outline                                              |
| `water.fill`      | `#a8c8dc` | Lakes                                                        |
| `water.shore`     | `#5d8db0` | Shores and streams                                           |
| `contour.ground`  | `#8c7b6b` | Contours on ground, brown-grey                               |
| `contour.ice`     | `#5f93bb` | Contours on ice, blue                                        |
| `contour.opacity` | 0.3, 0.55 | Interim raster contours in the relief tiles, minor and index |
| `iceTint`         | 0.6       | Share of `ice.fill` in the interim glacier tint              |
| `human.boundary`  | `#4e8a3e` | Park boundary, green                                         |
| `human.trail`     | `#8e4b2c` | Trails, red-brown                                            |
| `human.road`      | `#6b5a4e` | Roads                                                        |
| `human.building`  | `#4a4440` | Buildings                                                    |

Contours run every 20 m with an index line every 100 m.

Until the cover, water, glacier and contour issues land (#278, #279, #280, #281), the relief tiles carry an interim version of each so the map loses nothing: water cells in `water.fill` with a `water.shore` pixel at the edge, forest multiplied by `forest.multiply` (smoothed with the heights at the park and district bands), ice mixed toward `ice.fill`, and one-pixel contours at the intervals in the band table above.

### Water

Since #280 the water layer (`src/carto/layers/water.js`) draws streams, lakes and waterfalls as vectors from the park pack, above the ice and below everything else.

| Token              | Value                     | Use                                                                                                         |
| ------------------ | ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `lakes.centre`     | `#bcd6e7`                 | Lake fill, a pale frozen centre                                                                             |
| `lakes.edge`       | `#a8c8dc` (`water.fill`)  | Band of open-water blue inside the shore                                                                    |
| `lakes.shore`      | `#5d8db0` (`water.shore`) | Shore line                                                                                                  |
| `lakes.rim`        | `#f7fafb`                 | Snow-white rim outside the shore                                                                            |
| `lakes.widths`     | per band                  | Inner band, shore and rim in CSS pixels: none, 0.5 and none at the park band up to 4.5, 0.9 and 2 at detail |
| `streams.colour`   | `#3c78ad`                 | Streams and rivers                                                                                          |
| `streams.byOrder`  | 0.7 to 3 px               | Width by Strahler order 1 to 8; the Flathead and its forks reach 3 px                                       |
| `streams.scale`    | 0.85 to 1.15              | Width factor per band, park to detail                                                                       |
| `streams.minOrder` | 6, 4, 2, 1, 1             | Smallest order shown per band, park to detail; named streams from `streams.named` (6, 3, 1, 1, 1)           |
| `falls`            | `#2d6390`, 5 px           | Waterfall symbol: a lip with three falling strokes                                                          |

Lakes fill with the even-odd rule, so islands stay land. The park band draws from the pack's 100 m lines, the district band from 25 m and the valley band and closer from the finest (5 m, streams 12 m), which the course and detail bands round once by corner cutting. Waterfalls show from the valley band (rank 3, the six best known) and at the course and detail bands (rank 4); their names sit beside the symbol. Lake, stream and fall names stay with the label engine (#285).

The relief tiles no longer paint raster water inside the park or within 80 m of a vector lake. Outside the park they keep it, because the pack's lakes are the NPS polygons and stop near the boundary: without it the Hungry Horse Reservoir and other lakes outside the park would vanish. `vectorMask` in `src/carto/layers/relief.js` holds the rule on a 40 m grid.

### Ice

Since #281 the ice layer (`src/carto/layers/glaciers.js`) draws the 39 named glaciers from the USGS margins (Fagre and others, 2017).

| Token             | Value                                  | Use                                                                         |
| ----------------- | -------------------------------------- | --------------------------------------------------------------------------- |
| `glaciers.fill`   | `#d2e5f2` at 0.85                      | 2015 ice, a pale blue-white the relief shows through                        |
| `glaciers.edge`   | `#6c9ec4`                              | Fine casing of the 2015 margin, 0.5 px at the park band to 1.1 px at detail |
| `glaciers.margin` | `#5d8db5`, 0.9 px, dashes 3 and 2.5 px | The 1966 margin, at the valley, course and detail bands                     |

The relief tiles keep the interim ice tint only away from the named glaciers' 1966 and 2015 margins, for perennial snow, without an outline. A probe on a glacier adds its name and its area change from the USGS table to the readout, as in "Grinnell Glacier · 2015 ice" and "Area change 1966 to 2015: 1.02 → 0.56 km² (−44.7%)"; on ground the ice left since 1966 it says "ice lost since 1966". The map says 2015 because the margins are from 2015 and the ice has shrunk since.

### Sheet

| Token           | Hex         | Use                                          |
| --------------- | ----------- | -------------------------------------------- |
| `sheet.grid`    | `#3c4c5626` | UTM grid lines, a quiet grey                 |
| `sheet.outside` | `#f3f6f78c` | Veil that lightens the land outside the park |
| `sheet.ink`     | `#2a3741`   | Scale bar and north mark                     |
| `sheet.halo`    | `#ffffffd0` | Halo under dark furniture                    |
| `sheet.probe`   | `#ffffff`   | Survey probe dot, with an ink ring           |

Beyond the survey the sheet shows the lowest ramp colour. Trails are dashed in `human.trail` at the band's trail weight, so the park band shows none. The park boundary is a fine solid line in `human.boundary` with a soft green band inside it (see [Borders](#borders)).

### Game colours

| Token         | Hex       | Use                              |
| ------------- | --------- | -------------------------------- |
| `game.acid`   | `#ddff31` | Race line, start and finish      |
| `game.cyan`   | `#41ecff` | Forks, movement, autopilot route |
| `game.orange` | `#ff8b49` | Ranges, aircraft heading         |
| `game.ink`    | `#04172b` | Casings, halos, game labels      |

`gameColourSafe` is the colour-safe slot. It aliases these values until the colour-safe setting reaches the maps (#300).

The race line reaches at least 3:1 against both the lightest snow and the darkest forest: the ink casing carries it on snow and the acid carries it on forest. `tests/carto-style.test.js` checks this.

## Type classes

| Class      | Look                                                                    | Colour                          | Gazetteer classes             |
| ---------- | ----------------------------------------------------------------------- | ------------------------------- | ----------------------------- |
| `water`    | Italic medium, 13 px                                                    | Water blue `#2d6390`            | lake, stream (12 px), fall    |
| `peak`     | Upright medium, 12.5 px, beside a triangle, the height in regular below | Ink `#2a3741`, height `#5e6d77` | peak                          |
| `range`    | Light capitals, 16 px, wide letter spacing                              | `#6f7e88`                       | range                         |
| `valley`   | Light capitals, 12 px, letter-spaced                                    | `#6f7e88`                       | valley                        |
| `region`   | Regular capitals, 13 px, widest spacing                                 | `#5e6d77`                       | region                        |
| `pass`     | Upright medium, 11.5 px, beside a pass symbol                           | Ink `#2a3741`                   | pass                          |
| `glacier`  | Italic medium, 11.5 px                                                  | Ice blue `#3d74a0`              | glacier                       |
| `facility` | Upright regular, 11.5 px, beside a dot                                  | `#5e6d77`                       | facility, locality            |
| `game`     | Condensed bold                                                          | Game ink `#04172b`              | Start, finish, course numbers |

Faces are Barlow (300, 400, 500, 700 and 500 italic) and Barlow Condensed, all from Fontsource. No name is smaller than 11 px. Every name sits on a soft halo in the ground tone, `labels.halo` (`#f2f5f6` at 85%, 3.5 px).

### Lettering rules (#285)

- Names come from the gazetteer of the park vector pack, not from list order. Rank 1 shows from the park band down, rank 2 from district, rank 3 from valley and rank 4 at the course and detail bands. A surface's `bandTracker()` holds the band near a limit. Entries of one name within 150 m merge, and a region or locality merges into the feature it is named for within 10 km (the region Logan Pass into the pass).
- Placement order: rank, then lake, peak, pass, range, region, stream, glacier, valley, locality, facility, fall. Rank 1 names and a focused name go before the numbered pins, which keep their bodies and leaders off them where they can.
- Point names try eight slots round their symbol, upper right first, then the same eight a step further out. A lake name goes on the water, along its long axis when the lake is elongated (from the cover grid); a stream name only where the pack gives its ends, along the line between them, at the valley band and closer. Ranges with an `extent` are set along a smoothed curve through their summits; range, region and valley names are drawn first, behind the rest.
- Peak heights are the pack's NPS `elev`, shown from the valley band in.
- At most one name per 9,000 square pixels (`labels.density`). No name crosses another, the race line (every course where all courses show), a pin, a pad, the aircraft, a summit symbol or the buttons and readout a surface excludes.
- Slots are fixed to world positions, so names stay put while the map pans.
- The ski minimap has no base-map names; the flight minimap shows pins only; the flight chart follows its Names toggle.

## Scale bands

Bands are chosen by metres per screen pixel. Weights are in CSS pixels; 0 means the feature is not drawn.

| Band     | Metres per pixel | Contours (minor, index) | Water | Trail | Road | Boundary | Race line (line, casing) |
| -------- | ---------------- | ----------------------- | ----- | ----- | ---- | -------- | ------------------------ |
| park     | 60 and over      | none                    | 0.6   | none  | 1    | 1.6      | 2, 1.5                   |
| district | 20 to 60         | 0, 0.6                  | 0.8   | 0.6   | 1.2  | 1.8      | 2.5, 1.5                 |
| valley   | 6 to 20          | 0, 0.8                  | 1     | 0.8   | 1.6  | 2        | 3, 1.5                   |
| course   | 1.5 to 6         | 0.5, 1                  | 1.2   | 1     | 2    | 2.4      | 4, 2                     |
| detail   | under 1.5        | 0.6, 1.2                | 1.4   | 1.2   | 2.4  | 2.8      | 5, 2                     |

A map's band comes from `compose()` in `src/carto/compose.js`. A surface that passes a `bandTracker()` from `src/carto/bands.js` keeps its band until the scale passes a neighbouring limit by 15%, so a map zoomed near a limit does not flicker. Layers name the bands they show in and never test the scale. The course map passes a tracker. The relief, trail and boundary layers follow the band. The other layers moved from `src/atlas.js` in #275 still use today's switches, kept exactly as `LEGACY` in `bands.js` (all courses and pins below 0.043 px/m, tree wells above 0.4, trunks above 2, peak heights above 0.11) until the base map issues move each layer onto its bands.

## Renderer

Every 2D map draws through `src/carto/`, which takes canvas contexts from its callers and imports neither `three` nor the DOM.

- `view.js`: `makeView({ x, z, k, w, h, rotation, pixelWidth, pixelHeight })` gives `xy(x, z)` to CSS pixels, its `inverse`, `angle(bearing)` for arrows and the band. Rotation is the grid bearing that points up, so a heading gives track-up. `fit(course, w, h)` frames a course.
- `bands.js`: band names, `bandTracker()` and the legacy switches.
- `layers/`: one module per layer. A layer is `{ name, draw(ctx, view, state), bands?, when?(view, state) }`.
- `compose.js`: `presets` (`coursePicker`, `courseMap`, `flightChart`, `skiMini`, `flightMini`, `card`, `cockpit`), each a list of layers bottom to top plus options, and `compose(ctx, view, state, preset)`, which returns what layers leave in `state.out`, such as pin hit targets.
- `labels.js`: `placeLabels(candidates, { width, height, exclude, taken, obstacles, cap })`, the one label engine. Callers pass the rectangles their buttons cover in `exclude`. `layout.js` builds the course pins and, through `names.js`, the gazetteer names for it.
- `names.js`: which gazetteer names a band shows and their candidate slots. `text.js`: fonts from the type classes, letters along a path and halo drawing.
- `draw.js`: shared strokes, dots, halo labels, routes and arrows.
- `layers/relief.js`: the relief painter. `reliefPainter(grid, { canvas, schedule })` shades world-aligned 512 px tiles per band from `elevation()`, which blends each 10 m inset into the 40 m base over 120 m, so inset edges leave no seam. Tiles live in a least recently used cache with a pixel budget; the overview and park tiles stay as fallbacks. A missing tile paints a few rows at a time from `schedule`, while the next coarser cached tile stands in, and the surface's `repaint` runs when it is ready. Only the single overview tile is ever painted inside a frame, once. `src/relief.js` supplies the canvas factory and an idle-callback scheduler, so `src/carto/` stays free of the DOM.

`src/atlas.js` keeps the dialog, pointer handling, the profile and the readout, and calls `compose`. `src/main.js` imports `src/atlas.js` lazily beside the terrain, with the park pack decoder and `relief()` that it re-exports, so no map code sits in the entry chunk. Code that the entry needs, such as the flight HUD, takes `runNumber` and `arrow` from `src/carto/draw.js` and `flightGuide` from `src/flight-sites.js`, never from `src/atlas.js`. `tests/map-golden.test.js` pins what each surface draws; see [CONTRIBUTING](../../CONTRIBUTING.md#golden-map-logs). The `legacy` group in `style.js` holds the remaining dark atlas colours until the base map issues replace them. Grid, mask, boundary and trail colours left it in #277.

## Symbols

Symbols are drawn paths named by id, never Unicode glyphs: `peak`, `pass`, `lake`, `glacier`, `viewpoint`, `trailhead`, `building`, `campground`, `ranger-station`, `start`, `finish`, `fork`, `range`, `pad`, `aircraft`. The symbols issue (#286) draws them.

## Do and don't

Do:

- Take every colour, weight and font from `src/carto/style.js`.
- Draw layers in the fixed order.
- Case the race line in ink and halo game labels on the light sheet.
- Put a shape or pattern beside every colour code.
- Name few places and choose them by importance, not by list order.
- Check Logan Pass (`?run=1`) and Rising Wolf (`?run=13`) on desktop and a narrow viewport after a style change.

Don't:

- Write a hex or `rgb()` colour in map code outside the style module.
- Use acid, cyan, orange or game ink on the base map.
- Light a 2D map from the world sun.
- Draw symbols with Unicode characters.
- Import `three` or touch the DOM from `src/carto/`.
- Change a race result, a golden heat, a course id or a run number from map code.

## Roads and places

Roads (#282) draw between the divides and the trails: a dark casing round a light fill, every casing before any fill so junctions merge. `src/carto/layers/roads.js` draws them, `src/carto/vectors.js` culls them by chunk.

| Token                       | Value                                                   | Use                                                                |
| --------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------ |
| `roads.casing`              | `#4f4036`                                               | Casing of every open road, `roads.casingWidth` (0.85 px) each side |
| `roads.fill.highway`        | `#f7e2a6`                                               | US 2, US 89, US 93, a pale yellow                                  |
| `roads.fill.main`, `.minor` | `#fffdf8`                                               | Park roads and gravel roads                                        |
| `roads.scale`               | highway 1.5, main 1.15, minor 0.8                       | Fill width as a share of the band's road weight                    |
| `roads.minor`               | valley, course, detail                                  | Bands that show gravel roads                                       |
| `roads.closed`              | casing `#6d5d50` dashed 6, 4; fill `#dfe3e5`, snow grey | Going-to-the-Sun Road where snow shuts it in winter                |
| `roads.name`                | italic 500, 11 px, `#5c4c41`                            | Park road names along the road, valley and course bands            |
| `roads.shield`              | condensed bold 11 px on white, `#5c4c41` edge           | Route numbers (US 2, MT 17) at the park, district and valley bands |
| `facilityMark`              | `#5e6d77` on a white edge, 3.2 px                       | Facility symbols                                                   |

`legend` in `roads.js` lists the key lines for #286, ending with "Closed by snow in winter". Route shields and road names go through the label engine, one candidate per route or road name, so a road in several parts is named once.

Facilities draw a symbol by gazetteer `kind` from the valley band in (`layers/facilities.js`): a square for a visitor centre, a house for a lodge, an outlined house for a chalet, a diamond for a ranger station, an outlined square for the headquarters, a bar for the entrance and a dot for the store or an unknown kind. Further out the places layer gives a facility name its plain dot. Facility symbols are drawn paths, and other names keep clear of them.

## Borders

`src/carto/layers/borders.js` draws the neighbours at the park, district and valley bands, under the park boundary. Each line sits on a faint halo, `borders.halo` (`#ffffff80`).

| Token                   | Colour                                                               | Line                                                  | Use                                        |
| ----------------------- | -------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------ |
| `borders.international` | `#4d4a55`                                                            | 1.1 px, long dash and dot (10, 3, 2, 3)               | US–Canada border                           |
| `borders.park`          | `human.boundary`                                                     | 0.7 px solid on a 5 px `#4e8a3e30` band               | Waterton Lakes National Park               |
| `borders.reservation`   | `#7d6655`                                                            | 0.8 px, dashed 7, 2.5                                 | Blackfeet Indian Reservation               |
| `borders.forest`        | `#6c8a5a`                                                            | 0.7 px, dotted 2, 2.5, district and valley bands only | Flathead National Forest                   |
| `borders.label`         | `#6f7e88`, regular capitals 11.5 px, tracking 0.28                   |                                                       | Neighbour names and CANADA / UNITED STATES |
| `boundaryBand`          | `#4e8a3e2e`, 7 px inside, line at 0.55 of the band's boundary weight |                                                       | Glacier's own boundary in the NPS manner   |

The forest's closed rings narrower than 5 km (1.2 km at the 5 m band) are inholdings and are left out. Neighbour names sit on the pack's `label` points, on one line or two; CANADA and UNITED STATES run along the border either side of it.

## Divides

`src/carto/layers/divide.js` draws the divides (#283) on every map, under the roads.

| Token                          | Value                                                                                                        | Use                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `divides.continental`          | `#4e4846`, 0.95 of the band's boundary weight, long dash and dot (16, 3, 2.5, 3), longer than any trail dash | Continental Divide                                                          |
| `divides.hudson`               | `#857d78`, 0.65 of the boundary weight, (8, 3, 1.6, 3)                                                       | Hudson Bay Divide                                                           |
| `divides.halo`                 | `#fffdf4e0`                                                                                                  | Halo under both, 2 px wider                                                 |
| `divides.label`                | `#4e4846`, medium capitals 11 px, tracking 0.32                                                              | "CONTINENTAL DIVIDE" along the line, park and district bands                |
| `divides.triple`               | `#4e4846` ring, 7.5 px, district to course bands                                                             | Triple Divide Peak                                                          |
| `divides.sea`, `divides.arrow` | water label blue, italic 11 px; `water.shore` arrows                                                         | Pacific, Hudson Bay and Gulf of Mexico from Triple Divide Peak, valley band |

The derived Hudson Bay Divide strays up to 3.3 km from the USGS line on the flat prairie north of 48.86° N ([asset guide](../assets.md)), so the map draws it only south of `HUDSON_LIMIT`, from Triple Divide Peak along the mountain front. The arrows point along the mean bearing of the watershed mask cells 0.8 to 2.4 km from the peak that drain to each sea. The course map and flight chart readout ends with the sea under the point: "Drains to the Pacific · west of the Divide", "Drains to Hudson Bay · east of the Divide" or "Drains to the Gulf of Mexico · east of the Divide", from the 400 m mask, so a point within a cell of the line may read the other side.

Line names (`src/carto/line-names.js`) follow a smoothed copy of the line, lifted off it, and skip placements that bend more than 0.3 rad between letters. They are candidates for the one label engine, behind the gazetteer's rank 1 names.
