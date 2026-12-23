**Verdict: pass with findings** (no blocker, 4 should-fix, 4 notes)

Checked: b9e3bfbc994a9b7f84cf90624d1dccefef673a0d. START 42adbcc7 (merge-base confirmed). Node 22.24.0.
- S1 and S2 reproduce at START and are gone at HEAD. The new tests caught 36 of my 38 faults; neither survivor hides a difference between traces.
- Nothing moved: 911 frozen heats, 0 differ; control and default mind equal on 3 seeds, rules 2 and 3.
- A real page heat (seed 22933, 3,940 draws, 63% of 3 ticks and 37% of 4) re-races tick for tick at HEAD.
- Builder B's replay cannot read builder A's trace as the two branches stand. They start the trace at different points. Aligned in a scratch copy, all 4,825 messages replay with no difference. HEAD is not the cause.
- No existing tool refuses a held-out seed outside the gated workflow. This predates the fix.

Every figure is [run] unless marked.

## 1. Requirements

| Requirement | State | How shown |
| --- | --- | --- |
| S1 event named in its draw | fixed | Go changed: START draw 0, HEAD draw 90 (true 90). Go plus message 20: START names the Go, HEAD names message 0 in draw 20 |
| S2 tests can fail | fixed | section 3 |
| N1 says what was compared | fixed | item 1 |
| N2 tx and pair | fixed | START null, HEAD names message 2 tx and message 0 pair |
| N5 first flush | fixed | mark put back to 0: its test fails |
| N6 moved code tested | fixed | pursuit, par rules, brain, solo faults all caught |
| N7 pursuit and interval in the loop test | fixed | 4 starts pass |
| S3, N3, N4 need no code | agreed | [read] |
| Nothing under src/, no fixture moved | holds | `git diff --stat 42adbcc HEAD -- src tests/fixtures` prints nothing; diff is the six files |
| Frozen policies | hold | `frozen-policies.mjs --compare <START> --jobs 4`: 911 heats on 14 courses, 0 differ |
| Default mind, unpaced | holds | Rising Wolf, seeds 22934-22936, rules 2 and 3: events, splits, intents, final values equal; 40 to 78 intents a heat |
| No test loosened, no Cypher added | holds | diff read; removed lines replaced by stricter ones |

## 2. Findings

**F1, should fix. checkTrace accepts damaged traces.** scripts/relate/turn-trace.mjs:202 and the length check after the draw loop. I damaged one trace of a real mind heat (seed 22932).
- Refused, naming the place: draws cut from the end, a race draw missing (1500), a message missing in the middle, and ticks, tick, clock, length, seed, tx, gap or took as text.
- Accepted: `dt` as text ("0.033" > 0 is true); an event's `t`, an intent's `tick`, a finish time or a count as text; `tx` 0.5; a draw missing from the countdown (the tick stands still there); events, intents, messages or finishes cut from the end.
- Compared with the whole trace, each accepted one is still reported as different, so nothing false passes. But a missing countdown draw 10 is named as draw 89. The report discloses the short lists, not the text.
- Show: `node -e "import('./scripts/relate/turn-trace.mjs').then(T=>{const t={format:1,heat:{course:'c',seed:1,rules:'3',options:{}},draws:[{dt:'1',ticks:1,tick:1,clock:1}],messages:[],intents:[],events:[],splits:[],finishes:[],counts:{}};T.checkTrace(t);console.log('accepted')})"`
- Fix: `amount(d.dt) && d.dt > 0`; whole numbers for tx, pair and graph; numeric times; list length equal to the last count. Tests that shorten lists by hand then need their counts edited.

**F2, should fix (A and B, not HEAD). The two pieces disagree on where a trace begins.** A starts its writer in `race()`, after loading. B starts it straight after the client connects (slow-worker.mjs, `tracing = true`).
- B on A's trace throws: `the trace does not expect message 0 (mind.spotKey) in draw -1: name is mind.spotKey, not paddock.riderId`.
- With B's writer and `tracing` moved into `start()`: no difference, answers compared. Also none with `tx` and `pair` added to B's per-message check.
- Fix: choose one start point and write it into the header of turn-trace.mjs.

**F3, should fix (older than this change). Nothing refuses a held-out seed.** See item 4.

**F4, should fix, small. tests/turn-trace.test.js has no entry in scripts/test-shards.mjs.** Alone it takes 12 to 13 s here (11.7 s at START, so the fixer did not cause it). turn-trace-compare takes 2.5 s and heat-field 0.5 s; they need none.

Notes:
- **N1. Finishes stop at the first rider in list order** (turn-trace.mjs:380). See item 3.
- **N2.** `story()` told while nobody skis still has no test (`stories.tick(false)` survives). Disclosed.
- **N3.** `plain()` turning -0 into 0 has no test. Without it a heat holding -0 would differ from its own JSON copy.
- **N4.** `firstDifference` still returns a bare null. B's test uses it. A and B should print `compareTraces(...).text`.

What could have found a blocker: 38 faults, 200 edits of a format 1 trace, 30 damaged traces, a real browser heat, 911 frozen heats.

## 3. Faults put in, one at a time

38 in all; 36 caught, 2 survived (N2, N3). All those you named are caught:

| Fault | Caught by |
| --- | --- |
| draw taken from the previous draw | 6 tests, first "a changed event is named in the draw that made it" |
| answer, tx, pair or length ignored but still listed as compared | "a change of any field is a difference", and at least one more each |
| tx, pair or lengths neither compared nor listed | the same |

Also caught: off-by-one in the length; finish rank ignored or `<` for `<=`; latest draw instead of earliest; ties; no renumbering for format 1; tx or pair numbered with the wrong list; wrong finish, split or intent counts; four checks of checkTrace removed; counts skipped; place not reset; ticks argument ignored; pursuit dropped; par of the wrong rules.

## 4. Your items

**1. compareTraces.** Always compared: course, seed, rules, options; each draw's dt, ticks, tick, clock, lengths; events, splits, finishes, intents; a message's name, op, graph, draw, digest, tx, pair; counts. With `answers: true` also gap, place and error. Never: send, receive, reached, began, ended, took, commit, engine. The printed text lists both sets in either mode. What an answer held is in no trace; only the source comment says that.

**2. Two formats.** The same mind heat written by B's branch (format 1) and by the merge (format 2), seed 22932, rules 3, 4x times, 3,248 messages: no difference either way round, and the text says the draws were inferred. For 200 edits, START and HEAD named the same difference 200 times. Damaged traces: F1.

**3. Finishes.** Riders 3 and 4 of the list changed: it names rider 3 in draw 3398, though rider 4 finished earlier. A reader is sent to a later rider and draw, and does not learn that others differ. When the finish events differ too, as they do in a real heat, the earlier event is named first (draw 3340). Two traces that differ never compare equal through this. Grade: note. Fix: no `break` for that list.

**4. Held-out guard.** `forbidHeldOut(t)` is called in three files: heat-field (2 tests), turn-trace-compare (1), turn-trace (the 4 loop tests). It stops a Heat with seed 100001 or above when it is made, in that test and process only. It covers no script and no other test.

With a stub that throws before the first tick, these reach a held-out seed:

| Route | Seed |
| --- | --- |
| compare.mjs `--seed-start 100001`, or `--seed-list 100005` | as given |
| mind-sample.mjs `--seed 100001` | as given |
| quality.mjs `--start pursuit`, `--format pursuit`, `--format all` (default `--pursuit heat`) | seed + 100000 |
| golden.mjs and tests/golden-heats.test.js (pursuit) | 102026 |
| tests/heat.test.js:373 | 100001 to 100030 |

By reading only: frozen-policies `--seeds` and its golden configuration; any count above 100000 in heats, quality, gossip or strategies; `startFor` without `pursuit: 'par'`, or where a course has no par; any direct call of runHeat, runMindHeat or `new Heat`; the game's `?e2e&seed=` and `scripts/bench.mjs --seed`. A's page refuses such seeds itself; B's runner does not. `quality --start pursuit --pursuit par` reached none. 57 test files ran under the stub; only the two named were stopped. split-field.test.js hit my time limit; by reading it uses seeds 1, 4 and 5.

**So `pnpm test` itself races 100001 to 100030 and 102026 today**, with no mind. No held-out block should start there.

Recommendation: a small `scripts/relate/held-out.mjs` with the constant and one function that throws unless the gated workflow sets a variable. Call it in `runHeat` and `runMindHeat` just before `new Heat`. I tried it in a scratch copy: all six commands I ran were refused and none reached the stub. Add the call to `fieldLoop` (page), strategies.mjs and the game configurations of frozen-policies. golden.mjs and heat.test.js:373 need a named exception, or their fixtures move. mind-frames.yml must set the variable.

**5. Builders.** A, B and both together merge without conflict.
- A on HEAD: the three trace files, 36 of 36; pace.spec.js 4 of 4 on the merge of all three.
- B on HEAD: slow-worker 12 of 12; race-client and the trace files 56 of 56.
- Nothing in HEAD makes a page's replay differ without a fault, on the one page heat I raced. See F2 first.

**6. Browser.** `/opt/pw-browsers/chromium` with `CHROMIUM_KEEP_GL_SWITCHES=1`, set as executablePath in a scratch copy, because the pinned Playwright's own browser is not installed.

**7. Ticks.** The loop takes each draw's length and ticks from the trace.
- Made-up trace: eight minds, 4x times, draws alternating 3 and 4 ticks (1,872 each): replayed with no difference, 13,102 ticks both times.
- Real page trace: 2,497 draws of 3 and 1,443 of 4: 13,263 ticks, no difference. Raced with other ticks it is reported at draw 0.

**8. The whole.** format:check, build, offline and size pass (all JS 99.5% of budget). Tests: 2,039; 2,037 pass, 0 fail, 1 skipped, 1 expected TODO. **I did not run it as one serial `pnpm test`.** I ran `pnpm test` with TEST_FILES in four parts: 146 files in three parallel parts in separate copies, then the 42 files with time limits or minds one at a time on an idle machine. No file was run twice.

## 5. Not verified

- One serial `pnpm test`; Node 24; `pnpm perf`; e2e and frame tests; tests/browser/frame-budget.spec.js on A's merge, which changes a helper it uses.
- A page at 60 draws, at 4x or 6x, or more than one page heat.
- The fixer's own counts (917 events, 277 tx, 48 pair) and its 12 byte-equal heats: I ran my own instead.
- Whether N5 can change a heat with an engine inside the page.

## 6. For the orchestrator

- Seeds used: 22931 to 22936. I raced no held-out seed of my own choosing. The suite and the frozen run race the repository's own (item 4), which verify.md exempts.
- Scratch copies removed, `git status --short` empty, nothing pushed or posted.
