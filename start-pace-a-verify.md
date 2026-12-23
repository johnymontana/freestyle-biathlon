You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:verify.md
    git show FETCH_HEAD:work2-design.md
    git show FETCH_HEAD:pace-t.md
    git show FETCH_HEAD:pace-a.md
    git show FETCH_HEAD:pace-a-verify.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you check **piece A of work 2, part 1** (a browser test page that keeps real time and records what eight rider minds send to the race worker, when it is answered, and what turns and records come of it, at normal speed and slowed down). Later pieces take their delays from this page, so its measurements must be right, and its test must fail when they are not. The builder's five reports (`pace-a-report.md` to `pace-a-report-5.md`) are claims, to be tested with recordings of your own, not facts; `pace-a-verify.md` is your job brief and says when to open them. You wrote none of it.

Fixed for this run:
- HEAD, your checkout: `d2f22e0a5d4a827bab5586e5b53998d8744769c8` on `claude/relate-pace-a` (check with `git rev-parse HEAD`). BASE: `f42f4167358990bf52c5e72428805b16c1ea652a`, the head of piece T on `claude/relate-pace-t2`. The diff BASE..HEAD is five files under `tests/browser/`. Nothing under `src/` or `tests/fixtures` may differ from BASE.
- You change no tracked file, push nothing and post nothing on GitHub. Scratch clones and scratch scripts are yours.
- Seeds: verification seeds 23951 to 24010 only, and tuning seeds 1 to 3 to repeat a run of the reports or for the smoke heat, which races seed 1. Never a seed of 100001 or above; a pursuit start derives seed + 100000, so race mass starts.
- If you use a browser: on these machines `/opt/pw-browsers/chromium` is a wrapper that drops the switch `--use-angle=swiftshader`; set `CHROMIUM_KEEP_GL_SWITCHES=1` or use the Chromium the checkout's own Playwright installs, and say which. The tests do not find a browser that is not the pinned build: `pace-a-verify.md`, "The browser", says how to point them at it without editing them.
- The builder's five reports, `pace-a-report.md` to `pace-a-report-5.md`, and the list of their claims, `pace-a-verify-claims.md`, are on the briefs branch. Open them only when `pace-a-verify.md` says so (its part 9), with `git fetch origin claude/relate-briefs` and then `git show FETCH_HEAD:<file>`.

Your final message is your report in the form your briefs give, up to 24000 characters: the verdict line first; every requirement of the job brief with its grade and how you showed it; findings as blockers, should-fix and notes, each with a command or file and line that reproduces it; the items above; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
