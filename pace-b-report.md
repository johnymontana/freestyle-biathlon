# Report: work 2, piece B (the simulated race worker in Node)

## 1. Outcome

- **Is the zero-delay heat the unpaced heat? Yes, in 60 of 60 pairs** (proof 1a) **[run]**. In T's loop at the game's ticks, zero delay equals the instant engine in 40 of 40 pairs (proof 1b), with and without the heat graph and stories **[run]**.
- **T's loop at 1 tick of 1/60 s is not today's unpaced heat: 0 of 20 equal** **[run]**. In the three I looked at, the first intent takes effect one tick later, which is T's finding about the Go. `unpaced` keeps `runMindHeat`'s own loop.
- Piece B is built and pushed: `claude/relate-pace-b` at **`468c330`**, on BASE `42adbcc`. All nine proofs hold. `pnpm test` is green (2,029 pass, 0 fail).
- **Learning about struck trees still saves falls on the slow device.** Rising Wolf, 30 frames, seeds 1 to 100, both rule sets together, on minus off: **-1.08 falls a heat [-1.36, -0.79] at 4x**, -1.20 [-1.50, -0.90] at 1x. By the brief's rule the effect is **present** at both. These are hand-set times on tuning seeds, so they judge no mark.
- No turn was late at 1x or 4x. A slow device costs turns (about 25% fewer at 4x), not punctuality.

The remote `claude/relate-pace-t` was still at `42adbcc` when I finished, and no message reached me, so nothing was merged.

## 2. What changed

One commit, `468c330`.

| File | What and why |
| --- | --- |
| `src/relate/race-client.js` | `connectRace(worker, observe, { now, cost })`. Defaults are today's behaviour, and `now` looks up `performance.now` at each call. The only shipped file |
| `scripts/relate/slow-worker.mjs` (new) | The worker: clock, queue, luck, delivery, trace writing and replay; the hand-set times |
| `scripts/relate/minds-runner.mjs` | The `device` option of `runMindHeat`, and `deviceTick(fps)` |
| `tests/race-client.test.js` | Two new tests of the third argument; no existing test changed |
| `tests/slow-worker.test.js` (new) | 12 tests, 56 s alone on this machine |

PR #432 also changes `race-client.js`, `minds-runner.mjs` and `race-client.test.js`; #408 changes the last two and #409 the last one. All are in the lane's own folders.

## 3. What I ran

All **[run]** on the code of `468c330`: 1a and 1b were raced again on the pushed commit, the others just before it on the same files. "Long form" is a scratch script with eight riders.

| Proof | How | Result |
| --- | --- | --- |
| 1a. Worker alone | `device: { stories: false }`, `fps: 'unpaced'`, against no device; Rising Wolf, Logan Pass, Garden Wall, rules 2 and 3, seeds 1-10 | 60 of 60 equal: intents, events, splits, finishes, scores, all counts |
| 1b. In T's loop | Rising Wolf, rules 2 and 3, seeds 1-10, 2 ticks of 1/120 s and 3 of 1/90 s | 40 of 40; with heat graph and stories also 40 of 40 |
| 2. Tape without Relate | Rules 2 and 3, 60 and 30, seeds 1-2, reads of 40-200 ms (242 to 421 late turns a heat) | 8 of 8 equal |
| 3. Silent minds | Rising Wolf and Logan Pass, rules 2 and 3, seeds 4-5, 60, 30 and unpaced, 4x times, both silences | 24 of 24 rows equal the control's digests |
| 4. Same seed twice | The 8 heats of proof 2 again with 8 threads on 4 cores | 8 of 8 trace digests equal |
| 5. Clean restart | Raced second on an engine, against first on a fresh one | 8 of 8 traces equal |
| 6. Rules of a slow turn | `tests/slow-worker.test.js` | Late, retry, two stops, failed record, one draw of waiting: all pass |
| 7. Replay of its own trace | `firstDifference(…, { answers: true })` | 8 of 8 `null`. With one answer moved a draw, 8 of 8 stop and name the message |
| 8. Heat graph and stories, no player | Every heat of section 4 | All ran to the end |
| 9. Nothing old moved | `compare.mjs --courses rising-wolf,logan-pass --seeds 10 --json`, rules 2 and 3, unpaced and 30, at BASE and head | 4 of 4 outputs byte-equal |

Hand-off checks:

| Check | Result |
| --- | --- |
| `pnpm format:check` | `All matched files use Prettier code style!` |
| `pnpm test`, alone on the machine | `tests 2031, pass 2029, fail 0, skipped 1, todo 1`. `race-client.test.js` passed this time. The listed files of proof 9 are part of this run |
| `pnpm build`, `pnpm offline` | exit 0 |
| `pnpm size` | All ok. All JS 578.7 KiB at BASE, 578.4 at head, of 581.6. The client's own chunk grew by 50 raw bytes; the total fell only through compression noise |

## 4. The experiment

Commit `468c330`. Rising Wolf, `fps: '30'`, seeds 1 to 100, mass start, eight riders, normal difficulty. 800 heats and 200 control heats, none missing.

Options to `runMindHeat`: `seed, rules, start, lines, brains, ...setup.options, engine` (`mindEngine({ worker: true })`), `world, fps: '30', device: { times: DEVICES['1x' or '4x'] }`; off adds `knows: 'none'`. The control is `runHeat` with `dt: 1/90` on v2 or v3. **Its figures equal T's** (falls 12.83 and 12.17, overtakes 35.13 and 35.55, finish 90.42 and 113.29).

### Falls a heat, with 95% intervals over seeds [run]

| Rules | Control | 1x off | 1x on | On - off at 1x | 4x off | 4x on | On - off at 4x | Effect at 4x minus at 1x |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | 12.83 | 12.84 | 11.81 | -1.03 [-1.48, -0.58] | 12.83 | 11.78 | -1.05 [-1.49, -0.61] | -0.02 [-0.55, 0.51] |
| 3 | 12.17 | 12.54 | 11.17 | -1.37 [-1.82, -0.92] | 12.36 | 11.26 | -1.10 [-1.48, -0.72] | +0.27 [-0.15, 0.69] |
| **both** | 12.50 | 12.69 | 11.49 | **-1.20 [-1.50, -0.90]** | 12.60 | 11.52 | **-1.08 [-1.36, -0.79]** | +0.13 [-0.20, 0.45] |

The full mind against the control, both rule sets: -1.01 [-1.39, -0.63] at 1x, -0.98 [-1.36, -0.60] at 4x.

### Other outcomes, both rule sets, on minus off [run]

| Outcome | Control | At 1x | At 4x |
| --- | --- | --- | --- |
| Falls at a tree | 10.28 | -1.15 [-1.44, -0.86] | -1.04 [-1.30, -0.78] |
| Repeat falls at a struck tree | 5.46 | -1.31 [-1.55, -1.06] | -1.25 [-1.50, -0.99] |
| Overtakes a km | 35.34 | +0.57 [0.18, 0.96] | +0.64 [0.20, 1.07] |
| Mean finish, s | 101.86 | -0.36 [-0.51, -0.22] | -0.32 [-0.45, -0.18] |
| Balance falls | 0.38 | +0.02 [-0.00, 0.04] | -0.02 [-0.04, 0.01] |

- No outcome went clearly the wrong way.
- On overtakes with rules 2 alone, neither interval excludes 0 (+0.31 [-0.38, 0.99] at 1x, +0.61 [-0.06, 1.27] at 4x).
- With rules 3 the finish-time gain is smaller at 4x than at 1x, by 0.21 s [0.03, 0.39].

### Turn timing (explains outcomes, no evidence of an effect) [run]

The "on" arm; rules 2 / rules 3.

| | 1x | 4x |
| --- | --- | --- |
| Turns a rider a second, start to finish, range time included | 3.16 / 2.55 | 2.37 / 1.95 |
| Gap between a rider's turns, median and p90, ms | 267, 300 / 267, 300 | 367, 500 / 333, 467 |
| Turns late, all 100 heats | 0 / 0 | 0 / 0 |
| Turns missed a heat | 0 / 0 | 3.1 / 3.2 |
| Reads retried a heat | 0 / 0 | 76 / 77 |
| Records failed or dropped | 0 / 0 | 0 / 0 |
| Start of turn to answer, median / p95 / max, ms | 2.2 / 3.7 / 10.0 and 2.2 / 3.7 / 10.9 | 10.0 / 20.3 / 67.9 and 10.0 / 20.2 / 79.4 |
| Age of a decision as it took effect, median and p95 | 133, 133 | 133, 133 |

**Struck trees learned while still ahead of the rider:**

| | 1x | 4x |
| --- | --- | --- |
| Strikes learned a heat | 13.1 / 11.1 | 13.9 / 11.9 |
| Hold began 60 m or more away | 8% / 8% | 4% / 3% |
| Hold began later | 67% / 70% | 59% / 60% |
| Never became a hold | 17% / 15% | 28% / 28% |
| Trunk already held through an earlier strike | 8% / 7% | 9% / 8% |
| Metres left when the hold began, median | 30 / 29 | 27 / 28 |
| Metres left at the strike itself, median (of those that became holds) | 43 / 43 | 49 / 49 |
| Strike to hold, median / p95, ms | 533 / 700 and 533 / 689 | 844 / 1,278 and 833 / 1,233 |

Mean time per step from strike to hold, rules 2:

| Step | 1x, ms | 4x, ms |
| --- | --- | --- |
| Waiting for the turn that sees it | 134 | 249 |
| Record | under a draw | 46 |
| Waiting for the rider's next turn | 275 | 442 |
| The 12 ticks | 133 | 133 |

So **waiting for turns uses the distance**, not the answers. Most strikes happen less than 60 m ahead, so few holds could begin in full time even at 1x.

### Extra: zero delay, and 4x times three [run]

800 more heats, same seeds. "Three times 4x" multiplies all times but not the timeout rates.

| Falls, both rule sets | Off | On | On - off |
| --- | --- | --- | --- |
| Zero delay | 12.83 | 11.41 | -1.42 [-1.71, -1.13] |
| 4x times three | 12.67 | 12.12 | -0.55 [-0.79, -0.31] |

- At three times 4x the effect is still present but about half: it is smaller than at 4x by 0.53 [0.20, 0.85].
- There a rider gets about one turn a second, and 58 to 61% of learned strikes never become a hold. The first late turns appear, about 0.5 a heat.
- Against zero delay, 4x loses 0.35 [0.04, 0.65].

### Falls for seeds 1 to 10, for a verifier [run]

| Rules, arm | Seeds 1 to 10 |
| --- | --- |
| 2, control | 10 17 8 15 10 13 11 17 12 15 |
| 2, on 1x | 11 16 10 11 9 11 9 11 13 13 |
| 2, off 1x | 11 17 9 15 10 12 11 15 12 15 |
| 2, on 4x | 10 16 11 16 9 13 13 10 13 9 |
| 2, off 4x | 10 17 9 14 10 13 13 11 12 15 |
| 3, control | 14 13 7 11 13 18 12 13 12 12 |
| 3, on 1x | 10 12 11 9 10 13 12 13 9 11 |
| 3, off 1x | 14 13 17 10 13 19 12 12 12 12 |
| 3, on 4x | 12 12 15 9 12 15 15 13 11 12 |
| 3, off 4x | 14 13 17 11 13 18 17 11 12 12 |

## 5. Not verified

- **No browser.** Nothing here shows that the model of time matches a real worker; that is piece A's proof. `test:e2e`, `test:frames` and `pnpm perf` were not run, though a shipped file changed.
- A dead engine in mid-heat (`failed: true`) is built but no test covers it.
- Replay was tested on Node's own traces only, with draws of one length. Draws of 3 or 4 ticks, and two turns a second, are supported by the code and untested.
- Holds up from page work are modelled only by `busyMs`, raced in one test. The time a message costs the page counts against the 2 ms budget but does not delay other answers.
- Only one course and 30 frames were in the experiment. 60 frames with delays was raced in proofs only.
- Pursuit and interval starts, learning across heats, and comparison arms other than the default mind were not raced with a device.

## 6. For the orchestrator

### For piece A: traces

```js
const run = (device, more) => runMindHeat(course, entries, {
  seed, rules, start, lines, brains: entries.brains, engine, world, ...setup.options, fps: '30', ...more, device })
// Write
const { device: { trace } } = await run({ times: DEVICES['4x'], trace: { options, commit, engine: version } })
// Replay (make fresh entries), then compare
const again = await run({ replay: trace }, { rate: 2 })
firstDifference(trace, again.device.trace, { answers: true })   // null when they match
```

A page's trace replays only if it follows the same conventions:

1. It **starts after the client's `ready` and after the world has opened**; neither is in it.
2. The minds open first, then `openHeatSession` on `playerView(heat)`. Both are awaited before the first draw.
3. The loop runs with `player: null`, eight minds, and the story after `frame()` (`storyTurn`).
4. Call `finish(field.stats)` **right after the last draw, before closing** anything.

- `rate`, `knows` and the other mind options are not read from the trace: pass them. Course, seed and rules are checked.
- A message that differs throws `the trace does not expect message N (name) in draw D: …`. So does an expected answer to a message never sent.
- A trace has one `took` for a whole record, so a replay spreads it evenly over the record's statements. That reaches only the reported statement times, not the race.
- `unpaced` heats neither write nor replay traces: their order is not the game's loop.

### For piece D: the `device` option

`device: { times, stories = true, busyMs = 0, trace, replay, answer }`. `--device none|1x|4x` passes `{ times: DEVICES[name] }`; `answer` is for tests. A device always uses the game's budgets and ticks. For the control, pass `dt: deviceTick(fps)` to `runHeat`.

The result gains `device: { messages, trace, told }`.

| Figure | Where |
| --- | --- |
| Late, missed, retries, records | `field.stats`, as today |
| Turns a second | `field.stats.turns` over the riders' summed finish times |
| Turn gap | `sent` of a rider's successive reads (`mind.turn`, `mind.turnAhead`) with `attempt` 1 |
| Decision answer time | `handled` of the last attempt minus `sent` of the first |
| Decision age | `max(12, handledTick + 1 - tick)` ticks, `tick` being the first attempt's |
| Strikes learned | `strikes` (`{ seq, d }`) on `record` messages; count each rider and `seq` once |
| Metres left | the first `heat.intents` entry whose `holds` has that `cause.seq`, and the rider's place at its tick, collected with `each` |

A device heat took about 6 s alone, as a heat without one does. 1,000 heats took about 25 minutes on four threads.

### For piece C: the table of times

As the brief suggests, with the names settled: `service(name, rank)`, `recordFixed(rank)`, `timeoutRate(name, attempt)`, `stopped(name, rank)`, `transit(rank)`, `send(rank)`, `receive(rank)`. `name` is the statement for a `call`, else the op: `stories`, `writeSteps`, `readSnapshot`, `seed`, `begin`, `commit`, `abort`, `free`. Those are whole-message times. `service` must throw for a name it lacks; the heat then stops with that error.

**The key of the hash** (SHA-1): heat seed, rider id (or the op, for a message of no rider), heat tick (or `draw N` during the countdown), name, attempt. A last word gives each use its own rank: `work`, `stopped`, `there`, `back`, `send`, `receive`. So transit and page cost do not move with service time; all parts of one record do share a rank.

**Sent in a default heat**, mean over seeds 1-5, zero delay, 30 frames **[run]**:

| Name | Rising Wolf, rules 2 / 3 | Logan Pass, rules 2 / 3 |
| --- | --- | --- |
| `mind.turn` | 2,337 / 2,368 | 2,181 / 2,221 |
| `mind.turnAhead` | 43 / 55 | 0 / 0 |
| `record` messages | 880 / 858 | 127 / 109 |
| `mind.sawSnow` | 731 / 740 | 0 / 0 |
| `mind.reviseLocal` | 299 / 308 | 0 / 0 |
| `mind.report` | 125 / 99 | 84 / 66 |
| `mind.witness` | 93 / 73 | 60 / 57 |
| `mind.cleanPass` | 59 / 53 | 37 / 43 |
| `mind.recordStrike` | 37 / 30 | 0 / 0 |
| `mind.react` | 27 / 19 | 20 / 16 |
| `mind.defendMate` | 23 / 17 | 16 / 12 |
| `mind.intends` | 9 / 7 | 2 / 0.4 |
| `writeSteps` (heat graph) | 885 / 865 | 875 / 884 |
| `stories` | 156 / 165 | 156 / 168 |

Countdown exchange, the same for both rule sets, Rising Wolf (Logan Pass within about one):

- `begin` and `commit`: 57 each.
- `mind.failedTips`, `mind.listen`, `paddock.offers`, `paddock.delivered`, `paddock.loadShows`: 49 each.
- `mind.firstTips` 13, `mind.reviseTips` 2, `readSnapshot` 8, `paddock.loadClaims` 8, `paddock.loadOffers` 8, `seed` 1.

**Values I set by the nearest one.** None of these was sent in those 20 heats; I did not count them in the experiment's heats.

- `mind.crashed` and `mind.absent` take `mind.sawSnow`'s time.
- `mind.revise`, `mind.reviseSeen` and `mind.reviseTold` take `mind.reviseLocal`'s.
- `abort`, `free`, `paddock.loadShared` and `paddock.linkHeard` take the exchange's.

Arms with routes, payoffs or trials send statements with no hand-set time, and will stop by name.

### Decisions I took

- **Neither channel lets a message overtake another.** The brief's formula alone would allow it when transit varies; a browser's message channel does not.
- The hand-set times live in `slow-worker.mjs`, labelled as such, so the experiment repeats from the commit. Piece C should replace them.
- Closing answers whatever was withheld, so a silent worker cannot hang a heat.
- `runMindHeat` forces the game's budgets when a `device` is given, even if `budgetMs` is passed.

### What I found wrong or different

- **Silence.** With a worker that answers nothing, a paced field starts exactly one turn, not one per rider: no turn starts beside one still in flight.
- **Late turns.** The brief expects the game's shorter ticks to bring late turns into view. With these times they do not, up to 4x at 30 frames. If measured times agree, the late mark says little about a slow device, and turns a second is the figure to watch **[inferred]**.
- I found no fault in T's code.

### For the maintainer

Nothing needed now. The remedy in the design, a turn at once for a rider that has just seen a strike ahead, addresses the step that uses the most distance (waiting for turns), but at 4x the effect holds without it.


---

## Later message of the same builder

Piece B, reply to your 18:33 message. I have read it and `pace-t-verify-report.md`. My branch is unchanged at 468c330, and I have not merged `claude/relate-pace-t2`: you have not named a commit to merge.

**No hang, in T's loop or mine.** I misread three waits that ran at the same moment as thirty minutes; only ten had passed. The run went on and finished all 1,000 heats. N4 cannot arise in my code: I pass `player: null` to `fieldLoop`, and `limit` bounds the loop.

**1. `answers: true`.** Every trace comparison in my proofs and in tests/slow-worker.test.js already passes it. What was compared: draws, messages (name, op, graph, draw, digest, gap, place, error), intents, events, splits, finishes, counts. Not compared: page costs, worker times, `took`. My output did not print that list; `compareTraces().text` on pace-t2 will.

**2. To run again once the fix is merged:**
- Proof 7 (replay from its own trace, and the moved answer) and the replay test: blind to tx and pair today.
- Proofs 4 and 5: they compare whole traces, so they are blind to tx and pair in the same way. Their events, intents and results were compared in full.
- Not 1a, 1b, 2, 3, 6, 8, 9 or the experiment: none uses a trace. A null result was never affected by the Go being placed in draw 0; that only chooses which difference is named first.

**I tried the merge in a scratch clone, pushed nowhere [run]:** 468c330 with pace-t2 at b9e3bfb merges cleanly and tests/slow-worker.test.js passes 12 of 12. I ran no other test on it.

**One follow-up in my file after the merge [read].** The check my replay makes as each message is sent (`expect` in slow-worker.mjs) compares name, op, graph, draw and digest. It needs `tx` and `pair` added; until then a call moved into or out of a transaction is found by the comparison afterwards and does not stop the replay at once. Also, format 2 numbers `pair` graphs together with the others, so replaying an old format 1 trace could be refused over a graph number. Record traces in format 2.

**3. The real clock.** All my proofs run on the simulated clock. For a browser's trace, replay decides nothing by time: each answer is handled in its recorded gap and place, with its recorded `took`, error and page costs, and each draw has its recorded length and ticks. So an answer that crossed a draw boundary on the real clock is replayed on the side where the page handled it, and a message sent in another draw than recorded is an error, not tolerated. Two browser traces of one heat may differ; each should replay from itself. Untested against a real browser trace.

**4. Contact.** Nothing to change. Mind and control race at the same step in every cell (`deviceTick(fps)`), 1/90 s in the experiment, and I corrected for nothing.

Name the pace-t2 commit when it is verified, and I will merge it, add `tx` and `pair` to the check, and run proofs 4, 5, 7 and the tests again.
