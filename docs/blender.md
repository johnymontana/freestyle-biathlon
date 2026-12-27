# Edit game models in Blender

[Helicopter](#helicopter) · [Skier](#skier) · [Wildlife and forest](#wildlife-and-forest) · [Asset sources](assets.md)

## Helicopter

Flight uses the tracked [helicopter.glb](../src/assets/models/helicopter.glb). The [title illustrations](../ART.md#title-screen) are separate WebP files. To inspect the model, run `pnpm dev`, choose **Heli-Ski Tour → New tour** and press **C** to cycle the views. The [Blender recipe](../scripts/helicopter.py) builds the editable scene, using the geometry and material helpers from [skier.py](../scripts/skier.py).

Run from the repository root with Blender 4.5.4. **Both export paths replace the game GLB.** The first creates `.cache-assets/helicopter.blend` and stops if that scene already exists. Back up hand edits outside the cache and move the scene aside before a fresh rebuild.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/helicopter.py --
```

To keep edits, open the scene and use **Save As** to make `.cache-assets/helicopter-work.blend`. Keep the original pivots, vertex colours and unit scale. Export your copy with this command.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/helicopter.py -- --source .cache-assets/helicopter-work.blend
```

With the [optional Python environment](#optional-python-workflow), use `.cache-assets/blender/bin/python scripts/helicopter.py` to generate both files or append `--source .cache-assets/helicopter-work.blend` to export the copy. Commit the reproducible recipe and GLB together. Keep scenes and backups local.

**Check the exported coordinates.** One unit equals one metre. The origin rests between the skids on the snow. In game axes +X points right, +Y up and −Z through the windshield. Blender uses +Z up and +Y forward.

| Export                                     | Constraint                                                                                                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MainRotor` and `TailRotor`                | Keep separate pivots rotating about Y and X respectively. Match hub positions and the 5.25 m and 0.88 m radii in [airframe.js](../src/airframe.js).           |
| `Skids`                                    | Keep `SkidFrontL`, `SkidFrontR`, `SkidRearL` and `SkidRearR` at the ends of the contact lines. They span x = ±1 m at y = 0, z = −1.5 m front and +1.5 m rear. |
| `PilotSeat` and `PilotEye`                 | Keep the view from (0, 1.82, −0.62) clear of cabin geometry.                                                                                                  |
| `Cyclic`, `Collective`, `PedalL`, `PedalR` | Each turns about its own base. [flight-model.js](../src/flight-model.js) moves them with the controls.                                                        |
| `DoorL` and `DoorR`                        | The rear doors with their windows. They slide aft along +Z, a little outward first.                                                                           |
| `LandingLight` and `Strobe`                | The lens under the nose and the white lamp on the fin. Each keeps its own emissive material.                                                                  |
| `InstrumentPanel`                          | Leave room for the 1.02 × 0.36 m live display at the anchor.                                                                                                  |

Run `node --test tests/helicopter-model.test.js tests/helicopter-views.test.js tests/touchdown.test.js`. Watch the blades spin up in chase view, check the sightline and panel from the cockpit, then compare the visible skids with the footprint on the landing ring in downward view. Recheck rotor clearance and ground contact after changing the geometry. Keep the bear paws on the skids above the contact line, the model under 18,000 triangles and 650 KB, and free of textures. The mark NGR13 on the boom and the summits on the doors are strokes of flat geometry in the recipe. Keep a letter after the N: US registrations need a digit there, so the mark cannot belong to a real aircraft.

## Race venue

The start house, lane gates, range mats, target shelter, finish arch, timing board, podium, fencing, crowd cards and fork signs come from the tracked [venue.glb](../src/assets/models/venue.glb). [venue.js](../src/venue.js) places them from course data: lane gates and mats follow the heat's lanes, the shelter stretches to frame each target bank and fork signs stand 28 m before each glade. The [Blender recipe](../scripts/venue.py) builds one mesh per piece with one shared vertex-colour material and reuses the helpers from [helicopter.py](../scripts/helicopter.py) and the palette from [skier.py](../scripts/skier.py).

Run `.cache-assets/blender/bin/python scripts/venue.py` from the repository root. It creates `.cache-assets/venue.blend`, stops if that scene already exists, and replaces the game GLB. To keep edits, save a copy and export it with `--source .cache-assets/venue-work.blend`. Model each piece in metres around its placement point: x across the piste, y up and +z back up the course. Keep the piece names in `PIECES` in both files. The kit carries no lettering or sponsor marks; the game draws the FINISH banner.

Run `node --test tests/venue.test.js`, then ski Logan Pass (`?run=1&rivals=7`) and Rising Wolf (`?run=13`) through the start, both ranges and the finish.

## Skier, wildlife and forest shading

The generators bake local shading into the `Pigment` colour layer. [Contact shading](../scripts/model_export.py) uses short rays around the skier’s gear and within each animal part that moves as a unit. The forest generator estimates how much foliage shades each branch. A saved scene already contains those colours, so exporting with `--source` preserves your paint. To recalculate shading after a large change, update the generator and rebuild from the recipe.

## Export tools

To generate or re-export the skier, wildlife or forest models, use Blender 4.5.4 and the Node.js version from the [quick start](../README.md#quick-start). Install the mesh compressor once in the ignored asset cache. Make sure `node` is on Blender’s search path.

```sh
npm install --prefix .cache-assets/tools --no-audit --no-fund --ignore-scripts gltfpack@0.25.0
```

Playing, viewing and building the game use the checked-in GLBs and the decoder included with Three.js. They require no extra tools.

## Skier

The skier, clothing, pack, rifle, poles, boots, bindings and skis share one Blender scene. The game reads [skier.glb](../src/assets/models/skier.glb) through Three.js. To see it without Blender, follow the [quick start](../README.md#quick-start) and open `/scripts/skier.html` on the Vite dev server.

![Two skiers in the same turn. The new skier on the right has a closer-fitting helmet, more defined shoulders, folds at the elbows and shaped boot cuffs.](images/skier-comparison.jpg)

_Same carve inputs and studio lighting in Blender. The previous procedural skier is on the left and the first Blender rig is on the right. Use the [viewer](../scripts/skier.html) to judge the current in-game fabric and reflections._

## Create a working copy

Run these commands from the repository root. The [generator](../scripts/skier.py) is the editable source in Git. It creates a local Blender scene with the original rig, material nodes and shape keys, plus the game export.

**Back up your edits first.** Running the generator without `--source` replaces both `.cache-assets/skier.blend` and `src/assets/models/skier.glb`. If you already have an edited scene, skip to [export a saved scene](#export-a-saved-scene).

Set up the [export tools](#export-tools) first. On macOS, you can replace `blender` with `/Applications/Blender.app/Contents/MacOS/Blender` if it’s outside your shell’s search path.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/skier.py --
```

1. In Blender, open `.cache-assets/skier.blend`. The folder is hidden by default. You can paste its full path into the file browser.
2. Use **File → Save As** and save a copy named `.cache-assets/skier-work.blend`. Keep a backup of any hand edits outside this cache. Git ignores Blender scenes and their numbered backups.
3. Expand **Skier** in the Outliner to select individual meshes. The scene opens with viewport overlays off. Turn on **Show Overlays** and use **In Front** in the armature’s viewport display settings to see bones through clothing.

## Make a first edit

### Change the jacket colour or finish

1. Select `Anorak`. In **Object Data Properties → Color Attributes**, select `Pigment`. This face-corner attribute holds the panel colours, stripes and seams.
2. Switch to **Vertex Paint**. Use face selection masking to isolate a panel, then paint a small patch. Switch to **Material Preview** and check the boundary at a seam. Repeat on `SleeveL` and `SleeveR` if the new colour should extend to the arms.
3. To change the finish, adjust **Roughness** on the `Shell` material’s Principled BSDF. This affects all pieces sharing the material. Keep `Pigment` connected to Base Color and preserve the `Weave` UV map.

| Material   | Where it appears                  | What to check in Three.js                 |
| ---------- | --------------------------------- | ----------------------------------------- |
| `Shell`    | Anorak and sleeves                | Fine ripstop squares and a soft highlight |
| `Canvas`   | Bib, trousers, pack and straps    | Rougher diagonal twill                    |
| `Trim`     | Webbing, gloves and face covering | Matte edges against the shell             |
| `Hardware` | Helmet, equipment and skis        | Reflections on rigid surfaces             |
| `Visor`    | Goggles                           | Curved mountain reflection                |

Blender uses procedural bump nodes for previews. The game builds filtered textile maps and reflections in [tailoring.js](../src/tailoring.js). Edit that file to change the in-game weave. A change to a Blender noise node alone won’t travel through glTF.

### Shape a sleeve or adjust a fold

Select `SleeveL` and open **Object Data Properties → Shape Keys**. Move `Compress` from 0 to 1 to see the inside elbow gather. To refine the fold, select `Compress`, set its value to 1, enter **Edit Mode** and move a few vertices near the crease. Return to **Object Mode** and scrub the value again. The sleeve should still look smooth at 0.

For a change to the underlying cut, edit `Basis` and check the result against each key. Keep the same vertex count and order across shapes. Use **Weight Paint** to correct which bones move the cloth, normalise the weights, and test the joint bent and straight. Keep the armature modifier live.

Move the raised piping along with the cloth when editing a pocket or zipper. In the generator, `Panel.piping()` takes an ordered path of garment vertices and copies their weights and shape key offsets to the trim.

| Mesh                                         | Shape keys       | What drives them                                                                 |
| -------------------------------------------- | ---------------- | -------------------------------------------------------------------------------- |
| `Anorak`                                     | `Crouch`, `Turn` | Torso bend lifts the hem. Try both −1 and +1 on `Turn` to check the waist folds. |
| `SleeveL`, `SleeveR`, `TrouserL`, `TrouserR` | `Compress`       | Each elbow or knee bends independently.                                          |
| `SkiL`, `SkiR`                               | `Edge`, `Flex`   | Turn, pressure and flight bend the tips and tails around the binding.            |

### Change proportions or equipment

For a closer helmet fit or a wider boot, adjust the mesh around the existing attachment point. For a longer limb, change both [the skeleton](../scripts/skier.py) and [the pose solver](../src/motion.js). The current thigh, shin, upper arm and elbow-to-grip distances are 0.456, 0.433, 0.332 and 0.336 metres. Check the shoulder and ankle offsets too.

- Keep the `Skier` armature at the origin with unit scale. Blender uses +Z up and +Y forward. The generator describes points relative to the pelvis in game axes, +Y up and −Z forward. Its `xyz()` function handles the conversion and standing height.
- Preserve `Pelvis → Torso → Head`. Each side uses an `L` or `R` suffix. The arm runs from `Torso` through `Arm → Forearm → Grip`. The leg runs from `Pelvis` through `Thigh → Shin → Boot → Cuff`.
- The `Elbow` and `Knee` helpers are children of `Arm` and `Thigh`. They rotate halfway through each bend to hold the fabric volume. Weight the trouser hem to the cuff so it follows the shin while the boot stays on the ski. The local Y axis of each grip points down the pole toward its basket.
- Keep the mesh names and one material per mesh. Splitting a mesh across materials can change where Three.js finds its shape keys. [rider.js](../src/rider.js) looks them up by name and poses the rig from the current frame, including after a replay seek. See [ADR 0020](adr/ADR/0020.md).

## Export a saved scene

Clear any test poses, set shape key values back to zero and return to **Object Mode**. Remove any extra studio or reference objects. Save the working copy. This command opens that file and replaces only the game GLB. Keep the standalone `--` before `--source` so Blender passes the path to the script.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/skier.py -- --source .cache-assets/skier-work.blend
```

The script writes the rest armature, skin weights, active colour attribute, shape keys and their normals to `.cache-assets/skier-export.glb`. It leaves out animation clips. The [shared compressor](../scripts/model_export.py) packs this intermediate file into the game GLB. Reload the viewer after exporting.

### Livery slots

Twelve riders wear liveries from this one model ([#164](https://github.com/johnymontana/freestyle-biathlon/issues/164)). The alpha of `Pigment` names each face's livery slot: jacket, trousers, trim, headwear or skis, as slot ÷ 8, or 1 for a face no livery paints. The generator sets it from each panel's pigments in `scripts/skier.py`. [tailoring.js](../src/tailoring.js) repaints a slotted face in the rider's colour at the face's brightness relative to the slot's first pigment, so the two-tone panels, contact shading and weave carry over. Vertex Paint leaves the alpha alone unless you paint alpha. Paint new panels in the slot's existing pigments, or add the pigment to the slot maps in the generator. The export unlinks `Pigment` from Base Color so the glTF keeps its alpha; the saved scene keeps the link. Pick a rider under **Livery** in the [viewer](../scripts/skier.html), or tick **Cast of twelve** to see them all.

### Rider outlines

Each rider also has an outline: a build, headwear and a pack ([#165](https://github.com/johnymontana/freestyle-biathlon/issues/165)), chosen in the rider's note in [`docs/cast/`](cast/README.md). The generator builds every piece of headwear (`helmet`, `beanie`, `bobble`, `cap`, `headband`) and every pack (`vest`, `daypack`, `hip`) as a part: a mesh named `Base-part`, such as `Bib-beanie`, that shares its base mesh's material and skin. [outfit.js](../src/outfit.js) folds the parts into their base meshes once and gives each rider only the parts it wears, so a rider draws as many calls as before and no more than the default helmet and vest's 74,862 triangles up close. Name a new part after its base mesh and add it to `STYLES` in `outfit.js`. The build has no shape keys: the shader swells the body about its bones by the gains in `outfit.js`. The rifle is skinned to its own `Rifle` bone on the torso, which the rider's build and pack move as one piece. Each lower level carries its own copy of every part, such as `Level1-beanie`.

### Lower levels of detail

Both export paths also build `Level1` and `Level2`, the skier at about 18,000 and 4,000 triangles, for distant riders and for the rivals past a graphics profile's limit of full skiers. Each joins every mesh into one skinned mesh with a single `Rider` material, so such a rider is one draw call. The levels keep the skeleton, skin weights and `Pigment` colours. Each reduced face takes the livery slot of the original face beneath it closest to it in colour. They leave out the cloth shape keys and the `Weave` UVs, which do not read at that distance. The pole shafts, baskets and skis decimate more slowly than the rest, so poles stay whole and ski tips keep their length.

The levels are rebuilt from the full meshes on every export and are not saved in the `.blend`, so edit only the full skier. Tick **Levels side by side** in the [viewer](../scripts/skier.html) to compare them in any pose. [rider.js](../src/rider.js) builds a skier at one level and drops the meshes of the others, or holds several on one skeleton and shows one. Rivals hold all three ([view.js](../src/rivals/view.js)), so one that changes level keeps its place and pose.

Beyond the levels, [impostor.js](../src/impostor.js) draws a rider on the ground as one camera-facing card. At load it renders an atlas from the full skier in 32 headings, five turns upright and tucked, plus a mask of the jacket, trousers, headwear and ski slots that repaints each card in its rider's palette. A rider in the air stays on `Level2`. The viewer shows the card after the levels.

`switchDistances` in [rider.js](../src/rider.js) gives the distance at which each step takes over, and `detailAt` scales it for the camera's view and the drawing buffer's height. At the switches to levels 1 and 2, 99% of the outline stays within 2 px of the full skier's at 1080p, measured 4× supersampled. The card is measured at 1× against the full skier at 1×, as the game draws both. Its 160 m is provisional: 95% of the outline is within 2.25 px, but the 99th percentile is 3–4 px on a rider 8–12 px tall. After changing the skier or the levels, run `node scripts/skier-outline.mjs --check` and move a level distance that fails. The check needs Playwright's Chromium, as the end-to-end tests do. Features under 1 px wide and islands under 2 px², such as sub-pixel pole tips that flicker at every level, are left out of the measure.

### Optional Python workflow

For headless builds, the same script runs with Blender’s Python module. With `uv`, create an isolated Python 3.11 environment once.

```sh
uv venv --python 3.11 .cache-assets/blender
uv pip install --python .cache-assets/blender/bin/python 'bpy==4.5.4' 'numpy<2'
```

Use **one** of these commands according to the source you want.

```sh
# Rebuild both files from the generator
.cache-assets/blender/bin/python scripts/skier.py

# Or export your saved working copy
.cache-assets/blender/bin/python scripts/skier.py --source .cache-assets/skier-work.blend
```

## Check and share the result

```sh
node --test tests/poses.test.js tests/motion.test.js tests/replay.test.js
pnpm dev
```

1. Open `/scripts/skier.html` on Vite’s port. Drag to orbit, scroll or pinch to zoom, and use **Opposite side** to see the back. Scrub **Carve** through both extremes, **Tuck** to full compression, **Tail grab** through the reach and **Landing** through recovery. For the rifle, scrub the graded range's **Prone** and **Standing** poses from getting into position through the bolt, a spare and getting up; they are procedural in [motion.js](../src/motion.js) and must keep both palms on the rifle, apart from the bolt hand while it cycles the bolt or loads a spare. Look for gaps at the cuffs, poles crossing the jacket and bindings sliding on the skis.
2. Try Logan Pass (`/?run=1`) and Rising Wolf (`/?run=13`). Carve, jump, land and reach a range. Rewind a landing in replay. The same instant should show the same ski bend and folds in either direction.
3. For a repeatable change, transfer the final edits to [skier.py](../scripts/skier.py). Start with the colour constants and `construct()` for finishes, `jacket()` and `limb()` for tailoring, or `helmet()`, `pack()`, `hands()`, `boots()` and `blade()` for equipment. Regenerate without `--source` and compare the same pose. A hand-edited export alone cannot restore your changes on the next rebuild.
4. Run the [full checks](../CONTRIBUTING.md#develop-locally). The web build checks the hashed GLB against the source file. The standalone build checks the embedded bytes. Include the generator, regenerated GLB and any matching runtime or test changes in the PR.

## Wildlife and forest

| Previous Three.js geometry                                           | Blender models                                                                                  |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| ![Original gray wolves and winter trees](images/wildlife-before.jpg) | ![Gray wolves and winter trees after Blender sculpting and painting](images/wildlife-after.jpg) |

_Both Blender renders use the same poses, camera and lighting. Compare the front wolf’s shoulders, back and coat. Use the Three.js viewer to check motion and in-game shading._

Open `/scripts/nature.html` on the `pnpm dev` server to inspect the game assets. Select a species, drag to orbit, scroll to zoom and press **Play**. Try the four wolf coats, the eagle wingbeat and the two detail levels of a tree. The [viewer](../scripts/nature.html) uses the game’s pose code, fur, needle textures and wind.

### Generate the editable libraries

Set up the [export tools](#export-tools) first.

**Back up any working scenes and exports before regenerating.** This command replaces both rows in the table below. Use [the saved scene workflow](#export-one-library) when you already have an edited copy.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/nature.py --
```

If you installed [Blender’s Python module](#optional-python-workflow), the equivalent is `.cache-assets/blender/bin/python scripts/nature.py`. Both commands invoke Node. Make sure `node` is on your shell’s search path.

| Open in Blender                | Contents                                                                                     | Used by the game                                  |
| ------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `.cache-assets/wildlife.blend` | Eleven species, including both eagles and four individual gray wolves                        | [wildlife.glb](../src/assets/models/wildlife.glb) |
| `.cache-assets/forest.blend`   | Seven tree forms and three ground-cover plants, each with two variants and two detail levels | [forest.glb](../src/assets/models/forest.glb)     |

Open a scene and use **File → Save As** to create `.cache-assets/wildlife-work.blend` or `.cache-assets/forest-work.blend`. Keep a backup outside the cache. The Outliner groups the specimens into collections. Select a mesh and use **View → Frame Selected** to inspect it. Enable **Show Overlays** for editing. The specimens are laid out side by side for convenience. The exporter centres their roots for the game.

### Edit an animal

1. Expand `Graywolf` and select `Graywolf_flank`. In **Object Data Properties → Color Attributes**, select `Pigment` and use **Vertex Paint** to lighten the shoulder. The surface colour also feeds the guard hairs generated in Three.js. A custom `groom` property stores the growth direction, density, length and roughness. The full coat appears in the game viewer.
2. To change the shape of a leg, select `Graywolf_legFrontL`. In **Edit Mode**, use proportional editing to move the existing vertices. Keep the last ring aligned with the paw. Check both **Rest** and **Walk** after exporting.
3. Keep the named pivots and their parenting. The body, neck, ears, jaws, feet and wings use object transforms. The leg and long tail meshes bend along the game’s joint paths. Preserve `part`, `species`, `variant`, `bind` and `segments` custom properties where present. The `Rings` UV layer identifies each column and row after compression. On meshes with this layer, keep topology, UVs and smooth shading intact. Remeshing, splitting vertices or unwrapping the grid breaks the gait.
4. For rigid details such as antlers, edit the mesh in the appropriate head hierarchy. Use a `Pelt` material for surfaces that receive coat shading. Check eyes and hooves under both direct light and shadow.

### Edit a tree

1. Select `fir_0_near` under `fir` and switch to **Material Preview** for the packed needle sheet. Use the **Wood**, **Snow** and **Sprays** vertex groups to select surfaces where present. Move a branch together with its needles and snow in **Edit Mode**. Keep the trunk base at the origin and the model at its original scale. Height and width come from the habitat system.
2. Paint `Pigment` for local colour. Keep the `Surface` UVs intact. They distinguish solid bark and snow from textured sprays. The second UV layer, `Wind`, encodes bend and flutter. In the exported file both components are zero at the roots. Blender displays the second component as one minus the exported value.
3. Make corresponding silhouette changes on `fir_0_middle`. Repeat on variant `1` if appropriate. Keep each form a single mesh with the `Winter` material so nearby trees share one instanced draw per form and detail level. If the outline changes, [rebuild the distant atlas](../ART.md#winter-vegetation) after export.

### Export one library

Save the working scene in **Object Mode**. Keep its scene-level `library` property and remove extra reference meshes. Run the command matching the file you edited. The script reads the saved scene and replaces only the corresponding compressed GLB.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/nature.py -- --source .cache-assets/wildlife-work.blend
blender --background --factory-startup --python-exit-code 1 --python scripts/nature.py -- --source .cache-assets/forest-work.blend
```

With the Python module, use `.cache-assets/blender/bin/python scripts/nature.py --source .cache-assets/wildlife-work.blend` or substitute the forest path. Reload the viewer. Check paws against the ground, both wings, and stationary tree roots when the crown moves. Then check **Pause → Wildlife guide** and **Pause → Forest guide** in a run.

```sh
node --test tests/forest.test.js tests/wildlife.test.js tests/poses.test.js tests/replay.test.js
```

For a reproducible change, update the [original profiles](../scripts/nature/), [Blender sculpt and export steps](../scripts/nature.py) or both. The generator uses the game’s stance to prepare the initial meshes, then Blender shapes and paints them. The raw intermediate GLBs in `.cache-assets/nature/` are temporary. Regenerate, compare against the hand edit and include the recipes and compressed files in the PR. See [ADR 0021](adr/ADR/0021.md) for the runtime design.
