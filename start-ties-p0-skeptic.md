You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:skeptic.md
    git show FETCH_HEAD:review-common.md
    git show FETCH_HEAD:work3-survey.md
    git show FETCH_HEAD:ties-p0.md
    git show FETCH_HEAD:ties-p0-report.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: try to refute **the ties experiment of work 3** before a design and two questions to the maintainer rest on it. An experimenter raced ways in which what one rider feels about another (a crew-mate, a feud, a grudge against the player) could change what riders do, and reports that two ties pass and work best together (no shove on a crew-mate; a rider who never shoves returns the last shove), that a grudge against the player shows nothing in any form raced, and that truces on blocks, feuds, tows and seeding do not pass. You did not run it.

Fixed for this run:
- HEAD, your checkout: `40392caec79c816cc114ba3476deac900b2fb2c1` on `claude/relate-ties-exp` (check with `git rev-parse HEAD`). BASE: `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a`. The experiment's brief is `ties-p0.md`, its report `ties-p0-report.md`. `work3-survey.md` is the survey the experiment came from: background, not a claim to test.
- Your verification block: seeds **23091 to 23190**. Tuning seeds 1 to 100 to repeat the experiment's own heats. Nothing else, and never 100001 or above; a pursuit start only with `pursuit: 'par'`.
- You push nothing, open no pull request and post nothing on GitHub.
- Since BASE the default mind has had two fixes to how a rider holds round a struck tree (they are not on this branch). Sizes may shift a little on the final mind; say where a claim is close enough to a bar for that to matter. Do not merge anything.

Beyond the briefs, the orchestrator adds:

1. **The claim that would be built: the two ties together.** On top of the default mind, five courses, rules 2 and 3, unpaced and at 30, seeds 1 to 100, the report gives: shoves on crew-mates 4.00 to 0.01 a heat, 2.9 returned shoves a heat, falls -0.27 a heat [-0.46, -0.09], both hard marks held in all 20 cells; shove-back alone misses the falls mark in 3 cells. Race the pair on your block, on against off, whole field and with half the riders on and the halves swapped: falls, overtakes for each kilometre, finish time, place, and what the riders with the tie did differently. A count of shoves withheld or returned is what a rider did, and I want it, but by itself it is not an outcome: does anything a player or a table of results would notice follow from it? Say which.

2. **Would a list do the same?** The report says a crew list and an array of shoves would race the same heats, and that the graph supplies the reason path. Test that sentence: is there any heat in which the graph arm and a plain-list stand-in differ? If none, say plainly what the graph adds here beyond the reason a rider can give, and whether that reason is returned by the query that walked the graph or put together afterwards.

3. **The null that closes a door: the grudge against the player.** The maintainer decided (decision 20 in issue #430) that at Normal and Expert three cast riders start with a grudge against the player, to be measured on against off like any feature. The report says no form raced shows anything, because those riders are within shove reach of the player for about a second a heat. A null needs as much proof as an effect. Which forms were raced, with which scripted player, at which difficulty? Is the scripted player like a person in where it rides in the field (a person at Normal is usually behind or among the rivals; where is the script)? Would the answer change with the player placed among the three at the start, or with a player who shoves? What is the smallest effect that would have changed the decision, and could these runs have seen it? Then name the cheapest form of a grudge that WOULD be visible in a heat (not to be built by you), and what it would cost the riders who hold it.

4. **The other nulls** (a truce on blocks, a feud, tows, seeding): for the strongest of them, repeat its best cell on your block and say whether "does not pass" stands.

5. **Where the fork trap helps or hides.** Three of the five courses have shortcuts whose baked line is at fault (fixed separately). Do the claims hold on Logan Pass and Rising Wolf alone, and would they be expected to hold once riders stop falling in forks? Give the figures by course.

6. **The questions the experimenter wants put to the maintainer** (its last section): for each, say whether the evidence supports the recommendation it gives, and what a maintainer would need to see to answer it.

Your final message is your report in the form your briefs give, up to 22000 characters: the verdict first; each claim of the report with whether it stands and how you tested it; what the report leaves out; what you did not check. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
