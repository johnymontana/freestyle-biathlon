You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:verify.md
    git show FETCH_HEAD:p1-join.md
    git show FETCH_HEAD:start-p1-join.md
    git show FETCH_HEAD:review-r1-tools-report.md
    git show FETCH_HEAD:review-r1-tests-report.md
    git show FETCH_HEAD:p1-judging-rules.md
    git show FETCH_HEAD:p1-g-verify-report.md
    git show FETCH_HEAD:p1-join-report.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you check **the second stage of the join fixer's work on pull request #432**: fixes to the comparison tools and tests after an independent review (findings X1, T12, T11, G4, G1, T10, T6, W2, S1, S3, S7, S11), and one new tool, `scripts/relate/learning-mark.mjs`, which judges a hard mark of the pull request. You did not write any of it. Treat the fixer's report (`p1-join-report.md`) as claims: test them by running things, and look hardest where the report says it did not look.

Fixed for this run:
- HEAD, your checkout: `e879cdc8e091caadb0ef08174bcc712553c963d8` on `claude/relate-p1-join` (check with `git rev-parse HEAD`). START: `97371ae261d0213a1bafa83f60b03c7ab15a5858`, the head of pull request #432. `git diff --stat START HEAD` lists 18 files, none under `src/`, `tests/fixtures` or `src/assets`: anything else is a finding.
- `p1-join.md` and `start-p1-join.md` are the fixer's own brief and starting message: read them for what the job was. What they say about merging, pushing and the fixer's seeds is not for you. Stage 1 (the merges) is already verified; stage 3 has not begun.
- `p1-judging-rules.md` is the rule by which #432 will be judged, as registered on issue #430 before any held-out seed was raced. `learning-mark.mjs` must do exactly what its section "Learned trees on against off" and the two later additions say.
- Seeds: verification seeds 22681 to 22740 only (nobody has raced them), and tuning seeds 1 to 100 to repeat a run of the report. To give a made-up folder the shape of a registered block you may LABEL rows with seeds from 999000001 on; you never race such a seed.
- You change no tracked file, push nothing, open no pull request and post nothing on GitHub. Scratch copies and scratch scripts are yours.
- Never a held-out seed (100001 and above); a pursuit start only with `pursuit: 'par'`.
- Where this message and the briefs differ on the form of the report, this message wins.

Beyond the briefs, the orchestrator adds:

1. **`learning-mark.mjs` first.** Before you open it, write your own computation from the rule text alone, in any language your machine has: pairs by course, seed, rule set and pacing; the mean of on minus off over the 200 pairs of Rising Wolf at a pacing; 10,000 resamples that each draw 100 seeds with replacement and take both pairs of every seed drawn; the 2.5th and 97.5th percentiles; pass when the upper end is below zero, unpaced and again at 30. Then race real cells on your seeds the way the workflow's compare step does (read `.github/workflows/mind-frames.yml` for the exact `compare.mjs` command and what it writes), build folders from them, and run both. Means must agree exactly and interval ends within 0.05. Then try to make the tool give a verdict it should not: a missing seed, a seed twice, a cell that straddles the first 100 seeds, two commits, two plans, other settings, a cell of another arm in the mind's place, the 60-frame cells, a later block, rules 2 without rules 3, off and on swapped. Does it resample seeds, or single pairs? Show it with data in which a seed's two pairs are alike, and data in which they are opposed. A second tool was written elsewhere by someone who never saw this one, and a third person will compare the two: do not look for it.

2. **The gate of the experiment branch (T11, T12, G4).** An experiment may start only from a commit that changes the plan alone, with a new id, and never with a pursuit start or a held-out seed. Try to get round each refusal in a scratch clone with no push address: a merge commit as the last commit; a plan commit followed by a revert of it; a rename of the plan; two plan commits in one push; a plan whose arms name the built mind's dead arms; a seed range that ends at 100001. For each: started or refused, and the message.

3. **Piece G's open findings.** Another verifier checked the commit before START (`p1-g-verify-report.md`) and found: B1, with `--candidate on` the arms `map`, `what-if` and `knowledge` race the mind's column twice though the usage text says such arms are refused; S1, `--ablate trunks,knows-own` is accepted though the two arms race the same heats; S2, no test sees whether `compare.mjs` races the arms it names; S3, `trunksIn` in `scripts/relate/mind-measures.mjs` throws a whole job away when one view holds 11 strikes, 6 trunks or 300 edges. The fixer's commit 8358e32 (G1) refuses arms that change nothing: is B1 cured at HEAD in every mode (`--candidate on` and `off`, `--mind built` and `present`, `--ablate` and `--split`)? S1, S2 and S3 are not yet fixed: confirm that each still reproduces at HEAD and give the commands, so that the next fixer starts from a current reproduction. For S3 say how near the limit a real heat comes on Rising Wolf on your seeds (largest view seen), under rules 2 and 3.

4. **Every other finding.** For X1, T10, T6 (`effects.mjs` reading a folder whose cells race one course each), W2, S1 (the test of the stand-in against the graph asks first that a rider held), S3 (`tests/compare-control.test.js`), S7 (`tests/memory-census.test.js`) and S11: reproduce the fault at START, show it gone at HEAD, and make at least one mutant of the fix that its test must catch. Read each assertion the fixer changed in an existing test: weaker, stronger or the same?

5. **Two commits that fail alone.** The report says adc1f1c and 8358e32 do not pass two tests on their own. Which tests, why, and does HEAD pass them? It matters only for someone bisecting; it becomes a finding if HEAD is affected.

6. **The new JSON field `switches`** (which switches each raced mind had; T10): compare it with what the mind really opened with, by reading `openMinds`'s own state in a heat and not the plan, for the built mind, the arm `trunks` and `--mind present`.

7. **The whole.** `pnpm format:check`; `pnpm build`, `pnpm offline`, `pnpm size`; the focused test files of the change; `node scripts/relate/frozen-policies.mjs` if the branch has it (0 heats may differ); `pnpm test` once, alone on the machine, judged by its `# pass` and `# fail` lines (never `--test-force-exit`). Time each new test file alone: one that takes five seconds or more needs an entry in `scripts/test-shards.mjs`. Millisecond limits in several `src/relate` tests fail when test files run side by side and pass alone: run such a file alone before you call it a failure, and say which way you ran it.

8. **Grades.** Blocker: a verdict of `learning-mark.mjs` that the registered rule would not give; a refusal that can be walked round without a message; a test that cannot fail for the thing it names; any change in what a heat races (frozen policies, the default mind, a golden heat). Should fix: anything a careful maintainer would want changed before the merge. Note: the rest. Give each finding an id, the file and line, and one command that shows it.

Your final message is your report in the form your briefs give, up to 24000 characters: the verdict line first; every requirement of the job brief with its grade and how you showed it; findings as blockers, should-fix and notes, each with a command or file and line that reproduces it; the items above; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
