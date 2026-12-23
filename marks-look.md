# Job: what a struck tree could look like (prototype for work 7)

Read `common.md` first. You are a **builder of a prototype**: you draw three looks in the real game,
photograph them, measure how far each can be told, and report. Nothing you push is merged as it is.

- **Your checkout:** branch `claude/relate-decisions` (pull request #432) at the commit your prompt
  names, `53fa118` or later. **Your branch:** `claude/relate-marks-look`. If it does not exist:
  `git fetch origin claude/relate-decisions`, then
  `git switch -c claude/relate-marks-look <commit>`. Note `git rev-parse HEAD` as **BASE**.
- **Beside this file:** `work7-survey.md`, the survey of the whole work. It is a claim nobody has
  checked, and its prototype is lost. Sections 3 and 4 (pieces A and B) bear on you. Where it and this
  brief differ, this brief was checked against the code at `53fa118`.
- Lines marked **(claim)** were not checked. Code marked **not run** was written from reading only.
- Another worker measures what reading marks is worth in races. You race nothing for evidence.

## 1. Why

A rival with `?relate=1` keeps a private graph and goes round trees it hit or saw hit. It could also
read a **mark** left on a struck tree by someone it never saw. That is built as an option
(`knows: 'marks'` in `src/relate/minds.js`), and it is off, because nothing draws a mark. The
maintainer's decision 15: it is switched on when the mark is drawn, and measured again then.

A rider may read a mark only as far as a player can see it. The survey raced this on Rising Wolf (30
drawn frames a second, 48 pairs of heats on tuning seeds; **(claim)**). Falls a heat against riders
that learn by sight alone:

| Mark read up to | Falls | 95% interval |
| --- | --- | --- |
| 80 m | -2.50 | [-3.13, -1.88] |
| 40 m | -1.79 | [-2.48, -1.13] |
| 25 m | -0.54 | [-1.21, 0.15] |

At 40 m under rules 2 alone it was -0.92 [-1.79, 0.08]. An experiment with a JavaScript model of the graph
(commit `fa322f1`, Rising Wolf, 30 frames, seeds 1 to 100, both rules) points the same way: against
riders that learn of no tree, sight saved 0.98 to 1.12 falls a heat and marks to 80 m saved 3.15.

So the look decides how much the feature is worth. The maintainer must choose:

- **(a) natural:** shed snow and broken boughs, read to about 40 m;
- **(b) patrol:** a bright marker, perhaps readable at 80 m.

**Your job is to give them pictures they can decide from, and a measured distance for each look.**
Also tell the later builder what each costs to draw.

The survey saw, on one 7.6 m spruce, in still frames at the lowest graphics setting **(claim)**: a scar
in the bark is invisible at 15 m, because the boughs reach the snow and the trunk stands in a hollow; a
darker crown with broken boughs is plain at 15 and 25 m, visible at 40 m, hard at 60 m on a desktop
and not found on a phone, and not found at 80 m. Test this. Do not assume it.

## 2. How trees are drawn (checked)

- **The trees a rider can hit** are `course.snow.trees`, made by `islands` in `src/snowpack.js`. Each has
  `d` (metres down the course), `x` (metres across), `h`, `type`, `variant`, `tint`, `trunk` (half-width
  for a hit), `radius` (of the hollow), and `line`: `null` on the piste, or the fork it stands in.
- **`forest()` in `src/forest.js`** copies them (`plants.push({ ...t })`), so changing `course.snow.trees`
  later does nothing. They carry `hazard: true` and are never thinned out.
- **The tint exists.** `add()` writes `(p.tint, p.wind, blue)` as the instance colour. The shaders in
  `src/woodland-material.js` multiply the tree's whole colour by the first channel
  (`instanceColor.rrr`). It is 0.9 to 1.1 for these trees. It darkens needles, bark **and snow**
  alike: the snow turns grey, it does not vanish. Judge whether that reads as "shed snow".
- **All three representations of a tree carry it.** On Rising Wolf the near model gives way to the
  middle model at 23 to 30 m, and that to the flat picture (`distantTrees`, atlas `stands.webp`) at 69
  to 94 m, cross-fading over 5 m and 14 m either side. Both trees below are in a cross-fade at 25 and at
  80 m. Look for a jump in brightness there. The background groves (`distantStands`) hold no tree a
  rider can hit.
- `p.near` and `p.mid` are computed from `p.tint` once, at the start: a later change does not move them.
- `update()` returns early when the player has moved less than 0.3 m, so a tint changed in between
  does not show until `last` is reset. A reset also redoes every tree's level of detail.
- **The hollow:** the snow sinks 1.14 m at the trunk on Rising Wolf and rises to a small collar 2.7
  to 3.0 m from it (0.92 of `radius`). Boughs 1 to 3 m uphill of the trunk, as the survey
  suggests, would lie **in** the hollow, partly hidden by its lip. Try the lip and the snow just uphill
  of it too, about 3 to 5 m from the trunk.
- **Uphill** is towards smaller `d`. A place at `(d, x)` in the world: `p = course.at(d)`, then
  `(p.x - p.dz * x, y, p.z + p.dx * x)`. For `y`, start from
  `p.y + snowHeight(course, p, x, d) + course.snow.sample(d, x).height`, as `src/relate/snow-markers.js` does. Better, ask the drawn snow
  with `world.contact(d, point)?.point.y`, which casts a ray down from 6 m above the point.

**From a strike to its tree.** A strike is a heat event of kind `tree` in `heat.events`. It holds `d`,
`ax` (metres from the middle of the piste) and `line` (-1 on the piste). It need
not have brought the rider down: riders learn from every strike. They read marks on the piste only, so
take events with `line === -1` and trees with `line === null`. The rider's `d` can be up to
one race step past the trunk; the survey found every one of 3,017 strikes within 0.81 m along and
0.14 m of the trunk's edge **(claim)**. Trees on the piste stand at least 13 m apart (6 m from one in a
fork), so the nearest within 1.5 m along is the tree. Report a strike with no match.

**Trees to use, on Rising Wolf (`?run=13`).** It has 32 such trees, 26 on the piste. Riders fall at
these three most: share of tree falls in the frozen policy's heats under rules 2 / rules 3, seeds 1 to
100, eight riders (counted by where riders fell, so approximate).

| Tree at `d` | `x` | Kind, height | Share | Seen how |
| --- | --- | --- | --- | --- |
| 1669 m | 0.29 | lodgepole pine, 11.5 m | 27% / 28% | dead ahead; the player's own skier may cover it, and so may the 11.5 m spruce at 1654 m, `x` 3.01. A shortcut rejoins at 1646 m |
| 1382 m | -7.76 | spruce, 9.0 m | 27% / 32% | left of the piste; riders come out of a range at 1227 m, so at 80 and 60 m the player may still be slow |
| 1129 m | -4.92 | fir, 9.1 m | 16% / 19% | left of the middle |

Use **1382 and 1669 for everything**. Use **1129 to choose shades and shapes**, so that you have not
studied the other two before the blind test, and where section 6 needs a third.

## 3. The looks

Each look is a small module the prototype can switch:

- **`natural`:** the crown darkened by the tint, plus broken boughs on the snow uphill, as **one**
  instanced mesh for all trees. Try at least three shades and say why you kept one. Darken so that
  the tree looks shaken bare, not burnt. If grey snow spoils it, say so, and say what a true
  "no snow" would need in the shader. Do not change the shader in this job unless the tint fails
  outright.
- **`patrol`:** what a ski patrol would plant, just uphill of the hollow, as one or two instanced
  meshes. Start from **two crossed poles with dark and bright bands and a short ribbon**: nothing else
  on the course is an X. It is scenery only: a rider passes through it.
- **`both`:** the two together.

**Colour of the patrol marker.** It must not be taken for course furniture. In use today
(`src/world.js`): orange `0xff5018` (piste gates here, natural jumps, fences, range boards), cyan
`0x29e4ff` (fork gates and posts, crystals), navy `0x0a2040` and lime `0xdbff19` (pennants, finish,
signs), blue `0x1c75cc` (edge flags on the gentler courses). Riders' jackets in `src/rivals/cast.js`
cover most hues; rider 06 wears violet `#c03ad8`. The game's Colour-safe setting recolours maps and
range panels, not the scene, so one marker must serve everybody.

`tests/cvd.js` simulates colour-blind vision (`lab([r, g, b], vision)` with `normal`, `protan`, `deutan`
or `tritan`; `deltaE(labA, labB)`; this brief treats below about 20 as easily confused). Checked with
it: **no hue is safe on its own.** Magenta `#ff2fa8` differs by 73 or more from the cyans and by 35 from
orange in normal vision, but by only 19 from cyan with deuteranopia, 6 from the edge flags' blue with
protanopia and 8 from orange with tritanopia. It is also close to rider 06's violet: 16 in normal
vision, 8 with protanopia. Yellow (`#ffd400`) falls to 5 against lime, and red (`#ff2020`) to 3 against
orange, both with deuteranopia. So magenta with near-black bands is a fair start, and **shape and
light-dark pattern must carry the meaning**. Print the table for the colour you keep, against that list
and the snow.

**Rules for all looks**

- **The interface is `show(trees)`: the complete set of struck trees to show now, never "add one".**
  `show([])` restores the scene exactly. This lets a replay seek both ways later.
- Same trees in, same picture out: any scatter of the boughs comes from the tree (its index in
  `course.snow.trees`), never from `Math.random` or from the order of calls. `randomFrom` in
  `src/botany.js` gives nearly equal first numbers for neighbouring seeds; use the exported
  `riderSeed` of `src/heat.js` to make a seed.
- It changes nothing in a race, no collision, no map and no replay tape.

## 4. Where the code goes

**New files under `src/relate/`:** `strike-marks.js` (matching, `show`, choosing a look, disposal) and
one file a look (for example `mark-boughs.js`, `mark-patrol.js`), each reached by a dynamic `import()`
so that it is a chunk of its own and its bytes can be read off. Use `src/relate/snow-markers.js` as the
model for an instanced mesh in `world.raceObjects`: `frustumCulled = false`, shader compiled before it is
needed, everything disposed.

**The way in, without touching `src/main.js`.** `src/main.js` hands `world`, `run` and the field to
`raceDebug` in `src/relate/debug.js` when the page has `?relate=1` and a debug flag. So add there, after
its first `if (signal.aborted) return null`, a parameter `marks` (**not run**):

```js
const look = new URLSearchParams(location.search).get('marks')
const marks = look ? (await import('./strike-marks.js')).strikeMarks({ world, run, look }) : null
```

- The page is then `?relate=1&graphs=debug&marks=natural&rivals=7&run=13` (or `patrol`, `both`,
  `none`). `none` makes the handle and draws nothing.
- Check `signal.aborted` again after the `await`, and dispose with the rest.
- In the object it returns, make `marks?.follow()` the **first** line of `frame()`. That function
  leaves early while the graph view is closed. `follow()` turns the heat's strikes so far into the
  set and calls `show` when it changed. Then a person can play with live marks.
- Put a handle on `window` (`window.glacierMarks = { world, run, look, show, hold }`) from
  `strike-marks.js` only. `hold` stops `follow()`, so that a script decides what shows.
- Marks during a replay are not needed: say in the report what a replay shows.

**One hook outside `src/relate`,** in `src/forest.js`, because its copies of the trees are private. Keep
it to this size (**not run**): give the returned object a name, and before returning it

```js
// Relate's web build only: draws exactly these trees, struck so far, at `shade` of their light.
if (typeof __RELATE__ !== 'undefined' && __RELATE__)
  woods.shade = (struck, shade) => {
    for (const p of plants) {
      if (!p.hazard) continue
      p.light ??= p.tint
      p.tint = p.light * (struck.some((t) => t.d === p.d && t.x === p.x) ? shade : 1)
    }
    last.set(Infinity, 0, 0)
  }
```

It is reached as `world.woodland.shade`. The guard is the one `src/world.js` uses for the same purpose;
`scripts/offline.mjs` defines `__RELATE__` as false, so the hook drops out of `Glacier-Rush.html`.

**Do not touch** `src/main.js`, `src/replay-ui.js`, `src/replay.js`, `src/replay/`, `vite.config.js`,
`src/world.js`, `scripts/size-budget.json`, `scripts/frame-baseline.json`, any golden file, `docs/adr/`,
or the way riders perceive or decide. Before you edit `src/forest.js`, list what open pull requests
change:

```sh
R=repos/johnymontana/freestyle-biathlon
for n in $(gh api "$R/pulls?state=open&per_page=50" --jq '.[].number'); do
  echo "== $n"; gh api --paginate "$R/pulls/$n/files?per_page=100" --jq '.[].filename'
done
```

On 2026-12-23 three were open: #432 (your base), #408 and #409. Outside this lane's folders the last
two change `CONTRIBUTING.md`, `src/main.js` and `vite.config.js`, and #409 also the replay files and the
size budget. None changed `src/forest.js`. If one does now, do not edit it: build `patrol` alone, and say
so in the first line of your report.

**`tests/distribution.test.js`** lists every lazy chunk by name, so your new chunks make its first big
test fail. Add their names to that list with a comment, and to the pattern
`/\/relate\/(debug|graph-overlay|...)\.js$/` in the test "Relate is compiled into the web build and out
of the offline file". Those two additions are the only change to that file. Extending a list of names
that is meant to be complete is not loosening it. #408 and #409 change this test too. It is one of the
lane's tests and your branch is never merged, so that is no reason to stop. List the lines you added.

## 5. The camera at a known distance

**Use the hooks of `src/e2e.js`.** With `?e2e` the page draws but never steps the race. A script steps it
through `window.__rush.advance(seconds, { pilot: true })`, where the rival policy drives the player.
`tests/e2e/smoke.e2e.js` shows the server, the browser flags for software WebGL and the start. Write
your script as `scripts/relate/marks-look.mjs`. (`/scripts/nature.html` has no course and `?bench=` no
Relate.)

**Distance** means what the riders' rule means: the tree's `d` minus the player's `d`. The camera stands
about 4 to 5 m further back. Put both numbers in the results.

The page: `?relate=1&graphs=debug&marks=none&e2e&run=13&rivals=1&seed=1`. One rival keeps the view
clear, and the pilot needs a heat. `seed` is the heat's seed: **use 1 to 100 only**. Then (**not run**):

1. Before loading, store the settings, as the tests do:
   `localStorage['glacier.controls.v1'] = JSON.stringify({ quality: Q, adaptive: false })`.
2. Click `#start`. Wait until `window.__rush?.state()?.phase === 'count'` and `window.glacierMarks`
   exists. If the handle is missing, the minds failed to open: read the console. Call `hold` at once, so
   that real strikes do not change the set, and load all looks now.
3. Set `world.render` to a function that does nothing. In one `page.evaluate`, call
   `advance(1 / 90, { pilot: true })` (one race step) until `run.race.d >= tree.d - D`. Between stops the
   page yields and minds may answer, so two runs of the script need not match exactly. That is why
   all looks at a stop are taken before moving on.
4. Check that the player is skiing on the piste: in `run.race`, `phase === 'ski'`, and `line`, `down` and
   `air` all `null` or undefined; and `world.raceCamera.active` false (no look-back or trick shot). The
   pilot may take the shortcut before 1669 m or fall. If so take the next seed, and record it.
5. **Freeze the scene.** The game's own loop calls `world.render` with a running clock, so wind and snow
   would move. Keep the real method (`const real = world.render.bind(world)`), leave the empty function in
   its place, set `const T = world.lastTime`, and draw only by calling `real(T)` yourself: with the same
   `T`, time inside the scene stands still, and the slow renderer draws nothing you did not ask for.
   Before the first draw at a stop call `world.felt().cut()` (the chase camera swings on a jump between
   frames) and **`show([])`, which must rebuild the trees even when nothing was shown**: otherwise the
   first picture keeps an older level of detail and the proof below fails. Then draw twice.
   In the approach, add 0.2 to `T` at each step and call `cut()` each time. Pictures at the stops lack the
   skier's snow spray, which needs drawn frames less than 0.24 s apart; the approach has it. Say so.
6. For each look: `show` the tree, draw, capture. Then `show([])` and capture the unmarked scene
   again. **All looks at one stop are the same race moment**, so nothing else differs between them.

**Prove the freeze first.** Two captures of the unmarked scene, with a marked one between them, must
differ in 0 pixels. If they do not, find out why before measuring anything.

For **measuring**, render and read `world.renderer.domElement.toDataURL('image/png')` in the same
`evaluate`: the canvas keeps no picture after the frame ends. For **looking**, draw, wait two
animation frames, then use `page.screenshot()`, which adds the display and touch controls the player
sees. If the canvas comes out blank, let the replaced `world.render` call `real(T)` while you shoot. Hide
only the debug tool's own "Graphs" button.

**Devices and settings**

| Device | How | Default graphics | Lowest |
| --- | --- | --- | --- |
| Desktop | viewport 1280 by 720, `deviceScaleFactor: 2` | 2, Ultra | 0, Battery saver |
| Phone 390 | `...devices['iPhone 14']`, viewport set to 390 by 844 | 1, Balanced | 0 |
| Phone 360 | `...devices['Galaxy S24']`, which is 360 by 780 | 1, Balanced | 0 |

- Run all in Chromium, and do not set the factor on the phones. Playwright's iPhone 14 has a viewport of
  390 by 664, so the height must be set; say so beside the pictures.
- The game limits its own resolution (`pixelRatio` in `src/graphics.js`), so record the canvas size
  (by its formula 2048 by 1152 on the desktop at setting 2, and 526 by 1139 on phone 390 at setting 1).
- The **default** column is what a new player gets (`src/settings.js`): 2 on a desktop, 1 by touch.
- Weather changes with place and time. Leave `world.mode` at 0 for the main set and record
  `world.conditions`. Then repeat 25, 40 and 60 m at the 1382 tree, desktop and phone 390, with
  `world.mode = 2` (snowfall and grey light), set before the freeze: that is the flat-light check.
- **Time.** `scripts/bench.mjs` gives about 0.7 s a frame at 640 by 360 on software WebGL. If time grows
  with pixels, expect about 7 s a frame on the desktop at setting 2 and about 2 s elsewhere
  **(inferred)**. At some 20 draws a stop, the full set (60 stops) is about an hour, the approach 20
  minutes, the blind set 20 and the frame times 10. Time ten frames first. If the desktop needs over 15
  s, keep 1382 whole and cut 1669 at the lowest setting, then phone 360 at the lowest. Run in the
  background, one browser at a time, save as you go, and make the script able to resume.

**The full set:** the unmarked scene and three looks, at 15, 25, 40, 60 and 80 m, both trees, three
devices, default and lowest setting. **The approach:** at the 1382 tree, all four scenes, from 80 m until
the tree is passed, one frame every 0.2 s of race time (`advance(0.2, { pilot: true })`), default
setting, all three devices. Record the speed: racing speed is about 25 m/s.

## 6. How far can it be told?

**First, the objective measure,** for every capture of the full set, at canvas resolution:

1. **Changed pixels:** marked against unmarked; a pixel counts when any of its red, green or blue values
   differs by more than 16 of 255. Give the count, and the box round them in CSS pixels. Repeat the
   count at 8 and 32 to show it does not hang on the threshold.
2. **Contrast of the crown.** Find which pixels belong to a tree by rendering it with `shade` 0 and taking
   the pixels that change. On those pixels take the mean lightness and colour (CIELAB, `lab` in
   `tests/cvd.js`). Do the same for up to six other piste trees in the frame. Give: the marked crown's
   lightness minus the mean of its neighbours', the spread (standard deviation) among the unmarked
   neighbours, and the ratio of the two. A ratio under about 2 means the mark is within what trees
   differ by anyway.
3. **For the patrol marker:** its size in CSS pixels, and `deltaE` between its bright colour as drawn and
   what lies right behind it, in the four visions of `tests/cvd.js`.
4. **What hides the tree:** the share of its crown covered by the skier, by the snow in front, and by
   the game's display or touch controls. For the skier, find the crown's pixels once more with
   `world.player.root.visible` off: `render` sets that itself, so set `run.race.hidden = true` for that
   one render and delete it after. For the snow, estimate by eye. A tree not in view at all is a result:
   keep it apart from "in view and not told".

**Second, your own eye, without knowing the answer.** You wrote the marks, so test yourself blind:

- **Take this test before you look at any sheet, strip or full-set frame of the 1382 and 1669 trees.**
  Let the script build the sheets unseen until then.
- The blind frames come from **other heats** (seeds 2 to 5, or the next that pass step 4), so that no two
  show the same moment and you cannot compare them from memory. In each heat every stop shows one of
  the four scenes, and the scene changes from heat to heat until each stop has had all four. Default
  setting; desktop and phone 390; 25, 40, 60 and 80 m; both trees: 64 full screenshots.
- Add 16 decoys, at those stops, in which **another** piste tree in view carries a mark, so that knowing
  the usual tree does not help. Score them apart, by that tree's own distance.
- Shuffle all 80, give them numbers for names, and write the key to a file you do not open until you have
  answered.
- Open each **full frame** once, no zoom and no crop (your viewer may shrink it: say to what size).
  Write at once: marked or not, which tree (left, middle, right; near, far), and sure or unsure. The bar
  is what a player could pick out in about a second. An answer you had to search for counts as "no".
- Then open the key. Right means marked **and** the right tree. Count false alarms on
  unmarked frames, and answers that name the usual tree on a decoy.

**A legible distance is a range**, from the furthest distance at which both frames (one a tree) were
right, as at every nearer one, to the nearest at which one failed. 15 m is not in the blind set; judge it
from the sheets. Where that gap is wider than 20 m, add blind frames at 50 or 70 m, and the 1129 tree. Set
the measure beside it: at which changed-pixel count and contrast ratio did you stop finding it? Give that
threshold, and use it for phone 360 and the lowest setting, marked "by the measure".

Say plainly what this is: a model looking at still frames, on software rendering. If a look can be told
only because the frame stands still, say so after going through the approach frames.

## 7. Costs

- **Bytes.** `pnpm build`, `pnpm offline`, `pnpm size` at BASE and at your head. Give each new chunk's
  Brotli size and what `debug.js` and the forest hook add. At `53fa118` all JavaScript is at 578.7 of
  581.6 KiB, so about 2.9 KiB is left. Leave the budget file alone; if `pnpm size` fails, report every
  line it prints. That is expected here and no reason to stop.
- **Draw calls and instances** each look adds: `world.renderer.info.render` (`calls`, `triangles`)
  with the look on and off at one frozen stop. `autoReset` clears the counts before the last pass, so set
  `world.renderer.info.autoReset = false` and call `info.reset()` before each render.
- **Frame time** with 0, 10 and 40 marked trees. Rising Wolf has only 32 trees, so for 40 mark all 32 and
  give the boughs and poles eight extra places in view, by a test-only option of your module. The
  repository's `pnpm test:frames` times Relate's work, not the drawing, so use your own measure: at one
  frozen stop 25 m before the 1382 tree, desktop at 960 by 540, setting 1, with nothing else running,
  look `both`, draw at least 100 frames of each case in rotating order, each finished by reading one pixel
  (`gl.readPixels`). Give median and 95th percentile. Also time `show()` itself for each case.
  Software WebGL inflates pixel costs: call the figures indicative.
- A heat has about ten tree falls on Rising Wolf, at 14 different trees over 100 heats, so 10 marks is a
  busy heat and 40 is a ceiling.

## 8. Show that nothing changes with the marks off

1. **Without `?relate=1`:** build BASE in a second worktree outside your checkout (`git worktree add --detach`,
   then `pnpm install --frozen-lockfile` there), and your head. Open
   `?bench=rising-wolf&rivals=2&seed=1&start=40&seconds=1&warmup=5&quality=1` on both, wait for
   `window.benchReport`, take a screenshot. The bench draws a seeded heat at a fixed step
   (`src/frame-trial.js`). First run BASE twice: 0 differing pixels shows the method works. Then BASE
   against head: 0. Do it for a second `start` with trees in view (raise `start`; `report.lead.d` tells
   where the camera is, and trees stand from 979 to 1704 m).
2. `node scripts/bench.mjs --gate`, on BASE and on your head: the draw counts must be equal. Its CPU part
   is timed; if it fails, report it with BASE's figures.
3. **With `?relate=1&graphs=debug&marks=none`:** the freeze proof of section 5.
4. A small unit test, `tests/strike-marks.test.js`, with no browser: strikes map to the right trees; a
   strike in a fork gives none; `show(A)`, `show(B)`, `show(A)` leaves the same instances as
   `show(A)`; `show([])` leaves none; two calls with the trees in another order give the same picture.
   `tests/scenery-canopy.test.js` shows how to call `forest()` in Node, for a test of `shade`. Node has
   no `__RELATE__` unless the test sets `globalThis.__RELATE__ = true` before the call.
5. Then the checks of `common.md`: `pnpm format:check`, `pnpm test`, `pnpm build`, `pnpm offline`.
   Search `Glacier-Rush.html` for a string only your modules contain: there must be none.

## 9. What you push

Only to `claude/relate-marks-look`; no pull request, no comment. Code first, captures in a commit of
their own. **`captures/marks-look/` exists on this prototype branch only.** `AGENTS.md` keeps captures
out of Git on `main`, so the folder is left behind when the work is ported. Say so in a one-line
`README.md` in it.

1. **One contact sheet a device, first of all:** `sheet-desktop`, `sheet-phone390`, `sheet-phone360`.
   Rows: no mark, natural, patrol, both. Columns: 15, 25, 40, 60, 80 m. The 1382 tree, default setting.
   Every panel is cut from the full frame round the tree **at one scale, never enlarged**, with a thin
   label giving look and distance. The maintainer decides from
   these.
2. The same three for the 1669 tree, one flat-light sheet, and one a device at the lowest setting.
3. **The approach:** one strip a device (rows: the four scenes; columns: time), and `motion.html`, a
   page of a few lines with no library that plays the strips at five frames a second and at real size.
4. **Full frames** as the player sees them: unmarked, natural and patrol, at 25, 40 and 60 m, desktop and
   phone 390 (18 files).
5. `results.json`: every number behind your tables, with seed, `d`, camera distance, canvas size, weather.

At most **60 image files**. Single images at most about 300 KB, sheets and strips at most about 3 MB.
Use PNG where it fits. A full frame of snow probably does not fit in 300 KB as PNG; then use JPEG at
quality 85 or more for it and for sheets that grow too large. Measure from the PNG data, never from a
JPEG. Without image tools, draw the sheets on a canvas in a blank Playwright page. **Look at every sheet
yourself before you push it.**

## 10. If time runs short

Keep this order: the freeze proof; shades and shapes chosen at the 1129 tree; `patrol`, `natural` and
`both` at the 1382 and 1669 trees on desktop and phone 390, default setting; the blind test; the two
sheets of the 1382 tree; the proof of section 8 and the costs; then the rest. Push what you have at each
stage. Say in the report what was cut. If both looks fail at 25 m, stop and report that: it is a full
result.

## 11. Your report

Use the sections of `common.md`, but this report may be up to 20,000 characters. It must hold:

1. **Outcome first, as a table:** one row a look; columns desktop, phone 390, phone 360; each cell the
   range in metres up to which it can be told, and how you know (blind, or by the measure). Under it,
   one sentence each: does (a) hold to 40 m, and does (b) hold to 80 m, on **every** device? The riders'
   reach must be no more than the shortest.
2. **The paths of the contact sheets** on the branch, the page addresses with which a person can play with
   live marks, and `motion.html`.
3. The measure's table at each distance, the blind test's score with false alarms, and what hides the
   tree.
4. **Costs:** bytes a look, draw calls, instances, frame time.
5. **Changes outside the lane's folders**, line by line, with the open pull requests checked, and the
   proof that the marks-off scene is unchanged.
6. **For the builder of the real feature:** what to keep, what to redo, where the hook should end up,
   what a replay needs, and what surprised you.
7. **Your recommendation** between (a), (b) and both, kept apart from the measurements. Say what each
   costs a player: does (b) look like something to ski to, or something a patrol could have planted
   within seconds of the strike? Does (a) look like damage, or like another kind of tree?
8. **Not verified:** other kinds of tree, other light, real phones and graphics cards, a person's eye in
   motion, other courses.
9. Branch and commit.

A look is legible where it was found, never because pixels changed.
