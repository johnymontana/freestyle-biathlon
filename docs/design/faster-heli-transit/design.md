# Faster Heli Transit

*Design in progress. Nothing below is approved for planning yet.*

## Destination

*Open — see Q1.* Working draft: a pilot can reach the next ski start quickly, either by flying faster themselves or by engaging an autopilot at any point in flight that carries them to the start.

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

*None settled yet.*

## Open questions

1. Destination and target time.
2. How to make flying faster: cruise ceiling, ordinary speed, cruise availability.
3. Where the autopilot hands back control: before landing or through touchdown.
4. Autopilot route and altitude; how it's cancelled.
5. Binding, HUD, and when autopilot is available.
