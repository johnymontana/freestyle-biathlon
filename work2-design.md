# Work 2: make the paced comparison carry the race worker's delay

## Outcome

1. Put a simulated race worker behind the game's own client (`race-client.js`) and host (`race-host.js`). It runs the real queries and holds each answer back on a simulated clock.
2. `minds.js`, `scheduler.js`, `think.js` and the client are not copied. Lateness, retries, one turn at a time and lost records come from the code the game runs.
3. How long an answer takes comes from a committed file of times measured in a browser at 1x, 4x and 6x. A hash of seed, rider and tick picks each one, so a heat still repeats.
4. A browser heat writes down when every answer was handled. Node fed that list must give the same messages, intents and events. That is the proof.
5. A prototype works: with no delay it is the unpaced heat, intents and events alike; at 1x and 60 draws the events are still the same. **So "60" may stay close to "unpaced" after the fix. That is a finding about fast devices, not the old fault.**
6. New columns: `60` and `30` with 1x delays, and `30 at 4x`. `30 at 6x` is reported only.
7. **Today's browser test cannot show late turns.** It draws about 11 times per race second and its race clock runs slower than real time, so an answer has far longer to arrive than on a player's device. "0 late" there proves little.
8. The delays must therefore be measured on a page that keeps real time, with no scene to draw. That page is the first thing to build.
9. At real speed I expect a 4x device to lose turns, not to be late. In the prototype at 4x and 30 draws a rider got 25% fewer turns, none late; the slowest decision took 32 ms against a deadline of 100 to 133 ms. It rests on fitted times from one browser log and guessed transit; part 6 says how the first real run would refute it.
10. Five build pieces, D in two steps. Nothing edits `src/main.js`, `src/heat.js`, `src/race.js` or a frozen policy.

*Corrected by an independent check; the evidence is in `design-check.md`, the text before it in `design-before-check.md`.*

Code lines are at `fe63a13` (`wip/p1-build-f`) unless marked. `M` = `src/relate/minds.js`, `RC` = `race-client.js`, `RH` = `race-host.js`, `RW` = `race-worker.js`, `S` = `scheduler.js`, `NR` = `scripts/relate/minds-runner.mjs`, `main` = `src/main.js`, `FB` = `tests/browser/frame-budget.spec.js`. `B/` = `/tmp/claude-0/s/622987752893/scratchpad/p1b`. "[log 1x]" and "[log 4x]" are `B/exp-o/arms/exp-arms-1-frames-{1,4}/frames.log`: GitHub runs of older code that still steered by routes and payoffs. **[run]** is my own run, **[inferred]** is reasoning.

## 1. The timeline of one turn

### In the browser

| # | Step | Where |
| --- | --- | --- |
| 1 | A drawn frame advances the race by its real length, at most 0.12 s, in `ceil(dt / (1/90 s))` ticks. At 60 draws that is 2 ticks, at 30 it is 3 or 4 (33.3 ms gives 3, 33.4 ms gives 4 **[run]**). This happens on every animation frame, drawn or not: a draw cap skips the picture, not the step (main 3335, 3340) | main 3284, 3197 to 3200 |
| 2 | After those ticks, before drawing, `frame()` runs once. In the countdown it runs before them | main 3215 to 3217, 3196 |
| 3 | `frame()` starts no turn if any turn is still deciding **or recording**, whichever rider's | M 867 |
| 4 | The scheduler picks the next rider in rotation, each at most 5 times a second, or **2 on Battery saver** (S 6; main 1414). The rate follows the chosen profile, not adaptive detail. It skips the draw if messages cost the page 2 ms or more since the last frame | S 45 to 70, 9; M 853 |
| 5 | If any other request is waiting at the worker (a heat graph write, a story), the chosen rider waits one draw, then goes regardless. This is the "one eligible draw" | S 58 to 63; M 872 |
| 6 | The snapshot is taken in one step: view, strikes seen, position, held lane. The decision is due 12 ticks later | M 657 to 698, 793, 40 |
| 7 | The page posts one read: `mind.turn`, or `mind.turnAhead` when a known trunk may lie ahead | M 704 to 706; RC 73 |
| 8 | The worker starts messages in order in one WebAssembly engine. A transaction stays open across messages (`begin`, calls, `commit`), and work on its graph waits for it; the default mind has these only in the start exchange. Its queue also holds heat graph writes and stories | RW 11 to 29; RH 114 to 172 |
| 9 | A statement past its 8 ms limit is stopped and answered as an error, but not at once: reads at 4x had a 95th percentile of 12.6 ms while only 5 of 289 timed out [log 4x]. So a good answer can take longer than 8 ms. The page sends a read again at once, once. A second timeout ends the turn: no decision, no record | `engine.js` 11, 59; M 456 to 473 |
| 10 | The answer waits until the page is free between frames. `turn()` then builds the intent and marks it ready | RC 47 to 62; M 733 to 735 |
| 11 | Snow ahead is looked up on the page; the pack opens with its hazard list, so there is no message | M 744 to 745; `senses.js` 46 to 48, 67 |
| 12 | The page posts one record, or nothing if there is nothing new. The worker commits all of it or none, without the 8 ms limit | M 769, 591 to 617; `record.js` 278 to 303; `engine.js` 94 |
| 13 | On each tick the policy asks whether the intent is due. Ready by tick 12: it takes effect then. Not ready: counted **late**, and it takes effect on the first tick after it is ready | M 893 to 918; `policy.js` `due` |
| 14 | No answer or an error: counted **missed**. The rider keeps what it held until that expires; a route is dropped | M 909 to 915 |
| 15 | A record that fails joins the next turn's. After three waiting ones the oldest is dropped and its observations counted, its strikes passed on | M 44, 547 to 554, 641 to 645 |
| 16 | Only a committed record lets the next turn look for the trunk it holds | M 571 to 589, 704 |
| 17 | No answer for 30 s ends the engine; all riders race as the control | RC 4, 20 to 41; M 374 |

**Writes a turn.** The default mind sends one or two messages (a retried read is one more): the read and at most one record. The record holds 0 to 7 statements, 0.6 to 0.7 on average (`B/writes.md`, older code). Routes, payoff ranking and trials would add messages but are off by default (M 264 to 268).

**The deadline in time.** Twelve ticks are 100 ms at 60 draws. At 30 they are 133 ms (four frames) with 3 ticks a frame, and 100 ms (three frames) when frames run long enough for 4.

### In Node today

| # | Step | Where |
| --- | --- | --- |
| 1 | The heat steps at 1/60 s, one tick a draw at 60, two at 30 | NR 18, 94, 126 |
| 2 | `frame()` runs before the ticks. As it alternates with them, the order is the same as in the game | NR 127 |
| 3 | The engine runs in the same process. `engine.record` exists, so turns are not spread over draws; page time is always 0, so the 2 ms budget never acts | NR 28 to 35; M 429 |
| 4 | One `setImmediate` later the read, the decision and the record are all finished | NR 130 |
| 5 | There is no statement timeout | NR 25 |

### The differences

1. An answer takes no time in Node, so no turn is late and no second draw is lost to recording. This is why 60 equals unpaced (`B/an-arms.md`).
2. No timeouts in Node, so no retry, missed decision or failed record.
3. No message cost on the page, so no skipped draws.
4. No other traffic at the worker, so the "one eligible draw" never happens.
5. Twelve ticks are 200 ms in Node and 100 to 133 ms in the game. **Adding a delay without fixing this would still hide late turns.**
6. At 60 a rider can start a turn on each tick; in the game on every second tick.
7. The Node start exchange always finishes its steps within a draw. In the game each takes several round trips (`gossip.js` 155 to 177), so fewer tips may be delivered.
8. All eight riders have minds in Node; in the game seven do and a player skis.
9. Node always lets a rider think 5 times a second (NR 67). Battery saver gives 2.
10. In the game the minds stop when the player finishes, and the rest of the field races on as the control (main 3216). In Node they think to the last finish.

### What the browser test measures today

- 659 frames for 60.1 s of race at 1x, 612 for 60.0 s at 4x [log 1x, 4x]. That is 10 to 11 draws per **race** second.
- The race loses time whenever a frame exceeds 0.12 s. From GitHub time stamps, start of a sample to the end of its 60 race seconds: 423 s at 1x, 844 and 960 s at 4x (`B/job-measure-158020098707.log`, `…773.log`). Both include loading, which is not logged apart, so the true ratio is unknown. `B/writes.md` had already noted that this is kind to lateness.
- At 0.09 s of race a frame a tick is 1/90 s, so the deadline falls in the second frame after the snapshot. Software drawing makes that far longer than on a device.
- It runs on Battery saver (`quality: 0`, FB 111), so at 2 turns a second a rider. At 11 frames a second the frames are the tighter limit for seven riders; at 30 the rate would be. **The two browser marks have therefore only been judged at the low rate.**
- It logs per-statement times in the worker, but neither when an answer was sent nor when it was handled.
- `THROTTLE=4` slows only the page unless `SLOW_RACE_WORKER=1`; then the worker runs in a slowed second renderer (`race-worker-cpu.js` 18 to 55). The reached factor was 3.5 to 4.25 (`B/writes-verify-1.md`).

## 2. How the comparison carries the delay

### The options

**A. Hold a whole turn for a number of draws in the runner.** Small. But the read and the record are one wait, so a decision that is on time while its record is not cannot occur. Timeouts and retries need a second copy of the rules. Rejected.

**B. A simulated worker behind the real client. Chosen.** The runner gives `connectRace` an object with `postMessage` and `onmessage`, as the browser gives it a `Worker`. Behind it is the real `raceHost` over the Node engine.

**C. Race comparisons in real browsers.** No model at all. But heats do not repeat, on-against-off pairs are lost, and one 60 s sample at 4x takes 14 to 16 minutes on GitHub (`B/writes.md`). It serves as the proof of B, not as the instrument.

### How B works

One simulated clock in ms. Draw `k` is at `k × 1000 / fps`. Between two draws the runner delivers, in time order, every answer whose time has come. After each it lets the page code react, which may post again at that moment.

For one message:

    reaches the worker = sent + transit
    starts             = later of (reaches the worker, worker free)
    ends               = starts + service time
    handled            = ends + transit, but not while the page is busy with a draw

- The real query runs at once; only its answer waits. So contents are true and times are simulated.
- **The reply's `took` field** carries that service time. The page reads it: the heat graph's flush waits longer after a slow batch (`heat-session.js` 94 to 99), so it changes which messages follow.
- **Service time** is drawn per statement from the measured file. A record costs a fixed part plus one draw for each statement it really ran (`recordTurn` returns the list). All parts of one message use the same rank in their distributions, since a slow moment slows them all.
- **A timeout** is drawn the same way, with a separate rate for a second attempt. The simulated worker then does not run the query and answers with the engine's own error text. `minds.js` does the rest. How long a stopped attempt held the worker has its own measured times, apart from those of answers.
- **Page cost** of sending and receiving is drawn too, so the 2 ms budget acts.
- **The draw.** A hash of heat seed, rider, tick, statement and attempt picks the rank. Both arms get the same luck wherever they do the same thing. No stream is advanced, so one more message in one arm shifts nothing else.
- **A statement with no measured time stops the run and names it.** So does one whose text has changed since. Tuning runs may pass `--stale-delays`; their report says so and `marks.mjs` refuses it.
- **Loading** is not delayed. Delays start with the countdown.
- **Other traffic.** The heat graph and its stories run on the same worker, so slow cells run `openHeatSession` and the `Storyteller` as `main` 1476 to 1484 does. **A Node heat has no player and `Storyteller.tick` then throws [run]** (`stories.js` 161). The loop hands it a view of the heat with one rider as the player, `Object.create(heat, { player })`; the heat itself is untouched. The measuring page does the same.
- **One engine, many heats.** `compare.mjs` keeps an engine for a whole stripe of seeds. The clock, the queue and the luck must start afresh with each heat, or a heat would depend on the one before it.
- **Ticks as in the game** in every delay cell: 2 of 1/120 s at 60 draws, 3 of 1/90 s at 30. This fixes difference 5. At 30 the deadline is thus always 133 ms, the longer of the two. The control races with the same ticks. `unpaced` keeps its 1/60 s step and its history.

### The one edit in shipped code

`connectRace(worker, observe)` reads `performance.now()` itself (RC 25, 48, 59, 67, 77). It gets a third argument, `{ now, cost }`: the clock, and a function that may replace a measured page cost. Defaults are today's behaviour. The prototype did without by replacing `performance.now` for the process, which is not fit to keep.

### The required properties

| Property | Kept? |
| --- | --- |
| A heat repeats from its seed | Yes. No wall clock and no `Math.random`. The 30 s watchdog timer is real, but it compares simulated times and only re-arms |
| Same page-side code | Yes for scheduling, lateness, retries, dropped writes and messages. **One part is copied:** the order in which `stepRace` calls ticks, `frame()` and the story. No one may edit `main.js`, so it lives once in `field-loop.mjs`, shared by Node and the measuring page. A unit test guards it by running the game's own `stepRace` beside it (piece T); proof 2 alone would not, as it steps one tick a call |
| Delays measured on real browsers | Yes, on GitHub runners with CPU throttling. No phone has been measured (#27) |
| Provable against a browser | Yes, below |

**Given up:** a delay cell is not the same race as `unpaced`, even with zero delay, because its ticks differ. To see delay alone, compare with `--device none` at the same draw rate.

### What the prototype showed [run]

`/tmp/claude-0/s/622987752893/scratchpad/p2/work/proto.mjs` on `c323f62`: Rising Wolf, rules 2, tuning seed 1, eight minds, learned trees from the JavaScript stand-in, 1/60 s ticks, service times drawn from curves fitted to the medians and 95th percentiles in [log 1x] and [log 4x]. Transit (0.5 ms at 1x, 2 ms at 4x) is my guess. No heat graph traffic.

| Heat | Turns | Late | Intents / events | Decision answer, median / p95 / max | Record answer |
| --- | --- | --- | --- | --- | --- |
| Unpaced, today's runner | 2,851 | 0 | `fc9e…` / `dfc9…` | | |
| Simulated worker, no delay, 60 | 2,851 | 0 | **the same / the same** | | |
| 1x, 60 | 2,850 | 0 | differ / **the same** | 2.1 / 3.5 / 6.3 ms | 5.4 / 11 / 24.3 ms |
| 1x, 30 | 2,372 | 0 | differ / differ | 2.1 / 3.5 / 6.5 ms | 5.4 / 11.8 / 28.1 ms |
| 4x, 30 | 1,787 | 0 | differ / differ | 9.4 / 16.8 / 31.6 ms | 31.2 / 64.8 / 151.7 ms |
| 4x, 30, again | 1,787 | 0 | the same as the line above, both | the same | the same |

It shows that the client, host and `minds.js` run unchanged on a simulated clock, that no delay means no difference, and that a slow heat repeats. At 4x a rider got 25% fewer turns than at 1x, 32 reads timed out and were retried, no record failed, and the slowest decision took a third of the 100 ms deadline. One heat says nothing about outcomes.

### The measured file

`scripts/relate/worker-delays.json`, one block each for 1x, 4x and 6x:

- Where it came from: commit, run id, browser version, reached slowdown of page and worker, draw rate, heats, turns, date, and the time of the fixed calibration loop on page and worker (`race-worker-cpu.js` 5 to 16). "4x" is four times slower than the runner of that day, and runners differ by about two times (`ci.yml` 238). The file is what makes a column mean the same on every machine; a refresh may move it, so state both calibration times.
- Per statement: a hash of its text, the count, 101 quantiles of service time, the timeout rate for first and second attempts, and 101 quantiles of the time a timed-out attempt took.
- For a record: its fixed part (begin, commit, copying). For transit, page send and page receive: 101 quantiles.
- Page busy time per draw: the measuring page's own simulation time. **It leaves out drawing**, which a software renderer cannot tell us. A sensitivity run with 12 ms added shows whether that matters.

**Refresh:** push the plan with `"delays": [1, 4, 6]` on an experiment branch, fetch the traces, run `node scripts/relate/delays.mjs --from DIR --write`, commit, and say why. It is due when a race statement changes text, is added, or the engine version moves.

### The proof

**The measuring page.** `tests/browser/pace.html`, served by the Vite dev server as `career.html` is. It builds a seeded heat of eight minds as Node does, starts the real race worker, and steps the heat with `requestAnimationFrame` at 60 draws, or every second one for 30. It draws no scene, so it keeps real time. At 4x and 6x page and worker are both slowed, with the second-renderer method.

It writes a **trace**:

- The heat: course, seed, rules, options, commit, engine version.
- Each draw: `dt`.
- Each message's page cost, to send and to receive. A sum per draw is not enough: the minds and the heat graph read the same counter at different points of a frame (M 852 to 854; `heat-session.js` 87 to 89).
- Each message in order: what it is, a digest of its parameters without graph and transaction handles, the draw after which it was sent; when it reached the worker, began and ended; the draw gap in which its answer was handled and its place there; the error text if any, and the reply's `took`, which the flush reads.

Page handlers run only between draws, so gap and place say everything about when an answer can act. Worker times are taken in a wrapper around the worker module, so the shipped worker does not change. A ping exchange lines up the two clocks.

**Proof 1, the model of time.** Node replays the trace: same `dt` list, each answer delivered in its recorded gap and place, recorded errors in place of running the query, recorded page costs. It must match exactly:

1. The messages: kind, statement, parameter digest and draw, in order.
2. `heat.intents`, entry for entry: tick, rider, tactic, target, lane, expiry, reason, holds.
3. `heat.events`, splits and finish times.
4. The counts: turns, finished, on time, late, missed, retries, skipped, queue skips and all record counts.

A difference prints the first message or intent that departs. It runs in the job that made the trace, straight after, at 1x, 4x and 6x, and passes only if every heat matches. Heat code uses portable maths (ADR 0045), so another machine is no excuse.

**Proof 2, the game itself.** The real build with `?e2e&seed=N&relate=1&rivals=7`. `__rush.advance` steps through the game's own `stepRace` (`e2e.js` 113 to 119), one tick a call, with the pilot as the player; the test pauses between calls so the worker can answer. The existing `Worker` proxy (`race-worker-cpu.js` 162) records the messages. Node replays that heat with the same pilot and compares the message stream and the standings. Record messages carry the intents and what was seen, so this covers the decisions. It shows that the game wires engine, minds and heat graph as the harness does. One 20 s stretch at 1x is enough. It has one tick a call and no draws, so it says nothing about 60 or 30. `pilotInput` is not exported from `e2e.js`, so the Node side needs its own eight lines of it.

**Proof 3, the drawn times.** Heats raced from the file, not a trace, must match the measuring page at the same draw rate and slowdown: turns per race second within 10%, and the medians of decision answer, record answer and turn gap within 15%, p95 within 25%. These limits are my proposal; set them before the first run. The page must run at the rate of turns the column uses (5 a second). This checks what proof 1 cannot: ranks drawn independently from message to message.

## 3. What the columns mean

| Column | Draws | Delay | Ticks | Use |
| --- | --- | --- | --- | --- |
| `unpaced` | every tick | none | 1/60 s | The most a mind could do; links to all earlier data |
| `60` | 60 | 1x | 1/120 s | Judged |
| `30` | 30 | 1x | 1/90 s | Judged. "Gone at 30 is not done" stays as #430 has it |
| `30-4x` | 30 | 4x | 1/90 s | The slow device. Judged for features on against off; marks reported (my proposal) |
| `30-6x` | 30 | 6x | 1/90 s | Reported only |
| `60-none`, `30-none` | 60, 30 | none | as above | Diagnosis: what delay alone changes |

All of these use 5 turns a second, what Balanced and Ultra give; a phone starts on Balanced (`settings.js` 54). `30` means a page that *runs* 30 times a second. Battery saver is a different case: it draws 30 times but still steps on every animation frame, at 2 turns a second. No column covers it (question 4 below).

`compare.mjs` gets `--device none|1x|4x|6x`. A paced run must name one, so no old command quietly changes its meaning.

**What each paced cell reports beside the outcomes:**

- Late turns as a share of turns, and missed ones.
- Turns whose record committed whole, as a share of those with something to record (`mind-measures.mjs` 114 has it).
- Turns per rider per second, and the gap between a rider's turns, median and p90.
- The decision's age when it took effect, in ms, median and p95.
- **What the rider did not learn.** Observations dropped. For struck trunks: how many a rider perceived; for how many it held a course round the tree before it was 60 m away (where a hold begins, `holds.js`), later than that, or never; and the metres left when the hold began. The hold's `cause` on the intent names the strike (`think.js` 40 to 46), so this needs no new code in the game.

These explain an outcome. None is evidence of an effect by itself.

**The link to the two browser marks.** Late under 2% and 90% committed stay browser marks and stay hard. The Node `30-4x` cell must report the same two figures as the measuring page at 30 draws and 4x, within proof 3. If they agree, one table ties the marks to falls and overtakes. If they do not, the Node cell is wrong and is not used.

Take the two marks from the measuring page as well, since it keeps real time. At 5 turns a second it is also a harder test than `FB`, which runs at 2. `FB` stays for the page cost marks, which need the real scene. Changing which test judges a hard mark is for the maintainer.

The commit share can hardly fail through slowness, as the 8 ms limit is lifted inside a record (`B/writes-verify-1.md`). **The useful slow-device figures are turns per second and metres left, not the commit share.**

**Cost.** Five courses, two rule sets and four judged columns are 40 cells, not 20. By `B/design/recheck.md` N1 a mind exactly level with the control passes 20 cells at 400 seeds 77% of the time; with 40 it is less. So judge falls and overtakes in `unpaced`, `60` and `30`, and report `30-4x`, until two packages have been through it.

Even that is 30 judged cells, not today's 20. The judging tool (`marks.mjs` at `e0cd0c8`) takes `60` as proved by being equal to `unpaced`, and gives **no verdict** when one seed differs. After this change they always differ, by their ticks alone. So `60` must be raced on all 400 seeds and judged. That is up to 8,000 heats, about 13 runner-hours at 6 s a heat **[estimate, from 65 minutes for a cell of 600 to 700 heats, `B/plan400.md`]**, and more with 1.5 to 2 times the ticks. A level mind also passes 30 cells less often than 20.

## 4. What it does to evidence already gathered

**Cannot change:**

- Every control race at the 1/60 s step. The control has no mind.
- Where riders strike trees, and that Logan Pass, Lake McDonald and Numa Woods offer nothing or next to nothing to learn (#430, decision 11).
- All `unpaced` results, as results. They are not an upper limit on the effect: learned trees saved 1.07 falls unpaced and 1.12 at 30 (`B/an-holds2.md`).
- That a silent mind races as its control, and that a tape replays.
- Records are whole or absent: a property of the transaction.

**Unlikely to change, not shown:** payoffs without effect (400 paired heats, 0.00 places [-0.07, 0.06], #430). Later answers can hardly create the effect.

**Can change:**

- Every figure at 30, for the mind and its margin to the marks. The ticks change too.
- Learned trees at 30: 0.98 falls a heat saved [0.64, 1.32] at `saw`, 1.12 [0.81, 1.45] with strikes (`B/an-holds2.md`).
- The order of the levels of knowledge. A mark comes into view 80 m ahead for every rider. A strike is seen when it happens, anywhere from 80 m to 0 m ahead, so `saw` has less time to spare and should suffer more **[inferred]**.
- Fork entrances near the start and the start exchange: both have a fixed, short time.
- "No turn late, missed or failed" in every Node report. That was built in, not found.

**One figure to stop quoting:** the turn gap of 1.0 s at 1x and 1.6 s at 4x (`B/writes.md`), and with it "64 to 109 m of the 80" (`B/design/recheck.md` N3). It comes from a page drawing 11 times per race second, on Battery saver. At 30 draws and 4x the prototype's turn count suggests about 0.36 s (0.27 s × 2,372 / 1,787) **[inferred]**.

**Do learned trees survive?** A rider sees a strike at most 80 m ahead (`perceive.js` `VIEW`). It must record it, wait for its next turn, and wait 12 ticks. At 32 m/s (the design's estimate) each second costs 32 m, and the hold begins to steer at 60 m. The effect was the same at a gap of 0.27 s as at 0.22 s, so there is some slack.

1. **Experiment 1, the answer.** Rising Wolf, rules 2 and 3, seeds 1 to 100, columns `30` and `30-4x`. Arms: the default mind, and the same mind with `knows: 'none'` (the arm `trunks` that package 1's piece G is building); plus the control. 1,200 heats in all. The interval at 30 was about ±0.34 falls, so a loss of half the effect would show. Read: falls and repeat tree falls, on minus off; then metres left when the hold began.
2. **Experiment 2, before any browser data.** The same arms at 30 draws with hand-set times: 1x and 4x from [log 1x, 4x], and three times 4x. It needs T, B and D1, not the measured file, and shows how much delay the effect can stand. If it survives three times 4x, errors in the size of the times hardly matter; errors in how they cling together still could. It is for tuning only and marked `--stale-delays`.

If the effect is gone at 4x, the maintainer's rule applies: decide less often and further ahead. The first candidate is a turn at once for a rider that has just seen a strike ahead (`B/design/recheck.md` N3).

## 5. The build

Start from the integration branch with learned trees merged. T comes first, then A and B side by side, then D1, then C, then D2. A builds its page beside B but runs its proofs after it.

### T. Shared ground (small)

- **Files:** new `scripts/relate/heat-field.mjs`, `field-loop.mjs`, `turn-trace.mjs`; `scripts/relate/heat-runner.mjs`; new `tests/turn-trace.test.js`.
- **Builds:** the field-making half of `heatSetup`, moved out so a page can import it (today's module reads files, line 2 and 19). The draw loop: countdown `frame()`, ticks, `frame()`, story, with ticks per draw as an argument. The trace format, its check and its comparison. A `dt` for `runHeat` (fixed at 1/60 s, `heat-runner.mjs` 41, 85), without which no control can race with the game's ticks. The player's view for the storyteller.
- **Tests:** `heatSetup` gives the same entries as before on all courses. `fromMain('stepRace', …)` of `tests/main-source.js` runs the game's own function in Node; its order of ticks, `frame()` and story must equal the loop's in the countdown and in the race, for frames of 1/60, 1/30, 0.0334 and 0.12 s (I ran it: it works and shows the order of part 1). `runHeat` without a `dt` is as before; a changed intent, message or count is named as the first difference.
- **Must not change:** any golden heat or `unpaced` result.

### A. The measuring page and the proof in the browser

- **Files:** new `tests/browser/pace.html`, `pace-harness.js`, `pace-worker.js`, `pace.spec.js`; `tests/browser/race-worker-cpu.js` (export the slowed renderer, take a worker path).
- **Builds:** the page, the traces, proofs 1 and 2. Proofs run with `scripts/relate/slow-worker.mjs` from B, so A can finish its page first and add the proofs when B lands.
- **Tests:** the page reports its reached draw rate, and a trace is refused if more than 5% of draws took over 1.5 times their length. That is the "keeps real time" check `FB` lacks. A trace with one answer moved a draw later must fail proof 1.
- **Must not change:** `FB`'s limits; the shipped worker.

### B. The simulated worker

- **Files:** `src/relate/race-client.js` (the third argument only); new `scripts/relate/slow-worker.mjs`; `scripts/relate/minds-runner.mjs`; `tests/race-client.test.js`; new `tests/slow-worker.test.js`.
- **Builds:** the clock, the queue, delivery, replay from a trace, and the `device` option of `runMindHeat`. The times come in as a function, so tests need no file.
- **Tests:**
  - No delay gives the `unpaced` heat exactly, intents and events, at the 1/60 s step. The prototype shows this for one heat.
  - A slow read is late and takes effect on the first tick after it. One timeout is retried once; two are missed.
  - A failed record joins the next; after three the oldest is dropped and counted.
  - Work queued ahead costs a rider one draw, not two.
  - The same heat twice is identical while other work loads the machine.
  - A heat with late turns replays from its tape with Relate absent. A silent mind races as v2 and v3 at both tick lengths.
  - A heat that writes its own trace replays from it.
  - A heat raced second on an engine equals the same heat raced first.
  - A slow cell with the heat graph and the storyteller runs to the end without a player.
- **Browser proof:** proof 1. **Size:** all JS stood at 98.8% of its budget (`B/writes.md`), so the client edit must stay a few bytes; run `pnpm size`.
- **Must not change:** `minds.js`, `scheduler.js`, `think.js`. If this piece needs one of them, stop and report.

### C. The measured times

- **Files:** new `scripts/relate/delays.mjs`, `worker-delays.json`, `tests/delays.test.js`.
- **Builds:** traces to file; the hashed draw; the refusals for missing and stale statements.
- **Tests:** the draw follows the quantiles; the same key gives the same time; an extra message moves no other; every statement the default mind sends in one heat has a time.
- **Browser proof:** proof 3, run on traces from heats that were not used to make the file.

### D. The columns, the plans and the workflows

- **Files:** `scripts/relate/compare.mjs`, `mind-measures.mjs`, `comparison-plan.mjs`, `experiment-plan.mjs`, `measure-plan.mjs`, `marks.mjs`, `effects.mjs` and their tests; `.github/workflows/relate-experiment.yml` and `mind-frames.yml`; `CONTRIBUTING.md`.
- **D1, right after B:** `--device`, hand-set times, the control raced with the cell's ticks, and `delays` in an experiment plan with its workflow step. Runs 1 and 2 below need these.
- **D2, after C:** the figures of part 3, the refusal of stale times in `marks.mjs`, and **`marks.mjs` and `marksGaps` judging `60` on all 400 seeds in place of the equality check**. That also changes "20 judged cells" in decision 14's rule to 30.
- **Tests:** a paced run without a device is refused; the saved baseline key covers device and times file; `repeat` changes nothing at `30-4x`.
- **Conflict:** the judging tool is being changed now for decisions 11 and 13 to 15. Start D2 after that lands; D1 leaves `measure-plan.mjs` and `marks.mjs` alone. The workflows and `CONTRIBUTING.md` are outside the lane's listed files, so the orchestrator must allow them.

The ADR text (decision B, rejected A and C, the consequences) goes to the orchestrator.

### Where measurements run

| Order | Run | Where | Committed first |
| --- | --- | --- | --- |
| 1 | Experiment 2, hand-set times | GitHub, experiment branch | T, B, D1, and piece G's `trunks` arm |
| 2 | Traces at 1x, 4x, 6x and proofs 1 and 2: at 60 and 30 draws for 1x, at 30 for 4x and 6x; three heats each, on Rising Wolf and Logan Pass | GitHub, one runner per slowdown | T, A, B, D1. 24 heats of about two minutes, plus their replays **[estimate]** |
| 3 | Proof 3 | GitHub, same workflow | `worker-delays.json` from run 2 |
| 4 | Experiment 1 | GitHub, experiment branch | all of it. 1,200 heats, about 2 runner-hours at 6 s a heat, up to twice that with the finer ticks **[estimate]** |

Nothing timed runs on the shared machine; smoke heats and unit tests do.

## 6. What would make the design wrong

| If this is so | The first run shows | Then |
| --- | --- | --- |
| Something other than answer times steers a heat (order of unrelated page tasks, row order differing between the web and Node engines) | Proof 1 fails, and names the first difference | Fix the cause. Until then no slow cell counts |
| Times cling together: one slow second hits ten turns | Proof 1 passes, proof 3 fails at p95 or in turns per second | Draw stretches of a real trace, starting at a hashed point, in place of single times |
| The page cannot keep real time at 4x or 6x even without a scene | A trace is refused for its draw rate | Measure at the rate it reaches and name the column after that, not 30 |
| Runner times do not describe a player's device | Three runners differ by more than the step from 1x to 4x | Keep the columns as stated slowdowns and wait for phone figures (#27). No claim about phones |
| Drawing time holds answers up far more than assumed | The 12 ms sensitivity run changes turns per second by over 10% | Take busy time from a device with a real GPU before judging `30-4x` |
| Ticks of 1/90 s and 1/120 s race differently | The control's falls or overtakes leave the 1/60 s control's interval over 100 seeds | Report it. The golden heats and quality bands rest on 1/60 s, so this matters beyond work 2 |
| Delay changes nothing at 4x | Experiment 2 is flat even at three times 4x | A good result for the feature. Keep one slow column and stop spending on it |
| Late turns are common at real speed | The page counts 2% or more late at 30 draws, 4x | The "0 late" so far came from the slow race clock. The maintainer needs to know at once |

## Decisions for the maintainer

1. Is `30-4x` judged for falls and overtakes, or reported for now? I propose: reported there, features on against off judged there.
2. Do the late and commit marks move to the page that keeps real time? I propose: measure both, and judge on that page once proof 1 holds.
3. Paced control races change with the game's ticks. I propose to accept it.
4. Is Battery saver (2 turns a second) worth a column? I propose one tuning experiment at 2 turns a second and `30-4x`, reported, before deciding.
5. The judged cells go from 20 to 30 once `60` is a race of its own. The "at most two cells" of decision 14 was set for 20.

## Not verified

- No browser was run. Every browser figure is from GitHub logs of older code; the default mind now sends other statements. `mind.turnAhead` and `mind.recordStrike` have no measured time at 4x in the logs I read.
- How far the race clock falls behind real time in `FB`: only bounds that include loading.
- Transit times, and whether two renderers' clocks can be lined up to better than 1 ms.
- That headless Chromium holds 60 or 30 draws a second on a GitHub runner at 4x without a scene.
- That the Vite dev server's worker is as fast as the built one. Service time should be nearly all WebAssembly **[inferred]**; compare its per-statement medians with `FB`'s in the same job.
- Proof 2's Node side: that the pilot's heat can be rebuilt from `?e2e` options. I read `e2e.js`, not all of `main`'s field setup.
- Whether other tick lengths change the control. No heat was raced to find out.
- The prototype drew its luck from a running message number (`proto.mjs` 59), not from the key described in part 2. That both arms get the same luck is untested.
- The files the prototype left hold the 1x and 4x rows only. The first two rows of its table could not be checked against a saved output.
- The prototype used the stand-in for learned trees on `c323f62`, not the graph build, and no heat graph traffic.
- `wip/p1-build-f` was being edited while I read it. Lines are from the commit, not that working copy.
