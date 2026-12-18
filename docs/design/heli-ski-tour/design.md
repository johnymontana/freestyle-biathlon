# Heli-Ski Tour

## Destination

Fly from West Glacier to any of the 13 ski starts, make a controlled landing, ski the course and take off near the finish to explore the park or head for another run.

## Player experience

**Heli-Ski Tour** is the main title action. A new tour puts the player on the ground at a fictional base near [Glacier’s West Entrance](https://www.nps.gov/glac/planyourvisit/visitor-centers.htm). The rotors turn, the map recommends **01 Logan Pass**, and the player lifts off. Flight to the first landing is continuous. The player can follow the recommendation, turn toward a different course or spend the flight exploring.

[Finding a ski start by air](navigation.md) shows the first approach, guidance and scale of the transfers. The map shows the aircraft, skiable lines, active destination, peaks and points of interest. The destination remains findable behind a ridge or outside the camera view. The pilot can land at any course from the first flight, even if another course was suggested.

**01 Logan Pass** starts at **Hidden Lake Overlook** and finishes at the pass. **02 Hidden Lake** also starts at the overlook. Use the landing site to identify eligible descents and the permanent course ID to distinguish them. A shared location must never silently choose the wrong course.

The player must counter drift, arrest forward motion and manage the final descent. Flying through the marker, hovering above the snow and sliding through the zone too fast all leave the skier aboard. Only a controlled touchdown at a ski start can lead to the ski countdown.

After a run, the pilot takes off from a pickup site near the finish. Suggest the next run and keep the full park open. **Quick Run** remains available on the title screen for immediate access to the existing ski game, including course selection and direct links.

## Decisions

| Decision | Reason and alternatives |
| --- | --- |
| Lead with the tour and keep Quick Run. | Flying becomes part of the main game while a short ski session or course bookmark stays useful. Requiring a transfer for every direct start would remove that choice. |
| Start at West Glacier and fly continuously. | The chosen entrance and first destination both fit the park grid. This resolves the original West Yellowstone reference and removes the need for another landscape or a travel cut. |
| Recommend courses and leave all 13 open. | A suggested destination helps a new pilot get oriented. Locked courses or mandatory checkpoints would prevent choosing a ski line spotted during a detour. |
| Let the player pilot every transfer and require a precise touchdown. | Carry momentum through turns and allow lateral drift. The pilot must slow down and settle the skids. An auto-hover or automatic landing would remove the intended challenge. |
| Aim for 3–5 minutes on a typical direct leg. | Leave time to read terrain, change heading and set up an approach. A 1–2 minute sprint would shorten that experience. Nearby starts can take less time and sightseeing has no time limit. |
| Author the helicopter in Blender and ship a local GLB. | The player needs a three-dimensional aircraft that can bank and turn through the landscape. Follow the [Blender workflow](../../blender.md) with a reproducible recipe, editable local scene and tracked export. |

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

- How should the longest transfers fit the desired pace while keeping the pilot in control?
- What should a player see from the helicopter, and how should precision flying feel on each device?
- How should the game handle a missed approach, a hard landing or a touchdown away from a course?
- How should the player choose a descent after landing, and what carries over between sessions?

## Research for planning

- How can the moving terrain maintain continuous ridges, visible landmarks and ground clearance when crossing inset edges on each graphics profile? The separate `realistic-mountain-scenery` work also touches these surfaces. Recheck the integration base before choosing a rendering technique.
- Where can each start and finish accommodate the aircraft on steep or forested terrain? Check the skid footprint, rotor clearance and sight lines against the ground before fixing pad positions. Keep the prepared race surface unchanged.
- Which acceleration, braking, drift and touchdown limits let a practiced player make repeatable landings with keyboard, gamepad and touch? Verify both sides of each limit at different frame rates. Use the same speed and position readings for the display and the landing decision.
