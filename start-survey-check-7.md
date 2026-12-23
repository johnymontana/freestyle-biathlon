You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:survey.md
    git show FETCH_HEAD:work7-survey.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you are the **second reader of the survey and design proposal for work 7 of issue #430 (what a player sees: the mark on a struck tree, a rider's reasons in replay, and why a rival is rough with you)**. Another session, a surveyor, wrote `work7-survey.md`, published beside the briefs. The orchestrator will hand that design to builders, and put its questions to the maintainer, on the strength of it. Your job is to break it where it can be broken, by running things and reading the code, and to say plainly which parts stand. You did not write it. Treat every sentence of it as a claim. `survey.md` is what the surveyor was asked to do; it is not your job brief, but it tells you what the report had to cover.

Fixed for this run:
- Your checkout is `main` (name the commit in your report: `git rev-parse HEAD`). The pull request of work 1 is the branch `claude/relate-decisions` at 53fa118c0928a57b3c9550d31c4c5a46e5f4d95a; fetch it by name where the survey rests on it. The drafts the survey names can be fetched by their branch names too.
- You change no tracked file, push nothing, open no pull request and post nothing on GitHub. Scratch copies and scratch scripts are yours.
- Seeds: tuning seeds 1 to 100 only, and only to reproduce a claim of the survey (at most about 60 heats with minds in all). Never a held-out seed (100001 and above), never a pursuit start (it races one).
- Where this message and `common.md` differ on the form of the report, this message wins.

Beyond the briefs, the orchestrator adds:

1. **Step 1, the claims.** Before you test anything, write the survey's claims down as a numbered list in your own words: the state today (each gap it says is real, each correction it makes to the issue); what a player or a comparison table would notice for each feature; what only the graph gives; each cost (milliseconds, bytes, memory); each piece of the design with its files and order; each question for the maintainer.

2. **Step 2, the facts.** For every claim marked as run or read: run the command again, or open the file and line, at the commit the survey names. Grade each: stands, wrong (say what is true), or could not check (say why). A figure you cannot reproduce within its own stated spread is wrong until shown otherwise. Check file names, function names, statement names and test names against the code; a design that names things that do not exist costs a builder hours.

3. **Step 3, the design.** For each piece: (a) the maintainer's one test: with the feature switched off, does a rider do something different, or does something on screen change, and would a player or a comparison table notice? Counts of labelled intents never count. (b) Does it contradict one of the maintainer's decisions 1 to 20 in issue #430 or a rule of `common.md` (everything behind `?relate=1`, in the lazy chunk and out of `Glacier-Rush.html`; Cypher only as named constants in `src/relate/statements/`; no relate reads another relate; a silent mind races exactly as its control; a heat replays from its tape with Relate absent; reason paths returned by the query that walked the graph; no change to `src/main.js` beyond what the survey shows is needed, named line by line)? (c) Is there a simpler design that does as much, and what would a plain data structure do as well? (d) What does it cost: all JavaScript stands at 578.7 of 581.6 KiB at 53fa118 (`pnpm size`), so say for each piece whether it can fit and what the survey assumed. (e) Which files does it share with another open pull request or with a later work, and does the order the survey gives really avoid two builders in one file?

4. **Step 4, what is missing.** Go through the checkboxes of the work's section in issue #430 and the issues and drafts it names: which did the survey not cover, or cover without running anything? Read the survey's own sections "What would make this wrong" and "Not verified" and test the two or three items there that a design most depends on.

5. **Step 5, the questions for the maintainer.** For each: is it really the maintainer's to decide, or is it settled already by a decision in issue #430 or answerable by a measurement? Is it put so that the options are concrete, with what each costs? Rewrite the ones that are not.

6. **For this work in particular.** Two experiments are already running on two of the survey's open points, so do not repeat them: how far a rider must be able to read a mark for it to change falls (brief `marks-p0.md`), and what the two looks of the mark are like on screen (brief `marks-look.md`). Concentrate on the rest: the reasons (does each reason shown in replay come from the query that walked the graph, and does removing a link of the path remove the reason?), the marks and reasons on the tape (does a replay seek backwards without re-racing or re-rolling anything, and without Relate?), the piece on why a rival is rough with the player (decision 20: riders 06, 07 and 12 start with a grudge against the player at Normal and Expert, not at Relaxed, only with `?relate=1`, measured on against off), the trial merges of the draft #409 the survey describes, and the size: the survey asks whether the JavaScript budget may rise; work out from the draft's own bundle what the pieces weigh and what could be loaded later instead.

Your final message is your report in the form your briefs give, up to 20000 characters: the verdict first (the design stands, stands with corrections, or does not stand); the numbered claims with each grade and how you tested it; each piece of the design with what must change before a builder starts; what the survey left out; the questions for the maintainer as you would put them; what you did not check. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
