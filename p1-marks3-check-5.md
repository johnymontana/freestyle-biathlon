# Short check: the judging tool's fourth round, second part

Written on 2026-12-25 for the verifier of the judging tools (you checked the third round at
`048d315c` and wrote none of this code). The fixer's report is `p1-marks3-report-5.md`; its first
report of this round is `p1-marks3-report-4.md`. Every line of both is a **claim**. Work read-only.

## What to check out

`claude/relate-p1-marks3` at `3bcb59f5a06be35bd79b88496a756a269d90fc86` (fetch the branch by name).
Verified by the orchestrator: it holds the joined head of the pull request (`bfa54d4c`) and the
second interval tool's head (`656aa7a2`); `src` and `tests/fixtures` equal the joined head's; and
`scripts/relate/paired-check.mjs` is byte for byte `656aa7a2`'s. The fixer says some commits between
`3decc71f` and `77cd6398` do not load; only the head is judged.

## What to decide

1. **Your own findings of round 3** (F1, F2, F3, N1 to N3 and the two faults of your twelve that
   went uncaught): closed, partly closed or open. Plant each fault again and see it fail.
2. **Learning on is refused in every plan.** `checkPlan` used to accept `learning: on` with
   `ablate: []`. Try every form: with and without arms, a first block, a second block, a follow-up,
   a rehearsal, a manual start. Five tests changed what they set (`senses: off` in place of
   `learning: on`) to show two plans differing: is any of them weaker for it?
3. **The first interval tool refuses on a changed checkout and on code that is not the registered
   code** (the orchestrator's ruling 1). Both forms, and that its interval is untouched: the same
   rows give the same interval to the digit before and after the round.
4. **A trial with `--ledger` now exits 10 and 11** in place of 0 and 1, and the test helpers map 10
   and 11 back after checking the trial signs. Is any older assertion weaker now? Could a real
   verdict be taken for a trial or a trial for a verdict, by exit code or by the printed line?
5. **The run book, walked word for word** against a local bare origin, as you did before: the
   rehearsal (exit 2 with the guide's exact line), the first block, a follow-up, a second block for
   one cell, and the three steps after a lost run. Then all three tools on the same folders: they
   must agree wherever the guide says they agree, and an exit code counts only beside its PASS or
   MISS line. The second interval tool below 500001 must give information only, exit 2, and never
   print PASS or MISS.
6. **The shared held-out line.** A new test in `tests/held-out.test.js` holds the gate and the
   second tool to the import from `held-out.mjs` and lets no other script there hold that number.
   The fixer says it reads text and would miss the number written as a sum. Is that gap worth
   closing, and how cheaply?
7. **One question the fixer leaves to the orchestrator:** the first interval tool judges only a
   first block that has no `after`. If a first block is lost before it races, its replacement gets a
   verdict from `marks.mjs` and none for the learned trees. The orchestrator's ruling: that stays as
   it is, and the run book's sentence stands; a replacement block counting for the learning mark
   would change a registered rule, and that question goes to the maintainer if it ever arises. Say
   whether the run book states this plainly enough that the person running the block cannot miss it.

## Rules

`common.md` and `review2-common.md`: change no tracked file in what you report on, push nothing,
post nothing on GitHub, start no workflow; **never race or register a seed from 500001 up**, and
never write a real held-out block into a ledger outside a scratch copy; mark each statement [run],
[read] or [inferred]. A full `pnpm test` is not asked for. If you need to race, your seeds are
24441 to 24450.

## Report

By message to the orchestrator, at most 6,000 characters, outcome first: PASS, PASS WITH FINDINGS
or FAIL for a held-out run; a row for each point above; anything new as "must fix", "should fix"
or "note"; and what you did not check.
