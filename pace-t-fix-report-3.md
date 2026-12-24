# Piece T, third round

**All ten items are settled. Head: a6ca1d1b04cdfd03f885590fd3b917abff95f993 on `claude/relate-pace-t2`.** `pnpm test`: 2,050 tests, 2,048 pass, 0 fail. Frozen policies: 911 heats, 0 differ.

**Builder B must change two lines of `slow-worker.test.js` when it merges** (see "What changes for a caller"). I did not run A's spec.

Every figure was run by me unless marked. Two commits on top of f42f416: 0ebf0b2d (S4, the helper) and a6ca1d1b (everything else; the findings share the same functions, so they are not one commit each).

## Findings
No finding was wrong.

- **S2, fixed.** A message must be of the draw that counts it: "message 215 (mind.turn) is of draw 7, but draw 6 counts it". I recorded 30 real mind heats, seeds 24011 to 24040, two courses: rules 2 and 3, 15 unpaced and 15 at 30 draws.

| Damage | Tried on | At f42f416 | Now |
| --- | --- | --- | --- |
| none | 30 | accepted | accepted |
| message a draw later | the 15 at 30 draws | accepted | refused, message named |
| message a draw sooner | 30 | accepted | refused, message named |

Unpaced, every message is answered in its own draw, so "later" had no candidate there.

- **S3, fixed.** The format number is 3. Every format 2 trace is refused: "format 2 is of an older writer and is no longer read: write the trace again". That includes those of f42f416, which had the index but the same number. A real trace from the b9e3bfb writer gets that message. Format 1 is read as before.
- **S4, fixed.** `tests/held-out.js` is now `tests/only-seeds.js`, and `forbidHeldOut(t)` is `onlySeeds(t, ...seeds)`. It refuses every seed the test does not name. "Held-out" is gone from its text and from the pattern in `heat-field.test.js`. With a second heat of seed 8 added, each of the four places that use it fails.
- **N1, N2, fixed.** All six surviving faults are now caught (table below).
- **N3, fixed.** Finishes are matched by rider. One rider cut from the front of eight reads "1 rider differs in the finish". The same finishes with the riders in another order are still a difference, with no count.
- **N4: the writer can write one.** `sent()` sets `gap: null, place: null`; only `handled()` fills them, and `finish()` does not wait. 5 of my 30 heats ended with one message open. So:
  - It is not refused. The text of a default comparison now says: "When and how the messages were answered was not compared: pass answers: true."
  - An open message that still holds a cost or an error is refused: "has part of an answer and no gap". That catches an answer dropped by nulling only `gap` and `place`, in 30 of 30 traces.
  - One dropped with all it held looks like a message left open. Only `answers: true` shows it.
- **N5, fixed.** With `minds: false` the text lists `draws.lengths.events`, `.intents`, `.splits` and `.finishes` as compared, and `draws.lengths.messages` as not.
- **N6, fixed.** "event 0 is null", and the same for the other five lists.
- **N7, fixed.** The header now says a trace ends at the writer's `finish()`, after the last draw.
  - Answers that arrive while a page waits before that **are in the trace**, in the gap of the last draw. So is what the page sends on hearing them, and the last draw counts it.
  - `checkTrace` refuses an answer in a later gap, a message the last draw does not count, and part of an answer without a gap.
- **Item 10: the builder is right.** The paddock is built from `frame()` in the countdown (`gossip.js`, `startGate`) [read], and `paddock.riderId` was message 0 in draw 0 in 30 of 30 traces. The header now reads: "once the world, the minds and the heat graph are open", and that the paddock opens in the countdown and is in the trace.

## What changes for a caller
1. `TRACE_FORMAT` is 3. Saved format 2 traces are refused and must be recorded again; A's report is said to mention 8.
2. New refusals: format 2; a message whose draw is not the one that counts it; part of an answer with no gap; an entry that is no object; a rider twice in `finishes`.
3. Changed texts:
   - "is answered too soon" now reads "is answered too soon or after the end".
   - A default comparison has the extra sentence on answers.
   - With `minds: false` the lists name the four lengths and the left-out count.
4. The finish part of a difference:
   - `riders` counts riders.
   - `index` is the rider's place in the expected list, or in the actual one if only that has the rider.
   - A renamed rider counts as two riders, with an empty `field`.
   - Where only the order differs, `riders` is absent.
5. `tests/held-out.js` is gone: import `onlySeeds` from `tests/only-seeds.js` and name the seeds.
6. **B's `slow-worker.test.js`**, where it cuts a trace to 600 draws:
   - before `const early = await race(`, add `for (const f of short.finishes) f.time = null` (the verifier's S1);
   - replace `m.gap = m.place = null` with `Object.assign(m, { gap: null, place: null, took: 0, receive: 0, error: null })`.
   With both, B's head 399bad80 merged with this code passes 13 of 13. With only the first it fails.
7. **A:** I found nothing in its spec that breaks [read].

## Tests I changed
| Test | Guarded before | Now |
| --- | --- | --- |
| "a change of any field": finish `rider` | a changed rider is noticed | that row changes `time`; a changed or missing rider is in the new test "riders who differ in the finish are counted by rider…" |
| same test: a message's `draw` | a changed draw is noticed | the same, with the draws' counts put right |
| hand-made trace | format 2 | format 3 |
| `heat-field`, pursuit | a seed at or above 100001 is refused | any seed but 7 is refused |

## Faults planted: 70, all caught
Tests: **D** "a damaged trace is refused…", **M** "a heat raced again with no minds…", **F** "a finish that only one trace holds…", **R** "riders who differ in the finish…", **O** "a message open at the end is no damage…", **E** "a trace begun before the race started…", **H** "a trace holds the answers that come before it is finished…".

| Fault | Caught by |
| --- | --- |
| finish time from expected alone; from actual alone; the later of two; a missing time first | F (each) |
| cut rider sought in events only | D |
| `minds: false` drops all lengths | M |
| finishes by position | F, R |
| order of riders ignored | R |
| message draw not checked; only later draws refused | D (each) |
| early messages refused | E |
| format 2 not named; format 2 read | D (each) |
| writer still says 2 | many, first "a changed event is named…" |
| text does not say how to compare answers; says it with `minds: false` | O (each) |
| part of an answer accepted | D |
| lengths listed whole; message count not named | M (each) |
| null entry not named; rider twice; answer after the end | D (each) |
| messages after the last draw not counted | H and others |
| helper: `pursuit` dropped | heat-field (2 tests), "a changed event is named…" |
| helper: par ignored | the same, and the pursuit loop test |
| helper: a heat of seed 8 first, in every set-up or every start (2 faults) | heat-field (2), "a changed event…", the loop tests |
| the 43 of round two, planted again | as reported then |

The two pursuit faults were stopped as the heat was made, so nothing ran on seed 100007.

## What I ran, on a6ca1d1b
- The four focused test files: 53 tests, 53 pass, 0 fail.
- `pnpm format:check`: all files pass.
- `pnpm test`, one command, alone on the machine: `# tests 2050`, `# pass 2048`, `# fail 0`, 1 skipped, 1 expected TODO, 969 s. No file needed a rerun.
- `frozen-policies.mjs --compare <a checkout of 42adbcc> --jobs 4`: `911 heats compared on 14 courses, 0 differ`. The option takes a checkout, not a commit id.
- `git diff --stat 42adbcc HEAD -- src tests/fixtures`: prints nothing.
- The planted faults and the 30 traces ran on the same code just before it was committed.

Seeds I chose: 24011 to 24040 and tuning seeds. The suite and the frozen run race the repository's own (100001 to 100030, 102026) [read].

## Not verified
- A's spec and any browser test against this head; A and B merged together.
- `pnpm build`, `offline`, `size`, `perf`; Node 24. Only one tooling script and tests changed since f42f416.
- My 30 traces come from an in-process worker on a fixed clock. At 30 draws a third of the answers were held for two draws. None came from a page, and none had an answer with an error.
