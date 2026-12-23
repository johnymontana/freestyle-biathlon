JOIN FIXER REPORT. Head: e879cdc8e091caadb0ef08174bcc712553c963d8 on claude/relate-p1-join (pushed). I read your 17:34, 18:05 and 18:19 messages.

1. OUTCOME
- No measured race result changed: nothing under src/ differs from 97371ae, and at 97371ae the frozen policies equal BASE in 911 of 911 heats [run].
- Done: the five merges, X1, T12, T11 (experiment gate), G4 (committed experiment plan), G1, T10, T6 (effects.mjs and learning-mark.mjs), M1 and M2 shown, S1, S3 (test half), S7, S11, W2.
- Waiting: the merge of claude/relate-p1-marks3 at a commit you name. T1, the measurement-gate halves of T6, T11 and G4, and the marks.mjs half of S3 are that fixer's. I changed none of those files. W3 was dropped unpushed.
- Full suite: 0 failures at 97371ae and at 8f61f50. The head adds only learning-mark.mjs, its test and one shard entry; I did not run the full suite again for that.

2. MERGES (no conflicts)
prefix a41ee05 -> 289f5a2; adr ff466b9 -> 5276e19; h cd245e2 -> 1f80786; g 42ec11d -> 08203c6; f aeed851 -> 97371ae. Shards bbef894: five unit, ten coverage; minds-equal [105, 135] (plain measured at 104 s, coverage estimated). At the head the largest unit shard is 238 s and the largest coverage shard 251 s, beside the tile cache alone at 267 s. 2003f50 is one extra merge of 97371ae into my local stage 2 commits.

3. CHECKS [run]
- Suite at 97371ae: 186 files, 2049 pass, 0 fail, 1 skipped, 1 known TODO (relatedb/relate#2165). At 8f61f50: 189 files, 2069 pass, 0 fail, same skip and TODO.
- This was NOT the single command `pnpm test`. Every file ran once: untimed files in three parallel lanes, minds-equal alone, then files with a clock, budget or engine timeout one at a time with nothing beside them.
- One failure on the way, at bbef894: relate-pack, "query timed out after 8ms", in a parallel lane while I also ran other tests. It passed in both later runs in the one-at-a-time group. I read it as load I caused [inferred].
- At the head: format:check, learning-mark 9 of 9, test-shards 6 of 6. At d6b16e2: distribution and adr pass.
- build, offline and size pass. All JS 578.7 KiB at BASE, 578.8 from F on, budget 581.6. Entry JS 129.3, then 129.2.
- Diff of tests/fixtures and src/assets against BASE: empty.

4. FINDINGS
| Id | Commit | Fault shown | Now |
| --- | --- | --- | --- |
| X1 | 5f95ee3 | Old test fails on demand ("false !== true") when the page clock jumps 2 ms, at 7 of 31 jump points | The two tests run on a clock the test holds. New test: 1.99 ms still writes, 2 ms skips, the next frame writes. It fails with the skip rule removed. 30 clean runs, 10 with four busy loops |
| T12 | 0ebfa72 | Gate at bbef894 accepted start: pursuit, so not dropped | Refuses the flags start and pursuit, and any flag naming or holding "pursuit" |
| T11 | 72ebe38 | New test fails without the check | Experiment gate refuses a starting commit that changes another file, and names it. Commits that start nothing still raise no error |
| G4 | adc1f1c | Read only: the plan named four arms the built mind refuses | "mind": "present" added, id unchanged. A test reads every cell as compare.mjs does |
| G1 | 8358e32 | Rising Wolf, seed 3, rules 2 and 3, unpaced: map, knowledge and what-if each raced the candidate's own heat; trunks differed | All three refused under --ablate and --split. Also --split payoffs under --payoffs off |
| T10 | 0ebdca3 | JSON named no routes, payoffs, trials, hazards, veto or entry | New top-level field `switches` (mind, arms, splitChanges), read from the raced objects. splitChanges holds only what a split arm changes |
| T6 | 4f3554a | effects.mjs refused cells with different courses [read] | Reads them. Refuses a heat found in two cells, now also when their arms differ |
| T6 | 5fcaf53, d6b16e2, e879cdc | No tool gave the registered result | learning-mark.mjs, below |
| S1 | d98e49d | minds-equal compared events, finishes and intents on both courses, rules 2 and 3, unpaced and 30, but asked for holds only per course and in a later test | Each Rising Wolf heat must have a hold before it is compared. Some Garden Wall heats have none, so that course keeps the pooled check |
| S3 | 034444f | v2 for both rule sets now fails 1 of 2 new tests | compare-control.test.js holds the raced control and the report's field to v2 and v3 |
| S7 | a267f3d | No job ran it | Now tests/memory-census.test.js; ran in the 8f61f50 suite |
| S11 | 8f61f50 | Comment claimed an old limit | Says p95 is only printed |
| W2 | f5eede3 | Your mutant: mind-record's titled test still passes, but at this head one other test there fails, and 11 of mind-trees | Order matters for strikes, which mind-trees holds. Title and comment corrected; mutant results are the same before and after, as only the title changed |

M1: `compare.mjs --courses rising-wolf --seed-start 1 --seeds 1 --rules 2 --ablate trunks` races columns that differ: mind 10 falls, mean finish 89.896 s; trunks 11 falls, 89.992 s. One tuning seed, no evidence of an effect.
M2: the four-arm command stops with "--ablate map would race the same heats twice: the lanes along its map is off by default now. It switches off a part of --mind present".
X1 is this pull request's own fault [read]: main has neither test, and its session does not read pageTime.
The experiment-plan edit starts nothing: the workflow runs only on claude/relate-exp-** branches, the gate returns false for claude/relate-p1-join and claude/relate-decisions, and the id is unchanged.
Manual start: once the judging tool is in, 2 blocks x 2 rule sets x 3 pacings x 5 courses = 60 cells [inferred from marks2 at bab2e50].

learning-mark.mjs, in words: it takes the first 100 seeds of the plan's one registered range. Each seed and rule set gives falls of the whole heat, on minus off; the figure is the mean of the 200. Each of 10,000 resamples draws 100 seeds with replacement and takes both differences of each, using a fixed-seed generator. The interval runs from the 2.5th to the 97.5th percentile, interpolated between neighbours. It passes when the upper end is below zero unpaced and at 30 on Rising Wolf; other courses are printed as not judged. I checked your 18:16 amendment on #430 before building it. It exits 2 for a missing or doubled seed, a cell straddling the first 100, mixed commits, code keys, plans or settings, another mind, or a plan flag off its default. It passes over 60 fps, other arms and wholly later blocks, even one that raced trunks, as the brief says. One test feeds it a real compare.mjs result from tuning seed 1 with the seed numbers changed; no held-out seed was raced.

EXISTING TESTS CHANGED, no assertion removed or loosened
- experiment-plan: three commits holding script and plan are now two, script first.
- split-field: one test also checks `switches`.
- minds-equal: one assertion added. race-client: two tests got the controlled clock. mind-record: title only. The census test: moved, import path changed.

5. NOT VERIFIED
- adc1f1c and 8358e32 do not pass comparison-plan and experiment-plan on their own: I split the commits badly. 0ebdca3 onward passes. They were already pushed, so I did not rewrite them; a bisect will trip there.
- learning-mark.mjs on a folder in the new one-course-per-cell shape. It takes cells from planCells, so I expect it to work; run its test after merging marks3.
- Coverage shard times are estimates. pnpm perf, test:e2e, browser tests and the memory job were not run by me. I did not read CI.

6. FOR YOU
- After marks3: checkPlan must pass mind: 'built'. learning-mark.mjs has its own list of expected settings, which could then be shared with marks.mjs.
- A second verifier should look first at learning-mark.mjs (what it passes over against what it refuses), then at the T11 refusal.
- For the docs fixer, CONTRIBUTING.md: (a) "A squash merge has one parent, so one that brings a new plan starts it": now only if it changes nothing but the plan. (b) "It must have one parent, change the plan and give it a new `id`": add that it may change no other file. (c) "Add `--ablate map,payoffs,what-if`" and "Add `--split map,knowledge,payoffs,what-if,placebo`" need --mind present. (d) learning-mark.mjs and `switches` are not described anywhere.
