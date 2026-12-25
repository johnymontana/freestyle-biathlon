# Job brief: the judging tools of #432, a last small round before the first block

Written on 2026-12-25 for the fixer of the judging tools. You continue on your own branch,
`claude/relate-p1-marks3`, from `3bcb59f5a06be35bd79b88496a756a269d90fc86`. Merge nothing into it.
The verifier passed that head as fit for a held-out run (`p1-marks3-verify-report-5.md`: read it
first; its statements are claims until you have seen them). It leaves one thing to fix and two
small notes. All three change the code key, so they go in now, before any block is registered.
Nothing else changes in this round.

## The three items

**1. The run book does not warn where the reader is (the verifier's point 7).** A first block that
*started nothing* is replaced with `--after`. For such a replacement `marks.mjs` gives a verdict,
`learning-mark.mjs` gives none (exit 2, "is a retry after plan ..."), and `paired-check.mjs` prints
PASS or MISS (exit 0 or 1). The run book says so only in one sentence at the end of "After a lost
run", which someone whose block merely started nothing does not read. Add, in `CONTRIBUTING.md`:
- after the sentence "Register new ones under a new id with `--after p1-final --reason "..."`, where
  `p1-final` is the block that started nothing.": "Such a block can settle the falls and overtakes
  marks only. The learned trees then have no verdict, whatever `paired-check.mjs` prints: stop there
  and ask the maintainer, with the run that started nothing as the evidence."
- the same as a sixth point of the list that begins "Five things can go wrong" (and make it six).
The orchestrator's ruling stands: the first interval tool keeps judging only a first block without
`after`. Do not change that rule, and do not change `scripts/relate/paired-check.mjs`: it must stay
byte for byte `656aa7a2`'s.

**2. A trial's last line can be taken for a verdict when copied alone (first note).** With
`--ledger` a trial ends in a line that begins `PASS:` or `MISS:`; the `TRIAL` line stands above the
table. Make that last line begin `TRIAL, not a verdict: ` in every tool that prints a trial, and
hold it with a test. The helpers that tell a trial from a verdict by its signs must still do so,
and no real verdict's line may change.

**3. The shared held-out line (point 6).** The test in `tests/held-out.test.js` reads text and
misses the number written as `5e5` (the verifier wrote `from < 5e5 + 1` in a tool and both test
files still passed). Add that spelling to its pattern, and any other spelling you can think of that
costs one alternative each (`500_001`, `5e5`, `500001n`). Plant each and see the test fail.

## Rules

`common.md` holds the rules that do not bend: never loosen, skip or delete a test to get green; no
mark or registered rule moves in this round; register no block and race no seed from 500001 up.
Change nothing under `src/`, `.github/` or `docs/`, and no `AGENTS.md`. Push only to
`claude/relate-p1-marks3`, no force. Open no pull request and post nothing on GitHub.

## Report

By message to the orchestrator, at most 3,000 characters, outcome first: the head's full commit
id; one line for each item with the test that holds it; the result of the nine test files of the
judging tools (`marks`, `marks-real`, `paired-check`, `measure-plan`, `learning-mark`,
`first-block`, `held-out`, `fill-plan`, `code-key`: tests, pass, fail); `pnpm format:check`; whether
any wall time in the shard table needs to change; and what you did not run. A full `pnpm test` is
not asked for: the join runs it.
