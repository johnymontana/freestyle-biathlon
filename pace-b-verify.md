# Job: verify work 2, piece B (the simulated race worker in Node)

Read `common.md`, `verify.md`, `work2-design.md`, `pace-t.md` and `pace-b.md` first, then this. You are the
**independent verifier**. You did not write this code. `verify.md` is your role brief; where it and
this file differ, this file wins. Files named without a folder lie beside this one on the briefs branch.
`pace-b.md` was written for the builder: its orders to build and push are not for you.

**When to open the builder's results.** Five files on the briefs branch hold them: `pace-b-report.md`,
`pace-b-report-2.md`, `pace-b-report-3.md`, `pace-b-report-4.md` (the hand-off of HEAD itself), and `pace-b-verify-claims.md`, the list of claims for part 4.
Leave all four closed until part 9 says "open". Before that, your own view of the code (step 1 of
`verify.md`) must be written down, rows a to f of part 2 recorded and their figures worked out. Two requirements
need the reports and wait until then: R42 and R44, with the last sentence of R31 and of R40. If a row cannot be recorded after
an honest try, or you dropped it, it counts as closed: part 9 says how. The commit messages of the
branch are claims too: `git log` shows them, so read them as such. A figure marked **claimed** in this
file is something to test, not something to expect.

## 1. What the piece is for

- Minds are compared with their control in Node, where an answer from the race worker takes no time. Piece B
  puts a worker with a simulated clock between the game's own client and the game's own host. Each answer waits
  as long as a table says. So a tooling heat should meet the late turns, retries and lost records of a slow device.
- It also replays a heat that a real browser page recorded, from its trace. That is meant as the proof that the
  simulation is right.
- Piece C will fill the table with measured times. Pieces D1 and D2 will put the comparison's columns on
  `runMindHeat` with a `device`. **So the question behind this job is: is the simulated worker the real one but
  for its clock, and would the tests notice if it were not?**
- Decision 17 (issue #430): falls and overtakes are judged at 60 and 30 draws a second at normal speed, and a
  column four times slower is reported, on which each feature's on-against-off difference must also show.
- Decision 18: late turns (under 2% over at least 150 turns) and committed writes (at least 90% of finished turns commit
  all of them), both at four times slowdown, are judged on piece A's page, not here.

**Not in scope.** Piece A's page (another verifier has it), the measured times (C) and the columns (D1, D2), which
are not built. Piece T is verified, with findings. A third round of fixes is under way and is **not** in this checkout. It
brings format number 3 and refuses a message moved to another draw. At HEAD `checkTrace` still accepts such a
message, and an answer whose `gap` and `place` were set to null. Both are known: do not report them as new, but say
what piece B makes of such a trace.

## 2. Fixed facts

- **HEAD:** `f89264418c22baf21b5106f41ca2cc646f502840` on `claude/relate-pace-b`.
- **BASE:** `f42f4167358990bf52c5e72428805b16c1ea652a`, the head of piece T (`claude/relate-pace-t2`), merged into this
  branch. `pace-b.md` says "T's head" too, but the builder began at an older one (`42adbcc`). Judge the diff BASE to HEAD.
- **The diff BASE to HEAD is five files:** `scripts/relate/minds-runner.mjs`, `scripts/relate/slow-worker.mjs` (new),
  `src/relate/race-client.js`, `tests/race-client.test.js`, `tests/slow-worker.test.js` (new). Of everything under `src/`
  only `race-client.js` may differ from BASE. Nothing under `tests/fixtures` or `src/assets` may. `src/relate/minds.js`,
  `scheduler.js` and `think.js` must be untouched.
- **Names at HEAD.** `runMindHeat(course, entries, { …, fps, rate, knows, device })`, `runDrawnHeat`, `deviceTick`,
  `mindEngine`, `courseWorld` in `minds-runner.mjs`; `slowWorker`, `NO_DELAY`, `DEVICES` (`none`, `1x`, `4x`),
  `handSetTimes(name, { scale })`, `mixedDraws`, `rankOf`, `normalAt` in `slow-worker.mjs`. The keys of `device`:
  `times`, `busyMs`, `trace`, `replay`, `answer`, `stories`, `draws`. `compare.mjs` has no option for a device.
- **Piece A's page** is at `d2f22e0a5d4a827bab5586e5b53998d8744769c8` on `claude/relate-pace-a`, not merged here. To record a browser
  heat, make a third copy of HEAD (`git worktree add --detach <scratch>/page <HEAD>`, then `pnpm install --frozen-lockfile` in it) and
  merge that commit there (`git -C <scratch>/page merge <commit>`; the two touch different files). Push nothing. If something fails there, say where the fault lies: in A's page, in T's trace tool, or in B.
- **Your seeds:** 24071 to 24130, mass starts only. Tuning seeds 1 to 3 only to repeat a run of the reports. The tests of the
  repository race seeds of their own. The lane now holds out seeds from 500001 up; the rule for you stays "never 100001 or above".

| Your seeds | Use |
| --- | --- |
| 24071 to 24074 | rows a to e below |
| 24075 to 24080 | planted faults, more page heats, anything you did not foresee; say what you used |
| 24081 to 24130 | row f alone, once, and raced for nothing else before it; after it only the extra of Q10 |

**The rows to record.** Eight riders, difficulty `normal`, policy `mind`, built with `heatSetup` as `raceField` in
`compare.mjs` does. The script under "Your own script" in `review-common.md` is a start. Rules are 2 and 3 where nothing is said.

| Row | What | Courses | Seeds | Heats |
| --- | --- | --- | --- | --- |
| a | No device against `device: { stories: false }`, both `fps: 'unpaced'` | Rising Wolf, Logan Pass, Garden Wall | 24071 to 24074 | 24 pairs |
| b | T's loop with an instant engine against zero delay, at 60 and at 30; the zero-delay side with and without `stories` | Rising Wolf | 24071 to 24074 | 16 pairs, each with two zero-delay sides |
| c | Slow heats with a trace: `DEVICES['4x']`, and a table of your own that makes turns late, at 60 and at 30 | Rising Wolf | 24071, 24072 | 16 |
| d | Two kinds of silence against the control, at 60, 30 and unpaced | Rising Wolf, Logan Pass | 24073 | 24 and 12 controls |
| e | Whole heats on piece A's page, then their replays | below | below | 12 pages |
| f | Learning about trees on against off (Q10) | Rising Wolf | 24081 to 24130 | 500, and 100 split |

Row e, one line at a time with nothing else running, `PACE_OUT` in your scratch folder. Each page heat takes 2.0 to 2.6 minutes
(claimed by piece A), so about half an hour in all.

| Line | Slowdown | Draws | Turns/s | Rules | Courses | Seeds |
| --- | --- | --- | --- | --- | --- | --- |
| e1 | 1x | 30 | 5 | 3 | Rising Wolf, Logan Pass | 24071 |
| e2 | 1x | 60 | 5 | 2 | Rising Wolf | 24072 |
| e3 | 4x | 30 | 5 | 3 | Rising Wolf, Logan Pass | 24071 |
| e4 | 4x | 30 | 5 | 2 | Rising Wolf | 24072 |
| e5 | 4x | 60 | 5 | 3 | Rising Wolf | 24071, 24072 |
| e6 | 4x | 30 | 2 | 3 | Rising Wolf | 24073 |
| e7 | 6x | 30 | 5 | 3 | Rising Wolf, Logan Pass | 24071 |
| e8 | 6x | 60 | 5 | 2 | Rising Wolf | 24072 |

For example e3, in the scratch copy that holds the merge:

```sh
THROTTLE=4 DRAWS=30 TURNS=5 RULES=3 COURSES=rising-wolf,logan-pass SEEDS=24071 \
  PACE_OUT=<scratch>/e3 node --test tests/browser/pace.spec.js
```

If no recording holds a late turn, or none holds an error, record up to six more with seeds 24075 to 24077 at 6x, and at 4x and 60. If
that fails too, try `THROTTLE=8`, one heat for each command, because a run stops racing once its first two heats are refused: a heat the page refuses for long draws is still written, with `REFUSED` in its name, and can
be replayed. Last, plant a wait in `tests/browser/pace-worker.js` of the scratch copy. Say which way you got it.

**A red page test does not by itself spoil a recording.** Both files of a heat are written before anything is checked. At 4x and 30 draws the
test also judges the late and commit marks (decision 18), and it is red for a refused heat: such files can be used. If it is red because the recording
is incomplete, because the slowdown did not take, because the page reported an error, or because Node did not race the same heat from the intents, find out why before you rest
anything on that file. Say for every red run why it was red.

If time runs short, drop in this order: the full `THROTTLE=4` frame test of part 7 (run it with `RACE_SECONDS=20` instead and call it a smoke
run: its marks are for 60 seconds, so it does not stand for the full one), the extra of Q10, then e8, e6, e2, the split heats of f, Garden Wall in a. Keep c, d, e3, e5, e7 and f. For the planted faults part 6 gives the order. Say what you dropped.

**A replay** of a page's file, written from the code at HEAD and **not run** by the author of this brief:

```js
// t: the parsed trace (the file without .measure in its name). engine, course, world as in "Your own script"
const { riders, difficulty, policy, fps, rate } = t.heat.options
const { seed, rules } = t.heat
const setup = heatSetup(course, { seed, rules, riders, difficulty, policy })
const entries = setup.make()
const again = await runMindHeat(course, entries, {
  seed, rules, start: setup.start, lines: setup.lines, brains: entries.brains, engine, world,
  ...setup.options, fps: String(fps), rate, device: { replay: t },
})
console.log(compareTraces(t, again.device.trace, { answers: true }).text)   // scripts/relate/turn-trace.mjs
```

**Work out every figure with your own script from the raw lists** (`heat.events`, `heat.intents`, `device.messages`, the trace), and
compare heats with a comparison of your own beside `compareTraces`. A difference between yours and theirs is a finding.

**The browser.** The browser line of your prompt sends you to `pace-a-verify.md` for this; it is repeated here, so you need not open that
file. Prefer the Chromium that the checkout's Playwright pins, if you can install it as `common.md` says. If you cannot, do not edit the
tests. Point Playwright at the machine's browser from a small preload file outside the checkout, which adds `executablePath` to
`chromium.launch` (`NODE_OPTIONS=--import=<file>`). That file cannot import `playwright` by name: load it with `createRequire` from the
path of the checkout that runs the test. Use it for browser runs only, never for `pnpm test`. Name the binary and its version.

**The server.** `pace.spec.js` starts Vite on the fixed port 4193 and accepts any server that answers there. Before every run show
that nothing listens on it (`ss -ltn`), and after a killed run stop its Vite server. Write nothing into a checkout while its page runs.

## 3. Requirements

Grade each: built, built differently, not built, could not tell. "Pass" says what counts as met. The source is a section of
`pace-b.md` (B1 to B7), or the design (`work2-design.md`; "Design 2" is its part 2). Show each by a run, unless it says "read".

### Files and limits

- **R1. Only the five files, and only the allowed kind of edit.** (B2, first table; Design 5 "Files") `git diff --stat BASE HEAD`. Pass: the five files of part 2, and no
  existing test in `tests/race-client.test.js` changed.
- **R2. Nothing on the "do not touch" list changed.** (B2, "Do not touch"; Design 5 "Must not change") `git diff --stat BASE HEAD -- src ':!src/relate/race-client.js' tests/browser tests/fixtures
  .github package.json scripts/size-budget.json AGENTS.md CONTRIBUTING.md docs` and the same for T's files (`heat-field.mjs`, `field-loop.mjs`, `turn-trace.mjs`, `heat-runner.mjs`,
  `tests/turn-trace.test.js`) and for `compare.mjs`, `comparison-plan.mjs`, `mind-measures.mjs`, `effects.mjs`, `marks.mjs`, `measure-plan.mjs`, `experiment-plan.mjs`. Pass: prints nothing.

### The third argument of `connectRace`

- **R3. One optional third argument, `{ now, cost } = {}`, and nothing else.** (B3, "The third argument"; Design 2, "The one edit in shipped code") Pass: all five old uses of
  `performance.now()` go through `now`; the default looks `performance.now` up at the moment of the call; `cost(direction, name, ms)` may replace a cost; without it the measured
  `ms` counts; `name` is worked out only when somebody needs it. Then see Q7.
- **R4. `raceEngine()` stays as it is, and the client grows by a few bytes.** (same; Design 5 "Size") Compare the built client chunk at BASE and HEAD, raw and brotli. `pnpm size` passes.

### The simulated worker

- **R5. The game's own client in front, the game's own host behind.** (B3, "The simulated worker"; the design's "Outcome", 2; Design 2, "Same page-side code") Pass: `connectRace` and `raceHost` are imported, not copied, over the Node
  engine of `mindEngine()`; the object has `postMessage`, `onmessage`, `onerror`, `onmessageerror` and `terminate`; no rule of lateness, retry, one turn at a time or lost records is
  written a second time. Then see Q2.
- **R6. The times of a message.** (B3, the four lines; Design 2, "How B works") Take three heats of row c and, for every entry of `device.messages`, work out reached, began, ended and handled from sent, the transit,
  the service time and the page's busy time, with code of your own. Pass: every one agrees. Report any rule you had to add to make it agree.
- **R7. The real query runs at once, and only its answer waits.** (B3; Design 2) Pass: the engine is asked when the worker takes the message up, in the order sent; the answer's contents are those of
  the real query; message and answer are copied, so that a change made by one side later is not seen by the other. Show the last by changing an object after it was sent.
- **R8. The answer has the shape `race-worker.js` posts.** (B3, "The answer"; Design 2, "The reply's `took` field") Pass: `{ id, result, sample, took }` or `{ id, error, sample, took }`; `took` is the service time and the heat graph's next flush
  sees it; a record's `result.calls` holds the drawn times. Compare with `src/relate/race-worker.js` field by field, and with real answers in a page's recording.
  On a page `took` is the engine's own time (`engine.spent()`), not `ended - began`: see Q12.
- **R9. A failed engine posts `{ failed: true }`.** (B3, "If the Node engine fails") Find whether a test covers it. Either way make the engine fail in mid-heat, with a read, a record and a story in flight in turn. Pass: the client ends
  as in the game, the riders race on as the control, the heat ends and closing does not hang.
- **R10. Answers come between draws, in time order, one at a time.** (B3, "Between two draws") Pass: no answer inside a draw or between two of its ticks; the page reacts to one before the next comes; a message
  posted in reaction can be answered in the same gap.
- **R11. Order and transactions.** (B3, "Order") Pass: messages start in the order sent; an ordinary read sent during a transaction does not block the `commit` it waits for; the start exchange of the
  countdown completes at 1x and 4x. Make such a read stand in the queue and show the times.
- **R12. A timeout.** (B3, "A timeout"; Design 2, same) Pass: the query is not run (count the engine's calls); the text is `<statement>: query timed out after 8ms`; only `mind.turn` and `mind.turnAhead` can be stopped; the worker is held for the
  table's `stopped` time; a record is never stopped. Compare the text with the one the real engine gives.
- **R13. Page cost is charged per message.** (B3, "Page cost"; Design 2, same) Pass: each send and each receipt costs what the table says for that message, through `cost`; the scheduler skips a draw once they reach 2 ms since the last frame.
- **R14. Page busy time per draw** is a number, 0 by default, and no answer is handled while it lasts. (B3) Try 0, 12 and 20 ms.
- **R15. Loading costs nothing; delays start with the first draw of the countdown.** (B3, "Loading"; Design 2, same) Show clock, draw and tick of the first message that costs time.
- **R16. The watchdog compares simulated times and only re-arms.** (B3, "The watchdog"; Design 2, first property) Run a slow heat with the real timer shortened in the scratch copy. Shorten only the delay given to `setTimeout` inside `watch()`
  (for example `delay / 1000`). Leave `RESPONSE_MS` alone: it is also the length of the simulated deadline, so with a shorter one slow answers would really pass it and the engine would stop. Show that the timer fired during the heat. Pass: nothing changes, unless the worker never answers.
- **R17. The rank.** (B3, "Which time an answer takes"; Design 2, "The draw") Pass: it comes from a hash of heat seed, rider, tick (the draw during the countdown), statement and attempt; no random stream and no running message number; the handle is not
  in it; messages of no rider use the operation; all parts of a record share one rank. **Show the purpose:** race on and off arms on one seed and compare the ranks and times of every message with the same key in both. Then add one extra message to one arm and show that every message with the same key keeps its drawn times (`took`, transit, `send`, `receive`). Its `began` and `handled` may move, because it can wait behind the extra one, and a rider that lost a draw asks at another tick, which is another key.
  Several messages of one name can share a key, such as the `commit`s of one draw of the countdown, which belong to no rider. Count the messages of a heat that share their key with another, by name, and say whether their equal ranks could change a heat.
- **R18. The table of times is an object of functions, documented for piece C, and an unknown statement stops the run with its name.** (B3, "The table of times"; Design 2, same) Try an unknown statement as a call, inside a record, and in the exchange.
  (The design's refusal of a statement whose text has changed belongs to piece C.)

### The `device` option

- **R19. Without `device`, `runMindHeat` does what it did,** for `'unpaced'`, `'60'` and `'30'`. (B3, first bullet) At BASE and HEAD, seeds 24071 to 24074, both rule sets, two courses, all three pacings: equal intents, events, splits, finishes and counts. A paced heat without a device
  may read the real clock, so give both sides an engine with a clock of your own (`mindEngine({ now })`; see "on simulated time a paced heat repeats exactly" in `tests/mind-record.test.js`).
- **R20. With `device`, the game's budgets and the ticks of the table.** (B3, the table; Design 2, "Ticks as in the game") Pass: 2 ticks of 1/120 s at `'60'` and 3 of 1/90 s at `'30'` through T's loop; 1 of 1/60 s in today's order when `'unpaced'`; 2 ms and 1 ms budgets even if the caller passes others. Count them in the heat.
- **R21. The control of a cell gets the same tick.** (B3) Pass: `deviceTick(fps)` as `dt` of `runHeat` steps the control as the mind's heat is stepped. Compare the clock after every tick.
- **R22. Each heat starts clean, and the world can stay outside.** (B3, "Start clean"; Design 2, "One engine, many heats") Pass: new clock, queue, host and client for each heat; no message goes to the world's graph; a world without `hazards` is refused. Then see Q5.
- **R23. Opening and closing deliver too.** (B3) Pass: `openMinds`, `field.close()` and the heat graph's close end, also after a silent worker, an error thrown in mid-heat and a heat stopped by `limit`.
- **R24. The heat graph and the storyteller run in each draw, after `frame()`, as `tellStory` in `src/main.js` does.** (B3, "Other traffic"; Design 2, same) Pass: both use a view with a player and the heat has none before and after; `stories.attach(session.ask)` is reached, so story messages are sent; `stories: false` leaves both out.
- **R25. All eight riders think until the last one finishes.** (B3) Pass: turns go on after the rider that the view names as player has finished.
- **R26. The other options keep working:** `each`, `onOpen`, `limit`, `brains`, `perRider`, `trunks`, `entry`, `knows`, `rate`, `lines`, `world: null`, `luck`, `learning`. (B3) Race each once with a device and show its effect. An option that is accepted and does nothing is a finding.
  For the rest (`map`, `teach`, `history`, `lattice`, `event`, `routes`, `payoffs`, `trials`, `hazards`, `veto`, `start`, `penalties`, `format`, `wait`, `budgetMs`) read that they reach `openMinds` or `Heat` with a device as without one, or that the comment says they do nothing. Say which of them send a statement the hand-set times lack, so that the heat stops (R18).

### Traces

- **R27. It writes the trace of the heat it races,** `took` included, in T's format. (B3, "Traces"; Design 2, "It writes a trace") Pass: `checkTrace` takes it, and each entry agrees with `device.messages`.
- **R28. It replays a trace.** (B3; Design 2, "Proof 1") Pass: the recorded length and ticks of each draw (3 and 4 mixed, more if there are); two and five turns a second; each answer in its gap and place; the recorded error in place of the query; the recorded `took` and page costs; a message the trace does
  not expect is an error that names it. Then see Q4.

### The proofs

- **R29. Proof 1a.** (B4; Design 5, first test) Row a. Compare intents, events, splits, finish time and score of every rider, and the counts of turns, late, missed and records. Pass: 24 of 24 pairs equal. Then see Q1.
- **R30. Proof 1b.** (B4) Row b. Build the instant side yourself from `openMinds` with `budgetMs` and `callMs` `Infinity` and `await field.settle()` after each draw. Pass: 16 of 16 equal, and again with heat graph and stories on the zero-delay side.
- **R31. The trap at the Go.** (B4, "A trap") Race T's loop at 1 tick of 1/60 s with the instant engine against today's unpaced heat on four seeds. Say if they are equal and where they first differ. Either result is fine. Later: does the report say the same?
- **R32. Proof 2, the tape.** (B5, 2; Design 5) From row c: heats with late turns replay from `heat.intents` with `tapedMinds` at the same step and Relate absent. Then see Q6.
- **R33. Proof 3, silence.** (B5, 3; Design 5) Row d. Then see Q6.
- **R34. Proof 4, the same heat twice under load.** (B5, 4; Design 5) Then see Q5.
- **R35. Proof 5, second on an engine against first on a fresh one.** (B5, 5; Design 5) Then see Q5.
- **R36. Proof 6, the rules of a slow turn,** all four. (B5, 6; Design 5, tests 2 to 4) Then see Q3.
- **R37. Proof 7, a heat replays from the trace it wrote;** with one answer moved a draw later it does not, and the first difference is named. (B5, 7; Design 5) Do it on row c, moving answers of your own choice: a read, a record, a story, a heat graph write.
- **R38. Proof 8, a slow heat with heat graph and storyteller ends with no player.** (B5, 8; Design 5) Row c.
- **R39. Proof 9, nothing old moved.** (B5, 9) See part 7. Pass: the listed test files pass, and `compare.mjs` prints the same at BASE and HEAD.
- **R40. Each proof has a short form in the tests,** in under about 60 s for `tests/slow-worker.test.js`, and its time is reported. (B5) List proof by proof the test that holds it and what it leaves out. Then see Q11. Later: does the report say so?
- **R41. The hand-off checks.** (B5, end) See part 7.

### The experiment and the report

- **R42. The experiment was raced as section 6 asks.** (B6) From the reports, later: commit, arms, options, seeds, number of heats, the reading rule fixed beforehand, each rule set alone, the outcomes that go the wrong way, and each figure asked for under "What to measure". Say which commit each table is from, and whether a
  later change could move it. Name what is missing.
- **R43. The hand-set times are those of the brief.** (B6, the table) Before the reports: print the median and 95th percentile of every name in `DEVICES['1x']` and `['4x']` (ranks 0.5 and 0.95), the transit, costs and timeout rates, and compare with the table line by line. List the names with a value the brief does not give.
- **R44. The reports hold what section 7 of `pace-b.md` asks.** (B7) Later. Check the notes for pieces A, C and D against HEAD: every name exists, every example runs, every place a figure is read from is right. A later report corrects some lines of the first: a wrong line that somebody would still follow is a finding.
- **R45. What was added beyond the brief** does what its comment says: `device.draws`, `mixedDraws`, `runDrawnHeat`, the seed check, the refusal in `start()`, reading traces of format 1. For `mixedDraws` compare the pattern of long and short draws with a page's recording, not only their share. Does the control through `runDrawnHeat` get the same draws as the mind?

## 4. Claims to reproduce

The numbered claims are in `pace-b-verify-claims.md`. Open it together with the reports, not before. If it is not on the branch, say so and take the claims from the reports. For each: reproduced, differs, contradicted or not tried, with your figure, commit and heats.
A tooling heat repeats exactly, so a figure on tuning seeds 1 to 3 must agree to the digit. What rests on other tuning seeds you test on your own block: say "tested on other seeds". If no row holds the arm a claim needs, write "not tried". Do not race new arms on 24081 to 24130 after the reports are open. Times are never expected to agree.

## 5. Questions to answer by experiment

- **Q1. With no delay, is the heat the unpaced heat?** Rows a and b. What is compared, what does the comparison leave out (the counts of skipped draws, scores, the course a rider took between events, what the minds wrote)? Look further than the lists: digest every rider on every tick with `frozenWatch` of
  `scripts/relate/frozen-policies.mjs`, and compare what each side asked its engine. Does the `outcome()` of the test drop a field that differs?
- **Q2. What is real and what is simulated?** Make a table: queue, transit, timeout, retry, lateness, one turn at a time, joining and dropping of records, the 2 ms budget, the waiting of work on a graph with an open transaction, `took`. For each: the game's code or the tool's. Show it by planting a change in the shipped
  code of the scratch copy and seeing the tooling heat change: in `race-client.js` (an answer resolved with null, a cost doubled), in `race-host.js` (a record that drops its last entry), in `minds.js` (no retry, `LAG` 6 in place of 12, four waiting records in place of three). A change that the tooling heat does not show is a finding.
  What of `src/relate/race-worker.js` is written again in the tool, and does it agree?
- **Q3. The cases of a slow device.** First with times set by hand, read from the heat's own records and not from the test: (i) an answer handled after tick 12 takes effect on the first tick after it, never on the same tick or two later; (ii) one timeout is retried once, at once, and two make a missed turn with no intent and no record;
  (iii) a failed record joins the next, and once more than three wait the oldest is dropped, its observations counted and its strikes passed on; (iv) work queued ahead costs a rider one draw, not two, also when more work comes in that draw. Try the edges: an answer that arrives exactly at a draw, a read stopped in the draw in which its rider finishes, a late
  answer that crosses the Go. Show also that two riders cannot be late in one gap: `frame()` in `minds.js` starts no turn while another rider's decision is open. Then find each case that occurs in the recordings e3 to e8, by message number and draw, and show that the replay has it at the same draw. Say which cases no recording holds.
- **Q4. What does a replay prove?** Replay all of row e and compare with your own code: messages, intents, events, splits, finishes, counts. List what a replay checks and what it only copies from the trace. Then damage or change the recording, one thing at a time: a draw dropped, its length or ticks changed; a message dropped, doubled, its digest changed; an answer
  moved a gap, two answers of a gap swapped, an answer dropped; an error removed, then added; `took` and page costs changed; the file cut at draw 600, with its lists cut to match and without; options, commit and engine changed. And replay the good file on wrong inputs: another rate of turns, `knows: 'none'`, another difficulty, fewer riders, no lines, no world, `stories: false`,
  another `fps`, another seed. For each: refused, stopped with a name, reported by `compareTraces`, or **"equal"**. What does the caller see when a heat ends before its riders finish because the trace ended? Which "equal" could mislead piece C or D?
- **Q5. Is a heat the same every time?** Take row c with `DEVICES['4x']` and compare whole traces, `reached`, `began`, `ended`, `took` and costs included: twice in one process; with more busy threads than cores; raced second on an engine after a different heat and first on a fresh one; four at once in worker threads. Search the five files and what they import for `Date`,
  `performance.now`, `Math.random` and timers, then race a heat with `Date.now`, `performance.now` and `Math.random` replaced by functions that jump about (before anything is imported), and one with an `engine.call` that really takes 5 ms on a timer. The code gives a message one turn of the event loop to end: if the engine needs longer, is that noticed, or is the heat silently another?
- **Q6. Tapes and silence.** The tape: row c, both step lengths, in a second process that cannot load Relate (the script in step 6 of `verify.md`, with the heat's own step and a `device`); also one heat raced with `mixedDraws`, replayed through the same draws. It needs late and missed turns in it: count them. Silence: row d, by `frozenWatch`, against v2 and v3, no answer at all and every
  read answered with null; then a third kind of your own (every read an error, or every record an error with no read answered). Show that the riders had minds and that turns were begun.
- **Q7. The one edit in shipped code.** Read the diff of `race-client.js` line by line. With the argument absent, is anything different: order of the two clock reads, what `observe` is given, `pageTime()`, `spent()`, the watchdog, the cost of a message? Build BASE and HEAD and compare every file of `dist/`: after replacing the hash in each file name, both in names and in contents, only the chunk of the
  client may differ, and `dist/sw.js`. That file must differ: its `BUILD_ID` is a hash over the names and contents of the files it lists, and its list holds the hashed names. The client's chunk is not in the list, but the entry chunk is, and it names the client's (`workerSource` in `scripts/release.mjs`, `lazyAsset` beside it). Set `BUILD_ID` aside, replace the hashes in the names of the list and sort it, then compare the rest. How many bytes did it grow? `Glacier-Rush.html` must be the same file at both, and hold nothing of the client: show that a text that survives in the chunk (for example `readSnapshot`) is found in `dist/assets/relate/` and not there. Which test in `tests/distribution.test.js` would notice? Then the running game: the frame test of part 7.
- **Q8. Can a held-out seed be raced?** **Race none.** First, in the same process and from the same checkout as the runner (each worker thread has its own copy): `const { Heat } = await import(root + 'src/heat.js'); Heat.prototype.update = () => { throw new Error('stepped') }`. Show on seed 24075, with no `limit`, that each way
  of racing you will try throws it. Pass entries of an allowed seed, and `limit: 0` where it is taken. `limit: 0` alone is not enough: a replay runs over the draws of its trace whatever the limit, and `simulateMinds` takes none. An outcome of "stepped" or "heat unfinished after 0 s" means that the seed went through. Try at least: `runMindHeat` with a `device` (every key of it, among them `heldOut`), `runDrawnHeat`, the seed as text, as `NaN`, missing; a trace that names such a seed; `slowWorker` called straight with a `Heat` of its own; entries built
  from a held-out seed with an allowed seed beside them; `runHeat` with `dt: deviceTick('30')`, which is the control of a device cell; `heatSetup` with a pursuit start (read only: it races seed + 100000 by itself); `simulateMinds`; any environment variable. For each: refused, or goes through. For what goes through say whether a device run needs it. Then: does a run **without** a device still take any seed, as the repository's
  own tests and the registered comparisons need? Name the tests.
- **Q9. Can the tests pass while the simulated worker does nothing?** Plant these in the scratch copy, one at a time, and run `tests/slow-worker.test.js` and `tests/race-client.test.js`. You may use three or four scratch copies side by side, one fault in each. For each name the test that fails, or say "survived":
  - every delay ignored; only transit ignored; only the queue ignored (each message starts as it arrives);
  - the answers of a gap handed over in the wrong order; an answer handled inside a draw; one handled a draw late;
  - a timeout that never fires; the stopped query run all the same; a retry that is not counted; a third attempt;
  - a record never dropped; one dropped without its strikes;
  - a replay that ignores the recorded gap and place and uses the clock; one that ignores the recorded `took`, the page costs, the errors; one that does not check the messages;
  - the `device` option silently off; its `times` ignored; the ticks of `'30'` used for `'60'`; `stories` always false;
  - the rank always 0.5; the rank from a running number; the seed left out of the key.

  Then, by hand, what the tool does with a device given wrongly: `device: DEVICES['4x']`, `{ time: … }`, `{}`, `true`, a misspelt key, no `fps`, `fps` as a number, `device` passed to `simulateMinds`. If any of them races a heat without delay and without a word, piece D could report a slow column that never was slow. Grade that.
- **Q10. The on-against-off rule.** Row f. Rising Wolf, seeds 24081 to 24130, rules 2 and 3, `fps: '30'`. Arms: `knows` left at its default (on) and `knows: 'none'` (off, a value of `KNOWS` in `src/relate/minds.js`), each with `DEVICES['1x']` and `DEVICES['4x']`: 400 heats. The control on `runHeat` with `dt: deviceTick('30')`, `v2` under rules 2 and `v3` under rules 3: 100 more. Use your own
  script: `compare.mjs` cannot pass a device, and its `--ablate trunks` needs `--candidate on`. Share the seeds over threads with an engine each. A heat takes about 6 s alone (claimed), so this should fit in half an hour on four cores. Time five heats on seed 24075 first; if row f would take over an hour, take fewer seeds, from 24081 up, the same in every arm, **before** you look at any result.
  - **Keep what the claims need,** since the row is raced once and before you open them. For every heat write to a scratch file: `heat.events`, `heat.intents`, `heat.splits`, the finishes, `field.stats`; of each entry of `device.messages` the fields `op`, `name`, `rider`, `tick`, `draw`, `attempt`, `sent`, `handled`, `handledTick`, `took`, `error`, `strikes`;
    and, through `each`, every rider's distance down the course at the tick a hold of its begins and at the tick of each strike at a tree. Try it on the five heats of seed 24075. The turn timing that section 6 of `pace-b.md` asks for is worked out from these later. It explains outcomes and is no evidence of an effect.
  - Show that the arms are what they say: `mind.recordStrike` is sent in on and never in off, and the ticks, times and draws are the same. `mind.recordStrike` shows as a non-empty `strikes` of a `record`; to see the statement itself, wrap the table's `service()`.
  - Falls (events of kind `fall`), falls at a tree (`cause` `tree`), overtakes a kilometre (events of kind `overtake` of the heat, divided by `Number(course.km)`, as `compare.mjs` does), mean finish time. On minus off for each seed, for each rule set and for the mean of both, at 1x, at 4x, and 4x against 1x. A 95% t interval over seeds with your own code. With 50 seeds an interval is about 1.4 times as wide as with 100.
  - **Position.** When all eight riders share an arm, the mean position cannot move. So race 100 more: seeds 24081 to 24105, both rule sets, 4x, half the field on and half off through `perRider`, then the halves swapped (`splitSwitches` in `scripts/relate/split-field.mjs`). Compare the mean position, falls and finish time of on and off riders, one figure for each seed.
  - Write down before the race what would contradict "learning about trees saves falls at 4x". A count of turns, holds or intents is no evidence. These are hand-set times: say what the result does not show.
  - **Extra, only if time is left, after row f and before the reports are open.** Row f has draws of 3 ticks only, and a page at 30 mixes 3 and 4 (claimed; your recordings show it). Race the 4x arms, on and off, and the control again with `draws: mixedDraws(0.37)` (the share the tests use), the control by `runDrawnHeat` with the same draws: seeds 24081 to 24130, both rule sets, 300 heats. Same figures, same way of reading. Report it as extra, beside row f and never pooled with it.
- **Q11. What do the tests cost?** Time `tests/slow-worker.test.js` alone three times, plain and once under coverage (`COVERAGE_FILES=tests/slow-worker.test.js pnpm test:coverage` in the scratch copy). `scripts/test-shards.mjs` lists files over 5 s: find whether it names this one, and whether it must. In the scratch copy give it your seconds, scaled by a listed file you time as well, and run
  `tests/test-shards.test.js`. What would happen on GitHub without the entry, and what with it? Could the file be made shorter without losing a proof?
- **Q12. Is the model of time right where a replay cannot say?** A replay is told when each answer was handled, so its queue and clock decide nothing: confirm that by reading. Then test the model apart from it. From the recordings e3, e5 and e7, with your own code: take each message's recorded sent time (the `.measure.json` beside the trace has it), a transit and its recorded time at the worker (`ended - began`, not `took`), put them through the four lines
  of R6, and compare began, ended and the gap of the answer with what the page recorded. `reached` in a page's trace is not measured: `arrivals()` in `tests/browser/pace-harness.js` works it out, so do not compare with it. Take the transit to the worker only from messages that found it free
  (`idle` in the measure), and the way back from answers that found the page free (`free` there). How many answers land in another gap, and how many turns change between on time and late? When inside a draw does a message leave on the page, and when in the simulated worker, at `busyMs` 0 and above? Does the page's own cost of a message delay later answers in one and not in the other? Last, build a table from the quantiles of e3 (key it by the statement for a `call` and by `op` for the rest), race its two heats
  through it and through each page's own draws (`device: { times, draws: (i) => t.draws[i] ?? { dt: 1 / 30, ticks: 3 } }`, `t` being that heat's trace), so that only the times differ: with 3 ticks a draw always, twelve ticks take 133 ms, with 4 they take 100. Take the table's times from `ended - began`, which holds the worker; for a record give what its `calls` do not explain to `recordFixed`. Then compare turns per rider per second, late turns, retries, the median and 95th percentile of the decision's answer. This is a first look, not proof 3 of the design, which piece C owes. Name each difference that could change a heat.
  **Two times that the simulated worker makes one.** For each op compare the recorded `took` with `ended - began`, leaving out messages that were open beside another (`shared` in the measure). On a page the first is the time inside the engine; the second also holds unpacking the message, waiting and the host's own work. The queue rests on the second. The heat graph's next flush waits by the first (`heat-session.js`, through `elapsed()`
  of the client). The table has one time for both. How far are they apart, median and 95th percentile? Would the flush wait another number of draws, and so send other messages? Which of the two must piece C put in the table, or does the table need both?
- **Q13. Are the records fit for piece D?** `device.messages` is where the columns will be read from. Check each field its comment names, in a raced heat **and in a replay**: `attempt`, `tick`, `draw`, `took`, `send`, `handledTick`, `strikes`, `error`. Can a rider's next first read be marked as a second attempt? Work out late, missed and retried turns from them alone and compare with `field.stats`.

## 6. Faults to plant

One at a time in a scratch copy, first with the tests green there. Q9 covers the worker itself; here each new test must be seen to fail for the fault it names. When none fails, prove that the changed line ran.

These are many faults, and the new test file takes over a minute (claimed). So you may use three or four scratch copies side by side, each with one fault: the new tests run on simulated time. You may first run
only the named test with `--test-name-pattern`, and the whole file when that stays green. Check that the pattern matched: one test must have run. Some titles hold a typographic apostrophe, so use a part of the title without one. A test of
`tests/race-client.test.js` has failed by timing alone (claimed by piece T): if a failing test has nothing to do with your fault, run it again with nothing beside it before you count the fault as caught.

With Q9 there are about 70 faults, too many to plant by hand. Write them as a list (file, text to replace, new text, test expected to fail) and let a script plant one, check that the old text stood there exactly once, run the test, write down the result and put the file back. If time is short, do Q9 first, then items 5, 7 to 11, 13 and 15 below, then your own, then the rest. List what you did not plant.

1. "the client reads its clock and its page costs…": `now` read once at the start; `cost` called and its result thrown away; the directions swapped; no `name` when only `cost` is given; what `observe` gets left at the measured value.
2. "the client counts its deadline…": the deadline taken from `performance.now`; the watchdog never re-armed.
3. "without a delay the simulated worker races the unpaced heat": 1 ms of service in `NO_DELAY`; `frame()` moved after the tick in the unpaced branch; both sides raced without a device.
4. "without a delay the game's loop races as with an instant engine": 3 ticks made 2; the story told before `frame()`; the heat graph opened on the heat and not on the view.
5. "a slow heat with late turns repeats, replays…": each assertion in turn. Does it notice a difference in `took` or `reached` between the two heats? What if both heats go wrong in the same way? Is the moved answer always one that matters?
6. "silent minds race exactly as their control": a mind that takes up one intent; the control at 1/60 s; the field without minds.
7. "a slow read is late…": the effect a tick later; `stats.late` counted twice. How wide is the band the test allows for the count, and what can hide in it?
8. "a stopped read is sent again once…": a retry in the next draw; the wrong rider marked as second attempt.
9. "a record that fails joins the next…": five kept in place of three; observations not counted.
10. "work queued ahead…": a second draw lost to the queue for one rider in ten.
11. "messages cost the page…": the send cost of one message given to the next; the receive cost never charged.
12. "draws of two lengths…": the control given flat draws; the seed left out of the choice.
13. "no answer comes while a draw keeps the page busy…": `busyMs` ignored; two services overlapping by 1 ms.
14. "the race starts only once…": the refusal taken out; loading messages written into the trace.
15. "a held-out seed is refused…": each of the two calls of the check taken out; the limit raised by one. Put the throwing `Heat` of Q8 in first, by a small preload file outside the checkout (`NODE_OPTIONS=--import=<file>`), and run this test alone, so that no held-out seed can be raced once the refusal is gone.
16. "what a table or a device lacks…": each refusal taken out in turn.
17. "a rank depends on its key alone…": the 95th percentile put at 2 standard deviations; the scale applied to timeout rates.

Add at least three faults of your own. A fault that survives and could change a heat or a figure that piece C or D takes is a finding.

## 7. What must not change, and how to show it

- **The frozen policies.** `git diff --stat BASE HEAD -- src/rivals` prints nothing. `node scripts/relate/frozen-policies.mjs --compare <scratch>/base <your checkout> --jobs 4` (it exists at HEAD). Pass: 0 heats differ.
- **Golden heats and the list of proof 9.** `node --test tests/golden-heats.test.js tests/golden-trace.test.js tests/heat.test.js tests/rival-policy.test.js tests/race-client.test.js tests/mind-loop.test.js tests/mind-trees.test.js
  tests/mind-record.test.js tests/intent.test.js tests/holds.test.js`. Say how many tests ran at BASE and at HEAD.
- **`compare.mjs` against BASE,** in both copies, equal output: `node scripts/relate/compare.mjs --courses rising-wolf,logan-pass --seed-start 24071 --seeds 4 --rules 2 --fps unpaced --json`, again with `--rules 3`, and both again with `--fps 30`. At 30 without a device the tool may read the real clock: if the outputs differ, run BASE against BASE before you call it a fault.
- **The built game.** `pnpm build` and `pnpm offline` at BASE and HEAD (Q7), `pnpm size`, `node --test tests/distribution.test.js`. A shipped file changed, so also `THROTTLE=1 pnpm test:frames` and `THROTTLE=4 SLOW_RACE_WORKER=1 pnpm test:frames` after `pnpm build`. On GitHub these two took about 6 and 31 minutes (claimed), so they come last (part 9). If one fails, run it at BASE too and report both.
- `pnpm format:check`.
- **`pnpm test` as one command,** idle machine: tests, passed, failed, skipped, todo and time. Never `--test-force-exit`. A failure is reported, not run again until it passes.
- **The rules of the lane.** No Cypher outside `src/relate/statements/`; the new module imports the engine only through `scripts/relate/engine.mjs`; no message of one rider's graph carries rows read from another's that the game's own code would not send.
- **No test loosened.** Read every line the diff takes away, and `git log -p` of the new test file: a limit, a count or a heat that a later commit weakened is a finding.

## 8. Grades

- **Blocker:** anything that would make a later piece rest on a simulated worker that differs from the real one in a way that changes a heat; a heat that does not repeat; a replay that says "equal" of something that is not; a test that passes while it checks nothing; a loosened, skipped or deleted test; any change in the shipped game's behaviour, or in a comparison
  without a device; a held-out seed that a device run can race; a false statement in code, comment or report about what was simulated or measured.
- **Should fix:** a real defect that changes no heat a later piece races today: a wrong input accepted without a word, a record field that is wrong in a case nobody reads yet, a requirement not built and not admitted, a survivor among the planted faults that could matter.
- **Note:** worth knowing, no change needed before pieces C and D build on this.

If a wrong input leads to a mislabelled column in piece D's natural use, say so and weigh it as a blocker. A fault the builder disclosed keeps its grade; say that it was disclosed. A fault in piece A, in piece T or in a brief goes under its own heading and does not count against piece B.

## 9. Order of work, if time runs short

**Plan for about six hours.** That is an estimate, not a measurement. Known long runs: `pnpm test` about 25 minutes, the two frame tests about 6 and 31, the page heats about 30, row f about 30 (all claimed), and the planted faults, more than an hour if run one after another. Work in this order:

1. Your own view of the code, written down.
2. R1 to R4 and Q7 without its frame test; the cheap checks of part 7: frozen policies, the test list of proof 9 and `compare.mjs` (R39), the build, `pnpm size`, `tests/distribution.test.js`, `pnpm format:check`, the rules of the lane, no test loosened.
3. Rows a, b and d with Q1.
4. Row c with R6, Q3 (first half), Q5, Q6.
5. Q9, then Q8.
6. Row e with its replays, Q4, the rest of Q3, and Q12.
7. Row f with Q10, without its extra.
8. Q13, Q2, then R7 to R28, R43 and R45 as far as they are not shown yet.
9. Part 6.
10. `pnpm test`, then Q11. If time is left, the extra of Q10.
11. **Now open** the four reports and `pace-b-verify-claims.md`, and do part 4, R42, R44 and the last sentences of R31 and R40.
12. The two frame tests.

What to drop first is in part 2. If time is nearly gone, do step 11 earlier, but never before rows a to f are recorded or closed, and say what was still undone. Keep time for the report.

**A row that cannot be recorded.** If row e, or another row, cannot be recorded after an honest try, write down what you tried and what failed. The row then counts as closed. List what rests on it as not verified, and go on. The same holds for a row you dropped. A closed row stays closed: do not record it after you have opened the reports and call it independent.

Page recordings, frame tests, `pnpm test` and Q11 are timed: run each with nothing beside it. Tooling heats on simulated time may share the machine with each other.

## 10. Your report

At most 24,000 characters, in the form of `verify.md`:

1. The verdict line first: pass, pass with findings, or fail. Then HEAD, BASE, machine, Node, browser version and binary, and at most six lines. One of them answers: **may pieces C and D rest on this worker as it stands?**
2. Requirements R1 to R45: number, grade, how shown. One short line for each that holds; words only where one does not.
3. Findings with an id, the grade, file and line at HEAD, one command or short script that shows it, and the smallest fix. If there is no blocker, what you tried that could have found one.
4. Q1 to Q13, two to four lines each. For Q10 a table: arm, falls, overtakes a kilometre, finish time, on minus off with its interval, seeds, commit.
5. Claims: number, claimed, yours, verdict.
6. Planted faults: survivors first, then the caught ones in one line each.
7. What must not change: command and result.
8. Not verified. Seeds raced. The empty `git status --short`.
9. For the orchestrator: faults of a brief, faults that lie in piece A or piece T, what pieces C and D must know before they use this.

Mark every figure as run by you, read, or inferred. Your recordings and scripts stay on your machine, so what matters in them must be in the report.
