# Job: verify work 2, piece A, part 1 (the page that keeps real time)

Read `common.md`, `verify.md`, `work2-design.md` and `pace-a.md` first, then this. You are the
**independent verifier**. You did not write this code. `verify.md` is your role brief; where it and
this file differ, this file wins. Files named without a folder lie beside this one on the briefs branch.

**When to open the builder's results.** Six files on the briefs branch hold them: `pace-a-report.md` to
`pace-a-report-5.md`, and `pace-a-verify-claims.md`, the list of claims C1 to C24 for part 4. Leave all six
closed until part 9 says "open". Before that, your own view of the code (step 1 of `verify.md`) must be
written down, rows a to c recorded and their figures worked out. Four things need the reports and wait until
then: R37, R39, R41 and the last sentence of R15. A figure marked **claimed** in this file is something to
test, not something to expect.

## 1. What the piece is for

- Minds are judged in Node, where an answer from the race worker takes no time. Work 2 puts a real
  device's delays into that comparison. Piece A is the page those delays are measured on. It draws no
  scene, so that it can keep real time, and it records each message, its times, each turn and each record.
- Piece C will turn such recordings into the committed file of times. Every slow column then rests on
  it. **So the question behind this job is: are the times, counts and shares right, and would the test
  notice if they were not?**
- Decision 18 (issue #430): two marks are judged on this page at four times slowdown, at two and at
  five turns a second: late turns under 2% over at least 150 turns, and at least 90% of the finished
  turns with something to record committing all of it.
- Decision 17: falls and overtakes are judged at 60 and 30 draws a second at normal speed, with a
  slow-device column reported. Those columns will use this page's times.

**Not in scope.** Part 2 of `pace-a.md` (proofs 1 and 2, which need the simulated worker) is not built.
Do not grade it, but see R39. Pieces B, C, D1 and D2 are others' work. Piece T is checked by another
verifier.

No feature of a mind changed here, so there is nothing to race on against off for falls or overtakes.
In its place you make your own recordings on fresh seeds, compare 1x with 4x and 6x on the same seeds,
and check the page's figures with instruments of your own (Q1 to Q6).

## 2. Fixed facts

- **HEAD:** `d2f22e0a5d4a827bab5586e5b53998d8744769c8` on `claude/relate-pace-a`.
- **BASE:** `f42f4167358990bf52c5e72428805b16c1ea652a`, the head of piece T (`claude/relate-pace-t2`),
  merged into this branch. T passed its verifier at this commit with findings, and a third round of
  fixes is under way. It brings format number 3 and refuses a message moved to another draw, which is accepted
  today: do not report that one as new. Check A's diff only. If a fault you
  meet lies in T's code, say so and report it apart.
- The builder calls another commit BASE (`42adbcc`, the older head of T). Its 38 main heats were
  recorded at `54f5db5` (claimed), before T's two later merges. So those figures are not HEAD's.
- **The diff BASE to HEAD is five files in `tests/browser/`:** `pace-harness.js`, `pace-worker.js`,
  `pace.html`, `pace.spec.js`, `race-worker-cpu.js`. Nothing under `src/` or `tests/fixtures` may differ.
- **Settings the test reads at HEAD:** `THROTTLE`, `DRAWS`, `TURNS`, `RULES`, `COURSES`, `SEEDS`,
  `RACE_SECONDS`, `PACE_OUT`, `SLOW_RACE_WORKER`.
- **Your seeds:** 23951 to 24010, mass starts only. Tuning seeds 1 to 3 only to repeat a run of the
  reports, and for the smoke heat, which races seed 1. The lane now holds out seeds from 500001 up; the rule for you stays "never 100001 or above".

| Your seeds | Use |
| --- | --- |
| 23951 to 23953 | the main recordings below; a row with fewer heats takes the first ones |
| 23961 | the same heat recorded again and again (Q5) |
| 23971 to 23980 | planted faults and short heats |
| the rest | anything you did not foresee; say what you used |

**The main recordings.** Whole heats at HEAD, one row at a time, nothing else running, `PACE_OUT` in your
scratch folder, one folder for each row. A heat takes 2.0 to 2.6 minutes (claimed), so the 30 heats take about 70. Run
each row in the background with a log.

| Row | Slowdown | Draws | Turns/s | Rules | Courses | Heats |
| --- | --- | --- | --- | --- | --- | --- |
| a | 4x | 30 | 5 | 3 | Rising Wolf, Logan Pass | 3 each |
| b | 4x | 30 | 2 | 3 | Rising Wolf | 3 |
| c | 1x | 30 | 5 | 3 | Rising Wolf, Logan Pass | 2 each |
| d | 1x | 60 | 5 | 3 | Rising Wolf, Logan Pass | 2 each |
| e | 4x | 60 | 5 and 2 | 3 | Rising Wolf | 2 for each rate |
| f | 6x | 30 | 5 | 3 | Rising Wolf, Logan Pass | 2 each |
| g | 1x | 60 | 2 | 3 | Rising Wolf | 1 |
| h | 1x, `SLOW_RACE_WORKER=1` | 30 | 5 | 3 | Rising Wolf | 1 |
| i | 1x, 4x, 6x | 30 | 5 | 2 | Rising Wolf | 1 each |

If time runs short, drop rows in this order: i, h, f, e, d. Keep a, b, c and g. Say what you dropped. For example, row a:

```sh
THROTTLE=4 DRAWS=30 TURNS=5 RULES=3 COURSES=rising-wolf,logan-pass SEEDS=23951,23952,23953 \
  PACE_OUT=<scratch>/a node --test tests/browser/pace.spec.js
```

**Work out every figure with your own script from the raw files,** not from what the test prints. Then
compare your figures with the printed ones: a difference is a finding.

**The browser.** Prefer the Chromium that the checkout's Playwright pins, if you can install it as
`common.md` says. The fixed facts of your prompt say what to know about the other one. Name the binary,
its version and its real command line. If you have both, record row b with each.
Both browser tests start Chromium without naming a file, so another build is not found by itself. If you cannot
install the pinned one, do not edit the tests. Point Playwright at the machine's browser from a small preload
file outside the checkout, which adds `executablePath` to `chromium.launch` (`NODE_OPTIONS=--import=<file>`).
That file cannot import `playwright` by name: load it with `createRequire` from the path of the checkout that runs the test.
Use it for browser runs only, never for `pnpm test`: it is claimed to make a test in `tests/poses.test.js` fail.

**The server.** `pace.spec.js` starts Vite on the fixed port 4193 and accepts any server that answers there, but the
recording names the commit of its own checkout. A server left over from a killed run in your scratch copy would
therefore serve the faulty code under a clean name. Before every run show that nothing listens on port 4193 (for
example `ss -ltn`), and after a killed run stop its Vite server. Never run two copies at once, except where Q7 asks for it.

**Write nothing into a checkout while its page runs.** The dev server watches the files and may reload the page.

## 3. Requirements

Grade each: built, built differently, not built, could not tell. "Pass" says what counts as met. The
source is a section of `pace-a.md`, or the design (`work2-design.md`).

### Files and limits

- **R1. Only the allowed edit of the shared file.** (Files) `git diff BASE HEAD -- tests/browser/race-worker-cpu.js`.
  Pass: it exports `raceFrame` and `calibrate`, hands back the calibration times, lets a caller pass a
  worker path, lets a caller switch off the look inside messages, and changes nothing else.
- **R2. Today's frame test behaves as before.** (Files: "Today's frame test must behave exactly as before";
  Part 1: measure) After `pnpm build`, run `THROTTLE=1 pnpm test:frames`,
  `THROTTLE=4 SLOW_RACE_WORKER=1 pnpm test:frames` and
  `RACE_SECONDS=20 THROTTLE=6 SLOW_RACE_WORKER=1 pnpm test:frames`. Pass: all three pass, and
  `frame-budget.spec.js` has no diff. If one fails, run it at BASE too and report both.
- **R3. Nothing on the "do not touch" list changed.** (Files) `git diff --stat BASE HEAD` lists the five
  files only. `git diff --stat BASE HEAD -- src scripts tests/fixtures package.json .github` prints nothing.
  List the open pull requests that change `tests/browser/race-worker-cpu.js`, as `common.md` says; #432 is known.

### The heat on the page

- **R4. The page builds the heat Node builds.** (The heat on the page) Eight cast riders, all with minds,
  `normal`, mass start, policy `mind`. Print the field, seeds, options and start of the page's heat and of
  `heatSetup` in Node, for one seed on two courses, rules 2 and 3. Pass: equal, and a pursuit is refused. Show
  the refusal by reading, or with a stubbed `fieldSetup`. Never build a pursuit with `heatSetup`: it races seed + 100000.
- **R5. Terrain, lines and world.** (same) Pass: `glacier.bin` through `unpack`, lines through `loadLines`,
  `openWorld(engine, course, {})` building the course graph and not opening the shipped pack. Show the last
  one by a run, for example by watching what the page fetches.
- **R6. The built default mind.** (same) `openMinds` is called as `openFieldMinds` in `src/main.js` calls it,
  with `callMs: FRAME_CALL_MS`, rate 2 or 5, `brains`, and no feature switch. Compare the two calls argument
  by argument. Show by a run that `TURNS=2` and `TURNS=5` reach the riders: count turns per rider per second.
- **R7. Heat graph and stories.** (same) Each draw runs them as `tellStory` in `main.js` does, on a view with
  a player, and the heat itself stays untouched. Pass: story and heat graph messages are in the recording, at
  the draws the game would send them, and `heat.player` stays empty.
- **R8. Opened before the first draw, countdown recorded.** (same; design, "Loading is not delayed") Pass: no
  loading message in the trace, the start exchange in it, the first draw at tick 0 with the full countdown.
- **R9. Raced to the last finish.** (The loop) Pass: every rider has a finish time in every whole heat.
- **R10. A fresh page and worker for every heat.** (The loop) Pass: a heat raced second in a run agrees with
  the same heat raced first, as well as Q5 allows. Show from the code or the browser that both are new.

### The loop

- **R11. T's loop, driven by `requestAnimationFrame`.** (The loop) On every callback at 60, every second at 30, in
  the game's order. Log frame, ticks and story for the countdown, the Go and the race, and compare with
  `stepRace` in `src/main.js`.
- **R12. Real time steps.** (The loop) `dt` is the time since the last draw from the callback's stamp, clamped to
  0.12 s, in `ceil(dt / SUBSTEP)` ticks, recorded unrounded. Recompute the ticks of every draw from its `dt`.
  Report the shares of draws with 3, 4 and more ticks.

### The worker and the messages

- **R13. The right worker in each case.** (The worker and the messages) 1x: a dedicated worker with
  `pace-worker.js` as its entry. 4x and 6x: the worker in a renderer of its own, slowed separately, with
  `--site-per-process`. No top-level `await`. The port has a `terminate`. Show from the running browser which
  process holds the worker.
- **R14. The game's own client.** (same) Pass: `connectRace(worker, observe)` with the page's own worker, no call of
  `raceEngine()`, no second race worker started.
- **R15. The recorder does not disturb what it measures.** (same) The client's handler reads `event.data` first.
  Nothing but a note of time and message happens inside `postMessage`. The digest is made where the client's
  timer has stopped. The worker takes the arrival time before its first read of `event.data`. Then see Q6. The report says
  what the recording costs a draw.
- **R16. The clocks are lined up.** (same) About 50 pings before the first draw and 50 after the last finish, answered
  by the wrapper, none during the heat, the offset from the fastest, with error bound and drift. Then see Q4.
- **R17. Waiting messages are marked.** (same) Transit comes only from messages that found the worker idle; the
  others have an estimated arrival, and the file says which is which. Recompute the mark from the raw times.
- **R18. The step of `performance.now()`** is measured on page and worker and reported. (same) Measure it yourself.

### What a recording holds

- **R19. One file per heat, accepted by T's own check, named after every setting.** (What a recording holds) Run
  `checkTrace` of `scripts/relate/turn-trace.mjs` on each of your files. Is there any setting that changes a heat and
  is not in the name? What happens when the same heat is recorded twice into one folder?
- **R20. The heat, draws and messages, field by field.** (same; design, "It writes a trace") Tick off every item of the bullets
  "The heat", "Each draw" and "Each message, in order" against one real file. Page cost must be per message, not per draw.
  For "The heat", compare each value with the setting you gave, with `git rev-parse HEAD` and with the installed engine package.
  Try one short recording from the scratch copy with an uncommitted change: does the file say so?
- **R21. The fields piece C needs.** (same, "For piece C") `sample`; the list `calls` of a record; for a stopped read: that
  it was stopped, first or second attempt, how long it held the worker; stopped attempts kept apart from good ones.
- **R22. The outcome, and no silent `null`.** (same) Intents, events, splits, finishes, and every count named there. An
  infinite number or `NaN` must be refused. Put one into the trace and one into the measure, and say what each does.
- **R23. What lies beside the trace.** (same) The second file ends in `.measure.json` and is keyed by message number. T's
  format is unchanged. Browser version, processor count and model, calibration of page and worker before and after
  slowing, the slowdown reached, date and clock figures are stored, for both kinds of worker.

### Real time, or no recording

- **R24. Refusal.** (Real time, or no recording; design, A, tests) More than 5% of draws over 1.5 times their length refuses
  the heat. The file is written with a name that says so, it is used for nothing, and the run fails. Two refused heats at
  the start of a row stop that row. Force this with a real run: `THROTTLE=30 RACE_SECONDS=20` with
  three of the seeds 23971 to 23980. Check the edges:
  exactly 5%, and a draw of exactly 50.0 ms at 30.
- **R25. Reported for every heat:** draw rate reached, share of long draws, longest draw, race seconds against wall
  seconds. (same) Check each against your own clock (Q1).

### Running it

- **R26. Settings, server, first load.** (Running it) A Vite dev server on a port no other test uses, the first load thrown
  away, settings from the environment, no recording in Git. What does the test do with a wrong value of each setting (a
  course that does not exist, `RULES=9`, `DRAWS=45`, `THROTTLE=0.5`, `TURNS=3`, `RACE_SECONDS=abc`, `SLOW_RACE_WORKER=yes`), and with a
  `PACE_OUT` inside the checkout (try that in the scratch copy only)? And with seed 100001: answer that by reading, or by
  running the check alone with the race replaced by a stub. Never start the page with it.
- **R27. Each file is written before any check on it runs.** (same) Make a check fail and show both files on disk.
- **R28. With no settings:** one smoke heat of about 20 race seconds at 1x, 30 draws, 5 turns a second, and it says so. Test 1
  compares the part that was raced. (same)
- **R29. `pnpm test` does not pick the file up.** (same) Read the pattern in `package.json` and the log.

### The marks

- **R30. The marks are the right ones.** (The marks) At 4x and 30 draws, pooled: `late / turns` under 0.02;
  `committed / (committed + failed)` at least 0.9; at least 150 finished turns; `empty` and `unread` left out and printed.
  Compare with the definitions in `frame-budget.spec.js`. Work out both shares yourself from rows a and b.
- **R31. Elsewhere the figures are printed and not asserted,** and 4x at 60 is reported beside 4x at 30. (same)
- **R32. The page's own cost.** Decision 18, as the lane quotes it, also names a page median under 3.5 ms and a 95th percentile
  under 7 ms at `THROTTLE=4`. `pace-a.md` does not ask for this, and the design leaves it with today's frame test. Find whether
  anything at HEAD judges it on this page. Then work out the page's Relate cost per draw from your 4x recordings, as close
  to the monitor of `frame-budget.spec.js` as the files allow, and the page's busy time per draw, median and 95th percentile
  of each. Say which of these the two limits can fairly be held against.

### Tests that need no other piece

- **R33. Test 1, the page builds Node's heat.** (Tests, 1) Node rebuilds the field, steps the recorded draws and replays the
  intents without Relate; events, splits and finishes must be equal, for every heat kept; a difference names the first event
  that departs. Write your own replay with `tapedMinds` and your own comparison, without `compareTraces`. Compare both
  sides after a trip through JSON. Run it on every heat.
- **R34. Test 2, the real-time check** refuses 6% long draws and accepts 4%. (Tests, 2)
- **R35. Test 3, the recording is complete.** (Tests, 3) Every message answered or named as open; counts agree with `field.stats`;
  each finished turn in exactly one of `committed`, `failed`, `empty`, `unread`; `worker` true; `failed` false; no page error.
  Find the line for each part, then see part 6.
- **R36. Test 4, the slowdown is real.** (Tests, 4) Page and worker each reached more than half the asked factor at 4x and 6x,
  and both are printed. Then see Q3.

### Measuring, handing over

- **R37. The table of 38 heats was raced as asked.** (Part 1: measure) From the reports: rows, heats, seeds 1 to 3 only,
  dropped rows. Say which commit each figure is from, and whether later changes could move it.
- **R38. The overlap with today's frame test.** (Part 1: measure, "What can be compared") Statement by statement at two turns a second,
  1x and 4x, from your rows b and g and your runs for R2. A median with 50 samples on both sides and more than 15% apart needs
  a reason. Say plainly whether the page reproduces the frame test. **Look for the reason by experiment:** in the
  scratch copy, after `pnpm build`, let `pace-worker.js` import the built race worker from `dist/assets/relate/` in place of
  the dev server's, and race one heat of row b and one of row g. Then, with the dev server's worker again, race one heat of each
  beside a second browser whose page draws in software: for example the built game from `pnpm preview`, in a race, opened with
  the browser switches and the address that `frame-budget.spec.js` uses. Which of the two moves the medians, and by how much?
- **R39. Part 2 is left open honestly.** (The job has two parts) No empty, skipped or "todo" test for proofs 1 and 2, and the
  reports say both are open. The design also asks that a trace with one answer moved a draw later fails proof 1; that
  belongs to part 2. Say so in "Not verified".
- **R40. Checks before the push.** (Before you push) See part 7. Also `BROWSERS=chromium pnpm test:career`, and neither `dist/` nor
  `Glacier-Rush.html` contains `pace-worker` or `pace-harness`.
- **R41. The reports hold the nine items** of "What your report must add" and the limits of "What these machines cannot show". Name
  what is missing, or stands corrected in a later report but not in the first. Then check items 7 (interface note) and 8 (note for the
  workflow), with their later corrections, against your own files at HEAD. Every field named exists, and every field in the files is named. Unit, clock and
  meaning are right. The list of statements agrees with yours. The commands run as printed (try each with `RACE_SECONDS=20` and
  your own seeds). A wrong or outdated line that piece C or the workflow would follow is a finding.

## 4. Claims to reproduce on your own recordings

The 24 claims, C1 to C24, are in `pace-a-verify-claims.md`. Open it together with the reports, not before.
If it is not on the branch, say so and take the claims from the reports.

**How to judge a time.** Machines differ. State your unslowed calibration time beside the claimed one, and the slowdown you really
reached. Scale by them, and give both the raw and the scaled figure. Settled before you record: a median within
15% after scaling and a 95th percentile within 25% (the design's limits for proof 3) is "reproduced". Anything else is "differs"
and needs a cause. "Differs" is no fault by itself; a wrong way of measuring is. Counts and shares are not scaled.

For each: reproduced, differs, contradicted or not tried, with your figure, commit and heats. For C3 and C4 also give the lowest
and highest single heat. Give the 2% mark an interval too, with the heat as the unit and not the turn.

## 5. Questions to answer by experiment

- **Q1. Does the page keep real time?** Time the race from outside with a clock the page does not own (Node's: in the scratch copy
  let the page send Node a short message at the first draw, every 30 draws and at the last, and take Node's time as each arrives;
  the call that races also holds the pings and the wait for the last answers, so do not time the call), and inside with
  `performance.now()` in each callback beside the stamp the callback is given. Compare both with the race clock, over the whole heat
  and in its worst second, at 1x, 4x and 6x. A draw longer than 0.12 s is clamped: how much race time is lost, in how many draws,
  and does any check or printed figure show it? Is `wall` in the file independent of the stamps the race is stepped by, or made from
  them?
- **Q2. How are drawn frames counted?** Does the rate come from callbacks asked for, callbacks that came, or draws stepped? At 30,
  what happens to the rhythm after a missed callback? Is there a pattern of missed frames at which the page draws clearly under or
  over 60 or 30 a second and the check still accepts the heat? Try to build one, as a list of draws and then for real.
- **Q3. Does the slowdown reach both sides?** Page and worker sit in different renderers. Slow only the page, then only the worker,
  and run the calibration loop in both. Then all four cases again halfway through a heat (in the scratch copy; that heat is no
  measurement) and at its end, not only before it. Does the factor hold for WebAssembly, or only for a loop of plain JavaScript? The
  ratio of one statement's median at 4x and 1x is a first look. Say in a small table what each setting of part 2 does, among them
  `THROTTLE` without `SLOW_RACE_WORKER` on this page and in `frame-budget.spec.js`.
- **Q4. What is measured where?** For each time in the files: on which thread and clock it is taken, what falls inside it and what falls
  between two of them (unpacking the message, copying the reply, waiting for a busy page, the reaction of the minds after the answer).
  Is any part counted twice, or nowhere? Does the page's busy time a draw hold the work done in answer handlers between draws? Delay the
  worker by a known 5 ms in a scratch copy, then the page's handler by a known 5 ms. Do the right fields move, and no others? Then shift
  the clock that `pace-worker.js` stamps with by 5 ms, in two ways. From its start: the pings carry the same shift, so only the two
  offsets under `clock` should move. Then by 5 ms halfway through the heat, after the first pings: which times are wrong, and by how
  much? Does any check notice this second shift, or a large `drift`?
- **Q5. Do two recordings of one heat agree?** Seed 23961, Rising Wolf, rules 3: at least four times at 4x and three times at 1x, 30 draws,
  5 turns a second, one folder for each repeat (the file names are the same, so a repeat overwrites the last). Which
  things are equal and which differ (events, intents, finishes, messages, turns, late, medians, 95th
  percentiles)? Give the spread between repeats beside the spread between seeds. How many heats must piece C pool for a median good to
  15%?
- **Q6. What does the recorder cost?** Race one heat at 4x with the recorder and one with as much of it taken out as you can, and compare
  draws kept, turns, late turns and page cost. Is its cost inside or outside the riders' 2 ms budget?
- **Q7. Can the test pass while it measures nothing?** Plant these in a scratch copy, one at a time, at 1x and at 4x and 30. Use `RACE_SECONDS=20`
  wherever you name a course and seed. A reading of the spec says that at 1x a named course and seed with `RACE_SECONDS=20` runs the
  same code as no settings (`SMOKE` only sets the default length and prints a line): confirm that by reading, and then one 1x run
  for each fault is enough. For each fault that stays green there, say by reading whether a whole heat would catch it. Some of these faults may hang: lower `WAIT` in the scratch copy's `pace.spec.js` to about three minutes, and say when a run
  ended only by that limit. For each say which check failed, or that the run was green:
  - the minds never start a turn;
  - the worker never answers a decision read, then never answers anything;
  - the worker answers every read with an error, then with no rows;
  - the race is stepped with made-up time stamps, 1/30 s apart, whatever the real time;
  - the slowdown is never applied, to the page, then to the worker;
  - the rate of turns is ignored, then the draw rate;
  - no story and no heat graph write is sent;
  - another checkout's Vite server, with a changed harness, already listens on port 4193. Does the run notice?
  - the engine stops about ten seconds after the first draw (the worker posts `{ failed: true }`). Does the run end, how soon, and is a
    file written?

  A green run that measured nothing is a blocker in any setting whose figures somebody will use.
- **Q8. What does test 1 prove?** Its Node side gets draws, ticks, options and intents from the recording. List which compared fields could
  differ at all, and which are copies and must agree. Then break the page's heat in ways test 1 should see (another line, another
  difficulty, one rider's persona, one tick too many at the Go) and in ways it might not (another world, a mind with a switch set,
  another rate). Say which are caught.
- **Q9. What does `{ minds: false }` leave out?** Read `compareTraces`, then change one field at a time in a real recording, for every field of
  the format: named, refused, or not noticed. Does the printed text say what was not compared? What would an unnoticed change mean for
  piece C, and does another check of `pace.spec.js` catch it?
- **Q10. Is a late turn counted right?** From the trace alone, work out for each turn when its answer was handled and which tick it was due on.
  Count late, on time and missed yourself, and compare with the counts. Do the same for `committed`, `failed`, `empty` and `unread` as far
  as the files allow. What happens to a turn still open when its rider finishes?
- **Q11. Which heats enter the marks?** If one of three heats fails another check or is refused, what does the last test judge and print, and
  what is the exit code? Could a run that loses its worst heats show a clean mark? Can a 20-second heat, or the
  smoke heat at `THROTTLE=4`, pass the marks, and what of a whole heat has it never met (the range, for one)?
- **Q12. Which browser?** Take the command line of the running browser, not the one asked for. If you have the wrapper your prompt
  names, compare the real command lines with and without `CHROMIUM_KEEP_GL_SWITCHES=1`, and two short heats of each. Does
  the pinned build give other times than the one the builder used?

## 6. Faults to plant

One at a time in a scratch copy, first with the tests green there. Use heats of 20 seconds (`RACE_SECONDS=20`); a whole
heat only where the last finish matters. Each new
check in `pace.spec.js` must be seen to fail for the fault it names. Where the fault can be planted in a saved recording, that is enough, if
the test's own function runs on it. `pace.spec.js` exports nothing and importing it starts its tests: copy the function's text,
or add a hook in the scratch copy.

1. The share of long draws allowed set to 50%, then the check fed clamped lengths.
2. `drawBetween`: no clamp, then a draw of no time allowed.
3. Each line of `incomplete()` in turn, by a recording that breaks just that line: not in a worker, engine stopped, loading message open, trace begun
   late, message numbers out of step, message open at the end, rider not finished, verdicts against finished turns, first reads, repeated reads,
   records answered, timed reads.
4. `nodeComparison`: an event changed, an intent moved a tick, a split and a finish changed, a draw dropped. Then the call of
   `checkTrace` taken out of the heat's test, with a damaged trace.
5. An error on the page's console, then a thrown one.
6. The slowdown check: a factor of 1.9 at 4x, for page and for worker. Also a factor far above what was asked.
7. The marks: 2.0% late, 89% committed, 149 finished turns, no heat kept. Try each edge from both sides.
8. The write moved after the checks; the name without `REFUSED`; a refused heat counted in the marks; the stop after two
   refused heats taken out.
9. In `race-worker-cpu.js`: `inspect` always off, then always on. Does the frame test at 6x notice? Does this page?
10. In the recorder: the send cost of one message given to the next, `sample` dropped, `attempt` always 1, `idle` always true, the
    offset's sign turned round, `stopped` always false, `free` always true. For each: would anything fail, and what would piece C
    get?

Add at least three faults of your own. A fault that survives and could change a figure piece C takes is a finding.

## 7. What must not change, and how to show it

- `git diff --stat BASE HEAD -- src tests/fixtures scripts package.json` prints nothing. With that, golden heats and policies can only move through
  what is not in the diff, but run them all the same:
  `node --test tests/golden-heats.test.js tests/golden-trace.test.js tests/rival-policy.test.js`, and
  `node scripts/relate/frozen-policies.mjs --compare <scratch>/base <your checkout> --jobs 4` (it exists at HEAD). Pass: 0 heats differ.
- **The built game.** `pnpm build` and `pnpm offline` at BASE and at HEAD: compare hashes of every file in `dist/` and of `Glacier-Rush.html`. Pass:
  equal, or each difference explained. `pnpm size` at HEAD (the job brief did not ask for it; run it all the same).
  `node --test tests/distribution.test.js`.
- `pnpm format:check`. Prettier does not cover `pace.html`: look at it.
- `pnpm test` as **one command**, idle machine: tests, passed, failed, skipped, todo and time. Never `--test-force-exit`.
- `node --test tests/turn-trace.test.js tests/turn-trace-compare.test.js tests/heat-field.test.js`.
- **No test loosened.** Read every line the diff takes away. No recording is committed.

## 8. Grades

- **Blocker:** anything that would make a later piece rest on a wrong measurement: a time, count or share that is wrong, or is not what its name says; a
  slowdown that does not reach one side; a page that loses real time without a word. A test that passes while it measures nothing. A
  loosened, skipped or deleted test. A false statement about what was measured. A change to anything under part 7.
- **Should fix:** a real defect that moves no figure a later piece takes today: a check that cannot fail, a missing warning, a setting accepted and ignored, a
  figure a reader would misread, a requirement not built and not admitted.
- **Note:** worth knowing, no change needed before piece C builds on this.

A fault the builder disclosed keeps its grade; say that it was disclosed. A fault in piece T, in today's frame test or in a brief goes under its own
heading and does not count against piece A.

## 9. Order of work, if time runs short

Your own view of the code, written down; R1 and R3; Q7; row a with Q1, Q3, Q4 and Q10; rows b and c; R4 to R36 as far as the
recordings you have and short heats can show them, with Q2 and Q11; R33 with Q8 and Q9; part 6; the checks of part 7 (with R40); Q5,
Q6 and Q12; row g and the frame test (R2, R38). **Now open** the five reports and `pace-a-verify-claims.md`, and do part 4, R37,
R39, R41 and the rest of R15. Then rows d, e, f, h and i, in that order. If time is nearly gone, open them earlier, but never before
rows a to c are recorded, and say what was still undone. Never let two of these run at once if one of them is timed.

## 10. Your report

At most 24,000 characters, in the form of `verify.md`:

1. The verdict line first: pass, pass with findings, or fail. Then HEAD, BASE, machine, Node, browser version and binary, and at most six lines. One of them
   answers: **may piece C take its times from this page as it stands?**
2. Requirements R1 to R41: number, grade, how shown. One short line for each that holds; words only where one does not.
3. Findings with an id, the grade, file and line at HEAD, one command or short script that shows it, and the smallest fix. If there is no blocker, what
   you tried that could have found one.
4. Claims C1 to C24: claimed, yours, verdict. Then Q1 to Q12, two to four lines each.
5. Planted faults: survivors first, then the caught ones in one line each.
6. What must not change: command and result.
7. Not verified. Seeds raced. The empty `git status --short`.
8. For the orchestrator: faults of a brief, faults that lie in piece T, what piece C must know before it reads a recording.

Mark every figure as run by you, read, or inferred. Your recordings stay on your machine, so what matters in them must be in the report.
