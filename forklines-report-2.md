# Work 1c, round 2: report (1 of 2)

## Outcome
Ready to be raced with minds and reviewed. Head **8c8ee2109dace840187abde91c5f27e20ac03e4b** on `claude/relate-fork-lines`, pushed. It contains #432 at 5a1ea0d; #432 has since moved to a85a87d, which I have not merged. `pnpm test` alone: 2106 tests, 2104 pass, **0 fail**, 1 skipped, 1 todo. No test is left failing. With `main`'s lines put back, 911 heats, **0 differ**. Learned trees still work on the new lines: **-0.96 falls a heat [-1.34, -0.57] unpaced, -0.87 [-1.26, -0.50] at 30**. The showcase case of #432 no longer happens on them.

Everything below is run by me unless marked.

## Commits this round
- 37db8fc: the merge.
- 38d713d: guides.
- 8c8ee21: two tests settled.

## 1. Merge and record number
- `docs/adr/ADR/0060.md` (both added it): #432's text kept, byte for byte. Mine is now **0061**: file, `name`, heading, index row. Nothing else named it.
- `docs/adr/README.md`: both rows kept, 0060 then 0061.
- `src/relate/lattice.js` merged without conflict.
- Under `src` and `scripts`, the only code that differs from 5a1ea0d is `src/relate/lattice.js`. The other differences are the baked lines, the packs, golden heats, docs and five test files.
- ADR test: 2/2.

## 2. Bake
- `pnpm relate:bake`: no diff. It took 24 min 48 s beside other jobs, 25 min of CPU time.
- `pnpm relate:packs` (relate 1.6.0): no diff.
- The lattice, planner, lines and packs tests pass in the full run.

## 3. Golden heats and frozen policies
- Golden heats and golden trace pass as I refreshed them. The merge moved none.
- `frozen-policies.mjs`, `main` (c73508c) against the merge with `main`'s lines and packs put back: "911 heats compared on 14 courses, 0 differ". Run at 37db8fc; no source file has changed since.

## 4. #432's tests on my lines
The first full run had three failures, now settled:

| Test | Old value | New value | Why |
|---|---|---|---|
| minds-equal, "the arm present is the mind from before this one", rising-wolf, rules 2, seed 3 | 1dfe6ade6a7f28b2 | 7cfcc4902a5293f0 | The claim holds. I raced c323f62's own code: it gives the old value on the old lines and the new value on the new lines, so the arm did not drift |
| the same, garden-wall, rules 3, seed 1, 30 | 9377803b8d271383 | 26428c855a8c94de | The same proof |
| mind-loop, "a rider that believes in ice on its lane ahead rides another lane there" | my seed 1 from round 1 | #432's own text, default seed 4 | My seed was chosen with `main`'s mind. With #432's `PRESENT` mind, seed 4 works again. The rider avoids the ice on 15 of 20 seeds, 17 of 20 on the old lines |

- Two seeds from round 1 remain: `calls.test.js` (3 to 2) and `replay.test.js` (5 to 13).
- `scripts/test-shards.mjs` needs no entry: no new test file, and I saw no file whose time my change should move. I did not time the files one by one.

## 5. The mind on the new lines
- **Silent mind = control:** 16 of 16 identical tick by tick. Reynolds Creek and Two Medicine, rules 2 and 3, seeds 23891-23894. Every turn was answered with nothing; 2,769 to 2,977 turns a heat.
- **Tape with no engine:** 16 of 16 identical. Rising Wolf (4 to 18 tree holds a heat) and Reynolds Creek, same seeds and rules.
- **Circuit with minds, rules 3, seeds 23891-23893:** Two Medicine (pursuit) and Reynolds Creek (race) both ran from quarter-final to final. All six heats finished, 0 late turns, 0 errors. An expert scripted player took silver and gold.
- **Paced, 10 seeds (23891-23900):** 0 errors, 0 late, 0 missed in every cell. The headless model charges no worker time, so 0 late says little about a device.

| Course, rules | Turns at 60 | Turns at 30 | Falls, 10 heats, 60 / 30 | Repeat falls in forks |
|---|---|---|---|---|
| Reynolds Creek, 2 | 29,177 | 24,176 | 28 / 28 | 0 |
| Reynolds Creek, 3 | 29,191 | 24,619 | 33 / 32 | 0 |
| Two Medicine, 2 | 27,877 | 23,159 | 50 / 50 | 0 |
| Two Medicine, 3 | 28,085 | 23,769 | 49 / 50 | 0 |

- **Learned trees, on minus off, falls a heat.** Rising Wolf, seeds 23891-23950, rules 2 and 3, 120 pairs a pacing, whole seeds resampled 20,000 times. I also raced the old lines on the same seeds, which the brief did not ask for:

| Pacing | New lines | Old lines, same seeds | Verifier, old lines, seeds 22681-22740 (read) |
|---|---|---|---|
| unpaced | -0.96 [-1.34, -0.57] | -1.23 [-1.64, -0.83] | -1.39 [-1.78, -1.02] |
| 30 | -0.87 [-1.26, -0.50] | -0.78 [-1.13, -0.45] | -1.14 [-1.52, -0.77] |

  The intervals overlap, so I see no clear change from the lines. I did not compute an interval for the difference between them. "Off" was raced as `--knows none`, which is what `trunks` sets, because the report keeps no per-seed rows for an arm. Falls a heat on the new lines, unpaced: control 13.03, on 11.70, off 12.90 (rules 2); 11.88, 10.95, 11.67 (rules 3).

- **Showcase case (Rising Wolf, seed 7, rules 3, 30).** On the old lines it reproduces: rider-02 hits the tree at 1382.119 m at 85.333 s, rider-10 is 61.9 m behind, holds and passes it. **On the new lines it does not happen.** There rider-09 hits that tree, at 1382.079 m at 87.950 s. A possible replacement in the same heat: rider-10 hits the tree at 1129.154 m at 59.183 s; rider-08, 64.6 m behind, decides at 59.8 s to go round it and passes 1.5 m from the trunk at 60.9 s. I have not checked how that looks on screen.

## 6. Proposed plan `exp-lines-1` (not started, not committed)
The three added courses are those whose falls the new lines change most: Reynolds Creek, Mount Brown, Bowman Lake.

```json
{
  "id": "exp-lines-1",
  "purpose": "The rider mind against the rule policy on the re-baked shortcut lines, with tree learning on against off, on tuning seeds 1 to 100: the five comparison courses and the three whose falls the new lines change most.",
  "blocks": [
    { "label": "tuning-a", "start": 1 },
    { "label": "tuning-b", "start": 51 }
  ],
  "seeds": 50,
  "rules": [2, 3],
  "fps": ["unpaced", 60, 30],
  "courses": ["logan-pass", "rising-wolf", "lake-mcdonald", "garden-wall", "numa-woods", "reynolds-creek", "mount-brown", "bowman-lake"],
  "ablate": ["trunks"],
  "flags": { "learning": "off", "mind": "built" }
}
```

- In a scratch clone, `experiment-plan.mjs --branch claude/relate-exp-lines-1` accepts it and lists 12 cells.
- **Time:** 3 seeds of the rules 3, 30 fps cell took 94 s with 3 workers on 4 idle cores. That gives about 26 minutes for 50 seeds (inferred), against the 120-minute limit.
- `trunks` can only show an effect on courses with trees on the piste.

## 7. Guides
**AGENTS.md**
- Old: "with fast, safe and show costs in `PROFILES` order, and `latticeHash` fingerprints it." New: the same, then "In a shortcut all three also count the time lost by riders whose lane beside the line passes the edge of its narrow strip (`edgePrice`, ADR 0061), so every baked line keeps to the middle there."
- Old: "After a change to a course, the snow, the features, the lattice or `STEP`, run". New: "After a change to a course, the snow, the features, the lattice, `STEP` or the speeds and `branch` table of `src/speed.js`, run".
- Added after "fail on a stale `latticeHash`.": "New lines move the heats of `v2` and `v3`, so refresh their golden heats too."
- Added after "put its last line in the pull request.": "After a re-bake, compare a scratch copy with `main`'s lines and packs put back."

**CONTRIBUTING.md**
- Old: "[lattice.js] or `STEP` in [terrain.js] changes the lattice". New: "[lattice.js], the speeds or the `branch` table in [speed.js] or `STEP` in [terrain.js] changes the lattice".
- Added after "commit the regenerated files with the change.": "When a line moves, the golden heats of policies `v2` and `v3` move with it: refresh them with `node scripts/relate/golden.mjs --write`."
- Added under Frozen rival policies: "The baked lines are an input of the race, so after a re-bake most `v2` and `v3` heats differ. To show that the policy code did not change, copy your checkout, put `main`'s `src/assets/lines/` and `src/assets/packs/` back in the copy, commit there and compare that with `main`. It should print 0."

**docs/assets.md** (not named in the brief)
- Old: "rewrites all 14 files in a few seconds". New: "in about 25 minutes, nearly all of it racing heats for the par times". The old sentence was already wrong on `main`.
- Both "run after" sentences now name `speed.js`.
- Added: "In a shortcut every line keeps to the middle, because the lattice prices the time lost by riders whose lane beside the line passes the edge."

## Hand-off checks, at 8c8ee21
- install, `format:check`, `build`, `offline`: pass.
- `pnpm size`: within budget. **All JS is at 99.5%** (578.9 of 581.6 KiB); it was 97.3% on my branch before the merge. The next pull request has almost no room.
- distribution and ADR tests together: 10/10. `git status --short`: empty.

## Not verified
- Mind against control on falls and overtakes as marks. No held-out seed was raced.
- Browser frame checks, `test:career`, `test:e2e`, `pnpm perf`. The pack was opened in a browser in round 1, not after the merge.
- Real late turns on a device.
- The commits of #432 after 5a1ea0d.
