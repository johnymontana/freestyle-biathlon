# Piece T, second round of fixes

**All six items are done. Head: f42f4167358990bf52c5e72428805b16c1ea652a on `claude/relate-pace-t2`.** No race result moved: 911 frozen heats against 42adbcc, 0 differ. I did not rerun the full `pnpm test`.

**Piece A must change one line when it merges**, or its check throws: see "For A and B", point 1.

Your message arrived before the verifier's report was on the briefs branch. I worked from your text, then read the report and checked my work against it.

## Commits, on top of b9e3bfb
| Commit | What it does |
| --- | --- |
| f30df20b7f2019091e13e400ceb223f936662909 | F1: `checkTrace` refuses damaged traces and names the place |
| 3bb2587708626868263eb082e01fc0773664d81e | F1: repairs one of my own new test cases. **f30df20b was pushed with that test failing**; my script did not stop on it. The check itself was right |
| 3fa4eadf69d547240f3ae5dde84d49896a278117 | N1: names the earliest finish that differs and says how many riders differ (also as `riders`) |
| c7abc822fede54d4600e4b023416bd47a6ba7f7c | N2: test that no story is told while the player does not ski, held to the game's own `tellStory` |
| 327724e10baf917389b4ba216bebcbfaf80f16ee | N3: test that -0 is written as 0 |
| c7e8945f038f955fa1a5af6571539675576a9790 | F4: `turn-trace.test.js` in the shard list, [13, 29] s |
| 2b4d4f9b27b63ddf3b6f747bfaab3ab7e93984e0 | N4: the header tells callers to print `compareTraces(...).text`; `firstDifference` still returns null |
| f42f4167358990bf52c5e72428805b16c1ea652a | F2: the header defines where a trace begins, and the compare text names the rule |

**F1.** At b9e3bfb I reproduced 18 of my 20 damages as accepted; all 20 are now refused [run].
- Each draw now holds its `index`. Nothing else shows a draw lost from the countdown. It is named as itself: "draw 10 is missing: draw 11 stands in its place".
- `lengths` now counts messages too, and every list must match its last count.
- For finishes the count is of riders home. A rider still out who is cut from the list is noticed by its events or splits; one that has neither is not.
- Format 1 gets the number checks only. It has nothing that would show a cut.

**F2.** I found the rule right and clear; A's page already follows it. Wording: the writer is made once the graphs are open and every answer to a loading message is handled, before the first draw, which is the first of the countdown. A trace with messages in draw -1 is still read, so B is not broken before it changes. Its compare text counts those messages on each side and gives the rule.

**F4.** The seconds are estimates for a GitHub runner, scaled from times here (14.5 s plain, 36.4 s under coverage) by files already in the list.

## Existing tests I edited
- `turn-trace.test.js`: the cases that pop a message, pop a split and set a finish time now put the counts right. Their assertions are unchanged.
- `turn-trace-compare.test.js` (mine from round one): the hand-made traces got `index` and message counts. Four changes use other fields or values, because the old ones are now refused. Two expected refusal messages follow the new wording.

## For A and B
1. **A:** `nodeDifference` in `pace.spec.js` passes `{ ...trace, messages: [], counts: {} }`. That is now refused, because the draws count messages. Pass the whole trace with the new option instead: `compareTraces(trace, again, { minds: false })`. It leaves out messages and counts and says so. I found this by reading and did not run A's spec.
2. **B:** merged with my head in a scratch copy, no conflict, and `slow-worker.test.js` passes, 12 of 12 [run]. B still has to move its start point.
3. The format number stays 2. A format 2 trace saved from b9e3bfb is refused and must be written again.

## What I ran, on f42f4167
- `turn-trace.test.js`: `# pass 20`, `# fail 0`
- `turn-trace-compare.test.js`: `# pass 19`, `# fail 0`
- `heat-field.test.js`: `# pass 4`, `# fail 0`
- `test-shards.test.js`: `# pass 6`, `# fail 0`
- `pnpm format:check`: `All matched files use Prettier code style!`
- `frozen-policies.mjs --compare <42adbcc> --jobs 2`: `911 heats compared on 14 courses, 0 differ`
- 43 planted faults, one at a time: all caught, including the verifier's two survivors (N2, N3).
- A real eight-mind heat, seed 22904, rules 3, raced twice: no difference; 0 of 917 events named in a wrong draw.
- `git diff --stat 42adbcc HEAD -- src tests/fixtures`: prints nothing.

I chose no held-out seed this round. The frozen run may include the repository's own pursuit seed 102026, which the verifier lists.

## Not run
- Full `pnpm test`, `pnpm build`, `pnpm offline`, `pnpm size`: last passed at b9e3bfb (size run by the verifier). Only two tooling scripts and tests changed since.
- Browser tests, A's spec against this head, the unpaced mind heats again, Node 24.
- The verifier's F3 is untouched, and `tests/held-out.js` is as it was.
