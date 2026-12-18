# Finding a ski start by air

[Heli-Ski Tour](design.md) · [Existing course map](../../gameplay.md#explore-the-terrain)

## The first approach from West Glacier

Lift off near the West Entrance and fly toward Hidden Lake Overlook. The suggested route leaves room to follow Lake McDonald or detour over a ridge. On the park map, trace **01 Logan Pass** downhill from Hidden Lake Overlook to the pass. **02 Hidden Lake** branches from the same overlook. The pilot flying 01 needs one arrival marker, even when both lines appear on the map. A second label should never obscure the landing site.

```text
                                    01 Logan Pass finish
                                   /   03 Reynolds Creek start
                                  /
    Hidden Lake Overlook    ◎────┘
    01 and 02 start here     ╲
                              ╲
                               02 Hidden Lake finish
```

*Course connections only. The diagram omits terrain and distances.*

Approaching from the west, the player might see the name **Hidden Lake** on the water or **Logan Pass** beyond the ridge. The double ring identifies the recommended landing site. A pilot who prefers another course can fly to its numbered marker instead. Reaching the lake, flying over the pass, or opening the course profile cannot start 01. Once the pilot lands for 01, the skier faces downhill toward the pass.

## Proposed navigation display

| View | What the player sees | What the player can do |
| --- | --- | --- |
| Full map | Shaded relief, park outline, aircraft position and nose direction, all numbered ski lines, the active drop zone, and named places. | Open with M or a tap. Pause flight to inspect terrain, pan and zoom. Preview a line or choose **Guide me here**, then return to the same aircraft pose. |
| Flying | A live mini-map, nose heading, actual direction of travel, destination number and name, remaining distance and height above the ground. | Turn toward an edge arrow when the target is out of view. Take a detour and follow the updated bearing back. |
| Ridge between pilot and target | A direction cue in the compass and a terrain warning when clearance is shrinking. | Climb or fly around. A direction cue gives a bearing, never a promise that the path is clear. |
| Final approach | A ring on the snow, a marker below the skids, a drift arrow, distance from centre, horizontal speed and descent rate beside their limits. | Centre the marker, slow down and descend. A short prompt names the correction needed, such as **Slow down**, **Move left** or **Ease descent**. |

Use a lime double ring and the course number for the active drop. Give other starts single numbered markers and show completed runs with a check. Label the ski line separately from the approach. Move overlapping labels away from their anchors with leader lines. A label may move when zoom changes, but the ring on the ground must stay put.

### Example on final approach

The nose points at the marker, but the helicopter is drifting right. The pilot sees the skids moving sideways relative to the target. The downward speed is within limits. Slowing the descent alone will still leave too much sideways speed.

```text
01  LOGAN PASS                         HIDDEN LAKE OVERLOOK
                 Drift →      3.1 m/s    limit 2.0
                 Descent ↓    0.8 m/s    limit 1.5
                 Height       6 m        above snow

                 SLOW DOWN · DRIFTING RIGHT
```

Read the speeds from the same state used for [touchdown](design.md#proposed-landing-rules-for-playtesting). On a narrow screen, keep both speeds and the current correction above the controls. Hide optional place labels first.

## Exploring the park

Keep the flight objective visible after the pilot turns away. Let the player inspect a landmark or a different course without silently changing the objective. The full map remains useful even when clouds hide the terrain.

- Give peaks a summit symbol, name and elevation, such as **Clements Mountain**. Use the visible ridge as the anchor and hide names behind intervening terrain.
- Label **Hidden Lake** on the water and **Hidden Lake Overlook** at the viewpoint. Distinguish places from similarly named ski runs with symbols as well as colour. Use the existing [atlas places](../../../src/atlas.js) across the park.
- Keep the landing cue and warnings readable before optional labels. On a phone, reserve room for both thumbs and let the pilot hide place names without hiding guidance. The existing N shortcut can serve the same purpose in flight.

## Proposed flight controls

Both sticks stay live at once. Push the right stick forward to lower the nose and accelerate, pull back to slow or reverse, and move sideways to bank. On the left stick, push up for more lift and move sideways to yaw. Releasing the sticks lets the helicopter level gently while it keeps drifting. Introduce the axes at West Glacier with one cue at a time.

| Action | Keyboard | Gamepad | Touch |
| --- | --- | --- | --- |
| Pitch and bank | Arrow keys | Right stick | Right stick |
| Lift and yaw | W/S and A/D | Left stick | Left stick |
| Toggle fast cruise | Shift | B / Circle | Cruise |
| Cycle chase, cockpit and downward views | C | Y / Triangle | Camera |
| Open map | M | View | Mini-map |
| Toggle place names | N | D-pad up | Names on map |
| Pause | P or Escape | Menu | Pause |

Match the game’s existing touch size and handedness options. Keep the camera and cruise controls outside the stick travel. Show flight controls only while piloting. Clear held keys and touches on pause, focus loss and handoff to skis. Closing the map restores velocity and attitude. Releasing a single touch leaves the other stick active.

## Scale of the transfers

The [course endpoints](../../../src/geo.js) put the finish of 01 about **2 km** from the start of 02. From the finish of **05 Two Medicine** to **06 Bowman Lake** the direct distance is about **72 km**. These are approximate horizontal distances between race endpoints, before pad offsets, climbs or detours. For illustration, at a constant 60 m/s the same two transfers take about 33 seconds and 20 minutes. The target is **3–5 minutes for a typical direct flight**, including takeoff and approach. A short hop can end early. Keep the full geographic scale and give the pilot time to brake and judge the final descent.
