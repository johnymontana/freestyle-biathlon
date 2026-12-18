# Heli-Ski Tour

## Destination

Pilot a helicopter across Glacier National Park, follow the map and on-screen guidance to each ski start from Logan Pass onward, and land to ski the course.

## Player experience

See [Finding a ski start by air](navigation.md) for the first approach, proposed navigation cues and transfer distances.

The pilot can turn away from the route to explore the entire park. The map shows the aircraft, the skiable lines, the current destination, peaks and points of interest. On-screen guidance must still work when the destination lies behind a ridge or outside the camera view. A flight ends with a landing at the intended drop zone. Crossing a marker at altitude cannot start a race.

The first destination is **01 Logan Pass**. Its starting gate is at **Hidden Lake Overlook**. A pilot following the place name “Logan Pass” alone would arrive at the finish. **02 Hidden Lake** also starts at the overlook and descends toward the lake. Always show the course number and name next to its landing point. Bind the arrival to the active course ID so a shared location cannot choose the wrong descent.

## Decisions from the brief

| Decision | Reason and alternatives |
| --- | --- |
| Let the player fly every transfer, including the opening leg. | Reading terrain and controlling the approach are part of the game. A scripted helicopter ride would remove both choices. |
| Keep all of Glacier explorable during flight. | A corridor of mandatory checkpoints would prevent detours to visible peaks and lakes. Guidance must remain useful after a detour. |
| Author the helicopter in Blender and ship a local GLB. | The aircraft needs to move and turn under player control. A sprite or pre-rendered sequence would lose the view of the aircraft from different angles. Follow the [Blender workflow](../../blender.md) with a reproducible recipe, editable local scene and tracked export. |

## What the game already provides

| Area | Evidence and design consequence |
| --- | --- |
| Terrain | The [120 × 112 km grid](../../../src/terrain.js) covers the park. [Five insets](../../adr/ADR/0002.md) add detail around the runs. [Landscape generation](../../../src/mountains.js) currently refines around the selected course and drops patches beyond 21.5 km. A moving flight view needs coverage independent of that course. |
| Navigation | The [atlas](../../../src/atlas.js) already has relief, trails, peaks, lakes and numbered runs. Overview pins are offset from route **midpoints** to avoid overlap. Use actual drop coordinates for navigation. [Skyline](../../../src/summits.js) already checks ridges and label collisions for peaks. Lakes, passes and overlooks need their own anchors. |
| Racing | [Start and results](../../../src/main.js) create a race directly, and Next course starts another one. [Course identity](../../../src/course-identity.js) separates permanent IDs and numbers from menu order. [Courses 01–03](../../../src/geo.js) include both a shared start and a finish that coincides with another start. |
| Packaging | [Web](../../../scripts/check-dist.mjs) and [standalone](../../../scripts/offline.mjs) checks explicitly list the three existing models. Include the helicopter in both and in the [installed cache](../../adr/ADR/0019.md). Normal builds need no Blender, GIS tooling or live map service. |

## Scope boundaries

Keep the existing thirteen ski routes, shooting ranges, scores, permanent links and personal bests intact. Flying above a mountainside does not create a new ski route. Treat flight locations and guidance as fictional gameplay, consistent with the [player guide](../../gameplay.md).

## Open design questions

- How does the tour fit alongside direct skiing, and how does progress work after 01?
- The brief names [West Yellowstone](https://www.nps.gov/yell/learn/kidsyouth/places.htm), outside the Glacier grid. Which departure should the game use, and how should it handle any gap to [West Glacier](https://www.nps.gov/glac/planyourvisit/visitor-centers.htm)?
- What flight assistance, landing challenge and travel time fit the game?
- How should the helicopter look and sound, and what happens on touchdown, a missed approach or a return visit?

## Research for planning

- How can the moving terrain maintain continuous ridges, visible landmarks and ground clearance when crossing inset edges on each graphics profile? The separate `realistic-mountain-scenery` work also touches these surfaces. Recheck the integration base before choosing a rendering technique.
- Where can each start and finish accommodate the aircraft on steep or forested terrain? Check the skid footprint, rotor clearance and sight lines against the ground before fixing pad positions. Keep the prepared race surface unchanged.
