You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:prefix.md
    git show FETCH_HEAD:prefix-verify.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you are the independent verifier of **the four small fixes on pull request #432** (a wider pool of verification seeds, the timing script on Node 22, a guide sentence on the timing limit, and room in the CI shards for the new slow tests). `prefix-verify.md` is your job brief and `prefix.md` is the builder's brief. You did not write this code. Treat the builder's report as a claim.

Fixed for this run:
- The branch under verification: `claude/relate-prefix`. HEAD: a41ee054344f5bd4de2a32f7c562c1e32bc72b63, which is your checkout (check with `git rev-parse HEAD`).
- BASE: 53fa118c0928a57b3c9550d31c4c5a46e5f4d95a.
- The builder's report is published beside the briefs as `prefix-report.md`. Read it after you have your own view of the diff.
- You push nothing, open no pull request and post nothing on GitHub. You change no tracked file on the branch; scratch copies are yours.
- No seed block is needed. If a check needs a heat, use tuning seeds 1 to 100, mass start only. Never a held-out seed (100001 and above).

Beyond the briefs, the orchestrator adds:

1. **The shard counts.** The builder raised the unit shards from three to four and the coverage shards from eight to nine, in `.github/workflows/ci.yml` and `scripts/test-shards.mjs`. Check every place that must agree with those counts (the workflow's matrices, the line that merges the coverage files, any test of the shard plan, the guide), and that every test file lands in exactly one shard of each plan. Say whether a required check of the repository could now pass while a shard was never run.

2. **Which checks wait for which jobs.** The builder reports that the `verify` job does not wait for the unit shards, so that a red unit shard would not block a merge through the required checks (`verify`, `browser`, `frames`, `coverage`, `quality`). Read `ci.yml` and say exactly which jobs each of those five checks depends on, and which jobs of the workflow no required check covers. Change nothing; this goes to the maintainer.

3. **Files still to come.** Other branches of this pull request add `tests/minds-equal.test.js` (about 100 s plain, 130 s under coverage, the builder's estimate) and smaller test files. Say by the arithmetic of `scripts/test-shards.mjs` whether four and nine shards still hold them, and what entries and counts would.

Your final message is your report in the form your briefs give, up to 20000 characters: the verdict line first; every requirement of the job brief with its grade and how you showed it; findings as blockers, should-fix and notes, each with a command or file and line that reproduces it; the items above; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
