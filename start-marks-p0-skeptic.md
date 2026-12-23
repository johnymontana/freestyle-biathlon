You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:skeptic.md
    git show FETCH_HEAD:review-common.md
    git show FETCH_HEAD:work7-survey.md
    git show FETCH_HEAD:work7-survey-check.md
    git show FETCH_HEAD:marks-p0.md
    git show FETCH_HEAD:start-marks-p0-b.md
    git show FETCH_HEAD:marks-p0-a-report.md
    git show FETCH_HEAD:marks-p0-b-report.md
    git show FETCH_HEAD:marks-look-report.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: try to refute **the reading-distance experiment of work 7** before a design and a question to the maintainer rest on it. Work 7 draws a mark at a tree that a rider has struck, and lets rivals read that mark as a player would see it. Two experimenters raced how far away a mark must be readable for riders to gain by it (25, 40 and 80 m; one on Rising Wolf, one on the other courses), and a third worker drew two looks of the mark and measured how far each can be told. Their reports recommend a natural-looking mark read to about 40 m. You ran none of it.

Fixed for this run:
- HEAD, your checkout: `08272aeafa758bf9146d56408cfa0174d8259727` on `claude/relate-marks-exp` (the first experimenter: Rising Wolf; check with `git rev-parse HEAD`). The second experimenter's rows and tools are on `claude/relate-marks-exp-b` at `89e0439fe660fedf45c38180950094a5f36bea4e`: fetch that branch by name and read it with `git show` or a detached scratch worktree. BASE of both: `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a`.
- The experiment's brief is `marks-p0.md` (and `start-marks-p0-b.md` for the second worker); the reports are `marks-p0-a-report.md` and `marks-p0-b-report.md`; `marks-look-report.md` is the report on the two looks. `work7-survey.md` and its check are background.
- Your verification block: seeds **23191 to 23290**. Tuning seeds 1 to 100 to repeat the experiments' own heats. Nothing else, and never 100001 or above; a pursuit start only with `pursuit: 'par'`.
- You push nothing, open no pull request and post nothing on GitHub.

Beyond the briefs, the orchestrator adds:

1. **The headline, on fresh seeds.** Rising Wolf at 30 drawn frames a second, falls a heat against the mind that learns by sight only: read to 25 m -1.87 [-2.15, -1.60], to 40 m -2.18, to 80 m -2.31; 40 against 80 not clear at five turns a second (0.13 [-0.07, 0.34]) but 80 clearly better at two turns a second (0.54 [0.31, 0.79]). Race 25, 40 and 80 m and sight on your block, rules 2 and 3, unpaced and at 30, and at two turns a second for 40 against 80.

2. **Is the reading arm a rider's eyes or a ceiling?** What exactly may a reading rider use: who leaves a mark and when, from how far and from which side it is read, whether trees and ground between hide it, whether a mark is read at the moment of the turn or continuously, and whether a rider can read a mark that a player at the same spot could not see (`marks-look-report.md` says the natural look is told to 40 m and the patrol look to 60 m, not 80, and smaller on a phone). An arm that reads further or sooner than a player could see is a ceiling, whatever it is called.

3. **The hard marks, with the mind that reads marks against the control** (v2 under rules 2, v3 under rules 3), in every cell you race: falls at most 105% and overtakes for each kilometre at least 95%, as the mean over the mean. The first report says no arm is near a hard mark. A second reader of another survey found that a field which falls far less also overtakes less (most of the lost passes surround falls). Check overtakes especially: give the ratio with its interval for sight and for each reading distance, and the same count leaving out passes within 5 s of a fall or a miss of either rider, so that I can see what kind of pass is lost.

4. **One tree.** The first report says the tree at 1382 m on Rising Wolf gives more than half of the gain. How much of each distance's gain is left without that tree (and without the two trees after it)? Is the feature, as measured, mostly "everyone learns of one badly placed tree a little sooner"?

5. **The other courses.** Garden Wall, Iceberg Lake and Mount Brown pooled at 30: -0.12 at 25 m, -0.35 at 40 m, -0.25 at 80 m; Numa Woods nothing; Logan Pass and Lake McDonald race exactly as sight. Repeat the pooled figure on your block. And the report's finding that on Iceberg Lake 80 m loses to 40 m because a hold steers riders into the unmarked neighbour at 1768 m (trees at 1746, 1768 and 1794 m nearly in line): reproduce it in single heats, and say whether it is a fault of reading marks or of how any hold picks its side (it would then also cost the mind that learns by sight).

6. **Half the field.** Stage 3c raced half the riders reading marks to 40 m. What do the readers gain over the non-readers in the same heat, halves swapped, in falls, finish time and place? Is that the figure a player would notice?

7. **The recommendation** (a natural look, read to about 40 m if it can be told from at least 25 m): does the evidence carry it, and what would you put to the maintainer instead if not?

Your final message is your report in the form your briefs give, up to 22000 characters: the verdict first; each claim of the report with whether it stands and how you tested it; what the report leaves out; what you did not check. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
