# 1. Outcome

Verdict: blockers found

- `marks.mjs` refuses every real result: `compare.mjs` records `candidate: off`, which `marks.mjs` rejects. Held-out seeds raced now would be spent with no verdict.
- Behind that refusal its rules are not the registered ones. It passes with Garden Wall and Numa Woods never raced, counts reported courses, never compares 60 frames with unpaced, and has no decision 14.
- The registered on-against-off run (`trunks`) cannot be planned, raced or computed with these tools.
- No test proves that the built graph gives the stand-in's heat. In my 16 pairs, finish times and scores were identical and event positions differed by under 1 mm in the pairs I measured.
- The seed gates, the workflows and the measures of a heat held.

# 2. What changed

Nothing. Reviewed `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a` (`git rev-parse HEAD`). `git status --short` is empty. My scratch worktrees are removed.

# 3. What I ran

All at 53fa118. [run] unless marked.

- The six named test files: 81 tests, 81 pass, 0 fail (82 s). `tests/minds-equal.test.js` does not exist.
- `marks.mjs` on made-up folders (27 cases), and once with the settings object of a real `compare.mjs` report.
- Both gates in a scratch clone: 20 experiment plans, 21 measurement plans.
- 14 single-line mutations of `marks.mjs` (8) and `measure-plan.mjs` (6): all caught.
- Heats on seeds 21201-21214 only.
- GitHub [run, `gh api`]: runs 51356130541 (frames) and 51356130572 (CI) on this commit completed with success. I read no logs.

# 4. Findings

**T1, blocker. `marks.mjs` gives no verdict on any real result.**
- Where: `scripts/relate/marks.mjs:81`; `measure-plan.mjs:37` (`DEFAULTS`); `compare.mjs:89`.
- Wrong: `compare.mjs` always saves `candidate: "off"` in its settings. `DEFAULTS` has no `candidate`, and `marks.mjs` refuses any saved setting the plan or `DEFAULTS` does not name. The hard mark cannot be judged.
- Shown: `node scripts/relate/compare.mjs --courses rising-wolf --seed-start 21201 --seeds 2 --rules 2 --ablate placebo --workers 2 --json` prints settings with `"candidate":"off"`. In `tests/marks.test.js`, add `candidate: 'off'` to the `settings` object that `results()` builds. The tool then exits 2: `No verdict: demo-r2-unpaced-940001-off raced --candidate off, not left out as its plan says`.
- Why no test notices: `tests/measure-plan.test.js:253` checks that each of `DEFAULTS` is in `compare.mjs`, never the reverse.
- Settle: name `candidate` in `DEFAULTS`, and add a test that feeds `marks.mjs` a report `compare.mjs` really wrote.

T2 to T5 use made-up folders without the `candidate` setting. They show what happens once T1 is fixed.

**T2, blocker. PASS without two of the five judged courses.**
- Where: `measure-plan.mjs:33` and `:241`.
- Wrong: `COMPARISON_COURSES` holds only Logan Pass, Rising Wolf and Lake McDonald.
- Shown: the test file's own `full` plan (three courses) exits 0, `PASS: all 36 checks`, with no word about Garden Wall or Numa Woods.
- Settle: five courses in the list, and a test that dropping either gives exit 2.

**T3, blocker. A reported course changes the verdict.**
- Where: `marks.mjs:211` judges every course in the plan.
- Shown: with 14 courses, all level except one non-judged course at falls 40 against 20 under rules 2 unpaced: exit 1, `MISS: 1 of 168 checks`.
- Settle: judge the five, print the others apart.

**T4, blocker. The 60-frame rule is not there.**
- Where: `marks.mjs:194-196` compares only the control between pacings. `marksGaps` demands 60 frames on all 400 seeds.
- Wrong: the rule is 60 frames on the first 100 seeds, equal to unpaced heat for heat, else no verdict.
- Shown: setting the mind's falls to 3 in every 60-frame heat, against 20 unpaced, exits 0 with PASS. One seed changed in one cell does too. Leaving 60 out gives exit 2, `the marks also need 60 fps`.
- Settle: compare the mind's rows at 60 and unpaced, and refuse a verdict on any difference.

**T5, blocker. Decision 14 is not implemented, and a retry passes silently.**
- Where: `marks.mjs`; `measure-plan.mjs:238`.
- Wrong: no tool reads two blocks together. Two ranges in one plan give no verdict. 800 seeds at three pacings are refused (`48 cells, above the limit of 36`). A plan for just the missed cell can be raced but gets no verdict.
- Shown: a second plan `demo2` on 400 fresh seeds, with the first plan's block also in the ledger, exits 0 with PASS and never mentions the first block. Nothing limits how often that is done.
- So "used for a passed cell", "one of two", "after three", "twice" and "different code" have no check to test. Within one plan the only code check is that the `commit` strings in `measure.json` match. The code digest `key` in `baseline.json` is ignored: a different key in the 30-frame cells still passes.
- Settle: a mode that takes both folders and enforces decision 14, code identity included, with tests.

**T6, blocker. The registered learned-trees result cannot be produced.**
- Where: `comparison-plan.mjs:117`; `measure-plan.mjs:175`; `effects.mjs:21` and `:100`.
- Shown: `compare.mjs --courses rising-wolf --seed-start 21201 --seeds 1 --rules 2 --ablate trunks` exits 1: `--ablate trunks requires --candidate on`. `measure-plan.mjs` refuses the arm with the same message, and refuses `courses` or `fps` on one block (`a block has an unknown key`), so "14 courses and 60 frames on the first 100" cannot be written. A second plan cannot reuse those 100 seeds, because they are spent.
- `effects.mjs` groups by ruleset and divides falls by riders. It never pools rules 2 and 3 into the registered 200-heat interval. That must be worked out separately.
- Settle: an arm that sets `knows: 'none'` on the built mind, per-block courses and pacings, and a pooled falls-a-heat interval.

**T7, blocker. No test proves the graph equals the stand-in.**
- Wrong: criterion 5 requires it. The nearest are `tests/mind-trees.test.js:395` (three riders that do not move, compares when holds appear) and `tests/perceive.test.js:413` (what a rider is told, not a graph heat).
- My own pairs, script of `review-common.md`: Rising Wolf rules 2 unpaced and rules 3 at 30; Garden Wall rules 2 at 30 and rules 3 unpaced; seeds 21201-21204 each. Finish times and scores were equal in 16 of 16. Events were strictly equal in 6 of 16.
- In five of the differing pairs I listed the fields: only `d, x, ax, speed, closing`, largest gap 0.00065, same event count. The cause is rounding to a millimetre in `perceive.js` [inferred].
- So the claim is true in substance, and false as "event for event" to the last digit.
- Other tests do catch a broken graph path: shifting a tree by 1 m and ignoring others' strikes each failed `mind-trees`; returning only the nearest tree failed three tests in `holds`, `mind-holds` and `capture-holds`.
- Settle: a whole-heat test on both courses, both rules, unpaced and 30, with a stated tolerance or the stand-in rounded alike.

**T8, blocker. Four documented arms equal the mind, are not refused, and read as "no effect".**
- Where: `comparison-plan.mjs:73` and `:129`; `minds-runner.mjs:72-74`; `CONTRIBUTING.md:95`, `:99`, `:130`; `measure-plan.mjs:265`.
- Wrong: routes, payoffs and trials are now off by default, so `map`, `payoffs` and `what-if` switch off nothing, and `knowledge` changes prices nobody reads. The duplicate check runs only with `--candidate on`. `CONTRIBUTING.md` says each arm switches off one decision, and its registered-plan example and the manual start both race these four.
- Shown: `compare.mjs --courses rising-wolf --seed-start 21201 --seeds 2 --rules 2 --ablate map,payoffs,what-if,knowledge --workers 2 --save-baseline f.json --json`. In `f.json` all four arms are identical to `mind` in every field on both seeds.
- Settle: refuse them on the built mind, and correct the guide and `dispatchPlan`.

**T9, blocker. `--candidate on` is still mislabelled.**
- Where: `comparison-plan.mjs:31`, `:56`, `:135`.
- Wrong: the header prints `payoffs on`, but the arm sets no `payoffs`, so the runner's default `false` applies. `present` sets neither `payoffs` nor `trials`, so it is not the earlier mind (`tests/present-mind.js` has both on). The `payoffs` and `what-if` arms equal the candidate and are not refused.
- Shown without racing: `comparisonArms({candidate:'on',learning:'off',map:'on',ablate:'payoffs,what-if,present'})` returns a `mind` with no `payoffs` or `trials` key, and `present` = `{map, learning, routes:true, hazards:true, veto:true, entry:null, trunks:null}`.
- `tests/comparison-plan.test.js` asserts exactly that `present`, so it passes on the wrong arm.
- Settle: set every switch explicitly in each arm.

**T10, should fix. The report does not say which mind was raced.** Without `--candidate`, the header (`compare.mjs:400`) and settings say `map on, candidate off`, and nothing of `knows`, `teach`, routes, payoffs or trials. Settle: record the resolved switches.

**T11, note. A plan commit may change code too.** Both gates start a plan whose commit also edits `src/relate/think.js`. `CONTRIBUTING.md:150` asks for the plan on its own, but nothing checks. The recorded commit still names the code.

**T12, note. `flags: {"start":"pursuit"}` passes the experiment gate.** `compare.mjs` has no such option, so it would fail there [read]. A branch script passing it to `startFor` (`heat-runner.mjs`) would race seed + 100000.

**T13, note.** A plan with learning on can carry a verdict (exit 0). The placebo changed an outcome in 2 of 12 heats (Rising Wolf, rules 2, unpaced), so it is a weak picture of chance; the guide does call it a minimum.

## Attempts: `marks.mjs`

| Tried | Should | Did |
|---|---|---|
| Real settings | verdict | exit 2 (**T1**) |
| Three courses | no verdict | exit 0 PASS (**T2**) |
| Reported course misses | no change | exit 1 MISS (**T3**) |
| 60 differs, one seed or all | no verdict | exit 0 PASS (**T4**) |
| 60 left out | registered shape differs | exit 2, needs 60 fps (**T4**) |
| Retry on fresh block alone | judge with first | exit 0 PASS (**T5**) |
| Two ranges in one plan | judge 800 | exit 2 (**T5**) |
| 800 seeds, three pacings | judge 800 | plan refused, 48 cells (**T5**) |
| Other code `key` | refuse | exit 0 PASS (**T5**) |
| Report names control `baseline` | refuse | exit 0 PASS (field not read) |
| Judged cell at 1.5 | miss | exit 1 |
| Cell missing; seed missing; seed twice | refuse | exit 2 each |
| Two commits; two plans | refuse | exit 2 each |
| Exactly 1.05 and 0.95 | pass | exit 0 |
| A hair past either | miss | exit 1 each |

## Attempts: gates

| Tried | Did |
|---|---|
| Experiment: held-out seeds, plain or verify branch | exit 1 |
| Experiment: 20001 on a plain branch / on a verify branch | exit 1 / starts, as meant |
| Experiment: seeds 95-104; 101 seeds; 30 cells; overlapping blocks | exit 1 each |
| Experiment: `seed-list`; flag values 100001, 1e5, binary | exit 1 each |
| Experiment: script without `--seed-start`; script path; branch `main` | exit 1; exit 1; starts nothing |
| Experiment: `start: pursuit`; plan plus code | starts (**T12**, **T11**) |
| Measure: unregistered; another plan's; spent; one seed spent; spent with its old entry removed | exit 1 each |
| Measure: range partly covered; held-out labelled tuning; seeds 20001; 101 seeds | exit 1 each |
| Measure: block already raced by an earlier plan | exit 1 |
| Measure: plan first, code last | starts nothing |
| Measure: plan plus code | starts (**T11**) |
| Measure: 5 courses, unpaced and 30, 4 blocks | 16 cells, but "no verdict, lacks 60 fps" |
| Measure: `trunks`; courses or fps on one block | exit 1 (**T6**) |

## Checks that held

- Without `--candidate`, the `mind` column is `openMinds` with its defaults (`saw`, `strikes`, the rest off) [read].
- Falls, tree falls, overtakes per km, shortcuts, mean finish and finish times, recounted from events for control and mind on seeds 21201 and 21202 (four heats), match exactly.
- By hand on made-up numbers: the 400-seed ratio 0.99144 with interval 0.98214 to 1.00074, and the paired t interval, match the tools.
- At 60 frames the mind equals unpaced event for event in 6 of 6 heats (Rising Wolf, rules 2 and 3, seeds 21201-21203). At 30 it differs in all 6.
- Workflows: values pass through `env`, quoted; permissions are read-only; actions are pinned to commits [read].
- A saved baseline is keyed by code, settings and seed order [read, tests pass].
- No tool I read presents intents, holds or rows learned as an effect.

# 5. Not verified

- No 800-seed ratio worked out: no tool pools 800.
- `effects.mjs` and `split-field.mjs` not run on real folders. I checked their shared interval function only.
- The three graph mutation runs hit my time limit after the failures named, so their failure lists are incomplete.
- For 5 of the 10 differing graph pairs I did not list which fields differ.
- No `--candidate on` heat raced, as `common.md` asks. T9 rests on the switches.
- The gate's check against earlier GitHub runs: read and unit-tested only. `fetch-measure.mjs`: read only.

# 6. For the orchestrator

- Register no held-out block until T1 to T6 are fixed.
- The verification pool here is still 20001-20999. My block 21201-21300 lies outside it; I raced it locally only.
- For the guides reviewer: `CONTRIBUTING.md:95-99` and `:130` describe arms that no longer do anything (T8).
