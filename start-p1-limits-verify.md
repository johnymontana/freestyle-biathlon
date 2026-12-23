You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:verify.md
    git show FETCH_HEAD:start-p1-limits.md
    git show FETCH_HEAD:review-r1-graph-report.md
    git show FETCH_HEAD:p1-limits-report.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you check **three fixes in the graph code of pull request #432**, made after an independent review (findings G3, G4 and the first point of G5 in `review-r1-graph-report.md`). A fixer says: a turn's record that fails half way is now refused whole, with a test (G3, and it changed `src/relate/record.js` to do it); the statements a turn sends now have calibrated time limits in a test, and one of them declares a new cost (G4); and the source `crashed` of a belief is kept, with a test (G5). You did not write any of it. Treat the fixer's report (`p1-limits-report.md`) as claims: test them by running things, and look hardest where the report says it did not look.

Fixed for this run:
- HEAD, your checkout: `4f48fb25617ab3714c3766a983dbc26ae2383dc4` on `claude/relate-p1-limits` (check with `git rev-parse HEAD`). START, where the fixer began: `2cc5fa3` (the reviewed commit 53fa118 with one merged piece). The diff START..HEAD is five files: `src/relate/record.js`, `src/relate/statements/holds.js`, and three new test files (`tests/record-abort.test.js`, `tests/crash-source.test.js`, `tests/timing/record.test.js`).
- `start-p1-limits.md` is the fixer's own starting message: read it for what the job was and which rules bound it. What it says about pushing and about the fixer's seeds is not for you.
- You change no tracked file, push nothing, open no pull request and post nothing on GitHub. Scratch copies and scratch scripts are yours.
- Seeds: verification seeds 22561 to 22590 only (nobody has raced them), and tuning seeds 1 to 100 to repeat a run of the report. Never a held-out seed (100001 and above); a pursuit start only with `pursuit: 'par'`.
- Where this message and the briefs differ on the form of the report, this message wins.

Beyond the briefs, the orchestrator adds:

1. **The change in shipped code first.** `src/relate/record.js` now answers null where it answered false or carried on (`crashed`, `disprove`, `perceive`; a sighting whose statement wrote nothing). List every changed answer, every caller of each (in `src/relate/minds.js`, `mind.js`, `race-host.js`, `think.js` and anywhere else), and what each caller does with the new answer, on BOTH paths a mind can run on: through the race worker (`race-host.js`), and on the page without it. Can a legitimate answer now be read as a failed write and throw away a good record? Find a case, or show there is none: race the default mind on Rising Wolf and Garden Wall under rules 2 and 3, unpaced and at 30 drawn frames a second, on your seeds, at START and at HEAD, and compare events, intents, finish times and the counts of committed, failed and dropped records. The fixer compared 40 unpaced heats; paced heats and the counts are yours.

2. **It must fit the mind's own fixes.** Another fixer is changing `src/relate/minds.js` on the branch `claude/relate-p1-mind` (a strike is judged in view from where the rider was; a strike or an intent that can never be written is let go after a bounded number of tries). Fetch that branch by name, name its head in your report, and trial-merge it with your checkout in a scratch clone. Conflicts? Do the focused tests of both pass on the merge (`tests/record-abort.test.js`, `tests/mind-record.test.js`, `tests/mind-trees.test.js`, `tests/mind-holds.test.js`, `tests/minds-equal.test.js`, `tests/mind-loop.test.js`)? Above all: with records now refused for more reasons, can a record be refused again and again for ever (the fault the other fixer bounded for strikes and intents)? Build the case: a sighting, a crash and a disproof whose statement can never write.

3. **G3's tests can fail.** Make the report's mutant (`throw` replaced by `continue`) and four of your own in a scratch copy (a waiting record in the same message is kept; the counts are compared before the write and not after; one statement's empty answer is accepted; the untouched message is refused too). Which tests fail for each? The report leaves four statements unseen by the check because they return no rows by design (`mind.witness`, `mind.intends`, `mind.report`, `map.reprice`): is a silent failure of one of those a real risk in a heat? Give evidence either way, and say what it would cost to close.

4. **G4: the timing test and the two declared costs.** (a) Run `tests/timing/record.test.js` the way the serial job runs it, 30 times idle and 30 times beside four busy processes on your four cores: any failure of unchanged code is a finding (a timing test that fails under load is a failing test). Repeat the report's three mutants and add one that slows a third of the calls only: the report says medians would let it pass; show what happens. (b) **What reads a statement's declared cost?** Find every reader (the scheduler, the frame budget of 2 ms, the turn's pacing on the page path, any test). `mind.recordStrike` now declares 4 ms where the frame budget is 2 ms: on the path without a race worker, can a record with a strike still be sent, or is it now put off or skipped for ever? Race that path if the comparison tools can (read `compare.mjs` and `minds-runner.mjs` for how a page engine is stood in for), START against HEAD, and compare the strikes written and the holds taken. (c) `mind.turnAhead` declares 1 ms and takes 1.25 to 1.97 ms with a heavy memory. The orchestrator wants the declared figure to be true, but not at the price of a changed race: say what would change if it declared 2 (race it both ways on your seeds, unpaced and at 30, both paths if you can), and recommend.

5. **G5.** The fixer says the review's point describes a mutation, not a fault: both statements already keep `crashed`. Check that reading against the reviewer's words, run the new test on START and on HEAD, and make the mutant.

6. **The whole.** `pnpm format:check`; `pnpm build`, `pnpm offline`, `pnpm size`; the focused files; `node scripts/relate/frozen-policies.mjs` (0 heats differ); `git diff --stat 53fa118 HEAD -- tests/fixtures src/assets` prints nothing; `pnpm test` once, alone on the machine, judged by `# pass` and `# fail`. Time the three new test files alone (the shard table needs an entry for any that takes five seconds or more).

7. **Grades.** Blocker: a heat of the default mind that differs between START and HEAD in anything but the record counts the fix is meant to change; a good record thrown away; a record refused for ever; a test that cannot fail for the thing it names; a timing test that fails on unchanged code. Should fix: anything a careful maintainer would want changed before the merge. Note: the rest.

Your final message is your report in the form your briefs give, up to 22000 characters: the verdict line first; every requirement of the job brief with its grade and how you showed it; findings as blockers, should-fix and notes, each with a command or file and line that reproduces it; the items above; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
