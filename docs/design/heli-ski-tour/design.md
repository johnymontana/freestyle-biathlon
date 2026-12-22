# Heli-Ski Tour

*Approved for planning. Flight handling and landing thresholds still need playtesting.*

## Destination

Pilot a helicopter from West Glacier to any of the 14 courses, land at its start, ski the run and take off near the finish to explore the park or fly to the next course.

## Player experience

**Heli-Ski Tour** is the main title action. A new tour puts the player on the ground at a fictional base near [Glacier’s West Entrance](https://www.nps.gov/glac/planyourvisit/visitor-centers.htm). The rotors turn, the map recommends **01 Logan Pass**, and the player lifts off. Flight to the first landing is continuous. The player can follow the recommendation, turn toward a different course or spend the flight exploring.

[Finding a ski start by air](navigation.md) shows the first approach, guidance and scale of the transfers. The map shows the aircraft, skiable lines, active destination, peaks and points of interest. The destination remains findable behind a ridge or outside the camera view. The pilot can land at any course from the first flight, even if another course was suggested.

**01 Logan Pass** starts at **Hidden Lake Overlook** and finishes at the pass. **02 Hidden Lake** also starts at the overlook. Use the landing site to identify eligible descents and the permanent course ID to distinguish them. A shared location must never silently choose the wrong course.

The player must counter drift, arrest forward motion and manage the final descent. Flying through the marker, hovering above the snow and sliding through the zone too fast all leave the skier aboard. Only a controlled touchdown at a ski start can lead to the ski countdown.

After a run, the pilot takes off from a pickup site near the finish. Suggest the next run and keep the full park open. **Quick Run** remains available on the title screen for immediate access to the existing ski game, including course selection and direct links.

## Tour decisions

| Decision | Reason and alternatives |
| --- | --- |
| Lead with the tour and keep Quick Run. | Flying becomes part of the main game while a short ski session or course bookmark stays useful. Requiring a transfer for every direct start would remove that choice. |
| Start at West Glacier and fly continuously. | The chosen entrance and first destination both fit the park grid. A departure from West Yellowstone would require another landscape or a travel cut. |
| Recommend courses and leave all 14 open. | A suggested destination helps a new pilot get oriented. Locked courses or mandatory checkpoints would prevent choosing a ski line spotted during a detour. |
| Let the player pilot every transfer and require a precise touchdown. | Carry momentum through turns and allow lateral drift. The pilot must slow down and settle the skids. An auto-hover or automatic landing would remove the intended challenge. *Superseded for autopilot to a hover by [faster heli transit](../faster-heli-transit/design.md); automatic landing remains out.* |
| Aim for 3–5 minutes on a typical direct leg. | Leave time to read terrain, change heading and set up an approach. A 1–2 minute sprint would shorten that experience. Nearby starts can take less time and sightseeing has no time limit. *Superseded: the goal is now about 2 minutes, see [faster heli transit](../faster-heli-transit/design.md).* |
| Author the helicopter in Blender and ship a local GLB. | The player needs a three-dimensional aircraft that can bank and turn through the landscape. Follow the [Blender workflow](../../blender.md) with a reproducible recipe, editable local scene and tracked export. |

## Flying the helicopter

| Decision | Reason and alternatives |
| --- | --- |
| Give the pilot pitch, bank, yaw and lift. | Pitch and bank change acceleration. Releasing them gently levels the airframe while horizontal momentum persists. Yaw turns the nose independently of travel. Direct steering would hide the drift the pilot needs to learn to correct. |
| Offer fast cruise at altitude. | Crossing a valley can take several minutes. A pilot who wants to linger can stay at ordinary speed. Changing speed automatically with destination distance would make the same route feel different every time the pilot retargets. |
| Provide chase, cockpit and downward landing views. | Chase shows the whole aircraft, cockpit makes instruments useful, and looking down reveals the ground under the cabin on final approach. The cockpit and chase view can obscure the skid contact points. |
| Permit go-arounds and safe landings away from courses. Recover locally after an impact. | Exploring includes stopping along the way. Replaying a long transfer after a mistake on final approach would discourage landing practice. |
| Save tour progress and separate landing grades and personal bests. | A good approach deserves feedback even on a familiar run. Adding its points to the ski score would change the meaning of existing records. |

### Cruise and approach

At altitude, offer **Fast cruise** when the path ahead has enough clearance and braking room. The pilot opts in and keeps steering. Show the active mode and an early **Slowing for approach** cue. Ease out on pilot request, descent, rising terrain, shrinking stopping distance or an approach to any landing site. Release the extra speed smoothly without erasing sideways drift. Return to ordinary flight well before final alignment. Do not turn toward the marker, skip scenery or land for the player. *(Superseded for the autopilot, see [faster heli transit](../faster-heli-transit/design.md).)*

Short hops need never enter fast cruise. For the first flight, leave time to lift off, spot Lake McDonald, cross the rising ground and settle at the overlook. Calibrate typical direct journeys to 3–5 minutes with fast cruise available. This goal places no limit on exploration. *(The 3–5 minute goal is superseded, see [faster heli transit](../faster-heli-transit/design.md).)*

### Views and instruments

Start in chase view with a stable horizon and room to look ahead in a bank. In the playable cockpit, use the actual Blender cabin, window frames and panel. Make attitude, heading, speed over ground, height above terrain, altitude above sea level, vertical speed and destination bearing readable from the seat. Clearly distinguish **Height** from **Altitude**. The forward view should still expose the next ridge.

In the downward view, keep the nose at the top, the skid footprint in the centre, and the drift arrow over the ground. Keep the landing circle, height, speed limits and corrections visible. All views support the entire flight. Changing the camera preserves inputs, position, velocity, target and approach state. Instruments and external overlays read the same values.

## Landing and starting a run

A course recommendation, a landing site and a ski run have different jobs. The active destination drives the compass. It starts with the suggestion and changes when the pilot selects another target. The site fixes where the skids must touch down. Its list of course IDs determines which lines the skier can take. This lets a pilot who spots a better run on approach change plans without opening the atlas.

### Landing rules for playtesting

First judge the touchdown, then check which ski lines start at the site. A pilot cannot turn a hard impact into a qualifying landing by waiting for the aircraft to stop.

| Check | Starting value for the game | Feedback |
| --- | --- | --- |
| Position | Both skids inside the marked 12 m radius at first contact | Show the footprint and nearest edge. Keep the target on screen if the airframe obscures it. |
| Horizontal speed | At most 2.0 m/s, including sideways and backward motion | Point the drift arrow along the actual motion. Show **Slow down** above the limit. |
| Descent speed | At most 1.5 m/s downward at contact | Display the rate beside its limit. Show **Ease descent** while too fast. |
| Attitude | Pitch and bank each within 8° of the landing surface | Show a level reference and indicate which side is low. |
| Settled | Both skids supported inside the zone for 1 second after a valid contact | Fill the ring while stable. Clear it on lift-off. |

These are the initial playtest values for fictional flight. Assess speed just before impact, before applying any ground constraint. Apply the same tests to every start, even when the map points elsewhere. Keep the prompts and the landing decision in agreement at the thresholds.

### Going around, stopping and recovering

- Pull up at any time before settling to try again. A go-around clears the settling timer and leaves the target intact.
- On clear, sufficiently level ground away from a marked zone, a gentle landing parks the helicopter. The pilot may look around, use the map and take off again. No ski prompt, grade or course completion follows. Apply the same rule to a soft touchdown just outside the ring. Taxiing into it cannot count.
- Water, cliffs, canopy and obstructed ground cannot support a stop. Warn while there is room to climb. After an impact or an unsafe touchdown, explain the cause and restore the pilot airborne nearby. Use a recent clear position with adequate braking distance, modest speed and the same destination. If needed, use a verified approach near the attempted site. Never spawn moving into terrain or award a landing on recovery.

### From helicopter to skis

After a successful landing, frame the helicopter and the downhill line together. Show the place name, eligible courses, difficulty and drop. At the overlook, highlight **Ski 01 Logan Pass** if that was the active target and also offer **Ski 02 Hidden Lake**. Keep **Take off** available. At a single-course site, show just that run and **Take off**. This moment gives the player a chance to check the line before the ski clock starts.

A ski selection starts the existing countdown at the authored gate. The landing pad can sit on a nearby shelf without changing the race geometry. At results, **Fly to next run** boards the helicopter near the finish. Keep **Watch replay** and **Run again** for the completed descent. A pickup near another start requires a fresh takeoff and touchdown before offering a new line. This matters at Logan Pass, where 01 ends near the start of 03.

## Flight records and tour progress

A settled landing at a course site earns a **landing grade** and a chance to improve a **flying personal best**. Present these separately from ski score, race time and replay. Track completed descents and the last tour stop locally. Quick Run leaves tour progress alone. If storage is unavailable the tour remains playable for the session.

### Landing grade

Keep one record per ski drop site so the same approach has the same benchmark whichever way the skier heads downhill. At Hidden Lake Overlook one landing earns one result for both 01 and 02. Show the site name, grade, points out of 100, previous best and the biggest opportunity for improvement before the player selects a run.

| Component | Points | Full credit | Zero credit |
| --- | ---: | --- | --- |
| Precision | 40 | Skid midpoint centred | Midpoint one ring radius from centre |
| Drift control | 30 | No horizontal motion | At the horizontal speed limit |
| Softness | 30 | No downward motion | At the descent speed limit |

Use first-contact values for each component. Decrease points linearly between the endpoints, clamp to the available points and round the total once. Require a valid landing before grading. Grades are **S** for 90–100, **A** for 75–89, **B** for 50–74 and **C** below 50.

For example, a touchdown 2.4 m off centre, moving sideways at 0.4 m/s and descending at 0.3 m/s earns 32 + 24 + 24 = **80/100 · A** with the initial limits. The debrief suggests **Land closer to the centre**. A slower scenic route carries no penalty.

Award once per settled arrival. Bouncing, reopening a menu, watching a replay or restoring a save cannot issue another grade. Leaving the site and making a fresh approach permits another attempt. Preserve the highest points per stable site ID separately from [ski personal bests](../../adr/ADR/0015.md).

### Save and completion rules

- **New tour** starts at West Glacier with 01 highlighted. Keep existing bests across tours. Confirm before replacing an unfinished tour.
- **Continue tour** restores the last marked stop and objective. After a course landing, restore the parked aircraft with its available course choices. During an unfinished ski run, return to that same drop. After finishing, restore the pickup site. While exploring or parked off-site, keep the last marked stop as the checkpoint. Explain this on exit. A marked stop gives the pilot a known departure point without having to restore an aircraft in motion or an unverified patch of terrain.
- Count a course once when the skier finishes it in the tour. Landings, replays and Quick Run leave that count unchanged. After a finish, recommend the next unfinished course in catalog order, wrapping around and skipping completed runs. The pilot can always choose any of the 14.
- After finishing all 14 distinct courses, show a tour summary with the completed lines and landing grades. Offer **Keep flying** from the last pickup, **New tour** and **Main menu**. The full park stays available.
- Save completion by permanent course ID and checkpoint by stable site ID and role. Keep flight records separate from a replaceable tour. Ignore malformed records, recover to West Glacier when the checkpoint is unknown and keep valid bests.

## Blender helicopter

A compact mountain utility helicopter in rescue orange and ivory stands out over snow and dark forest. Give it a glazed cabin with a modeled pilot seat, controls and instrument panel, dark anti-glare nose, skid gear, a side basket carrying skis, a tail boom with a high-contrast stripe and small navigation lights.

- Model the airframe to scale in Blender. Export main and tail rotors with separate pivots and identify the skid contact points. The visible gear, shadow and ground test should meet at the same height.
- Let the player see the blades gather speed before lifting. At cruise speed use a softened rotor disc to avoid backward strobing. Close to snow, throw loose powder outward under the disc while keeping the landing ring legible.
- Blend turbine, rotor and airflow sounds with power, motion and viewpoint. Fade into ski sounds as the skier takes over. Keep the effects mix adjustable and convey every necessary cue visually.

## Boundaries between flight and skiing

[Browser modes](../../../src/main.js) switch between flight and skiing. Keep flight motion and contact independent of rendering detail. Use short simulation steps, following [the race timing decision](../../adr/ADR/0003.md). Opening the full map or pausing freezes the aircraft. Clear held inputs when controls change so a descent command cannot trigger a ski jump. The [flight control layout](navigation.md#flight-controls) covers keyboard, gamepad and touch.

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

This release leaves out fuel management, aircraft upgrades, multiplayer, recorded flight replays and new courses. Focus the flight challenge on navigation, momentum and touchdown. The existing ski replay remains available after a tour descent.

Keep the existing thirteen ski routes, shooting ranges, scores, permanent links and personal bests intact. Flying above a mountainside does not create a new ski route. Treat flight locations and guidance as fictional gameplay, consistent with the [player guide](../../gameplay.md).

## What changed after the first release

The tour now flies **flight rules 2**. [ADR 0049](../../adr/ADR/0049.md) records the decisions and the [player guide](../../gameplay.md#flight-rules-2) describes the result. The tables on this page keep the original goals. `?flight=1` still flies them as built.

| Original goal | Now |
| --- | --- |
| Still air, with momentum the only force to manage | Wind, gusts, lift and sink set by the site, plus a power limit and settling with power |
| One landing problem: a level shelf with a 12 m ring at every start | A pilot grade from 1 to 14 for each site, with rings from 12 m to 8 m, slopes, a clearing, a ridge, a knoll and a toe-in bar |
| Any broken limit restores the aircraft nearby | A slightly broken limit is a hard landing that stays put. Anything harder is a strike that restores the aircraft on the approach |
| Three score parts | Five score parts, with bests kept apart from the original ones |
| One way to fly | A Handling setting of Assisted, Standard or Expert |
| Learn on the first leg | An optional flight school, a leg briefing, a guide on the radio and a logbook |

These still stand.

- The touchdown limits for speed, descent and tilt, and the one-second settle, do not change with Handling. A slope adds a rule about which skid lands first, and the toe-in bar has its own hold instead of the settle.
- No fuel, no aircraft upgrades, no multiplayer and no flight replay.
- No automatic landing. The autopilot stops at a hover and the player lands.
- All 14 runs are open from the start.
- Landing grades never change ski scores.

## How to verify the experience

| Scenario | Expected result |
| --- | --- |
| Start a new tour and divert to Rising Wolf | 01 is suggested. 13 can be flown and skied immediately. The aircraft remains under player control from West Glacier. |
| Reach the overlook with 01 selected | One ring and one grade. Both descents are selectable. Pick 02 and the countdown opens at its correct start. |
| Fly the width of the park | Cross between detailed regions, inspect a remote peak and follow the updated bearing back. No gaps in the landscape or forced return to a course. |
| Switch cameras while drifting | All three views agree on height, heading, ground speed and descent. Turn the nose without erasing sideways motion. Verify the downward footprint against the ground. |
| Miss, land elsewhere, then hit too hard | Going around keeps the pilot in control. A safe clearing offers takeoff. Hard impact restores a clear airborne position. None starts a race or awards points. |
| Land at and just beyond each limit | Exact limits qualify when all other conditions hold. Exceeding one fails that test. The same inputs and contact state give the same result across frame rates. |
| Finish the tour out of order | Complete 13 first and verify the suggestion moves to 14, then wraps to 01. Finish the remaining runs, check the summary and keep flying. A repeated descent never increases the count. |
| Restore a tour | Reload at a drop site, after a finish and while parked off-site. Check the correct checkpoint, saved bests and absence of duplicate grades. Repeat with storage blocked. |
| Fly, ski, replay, resume | Finish at least 01 and 13, check a carve, jump, landing and range, seek through the finish, and resume. Neither a second grade nor a second completion appears. Test both direct-link formats with Quick Run. |
| Use a phone, controller and offline builds | Fly with both thumbs on a narrow screen. Check cockpit legibility, handedness, map pause, controller changes, the installed cache and a disconnected standalone launch. |

## Open technical questions for planning

- How can the moving terrain maintain continuous ridges, visible landmarks and ground clearance when crossing inset edges on each graphics profile? The separate `realistic-mountain-scenery` work also touches these surfaces. Recheck the integration base before choosing a rendering technique.
- Where can each start and finish accommodate the aircraft on steep or forested terrain? Check the skid footprint, rotor clearance and sight lines against the ground before fixing pad positions. Keep the prepared race surface unchanged.
- Which acceleration, braking, drift and touchdown limits let a practiced player make repeatable landings with keyboard, gamepad and touch? Verify both sides of each limit at different frame rates. Use the same speed and position readings for the display and the landing decision.
- How much look-ahead and deceleration does fast cruise require at each speed? Test the short 01–02 hop, the initial West Glacier approach and the long 05–06 transfer, including a turn toward a ridge and a change of target during cruise.
- Can the game show stable contact and believable clearance away from prepared pads on the 40 m grid? Compare visible terrain, tree cover, water and obstacles with the landing rules on each graphics profile.
