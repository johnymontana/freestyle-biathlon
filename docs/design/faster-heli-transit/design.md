# Faster Heli Transit

*Design in progress. Nothing below is approved for planning yet.*

## Destination

A pilot reaches the next ski start in 60–90 s of hand-flying on a typical 27 km leg, or hands the trip to an autopilot at any moment, which brings them to a hover ready to land.

## Scope

*To be settled.* In scope so far: helicopter transit speed, and an autopilot that can be engaged at any time during flight and takes the aircraft to the next starting point.

## What the analysis found

- **Flight model** (`src/flight-motion.js`). Ordinary speed is capped at **70 m/s**, with 7 m/s² thrust. **Fast cruise** is opt-in (Shift / B / touch *Cruise*), reaches **200 m/s** at 13 m/s² and brakes at 6 m/s². It's only offered with ≥220 m of terrain clearance, no descent, no edge warning and enough braking room before any landing site in a 300 m corridor ahead. It drops out on descent, rising terrain or an approaching site, then sheds speed back to 70 m/s.
- **Leg lengths** (straight line, `src/flight-sites.js`): West Glacier → Hidden Lake Overlook (the first flight) is 27 km. Logan Pass pickup → Many Glacier is 13 km, → Two Medicine 31 km and → Bowman Lake 40 km. The first leg takes ~6.5 min at ordinary speed, or roughly 3 min when cruise is used well. Cruise drops out often, so real times run longer.
- **"Next starting point"** already exists. It's `tour.objective` (`src/tour-records.js`): the recommended course, which the map lets the pilot retarget. `dropFor(course)` gives the drop site, with its position and outward approach heading (`fix(...)`, `offset`). `flightGuide(site, objective)` already computes a bearing for the HUD.
- **Ground clearance** is read from `src/flight-ground.js` (`clearance`, `height`), independently of the rendered mesh ([ADR 0024](../../adr/ADR/0024.md)). An autopilot can plan against the same sampler that cruise already uses.
- **Controls** (`src/flight-controls.js`): actions are `cruise`, `camera`, `map`, `names` and `pause`, bound to gamepad buttons 1/3/8/12/9. On touch, the centre column has *Cruise* and *Camera* buttons.
- **Prior decisions this design reopens** ([heli-ski-tour design](../heli-ski-tour/design.md)):
  - "Aim for 3–5 minutes on a typical direct leg … A 1–2 minute sprint would shorten that experience."
  - Cruise must "not turn toward the marker, skip scenery or land for the player".
  - "An auto-hover or automatic landing would remove the intended challenge."

  This feature overrides those deliberately, and the design records the new rationale. ADR 0024 itself (contact, sites, tour records) isn't contradicted.

## Decisions

| Decision | Reason and alternatives |
| --- | --- |
| Target 60–90 s for a typical ~27 km hand-flown leg (West Glacier → Hidden Lake Overlook). | Replaces the heli-ski-tour goal of 3–5 min, which playtesting found too slow. About 2 min was too small a gain. Under 45 s turns the trip into a sprint and pushes terrain and texture streaming past what the moving mesh was built for. |
| Raise the fast-cruise ceiling and acceleration. Leave ordinary speed at 70 m/s. | A ~27 km leg in 60–90 s needs cruise to average roughly 300–450 m/s, so the ceiling rises to about 400–450 m/s (exact values set in playtest). Ordinary speed and braking stay as they are, so approaches, landing limits and grades in `src/touchdown.js` keep their current feel. A faster ordinary speed was rejected because it would make final approaches harder. |
| Keep cruise engaged more of the time. | Today cruise needs ≥220 m clearance, no descent and a clear 300 m corridor, so it drops out often and real legs run far past the ideal. Relax those gates (a lower clearance floor, gentle descents allowed) while keeping the stopping-distance guarantee before landing sites and the park edge. The higher ceiling raises braking room, so the site look-ahead and edge-warning distances must grow with it. |
| Autopilot ends in a stable hover short of the start, aligned with the site's approach heading, and hands back control. | The landing grade, landing bests and the "only a controlled touchdown earns the run" rule from ADR 0024 stay intact. The pilot skips the transit but still flies the part that is a skill. Auto-landing with no grade or a fixed grade was rejected because it would empty out landing records. |
| Autopilot follows the valleys rather than a straight line. | A more scenic, believable flight that shows the park along the way. This costs a route planner over the flight ground sampler (`src/flight-ground.js`) instead of a straight line with a climb profile. See open questions. |
| Any flight stick input, or pressing the autopilot input again, disengages autopilot immediately. The current velocity is kept. | Grabbing control should be instant and obvious, for example to stop and look at a ridge or land somewhere else. Disengaging never brakes or snaps the attitude, and the normal cruise rules then apply. Button-only cancel was rejected as slow to take over. Stick nudges that steer the autopilot were rejected as too much to build for little gain. |
| Bind autopilot to keyboard **T**, gamepad **X (button 2)** and a touch **Auto** button next to *Cruise*. | Button 2 is free in `src/flight-controls.js`. A dedicated input is easier to discover than holding Cruise. Add it to the lesson prompts and the help line in `src/main.js`. |
| Autopilot can be engaged while parked; it spools up, lifts off and flies the whole leg. | Gives a fully hands-off trip from a base or pickup. The take-off must still go through `Touchdown`, so the skids clear the ring the normal way, and a drop does not regrade (ADR 0024). |
| Retargeting on the map while autopilot is engaged replans from the current position to the new objective's drop. | The map is the one place to choose a destination, and autopilot follows it. Disengaging on retarget was rejected as needless friction. |

## Open questions

1. **Research for plan:** a valley-following route planner over the flight ground sampler. Options include a coarse cost grid (say 250 m cells) with A* weighting height above valley floor and climb, smoothed into a spline and flown with a clearance floor. Sub-questions: how long it takes to plan a 40 km leg on a phone, whether to plan once or replan, how to fall back when no valley route exists (climb straight over), and how the hover point joins the site's approach heading.
2. **Research for plan:** whether terrain mesh refinement and regional texture streaming (`src/flight-terrain.js`, `src/flight-regions.js`) keep up at ~450 m/s, and on low-end graphics profiles.
3. Whether autopilot runs at cruise speed along the valley route, and how it handles turns at that speed (bank limits, slowing in tight valleys).
