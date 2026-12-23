# Job: how far must a rider read a mark on a struck tree? Reading distance against falls (experimenter)

Read `common.md` first. You are an **experimenter**: you build experiment tooling, race it on tuning
seeds and report.

- **Checkout:** branch `claude/relate-decisions` (pull request #432), at the commit your prompt
  names (`53fa118` or later). **Your branch:** `claude/relate-marks-exp`. If it does not exist:
  `git fetch origin claude/relate-decisions`, then `git switch -c claude/relate-marks-exp <commit>`. Push
  only there. It is never merged; its reusable parts are ported later. Note the starting commit as **BASE**.
- **Beside this file** (`git fetch origin claude/relate-briefs`, then `git show FETCH_HEAD:<file>`):
  `work7-survey.md`, the survey this job follows up (a claim, unchecked); `review-common.md`, section "Your
  own script", a recipe for racing one heat (you need no other part of it).
- Code was read at `53fa118`. If something has moved, find it by what this brief says of it.
- `common.md` changes in two points: your report may have 20,000 characters, and section 9 replaces its
  checks before a hand-off and allows the row files.

## 1. The question

A rider with a mind (a private Relate graph) goes round trees it struck, or saw another rider strike, in
the same heat. A rider who comes later saw nothing, but could read a **mark** on the tree. Reading marks is
built as an option and is off, because nothing draws a mark yet (decision 15 in issue #430; work 7 will).

The maintainer will choose between two looks:

- **(a)** a natural mark: shed snow and broken boughs, read as far as a player can see it, about 40 m (claim);
- **(b)** a bright patrol pole or ribbon, readable at 80 m (claim).

Another job measures how far off each look can be told on a screen. **You measure what each reading
distance is worth in a race**, on more than one course, under rules 2 and 3, unpaced and at 30 drawn
frames a second, and whether it keeps the two hard marks. The answer is a **curve** (reading distance
against falls a heat, with intervals), not one number.

The one test of `common.md` judges it. Counts of intents or of holds are never evidence.

## 2. Words

- **Control:** the same riders with no mind: frozen policy v2 under rules 2, v3 under rules 3.
- **Sight:** the default mind of #432, `knows: 'saw'`. It learns a tree it struck, or saw struck up to 80 m
  ahead or 20 m behind on its own snow.
- **Mark:** what a strike leaves at the tree. It says where, never who or when. (The **hard marks** are
  something else: the pass lines of section 7.)
- **Hold:** a decision that lasts until a place on the course, here "go round this tree".
- **Turn:** a mind reads its graph, decides, then records what it saw. At most five a second.
- **Cell:** one course, one rule set, one pacing. **Pooled:** rules 2 and 3 averaged for each seed first.
- **The stand-in:** `scripts/relate/stand-in.mjs`, a JavaScript model of the graph of struck trees, raced in
  earlier experiments. You race the real graph.

## 3. What is known

All on tuning seeds, eight riders, normal difficulty, mass start.

**From the survey (claim)** (`53fa118` plus lost scratch hooks, the real graph, Rising Wolf, 30 frames, seeds
1 to 12 and 26 to 37 under both rule sets, 48 pairs). Falls a heat against sight: marks read to 80 m -2.50
[-3.13, -1.88]; to 80 m with a clear line to mid-crown -2.19 [-2.79, -1.56]; to 40 m -1.79 [-2.48, -1.13];
to 25 m -0.54 [-1.21, 0.15]. At 40 m, rules 2 alone gave -0.92 [-1.79, 0.08] and rules 3 -2.67
[-3.58, -1.75], 24 pairs each. Nothing was compared with the control or raced unpaced.

**From saved heats of the stand-in** (seeds 1 to 100, 30 frames, rules pooled; checked by a second
reader). Rising Wolf and Garden Wall: experiment `exp-holds-2`, commit `fa322f1`. The others: a census of
nine courses (code of `145d453`). Falls saved a heat against a mind that knows no trees:

| Course | Tree falls a heat, control, rules 2 / 3 | Sight saves | Marks to 80 m save |
| --- | --- | --- | --- |
| Rising Wolf | 10.76 / 9.80 | 1.12 [0.81, 1.45] | 3.15 [2.75, 3.54] |
| Iceberg Lake | 1.88 / 2.01 | 0.12 [0.07, 0.17] | 0.34 [0.23, 0.45] |
| Mount Brown | 1.44 / 1.68 | 0.18 [0.06, 0.29] | 0.54 [0.38, 0.70] |
| Garden Wall | 1.53 / 1.38 | 0.05 [-0.04, 0.14] | 0.22 [0.12, 0.33] |
| Numa Woods | 0.03 / 0.02 | nothing | not raced |

- On Rising Wolf marks saved 2.02 [1.66, 2.38] more than sight; unpaced, sight saved 1.07 and marks 3.52.
- On Rising Wolf and Garden Wall marks were taught only by strikes that ended in a fall. #432 teaches by
  every strike, which may save a little more.
- Logan Pass and Lake McDonald have no tree a rider can hit, so there is nothing to learn.
- One tree makes 97% of the tree falls on Iceberg Lake (1794 m) and 73% to 86% on Mount Brown (1990 m).
- **Mount Brown has a fault you must keep apart.** In its last fork the baked line makes riders fall again
  and again (work 1c repairs it). That gives 4.8 to 5.5 `balance` falls a heat and much noise. Report falls
  on the piste beside all falls there. Its tree at 2135 m stands in the fork, where no rider learns.
- Three trees carry Rising Wolf. Falls a heat at a tree somebody had fallen at before (30
  frames, taught by falls):

  | Tree | No learning | Sight | Marks |
  | --- | --- | --- | --- |
  | 1669 m | 1.87 | 1.75 | 1.01 |
  | 1382 m | 2.03 | 1.30 | 0.01 |
  | 1129 m | 0.95 | 0.69 | 0.17 |

  The tree at 1669 m stands 23 m after a fork rejoins. A rider in the fork is on other snow and cannot read
  its mark at any distance.

**What to expect from the timing [arithmetic, not measured].** One turn sees a mark, the next reads it from
the graph, and the decision acts 12 ticks (0.2 s) later: 0.4 to 0.6 s at five turns a second, 0.7 to 1.2 s
at two. (At 30 frames eight minds get at most 3.75 turns a second each, as one rider thinks a frame.) At 20
to 25 m/s that costs 8 to 18 m, or 14 to 30 m at two turns. A hold starts to steer 60 m before the tree
(`HOLDS.before` in `src/rivals/holds.js`). So beyond 60 to 75 m more distance should add little, and 25 m
leaves almost no room.

## 4. The code today, and the hook

**The graph path.**

- `LOOKS` in `src/relate/minds.js`: level `marks` is `{ learns: () => true, down: true, marks: true }`. So
  `marks` also contains level `down`: a rider still lying at a tree in view teaches too. **Marks read to
  0 m is therefore `down`, not sight.** Against sight it was worth nothing measurable at 30 in the stand-in
  (Rising Wolf, +0.02 falls [-0.12, 0.17], taught by falls).
- `turn()` in that file calls `perceive()` (imported as `perceiveRace`) with `down` and `marks` from
  `LOOKS`. The next turn reads back what was found.
- `strikesIn()` in `src/rivals/perceive.js` finds marks in its last loop: for a rider on the piste, every
  earlier strike on the piste for which `isAhead(strike.d)` holds. `isAhead` uses `VIEW.ahead`.
- **`VIEW.ahead` is 80 m** (top of `perceive.js`), so a mark is read at 80 m as built. Leave `VIEW` alone:
  it also sets how far a rider sees other riders. Nothing checks today whether ground or trees hide a mark.

The stand-in's `lookAround()` has the same rule.

**The hook.** One tooling-only option, `legible`, default `null`:

1. `src/rivals/perceive.js`: `marks` may be `true` or a function. In the marks loop of `strikesIn`, after
   `isAhead(strike.d)`, add `&& (marks === true || marks(rider, strike, heat))`.
2. `src/relate/minds.js`: `openMinds` takes `legible = null`, with a comment that it is tooling only. In
   `turn()` pass `marks: marks && (legible ?? true)`.
3. `scripts/relate/minds-runner.mjs`: `runMindHeat` takes `legible = null` and passes it to `openMinds`. It
   lists every option by name, so an option you do not add there is silently ignored.

A refused mark is not remembered, so the rider looks again next turn.

**You may change** those three files, by those few lines, and add `scripts/relate/mark-sight.mjs` (the
reading rule), `mark-exp.mjs` (the runner) and `mark-intervals.mjs` (the sums of section 6) beside it,
`tests/mark-sight.test.js`, and the row files of section 9.

Never touch `src/rivals/policy.js`, `src/rivals/tactics.js`, `src/rivals/marksman.js`, golden heats, baked
lines, packs, `compare.mjs`, `stand-in.mjs`, guides, plans or budgets.

### The reading rule

What can hide a tree from a rider? Worked out from the course data at `53fa118`, with no race: every
tree on the piste of the five courses below, looked at from 4 m left, the middle and 4 m right.

- **A bend or the forest beside the piste: never, up to 80 m.** The straight line to the tree stays within
  9.0 m of the middle of the piste, and tall trees stand at 13 m or more. Do not model this.
- **A crest or a roll in the snow: sometimes.** Looks hidden, for a target 3 m above the snow:

  | Course | Looks | 25 m | 40 m | 50 m | 60 m | 80 m |
  | --- | --- | --- | --- | --- | --- | --- |
  | Rising Wolf | 78 | 0 | 0 | 4 | 8 | 10 |
  | Garden Wall | 60 | 0 | 0 | 0 | 7 | 12 |
  | Numa Woods | 33 | 0 | 0 | 0 | 3 | 3 |
  | Iceberg Lake | 15 | 0 | 0 | 0 | 0 | 0 |
  | Mount Brown | 72 | 0 | 1 | 7 | 7 | 15 |

  The tree at 1382 m on Rising Wolf is hidden from 80 m in all three looks, from 60 m in two, from 50 m in one.
- **Another tree on the piste: sometimes** (13 of 78 looks on Rising Wolf at 40 m pass behind a crown
  (claim)). Report it as a caveat. Do not race it.
- **The target's height matters.** For a mark lying on the snow (0.3 m high, 2 m before the trunk) the same
  sum hides, at 40 m, 51 of 78 looks on Rising Wolf, 17 of 60 on Garden Wall and 43 of 72 on Mount Brown.
  So `m40g` stands for look (a) only if the **crown** carries the mark. Say so in the report.

So race two variants of each distance: **no line of sight**, and **ground**. Ground asks whether the
straight line from the rider's eye to a point 3 m above the snow at the struck place clears the snow. The
trees are 4.2 to 11.5 m tall, so 3 m is in the crown. The rule reads the strike's own place, never the
course's list of trees. This is the code behind the table:

```js
import { surfaceAt } from '../../src/range-bank.js' // the snow's height at d along, x across
const EYE = 1.7 // metres above the snow
const STEP = 2
export function legible(reach, { ground = false, height = 3 } = {}) {
  return (rider, strike) => {
    const { d, lateral, lift = 0, course } = rider.race
    const gap = strike.d - d
    if (gap < 0 || gap > reach) return false
    if (!ground) return true
    const from = surfaceAt(course, d, lateral) + lift + EYE
    const to = surfaceAt(course, strike.d, strike.ax) + height
    for (let s = STEP; s < gap - STEP; s += STEP) {
      const f = s / gap
      const snow = surfaceAt(course, d + s, lateral + (strike.ax - lateral) * f)
      if (from + (to - from) * f < snow) return false
    }
    return true
  }
}
```

It repeats on every machine (ADR 0045): plain arithmetic over functions that use
`src/portable-math.js`. `tests/portable-math.test.js` does not read this file, so check by eye that a change
calls no `Math.sin`, `Math.hypot`, `Math.exp` or `**`. Print the first table with your own module (rider at
the tree's `d` less the distance, `ax` the tree's `x`, trees from `courseLattice(course).trees` with `line`
-1) before you race; it must agree.

## 5. The arms

Every arm but the control is `runMindHeat` with the options below and all other defaults.

| Arm | Options | What it is for |
| --- | --- | --- |
| `control` | `runHeat`, policy `v2` / `v3` | reference for the hard marks only |
| `none` | `knows: 'none'` | no tree learning; what sight is worth |
| `saw` | nothing (the default) | **reference for every gain of marks** |
| `down` | `knows: 'down'` | the curve's zero point: marks read to 0 m |
| `marks` | `knows: 'marks'` | as built: 80 m, no line of sight |
| `m25`, `m40`, `m50`, `m60` | `knows: 'marks'`, `legible: legible(R)` | distance alone |
| `m25g`, `m40g`, `m50g`, `m60g`, `m80g` | the same with `{ ground: true }` | distance and ground |
| `saw@2`, `<arm>@2` | the same with `rate: 2` | a mind that thinks twice a second, as on Battery saver (`rateFor` in `src/relate/scheduler.js`). Reference: `saw@2` |

The gain of marks is always *arm minus `saw`* on the same seeds; the hard marks, *arm against `control`*.

### Racing one heat

Use the recipe in `review-common.md`, "Your own script". Nobody has raced a heat with it. Keep to this:

- Import `minds-runner.mjs` before anything of `src/relate/`.
- `fps` is the **string** `'30'` or `'unpaced'`. The number 30 silently races at 60. Do not race 60: at
  `53fa118` it races exactly as unpaced.
- Pass `rules` as `'2'` or `'3'`. `runMindHeat` defaults to 2.
- Pass `lattice: courseLattice(course)` once made (`src/relate/lattice.js`), or each heat builds it again.
- Keep `mindEngine({ worker: true })`. Without it a paced heat depends on measured time and does not repeat.
- **Mass start only**: give `heatSetup` no `start` and no `format`. A pursuit first races a
  heat at seed + 100000, a held-out seed. Make the runner refuse any seed outside 1 to 100.
- The control does not depend on pacing: race it once a seed and rule set, with `fps` written as `none`.
- Do not use `compare.mjs`: at `53fa118` it mislabels its `--candidate on` arms.
- The runner takes the checkout's path as an argument and imports from there, so that it can race BASE too.
  It appends each row as a heat ends and skips rows already in the file, so that a stopped run resumes.
- Keep `heat.intents` of every `saw` and `m40g` heat on Rising Wolf at 30 in scratch files: the test for
  chance needs the tick at which they part.
- Use four processes, each with a quarter of the seeds and a file of its own, merged after.

## 6. Prove it before you race it

1. **The hook changes nothing when unused.** `git worktree add --detach <scratch>/base BASE`, install there,
   and race `none`, `saw` and `marks` in both checkouts: Rising Wolf and Garden Wall, rules 2 and 3,
   unpaced and 30, seeds 1 to 3 (72 heats each). For each heat hash the JSON of `heat.events`, `heat.intents`
   and all `finishedAt`. All 72 pairs must be equal.
2. **80 m without line of sight is the arm as built.** `legible(80)` equals `marks`, by the same hash, on the
   same heats at 30. So there is no arm `m80`.
3. **Each arm differs only through marks.** On three seeds, compare `m40g` with `saw`. Find the first entry
   of `heat.intents` that differs. All events before its tick must be equal, and it should carry a hold on a
   tree (`holds[].cause.how` is `'mark'`, or `'saw'` for one learned from a rider lying there).
4. **No mark is read beyond its distance.** Log each `true` of `legible` with the rider's distance.
   Print one tree's story on one seed: strike, first look that reads it, intent, pass.
5. **The default mind is the one measured before.** Section 7 has its figures; `control` and `saw` on Rising
   Wolf must give them once all 100 seeds are raced (unless a commit after `53fa118` changed a heat).
6. **Tests:** `tests/mark-sight.test.js`: the distance at its edges, a crest that hides and a flat that does
   not on a made-up course, and `strikesIn` through `perceive()` with a function that refuses. Then
   `node --test tests/perceive.test.js tests/mind-trees.test.js tests/mind-holds.test.js tests/holds.test.js
   tests/portable-math.test.js tests/mark-sight.test.js`.

Commit and push the tooling now, before the long runs.

### The sums

The seed is the unit, never the rider. This script was run on made-up rows only:

```js
// node mark-intervals.mjs <a> <b> <measure> <file.csv,...> <course,...> <rules,...> <fps> [1-100]
import { readFileSync } from 'node:fs'
const [a, b, key, files, courses, rules, fps, span = '1-100'] = process.argv.slice(2)
const [first, last] = span.split('-').map(Number)
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
let state = 20261223 // a fixed start
const random = () => {
  let t = (state = (state + 0x6d2b79f5) | 0)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const cells = new Map() // seed -> course and rules -> { arm: value }
for (const file of files.split(',')) {
  const [head, ...lines] = readFileSync(file, 'utf8').trim().split('\n')
  const names = head.split(',')
  for (const line of lines) {
    const r = Object.fromEntries(line.split(',').map((v, i) => [names[i], v]))
    // The control's one row serves both pacings.
    if (r.arm !== 'control' && r.fps !== fps) continue
    if (!courses.split(',').includes(r.course) || !rules.split(',').includes(r.rules)) continue
    if (+r.seed < first || +r.seed > last) continue
    const seed = cells.get(r.seed) ?? cells.set(r.seed, new Map()).get(r.seed)
    const at = r.course + r.rules
    seed.set(at, { ...seed.get(at), [r.arm]: Number(r[key]) })
  }
}
const want = courses.split(',').length * rules.split(',').length
const units = []
const short = []
for (const [seed, by] of cells) {
  const both = [...by.values()].filter((v) => a in v && b in v)
  if (both.length !== want) short.push(seed)
  else units.push([a, b].map((arm) => mean(both.map((v) => v[arm]))))
}
if (short.length) console.log('left out, a cell is missing:', short.join(' '))
if (!units.length) throw new Error('no seed has every cell')
const figures = (us) => {
  const [x, y] = [0, 1].map((i) => mean(us.map((u) => u[i])))
  return [x, y, x - y, x / y]
}
const draws = Array.from({ length: 20000 }, () =>
  figures(units.map(() => units[Math.floor(random() * units.length)])),
)
const all = figures(units)
const show = (i) => {
  const xs = draws.map((d) => d[i]).sort((p, q) => p - q)
  return `${all[i].toFixed(3)} [${xs[499].toFixed(3)}, ${xs[19499].toFixed(3)}]`
}
console.log(`${units.length} seeds; ${a} ${all[0].toFixed(3)}, ${b} ${all[1].toFixed(3)}`)
console.log(`difference ${show(2)}; ratio ${show(3)}`)
```

## 7. What to measure

**One row a heat**, comma-separated, with these columns:
`arm,course,rules,fps,seed,falls,pisteFalls,treeFalls,repeatTreeFalls,overtakesPerKm,meanFinish,spread,strikes,repeatAt,finishes,filled`

- `falls`: all `fall` events. `pisteFalls`: those with `line` -1. `treeFalls` and `repeatTreeFalls`: from
  `treeFalls(heat.events, lattice.trees)` in `scripts/relate/mind-measures.mjs`. The second counts falls at a
  tree already struck in the heat.
- `overtakesPerKm`: `overtake` events over `Number(course.km)`. `meanFinish`: mean `finishedAt` in seconds.
  `spread`: last minus first. `strikes`: `tree` events with `line` -1, falls or not.
- `finishes`: `id:seconds` for each rider, joined by `|`. `repeatAt`: repeat tree falls by
  tree, `metres:count` joined by `|` (count them by the nearest tree, as `treeFalls` does; it gives only
  the total). `filled`: see section 8.

**For every arm and cell**, arm minus `saw`, with the 95% interval of the script: every count and time
above but `strikes`, under rules 2 and 3 apart and pooled. Show seeds 1 to 50 and 51 to 100 apart for
falls. For Rising Wolf add repeat tree falls at 1129, 1382 and 1669 m.

**Finishing places.** With all eight riders reading marks the mean place cannot move. Give the share of
heats with another winner, and the spread. The split field gives evidence of place.

**The hard marks**, as `scripts/relate/marks.mjs` defines them: the mean over the heats of the arm divided by
the mean of the control. Falls at most 1.05, overtakes per kilometre at least 0.95, in every cell of the
five comparison courses (Logan Pass, Rising Wolf, Lake McDonald, Garden Wall, Numa Woods). On tuning
seeds this is no verdict. Give each ratio with its interval and name every cell outside, on all courses. The default mind stands here on seeds 1 to 100 (commit `bd5ed17`,
the code of `53fa118` plus a plan file; falls ratio / overtakes ratio):

| Course | Rules 2, 30 | Rules 2, unpaced | Rules 3, 30 | Rules 3, unpaced |
| --- | --- | --- | --- | --- |
| Rising Wolf | 0.884 / 0.986 | 0.878 / 0.990 | 0.940 / 1.003 | 0.948 / 1.007 |
| Garden Wall | 1.039 / 1.015 | **1.063** / 1.002 | 0.959 / 1.012 | 0.924 / 1.006 |
| Numa Woods | 1.007 / 0.995 | 1.036 / 1.002 | 0.984 / 1.007 | 1.020 / 0.998 |
| Logan Pass | 0.995 / 0.998 | 1.000 / 0.999 | 1.000 / 0.998 | 0.998 / 1.000 |
| Lake McDonald | 0.998 / 1.001 | 1.004 / 1.004 | 1.017 / 0.993 | 1.009 / 1.004 |

On Rising Wolf the control had 13.00 falls a heat (rules 2) and 12.01 (rules 3); the default mind at 30 had
11.49 and 11.29. The Garden Wall cell over the line is known [0.991, 1.136]: compare each arm with `saw`
there.

**What riders visibly did** (a description, never the evidence), for the arms you recommend, Rising Wolf at
30, 20 seeds a rule set. A tree is *gone round after reading its mark* when a hold with `cause.how` `'mark'`
asked for a steer on at least one tick in the last 60 m, and the rider then passed the tree's distance on
the piste. Give how many a heat, and how many of them did so without striking it or falling in
the next 60 m. To see the steer without touching the race, wrap each `brain.holds` in
`entries.brains`: `src/rivals/minded.js` calls it just after the policy has set `rider.input.steer`. Call the
original with `.call(this, rider, heat)`, return its answer unchanged, and in between ask
`heldSteer(rider.race, rider.input.steer, [thatHold], follower)` (`src/rivals/holds.js`), a pure function
where null means no steer. `follower` is
`{ gain: 0.6 + 0.6 * s, damping: 0.2 + 0.3 * s, margin: 0.2 + 0.9 * s }`, `s` being
`formed(rider.persona).skill` (`src/rivals/policy.js`).
Describe two such passes as a player would see them.

**Chance** (stage 3). How far do heats drift apart when only the riders' random draws change? Take the `saw`
heat, and from the tick at which the arm first differs give every rider new draws. Pass this as `each` to
`runMindHeat`:

```js
const { randomFrom } = await import(root + 'src/botany.js') // root: file://<checkout>/
const { riderSeed } = await import(root + 'src/heat.js')
const redraw = (tick, seed, salt) => (heat) => {
  if (heat.ticks !== tick) return
  for (const r of heat.riders) r.random = randomFrom(riderSeed(seed, r.id + '/redraw/' + salt))
}
```

- `tick` is the `tick` of the first entry of `heat.intents` that differs between the arm and `saw` on that
  seed. If none differs, keep the `saw` heat.
- Keep `riderSeed`: `randomFrom` starts nearly alike for neighbouring seeds.
- **Nobody has raced this snippet.** Check on one seed that the heat equals `saw` up to the tick and differs
  after it.
- Rows: arms `redraw1` and `redraw2`. Report redraw minus `saw`, and the arm minus the mean of the redraws.

## 8. Stages, budget and rules fixed in advance

Do not change the three rules below after the first heat.

**Time ten heats first**, each of `control`, `saw` and `marks` at 30 on Rising Wolf, with four processes
running. An earlier measurement was 6.7 s of CPU for a heat with minds (claim), so about 2 s of wall time on
four cores. **Keep all racing under six hours.** The plan at 2 s a heat:

| Order | What | Heats with minds | Hours |
| --- | --- | --- | --- |
| 1 | Stage 1: Rising Wolf, 30, rules 2 and 3, seeds 1 to 50, all 13 mind arms at five turns, and the control | 1,300 | 0.7 |
| 2 | Stage 2a: the same cells, seeds 51 to 100: `none`, `saw`, `down`, `marks` and every distance not dropped, with ground | up to 900 | 0.5 |
| 3 | Stage 3a: chance on Rising Wolf at 30, two redraws, 100 seeds, rules 2 and 3 | 400 | 0.2 |
| 4 | Stage 2b at 30: Garden Wall, Iceberg Lake, Mount Brown, 100 seeds, both rules: `saw` and the three chosen distances; Numa Woods | 2,630 | 1.5 |
| 5 | Stage 3b: two turns a second, Rising Wolf at 30, 100 seeds, both rules: `saw@2`, `m40g@2`, `m80g@2` | 600 | 0.3 |
| 6 | Stage 2b unpaced: the same arms on Rising Wolf and the four courses | 3,430 | 1.9 |
| 7 | Stage 3c: split field, `m40g`, Rising Wolf at 30, 100 seeds, both rules, halves swapped | 400 | 0.2 |
| 8 | Logan Pass and Lake McDonald | under 100 | 0.1 |

That is about 9,800 heats and 5.4 hours. The control adds 1,000 cheap heats on the five courses, and the
proofs and descriptions about 300 with minds.

**Rule 1, after stage 1.** 40 m and 80 m always go on: they are the two looks. Drop 25, 50 or 60 m, in both
variants, unless its ground variant minus `saw`, falls a heat, rules pooled, has an interval wholly below
zero. At 50 seeds the half-width is about 0.47 falls, so a distance truly worth 0.5 falls is dropped
nearly half the time. Say "dropped", never "worth nothing". From stage 2
on race only the ground variants and `marks`; stage 1 shows what line of sight costs. If after stage 2a
neither `m40g` nor `m80g` is wholly below zero, race stage 3a on `marks`, then stop and report.

**Rule 2, which three go on to the other courses:** 40 m, 80 m, and one more: 25 m if it was not dropped,
else 60 m, else 50 m. Do not choose by result. Chance and the split field take `m40g`.

**Rule 3, what counts as shown.** "Reading to R metres changes a race" needs all of these, on Rising Wolf at
30, 100 seeds: the pooled interval of falls against `saw` lies wholly below zero; both halves of the seeds
and both rule sets have the same sign; and, for the arm of stage 3a, the effect stands against the redraws.
"It holds elsewhere" needs a pooled interval below zero over Garden Wall, Iceberg Lake and Mount Brown
together at 30; give each course beside it. "It holds unpaced" is the same two statements unpaced. A
distance with an interval that includes zero is "not shown". State whether rules 2 alone is clear at each.
Call one distance better than another only if their own paired difference is clear.

**Heats you need not race.** A heat in which no tree on the piste is struck is the same under every mind arm
at the same pacing and rate. On Numa Woods race `saw` on all 100 seeds, then the other arms
only on seeds where `strikes` is above 0, plus five others to prove the point. For the rest copy the row of
`saw` with `filled` 1 (else 0). Do the same elsewhere where `strikes` is 0.

**Logan Pass and Lake McDonald.** No tree can be hit there, so each recommended arm must race exactly as
`saw`. Show it by hash on seeds 1 to 3, both rule sets, both pacings, and use the ratios of `saw` in section 7
for the hard marks. If `git diff 53fa118 BASE -- src scripts/relate` holds a change that a heat reaches,
race `control` and `saw` on seeds 1 to 100 there as well (800 heats with minds), last.

**The split field.** Half the riders read marks, half only see, in the same heat; then the halves swap.
Pass `knows: 'marks'`, the arm's `legible`, and `perRider: splitSwitches({ knows: 'saw' }, swap)` with `swap` 0
and 1 (`scripts/relate/split-field.mjs`). `gridHalves(heat.riders)[swap]` lists the readers. Give readers
minus others in place, finish time and falls a rider, averaged over the two heats of a seed. Rows: arms
`split0` and `split1`, with one more file for the per-rider figures.

**If the time will not fit, cut in this order**, and say what you cut: (1) unpaced seeds 51 to 100 on Iceberg
Lake and Mount Brown (800 heats); (2) the third distance unpaced off Rising Wolf (400); (3) the split field
(400); (4) the second redraw (200); (5) other unpaced heats on Iceberg Lake and Mount Brown (600);
(6) unpaced seeds 51 to 100 on Garden Wall (300). All six fit a heat of up to about 2.9 s. If heats are
slower, stop racing at six hours and report what is missing. Never cut the control, `saw`, a rule set, or
seeds on Rising Wolf at 30.

Run long jobs in the background, output in a file, in pieces of under an hour, with the command's time limit
set to match (it may be 30 minutes by default). Do not end while one is running.

## 9. What goes to GitHub

- The tooling, as soon as section 6 passes.
- After each stage one file of rows in `scripts/relate/exp-rows/`: `marks-stage1.csv`, `marks-stage2.csv`,
  `marks-stage3.csv`, sorted by course, rules, fps, arm and seed. No raw events, no logs. A skeptic must be
  able to work out every race figure of your report from them. Push after each stage.
- Nothing else: no pull request, no comment, no other branch.

Before the last push, with nothing racing: `pnpm format:check`, the tests of section 6, and `pnpm test` once
(about 16 minutes). Leave out `pnpm build`, `pnpm offline` and `pnpm size`: nothing here ships. Paste
`git diff --stat BASE`; under `src/` it may show only the two files of section 4.

## 10. The report

The sections of `common.md`, at most 20,000 characters, outcome first. Inside them:

1. **Outcome:** the shortest reading distance that changes a race by rule 3, its falls against `saw` with
   interval, and whether it holds elsewhere, under each rule set, unpaced, and keeps both hard marks.
2. **The curve:** for each course and rule set, and pooled: `down`, then each distance raced, then `marks`;
   falls against `saw` with interval, tree falls, repeat tree falls, overtakes per kilometre, mean finish.
   What line of sight costs at each distance.
3. **The hard marks** for the arms you recommend: every cell, both ratios with intervals.
4. **Chance:** the redraws' difference beside the effect.
5. **Two turns a second**; **places** from the split field; **what riders visibly did**.
6. **For the maintainer's choice:** look (a) gives riders about 40 m and look (b) 80 m. What does each
   gain over sight, what does (a) give up against (b) (paired, with interval), and is either at risk of a
   hard mark? The legible distance of each look comes from the other job: say so, and give the figure for
   every distance raced, so that its answer can be read off. Name those dropped or not raced on a course.
7. **What would make this wrong**, each with the cheapest check. At least: tuning seeds only; mass start only;
   the 3 m target and other trees in the way; no pacing charges a real device's time; no player.
8. **Not verified.** Branch, commit, BASE, heats raced, hours, what was cut, the command that races one cell.
