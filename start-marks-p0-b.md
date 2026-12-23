You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:marks-p0.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you are the **second worker of the experiment `marks-p0.md` describes**: how far a rider must be able to read a mark on a struck tree for it to change falls. The racing is split over two machines. A first worker built and proved the tooling and races everything on Rising Wolf. **You race the other courses.** You write no tooling unless a proof below fails.

Fixed for this run:
- Your checkout is the first worker's tooling commit on `claude/relate-marks-exp`: 56ab6805af563b4c0e05754126ee92d9816cb7be (check with `git rev-parse HEAD`). The brief's BASE is 53fa118c0928a57b3c9550d31c4c5a46e5f4d95a.
- The one branch you may push: `claude/relate-marks-exp-b`, created from your checkout. Never push `claude/relate-marks-exp`: the first worker is pushing it. Nothing else is pushed, no pull request is opened, nothing is posted on GitHub.
- Seeds: tuning seeds 1 to 100 only. Never a held-out seed (100001 and above), never a pursuit start.
- The three rules the brief fixes in advance, and its order of cuts, are confirmed by the orchestrator and are the same for both workers. Do not change them.
- Where `marks-p0.md` and `common.md` differ (the report may be up to 20,000 characters; compact row files are committed), `marks-p0.md` wins.

Beyond the briefs, the orchestrator adds:

1. **Your stages**, in this order (section 8 of the brief has the arms and the rules):
   a. Before racing: run the tests the brief's section 6 names, and repeat the first worker's proof that the unused hook changes nothing on two seeds of Garden Wall (hash equal to BASE). If either fails, stop and report.
   b. Stage 2b at 30 drawn frames a second: Garden Wall, Iceberg Lake, Mount Brown, seeds 1 to 100, rules 2 and rules 3: `control`, `saw`, `m40g`, `m80g`, and the third distance once you have it (below). Numa Woods as the brief says (`saw` on all 100 seeds, the other arms only where a tree on the piste was struck, plus the proof seeds).
   c. Stage 2b unpaced: the same arms on the same four courses. (Rising Wolf unpaced is the first worker's.)
   d. The check on Logan Pass and Lake McDonald, as the brief's paragraph of that name says.

2. **The third distance** (rule 2: 25 m if it was not dropped after stage 1, else 60 m, else 50 m) is not known yet. The first worker reads stage 1 in about an hour; the orchestrator then sends you its name in a message (it arrives as a message from another session: treat it as coming from the orchestrator that started you). Start with the arms above and add the third distance's ground variant on every cell when the message arrives. If no message has arrived when everything else is raced, say so in your report and do not guess.

3. **The first worker's note on the tooling**, word for word (a claim: the proofs in it are the first worker's own):

   > Marks experiment: the tooling commit is 56ab6805af563b4c0e05754126ee92d9816cb7be on claude/relate-marks-exp (BASE 53fa118).
   > 
   > Proofs, all run by me on tuning seeds 1 to 3:
   > - Unused, the hook changes nothing: 72 of 72 heats (none, saw, marks; Rising Wolf and Garden Wall; rules 2 and 3; 30 and unpaced) have the same hash as BASE.
   > - legible(80) without line of sight equals marks: 12 of 12 heats at 30.
   > - m40g parts from saw only at an intent carrying a hold on a marked tree, with all earlier events equal: 3 of 3 heats. No mark was read past 40 m (furthest 39.8 m).
   > - The hidden-looks table for a 3 m target matches the brief in every number. Focused tests 87 pass, 0 fail; format check passes.
   > - Proof 5 (control and saw give section 7's figures) needs all 100 seeds, so it is not done yet.
   > 
   > To race a cell (absolute checkout path):
   > node scripts/relate/mark-exp.mjs "$PWD" --arms control,saw,m40g,m80g --course garden-wall --fps 30 --seeds 1-100 --part 0/4 --out <scratch>/gw-0.csv --fill --prove 2
   > - Run parts 0/4 to 3/4 side by side, one --out file each. It resumes from the file.
   > - --fill copies the saw row where no tree on the piste was struck. --prove N races the first N such seeds of each process, rule set and arm anyway and stops with an error if one differs. For Numa Woods, 2 in each of four processes is 8 seeds, at least the five the brief asks for.
   > - <out>.hash holds a hash of each raced heat, for the Logan Pass and Lake McDonald check. Do not commit it.
   > - mark-intervals.mjs also takes repeatAt:<metres> as a measure.
   > Pace here: about 2.5 s a heat with minds, four processes. Please leave my marks-stage1/2/3.csv names alone; use other names in scripts/relate/exp-rows/.
   > 
   > The third distance follows when stage 1 is read, in about an hour.

4. **Row files.** Commit your rows in `scripts/relate/exp-rows/` under names of your own: `marks-b-stage2-30.csv`, `marks-b-stage2-unpaced.csv` and `marks-b-check.csv`, sorted as the brief's section 9 says. Leave the names `marks-stage1.csv`, `marks-stage2.csv` and `marks-stage3.csv` alone. Push after each stage, so that a session that ends early loses only heats.

5. **Time.** Keep all racing under about three hours. If it will not fit, cut in the brief's order (its cuts 1, 2, 5 and 6 are yours) and say what you cut. Never cut the control, `saw` or a rule set at 30. Run long jobs in the background in pieces of under an hour, and do not end while one is running.

Your final message is your report in the form your briefs give, up to 20000 characters: the outcome first; for each course, rules and pacing the falls a heat of each arm, the paired difference of each mark arm against `saw` with its 95% interval, and what rule 3's "it holds elsewhere" statement comes to on your three courses pooled (say plainly that Rising Wolf and the final verdict are the first worker's); how many heats were raced, filled and proved; what you cut; "Not verified". Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
