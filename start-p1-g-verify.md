You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:verify.md
    git show FETCH_HEAD:p1-g.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you are the independent verifier of **piece G of package 1** (the comparison tool races the mind the game opens, with arms that each change one thing in it; the stand-in used by earlier experiments is proved equal to the graph; a plan for the next tuning-seed experiment). `verify.md` is your role brief and `p1-g.md` is the job brief; where they differ, `p1-g.md` wins. You did not write this code. Treat the builder's report as a claim.

Fixed for this run:
- The branch under verification: `claude/relate-p1-g`. HEAD: 42ec11de5ceced7bfb43be65942e88cbd4a549e1, which is your checkout (check with `git rev-parse HEAD`).
- BASE: 53fa118c0928a57b3c9550d31c4c5a46e5f4d95a.
- The builder's report is published beside the briefs as `p1-g-report.md`, and the plan it prepared as `p1-g-plan.json`. Open the report only at the step `verify.md` names.
- Your block of verification seeds: 20931 to 20960. They are for checking only. Mass start only: a pursuit start would race a held-out seed. Never a held-out seed (100001 and above).
- You push nothing, open no pull request and post nothing on GitHub. You change no tracked file on the branch; scratch copies and worktrees are yours.
- `scripts/relate/gossip.mjs` and `tests/split-field.test.js`, which the builder changed outside its list of files, are accepted as part of this piece: verify them like the rest.

Beyond the briefs, the orchestrator adds:

1. **A throw in the measures.** `trunksIn` in `scripts/relate/mind-measures.mjs` throws when a rider's 80 m view holds 6 or more trunks, 11 or more strikes or 300 or more edges (the brief's L3). The next experiment races 50 seeds a job on five courses, and one throw could end a whole job. Measure how near real heats come to each limit: on your seeds, on the five comparison courses and on the two courses with the densest trees you can find among the 14, rules 2 and rules 3, record the largest count of each kind a view held. Say what happens today when the limit is passed (which process ends, what is lost, what the output says). A limit a real heat can reach is a design fault: say what the sound fix is (and whether the same limit exists in the game's own read under `src/`, which is not this piece's file). This must be settled before the experiment starts, so give a clear answer.

2. **Arms that change nothing.** With `--candidate on`, the builder left `--ablate map` and `--ablate what-if` accepted although the candidate has both off, so such a column would race the candidate twice and present it as a comparison. The orchestrator's ruling is that the tool must refuse them like the other arms that change nothing. Confirm by a run that the two columns are equal heat for heat today, and list every other arm or split, with either mind, whose column equals another column of the same run.

3. **The proof that the old rows are unchanged.** The builder's proof A compared `--candidate on` with BASE with payoffs off on both sides. Say what the default is on each side, whether a plain `--candidate on` (no payoffs flag) races the same heats at BASE and at HEAD, and whether any saved figure of the earlier experiments depends on the difference.

4. **What the judging tools make of a real result.** At HEAD, race a tiny comparison (two tuning seeds, one course, both rules) with `compare.mjs --json` in the built-mind form the brief gives for the held-out run, and feed the file it wrote to `scripts/relate/marks.mjs` and to the plan check in `scripts/relate/measure-plan.mjs`. Report exactly what each says. A refusal there is a known open fault of other pieces (the saved settings now also carry `mind`, `knows` and `teach`): do not grade piece G for it, but give the exact message and the smallest change that would cure it.

5. **The plan.** Check `p1-g-plan.json` with `experiment-plan.mjs --branch claude/relate-exp-built-1` in a scratch clone, and time one seed of one of its cells on your machine, so that the time a cell of 50 seeds takes on a runner can be estimated. Say whether every arm in the plan changes something in the candidate.

6. **The new test's time.** Time `tests/minds-equal.test.js` alone (wall and CPU). Another branch of this pull request has since raised the unit shards to four and the coverage shards to nine in `scripts/test-shards.mjs`; say what entry this test needs there and whether nine coverage shards still hold it (the builder estimates 100 s plain and 130 s under coverage).

Your final message is your report in the form your briefs give, up to 20000 characters: the verdict line first; every requirement of the job brief with its grade and how you showed it; findings as blockers, should-fix and notes, each with a command or file and line that reproduces it; the items above; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
