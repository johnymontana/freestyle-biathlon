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
- `water-*.jpg` and `ice-*.jpg` show the vector water (#280) and ice (#281) layers, captured the same way on 20 December 2026.
  - [water-park.jpg](water-park.jpg): the park band, with the main rivers and the larger lakes.
  - [water-district-mcdonald.jpg](water-district-mcdonald.jpg): the district band around Lake McDonald, with streams of order 4 and up.
  - [water-many-glacier-lakes.jpg](water-many-glacier-lakes.jpg): Lake Josephine and Swiftcurrent Lake at the course band, frozen lakes with a pale centre, shore line and snow rim.
  - [water-rising-wolf-phone.jpg](water-rising-wolf-phone.jpg): Two Medicine Lake under Rising Wolf on a 390 px phone at the valley band: 50 m contours, 250 m index lines, rock tone and forest.
  - [ice-grinnell-readout.jpg](ice-grinnell-readout.jpg): Grinnell, Gem and Salamander ice of 2015 at the course band, the dashed 1966 margin, waterfall symbols and the probe readout with the USGS area change.
- `ground-*.jpg` show the forest, rock and contours baked into the relief tiles (#278, #279), captured the same way on 20 December 2026.
  - [ground-logan-course.jpg](ground-logan-course.jpg): Logan Pass (`?run=1`) at the course band: 20 m contours with labelled 100 m index lines, blue on perennial snow, rock hachures on Clements Mountain and soft-edged forest.
  - [ground-rising-wolf-course.jpg](ground-rising-wolf-course.jpg): Rising Wolf (`?run=13`) closer in, with index heights in ladders up the face and krummholz dots fading out above the treeline.
  - [ground-garden-wall.jpg](ground-garden-wall.jpg): the Garden Wall and Swiftcurrent Glacier at the course band zoomed out, the wall in warm grey rock, the forest below it with no cover cell showing as a square, and blue contours on the glaciers.
  - [ground-gould-rock.jpg](ground-gould-rock.jpg): Mount Gould, on the 40 m base only, now without blocks, with rock tone and hachures and blue contours on Grinnell and Gem glaciers.
  - [ground-rising-wolf-phone.jpg](ground-rising-wolf-phone.jpg): Rising Wolf on a 390 px phone at the valley band: 50 m contours, 250 m index lines, rock tone and forest.
  - [ground-ski-minimap.jpg](ground-ski-minimap.jpg): the Quick Run minimap at Logan Pass, contours without numbers.

- `roads-*.jpg` and `divide-*.jpg` show the roads, facilities, borders and divides of #282 and #283, captured with `pnpm dev` in headless Chromium on 20 December 2026.
  - [roads-park.jpg](roads-park.jpg): the park band with route shields, the borders, CANADA and UNITED STATES, the neighbours' names and CONTINENTAL DIVIDE.
  - [roads-logan-pass.jpg](roads-logan-pass.jpg): Logan Pass at the valley band, with Going-to-the-Sun Road named, the visitor centre and the Divide through the pass.
  - [roads-st-mary-closed.jpg](roads-st-mary-closed.jpg): the winter-closed stretch of Going-to-the-Sun Road above St. Mary Lake, with its broken casing, and the Rising Sun lodge symbol.
  - [divide-triple-divide-peak.jpg](divide-triple-divide-peak.jpg): Triple Divide Peak ringed, with arrows to the Pacific, Hudson Bay and the Gulf of Mexico and the readout line.
  - [divide-two-medicine.jpg](divide-two-medicine.jpg): Rising Wolf at the district band, with the Divide lettered, US 89 and US 2 and the Two Medicine road.
  - [roads-phone.jpg](roads-phone.jpg): the course map on a 390 px phone.

- `legend-*.jpg` show the symbol family and the map key of #286, captured with `pnpm dev` in headless Chromium on 20 December 2026.
  - [legend-logan-valley.jpg](legend-logan-valley.jpg): Logan Pass at the valley band with the key open: start, finish and range symbols on the race line, summits, the pass and a waterfall, and the key listing only what this band draws, contours every 50 m with index lines every 250 m.
  - [legend-park.jpg](legend-park.jpg): the park band with the key's borders, roads and course entries, the pins kept clear of the key.
  - [legend-flight-chart.jpg](legend-flight-chart.jpg): the flight chart with the helicopter base (H), drop pads (centre dot), pickup pads (tick), the destination's double ring and the flight entries in the key.
  - [legend-phone.jpg](legend-phone.jpg) and [legend-landscape.jpg](legend-landscape.jpg): Rising Wolf on a 390 px phone and an 800 by 390 landscape phone, the key opened by touch beside the two rows of tools.

- `skimini-*.jpg` show the track-up ski minimap of #290, captured with `pnpm dev` in headless Chromium on 20 December 2026.
  - [skimini-logan-desktop.jpg](skimini-logan-desktop.jpg): Logan Pass at 1280 by 800 approaching the first jump and forest fork, with the progress strip and the north pointer.
  - [skimini-track-up-frames.jpg](skimini-track-up-frames.jpg): still frames at 166 px, Logan Pass at 12, 45 and 80 % and Rising Wolf at 10, 50 and 85 %, with seven rivals: bends, ranges, jumps, forks by kind, tree wells and the finish ahead.
  - [skimini-compact-frames.jpg](skimini-compact-frames.jpg): the same frames on a 105 px phone map: the line, the next two features, the finish when in view and the skier.
  - [skimini-rising-wolf-phone.jpg](skimini-rising-wolf-phone.jpg) and [skimini-logan-landscape.jpg](skimini-logan-landscape.jpg): a 390 by 800 phone in a seven-rival heat and an 800 by 390 landscape phone, with touch controls.
  - [skimini-rising-wolf-replay.jpg](skimini-rising-wolf-replay.jpg): the minimap in instant replay, drawn from the tape at the playhead.

- `coursemap-*.jpg` show the course map dialog of #287 to #289, captured with `pnpm dev` in headless Chromium on 20 December 2026.
  - [coursemap-park.jpg](coursemap-park.jpg): the park as a locator map: five district badges with their course counts in place of thirteen pins, district names, and the Crown of the Continent inset with Waterton, Browning and Kalispell.
  - [coursemap-park-phone.jpg](coursemap-park-phone.jpg): the same on a 390 px phone, with all five district names and the lake names.
  - [coursemap-district-two-medicine.jpg](coursemap-district-two-medicine.jpg): Two Medicine at the district band, the bracket round its courses and the difficulty shapes (a blue square for 05, a double diamond for 13), the inset showing the view's extent.
  - [coursemap-rising-wolf-slope.jpg](coursemap-rising-wolf-slope.jpg): Rising Wolf with the Slope layer: 30 to 45 degree classes, the cased race line with chevrons, distance marks, typed forks, ranges R1 and R2 and cliff ticks near the start.
  - [coursemap-rising-wolf-profile.jpg](coursemap-rising-wolf-profile.jpg): the cross-section under the course list, scrubbed to 0.99 km, with the life zones, the treeline, slope-coloured line, forks, jumps and ranges, and the map readout naming the snow under the probe.
  - [coursemap-logan-landscape.jpg](coursemap-logan-landscape.jpg): Logan Pass on an 800 by 390 landscape phone.

- `flight-*.jpg` show the flight minimap, chart and cockpit map of #291, #292 and #293, captured with `pnpm dev` in headless Chromium on 20 December 2026.
  - [flight-minimap-taws.jpg](flight-minimap-taws.jpg): the heading-up minimap leaving West Glacier low, with amber and striped red terrain classes, range rings, the compass rim and the route to Logan Pass, before TERRAIN AHEAD.
  - [flight-cockpit.jpg](flight-cockpit.jpg): the cockpit panel, with the compass arc, bearing bug and track mark over the heading-up moving map.
  - [flight-chart-park.jpg](flight-chart-park.jpg): the flight chart at the park band, with maximum elevation figures in 20 km squares, passes with heights, the base and its height, and the route summary.
  - [flight-chart-route.jpg](flight-chart-route.jpg): the chart closer in, with height steps, the autopilot route's turn points and a leg label with distance and bearing.
  - [flight-chart-key.jpg](flight-chart-key.jpg): the chart's key with the height steps, the elevation figures, turn points and approach headings.
  - [flight-phone.jpg](flight-phone.jpg): the chart on a 390 px phone and the cockpit on an 844 by 390 landscape phone with touch controls.

- `scout-*.jpg` show the 3D scout and the in-world names of #294, captured with `pnpm dev` in headless Chromium on 20 December 2026.
  - [scout-logan-pass.jpg](scout-logan-pass.jpg): the Logan Pass scout's opening view up the fall line, the compass turned with the view, the 500 m scale bar on the ground, Hidden Lake lettered on the water, peaks with heights, the pass and the viewpoint in the maps' lettering, and plates for the start, finish and ranges only.
  - [scout-rising-wolf-drape.jpg](scout-rising-wolf-drape.jpg): Rising Wolf with the map drape on: the course map's contours and slope classes laid over the terrain.
  - [scout-phone.jpg](scout-phone.jpg): the Logan Pass scout on a 390 px phone.
  - [scout-skyline-race.jpg](scout-skyline-race.jpg): skyline names during a Logan Pass run: peaks with heights and the peak symbol, and Hidden Lake Pass with the pass symbol, as haloed text.
  - [scout-weather-panorama.jpg](scout-weather-panorama.jpg): the weather panorama at Rising Wolf, four summits with heights and distances.

- `place-*.jpg` show the place cards of #297, captured with `pnpm dev` in headless Chromium on 22 December 2026. [places.md](places.md) lists the card fields and the source of every fact, and the sources for what the course map says about the park's rock and life zones.
  - [place-loading-rising-wolf.jpg](place-loading-rising-wolf.jpg): the loading panel for Rising Wolf with the district locator map and the card: district, range, valley, drainage, side of the Divide, nearest glacier, bedrock and two facts.
  - [place-results-logan-phone.jpg](place-results-logan-phone.jpg): the card under the scores on a 390 px phone after a Logan Pass run, on the Divide.
  - [place-pause-rising-wolf.jpg](place-pause-rising-wolf.jpg): the pause menu's "Where am I" line: district, valley, height and side of the Divide.
- `track-*.jpg` show the run map of #299, drawn from the replay tape, captured the same way. The line is coloured in five speed steps; dashed arcs are jumps, pills are range results and red crosses are falls.
  - [track-results-rising-wolf.jpg](track-results-rising-wolf.jpg): the results map after a Rising Wolf heat, with its speed key, the Rivals toggle and "Save map image".
  - [track-replay-rising-wolf.jpg](track-replay-rising-wolf.jpg): the replay's map panel after a tap on the track seeked the replay to that point.
  - [track-replay-logan-phone.jpg](track-replay-logan-phone.jpg): the same panel on a 390 px phone, opened with the Map button.
  - [track-export-rising-wolf.jpg](track-export-rising-wolf.jpg): the saved map image, scaled to 900 px, with course, time, date, data credit and speed key.
- `eco-*.jpg` show the park overlays of #295 and #298 on the course map, captured with `pnpm dev` in headless Chromium on 22 December 2026.
  - [eco-zones-rising-wolf.jpg](eco-zones-rising-wolf.jpg): Rising Wolf with the Life zones layer and the key: the dotted treeline belt across the course between the alpine above and subalpine spruce and fir below, the readout naming the zone under the probe, and the course note under the description.
  - [eco-zones-lake-mcdonald.jpg](eco-zones-lake-mcdonald.jpg): the Lake McDonald district: cedar forest on the valley floor by the lake, montane and subalpine forest above it, the belt and the alpine on the Garden Wall side.
  - [eco-zones-phone.jpg](eco-zones-phone.jpg): Logan Pass with the life zones on a 390 px phone, the readout keeping to one line.
  - [eco-bedrock-two-medicine.jpg](eco-bedrock-two-medicine.jpg): the Two Medicine district with the Bedrock layer and its key: red Grinnell argillite on the ridges round the lakes, green, pale and dark families elsewhere, all clipped to rock and open ground above the trees, and the readout naming the family over rock.
  - [eco-bedrock-landscape.jpg](eco-bedrock-landscape.jpg): Many Glacier on an 800 by 390 landscape phone with the life zones and the bedrock together.
- `overthrust-*.jpg` show the Lewis Overthrust and the Purcell Sill (#298), drawn with the Bedrock layer, captured with `pnpm dev` in headless Chromium on 22 December 2026.
  - [overthrust-park.jpg](overthrust-park.jpg): the park view: the overthrust as one toothed line down the eastern front, from the border past Chief Mountain to Marias Pass, teeth to the west.
  - [overthrust-two-medicine.jpg](overthrust-two-medicine.jpg): the Two Medicine district: the overthrust dashed where covered, crossing the valley below the lake, the readout naming it, and the sill in wine along the Divide.
  - [overthrust-many-glacier.jpg](overthrust-many-glacier.jpg): Many Glacier with the key's three new rows and the Purcell Sill named by Mount Wilbur.
  - [overthrust-colour-safe-us.jpg](overthrust-colour-safe-us.jpg): the same view in US units and the colour-safe set, both features named and the readout on the sill.
  - [overthrust-phone.jpg](overthrust-phone.jpg): Many Glacier on a 390 px phone.
- `wild-*.jpg` show wildlife on the map (#296), captured with `pnpm dev` in headless Chromium on 22 December 2026 after a run on Rising Wolf.
  - [wild-guide-goat-rising-wolf.jpg](wild-guide-goat-rising-wolf.jpg): the wildlife guide's range card for the mountain goat: the Two Medicine district shaded where the game favours goat ground, the game's line and the park's line with their NPS links, and the day the goat was first seen on this course.
  - [wild-guide-golden-eagle.jpg](wild-guide-golden-eagle.jpg): the golden eagle's card, framed on the course, with its two flyby stretches, the start darker because Rising Wolf starts above 1,900 m.
  - [wild-forest-krummholz.jpg](wild-forest-krummholz.jpg): the forest guide's card for krummholz, green where the forest model plants it above the treeline belt.
  - [wild-guide-phone.jpg](wild-guide-phone.jpg): the goat's card opened on a 390 px phone, the map beside the game's line and the rest below. It starts folded to its button.
  - [wild-map-goat-cliff.jpg](wild-map-goat-cliff.jpg): the course map at the detail band on Rising Wolf: sighting diamonds by the line, two dashed goat cliffs, one named Goat cliff where the goat was seen.
  - [wild-map-sightings-phone.jpg](wild-map-sightings-phone.jpg): the top of Rising Wolf on a phone with the sightings and the readout.

- `quality-*.jpg` show the units, colour and access settings of #300, captured with `pnpm dev` in headless Chromium on 22 December 2026.
  - [quality-colour-safe-us.jpg](quality-colour-safe-us.jpg): Rising Wolf in US units and UTM coordinates with the colour-safe slope classes, striped over 40 and 45 degrees, 80 ft contours and the key.
  - [quality-keyboard-focus.jpg](quality-keyboard-focus.jpg): the same course with the colour-safe life zones, a feature in keyboard focus and the map's focus ring.
  - [quality-chart-us.jpg](quality-chart-us.jpg): the flight chart in US units, with maximum elevation figures in hundreds of feet.
  - [quality-phone.jpg](quality-phone.jpg) and [quality-landscape-us.jpg](quality-landscape-us.jpg): Logan Pass on a 390 px phone and an 800 by 390 landscape phone, the scale bar clear of the course and the readout clear of the tools.

[credits.md](credits.md) lists the source, date and licence of every map layer.

[style.md](style.md) is the map style guide: palette, type classes, scale bands and layer order.

[indigenous-names-draft.md](indigenous-names-draft.md) is an unreviewed draft list of Indigenous place names for issue #284. No name in it is approved or used by the game.

The game does not load anything in this folder.
