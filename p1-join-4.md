# Package 1, the join: stage 4

For the fixer on `claude/relate-p1-join`. You continue on your own head, after your merge of the mind's
second round.

A fresh verifier checked your stage 2 head `e879cdc` and **failed it on one blocker** in
`scripts/relate/learning-mark.mjs`. Its report is `p1-join-verify-2-report.md` on this branch. Read it whole.
What it says is a claim until you have reproduced it: reproduce each finding first, and if one does not
reproduce at your head, say so with the run.

## Who fixes what

Two fixers work at once, so no file is edited twice:

- **You:** `scripts/relate/learning-mark.mjs` and its test; `.github/workflows/ci.yml`; the merges; the
  shard table.
- **A second fixer**, on `claude/relate-p1-compare2`, from your head `5a1ea0d`: the verifier's S1, S2, S3,
  N2, N3 and N5, which lie in `compare.mjs`, `comparison-plan.mjs`, `mind-measures.mjs` and
  `experiment-plan.mjs`. Leave those files alone. You merge that branch when the orchestrator names its
  head.

## 1. Merge first

- `claude/relate-p1-marks3` at `21ec15404922de1f896a6dc0f47c55913e0253ab`: the judging tool and the guard
  that refuses held-out seeds outside the gated workflow. Its own verifier failed the judging tool on four
  blockers (`p1-marks3-verify-report.md`), and its fixer is on a third round, which you merge later. Merge
  this head now all the same: section 2 needs its functions, and the guard must be in before anything else
  races. After the merge:
  - every script on your branch that builds a heat meets the guard. That fixer's test lists the files under
    `scripts/` that build a heat and fails when a new one appears. If it fails on a script only your branch
    has, give that script the guard. Do not add a script to the list without the guard.
  - seeds: under the rule now in force, seeds from 500001 up are held out and seeds below never are. If a
    test or a guide on your branch still says 100001 or "above 100000", list it in your report for the docs
    fixer; change it yourself only where a test fails.
- `claude/relate-p1-browser` at `81db891331d916438a6fb8da669b8d48533a6f97`: the fixes of the browser checks.
  Its verifier has not reported yet; say so in your report.

## 2. Blocker B1: the learning mark judges any block the ledger lists

The rule (`p1-judging-rules.md`): the mark is judged on the first 100 seeds of the registered first block,
once. It has no second try; decision 14 covers only the cells against the control.

- Use the same test of "the first block for this racing code" that `marks.mjs` uses after the merge, so the
  two tools cannot disagree about which block is the first. A folder whose plan is a second block, a retry
  (`after`), a rehearsal, a follow-up, or anything but the first block gets exit 2 with the reason and the
  name of the first block.
- Do not write the seed 1200001 into the tool.
- Tests: the verifier's case, a second block, a retry with `after` and a reason, and a folder of the first
  block itself (verdict as before).
- N6: after the merge the workflow writes both keys into each cell's `measure.json`. The tool refuses a
  folder whose cells carry different keys, or none. When marks3's third round arrives, `marks.mjs` will
  also compare the keys of its own checkout with the run's and refuse when they differ: `learning-mark.mjs`
  must do the same through the same function. Say in your report that this part waits for that merge.

## 3. S-a: the tool cannot tell whether the two columns are what they claim

- Require `switches.mind.knows === 'saw'` and `switches.arms.trunks.knows === 'none'`.
- Require what the rows themselves show: `trunksKnown` is an object in every row of the mind and null in
  every row of the arm `trunks`, and the mind's row is a mind's row, not the control's.
- Tests: the verifier's three wrong folders (columns swapped; the control's row in the mind's place;
  `switches.mind.knows` saying `none`). Each must exit 2 and say what is wrong.

## 4. N4: Garden Wall and Numa Woods

The rule wants both printed beside Rising Wolf with their intervals; they are not judged. A folder that
lacks either is not the registered shape: exit 2, naming what is missing.

## 5. The required check `verify` must fail unless every unit shard passed

On `main`, the required check `verify` runs the unit tests itself. On this branch they moved into the job
`unit` (five shards), and no required check waits for them, so a red unit shard would not block a merge.
The maintainer wants that closed (their decision 24), inside this pull request, without a change to the
branch settings.

- The check named `verify` concludes `failure` whenever any leg of `unit` did not succeed: failed,
  cancelled, timed out or skipped. It is never `skipped` itself, because a skipped required check counts as
  passing. It concludes `success` only when today's `verify` steps and every unit shard succeeded.
- The shards still start at once. Nothing waits before the tests begin, and no job runs twice.
- The name `verify` stays, since the branch settings name it. If you rename today's job, check every place
  that names it: the workflow files, tests that read them, guides.
- Pinned action versions stay as they are. A short comment says why the job always runs.
- State the semantics you rely on (what `needs.<job>.result` holds for a matrix job when one leg fails or
  is cancelled; what `if: always()` does for a job whose dependency failed), each with the passage of
  GitHub's documentation, fetched if your network allows and otherwise marked as from memory. Run
  `actionlint` if you can get it.
- You cannot start a run. The orchestrator makes one proof run on a separate branch (your head plus one
  failing test) to see `verify` fail. Say in your report which one-line test file to add so that exactly one
  unit shard fails, and what every job should then conclude.
- A small pull request from `main` (`claude/relate-ci-coverage`, another worker) makes the required check
  `coverage` fail when a coverage shard fails. Do not build that here; keep your change to `ci.yml` small
  so the two merge without trouble.

## 6. Shard table

Entries for the files that arrive with marks3, from its verifier's times (alone, Node 22): `marks` 50 s,
`measure-plan` 28 s, `marks-real` 18 s. Add what your own new tests cost. Then the usual check that no
shard is over its limit.

## 7. Hand-off

The rules of `common.md` and `fix.md` hold. No held-out seed is raced by you; made-up rows may carry labels
from 999000001, which are never raced.

At your final commit, alone on the machine: `pnpm format:check`; `pnpm build`; `pnpm offline`; `pnpm size`;
`pnpm test` as one command (`# tests`, `# pass`, `# fail`; never `node --test --test-force-exit`);
`node scripts/relate/frozen-policies.mjs --compare c6e3830ecbbbcd377752a7473dc66cd3a09b5962 --jobs 4`
(0 heats may differ); the silent-mind and tape checks you ran in stage 3. Run your mutants of
`learning-mark.mjs` again with the new ones for sections 2 to 4.

Report (up to 14,000 characters): the outcome first; the head; each section with what changed and the run
that shows it; the proof-run recipe of section 5; every changed assertion, before and after; what is not
verified; what the next reviewer should try first.
