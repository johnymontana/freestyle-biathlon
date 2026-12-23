# Piece T of work 2: third round of fixes

Your second round (`f42f4167358990bf52c5e72428805b16c1ea652a` on `claude/relate-pace-t2`) passed its verifier with findings: no blocker, four should-fix, seven notes. Its report is `pace-t-fix-verify-report-2.md` on this branch. Read it completely before you start.

The report was made by running things, but it is still a report. For each finding, look for yourself first. Then fix it, or show evidence that it is wrong. Do not argue a finding away.

Continue on `claude/relate-pace-t2`, from `f42f416`.

## What to do

1. **S2, a message moved to another draw.** `checkTrace` must refuse a trace in which a message's `draw` disagrees with the draws' own counts: for each draw `i`, the number of messages with `draw <= i` equals `draws[i].lengths.messages`. Name the place in the refusal. Show that the rule holds on at least 30 real traces of your own (rules 2 and 3, unpaced and at 30 drawn frames a second), and that the damage the verifier names is now refused.
2. **S3, the format number.** The number goes to 3. A format 2 trace, written by the writer at `b9e3bfb` (no `index` in a draw), is refused by name: the message says that an older writer wrote it and that it must be written again. Format 1 keeps the treatment it has. The header says all of this.
3. **S4, the helper in `tests/held-out.js`.** Read the verifier's item 9. The helper's real job is to stop a test from racing any heat but its own: a pursuit start derives seed + 100000. Rename it to what it does. Make it refuse every seed but the ones the test names. Take "held-out" out of its text and out of the pattern in `tests/heat-field.test.js`. This makes the check stricter, not looser: show that each test that uses it still fails when a second heat is raced. Do not merge the guard branch here. For reference, the lane's rule is that seeds from 500001 up are held out and seeds below never are; the guard in the runners (`scripts/relate/held-out.mjs`) is on another branch and meets this one when pull request #432 is on `main`.
4. **N1 and N2, the six faults that survive the tests.** Write tests that catch each: the four on a finish that only one trace holds, a cut rider who has splits and no events, and, with `minds: false`, all of `lengths` dropped. Plant each fault and see its test fail.
5. **N3.** The count of riders that differ in the finish compares rider with rider, not position with position. One rider cut from the front of eight must not read "8 riders differ".
6. **N4, a dropped answer (gap and place null).** Find out from the writer whether it can ever write one. If it cannot, `checkTrace` refuses it. If it can, the default comparison's text says that answers were not compared and how to compare them. Say which, with the lines of the writer that show it.
7. **N5.** With `minds: false`, the text must not list `draws.lengths` as compared while its message count is left out. Say exactly which part was compared.
8. **N6.** A null entry in `events` is refused with its place named, not with a bare TypeError.
9. **N7, where a trace ends.** The header defines the start. Define the end as well. The verifier read that the test page waits for late answers after the last draw: say whether those are in the trace, and make `checkTrace` hold a trace to it.
10. **The header's sentence on when the writer is made.** The builder of the test page reports that it says "once the graphs are open", but the paddock graph opens inside the countdown, and its `paddock.riderId` is the first message of every trace. They suggest: "once the world, the minds and the heat graph are open; the paddock opens in the countdown and is in the trace". Check that against the code and word it truly.

## Rules

- Nothing under `src/` or `tests/fixtures` changes: `git diff --stat 42adbcc7ce7ad3dcd204ba8afaa5229d144c6309 HEAD -- src tests/fixtures` prints nothing.
- Never skip, delete or loosen a test. For every test you change, say what it guarded before and what guards that now.
- Two builders merge your head again after this round. List in your report everything in it that changes what a caller sees: the format number, each new refusal, the renamed helper, each changed text.
- Seeds: verification seeds 24011 to 24040, and tuning seeds 1 to 100. Never a seed of 100001 or above; a pursuit start derives seed + 100000, so race mass starts, or a pursuit only with `pursuit: 'par'`.

## Before you report

Run, alone on the machine, and give the results:

- `node --test tests/turn-trace.test.js tests/turn-trace-compare.test.js tests/heat-field.test.js tests/test-shards.test.js`
- `pnpm format:check`
- `pnpm test` as one command (`# tests`, `# pass`, `# fail`, the time; never `--test-force-exit`)
- `node scripts/relate/frozen-policies.mjs --compare 42adbcc7ce7ad3dcd204ba8afaa5229d144c6309` (0 heats may differ)
- a table of every fault you planted, with the test that caught it

A millisecond limit in a `src/relate` test can fail when test files run side by side and pass alone. Run such a file alone before you call it a failure, and report both.

## Report

At most 9,000 characters: the outcome first; the commit you pushed; each finding with what you changed and the run that shows it fixed, or the evidence that it is wrong; the list of what changes for a caller; what you ran; what is not verified. Mark every figure as run by you, read, or inferred.
