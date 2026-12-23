**Verdict: pass with findings** (no blocker, 4 should-fix, 7 notes)

Checked f42f4167358990bf52c5e72428805b16c1ea652a against CHECKED b9e3bfbc and FIRST 42adbcc7 (both are ancestors). Node 22.24.0. Every figure is [run] by me unless marked.
- F1, F2, F4, N1, N2, N3 and N4 are done as claimed.
- `pnpm test` as one command: 2,046 tests, 2,044 pass, 0 fail, 24 min 49 s.
- Frozen policies: 911 heats on 14 courses, 0 differ. Nothing under src/ or tests/fixtures differs from FIRST.
- 80 damages on each of two real traces: 61 refused, 19 accepted. No accepted trace made two different heats compare equal.
- **B's new head fails one test when merged with HEAD (S1).** HEAD is right; B's test needs one line.
- Both builders moved during this run: A is now d2f22e0a (contains HEAD and uses `minds: false`), B is 399bad80.

## 1. Requirements

| Requirement | State | How shown |
| --- | --- | --- |
| F1 damaged traces refused, place named | done, one gap (S2) | item 1 |
| F2 start of a trace defined and told | done | item 6 |
| F4 shard entry | done, plausible | item 7 |
| N1 finishes | done | item 5 |
| N2 story, N3 minus zero tested | done | my faults caught |
| N4 callers told to print the text | done | header read; no caller misled |
| No test loosened or deleted | holds | item 3 |
| src/ and fixtures unchanged | holds | `git diff --stat 42adbcc7 HEAD -- src tests/fixtures` prints nothing |
| Diff is the four named files | holds | `git diff --stat b9e3bfb HEAD` |

## 2. Findings

**S1, should fix, in B at the merge, not in HEAD.** B's tests/slow-worker.test.js, "a slow heat with late turns repeats...", cuts a trace to 600 draws but keeps three finish times from after the cut. HEAD refuses it: `bad trace: it holds 3 finishes, but draw 599 counts 0`. Result: 12 of 13.
- Fix: before `const early = await race(`, add `for (const f of short.finishes) f.time = null`. With it that test passes.
- Show: merge 399bad80 into f42f4167, then `node --test tests/slow-worker.test.js`.

**S2, should fix, small. A message moved to another draw is accepted.** scripts/relate/turn-trace.mjs, message loop of `checkTrace`. The trace holds both `message.draw` and each draw's `lengths.messages`, and nothing checks one against the other. Your brief names this damage.
- A comparison with the whole trace does report it ("message 1616 (record) in draw 1799: draw is 1800, not 1799"). A replay would blame the engine instead of the file [inferred].
- Fix: for each draw i, the number of messages with `draw <= i` must equal `draws[i].lengths.messages`. That held in 30 of 30 real traces.
- Show: add 1 to the `draw` of a message whose successor was sent in a later draw and whose `gap` is later, then call `checkTrace`: no throw.

**S3, should fix, small. A trace from the older format 2 writer is refused as if damaged.** The message is `bad trace: draw 0 has no index`. Nothing says the writer is older, and the header describes only format 1 as older. See item 2.
- Fix: set the number to 3 and refuse 2 by name, or have that message say "written before draws had an index: write it again".

**S4, should fix when this branch meets the guard. tests/held-out.js disagrees with it.** See item 9.

Notes:
- **N1. Five of my faults survive the tests.** The code is right in each case.
  - Four concern a finish held by one trace only: time taken from the expected trace alone, from the actual alone, the later of the two, or a missing time sorted first.
  - One: a cut rider is sought in events only. No test has a rider with splits and no events.
- **N2. A sixth survivor:** with `minds: false`, dropping all of `lengths` goes unseen. I wrote short tests in scratch that pass on HEAD and fail on each of the six.
- **N3. The rider count is too high when a rider is missing from the list.** Entries are compared by position, so one rider cut from the front of eight reads "8 riders differ in the finish".
- **N4. A dropped answer (gap and place null) is accepted.** The default comparison then says "no difference", and lists gap and place as not compared. `answers: true` names it.
- **N5.** With `minds: false` the text lists `draws.lengths` as compared, though its message count is left out.
- **N6.** A null entry in `events` gives a bare TypeError, with no place named.
- **N7.** The header defines where a trace begins but not where it ends. A waits for late answers after the last draw [read].

What could have found a blocker: 80 damages on two traces, 45 faults, 30 real traces, a real page heat, 911 frozen heats, and the old tests run on the new code.

## 3. Faults put in: 45, one at a time; 39 caught, 6 survived (N1, N2)

- Caught by "a damaged trace is refused...": every check of dt, clock, tx, graph, seq, event, split, intent and finish times and nested counts; the draw order checks; messages not counted.
- Caught by the format tests: format 1 held to the new checks, format 2 not held, index check dropped, list longer than its count.
- Caught by the finish test: latest named, wrong count of riders, singular lost.
- Caught by the early start test: sides swapped, told only for messages, told only if both are early. Draw 0 taken as early is caught by "no difference says what was compared...".
- Caught by the `minds: false` test: message lengths kept, counts kept, intents dropped, not said.
- Caught by their own tests: -0 kept; a story never quiet, told in the countdown, or told on the range.

## 4. Your items

**1. Damaged traces.** Seeds 23831 (rules 3) and 23834 (rules 2), Rising Wolf, 30 draws, eight minds, B's 4x times.

| Damage | Result |
| --- | --- |
| Draw dropped (countdown, middle, last), swapped or doubled | refused, e.g. "draw 45 is missing: draw 46 stands in its place" |
| Message dropped or doubled | refused: "it holds 3223 messages, but draw 3749 counts 3224". The count is named, not the message |
| Message moved a draw | accepted, S2 |
| Answer dropped | accepted, N4 |
| Split, event or intent dropped | refused |
| Finish time changed | accepted; comparison names it |
| Finisher dropped, or time set to null | refused |
| `lengths` off by one in the last draw | refused |
| `lengths` off by one in a middle draw | refused only if the next draw counts less; else comparison names the draw |
| `index` wrong; number as text in a checked field; most missing fields | refused |
| `event.x` or `intent.lane` as text; missing kind, seq, intent rider or counts | accepted; comparison names it |
| File cut at 40 byte places | never parses |

Undamaged: 30 of 30 accepted (seeds 23831 to 23860, two courses, rules 2 and 3, 17 at 30 draws and 13 unpaced). A 691-draw page trace was accepted too.

The disclosed hole: it exists only for a rider who has not started. In a mass start any rider can be cut before the Go and none after it. In an interval start stopped at 40 s, five of eight could be cut. Against the whole trace it is reported. If both traces lack the rider, the comparison misses only that a rider who had done nothing was in the field. **Grade: note.**

**2. Format number.** Seed 23831, the same heat from three writers:
- Format 1 (FIRST): read, no difference, and the text says the draws were inferred.
- Format 2 (CHECKED): refused, S3.
- No trace file is committed on this branch, on A or on B.
- It should have gone to 3. If it does not, nothing breaks silently, but saved format 2 recordings look damaged. A's second report mentions 8 such heats [read].

**3. Changed tests.** I ran CHECKED's two test files on HEAD's code: 8 cases fail, all refused by the new checks, so the edits were forced.
- Message pop, split pop and finish time: assertions unchanged, counts put right.
- Split `rider` to `mark`, and finish `rider` to `time` or to a second rider: the old values name a rider not in the list. Whole entries are still compared.
- "counts its events wrongly" for a trace without lengths: kept as its own line beside the new "has no index".
- The doubled last event now gets its own seq, so it still tests the count.
- Cases: 13 to 19 and 19 to 20. None removed.

**4. Commits.** Failures in turn-trace-compare / turn-trace:

| Commit | compare | turn-trace |
| --- | --- | --- |
| b9e3bfbc (CHECKED) | 13 pass | 19 pass |
| **f30df20b** | **15 pass, 1 fail** | 19 pass |
| 3bb25877 | 16 pass | 19 pass |
| 3fa4eadf | 17 pass | 19 pass |
| c7abc822 | 17 pass | 20 pass |
| 327724e1 | 18 pass | 20 pass |
| c7e8945f | 18 pass | 20 pass |
| 2b4d4f9b | 18 pass | 20 pass |
| f42f4167 | 19 pass | 20 pass |

The failing test is "a trace whose draws do not count its entries is refused". A bisect should skip f30df20b.

**5. Finishes.** Seed 23831; riders came home in list order 4 1 2 5 7 3 0 6.

| Pair | Text |
| --- | --- |
| Winner differs | finish 4 (rider-10) in draw 3328: time is 107.945..., not 107.944...; 1 rider differs in the finish |
| 2nd and 5th home | finish 1 (rider-09) in draw 3361 ...; 2 riders differ |
| All | finish 4 (rider-10) in draw 3328 ...; 8 riders differ |
| List entries 0 and 4 | names entry 4, the earlier; 2 riders differ |
| 3rd home still out in one | finish 2 (rider-02) in draw 3452: time is null, not 112.066...; the same draw the other way round |

Fields for the winner: part finish, index 4, draw 3328, field time, expected, actual, riders 1.

**6. Where a trace begins.** The rule is enough to build a writer's start from; A and B now follow it. The end is not defined (N7). Same heat, one trace begun early: "message 0 (paddock.riderId) in draw -1: name is "mind.spotKey", not "paddock.riderId" (sent before the first draw: 0 messages of the expected trace and 9 of the actual; a trace begins when the race starts, after loading, and holds no message sent before)".
No caller takes a refused trace for an equal one: a refusal throws. A prints the text. B uses `firstDifference` only where a difference must exist, so a null fails its test [read]. golden.mjs has another function of the same name.

**7. Shard entry.** Alone: 15.1 s plain, 39.4 s under coverage. The entry is 0.86 and 0.74 of that. Other entries against my times: plain 0.82 (course-graph), 0.75 (shortcut); coverage 0.43 (packs), 0.98 (quality-gate). Plausible. test-shards passes. turn-trace-compare takes 4.6 s and 8.8 s here, about 4 and 6.5 s on that scale, and heat-field 0.7 s plain: neither needs an entry.

**8. Builders.** No conflicts with A, B, or both, at the old heads or the new.
- A, old head: its comparison now throws "it holds 0 messages, but draw 3707 counts 3189". Shown without a page, on a recorded heat. The fixer was right.
- A, new head: pace.spec.js 4 of 4 (20 s smoke heat, tuning seed 1, 1x, 30 draws/s, 0% long).
- B, old head: 12 of 12. New head: S1.
- `minds: false` leaves out all messages, the minds' counts and each draw's message count. The text says "Not compared: messages, counts" (but N5). Still caught: one intent left out, a rider moved 1 mm, 100 points added, an event logged a draw earlier. Hidden: what a mind asked or knew when no intent changed. I found no difference in a rider's race that it hides and the full comparison shows.

**9. Held-out helper.** `forbidHeldOut(t)` replaces `Heat.prototype.grid` for one test and fails it when a heat of seed 100001 or above is made. It is called in heat-field (2 tests), turn-trace-compare (1) and turn-trace (the loop tests). It covers no script. The guard is on `claude/relate-p1-marks3` (21ec1540), from 500001 up.
- HEAD conflicts with that branch in heat-runner.mjs (imports, first line of `runHeat`) and test-shards.mjs. Keep both sides, but only `guardSeed` of the imports.
- With `Heat.update` stubbed, the merge passes held-out, heat-field, turn-trace-compare and test-shards, 37 of 37.
- **Do not just raise the helper to 500001.** Its real job is to stop a pursuit from racing seed + 100000. At 500001 it no longer does: heat-field then reached seed 100007 (stopped by my stub), and the other uses would go quiet [inferred].
- Change instead: rename it to what it does (no heat but the test's own seed), refuse any seed but the one given, and drop "held-out" from its text and from the pattern in heat-field.test.js:61.

**10. The whole.** format:check, build and offline exit 0. size passes (all JS 99.5% of budget). `pnpm test`: 2,046 tests, 2,044 pass, 0 fail, 1 skipped (a Relate CLI query), 1 expected TODO, 1,489 s. No timing test failed, so none was rerun. Three `pnpm install` runs of mine overlapped it for a few seconds.

## 5. Not verified
- The fixer's own 43 faults, its 20 damages and its seed 22904 heat: I ran mine instead.
- A page at 60 draws, or slowed 4x or 6x; Node 24; `pnpm perf`; e2e and frame tests.
- pace.spec.js on A and B merged together.
- turn-trace.test.js on the merge with the guard branch.
- Whether the shard seconds match a GitHub runner.

## 6. For the orchestrator
- Browser: `/opt/pw-browsers/chromium` with `CHROMIUM_KEEP_GL_SWITCHES=1`, set as executablePath in a scratch copy.
- To record traces I used B's simulated worker on HEAD plus A and B's old heads. In scratch I moved its start to the first draw and allowed unpaced traces.
- Seeds: 23831 to 23860, and tuning seed 1. I chose no held-out seed. The suite and the frozen run race the repository's own (100001 to 100030, 102026) [read].
- Scratch clones removed, `git status --short` empty, nothing pushed or posted.
