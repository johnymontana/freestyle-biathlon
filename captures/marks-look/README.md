# Pictures for choosing the mark on a struck tree

This folder is for the choice only. It exists on the prototype branch and is left behind when the work is ported, because captures stay out of Git on `main`.

## The question

When a skier hits a tree, the tree could carry a mark that others can see and steer round. The pictures compare two looks, and both together, on the course Rising Wolf:

- **No mark**: the tree as it is today.
- **Natural**: the tree turns darker, as if its snow were shaken off, and broken boughs lie on the snow around it.
- **Patrol**: two crossed poles with pink and black bands and a pink ribbon, planted just uphill of the tree, as a ski patrol might leave.
- **Both**: the two together.

The distance on each picture is how far the skier in orange still is from the tree. The camera is 4 to 5 m further back.

## Look at these first

- `sheet-desktop.jpg`: a desktop window of 1280 by 720.
- `sheet-phone390.jpg`: a phone of 390 by 844.
- `sheet-phone360.jpg`: a phone of 360 by 780.

Each shows a spruce near the left edge of the run (1382 m down the course). Rows are the four looks, columns are 15, 25, 40, 60 and 80 m. All four pictures in a column are the same frozen moment. They show the light the game has there and the graphics setting a new player gets.

At 60 and 80 m a nearer spruce, which is never marked, stands in front and hides most of the marked tree. That is what a skier on this line sees, but it says little about the looks themselves. For those two distances look at the second tree, in the files ending in `-1669`.

A yellow banner such as "GATE ×2" may be in one row and gone from the next. It is the game's own message running out, not part of a look.

## Then these

- `sheet-desktop-1669.jpg`, `sheet-phone390-1669.jpg`, `sheet-phone360-1669.jpg`: the same looks on a second tree, a tall pine in the middle of the run (1669 m down the course). At 80 m the skier passes under another tree, so the marked pine is small and far off beside it.
- `sheet-desktop-flat-light.jpg`, `sheet-phone390-flat-light.jpg`: the first tree in snowfall and grey light, at 25, 40 and 60 m.
- `sheet-desktop-lowest.jpg`, `sheet-phone390-lowest.jpg`, `sheet-phone360-lowest.jpg`: the first tree with the graphics set to the lowest level, "Battery saver".
- `motion.html`: open it in a browser, with the three `approach-` pictures beside it. It plays the last 80 m to the first tree at five pictures a second and at real size, all four looks together.
- `approach-desktop.jpg`, `approach-phone390.jpg`, `approach-phone360.jpg`: the same approach as strips. Rows are no mark, natural, patrol, both. Time runs to the right, one picture every fifth of a second.
- `frame-<device>-<distance>m-<look>.jpg`: whole screens as a player sees them. The ones at 25 and 40 m show the spruce at 1382 m, the ones at 60 m the pine at 1669 m.
- `results.json`: every number measured, with the heat's seed, the place, the camera's distance, the picture size and the weather.

## The blind test

The author of the marks (an AI model) looked once at 79 whole screens from other races, in shuffled order, without knowing which carried a mark. `blind.json` holds every answer beside the truth. Right answers out of two trees at each distance, the same on desktop and phone 390:

| Look    | 25 m   | 40 m   | 60 m   | 80 m   |
| ------- | ------ | ------ | ------ | ------ |
| Natural | 2 of 2 | 2 of 2 | 1 of 2 | 0 of 2 |
| Patrol  | 2 of 2 | 2 of 2 | 2 of 2 | 1 of 2 |
| Both    | 2 of 2 | 2 of 2 | 2 of 2 | 1 of 2 |

On 16 screens without a mark there was no false alarm. These were still pictures and a computer model's eye. A person skiing at speed may do worse.
