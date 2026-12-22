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

Each band generalises the relief its own way (`relief.bands`). The park and district bands sample only the 40 m base and smooth it twice, so no 10 m inset is shaded there. Exaggeration makes up for the slope that smoothing removes. At the valley, course and detail bands, ground that only the 40 m base covers is blurred over most of a base cell (two box passes of 30 m), so its bilinear facets do not show as blocks; the 10 m insets stay sharp and blend into the blur over their 120 m margin.

| Band     | Metres per tile pixel | Smoothing passes | Heights from  | Exaggeration | Contours (minor, index)  |
| -------- | --------------------- | ---------------- | ------------- | ------------ | ------------------------ |
| park     | 80                    | 2                | 40 m base     | 3            | none                     |
| district | 40                    | 2                | 40 m base     | 2            | 100 m                    |
| valley   | 10                    | 1                | `elevation()` | 1.2          | 50 m, 250 m              |
| course   | 5                     | 0                | `elevation()` | 1            | 20 m, 100 m              |
| detail   | 1.25                  | 0                | `elevation()` | 1            | 20 m, 100 m, 10 m dashed |

`relief.overview` is one 240 m tile of the whole park, the fallback of last resort while a band's tiles paint. The district band shades at 40 m rather than 80 m so the flight minimap, which sits in that band, is not magnified sevenfold on a high-density screen.

### Ground and water

| Token              | Hex       | Use                                                          |
| ------------------ | --------- | ------------------------------------------------------------ |
| `forest.multiply`  | `#aec2b0` | Multiplied over the relief, a muted snow-dusted spruce green |
| `forest.crown`     | `#8fa894` | Darker crowns, smooth noise at the course and detail bands   |
| `forest.krummholz` | `#5f7c68` | Krummholz dots above the treeline                            |
| `rock.fill`        | `#d6cfc6` | Multiplied over steep rock and bare cliffs, a warm grey      |
| `rock.line`        | `#5e554c` | Rock hachures and scree dots                                 |
| `ice.fill`         | `#eaf3f9` | Perennial snow off the named glaciers                        |
| `ice.edge`         | `#79a9c9` | Glacier outline                                              |
| `water.fill`       | `#a8c8dc` | Lakes                                                        |
| `water.shore`      | `#5d8db0` | Shores and streams                                           |
| `contour.ground`   | `#8c7b6b` | Contours on ground, brown-grey                               |
| `contour.ice`      | `#5f93bb` | Contours on ice and perennial snow, blue                     |
| `contour.label`    | `#7a6858` | Contour heights on ground                                    |
| `contour.iceLabel` | `#4f83ab` | Contour heights on ice                                       |
| `iceTint`          | 0.6       | Share of `ice.fill` in the tint for perennial snow           |
| `human.boundary`   | `#4e8a3e` | Park boundary, green                                         |
| `human.trail`      | `#8e4b2c` | Trails, red-brown                                            |
| `human.road`       | `#6b5a4e` | Roads                                                        |
| `human.building`   | `#4a4440` | Buildings                                                    |

Forest, rock and contours bake into the relief tiles with the shading (#278, #279); the sections below describe them. Raster water stays in the tiles only outside the park and away from the vector lakes, and the perennial snow tint only away from the named glaciers.

### Forest

The terrain grid's cover classes (0 open, 1 forest, 2 rock, 3 water, 4 ice) come from ESA WorldCover on 10 m insets and the 40 m base. `src/carto/cover.js` turns each class into a fraction: an indicator on its own tile's lattice, smoothed with a 1-2-1 kernel and read bilinearly between cell centres, blended from an inset into the base over the same 120 m margin as the heights. The painter thresholds the forest fraction at one half with a soft edge `ground.forest.edge` (1.4) tile pixels wide, so an edge follows the cells' shape without their corners and stays within half a cell of the trees in the 3D scout. Bands whose pixels are coarser than a cell read the classes nearest and smooth them with the heights.

The fill multiplies the shaded relief by `forest.multiply`, so lit and shadowed slopes keep their contrast through the trees and forest in shadow is darker and cooler. At the course and detail bands smooth noise of 40 m and 14 m darkens it toward `forest.crown` by up to 30%, a texture fixed to the ground that does not shimmer. Open ground stays the plain snow tone: no meadow green on a winter map.

Above the modelled treeline (`habitat().limit` in `src/botany.js`: 2,090 m west of the Continental Divide and 1,830 m east, plus 63 m in forest, `ground.forest.treeline`) the fill fades out from 150 m below the limit to 40 m above it. At the course and detail bands krummholz dots in `forest.krummholz` take over up to 140 m above it, scattered on a jittered lattice fixed to the world. The side of the divide comes from the park pack's Continental Divide (`divideSide` in `src/carto/layers/relief.js`). The canopy scenery layer is not loaded by the maps, so glades come from the cover classes only.

### Rock

Rock-class ground from 25° up and any snow-free ground steeper than 52° (`ground.rock`) counts as rock, rising smoothly to full at 40° and 56°. The tiles multiply it by `rock.fill` at `ground.rock.tone` of the band: 0.35 at the park band, 0.45 at district, 0.55 at valley and 0.6 closer, so cliff bands such as the Garden Wall and the faces of Clements Mountain and Mount Gould read as warm grey rock. At the course and detail bands rock steeper than 40° carries Swiss-style hachures: short strokes in `rock.line` down the fall line on a jittered lattice 4 tile pixels apart, at 0.2 opacity on lit faces up to 0.45 in shadow. Rock between 25° and 40° gets a sparse scree stipple. Each mark reads its slope and cover from its world position, so marks that cross a tile edge match and nothing moves when the map pans.

### Contours

`src/carto/layers/contours.js` traces contours from each tile's height grid by marching squares, saddles split by the cell centre, and stamps them as antialiased strokes of constant width into a transparent overlay tile that bakes with the relief tile. The `contours` layer draws the cached overlays above the ice and the water, so a line on a glacier shows on the ice; the overlay leaves the vector lakes and raster water clear.

| Token                   | Value                           | Use                                                                                      |
| ----------------------- | ------------------------------- | ---------------------------------------------------------------------------------------- |
| `contours.bands`        | per band                        | Intervals: none at park; 100 m at district; 50 and 250 m at valley; 20 and 100 m closer  |
| `contours.bands.detail` | 10 m helper                     | Dashed helper lines on ground flatter than `contours.flat` (8°), at the detail band      |
| `weights[band].contour` | 0.5 to 0.65 px, index 1.6 times | Line weights in CSS pixels at the band's middle zoom (`scale` CSS pixels per tile pixel) |
| `contours.opacity`      | 0.55, 0.78, 0.45                | Minor, index and helper lines                                                            |
| `contours.thin`         | 2 px                            | Where minor lines come closer, only index lines stay                                     |
| `contours.label`        | Barlow Condensed 500, 11 px     | Index heights at the course and detail bands, `contour.label` on ground, blue on ice     |

Inks follow the Swiss convention: `contour.ground` on ground, `contour.ice` on the named glaciers' 2015 ice and on perennial snow. On steep rock minor lines give way to the rock drawing and index lines lighten by up to 45%. Index heights are in metres, set in ladders up the fall line from seeds on a world lattice 190 tile pixels apart, up to three each way, upright to the slope with the top pointing uphill, and the line breaks under each number. They avoid lakes, steep rock and lines too close to hold them. With US units the lines are traced again at round feet: every 200 ft with an index line each 1,000 ft at the valley band, 80 and 400 ft closer in, and 40 ft with index lines each 400 ft at the detail band (`contours.feet`).

Contour widths are constant in tile pixels: a line on a 50° slope is as wide as one on a 10° slope. Because the tiles scale with zoom inside a band, a line's CSS width varies by up to twice either way of the nominal weight as the map zooms within a band.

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
| `falls`            | `#2d6390`, 1.3 px         | Waterfall symbol (`fall` in symbols.js): a lip with three falling strokes                                   |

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

`gameColourSafe` keeps these values: they stay apart under the colour vision check [below](#units-colour-vision-and-access-300).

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
- The chosen course's distance marks and range numbers are label candidates too (`src/carto/course-names.js`). They go before the names, try both sides of the line and a little along it, take a slot clear of the place symbols first, and do not count towards the density limit. A mark with no room, or one under START or FINISH, is left out with its tick.
- Slots are fixed to world positions, so names stay put while the map pans.
- The ski minimap has no base-map names; the flight minimap shows pins only; the flight chart follows its Names toggle.

## Scale bands

Bands are chosen by metres per screen pixel. Weights are in CSS pixels; 0 means the feature is not drawn.

| Band     | Metres per pixel | Contours (minor, index) | Water | Trail | Road | Boundary | Race line (line, casing) |
| -------- | ---------------- | ----------------------- | ----- | ----- | ---- | -------- | ------------------------ |
| park     | 60 and over      | none                    | 0.6   | none  | 1    | 1.6      | 2, 1.5                   |
| district | 20 to 60         | 0, 0.6                  | 0.8   | 0.6   | 1.2  | 1.8      | 2.5, 1.5                 |
| valley   | 6 to 20          | 0.5, 0.8                | 1     | 0.8   | 1.6  | 2        | 3, 1.5                   |
| course   | 1.5 to 6         | 0.6, 0.96               | 1.2   | 1     | 2    | 2.4      | 4, 2                     |
| detail   | under 1.5        | 0.65, 1.04              | 1.4   | 1.2   | 2.4  | 2.8      | 5, 2                     |

A map's band comes from `compose()` in `src/carto/compose.js`. A surface that passes a `bandTracker()` from `src/carto/bands.js` keeps its band until the scale passes a neighbouring limit by 15%, so a map zoomed near a limit does not flicker. Layers name the bands they show in and never test the scale. The course map passes a tracker. The relief, trail and boundary layers follow the band. The other layers moved from `src/atlas.js` in #275 still use today's switches, kept exactly as `LEGACY` in `bands.js` (all courses and pins below 0.043 px/m, tree wells above 0.4, trunks above 2, peak heights above 0.11) until the base map issues move each layer onto its bands.

## Renderer

Every 2D map draws through `src/carto/`, which takes canvas contexts from its callers and imports neither `three` nor the DOM.

- `view.js`: `makeView({ x, z, k, w, h, rotation, pixelWidth, pixelHeight })` gives `xy(x, z)` to CSS pixels, its `inverse`, `angle(bearing)` for arrows and the band. Rotation is the grid bearing that points up, so a heading gives track-up. `fit(course, w, h)` frames a course, and `clearFit(course, w, h, rects)` moves or shrinks that frame until the start, the finish and the line are clear of the buttons and the readout.
- `bands.js`: band names, `bandTracker()` and the legacy switches.
- `layers/`: one module per layer. A layer is `{ name, draw(ctx, view, state), bands?, when?(view, state) }`.
- `compose.js`: `presets` (`coursePicker`, `courseMap`, `flightChart`, `skiMini`, `flightMini`, `card`, `cockpit`), each a list of layers bottom to top plus options, and `compose(ctx, view, state, preset)`, which returns what layers leave in `state.out`, such as pin hit targets.
- `labels.js`: `placeLabels(candidates, { width, height, exclude, taken, obstacles, avoid, cap })`, the one label engine. Callers pass the rectangles their buttons cover in `exclude`; the course map measures its buttons, since a phone lays them out differently. Pins keep off `avoid`, the flight chart's scale bar and readout, where they can. `layout.js` builds the course pins and, through `names.js`, the gazetteer names for it.
- `names.js`: which gazetteer names a band shows and their candidate slots. `text.js`: fonts from the type classes, letters along a path and halo drawing.
- `feather.js`: rounds the cell steps of a class map as it is painted, for the life zones and the bedrock.
- `draw.js`: shared strokes, dots, halo labels, routes and arrows.
- `symbols.js`: every point symbol as a drawn path ([Symbols](#symbols)). `keys.js` and `legend.js`: the key entries a frame drew and the map key built from them ([Legend](#legend)).
- `layers/relief.js`: the relief painter. `reliefPainter(grid, { canvas, schedule })` shades world-aligned 512 px tiles per band from `elevation()`, which blends each 10 m inset into the 40 m base over 120 m, so inset edges leave no seam. Tiles live in a least recently used cache capped by graphics profile (`TILE_BUDGET`: 13 MiB on Battery saver, 42 MiB on Balanced and Ultra); only the overview tile always stays. A view whose own tiles would not fit takes the next coarser band's, and `draw.band(view)` says which, so the contours and the key agree. `draw.free()` gives the tiles back when a race or a flight loads. A missing tile paints a few rows at a time from `schedule`, about 7 ms a slice, with repaints in slices of their own, while the next coarser cached tile stands in, and the surface's `repaint` runs when it is ready. Only the single overview tile is ever painted inside a frame, once. `src/relief.js` supplies the canvas factory and an idle-callback scheduler, so `src/carto/` stays free of the DOM.
- `cover.js`, `rock.js` and `layers/contours.js`: forest, krummholz, rock and contours, which the relief painter bakes into each tile and its contour overlay in the same idle steps (#278, #279). `ink.js` holds the antialiased stamps and the world-seeded hash they share. Labels are kept with each cached tile and set by the `contours` layer every frame, so their size stays fixed while the tile scales.

`src/atlas.js` keeps the dialog, pointer handling, the profile and the readout, and calls `compose`. `src/main.js` imports `src/atlas.js` lazily beside the terrain, with the park pack decoder and `relief()` that it re-exports, so no map code sits in the entry chunk. Code that the entry needs, such as the flight HUD, takes `runNumber` and `arrow` from `src/carto/draw.js` and `flightGuide` from `src/flight-sites.js`, never from `src/atlas.js`. `tests/map-golden.test.js` pins what each surface draws; see [CONTRIBUTING](../../CONTRIBUTING.md#golden-map-logs). The `legacy` group in `style.js` holds the remaining dark atlas colours until the base map issues replace them. Grid, mask, boundary and trail colours left it in #277.

## Symbols

Since #286 every point symbol is a drawn path in [`src/carto/symbols.js`](../../src/carto/symbols.js), never a Unicode glyph. `symbol(c, id, x, y, size)` draws one; the 2D maps, the 3D scout's markers and the map key all call it, so a symbol looks the same everywhere. The ids are `symbols` in the style module, and `tests/carto-symbols.test.js` checks that the two lists match.

The family follows NPS pictographs:

- **One grid.** Each symbol is drawn on a 16 unit grid centred on its point and scaled to a size in CSS pixels, the side of its box. Every path stays inside the box at every size.
- **Few sizes.** `marks.sizes`: small 10 px (summit, place dot, facilities), medium 12 px (pass, waterfall, start, finish, tick) and large 16 px (range, Triple Divide Peak, pads). Pads, start and finish scale with what they mark: a pad's ring sits on the landing ring's radius (`padSize`), the start and finish match the width of the course line.
- **One weight per group.** Base-map line symbols share `marks.stroke` (1.4 px); game symbols share `marks.gameStroke` (2 px).
- **One halo rule.** A base-map symbol sits on a light halo `marks.casing` (1 px) each side, in `marks.halo`, so it reads over relief and contours. A game symbol sits on a `game.ink` casing.
- **Tokens only.** Base symbols take `labels.symbol`, `facilityMark`, `falls` and `divides.triple`; game symbols the game colours; pads `pads`.

| Id                                                                                         | Shape                                                                    | Colour                      | Drawn by                                        |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | --------------------------- | ----------------------------------------------- |
| `peak`                                                                                     | Filled triangle                                                          | `labels.symbol`             | places layer, 3D scout                          |
| `pass`                                                                                     | Two arcs back to back, `)(`                                              | `labels.symbol`             | places layer                                    |
| `place`                                                                                    | Dot                                                                      | `labels.symbol` or facility | places, facilities                              |
| `fall`                                                                                     | A lip with three falling strokes                                         | `falls.colour`              | water layer                                     |
| `visitor-centre`, `lodge`, `chalet`, `ranger-station`, `headquarters`, `entrance`, `store` | Square, house, outlined house, diamond, outlined square, bar, larger dot | `facilityMark.fill`         | facilities layer                                |
| `triple-divide`                                                                            | Ring round the summit                                                    | `divides.triple`            | divide layer                                    |
| `start`                                                                                    | Acid ring on an ink disc                                                 | `game.acid`                 | course, card, ski minimap, 3D scout             |
| `finish`                                                                                   | Chequered acid square                                                    | `game.acid`                 | course, card, ski minimap, 3D scout             |
| `range`                                                                                    | Orange target on ink                                                     | `game.orange`               | course, ski minimap, 3D scout                   |
| `check`                                                                                    | Tick on a course pin whose run is done                                   | `game.acid`                 | pins layer                                      |
| `pad-drop`                                                                                 | Light ring, centre dot                                                   | `pads`                      | pads layer                                      |
| `pad-target`                                                                               | Two acid rings, acid centre                                              | `pads.target`               | pads layer                                      |
| `pad-pickup`                                                                               | Light ring, tick                                                         | `pads`                      | pads layer, flight chart from the district band |
| `pad-base`                                                                                 | Light ring, H                                                            | `pads`                      | pads layer, flight chart                        |

The pads differ by shape as well as colour, so they part in a greyscale screenshot. The flight chart shows the bases and, from the district band in, the pickups, where they stand clear of a drop pad; the label engine keeps names off them. The aircraft keeps the shared `arrow()` of `src/carto/draw.js`, which the flight HUD also uses from the entry chunk.

The flight HUD's 3D tags in `src/flight-guidance.js` still use text glyphs: that module sits in the entry chunk, and the symbol module stays in the lazy map chunk.

## Legend

The map key ([`src/carto/legend.js`](../../src/carto/legend.js)) lists what the map draws, built from the same code:

- Every layer lists in `keys` the key entries it can draw and calls `mark(state, id)` (`src/carto/keys.js`) for those it drew in a frame, with at least part of the feature on the map. `compose()` returns them in `out.keys`. Layers that draw only furniture or lettering (scale bar, north mark, probe, START and FINISH) list none.
- `ENTRIES` holds one entry per key id: a section, a name in words and a swatch. Swatches are drawn on small canvases with the symbol functions and the style tokens the layers use, at the current band's weights, so the key matches the map without a hand-copied colour. Contour names follow the band's intervals ("Contour, every 50 m").
- `legendFor(keys, band)` gives the sections in order: Race, Flight, Ground, Water and ice, Roads and trails, Borders and divides, Places. The height ramp, forest, krummholz, rock, steep rock and perennial snow come from the relief layer at the bands that bake them.
- `tests/carto-legend.test.js` fails when a layer has no `keys`, names an id the key lacks, or marks an id it did not declare, and when a key entry has no layer. It checks per band that the course map keys what it draws (no contours at the park band, index lines only at the district band, helper contours, hachures and krummholz at the detail band) and that the flight chart keys each pad kind.

`src/atlas.js` builds the key's markup: a **Key** button among the map tools (`aria-expanded`, `aria-controls`, shortcut K) opens a lit sheet beside them with a close button. Each row is a canvas swatch hidden from screen readers and its name in text, in a list per section. Escape closes the key before the map and returns focus to the button. The key is closed by default and the course map and flight chart share it; it is hidden in the 3D scout. While open, names and pins keep clear of it. On touch screens the Key button sits over the right column of the tools, so they keep two rows, and the key opens beside them. The key's paper and ink come from `key` in the style module through CSS variables. The source credits stay in the panel's terrain credits.

## Adding a map layer

1. **Data.** Read it from the game's grid or from `park.bin` through `src/carto/data.js`. A new source goes into `scripts/park-sources.json`, `public/credits.txt` and `scripts/relate/provenance.json`.
2. **Layer.** Write a module in `src/carto/layers/` that exports `{ name, keys, draw(c, view, state) }`. It must not import `three` or touch the page. Take canvases from `state.makeCanvas` and text from `src/carto/units.js`.
3. **Band.** Decide which [scale bands](#scale-bands) show it, and return early in the others.
4. **Tokens.** Put every colour, width and size in `src/carto/style.js`. If colour alone tells classes apart, add a shape or pattern and a colour-safe set, and measure both in `tests/carto-palette.test.js`.
5. **Order.** Add it to the presets in `src/carto/compose.js` at its place in the [layer order](#layer-order).
6. **Key and credits.** Add its row to `src/carto/legend.js` or a `legend-*.js` module and call `mark(state, id)` when it draws. Add its name to [credits.md](credits.md) with a source, date and licence; `tests/map-credits.test.js` fails without one.
7. **Test.** Add a scene to `tests/map-golden.test.js`, run it with `--write`, and look at the map on a desktop and a 390 px phone.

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

The map key names the road classes and the closed stretch, "Closed by snow in winter" (see [Legend](#legend)). Route shields and road names go through the label engine, one candidate per route or road name, so a road in several parts is named once.

Facilities draw a symbol (`src/carto/symbols.js`) by gazetteer `kind` from the valley band in (`layers/facilities.js`): a square for a visitor centre, a house for a lodge, an outlined house for a chalet, a diamond for a ranger station, an outlined square for the headquarters, a bar for the entrance and a dot for the store or an unknown kind. Further out the places layer gives a facility name its plain dot. Facility symbols are drawn paths, and other names keep clear of them.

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

## Ski minimap (#290)

The race minimap is track-up by default (maintainer decision, 20 December 2026), with north-up kept as the **Minimap** setting (`track`, `north`, `off`, saved in `glacier.controls.v2`). Tokens are in `skiMini` in `style.js`; the geometry is `src/carto/minimap.js` and the layers `src/carto/layers/mini.js`.

| Rule                   | Value                                                                                                                                                       |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frame                  | 4:5, skier 150 m above the bottom edge, 450 m ahead shown above, so 600 m fill the height                                                                   |
| Rotation               | Course heading averaged from 40 m behind to 160 m ahead, held under 30° a second at 45 m/s (0.67° per m)                                                    |
| Layers (`skiTrack`)    | Relief tiles rotated as drawn, ice, water, tree wells, forks, course, features, field, skier, strip, north                                                  |
| Course                 | Ahead in acid, skied part in the light course colour, both on ink                                                                                           |
| Forks                  | The course map's `scoutLine.forks` styles on an ink casing: shortcut dashed, air line solid, scenic dots; a fork kicker beside a main-line jump is left out |
| Features               | Shared symbols: range 16 px, jump 12 px (XL 15 px), finish 14 px                                                                                            |
| Field                  | Crew-colour dots on a dark rim; triangles for the riders just ahead (up) and just behind (down)                                                             |
| North                  | Ink disc with an upright N on the inset rim, kept clear of the strip                                                                                        |
| Compact (`skiCompact`) | Under 110 CSS px wide: plain sheet, the line ahead, the next two main-line features, the finish when in view, the skier and north                           |

The relief layer rotates the cached tiles; nothing is re-shaded per frame. The map is a pure function of the course, distance, lateral offset and field, so replay draws it from the tape's state at the playhead.

## Course map dialog

The course map (#287 to #289) adds these tokens to `src/carto/style.js`:

| Token                 | Use                                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `districts`           | District names (letter-spaced capitals), the bracket round a district's courses, the park band's count badges and the keyboard focus ring |
| `difficulty`          | Pin shapes in the trail-sign manner: green circle, blue square, black diamond, double black diamond, from `difficultyClass`               |
| `inset`               | The Crown of the Continent locator, hidden under 500 px                                                                                   |
| `slope`               | Slope classes 30, 35, 40 and 45 degrees, their opacity and fall-line arrows                                                               |
| `snowBand`, `hazards` | The snow surface by the line (ice hatch, mogul dots, powder depth, tree wells), cliff ticks and water rings near it                       |
| `scoutLine`           | The cased race line, chevrons every 200 m, distance marks every 500 m and the three fork dashes                                           |
| `profile`             | The cross-section: life zones, treeline, slope-coloured line, cursor                                                                      |
| `lakeGrowth`          | Lake names grow with the lake's long axis on screen, up to 1.5 times                                                                      |

Pins at the park band give way to one badge per district (`src/carto/districts.js`); the first tap on a badge frames the district, the second on a pin picks the course. Arrow keys move the focus between badges or pins and Enter opens. The Slope layer draws in world chunks of 64 samples at 10 m (coarser as the map zooms out), cached per grid, so panning reuses them. Slope and the readout use the same central difference (`slopeAt`); the snow overlay and the readout use the HUD's surface words (`surfaceLabel`).

## Flight maps

`src/carto/layers/flight.js` and `flight-stacks.js` draw the flight minimap (#291), the flight chart (#292) and the cockpit moving map (#293). Their tokens are the `flight` group in `style.js`. `src/carto/heights.js` keeps a max-pooled pyramid of the 40 m base (40, 160 and 640 m cells) for the terrain classes and the highest-ground figures.

| Token               | Value                                                              | Use                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `flight.taws`       | amber `#f2a516` at 0.45, red `#e3242b` at 0.5, red stripes at 0.82 | Ground within 150 m below the aircraft (amber) and at or above it (red), minimap and cockpit only, not when parked                                                             |
| `flight.steps`      | floors 1300, 1700, 2100 and 2500 m; `#8aa38c` to `#ffffff` at 0.6  | Chart height steps over the relief                                                                                                                                             |
| `flight.mef`        | `#24508f`, condensed bold 19 px, hundreds as a superscript         | Highest ground per UTM square rounded up to 100 m: 20 km squares at the park band, 10 km closer in; a figure moves within its square off the scale bar, the pins and the names |
| `flight.mefSpacing` | 110 px                                                             | A square narrower than this on screen doubles, up to 40 km                                                                                                                     |
| `flight.data`       | `#24508f`, condensed 600 11.5 px                                   | Leg labels ("5 km · 044°"), pad heights, the cruise times under the scale bar                                                                                                  |
| `flight.ring`       | `#04172b` dashed 3, 3 on a halo, at 0.55                           | Range rings round the aircraft, labelled on the ring at the lower right                                                                                                        |
| `flight.rim`        | ink `#04172b`, halo `#ffffffd9`, N in `#e3242b`                    | Compass rim of the minimap, ticks every 30°, index at the top when heading-up                                                                                                  |
| `flight.spot`       | lettering ink, condensed 600 11 px                                 | Highest spot in view and passes near the route, with heights from the DEM                                                                                                      |
| `flight.valley`     | lettering soft, capitals 9.5 px, tracking 0.18                     | Main valley names on the minimap                                                                                                                                               |
| `flight.ruler`      | `#41ecff` on game ink                                              | The chart's measuring line, distance and bearing from grid north                                                                                                               |

The minimap is heading-up in flight and north-up when parked (the **Flight minimap** setting can fix either). Its span follows speed, about 6 km in the hover to 20 km in fast cruise, and tightens to 1.5 km on the approach. A minimap under 120 CSS px keeps only relief, terrain classes, route, pads and the aircraft. The cockpit map redraws at 5 Hz straight into the panel texture; the compass arc and the number stack redraw only when their values change.

## 3D views (#294)

The scout, the race skyline, the weather panorama and the flight tags name places from the gazetteer by class (`src/carto/scene-names.js`): peaks with heights, lakes, passes, glaciers, the helicopter viewpoints the gazetteer lacks and, in the scout only, creeks. Ground features take the maps' type classes and halo; only game features (start, finish, ranges, the cursor) sit on dark plates.

| Token            | Value                                                                 | Use                                                                                                                                                                            |
| ---------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `scene.scale`    | 1.15                                                                  | Type sizes over the scout are the maps' times this                                                                                                                             |
| `scene.halo`     | the label halo at 0.9, 4 px                                           | Under every ground name in the scout; the skyline's CSS halo uses its colour                                                                                                   |
| `scene.flattest` | 0.42                                                                  | A lake name lies on the water along the lake's long axis, foreshortened no flatter than this                                                                                   |
| `scene.reach`    | 10 km                                                                 | Scout names within this distance of the course centre                                                                                                                          |
| `scene.plate`    | `#031830dc` under game colours                                        | Start, finish, range and cursor plates                                                                                                                                         |
| `scene.bar`      | ink and white blocks on a halo                                        | The 500 m scale bar on the ground beside the course, five 100 m blocks                                                                                                         |
| `scene.drape`    | 5.5 m a CSS pixel, up to 2048 texels, 2.6 times the chord             | The **Map drape** toggle: the course map's contours and slope classes laid over the terrain, the slope tints at 0.5 of their strength on the map (0.42 in the colour-safe set) |
| `scene.phone`    | maps' type sizes, 5 names, camera 1.2 times further back, leader 1 px | A map under 480 px wide or 420 px high: the best-ranked names, on a leader over their symbol where there is no room beside it, and lakes by any part of them in view           |

The skyline weighs a name's distance by its type (`SKYLINE_WEIGHT`), so a lake, pass or glacier shows only when it is well nearer than a peak, and keeps the caps of three labels (four in the panorama, two on narrow screens). Labels rank from a 4 m cell of the camera position, so a replay frame shows the same names however a seek reached it. The scout opens looking up the fall line from below the finish, turned 0.62 rad to one side; `BEARINGS` in `src/scout.js` holds a bearing for any course where that hides the line (none does today). The compass turns with the view and faces north on a tap.

## Units, colour vision and access (#300)

`Atlas.configure` passes the player's settings to every map: units, coordinates, colours and reduced motion.

- **Units.** Data and state stay in metres. `src/carto/units.js` turns them into text, metric or US, and is the only place that does. A layer calls `height`, `distance`, `along`, `speed`, `rate` or `depth` when it draws, and never caches the text without the unit in its key. The scale bar picks a round length in the player's units and gives the other unit under it in small type; it is the one place both appear.
- **North and position.** North is grid north, UTM zone 12N. `src/carto/coordinates.js` gives the readout's position as degrees or UTM and the angle between grid and true north at the view's centre, which the credits state. In the park grid north lies about 2° west of true. No map shows magnetic north.
- **Colour vision.** With Colours set to Colour-safe, the slope, life zone and bedrock layers take `slopeColourSafe`, `zonesColourSafe` and `bedrockColourSafe` through `src/carto/palette.js`. `tests/carto-palette.test.js` simulates protanopia and deuteranopia (Machado and others, 2009) on five ground tones and holds a least CIEDE2000 difference between any two classes, the bare ground included.

| Class set         | Standard: normal, protan, deutan | Colour-safe: normal, protan, deutan | Back-up that needs no colour                                 |
| ----------------- | -------------------------------- | ----------------------------------- | ------------------------------------------------------------ |
| Slope             | 13.3, 7.4, 5.4                   | 18.1, 14.4, 11.1                    | Stripes over 40 and 45 degrees, and the angle in the readout |
| Life zones        | 7.4, 1.9, 2.5                    | 13.9, 8.3, 11.5                     | Dots on the treeline belt, and the zone in the readout       |
| Bedrock           | 5.9, 0.7, 1.1                    | 18.4, 17.1, 18.7                    | The rock family in the readout                               |
| Terrain awareness | 21.2, 15.8, 13.6                 | The same tokens                     | Stripes on red                                               |
| Run speed         | 24.6, 13.3, 13.8                 | The same tokens                     | Lightness rises with speed                                   |
| Pads and marks    | 20.3, 9.6, 10.6                  | The same tokens                     | A shape for each kind                                        |

- **Screen readers and keys.** `src/atlas-access.js` labels the map with its course, district, scale and readout, lists the course's features in a hidden list, and gives the keyboard the same map: Tab walks badges, pins or features, arrows pan, + and − zoom, 0 frames the course, Enter opens, K and L open the key and the layers.
- **Motion.** With reduced motion, from the game's setting or the system's, track-up and automatic maps stay north-up and zooms do not ease.
- **Size.** No map lettering is under 11 px, and map buttons are at least 44 px on touch screens. `tests/carto-units.test.js` and `tests/e2e/maps.e2e.js` check both.

## Life zones (#295)

The **Life zones** layer on the course map tints each point by the plant community the forest model grows there. `src/carto/zones.js` reads `habitat()` in `src/botany.js`, the site the 3D forest plants from, turns `canopy()`'s odds into the expected share of each tree group and names the group with the largest share. The zones leave out `habitat()`'s small patch noise, which scatters single stands, so they follow the ground and its aspect. Above the treeline plus 116 m, where `canopy()` has halved its odds, the ground is alpine. The map uses the side of the Continental Divide that its relief uses (`divideSide()`); the course note under the description uses the course's own `west` flag, the side its forest is planted for. The overlay lies over the relief, ice and water, leaving water and ice untinted, and under the contours, and samples like the slope overlay: 10 m where the map shows it, coarser as it zooms out, never under `zones.step` CSS pixels a sample. The samples' corners are rounded as the tint is painted (`src/carto/feather.js`): each zone's share is averaged over the near samples and drawn on cells half their size, so an edge moves by less than a sample and no new zone appears. The readout reads the zone at the point itself.

| Token                     | Value                     | Use                                                           |
| ------------------------- | ------------------------- | ------------------------------------------------------------- |
| `zones.colours.cedar`     | `#1e5b4a`                 | Cedar forest: west of the Divide, where redcedar is commonest |
| `zones.colours.montane`   | `#9bbb59`                 | Montane forest: lodgepole pine, with larch and redcedar west  |
| `zones.colours.subalpine` | `#3f7f8c`                 | Subalpine forest: Engelmann spruce and subalpine fir          |
| `zones.colours.belt`      | `#d9a441`                 | Treeline belt: whitebark pine and krummholz                   |
| `zones.colours.alpine`    | `#c3b3dd`                 | Alpine: sedge, rock and snow                                  |
| `zones.opacity`           | 0.42                      | Tint opacity, so the relief and contours read through         |
| `zones.belt`              | `#5c4210` dots, 7 px      | The treeline belt's pattern, on a lattice fixed to the world  |
| `zones.feather`           | 2 cells a sample, power 4 | Tint cells and how sharply zones part at an edge              |

The tints step from dark in the valley forests to light in the alpine, so the zones read by lightness as well as hue, and the belt has a pattern as well as a colour. Ice and water keep the base map's colours.

## Bedrock (#298)

The **Bedrock** layer draws the scenery `stone` layer's four rock families in the five course regions, generalised from the NPS geologic map at 160 m (`src/carto/bedrock.js`; sources in [places.md](places.md)). Family weights blend between cell centres as the 3D cliffs blend them, and the tint shows only on rock and on open ground in the treeline belt and the alpine, sampled every `bedrock.cell` metres. The clip's corners are rounded like the life zones', and the tint fades out over the last 240 m of a region, where the data stops. Each region is drawn once into a canvas and kept. The overlay lies over the life zones and under the contours. Outside the five regions the layer box is off and says so.

| Token             | Value                                  | Use                                                                       |
| ----------------- | -------------------------------------- | ------------------------------------------------------------------------- |
| `bedrock.colours` | `#a1766b`                              | Grinnell Formation, red argillite                                         |
|                   | `#6a807b`                              | Appekunny and Empire formations, green argillite                          |
|                   | `#aaa9a1`                              | Helena, Altyn and related formations, pale limestone and dolomite         |
|                   | `#666971`                              | Diorite and dark mixed beds                                               |
| `bedrock.opacity` | 0.62                                   | Tint opacity                                                              |
| `bedrock.cell`    | 40 m                                   | The clip's sample spacing                                                 |
| `bedrock.feather` | 2 cells a sample, edge 0.3, fade 240 m | Tint cells, the width of the rounded edge and the fade at a region's edge |

The colours are the 3D cliffs' linear colours (`rockGLSL` in `src/winter-shader.js`) in sRGB, so the map and the scout agree.

### Overthrust and sill lines

The same layer box draws the **Lewis Overthrust** and the **Purcell Sill** (`src/carto/layers/bedrock-lines.js`) over the contours and the outside veil, under the borders, roads and trails. The symbols are the source map's: a heavy line with sawteeth on the upper plate for the thrust, solid where it is exposed and dashed where it is covered or approximate, and a plain line for the sill. Teeth keep their place along the line as the map pans. The lines run beyond the five regions, since the fault does. Each feature is named once: along its line, beside it, or, where neither is free as on a phone, in two lines at the end of a thin leader. The readout names it within 8 px. The thrust and the sill differ by shape as well as colour, so both colour sets share these tokens; they part by at least 15 CIEDE2000 under simulated protanopia and deuteranopia.

| Token                 | Value                                     | Use                                                                       |
| --------------------- | ----------------------------------------- | ------------------------------------------------------------------------- |
| `bedrockLines.halo`   | `#fffdf4d0`                               | Light edge, 1 px each side                                                |
| `bedrockLines.leader` | 0.9 px                                    | Leader from a name to its line                                            |
| `bedrockLines.lewis`  | `#241c22`, 1.4 to 2.3 px; dash 7, 3       | Lewis Overthrust, lettered in tracked capitals                            |
| `bedrockLines.tooth`  | 8 px wide, 6 px high, every 26 px or so   | Sawteeth, district band and closer                                        |
| `bedrockLines.park`   | 6.5 px wide, 5 px high, every 19 px or so | Sawteeth at the park band, where the thrust is one solid line             |
| `bedrockLines.sill`   | `#a3245e`, 1.1 to 2.4 px                  | Purcell Sill, district band and closer; named from the valley band closer |

## Wildlife (#296)

The wildlife and forest guides each carry a range card: the course's district on the card's light ground, shaded where the game places the stop's animal or grows its tree form (`src/carto/ranges.js`; rules and sources in [places.md](places.md#wildlife-296)). The shading has three steps of one hue, rust for animals and green for trees, told apart by opacity alone, so they read in order without a second hue and over the relief. It is sampled every `wildlife.range.step` CSS pixels and leaves water and ice clear. On a phone the card folds to a button under the title, so the animal shows; opened, it keeps above the animal in portrait and beside it in landscape, and scrolls. The eagles have no ground range: their card frames the course and draws its two flyby stretches, darker for the more likely bird.

On the course map, **Sightings** in the layers menu (on at first) draws a rust diamond with an eye where the player first saw each species on each course, from the valley band down; the readout names the species, the day and the count. The diamond keeps clear of the round tree wells and range marks. At the detail band the same row outlines the cliffs beside the chosen course where a goat may climb, dashed in the rock line colour, and names one **Goat cliff** in italic rock-brown once a goat has been seen there.

| Token                   | Value                     | Use                                                  |
| ----------------------- | ------------------------- | ---------------------------------------------------- |
| `wildlife.range.animal` | `#9c3d22`                 | Animal range                                         |
| `wildlife.range.tree`   | `#1f6b3a`                 | Tree range                                           |
| `wildlife.range.alpha`  | 0.16, 0.36, 0.6           | The three steps' opacity                             |
| `wildlife.range.step`   | 3 px                      | Sample spacing                                       |
| `wildlife.flyby`        | `#9c3d22` on white, 7 px  | Eagle flyby stretch, opacity 0.25 plus 0.75 × chance |
| `wildlife.sighting`     | `#9c3d22`, white, ink     | Sighting diamond, its edge and eye, 6 px             |
| `wildlife.cliff`        | `#5e554c`, seen `#7a3b12` | Goat cliff outline, dash 3 by 2.5, 1.4 px, 7 px pad  |
| `wildlife.cliffType`    | italic 500, 11 px         | "Goat cliff"                                         |
