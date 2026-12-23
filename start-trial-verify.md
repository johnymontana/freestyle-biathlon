You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:verify.md
    git show FETCH_HEAD:trial.md
    git show FETCH_HEAD:trial-verify.md
    git show FETCH_HEAD:trial-report.md
    git show FETCH_HEAD:review-r1-graph-report.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you check **work 1b, the shortcut trial**: with minds on, each rival's own map graph is asked on the loading screen whether going through a shortcut is quicker for that rider, and a rider with such a way lines up for the shortcut when the way is clear and a rival is ahead. `trial-verify.md` is the brief written for this one job; where it and the general role brief `verify.md` differ, `trial-verify.md` wins. `trial.md` is the builder's brief. `trial-report.md` is the builder's report: **do not read it until you have your own view**, as `trial-verify.md` says.

Fixed for this run:
- HEAD, your checkout: `4377894eb601d2c8d7480cbeb3c86bb0a9a98524` on `claude/relate-trial` (check with `git rev-parse HEAD`). BASE: `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a` (`git merge-base` must print it).
- You push nothing and post nothing. Wrong versions of the code and experiments go into scratch clones outside the checkout.
- Your seeds: 20961 to 20990 and no others, with the three exceptions on tuning seeds that `trial-verify.md` names. Never a seed of 100001 or above.
- Pull request #432 has moved on since BASE (five pieces merged, fixers at work), and this branch does not hold those changes. That is expected: the trial becomes its own pull request after #432 merges, and is checked again on the merged code then. Judge this branch against its own BASE.

Beyond the briefs, the orchestrator adds:

1. **Read `review-r1-graph-report.md` only for its list of wrong versions that no test caught in parts no default race used** (finding G5 there: `map.loadCells` without `goodLine`; `mind.shortcut` counting scars of another run; `senses.forkView` with `<=`; `mind.choice` without `LIMIT 1`). For each: say whether the trial's default path now uses that statement, and, if it does, put the wrong version into a scratch clone and say which test catches it. A statement the default now uses whose wrong version passes every test is a should-fix at least.

2. **The memory test (the builder's section 3) needs a cause, not a guess.** The builder reports that `tests/circuit/memory.test.js` fails 3 of 3 on this branch as long as `runMindHeat` in `scripts/relate/minds-runner.mjs` keeps `trials = false` ("history off left 31,568 to 32,064 more bytes", limit 16,384), passes at BASE, and passes once the runner's default is `true`; that the column `ways` in `mind.turnAhead` alone causes it; and that it is a one-time shift, not a leak ("a cache inside Relate is my guess, not checked"). `trials: false` stays a raced arm of the comparison (the mind without the trial), so a hard mark of the plan ("WASM growth under 20 MiB and the memory job green") covers it too. Find out by running: which bytes these are (use the census the test already has); whether they grow with more heats or more minds (race five passes, not three); whether the same shift is there with `trials: true` and only hidden by where the test takes its baseline; and what the smallest change is that removes it or makes the test measure it rightly. A limit must not be raised to hide it. If it is a fault in Relate itself, say exactly what a report upstream would need (the statement, the sizes, a script that shows it); you post nothing.

3. **Many Glacier.** The builder found that the default sends a rider in 8 of 10 heats there (tuning seeds 1 to 10, rules 3, unpaced), on a course nobody has raced for the marks, and one heat where falls went from 8 to 1. Race Many Glacier on ten of your seeds, rules 2 and 3, unpaced, default against `trials: false` against the control (v2 under rules 2, v3 under rules 3): falls, overtakes a kilometre, shortcuts, mean finish, heat by heat, paired by seed. Twenty pairs show direction, not size; say so. The orchestrator decides from it whether Many Glacier joins the judged courses of the trial's pull request.

4. **Does the trial send riders into the fork trap?** The builder reports that riders on the `safe` line made 22 of 60 entries when sent, against 2 of 22 in the same heats without an entrance, and that such riders fell 5 of 10 when sent. The line itself is fixed in a later pull request (the planner will price the edge of a fork); the trial's pull request comes first and must hold the falls mark (at most 5% above the control in every cell) as the lines are now. On Numa Woods, on your 30 seeds, rules 2 and 3, unpaced: falls a heat for the control, `trials: false` and the default, with paired differences and intervals. Say plainly whether the default's falls are above `trials: false`, and by how much. Do not tune anything.

5. **The loading screen.** The builder measured about 450 to 500 ms for all riders' trials on the loading screen in Chromium, of which the first rider's takes 250 to 450 ms. Say whether that work runs in the race worker or on the page, whether the loading screen stays responsive meanwhile (a blocked page for half a second at four times slowdown is two seconds), and what the first call pays for. This is a note unless it blocks the page.

6. **Judging a test run.** `node --test --test-force-exit` can exit 0 with failing or unrun tests here: never use that flag; judge every run by its `# pass` and `# fail` counts. Millisecond budgets in `tests/feelings.test.js`, `tests/graph-view.test.js` and `tests/inspect.test.js` fail when test files run side by side and pass alone; run a failing timing test alone before you call it a failure.

7. **The browser.** If the Playwright build the repository pins is not installed on your machine, use the Chromium at `/opt/pw-browsers/chromium` through a local, uncommitted edit. Do not run `playwright install`. The check of the countdown at normal speed ("no time for an exchange before the start") fails on these machines at BASE too; another worker is fixing it.

Your final message is your report in the form your briefs give, up to 24000 characters: the verdict line first; every requirement of the job brief with its grade and how you showed it; findings as blockers, should-fix and notes, each with a command or file and line that reproduces it; the items above; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
