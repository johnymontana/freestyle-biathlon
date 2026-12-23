# Job: work 2, piece B (the simulated race worker in Node)

Read `common.md` first, then this file, then `pace-t-report.md` and `work2-design.md` beside it. You
are a **builder**, and the only one on this piece.

- **Your checkout:** branch `claude/relate-pace-t` at its head. **Your branch:** `claude/relate-pace-b`.
  Create it from that checkout and push only there. Note `git rev-parse HEAD` before your first
  change: this brief calls it **BASE**. Put it in your report.
- **`pace-t-report.md`** is the report of piece T, the code you build on, with a note on the names it
  exports. T was not finished when this brief was written. Every name of a T file or function below is
  marked "(claim)": check it in that report and in the code. The code wins.
- **`work2-design.md`** is the design, corrected by a fresh checker. You build its section "B. The
  simulated worker". It cites reports on another machine (`B/writes.md` and the like): you cannot open
  them and do not need them. Its line numbers are from an older commit: find code by what it says.
- Where this brief and the design differ, follow this brief. It was checked against `53fa118`
  (`claude/relate-decisions`), T's base.

## 1. Why

Each rival has a **mind**: a private Relate graph it reads once a turn to choose an **intent** (a tactic
or a course to hold), and to which it then writes what it saw (its **record**). The mind is compared
with the **control**, the same riders on the frozen rule policy (v2 under rules 2, v3 under rules 3).

In the game the graphs live in a **race worker**, a second thread. The page posts a message and the
answer comes back some milliseconds later. A slow device therefore gives a rider fewer turns, and could
make a decision late. In the Node comparison an answer takes no time at all, so none of this happens,
and a heat "paced at 60 drawn frames" races exactly as an unpaced one.

There is a second fault. An intent takes effect 12 ticks after its turn began (`LAG` in
`src/relate/minds.js`). Node steps 1/60 s a tick, so that is 200 ms. The game steps 1/120 s at 60 drawn
frames and 1/90 s at 30, so it is 100 and 133 ms. A delay added without the game's ticks would still
hide late turns.

You build the part that makes answers take time in Node. What it must finally answer: **does what a
rider learns about trees still save falls on a slow device?** Section 6 is the first look.

The maintainer's decisions that bear on this (issue #430):

- **17:** once work 2 lands, falls and overtakes are judged at 60 and 30 drawn frames at normal device
  speed. The unpaced column and a slow-device column (four times slower) are reported beside them, and
  each feature's on-against-off difference must also show on the slow-device column.
- **18:** late turns and committed writes are judged on a browser page that keeps real time (piece A),
  at two and at five turns a second. Your Node figures explain; they do not judge those marks.

## 2. What you may change

| File | What |
| --- | --- |
| `src/relate/race-client.js` | one optional third argument of `connectRace`, nothing else |
| `scripts/relate/slow-worker.mjs` (new) | the simulated worker |
| `scripts/relate/minds-runner.mjs` | a `device` option of `runMindHeat` |
| `tests/race-client.test.js` | tests of the third argument; change no existing test |
| `tests/slow-worker.test.js` (new) | the proofs of section 5, in short form |

**Do not touch:**

- `src/relate/minds.js`, `scheduler.js`, `think.js`, `race-host.js`, `race-worker.js`, `src/main.js`,
  `src/heat.js`, `src/race.js`, and everything under `src/rivals/` (the frozen policies `baseline`,
  `v2`, `v3`). If B cannot work without one of them, stop and report which and why.
- T's files: `scripts/relate/heat-field.mjs`, `field-loop.mjs`, `turn-trace.mjs`, `heat-runner.mjs`,
  `tests/turn-trace.test.js` (claim). The builder of piece A starts from the same commit and uses them
  too. If one is wrong, work round it in your own files and report it; if you cannot, stop and report.
- Everything under `tests/browser/`: piece A owns it.
- `compare.mjs`, `comparison-plan.mjs`, `mind-measures.mjs`, `effects.mjs`, `marks.mjs`,
  `measure-plan.mjs`, `experiment-plan.mjs` in `scripts/relate/`: piece D changes them later. You may
  import from them.
- Golden heats, the golden trace, the size budget, workflows and guides.

## 3. What to build

### The third argument of `connectRace`

`connectRace(worker, observe)` reads `performance.now()` itself in five places: the watchdog, the
deadline of a request, and the page time of sending and receiving. Add `{ now, cost } = {}`:

- `now`: the clock. By default it must look up `performance.now` **at the moment of the call**, as
  today, because an existing test replaces it with a mock.
- `cost`: may replace a measured page cost, for example `(direction, name, ms) => ms`. The default
  returns `ms`. `name` is only worked out today when `observe` is set; keep that cheap for the game.

`raceEngine()` stays as it is. This is the only shipped code you touch. It ships in the lazy chunk and
the size budget is tight, so keep it to a few bytes and run `pnpm size`.

### The simulated worker

An object with `postMessage`, `onmessage`, `onerror`, `onmessageerror` and `terminate`, as a browser
`Worker` has. In front of it stands the game's own client, `connectRace`; behind it the game's own
`raceHost(engine)` from `race-host.js`, over the Node engine of `mindEngine()`. Lateness, the retry of a
read, one turn at a time and lost records then come from the code the game runs, not from a copy. The
helper `connect()` at the top of `tests/race-client.test.js` shows the wiring without a clock.

One clock in milliseconds, which only your code moves. For one message:

    reaches the worker = sent + transit
    starts             = later of (reaches the worker, worker free)
    ends               = starts + service time
    handled            = ends + transit, but not while the page is busy with a draw

- **The real query runs at once; only its answer waits.** Contents are true, times are simulated. Clone
  messages and answers with `structuredClone`, as the browser does.
- **The answer** has the shape `race-worker.js` posts: `{ id, result, sample, took }`, or
  `{ id, error, sample, took }`. `took` is the service time. The heat graph reads it (through
  `engine.elapsed()`) to decide how long its next write waits. In a record's answer, `result.calls` is
  a list of `[statement, ms]`: put the drawn times there, so that the field's own figures are true.
- **If the Node engine fails,** post `{ failed: true }`, as `race-worker.js` does.
- **Between two draws** deliver, in time order, every answer whose time has come. After each one let the
  page code react (`await setImmediate()` from `node:timers/promises`): it may post again at that
  moment. Never deliver inside a draw, between two of its ticks.
- **Order.** Messages start in the order sent. But a transaction can stay open across messages (`begin`,
  calls, `commit`), and `raceHost` makes other work on that graph wait for it. So do not wait for one
  dispatch to finish before you start the next, or an ordinary read sent during a transaction blocks
  the `commit` it waits for. The default mind has such transactions only in the exchange of tips
  during the countdown.
- **A timeout** (the game stops a statement after 8 ms): do not run the query; answer with the error
  `<statement name>: query timed out after 8ms`, the engine's own text. `minds.js` recognises it up to
  "after ". Only `mind.turn` and `mind.turnAhead` time out here: leave the rest out (in the run of
  section 6, story reads were stopped 3 times and `paddock.offers` once). Ask
  the table for the time a stopped attempt held the worker: it is longer than 8 ms, because the limit
  is not sharp (at 4x, reads had a 95th percentile of about 12 ms and only 4% timed out). A record runs
  without the limit, so it never times out.
- **Page cost.** Sending and receiving each cost the page some time, per message. Feed it in through
  `cost`. The client calls it for a send right after `postMessage` returns, and for a receipt inside
  `onmessage`, so your worker knows which message it is for. The scheduler skips a draw when these
  costs reached 2 ms since the last frame. A sum per draw is not enough: the minds and the heat
  graph read the counter at different points of a frame.
- **Page busy time per draw:** a number, 0 by default.
- **Loading** costs nothing. Delays start with the first draw of the countdown.
- **The watchdog** of the client is a real 30 s timer that compares simulated times. It then only
  re-arms, so leave it. (Only a worker that never answers can trip it, in proof 3. The riders then
  race as the control, which is still silence.)

**Which time an answer takes.** A hash of heat seed, rider, tick, statement and attempt gives a
number between 0 and 1 (the **rank**), and the table turns the rank into a time. No random stream is
advanced and no running message number is used, so one more message in one arm shifts nothing else,
and both arms of a comparison get the same luck where they do the same thing. The rider comes from
the graph handle in the message: once the minds are open, `field.minds()` gives `[{ id, mind }]` and
`mind.handle` is that handle. Do not put the handle number itself in the hash. The tick is
`heat.ticks` when the message was posted; it stays 0 through the countdown, so add the number of the
draw there. Attempt 2 is the retry after a timeout; a message does not say so, so remember per rider
that its last read was stopped. For messages of no rider use the operation's name. All parts of one
record use one rank, since a slow moment slows them all. Take the hash from existing code or
`node:crypto`, and never use `Math.random`.

**The table of times** comes in as an object of functions, so that no file is needed. Suggested shape,
yours to improve and then to document for piece C:

    service(statement, rank)          ms of one statement; also for a stories poll and a heat graph write
    timeoutRate(statement, attempt)   0 to 1, attempt 1 or 2
    stopped(statement, rank)          ms a stopped attempt held the worker
    recordFixed(rank)                 ms of a record beside its statements
    transit(rank), send(rank), receive(rank)

**A statement the table does not know stops the run with an error that names it.** Later the table will
be a committed file measured by pieces A and C. Until then you use hand-set numbers (section 6).

### The `device` option of `runMindHeat`

- **Without `device`, `runMindHeat` does exactly what it does today,** for `fps` `'unpaced'`, `'60'` and
  `'30'` alike. `compare.mjs` calls it that way until piece D lands, and #432 is judged with it.
- **With `device`** it races through the simulated worker, always with the game's own budgets
  (`FRAME_BUDGET_MS`, `FRAME_CALL_MS`), and with the ticks of this table:

  | `fps` | Ticks a draw | Tick | Loop |
  | --- | --- | --- | --- |
  | `'60'` | 2 | 1/120 s | T's draw loop, `field-loop.mjs` (claim) |
  | `'30'` | 3 | 1/90 s | T's draw loop |
  | `'unpaced'` | 1 | 1/60 s | today's loop in `runMindHeat`; only for proof 1 |

- The control of a paced cell races through `runHeat` with the same tick, which T added as `dt` (claim).
- **Start clean for each heat.** `compare.mjs` keeps one engine for many seeds. Make a new clock, queue,
  host and client inside `runMindHeat` for each heat, over the shared engine. The course's world (from
  `courseWorld`) can then stay outside: at `53fa118` the minds only read its `hazards` list, on the page
  (`senses.js`), and send no message for it. Throw if a world without that list comes with a `device`.
- **Opening and closing send messages too,** so keep delivering while you await `openMinds`,
  `field.close()` and the heat graph's close.
- **Other traffic.** In the game the **heat graph** (`openHeatSession` in `heat-session.js`) and the
  `Storyteller` (`stories.js`) use the same worker, so a waiting story can cost a rider a draw. A heat
  with a `device` runs both, after `frame()` in each draw, as `tellStory` in `src/main.js` does. **A Node
  heat has no player, and `Storyteller.tick` then throws** (it reads `heat.player.race`). T supplies a
  view of the heat that names one rider as player, `Object.create(heat, { player })` in the design
  (claim); hand that to both and leave the heat itself alone. Attach the graph's reads with
  `stories.attach(session.ask)`, or the stories send no message. Give `device` a switch that leaves both
  out, for proof 1.
- All eight riders have minds and think until the last one finishes, as in Node today. (In the game seven
  do, and `stepRace` calls `stopTurns()` when the player finishes.) Keep Node's way, and check that T's
  loop does not stop the turns when the rider named as player finishes.
- `each`, `onOpen`, `limit`, `brains`, `perRider`, `trunks`, `entry` and the other options keep working.

### Traces: write one, replay one

A **trace** lists every message of a heat with its times, in the format of `turn-trace.mjs` (claim).
Piece A records traces in a browser and replays them in Node with your code: that is the proof that the
simulation is right. So the simulated worker must be able to

- **write** the trace of the heat it races, the time each reply took (`took`) included;
- **replay** a trace: the same length and number of ticks for each draw (a page passes real time, so its
  draws vary: `ceil(dt / SUBSTEP)` ticks, `SUBSTEP` 1/90 s, 3 or 4 at 30 draws), at two or five turns a
  second (`rate`), each answer handled in its recorded gap between draws and at its place there, the recorded error in place of running the query, the recorded
  `took` and the recorded page cost of each message. A message the trace does not expect is an error
  that names it.

## 4. The unconfirmed point: settle it before anything else

The design rests on one claim that nobody has confirmed: **a simulated worker with zero delay gives
exactly the unpaced heat.** Its prototype reported that for one heat, but the output was not kept and
the checker could not repeat it. So build the client argument, the bare worker and the `'unpaced'` row
of the table first, and prove this. Leave traces, stories and timeouts until it holds.

**Proof 1a. Worker alone.** Today's loop (`frame()`, the gap in which answers arrive, one tick of
1/60 s), zero delay, zero page cost, no heat graph and no stories, against `runMindHeat` as
it is today, unpaced, with `mindEngine({ worker: true })` (as `compare.mjs` races it). Rising Wolf, Logan
Pass and Garden Wall, rules 2 and 3, seeds 1 to 10: 60 pairs. `heat.intents`, `heat.events`,
`heat.splits`, every finish time and score, and the field's counts of turns, late, missed and records
must be equal, pair by pair.

**Proof 1b. Worker in T's loop.** The same comparison at 2 ticks of 1/120 s and at 3 of 1/90 s: zero
delay against T's loop with today's instant engine. `runMindHeat` without `device` cannot race that
second side, so build it in the test from `openMinds`, with `budgetMs` and `callMs` `Infinity` as
unpaced has them, and `await field.settle()` in the gap after each draw. If T's loop has no place to
await there, report it. Rising Wolf, rules 2 and 3, seeds 1 to 10, at each tick length: 40 pairs.
Then add the heat graph and the stories to the zero-delay side: with zero delay they should change
nothing in the race.

**A trap.** T's loop follows the game: in the countdown `frame()` runs before the ticks of a draw, in the
race after them. Today's Node loop always runs it before. So at the Go the game's order has two draws'
ticks in a row with no `frame()` between, and Node's has not [read, in `stepRace` of `src/main.js`]. The
first turn of the race can start one draw later, and the whole heat can differ, **without any fault in
the worker**. The design overlooks this. It is why 1a uses today's loop and 1b has T's loop on both
sides. Race T's loop at 1 tick of 1/60 s with the instant engine against today's unpaced heat on 10
seeds, and report whether they are equal. Either result is fine.

**If 1a or 1b fails:** stop building on it. Find the first tick at which the two heats differ. Compare
`heat.intents` first, then what each side asked its engine: the messages on one side, and on the other
the calls of the instant engine, logged by a wrapper round its `call`, `record` and `transaction`. T's
trace and its comparison name the first difference (claim). Report the first question or intent that
departs, its rider and tick, and why. If the cause is in your own files, fix it and start again. If
it is anywhere else, push what is worth keeping, race no experiment, and report the cause. That is then
the result of this job.

## 5. The other proofs, in this order

Each needs its command and its result in the report. Put a short form of each in the tests (one course,
one or two seeds) and run the longer form from a scratch script. `tests/slow-worker.test.js` runs on
CI's shared runners: aim for under 60 s in all and report its time.

2. **It replays from its tape with Relate absent.** Race heats with delays that make turns late. Then
   build a new `Heat` with the same field, call `tapedMinds(copy, intents, brains)` from `minds.js` and
   step it **with the same tick length**: events, finish times and intents must be equal. See `again()`
   in `tests/mind-trees.test.js`. Both rule sets, 60 and 30.
3. **A silent mind races exactly as its control** at each row of the table in section 3, rules 2 and 3,
   Rising Wolf and Logan Pass, seeds 4 and 5. Two kinds of silence: a worker that answers no message
   once the minds are open, and one that answers every read of a turn with null. Let the first kind
   answer again, or end it through `onerror`, before you close the field, or closing waits for ever.
   Compare with `frozenWatch` of `scripts/relate/frozen-policies.mjs`, as the test "silent minds race
   exactly as policy" in `tests/intent.test.js` does.
4. **The same seed gives the same heat twice,** also while other work loads the machine.
5. **Clock, queue and luck restart with each heat:** seed 2 raced second on an engine equals seed 2 raced
   first on a fresh one, with delays.
6. **The rules of a slow turn,** with delays made for the purpose:
   - A slow read is counted late and takes effect on the first tick after its answer is handled.
   - One timeout is retried once, at once. Two are a missed turn: no intent, no record.
   - A record that fails (let the worker answer `record` with an error) joins the next one. Once more
     than three wait, the oldest is dropped, its observations are counted and its strikes passed on.
   - Work queued ahead of a rider costs it one draw, not two.
7. **A heat that writes its own trace replays from it,** exactly. A trace with one answer moved a draw
   later does not, and the first difference is named.
8. **A slow heat with the heat graph and the storyteller runs to its end** with no player in the field.
9. **Nothing old moved.** `node --test tests/golden-heats.test.js tests/heat.test.js
   tests/rival-policy.test.js tests/race-client.test.js tests/mind-loop.test.js
   tests/mind-trees.test.js tests/mind-record.test.js tests/intent.test.js`. And at BASE and at your
   head the same output from `node scripts/relate/compare.mjs --courses rising-wolf,logan-pass
   --seeds 10 --rules 2 --fps unpaced --json`, again with `--rules 3`, and again with `--fps 30`.
   These use no `--candidate`, so its fault does not matter.

Then the hand-off checks of `common.md`, `pnpm size` included. **Push at that point, before the
experiment:** the builder of piece A needs your worker for its proofs. If time runs short, the proofs come
before the experiment.

## 6. The first experiment

**Question.** On Rising Wolf, at 30 drawn frames, does learning about struck trees still save falls when
the device is four times slower? Rising Wolf is the course where it matters most: the control falls at a
tree about 10 times a heat there.

**Do not start it before proofs 1 to 9 hold.** Commit the code it runs on first and name that commit.

**The arms.** Write a scratch script outside the checkout around `runMindHeat`. Do not use `compare.mjs`:
it cannot pass a `device`, and its `--candidate on` mislabels arms.

- **On:** `runMindHeat` with its defaults, which are the game's default mind: `knows: 'saw'` (a rider
  learns of a tree it hit or saw another rider hit), `teach: 'strikes'`, five turns a second.
- **Off:** the same with `knows: 'none'`, and nothing else changed.
- **Control:** `runHeat` with `dt` 1/90 (claim) on policy `v2` (rules 2) or `v3` (rules 3). T raced
  this control on these seeds. If its report names the same field (eight riders, normal difficulty),
  your figures must equal its own.

Field and start: `heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy: 'mind' })`,
then `const entries = setup.make()`, and pass `start: setup.start`, `lines: setup.lines`,
`brains: entries.brains` and `...setup.options`, as `raceField` in `compare.mjs` does, with `seed`,
`rules` (its default is `'2'`, so pass `'3'` for rules 3), `engine`, `world` (`courseWorld`),
`fps: '30'` and `device`. Keep the default
mass start: a pursuit start races held-out seeds by itself.

**Size.** Seeds 1 to 100, rules 2 and 3, delays 1x and 4x, on and off: 800 heats, and 200 control heats.
Time five heats first and plan from that; if it cannot all fit, race fewer seeds, from 1 up and the same
ones in every arm, and say so. Split the seeds over worker threads with an engine each, as
`compare.mjs` does. Write each heat's result to a scratch file as it ends, so that a break loses little.

**The hand-set times,** in ms. "Median / p95" means a lognormal curve through both:
`median * exp(ln(p95 / median) / 1.645 * z)`, z being the normal value of the rank. Figures without a mark
were measured in the race worker at `53fa118` (GitHub run 51356130541; Battery saver setting, two
turns a second; one sample at 1x, the mean of two at 4x). A star marks a guess, or a figure from few
calls or another run.

| What | 1x | 4x |
| --- | --- | --- |
| `mind.turn` | 1.2 / 2.5 | 5.8 / 12.2 |
| `mind.turnAhead` | 3.0 / 5.0 * | 9.4 / 14.9 * |
| `mind.sawSnow` | 2.2 / 4.7 | 12.6 / 30.9 |
| `mind.reviseLocal` | 1.9 / 5.6 | 10.6 / 29.0 |
| `mind.report` | 2.0 / 4.7 | 10.9 / 21.5 |
| `mind.witness` | 1.4 / 2.2 | 7.1 / 14.5 |
| `mind.cleanPass` | 2.1 / 4.0 | 11.5 / 24.6 |
| `mind.react` | 2.4 / 7.7 * | 11.2 / 23.9 * |
| `mind.defendMate` | 3.0 / 4.5 * | 16.0 / 22.7 * |
| `mind.intends` | 1.1 / 2.1 * | 9.6 / 19.0 * |
| `mind.recordStrike` | 4.3 / 6.4 * | 22.6 / 58.7 * |
| A record beside its statements | 0.7 / 1.5 * | 2.5 / 6 * |
| A heat graph write (whole message) | 2 / 6 * | 10 / 25 * |
| A stories poll (whole message) | 2 / 5 * | 9 / 18 * |
| Any message of the countdown exchange | 1 / 3 * | 5 / 12 * |
| Transit, each way | 0.5 * | 2 * |
| Page cost to send / to receive | 0.05 / 1.5 and 0.03 / 0.3 * | 0.3 / 3 and 0.1 / 0.8 * |
| Timeout of `mind.turn`, first attempt | 0 | 3.8% (25 of 658) |
| Timeout of `mind.turnAhead`, first attempt | 0 * | 36% (4 of 11) * |
| Timeout of either, second attempt | 0 | 4% * |
| Time a stopped attempt took | not needed | 9 / 13 * |

The 4x times of the two turn reads include the stopped attempts, so they are a little long. All 29
retries in that run succeeded. For any other statement a race sends, set a value by the nearest one
here, and list each in the report with how often it was sent. "4x" means four times slower than one
GitHub runner, and those runners differ among themselves by about two times. It is not a phone.

**What to measure in each heat.**

- **Outcomes:** falls; falls at a tree and repeat falls at a tree already struck (`treeFalls` in
  `mind-measures.mjs`, with `courseLattice(course).trees`); overtakes a kilometre; mean finish time.
- **Turn timing,** which explains outcomes and is no evidence of an effect:
  - Turns per rider per second, and the gap between a rider's turns, median and 90th percentile.
  - Turns late, missed and retried, and records failed or dropped.
  - The time from the start of a turn to the handling of its decision's answer, and the age of a
    decision when it took effect, in ms, median and 95th percentile. The second is 133 ms at 30 for
    every turn that is not late, so the first is the one that shows how near the limit it came.
  - For holds that name a struck tree (`heat.intents`, an entry's `holds` with `cause.kind`
    `'trunk'` and the strike's number `cause.seq`): the time from the strike to the hold, and the
    metres left to the tree when the hold began. A rider starts to steer at 60 m (`HOLDS.before` in
    `src/rivals/holds.js`) and sees 80 m ahead. Give the share that began at 60 m or more, the share
    later, and the share of learned strikes that never became a hold: each `record` message your
    worker receives lists the strikes a rider writes, in `records[].strikes`, with the same `seq`.
    Count each rider and `seq` once (a fall is added in a second row), and leave out trees the rider
    was already past.

**How to read it,** fixed now. For each seed take on minus off for each rule set, and the mean of the two.
Give mean and 95% interval over the 100 seeds with `estimate()` of `scripts/relate/split-field.mjs`.

- **Present** at a delay: the interval of the two rule sets together lies wholly below zero. **Not
  shown:** it does not.
- Give the paired difference between the effect at 4x and at 1x, with its interval.
- Report each rule set alone as well, and all outcomes, the ones that go the wrong way included.

For scale: an earlier run on the same seeds, at 30 frames with today's instant answers and ticks, had
12.92 falls a heat without learning and 11.47 with it under rules 2, and 12.09 and 11.29 under rules 3.
It used a **stand-in**, a JavaScript model of the graph (`scripts/relate/stand-in.mjs`), whose heats
equalled the built graph's in 794 of 800. An interval over both rule sets was about 0.34 wide on each
side, so a loss of half the effect would just show.

**If the effect is gone at 4x,** that is a result, not a failure of your job. Report it with the turn
timing at 1x and 4x side by side, and say which step used up the distance: waiting for a turn, the
record, the wait for the rider's next turn, a timeout, or the 12 ticks. The design proposes a remedy, a
turn at once for a rider that has just seen a strike ahead. **Do not build it here,** and change no
mind setting to win the effect back.

**If time is left,** in this order: on and off at 30 with zero delay (what the ticks and the draw rate
change by themselves), then with every 4x time multiplied by three. Label both as extra.

These are tuning seeds and hand-set times. The experiment tells us where to look and judges no mark.

## 7. Your report

As `common.md` says, within its length (use tables), and add:

1. **The answer to section 4** in the first lines: is the zero-delay heat the unpaced heat, in how many
   pairs of how many, and what T's loop at 1/60 s gave.
2. **Each proof** with its command and result.
3. **The experiment:** a table of falls a heat for control, off and on, at 1x and 4x, for rules 2, 3 and
   both, with on minus off and its interval; a table of the other outcomes; one of turn timing; and the
   options passed to `runMindHeat`. Add the falls of seeds 1 to 10 in each arm, so that a verifier can
   check your heats without your script.
4. **For piece A:** how to write and replay a trace, with an example call.
5. **For piece D:** the `device` option and its values, what `--device none|1x|4x` has to pass, how the
   control gets the same ticks, and where each figure of a column is read from (late, missed, retries,
   turns per second, decision age, metres left).
6. **For piece C:** the final shape of the table of times, every statement a default heat sends with its
   count (Rising Wolf and Logan Pass, both rule sets), and what the key of the hash is.
7. **What you found wrong** in the design, in T or in this brief.

Never call a count of intents, holds or turns an effect.
