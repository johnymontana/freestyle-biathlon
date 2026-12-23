# Job: work 1c, second round. The fixed lines with the rider minds of #432

Read `common.md` again first. You built `claude/relate-fork-lines` (head `2152092`), and a fresh
worker found no blocker at the commit before. This round makes the branch ready to be raced with
minds and reviewed.

**What changed since your first round.** The maintainer changed the order (decision 21 in issue
#430): the line fix is the next pull request after #432, before the shortcut trial, so that the
trial is judged once, on correct lines. It keeps its own 400 held-out seeds, which only the
orchestrator registers and races.

## Fixed for this round

- Your branch stays `claude/relate-fork-lines`. Push only there. You open no pull request.
- Merge this commit into it: `5a1ea0dd1ad33da7a245123b3fc10af5e7e2c32b`, the head of pull request
  #432 (`claude/relate-decisions`). It holds the rider mind as fixed after the first review. #432 is
  not merged yet. More commits will follow there (tools, tests, the workflow), and you will be asked
  to merge `main` once it has landed. Merge; never rebase.
- Seeds: tuning seeds 1 to 100 for anything you tune or pin. Your verification seeds for this round
  are 23891 to 23950; use no other seeds above 100. Never a held-out seed (500001 and above); the
  tools on the merged branch refuse them.
- The baseline, v2 and v3 policy code stays untouched, as before. Build no mind rule that learns
  its way round a fork.

## What to do

1. **Merge, and settle the record's number.** Expect conflicts in `docs/adr/ADR/0060.md` (both
   branches add it) and `docs/adr/README.md`. #432 keeps 0060. Your record takes the next unused
   number above the highest after the merge: the file, its `name`, the index row, every link to it,
   every `governs` entry, and every mention in comments, tests and guides. Run
   `node --test tests/adr.test.js`.
2. **The bake is still yours after the merge.** `pnpm relate:bake` and `pnpm relate:packs` must
   leave no diff. If a byte moves, say which file and why before you commit it. Run
   `node --test tests/lattice.test.js tests/planner.test.js tests/lines.test.js tests/packs.test.js`.
3. **Golden heats, and the frozen policies.** The golden heats and the golden trace must pass as
   you refreshed them: #432 leaves an unminded heat alone, so the merge must not move one. The
   branch of #432 has `scripts/relate/frozen-policies.mjs`, which races unminded heats in two
   checkouts and compares them. Against `main` it will report every heat as different, because the
   lines are an input of the race. Show again, at the merged head, that the policy code alone is
   unchanged: with the lines and packs of `main` put back in a scratch copy, every heat equals
   `main`'s. Give the count.
4. **#432's tests on your lines.** Run the whole suite as that branch runs it (`pnpm test`; it runs
   one file at a time there and takes about 21 minutes alone). Read `scripts/test-shards.mjs`, the
   test of it and the guide: a test file whose time you change, or a new one, needs its entry.
   Some tests of the mind pin a place on a course: a tree at a distance, a heat's digest, a rider's
   lane at a station. Where one fails because a line moved, decide for each whether its claim still
   holds on the new lines. If it does, update the pinned value and list it: the test, the old
   value, the new one, and why. If the claim itself no longer holds, for example because the case
   the test relies on no longer happens, do not bend the test: report it and leave it failing.
5. **The mind on the new lines, on your machine.** Small, to find faults before the large run:
   - a silent mind races exactly as its control, 16 heats, rules 2 and 3, two courses with a fork;
   - a heat re-raced from its tape with Relate absent is identical, 16 of 16;
   - one Circuit event with minds runs to its end, with an explicit seed (see how
     `scripts/circuit.mjs` takes one; never let it draw a random seed);
   - Reynolds Creek and Two Medicine at 60 and 30 drawn frames a second, 10 seeds each, rules 2 and
     3: no error, and the count of late turns;
   - learned trees on against off on Rising Wolf, the same mind with tree learning switched off
     (the arm `trunks` of `compare.mjs`), on your 60 verification seeds, unpaced and at 30, rules 2
     and 3 as one sample of 120 pairs per pacing: falls a heat, on minus off, with a 95% interval
     that resamples whole seeds. On the old lines a verifier measured -1.39 (-1.78 to -1.02)
     unpaced and -1.14 (-1.52 to -0.77) at 30 on seeds 22681 to 22740. Your lines move up to 7.5 m
     on Rising Wolf, so the figure may differ; report it as it comes out.
   - The showcase capture of #432 uses this case: Rising Wolf, seed 7, rules 3, 30 drawn frames a
     second; rider-10 sees rider-02 hit the tree at 1382.119 m at 85.333 s from 61.9 m behind, and
     later passes 1.42 m from that trunk. Say whether that still happens on the new lines. It need
     not: a later capture can use another case.
6. **Propose the large run; do not start it.** You cannot push an experiment branch; the
   orchestrator does. Read "Experiment branches" in CONTRIBUTING.md on the merged branch and give,
   in your report, the content of `scripts/relate/experiment-plan.json` for an experiment
   `exp-lines-1`: tuning seeds 1 to 100 in two blocks of 50, rules 2 and 3, unpaced, 60 and 30, the
   arm `trunks`, on the five comparison courses (Logan Pass, Rising Wolf, Lake McDonald, Garden
   Wall, Numa Woods) plus the three courses your fix changes most. Check it with
   `node scripts/relate/experiment-plan.mjs` as that section describes, and say how long one cell
   takes on your machine. Do not commit the plan to your branch.
7. **Guides (decision 23).** Read the Relate section of AGENTS.md and the guide to the lattice and
   the lines in CONTRIBUTING.md. Correct each sentence your change makes untrue or leaves
   incomplete (what the lattice prices, when to bake again). Quote the old and the new wording in
   your report.

## Hand-off checks, all at your final commit

`pnpm install --frozen-lockfile`; `pnpm format:check`; `pnpm test` as one command, alone on the
machine (give `# tests`, `# pass`, `# fail`; never `node --test --test-force-exit`); `pnpm build`;
`pnpm offline`; `pnpm size` (if a budget is exceeded, report the figures and do not refresh it);
`node --test tests/distribution.test.js`; `git status --short` is empty.

## Report

Two messages to the session that started you, the second only when the first is sent.

1. The report, up to 12,000 characters: the outcome first; your head; the merge and how each
   conflict was settled; the record's number; the bake and golden results; every pinned value you
   changed, and every test left failing with the reason; the mind checks of step 5 with their
   figures; the proposed plan; the old and new wording of each guide sentence; what is not
   verified. Mark every figure as run by you, read, or inferred.
2. A draft of the pull request's text, up to 9,000 characters, under the headings of the
   repository's pull request template ("What changed and why", "Verification", "Assets"), and
   within the first: what the planner now prices and why; what was baked and refreshed and why;
   the table of every course before and after for the control; a "Showcase note" (the statement
   the planner runs over the lattice, its measured time, and old against new lines as the
   on-against-off table); "Not verified"; and "For the maintainer" (the player's results on the
   trap courses, the overtakes on three courses, Lake McDonald's falls band, the stale rules 2
   par). Leave the held-out marks as a named gap: they are raced after #432 has merged.
