You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:verify.md
    git show FETCH_HEAD:work2-design.md
    git show FETCH_HEAD:pace-t.md
    git show FETCH_HEAD:pace-t-verify-report.md
    git show FETCH_HEAD:start-pace-t-fix.md
    git show FETCH_HEAD:pace-t-fix-report.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you check **the fixes to piece T of work 2** (the shared ground of the paced comparison: one draw loop for tooling heats, and a trace of every message a turn sends). A first verifier passed piece T with findings (`pace-t-verify-report.md`); a fixer says they are fixed (`pace-t-fix-report.md`). Two builders (pieces A and B) build on this commit. You did not write any of it. Treat the fixer's report as claims: test them by running things.

Fixed for this run:
- HEAD, your checkout: `b9e3bfbc994a9b7f84cf90624d1dccefef673a0d` on `claude/relate-pace-t2` (check with `git rev-parse HEAD`). START: `42adbcc7ce7ad3dcd204ba8afaa5229d144c6309`, the head of `claude/relate-pace-t`, which the first verifier checked. The diff START..HEAD is six files: `scripts/relate/field-loop.mjs`, `scripts/relate/turn-trace.mjs` and four test files (`tests/held-out.js` is new). Nothing under `src/` may differ.
- `start-pace-t-fix.md` is the fixer's own starting message. What it says about pushing and about the fixer's seeds is not for you.
- Seeds: verification seeds 22931 to 22960 only, and tuning seeds 1 to 100 to repeat a run of the report.
- You change no tracked file, push nothing, open no pull request and post nothing on GitHub. Scratch copies and scratch scripts are yours.
- Never a held-out seed (100001 and above); a pursuit start only with `pursuit: 'par'`.
- Where this message and the briefs differ on the form of the report, this message wins.

Beyond the briefs, the orchestrator adds:

1. **S1 and S2 first.** S1: an event made at the Go was filed under draw 0. S2: the tests of the comparison of two traces could not fail. For each: reproduce at START, show it gone at HEAD, and mutate the fix (the draw of an event taken from the previous draw; `compareTraces` returning equal for traces that differ in one message's answer, one transaction number, one paired graph, one draw's length). `compareTraces(expected, actual, { answers: true })` is new: what does it compare with and without the option, and does its output say what it did not compare?

2. **Two formats.** A trace now has format 2 (`lengths` for each draw) and format 1 must still be read. Write a format 1 trace at START and read it at HEAD: the same comparison? A trace cut short, with a draw missing, or with a number as text: refused, with a message that names the place?

3. **The note the fixer left open:** the comparison of finishes stops at the first rider that differs. Show what a reader loses by it and grade it.

4. **The guard against held-out seeds.** The fixer raced one control heat on seed 100003 by accident (a fault planted in a scratch copy took the wrong branch) and added `tests/held-out.js` with `forbidHeldOut(t)`. Where is it called, and what does it stop? Then the wider question: list every way a script or a test in this checkout can race a seed of 100001 or above outside the gated workflow (`compare.mjs`, `minds-runner.mjs`, `heat-runner.mjs`, `field-loop.mjs`, the test helpers), by reading and with a stub in place of the race, never by racing one. Recommend the smallest guard that covers them all and say where it belongs.

5. **The builders on top.** Fetch `claude/relate-pace-a` (2cce96a) and `claude/relate-pace-b` (468c330) by name and trial-merge each with HEAD in a scratch clone: conflicts? Do each one's own test files pass on the merge (`tests/browser/pace.spec.js` needs a browser; see below)? Builder B says it will add the transaction number and the paired graph to its replay check once it has this commit: is there anything in HEAD that would make a replay of a real page's trace differ for a reason other than a fault?

6. **A browser, if you use one.** On these machines `/opt/pw-browsers/chromium` is a wrapper that drops the switch `--use-angle=swiftshader`; set `CHROMIUM_KEEP_GL_SWITCHES=1` or use the Chromium the checkout's own Playwright installs, and say which.

7. **The game's steps.** The game steps 2 ticks of 1/120 s for a drawn frame at 60 and 3 ticks of 1/90 s at 30, and a page takes 3 or 4 ticks a draw at 30 because the browser's time stamps step by 0.1 ms (a builder measured about 63% and 37%). Does the draw loop at HEAD take the length of each draw from the trace (format 2) so that a recorded page heat can be raced again tick for tick? Show it with a made-up trace whose draws alternate between 3 and 4 ticks.

8. **The whole.** `pnpm format:check`; `pnpm build`, `pnpm offline`, `pnpm size`; the focused test files of the change; `node scripts/relate/frozen-policies.mjs` if the branch has it (0 heats may differ); `pnpm test` once, alone on the machine, judged by its `# pass` and `# fail` lines (never `--test-force-exit`). Time each new test file alone: one that takes five seconds or more needs an entry in `scripts/test-shards.mjs`. Millisecond limits in several `src/relate` tests fail when test files run side by side and pass alone: run such a file alone before you call it a failure, and say which way you ran it.

9. **Grades.** Blocker: two traces that differ compared as equal; a heat of the frozen policies or of the default mind that differs between START and HEAD; a test that cannot fail for the thing it names. Should fix: anything a careful maintainer would want changed before the merge. Note: the rest. Give each finding an id, the file and line, and one command that shows it.

Your final message is your report in the form your briefs give, up to 20000 characters: the verdict line first; every requirement of the job brief with its grade and how you showed it; findings as blockers, should-fix and notes, each with a command or file and line that reproduces it; the items above; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
