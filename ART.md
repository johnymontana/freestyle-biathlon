# Game art

The illustrations and needle textures were made with the built-in ImageGen tool and encoded as WebP. The distant tree atlas was rendered in Three.js. In gameplay and the course preview, 3D terrain and mountain silhouettes come from the elevation mosaic. The old panorama supplies the goggle reflection only.

## Title screen

Three ImageGen illustrations carry the skier’s vermilion jacket, mirrored goggles and lime ski tips across different parts of Glacier National Park. The skier carves on two parallel skis with a slight rise at the tips. An orange and ivory helicopter flies between the skier and the landmark. The game draws the lettering and controls separately over the darker left side.

| Artwork | Landscape reference |
| --- | --- |
| [Bearhat Mountain](src/assets/art/bearhat.webp) above Hidden Lake on a clear day | [US EPA, Region 8](https://www.epa.gov/aboutepa/epa-region-8-mountains-and-plains) |
| [Grinnell Point](src/assets/art/grinnell.webp) at sunrise over Swiftcurrent Lake | [National Park Service / Frank](https://www.nps.gov/places/swiftcurrent-lake-trail.htm) |
| [Wild Goose Island](src/assets/art/wild-goose.webp) on St. Mary Lake as a storm clears | [National Park Service](https://www.nps.gov/places/wild-goose-island-overlook.htm) |

The photographs guided the landmark shapes. The winter light, snow, aircraft and skier are illustrative. For the WebP settings, responsive framing and release checks, see [Title artwork](docs/assets.md#title-artwork).

## src/assets/art/divide.webp

Use case: photorealistic-natural. Photoreal panoramic landscape background plate for a 3D ski video game. Widescreen extra-wide landscape (2.5:1). A crystal clear sunlit deep winter morning at Logan Pass in Glacier National Park Montana looking into a broad, deep sweeping valley, jagged dramatic massive snow-covered craggy rocky mountain peaks filling the distance like Mount Reynolds and the Garden Wall. Naturalistic snow-scoured rock strata, couloirs. Dark forested steep slopes with frosted evergreens on the flanks far below. Majestic vista. Horizontal camera from high up a ski slope looking out into the distance. Clear open cobalt blue sky fading to pale blue near the horizon with a few high cirrus wisps in the top 30 percent. One big distinctive peak slightly right of center at 22 percent height. Deep layers of alpine peaks, deep blue hazy valley receding near the center, bottom third descending into a forested snowy valley bathed in atmospheric perspective. Landscape all distant, NO FOREGROUND, no nearby snow, no closeup trees. Directional late morning sunlight from upper right, bright clean white sunlit snow and rich blue shadows, high contrast, stunning clarity and detail, ultra realistic ski photography. No humans, no text, no trails, no buildings or signs.

## src/assets/art/firs.webp (retired)

Use case: photorealistic-natural. Photoreal game asset texture atlas of THREE individual snow laden tall narrow evergreen trees, standing upright in a row side by side, clearly separated by wide gaps, each tree same tall height filling 90% of the canvas height and centered exactly in its own third of the canvas. Landscape 3:2. Transparent alpha background. Full entire trees including pointed treetops and base of trunk, no ground, no shadow or scenery. Mature alpine firs in Montana heavily frosted with snow, naturally varied silhouettes. One airy green spruce with irregular layers of dark alpine green branches dusted in snow, one dense subalpine fir heavily laden with pristine white snow, one tall and elegant natural slightly scraggly pine with clumps of white snow on green-black needles. Strong direct winter morning sunlight from upper right with rich blue shadows within the foliage, realistic, crisp high contrast, great detail. Each tree is completely isolated, no overlapping branches, nothing cut off, no text.

## Mountain helicopter

The orange and ivory [helicopter](src/assets/models/helicopter.glb) is original game art. The [Blender recipe](scripts/helicopter.py) shapes the glazed cabin, seat and controls, anti-glare nose, striped tail, skid gear with bear paws and ski basket. A pitot tube, wire cutters, a landing light, the mark NGR13 on the boom and a three-summit mark on the doors finish it for the mountains. NGR13 cannot be a real registration, because a US mark needs a digit right after its N. It uses vertex colours and exports the rotors, rear doors, pilot’s controls and lights as separate parts. Follow the [editing guide](docs/blender.md#helicopter) to reproduce the scene and export.

[Three.js](src/helicopter-views.js) turns the blades around the exported pivots and fades them into translucent discs at speed. It draws the moving instruments on a canvas at the panel anchor and places the cockpit camera at the pilot’s eye. Looking down hides the cabin to reveal the actual skid runners. A contact shadow follows the local ground and rotor wash scatters snow near the surface. Under flight rules 2, [flight-model.js](src/flight-model.js) leans and cones the disc, moves the controls and the door, lights the snow below 60 m and throws the shadows along the sun. The [rotor and turbine loops](docs/assets.md#rebuild-the-audio) and every other flight sound are original synthesis.

Under the same rules, [flight-markers.js](src/flight-markers.js) draws the windsocks, flagged wands, painted run numbers, base hut and fuel drums as original geometry in code. The parked helicopter at the base is the flying model with its rotors stopped. [flight-mountain.js](src/flight-mountain.js) shades the snow, forest floor and lakes for the view from the air and mixes the pine and spruce of the shared forest library, with no new texture or model.

[Flight scenery](src/flight-landscape.js) uses the park elevation grid, winter imagery, lodgepole mesh and tree atlas. The landing shelves, rings and approach guidance are fictional.

## Race venue

The [venue kit](src/assets/models/venue.glb) is original game art built by the [Blender recipe](scripts/venue.py): a timber start house, lane start gates, rubber range mats, a navy target shelter, the lime and navy finish arch, a timing board, a three-step podium, lime-capped fencing, crowd cards and fork signs with shortcut, air and safe pictograms. It uses the course's navy, lime and cyan palette and carries no lettering, sponsor marks or park insignia. See the [editing guide](docs/blender.md#race-venue).

## Skier model and animation

The skier and equipment are original Blender geometry built with [scripts/skier.py](scripts/skier.py). The vermilion shell, dark bibs, mirrored goggles and lime ski tips follow the title artwork. The [exported GLB](src/assets/models/skier.glb) carries the painted panels, seams, folds, helmet, carrier, poles, boots, bindings and twin-tip skis on one armature. The lens and hardware use the mountain reflection above. See [editing and export](docs/blender.md).

The [comparison illustration](docs/images/skier-comparison.jpg) is a Blender Cycles render. The previous Three.js skier (revision `6103ffe`, left) and the Blender skier (right) use the same turn input, camera and studio lights. Both lenses use `divide.webp`. The in-game lighting and fabric shaders run in Three.js.

The shell has a fine ripstop grid. The bib trousers, pack and straps use a rougher diagonal twill. Each fabric has a local texture carrying height, roughness and colour variation. The weave fades with distance as the texture is filtered.

Raised pocket welts and zipper tapes inherit the skin weights and shape keys of the fabric underneath. The boot hinges, toe wings and heel levers follow the binding. The goggle shader reflects the mountains in world space so the horizon stays level through a turn.

The animation in `src/motion.js` uses the race state, terrain and elapsed simulation time. Edge pressure, takeoff extension, trick trajectories, grip points and impact recovery are authored mathematically. `src/rider.js` uses the bend between the pelvis and torso to raise the front hem, shifts the folds across the waist in a turn, gathers cloth inside bent knees and elbows, and bends the skis with Blender shape keys. `src/world.js` places the contact shadows and snow spray on the course.

## Winter wildlife

The [wildlife library](src/assets/models/wildlife.glb) is original game art. The [Blender workflow](docs/blender.md#wildlife-and-forest) starts from the project’s existing cross sections and joint pivots. [Blender](scripts/nature.py) shapes the shoulders, backs and haunches on the flank meshes and varies the coat colours. The runtime places fine hairs on the exported surfaces and bends the painted leg and tail meshes.

The [before](docs/images/wildlife-before.jpg) and [after](docs/images/wildlife-after.jpg) illustrations are Blender Cycles renders for the documentation. The first uses the Three.js wolves and vegetation from revision `8d60c14`. The second uses the exported wildlife and editable forest scene. Both use the same pose inputs, tree placement, `boughs.webp` needle sheet, camera and studio lights.

The white-tailed doe, bighorn ram, bull elk and antlered bull moose are original 3D models built from shaped cross sections in `scripts/nature/models.js`. Each species has its own proportions and coat markings. `src/pelt.js` generates the directional fibre texture and samples the painted colour at each guard hair’s root. `scripts/nature/antlers.js` sweeps ridged horns along curved paths and grows individual curved tines from the scalloped edge of each moose palm.

The elk has a neck mane, a contrasting rump patch and tapered beams with individual tines. The Canada lynx and wolverine in `scripts/nature/predators.js` have separate head, body, ear and paw profiles. Guard hairs follow the deforming skin on their legs at close range. The coat materials share a procedural fibre texture.

The bald and golden eagles in `scripts/nature/eagles.js` have overlapping flight feathers and coverts, flexing wrists, two tail fans, a hooked bill and tucked feet. The head counter-rotates as the bird banks. The ski simulation moves each bird along the course independently of the ground crossings. A fast approach triggers a climb.

`src/wildlife.js` controls attention, gaze and acceleration using the skier's approach and predicted line. `src/gait.js` translates distance travelled into footfalls, locking each loaded hoof or paw and solving the joints above it. The game samples the slope under the animal and uses its local tangent plane for foot placement. `src/tracks.js` places cloven hoofprints, four-toed lynx prints, five-toed wolverine prints, powder and breath particles in the fixed frame of the crossing.

The mountain goat, gray wolf and mountain lion in `scripts/nature/alpine-fauna.js` have individual torso and head profiles, eyelids, ears, whiskers or beard, shaped pads or split hooves and deforming tails. The wolf pack uses different winter pelts, independent strides and staggered responses to the skier. At race distances the textured undercoat remains visible while the renderer skips fine fur.

`src/outcrops.js` ranks locations along each run by elevation, slope, exposed rock and tree cover. The rock ledges themselves are generated in the game. The goat transfers weight between footholds on the rendered triangles, lifting its hooves over each rise. `src/wildlife-view.js` plays these movements on separate animals so the wildlife guide preserves a paused encounter.

## Winter vegetation

`src/botany.js` uses seeded habitat sampling across each course and its surrounding slopes. `scripts/nature/flora.js` builds tapered trunks, forked branches, needle sprays, lobes of intercepted snow and winter ground cover. Blender shapes the snow caps, varies bark and needle colour, and exports [forest.glb](src/assets/models/forest.glb). `src/flora.js` supplies one shared geometry per variant and detail level. The wind shader in `src/woodland-material.js` uses a shared phase in park coordinates. Root vertices stay fixed as the stems flex, with additional motion at the tips. The shadow pass uses the same deformation and cutouts.

Snow load bends each bough and leaves smaller drifts on lateral forks. During generation, Blender estimates the area of needle sprays above each vertex in layers down the crown. This darkens sheltered branches while the outer tips stay bright. Both detail levels carry the shading in their vertex colours.

`src/assets/art/stands.webp` contains distant views of the tree models. `scripts/tree-atlas.js` renders the seven silhouettes in the order defined by `forestTypes`. To regenerate it, run `pnpm dev` and evaluate the following in the local page's developer console. Save the PNG as `stands.png` and run `cwebp -q 91 -alpha_q 95 -m 6 stands.png -o src/assets/art/stands.webp` from the project root.

```js
const link = document.createElement('a')
link.download = 'stands.png'
link.href = await (await import('/scripts/tree-atlas.js')).bakeTrees()
link.click()
```

### src/assets/art/boughs.webp

Use case: photorealistic-natural. Production foliage texture sheet for a 3D winter ski game. A wide landscape ratio 3:2, transparent cutout PNG atlas, exactly FOUR isolated horizontal evergreen BOUGHS in a perfectly aligned 2 by 2 grid of equal rectangular cells. True transparent empty space between the needles. For each bough the cut woody stem starts on the LEFT centered vertically, natural branching grows horizontally toward the RIGHT, delicate green tips on the right. Whole branch framed individually, each fills its quadrant with a thin safe margin, nothing touching between cells, no frames, no text. Each bough is a meter or two long, dozens of wispy twig fans and many fine, sharply resolved needles, asymmetric natural shapes. Top left a lush full blue-green Engelmann spruce branch seen from slightly above with some irregular clumps of thick fresh white powder snow resting on its sprays. Top right a dark emerald subalpine fir bough with comb-like sprays, more heavily laden with cottony pillows of glistening snow, seen from a low side angle. Bottom left an airy lodgepole pine bough with distinct clusters of longer olive green needles, mahogany twigs and a few patches of snow. Bottom right elegant drooping fan-like sprays of western redcedar with a light dusting of snow. Photographic realism, fine textural detail, cool soft overcast daylight from above, blue-gray ambient occlusion, avoid harsh glare, no ground or whole trees, no backdrop, no ornaments or pine cones, no labels.

## Mountain surfaces

The [regional source inventory](scripts/scenery-sources.json) and [preparation guide](docs/assets.md#regional-scenery) describe the measurements behind the terrain. The [ridge selector](scripts/crests.mjs) refines visible parts of the original elevation mosaic. [Course geometry](src/scenery-geometry.js) samples finer relief outside the prepared snow and adds short, modeled rock undercuts and curled cornices at steep, convex breaks. Mapped shores define the edge of each lake. A simulated snow rim and view-dependent ice reflection soften the transition.

[Winter shading](src/winter-shader.js) projects Poly Haven cliff and slate scans onto steep surfaces. Broad rock groups from the NPS geology map suggest muted red, green, pale carbonate or dark rock. One illustrative bedding direction per region continues across cliffs and boulders. The scans supply the fine grain. Two aerial surveys supply local contrast and vegetation cues without summer color. Slope, wind shelter and observed spring snow persistence influence where powder gathers. Historical glacier margins and two August classifications guide an independent ice tint.

[Canopy masks](src/botany.js) thin decorative stands and adjust crown height and species. Historical communities influence compatible tree forms. The trees themselves retain the generated geometry, wind response and distant atlas described above. Collision trees and the skier's snow surface retain their original placement.

## Atmosphere and snow

`src/weather.js` generates a repeating two-channel weather map in the same metre grid as the terrain. `src/sky.js` samples a layer of three-dimensional cloud density along the viewing ray. It estimates the light reaching the cloud from the sun, combines scattered light with the transmitted sky and moves higher streaks of ice cloud at a different speed.

`src/atmosphere.js` supplies the terrain, ski surface and trees with a shared projection of cloud cover and height-dependent haze. Valley fog depends on the length of the view through a low layer of mist. Distant slopes fade toward the sky color, with warmer haze toward the sun. The directional light on the skier samples the same cloud map. The sun direction follows the lighting baked into the terrain. `src/spindrift.js` renders airborne snow with streaks from the relative velocity of snow and skier, plus short-lived wisps lifting off the course mesh.

## Instant replay

`src/replay.js` records the current run in memory from the start signal to the finish. It samples the simulation near 60 Hz, with extra samples for transitions such as takeoff, trick changes, target hits and landing. Playback interpolates the skier, suspension and active wildlife between samples. Forks and shooting stops use discrete transitions to keep local coordinates consistent. Replay time includes the short range clearances that do not count against the race clock.

The cameras in `src/replay-camera.js` track the course heading and jump arc independently of the athlete’s rotation. They check for snow between the camera and bindings and omit nearby trees or gate poles that obstruct the view. The recorded weather time and wind drift drive the same shaders as the live run. Fresh particle effects, tracks and ski sounds are generated during playback. The music keeps playing separately. The preview combines segments of one automated run with the game's Night Line track and ski effects.

## Backcountry snow and skyline

On courses 08–14, `src/snowpack.js` samples the local DEM cross-slope and forest cover and builds a continuous snow surface with metre-scale drifts, staggered moguls, polished ice and bowl-shaped tree wells. These small features are procedural. The rendered mesh and ski probes share the field. Near the skier, mesh stations are 1 m apart, with 0.75 m lateral spacing down the main line. Farther away the renderer reuses the same vertices with a coarser index strip. On the last three runs wind lips rise from this mesh and taper at the sides. The snow shader changes albedo, surface normals, roughness, track coverage and reflections with local conditions.

`src/ski-contact.js` samples the tips, bindings and tails of both skis along the current traverse. A longer three-point profile looks ahead along that line. Subtracting the slope between its ends isolates the height of the next bump. Two damped springs let the legs retract and extend first, then the upper body settles. The simulation estimates edge pressure from snow curvature, speed, powder and landing impact. It affects grip, braking, ski flex, snow spray and sound. The pressure range is limited for playability.

`src/motion.js` keeps both boots within leg reach by lowering the pelvis before solving the knees. The hips, shoulders and gaze counter the local snow tilt by different amounts. Turn transitions shift weight across the skis and bring the leading hand forward. The camera follows longer undulations. Landings use the measured snow pitch as well as the mountain grade and the flight arc to estimate impact. The downhill assist, jump timing and recovery from a tree strike are tuned for arcade play.

The terrain mesh supplies the nearby vertices for named summits in `src/summits.js`. The labels share the camera projection and use cached line-of-sight checks against the active terrain triangles. The sky, terrain and peaks remain in the same frame as the camera pans.
