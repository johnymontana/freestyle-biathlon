# Piece B, fourth hand-off: head `f89264418c22baf21b5106f41ca2cc646f502840` on `claude/relate-pace-b`, pushed

`pnpm test`, one command alone: 2,063 tests, 2,061 pass, 0 fail, 1 skipped, 1 todo. `pnpm format:check` passes. **The option is out. The shard entry is not in: it breaks a test, and the cure is your decision (section 2).**

Against fb7cde8 only `minds-runner.mjs` (the refusal) and `tests/slow-worker.test.js` (its test) differ. No race changes, so I did not repeat the long proofs. A's builder can stay on fb7cde8 or take this head.

## 1. Held-out seeds

- `heldOut: true` is gone. A run with a `device`, and `runDrawnHeat`, refuse every seed of 100001 or above. The test tries the option on both and is refused; it races no such seed.
- **Where `guardSeed` goes:** in `scripts/relate/minds-runner.mjs`, in place of `refuseHeldOut` and its constant `HELD_OUT`, at its two calls: the first line of `checkDevice` (every `runMindHeat` with a `device`) and the first line of `runDrawnHeat`. The refusal test's seed and message then change with it.
- S1 in one line: settled at fb7cde8 by clearing the finish times after the cut in the test's shortened trace.

## 2. The shard entry [run]

Each file alone, plain and under `pnpm test:coverage`, in seconds:

| File | Plain | Coverage | In the list |
| --- | --- | --- | --- |
| `slow-worker.test.js` | 70.5 | 102.8 | none |
| `heat.test.js` | 34.5 | 64.3 | 26, 56 |
| `rival-range.test.js` | 22.7 | 66.4 | 17, 56 |

Scaled by the two others as turn-trace's was (0.75 plain, 0.86 under coverage), the entry is **`'slow-worker.test.js': [53, 88]`**.

With it `tests/test-shards.test.js` fails 2 of 6: "unit 1: 302 s", where 285 is the most allowed, and the tile cache no longer has coverage shard 1 to itself. The unit shards stood at 284 s before it, so they had room for about 3 s in all.

| Shards, with the entry | Longest, s |
| --- | --- |
| 3 unit (today) | 302 |
| 4 unit | 226 |
| 8 coverage (today) | 278, and the tile cache shares its shard |
| 9 coverage | 267, tile cache alone |

**What it takes:** a fourth unit shard and a ninth coverage shard in `.github/workflows/ci.yml` (the coverage job's merge list too), then the line above. The workflow is outside my files, and I would not enter a smaller number to get green. Shortening my tests cannot do it: they would have to fit in about 3 s.

**Until then** the test file runs in CI as an unlisted one, counted as 1 s. So one unit shard will really take about 335 s on a typical runner: inside its 10 minutes, but over the half that prints the warning **[inferred]**. #432 also changes the shard list, so the count may differ after that merge.

**A slip of mine:** I pushed the entry at `abf609e` with those two tests failing, because my command chain did not stop on the failure. The next commit, this head, takes it out. Use no result from `abf609e`.

## 3. Next

I will merge the trace tool's third round when you name its head. `claude/relate-pace-t2` already stood at 0ebf0b2 when I looked; I have not merged or read it.
