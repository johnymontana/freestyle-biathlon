# Package 1, the comparison tool: findings of the join verifier

For a fixer on `claude/relate-p1-compare2`. Your base is the head of `claude/relate-p1-join` named in your
start file.

A fresh verifier checked the join branch at `e879cdc` and found faults in the tool that races the
comparisons of pull request #432 (`scripts/relate/compare.mjs` and what it uses). Its report is
`p1-join-verify-2-report.md` on this branch. Read it whole. Your findings are its **S1, S2, S3, N2, N3 and
N5**. The others (B1, S-a, N4, N6) belong to the join fixer, who edits `learning-mark.mjs` and `ci.yml`
at the same time as you work.

What the report says is a claim until you have reproduced it. Your base is later than the commit the
verifier checked, and the mind's second round was merged in between: **reproduce each finding at your base
first**, and if one no longer reproduces, say so with the run instead of fixing it.

## Files

- You may change: `scripts/relate/compare.mjs`, `scripts/relate/comparison-plan.mjs`,
  `scripts/relate/mind-measures.mjs`, `scripts/relate/experiment-plan.mjs`, `scripts/relate/minds-runner.mjs`
  and their tests under `tests/`.
- You may not change: anything under `src/` (it would move the size budget and the key of the racing
  code), `scripts/relate/learning-mark.mjs`, `.github/`, the judging tools (`marks.mjs`, `measure-plan.mjs`,
  `fill-plan.mjs`, `code-key.mjs`), or `scripts/test-shards.mjs`. If a new test file of yours takes 5 s or
  more, say its time in your report; the join fixer enters it.

## The findings

- **S1.** `--ablate trunks,knows-own` is accepted and races one heat twice; `--split trunks,knows-own` is
  accepted on the built mind too. Do not add one more pair to a list. After the arms are resolved, refuse
  any two arms whose resolved switches are equal, naming both, under `--ablate` and `--split`, for the built
  mind, the present mind and the candidate. The deliberate arm `repeat` stays. Tests for the verifier's
  pair and for one pair of your own finding.
- **S2.** Four faults in `compare.mjs` survive every test (line numbers of `e879cdc`: 389 `arms[name]`
  replaced by `arms.mind`; 298 the graphs are never read; 190 `decided` is always null; 245 the header
  always says "on"). Write tests that fail on each. They must test what a heat did, not what the plan
  asked for: race a small real comparison through the command line (Rising Wolf, rules 2, tuning seed 1,
  `--ablate trunks`; the verifier's figures for it are in its section 8) and check that the arm's heat
  differs from the mind's as the arm says, that the mind's rows hold the trunks its graphs learned and the
  arm's rows hold none, that decisions are recorded, and that the header names each arm's state. Then put
  each of the four faults in, one at a time, and show the failing test. Find more of the kind: mutate the
  wiring between the arms and the heats in at least ten further ways and give the table.
- **S3.** At `e879cdc`, `trunksIn` in `mind-measures.mjs` threw on a view of 6 trunks, 11 strikes or 300
  edges, and one throw lost a whole job: the report stayed empty and no baseline was saved. The mind's
  second round has since replaced that read with a statement without a limit (`learnedStrikes`). Check
  what is true at your base. Whatever you find, these must hold when you are done:
  - nothing a real heat can produce ends a comparison job. Race Iceberg Lake and Mount Brown on tuning
    seeds 1 to 20, rules 2 and 3, unpaced and at 30, and give the largest graph read per course (trunks,
    strikes); on tuning seeds one tree of Iceberg Lake is struck about twice a heat.
  - when a heat does fail, the message names the course, the seed, the rule set, the pacing and the arm,
    and the job exits with an error. A missing heat must never look like a finished cell.
- **N2.** The experiment gate starts a plan with `flags: {"format": "all"}`, which could reach a pursuit
  start from the seed plus 100000. Refuse the flag, as the gate already refuses the other ways to a pursuit
  start.
- **N3.** A plan naming the dead arms (`map`, `knowledge`, `payoffs`, `what-if`) starts, and every race
  cell then fails. The gate runs the arm check itself and refuses such a plan with the arm check's message.
- **N5.** The comment at `comparison-plan.mjs:304` says each entry holds "every switch". Make it true.

## Seeds

Tests and tuning: seeds 1 to 100. If you need fresh seeds for a check: verification seeds 23861 to 23890,
which nobody else uses. Seeds from 500001 up are held out and are never raced by you.

## Hand-off

At your final commit, alone on the machine: `pnpm format:check`; your new test files and
`tests/split-field.test.js`, `tests/compare-control.test.js`, `tests/comparison-plan.test.js`,
`tests/experiment-plan.test.js`, `tests/minds-equal.test.js`, each alone; `pnpm test` as one command
(`# tests`, `# pass`, `# fail`; never `node --test --test-force-exit`);
`git diff --stat <base> HEAD -- src` must print nothing.

Report (up to 12,000 characters): the outcome first; the head; each finding with whether it reproduced at
your base, what changed and the run that shows it; the mutation table; the time of each new test file;
every changed assertion, before and after; what is not verified.
