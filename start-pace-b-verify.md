You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:verify.md
    git show FETCH_HEAD:work2-design.md
    git show FETCH_HEAD:pace-t.md
    git show FETCH_HEAD:pace-b.md
    git show FETCH_HEAD:pace-b-verify.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you check **piece B of work 2** (a simulated slow race worker for Node tooling, behind the game's own client and host, which holds each answer back on a simulated clock and can replay a heat recorded in a real browser). Later pieces put measured times and the comparison's slow columns on it, so it must behave as the real worker does, and its tests must fail when it does not. The builder's four reports (`pace-b-report.md`, `pace-b-report-2.md`, `pace-b-report-3.md`, `pace-b-report-4.md`) are claims, to be tested with heats and recordings of your own, not facts; `pace-b-verify.md` is your job brief and says when to open them. You wrote none of it.

Fixed for this run:
- HEAD, your checkout: `f89264418c22baf21b5106f41ca2cc646f502840` on `claude/relate-pace-b` (check with `git rev-parse HEAD`). BASE: `f42f4167358990bf52c5e72428805b16c1ea652a`, the head of piece T on `claude/relate-pace-t2`. The diff BASE..HEAD is five files. Under `src/` only `src/relate/race-client.js` may differ from BASE, and nothing under `tests/fixtures` or `src/assets`.
- You change no tracked file, push nothing and post nothing on GitHub. Scratch clones and scratch scripts are yours.
- Seeds: verification seeds 24071 to 24130 only, and tuning seeds 1 to 3 to repeat a run of the reports. Never a seed of 100001 or above; a pursuit start derives seed + 100000, so race mass starts.
- If you use a browser: on these machines `/opt/pw-browsers/chromium` is a wrapper that drops the switch `--use-angle=swiftshader`; set `CHROMIUM_KEEP_GL_SWITCHES=1` or use the Chromium the checkout's own Playwright installs, and say which. The tests do not find a browser that is not the pinned build: `pace-a-verify.md`, "The browser", says how to point them at it without editing them.
- The builder's four reports, `pace-b-report.md`, `pace-b-report-2.md`, `pace-b-report-3.md` and `pace-b-report-4.md`, and the list of their claims, `pace-b-verify-claims.md`, are on the briefs branch. Open them only when `pace-b-verify.md` says so (its part 9), with `git fetch origin claude/relate-briefs` and then `git show FETCH_HEAD:<file>`.

Beyond the briefs, the orchestrator adds:

1. **The cost of the new tests.** Give the wall time of `tests/slow-worker.test.js` and `tests/race-client.test.js` alone, plain and under `pnpm test:coverage`, and the time of each test in them (the test runner prints it). The unit tests of this repository are shared among CI runners by measured time, and the lane's other branch has about 15 seconds of room. Say which tests take the time, and for the three slowest whether a shorter heat, fewer seeds or a hand-made trace would catch the same planted faults of part 6: try it for one of them and report what you found. Do not grade the time itself as a blocker.

2. **The trace tool moved on.** Since BASE the trace tool's branch has a third round (`a6ca1d1b04cdfd03f885590fd3b917abff95f993` on `claude/relate-pace-t2`, not yet checked, not merged into HEAD). Its builder says a caller's test that cuts a trace short must change two lines to keep passing. After everything else, make a scratch merge of that commit into HEAD (`git fetch origin claude/relate-pace-t2`), run `node --test tests/slow-worker.test.js tests/race-client.test.js tests/turn-trace.test.js` on it, and report what fails and whether the failure is in the test's own handling of the trace or in the worker. Change nothing to make it pass; this is a note for the next step, not part of your verdict.

Your final message is your report in the form your briefs give, up to 24000 characters: the verdict line first; every requirement of the job brief with its grade and how you showed it; findings as blockers, should-fix and notes, each with a command or file and line that reproduces it; the items above; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
