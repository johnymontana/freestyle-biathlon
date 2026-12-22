# Place cards: fields, facts and sources

The place cards (#297) tell players where each course lies. The data is in [`src/carto/places.js`](../../src/carto/places.js) and [`tests/places.test.js`](../../tests/places.test.js) checks it. The maintainer reviews the text.

## Fields

| Field             | How it is filled                                                                                                                                                                                                                                                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| District          | The course's `region` (`src/carto/districts.js`).                                                                                                                                                                                                                                                                                  |
| Range             | Hand-written: Lewis or Livingston Range, from the NPS description of the two ranges (`geology`).                                                                                                                                                                                                                                   |
| Valley            | Hand-written. It names a GNIS feature (`feature` in `PLACES`) that the test finds in the park pack gazetteer.                                                                                                                                                                                                                      |
| Drains to, Divide | Derived from the park pack watershed mask at every course point (`watershed`). A line with more than a tenth of its points on each side of the Continental Divide is "on the Divide".                                                                                                                                              |
| Ice               | Derived: the named glacier whose 2015 margin lies nearest the line (`glaciers`).                                                                                                                                                                                                                                                   |
| Bedrock           | Derived from the scenery `stone` layer, the family most common under the line, or within 1 km where the line has none (only Bowman Lake). The families group units of the NPS Geologic Resources Inventory map (see `scripts/scenery-winter.mjs`). The test reads `src/assets/scenery/<region>-stone.bin` and checks every course. |
| Facts             | Hand-written, one short sentence each, with a source key below. Figures quoted from the park pack are checked by the test.                                                                                                                                                                                                         |

No live claims (today's snow, weather or road status) and no name origins. Name origins wait for the decision on #284.

## Sources

| Key         | Source                                                                                                                                                                                                                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gtsr`      | National Park Service, [Going-to-the-Sun Road General Info](https://www.nps.gov/glac/planyourvisit/gtsrinfo.htm): Logan Pass, 6,646 ft (2,026 m), is the road's highest point.                                                                                                                |
| `geology`   | National Park Service, [Geologic Formations](https://www.nps.gov/glac/learn/nature/geologicformations.htm): "Two mountain ranges, the Livingston Range and the more easterly Lewis Range"; an inland sea about 1,500 million years ago; the rocks slid 50 miles (80 km) east along the fault. |
| `lakesNps`  | National Park Service, [Lakes and Ponds](https://www.nps.gov/glac/learn/nature/lakesandponds.htm): Lake McDonald is the park's largest lake. The pack's lake polygons agree (it has the largest area).                                                                                        |
| `peaks`     | NPS Glacier National Park GIS, peaks and heights (GlacierPeaks), in the park pack (`docs/assets.md#park-vector-pack`). Heights in metres, rounded.                                                                                                                                            |
| `lakes`     | NPS Glacier National Park GIS, lake polygons (GlacierLakes), in the park pack. Areas in hectares, rounded.                                                                                                                                                                                    |
| `glaciers`  | Fagre, D.B., McKeon, L.A., Dick, K.A., and Fountain, A.G., 2017, [Glacier margin time series](https://doi.org/10.5066/F7P26WB1) of the named glaciers of Glacier National Park: area change 1966 to 2015, rounded to whole percent.                                                           |
| `watershed` | USGS Watershed Boundary Dataset and National Hydrography Dataset, as the park pack's watershed mask (#283).                                                                                                                                                                                   |

## Facts by course

| Run | Course          | Facts (source)                                                                                                                                        |
| --- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | Logan Pass      | Logan Pass, 2,026 m, is the highest point on Going-to-the-Sun Road (`gtsr`). Snow on this line melts toward the Pacific and Hudson Bay (`watershed`). |
| 02  | Hidden Lake     | Hidden Lake covers about 110 hectares and drains to the Pacific (`lakes`, `watershed`). Clements Mountain rises to 2,670 m (`peaks`).                 |
| 03  | Reynolds Creek  | Meltwater runs east to Hudson Bay (`watershed`). Piegan Glacier lost 13% of its area, 1966 to 2015 (`glaciers`).                                      |
| 04  | Many Glacier    | Grinnell Point, 2,317 m, rises over Swiftcurrent Lake (`peaks`). Swiftcurrent Glacier lost 23% (`glaciers`).                                          |
| 05  | Two Medicine    | Two Medicine Lake drains to the Gulf of Mexico (`watershed`). Sinopah Mountain, 2,521 m (`peaks`).                                                    |
| 06  | Bowman Lake     | Bowman Lake covers about 700 hectares (`lakes`). The Livingston Range lies west of the Lewis Range (`geology`).                                       |
| 07  | Lake McDonald   | Lake McDonald is the largest lake in the park (`lakesNps`). Sperry Glacier lost 40% (`glaciers`).                                                     |
| 08  | Piegan Shoulder | Piegan Mountain, 2,810 m (`peaks`). Piegan Glacier lost 13% (`glaciers`).                                                                             |
| 09  | Numa Woods      | Numa Peak, 2,655 m (`peaks`). Baby Glacier lost 36% (`glaciers`).                                                                                     |
| 10  | Josephine Bowl  | Lake Josephine covers about 53 hectares (`lakes`). Grinnell Glacier lost 45% (`glaciers`).                                                            |
| 11  | Garden Wall     | Bishops Cap, 2,782 m (`peaks`). The layered rock formed in an inland sea about 1.5 billion years ago (`geology`).                                     |
| 12  | Mount Brown     | Mount Brown, 2,611 m (`peaks`). The rock slid some 80 km east along a fault (`geology`).                                                              |
| 13  | Rising Wolf     | Rising Wolf Mountain, 2,900 m (`peaks`). Snow on this face melts toward the Gulf of Mexico (`watershed`).                                             |

## Flight callouts

During a tour the flight display shows one line when the helicopter crosses the Continental Divide (from the watershed mask), comes within 1.2 km of a GNIS valley point, or passes within 1.5 km of a named glacier (2015 margin) or one of the larger named lakes. Each is said once a tour, at most one every 40 seconds, never near a landing site, while slowing, parked or under a warning, and not with Names off. A new tour starts them again; resuming a saved tour after a reload does too.
