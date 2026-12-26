# Assets and data

[Glacier Rush](../README.md) ships the processed data, images, 3D models, music and cue sheets in [src/assets](../src/assets/). Building or playing a checkout requires none of the asset tools below. For distribution, keep the [credits and third-party notices](../public/credits.txt) with the game. The [credits check](../CONTRIBUTING.md#credits-check) in `pnpm test` proves that each shipped asset has a recorded source and that every third-party credit appears in that file.

## Sources and data processing

* [USGS 3DEP 1/3 arc-second DEM](https://catalog.data.gov/dataset/1-3rd-arc-second-digital-elevation-models-dems-usgs-national-map-3dep-downloadable-data-co) from [n49w114](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n49w114/USGS_13_n49w114.tif) and [n49w115](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n49w115/USGS_13_n49w115.tif) in metres. [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) supply the extra landscape to the north and fill a narrow gap at the Canadian border. Canada terrain data contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).
* [ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221), Zanaga et al., [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. The game reprojects, resamples and groups land cover to shade forests, open land, rock, water and ice.
* Glacier National Park GIS from the National Park Service includes the [boundary](https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/GLAC_Boundary_2019/FeatureServer/6), [430 trail features](https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/GLAC_Trails_2019/FeatureServer/3), [185 summit points](https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/GlacierPeaks/FeatureServer/0) and [lake polygons](https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/GlacierLakes/FeatureServer/2). Names are placed approximately. These layers do not record current access or snow conditions.
* Base map layers in the [park vector pack](#park-vector-pack), all public domain unless noted: streams from the [USGS National Hydrography Dataset High Resolution](https://www.usgs.gov/national-hydrography/access-national-hydrography-products) (NHD) HU8 staged products and 4-digit units of the [Watershed Boundary Dataset](https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer); glacier margins of 1966 and 2015 from [Fagre et al. 2017](https://doi.org/10.5066/F7P26WB1); roads, the state line and the Blackfeet Indian Reservation from [Census TIGERweb](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb); Flathead National Forest from the [USFS administrative forest boundaries](https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_ForestSystemBoundaries_01/MapServer); facilities from the NPS [National Register of Historic Places locations](https://mapservices.nps.gov/arcgis/rest/services/cultural_resources/nrhp_locations/MapServer) and [USGS Structures](https://carto.nationalmap.gov/arcgis/rest/services/structures/MapServer); Waterton Lakes National Park from the Natural Resources Canada [Canada Lands Survey System](https://proxyinternet.nrcan-rncan.gc.ca/arcgis/rest/services/CLSS-SATC/CLSS_Administrative_Boundaries/MapServer) under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).
* Place names from the [USGS Geographic Names Information System](https://www.usgs.gov/tools/geographic-names-information-system-gnis) (GNIS), public domain: the [Domestic Names file for Montana](https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/DomesticNames_MT_Text.zip), published 2 November 2026. The [park vector pack](#park-vector-pack) joins them to the NPS peaks and lakes.
* The National Park Service describes Glacier's [life zones](https://www.nps.gov/glac/learn/education/life_zones.htm) and [trees and shrubs](https://www.nps.gov/glac/learn/nature/treesandshrubs.htm). These informed the overlapping forest communities, western larch in winter and low whitebark pine near the tree line.
* [NPS winter wildlife](https://www.nps.gov/glac/learn/education/winter-wanderings.htm) and [Glacier mammals](https://www.nps.gov/glac/learn/nature/mammals.htm) informed the white-tailed deer, moose and bighorn sheep.
* The National Park Service describes [mountain goats on Glacier's cliffs](https://www.nps.gov/glac/learn/education/plants-and-animals.htm), [wolf packs](https://www.nps.gov/articles/life-of-a-wolf.htm) and [mountain lion anatomy and behavior](https://www.nps.gov/bica/planyourvisit/mountain-lions.htm). These references informed the model proportions and movement.
* The [NPS Canada lynx profile](https://www.nps.gov/thingstodo/canada-lynx.htm), [Alaska Department of Fish and Game wolverine profile](https://www.awc.adfg.alaska.gov/index.cfm?adfg=wolverine.printerfriendly) and [NPS elk profile](https://www.nps.gov/grsm/learn/nature/elk.htm) informed the mammal models. The game depicts a bull elk with its rack intact.
* [Glacier's bird checklist](https://www.nps.gov/glac/learn/nature/birds.htm) guided species selection. Cornell Lab identification guides for the [bald eagle](https://www.allaboutbirds.org/guide/Bald_Eagle/id) and [golden eagle](https://www.allaboutbirds.org/guide/Golden_Eagle/id) informed plumage and silhouettes.
* National Park Service references for the [white-tailed deer's winter coat and alarm signal](https://www.nps.gov/thro/learn/nature/white-tailed-deer.htm), [Logan Pass bighorn horns and habitat](https://www.nps.gov/places/sheep-and-goat-superpowers-exhibit.htm) and [moose anatomy and seasonal antlers](https://www.nps.gov/voya/learn/nature/moose.htm). The bull moose is depicted before shedding its antlers.
* [USDA NAIP 2021 aerial imagery via Montana State Library](https://gisservice.mt.gov/arcgis/rest/services/MSDI_Framework/NAIP_2021/ImageServer), reprojected and processed for local brightness and contrast.
* [Poly Haven](https://polyhaven.com/license) CC0 material scans. Rob Tuytel made [Snow 02](https://polyhaven.com/a/snow_02) and [Snow Field Aerial](https://polyhaven.com/a/snow_field_aerial). Amal Kumar made [Marble Cliff 05](https://polyhaven.com/a/marble_cliff_05) and [Dark Rock 02](https://polyhaven.com/a/dark_rock_02). The game packs normals, albedo, ambient occlusion and height into four linear WebP data textures.
* [Artwork and generation prompts](../ART.md). The helicopter, skier, race venue, wildlife and vegetation use Blender exports. Three.js builds the course and targets. The image assets supply title art, a goggle reflection and tree textures.
* [Audio sources](../scripts/audio/). The original tracks, helicopter and ski effects are synthesized offline. Web Audio mixes them with live scoring cues and 46 original announcer lines rendered using [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) and the am_michael voice.
* Fonts are Anton, Barlow and Barlow Condensed from Fontsource. Icons are from Lucide.

## Title artwork

The three [Glacier illustrations](../ART.md#title-screen) are 1672 × 941 WebP files in [src/assets/art](../src/assets/art/). To encode a replacement from the original PNG, use `cwebp -q 92 -m 6 -sharp_yuv scene.png -o scene.webp`. Keep the source image local. Check the landmark, helicopter, ski tips and space for menu controls at desktop, portrait and wide landscape sizes.

Register each basename in [title-art.js](../src/title-art.js) and its matching `data-art` rule in [style.css](../src/style.css). Vite resolves the CSS URLs. A fresh online visit requests only the selected scene. The [release inventory](../scripts/release.mjs) includes all three for the installed cache and standalone page. Run [distribution tests](../tests/distribution.test.js) and check a return to the menu offline. See [ADR 0025](adr/ADR/0025.md).

## Heli-Ski Tour assets

Follow the [Blender helicopter workflow](blender.md#helicopter) for a fresh build or a saved scene export. The aircraft and its synthesized audio are original to Glacier Rush. Their source recipes use the project’s [Apache 2.0 license](../LICENSE). Flight reuses the elevation, cover, park GIS, aerial imagery and CC0 surface scans credited above. [Landing sites](../src/flight-sites.js) are fictional game coordinates in the park grid. The [flight sampler](../src/flight-ground.js) levels the sites at runtime. Reuse the existing packed terrain and keep raw rasters and editable scenes out of Git.

For a release, run `pnpm build` and `pnpm offline`. The [asset list](../scripts/release.mjs) checks the models, effects bank, flight textures, terrain archive, atlas data and all six imagery pairs in both builds. The web build serves hashed files and saves the complete list on request. The standalone file contains their bytes. Vite bundles the landing coordinates and effects cues with the code. Both distributions include [credits](../public/credits.txt) and the license. [Check both offline paths](../README.md#build-and-test) before shipping.

## Edit the skier

The [Blender guide](blender.md) walks through creating a working copy, painting the shell, adjusting folds and weights, exporting a saved scene and checking the result in Three.js. Use `pnpm dev` and open `/scripts/skier.html` to inspect the current [game model](../src/assets/models/skier.glb) without installing Blender.

To rebuild from the [generator](../scripts/skier.py), install the [Blender and gltfpack export tools](blender.md#export-tools) and run the following at the repository root. **Save any edits separately first.** This replaces both `.cache-assets/skier.blend` and `src/assets/models/skier.glb`. To keep edits from a working scene, [export it with `--source`](blender.md#export-a-saved-scene) instead.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/skier.py --
```

## Rider portraits

Each rider in the [cast](cast/README.md) has a 512 px portrait in `src/assets/cast/<rider id>.webp`. [`scripts/cast-cards.mjs`](../scripts/cast-cards.mjs) renders it from the [skier model](../src/assets/models/skier.glb) in the rider's livery and silhouette, in a pose from their own moves. Each rider's pose, and why it suits them, is set in `POSES` in [`scripts/cast-cards.js`](../scripts/cast-cards.js); every pose is one the rig already plays. All twelve share one camera and one scale. [`portrait(id)`](../src/cast-portraits.js) gives a portrait's URL.

Rerun the script after changing a rider's look in the notes (`pnpm cast`), the skier model, or a pose:

```sh
pnpm cast:cards
pnpm cast:cards --sheet /tmp/portraits.png
pnpm cast:cards --check
```

How the script renders:

- It starts the dev server and draws in headless Chromium on software WebGL.
- It fails if a figure touches the edge of its image.
- `--sheet` also writes all twelve on one contact sheet, named with each rider's pose and stance. Keep the sheet out of the repository.
- It writes `src/assets/cast/inputs.json`, which holds hashes of what the portraits were drawn from: each rider's palette and silhouette, the model and the renderer.

Checking the portraits:

- `node --test tests/cast-portraits.test.js` fails when `inputs.json` no longer matches. It also checks that every rider has a transparent 512 px portrait and a pose of their own, and that the twelve stay under 400 KB.
- A second run on the same machine writes the same bytes, and `--check` compares them. Another operating system, processor or Chromium version may draw or encode differently, so neither the tests nor CI compare bytes. Regenerate all twelve together.

## Edit the wildlife and forest

Follow the [Blender library workflow](blender.md#wildlife-and-forest) for the optional tools, safe re-export and viewer. The [generator](../scripts/nature.py) produces [wildlife.glb](../src/assets/models/wildlife.glb) and [forest.glb](../src/assets/models/forest.glb). The game uses Three.js’s bundled meshoptimizer decoder. The [distant tree atlas](../ART.md#winter-vegetation) stays a separate WebP.

## Rebuild the audio

The web and offline builds use the rendered files in `src/assets/audio`. To change the arrangements, effects or script, install FFmpeg with libmp3lame and run these commands in a Python environment. For the last command, put `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the [Kokoro ONNX release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) in the directory passed to the script. Only audio and cue sheets ship with the game.

```sh
python -m pip install numpy scipy kokoro-onnx==0.6.1
python scripts/audio/score.py
python scripts/audio/slope.py
python scripts/audio/booth.py /path/to/model-directory
```

`booth.py` also renders the race calls (#181) into [calls.mp3](../src/assets/audio/calls.mp3) with [calls.json](../src/assets/audio/calls.json): each rider's first name from the [cast vault](cast/README.md), once to open a call and once to end one, and the phrases in [stories.json](../src/assets/audio/stories.json), in the same voice at 32 kbps. The game joins a name and a phrase into one call. The bank adds 236 KB.

For the helicopter alone, install FFmpeg with libmp3lame, then run these commands from the repository root. The effects bank requires no voice model.

```sh
python -m pip install numpy scipy
python scripts/audio/slope.py
node --test tests/audio.test.js tests/flight-audio.test.js
```

`score.py` also writes the race music under `src/assets/audio/stems/`: for each track, the second drop (bars 16 to 23) as drums, bass, harmony and lead stems, with half a second of the loop's own end before it and its start after it so that every stem loops without a seam, and five stingers per track in `stingers.mp3`. [stems.json](../src/assets/audio/stems.json) gives each loop's start and length and the stinger cues. `python scripts/audio/score.py --stems` renders only these. They draw from their own seed, so they come out the same either way. The stems add 1.40 MB at 64 kbps drums, 48 kbps mono bass and 56 kbps harmony and lead, and the stingers 164 KB at 48 kbps.

[The generator](../scripts/audio/slope.py) uses seeded noise, three blade pulses per revolution and turbine harmonics. It crossfades the ends of each loop before [encoding](../scripts/audio/render.py). Commit [slope.mp3](../src/assets/audio/slope.mp3) with [slope.json](../src/assets/audio/slope.json). The cue sheet gives start time and duration in seconds. The six-second `rotor` and `turbine` loops share the existing `wind` layer in the [mixer](../src/audio.js). The rival set after them (`carve`, `scrape`, `thud`, `surge`, `whoosh`, `fall`, `shove`, `rifle` and `ring`) plays only through the rivals' emitters in [field.js](../src/audio/field.js); `carve` is a three-second loop. The venue and interface set follows: a four-second `crowd` loop and a `cheer` for [venue.js](../src/audio/venue.js), the countdown `beep`, the start `horn` and gate `clack`, the heat's `podium` and `medal`, and `move`, `select`, `back` and `flip` for the menus. It adds 237 KB.

Flight rules 2 plays the same three loops and synthesises the rest in the browser, so it ships no file of its own: [flight-cues.js](../src/audio/flight-cues.js) works out each level and cue from the flight, and [flight-sound.js](../src/audio/flight-sound.js) makes the blade slap, snow hiss, cabin rattle, skids, scrape, strike, warning tones and squelch from seeded noise and oscillators. The slap repeats 18 times a second, the blade rate of the `rotor` loop, so keep the two in step.

The [graded range](gameplay.md#graded-range) adds no audio file. [range-cues.js](../src/audio/range-cues.js) and [range.js](../src/audio/range.js) synthesize its heartbeat, breath, wind, bolt, shot, hit, miss, sight click and hand load at run time through the effects bus. Its dry fire reuses the `clack` sample.

## Check the asset pipeline

`pnpm assets:check` lists the asset tools it finds and which generators are ready to run. `pnpm assets:check -- --run` runs every ready generator in a temporary git worktree. The worktree holds `HEAD`, your uncommitted changes to tracked files and any new files Git does not ignore. It then compares each output with the tracked file. Your tracked assets and the Blender scenes in `.cache-assets` stay untouched. Name generators to run fewer of them, for example `pnpm assets:check -- --run skier`. The generators are `skier`, `helicopter`, `venue`, `nature`, `score`, `slope` and `booth`.

A GLB passes when its node names, materials, skin joints, mesh names, shape keys, vertex attributes and vertex and index counts all match. A cue sheet must match exactly. An MP3 must match in sample rate, channels and bit rate, and its duration must be within 50 ms. The **Bytes** column says when a file is byte-identical. The command exits with 1 in four cases: a generator fails, its output differs in structure, no generator could run, or a generator named on the command line lacks its tools. It looks for tools in these places, and an environment variable overrides each one. Blender must be from the 4.5 series. Other versions are reported as missing.

| Tool | Default location | Override |
| --- | --- | --- |
| Blender 4.5.4 | bpy in `.cache-assets/blender`. Then the binary: `BLENDER`, `blender` on `PATH`, then `/Applications/Blender.app` | `BLENDER_PYTHON` for a Python with bpy, `BLENDER` for the binary |
| gltfpack 0.25.0 | `.cache-assets/tools` | None |
| Python with numpy and scipy | `.cache-assets/audio/bin/python`, then `python3` | `AUDIO_PYTHON` |
| Kokoro model files | `.cache-assets/kokoro` | `KOKORO_DIR` |

FFmpeg with libmp3lame must be on `PATH`.

### Readiness on 19 December 2026

The check ran on an Apple M4 Max with macOS 27.2.1 and Node 26.13.0. The model tools were already installed in the main checkout's `.cache-assets`, following the [Blender guide](blender.md#optional-python-workflow). The audio environment and the Kokoro files were installed the same day with the commands below.

| Generator | Tools found | Result | Run time |
| --- | --- | --- | ---: |
| `skier` | bpy 4.5.4 LTS on Python 3.11.14 with numpy 1.26.4, gltfpack 0.25.0 | `skier.glb` byte-identical | 1.9 s |
| `helicopter` | Same | `helicopter.glb` byte-identical | 0.7 s |
| `venue` | Same | `venue.glb` byte-identical | 0.7 s |
| `nature` | Same, plus Node for `scripts/nature/seed.mjs` | `wildlife.glb` and `forest.glb` byte-identical | 9.5 s |
| `score` | Python 3.11.14 with numpy 2.4.6 and scipy 1.17.1, FFmpeg 9.0.2 with libmp3lame | `lift-off.mp3`, `night-line.mp3` and `cold-snap.mp3` byte-identical | 11.8 s |
| `slope` | Same | `slope.mp3` and `slope.json` byte-identical | 1.4 s |
| `booth` | Same, plus kokoro-onnx 0.6.1 with onnxruntime 1.32.0 and the Kokoro v1.0 files | `booth.mp3`, `booth.json`, `calls.mp3` and `calls.json` byte-identical | 12.8 s |

The helicopter was exported again on 22 December 2026 with bpy 4.5.4 on Linux x64 (#358). Two runs there were byte-identical. The recipe before that change differed from its Mac export in the last digits of 178 coordinates, 0.1 mm at most, so expect the **Bytes** column to say no for `helicopter` on a Mac while the check passes.

To repeat the runs from a linked worktree, point the check at the main checkout's environments.

```sh
M=/path/to/main/checkout/.cache-assets
BLENDER_PYTHON=$M/blender/bin/python AUDIO_PYTHON=$M/audio/bin/python KOKORO_DIR=$M/kokoro pnpm assets:check -- --run
```

The tracked MP3s carry the encoder tag `Lavf63.1.102`, the same libavformat as the FFmpeg above. Byte-identical output depends on that version as well as on the seeded noise and the voice model. A different FFmpeg may still pass the structural check.

These commands set up the audio toolchain. The two model files are 325,532,387 and 28,214,398 bytes, with SHA-256 `7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5` and `bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d`.

```sh
uv venv --python 3.11 .cache-assets/audio
uv pip install --python .cache-assets/audio/bin/python numpy scipy kokoro-onnx==0.6.1
mkdir -p .cache-assets/kokoro
curl -L -o .cache-assets/kokoro/kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -L -o .cache-assets/kokoro/voices-v1.0.bin https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
pnpm assets:check -- --run score slope booth
```

The `Kokoro-82M announcer voice` entry in [provenance.json](../scripts/relate/provenance.json) records the licences. The [Kokoro-82M model card](https://huggingface.co/hexgrad/Kokoro-82M) gives Apache License 2.0 for the model and does not license its voices separately. The kokoro-onnx package is under the MIT License. The `model-files-v1.0` release of the ONNX files states no licence of its own. Neither source places terms on generated audio. Check the voice list on the model card before using a new voice, because some voices were trained on CC BY sources that the card credits. The am_michael voice is not one of them.

## Rebuild the terrain

The packaged elevation and land-cover archive is `src/assets/geo/glacier.bin`. The map and renderer decode it locally using the browser's gzip DecompressionStream. Both the playable landscape and the 3D course preview generate their ridgelines from this archive. Geometry resolution decreases with distance.

From the project root, with Bash, GDAL 3, curl, gzip, cwebp and Node installed, run the following to repack the base terrain, ridge plans and surface WebPs. Rebuild the [regional layers](#rebuild-the-regional-layers) separately from their pinned inputs. Downloads and intermediate grids use about 1.6 GB in a temporary directory. Pass an optional directory to each script to reuse source files, for example `.cache-assets/terrain` and `.cache-assets/surfaces`. Keep those caches separate. Source services can change with time.

```sh
bash scripts/terrain.sh
node scripts/crests.mjs
node scripts/surfaces.mjs
pnpm test
pnpm build
pnpm offline
```

GDAL projects to NAD83 / UTM zone 12N (EPSG 26912), with eastings 224000–344000 and northings 5332000–5444000. Bilinear resampling and rounding to metres produce a 12000 × 11200 grid at 10 m spacing. The build rejects missing data and checks all boundary vertices against this footprint. The web archive stores six 10 m insets, plus an area-averaged 40 m grid everywhere. The first five insets cover the centerlines of runs 01–13, and the sixth covers the Iceberg Lake cirque and run 14. Inset edges blend over 120 m. The terrain atlas shades the DEM locally and draws 20 m contours in high-detail areas and 100 m index contours. The game uses a 2 m sampling interval along each line, a triangular smoothing window extending 40 m on either side, and separately sampled forest paths. The archive contains no live snow-depth measurements.

The rasters depend on the versions of GDAL and PROJ as well as the sources. GDAL 3.13.3 with the full PROJ grid package (`proj-data` on conda-forge) reproduces the shipped archive. Without those grids, the WGS 84 inputs, which are the land cover and the Canadian margin, shift by up to about a metre. GDAL 3.8.4 also changes about a tenth of the inset heights. The gzip header records the operating system, so compare the unpacked bytes when rebuilding on another platform.

To rebuild the winter surfaces alone, run `node scripts/surfaces.mjs` with `terrain/Glacier-10m.tif` in place. An optional first argument sets the source cache directory. With a cache directory specified, pass `scans` or `regions` as a second argument to limit the work, and region names after `regions` to rebuild only those squares, for example `node scripts/surfaces.mjs /tmp/surfaces regions iceberg`. Region centers and the sunlight direction are shared with the renderer in `src/surface-regions.js`. Regular web and offline builds reuse the processed files in `src/assets/surfaces`.

### Rebuild the ridge detail

Run `node scripts/crests.mjs` with GDAL 3 and Node from the repository root. The optional first argument overrides `terrain/Glacier-10m.tif`. The shipped inputs have these SHA-256 digests.

| Input | SHA-256 |
| --- | --- |
| 10 m EPSG 26912 mosaic from `scripts/terrain.sh` | `e7c4e9c3d6389ceafe24f3a5f160c18ac9b05d3bae2df886144031c3dd6bc6b6` |
| `src/assets/geo/glacier.bin` | `f7e987923e3dab139b3a0b7220b4f8e94bbe28dcae8e827d830e6ec12b6e8a7b` |

The [selector](../scripts/crests.mjs) samples the same USGS and Mapzen mosaic described above, including the Canadian margin. It looks 1–16 km in every half-degree direction from five equally spaced stations along each course, 2 m above the line. It halves cell widths along visible ridges and their immediate neighbors when the projected vertical error exceeds 2 or 5 pixels respectively. The two budgets assume a 60° vertical field of view at 1080 or 720 pixels high. They allow up to 20,000 or 12,000 extra triangles per course before edge stitching.

Each gzip file in [src/assets/geo/crests](../src/assets/geo/crests/) contains both plans for one permanent course ID. The `CRS1` header gives two little-endian 16-bit counts. Each cell uses two 16-bit coordinates in 10 m units and three bytes for the parent, full and compact steps in metres. Zero skips that cell at that detail level. Each height override uses a 32-bit lattice address (`x/10 + 16384 × z/10`) and a 16-bit elevation in quarter metres. Unchanged heights come from the original archive. The renderer selects a plan when opening the scene and keeps it through camera changes and replay seeks. These files do not affect the playable surface or the atlas.

Regenerate after changing the raster, routes or patch layout. Run `node --test tests/scenery-skyline.test.js tests/scenery-parity.test.js` to check triangle budgets, skyline error against the 10 m reference, summit projection, edge continuity and gameplay fingerprints.

## Park vector pack

`src/assets/geo/park.bin` holds the map's vector data: the 430 NPS trail features, the park boundary, a gazetteer of 1,402 classed and ranked names and, since version 2 (#280 to #283), the base map layers: streams, lakes, glaciers in 1966 and 2015, roads, borders, the Continental and Hudson Bay divides and a watershed mask. [src/carto/data.js](../src/carto/data.js) decodes it in the browser and in Node, and [scripts/park-vectors.mjs](../scripts/park-vectors.mjs) writes it. It replaced the 912 KB `trails.json` in December 2026 (#276) and is 282 KB.

### Format

The file is gzip. Inside, in order:

1. The magic `PRK1` as four ASCII bytes.
2. The header length as a little-endian unsigned 32-bit integer.
3. The header, UTF-8 JSON.
4. One stream of coordinates in local metres (east +x, south +z, the grid of [terrain.js](../src/terrain.js)), quantised to 1 m steps. Each value is the difference from the previous point in the stream, x then z, zigzag-encoded (0, −1, 1, −2 … become 0, 1, 2, 3 …) and written as an unsigned LEB128 varint (seven bits a byte, low bits first, high bit set while more follow). The first point of the stream is relative to (0, 0). The chain runs on across line ends.

The header fields:

| Field | Meaning |
| --- | --- |
| `version` | 2. The decoder also reads version 1 packs, which have no `layers`, `tolerances` or `watershed`, and rejects any other. |
| `step` | Quantisation step in metres, 1. |
| `extent` | `[W, H]`, 120000 × 112000 m. |
| `bands` | Douglas-Peucker tolerances in metres, finest first: `[5, 25, 100]`, the detail, valley and park scale bands. |
| `sources` | Credit lines for the inputs. |
| `boundary.full` | Point count of each boundary ring at full 1 m resolution. |
| `boundary.bands` | Point counts of each ring simplified for each band. |
| `trails` | One `{ id, name, parts }` per NPS feature. `id` is the NPS object id, stable across rebuilds; `index.html` names some in the trail profile menu. `parts` lists, per line of a multi-line feature, its point count in each band. Every band keeps every part, with at least two points. |
| `gazetteer` | `{ name, class, rank, x, z, elev?, extent?, kind? }` entries, sorted by class (in the order below), then rank, then size (peak height or lake area), then name. |
| `tolerances` | Per-layer band tolerances where a layer differs from `bands`: `{ streams: [12, 30, 100] }`. |
| `layers` | One array of features per layer, in the order of `LAYERS` in data.js. Each feature carries its attributes, and for each geometry key the point count of each part in each band (see below). |
| `watershed` | `{ cell, w, h, data }`: a 400 m grid of 300 × 280 cells, 2 bits each (0 none, 1 Pacific, 2 Hudson Bay, 3 Gulf of Mexico), packed low bits first into base64. |

The stream holds the full boundary rings, then the boundary rings of each band, then, band by band, every part of every trail in header order, then each layer in turn: band by band, feature by feature, geometry key by key, part by part. A ring left out of a band has a count of 0 and no points. The decoder checks that it consumes the stream exactly.

Gazetteer fields: `x` and `z` are integer local metres for the label anchor. `elev` is the NPS peak height in metres to 0.1 m, converted from the layer's feet; the map shows it rather than a DEM sample. `extent` is a polyline of integer points: member summits for the Lewis and Livingston ranges, and mouth then source for streams with both ends on the map. Valleys have no extent, because GNIS gives one point for each and no simple geometry fits them yet.

Classes: `range`, `peak`, `pass`, `valley`, `lake`, `stream`, `glacier`, `fall`, `locality`, `facility` and `region`. Rank 1 shows at the park band and rank 4 only at the detail band. `kind` appears only on facilities from the list in [Facilities](#facilities): `visitor-centre`, `lodge`, `chalet`, `headquarters`, `entrance`, `store` or `ranger-station`.

### Layers

| Layer | Geometry | Attributes | Features | Points per band | Gzip bytes |
| --- | --- | --- | --- | --- | --- |
| `streams` | `parts` (lines, downstream) | `name`, `class` (`river` or `creek`), `order` (Strahler) | 477 | 15,671 / 8,211 / 3,299 | 75,728 |
| `lakes` | `rings` (outer, then islands) | `name`, `rank`, `hectares` | 727 | 9,907 / 3,787 / 854 | 38,259 |
| `glaciers` | `rings` (2015), `rings1966` | `name`, `area1966`, `area2015` (m²), `change` (%) | 39 | 7,820 / 2,505 / 798 | 26,130 |
| `roads` | `parts` | `name`, `class` (`highway`, `main`, `minor`), `ref`, `winter` (`closed` or null) | 12 | 3,294 / 1,353 / 593 | 14,811 |
| `borders` | `parts` | `name`, `class` (`international`, `park`, `reservation`, `forest`), `label` (`[x, z]` or null) | 4 | 639 / 617 / 509 | 2,648 |
| `divides` | `parts` | `name`, `class` (`continental`, `hudson`) | 2 | 2,983 / 1,003 / 352 | 7,936 |
| `watershed` | header mask | | | | 762 |

Bytes are the growth of the pack when the layer is added. The budgets in [the tests](../tests/park-layers.test.js) are 120 KB for streams and lakes, 60 KB for glaciers, 80 KB for roads, borders and facilities, 30 KB for the divides and mask, and 350 KB for the whole pack. Polygons list the largest ring first, and every ring is closed. Lines keep at least two points at every band. A ring is left out of a band when it simplifies below four points or below (2 × tolerance)² in area; a polygon whose outer ring is left out loses its holes there too.

The queries in data.js take a tolerance in metres, as `trailsAt` does, and return the coarsest band at or below it: `streamsAt(park, tol)`, `lakesAt`, `glaciersAt`, `roadsAt`, `bordersAt` and `dividesAt`. Each returns the features with one array of points per geometry key and drops features with nothing at that band. `facilities(park, { rank })` and `falls(park, { rank })` filter the gazetteer. `watershed(park, x, z)` returns `'pacific'`, `'hudson'`, `'gulf'` or null outside the mask.

### Streams

NHD High Resolution HU8 flowlines (2023 staged products) for the 15 subbasins under the map. The staged value-added attributes carry no stream order, so the script computes Strahler order from the flowline topology. Where a stream divides, the larger branch carries on and the others become side channels that keep the order of their parent without raising it downstream, as NHDPlus treats minor divergences. McDonald Creek and the Flathead reach order 8, the North and Middle Forks 7 and the St. Mary River 6.

Kept, after dropping artificial paths through NPS lakes other than rivers:

* every named river of order 6 or more that touches the park plus 1 km, whole;
* every flowline within 300 m of a course line, whole;
* every other named flowline, clipped to the park plus 1 km.

Unnamed streams of order 3 or more away from the courses are left out to fit the budget; the issue asked for them. Chains of flowlines with the same name and order are joined downstream. Class is `river` when the name contains River or the order is 6 or more, otherwise `creek`.

Each part is checked against `glacier.bin`. A vertex more than 9 m above the lowest ground upstream of it in the part is moved to the lowest ground within 40 m. If none is low enough, the vertex is dropped and the part split there. Of 3,936 kept flowlines, 59 vertices were snapped and 1 dropped. No part climbs more than 10 m at any band.

The detail and valley bands use 12 m and 30 m rather than 5 m and 25 m. NHD is compiled at 1:24,000, good to about 12 m, so a finer band spends the budget on digitising noise.

### Lakes

Every NPS lake polygon, with islands as holes. Names come from the GNIS join described below; unnamed polygons keep an empty name. Rank is the hand rank, otherwise 2 for 100 ha or more, 3 for 12 ha or more and 4 below.

### Glaciers

The 39 named glaciers of the USGS margin time series, 1966 and 2015 tracings. **The glacier margins are from 2015**; the map does not show later retreat. Areas come from the attribute tables (`Area1966`, `Area2015`), and `change` is (2015 − 1966) / 1966 in percent to 0.1, so Grinnell Glacier reads 1,020,200 m² to 563,720 m², −44.7 %. Two names are aligned to the 2015 table: Miche Wabun becomes Miche Wabun Glacier and N. Swiftcurrent Glacier becomes North Swiftcurrent Glacier.

The 1966 margins were traced from 1:24,000 maps and aerial photographs, the 2015 margins from imagery. They differ by up to 104 m along some edges, so 36 glaciers have 2015 vertices outside 1966. The share of 2015 ice outside 1966 stays under 2 % except for 14 glaciers, which the test lists: Old Sun 6.5 %, Boulder 6.3 %, Salamander 6.2 %, Shepard 5.1 %, North Swiftcurrent 4.8 %, Two Ocean 4.1 %, Whitecrow 4.0 %, Hudson 3.7 %, Lupfer 3.5 %, Ipasha, Pumpelly 3.1 %, Harrison 3.0 %, Thunderbird 2.9 % and Piegan 2.4 %. The builder prints every glacier with vertices more than 10 m outside.

### Roads and borders

Roads come from TIGER/Line 2026 through TIGERweb, because the NPS services hold no road layer for Glacier. US 2, US 89 and US 93 are `highway`. Going-to-the-Sun Road, Camas Road, Many Glacier Road, Two Medicine Road, the North Fork Road and Chief Mountain Highway (MT 17) are `main`. Inside North Fork Road and Bowman Lake Road are `minor`.

Going-to-the-Sun Road is split into three features. The middle one has `winter: 'closed'`, the stretch the park closes to vehicles in winter. The park moves its gates with the snow, so the ends are a fixed assumption: the points on the road nearest the Lake McDonald Lodge (239 m away) and the St. Mary Visitor Center (172 m away). **A maintainer should review these end points.**

Borders, clipped to the map:

* United States–Canada border: the Montana state line inside the extent, from TIGER. It runs within 0.003° of the 49th parallel, as surveyed.
* Waterton Lakes National Park, from Canada Lands Survey System administrative boundaries (OGL-Canada).
* Blackfeet Indian Reservation, from TIGER.
* Flathead National Forest, from the USFS administrative forest boundaries.

Each land border has a `label` point at the pole of inaccessibility of its largest piece on the map.

### Facilities

| Facility | Rank | Source |
| --- | --- | --- |
| Logan Pass, St. Mary visitor centres; Lake McDonald Lodge | 2 | NRHP points |
| Apgar Visitor Center | 2 | USGS Structures |
| Many Glacier Hotel | 2 | NRHP district polygon |
| Granite Park Chalet, West Entrance Station, Two Medicine Store, Polebridge Ranger Station | 3 | NRHP points |
| Park Headquarters, Rising Sun Motor Inn, Swiftcurrent Motor Inn | 3 | NRHP district polygons |
| Other ranger stations inside the park | 4 | USGS Structures |

A district polygon is placed at its pole of inaccessibility. The six falls named in #280, Bird Woman, Virginia, St. Mary, Running Eagle, Florence and Apikuni, are hand-ranked 3; other falls stay at 4.

### Divides and watersheds

The divides are derived from the 40 m base grid of `glacier.bin`, so they agree with the game terrain:

1. NHD flowlines (stream and artificial path) are burned 20 m into the grid, so water follows the mapped streams across the plains where a 40 m grid alone cannot tell which way it goes.
2. A priority flood (Barnes et al. 2014) from the map edge gives each cell the sea of the edge cell it drains to. Each edge cell takes its sea from the WBD 4-digit unit it lies in: 17 Pacific, 09 Hudson Bay, 10 Gulf of Mexico.
3. The divides follow the cell edges between seas, are joined into lines, smoothed and cut to pieces of at least 1 km. The mask is the majority sea in each 400 m cell.

Checked against WBD:

| Check | Result |
| --- | --- |
| Continental Divide against the 1701 boundary | max 658 m (near Marias Pass), p95 99 m, median 17 m |
| Hudson Bay Divide against the 0904 boundary | max 3,308 m, p95 2,313 m, median 31 m |
| Logan Pass | 16 m from the Continental Divide (limit 100 m) |
| Triple Divide Peak | 21 m from the Continental and 26 m from the Hudson Bay Divide |
| Mask agreement with WBD | 99.8 % of cells |

The Hudson Bay Divide departs from WBD on the low prairie east of the mountains, around 48.87° to 48.93° N and 113.27° to 113.35° W, where the ground is nearly flat at 40 m and WBD follows surveyed drainage. In the mountains it stays within about 100 m.

All 14 courses' `west` flags agree with the mask except the Logan Pass finish, which sits on the pass 16 m from the Divide in a 400 m cell that is mostly east. The test pins it rather than changing the course.

### Sources

[scripts/park-sources.json](../scripts/park-sources.json) pins every input with its URL, download date, size and SHA-256. All were downloaded on 20 December 2026.

| File | Source |
| --- | --- |
| `boundary.json` | NPS `GLAC_Boundary_2019` layer 6, EPSG:4326 |
| `GLAC_Trails_2019.json` | NPS trails layer 3, 430 features. The query matches `scripts/terrain.sh`; its geometry was byte-identical to the old `trails.json`. |
| `GlacierPeaks.json` | NPS `GlacierPeaks` layer 0, 185 summits with heights in feet |
| `GlacierLakes.json` | NPS `GlacierLakes` layer 2, 727 lake polygons with areas in hectares |
| `DomesticNames_MT_Text.zip` | USGS GNIS Domestic Names for Montana, published 2026-11-02. The script reads `Text/DomesticNames_MT.txt` from the zip without extracting it. |
| `NHD_H_<huc8>_HU8_Shape.zip` | USGS NHD High Resolution HU8 shapefiles from the prd-tnm S3 staged products, 15 subbasins. The script reads `Shape/NHDFlowline` from each zip. |
| `wbd-hu4.json` | USGS WBD 4-digit units, layer 2, EPSG:26912 |
| `ice-1966.zip`, `ice-2015.zip` | USGS glacier margins (Fagre et al. 2017) from ScienceBase. ScienceBase rebuilds these zips on each request, so they are pinned by `hashContents`: a SHA-256 over member names and data. |
| `tiger-*.json` | TIGERweb 2026: primary and secondary roads (Transportation layer 3), the park roads by name (layer 8), the state line (State_County layer 0) and the reservation (AIANNHA layer 2), EPSG:26912 |
| `usfs-forests.json` | USFS administrative forest boundaries |
| `nrhp-points.json`, `nrhp-polygons.json` | NPS National Register of Historic Places locations |
| `structures-*.json` | USGS Structures, visitor centres (layer 31) and ranger stations (layer 32) |
| `clss-waterton.json` | NRCan Canada Lands Survey System, Waterton Lakes National Park, Open Government Licence – Canada |

GNIS no longer lists buildings or locales, and the Montana file stops at the border. Canadian names come only from the NPS layers.

### Joins and corrections

* **Peaks.** Each NPS summit is matched to a GNIS summit, pillar, ridge, cliff or cape within 1,500 m with a similar name (after dropping Mount, Mountain, Peak and punctuation, an edit distance up to a quarter of the shorter name), or failing that to any of them within 60 m. GNIS supplies the name. This corrects 31 NPS spellings, for example Medecine Owl Peak, Going to the Sun Mountain, Appekuny Mountain and Mount Henkle. One alias maps the NPS Squaw Mountain to its current name, Dancing Lady Mountain. The label uses the GNIS point when the DEM check below passes there, otherwise the NPS point. GNIS summits with no NPS match join as peaks without a height.
* **Lakes.** Each GNIS lake or reservoir is matched to an NPS polygon in three passes: a polygon around the point with a similar name, any polygon around the point, then a polygon with a similar name within 400 m. GNIS supplies the name, which also removes the numbered NPS names such as Dutch Lakes 1. The label goes at the polygon's pole of inaccessibility, the interior point farthest from the shore, instead of the old mean of the ring's vertices, which fell outside long lakes such as St. Mary Lake. Named NPS polygons without a GNIS record join under their cleaned NPS name unless the same name lies within 2 km.
* **By hand.** `Mount Merrit` becomes Mount Merritt and the trail `Sperry Galcier` becomes Sperry Glacier. Display names write Saint as St., as the park does.

### Ranks

Hand-ranked at 1: the Lewis and Livingston ranges, Lake McDonald, St. Mary Lake, Logan Pass, Marias Pass, Mount Cleveland, Triple Divide Peak, Going-to-the-Sun Mountain, and the five course districts as `region` entries: Logan Pass, Many Glacier, Two Medicine, North Fork and Lake McDonald. Districts sit at the region centres in [surface-regions.js](../src/surface-regions.js). The gateway communities West Glacier, St. Mary, East Glacier Park Village, Polebridge, Babb, Essex and Apgar are hand-ranked at 2.

The rest follow rules:

| Class | Rank 2 | Rank 3 | Rank 4 |
| --- | --- | --- | --- |
| `peak` | NPS height at least 2,900 m and no higher NPS peak within 5 km | Other NPS peaks | GNIS-only summits, with no height |
| `lake` | NPS polygon of 100 ha or more | 12 ha or more | Smaller, or no polygon |
| `pass` | An NPS trail within 150 m | Other passes and notches | |
| `range` | Other ranges | | |
| `stream` | Rivers whose mouth and source are 20 km apart | Other rivers; creeks spanning 10 km | Other creeks |
| `valley` | | Named valleys and canyons | Basins, gorges, gulches, draws and coulees |
| `glacier` | | All GNIS glaciers | |
| `fall` | | Bird Woman, Virginia, St. Mary, Running Eagle, Florence and Apikuni (by hand) | Other GNIS falls |
| `locality` | | Populated places, and cities with a GNIS civil record | |
| `facility` | Main visitor centres and lodges ([list](#facilities)) | Other listed facilities; chalets, landings, camps, crossings and named areas | Ranger stations |

Any entry more than 3 km outside the park boundary drops one rank, except hand-ranked entries and the cities. Historical GNIS records are left out.

### Checks against the terrain

The script checks positions against the shipped DEM and land cover in `glacier.bin` and prints what fails. A peak passes when the highest ground within 300 m of its label is itself the highest point within 300 m. Five fail and keep their points, because they name cliffs, pillars or ridges rather than tops: Grinnell Point, Paul Bunyans Cabin, Dusty Star Mountain, Pumpelly Pillar and Rising Bull Ridge. Every lake of rank 1 to 3 lies on a water cell; [the tests](../tests/park.test.js) hold that.

### Rebuild

From the repository root with Node and curl:

```sh
node scripts/park-vectors.mjs fetch
node scripts/park-vectors.mjs
node --test tests/park.test.js tests/park-layers.test.js
```

`fetch` downloads missing inputs to `.cache-assets/park` and pins any new source on its first fetch; pass another directory as the last argument to use it instead. The NHD zips take about 280 MB. The build takes about a minute, is byte-identical on re-run and prints the layer sizes, stream and glacier checks, winter gates, divide deviations and the side of the divide for each course. The build refuses an input whose hash differs from `park-sources.json`. When a service has changed, `node scripts/park-vectors.mjs fetch --update` downloads everything again and records the new sizes, hashes and date. Review the printed joins, renames and failed checks, then commit the sources file with `park.bin`. `scripts/terrain.sh` runs both steps after repacking the terrain.

## Bedrock lines

`src/assets/geo/bedrock-lines.bin` holds the Lewis Overthrust and the Purcell Sill (#298) for the course map's Bedrock layer: 6.7 KB, fetched the first time a player turns the layer on. It is apart from `park.bin` because every map reads that pack and few players open this layer, and so the pack's format and version stay as they are.

The file is gzipped JSON: `version` (1), `source`, and four lists of lines, `exposed` and `covered` for the overthrust, `sill`, and `bands` for the closed outlines where the source maps the sill as an area. A line is a flat list of whole metres in the map's local frame: x and z of the first point, then the step to each next one. The overthrust's lines run with the upper plate, the older rock, on their left. `src/carto/bedrock-lines.js` decodes it.

```sh
node scripts/park-vectors.mjs fetch
node scripts/bedrock-lines.mjs
```

The second command needs Node 22.13 or later for `node:sqlite`. It checks the archive against [`scripts/park-sources.json`](../scripts/park-sources.json), reads the faults, linear units and geologic units from the GeoPackage, and prints what it kept, turned and left out. The archive is the `rock.zip` of the scenery manifest, taken from the NPS DataStore's REST service (`irmaservices.nps.gov`), which answers when the DataStore site does not. Its coordinates are EPSG:26912, the map grid's own. Lines are joined end to start and simplified with a 15 m tolerance, against a source accuracy of 50.8 m at 1:100,000. [places.md](cartography/places.md#lewis-overthrust-and-purcell-sill) says how the sill is picked out and the teeth are sided.

## Regional scenery

All six [regions](../src/surface-regions.js) span 10,240 m per side. Local x increases east and z increases south from (224000, 5444000) in EPSG:26912. A pixel at column i and row j samples the northwest corner plus `(i + 0.5, j + 0.5) × step` in local metres. The scout shows uncut slopes. The race retains the original snow, banks, obstacles and finish area. The atlas, race profiles and ski contact continue to use `GLA1`. See [ADR 0022](adr/ADR/0022.md).

The [source manifest](../scripts/scenery-sources.json) records the exact download URLs, project and scene IDs, dates, byte counts, SHA-256 digests, projections, bounds, pixel sizes and validity rules. Its SHA-256 is `ef814063c6c963878870c44b8580f58b4da4fd50115c6e6ce82db0fb7ff088d4`. The inputs date from 18 December 2026, and the seven for Iceberg from 22 December 2026. Each source has its own digest in `sources`. For ScienceBase ZIPs marked `hashContents`, hash the output of `unzip -p` because the server changes archive timestamps. Keep the [notices](../public/credits.txt) with any redistribution.

### What the data represents

* **Relief and light.** [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) projects `MT_Statewide_Phase2_2020_B20` and `MT_Statewide_Phase3_2021_B21` supply twelve 1 m DEM tiles in NAVD88 metres. The [packer](../scripts/scenery-relief.mjs) removes six-pixel collars and keeps acquisitions separate. Hidden Lake fills Phase 2 gaps from Phase 3. Garden Wall uses a continuous cut where the surveys differ by at most 25 cm. The 4 m cells within about 180 m of course stations store signed decimetre offsets from the base, normals, slope, curvature, sky exposure and direct sun visibility. Missing coverage and the outer 32 m taper back to the base. Select steep faces and shores get finer triangles. The shader also uses two 240 m square lighting windows at 1 m near Reynolds Creek and Rising Wolf. Native Phase 2 0.5 m OPR tiles in EPSG:6514 provide comparison data. The two 2 m `relief-close` trials stay as test fixtures because the protected slopes saw little benefit from the finer displacement.
* **Lake edges.** [NPS GlacierLakes layer 2](https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/GlacierLakes/FeatureServer/2), edited 2 March 2020, supplies 716 water features and 11 islands. The [5 m mask](../scripts/scenery-lakes.mjs) keeps polygon holes and subtracts islands. It encodes signed shore distance in half-metres out to 63.5 m. Each lake gets one rounded median elevation from interior 10 m samples classified as water before clipping. For 31 of the 109 lakes in the first five regions, and 5 of the 19 that Iceberg adds, no such sample existed, so the median used all interior samples. No interior height means no override. Levels are estimates. Snow rims and ice are simulated.
* **Forest structure.** Two [USGS Phase 3 lidar](https://www.usgs.gov/3d-elevation-program) tiles, 257523 at Bowman and 278493 at McDonald, pair 2021 LAS returns with the matching native 1 m ground elevations. [Canopy processing](../scripts/scenery-canopy.mjs) uses filtered first returns, at least 64 per 8 m cell across 48 or more distinct 1 m bins. Non-ground hits at least 3 m high supply a 95th percentile height and occupancy from bins with two or more hits. A measured opening stays open. The 12,011 Bowman and 15,542 McDonald supported cells are local samples. Elsewhere, paired 30 m [LANDFIRE 2025](https://lfps.usgs.gov/arcgis/rest/services/Landfire_LF2025) Existing Vegetation Height and Cover tree classes estimate stands. The 2007 [USGS/NPS vegetation map](https://irma.nps.gov/DataStore/Reference/Profile/2233299), based on August 1999 photography, biases compatible tree forms. Bright, sparsely vegetated 4 m aerial cells and mapped lakes limit placement. Unknown cells retain procedural forest placement.
* **Rock.** The 24 April 2020 [NPS Geologic Resources Inventory](https://irma.nps.gov/DataStore/Reference/Profile/1038956) adapts Whipple's 1992 USGS I-1508-F map. [Map unit descriptions](https://irma.nps.gov/DataStore/FileSource/Get/2273827?filename=glac_geology.pdf) guide broad 160 m palette groups at 1:100,000 source scale. Ygl suggests red, Yap/Ye green, Yh/Ya/Ywt pale carbonate and Yapp/Zd/Ypb dark mixed rock. Unassigned units use the common rock material. A median slope from inclined beds suggests one illustrative bedding plane per region. Individual faces, wind lips and undercuts are artistic.
* **Aerial texture.** Existing 4 m contrast and 10 m lighting WebPs remain the base. [USDA provisional 2025 NAIP via Montana State Library](https://gisservice.mt.gov/arcgis/rest/services/MSDI_Framework/msdi_naip2025_provisional_image_v1/ImageServer) supplies RGB and near-infrared windows from July and August. The [winter packer](../scripts/scenery-winter.mjs) turns 4 m input into 10 m roughness and vegetation masks. Seven 600 m squares use 0.30 m input to produce 2 m detail, one per region plus Reynolds. The Iceberg square covers the lower half of the run down to the lakeshore. Its flight date, 10 August 2025, comes from the [USDA image dates](https://services.arcgis.com/LLVEmB8Lsae3Um4s/arcgis/rest/services/2025_Montana_Image_Dates/FeatureServer). Shade, saturation and water are masked. Fine spacing does not imply survey precision. The estimated horizontal accuracy is about 5 m. Paired 156 m probes compare the 2021 and 2025 flights without shifting them.
* **Snow and ice.** [Copernicus Sentinel-2 Collection 1 Level-2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-c1-l2a) supplies green B03 (10 m), SWIR B11 (20 m) and scene classes (20 m). Four spring observations per region cover May 10 or 12 and June 6 or 24 in 2024, then May 2 and June 9 in 2025. See `regions.*.scenes` for the selected acquisitions. Tile 11UQQ fills missing pixels on the same date for Divide and Many, and covers all of Bowman and Iceberg on its own. Two Medicine excludes the May 25 trial and masks gaps on June 9. At 20 m, positive reflectances use scale 0.0001 and offset −0.1. Snow requires agreement between class 11 and a normalized difference snow index of at least 0.4. Clouds, shadows, water, lake margins and dense crowns are excluded. A valid zero means observed melt. Confidence requires both years and scales with observation count and open fraction. The [USGS nominal 2015 glacier margins](https://doi.org/10.5066/F7P26WB1) use a separate tint weighted by snow/ice detections on 30 August 2024 and 25 August 2025. The older 1966–68, 1998 and 2005 outlines are comparisons only. Neither source establishes today's glacier extent or winter snow depth.

The [decoder](../src/scenery-data.js) reads gzip-compressed `SCN1` with a little-endian 32-bit JSON header length, UTF-8 header, 2-byte aligned integer planes in channel order and one validity byte per cell. Zero validity skips the cell. Missing or incompatible layers fall back individually to coarser terrain, land cover or the simulated material. Both builds use the browser's gzip decoder. The runtime needs no external decoder, GIS software, map server, trained model or credentials.

### Rebuild the regional layers

Start with the tracked `glacier.bin` and the verified 10 m master above if rebuilding ridge plans. The optional preparation tools are Node 22.12+, pnpm 10, curl with `--max-filesize`, unzip, and Python 3 with GDAL/OGR/OSR bindings (tested with GDAL 3.13.3). To cache the complete manifest including comparison data, run this once with network access from the repository root. The 136 downloads total 7,293,299,798 bytes. The master is a local input.

```sh
export SCENERY_CACHE="$PWD/.cache-assets/scenery"
mkdir -p "$SCENERY_CACHE"
pnpm --dir .cache-assets add --ignore-scripts laz-perf@0.0.7
node -e 'const {sources}=require("./scripts/scenery-sources.json")
  for (const [name,record] of Object.entries(sources)) if (record.url) console.log(name)' |
  xargs node scripts/scenery-data.mjs fetch
```

The fetch command verifies cached files and refuses changed inputs. If a service replaces its export, restore the matching cached copy. If `irma.nps.gov` is unavailable, `https://irmaservices.nps.gov/datastore/v8/rest/DownloadFile/` with the same file number serves the same bytes. Save them under the manifest name in the cache. Treat a change to the pinned source, base archive or alignment as a new data revision. From a populated cache these commands run offline. The first command needs the local master and GDAL command-line tools. The others use the tracked base archive.

```sh
node scripts/crests.mjs terrain/Glacier-10m.tif
node scripts/scenery-relief.mjs
node scripts/scenery-lakes.mjs
node scripts/scenery-canopy.mjs
node scripts/scenery-winter.mjs
node --test tests/scenery-*.test.js
git diff --stat -- src/assets/scenery src/assets/geo/crests tests/fixtures
```

The relief, lake, canopy and winter commands also take region names, for example `node scripts/scenery-relief.mjs iceberg`. A named relief run skips the two lighting pilots and the overlap fixture. Relief follows the courses in the region, so rerun it when one is added or moved. The five earlier regions record the base archive from before the Iceberg inset was appended, which [the decoder](../src/scenery-data.js) accepts for them alone. Rebuilding them changes that header.

`SCENERY_CACHE` enables additional raw-data checks in the winter tests. Unset it for the ordinary test suite. Keep original rasters, points, caches, the preparation-only LAZ decoder, browser captures and generated distributions outside Git. Commit the processed layers, ridge plans and test fixtures with their recipes.

## Download and storage

The [build inventory](../scripts/release.mjs) follows permanent IDs independently of the Vite globs. A normal visit needs one course's ridge plan and only the selected region's layers. All profiles load relief, canopy, lakes, winter and stone. Balanced adds regional texture. Ultra adds fine texture, the Reynolds texture in Divide and the two local lighting windows where available. The ridge plan and the mesh stay fixed until the next load. The [distribution check](../scripts/check-dist.mjs) verifies the versioned files and the worker against the actual release bytes. The [standalone build](../scripts/offline.mjs) checks the embedded bytes.

| Region · run tested | Battery saver | Balanced | Ultra | Ultra inflated | Cold visit, Ultra |
| --- | ---: | ---: | ---: | ---: | ---: |
| Divide · 01 | 1,640,887 | 2,404,341 | 2,708,248 | 47,763,842 | 21,230,624 |
| Many · 04 | 1,085,135 | 1,854,115 | 1,936,076 | 34,643,354 | 20,286,596 |
| Two · 13 | 1,127,311 | 1,967,645 | 2,228,602 | 34,535,532 | 20,472,450 |
| Bowman · 06 | 1,116,067 | 1,969,413 | 2,047,970 | 34,216,336 | 20,606,801 |
| McDonald · 07 | 1,116,098 | 1,845,892 | 1,930,646 | 35,241,324 | 20,228,678 |
| Iceberg · 14 | 793,823 | 1,499,131 | 1,560,088 | 31,244,040 | Not measured |

The profile columns are `SCN1` bytes before Vite packaging. Inflated bytes include headers and integer planes, which the game releases after scene construction. Each course adds 26,970–60,848 bytes for its ridge plan. Together the 45 layers and 14 plans add 12,983,125 bytes, exceeding the 8 MB target by 4,983,125. Keeping the full 4 m corridors and the 10 m texture masks also takes some regions past 2 MB. Battery saver skips those texture masks and all fine windows, keeping the addition below 1.7 MB per course.

The cold visit measurements above predate the Blender models and Heli-Ski Tour. The last column measures the complete visit's resource transfer through two animation frames after the countdown appears. It includes common code, art, terrain and streamed audio, excluding document navigation. The amount of audio received can vary. These were cold Chromium contexts on localhost at 1280 × 720, using Node 24.24.0 and pnpm 10.24.0 for the production build.

The following build includes all four Blender models, flight audio and three title illustrations. Web downloads vary with the selected scene and course. The installed game stores a complete release.

| Delivery measurement | Bytes |
| --- | ---: |
| Static site including worker | 56,313,913 |
| Installed cache, 138 response bodies | 56,306,745 |
| Two caches of this size during an update (estimate) | 112,613,490 |
| Standalone HTML | 74,291,609 |
| Embedded Base64 text | 73,233,780 |
| Same payloads decoded | 54,925,240 |
| Base64 expansion | 18,308,540 |

These are release-specific byte counts. Sum the files in `dist/` for the site and the response bodies in Cache Storage for the installed game. A previous release can stay cached while another window uses it. Compressed HTTP transfer, browser metadata and physical disk use can differ.

To repeat, run `pnpm build`, `pnpm offline` and `pnpm preview --base /games/rush/`. In a fresh profile check the hashed requests under that subdirectory for each run above. Save the release from the Logan Pass title, wait for **Ready offline**, close the tab, disable networking and open `?run=13` before visiting other courses. Start each of the five runs again from `Glacier-Rush.html` directly while offline. Check the console, relative URLs and network log. Return to the title from a flight and a ski run, then check that the new image appears. Verify the license and credits in both builds.

## Rendering measurements

The [comparison harness](../scripts/scenery.mjs) uses seed 4869 and fixed profiles. Compare the prior terrain (`07c5f5d`) with the integrated scenery (`f1723a7`) on an Apple M4 Max, Darwin 25.6.0, Chromium 156.0.8078.4 with ANGLE Metal. The desktop viewport was 1280 × 720 at DPR 1. The narrow test used 390 × 844 at DPR 3 on the same Mac. For frame comparisons, follow the Playwright setup in the harness and run `SCENERY_SUSTAINED=1 SCENERY_TIER=2 SCENERY_NARROW=0 node scripts/scenery.mjs ultra 1 13`. Repeat for tiers 1 and 0 and narrow mode 1, choosing a new output label each time.

| Desktop | First play ms | Decode / terrain ms | Draws | Triangles | CPU MB | GPU MB | Frame median / P95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Logan · Ultra | 1571 → 1838 | 33.7 / 287.9 | 943 → 938 | 649,592 → 676,981 | 186.3 → 265.9 | 276.7 → 316.8 | 16.7 / 16.7 |
| Rising · Ultra | 1685 → 1890 | 31.3 / 270.7 | 398 → 399 | 624,692 → 659,116 | 263.3 → 317.5 | 353.3 → 377.3 | 16.7 / 16.7 |
| Logan · Balanced | 1425 → 1606 | 38.4 / 273.4 | 937 → 933 | 644,352 → 656,960 | 186.3 → 263.1 | 251.6 → 289.3 | 16.7 / 16.7 |
| Rising · Balanced | 1849 → 1804 | 26.7 / 236.2 | 394 → 394 | 620,300 → 641,083 | 263.3 → 315 | 328.1 → 350 | 16.7 / 16.7 |
| Logan · Battery saver | 1694 → 1701 | 26.1 / 304.2 | 932 → 929 | 635,768 → 648,608 | 186.3 → 260 | 240.1 → 277.8 | 33.3 / 33.4 |
| Rising · Battery saver | 1769 → 1809 | 22.9 / 258.7 | 390 → 390 | 614,612 → 635,395 | 263.3 → 311.9 | 316.6 → 338.5 | 33.3 / 33.4 |

Arrows compare earlier and current measurements. First play includes navigation through two animation frames at countdown. Decode spans overlapping requests and inflation. Terrain includes building maps and indexed patches before forest construction. Draws and triangles use the starting race camera. A separate instrumented pass recorded these startup phases and buffer sizes. CPU estimates count typed geometry, indices, instances, texture sources and inflated layers together. GPU estimates include geometry, maps, mipmaps, shadows, color and depth buffers. These are decimal MB estimates for one scene, excluding scratch space, browser and driver overhead, JavaScript objects and a separate scout context. Do not sum the two on unified memory.

Frame times cover 120 drawn intervals after 24 warmup draws, then another 120 after 12 seconds of simulated play. Across both runs and viewports the medians stayed at 16.7 ms for Ultra and Balanced and 33.3 ms for Battery saver. Late P95 was 16.7 ms for Ultra and Balanced except narrow Ultra Rising Wolf at 16.8 ms. Battery saver P95 stayed at 33.4 ms. The largest startup increase was on narrow Ultra Rising Wolf, from 1,642 to 2,779 ms. Startup has one sample per configuration and some tests overlapped. These measurements do not establish physical phone performance, sustained thermal behavior or battery life.

## Relate measurements

The [Relate benchmark suite](../scripts/relate/bench/workloads.mjs) repeats the feasibility study's workloads: boundary, lattice, minds, heat graph, career, frame, start-up, storage and memory. Each reports the median, 95th percentile and worst case in milliseconds. The frame workload also reports the share of frames over 1, 2, 4 and 8 ms, with riders thinking staggered and bunched. Lattices come from [lattice.js](../src/relate/lattice.js) and the heat is synthetic. The start-up workload opens Rising Wolf's world graph the way the game does, through `openWorld` in [pack.js](../src/relate/pack.js), by two paths.

* **Pack.** It builds and hashes the lattice, fetches and unzips the [course pack](#rebuild-the-course-packs), opens the bundle and reads its `:Course`.
* **Build in the page.** It builds and hashes the lattice, then loads the course graph one statement or batch per macrotask, as the game does when a pack is missing or stale. That graph has no baked lines. The pack has them.

Each path reports a cold open and three warm ones. The path that runs first also reports how much wasm memory grew over its cold open, a lower bound. Wasm memory never shrinks, so a later path reuses what the first one freed. A by-part row splits one pack open into the lattice, the hash, the fetch and unzip, the bundle open and the first read.

Only the first open in a page pays for compiling the shared code, and its note says so. `?first=built` or `?first=parts` on the page, or `--first=built` or `--first=parts` in Node, chooses which path runs first. A cold row is cold for the page, but the browser may still reuse compiled script it has cached, so the first load after clearing the site's data is the coldest. The by-part row usually runs on warm code, so compare it with the warm pack row. The engine baseline is read before any world opens. The lattice workload's build row is not comparable with these rows. It times only the inserts of a lattice that is already built, with the bench's own statements, and has no hash, transactions or pauses between batches. [tests/packs.test.js](../tests/packs.test.js) holds the pack-open budget.

Run `pnpm relate:bench` in Node, or `pnpm relate:bench -- --quick` for a shorter pass that finishes in seconds. It prints one table and writes the full result to `.cache-assets/relate-bench.json`. Node reads the pack from disk as a `data:` URL, since it has no `import.meta.glob`. Node has no durable store, so it skips the storage workload.

For browsers, run `pnpm dev` and open `/scripts/relate/bench.html`, adding `?quick=1` for the shorter pass. The page loads Relate through [boot.js](../src/relate/boot.js), runs the suite on the page thread and repeats the storage workload in a dedicated worker with an OPFS store. The worker also opens durable stores one after another, up to 32, and reports how many stayed open and the first failure's error. A fresh worker then removes them all. The storage stores are `opfs://bench` and `opfs://many-1`, `-2`, …, and the page removes only those, never another Relate store on the origin. Last, the career rows time the career store's first open ([ADR 0047](adr/ADR/0047.md)) as a player pays it at the first results screen. A fresh worker compiles the engine for itself, opens an empty store, runs migration 1 and writes one heat with the career's own writer. The rows split that into worker start, engine start, open, migration and heat write, with a total timed from the page. The second open repeats it in another fresh worker on the store the first left, as a later page load does. All of it runs in the worker, off the main thread. The page has already started Relate by then, as the game has after opening a course pack, so the browser may reuse compiled code. The rows use a store of their own, `opfs://bench-career`, and remove only that store, never the game's career. It shows the table and a **Copy JSON** button for saving results from a phone. The page is not part of the production build. `RELATE_BENCH=1 pnpm build` adds it to `dist/`, and Vercel preview deployments (`VERCEL_ENV=preview`) include it automatically, kept out of the service worker precache. To measure on a phone, open the preview deployment's URL followed by `/scripts/relate/bench.html` (add `?quick=1` for the short pass) in the phone's browser, wait for **Done**, then tap **Copy JSON**. Record the device, browser and engine version with any result.

## Rebuild the baked lines

Each course ships a fast, a safe and a show line in `src/assets/lines/<id>.json`, named by its permanent course `id`. [bake.mjs](../scripts/relate/bake.mjs) builds each course's lattice and course graph in Relate, finds the three cheapest paths from the centre lane at the start to the centre lane at the finish and writes them with the lattice hash. Format 3 adds `jumps`: for each jump the riders reached in the bake heats, the slow, typical and fast take-off speeds (20th, 50th and 80th percentile) and the best three trick sequences of up to three moves that fit its air at each, with their score and margin. [lines.js](../src/relate/lines.js) loads them without Relate. The game imports it only for a heat with rivals or a Time Challenge.

In a [shortcut](adr/ADR/0061.md) every line keeps to the middle, because the lattice prices the time lost by riders whose lane beside the line passes the edge.

Run `pnpm relate:bake` after any change to a course, the snow, the features, the speeds or `branch` table in [speed.js](../src/speed.js) or [lattice.js](../src/relate/lattice.js). It needs only `pnpm install`, rewrites all 14 files in about 25 minutes, nearly all of it racing heats for the par times, and is byte-stable, so a clean checkout shows no diff. `node --test tests/lines.test.js` fails with a reminder to bake when a file's `latticeHash` no longer matches the current lattice. Commit the regenerated files with the change that caused them.

## Rebuild the course packs

Each course has a read-only Relate bundle in `src/assets/packs/<id>.rl.gz`, named by its permanent course `id`, with `src/assets/packs/manifest.json` listing each pack's `id`, `run`, `format`, `latticeHash`, raw and gzipped byte counts, SHA-256 and the CLI version that built it. [packs.mjs](../scripts/relate/packs.mjs) builds the lattice, loads the course graph and the baked lines with the statements in [course.js](../src/relate/statements/course.js), and writes a JSON-checkpoint bundle with `relate clone --to-snapshot-format json`, which the browser build opens with `RelateDb.openBundle`. Each pack's `:Course` node records the course's `run`, the lattice `format` and `latticeHash` that the page checks, and the station `step` and `centreLane` that the course-lint and feature-linking statements read. The 14 packs are about 2.1 MB gzipped. The web build carries them under `assets/relate/` and [pack.js](../src/relate/pack.js) loads the current course's pack for a heat with rivals, unless the address has `?relate=0` or the browser asks to save data. The service worker saves the packs with the rest of Relate for play offline, apart from the precache ([ADR 0062](adr/ADR/0062.md)). `gameAssets` in [release.mjs](../scripts/release.mjs) leaves them out, so the offline file does not carry them.

Run `pnpm relate:packs` after `pnpm relate:bake` whenever a course, the snow, the features, the speeds in [speed.js](../src/speed.js) or [lattice.js](../src/relate/lattice.js) change. It needs the [relate CLI](https://github.com/relatedb/relate) 1.6 or later on `PATH`, checks `relate --version` first and exits with a message if it is missing. Normal builds use the tracked files and need no CLI, and `node --test tests/packs.test.js` runs on the WebAssembly engine alone. It fails with a reminder to run `pnpm relate:packs` when a pack's `latticeHash` no longer matches the current lattice. Commit the regenerated files with the change that caused them and state the CLI version in the pull request.

## Verify the course search

To reproduce the route search, run `node scripts/scan-runs.mjs` from the project root with GDAL installed. It reads the local 10 m mosaic, proposes 86,000 start and heading combinations per detailed imagery region and follows curved descents in 20 m increments. It screens elevation changes, side slopes, forest, rock, water, park endpoints and proximity to the original courses. Of 430,000 trials in the first five regions, 713 passed the initial filters. Sampling the smoothed line and checking both fork directions left 701 candidates. Iceberg Lake uses 2,000,000 further trials that finish on land 25–60 m from its north shore and walk the bends back to a start below the Ptarmigan Wall. They skip the forest screen and keep 25 m clear of every mapped lake. Of these, 11 passed the initial filters and 10 the smoothed line. The script verifies the six selected region and trial IDs against [the saved coordinates](../src/descents.js). Selection favors increasing average pitch and a mix of exposed faces, wooded descents and views across the five regions.

For new course design, open `terrain/Glacier-10m.tif` in a GIS. This Cloud Optimized GeoTIFF stores the full 10 m mosaic. It stays outside the web build and is regenerated by the terrain script above.
