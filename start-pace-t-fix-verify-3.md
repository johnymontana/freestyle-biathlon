You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:verify.md
    git show FETCH_HEAD:work2-design.md
    git show FETCH_HEAD:pace-t.md
    git show FETCH_HEAD:pace-t-fix-verify-report-2.md
    git show FETCH_HEAD:pace-t-fix-3.md
    git show FETCH_HEAD:pace-t-fix-report-3.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you check **the third round of fixes to piece T of work 2** (the shared ground of the paced comparison: one draw loop for tooling heats, and a trace of every message a turn sends, with a comparison of two traces). A verifier passed the second round with findings (`pace-t-fix-verify-report-2.md`: S2 to S4, N1 to N7). `pace-t-fix-3.md` turned them into ten items for the fixer, and the fixer says all ten are settled (`pace-t-fix-report-3.md`: claims, to be tested, not facts; open it last, after you have your own results). Two builders build on this commit. You wrote none of it. `work2-design.md` and `pace-t.md` say what the piece is for; `verify.md` is your role brief.

Fixed for this run:
- HEAD, your checkout: `a6ca1d1b04cdfd03f885590fd3b917abff95f993` on `claude/relate-pace-t2` (check with `git rev-parse HEAD`). CHECKED: `f42f4167358990bf52c5e72428805b16c1ea652a`, the commit the last verifier passed. FIRST: `42adbcc7ce7ad3dcd204ba8afaa5229d144c6309`, the head of `claude/relate-pace-t`. The diff CHECKED..HEAD is two commits. Nothing under `src/` or `tests/fixtures` may differ from FIRST.
- You change no tracked file, push nothing and post nothing on GitHub. Scratch clones and scratch scripts are yours.
- Seeds: verification seeds 24191 to 24220 only, and tuning seeds 1 to 100 to repeat a run of the report. Never a seed of 100001 or above; a pursuit start derives seed + 100000, so race mass starts, or a pursuit only with `pursuit: 'par'`.
- If you use a browser: on these machines `/opt/pw-browsers/chromium` is a wrapper that drops the switch `--use-angle=swiftshader`; set `CHROMIUM_KEEP_GL_SWITCHES=1` or use the Chromium the checkout's own Playwright installs, and say which.

Beyond the briefs, the orchestrator adds:

1. **Item 1 (S2), a message in the wrong draw.** Record traces of at least 20 real eight-mind heats of your own seeds (rules 2 and 3; unpaced, at 60 and at 30 draws). All must be accepted undamaged. Then damage copies one at a time, your own way: a message moved one draw later, one sooner, two draws, into the countdown, past the last draw; two messages exchanged across a draw's edge; a move hidden by also changing the draws' message counts; a move of a message that is still open at the end. For each: refused or accepted, and whether the message names the place. Say which moves cannot be made on an unpaced trace and why.

2. **Item 2 (S3), the format number.** Write a trace at FIRST, at `b9e3bfbc994a9b7f84cf90624d1dccefef673a0d` and at CHECKED, and read each at HEAD: what happens, and does a refusal say plainly that an older writer wrote the trace and that it must be written again? Fetch `claude/relate-pace-a` and `claude/relate-pace-b` by name: is any trace file committed there that HEAD refuses, and does any test there build a trace by hand with the old number?

3. **Item 3 (S4), the helper.** `tests/held-out.js` is said to be `tests/only-seeds.js` now, with `onlySeeds(t, ...seeds)` refusing every seed a test does not name. Show what it stops, with a stub in place of a race: a second heat of another seed, a pursuit start that derives seed + 100000, a par start. Race no seed of 100001 or above yourself. One changed test used to check that a seed at or above 100001 is refused and now checks that any seed but its own is refused: is everything the old test guarded still guarded? Is the old name gone everywhere in this checkout, and what must the two builders change when they merge?

4. **Items 4 and 5 (N1 to N3), finishes.** The last verifier's six surviving faults are said to be caught now. Plant them again from its report, and variants of your own, in a scratch clone: which test fails for each? Then build pairs of traces: one rider cut from the front of eight, from the middle, from the end; the same finishes with riders in another order; a rider renamed; a rider who finishes in one trace only; a rider twice. Show the text and the fields of the difference for each, and say whether the count of riders is right.

5. **Item 6 (N4), a message open at the end.** The fixer found that the writer can leave a message without an answer when a heat ends, and chose: such a trace is accepted; a default comparison says in its text that answers were not compared; an open message that still holds a cost or an error is refused; an answer dropped with all it held looks like a message left open and only a comparison with `answers: true` shows it. Build each case from your own traces and show what happens. Then the question that matters: through this hole, can any caller call two different heats equal? Read every call of `compareTraces`, `checkTrace` and `firstDifference` in this checkout and on the two builders' branches, say which pass `answers: true`, and grade what is left.

6. **Items 7 to 10 (N5, N6, N7, the header).** With `minds: false`, does the text say exactly what was compared and what was not? Is a null entry in each of the lists refused with its place? Read the header as a builder who knows nothing else would: are the start and the end of a trace defined well enough to build a writer from, and is the sentence on the paddock true (read where the paddock is opened)? Build a trace with an answer that arrives after the last draw, one in a later gap, and one with a message the last draw does not count, and show what `checkTrace` does with each.

7. **The tests that changed.** The maintainer's rule: never skip, delete or loosen a test to get green. Read `git diff CHECKED HEAD -- tests` in full. For every changed or removed case: what it guarded before, what guards that now, and whether the change was forced. Then plant at least 25 faults of your own in `scripts/relate/turn-trace.mjs` and the helper, one at a time and well formed, and list which test fails for each and every one that survives.

8. **The builders on top.** Trial-merge `claude/relate-pace-b` and `claude/relate-pace-a` (their heads as you fetch them) with HEAD in scratch clones: conflicts, and which tests fail? The fixer says the slow worker's test file needs two changed lines where it cuts a trace short, and names them in its report: apply exactly those in the scratch merge and report the result, and whether the test still tests what it did before. For the page's branch, say what breaks in `tests/browser/` (the format number, saved traces, the helper's new name) by running if you can, else by reading.

9. **The whole, at HEAD, alone on the machine:** `pnpm format:check`; `node --test tests/turn-trace.test.js tests/turn-trace-compare.test.js tests/heat-field.test.js tests/test-shards.test.js`; `pnpm test` as one command (give `# tests`, `# pass`, `# fail` and the time; never `--test-force-exit`); `node scripts/relate/frozen-policies.mjs --compare <a checkout of FIRST>` (0 heats may differ; the option takes a checkout, not a commit id); `git diff --stat 42adbcc7ce7ad3dcd204ba8afaa5229d144c6309 HEAD -- src tests/fixtures` must print nothing. Time the two trace test files alone, plain and under the repository's coverage command, and say whether their entries in `scripts/test-shards.mjs` are still plausible. Millisecond limits in several `src/relate` tests fail when files run side by side and pass alone: rerun such a file alone before calling it a failure, and report both.

10. **Grades.** Blocker: a damaged trace accepted where a comparison would then call two different heats equal; two traces that differ compared as equal by a caller that exists; a loosened or needlessly deleted test; a heat of the frozen policies that differs. Should fix: anything a careful maintainer would want changed before the merge. Note: the rest. Give each finding an id, the file and line, and one command that shows it. Your verdict line is one of PASS, PASS WITH FINDINGS (no blocker) or FAIL.

Your final message is your report in the form your briefs give, up to 16000 characters: the verdict line first; every requirement of the job brief with its grade and how you showed it; findings as blockers, should-fix and notes, each with a command or file and line that reproduces it; the items above; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
