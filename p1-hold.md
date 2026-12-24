# Job brief: a rider that goes round a learned tree must not steer into the tree next to it

Written on 2026-12-24 for a builder that starts from the head of pull request #432
(`a85a87de3aa126330ba2848a39735b24dccb16d8`). Read `common.md` first. Everything below marked
**claim** comes from another worker's report: reproduce it before you rely on it.

## 1. The fault

In #432 a rider's mind learns, in its own graph, which trees on the piste were struck in this heat
(it hit one, or saw a rider hit one). For each such tree ahead, the turn's query `mind.turnAhead`
returns a row, `src/relate/think.js` makes an `avoid` hold of it, and `heldSteer` in
`src/rivals/holds.js` steers the rider round it: from 60 m before the tree it aims 2.2 m to one side
of the trunk, on the side that costs less and lies inside the edge of the snow.

`heldSteer` looks at one held tree at a time and at no other tree. **Claim** (the report
`paddock-p0-skeptic-report.md` on the briefs branch, section 4, items 2 and 3):

- On Iceberg Lake three trees stand almost in a line along the piste: at 1746 m (offset 7.20 m),
  1768 m (7.50 m) and 1794 m (8.44 m). The control's line passes the first two and strikes the third.
- A rider that learned the third aims 2.2 m inside it, at 6.24 m, because the other side lies beyond
  the 9.3 m edge. It starts 60 m before, so it crosses the line of the other two and strikes the tree
  at 1768 m instead.
- Traced on one heat: the policy alone keeps the rider near offset 8.8, clear of 1768 m; the hold
  steers it to 7.36 at 1767 m, and it falls there. With that one hold removed, the rider passes
  1768 m and falls at 1794 m.
- Falls a heat by tree, 50 seeds, rules 2 and 3 together, at 30 drawn frames (control / the game's
  mind): 1746 m 0.01 / 0.02; 1768 m 0.02 / 0.10; 1794 m 1.87 / 1.67. With more riders told of the
  tree (an experiment, not in #432) the swap grows: 0.42 at 1768 m against 1.15 at 1794 m.
- Of 12 sampled falls of the game's mind at the two neighbours, 8 vanish when the hold is removed.
- On Rising Wolf two struck trees stand 15 m apart, at 1654 m and 1669 m. Falls at 1654 m rise
  slightly when more riders avoid 1669 m. Nobody traced it.

So on Iceberg Lake the feature swaps one fall for another, and a player can see a rival swerve
round one tree into the next. That fails the lane's one test from the other side: the rider does
something different, and it is wrong.

## 2. What to build

**The rule (the orchestrator's decision; do not widen it).** While a rider goes round a tree it
learned of, it looks where it is going. The choice of side and of aim may use:

- the rider's own `Race` (its place, speed, steer, snow), as today;
- the holds the rider has, as today;
- **new:** the trees that stand on the rider's own snow in the stretch of that hold, from the
  rider's place to `HOLDS.past` metres beyond the held tree.

It may use nothing else: no tree further on, no other rider's knowledge, no lattice, no baked line
data, no Relate. A learned strike stays the only thing that makes a hold. A tree nobody struck never
gets a hold of its own, and a rider with no hold in force steers exactly as before.

**The behaviour wanted.** The held tree and the trees of that stretch that the rider's way round
would pass nearer than `HOLDS.clear` count as one obstacle. The rider aims `HOLDS.aim` outside the
outermost trunk of that obstacle, on the side that costs less among the sides that lie inside the
edge. Decide, and say in your report with the test that holds it:

- what the rider does when no side lies inside the edge (today both sides cost 99 and the first is
  taken, which may aim beyond the edge: say what today's code does there and whether you kept it);
- how a second held tree in the same stretch is treated (two learned trees close together);
- that the rider does not flip between sides from tick to tick once it has begun to go round:
  count the side changes within one pass, before and after;
- a hold whose `side` is given (today nothing in the game sets it, but tests and tools may).

**Where the trees are.** `Race` keeps what stands on the course (`this.items` from
`courseFeatures`, `src/race.js:356`), and `src/ski-contact.js` counts tree strikes (`treeHits`).
Find the list the contact check itself uses for trunks on the rider's snow, and read that, so the
hold and the contact check agree on where a trunk is. `gateAhead` in `holds.js` already reads
`race.items` for gates. **If the Race gives no way to read the trees of a stretch as a plain
function, without importing `three`, the DOM, audio or the lattice, stop: build nothing, and report
the options you see.**

**Keep these properties, each with a test or a run that shows it:**

1. `heldSteer` stays a plain function of the rider's `Race` and its holds. A heat replays from its
   tape with Relate absent, tick for tick (`tapedMinds`). The shape of a hold and of a tape does not
   change.
2. No statement under `src/relate/statements/` changes, and nothing in a rider's graph changes.
3. A rider with no hold in force gets the same steer as at BASE, bit for bit. So a silent mind still
   races exactly as its control, and the arm `trunks` of `scripts/relate/compare.mjs` (learning
   off) races exactly as at BASE.
4. Where a held tree has no neighbour in its stretch that the way round would pass nearer than
   `HOLDS.clear`, the steer equals BASE's, bit for bit. Show it on real heats: the share of heats
   per course that are identical to BASE's, event for event (expect nearly all on courses without
   such neighbours; say which courses have them).
5. Code a heat reaches uses `src/portable-math.js` for anything but exact operations (ADR 0045;
   `tests/portable-math.test.js` fails on a native call).
6. The cost stays small: `heldSteer` runs every tick for every minded rider. Do not scan the whole
   course each tick. Give the time of one call before and after, measured in a loop, and run the
   `Heat.update` timing test in `tests/heat.test.js`.
7. The frozen policies `baseline`, `v2` and `v3` and their golden heats do not move
   (`node --test tests/golden-heats.test.js tests/rival-policy.test.js`).

**Files you may change:** `src/rivals/holds.js`; `src/rivals/minded.js` only if `heldSteer` needs
another argument; `tests/holds.test.js` and `tests/capture-holds.test.js`. A fixture of a *minded*
heat that moves because riders now steer differently is an intended change: name each one and say
why. Change no file under `docs/`, no `AGENTS.md` and no `CONTRIBUTING.md`; instead give, in your
report, the sentences of `docs/adr/ADR/0060.md` and `CONTRIBUTING.md` that your change makes untrue
and the wording you propose (another worker edits the documents). Change nothing under
`scripts/relate/` and nothing under `.github/`.

The second review round of #432 is reading the rest of `src/` at BASE while you work, so a change
outside the files above is not wanted. If the fix needs one, say what and why, and do the smallest.

## 3. Tests

In `tests/holds.test.js`, in the style the file has. Each new test must fail at BASE or on a fault
you plant in a scratch copy; say for each which.

- The Iceberg Lake case, built by hand from the three offsets above: the aim clears all three.
- The real course: on Iceberg Lake, a rider that holds the tree at 1794 m passes all three trees
  without a strike, in a stepped `Race` (no Relate needed: give the hold by hand).
- A lone tree: the steer equals BASE's for a table of cases (keep BASE's function in the test as
  the reference, or record its outputs; say which and why).
- A neighbour just outside the stretch, a tree on another line (a fork), and a tree the way round
  already clears by more than `HOLDS.clear`: each changes nothing.
- The edge: no side inside it.
- Two held trees in one stretch.
- In the air, in a range's run-in and when the rider is down: as today.

The unit tests are shared among CI runners by measured time, and the fullest runner has about
3 seconds of room. Time `tests/holds.test.js` and `tests/capture-holds.test.js` alone, three times
each, before and after, and give the wall times.

## 4. Measure (tuning seeds 1 to 100 only)

Race the game's mind at BASE and at your commit, and the control, with
`scripts/relate/compare.mjs` or a scratch runner of your own that reads the heat's events (say
which; a scratch runner stays out of the commit). Report falls a heat **by tree** where it matters,
and the whole-heat figures, each as "after minus before" paired by seed with a 95% interval
(bootstrap over seeds; give the number of resamples and the generator's start):

| Course | What to show |
| --- | --- |
| Iceberg Lake | falls at 1746 m, 1768 m and 1794 m; all falls; overtakes; finish time. Rules 2 and 3, unpaced and at 30 drawn frames |
| Rising Wolf | falls at 1129 m, 1382 m, 1654 m and 1669 m; all falls; overtakes. Rules 2 and 3, unpaced and at 30. Also learning on minus off (the arm `trunks`), since the pull request's hard mark is judged there: it was -0.97 [-1.29, -0.65] unpaced and -1.02 [-1.36, -0.69] at 30 on these seeds at an earlier commit whose mind races the same heats as BASE's |
| Mount Brown | falls at 1990 m; all falls |
| Garden Wall, rules 2, unpaced | falls against the control: this cell stood at 1.055 of the control [0.982, 1.128] on these seeds, close to the limit of 1.05. Say whether your change moves it |
| Logan Pass, Lake McDonald, Numa Woods | all falls and overtakes against BASE; the share of heats identical to BASE |

Also count what a rider visibly did: on each course, how many passes of a held tree took a
different way round than at BASE, and how many of those passes ended in a strike before and after.

You need not race all twenty judged cells on 100 seeds: the orchestrator runs that on GitHub from
your commit. Thirty seeds a cell are enough for the courses of the last row.

If the fix makes any figure worse (more falls on a judged course, fewer overtakes, a slower
finish), say so first in your report, with the cell.

## 5. Hand-off checks at your final commit, each run by you

- `pnpm format:check`.
- Each changed test file alone, then
  `node --test tests/holds.test.js tests/capture-holds.test.js tests/mind-holds.test.js tests/mind-trees.test.js tests/intent.test.js tests/mind.test.js tests/mind-loop.test.js tests/perceive.test.js tests/mind-measures.test.js tests/golden-heats.test.js tests/rival-policy.test.js tests/portable-math.test.js tests/heat.test.js`.
- `pnpm test` once, as one command, alone on the machine: give `# tests`, `# pass`, `# fail`. Never
  `node --test --test-force-exit`.
- `pnpm build`, `pnpm offline`, `pnpm size`. All JavaScript stood at 579.1 of 581.6 KiB before your
  change. Give the new figure. **Do not refresh the size budget:** if your change does not fit, say
  by how many bytes and stop there.
- `git diff --stat a85a87d HEAD`: only the files section 2 allows.

## 6. Your report

Up to 9,000 characters, the outcome first: is the swap on Iceberg Lake gone, what it cost
elsewhere, the commit you pushed. Then: the rule as you built it, in five lines a reader of the
pull request could follow; the decisions of section 2 with their tests; the tables of section 4; the
properties 1 to 7 with how each was shown; the hand-off checks; the wording for the two documents;
what is not verified. Mark every figure as run by you, read, or inferred.
