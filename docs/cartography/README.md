# Cartography review images

These images support the cartography review of December 2026. The review, the critique and the build plan live in issue #273 and the "Cartography · Maps that show the park" milestone on GitHub.

- `today-*.jpg` show each map as the game drew it on 20 December 2026: the park overview, the course map, the 3D scout, the ski minimap, the flight minimap, the flight chart and the cockpit.
- `proof-park.jpg` and `proof-logan.jpg` are first-pass style proofs. They are drawn from the shipped `src/assets/geo/glacier.bin` and `trails.json` only, with no new data. They show the direction for the relief, the tints and the lettering. They are not final art.

- `relief-*.jpg` show the light winter relief of #277 as the game draws it, captured with `pnpm dev` in headless Chromium on 20 December 2026. Forest, water, ice and contours in them are interim rasters until #278 to #281.
  - [relief-park.jpg](relief-park.jpg): the park band with the course pins. The Livingston and Lewis ranges, the Lake McDonald trench and the St. Mary valley read; land outside the park is veiled light.
  - [relief-logan-course.jpg](relief-logan-course.jpg): Logan Pass at the course band, with the race line, forks, ranges and trails.
  - [relief-logan-valley.jpg](relief-logan-valley.jpg): Logan Pass and Hidden Lake at the valley band, across the edge of a 10 m inset with no seam.
  - [relief-rising-wolf-course.jpg](relief-rising-wolf-course.jpg) and [relief-rising-wolf-phone.jpg](relief-rising-wolf-phone.jpg): Rising Wolf at the course band on desktop and a 390 px phone.
  - [relief-ski-minimap.jpg](relief-ski-minimap.jpg): the ski minimap on Rising Wolf, enlarged twice.
  - [relief-flight-minimap.jpg](relief-flight-minimap.jpg) and [relief-flight-chart.jpg](relief-flight-chart.jpg): the flight minimap at West Glacier, enlarged twice, and the flight chart.

[style.md](style.md) is the map style guide: palette, type classes, scale bands and layer order.

[indigenous-names-draft.md](indigenous-names-draft.md) is an unreviewed draft list of Indigenous place names for issue #284. No name in it is approved or used by the game.

The game does not load anything in this folder.
