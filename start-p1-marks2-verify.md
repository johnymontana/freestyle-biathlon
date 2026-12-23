You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:verify.md
    git show FETCH_HEAD:p1-marks2.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you are the independent verifier of **track J of package 1** (the judging tool `scripts/relate/marks.mjs` and the plan check `scripts/relate/measure-plan.mjs` follow the maintainer's decisions 11 and 13 to 15: twenty judged cells on five courses, other courses reported apart, the 60-frame race checked against the unpaced one, and a second block pooled for one or two missed cells). `verify.md` is your role brief and `p1-marks2.md` is the job brief; where they differ, `p1-marks2.md` wins. You did not write this code. Treat the builder's report as a claim.

Fixed for this run:
- The branch under verification: `claude/relate-p1-marks2`. HEAD: bab2e5075efb3077d09a3de45a91489e8c55339c, which is your checkout (check with `git rev-parse HEAD`). It is one commit later than the commit the brief was checked against (6a3e309): the last commit changes `scripts/relate/marks.mjs` (2 lines) and `tests/marks.test.js` (21 lines). Since BASE the branch also changes `.github/workflows/mind-frames.yml`, `CONTRIBUTING.md`, `scripts/relate/fetch-measure.mjs` and adds `scripts/relate/code-key.mjs`: verify those as part of the piece.
- BASE: c323f62c33e9ae84c31b2e189bccdfdbb4d613b7 (an ancestor of 53fa118c0928a57b3c9550d31c4c5a46e5f4d95a, the pull request's head).
- Published beside the briefs: the builder's report `p1-marks2-report.md` (open it only at the step `verify.md` names) and `p1-marks2-templates.md` (the plan templates and fill scripts, seven files in full).
- No block of verification seeds is needed. Heats, where the brief asks for them, are on tuning seeds 1 to 6, mass start only. NEVER a held-out seed (100001 and above): no plan with a real held-out block may be raced, pushed or registered by you. Made-up seeds for made-up rows start at 999000001, as the brief says.
- You push nothing, open no pull request and post nothing on GitHub. You change no tracked file on the branch; scratch copies are yours.

Beyond the briefs, the orchestrator adds:

1. **Three rulings of the orchestrator on the points the brief leaves open.** Each must be built before any held-out seed is raced. Grade the head against each (met, or not yet built), and for each one not built say exactly what the smallest sound change is and which tests it needs:
   - J1. A silent retry is refused. With the same code key and an earlier final block for the same pull request in the ledger, the tool accepts only the pooled second-block plan of decision 14. A new first plan is accepted only when the code key differs, and its output then says which earlier block was spent on which code.
   - J2. The registered rule for a 60-frame heat that differs from its unpaced heat must be executable: "race 60 frames on all 400 seeds and judge those cells like the others". A plan shape for that follow-up must pass the gate for the same block and code key, and `marks.mjs` must then judge those cells; a stop with "no verdict" and no way on is not enough.
   - J3. The 60-frame check is on the FIRST 100 seeds of the block, as registered, and the tool enforces that (not any 100 or more).

2. **A real result, end to end.** The known open fault T1 (the tool refuses a report `compare.mjs` really wrote, because of the saved setting `candidate`) is not this track's to fix, but its cure must be exact. Another branch of this pull request, `claude/relate-p1-g` at 42ec11de5ceced7bfb43be65942e88cbd4a549e1, changes `compare.mjs` so that the saved settings also carry `mind`, `knows` and `teach`. In a scratch clone merge that commit with HEAD (and with 53fa118), say what conflicts, run both pieces' tests, then race the tiny plan of the brief's task 7 with the merged `compare.mjs` and feed its real files to `marks.mjs` and the plan check. Give every refusal word for word and the smallest change that makes a true report readable without letting a false one through.

3. **The workflow file.** Say what the change to `.github/workflows/mind-frames.yml` does and whether anything in it could start a held-out run, or skip a check, without the gate.

Your final message is your report in the form your briefs give, up to 20000 characters: the verdict line first; every requirement of the job brief with its grade and how you showed it; findings as blockers, should-fix and notes, each with a command or file and line that reproduces it; the items above; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
