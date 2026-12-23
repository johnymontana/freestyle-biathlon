You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:verify.md
    git show FETCH_HEAD:p1-marks2.md
    git show FETCH_HEAD:p1-marks2-verify-report.md
    git show FETCH_HEAD:start-p1-marks3.md
    git show FETCH_HEAD:p1-judging-rules.md
    git show FETCH_HEAD:p1-marks3-report.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you check **the judging tool of pull request #432 after its fixes**: the scripts that start a held-out run and give its verdict (`scripts/relate/measure-plan.mjs`, `marks.mjs`, `code-key.mjs`, the new `fill-plan.mjs`, the workflow `mind-frames.yml`). A first verifier found faults (`p1-marks2-verify-report.md`); a fixer says they are fixed and that three rulings of the orchestrator are built: a second try at a first block on the same code is refused unless it is declared with a reason (J1), a 60-frame follow-up has its own plan form (J2), and 60 frames counts only on the first 100 seeds (J3). You did not write any of it. Treat the fixer's report (`p1-marks3-report.md`, with its correction) as claims. **Nothing may be registered or raced on held-out seeds until you have passed this tool**, so a wrong verdict or a silent second try that you miss costs a block of seeds that can never be used again.

Fixed for this run:
- HEAD, your checkout: `81ab7198ca48e50bbfd7e30e6618ed29033b37e6` on `claude/relate-p1-marks3` (check with `git rev-parse HEAD`). START: `7766ead`, the merge of the earlier tool branch into the head of pull request #432 (97371ae). `git diff --stat 7766ead HEAD` lists twelve files: the four scripts, the workflow, `CONTRIBUTING.md` and six test files. Nothing under `src/` may differ.
- `start-p1-marks3.md` is the fixer's own starting message, with the rulings J1 to J3 in the orchestrator's words. `p1-judging-rules.md` is the rule registered on issue #430 before any held-out seed was raced: the tool must judge exactly that.
- Seeds: verification seeds 22871 to 22900 only, and tuning seeds 1 to 100. To give a made-up folder or plan the shape of a registered block you may LABEL rows and plans with seeds from 999000001 on; you never race such a seed, and you never start a workflow. Work in a clone whose remote has no push address (`git remote set-url --push origin no-push`).
- You change no tracked file, push nothing, open no pull request and post nothing on GitHub. Scratch copies and scratch scripts are yours.
- Never a held-out seed (100001 and above); a pursuit start only with `pursuit: 'par'`.
- Where this message and the briefs differ on the form of the report, this message wins.

Beyond the briefs, the orchestrator adds:

1. **Start where the fixer points:** `otherFirsts` and `checkFollows` in `measure-plan.mjs`, and `takeSixty` in `marks.mjs`. Read them before the tests, write down what you expect each to refuse, then try it.

2. **A silent second try.** The point of J1: a held-out block is spent once, and a second first block on the same racing code must never start unnoticed. In your clone, register a first block (made-up seeds), then try every way you can think of to start another: the same plan again; another id; another seed range; after a change of one space in a guide; after a comment edited under `src/`; with the first entry removed from the ledger, edited, or moved; after a rebase that drops the first plan's commit from history; from a branch that never held it; with `after` and no `reason`, or a reason of one word; a first block split into two ranges of 200; a plan of 399 seeds. For each: started or refused, by the gate and by `marks.mjs`, and what a reader of the output is told. The fixer lists three it left open (section 7 of its report: a 400-seed plan that lacks part of the registered shape still starts; two ranges of 200 give ratios without a verdict and are not counted as a first block; a comment edited under `src/` changes the race key, so the earlier block is named and not refused). For each of the three say how an honest mistake could lead there, what closing it would cost, and what you recommend. The orchestrator leans to closing the first (the gate refuses a plan of 400 or more held-out seeds without the whole registered shape) and stating the other two in the pull request.

3. **The race key.** It covers `src/`, `scripts/relate/`, `package.json`, `pnpm-lock.yaml` and the workflow file, without the plan and ledger files and without `.css`, `.html` and `.md` files in those folders. The fixer derived the set by following imports from five scripts and by an `strace` of one `compare.mjs` run. Do it your own way: read every step of `mind-frames.yml` and every script a step runs, list every file that can change a raced or a judged number, and say whether one lies outside the key (a page that a browser job opens? a JSON file read at run time? a file under `tests/`?). Then the other direction: a change that cannot alter a heat but changes the key costs a block; is anything in the key that should not be?

4. **The verdict arithmetic.** Build full-shape folders from real rows of tuning seeds, as the report's second proof does, and plant: one cell at a falls ratio just over 1.05 and just under; overtakes just under 0.95 and just over; a ratio exactly on each line (the rule says "at most 105%" and "at least 95%": which side does the tool take, and does it say so?); the mean of ratios in place of the ratio of means; one miss (exit 1, and the way to its second block); the second block pooled on 800 seeds, passing and missing; two misses; three misses (a miss outright); a miss at 60 frames; one differing heat between 60 frames and unpaced on the first 100 seeds, and on seed 101; `--sixty` with a follow-up folder that repeats, and one that does not. Every verdict must be what `p1-judging-rules.md` and decision 14 in `start-p1-marks3.md` say.

5. **Mutations of your own.** The fixer switched off each refusal in turn (116) and made 44 changes by hand; it says all are caught now. Make at least 30 that are not a refusal switched off: thresholds, an off-by-one at each end of the first 100 seeds and of the block, pooled against per cell, the direction of a ratio, rules 2 taken for rules 3, the control's policy, `after` accepted without `reason`, a key compared by prefix. List the survivors with the line.

6. **A run book.** Run `node scripts/relate/fill-plan.mjs first <id> --start 999000001 --date 2026-12-24` on a clean head in your clone, commit the two files alone as the guide says, and feed that commit to the gate exactly as the workflow does. Then write, from what you ran, the exact commands the orchestrator must give for (a) a rehearsal on a small registered block, (b) the first block of 400, (c) the 60-frame follow-up, (d) a second block for one or two cells, and (e) reading each with `fetch-measure.mjs` and `marks.mjs` in a clone with full history: every file to change, every commit, what must not be in the same commit, and what each step prints when it is right. How does the tool treat a small rehearsal block of, say, ten seeds on the same racing code as the first block that follows it: must it be declared, is it named, can it bar the real block? This list is used as written, so leave nothing to be guessed.

7. **The existing assertions the fixer changed** (the last list of its section 3): read each old and new assertion and say whether the new one is weaker.

8. **The workflow file.** `git diff 7766ead HEAD -- .github/workflows/mind-frames.yml`: what changed and why; run `actionlint` if you can get it. A matrix of 144 jobs has never run on GitHub: read the matrix the gate prints for the full shape and say what could go wrong at that size (the 256-job limit of a matrix, job names, artifact names, the fetch step).

9. **The whole.** `pnpm format:check`; `pnpm build`, `pnpm offline`, `pnpm size`; the focused test files of the change; `pnpm test` once, alone on the machine, judged by its `# pass` and `# fail` lines (never `--test-force-exit`). Time each new test file alone: one that takes five seconds or more needs an entry in `scripts/test-shards.mjs`. Millisecond limits in several `src/relate` tests fail when test files run side by side and pass alone: run such a file alone before you call it a failure, and say which way you ran it.

10. **Grades.** Blocker: a verdict the registered rule would not give; a way to a second first block that neither the gate nor `marks.mjs` names; a real folder the tool cannot judge; a refusal that no test guards and that your mutation removes unnoticed; a step of the run book that cannot be carried out as the guide states it. Should fix: anything a careful maintainer would want changed before the merge. Note: the rest. Give each finding an id, the file and line, and one command that shows it.

Your final message is your report in the form your briefs give, up to 24000 characters: the verdict line first; every requirement of the job brief with its grade and how you showed it; findings as blockers, should-fix and notes, each with a command or file and line that reproduces it; the items above; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
