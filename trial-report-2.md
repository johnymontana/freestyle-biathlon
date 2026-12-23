# Work 1b, second round: head `35d7fba` on `claude/relate-trial`

**No ratio lies wholly on the wrong side of a mark, so the entrance rule needs no redesign on this evidence.** One cell stays thin: Numa Woods falls, rules 2, unpaced, 1.047 [0.926, 1.192]. If that is its true value, 400 held-out seeds are close to a coin toss there. `pnpm test` is green: 2036 tests, 2034 pass, 0 fail, 1 skipped, 1 todo.

## 1. Memory test (S1): fixed, and stricter than before
- **Your reading holds.** A write statement leaves 144 bytes, also when repeated in one open store. A read leaves none. Entry 129 empties the cache. `CALL db.clearQueryCaches()` does not.
- **I did not take the one-line cure**, because it drops the comparison of pass 2 with pass 1. `memory-run.js` now writes in throwaway stores until that cache empties, then reads. All 24 comparisons stay.
- **Readings are now exact:** 34,634 blocks after every heat, at most 8 bytes apart. The same for `53fa118`, for this branch, and for the runner with `trials = true`, history on and off. Page growth is unchanged in range.
- So I lowered the limit from 16 KiB to 1 KiB.

| Planted in a scratch copy | Whole test |
| --- | --- |
| nothing | pass |
| 16 KB a heat | **fail**, 196,720 bytes |
| 88 bytes a heat (the smallest I found caught) | **fail**, 1,160 |
| 72 bytes a heat | pass, 968 |
| one store a heat never freed | **fail**, 360,432 |

- If a Relate upgrade makes the cache unbounded, the helper is written to fail with its own message; I did not provoke that.
- `CONTRIBUTING.md:192` still says 16 KiB, and I left it alone. It should say 1 KiB, that the write cache is emptied before each reading, and that healthy runs move by at most 8 bytes.
- This change is in `d51118d`, whose message does not mention it; `d522df7` explains it.

## 2. Distribution test (S2): the build is right
- The old `shortcut.js` and the new `paddock.js` are the same shared chunk: the same 86 statement names, plus the trial's three. Rollup names it after its last module. I updated the line.
- **It did fail in my first run**, and my report listed it as the one failure of 2033.
- I also added that the three new statements stay out of the offline file. 8 of 8 pass.

## 3. `stats.ways.ms` (S3): true now
- You were right, and my "450 to 500 ms" was wrong: it was the worker's running total and held other work. The trial now adds up its own statements and sends that back. A test with a counting clock and a busy engine beside it proves it.
- Chromium, Numa Woods, seven riders, ms in all: **139, 179, 81** at 1x (first rider 108, 145, 46; the others 4 to 9), and **365, 263** at 4x on page and worker.
- No sentence in the code cited the old figure. The one in my first report is withdrawn. Those five short runs ended red on other assertions (10 s races; the 1x one also fails on `53fa118` here).

## 4. N1 and N2
- **N1:** a test where every trial throws (one warning), and one on where each trial starts. I did not rerun your wrong versions against them. The wrong versions that need two runs in a graph, or entrances within 200 m, stay without a test.
- **N2:** a sentence in `entrance.js`: a fixed rule for each fork gives nearly the same heats; the graph gives the reason.

## 5. The marks, tuning seeds 1-100
800 cells, 0 mind errors, normal difficulty, eight riders, raced on `36aef4e` (later `src/` changes are diagnostics and comments). Intervals are 95%, bootstrap over seeds.

**Trial against the control**

| Course | Rules, pacing | Falls | Ratio (limit 1.05) | Overtakes ratio (limit 0.95) |
| --- | --- | --- | --- | --- |
| Numa Woods | 2, unpaced | 289 / 276 | **1.047 [0.926, 1.192]** | 1.008 [0.975, 1.043] |
| | 2, 30 | 267 / 276 | 0.967 [0.870, 1.077] | 1.001 [0.970, 1.033] |
| | 3, unpaced | 252 / 253 | 0.996 [0.927, 1.072] | 0.997 [0.974, 1.021] |
| | 3, 30 | 249 / 253 | 0.984 [0.891, 1.110] | 0.991 [0.969, 1.013] |
| Many Glacier | 2, unpaced | 472 / 523 | 0.902 [0.832, 0.976] | 0.984 [0.954, 1.015] |
| | 2, 30 | 462 / 523 | 0.883 [0.807, 0.967] | 0.996 [0.961, 1.032] |
| | 3, unpaced | 479 / 527 | 0.909 [0.841, 0.979] | 1.008 [0.976, 1.041] |
| | 3, 30 | 453 / 527 | 0.860 [0.792, 0.930] | 1.008 [0.973, 1.043] |

- Every overtakes interval clears 0.95. Every Many Glacier falls interval lies below 1.
- **All four Numa Woods falls intervals reach past 1.05, so that mark is not shown there.** Over the four cells the trial has 1,057 falls and the control 1,058.
- In the thin cell the mind without the trial is at 1.036 (286 falls), so little of the excess comes from the trial.
- The verifier's two cells on the wrong side (falls rules 3, overtakes rules 2) do not repeat here.

**Trial on minus off, a seed's two rule sets together**

| A heat | Numa, unpaced | Numa, 30 | Many Glacier, unpaced | Many Glacier, 30 |
| --- | --- | --- | --- | --- |
| Falls | -0.01 [-0.23, 0.21] | -0.06 [-0.24, 0.14] | **-0.49 [-0.84, -0.16]** | **-0.68 [-1.05, -0.33]** |
| Overtakes a km | +0.08 [-0.46, 0.63] | -0.14 [-0.68, 0.41] | -0.06 [-0.63, 0.51] | +0.07 [-0.63, 0.75] |
| Mean finish, s | **-1.13 [-1.31, -0.96]** | **-1.06 [-1.23, -0.90]** | **-0.27 [-0.40, -0.13]** | **-0.33 [-0.49, -0.17]** |
| Shortcuts | **+2.36 [2.21, 2.52]** | **+2.29 [2.14, 2.45]** | **+0.77 [0.59, 0.95]** | **+0.86 [0.68, 1.04]** |
| Place, riders sent | **-0.88 [-1.05, -0.71]** | **-0.91 [-1.08, -0.75]** | +0.03 [-0.36, 0.44] | -0.32 [-0.69, 0.06] |
| Place, the others | +0.34 [0.28, 0.41] | +0.35 [0.29, 0.41] | 0.00 [-0.06, 0.05] | +0.05 [-0.01, 0.10] |
| Finish of riders sent, s | -2.74 [-3.05, -2.43] | -2.79 [-3.10, -2.49] | -0.56 [-1.25, 0.14] | **-1.07 [-1.73, -0.42]** |

A field's mean place cannot change, so I split it by who was sent; minus is better. All 1,182 riders sent entered (455, 457, 124, 146).

- **Many Glacier gains more than my 10 seeds or the verifier's could show.** The falls it saves come mostly before the fork at 191 m: 401 against 476 under each rule set. I did not trace why; presumably one rider leaves the opening bunch.
- On Numa Woods falls rise in the 100 m after the fork (40 against 24 under rules 2, 24 against 17 under rules 3) and drop elsewhere.

## 6. Draft for issue #31 (not posted)

> **Title:** Drop a store's entries in the process-wide cache of write statements when the store is freed
>
> Relate WASM 1.7.0, Node 22. Each write statement leaves about 144 bytes in use after `free()`. They stay until entry 129 empties the whole cache, so memory in use follows a sawtooth of about 19 KB. It is bounded and harmless in size. But it hides real leaks: a check of "bytes in use after closing a store" moves by up to 19 KB with the number of earlier writes. Reads leave nothing, and `CALL db.clearQueryCaches()` does not empty it.
>
> **Request:** drop a store's entries when it is freed, or let `db.clearQueryCaches()` empty this cache too.
>
> ```js
> import { readFileSync } from 'node:fs'
> import { createRequire } from 'node:module'
> import init, { RelateDb } from '@relate/relate-wasm'
> const file = createRequire(import.meta.url).resolve('@relate/relate-wasm/relate_bg.wasm')
> const { memory } = await init({ module_or_path: readFileSync(file) })
> const heap = memory.buffer.byteLength
> function inUse() { // walks the allocator's chunks; bit 1 of a header = in use
>   const w = new Uint32Array(memory.buffer)
>   let used = 0
>   for (let p = heap; p < memory.buffer.byteLength - 40; p += w[p / 4 + 1] & ~7)
>     if (w[p / 4 + 1] & 2) used += w[p / 4 + 1] & ~7
>   return used
> }
> for (let i = 1; i <= 300; i++) {
>   const db = new RelateDb(false, null, null)
>   db.execute('CREATE (:A {x: 1})', null)
>   db.free()
>   if ([1, 2, 128, 129, 256, 257].includes(i)) console.log(i, inUse())
> }
> ```
>
> Prints `1 992`, `2 1136`, `128 24376`, `129 5280`, `256 24120`, `257 5280`.

It is longer than ten lines because page counts do not show the effect, so it has to walk the heap.

## 7. Checks
- `pnpm test`, alone on the machine, on `d522df7`: green, as above. `35d7fba` changes one comment.
- `format:check`, `build`, `offline`, `size`: pass. All JS 580.1 of 581.6 KiB.
- The memory test is separate from `pnpm test`; it passes.
- **Watch:** the new timing test read 1.76 reference transactions inside the full suite, against a limit of 1.9. Alone it reads 1.57 to 1.59, the same before and after this round's change. I noted it in the test and left the limit.

## 8. Not verified
- Held-out seeds: none raced. The verifier's seeds were not used for anything.
- 60 frames, the other six courses with an entrance over 100 seeds, and the Circuit's formats.
- `frozen-policies.mjs --compare` on this head (the verifier ran it on `4377894`), `pnpm perf`, `test:e2e`, coverage, Node 24.
- That the cache keeps its entries per store: inferred from the byte counts, not read in Relate's source.

## 9. For you to decide
- **Numa Woods, rules 2, unpaced, needs a plan before you register seeds.** Decision 14's second block may well be used there. Work 1c would remove the fork trap's repeated falls (36 of 1,424 entries' worth in the first experiment), which might widen that margin.
- **Add Many Glacier to the judged courses.** The default changes most of its heats, and on these seeds for the better.
