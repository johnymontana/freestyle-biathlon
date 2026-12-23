# Job: work 2, piece A (a page that keeps real time, and the proof in the browser)

Read `common.md` first, then this, then the two files named below. You are a **builder**.

- **Your checkout:** the head of `claude/relate-pace-t`. **Your branch:** `claude/relate-pace-a`.
  Create it from that checkout and push only there. Note `git rev-parse HEAD` before your first
  commit: this brief calls it **BASE**.
- **`pace-t-report.md`**, beside this file: the report of piece T, whose code you build on. Its
  interface note gives the exports you must use. This brief was written before piece T was pushed, so
  every name marked **(T)** is a claim: take the real one from that report and the code.
- **`work2-design.md`**, beside this file: the design of work 2, already corrected by a checker. Read
  it once in full. You build its section "A. The measuring page and the proof in the browser". It
  cites the orchestrator's own files (`B/...`, `/home/user/...`, `/tmp/...`), which you cannot open
  and do not need. Its line numbers are from an older commit: find code by what it says. Where this
  brief and the design differ, this brief is newer.

Everything here about the code was read at commit `53fa118` of `claude/relate-decisions`.

## Words used here

- **Mind:** a rival's private graph and the code that plans over it. **Control:** the frozen rule
  policy a mind is compared with (v2 under rules 2, v3 under rules 3).
- **Race worker:** `src/relate/race-worker.js`, the browser worker that runs every race graph.
- **Turn:** a rider reads its graph once, decides, then sends at most one record of what it saw. The
  decision is due 12 heat ticks after the turn began. Ready by then is **on time**; not ready is
  **late**; no answer is **missed**.
- **Draw:** one drawn frame. **Rate of turns:** how often a rider may think, at most twice a second
  on the Battery saver setting and five times on the others (`rateFor` in `src/relate/scheduler.js`).
- **1x, 4x, 6x:** how much the browser's processor is slowed. **Tuning seeds:** heat seeds 1 to 100.
- **Today's frame test:** `tests/browser/frame-budget.spec.js`, run by `pnpm test:frames`.

## Why this job exists

Minds are judged in Node, where a worker's answer costs no time. In the game it comes back some
frames later, and a slow device loses turns. Work 2 puts that delay into the Node comparison. Piece B
builds a simulated race worker there. Piece C turns browser measurements into a committed file of
times that it uses. **You build the page those measurements come from, and the recording that proves
the simulation right.**

Today's frame test cannot supply them. It draws the scene in software, about 11 frames for each race
second, and the race loses time whenever a frame exceeds 0.12 s. An answer there has far longer to
arrive than on a real device, so its "0 late" proves little. It also runs only the Battery saver
setting. Your page draws no scene, so it can keep real time.

The maintainer decided (issue #430):

- **Decision 18:** late turns under 2% and at least 90% of finished turns committing all their writes,
  both at four times slowdown, are judged on this page, at **two and at five turns a second**. Today's
  frame test stays as a quick regression check. A miss is fixed by design, in another job.
- **Decision 17:** falls and overtakes will be judged at 60 and 30 draws a second at normal speed,
  with an unpaced and a four-times-slower column reported beside them. Each feature's on-against-off
  difference must also show on the slow column. The paced and slow columns use your times.

## The job has two parts

**Part 1, always:** the page, the recordings, the marks, the measurements. It needs only piece T.

**Part 2, only if your prompt names a commit of piece B:** proofs 1 and 2, which need B's
`scripts/relate/slow-worker.mjs`. Then merge exactly that commit into your branch with an ordinary
merge. If the prompt names none, do not start part 2, even if a branch `claude/relate-pace-b` exists:
it may be half finished. Then commit no empty, skipped or "todo" test for the proofs. Say in the
report that they are open.

## Files

You may create, all in `tests/browser/`:

| File | What it is |
| --- | --- |
| `pace.html` | The page, as small as `career.html` |
| `pace-harness.js` | Runs in the page: builds the heat, drives it, records |
| `pace-worker.js` | Wraps the real race worker and notes times inside it |
| `pace.spec.js` | Node side: server, browser, slowdown, checks, files, marks (later the proofs) |

You may edit one: `tests/browser/race-worker-cpu.js`. Export the function that opens the slowed
renderer (`raceFrame`) and `calibrate`. Today `raceFrame` returns only the renderer's origin and
prints its calibration times; let your page get those times, and let it pass a worker path where that
is needed. `attachWorker` in that file looks inside messages at 6x until seven minds have opened;
your page has eight and does not need it, so let the caller switch it off. Today's frame test must
behave exactly as before.

On 2026-12-23 this file was changed by one open pull request, #432, which is this lane's own. That
does not stop you. Repeat the check in `common.md` for any other.

**Do not touch:**

- Piece B's files: `src/relate/race-client.js`, `scripts/relate/slow-worker.mjs`,
  `scripts/relate/minds-runner.mjs`, `tests/race-client.test.js`, `tests/slow-worker.test.js`.
- Anything else under `src/`, above all `minds.js`, `scheduler.js`, `think.js`, `race-host.js`,
  `race-worker.js` and `main.js`. The shipped worker does not change.
- Piece T's files: `scripts/relate/heat-field.mjs`, `field-loop.mjs`, `turn-trace.mjs`,
  `heat-runner.mjs`, `tests/turn-trace.test.js` (all T). B builds on them at the same time.
- The comparison and judging tools: `compare.mjs`, `comparison-plan.mjs`, `mind-measures.mjs`,
  `effects.mjs`, `marks.mjs`, `measure-plan.mjs`, `experiment-plan.mjs`.
- `tests/browser/frame-budget.spec.js` and its limits, `package.json`, the workflows, the guides.

If you cannot build your piece without one of these, push what works, and report which file and why.

## Part 1: build

### The heat on the page

Build the same heat Node builds, with T's shared field code, so that Node can rebuild it later.

- Eight riders from the cast, all with minds, difficulty `normal`, mass start, policy `mind`: what
  `heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy: 'mind' })` gives in
  Node. The page needs T's version, which reads no files (T). Never use `start: 'pursuit'`: by
  default it first races another heat at seed + 100000, which is a held-out seed.
- Terrain: fetch `src/assets/geo/glacier.bin` (import it with `?url`), gunzip it with
  `DecompressionStream`, pass it to `unpack` of `src/terrain.js`. `src/main.js` does this near
  `heightUrl`. Lines: `loadLines` in `src/relate/lines.js`.
- World: `openWorld(engine, course, {})` from `src/relate/pack.js`. The empty third argument builds
  the course graph from the lattice, as Node does, instead of opening the shipped pack.
- Minds: `openMinds` as `openFieldMinds` in `src/main.js` calls it: `callMs: FRAME_CALL_MS`, `rate` 2 or
  5, the entries' `brains`, and **no switch for features**, so it is the built default mind.
- Heat graph and stories, which share the worker: `openHeatSession` (`src/relate/heat-session.js`) and
  `Storyteller` (`src/relate/stories.js`), called each draw as `tellStory` in `main.js` calls them.
  **`Storyteller.tick` throws in a heat with no player**, because it reads `heat.player.race`. Hand it
  T's view of the heat, which names one rider as the player (T). The heat itself stays untouched.
- Open the worker, world and minds before the first draw. The countdown is part of the recording: the
  start exchange, in which riders pass tips, sends messages in it.

### The loop

Drive T's draw loop (T) from `requestAnimationFrame`: on every callback for 60 draws a second, on every
second one for 30. The order of a draw is the game's (`stepRace` in `src/main.js`): in the countdown
`frame()`, then the ticks; in the race the ticks, then `frame()`; then the story.

- Pass the real time since the last draw, taken from the callback's own time stamp and clamped to
  0.12 s as `tick` in `src/main.js` does, in
  `ceil(dt / SUBSTEP)` equal ticks (`SUBSTEP` is 1/90 s, in `src/race.js`). That gives 2 ticks at 60
  draws. **At 30 it is a knife edge:** 33.333 ms gives 3 ticks and 33.334 ms gives 4. The comparison
  will use 3. Step as the game does all the same. If T's loop cannot take a different number of
  ticks in each draw, report it and use the nearest thing it offers. Record every `dt` as it was, do
  not round it, and report how many draws took 3 and 4.
- Race to the last finish, as Node does. On Rising Wolf that is about 100 seconds.
- Open a fresh page, with a fresh worker, for every heat, so that no heat depends on the one before it.

### The worker and the messages

- **At 1x** start a dedicated worker, as the game does, whose entry is `pace-worker.js`. **At 4x and
  6x** page and worker must both be slow. Chromium refuses a slowdown for a dedicated worker, so use
  the method of `race-worker-cpu.js`: the worker module runs in an invisible frame on `localhost`
  while the page is on `127.0.0.1`. That puts it in a renderer of its own, which is slowed
  separately and reached through a `MessagePort`. The browser needs the flag `--site-per-process`.
- `pace-worker.js` imports the real `race-worker.js`, then wraps `self.onmessage` and
  `self.postMessage`. It must work in both places. The frame method sets `self.postMessage` before the
  import and takes `self.onmessage` after it. Use no top-level `await`.
- Copy how `watchRaceWorker` hands the frame a `MessagePort` and gives the port a `terminate`.
- On the page, call `connectRace(worker, observe)` from `src/relate/race-client.js` with your own
  worker. Do not call `raceEngine()`: it starts the shipped worker. `observe` receives
  `('send' | 'receive', name, ms, error)` and gives the page's cost of each message.
- **Do not disturb what you measure.** The first read of `event.data` unpacks the message, and that
  belongs to the page's cost. Call the client's handler first, then read `event.data.id` yourself.
  `observe` runs inside the client's handler on receiving, and right after your `postMessage`
  returns on sending, so you can tell which message a cost belongs to. It gives no id. Do no work of
  your own inside `postMessage` beyond noting the time and the message: the client's timer is
  running there, and that time counts against the riders' 2 ms budget. Make the parameter digest
  inside `observe`, where the timer has stopped, or in the worker after the answer is sent. Say what
  your own recording costs a draw. In the worker, take the arrival time before the first read of
  `event.data`.
- **Line up the two clocks** with about 50 pings before the first draw and 50 after the last finish,
  answered by your wrapper and never passed to the engine. Take the offset from the fastest round
  trips. Report the error bound (half the shortest round trip) and the drift between the two sets.
  Send no ping during the heat.
- **A message that waits is not seen arriving.** The worker's code notices it only when it is free. So
  take transit only from messages that found the worker idle, and give waiting messages an arrival
  time estimated from that. Mark which is which.
- **Clock steps.** Chromium may round `performance.now()` to 0.1 ms on an ordinary page **(claim)**.
  Measure the step on page and worker and report it. Page costs are of that size.

### What a recording holds

One file per heat, in T's trace format, accepted by T's own check (T). Name it after every setting
(course, rules, seed, slowdown, draws, turns a second, kind of worker), so that no heat overwrites
another. It starts with the countdown; messages sent while loading are not part of it, unless T's
format says otherwise.

- **The heat:** course, seed, rules, options, rate of turns, draw rate, commit, engine version.
- **Each draw:** its `dt`, its ticks, and how long the page was busy with it.
- **Each message, in order:** kind and statement; a digest of its parameters without graph and
  transaction handles; the draw after which it was sent; when it was sent, reached the worker, began
  and ended there; the draw gap in which its answer was handled and its place in that gap; the page
  cost of sending and of receiving, **per message, never a sum per draw**; the error text if any; and
  the reply's `took`. The heat graph waits longer after a slow reply, so `took` decides which
  messages follow.
- **For piece C:** the reply's `sample` (time of the statement itself), and for a record its
  `result.calls`, a list of `[statement, ms]` for each statement it really ran. For a read that was
  stopped at the 8 ms limit: that it was stopped, whether it was the first or second attempt, and how
  long it held the worker (the error reply carries `sample` too). The limit is not sharp: in an
  older GitHub run at 4x the 95th percentile of `mind.turn` was 12.6 ms, though only 5 of 289 reads
  were stopped. `field.stats.calls` mixes stopped attempts with good ones; keep them apart.
- **The outcome:** `heat.intents`, `heat.events`, splits, finish times, and the counts of
  `field.stats`: turns, finished, on time, late, missed, retries, skipped, queue skips and
  every record count. JSON turns an infinite number or `NaN` into `null` and drops `undefined`:
  refuse to write the first two, and compare both sides after a trip through JSON.

If T's format has no place for a field, write it in a second file with the same name ending in
`.measure.json`, keyed by message number. Do not change T's format.

Also store, per heat: browser version, processor count and model, the time of the `calibrate` loop on
page and worker before and after slowing (for the dedicated worker, Playwright's `page.workers()` can
run it), the slowdown each reached, the date, and the clock figures above. "4x" means four times
slower than *this* machine, and machines differ by about two times, so the calibration time is what
makes figures comparable.

### Real time, or no recording

Refuse a heat if **more than 5% of its draws took over 1.5 times their length** (over 25 ms at 60, over
50 ms at 30). Write its file with a name that says so, and use it for nothing. Report for every heat:
the reached draw rate, the share of long draws, the longest draw, and race seconds against
wall-clock seconds. If the page cannot keep 60 or 30 at 4x or 6x, do not move the limit. Report the
rate it does keep: the design foresaw that case. A refused heat makes the run fail, after its file
is written. If the first two heats of a row in the table below are both refused, stop that row, report
it and go on to the next.

### Running it

`pace.spec.js` starts the Vite dev server and opens the page, as `career.spec.js` does, on a port of
its own, for example 4193 (4179, 4183, 4185, 4187 and 4191 are taken by other tests). Load the page
once and discard that load: the first one may reload while Vite prepares the engine package
**(claim)**. Settings come from the environment, in this form unless something in the code speaks
against it:

```sh
THROTTLE=4 DRAWS=30 TURNS=5 RULES=3 COURSES=rising-wolf SEEDS=1,2,3 PACE_OUT=<dir> \
  node --test tests/browser/pace.spec.js
```

- `PACE_OUT` is outside the checkout. Never commit a recording.
- **Write each file before any check on it runs,** so a missed mark never loses the data.
- With no settings it must run one smoke heat of about 20 race seconds at 1x, 30 draws and 5 turns
  a second, and say so. Test 1 then compares the part that was raced.
- `pnpm test` does not pick the file up: it takes only `tests/*.test.js` and `tests/timing/`. Leave
  it that way.

### The marks

At `THROTTLE=4` and 30 draws, for each rate of turns, pool the heats of the run and assert:

- `late / turns` under 0.02. `turns` counts turns started, as in today's frame test.
- `committed / (committed + failed)` at least 0.9. Turns with nothing to record (`empty`) or whose read
  failed (`unread`) are left out and printed, as in today's frame test.
- At least 150 finished turns.

At 60 draws and at 1x and 6x, print the same figures and assert none. The decision does not name a
draw rate, and 60 draws leave less time (12 ticks are 100 ms, against 133 ms with 3 ticks a draw), so
**always report 4x at 60 beside 4x at 30.** A miss is a finding: leave the test red, report the
figures, change no limit and no mind.

### Tests that need no other piece

1. **The page builds Node's heat.** Take one recording. In Node, rebuild the field, step it with the
   recorded `dt` list and ticks, and let `tapedMinds(heat, intents, brains)` of
   `src/relate/minds.js` replay the recorded intents with no Relate. Events, splits and finish times
   must equal the recording exactly. Do this for every heat you keep. Simulation code uses portable
   maths, so another machine is no excuse. A difference must name the first event that departs.
2. **The real-time check refuses** a made-up list of draws with 6% long ones and accepts one with 4%.
3. **The recording is complete:** every message sent has an answer or is named as open at the end; the
   counts agree with `field.stats`; every finished turn is in exactly one of `committed`, `failed`,
   `empty` and `unread`; `field.stats.worker` is true and `field.stats.failed` false; the page logs
   no error.
4. **The slowdown is real:** page and worker each reached more than half the asked factor at
   4x and 6x, as `raceFrame` already asserts for the worker. Print both factors.

## Part 1: measure

First `echo $PLAYWRIGHT_BROWSERS_PATH`: a cloud machine may already have the browser. If not, follow
`common.md`. The repository pins Playwright 1.66.1 in `pnpm-lock.yaml`. Report the browser's version.
Use seeds 1 to 3 below and no others: piece C needs heats nobody has used for its own check.

| Slowdown | Draws | Turns a second | Rules | Courses | Heats |
| --- | --- | --- | --- | --- | --- |
| 1x | 60 | 5 | 3 | Rising Wolf, Logan Pass | 3 each |
| 1x | 30 | 5 | 3 | Rising Wolf, Logan Pass | 3 each |
| 4x | 30 | 5 | 3 | Rising Wolf, Logan Pass | 3 each |
| 6x | 30 | 5 | 3 | Rising Wolf, Logan Pass | 3 each |
| 4x | 30 | 2 | 3 | Rising Wolf | 3 |
| 4x | 60 | 5 and 2 | 3 | Rising Wolf | 3 each |
| 1x | 60 | 2 | 3 | Rising Wolf | 1 |
| 1x, 4x, 6x | 30 | 5 | 2 | Rising Wolf | 1 each |
| 1x, worker in the second renderer | 30 | 5 | 3 | Rising Wolf | 1 |

The first four rows are the design's 24 heats. Rules 3 is what the game races by default; the rules
2 heats show whether other statements appear there. The last row shows what the second-renderer
method itself adds (`SLOW_RACE_WORKER=1`, as in today's frame test). That is 38 heats of about two
minutes each. Where the table says 1 heat, use seed 1. If time runs short, drop rows from the bottom
and say so. Run each row in the background with its output in a file. Nothing else may run on the
machine meanwhile. Keep the recordings until you have written the report: they stay on your machine,
so whatever the orchestrator needs from them must be in the report.

**Then today's frame test, for the overlap.** It needs `pnpm build` first.

```sh
THROTTLE=1 pnpm test:frames
THROTTLE=4 SLOW_RACE_WORKER=1 pnpm test:frames
```

On GitHub one sample took about 7 minutes at 1x and 14 to 16 at 4x, and the 4x run takes two to six
samples (older runs of this repository's workflow), so run it in the background. It also checks that
your edit of `race-worker-cpu.js` broke nothing. For the part of that file used only at 6x, add a
short `RACE_SECONDS=20 THROTTLE=6 SLOW_RACE_WORKER=1 pnpm test:frames`. If any of the three fails,
run the same command at BASE, in a second clone outside your checkout, and report both.

**What can be compared:** the worker's time per statement. The frame test prints lines of the form
`mind.turn 289 median 5.2 p95 12.6` (count, then ms). Your page has the same samples in
`field.stats.calls`, stopped attempts included in both. Compare them with your heats at two turns a
second, 1x and 4x, statement by statement. The page cost per message and the shares of timeouts can
be compared roughly. **What cannot:** late turns, turns per second and cost per draw, because the
frame test does not keep real time. Name the other differences beside the table: the frame test uses
the built worker and the shipped pack, has seven minds and a player, and stops after 60 race
seconds. Your page uses the dev server's worker, builds the world, has eight minds and races to the
finish. If a median with at least 50 samples on both sides differs by more than 15%, look for the
reason and report it. The dev server's worker is not known to be as fast as the built one.

## Part 2: the proofs (only with a commit of piece B)

**Proof 1, the model of time.** Node replays each recording through B's simulated worker: the same
`dt` list, each answer delivered in its recorded gap and place, recorded errors in place of running
the query, recorded page costs and `took`. These must match exactly:

1. the messages: kind, statement, parameter digest and draw, in order;
2. `heat.intents`, entry for entry;
3. `heat.events`, splits and finish times;
4. turns, finished, on time, late, missed, retries, skipped, queue skips and all record counts.

Run it on every heat you keep, at 1x, 4x and 6x. It passes only if all match. A difference must print
the first message or intent that departs, with T's comparison (T). **Two tests must show that it can
fail:** a recording with one answer moved a draw later, where that changes a decision, and one with a
changed intent. If it fails on real data, find the first cause and report it. Likely ones are an
order of page tasks nobody recorded, and rows that come back in another order from the web and Node
builds of the engine. Do not make the comparison looser.

It was **not yet confirmed**, when this was written, that B's simulated worker with no delay gives
exactly the unpaced heat. B's first test settles that. Read B's report, published beside
this file as `pace-b-report.md` if you were given a commit of B. If that test does not pass at
the commit you were given, stop part 2 and say so.

**Proof 2, the game itself.** Proof 1 shows that the model follows your page. This one shows that your
page follows the game.

- Open the built game with `?e2e&seed=1&relate=1&rivals=7&run=13`. `window.__rush.advance(SUBSTEP,
  { pilot: true })` runs the game's own `stepRace` for one tick, with a policy as the player. Pause
  between calls so the worker can answer.
- Record the messages through a replacement for `window.Worker`, as `watchRaceWorker` does.
- Node rebuilds that heat: seven minds, the pilot as player, the same difficulty and rules. It compares
  the message stream and the standings. Record messages carry the intents and what was seen, so this
  covers the decisions.
- The pilot is the policy `rival` with `pilotPersona` (exported by `src/e2e.js`) and the course's
  baked lines (`heatPilot` in `src/main.js`).
- `pilotInput` in `src/e2e.js` is not exported. Write its few lines again on the Node side. It makes a
  fresh key set at each `advance` call, so yours must too.
- 20 race seconds at 1x are enough. It has one tick a call and no draws, so it says nothing about 60
  or 30.

If the Node side cannot be rebuilt from what `main.js` sets up, say exactly what is missing.

Proof 3 (heats raced from the file of times match your page) belongs to piece C.

## What these machines cannot show

Write these limits into the report beside the figures:

- A cloud machine is one virtual machine with a shared processor. It is no player's device. No phone
  has been measured.
- The slowdown is a throttle through the browser's developer protocol. It slows the main thread of
  each renderer. Background work such as compiling WebAssembly may not be slowed **(claim)**. A
  device with little memory, or one that slows down as it warms up, is not modelled.
- The page draws no scene, so its busy time per draw leaves drawing out.
- Your figures are **indicative**. The committed times and the judged marks come from a later run on
  GitHub's runners. You start no such run.

## Before you push

- `pnpm format:check`, `pnpm test`, `pnpm build`, `pnpm offline`. Prettier's check does not cover
  `pace.html`; keep it tidy by hand. `pnpm size` is not needed, because no shipped code changes.
- `node --test tests/browser/pace.spec.js` with no settings.
- `BROWSERS=chromium pnpm test:career`: it uses the same dev server.
- `git diff --stat BASE..HEAD` lists only the five files above (in part 2 also what the merge of B
  brought). `git diff --stat BASE..HEAD -- src/` prints nothing in part 1.
- Look at the built files: neither `dist/` nor `Glacier-Rush.html` contains `pace-worker` or
  `pace-harness`.

Commit in steps: the edit of `race-worker-cpu.js`, the page and its recording, the checks and marks,
the proofs. Push when the page works and test 1 passes, **even if a mark is missed.**

## What your report must add

Beyond the sections in `common.md`. This report may be up to 20,000 characters. If it still does not
fit, shorten item 4 first: give all figures for statements with 100 samples or more, and only name and
count for the rest.

1. **BASE,** the head commit, browser version, processor count and model, Node version, and whether
   part 2 was done.
2. **The marks:** for 4x, one row for each draw rate (30, 60) and rate of turns (2, 5): heats, turns,
   finished, late, missed, retries, committed, failed, empty, unread, dropped, late share, commit
   share. Pool the heats and give the lowest and highest single heat. If 2% or more turns are late at
   30 draws, put that in the first line of the report.
3. **Keeping time:** per slowdown and draw rate, the figures of "Real time, or no recording", the share
   of draws with 3 and 4 ticks, and how many heats were refused.
4. **The times,** per slowdown, median, 95th percentile, maximum and count, with the lowest and highest
   median among the heats: each statement that ran; the whole decision answer from sending to
   handling; the whole record answer; transit; page cost of sending and receiving; page busy time per
   draw; the length of stopped reads. Then turns per rider per second and the gap between a rider's
   turns. Give the share of stopped reads for first and second attempts.
5. **The overlap table** with today's frame test, and a plain sentence: does the page reproduce it or
   not.
6. **Test 1** (and in part 2 proofs 1 and 2): heats matched out of heats tried.
7. **Interface note for piece C:** file names, a field-by-field description of what you write beyond
   T's format, units, which clock each time is on, which arrivals are estimated, an example of one
   message, the size of a file, and every statement the default mind and the heat graph sent, with
   its count, under rules 2 and under rules 3. Name any statement with fewer than 100 samples at a
   slowdown: piece C needs 101 quantiles for each.
8. **Note for the workflow on GitHub:** the exact commands per slowdown, what to install (Chromium
   only), whether a build is needed, minutes per heat, the files to upload and their size, the exit
   code when a mark is missed or a heat is refused, and what must run on the same runner.
9. **Two or three sentences for `CONTRIBUTING.md`** on how to run the page. Do not edit the guide.
