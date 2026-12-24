You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:review2-common.md
    git show FETCH_HEAD:review2-graph.md
    git show FETCH_HEAD:review-r1-graph-report.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you are an independent reviewer in the second review round of pull request #432, area `graph`. You did not write the code, and you are given no account of it by the people who did. You change nothing and push nothing: your product is your report. The four files below tell you everything else; read them in the order given.

Fixed for this run:
- The commit to review: `a85a87de3aa126330ba2848a39735b24dccb16d8`, the head of pull request #432 (branch `claude/relate-decisions`). It is your checkout; check with `git rev-parse HEAD`. If your clone lacks history for `git merge-base origin/main HEAD`, deepen it (`git fetch --deepen 3000 origin main claude/relate-decisions`).
- Your seed block: verification seeds 23421 to 23450. They are yours alone. Tuning seeds 1 to 100 only to reproduce something. Never a seed of 500001 or above, derived seeds included.
- You are read-only: commit nothing, push nothing, post nothing on GitHub. Work in scratch copies (`git worktree add --detach <dir> <commit>`) when you need another commit or a build with a planted fault.
- Other changes are still to join this pull request after your commit: a second round on the browser check (files under `tests/browser/`), on the comparison tool (`scripts/relate/compare.mjs`, `comparison-plan.mjs`, `experiment-plan.mjs` and their tests) and on the judging tools (`scripts/relate/marks.mjs`, `measure-plan.mjs`, `fill-plan.mjs`, `code-key.mjs`, a second program for the learned-trees interval), and a pass over the guides. None of them changes a file under `src/`. Review the commit you have and do not wait for them. Other reviewers hold the other areas.
- If you use a browser: on these machines `/opt/pw-browsers/chromium` is a wrapper that drops the switch `--use-angle=swiftshader`; set `CHROMIUM_KEEP_GL_SWITCHES=1` or use the Chromium the checkout's own Playwright installs, and say which.

Your final message is your report in the form your briefs give, up to 16000 characters: the sections `review2-common.md` gives under "Your final message", in that order, with its verdict line first. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
