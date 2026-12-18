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

## Landing and starting a run

A course recommendation, a landing site and a ski run have different jobs. The recommendation drives the compass. The site fixes where the skids must touch down. Its list of course IDs determines which lines the skier can take. This lets a pilot who spots a better run on approach change plans without opening the atlas.

### Proposed landing rules for playtesting

Use two separate checks. First judge the contact, then decide which services the landing site offers. A pilot cannot turn a hard impact into a qualifying landing by waiting for the aircraft to stop.

| Check | Starting value for the game | Feedback |
| --- | --- | --- |
| Position | Both skids inside the marked 12 m radius at first contact | Show the footprint and nearest edge. Keep the target on screen if the airframe obscures it. |
| Horizontal speed | At most 2.0 m/s, including sideways and backward motion | Point the drift arrow along the actual motion. Show **Slow down** above the limit. |
| Descent speed | At most 1.5 m/s downward at contact | Display the rate beside its limit. Show **Ease descent** while too fast. |
| Attitude | Pitch and bank each within 8° of the landing surface | Show a level reference and indicate which side is low. |
| Settled | Both skids supported inside the zone for 1 second after a valid contact | Fill the ring while stable. Clear it on lift-off. |

These are proposed tuning values for fictional flight. Assess speed just before impact, before applying any ground constraint. Apply the same tests to every start, even when the map points elsewhere. Keep the prompts and the landing decision in agreement at the thresholds.

### Proposed handoff

After a successful landing, frame the helicopter and the downhill line together. Show the place name, eligible courses, difficulty and drop. At the overlook, highlight **Ski 01 Logan Pass** if that was the active target and also offer **Ski 02 Hidden Lake**. Keep **Take off** available. At a single-course site, show just that run and **Take off**. This moment gives the player a chance to check the line before the ski clock starts.

A ski selection starts the existing countdown at the authored gate. The landing pad can sit on a nearby shelf without changing the race geometry. At results, **Fly to next run** boards the helicopter near the finish. Keep **Watch replay** and **Run again** for the completed descent. A pickup near another start requires a fresh takeoff and touchdown before offering a new line. This matters at Logan Pass, where 01 ends near the start of 03.

## Helicopter concept for review

A compact mountain utility helicopter in rescue orange and ivory stands out over snow and dark forest. Give it a glazed cabin, dark anti-glare nose, skid gear, a side basket carrying skis, a tail boom with a high-contrast stripe and small navigation lights.

- Model the airframe to scale in Blender. Export main and tail rotors with separate pivots and identify the skid contact points. The visible gear, shadow and ground test should meet at the same height.
- Let the player see the blades gather speed before lifting. At cruise speed use a softened rotor disc to avoid backward strobing. Close to snow, throw loose powder outward under the disc while keeping the landing ring legible.
- Blend turbine, rotor and airflow sounds with power, motion and viewpoint. Fade into ski sounds as the skier takes over. Keep the effects mix adjustable and convey every necessary cue visually.

## Boundaries between flight and skiing

[Browser modes](../../../src/main.js) switch between flight and skiing. Keep flight motion and contact independent of rendering detail. Use short simulation steps, following [the race timing decision](../../adr/ADR/0003.md). Opening the full map or pausing freezes the aircraft. Clear held inputs when controls change so a descent command cannot trigger a ski jump.

Use the same local metres for terrain, map, helicopter and drop zones. Maintain a moving area of terrain detail around the aircraft with the park grid available between the five detailed regions. Near the outside of the terrain, warn and progressively limit outward motion beyond the park. Preserve access to the full park, including its boundary. Drawing distance or a late material load must never change ground contact.

Create the [race](../../../src/race.js) and [ski replay](../../../src/replay.js) when the skier takes over. Flight duration never affects the downhill time bonus. The player can inspect the map, change targets and try an approach without generating race wildlife or starting a recording. Replaying the finish must never launch another flight.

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

The handoff, aircraft styling and numerical limits above are proposals for review. The handling and pacing goals in [Decisions](#decisions) are settled.

- How should the longest transfers fit the desired pace while keeping the pilot in control?
- What should a player see from the helicopter, and how should precision flying feel on each device?
- How should the game handle a missed approach, a hard landing or a touchdown away from a course?
- How should the player choose a descent after landing, and what carries over between sessions?

## Research for planning

- How can the moving terrain maintain continuous ridges, visible landmarks and ground clearance when crossing inset edges on each graphics profile? The separate `realistic-mountain-scenery` work also touches these surfaces. Recheck the integration base before choosing a rendering technique.
- Where can each start and finish accommodate the aircraft on steep or forested terrain? Check the skid footprint, rotor clearance and sight lines against the ground before fixing pad positions. Keep the prepared race surface unchanged.
- Which acceleration, braking, drift and touchdown limits let a practiced player make repeatable landings with keyboard, gamepad and touch? Verify both sides of each limit at different frame rates. Use the same speed and position readings for the display and the landing decision.
