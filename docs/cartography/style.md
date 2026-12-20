# Map style

Every 2D map in Glacier Rush follows one style. [ADR 0048](../adr/ADR/0048.md) records the decision. The tokens live in [`src/carto/style.js`](../../src/carto/style.js), and map code takes every colour and weight from there. This page shows the tokens. If the two disagree, the module wins.

The base is a winter shaded relief on a light ground, shown as a lit sheet inside the dark game chrome. [proof-park.jpg](proof-park.jpg) and [proof-logan.jpg](proof-logan.jpg) show the direction. They are first-pass proofs, not final art.

## Rules

- Light from the north-west on every 2D map: north-west 0.7, west 0.15, north 0.15, at 45° above the horizon.
- North is up unless a surface says otherwise. The ski minimap defaults to a track-up strip, with north-up as a setting. A map that is not north-up shows a north mark.
- Metres first.
- One race-line colour: acid with an ink casing.
- Game colours mark game features only.
- Every colour code has a shape or pattern beside it.

The 3D world's sun stands in the south-west. Map light does not follow it. See the ADR.

## Layer order

Bottom to top. A layer never draws over a later one.

1. Relief
2. Cover (forest, rock)
3. Ice
4. Water
5. Contours
6. Human features (boundary, trails, roads, buildings)
7. Game features (race line, forks, ranges, pads, aircraft)
8. Lettering

## Palette

### Relief

| Token | Hex | Use |
| --- | --- | --- |
| `relief.ramp` 950 m | `#c3ced0` | Valley floor tint |
| `relief.ramp` 1800 m | `#dfe6e9` | Middle slopes |
| `relief.ramp` 2600 m | `#f4f6f7` | Summits and high snow |
| `relief.light` | `#fffdf4` | Lit slopes, a warm white |
| `relief.shadow.low` | `#7f919b` | Shadow in valleys |
| `relief.shadow.high` | `#55729f` | Shadow on summits, cooler and bluer |

Shadow strength grows with height from 0.6 to 1.0, so summits show more contrast than valleys.

### Ground and water

| Token | Hex | Use |
| --- | --- | --- |
| `forest.multiply` | `#a9c0a0` | Multiplied over the relief |
| `rock.fill` | `#c9c4bb` | Cliffs, scree and bare rock |
| `rock.line` | `#6e675f` | Cliff lines |
| `ice.fill` | `#eaf3f9` | Glaciers |
| `ice.edge` | `#79a9c9` | Glacier outline |
| `water.fill` | `#a8c8dc` | Lakes |
| `water.shore` | `#5d8db0` | Shores and streams |
| `contour.ground` | `#8c7b6b` | Contours on ground, brown-grey |
| `contour.ice` | `#5f93bb` | Contours on ice, blue |
| `human.boundary` | `#4e8a3e` | Park boundary, green |
| `human.trail` | `#8e4b2c` | Trails, red-brown |
| `human.road` | `#6b5a4e` | Roads |
| `human.building` | `#4a4440` | Buildings |

Contours run every 20 m with an index line every 100 m.

### Game colours

| Token | Hex | Use |
| --- | --- | --- |
| `game.acid` | `#ddff31` | Race line, start and finish |
| `game.cyan` | `#41ecff` | Forks, movement, autopilot route |
| `game.orange` | `#ff8b49` | Ranges, aircraft heading |
| `game.ink` | `#04172b` | Casings, halos, game labels |

`gameColourSafe` is the colour-safe slot. It aliases these values until the colour-safe setting reaches the maps (#300).

The race line reaches at least 3:1 against both the lightest snow and the darkest forest: the ink casing carries it on snow and the acid carries it on forest. `tests/carto-style.test.js` checks this.

## Type classes

| Class | Look | Colour |
| --- | --- | --- |
| `water` | Italic | Water blue `#2d6390` |
| `peak` | Upright semi-bold, with the height on a lighter line below | Ink `#2a3741`, height `#5e6d77` |
| `range` | Light capitals, wide letter spacing | `#6f7e88` |
| `valley` | Light capitals, letter-spaced, smaller | `#6f7e88` |
| `region` | Light capitals, widest spacing | `#5e6d77` |
| `pass` | Condensed | Ink `#2a3741` |
| `glacier` | Italic | Ice blue `#3d74a0` |
| `facility` | Condensed, small | `#5e6d77` |
| `game` | Condensed bold | Game ink `#04172b` |

Faces are Barlow and Barlow Condensed, which the game already ships.

## Scale bands

Bands are chosen by metres per screen pixel. Weights are in CSS pixels; 0 means the feature is not drawn.

| Band | Metres per pixel | Contours (minor, index) | Water | Trail | Road | Boundary | Race line (line, casing) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| park | 60 and over | none | 0.6 | none | 1 | 1.6 | 2, 1.5 |
| district | 20 to 60 | 0, 0.6 | 0.8 | 0.6 | 1.2 | 1.8 | 2.5, 1.5 |
| valley | 6 to 20 | 0, 0.8 | 1 | 0.8 | 1.6 | 2 | 3, 1.5 |
| course | 1.5 to 6 | 0.5, 1 | 1.2 | 1 | 2 | 2.4 | 4, 2 |
| detail | under 1.5 | 0.6, 1.2 | 1.4 | 1.2 | 2.4 | 2.8 | 5, 2 |

## Symbols

Symbols are drawn paths named by id, never Unicode glyphs: `peak`, `pass`, `lake`, `glacier`, `viewpoint`, `trailhead`, `building`, `campground`, `ranger-station`, `start`, `finish`, `fork`, `range`, `pad`, `aircraft`. The symbols issue (#286) draws them.

## Do and don't

Do:

- Take every colour, weight and font from `src/carto/style.js`.
- Draw layers in the fixed order.
- Case the race line in ink and halo game labels on the light sheet.
- Put a shape or pattern beside every colour code.
- Name few places and choose them by importance, not by list order.
- Check Logan Pass (`?run=1`) and Rising Wolf (`?run=13`) on desktop and a narrow viewport after a style change.

Don't:

- Write a hex or `rgb()` colour in map code outside the style module.
- Use acid, cyan, orange or game ink on the base map.
- Light a 2D map from the world sun.
- Draw symbols with Unicode characters.
- Import `three` or touch the DOM from `src/carto/`.
- Change a race result, a golden heat, a course id or a run number from map code.
