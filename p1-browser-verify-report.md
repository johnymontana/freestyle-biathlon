**FAIL: one blocker (B7).** S2 and W3 are fixed and hold. The new countdown check passes for a game in which no tip arrives before Go on a real 60 Hz page. GitHub's check at START has the same gap, so this is not a loss there. But HEAD's comment claims to cover it.

HEAD ea7b6802645f109e429bdd3da448a8788656d1d6, START 97371ae. Everything is [run] by me unless marked [read] or [inferred]. Machine: 4 processors, Node 22.24.

Browsers:
- **pin**: Playwright's own Chromium 1260, which installed here
- **wrap**: the 1243 wrapper
- **keep**: the wrapper with `CHROMIUM_KEEP_GL_SWITCHES=1`

Main figures:
- Three full 4x runs: 2,177 turns, 0 late, 0 missed, 0 unread, 0 failed.
- `pnpm test`: 2,051 pass, 0 fail.
- I read the fixer's report before forming my own view, because the start message lists it first.

## 1. Requirements

| | State | How shown |
|---|---|---|
| S2: unread turns in the share, missed with late | built | The reviewer's fault passes START and fails HEAD (section 5) |
| S2: every count asserted | built | Outcome sums are checked per sample. I looked for turns that end without an outcome: 3 Node heats to the finish (seeds 22961-22963, rules 3, 60 fps) left 1 open turn each, so the "at most seven" check is safe |
| S2: unit test for late | built | `tests/mind-late.test.js`: 2 pass, 2.1 s alone, so no shard entry. 6 of 6 faults in `minds.js` caught |
| W3: factor printed, under 0.85 not pooled | built | Section 3 |
| B7: proves its point on any machine | **partly** | Passes on all three browsers; misses the faults in V1 and V2 |
| Only three files changed | held | `git diff --stat`: 3 files, +258/-35 |
| No limit lowered | held | [read] the diff; the 16-step and 16.7 ms limits stay |
| Frozen policies | held | 911 heats on 14 courses, 0 differ |
| `dist/` unchanged | held | START and HEAD builds identical |

## 2. Findings

### V1, blocker: the countdown check passes when tips cannot arrive in three real seconds
**Where:** `tests/browser/frame-budget.spec.js:58-60, 356-360, 417`.

The comment at line 60 says the check "holds the steps to the time they would have had on" a 60 Hz screen. It does not. `tipDraws` uses `gateMs`, which is time inside the Relate engine only. Other time in the worker and time spent on messages are not counted. Line 357 calls it "time in the race worker", which is also wrong. Pacing also gives each counted 1/60 s far more real time (about half a second to a second a draw here), so slow replies fit in.

Two faults in `src/relate/race-worker.js`, each a fresh build:
- **P (slow publication).** After `const result = await host.dispatch(data, samples)`: `if (data.op === 'readSnapshot') samples.slow = performance.now() + 500; while (performance.now() < samples.slow);`
- **L (slow replies).** Before `self.postMessage(response)`: `if (data.op === 'begin' || data.op === 'commit' || (data.statement?.startsWith('mind.') && data.statement !== 'mind.turn')) await new Promise((r) => setTimeout(r, 300))`

For the truth I ran the same builds in real time, with WebGL draw calls replaced by empty functions. The page then really draws every 16.7 ms (median), or 33.3 ms when I skip every other frame.

| Build | Real 60 Hz: steps / tips | Real 30 Hz | HEAD's check, `THROTTLE=1`, 20 s race, wrap |
|---|---|---|---|
| unchanged | 59 / 43 (pin 57 / 41) | 59 / 43 | passes |
| P | 12 / **0** (pin 12 / 0) | 12 / 0 | **passes**, exit 0: 55 steps, 38 tips, tipDraws 21 |
| L | 11 / **0** (pin 11 / 0) | 11 / 0 | **passes**, exit 0: 22 steps, 5 tips, tipDraws 24 |

START's gate check:
- P passes on keep (20 steps).
- L **fails** on keep (14 steps) and passes on pin (21).
- So HEAD is weaker than START on one setup and equal on the browser GitHub uses.

The fixer's report says the 180-draw check counts worker time only. The code comment does not say so.

**Smallest fix:** at `THROTTLE=1`, make the WebGL2 draw calls empty until Go and drop the pacing. The countdown is then a real 60 Hz one, and "more than 16 steps" plus "a tip delivered" are enough. It told all three builds apart on both browsers. If the pacing stays, correct both comments and state the gap.

If you count this as a gap older than the change, V1 becomes a should-fix. I grade by your letter: a check that passes for a broken game, and a false comment.

### V2, should fix: one tip to the player satisfies "a tip was delivered"
**Where:** `race-worker-cpu.js:189-193`, `frame-budget.spec.js:416`.

The probe counts every commit after `paddock.delivered`, including deliveries to the player, who has no mind.

**Fault:** in `hear()` in `src/relate/gossip.js`, replace `return acknowledge(other, …)` with `return null`. No rival ever learns a tip. HEAD's check passes, exit 0: 18 steps, delivered 1, tipDraws 19. START also reaches 18 steps.

**Fix:** count only transactions that open with a `pair`, or require more than one tip.

### V3, should fix: one refused sample can push a healthy run past the job limit
**Where:** `.github/workflows/mind-frames.yml:33`. See section 4.

### V4, should fix: a refused sample's lost decisions are thrown away
**Where:** `frame-budget.spec.js:436` [read].

A sample refused after its race returns `null` before its late and missed counts are judged. A sample slowed only 3.2 times with 5% lost decisions is worse news for the 4x mark, not no news. The per-sample frame limits do still run. **Fix:** also hold a refused sample to the 2% limit.

### V5, should fix: the guide is out of date
**Where:** `CONTRIBUTING.md:106-110`. It still says "fewer than 2% late turns", and names neither missed decisions, the 0.85 rule nor the paced countdown. The fixer disclosed the first two.

### Notes
- N1. No committed test covers the check's own arithmetic (section 5).
- N2. Only the start and end of a sample are measured. A slowdown lost in mid-race would not show [read].
- N3. The rate has no upper bound: an over-slowed sample is pooled, which is the strict side [read].
- N4. The pooled table still prints `first: undefined`.

## 3. Items 1 to 3

**Item 1, the countdown.**
- *What START measured:* how many gate steps fitted into 25 to 34 slow draws. That is mostly how the browser draws.
- *What a player gets:* the gate takes at most one step a frame, so 180 chances at 60 Hz and 90 at 30. An unchanged game uses 57 to 61 of them and delivers 41 to 45 tips at either rate.
- *Does the test stand in for that?* For a healthy game, yes: HEAD's paced runs gave 59 to 61 steps and 42 to 45 tips. For a gate that is slow outside the engine, no (V1).

Broken gates at HEAD:

| Fault | Steps | Tips | Result |
|---|---|---|---|
| Gate ends after building | 16 | 0 | fails |
| A step only every 12th frame | 14 | 0 | fails |
| Rivals' exchanges never deliver | 18 | 1 | **passes** (V2) |
| Publication 500 ms in the worker, outside the engine | 55 | 38 | **passes** (V1) |
| Mine: countdown 0.05 s | 2 | 0 | fails |
| Mine: first tip only after Go | 17 | 0 | fails, "no tip was delivered before the start" |

Rows 3 and 4 are my versions of the fixer's faults. The fixer's stopped every delivery, or by their figures (228 draws) spent the time inside the engine [inferred].

**Item 2, the 11 gate steps.** Unchanged game, gate check at 1x:

| | pin | keep | wrap |
|---|---|---|---|
| START | 27 steps, passes | 26, passes | **11, fails** |
| HEAD | 61, passes | 59, passes | 59, passes |

- These were 3 s races, so each run then stopped at "only N frames measured". Only the gate check counts here.
- **Cause:** the wrapper drops `--use-angle=swiftshader`. The machine and the game are healthy.
- **Which side of the line:** at START this was a failing test on a healthy machine, set off by a local browser setup. GitHub was never affected.
- **B7 cures it**, by giving the gate 180 chances instead of about 28. That same extra real time causes V1.

**Item 3, the slowdown.**
- *Fewer pooled samples than promised?* No. I ran the spec's own loop on made-up samples:

| Samples | Result |
|---|---|
| 3 refused, then 2 good | passes |
| 1 good, 3 refused, 1 good | passes |
| 1 good, then 4 refused | fails |
| 4 refused | fails |

- *Throttle really at 2.6 (wrap):* HEAD read 2.73 to 2.87, refused all four and failed in 20 s. START read 2.82 and 2.81, pooled both and passed.
- *My own fixed loop (about 1.1 s at full speed) against the check:*

| True rate | My loop | Check | Accepted as 4x |
|---|---|---|---|
| 2 | 2.13 | 2.11 | no |
| 2.6 | 2.77 | 2.75 | no |
| 3 | 3.19 | 3.22 | no |
| 3.4 | 3.62 | 3.63 | yes |
| 4 | 4.26 | 4.27 | yes |

The reading is sound. It runs about 6% above the nominal rate, so 0.85 really admits a true rate of about 3.2.
- *Busy processes, true rate 4 (pin):* with 0, 2, 4 and 8 of them, 24 readings of 3.87 to 4.40, none refused.
- *A second browser race beside it (wrap):* 2 of 4 samples refused at a true 4: 2.88 before a race, 3.20 after one. So a healthy throttle can be refused on a crowded machine.

## 4. The job limit

A healthy run fits. A run with one sample refused after its race may not.

- GitHub [read]: samples took about 8.7 minutes at START and up to 16.1 at 53fa118. Setup takes about 0.6. The last ten 4x jobs took 17.9 to 32.2 minutes.
- The new readings add about 10 s a sample [inferred].

| Case, slow runner [inferred] | Minutes | Limit 45 |
|---|---|---|
| 2 samples | 33 | fits |
| 3 (one refused after its race) | 49 | **times out** |
| 5 (all three spares) | 82 | times out |

- By that sum 3 of the last 10 jobs (30.7, 30.7, 32.2) would have passed 45 with one spare. A refusal before the race costs only seconds.
- **Smallest remedy:** `mind-frames.yml:33`, 45 to 75. That covers two spares; all three need 90.
- Same line, the 30 minutes for 6x: jobs took up to 15.3, so one spare lands on the limit.
- `ci.yml:108` (4x, page only, 30 minutes): 9.6 and 12.1 seen, so one spare fits unless the runner is slow.
- `relate-experiment.yml:46` (120) is enough.
- The 1x job gets about 150 more draws, perhaps 2 to 3 minutes [inferred]; it fits.

## 5. S2: mutations and planted faults

**Mutations of the check.** No committed test fails for any of them. I ran the spec's own pooling and assertions on made-up samples:

| Mutation | What then passes wrongly |
|---|---|
| Unread left out of the denominator, or counted as committed | nothing in my cases: the 2% limit still catches half lost |
| Missed left out of the numerator | 5% lost; 1.9% late plus 1.9% missed |
| 0.02 made 0.2 | the same two, and exactly 2.0% late |
| 150 guard removed | 120 turns |
| Share over all turns | nothing; a healthy run fails (340 of 440), because empty turns count against it |

Unmutated, all of those cases fail and the healthy one passes.

**Mutations of `minds.js`, all caught by `tests/mind-late.test.js`:** `late++` deleted; late counted every tick; `missed++` deleted; unread counted as empty; a late answer also counted on time; due one tick later.

**Reviewer's faults** (4x and 2.6x rows: wrap, 20 s races):

| Fault | START | HEAD |
|---|---|---|
| Every second decision lost | **passes**: 214 turns, 104 missed, 106 unread, share printed as 100% | fails: "85 of 197 finished turns committed whole" (226 turns, 1 late, 110 missed, 112 unread) |
| Throttle at 2.6 | **passes** | fails: "4 samples were slowed too little for 4x" |
| Countdown starved (no rival hears a tip) | gate check passes (18 steps) | **passes** (V2) |

So your third expectation does not hold for that form of the fault. HEAD does catch a gate that ends early, one that steps too rarely, and a tip held back until after Go.

## 6. Full runs, unchanged build, 60 s

| Run | turns | finished | on time | late | missed | unread | failed | committed | empty | median / p95 ms | seconds |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 4x, pin | 647 | 647 | 645 | 0 | 0 | 0 | 0 | 478 | 169 | 0.6 / 3.4 | 1,536 |
| 4x, keep | 778 | 778 | 777 | 0 | 0 | 0 | 0 | 554 | 224 | 0.4 / 2.4 | 482 |
| 4x, keep | 752 | 751 | 749 | 0 | 0 | 0 | 0 | 546 | 205 | 0.4 / 2.7 | 524 |
| 1x, pin | 453 | 453 | 453 | 0 | 0 | 0 | 0 | 303 | 150 | 0.1 / 2.0 | 531 |

- Measured slowdown over the six 4x samples: page 4.03 to 4.28, worker 3.89 to 4.37. None refused.
- 1x: 61 gate steps, 45 tips, tipDraws 21.
- The fixer's page figures (0.1 / 1.5 ms) are lower than mine with the drawing switch kept. That fits the wrapper without it [inferred].

**Checks**
- `format:check`, `build`, `offline`, `size`: exit 0. All JS is at 99.5% of its budget.
- Distribution and mind-late tests: 10 pass, 0 fail.
- `pnpm test`, alone: 2,053 tests, 2,051 pass, 0 fail, 1 skipped, 1 todo, 1,367 s.
- `Glacier-Rush.html` holds none of the Relate names I searched for (`relate-wasm`, `mind.turn`, `mind.recordStrike`, `paddock.delivered`, `glacierMindStats`); the web build holds all of them. The test-only names `glacierPaced` and `race-worker-frame` are in neither.

## 7. Not verified
- GitHub's runners at HEAD: no checks have run on this commit. Whether readings after the race stay above 3.4 there is open.
- 6x, and 4x with only the page slowed, at HEAD.
- Node 24, WebKit, Firefox.
- The real-time 60 and 30 Hz runs replace drawing with empty calls, so they show the gate's timing, not a real graphics card. Each had one long loading gap of 6.5 to 10 s among its frames.
- The fault runs were partly done two at a time. Their verdicts rest on counts, but their times mean nothing.
- The fixer's own four fault builds were not published; I rebuilt them from the descriptions.

## 8. For the orchestrator
- S2 and W3 can be merged as they are; V1 and V2 touch only the check at normal speed.
- V3 needs a workflow change, which this branch may not make.
- Checkout clean, worktrees removed, nothing pushed or posted. No held-out seed raced; the browser heats use the game's own random seeds.
