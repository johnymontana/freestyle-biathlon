# Package 1, the judging tool: third round

For the fixer on `claude/relate-p1-marks3`. You continue on top of your own `21ec154`.

A fresh verifier checked `81ab719` (your head before the seed guard) and **failed it: four blockers**. Its
report is `p1-marks3-verify-report.md` on this branch. Read it whole before anything else. What it says is a
claim until you have reproduced it: reproduce each finding first, and if one does not reproduce, say so with
the run instead of fixing it.

No held-out block is registered until this round has been verified. Nothing here is urgent enough to cut a
corner: this tool decides whether pull request #432 may merge.

## 1. Blockers: all four must be fixed

- **B1.** After a rewind of the branch, or once the first plan's branch is gone, a second first block starts
  and passes, and nothing names the first. Close it in the gate (`checkRuns`), along the lines the verifier
  tried: an earlier run that raced a held-out plan no ledger here lists is a refusal that names the plan and
  says how to put its entry back. Then show what `marks.mjs` says once the entry is back. Tests: the rewound
  branch, the deleted branch, and the entry put back, each with a stand-in for GitHub's answers.
- **B2.** A first look at the held-out seeds in another form (two ranges of 200, 399 seeds, a missing arm or
  course) is not counted and not named to the real first block. **Ruling on your open points 1 and 2: close
  both.** A plan without `second` or `sixty` that holds more than 100 held-out seeds must have the whole
  registered shape, or it is refused before a seed is spent. The limit is "more than 100", not "400 or
  more". One existing test starts a partial first plan and must change: say exactly what it asserted before
  and after, and why the new form is not weaker.
- **B3.** Registering the real block breaks `tests/measure-plan.test.js`, and mending the test afterwards
  changes the code key and bars the second block and the 60-frame follow-up. No test may depend on what the
  live ledger or the live plan holds beyond their form. **Prove it:** in a scratch clone, register a first
  block with `fill-plan.mjs first` (commit it there, never push it), then run `pnpm test`, then register the
  60-frame follow-up and a second block the same way and run the gate with `--before` and the five focused
  test files after each. Nothing may fail, and no file but the plan and the ledger may need a change.
- **B4.** No test guards the gate's check of a ledger entry's race key. Add the verifier's test, and look
  for the same kind of half-tested condition elsewhere: its section 6 lists six more survivors that matter
  (S3, S4). Every one of those gets a test that fails on the mutation.

## 2. Ruling on your open point 3

A comment edited under `src/` changes the race key, so a retry on "other racing code" starts with the line
`Earlier first block: ...`. Leave the key as it is. Instead: `marks.mjs` prints that line in its verdict too
(check that it does; make it if not), and the guide says that the line must be copied into the pull request
whenever a tool prints it.

## 3. Should-fix: do all of these in this round

If one proves large, stop on that one, say why, and finish the rest.

- **S1.** A refused retry takes the verdict from the real first block. If a small, safe rule exists that
  makes the first block the one history listed first, build it with tests. If not, write the recovery the
  verifier found into the guide, and add a test that the recovery works.
- **S2.** `marks.mjs` must be the registered judge when it judges: it compares the keys of its own checkout
  with the keys the run recorded, and refuses to give a verdict when they differ or when the tree is not
  clean (plan and ledger aside). Say what it prints. Test it with the verifier's edit (`most: 1.05` to
  `1.2`).
- **S3.** Remove the exemption for `learning`. A test holds `fill-plan.mjs` at `off`.
- **S4.** A test for each: the upper end of the first 100 seeds in `marksGaps`; seed 100 itself in the
  60-frame comparison; the arm `trunks` on only part of the first 100; a range listed before the push under
  the same id; the lockfile in the race key.
- **S5.** Shard table: set the entries from the verifier's times (alone, Node 22: `marks` 50 s,
  `measure-plan` 28 s, `marks-real` 18 s) unless you have a runner's times; add what your new tests cost.
- **S6.** The guide's step 4 is untrue on the same code (a new id and a new block are refused without
  `after` and `reason`): correct it. Document the two notes of the verifier's section 11 that an operator
  can trip over (a refused plan commit that keeps the id but changes its settings; hundred-seed plans and
  manual starts are never named to a later first block).

## 4. New: a rehearsal the tools know

The orchestrator will rehearse the whole chain on ten fresh held-out seeds before the real block. The
verifier did that with a hand-written script (its section 7, step (a)); a hand edit of a plan is where
mistakes happen. Build it into the tool:

- `fill-plan.mjs rehearsal <id> --start SEED --date YYYY-MM-DD` writes the full matrix of the registered
  shape on ten seeds, and the ledger entry, marked as a rehearsal that judges nothing.
- The gate starts it, needs no keys in its entry, and it can never bar or stand in for a first block, on
  the same code or other code. Tests for both directions, and for a rehearsal whose seeds overlap a
  registered block (refused).
- `marks.mjs` on its folder exits 2 and names exactly the gaps a ten-seed run must have, and nothing else.
  State the exact expected output in the guide, so that any other message is read as a fault in the chain.
- A later first block's output names the rehearsals raced on the same code ("Rehearsal: plan X, seeds
  a to b"), in the gate and in `marks.mjs`, so the pull request can copy the line.
- The guide gets the run book: take the verifier's section 7 as the base, correct what your changes make
  untrue, and keep its warnings (push nothing but plan and ledger commits between the first block and the
  last verdict; never push a plan commit to another branch first; keep result folders outside the checkout;
  re-run failed jobs, never all jobs).

The rehearsal is also where the two things your guard report could not show are shown: a tuning cell runs
without the variable, and a held-out cell gets past the guard.

## 5. From your guard report

- `scripts/circuit.mjs`, the game's own heats and the frame test draw random 32-bit seeds: leave them. The
  pull request will say so in your words (about two heats in ten million land in a given block of 800).
- The guide lines you listed for the docs fixer: leave them to that fixer, except those inside the guide
  section you are already rewriting for S6 and the run book. Say which lines you changed.

## 6. Rules and hand-off

The rules of `common.md` and `fix.md` hold. In particular: no held-out seed is raced by you (your own guard
now refuses it); labels from 999000001 in made-up rows are never raced; no assertion gets weaker, and for
every changed assertion you say what it held before and after.

At your final commit, alone on the machine: `pnpm format:check`; the focused files (`marks`,
`measure-plan`, `code-key`, `fill-plan`, `marks-real`, `held-out`), each alone; `pnpm test` as one command
(`# tests`, `# pass`, `# fail`); `pnpm build`; `actionlint` on the workflow if you touch it. Run your
mutations again, including the verifier's twelve survivors, and give the table.

Report (up to 16,000 characters): the outcome first; the head; each of B1 to B4, S1 to S6 and section 4 with
what changed and the run that shows it; every changed assertion; the mutation table; what is not verified;
what a fresh verifier should try first.
