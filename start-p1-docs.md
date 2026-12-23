You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:fix.md
    git show FETCH_HEAD:p1-docs.md
    git show FETCH_HEAD:review-r1-mind-report.md
    git show FETCH_HEAD:review-r1-graph-report.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you are the **docs fixer of pull request #432**: you make the guides and the design records describe the mind the game really races. `fix.md` is your role brief and `p1-docs.md` is your job brief; where they differ, `p1-docs.md` wins. Two reviewers reported after that brief was written; their reports are published beside it, word for word: `review-r1-mind-report.md` and `review-r1-graph-report.md`.

Fixed for this run:
- Your checkout is the first push of `claude/relate-p1-join`: 97371ae261d0213a1bafa83f60b03c7ab15a5858 (check with `git rev-parse HEAD`). It is the head of pull request #432 (53fa118) with FIVE pieces merged, one more than the brief says: the small fixes, the design record ADR 0060, piece H, piece G, and piece F (two commits of fixes to the default mind: a strike that can never be written is let go after sixteen failing turns and counted dropped once; `runMindHeat` takes `openMinds`' own defaults for what its caller does not name).
- The one branch you may push: `claude/relate-p1-docs`, created from that commit. Nothing else is pushed, no pull request is opened, nothing is posted on GitHub.
- `AGENTS.md` is NOT changed: the maintainer has not answered. Where the brief or a finding says its sentence about pacing is out of date, write the sentence you would put there into your report, with the line it replaces.
- Write for the code in your checkout. Where a sentence will become untrue when another fixer's branch merges, write what is true now and list the sentence in your report under the branch that will change it.

Beyond the briefs, the orchestrator adds:

1. **Later findings, yours (requirement numbers continue the brief's).**
- **D8 (graph reviewer's G1, blocker; the same fault as B2, B3 and M3, with these places named):** `CONTRIBUTING.md` near line 81 says "Pacing covers the next 200 m of the rider's private route and a ranking for the next close contest"; records 0053, 0054 and 0055 describe the plan across the next 200 m, ranked payoffs and the shortcut trial as what a mind does; the guide's list of what a turn's record holds leaves out strikes. None of these files mentions struck trees, trunks or the `knows` option. Fixed means: each of the four places says which parts are off in the mind the game opens and by which option, and the guide and a record describe learned trees. Check them against `openMinds` in `src/relate/minds.js` at your checkout.
- **D9 (graph reviewer's G2, the guide's half):** the guide says the oldest waiting record is dropped after three turns, and a comment says a record that cannot be written "holds up the ones behind it for three turns at most". In your checkout a strike that fails is handed on to the next record and let go after sixteen failing turns; an intent that fails is handed on without a bound (another fixer is bounding it on `claude/relate-p1-mind`). Say what your checkout does for a strike; for an intent write nothing that the other branch will make false, and list the sentence.
- **D10 (graph reviewer's note on the four counts of a turn):** a turn in which only an older waiting record is written counts as committed though it had nothing of its own. Where a guide or record states the mark "at least 90% of finished turns commit all their writes", say how a turn is counted. Read the counting in `src/relate/minds.js` first.
- **D11 (mind reviewer's note):** `docs/gameplay.md` near line 600 says a mind can pick "saving boost". No intent of the mind the game opens does that: `conserve` comes only from the parts that are off. Make the player guide say what a rival with a mind does in a race today.
- **D12 (third verification of the record written once a turn, should fix):** the only place it found out of date is `AGENTS.md` line 34 (the old pacing of a turn). See above: not changed; put the proposed sentence in your report.

2. **Answers to the open points of the brief.** Dated notes at the end of an older record ("Added 2026-12-23: ...", pointing to the record that replaces a part) are accepted: records 0047 and 0050 carry such notes. Never rewrite an older record's decision. For payoffs, the wording is: no place won, and fewer overtakes in one experiment on tuning seeds (0.45 fewer a kilometre, interval 0.21 to 0.70 fewer, experiment exp-holds-1); it is off, and work package 6 tests it again with a table that lasts across heats. The sentence about CI shards (five for the uninstrumented files, ten for coverage) is the join fixer's: leave it.

3. **B6 has a fixer now** (branch `claude/relate-p1-b6`: Relate files must not load on a page without `?relate=1`). The brief says it waits for the maintainer; that is out of date. Until that branch is merged, still write nothing in a guide about what loads without the flag.

4. **Inline Cypher in tests.** The graph reviewer notes that about ten test files hold query text of their own, sent through the gateway, as tests on `main` do. The rule in the guides (Cypher as named constants in `src/relate/statements/`) is left as it reads; do not widen or narrow it. The pull request puts the question to the maintainer.

5. **Judging a test run.** `node --test --test-force-exit` can exit 0 with failing or unrun tests here: do not use that flag, and judge every run by its `# pass` and `# fail` counts.

6. **Branches that are changing code while you write** (write for your checkout; list what they will make untrue): `claude/relate-p1-mind` (when a rider counts as having seen a strike: at the tick of the strike, judged by the watcher's own place then; one exported definition of the mind's defaults; a bound on how often an intent that cannot be written is handed on; perhaps where a hold steers), `claude/relate-p1-limits` (a record in which a sighting, a crash or a disproof wrote nothing is now refused like one in which a strike wrote nothing; time limits for `mind.turnAhead`, `mind.recordStrike` and a whole record), `claude/relate-p1-b6` (Relate files without the flag), `claude/relate-p1-marks2` (the measurement workflow's part of the guide), and the join fixer's later stages (comparison and judging tools). When each is verified and merged, a short message may ask you for one more pass over the sentences you listed.

Your final message is your report in the form your briefs give, up to 24000 characters: the outcome first; the commits you pushed; the table the brief asks for, with D8 to D12 added; every documented command you ran with its exit code; each sentence you left standing or left out because you could not check it; each sentence that another branch will make untrue, by branch (claude/relate-p1-mind, claude/relate-p1-limits, claude/relate-p1-b6, claude/relate-p1-marks2, claude/relate-p1-join's later stages); the sentence proposed for AGENTS.md; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
