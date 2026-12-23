You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:fix.md
    git show FETCH_HEAD:pace-t.md
    git show FETCH_HEAD:work2-design.md
    git show FETCH_HEAD:pace-t-report.md
    git show FETCH_HEAD:pace-t-verify-report.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you fix **the findings of the independent verifier of work 2, piece T** (the shared ground of the paced comparison: the draw loop that steps a field in the game's order, and the trace of a heat's turns with the comparison that names the first difference between two traces). The verifier passed the piece with findings: no blocker, three should-fix and seven notes. Two later pieces (A, the measuring page; B, the simulated worker) rest their proofs on this trace comparison, so its tests must be able to fail. The findings are in `pace-t-verify-report.md`, beside this file, with the verifier's own correction at its end.

Fixed for this run:
- Your checkout: `42adbcc7ce7ad3dcd204ba8afaa5229d144c6309` on `claude/relate-pace-t` (the verified commit; check with `git rev-parse HEAD`). BASE of the piece: `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a`.
- The one branch you may push: `claude/relate-pace-t2`. Create it from your checkout. Add commits; never amend, rebase or force. Push after each finding.
- Your files: `scripts/relate/turn-trace.mjs`, `scripts/relate/field-loop.mjs`, `scripts/relate/heat-field.mjs`, `scripts/relate/heat-runner.mjs`, `tests/turn-trace.test.js`, and new test files of your own under `tests/`. Nothing under `src/`. The builders of pieces A and B are working from the same commit right now on other files and import yours: **do not rename or remove an export, and do not change the meaning of an argument they may already pass.** Where a fix needs a new behaviour, add it beside the old one (a new option, a new export) and say so in your report under "For pieces A and B".
- Seeds: tuning seeds 1 to 100, and verification seeds 22901 to 22930 for checking (nobody has raced them). Never a held-out seed (100001 and above). A pursuit start is set up only with `pursuit: 'par'`; any other way races a held-out seed.
- No pull request, nothing posted on GitHub, no workflow started.
- Where this message and the briefs differ, this message wins.

Beyond the briefs, the orchestrator adds:

1. **S1 (should fix): Go events are given draw 0.** Reproduce it first with the verifier's case (a changed message in draw 20 and a changed Go event: the comparison names the Go event). Fix it so that an event is named at the draw whose ticks produced it, for every kind of start (mass, interval, pursuit from par) and every frame length the loop test uses. The verifier names two cures; the sounder one is that the writer records, at each draw, how long each list was (events, intents, splits, finishes, messages), so that no draw is ever inferred from a clock. If you take it, the trace format changes: keep reading the old format (a trace without the lengths is compared as today and the output says that draws of events were inferred), and say in your report what A and B must do to write the new one.

2. **S2 (should fix): the tests do not guard the comparison.** The verifier lists the faults that pass `tests/turn-trace.test.js` today: not comparing a message's `draw`, `graph`, answer `place` or `error`; a draw's `ticks`; `rules`; a digest that leaves out `steps` or `records`; `missed` or `queueSkips` dropped from the counts; `>=` made `>` in the line that maps an event to a draw; message before intent within one draw; `ticksIn(dt)` used in place of the `ticks` argument. Add the tests it describes (one small hand-made trace, then one change of each field, asserting part, index, field and draw; two digests that differ only in `steps`, two only in `records`; a step of five ticks). Then make each of those faults in a scratch copy, one at a time, and show that a test fails for each. List them in a table: fault, the test that fails, its message. A fault that no test catches is not fixed.

3. **N1: a silent default.** `firstDifference` ignores a moved, swapped or failed answer unless `answers: true` is given. A caller that forgets the option gets "no difference" for traces that differ. Keep the default as it is for callers that exist, but make the result say what was compared: the returned value (and the printed line, if the module prints one) names which parts were compared and which were not, so that "no difference" can never be read as more than it is. Test it.

4. **N2: `tx` and `pair` are dropped.** A call inside a transaction and the same call outside it have one digest; so do `begin` with and without a pair. Number them by first use, as `graph` is, and compare them. Test it with the verifier's two cases.

5. **N5: the story's first mark.** `storyTurn` starts its mark at 0, so on an engine that has already worked 5,000 ms the first flush is told 5,000. Reproduce; fix so that the first flush is told the time since the loop began. Say whether a heat's result can depend on it.

6. **N6 and N7: moved code with no test.** The verifier lists what moved into `heat-field.mjs` without a test anywhere: format start, solo format, format misses, removal of the player's brain, and `pursuit` and `penalties` passed to `startFor`. The `pursuit` one matters most: if it were dropped, `--pursuit par` would race a held-out seed. Add tests for each (for `pursuit`: assert that a pursuit field built with `pursuit: 'par'` derives no seed of 100001 or above and starts from par; make the fault in a scratch copy and show the test fails). Add a pursuit start and an interval start to the loop test's set of heats.

7. **S3, N3 and N4 need no code from you.** S3 corrects the builder's report (the extra balance falls at finer steps come from rider contact, not from the thinking rate); N3 (a draw of zero length) and N4 (a player who is home) are for piece A. Give each a row in your table saying so.

8. **Nothing may move.** After your last commit: `node scripts/relate/frozen-policies.mjs` (or the command the piece's brief gives) shows 0 heats differ; an unpaced control heat and an unpaced mind heat on three of your verification seeds are byte-equal at 42adbcc and at your head (events, splits, intents, final state); `git diff --stat 42adbcc HEAD -- src tests/fixtures` prints nothing; `pnpm format:check` passes; `node --test tests/turn-trace.test.js` and every test file that imports one of your four modules pass. Run `pnpm test` once at the end if time allows, alone on the machine, and judge it by `# pass` and `# fail`.

Your final message is your report in the form your briefs give, up to 20000 characters: the outcome first; the commit you pushed; each finding with what you changed and the run that shows it fixed, or the evidence that it is wrong; what you ran, with results; what is not verified. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
