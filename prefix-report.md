# Report: four small fixes on #432 (`prefix.md`)

## 1. Outcome
All four fixes are done and pushed to `claude/relate-prefix`, head `a41ee054344f5bd4de2a32f7c562c1e32bc72b63`, four commits on BASE `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a`. No race changed. The full unit suite at the head: 2,003 tests, 2,001 passed, 0 failed, 1 skipped, 1 TODO. Fix 4 did not fit three and eight shards, so the counts are now **four unit and nine coverage**, as you decided. GitHub's CI has not run on this branch.

**One note to correct:** `verify` does not wait for the unit shards, before or after my change. It has no `needs`, and none of the five required checks you named covers the `unit` jobs, so a red unit shard would not block a merge through those checks. `coverage` does wait for all nine coverage shards.

## 2. What changed
| Commit | Files | What and why |
| --- | --- | --- |
| `f22fbae` (fix 1) | `scripts/relate/experiment-plan.mjs`, `tests/experiment-plan.test.js`, `CONTRIBUTING.md` | Pool end 20999 -> 29999, test edges moved as briefed, guide range |
| `d78d547` (fix 2) | `package.json` | `test:timing` uses `--experimental-test-isolation=none` |
| `76f9245` (fix 3) | `CONTRIBUTING.md` | Two sentences on what the timing limit lets through |
| `a41ee05` (fix 4) | `scripts/test-shards.mjs`, `.github/workflows/ci.yml`, `CONTRIBUTING.md` | Ten table entries and a comment, shard counts and merge line, "four runners ... nine" |

`git diff --stat BASE..HEAD` [run]:
```
 .github/workflows/ci.yml           |  6 +++---
 CONTRIBUTING.md                    |  4 ++--
 package.json                       |  2 +-
 scripts/relate/experiment-plan.mjs |  2 +-
 scripts/test-shards.mjs            | 16 +++++++++++++++-
 tests/experiment-plan.test.js      |  6 ++++--
```
`git diff --stat BASE..HEAD -- src/ src/assets tests/fixtures` printed nothing [run]. Fix 2's commit has no diff under `tests/` [run].

All of `git diff BASE..HEAD -- .github/workflows/ci.yml` (context lines cut):
```
@@ -66,7 +66,7 @@ jobs:
-        shard: [1, 2, 3]
+        shard: [1, 2, 3, 4]
@@ -245,7 +245,7 @@ jobs:
-        shard: [1, 2, 3, 4, 5, 6, 7, 8]
+        shard: [1, 2, 3, 4, 5, 6, 7, 8, 9]
@@ -284,7 +284,7 @@ jobs:
-        run: node scripts/coverage-summary.mjs coverage/coverage-{1,2,3,4,5,6,7,8}/lcov.info
+        run: node scripts/coverage-summary.mjs coverage/coverage-{1,2,3,4,5,6,7,8,9}/lcov.info
```
No comment in `ci.yml` named a shard count, so none changed.

## 3. What I ran
Node 22.24.0 and 24.24.0 (`/opt/node24`), pnpm 10.24.0. All [run], at `a41ee05` unless stated.
- `pnpm test`, Node 22, nothing beside it: totals above, exit 0, 1,422 s. I used `TEST_FILES` to add a second reporter; the file list was the same.
- The same suite at BASE in a clone: also 2,001 passed, 0 failed. Light work ran beside it. I used it only to map test names to files.
- `pnpm format:check`: "All matched files use Prettier code style!"
- `pnpm build`: "Verified 258 versioned assets and complete offline release."
- `pnpm offline`: "Wrote Glacier-Rush.html"
- After the build, Node 24, `marks` and `distribution` tests: 16 of 16 passed.
- Fix 1's three test files (on fix 1's content, just before its commit): 49 of 49 on each Node.
- `tests/test-shards.test.js`: 6 of 6 on each Node.
- Open pull requests, checked at the start and after the push: #432, #408, #409 only. #408 and #409 change only `CONTRIBUTING.md` among my files.

## 4. Findings and measurements

### Fix 1: done
**Seed search.** I searched for whole numbers 21000-29999 in tracked files: `tests/` (with `timing/`), fixture names and JSON, `scripts/` (with `held-out-blocks.json`), `src/`, JSON under `src/assets/`, `docs/`, `CONTRIBUTING.md` and `AGENTS.md`; `skyline.json` left out. No seed is in the range. In test code and `scripts/relate/` the hits were sample rates, distances, coordinates, a map scale, colour constants and the old refusal case. In the 103 JSON files parsed under `tests/fixtures/`, `scripts/relate/` and `src/assets/`, every whole number in the range was a rider's score, and no seed field held one. The held-out blocks start at 500001 or above. The plans at the heads of the 14 `claude/relate-exp-*` branches use 1-100, plus 20201-20900 on `verify-quiet`. `20999` and `21000` stood nowhere else.

**Gate**, in a clone with no remote, at `f22fbae`:
| start x seeds | branch | Output | Exit |
| --- | --- | --- | --- |
| 29900 x 100 | `...-verify-x` | "Experiment: the last commit gives the plan a new id." One cell: `exp-gate-check-r3-unpaced-29900` | 0 |
| 29901 x 100 | `...-verify-x` | "Refused: block edge: an experiment on this branch may only use seeds 1-100 or 20001-29999" | 1 |
| 29900 x 100 | `claude/relate-exp-x` | "Refused: ... may only use seeds 1-100" | 1 |
| 30000 x 1 | `...-verify-x` | "Refused: ... 1-100 or 20001-29999" | 1 |
| 100001 x 1 | `...-verify-x` | "Refused: ... 1-100 or 20001-29999" | 1 |

### Fix 2: done
With the flag, two scratch test files printed the same process id on each Node (12215 twice, 12244 twice). Without it they printed two. The old spelling on Node 22 gives "bad option", exit 9.

`pnpm test:timing`, nothing beside it; every run had 2 tests, 2 passed, 0 failed:
| Node | Wall time, runs 1 to 3 | Trial / reference |
| --- | --- | --- |
| 22.24.0 | 13.5, 14.4, 14.1 s | 1.208, 1.207, 1.200 |
| 24.24.0 | 14.7, 14.9, 14.3 s | 1.203, 1.205, 1.198 |

Summary line, run 1 on each:
- Node 22: "median trial 1.350 ms, 1.208 of a 1.117 ms reference, 0.0166 of a 81.2 ms unit, slow trials 0.000 above the reference"
- Node 24: "median trial 1.370 ms, 1.203 of a 1.139 ms reference, 0.0170 of a 80.4 ms unit, slow trials -0.002 above the reference"

### Fix 3: done
Added right after the sentence on the third limit:
> A large minority of trials, up to about two in five, can still pass with each of them up to about twice as slow as it should be. At twice as slow, some runs fail and others pass.

It rests on these rows of your table: 1 in 3 at 1.5 times failed 0 of 2 and at 2 times 1 of 2; 2 in 5 at 1.6 times failed 0 of 3, at 1.8 and at 2 times 1 of 3. One row is less forgiving: 1 in 5 at 2 times failed 2 of 2. I did not repeat those measurements.

### Fix 4: done, with four and nine shards
**Plain times** come from the three unit logs of run 51356130572. I matched tests to files by name and order: 659, 599 and 701 tests, no mismatch. Speed over the files already in the table was 0.99, 0.72 and 1.03 times plan, so unit 2 times are divided by 0.72.

| File | Unit job | Log s | Entry (plain, coverage) |
| --- | --- | --- | --- |
| `mind-trees` | 1 | 63.7 | 64, 74 |
| `mind-record` | 3 | 55.2 | 55, 63 |
| `intent` (was 21, 38) | 1 | 38.8 | 39, 45 |
| `holds` | 1 | 33.4 | 33, 38 |
| `mind-holds` | 3 | 11.9 | 12, 14 |
| `measure-plan` | 2 | 8.7 | 12, 26 |
| `marks` | 2 | 5.8 | 8, 18 |
| `perceive` | 3 | 7.7 | 8, 9 |
| `timing/shortcut` | 2 | 5.1 | 7, 0 |
| `experiment-plan` | 3 | 4.6 | 5, 11 |

No other missing file reached 5 s; the next was `learn` at 4.2 s adjusted. `experiment-plan` is under 5 s before rounding; I kept it because its coverage estimate is over 10 s.

**Coverage times are estimates**, and the table's comment says so: 1.15 times plain for the six files that race minds, and 2.2 times for `marks`, `measure-plan` and `experiment-plan`. The 2.2 is from one comparable file, `quality-gate` (5, 11), which also tests a Relate tool by starting it as a process.

**Planned seconds per shard** (at most 285 for a ten-minute job):
| Plan | Before | After |
| --- | --- | --- |
| unit, 3 | 279, 279, 278 | 350, 350, 349 |
| coverage, 8 | 267, 262, 262, 261, 261, 261, 261, 260 | 293, 293, 293, 292, 292, 293, 292, 291 |
| **unit, 4** | | 263, 262, 262, 262 |
| **coverage, 9** | | 267, 260, 260, 259, 260, 258, 258, 259, 258 |

With the entries at three and eight, exactly the two tests you predicted failed: "each shard is expected to finish in half its limit on a typical runner" ("unit 1: 350 s") and "only the shard that holds the tile cache alone has more than ten minutes". With four and nine all six pass. Every file is in exactly one shard in all four plans: 185 unit files, 183 coverage files [run].

## 5. Not verified
- CI on GitHub with the new counts. Real shard times are unknown until #432 runs with this merged.
- The coverage estimates. `intent` is the least certain: its old entry had a ratio of 1.8, which would give about 71 s instead of 45.
- The repository's real protection settings: that call returned 403. What I say about required checks rests on your list and on `ci.yml`.
- `pnpm test` in full on Node 24.
- `pnpm size`, `pnpm perf` and browser tests, not run: no shipped code changed.

## 6. For the orchestrator
- **Adding a later test file:** a file without an entry is placed automatically and counts as 1 s plain, 2 s coverage. If it takes 5 s plain or 10 s under coverage, add `'name.test.js': [plain, coverage],` to `SECONDS` in `scripts/test-shards.mjs`, in alphabetical order (`timing/name.test.js` with a 0 for timing files). Then run `node --test tests/test-shards.test.js`.
- **Room left:** about 90 s of plain time over the four unit shards. Coverage has only about 55-60 s: once the other eight shards all plan 267 s, `map-cache` gets company and the test fails. The files you plan to add may need a tenth coverage shard.
- **For the maintainer:** should the unit shards be required for a merge? See the note under Outcome.
- Commit trailers say "Claude" without a model name, following `common.md`.
- A stop hook asked me to push before the checks were done. I pushed only after they passed.
