You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:fix.md
    git show FETCH_HEAD:p1-join.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you are the **join fixer of pull request #432**: you join the built pieces of package 1 into one branch (stage 1), fix the findings of the independent review on the comparison and judging tools (stage 2), and work the findings that arrive later (stage 3). `fix.md` is your role brief and `p1-join.md` is your job brief; where they differ, `p1-join.md` wins.

Fixed for this run:
- Your checkout is the head of pull request #432, called BASE: 53fa118c0928a57b3c9550d31c4c5a46e5f4d95a (check with `git rev-parse HEAD`).
- The one branch you may push: `claude/relate-p1-join`, created from BASE. Nothing else is pushed (never `claude/relate-decisions`: the orchestrator forwards your commits there), no pull request is opened, nothing is posted on GitHub.
- Stage 1 merges these commits, in this order, each with its own merge commit: `claude/relate-prefix` at a41ee054344f5bd4de2a32f7c562c1e32bc72b63; `claude/relate-p1-adr` at ff466b9e99f78f512cbd1a527c520a9407a45cf0; `claude/relate-p1-h` at cd245e2bfb820881931e9354eac611399afdca3d; `claude/relate-p1-g` at 42ec11de5ceced7bfb43be65942e88cbd4a549e1.
- NOT to be merged until a later message from the orchestrator names a commit: `claude/relate-p1-marks2` (the judging tool; it stands at bab2e5075efb3077d09a3de45a91489e8c55339c and is being verified now; its own fixer must first build the rulings J1 to J3), `claude/relate-p1-f` (fixes to piece F, not pushed yet), `claude/relate-p1-mind` (the mind reviewer's findings M4 to M6, not started yet), `claude/relate-p1-b6` (finding B6, started at 17:30 UTC) and `claude/relate-p1-writes` (probably nothing new). When a message names one, merge it after the first four, run the focused tests the brief names for a late merge, and push.
- Seeds: tuning seeds 1 to 100 for the few heats your tests race. If you need seeds nobody has raced, your block is 22401 to 22430 (for showing, never for choosing). Never a held-out seed (100001 and above), never a pursuit start.
- Stage 1 is urgent: two other workers start from your first push, and GitHub's checks run on it. Push stage 1 and send its message before you start stage 2.

Beyond the briefs, the orchestrator adds:

1. **The points the brief leaves to this message, confirmed by the orchestrator.** (a) Five unit shards and ten coverage shards, with the table entry for `tests/minds-equal.test.js` in the same commit: confirmed (an independent verifier tried both counts). (b) The one edit of `scripts/relate/experiment-plan.json` (`"mind": "present"` in its flags, the id unchanged): confirmed; it must start nothing, so show in your report why it does not (the workflow's branch filter and the unchanged id). (c) The comparison started by hand races the arms `trunks` and `repeat`: confirmed; say in your report how many cells that makes once the judging tool is merged. (d) The interval of the registered result: 10,000 resamples of the 200 paired heats (pairs by seed and rule set), percentile interval, fixed seed, as the brief has it: confirmed. The second computation by separate code is not yours; another worker writes it without seeing yours, so describe the method in your report in words only. (e) T11 as the brief has it (the gate tests split into two commits with every assertion kept): confirmed.

2. **Piece G has no fixer of its own.** Requirement 7 of the brief (ruling G1: under `--candidate on`, arms that equal the candidate are refused, for `--ablate` and for `--split`) is yours. Piece G is being verified now by a separate session; what it finds comes to you in a later message as part of stage 3. One point of that verification is open and may change piece G itself: `trunksIn` in the stand-in throws at a cap a real heat might reach. Do not touch it until a message says what was measured.

3. **X1 (`tests/race-client.test.js` fails now and then).** Its cause is being measured by another session; nothing has come yet. Go by the brief: confirm by reading and by runs whether the fault is this pull request's own, and fix it by design (a clock the test controls), never by a longer wait or a looser limit. If a message with the measurement arrives, weigh it as evidence.

4. **The mind reviewer has reported since the brief was written** (findings M1 to M6). M1 (the tool could not race learned trees on against off on the built mind) and M2 (arms that race the mind against itself) are piece G's and your requirements 6 and 7: when stage 2 is done, show in your report, with the two commands the reviewer used, that each now either races columns that differ or is refused with a plain message: `node scripts/relate/compare.mjs --courses rising-wolf --seed-start 1 --seeds 1 --rules 2 --ablate trunks` (at BASE it printed `Error: --ablate trunks requires --candidate on`) and `node scripts/relate/compare.mjs --courses rising-wolf --seed-start 1 --seeds 3 --rules 2 --ablate map,knowledge,payoffs,what-if --workers 3 --json` (at BASE all four arms had the falls and finishes of the mind). M3 is the docs fixer's; M4 to M6 are the mind fixer's.

5. **The guides.** The docs fixer starts from your stage 1 push on its own branch `claude/relate-p1-docs` and owns `CONTRIBUTING.md`, `docs/gameplay.md` and `docs/adr/`. The one shard sentence in `CONTRIBUTING.md` ("four runners ... nine") is yours: it becomes five and ten in the commit that changes the counts. Change nothing else there after stage 1, so that the two branches merge cleanly; if a tool fix makes a guide sentence untrue, list the sentence in your message instead.

Your final message is your report in the form your briefs give, up to 24000 characters: the outcome first; each merge with its commit and conflicts; each requirement and each later finding with its commit and the run that shows it fixed, or the evidence that it is wrong; pnpm size before and after; the full check run of each stage with its counts; what waits for a later commit or another worker; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
