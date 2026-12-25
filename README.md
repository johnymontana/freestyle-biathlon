# Job briefs for the Relate rider-minds lane

This branch holds briefs for workers on separate machines. It shares no history with `main`, is not
part of the code, runs no CI and is never merged. The plan and the decisions are in issue #430.

- `common.md`: rules for every worker.
- `review-common.md` and `review-*.md`: the independent review of pull request #432.
- `trial.md`, `trial-verify.md`: the shortcut trial (work 1b).
- `prefix.md`, `prefix-verify.md`: small fixes on #432 before its review.
- `forklines.md`: the fork trap in the baked lines (work 1c).
- `pace-t.md`, `pace-a.md`, `pace-b.md`, `work2-design.md`: the paced comparison (work 2). Pieces A and B
  start only when the orchestrator says so: they need piece T's report.
- `ties-p0.md`, `work3-survey.md`: first measurements for work 3.
- `paddock-p0.md`, `work4-survey.md`: first measurements for work 4.
- `survey.md`: read-only surveys for works 5 to 8. `work5-survey.md`, `work7-survey.md`, `work8-survey.md`:
  what those surveys reported (claims, not yet checked by a second reader).
- `marks-p0.md`, `marks-look.md`: first measurements and pictures for work 7 (the mark a struck tree carries).
- `p1-<piece>.md`: job briefs for verifying, on a separate machine, the pieces of package 1 that were built
  on the orchestrator's machine. Read with `verify.md` (or `fix.md`) and the piece's `-report.md`.
- `verify.md`, `skeptic.md`, `fix.md`: role briefs for the independent verifier of a build, the skeptic of
  an experiment report and the fixer of findings. Each is read with `common.md` and the job's own brief.
- `<job>-report.md`: a builder's or experimenter's report, published for its verifier or skeptic.
- `two-medicine-trace.md`, `fork-trap-survey-extract.md`: findings other briefs cite.
- `pace-t-report.md`: the report of work 2's piece T (branch `claude/relate-pace-t`), for its verifier and for
  the builders of pieces A and B.
- `p1-h.md`, `p1-h-report.md`, `p1-h-capture.txt`: package 1 piece H (the built mind in a browser, the guides).
- `p1-g.md`, `p1-g-report.md`, `p1-g-plan.json`: package 1 piece G (the comparison races the built mind; the
  stand-in is proved equal to the graph), its builder's report and the plan of the experiment it prepared.
- `prefix-report.md`: the report of the four small fixes (branch `claude/relate-prefix`), for its verifier.
- `start-<job>.md`: the starting message of one worker (what is fixed for its run, and what the orchestrator
  adds to the briefs). A worker whose prompt names one reads it first and follows it.
- `p1-marks2.md`, `p1-marks2-report.md`, `p1-marks2-templates.md`: package 1 track J (the judging tool follows
  decisions 11 and 13 to 15), its builder's report, and the plan templates with their fill scripts.
- `p1-join.md`: package 1, the join fixer (joins the built pieces into one branch, then fixes the findings on
  the comparison and judging tools). `p1-docs.md`: package 1, the docs fixer (guides and design records).
- `review-r1-mind-report.md`, `review-r1-graph-report.md`: the reports of two reviewers of pull request #432
  (round 1, commit 53fa118), word for word, for the fixers of their findings.
- `p1-mind.md`: package 1, the mind fixer (when a rider counts as having seen a strike, one definition of the
  mind the game races, an intent that can never be written, where a hold steers).
- `work7-survey-check.md`: the second reading of the survey of work 7 (which claims stand, and what to change in its design).
- `work5-survey-check.md`: the second reading of the survey of work 5 (which claims stand, and what to change in its design).
- `review-r1-tests-report.md`, `review-r1-browser-report.md`, `review-r1-tools-report.md`: the reports of three more reviewers
  of pull request #432 (round 1, commit 53fa118), word for word, for the fixers of their findings.
- `trial-report.md`: the report of the builder of the shortcut trial (work 1b), word for word. `start-trial-verify.md`: the starting message of its verifier.
- `forklines-report.md`: the report of the builder of work 1c (the fork trap in the baked lines), word for word. `start-forklines-verify.md`: the starting message of its verifier.
- `p1-marks2-verify-report.md`: the report of the verifier of the judging tool (track J), word for word. `start-p1-marks3.md`: the starting message of the fixer of its findings.
- `review-r1-outcomes-report.md`: the report of the sixth reviewer of #432 (outcomes, on against off), word for word. `start-p1-mind-verify.md`: the starting message of the verifier of the mind fixer's first two commits.
- `work6-survey.md`: the survey and design proposal for work 6 (recall and lasting memory), word for word. `start-survey-check-6.md`: the starting message of its second reader.
- `p1-b6-report.md`: the report of the fixer of finding B6 (Relate files fetched without `?relate=1`), word for word. `start-p1-b6-verify.md`: the starting message of its verifier.
- `pace-t-verify-report.md`: the report of the verifier of work 2 piece T (the draw loop and the turn trace), with its correction.
- `marks-look-report.md`: the report of the prototype of what a struck tree could look like (pictures on the branch `claude/relate-marks-look`, folder `captures/marks-look/`).
- `start-pace-t-fix.md`: the starting message of the fixer of work 2 piece T (branch `claude/relate-pace-t2`).
- `p1-limits-report.md`: the report of the fixer of the graph reviewer's findings G3, G4 and G5 (branch `claude/relate-p1-limits`), word for word. `start-p1-limits-verify.md`: the starting message of its verifier.
- `p1-judging-rules.md`: how pull request #432 is judged on held-out seeds, as registered on issue #430 before any such seed was raced (with its two later additions).
- Reports received on 2026-12-23 between 18:40 and 21:25 UTC, word for word: `p1-join-report.md` (join fixer, stage 2), `p1-marks3-report.md` (fixer of the judging tool, with its correction), `p1-docs-report.md`, `p1-browser-report.md`, `p1-mind-report.md` (fixers); `p1-g-verify-report.md`, `p1-h-verify-report.md`, `p1-b6-verify-report.md`, `p1-mind-verify-report.md`, `p1-limits-verify-report.md`, `trial-verify-report.md`, `forklines-verify-report.md` (verifiers); `pace-t-fix-report.md`, `pace-a-report.md`, `pace-b-report.md` (work 2); `ties-p0-report.md` (work 3), `paddock-p0-a-report.md` and `paddock-p0-c-report.md` (work 4), `work6-survey-check.md` (second reading of the survey of work 6), `marks-p0-a-report.md` and `marks-p0-b-report.md` (work 7).
- `start-p1-browser-verify.md`, `start-p1-join-verify.md`, `start-p1-marks3-verify.md`, `start-pace-t-fix-verify.md`: the starting messages of four verifiers.
- `start-ties-p0-skeptic.md`, `start-marks-p0-skeptic.md`: the starting messages of two skeptics (work 3's ties experiment; work 7's reading-distance experiment).
- `paddock-p0-b-report.md`: the report of the second experimenter of work 4's news experiment (Rising Wolf unpaced, Garden Wall), word for word. `start-paddock-p0-skeptic.md`: the starting message of its skeptic.
- `pace-t-fix-verify-report.md`: the report of the verifier of the fixes to work 2 piece T (branch `claude/relate-pace-t2` at b9e3bfb), word for word.
- `p1-join-stage3-report.md`: the join fixer's report on its third stage (three merges, the fixes of the piece G, piece H and B6 verifiers' findings, the shard entries; head c6e3830), word for word.
- `p1-mind-report-2.md`: the mind fixer's report on its second round (six items; head 692b383), word for word. Claims, not facts.
- `start-p1-mind-verify-2.md`: start file of the verifier of the mind fixer's later work (an intent that cannot be written; the six items).
- `paddock-p0-c-addendum.md`: addendum of the third worker of the paddock news experiment (the chain rule on Mount Brown and Iceberg Lake), word for word.
- `pace-a-report-2.md`: second message of the builder of work 2's real-time page (new head 5c79fbb; one earlier claim withdrawn), word for word.
- `pace-t-fix-report-2.md`: report of the fixer of work 2, piece T, on its second round (head f42f416), word for word. Claims, not facts.
- `start-pace-t-fix-verify-2.md`: start file of the verifier of that second round.
- `pace-a-report-3.md`: third message of the builder of work 2's real-time page (where a trace begins on its page; a warning about the game's own loading), word for word.
- `start-ci-coverage.md`: start file of the builder of a small fix outside the lane: the required `coverage` check fails when a coverage shard fails (maintainer's decision 24).
- `start-finish-skip.md`: start file of the builder of a small fix outside the lane: the freeze after an early skip of the finish screens (maintainer's decision 29).
- Reports received on 2026-12-23 between 22:48 and 23:00 UTC, word for word: `p1-marks3-verify-report.md` (the verifier of the judging tool: FAIL, four blockers), `p1-marks3-guard-report.md` (its fixer on the guard that refuses held-out seeds), `p1-join-verify-2-report.md` (the verifier of the join's stage 2: FAIL, one blocker in the learning mark), `trial-report-2.md` (the trial builder's second round), `pace-b-report-2.md` and `pace-a-report-4.md` (work 2, pieces B and A).
- `p1-marks3-fix-3.md`: the third round of the judging tool's fixer. `p1-join-4.md`: stage 4 of the join fixer. `p1-compare2.md` and `start-p1-compare2.md`: a second fixer for the comparison tool's findings.
- `review2-common.md` and `review2-<area>.md` (mind, graph, compare, judging, tests, browser, outcomes): DRAFTS of the briefs for the second review round, still being checked. Not in use until this line says so.
- `start-ci-timing.md`: start file of the builder that finds why a timing test of `tests/course-graph.test.js` failed in a coverage leg of #434 and mends the test by measurement.
- `forklines-2.md`: second round of the builder of work 1c: the fixed lines merged with the rider minds of #432, small mind checks, a proposed tuning-seed experiment and a draft of the pull request text.
- `pace-t-fix-verify-report-2.md`: the report of the verifier of the second round of fixes to work 2 piece T (branch `claude/relate-pace-t2` at f42f416), word for word: pass with findings, no blocker.
- `pace-t-fix-3.md`: the brief for the third round of fixes to work 2 piece T, from that report.
- `pace-a-report-5.md`: report of the builder of work 2, piece A (the test page that keeps real time), on its head d2f22e0, word for word. Claims, not facts.
- `start-ci-timing.md` and `forklines-2.md`: the brief for the builder that measures why a timing test failed in a coverage shard, and the second round for the builder of the fork-lines fix.
- `p1-browser-verify-report.md`: the report of the verifier of the browser-check fixes of pull request #432 (branch `claude/relate-p1-browser` at ea7b680), word for word: fail, one blocker.
- `p1-browser-2.md`: the brief for the second round of those fixes, from that report.
- `p1-join-stage4-report.md`: report of the fixer that joins the fix branches of pull request #432, stage 4 (head 5adb802), word for word. Claims, not facts.
- `pace-b-report-3.md`: report of the builder of work 2, piece B (the simulated worker), on its head fb7cde8, word for word. Claims, not facts.
- `pace-a-verify.md`, `pace-a-verify-claims.md` and `start-pace-a-verify.md`: the job brief, the list of the builder's claims and the start prompt for the independent verifier of work 2 piece A, part 1 (branch `claude/relate-pace-a` at d2f22e0).
- `p1-browser-verify-report-2.md`: the same verifier's addition on the one later commit of that branch (81db891, the tree log), word for word: pass with findings U1 to U3; its fail on the countdown check stands.
- `start-finish-review.md`: the start file of the independent reviewer of the finish-skip fix (branch `claude/relate-finish-skip`), read-only.
- `pace-b-report-4.md`: report of the builder of work 2, piece B, on its head f892644, word for word. Claims, not facts.
- `pace-b-verify.md`, `pace-b-verify-claims.md`, `start-pace-b-verify.md`: the job brief, the list of the builder's claims and the start file of the independent verifier of work 2, piece B (branch `claude/relate-pace-b` at f892644), read-only.
- `pace-t-fix-report-3.md`: report of the fixer of work 2, piece T, on its third round (head a6ca1d1), word for word. Claims, not facts.
- `start-pace-t-fix-verify-3.md`: start file of the verifier of that third round, read-only.
- `ties-p0-skeptic-report.md`: the skeptic's report on the ties experiment (`ties-p0-report.md`), word for word: two claims hold, four hold with a caveat; the pair of rules cuts falls on fresh seeds, a list makes the same choices, and the mild grudge against the player does nothing while a stronger one shows at a price.
- `start-review2-mind.md`, `start-review2-graph.md`: start files of the second review round of #432 for the areas `mind` and `graph` (the briefs are `review2-common.md` and `review2-<area>.md`).
- `p1-mind-verify-report-2.md`: the independent verifier's report on the mind's second fix round (692b383), word for word: pass with findings, no blocker, one should-fix (S1) and seven notes.
- `paddock-p0-skeptic-report.md`: the skeptic's report on the news experiment of work 4, word for word: telling of struck trees saves about three falls a heat on Rising Wolf; a plain shout within 300 m does as well as feelings and chains; on Iceberg Lake the hold steers riders into a neighbouring tree.
- `p1-hold.md`, `start-p1-hold.md`: job brief and start file for the fix to the hold in #432: a rider that goes round a learned tree looks at the trees of that stretch, so it no longer steers into the next one.
- `ties-p1.md`, `start-ties-p1.md`: job brief and start file for the second round of the ties experiment of work 3 (a pursuit: a rider goes after its target, toward the player and between rivals). Checked three times; tuning seeds 1 to 100, one confirmation on 24221 to 24320.
- `marks-p0-skeptic-report.md`: the skeptic's report on the reading-distance experiment of work 7, word for word: marks read to 40 m save about two falls a heat on Rising Wolf; 25 m does nothing at two turns a second; the Iceberg Lake loss is a fault of the hold, shown by changing only the hold.
- `p1-compare2-report.md`: the comparison-tool fixer's report on `claude/relate-p1-compare2` at 8166aff, word for word (claims): six findings settled, one new fault found and fixed (an engine trap in a heat of an arm let riders race on without minds and the job exit 0).
- `pace-t-fix-verify-report-3.md`: the independent verifier's report on the third fix round of piece T (a6ca1d1), word for word: pass with findings, no blocker, two should-fix (S1 in piece B at the merge, S2 an unguarded helper) and seven notes.
- `p1-marks3-report-3.md`: the judging-tool fixer's report on its third round (`claude/relate-p1-marks3` at 048d315), word for word (claims).
- `p1-mind-report-3.md`: the mind fixer's report on its third round, tests only (`claude/relate-p1-mind` at 672cd20), word for word (claims).
- `finish-review-report.md`: the independent reviewer's report on the finish-screen fix of pull request #438 (25a6f59): pass with findings, no blocker.
- `forklines-report-2.md`: the fork-lines builder's report on its second round (`claude/relate-fork-lines` at 8c8ee21), word for word (claims).
- `p1-interval-cross-report.md`: a checked local study that ran the two separately written interval tools (`learning-mark.mjs` and `paired-check.mjs`) side by side on folders of the judged shape (tuning seeds under labels; judges nothing): what must change, the refusals where they differ, and how to judge the registered run. `agree.mjs` in it is the study's own comparison script and is not in the repository.
- `p1-browser-report-2.md`: the browser fixer's report on its second round at 3920337 (the countdown check in real time, a tip counts only when a rival listened, a refused heat still judged, the pooled marks in one tested module, the tree log's counts named as lower bounds with a test). A claim until verified.
- `p1-mind-verify-report-3.md`: the mind verifier's short check of the mind's third round at 672cd20 (tests only: PASS) and its corrections to the proposals for N2, N3 and N6, which a later fix round builds.
- `pace-t-fix-report-4.md`: the piece T fixer's report on its fourth round at f03ca5f (a guard test for seeds a test names, two tests for refusals, the text of a difference in the order of riders, a header comment). A claim until verified.
- `finish-report-2.md`: the finish builder's report on its tests-only round at aa25185 (tests for the bar's Skip button, pad B, the bar's removal, and a field that gets home during the run-out). A claim until verified.
- `pace-a-report-6.md`: builder A's report on part 2 of piece A at 512fc0d (27 page heats at 1x, 4x and 6x replayed in Node with no difference, late turns and errors included; the built game's own loop replayed in Node). A claim until verified.
- `pace-a-lost-commits.md`: builder A's account, given on 2026-12-25 from its own record, of two commits on piece A that were never pushed and were lost with its machine (a merge of piece T's final head, and edits to three test files), and of the tests it had run on them. Claims, not facts; nobody else saw those commits.
- `pace-b-lost-merge.md`: builder B's account, given on 2026-12-25 from its own record, of an uncommitted merge of #432 into piece B that was lost with its machine, of the fault it found there (a graph read after a device heat fails) and of the scratch scripts and results that went with it. Claims, not facts.
- `finish-review-report-2.md`: the independent reviewer's re-check of the finish-freeze fix at aa25185 (PASS: no blocker, no should-fix; the two untested ways of skipping now have tests that catch planted faults).
- `review2-mind-report.md`: review round 2 of #432, area `mind`, on a85a87d (one blocker, in a guide: `AGENTS.md` describes the old pacing and lists none of the new test files; no fault found in how a rival learns and acts; sight audit 0 of 1,828 lessons outside the view; one hold removed at a time: 42 strikes prevented, 3 caused; a note on a hold that changes side beside the trunk, with a script that shows it).
- Designs kept here on 2026-12-24 so that they outlast the machine they were written on. Each was checked by a fresh reader against the code at a85a87d (by reading; nothing was raced for the check). Each is brought up to the commit it is built on, and checked again, before a builder gets it:
  - `work4-design.md` (work 4, the paddock: who still needs telling of a struck tree; last check "ready", no must, no should) with `work4-rulings.md` (the orchestrator's rulings on its 19 open questions).
  - `work5-design.md` (work 5, inspect, a developer tool).
  - `work6-design.md` (work 6, memory across a Circuit event, then the career).
- `pace-d1.md`: job brief of piece D1 of work 2 (the comparison tool gets device columns, a control raced with the same ticks, and a `delays` step for experiment plans). **Not yet issued:** its start commit is named once piece B is verified and merged with piece T and with #432's head. With `pace-d1-notes.md` (decisions taken, what is not settled, where the code contradicts the design) and `pace-d1-rulings.md` (the orchestrator's rulings).
  - `work7-design.md` (work 7, what a player sees: a mark at a struck tree that rivals read by one rule shared with the drawing, and replay captions from the deciding query's reason). Its last check found no must and three should-fix points, which were applied to the text as the checker wrote them; the orchestrator's rulings on its 16 open questions are its last section. Not yet re-checked after that edit.
- `p1-compare2-report-2.md`: the comparison-tool fixer's second report at 761407e (`--learning on` is refused before any heat; a registered plan of the judging tool can still set it; times of its two new test files).
- `pace-t-fix-verify-report-4.md`: the verifier's re-check of piece T at f03ca5f1 (PASS WITH FINDINGS: the trace tool itself has no finding left; two should-fix points belong to the branches of pieces A and B: one line in `tests/slow-worker.test.js`, and a page test of A that fails by chance when its short heat holds no intent).
- `review2-graph-report.md`: review round 2 of #432, area `graph`, on a85a87d (no blocker; the learned-tree graph was right in every check and cutting the link removes every hold; two should-fix test gaps: nothing notices if feelings stop carrying between Circuit heats under the race worker, and the 95th-percentile limit on `mind.turnAhead` passes a read twice as long as the game's timeout; four notes).
- `p1-mind-round4.md`: job brief of the mind's fourth fix round (the test gaps, time limits and counts that the second review round's `graph` report found, and three earlier proposals as corrected by the verifier).
- `p1-marks3-verify-report-3.md`: the verifier's report on the judging tool's third fix round at 048d315c (PASS WITH FINDINGS: the four blockers no longer reproduce and the run book works as written against a local origin; three should-fix points: a plan of 100 held-out seeds is an unnamed first look at the learning mark, the recovery after a lost run is not in the guide in full, and four outputs have no test; 52 faults planted, 40 caught).
- `p1-marks3-report-4.md`: the judging tool's fixer, first report of the fourth round at 3e121acf (the three judging tools stand on one head; the first interval tool's failure at start is mended and it now refuses with exit 2 when it cannot load; both interval tools give the same verdict over six ledger histories; the five unit shards stand at 284 to 285 s of 285).
- `p1-join-batch1-report.md`: the join's fixer on batch 1 at bfa54d4c (the mind's third round and the comparison tool merged without conflict; a sixth unit runner and a twelfth coverage runner with the measured times; the debug graph reads' limit stated as a sixth of a calibration unit, with what a planted slowdown shows; guide sentences now untrue; a gap found in the gate: a plan with learning on and no arm is accepted).
- `ci-timing-report.md`: the builder's report on the edge-load timing test in `tests/course-graph.test.js` at 469db0b (cause: load that comes and goes; the mend compares the two forms pair by pair in CPU time and holds the median of seven ratios to the same factor of 2; under changing load the old test failed 29 of 681 trials and the mended one 0 of 2,043; another timing test, in `tests/feelings.test.js`, failed once in its full run).
- `start-review2-compare.md`: the start instructions of the second review's reviewer for the area `compare` (the tools that race one thing against another), on bfa54d4c.
- `p1-mind-report-4.md`: the mind fixer's report on its fourth round at 115357ff, word for word (claims): the second review's test gaps, time limits and counts; 16 files, +350 -51; it asks for a ruling on the `turnAhead` p95 limit.
- `p1-mind-recheck-4.md`: brief for the `graph` reviewer's re-check of that round (each of its findings, nothing a race does has moved, the source changes that are not tests, and the orchestrator's ruling of 1/10 for the `turnAhead` p95 limit).
- `p1-browser-verify-report-3.md`: the verifier's report on the browser checks' second fix round at 3920337e, word for word (PASS WITH FINDINGS, no blocker: under load the check fails by refusal alone; faults in the marks' arithmetic and in the tree log's test that no test catches).
- `p1-browser-3.md`: job brief of the browser checks' third fix round (the refusals under load, the two tests for the marks' arithmetic, the tree log's test, the countdown comment).
- `p1-marks3-report-5.md`: the judging tool's fixer, second report of the fourth round at 3bcb59f5, word for word (claims): the follow-ups, learning on refused in every plan, the first interval tool refuses on a changed checkout.
- `p1-marks3-check-5.md`: brief for the verifier's short check of that round.
- `p1-hold-report.md`: the hold builder's report at b6a6042a, word for word (claims): a rider going round a struck tree keeps clear of the trees beside it and keeps the side it began; the swap of falls on Iceberg Lake is gone on tuning seeds; three departures from its brief.
- `start-p1-hold-verify.md`: the start instructions of the fresh verifier of that fix (seeds 24321 to 24420).
- `p1-marks3-verify-report-5.md`: the verifier's short check of the judging tools at 3bcb59f5, word for word (PASS WITH FINDINGS, fit for a held-out run: learning on refused in every form, the run book works word for word against a local origin, 30 of 30 planted faults caught; one should-fix in the run book).
- `p1-marks3-fix-5.md`: job brief of the judging tools' last small round before the first block (the run book's warning for a replacement block, a trial's last line, one more spelling in the held-out test).
- `p1-marks3-report-6.md`: the judging tools' fixer, report on the last small round at 12af5376, word for word (claims), with the orchestrator's check by git under it.
- `p1-marks3-check-6.md`: brief for the verifier's short look at that round's diff.
- `review2-compare-report.md`: the second review of pull request #432, area `compare`, on bfa54d4c, word for word ("blockers found": no test checks the saved overtakes figure a hard mark is judged on; an exponent written `1.e6` passes the experiment gate; two guide sentences untrue; two should-fix; three notes. The heats themselves held).
- `p1-compare3.md`: job brief of the comparison tools' third fix round (that review's findings compare-1 to compare-6).
- `review2-graph-report-2.md`: the reviewer of the area `graph` on the mind's fourth round at 115357ff, word for word (PASS: no must fix, no should fix, three notes; 80 of 80 heats equal to the round before; the limit of 1/10 for the 95th percentile of `mind.turnAhead` judged right from its own measurements).
- `p1-marks3-verify-report-6.md`: the verifier's short look at the judging tools' last small round at 12af5376, word for word ("Fit for a held-out run"; nothing checks the switches a report prints, which takes a forged report to matter).
- `p1-join-5.md`: job brief of the join's batch 2, part 1 (merge the judging tools at 12af5376, the mind at 115357ff and main at 61d8c69; apply the ruling on that limit).
- `rethink-evidence.md`, `rethink-explain.md`, `rethink-walks.md`, `rethink-memory.md`, `rethink-scaleback.md`: the five reports behind the rethink write-up on #430 of 2026-12-25 (the evidence sheet and one report for each direction the maintainer chose). Each is one reader's claims, not a checked result; its header lists the corrections known. Where a report differs from the comment on #430, the comment is later and was checked.
- `rethink-script-*.mjs`, `rethink-script-walks-count12.txt`: the scratch scripts and one saved output those reports cite. Unreviewed; each needs the path of a checkout of #432 with its node_modules.
- `rethink-source-hazards.md`, `rethink-source-hazards-skeptic.md`: the lane's first study of what there was to gain for a rider that knows the snow and the trees (2026-12-23), and its skeptic's report. The source of the last row of the table in the rethink write-up on #430 (a plain rule that steers round any tree in view). Local paths are replaced by placeholders.
- `lane-an-*.md`: the lane's own analyses of its experiments, most with a skeptic's report beside them (`lane-an-<name>-skeptic.md`), kept here at the wrap-up of 2026-12-25 so that the figures quoted on #430 can be traced. `lane-design-design.md` and `lane-design-proposal-learned.md` are the design notes of the learned trees; `lane-exp-built1-marks.txt` and `lane-exp-lines1-marks.txt` are two tables of marks on tuning seeds. Local paths are replaced by placeholders. They are working papers: each says what its author ran, read or inferred.

## Last reports, at the wrap-up of the lane (2026-12-25)

The lane was stopped on 2026-12-25. Each worker still running pushed its branch and sent a last report. The first three are claims that nobody checked; the fourth is an independent verifier's report, cut short.

- `p1-join-final-report.md`: the join fixer's last report on head 020496a, now the head of pull request #432 (what was merged, which checks ran, which did not).
- `p1-browser-final-report.md`: the browser-checks fixer's last report on d1dbb76 (round 3; draft pull request #443).
- `p1-compare2-final-report.md`: the comparison-tools fixer's last report on eed06ad (the six findings of the second review; draft pull request #442).
- `p1-hold-verify-report.md`: the independent verifier's report on the hold fix at b6a6042 (draft pull request #441): no blocker, two things to fix, the full gate not run.

