JOIN FIXER, STAGE 4 REPORT. Head 5adb8022ba04a8d899ed907e3ed865dc01572598 on claude/relate-p1-join, pushed. Run by me unless marked.

OUTCOME: B1, S-a and N4 are fixed, `verify` now waits for every unit shard, both branches are merged. Everything the brief asks at the final commit passes. One part waits for marks3's third round: comparing the run's keys with the checkout's (N6).

1. MERGES
- marks3 21ec154 -> bdf41e8. One file conflicted, CONTRIBUTING.md, in two places of the held-out plan passage. I kept the judging tool's side in both: it says all that the docs side said (the arm trunks on the first block) and more. No sentence of the docs branch was lost elsewhere.
- browser 81db891 -> aa0c0fd, no conflict. Its verifier had not reported when I merged.
- Two tests of marks3 failed on the joined tree, each side being right alone (57d0c86):
  - marks-real looked for the text "knows = 'saw'" and six more in minds.js; the mind branch moved them to MIND. It now asserts the same seven values on the exported MIND.
  - measure-plan's longest-plan test listed trunks beside knows-own, which is now refused. I took trunks out and kept knows-own, so the list is still the longest allowed. Same assertions, still 256 cells.
- Guard: held-out.test.js passes 8 of 8; no script of this branch builds a heat outside its list.
- checkPlan already passes mind: 'built'.

2. B1 (0235438). Reproduced: with the new tests, the old tool gave a verdict where they ask for a refusal. Your verifier's exact ledger no longer loads after the merge (a range of 400 needs its keys), so my case adds them.
Now the tool calls entryOf, otherFirsts and tellFirsts of measure-plan.mjs, as marks.mjs does, with the ledger's whole history through everListed. Exit 2, naming the first block, for: a range under 400 seeds, a second range for the same racing code with or without `after`, a second block, a 60 fps follow-up. A first block taken out of the ledger still counts through the history. 1200001 is not in the tool. A later retry or an earlier block for other racing code is told above the verdict, as in marks.mjs.
A rehearsal has no kind of its own: it is refused because it has no registered range of 400 seeds. If a rehearsal is ever registered with 400 seeds and keys of its own, it counts as a first block, in both tools.
N6: each cell must carry both keys, all equal, and equal to the ledger entry's.

3. S-a (0235438). Reproduced: columns that changed places passed. Now report.switches must say knows 'saw' for mind and 'none' for trunks, and every row is checked: turns and intents in both, trunksKnown an object in mind and null in trunks. Tested: swapped columns, the control in the place of mind, the control in the place of trunks, mind in the place of trunks, switches wrong on either side, switches missing.

4. N4 (0235438). A folder without Garden Wall, Numa Woods or Rising Wolf gets exit 2 and the missing names.

The arithmetic is unchanged: no line of the draws, the resampling or the percentiles differs. Mutants: 27 of 27 caught, the verifier's 12 and 15 new ones. One test still feeds the tool real compare.mjs output (tuning seed 1).

5. verify (fed7d84, 5adb802). Today's job is renamed `checks`; `verify` needs [checks, unit], has if: always(), and its one step stops the job when either result is not 'success', in the form of #434. No job runs twice and the shards wait for nothing. The comment on coverage-tests now says only that there was no combined coverage. Nothing else named the job but a comment in ci.yml and one in tests/replay.test.js; both corrected. actionlint 1.7.7: clean. git merge-tree with e06221d: no conflict.
A new test in test-shards.test.js holds the form over all 25 pairs of results. Four mutants caught: no always(), unit left out of the condition, unit left out of needs, exit 0.
GitHub's documentation, fetched today:
- jobs.<job_id>.needs: "If a job fails or is skipped, all jobs that need it are skipped unless the jobs use a conditional expression that causes the job to continue." and "If you would like a job to run even if a job it is dependent on did not succeed, use the always() conditional expression".
- always(): "returns true, even when canceled".
- needs.<job_id>.result: "Possible values are success, failure, cancelled, or skipped".
- Required checks: "A job depends on a failed job. The dependent job is skipped and may not block merging. Use always() with needs for required checks that depend on other jobs."
- FROM MEMORY, not found in the pages: that a matrix job's result is 'success' only when every leg succeeded. Your proof run tests exactly this.

PROOF RUN: on your branch add one file, tests/timing/proof.test.js, with this one line:
await Promise.reject(new Error('proof run: this unit shard must fail'))
It passes format:check and goes to unit shard 4 of 5 at this head, and to no coverage shard, as coverage leaves tests/timing out. Expected: unit (4) failure; unit 1, 2, 3 and 5 success; checks success; verify failure; the coverage shards, coverage and every other job as without the file.

6. SHARDS (b82b099). marks [50, 110], measure-plan [28, 62], marks-real [18, 21]; plain times from the verifier, coverage estimated. learning-mark stays [20, 23] (13.5 s here). Coverage: with ten runners the largest held 283 s and the tile cache shared its runner; with eleven the tile cache is alone at 267 s and the others hold at most 257 s.
WARNING: unit holds up to 282 s of the 285 allowed. About 15 s of new plain test time breaks it. If claude/relate-p1-compare2 brings that, I will go to six unit runners (235 s today); `verify` needs no change for it.

7. CHECKS at 5adb802
- `pnpm test`, one command, alone: 2152 tests, 2150 pass, 0 fail, 1 skipped, 1 TODO (relatedb/relate#2165), 21 min 16 s.
- Frozen policies against c6e3830: 911 heats on 14 courses, 0 differ.
- format:check passes at the head. build, offline, size, and the next line ran at 0235438; only ci.yml and one test changed after it. All JS 579.1 of 581.6 KiB.
- Silent mind = control 16 of 16, tapes replayed without Relate 16 of 16: Rising Wolf and Garden Wall, rules 2 and 3, seeds 22411-22414. Intents with holds per group: 27, 40, 2, 8.
- tests/fixtures and src/assets unchanged from BASE. No held-out seed raced.

ASSERTIONS CHANGED
- The two tests of section 1.
- learning-mark.test.js: made-up seeds moved from 940001 to 999000001. "Races the arm only in a later block" and "Rising Wolf absent" are still refused, now by the message about missing courses. "Two registered ranges" keeps its message; its ledger is now 400 plus 100 seeds. Everything else is added.

FOR THE SECOND FIXER
The verifier's S1 and S2 were found at e879cdc. I had already fixed both in stage 3: 47cd8d6 refuses trunks with knows-own, 6e05317 adds compare-arms.test.js, which catches the four faults. Both are in 5a1ea0d, that fixer's start. S3 was cured by the mind branch [read]: trunksIn no longer reads the limited view. N2, N3 and N5 are open.

FOR THE DOCS FIXER
- CONTRIBUTING.md:152 and :246, "fresh seeds above 100000": now 500001 and up.
- learning-mark.mjs is still not in the guide.
- Not a guide: experiment-plan.mjs:50 and :52 call the seed plus 100000 "a held-out seed". Under the new rule it is one only from seed 400001 on. The refusal can stay; the words are the second fixer's file.

NOT VERIFIED: the workflow on GitHub; the tool on a real result folder with one course per cell from the workflow; Node 24; perf, e2e, browser and memory jobs; CI not read.

NEXT REVIEWER: first try to get learning-mark.mjs and marks.mjs to disagree about which block is the first (racing key changed, `after` naming a block of other code, history against --ledger). Then the proof run.

WAITING: claude/relate-p1-compare2, marks3's third round, interval2.
