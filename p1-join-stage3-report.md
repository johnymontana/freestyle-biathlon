JOIN FIXER, STAGE 3 PARTS A, B AND D DONE. Head: c6e3830ecbbbcd377752a7473dc66cd3a09b5962 on claude/relate-p1-join, pushed. Everything below was run by me unless marked.

A. MERGES, no conflicts, tips as you named them
- claude/relate-p1-b6 b072c81 -> 8a13352
- claude/relate-p1-limits 4f48fb2 -> 1983743
- claude/relate-p1-mind 8152072 -> 19a4b01 (git merged comparison-plan.mjs and its test by itself; BUILT_FLAGS now comes from MIND in minds.js, and learning-mark.mjs uses it unchanged)

B. FIXES
1. G verifier B1: cured by 8358e32, no new commit. At the command line map, what-if and knowledge are refused with --candidate on, with no mind named and with --mind built, each for --ablate and --split (18 of 18). --split payoffs under --candidate on --payoffs off is refused too. With --mind present each of the three races another heat than the mind (Rising Wolf seed 3, rules 2, unpaced, --ablate). Its splits I did not race again by hand; split-field.test.js covers map and what-if there.
2. G verifier S1: 47cd8d6. trunks with knows-own is refused for --ablate on the built mind and the candidate, and for --split on the built mind (the candidate has no such split). The message ends "Keep trunks and leave out knows-own". Still true after the mind merge: both raced the same finishes and falls on Rising Wolf seed 3, rules 2, and both differ from the mind. The new test was not run on the old code; before the fix those lists were accepted, as three existing tests did. Those three now ask for knows-own in a list of its own, every assertion kept.
3. G verifier S2: 6e05317, tests/compare-arms.test.js (20 s). Fails on each of the four mutants: every arm raced as the mind, graphs never read, decided dropped, header always "on".
4. G verifier S3: left alone, mind-measures.mjs untouched.
5. H verifier S6: e4c85f1, in the offline build test. With churn.js forced in behind !__RELATE__ it fails and names a file under src/relate/statements/.
6. B6 verifier note 1: aa49f90. Eleven addresses, your four among them. Fails with `!== null` in engine.js. ?relate=1&relate=0 is on, ?relate=0&relate=1 is off.
7. Shards: c6e3830. mind-trees [165, 190] (113 s here; I used your slower machines' figure), timing/record [9, 0] (7.1 s here), record-abort [5, 6] (4.7 s), compare-arms [20, 23]. mind-defaults left out: 3.1 s here, 4.3 on yours, under five. Coverage times are estimates. Largest shards: unit 265 s of five, coverage 267 s of ten.
   WARNING: coverage is at its edge. With marks.test.js at 34 s plain (I assumed 75 s coverage) the tile cache no longer has a runner to itself and the shard test will fail. Eleven coverage runners fix it (largest other shard 246 s). I will change that in the marks3 merge unless you object. It is computed, not tried.

D. CHECKS at c6e3830
- format:check, build, offline, size pass. All JS 579.0 KiB of 581.6 (578.8 before stage 3); entry JS 129.0.
- Frozen policies against BASE: 911 heats on 14 courses, 0 differ.
- Silent mind = control: 24 of 24 heats (events, finishes, scores), Rising Wolf and Garden Wall, rules 2 and 3, seeds 22401-22406, unpaced.
- Tapes: 24 of 24 replay equal in a process that cannot load Relate. Same courses, rules and seeds, half recorded at 30 and half unpaced. All four groups had holds on their tapes: 61, 38, 9, 3.
- `pnpm test`, the one command, alone on the machine: 2101 tests, 2099 pass, 0 fail, 1 skipped, 1 TODO (relatedb/relate#2165), 26 min 2 s.
- tests/fixtures and src/assets: no difference from BASE. No timing test failed. No held-out seed raced.

NOT RUN: perf, e2e (the b6 merge adds a case to smoke.e2e.js), browser and memory jobs. CI not read.
STILL TRUE FROM STAGE 2: adc1f1c and 8358e32 fail two test files on their own, so a bisect will trip there.
DOCS FIXER: any guide text that lists trunks and knows-own in one command is now refused. I found none in CONTRIBUTING.md or docs/.
WAITING for named commits: marks3 (then mind: 'built' in checkPlan), docs, browser, the mind's next head, interval2.
