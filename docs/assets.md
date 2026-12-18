# Assets and data

[Glacier Rush](../README.md) ships the processed data, images, music and cue sheets in [src/assets](../src/assets/). Building or playing a checkout requires none of the asset tools below. For distribution, keep the [credits and third-party notices](../public/credits.txt) with the game.

## Sources and data processing

* [USGS 3DEP 1/3 arc-second DEM](https://catalog.data.gov/dataset/1-3rd-arc-second-digital-elevation-models-dems-usgs-national-map-3dep-downloadable-data-co) from [n49w114](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n49w114/USGS_13_n49w114.tif) and [n49w115](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n49w115/USGS_13_n49w115.tif) in metres. [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) supply the extra landscape to the north and fill a narrow gap at the Canadian border. Canada terrain data contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).
* [ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221), Zanaga et al., [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. The game reprojects, resamples and groups land cover to shade forests, open land, rock, water and ice.
* Glacier National Park GIS from the National Park Service includes the [boundary](https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/GLAC_Boundary_2019/FeatureServer/6), [430 trail features](https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/GLAC_Trails_2019/FeatureServer/3), [185 summit points](https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/GlacierPeaks/FeatureServer/0) and [lake names](https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/GlacierLakes/FeatureServer/2). Names are placed approximately. These layers do not record current access or snow conditions.
* The National Park Service describes Glacier's [life zones](https://www.nps.gov/glac/learn/education/life_zones.htm) and [trees and shrubs](https://www.nps.gov/glac/learn/nature/treesandshrubs.htm). These informed the overlapping forest communities, western larch in winter and low whitebark pine near the tree line.
* [NPS winter wildlife](https://www.nps.gov/glac/learn/education/winter-wanderings.htm) and [Glacier mammals](https://www.nps.gov/glac/learn/nature/mammals.htm) informed the white-tailed deer, moose and bighorn sheep.
* The National Park Service describes [mountain goats on Glacier's cliffs](https://www.nps.gov/glac/learn/education/plants-and-animals.htm), [wolf packs](https://www.nps.gov/articles/life-of-a-wolf.htm) and [mountain lion anatomy and behavior](https://www.nps.gov/bica/planyourvisit/mountain-lions.htm). These references informed the model proportions and movement.
* The [NPS Canada lynx profile](https://www.nps.gov/thingstodo/canada-lynx.htm), [Alaska Department of Fish and Game wolverine profile](https://www.awc.adfg.alaska.gov/index.cfm?adfg=wolverine.printerfriendly) and [NPS elk profile](https://www.nps.gov/grsm/learn/nature/elk.htm) informed the mammal models. The game depicts a bull elk with its rack intact.
* [Glacier's bird checklist](https://www.nps.gov/glac/learn/nature/birds.htm) guided species selection. Cornell Lab identification guides for the [bald eagle](https://www.allaboutbirds.org/guide/Bald_Eagle/id) and [golden eagle](https://www.allaboutbirds.org/guide/Golden_Eagle/id) informed plumage and silhouettes.
* National Park Service references for the [white-tailed deer's winter coat and alarm signal](https://www.nps.gov/thro/learn/nature/white-tailed-deer.htm), [Logan Pass bighorn horns and habitat](https://www.nps.gov/places/sheep-and-goat-superpowers-exhibit.htm) and [moose anatomy and seasonal antlers](https://www.nps.gov/voya/learn/nature/moose.htm). The bull moose is depicted before shedding its antlers.
* [USDA NAIP 2021 aerial imagery via Montana State Library](https://gisservice.mt.gov/arcgis/rest/services/MSDI_Framework/NAIP_2021/ImageServer), reprojected and processed for local brightness and contrast.
* [Poly Haven](https://polyhaven.com/license) CC0 material scans. Rob Tuytel made [Snow 02](https://polyhaven.com/a/snow_02) and [Snow Field Aerial](https://polyhaven.com/a/snow_field_aerial). Amal Kumar made [Marble Cliff 05](https://polyhaven.com/a/marble_cliff_05) and [Dark Rock 02](https://polyhaven.com/a/dark_rock_02). The game packs normals, albedo, ambient occlusion and height into four linear WebP data textures.
* [Artwork and generation prompts](../ART.md). The skier, animals, ski course and targets are procedural Three.js geometry. The image assets supply title art, a goggle reflection and tree textures.
* [Audio sources](../scripts/audio/). The original tracks and ski effects are synthesized offline. Web Audio mixes them with live scoring cues and 46 original announcer lines rendered using [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) and the am_michael voice.
* Fonts are Anton, Barlow and Barlow Condensed from Fontsource. Icons are from Lucide.

## Rebuild the audio

The web and offline builds use the rendered files in `src/assets/audio`. To change the arrangements, effects or script, install FFmpeg with libmp3lame and run these commands in a Python environment. For the last command, put `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the [Kokoro ONNX release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) in the directory passed to the script. Only audio and cue sheets ship with the game.

```sh
python -m pip install numpy scipy kokoro-onnx==0.6.1
python scripts/audio/score.py
python scripts/audio/slope.py
python scripts/audio/booth.py /path/to/model-directory
```

## Rebuild the terrain

The packaged elevation and land-cover archive is `src/assets/geo/glacier.bin`. The map and renderer decode it locally using the browser's gzip DecompressionStream. Both the playable landscape and the 3D course preview generate their ridgelines from this archive. Geometry resolution decreases with distance.

From the project root, with Bash, GDAL 3, curl, gzip, cwebp and Node installed, run the following to repack all terrain and map data. Downloads and intermediate grids use about 1.6 GB in a temporary directory. Pass an optional directory to each script to reuse source files, for example `.cache-assets/terrain` and `.cache-assets/surfaces`. Keep those caches separate. Source services can change with time.

```sh
bash scripts/terrain.sh
node scripts/crests.mjs
node scripts/surfaces.mjs
pnpm test
pnpm build
pnpm offline
```

GDAL projects to NAD83 / UTM zone 12N (EPSG 26912), with eastings 224000–344000 and northings 5332000–5444000. Bilinear resampling and rounding to metres produce a 12000 × 11200 grid at 10 m spacing. The build rejects missing data and checks all boundary vertices against this footprint. The web archive stores five 10 m insets covering the centerlines of all 13 runs, plus an area-averaged 40 m grid everywhere. Inset edges blend over 120 m. The terrain atlas shades the DEM locally and draws 20 m contours in high-detail areas and 100 m index contours. The game uses a 2 m sampling interval along each line, a triangular smoothing window extending 40 m on either side, and separately sampled forest paths. The archive contains no live snow-depth measurements.

To rebuild the winter surfaces alone, run `node scripts/surfaces.mjs` with `terrain/Glacier-10m.tif` in place. An optional first argument sets the source cache directory. With a cache directory specified, pass `scans` or `regions` as a second argument to limit the work. Region centers and the sunlight direction are shared with the renderer in `src/surface-regions.js`. Regular web and offline builds reuse the processed files in `src/assets/surfaces`.

### Rebuild the ridge detail

Run `node scripts/crests.mjs` with GDAL 3 and Node from the repository root. The optional first argument overrides `terrain/Glacier-10m.tif`. The shipped inputs have these SHA-256 digests.

| Input | SHA-256 |
| --- | --- |
| 10 m EPSG 26912 mosaic from `scripts/terrain.sh` | `e7c4e9c3d6389ceafe24f3a5f160c18ac9b05d3bae2df886144031c3dd6bc6b6` |
| `src/assets/geo/glacier.bin` | `8982f3bcf8b724d4db2609ab1879c426fdaf69c14819d223df5b8993a71b9ac8` |

The [selector](../scripts/crests.mjs) samples the same USGS and Mapzen mosaic described above, including the Canadian margin. It looks 1–16 km in every half-degree direction from five equally spaced stations along each course, 2 m above the line. It halves cell widths along visible ridges and their immediate neighbors when the projected vertical error exceeds 2 or 5 pixels respectively. The two budgets assume a 60° vertical field of view at 1080 or 720 pixels high. They allow up to 20,000 or 12,000 extra triangles per course before edge stitching.

Each gzip file in [src/assets/geo/crests](../src/assets/geo/crests/) contains both plans for one permanent course ID. The `CRS1` header gives two little-endian 16-bit counts. Each cell uses two 16-bit coordinates in 10 m units and three bytes for the parent, full and compact steps in metres. Zero skips that cell at that detail level. Each height override uses a 32-bit lattice address (`x/10 + 16384 × z/10`) and a 16-bit elevation in quarter metres. Unchanged heights come from the original archive. The renderer selects a plan when opening the scene and keeps it through camera changes and replay seeks. These files do not affect the playable surface or the atlas.

Regenerate after changing the raster, routes or patch layout. Run `node --test tests/scenery-skyline.test.js tests/scenery-parity.test.js` to check triangle budgets, skyline error against the 10 m reference, summit projection, edge continuity and gameplay fingerprints.

## Verify the course search

To reproduce the route search, run `node scripts/scan-runs.mjs` from the project root with GDAL installed. It reads the local 10 m mosaic, proposes 86,000 start and heading combinations per detailed imagery region and follows curved descents in 20 m increments. It screens elevation changes, side slopes, forest, rock, water, park endpoints and proximity to the original courses. Of 430,000 trials, 713 passed the initial filters. Sampling the smoothed line and checking both fork directions left 701 candidates. The script verifies the six selected region and trial IDs against [the saved coordinates](../src/descents.js). Selection favors increasing average pitch and a mix of exposed faces, wooded descents and views across the five regions.

For new course design, open `terrain/Glacier-10m.tif` in a GIS. This Cloud Optimized GeoTIFF stores the full 10 m mosaic. It stays outside the web build and is regenerated by the terrain script above.
