# Edit the skier in Blender

The skier, clothing, pack, rifle, poles, boots, bindings and skis share one Blender scene. The game reads [skier.glb](../src/assets/models/skier.glb) through Three.js. To see it without Blender, follow the [quick start](../README.md#quick-start) and open `/scripts/skier.html` on the Vite dev server.

![Two skiers in the same turn. The new skier on the right has a closer-fitting helmet, more defined shoulders, folds at the elbows and shaped boot cuffs.](images/skier-comparison.jpg)

*Same carve inputs and studio lighting in Blender. The previous procedural skier is on the left and the current rig is on the right. Use the [viewer](../scripts/skier.html) to judge the in-game fabric and reflections.*

## Create a working copy

Run these commands from the repository root. The [generator](../scripts/skier.py) is the editable source in Git. It creates a local Blender scene with the original rig, material nodes and shape keys, plus the game export.

**Back up your edits first.** Running the generator without `--source` replaces both `.cache-assets/skier.blend` and `src/assets/models/skier.glb`. If you already have an edited scene, skip to [export a saved scene](#export-a-saved-scene).

Use Blender 4.5 (tested with 4.5.4). On macOS, you can replace `blender` with `/Applications/Blender.app/Contents/MacOS/Blender` if it’s outside your shell’s search path.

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

| Material | Where it appears | What to check in Three.js |
| --- | --- | --- |
| `Shell` | Anorak and sleeves | Fine ripstop squares and a soft highlight |
| `Canvas` | Bib, trousers, pack and straps | Rougher diagonal twill |
| `Trim` | Webbing, gloves and face covering | Matte edges against the shell |
| `Hardware` | Helmet, equipment and skis | Reflections on rigid surfaces |
| `Visor` | Goggles | Curved mountain reflection |

Blender uses procedural bump nodes for previews. The game builds filtered textile maps and reflections in [tailoring.js](../src/tailoring.js). Edit that file to change the in-game weave. A change to a Blender noise node alone won’t travel through glTF.

### Shape a sleeve or adjust a fold

Select `SleeveL` and open **Object Data Properties → Shape Keys**. Move `Compress` from 0 to 1 to see the inside elbow gather. To refine the fold, select `Compress`, set its value to 1, enter **Edit Mode** and move a few vertices near the crease. Return to **Object Mode** and scrub the value again. The sleeve should still look smooth at 0.

For a change to the underlying cut, edit `Basis` and check the result against each key. Keep the same vertex count and order across shapes. Use **Weight Paint** to correct which bones move the cloth, normalise the weights, and test the joint bent and straight. Keep the armature modifier live.

| Mesh | Shape keys | What drives them |
| --- | --- | --- |
| `Anorak` | `Crouch`, `Turn` | Torso bend lifts the hem. Try both −1 and +1 on `Turn` to check the waist folds. |
| `SleeveL`, `SleeveR`, `TrouserL`, `TrouserR` | `Compress` | Each elbow or knee bends independently. |
| `SkiL`, `SkiR` | `Edge`, `Flex` | Turn, pressure and flight bend the tips and tails around the binding. |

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

The script exports the rest armature, skin weights, active colour attribute, shape keys and their normals in one binary glTF file. It leaves out animation clips. Reload the viewer after exporting.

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

1. Open `/scripts/skier.html` on Vite’s port. Drag to orbit, scroll or pinch to zoom, and use **Opposite side** to see the back. Scrub **Carve** through both extremes, **Tuck** to full compression, **Tail grab** through the reach and **Landing** through recovery. Look for gaps at the cuffs, poles crossing the jacket and bindings sliding on the skis.
2. Try Logan Pass (`/?run=1`) and Rising Wolf (`/?run=13`). Carve, jump, land and reach a range. Rewind a landing in replay. The same instant should show the same ski bend and folds in either direction.
3. For a repeatable change, transfer the final edits to [skier.py](../scripts/skier.py). Start with the colour constants and `construct()` for finishes, `jacket()` and `limb()` for tailoring, or `helmet()`, `pack()`, `hands()`, `boots()` and `blade()` for equipment. Regenerate without `--source` and compare the same pose. A hand-edited export alone cannot restore your changes on the next rebuild.
4. Run the [full checks](../CONTRIBUTING.md#develop-locally). The web build checks the hashed GLB against the source file. The standalone build checks the embedded bytes. Include the generator, regenerated GLB and any matching runtime or test changes in the PR.

## Other models

Trees and animals are still procedural. Edit tree geometry in [flora.js](../src/flora.js) and see [winter vegetation](../ART.md#winter-vegetation) for the distant tree atlas. Start with [models.js](../src/models.js) and [winter wildlife](../ART.md#winter-wildlife) for animals. A future Blender asset needs its own export and tests for its existing behaviour, such as planted paws or wind moving the tips of branches.
