<!-- The builder's report on the edge-load timing test of tests/course-graph.test.js, head 469db0b on claude/relate-ci-timing. Received 2026-12-24 02:39 UTC. -->

# Report: CI timing of the edge-load test

## Outcome
- **Mended and pushed:** `469db0b` on `claude/relate-ci-timing`, two commits on top of BASE. Only `tests/course-graph.test.js` changed. The factor stays 2; no skip and no retry.
- **Key figure [run]:** under load that comes and goes, the old test failed 29 of 681 trials. The mended test failed 0 of 2,043 in the same run (95% upper bound 1 in 680).
- **`pnpm test` was NOT green:** 1 failure, in another timing test I did not touch (`tests/feelings.test.js`). Details below.

## Cause
Other work on the machine starting or stopping during the test. The old test compared each form's best of five wall times, so one quiet moment caught only by the inline form decided the result. Example failing trial, wall ms (CPU ms), w = WHERE, i = inline [run]:
`w331(164) i321(152) w326(164) i306(154) w329(165) i309(156) w285(158) i310(153) w329(155) i135(132)`
Nine loads waited for a core and the last did not. CPU times stayed level.

That CI had the same cause is **inferred**. CI's ratio was 3.1; my highest was 2.93. I saw no CPU timings from CI.

Other candidates:
- **Instrumented run: no.** Changing load failed 2/40 plain and 2/40 with coverage; idle 0/40 for both [run]. So I did not move the claim to a "takes under" test.
- **Order within a pair: not a cause alone.** Swapped, idle: 0/8, median ratio 1.07 [run]. WHERE always going first does let inline alone catch a late lull.
- **First use in a fresh database: no.** Every timed load is one, for both forms. In a cold process WHERE's first load was 159 ms, then 85-120; inline's was 107, then 83-101 [run].
- **WASM memory growth: no.** One load per process grew it (169 to 171 MB) [run].
- **Different plan with cells loaded: no.** `classify` gives the same plan, with both index seeks; only row estimates change (0 to 2,015) [run].
- **Garbage collection: no.** Collecting before each load: 0/8, median 1.07. Most GC overlapping one load was 25 ms, under steady load [run].
- **Engine: no state found** where WHERE really costs over twice inline. Typical cost is 1.07x.

## Times before the mend [run]
4 cores, Node 24.24.0 as in CI. 200 loads per form and 40 trials per row. Wall ms: min / median / p95 / max.

| Condition | WHERE | inline | old test fails |
|---|---|---|---|
| (a) alone | 88/121/162/174 | 83/113/151/178 | 0/40 |
| (b) alone, coverage flags | 96/110/171/192 | 89/106/160/193 | 0/40 |
| (c) CI leg 3/3 | 104/157/238/362 | 99/145/176/357 | 0/40 |
| (d) cores busy, steady | 102/301/341/358 | 166/276/319/360 | 0/40 |
| (e) = d + coverage | 105/319/363/433 | 112/300/344/397 | 0/40 |
| (d2) load on and off | 95/295/378/448 | 88/274/346/377 | 2/40 |
| (e2) = d2 + coverage | 107/309/408/458 | 104/301/384/506 | 2/40 |

I added d2 and e2 because steady load never failed. The file is 0-based index 29 of the sorted list, so shard 3/3; the CI log agrees. For (c) the probe stood in for the test, 10 trials per leg over 4 legs, and I stopped each leg once it had its samples.

## Before and after [run]
50-minute soaks: 8 test processes with random pauses plus 2 on/off burners, no coverage flags.

| Version | old, same soak | mended |
|---|---|---|
| `64ec518`: median of 7 paired wall-time ratios | 36/740 | **2/2,220** (medians 2.18, 2.04) |
| `469db0b`: same, in CPU time | 29/681 | **0/2,043** (highest median 1.47) |

The first version missed your 1 in 500 bound, so I replaced it. CPU time excludes waiting for a core.

## Diff (BASE to `469db0b`)
```diff
   const edges = l.edges.slice(0, 2000)
+  // The process's CPU time in ms. The engine computes and never waits, so this is a load's cost
+  // without the time it spends queueing for a core behind other test files.
+  const cpu = () => {
+    const { user, system } = process.cpuUsage()
+    return (user + system) / 1000
+  }
   const load = (statement) => {
...
-    const t = performance.now()
+    const t = cpu()
 const created = run(db, statement, { edges }).stats.relationships_created
-    const ms = performance.now() - t
+    const ms = cpu() - t
...
-  // Alternate the forms so machine load hits both alike; keep each one's best of five.
-  let [where, inline] = [Infinity, Infinity]
-  for (let i = 0; i < 5; i++) {
-    where = Math.min(where, load(course.loadGlides))
-    inline = Math.min(inline, load(inlineGlides))
+  // Compare the forms load by load and hold the median of seven ratios to the limit. The two loads
+  // of a pair run back to back, and the form that goes first swaps, so a core that slows down or
+  // speeds up spoils a pair or two and not the median. Comparing each form's best time would let
+  // one lucky load decide.
+  const ratios = []
+  for (let i = 0; i < 7; i++) {
+    const first = load(i % 2 ? inlineGlides : course.loadGlides)
+    const second = load(i % 2 ? course.loadGlides : inlineGlides)
+    ratios.push(i % 2 ? second / first : first / second)
   }
-  assert.ok(where <= 2 * inline, `WHERE ${where.toFixed(1)} ms, inline ${inline.toFixed(1)} ms`)
+  const { median } = sampleStats(ratios)
+  assert.ok(
+    median <= 2,
+    `WHERE over inline: median ${median.toFixed(2)} of ${ratios.map((r) => r.toFixed(2)).join(', ')}`,
+  )
```

## Planted faults, none committed [run]
- WHERE work done three times in the timed part, final version: fails alone (median 3.16) and 8 of 8 under load (2.93 to 3.26).
- No index: fails on the plan. 1,999 edges: fails on the count. Both planted in `64ec518`; the final commit leaves those assertions unchanged.

## Checks at `469db0b` [run]
- `pnpm install --frozen-lockfile` and `pnpm format:check`: pass.
- The file alone, 20 in a row: 20 pass. This test took 2.8 to 4.8 s, the file 16 to 22 s. The old test took 2.2 s in my one untouched run, on Node 22.
- Coverage leg 3/3, complete: 5 of 5 pass (343 to 399 s).
- The mended test on Node 22: 1 pass.
- `pnpm test`, once, 514 s: **tests 1722, pass 1719, fail 1**, skipped 1, todo 1. The mended test passed (4.7 s).
- `git diff --stat`: one file, +22 -8.

**The failure:** `crew reads, updates and batched restoration with 500 remembered causes`, `tests/feelings.test.js:111`: `mind.restoreCauses: median 12.345 ms exceeds 2 ms x 6`. That file passed 5 of 5 alone afterwards, with that median between 1.95 and 6.44 ms. It looks load-sensitive, but I did not investigate the cause or run it on BASE.

## Not verified
- No run on a GitHub runner.
- The mended test's failure rate with coverage flags under changing load: the soaks ran without them.
- `pnpm build` and `pnpm offline`: not run, as your list omitted them and no shipped code changed.

## For the orchestrator
- `tests/feelings.test.js` needs its own calibration job; it can turn `verify` red. It was outside my permitted files.
- CONTRIBUTING.md does not describe this test, so I left it alone.
- I pushed `64ec518` before its soak ended. Take the branch head, not that commit.
