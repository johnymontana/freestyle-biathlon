# p1-docs report: the guides and records of #432 now describe the mind the game races

## 1. Outcome
- Every finding is settled: D1 to D10 fixed or already right, D11 already right, D12 is a sentence proposed below. None shown wrong, none open.
- No measured result changed: only Markdown changed, no code.
- On the final head `c6a4a2764e0def1ee23874fbdd1b70a5fbf0dfa2`, `pnpm test` gives 2049 pass, 0 fail, 1 skipped, 1 todo of 2051. `pnpm format:check` passes. [run]
- Every comparison command in the changed paragraphs ran to the end. The only equal columns on Rising Wolf are ones the guide names. [run]

Marks: [run] by me, [read] in code, a log or the briefs, [inferred].

## 2. What changed
Branch `claude/relate-p1-docs`, START `97371ae261d0213a1bafa83f60b03c7ab15a5858`. `git diff --stat START..HEAD`: `CONTRIBUTING.md` 47 lines, ADR 0051 7, 0053 7, 0054 7, 0055 5, 0057 4, 0060 12; 7 files, +67 -22. `docs/gameplay.md`, `docs/adr/README.md`, `AGENTS.md` and the tests are untouched.

| Commit | Finding |
| --- | --- |
| 925a5dc7db79cc88e8fd6574823f209aec0be8d4 | D3, and the record half of D8, D9 |
| 890357fc11b130b3520d82f04cd4b00e1375ff95 | D4, D8: 0051 |
| d073d31ed9c3299fd30607e480f8303680810a5d | D4, D8: 0053 |
| 98a72393fdb1c7c6e004f76a3ac599724cc147f6 | D4, D8: 0054 |
| b285b130ad8904df82da22ab4acfd3fdf879f8ef | D4, D8: 0055 |
| cdd85c461cf02a87c299a6cded175d1d506987ad | D4: 0057 |
| 9bdff74b9f9409fc55fe033f24cb06e46f4064b6 | D1 |
| 325038b44cc6bb9aa8deb646cece21f459a21e12 | D7 |
| 19501e6a9b3abb7bbba4a84dbb14a2adf1b7ecf8 | D2, D8 |
| fbb86e251247b17ee3552f9720edf74f3bacdc1a | D5, D10 |
| 5e5f6d6d4a9fbf1adc0efa450b232d46673c92e1 | D6 |
| c6a4a2764e0def1ee23874fbdd1b70a5fbf0dfa2 | D9, guide |

## 3. Findings

| Id | Grade | Still there at START? | What I did, and the proof |
| --- | --- | --- | --- |
| B1, T8, M2 (D1) | blocker | yes | 9bdff74. All four old arms exit 1 with "would race the same heats twice" [run]. The marked place now holds a paragraph and a table of arms; built-mind commands lead. |
| B2, M3 (D2) | blocker | mostly gone (piece H) | 19501e6: `payoffs` row, sample plan arm `trunks`, links to 0060 and 0055. The three things a mind does, the options table and the `routes`/`map: 'blind'` paragraph agree with `openMinds`, `intentFrom` and `feel` [read]. |
| B3, M3 (D3) | blocker | mostly gone (ADR 0060) | 925a5dc. `REFINES` links and index row were right [read]. `mind-trees` and `minds-equal` are linked and in `governs`. |
| B2, B3, M3 (D4) | blocker | yes | One dated Notes section each in 0051, 0053, 0054, 0055, 0057. No decision text or front matter changed. |
| B4, H4 (D5) | should fix | yes | fbb86e2. Battery saver, race clock behind real time, can understate late turns, counts with the commit named. Checked in the log of job 158664045702 [read]. |
| B8, H6 (D6) | note | yes | 5e5f6d6. Checked in the log of job 158664046887 and in `frame-budget.spec.js` [read]. |
| D7 | - | yes | 325038b |
| D8 (G1) | blocker | the "next 200 m" sentence was already gone from the guide; the records still had it | Guide: 19501e6. Records: the D4 commits and 0060. |
| D9 (G2, guide) | should fix | yes | c6a4a27, 925a5dc. Sixteen = own turn, three waiting, twelve hand-ons; `LET_GO` in `tests/mind-trees.test.js` asserts it with and without a worker, and passed [run]. |
| D10 | note | yes | fbb86e2. `save()` in `minds.js` counts a turn by its whole batch, older waiting records included [read]. |
| D11 | note | no: "saving boost" is gone | Nothing changed. "Draft a rider it respects or block one it holds a grudge against" and the tree sentence match the code [read]. In 10 heats the built mind's reasons were only rule, recover, grudge, respect and held [run]. The sentence is not a full list: it leaves out shoving, standing down and recovering. |
| D12 | should fix | yes, `AGENTS.md` line 34 | Not changed, as told. Sentence in section 6. |

**Different from the brief**
- `HAND_ONS` **is** in this checkout (piece F), so 0060's two sentences about it are true now.
- The first 4x sample took 965 s from "Sample 1" to its result line, not 963; the guide says 965.
- `placebo` changed 0 of 10 heats, so I left it out of the built-mind `--split` example and the guide says why.
- 0051's note also says hazard lanes are off, which the brief's table did not list.

## 4. Commands I ran
All on tuning seeds, Rising Wolf, rules 2, unpaced, 8 riders, unless stated. The heat results come from runs made while the text was being edited; the code was START's throughout.

| Command | Exit | Result |
| --- | --- | --- |
| `compare.mjs --seeds 10 --ablate trunks,knows-own,knows-down,knows-marks,teach-falls,present,placebo,repeat` | 0 | Against `mind`, differ on: trunks 10, knows-own 10, knows-down 6, knows-marks 10, teach-falls 2, present 10, placebo 0, repeat 0. `trunks` = `knows-own` on all 10. All other pairs differ on at least 2. |
| `--seeds 2 --split trunks,knows-marks,teach-falls,placebo` | 0 | differs on 2, 2, 1, 0 of 2 |
| `--seeds 2 --mind present`, `--ablate` and `--split map,knowledge,payoffs,what-if` | 0 | every pair and every split differs on 2 of 2 |
| `--seeds 4 --save-baseline`, then `--baseline ... --ablate trunks` | 0, 0 | arm raced on saved heats |
| `--seeds 4 --fps 60`, then `--fps 30` | 0, 0 | Against unpaced: 60 differs on 0 of 4, 30 on 4 of 4; the control on 0 in both |
| `--courses logan-pass,lake-mcdonald --seeds 1 --ablate trunks,knows-marks,teach-falls` | 0 | all columns equal, as the guide says |
| `--seeds 1 --rules 3 --senses off` | 0 | |
| `--seed-list 5,2 --workers 1` | 0 | |
| `--ablate` map, knowledge, payoffs, what-if, knows-saw; `--knows none --ablate trunks`; `--split present`; `--learning on` | 1 each | refused, as the guide says |
| `effects.mjs` on three of these folders | 0 | |
| `pnpm relate:quality -- --policy mind --pursuit par --seeds 2 --courses rising-wolf --rules 2 --riders 8` | 0 | report only; mass start |
| `node --test tests/circuit/memory.test.js` | 0 | 1 pass. Repeats left at most 2,048 bytes; 54,160 and 46,000 with the course closed |
| the sample plan through `checkPlan`, starting at 990001, nothing raced or written | 0 | 24 cells |
| `pnpm test` | 0 | above; about 30 minutes; includes the guide's two lists of mind tests |

The todo is the known relatedb/relate#2165 case; the skip is the read-only Relate query test. Before each push `adr`, `experiment-plan` and `guide-controls` passed, 22 of 22.

**Not run:** `pnpm test:browser`, `test:career`, `test:frames` (with `THROTTLE`, `SLOW_RACE_WORKER`), `measure-plan.mjs`, `fetch-measure.mjs`, `marks.mjs`, the experiment-branch commands, `mind-sample.mjs`, `pnpm test:timing` alone. `build`, `offline` and `size` were skipped: text only. The ADR queries were not run: no `relate` CLI here.

## 5. Not verified, and sentences left standing
- Experiment figures copied from your brief, not checked at their runs: `exp-arms-1`, `exp-attrib-1`, `exp-holds-1`, `exp-built-0`, the 400 payoff heats, the 2.27 s on Garden Wall, tree falls per course.
- "A deliberate leak of ten small rows per heat left 63 KB": left, unchecked.
- "On Garden Wall ... a handful of seeds can show no difference": from your brief, not raced.
- "Someone who can dispatch workflows can instead give the first of 100 fresh seeds": left. By your brief it starts a plan that still names refused arms.
- The CI shard sentence: left as it reads.
- `minds-equal` "takes a minute or two on four cores" rests on piece G's 96 s [read]; I did not time it alone.
- My memory run left up to 1,344 bytes on a later repeat. The guide's "no other repeat left more than 800" is tied to GitHub's run of `53fa118` and stays true of that run.

## 6. Sentences other branches will make untrue
- **claude/relate-p1-mind:** guide, "A dropped record's intent passes on too, if the next record has none of its own" needs its bound. The options table and 0060's say the defaults are `openMinds`'; name the shared definition once exported. If a hold's steering moves, check 0051's note and 0060's "A choice made for a place is a hold". "Up to 80 m ahead or 20 m behind" stays true.
- **claude/relate-p1-limits:** none found. Its new refusals fit "commits it whole or not at all".
- **claude/relate-p1-b6:** none. I wrote nothing about what loads without the flag.
- **claude/relate-p1-marks2:** two edits of mine are in its part: `"ablate": ["trunks"]` in block `held-out-1` and "The first block also races the mind with tree learning off:". Keep both when merging; its branch still has `["map"]` by your brief.
- **claude/relate-p1-join, later stages:** if the default courses change, "two of the tool's three default courses" goes. If arms or refusals change, so does the arms table. A fix of `dispatchPlan` makes the dispatch sentence true.

**Proposed for `AGENTS.md` line 34** (needs the maintainer)
- Replace: "`src/relate/minds.js`, `think.js` and `scheduler.js` let one rider think per frame, pace engine calls across frames and skip a turn when Relate has spent 2 ms."
- With: "`src/relate/minds.js`, `think.js` and `scheduler.js` let one rider think at a time and skip a turn when Relate has spent 2 ms of the page's time. With the race worker that counts only messages, a turn's calls follow one another and its writes are one record. Without it they are paced across frames."

**A second verifier should look first at** the arms table and the `--split` paragraph (the most new wording), then 0054's third note, on which write rules hold only without a worker: I checked that one by reading only.
