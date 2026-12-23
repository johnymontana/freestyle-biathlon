# Report: what a struck tree could look like

## 1. Outcome
Both looks are drawn in the real game and photographed. The pictures are pushed.

How far each look can be told (last distance where both trees were right, to the first where one failed):

| Look | Desktop | Phone 390 | Phone 360 |
| --- | --- | --- | --- |
| Natural | 40-60 m (blind) | 40-60 m (blind) | 40-60 m (by the measure) |
| Patrol | 60-80 m (blind) | 60-80 m (blind) | 60-80 m (by the measure) |
| Both | 60-80 m (blind) | 60-80 m (blind) | 60-80 m (by the measure) |

- **(a) natural holds to 40 m:** yes on desktop and phone 390 (blind), and on phone 360 by the measure only.
- **(b) patrol holds to 80 m:** no, on no device. At 80 m it was seen on the open pine (1669 m) and not on the spruce (1382 m), which stands behind a crest and another tree. It holds to 60 m.
- So the riders' reach should be at most 40 m with natural and 60 m with patrol or both.
- These are a model's eyes on still frames from software rendering, two trees a cell. A person must confirm them.

Branch `claude/relate-marks-look`, head `27188f0aa3070b68770b5827702fc532b8a00dae`, on BASE `53fa118`. Three commits: 1ac2e12 code; the main sheets and blind test; 27188f0 the rest and one fix.

## 2. Pictures (`captures/marks-look/`: 32 images, 21.8 MB with the data files, none over 1.5 MB, all JPEG quality 85+)
- `README.md`: what each file shows, in plain words.
- `sheet-desktop`, `sheet-phone390`, `sheet-phone360` (.jpg): the three main sheets. 1382 m spruce, default graphics, four looks by 15/25/40/60/80 m.
- `sheet-<device>-1669.jpg` (3): the same for the pine. **Use these for 60 and 80 m**, because in the main sheets a nearer, unmarked spruce hides most of the marked tree there.
- `sheet-desktop-flat-light.jpg`, `sheet-phone390-flat-light.jpg`: snowfall and grey light, 25/40/60 m.
- `sheet-<device>-lowest.jpg` (3): lowest graphics, 1382 m.
- `approach-<device>.jpg` (3) and `motion.html`: the last 80 m, 14 moments 0.2 s apart, played at real size.
- `frame-<desktop|phone390>-<25m|40m|60m>-<none|natural|patrol>.jpg` (18): whole screens. 25 and 40 m show the spruce, 60 m the pine.
- `blind.json`: every blind answer beside the truth. `results.json`: every number, with seed, place, camera distance, canvas and weather.

**To play with live marks:** build the branch, run `pnpm preview`, open `?relate=1&graphs=debug&marks=natural&rivals=7&run=13` (or `patrol`, `both`, `none`). The graph panel opens by itself; F3 closes it.

## 3. Measurements
All on Rising Wolf, tuning seeds only, one rival, software WebGL.

**Freeze proof [run]:** all 69 stops gave a byte-identical unmarked PNG before and after the marked ones.

**Blind test [run]:** 79 frames, 64 main and 15 decoys. Seeds 2-6, with 10 where a stop was not usable. Shown at 1600x900 (desktop) and 585x1266 (phone). Scores were the same on both devices:

| Look | 25 m | 40 m | 60 m | 80 m |
| --- | --- | --- | --- | --- |
| Natural | 2/2 | 2/2 | 1/2 | 0/2 |
| Patrol | 2/2 | 2/2 | 2/2 | 1/2 |
| Both | 2/2 | 2/2 | 2/2 | 1/2 |

- False alarms: 0 of 16 unmarked frames.
- Decoys: 9 of 15 right, and none answered with the usual tree. Missed: natural at 31 m (I saw boughs but could not name the tree), 65, 66 and 81 m; both at 88 m; **patrol at 53 m on the phone** (tree at 1410 m; I did not find out what hid it).
- Weak points: I drew the marks and knew the two trees, the mini-map prints the player's distance, and stops of one heat share scenery.

**Changed pixels** (over 16 of 255, in CSS pixels; natural / patrol). Counts at 8 and 32 are in `results.json`.

| Tree, distance | Desktop | Phone 390 | Phone 360 |
| --- | --- | --- | --- |
| 1382, 25 m | 6226 / 893 | 4326 / 636 | 3703 / 548 |
| 1382, 40 m | 2348 / 374 | 1664 / 274 | 1428 / 239 |
| 1382, 60 m (mostly hidden) | 147 / 5 | 91 / 4 | 84 / 2 |
| 1382, 80 m | 87 / 0 | 69 / 0 | 55 / 0 |
| 1669, 25 m | 6933 / 909 | 4814 / 628 | 4119 / 534 |
| 1669, 40 m | 2780 / 379 | 2008 / 275 | 1736 / 235 |
| 1669, 60 m | 1519 / 196 | 1086 / 144 | 932 / 126 |
| 1669, 80 m | 237 / 104 | 335 / 84 | 282 / 71 |

- **Threshold, rough:** natural was found at about 1,090 px and lost at about 335. Patrol was found at 84 and lost at 0-5. The blind frames came from other heats, so this sets like stops side by side, not the same frames.
- Phone 360 falls between those bounds at 60 m for natural (932) and at 80 m for patrol (71), so both are undecided there.
- Lowest graphics: the same ranges by the measure.
- **Crown contrast:** the tint drops lightness by about 9-10 L* up to 40 m. Against neighbouring trees the ratio was only -1.0 to -4.7, and an unmarked tree already reached -3.0. Often fewer than two neighbours could be measured. The ratio did not predict what I could find: darkness alone is close to what trees differ by, and the boughs help.
- **Patrol marker size:** 31x36 px at 40 m, 24x26 at 60 m and 18x18 at 80 m on desktop; 15x16 at 80 m on phone 390.
- **Patrol colour against what lies behind it:** deltaE 28-37 in normal vision and 27-37 with tritanopia, but 13-31 with protanopia and 10-20 with deuteranopia. Colour alone is not enough; the X shape and dark bands must carry it.
- **`#ff2fa8` against course colours** (normal/protan/deutan/tritan): orange 35/48/34/8, cyan 74/31/19/87, navy 50/28/45/54, lime 88/65/43/52, blue 44/6/26/68, rider 06's violet 16/8/21/13, snow 39/36/20/36.

**What hides the tree:** the skier covers 0-2% of the crown at these stops. On desktop the fork sign covers up to 13% at 15 m. A banner can cover it briefly. The main cause is other trees and the crest: in the approach heat the spruce comes clear of the nearer one only at about 42 m, about 1.4 s before impact at 29 m/s.

**In motion:** in the strips, both looks stay plain once the tree is clear. Neither depends on a frozen frame there, as far as single frames at five a second can show.

**Survey claims:** boughs and a darker crown plain at 15-25 m and visible at 40 m: confirmed. Not found at 80 m: confirmed. At 60 m on a phone it was found on one tree of two. I did not test a scar in the bark.

## 4. Costs
- **Bytes (Brotli):** boughs 1,003; patrol 1,003; shared handle 1,169; `debug.js` +129. **`pnpm size` fails:** all JS 582.0 of 581.6 KiB (BASE 578.7). The other three lines pass. The forest hook adds under 0.1 KiB.
- **Draw calls:** +1 a look, +2 for both. One marked tree adds 968 triangles (natural, 22 bough instances) or 92 (patrol, one instance).
- **Frame time** (both looks, 960x540, setting 1, 105 frames a case; indicative only): 0 trees 1033 ms median / 1203 p95; 10 trees 1042 / 1156; 40 trees 1048 / 1222. No difference beyond the noise.
- **`show()` is slow:** 0.1 ms for 0 trees, **77 ms for 10, 321 ms for 40**, about 8 ms a tree. It casts a ray for every bough and redoes the whole set at each new strike. In play that is a visible hitch.

## 5. Changes outside the lane, and proof that marks-off is unchanged
- Open pull requests checked: #432, #409, #408. None changes `src/forest.js`.
- `src/forest.js`, +12/-1: the returned object gets a name, plus `woods.shade` behind the `__RELATE__` guard. Nothing else outside the lane.
- `tests/distribution.test.js`: three chunk names with a comment, and `strike-marks|mark-boughs|mark-patrol` in the pattern. Nothing loosened.
- **Without `?relate=1`, BASE against head:** 0 differing pixels at starts 48, 64 (trees in view, d 1112) and 72. Start 40 is no use as proof: BASE differs from itself by 101 pixels there, and head from BASE by 90.
- **`bench.mjs --gate`:** passes on both, with equal calls, triangles, programs and textures.
- **`Glacier-Rush.html`:** holds none of the strings I searched for.
- **`pnpm test`:** 2,007 tests, 2,002 passed, 3 failed, 1 skipped, 1 todo. The three were my fault (`debug.js` read `location`, which Node lacks). I fixed the code and re-ran `graph-layout`, `strike-marks`, `distribution` and `provenance`: 26 passed, 0 failed. **I did not repeat the full suite after that one-line fix.**
- `format:check`, `build`, `offline`: pass.
- **Live check [run]:** seed 3, seven rivals, look `both`: 16 strikes, every one within 0.29 m of its tree, no page errors.

## 6. For the builder of the real feature
- **Keep:** `show(whole set)`, matching by nearest tree within 1.5 m, seeds from the tree's index, the tint hook, one mesh a look.
- **Redo:** cache each tree's placement so a strike costs one tree at most. Bough shape: close up they still look a little like ferns. Neither look casts a shadow.
- **Snow on the tree:** the tint turns it grey, not absent. At 0.45 the tree reads as dark and shaken; 0.3 looked scorched and 0.6 was hard to tell from its neighbours at 40 m. Truly bare needs the shader to swap the snow parts (`vMapUv.y` below -1.5, and the `coat` mix) for needle colour, and a second picture for distant trees.
- **Hook:** `woodland.shade` can stay in `src/forest.js`. Following strikes should move from the debug tool to where the field is stepped.
- **Replay [read]:** nothing updates the marks, so a replay shows the last set drawn throughout. Strikes after the player finishes are not drawn either [run]. A tape needs strike times, then `show(those at or before t)`.
- **Surprises:** the pilot nearly always takes the shortcut before 1669 m, and trees hide each other more than distance does. A reach rule without line of sight would let riders read marks no player can see.

## 7. Recommendation (opinion)
**Choose (a) natural, with a reach of 40 m.** It looks like damage, fits the world and holds to its distance. Patrol does not deliver the 80 m that was its reason. It would also appear the instant someone falls, which no patrol could do, and a bright pink X can read as something to ski to. If the maintainer wants more warning than 40 m, take **both** at 60 m rather than patrol alone.

## 8. What a person must still look at
- The three main sheets and the 1669 m sheets, then `motion.html`, on a real phone.
- Whether natural reads as "someone hit this" or just as another kind of tree.
- Whether the pink X invites or warns.

## 9. Decisions, cuts, not verified
- **Player moved:** for the 1669 m stops the script moved the player 7 cm sideways just before the fork so the shortcut was not taken. Logged in `results.json`.
- **Cut:** one phone decoy (no other tree in view); blind frames at 50 and 70 m (no gap was wider than 20 m); phone 360 flat light was taken but not published.
- **Other choices:** Python (numpy, Pillow) measures and draws the sheets. I used the machine's Chromium, not Playwright's pinned one. Captures ran two browsers at once; timed work ran alone. Still frames lack the skier's snow spray; the approach has it.
- **Not verified:** real phones and graphics cards, a person's eye at speed, other courses, other kinds of tree beyond spruce, pine and fir, sun or dusk light, seven rivals in view, and the survey's race figures.
