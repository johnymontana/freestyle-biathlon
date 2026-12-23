You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:verify.md
    git show FETCH_HEAD:start-p1-browser.md
    git show FETCH_HEAD:review-r1-browser-report.md
    git show FETCH_HEAD:p1-h-verify-report.md
    git show FETCH_HEAD:p1-browser-report.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you check **three fixes in the browser checks of pull request #432** (findings S2, W3 and B7 of the independent review), made by a fixer. The fixer says: turns whose decision was never read, and decisions that were missed, now count against the slow-device marks (S2); a sample is pooled only when page and race worker were really slowed by at least 0.85 of the rate asked for, and is raced again otherwise (W3); and the check at normal speed now gives the start gate the countdown of a 60 Hz screen, so that tips are passed before the race clock moves (B7). You did not write any of it. Treat the fixer's report (`p1-browser-report.md`) as claims: test them by running things, and look hardest where the report says it did not look.

Fixed for this run:
- HEAD, your checkout: `ea7b6802645f109e429bdd3da448a8788656d1d6` on `claude/relate-p1-browser` (check with `git rev-parse HEAD`). START: `97371ae261d0213a1bafa83f60b03c7ab15a5858`, the head of pull request #432 (`git merge-base HEAD origin/claude/relate-decisions` after a fetch by name prints it). The diff START..HEAD is three files: `tests/browser/frame-budget.spec.js`, `tests/browser/race-worker-cpu.js` and the new `tests/mind-late.test.js`. Anything else changed is a finding.
- `start-p1-browser.md` is the fixer's own starting message: read it for what the job was and which rules bound it. What it says about pushing is not for you.
- Seeds, where a check needs heats of your own: verification seeds 22961 to 22990 only, and tuning seeds 1 to 100 to repeat a run of the report.
- **The browser.** On these machines `/opt/pw-browsers/chromium` is a wrapper that drops the switch `--use-angle=swiftshader`; an earlier verifier found (`p1-h-verify-report.md`, S2) that frame figures taken through it cannot be compared with GitHub's, because each worker reply then waits a whole drawn frame. Use the Chromium that the checkout's own Playwright installs if you can get it (`pnpm exec playwright install chromium`; if the network refuses, do not fight it), or set `CHROMIUM_KEEP_GL_SWITCHES=1` for the wrapper. Say in the report which build you used and which way, for every figure.
- You change no tracked file, push nothing, open no pull request and post nothing on GitHub. Scratch copies and scratch scripts are yours.
- Never a held-out seed (100001 and above); a pursuit start only with `pursuit: 'par'`.
- Where this message and the briefs differ on the form of the report, this message wins.

Beyond the briefs, the orchestrator adds:

1. **The countdown first (B7).** Read what the gate measured at START and what it measures at HEAD. Does the change make the check truer to the game on a real 60 Hz screen, or does it only make the check pass? The game itself is unchanged, so say plainly what a player's page does in the countdown at 60 and at 30 drawn frames a second, and whether the test now stands in for that. The fixer says four broken gates each fail: build those four and two of your own (the countdown shortened to nothing; a tip delivered only after Go).

2. **A failure another worker saw.** A builder on another branch ran `THROTTLE=1 node --test tests/browser/frame-budget.spec.js` (after `pnpm build`) at a commit just before START and got "no time for an exchange before the start": 11 gate steps where over 16 are required. It fails the same way on a second clone. That machine used the wrapper without the switch above. GitHub's `frames` job is green on START. Reproduce at START and at HEAD, with and without `CHROMIUM_KEEP_GL_SWITCHES=1`: what causes it, and does B7 cure it, hide it, or not touch it? A check that fails on an unchanged game on a healthy machine is a failing test: say which side of that line this is.

3. **W3, the measured slowdown.** Follow the arithmetic: the median of five pairs of 65 ms slices for the page and for the race worker, before and after each sample; under 0.85 of the rate a sample is not pooled and is raced again, up to three spares. Can a run pass with fewer pooled samples than it promises? What happens when every spare is refused (it must fail, never pass)? Show it with a throttle the machine cannot reach, and with busy processes beside the browser. The fixer says a throttle really at 2.6 reads 2.8 and is refused: check the reading against your own timing of a fixed loop.

4. **The job's time limit.** The fixer warns that a third sample on GitHub (about 16 minutes each) could exceed the 45-minute limit of the job. Read every workflow file that runs this spec (`.github/workflows/`), add up a worst honest case (install, build, samples, spares), and say whether a healthy run can now time out, and what the smallest remedy would be. Workflow files are not changed on this branch; if a remedy needs one changed, name the file and the line and stop there.

5. **S2, the count.** `(late + missed) / turns` under 0.02 with unread turns in the denominator, over at least 150 turns, and `tests/mind-late.test.js`. Mutate: unread turns counted as finished; missed decisions left out of the numerator; 0.02 made 0.2; the 150 guard removed; the committed share judged over all turns and not over finished ones. Which test fails for each? Then plant the reviewer's own faults from `review-r1-browser-report.md` (decisions lost; the throttle not reached; the countdown starved) in a scratch copy of the game or the harness and show that HEAD's check fails for each and START's did not.

6. **Run it.** Three full runs at `THROTTLE=4 SLOW_RACE_WORKER=1` and one at `THROTTLE=1`, after `pnpm build`: turns, late, missed, unread, failed, committed, the page's median and p95, and how long each run took on your machine. The fixer did not run `pnpm test`, `pnpm offline` or `pnpm size`: you do. `Glacier-Rush.html` may hold no Relate string, and nothing under `tests/browser/` may reach `dist/`.

7. **The whole.** `pnpm format:check`; `pnpm build`, `pnpm offline`, `pnpm size`; the focused test files of the change; `node scripts/relate/frozen-policies.mjs` if the branch has it (0 heats may differ); `pnpm test` once, alone on the machine, judged by its `# pass` and `# fail` lines (never `--test-force-exit`). Time each new test file alone: one that takes five seconds or more needs an entry in `scripts/test-shards.mjs`. Millisecond limits in several `src/relate` tests fail when test files run side by side and pass alone: run such a file alone before you call it a failure, and say which way you ran it.

8. **Grades.** Blocker: a check that passes for a broken game; a check that fails for an unchanged game on a healthy machine; a mark computed otherwise than #430 states it (late turns under 2% over at least 150 turns, at least 90% of finished turns committing all writes, page median under 3.5 ms and p95 under 7 ms at four times slowdown). Should fix: anything a careful maintainer would want changed before the merge. Note: the rest. Give each finding an id, the file and line, and one command that shows it.

Your final message is your report in the form your briefs give, up to 22000 characters: the verdict line first; every requirement of the job brief with its grade and how you showed it; findings as blockers, should-fix and notes, each with a command or file and line that reproduces it; the items above; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
