# Package 1, the comparison tools: third fix round (the second review's findings)

For the fixer on `claude/relate-p1-compare2`. The second review of pull request #432, area `compare`, read
the tools at the joined head `bfa54d4c775ef652be691af61d05288b2ba7616c` and reported "blockers found". Its
report is `review2-compare-report.md` on this branch. Read it whole. This round settles its findings
**compare-1 to compare-6**. The heats themselves held in every check the reviewer ran; the blockers are a
missing test and three false sentences.

What the report says is a claim until you have reproduced it: **reproduce each finding at your base first**,
and if one does not reproduce, say so with the run and do not fix it.

## Base

Your head `761407e0` is an ancestor of the joined head. First fetch `claude/relate-p1-join` by name and
merge it (a fast-forward to `bfa54d4c775ef652be691af61d05288b2ba7616c`); commit on top; push to
`claude/relate-p1-compare2`. No force, no pull request, nothing posted on GitHub.

## Files

- You may change: `scripts/relate/compare.mjs`, `scripts/relate/comparison-plan.mjs`,
  `scripts/relate/experiment-plan.mjs`, `scripts/relate/effects.mjs`, their tests under `tests/`, and in
  `CONTRIBUTING.md` only the sentences named below.
- You may not change: anything under `src/`, `.github/`, `docs/`, `AGENTS.md`, `scripts/test-shards.mjs`,
  or the judging tools (`marks.mjs`, `learning-mark.mjs`, `paired-check.mjs`, `measure-plan.mjs`,
  `fill-plan.mjs`, `code-key.mjs`, `held-out.mjs`, `fetch-measure.mjs`). Another fixer owns those, and its
  branch (`claude/relate-p1-marks3`, head `12af537634338b1943284f7b53432ebad9ac2a12`) changes
  `CONTRIBUTING.md` in other places: touch no line of the guide beyond the two sentences.
- **No heat may change.** `baselineKey` and every figure `compare.mjs` saves or prints for a heat stay as
  they are. Show it: one small comparison (Rising Wolf, rules 2, tuning seeds 1 to 3, `--ablate trunks`)
  raced before and after your round gives the same `baseline` rows and the same `key`.

## The findings

1. **compare-1 (blocker).** No test checks the overtakes per kilometre that `compare.mjs` saves, and a hard
   mark is judged on that figure. In `tests/compare-heats.test.js`, recount the overtakes from the heat's
   own events and divide by the course's length, for the control, the mind and one arm, and hold the saved
   figure against the recount. Then plant the reviewer's two faults (`'overtake'` read as `'shove'`; the
   figure halved) and show the test failing on each. While you are there, do the same for every other
   figure that `marks.mjs` or `learning-mark.mjs` reads from a saved row (falls, tree falls, the finish
   time, `turns`, `trunksKnown`: read those two tools on the judging branch to get the list exact): for
   each, name the test that would notice a wrong figure, or add one, and give the table of planted faults.
2. **compare-2 (blocker).** `experiment-plan.mjs` lets `1.e6`, `6.e5` and `1.E6` through as a flag's
   value, although its header says a plan cannot hand over a held-out seed "in any form that Number()
   reads". Refuse a flag or arm value whenever `Number(value)` is a number above the limit, in addition to
   the pattern, and keep refusing every exponent and hexadecimal form as now. Tests for the three
   spellings, and for at least ten more of your own finding (a sign, spaces, `Infinity`, a leading `+`, a
   number inside a list). Say which pass and which are refused, and why each that passes is harmless.
3. **compare-3 (blocker).** Two sentences of `CONTRIBUTING.md` are untrue.
   (a) "A squash merge has one parent, so one that brings a new plan starts it." Only a squash of the plan
   alone starts; one that brings code beside the plan is refused. Say that.
   (b) "On the built mind it often changes no heat, and none of ten on Rising Wolf (rules 2, unpaced, seeds
   1–10)". On seed 8 the heats part (the reviewer names the event); the finish times are equal on all ten.
   Say what is true, with the figures you have run yourself, and keep the sentence that follows it
   ("There it says little about chance.") true as well.
4. **compare-4 (should fix).** Two guards of `compare.mjs` have no test. (a) A saved baseline of other
   code, settings or seeds is refused: one test that races a tiny comparison, saves it, and is refused for
   each of rules, riders, difficulty, courses, senses, pacing and the mind, and a planted fault
   (`if (false)` at the check; one setting taken out of `baselineKey`) that fails it. (b) The switches a
   report prints for each arm: one test that reads `switches.arms` from a real report raced with
   `--ablate`, and fails when every arm is given the mind's switches.
5. **compare-5 (should fix).** A reader of a saved baseline cannot tell what it holds, and `effects.mjs`
   takes settings from `report.json` and heats from `baseline.json` without checking that they belong
   together; two folders with different keys and seeds are pooled. Make `effects.mjs` refuse a report and a
   baseline that do not belong together, and refuse to pool folders that differ in control, settings,
   switches or code, with a message that names the folder and what differs. How the two files come to say
   enough is yours to design, inside these limits:
   - `baselineKey`, and the fields `key` and `baseline` of the saved file, stay exactly as they are. You
     may add fields; you may not rename or remove one. The same holds for `report.json`.
   - The judging tools must read the result exactly as before. Show it in a scratch checkout that merges
     your head with `claude/relate-p1-marks3` at `12af5376` (do not push that merge): run
     `tests/marks.test.js`, `tests/marks-real.test.js`, `tests/paired-check.test.js`,
     `tests/learning-mark.test.js`, `tests/first-block.test.js`, `tests/measure-plan.test.js` and
     `tests/fill-plan.test.js`, and give tests, passes and failures for each.
   - If a judging tool refuses a file with an added field, do not work round it and do not touch that tool.
     Stop this item, leave the files as they were, and report what refused. It is then recorded in the pull
     request as a known gap.
6. **compare-6 (note).** For the built mind's placebo `effects.mjs` prints "every difference is chance".
   Add the sentence that this arm is no measure of noise on the built mind (the header of `compare.mjs`
   and the guide already say so), with a test.

Not in this round: compare-7 (the candidate's `entry-chase` equals `entry` on Rising Wolf: it belongs to
the shortcut trial's own pull request) and compare-8 (a seed list is refused at its first held-out seed,
after the earlier seeds were raced and before anything is saved: no held-out heat starts).

## Seeds

Tests and tuning: seeds 1 to 100. For a fresh check: verification seeds 24511 to 24540, yours alone. Never
a seed from 500001 up, and no block is registered by you.

## Rules

- Never skip, delete or loosen a test to get green. If an existing assertion must change, quote the old
  and the new line and say why the new one is at least as strict.
- A count of labelled intents is never evidence of an effect.
- Cypher lives only as named constants in `src/relate/statements/`; you add none.
- The machine may be shared: time nothing while another job of yours runs, and say so if you did.

## Checks before you report

`pnpm format:check`; each changed or new test file alone, with its wall time (a file of 5 s or more is
entered in the shard table by the join fixer, not by you); `pnpm test` once as one command, with its
totals; `git status --short` empty; `git diff --stat bfa54d4c HEAD -- src .github docs AGENTS.md` empty.

## Report

At most 5,000 characters, sent to the orchestrator: the new head (full id); for each of the six findings
"reproduced: yes or no", what you changed and the test that now holds it, with the planted faults and what
caught each; the before-and-after comparison that shows no heat changed; the judging tools' test results
from the scratch merge; the test files' wall times; every assertion you changed; and "Not verified".
Mark each statement [run], [read] or [inferred].
