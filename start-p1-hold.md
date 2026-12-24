You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:p1-hold.md
    git show FETCH_HEAD:paddock-p0-skeptic-report.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you fix one fault in how a rider's mind goes round a tree it learned of: today it can steer round that tree into the tree next to it. The job brief `p1-hold.md` has the evidence, the rule, the tests and the measurements.

Fixed for this run:
- BASE, your checkout: `a85a87de3aa126330ba2848a39735b24dccb16d8`, the head of pull request #432 (check with `git rev-parse HEAD`). Your branch: `claude/relate-p1-hold`. Push only there, as commits on top of BASE.
- Seeds: tuning seeds 1 to 100 only. Never a seed of 100001 or above in anything you run; a pursuit start derives seed + 100000, so keep to small seeds. The seeds the skeptic's report names (23291 to 23390) are spent verification seeds: do not race them.
- You may change only the files section 2 of `p1-hold.md` allows. `common.md` names decisions 1 to 20 of issue #430; the issue's body now holds 32, and all of them apply.
- Of `paddock-p0-skeptic-report.md` you need section 4 (the addendum) and the tables by tree. The rest is about an experiment on another branch (`d18edc4`), which you do not build on and need not fetch.
- Install with `pnpm install --frozen-lockfile`. Node 22.12 or later. No browser is needed for this job.

Beyond the briefs, the orchestrator adds:

1. **First, before any change: reproduce the fault on tuning seeds.** Race the game's mind and the control on Iceberg Lake, rules 2 and 3, at 30 drawn frames, and count the falls at each of the three trees. Then trace one rider that falls at 1768 m while it holds the tree at 1794 m, and show that it passes 1768 m when that one hold is removed. If you cannot reproduce it, stop and report what you found instead.

2. **If a premise of the brief is false against the code, say so at the top of your report and do the part that still stands.** The brief was written from another worker's report and a short reading of `src/rivals/holds.js`.

3. **When you are done, stay available.** A fresh verifier will check your commit on seeds you did not use, and its findings come back to you.

Your final message is your report in the form your briefs give, up to 9000 characters: the outcome first (is the swap on Iceberg Lake gone, and what did it cost elsewhere); the commit you pushed; the rule as built, in five lines; your decisions with the test that holds each; the tables of section 4; properties 1 to 7 with how each was shown; the hand-off checks; the wording for the two documents; what is not verified. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
