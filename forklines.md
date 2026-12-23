# Job: work 1c, the fork trap in the baked lines (design, prototype and measurement)

Read `common.md` first. You are a **builder**, and this job is the first of two: you find the right
change, prove it on tuning seeds and push it. A fresh worker will check you before anything is
merged.

- **Your checkout:** `main`. **Your branch:** `claude/relate-fork-lines`. Create it from `main` and
  push only there.
- **The maintainer's decision (number 19 in issue #430):** the fault is fixed in the baked line.
  "The planner prices the edge of a fork; lines and packs are re-baked and golden heats refreshed.
  Every rival heat improves, also without `?relate=1`. Policy code stays frozen. Its own pull
  request after #432 and the trial, with its own held-out seeds. The mind then has nothing to learn
  here." Build no mind rule that learns its way round the fault.

## What is known

Two reports are beside this file. Treat both as claims and check what you rely on.

- `two-medicine-trace.md`: a trace of Two Medicine under rules 3 at commit `53fa118`. The baked
  line runs 2.0 m off the middle of the last shortcut, where balance drains past 2.2 m. A rider
  adds its own fixed lane (up to 1.6 m) and a wobble, so some riders aim outside the safe strip,
  fall, stand up at the same place and fall again, about 4.5 times each. Lanes -2, 0 and +2 cost
  the same inside the shortcut, the planner enters at +2 and has no reason to move, and the lattice
  counts risk only past 2.2 m. In scratch copies, a line on the middle of shortcuts cut the control
  from 719 falls in 100 heats to 451; "a risk margin alone moves the safe and show lines to the
  middle, but not fast, which ignores risk; fast also needs a small cost for riding off the
  middle".
- `fork-trap-survey-extract.md`: repeat falls in shortcuts are 29% to 60% of all falls of the
  control on Reynolds Creek, Bowman Lake, Mount Brown, Piegan Shoulder and Two Medicine (rules 3,
  seeds 1 to 100), and 6 or fewer on Many Glacier, Hidden Lake, Iceberg Lake and Josephine Bowl,
  although Many Glacier and Hidden Lake have the same offset.

## What to work out and build

1. **Confirm the fault where it lives.** Read `src/relate/lattice.js`, `src/relate/planner.js`,
   `scripts/relate/bake.mjs`, `src/speed.js` (`branch`), `src/rivals/policy.js` and
   `src/rivals/follow.js` (how a rider's aim is made of line, lane and wobble; read only, they are
   frozen). List every fork on every course with its strip width, the baked offset of each profile's
   line (`fast`, `safe`, `show`) and how far a rider's lane and wobble can carry it.
2. **Choose the smallest change that makes the line safe to follow** for a rider with any lane the
   policy can draw. Candidates: a margin in the lattice's risk inside a fork; a cost in the planner
   for riding off the middle of a fork; both. State what each profile is for and show that the
   change keeps that meaning (the fast line must still be the fast line outside forks). Prefer a
   change that leaves lines outside forks exactly as they are, and say whether it does.
3. **Know what goes stale.** `latticeHash` fingerprints the lattice; lines (`src/assets/lines/`),
   packs (`src/assets/packs/`), golden heats and the golden trace depend on it or on the lines. Say
   exactly which of them your change moves. Packs need the native `relate` command (1.6 or later),
   which is not installed: find out whether you can get it on your machine (the machine has Rust
   and `cargo`; reading or cloning `relatedb/relate` is allowed, posting there is not). If you
   cannot, say so plainly, do everything else, and leave the packs step listed as not done. Do not
   work round a stale-pack test.
4. **Re-bake and refresh** what your change moves, as `AGENTS.md` says (`pnpm relate:bake`,
   `pnpm relate:packs`, `node scripts/relate/golden.mjs --write`), each in its own commit with the
   reason in the message. Never move gates, crystals or trees; if the course lint changes, report
   each changed violation and why.
5. **Measure before and after, control alone** (v2 on rules 2, v3 on rules 3, no mind), all 14
   courses, seeds 1 to 100, unpaced: falls a heat, repeat falls inside forks, riders who fell in a
   fork, overtakes per kilometre, mean and winning finish time, and how many riders took each fork.
   Paired differences with 95% intervals. Then the race-quality bands (`pnpm relate:quality`, and
   `-- --range`) before and after, as a report.
6. **Answer two open questions with runs:** why Many Glacier has the offset and few such falls;
   and whether any fork is left, after your change, where riders with a wide lane still fall
   repeatedly (list riders with three or more falls in one fork, per course).

## Must not change

- `src/rivals/policy.js`, `src/rivals/tactics.js`, `src/rivals/marksman.js`, `src/rivals/follow.js`
  and anything else the frozen policies are made of. The golden heats will move because the lines
  move; the policy code must not. Show `git diff --stat main -- src/rivals` in your report.
- Courses: no gate, crystal, tree, feature or snow change.
- Anything under `?relate=1` that the mind uses to decide. If the mind's own planning reads the
  same costs, say what your change does to it and leave its code alone.

## Report

As `common.md` says. Lead with one table: course by course, falls a heat before and after, and
repeat falls in forks before and after. Then what changed, what went stale and was refreshed, what
could not be refreshed, and everything not verified.
