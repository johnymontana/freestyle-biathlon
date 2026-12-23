# Report: fixes to work 2, piece T

## 1. Outcome
- No measured result changed: 911 frozen-policy heats, 0 differ; 12 unpaced heats byte-equal at 42adbcc and at my head [run].
- 10 findings given. 7 fixed (S1, S2, N1, N2, N5, N6, N7). 3 need no code (S3, N3, N4). None shown wrong, none left unreproduced.
- `pnpm test` on the final head, alone on the machine: `# pass 2037`, `# fail 0`, 1 skipped, 1 expected TODO [run].
- **One rule broken: held-out seed 100003 was raced once.** I put a fault into a scratch copy (`pursuit: 'par'` ignored), and my new loop test then raced one control heat (v3, rules 3, Rising Wolf) as the pursuit's previous heat. The test failed as intended; I read no result of that heat. A guard (`tests/held-out.js`) now stops such a heat before its first tick, and the same fault rerun with it raced nothing.

## 2. What changed
Branch `claude/relate-pace-t2`. BASE 53fa118c, START 42adbcc7, head **b9e3bfbc994a9b7f84cf90624d1dccefef673a0d**.

| Commit | Finding |
| --- | --- |
| c6524d3c | S1 |
| bc21ae38 | N2 |
| d822c595 | N1 |
| 7cf0b395 | S2 (tests only) |
| 96fac093 | N5 |
| 076cd945 | N6 (tests only) |
| b9e3bfbc | N7 (tests only) |

Files: `turn-trace.mjs` (+/- 176 lines), `field-loop.mjs` (4), `tests/turn-trace.test.js`; new `tests/turn-trace-compare.test.js`, `tests/heat-field.test.js`, `tests/held-out.js`. `heat-field.mjs` and `heat-runner.mjs` are unchanged. `git diff --stat 42adbcc HEAD -- src tests/fixtures` prints nothing [run].

## 3. For pieces A and B
No export was removed or renamed, and no argument changed its meaning.

1. **The trace format is now 2.** `traceWriter` writes it by itself, so a caller that uses it changes nothing. Code that builds `draws` by hand must add `lengths: { events, intents, splits, finishes }` to each draw: how long each list is after the draw, and for finishes how many riders are home. Otherwise `checkTrace` refuses a trace marked `TRACE_FORMAT`.
2. Format 1 is still read. Any difference then ends with "(draws of events inferred from the clock: format 1)".
3. A message in a transaction now has `tx`, and a `begin` on two graphs has `pair`. Other messages have neither field. A test that expects `format: 1`, or an exact entry for such a message, must be updated.
4. **For the proofs, use the new `compareTraces(expected, actual, { answers: true })`** -> `{ first, compared, notCompared, inferred, text }`. Print `text`: it names what was compared and what was not.
5. `firstDifference` keeps its default and still returns `null` for no difference, because callers test for that. So its `null` still does not say what was compared; its comment now says so. A difference it finds carries the same lists.
6. Create `storyTurn` when the loop starts, not before loading.
7. A test that sets up a pursuit should call `forbidHeldOut(t)` from `tests/held-out.js`.
8. Lengths took 201 kB of a 1.55 MB trace of a 3,766-draw heat [run].

## 4. Findings

| Id | Grade | Reproduced at 42adbcc? | What I did |
| --- | --- | --- | --- |
| S1 | should fix | yes: message 20 and a Go changed, the Go was named | fixed, c6524d3c |
| S2 | should fix | yes: every listed fault passed the old tests | fixed, 7cf0b395 |
| S3 | should fix | not rerun | no code: it corrects the builder's report. The extra balance falls at finer steps come mainly from rider contact, not from thinking rate [read, verifier's figures] |
| N1 | note | yes: a changed `error` gave `null` | fixed, d822c595 |
| N2 | note | yes: `null` in both cases | fixed, bc21ae38 |
| N3 | note | not rerun | no code: a draw of zero length is for piece A |
| N4 | note | not rerun | no code: a player who is home is for piece A |
| N5 | note | yes: the first flush was told 5001 after 1 ms of work | fixed, 96fac093 |
| N6 | note | yes: all six faults passed `turn-trace.test.js` | fixed, 076cd945 |
| N7 | note | read | fixed, b9e3bfbc |

**S1.** The writer records the list lengths at each draw, and the comparison takes an entry's draw from them. I left message counts out, because each message already records its own draw.
- The new tests check every event at mass, interval and pursuit-from-par starts, at all four frame lengths, against a count kept beside the trace. One heat to the last finish covers splits, intents and finishes.
- Old code fails with `event 0 (go): x is -0.25, not -1.25` and `0 !== 90`. The verifier's case now names message 20.
- In a real eight-mind heat (Rising Wolf, rules 3, seed 22904, 30 draws, heat graph and stories, page clock fixed), 0 of 917 events were named in a wrong draw. The heat raced twice had no difference, answers compared. 277 messages had `tx` and 48 had `pair` [run].

**N1.** One test changes every field of a small trace. Each field must either be found as a difference or be listed as not compared.

**N2.** A pair shares the graphs' numbering, so the same graph has one number in both roles. Old code fails the new test at `tx`.

**N5.** The mark now starts at the engine's time when the story is made. Can a heat's result depend on it? [read]
- With a race worker, no: the flush uses its own page time.
- Unpaced, no: there is no budget, and no rider reads the heat graph.
- With an engine inside the page and a frame budget, possibly: the first flush was skipped and came later, and its cost could then change which rider's turn is skipped. I did not run that case.

The game's own mark starts at 0, so its first flush after loading is still told the loading time.

**N6 and N7.** The pursuit test covers all 14 courses under rules 1, 1b, 2 and 3. It asserts that no other heat is made and that the delays come from the par of those rules. The loop test now has four starts: mass, interval with the player first, interval with the player second, and pursuit from par. The old assertions are kept, and events are compared too.

### Faults, one at a time in scratch copies [run]
The unbroken copy passes. Every fault below fails a test. Tests:
- **A** "a change of any field is a difference, or the field is named as not compared"
- **B** "within one draw the cause is named first, in either format"
- **C** "every count of the minds is kept and compared"
- **D** "a digest covers whatever a message carries"
- **E** "a draw takes the ticks it is given, each its share of the draw"
- **F** "an event format sets the start, the win rule, the misses and a solo field"
- **G** "a pursuit from par makes no other heat, and starts each rider by its par"
- **H** "a pursuit's previous heat holds misses as the pursuit does"

| Fault | Test | Message |
| --- | --- | --- |
| message `draw` not compared | A | messages.draw was not compared |
| message `graph` not compared | A, and the N2 tests | graph |
| answer `place` not compared | A, "two answers handled in the other order…" | sets differ; Cannot read properties of null |
| answer `error` not compared | A, "no difference says…" | messages.error was not compared |
| draw `ticks` not compared | A | draws.ticks was not compared |
| `rules` not compared | A | heat.rules was not compared |
| digest without `steps` | D | the two `writeSteps` messages share a digest |
| digest without `records` | D | the two `record` messages share a digest |
| `missed` dropped | C | - missed: 4 |
| `queueSkips` dropped | C | counts not deep-equal |
| `>=` made `>`, format 1 | B, "a trace of format 1 is still read…" | 90 !== 0 |
| `>=` made `>`, format 2 | A, B, both S1 draw tests | event 7 (go) in draw 198 |
| message before intent in one draw | B | 'message', not 'intent' |
| `ticksIn(dt)` for the `ticks` argument | E | 2 !== 5 |
| format start dropped | F, G | 'mass', not 'pursuit' |
| solo dropped | F | 8 !== 1 |
| misses dropped | F | penalties: true, not false |
| player's brain kept | "a scripted player takes the first rider's place…" | + 'rider-12' |
| `pursuit` dropped | F, G, S1 draw test | made a heat of held-out seed 100007 |
| `penalties` dropped | H | false, not true |

Also caught: heat `tick`, `tx` or `pair` not compared; the clock used for format 2; answers left out without being listed; `ticksIn(dt)` used for a tick's share; a pair numbered apart from graphs; `tx` not numbered; win rule dropped; par of the wrong rules; a countdown that ends with the first rider away.

### New finding, not fixed (note)
`finishes` is in rider order, and the comparison stops at the first rider that differs. If two finishes differ, it may name the later one. In a real heat the rider's own finish event normally differs too and is named first [inferred]. Fix: do not stop at the first difference in that one list.

## 5. What I ran, on b9e3bfb unless noted
- `frozen-policies.mjs --compare <42adbcc> --jobs 4`: `911 heats compared on 14 courses, 0 differ`.
- Unpaced control and mind heats, Rising Wolf, rules 2 and 3, seeds 22901 to 22903: events, splits, intents and the riders' final plain values byte-equal. The minds acted (30 to 72 intents a heat).
- `pnpm format:check`, `pnpm build`, `pnpm offline`: pass.
- `pnpm test`: 2,039 tests, figures above. It includes every test file that imports the four modules. The race-client test that failed for the builder passed.

## 6. Not verified
- The modules in a browser; `pnpm size`, `pnpm perf`, e2e and frame tests (nothing under `src/` changed); Node 24.
- The verifier's surviving fault "story told while not skiing" still has no test; it was not on your list.
- A failed answer in a real heat: `error` was tested by editing a trace.

## 7. What a second verifier should look at first
1. Finishes: their draw comes from the rank of the finish time, the least direct mapping. Several riders finishing in one draw has no test of its own.
2. A format 1 trace against a format 2 one: graphs of the newer are renumbered to match. Only one small hand-made case tests it.
3. `checkTrace` refuses a list with more entries than its draws count, but accepts one with fewer, because existing tests shorten lists by hand.
