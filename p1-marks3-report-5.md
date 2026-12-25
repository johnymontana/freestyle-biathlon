# p1-marks3, round 4, second part: report

Round 4, follow-ups 1 to 3 and your rulings: done and pushed. Head `3bcb59f5a06be35bd79b88496a756a269d90fc86` on `claude/relate-p1-marks3` (no force, no pull request, no GitHub post, no workflow started). No held-out seed was raced or registered.

It holds join head `bfa54d4c` and second interval tool head `656aa7a2`. I had already merged `22a65110` locally before your ruling, so `656aa7a2` is merged on top. `paired-check.mjs` is byte for byte that head's.

CHECKS
- `pnpm test` as one command at `449fa06c`: 2443 tests, 2441 pass, 0 fail, 1 skipped, 1 todo. The only commit after it changes two sentences in the guide. At the final head I ran first-block (4), fill-plan (3), code-key (2), held-out (9) and test-shards (7): 0 fail. Format check and build pass.
- `src` equals the join head's. It no longer equals a85a87d's, because the join brings the mind's third round.
- Shards: six unit runners at 265 s each, twelve coverage runners at 245 to 267 s. No runner added, no limit raised.
- Wall times, each file alone, three plain runs then one under coverage. These were taken before the merge of `656aa7a2` (+2 lines net) and not repeated:
  - measure-plan 31.4 to 33.4 / 30.6 s
  - marks 42.6 to 43.3 / 52.6
  - marks-real 16.8 to 18.4 / 20.9
  - learning-mark 16.3 to 17.6 / 25.8
  - first-block 7.3 to 7.5 / 11.2
  - paired-check 7.1 to 7.6 / 12.9
- Entries raised: marks [44,53], first-block [8,12], paired-check [8,13]. For the others the older, equal or higher entries stay.

ONE BLEMISH IN HISTORY
I cut one tested change into small commits with a patch tool, and some hunks landed a few lines off. So `marks.mjs` does not load from `3decc71f` until `526957fc`, and `tests/measure-plan.test.js` not until `77cd6398`. I did not rewrite the commits. A bisect must skip that stretch.

FOLLOW-UP 1
- One test added to `tests/paired-check.test.js`: one turn in each heat is enough. With `> 0` made `> 1` in the tool it fails.
- The run book names both new refusals, and says that an engine which failed part way goes unseen.
- It also says that `--from` below 500001 always exits 2 and never says PASS or MISS. No sentence with 100000 is left in the guide.
- The checker's note: yes, a small test in `tests/held-out.test.js` holds the gate and the second tool to the import from `held-out.mjs`, and no other script there may hold that number. It fails when the tool gets its own 500001. It reads text, so it would miss a constant written as a sum.

FOLLOW-UP 2
- The claim held: `ablate: []` with learning on was accepted. `checkPlan` now refuses learning on for every plan, with and without arms, second blocks and follow-ups included. I refuse the flag itself rather than call `comparisonArms`: one line gives the reason in every case.
- Assertions changed: five tests that set learning `on` to show two plans differing now set senses `off`. None deleted.
- `fill-plan.mjs` writes `learning: off` in all four forms.
- The cell-limit test uses the longest arm list that `compare.mjs` accepts (seven arms; `trunks` is refused beside `knows-own`). It still reaches 256 cells.
- All three tools read folders with rows, settings and switches from the merged comparison tool (tuning seeds 1 and 2, 14 courses, both rulesets, three pacings, arm `trunks`), relabelled to made-up seeds. None refuses a well-formed folder and every cell name ends in `-off`. `compare.mjs` and `comparison-plan.mjs` need no change.
- Chain in the clone that cannot push, in the order marks / learning-mark / paired-check. The first row set is six older tuning seeds with the new tool's settings:
  - rehearsal 2/2/2
  - first block 0/0/0
  - follow-up 1/2/2
  - second block 0/2/2
  - a Garden Wall cell missing 2/2/0
  - `--from` one seed late: paired-check 2
- With only seeds 1 and 2, `marks.mjs` says MISS outright (4 of 40 checks). That is two seeds repeated 200 times and no finding about the mind. Both interval tools agree there to the digit.

FOLLOW-UP 3
- F1 reproduced on `3e121acf`: after a cut-down rehearsal of 100 seeds the gate printed nothing before a first block. Now the gate and both `marks.mjs` and `learning-mark.mjs` print `Held-out plan: plan look, seeds 999000001 to 999000100, its code not recorded`, or `on this/other racing code, code key ...`. Rehearsals and other plans' second blocks get the same line. Entries with `plan: null` (manual starts) have no name and stay unnamed; the guide says so.
- F2: the three steps are walked in a test. `--after p1-first` is refused after the retry, `--after p1-retry` starts and names both. The run book has the steps, the corrected last sentence and your three pieces of advice.
- F3: each point has a test, and I planted each fault and saw it fail: gate lines, history rather than ledger alone, the TRIAL line, `every` against `some`, second plans, manual starts, skipped jobs, `precedes` without `same` or without the plan id. The first plant showed that one new check of mine (JSON verdict of a trial) caught nothing; I mended it and it is caught now.
- "12 of 12" was wrong; the verifier's 10 of 12 is right. The other two (race keys compared by 8 digits, entries of the same push) now have tests that catch them.
- N1: the line now says that history lists the plan first, and to check on GitHub that the later one never raced. N2: one clause in the run book. N3: `--json` has `trial` and `verdict` (null for a trial).
- Beyond what you asked: a trial with `--ledger` now exits 10 instead of 0 and 11 instead of 1, so a softened judge cannot exit 0. The test helpers for `--ledger` first check the trial signs, then map 10 and 11 back, so no older assertion is weaker.

RULING 1
`learning-mark.mjs` refuses when its checkout has changes or is not the registered code. Both forms are tested, and both planted faults fail. It treats `--ledger` as a trial in the same way. Its interval is untouched. The run book asks for `git status` and `code-key.mjs` directly before the two interval tools, and says why.

FOR YOU TO DECIDE
`learning-mark.mjs` judges only a first block without `after`. So if a first block is lost or starts nothing, its replacement can be judged by `marks.mjs`, but the learned trees get no verdict from the tool. That was already so. The run book now says it needs a ruling in the pull request. If you want a replacement for a block that never raced to count, that is a change to the registered rule, so I left it.
