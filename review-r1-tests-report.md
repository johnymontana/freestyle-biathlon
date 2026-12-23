# Review of #432, area: tests and CI

## 1. Outcome
Verdict: blockers found

- S1: the test that criterion 5 requires (built graph = stand-in, event for event) does not exist. As written, the statement is also false: the two differ by sub-millimetre rounding. With rounding matched, 13 of 13 heats are identical.
- S2: the 4x browser test for the late and commit marks passed on a build where half of all decisions were lost.
- Neither shows a fault in the game at this commit. In CI's 4x marks job, the two heats I read had 0 unread, 0 late and 0 missed turns.
- I found no test skipped, deleted or loosened without a reason, and no golden file, line or pack moved.
- `pnpm test`: 2003 tests, 2001 pass, 0 fail, 1 skip, 1 todo. All CI jobs are green; `compare` was skipped by design.

## 2. What changed
Nothing. Reviewed `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a`. `git status --short` is empty. Scratch worktree removed.

## 3. What I ran
Node 22.24.0, pnpm 10.24.0, 4 cores. All **[run]**.

- `pnpm format:check`: passes.
- `pnpm test`, idle: totals above, 1453 s. Skip: "a read-only Relate query returns twelve riders…" (no Relate CLI). Todo: relatedb/relate#2165. Both are on `main` too.
- `pnpm test:timing`: fails, see S6.
- `node --test tests/circuit/memory.test.js`: passes, 212 s.
- 21 code changes in copies, each against focused tests, plus reruns of the survivors.
- Seeds from my block: 21301 to 21310 only.

**Timing tests, six idle runs each**

| Figure | Runs | Limit |
|---|---|---|
| Calibration unit, ms | 95.6, 120.9, 110.0, 94.7, 112.8, 104.4 | none |
| Shortcut, of reference | 1.148, 1.191, 1.196, 1.189, 1.202, 1.188 | 1.5 |
| Shortcut, of unit | .0127, .0132, .0122, .0126, .0123, .0125 | .025 |
| Shortcut, slow excess | .000, .001, .001, -.011, .002, -.010 | .03 |
| Payoff, of unit | .0073, .0076, .0053, .0074, .0064, .0053 | .025 |

With four CPU burners, four runs each, all pass: shortcut 1.195, 1.158, 1.181, 1.177 of reference; payoff .0046, .0054, .0066, .0059 of unit.

**How much slower before failing**
- Shortcut, every trial: 1.2x passes (1.443), 1.3x fails (1.557).
- Shortcut, some trials: 1 in 3 at 2.4x, 1 in 10 at 3x and 1 in 20 at 3x fail. 1 in 40 at 20x and 1 in 34 at 50x pass.
- Payoff: 2x and 3x pass (.015, .016), 4x fails (.028).

**Memory, local against CI `mind-memory`**

| | Local | CI |
|---|---|---|
| First heat, MiB (limit 20) | 8.5 | 8.5 |
| Most bytes left on a repeat (limit 16384) | 2200 | 2112 |
| In use with all closed, history on/off (limit 131072) | 54072 / 46016 | 54888 / 46528 |
| Page growth in pass 3, history on, MiB | 1.3125 | 0 |

`main`'s old assertion (no page growth on a repeat) would have failed my local run although no bytes leaked.

## 4. Findings

### S1, blocker: no test proves the graph and the stand-in race the same heat
**Where:** `tests/mind-trees.test.js:395`, the nearest test. `trunkMemory` is used in only three test files: `holds`, `mind-trees`, `perceive`.

**What is wrong:** criterion 5 requires such a test. The nearest one stages three riders and one strike, and compares only the turn on which a hold first appears. No test races a whole heat both ways. Such a test would fail today: `perceive()` rounds a strike's place to the millimetre before the graph stores it, and the stand-in keeps the raw float.

**How I showed it:** run `node s1.mjs <checkout>`. It prints `{ raw: false, rounded: true }` in 23 s.
```js
const root = 'file://' + process.argv[2] + '/', get = (p) => import(root + p)
const { courseWorld, mindEngine, runMindHeat } = await get('scripts/relate/minds-runner.mjs')
const { grid, heatSetup } = await get('scripts/relate/heat-runner.mjs')
const { trunkMemory } = await get('scripts/relate/stand-in.mjs')
const { makeCourse } = await get('src/geo.js')
const course = makeCourse(grid, 'rising-wolf'), rules = '2', seed = 21301
const engine = await mindEngine({ worker: true }), world = await courseWorld(engine, course)
const mm = (v) => Math.round(v * 1000) / 1000
async function race(trunks) {
  const setup = heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy: 'mind' })
  const e = setup.make()
  const { heat } = await runMindHeat(course, e, { seed, rules, start: setup.start, engine, world,
    lines: setup.lines, brains: e.brains, ...setup.options, trunks })
  return JSON.stringify(heat.events)
}
const memory = (h) => trunkMemory(h, { knows: 'saw', teach: 'strikes' })
const rounded = (h) => { const m = memory(h)
  return { ...m, rows: (...a) => m.rows(...a).map((r) => ({ ...r, d: mm(r.d), x: mm(r.x) })) } }
const graph = await race(null)
console.log({ raw: graph === (await race(memory)), rounded: graph === (await race(rounded)) })
```

| Rising Wolf | Seeds | Raw equal | Rounded equal |
|---|---|---|---|
| rules 2, 30 fps (simulated clock) | 21301–21310 | 0 of 10 | 10 of 10 |
| rules 3, unpaced | 21301–21303 | 0 of 3 | 3 of 3 |

In those 13 heats the raw version still had the same event kinds, riders, times and falls. Without the rounded arm: rules 2 and rules 3 unpaced on 21301–21310 were 0 of 10 each, and Garden Wall rules 3 was 6 of 10.

**What would settle it:** round the stand-in's places as `perceive()` does, and add a whole-heat test on Rising Wolf under rules 2 and 3 that compares events and first asserts that holds were taken.

### S2, blocker: the 4x marks test passes when half the decisions are lost
**Where:** `tests/browser/frame-budget.spec.js`, pooled checks: `due = committed + failed`, and `late / turns < 0.02`.

**What is wrong:** a turn whose decision read fails is counted `unread` and `missed`. It is in neither the commit share nor the late share. The mark says 90% of *finished turns* commit; the test's comment excuses only turns with nothing to record. Both counts are printed and never asserted.

**How I showed it:** in a copy, I added this line before `const decision = await readTurn(` in `src/relate/minds.js`:
```js
if (stats.turns % 2) throw new Error('mind.turn: broken read')
```
Then `pnpm build` and `SLOW_RACE_WORKER=1 THROTTLE=4 RACE_SECONDS=20 pnpm test:frames`. In the copy I also set `executablePath: '/opt/pw-browsers/chromium'`, as the pinned browser is not installed here. Result: `ok 1`, with 227 turns, 226 finished, 111 missed, 113 unread, 95 committed, 0 failed, 18 empty, 1 late, `commitPercent: 100`. Counting unread turns, the share is 95 of 208, or 46%.

**A second hole, same place:** deleting `if (h.ticks === p.due) stats.late++` in `minds.js` fails no test that checks it. I ran the 15 test files that open minds or read `stats.late`; the one failure was an unrelated timing budget in `feelings.test.js`, which passes alone. Unit tests only assert `late === 0`. The browser test would then read 0 late **[inferred]**. The counter does work at this commit: with replies held 15 ticks, 5 of 5 turns were late **[run]**.

**What would settle it:** count `unread` in the share's denominator, hold `late + missed` under 2%, and add a unit test in which a late reply gives `late > 0`.

### S3, should fix: no test holds the comparison's control to v3 under rules 3
**Where:** `scripts/relate/compare.mjs:206`.
**What is wrong:** the outcome marks rest on this line, and `marks.mjs` does not check the report's `control` field. The code is right today.
**How I showed it:** changed `=== 2 ? 'v3' : 'v2'` to `=== 2 ? 'v2' : 'v2'`. All five test files that mention `compare.mjs` pass: `comparison-plan`, `split-field`, `measure-plan`, `marks` (55 tests) and `experiment-plan` (16).
**What would settle it:** a test of the control per ruleset, and a check of `control` in `marks.mjs`.

### S4, should fix: no test holds the game's default level of knowing
**Where:** `src/relate/minds.js`, `knows = 'saw'` in `openMinds`; `src/main.js:1410` passes no `knows`.
**What is wrong:** criterion 2 says reading marks is off by default. "A default heat…" goes through `runMindHeat`, which has its own copy of the defaults, so the raced mind and the shipped mind can drift apart unseen.
**How I showed it:** set the default to `'marks'`. `race-client`, `shortcut` and `mind-trees` pass (48 tests). A run over all 19 files that open minds hit my 15-minute limit in its last file, `split-field`, with only the same `feelings` timing failure. `'down'` also passes `mind-trees`, `mind-holds` and `holds` (69 tests).
**What would settle it:** one shared defaults object, or a test that the two sets match and `knows` is `'saw'`.

### S5, should fix: a record cut short can commit, and no test notices
**Where:** `src/relate/record.js`, `recordTurn`: `throw new Error('mind.record: a statement wrote too little')`.
**What is wrong:** this branch keeps a record whole when a statement returns nothing without throwing (criterion 3). It is correct but untested.
**How I showed it:** replaced the `throw` with `return true`. `mind-record`, `mind-trees`, `mind-turn` and `race-client` pass (68 tests). The other 15 files show only the `feelings` timing failure.
**What would settle it:** a test in which one statement of a record returns null, and the graph is unchanged.

### S6, should fix: `pnpm test:timing` cannot run on Node 22
**Where:** `package.json`, `test:timing`. `CONTRIBUTING.md` tells readers to use it, and the guide allows Node 22.12+.
**How I showed it:** `node: bad option: --test-isolation=none`, exit 9, on 22.24.0. `pnpm test` runs the same files and works.
**What would settle it:** drop the flag or use `--test-concurrency=1`.

### S7, should fix: one test file runs in no job
**Where:** `scripts/relate/memory-probe/heap.test.mjs`. It tests `census`, which `mind-memory` now relies on. No workflow or package script names it. `census` does check its own totals, which limits the risk.
**What would settle it:** move it under `tests/` or run it in `mind-memory`.

### Notes
- **S8:** the payoff limit lets the query become 3x slower. Nothing in a race calls it.
- **S9:** `mind.turnAhead` declares a 1 ms budget that no test asserts.
- **S10:** six of eleven test shards warned that they passed half their limit. The slowest took 381 s of 600 s.
- **S11:** `tests/timing/shortcut.test.js` speaks of "the old limit" of 1.5 ms at p95. `main` only printed that figure; the limit existed only on this branch.
- **S12:** millisecond statement budgets (`feelings`, `mind-loop`) failed while my other jobs ran, and passed alone. `feelings.test.js` is unchanged by this pull request.

### Check 1: everything loosened, removed or renamed

| Change | Reason and evidence | Judgement |
|---|---|---|
| Memory: repeats may grow pages; now 16 KiB in use, 128 KiB closed, 22.5 MiB a session | Measured in `CONTRIBUTING.md`, the probe README and the PR text | Justified |
| Memory: 20 MiB first heat, 25% history | Unchanged | Fine |
| Shortcut timing moved to `tests/timing`, now with limits | Measurements in the file; `main` had no limit | Tighter |
| Browser 4x: 4/8 ms to 3.5/7 ms | Pass mark | Tighter |
| Browser 4x with slow worker: late share pooled over 2 to 6 heats | Needs 150 turns; stated in the file | Justified, but see S2 |
| Browser timeout x6 for that mode; job limit 45 min | More heats | Justified |
| Coverage shard 1: 10 to 15 min; 3 shards to 8 | Times in `ci.yml` | Justified |
| `pnpm test` moved from `verify` to 3 `unit` shards, one file at a time | Stated in `ci.yml` | Justified |
| "Interrupted trial rolls back" | Replaced by a stricter test | Fine |
| "Busy turn never retries the fork" now "tries once next turn" | Behaviour change; trials are off by default | Fine |
| Career test: 1 seed to 7, first ten at least 2 | None needed | Tighter |
| `mapLaneChanges`, `pisteTacticChanges` tests replaced | Labels replaced by ridden lanes and vetoes | Fine |
| Tests that now name `PRESENT` (old options) | The main ones have a default twin | Fine |
| `mind-quality` job without `--gate` | Stated in `ci.yml` | Report only |

I found no new `skip`, `todo` or `only`, no `continue-on-error` or `|| true`, no deleted test file and no raised statement budget.

### Check 6: CI for this commit (Node 24)
Two runs, both `success`: CI 51356130572 and frame measurements 51356130541.
- **Success:** verify, pilot, unit 1–3, mind-memory, browser, smoke, field, career, frames, coverage-tests 1–8, coverage, quality, range-quality, mind-quality (3 courses), plan, measure 1x, 4x, 6x.
- **Skipped:** `compare`, because `plan` started no comparison.
- **Green only means "it ran":** mind-quality (bands missed on all three courses), coverage, and `quality` for bands whose milestone is open.
- Unit totals in CI: 695 + 599 + 709 = 2003, the same as mine.

### Checks that held
- `git diff origin/main...HEAD --stat -- tests/fixtures src/assets` prints nothing.
- The shards hand out all 185 unit and 183 coverage files once each.
- Every other test file outside the shards has a job, except S7.
- Four wrong versions of the graph statements were each caught.
- A worker record without a transaction, and a failed record counted as empty, were caught.
- Wrong defaults for `teach`, `payoffs` and `hazards` were caught.
- A tape that drops causes, and a hold that ends early, were caught.
- `marks.mjs` with a 1.06 falls limit was caught.

## 5. Not verified
- The full-length 4x and 6x browser runs here; I read CI's logs. My S2 run used 20 s heats.
- The claims that a ten-row leak or one open mind fails the memory test.
- `pnpm build` in the main checkout, `pnpm offline`, `pnpm size`, `pnpm perf`; CI's `verify` is green.
- Timing on Node 24, beyond one CI reading: shortcut 1.191 of reference, payoff .0071 of unit.
- I read the largest new test files only in part: `measure-plan`, `experiment-plan`, `holds`.

## 6. For the orchestrator
- S3, S4 and S5 are gaps around code that is right today, so I graded them "should fix". Read strictly, your blocker definition could cover S3 and S4.
- **Measuring tools:** `compare.mjs --ablate trunks` is still refused without `--candidate on` at this commit **[run]**, so the tool cannot race the registered on-against-off comparison.
- For check 1, I searched the PR description for its measurements after reading the repository's own. I read no comments or reviews.
