**Verdict: PASS WITH FINDINGS** (no blocker, 2 should-fix, 7 notes)

Checked a6ca1d1b04cdfd03f885590fd3b917abff95f993 against CHECKED f42f4167 and FIRST 42adbcc7. Node 22.24.0. Every figure is run by me unless marked [read] or [inferred].
- All ten items of `pace-t-fix-3.md` are done as claimed.
- `pnpm test`, one command, alone: 2,050 tests, 2,048 pass, 0 fail, 1,202 s.
- Frozen policies: 911 heats on 14 courses, 0 differ. Nothing under src/ or tests/fixtures differs from FIRST.
- 30 of 30 real eight-mind traces accepted. Of 1,870 moved or exchanged messages, all refused with the message named.
- No existing caller can take two different heats for equal through the open-message hole.
- B's current head fails one test on the merge until one line changes (S1). A's page test passes on the merge.

## 1. Requirements

| Item | State | How shown |
| --- | --- | --- |
| 1 (S2) message in the wrong draw | done | item 1 below |
| 2 (S3) format 3, 2 refused by name | done | item 2 |
| 3 (S4) helper names its seeds | done; its strictness is untested (S2 below) | item 3 |
| 4 (N1, N2) six surviving faults | done, all caught | item 4 |
| 5 (N3) riders counted by rider | done | item 4 |
| 6 (N4) open message | done as chosen | item 5 |
| 7 (N5), 8 (N6), 9 (N7), 10 (header) | done | item 6 |
| src/ and fixtures unchanged | holds | `git diff --stat 42adbcc7 HEAD -- src tests/fixtures` prints nothing |
| No test skipped, deleted or loosened | holds | item 7; compare file 19 to 23 cases |

## 2. Findings

**Blockers: none.** What could have found one: 1,870 moves, answers dropped, replays of damaged files, 64 planted faults, the page heat, 911 frozen heats.

**S1, should fix, in B at the merge, not in HEAD.** B's `tests/slow-worker.test.js`, "a slow heat with late turns repeats...", fails: `bad trace: message 215 (mind.turn) has part of an answer and no gap` (14 of 15 pass). HEAD is right to refuse it.
- Fix: in the line that cuts the trace, replace `m.gap = m.place = null` with `Object.assign(m, { gap: null, place: null, took: 0, receive: 0, error: null })`. Then 15 of 15 pass.
- The fixer's other line (`f.time = null`) is no longer needed: B's head f8926441 already clears finishes after the cut. With both lines it is also 15 of 15.
- The new line is too long for Prettier: run it, or `format:check` fails.
- Show: merge f8926441 into HEAD, `node --test tests/slow-worker.test.js`.

**S2, should fix, small. No test notices if the helper goes back to its old limit.** tests/only-seeds.js:12. Replacing `seeds.includes(seed)` with `seed < 100001` leaves all 47 tests of the three files passing. So do "a seed not above the first named", "first name only" and dropping the "name the seeds" check. The only refusal tested is of seed 100007. The code is right; the stricter rule, which was the purpose of the change, is not guarded.
- Fix, passes on HEAD and fails on all four: in one test, `assert.throws(() => onlySeeds(t))`, then `onlySeeds(t, 3, 5)`; heats of 3 and 5 are made, heats of 2, 4 and 6 throw `made a heat of seed N`.

Notes:
- **N1.** Three more faults survive in turn-trace.mjs:
  - Line 223: the null check done for the first entry of each list only. A test with `messages[1] = null` catches it.
  - Line 289: the upper limit on `draw` dropped. In format 3 the count check still refuses it, so it matters for format 1 only.
  - Line 460: of two finishes at the same instant, the last named instead of the first. Harmless.
- **N2.** Message 0 moved from draw 0 to draw -1 is accepted (30 of 30), because line 293 takes -1 for a writer made too early. The header says so. A comparison names it, and B's replay throws.
- **N3.** An open message anywhere in a trace is accepted, not only near the end. All answers of a trace can be dropped, and the default comparison says "no difference", with the sentence that answers were not compared.
- **N4.** In a trace with no delay (cost 0), nulling only `gap` and `place` is accepted too, as nothing of the answer is left: 32 of my 150 tries. If a later answer stands in the same gap, the refusal names the gap ("the answers after draw 0 have no single order"), not the message.
- **N5.** The header says an open message has "nothing else of an answer", but `reached`, `began` and `ended` may be set and are accepted. A's page can write that [read]. One word in the header would settle it.
- **N6.** Where only the order of riders differs, the text mixes two riders: "finish 0 (rider-09) in draw 5452: rider is "rider-06", not "rider-09"". Draw 5452 is rider-06's finish; rider-09 finished in 6056.
- **N7.** A renamed rider reads "2 riders differ", with an empty `field`. Defensible (one missing, one extra), and the fixer said so.

## 3. Items

**1. A message in the wrong draw.** 30 traces, seeds 24191 to 24220, four courses, rules 2 and 3, ten each unpaced, at 60 (1x) and at 30 draws (8 at 4x, 2 without delay). Recorded with B's simulated worker on HEAD's writer; in scratch I let it trace unpaced heats, which B refuses.

| Damage | Tried | Result |
| --- | --- | --- |
| none | 30 | accepted |
| a draw later | 480 | refused |
| a draw sooner | 300 | refused |
| two draws later, sooner | 374, 300 | refused |
| first race message into the countdown | 30 | refused |
| last message past the last draw | 30 | refused, "is out of order" |
| two messages exchanged over a draw's edge | 150 | refused |
| the same, each taking the other's draw | 150 | refused, "answered too soon" |
| a message open at the end, 1 or 2 draws either way | 56 (14 traces) | refused |
| move hidden by changing the counts as well | 240 | **accepted**; comparison names it: "message 57 (commit) in draw 19: draw is 20, not 19" |

Typical text: "message 57 (commit) is of draw 20, but draw 19 counts it". Every refusal names the message.
Unpaced: in all ten traces every answer is handled in the draw its message was sent in, and none is open at the end. So a later move always leaves an answer before its message, even with the counts changed, unless `gap` is changed too. An open message cannot be moved, as there is none.

**2. Format number.** Seed 24192, the same heat from three writers, read at HEAD:
- FIRST (format 1): read, no difference, draws said to be inferred.
- b9e3bfbc and CHECKED (both format 2): "bad trace: format 2 is of an older writer and is no longer read: write the trace again". Plain enough.
- No trace file is committed on A (d2f22e0a) or B (f8926441). No test there builds a trace by hand with 2. B's `old.format = 1` still works. `format: 1` in A's spec is the measure's own number, not the trace's.

**3. The helper.** With `Heat.update` stubbed so that nothing races, and seeds 24191 and 24192 named: both allowed; 24193, 7 and no seed refused; a pursuit from 24191 refused as seed 124191 is made; a par start allowed and makes no heat; no name given refused; gone after the test.
- Planted: a heat of seed 8 in every set-up fails 7 tests (heat-field 2, the changed-event test, four loop tests). `par` ignored fails 5 (with the offset set to 1000, so that no held-out seed could be raced).
- Everything the old check guarded is still guarded, as 100001 and above are refused unless named. Naming one would now let it through; the tests name only 3 and 7.
- `forbidHeldOut` and `held-out.js` are gone from the checkout. **The builders change nothing for this:** neither uses the helper in files of its own, and the merges take the rename cleanly.

**4. Finishes.** The six old faults, planted again:

| Fault | Caught by |
| --- | --- |
| time from expected only; actual only; later of two; missing first | "a finish that only one trace holds..." |
| cut rider sought in events only | "a damaged trace is refused..." |
| `minds: false` drops all lengths | "a heat raced again with no minds..." |

Four variants (missing time as 0, splits only, message count kept, finish count dropped) are caught by the same tests.

Pairs, eight riders, seed 24192. "Quiet" has events and splits emptied, since a rider who did something cannot be cut:

| Pair | Text (index) |
| --- | --- |
| cut from front, events kept | refused: "finishes lack rider rider-09, who made entry 0 of its events" |
| quiet, cut front / middle / end | "finish 0 (rider-09) in draw 6056: nothing, not {...}; 1 rider differs" (0 / 3 / 7) |
| quiet, two cut | names the earlier; 2 riders differ |
| the other way round | "{...}, not nothing"; 1 rider differs |
| other order of riders | field `rider`, no `riders` count (N6) |
| order changed and one time changed | names the time; 1 rider differs |
| quiet, renamed | 2 riders differ (N7) |
| home in one trace only | "time is null, not 105.066..."; 1 rider differs; both ways round |
| twice | refused: "finish 4 is of rider-07 again" |

Counts are right in each.

**5. A message open at the end.** Real: 14 of my 20 paced traces end with one open.
- Whole answer dropped: accepted. Default: "no difference ... When and how the messages were answered was not compared: pass answers: true." With `answers: true`: "message 2680 (mind.turn) in draw 2838: gap is null, not 2838".
- Only gap and place dropped: refused, "has part of an answer and no gap" (but N4).

Can a caller call two different heats equal through it? **No.** Every call outside the tests of the tool itself:

| Caller | Options | Exposed? |
| --- | --- | --- |
| A, pace.spec.js:173 `compareTraces` | `minds: false` | No: messages are left out and said to be; events, splits, intents, finishes and clocks are compared. The spec also refuses a recording with any open message [read] |
| A, pace.spec.js:357 `checkTrace` | | no comparison |
| B, slow-worker.test.js:134, 161, 390 | `answers: true` | No |
| B, minds-runner.mjs:269 `checkTrace` before a replay | | No: a dropped answer made the replay throw "the trace answers message 1503 (record) after draw 1329, and it was not sent" |

`firstDifference` is called only by the tool's own tests; golden.mjs has another function of that name. What is left (N3) is a note.

**6. Text, null entries, header.**
- `minds: false` lists `draws.lengths.events`, `.intents`, `.splits` and `.finishes` as compared, and `messages`, `counts`, `draws.lengths.messages`, `heat.commit` and `heat.engine` as not. That is exact. Format 1 lists `draws.lengths` as not compared.
- Null first, middle and last in each of the six lists: refused, e.g. "event 443 is null". So are undefined, 5, "x", [] and {}.
- Start and end are defined well enough to build a writer from, but for N5.
- The paddock sentence is true: `startGate` in gossip.js builds it from `frame()` while all riders count down [read], and `paddock.riderId` was message 0 in draw 0 in 30 of 30 traces and in the page's.
- An answer after the last draw, in its gap: accepted. In a later gap: "is answered too soon or after the end". A message the last draw does not count: "it holds 5360 messages, but draw 6484 counts 5359".

**7. Changed tests.** CHECKED's tests on HEAD's code: 7 fail, all on format 2. With only that number changed, one fails ("a change of any field..."), on a message's draw that the counts contradict.

| Change | Before | Now | Forced |
| --- | --- | --- | --- |
| hand-made trace 2 to 3 | | | yes |
| `resend()` puts counts right | a changed draw is noticed | the same | yes |
| finish row: `rider` to `time` | a changed rider is noticed | "riders who differ in the finish...", with a rider replaced and with the order changed | yes, a rename no longer has a field [read] |
| pursuit pattern in heat-field | seed 100007 refused | the same, any seed but 7 | by the new text |

Nothing was removed.

Faults: 64 planted one at a time (47 numbered, 10 on item 4, 7 on the helper); 57 caught, 7 survived (S2: 4, N1: 3).
- "a damaged trace is refused..." caught: count check dropped, one-way either way; format 2 unnamed, read; null entry unchecked, wrong place, non-objects let through; open message's receive, took or error unchecked; answer after the end; rider twice; message counts not checked.
- "a trace begun before the race started...": early message not allowed for.
- "riders who differ in the finish...": riders of one list only (each), order ignored, wrong index.
- "a finish that only one trace holds...": place taken from the actual list, riders counted twice, latest named.
- "a message open at the end...": sentence dropped, always there, there with `minds: false`; open refused outright.
- "a heat raced again with no minds...": lengths claimed whole, message count not named, format 1 claims lengths.
- "a trace no heat could be replayed from...": order of draws unchecked.
- "a pursuit from par...": helper refuses nothing, limit 500001, higher seeds let through.
- Several tests each: writer says 2, count loop off by one or run once, writer counts late or not at the end, answers ignored or gap only, last gap refused, later draw named for a finish, singular wrong, format 1 held to counts, format 1 lengths not named.

**8. Builders.** No conflicts with A, B or both.
- B: S1. The changed test still tests what it did: the line touches only answer fields of messages the hand-made cut leaves open, and the replay never hands those answers over in the race [read].
- A and B merged together, S1 applied: turn-trace, turn-trace-compare, heat-field, test-shards, race-client and slow-worker: 88 of 88.
- A: `pace.spec.js` 4 of 4 on the merge (20 s smoke heat, tuning seed 1, 1x, 30 draws). Its trace is format 3, 691 draws, 1,418 messages, one answered in the last gap, none open. Nothing breaks in tests/browser/ but saved format 2 recordings.
- Browser: `/opt/pw-browsers/chromium` with `CHROMIUM_KEEP_GL_SWITCHES=1`, set as executablePath in the scratch copy, because the repository's Playwright looks for another build.

**9. The whole.** `format:check` exit 0. The four focused files exit 0. `pnpm test`: # tests 2050, # pass 2048, # fail 0, 1 skipped (Relate CLI query), 1 expected TODO. No timing test failed, so none was rerun. Frozen: 291 s with 4 jobs.

| File | Plain | Coverage | Entry |
| --- | --- | --- | --- |
| turn-trace | 11.5 s | 30.0 s | 13, 29 |
| turn-trace-compare | 3.9 s | 7.2 s | none; under the 5 s and 10 s limits |
| for scale: course-graph | 11.1 s | 12.9 s | 11, 12 |
| for scale: shortcut | 8.7 s | 10.9 s | 7, 8 |

The entry is plausible, and turn-trace-compare needs none.

**Measurements re-run.** The piece reports no race figure. The fixer's totals for the suite and the frozen run match mine.

## 4. Not verified
- The fixer's own 70 faults and 30 traces: I made mine instead.
- The full `pnpm test` on any merge; the page at 60 draws or slowed 4x or 6x; whole page heats.
- `pnpm build`, `offline`, `size`, `perf`; Node 24; e2e and frame tests.
- The merge with the guard branch `claude/relate-p1-marks3`.
- Shard seconds on a GitHub runner.

## 5. For the orchestrator
- Seeds I chose: 24191 to 24220 and tuning seed 1. No held-out seed was chosen; the suite and the frozen run use the repository's own [read].
- I read the fixer's report after my damage runs and pair tests, but before the planted faults had finished and before the merge edits.
- Scratch worktrees removed, `git status --short` empty, nothing committed, pushed or posted.
