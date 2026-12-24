<!-- The comparison-tool fixer's second report (the tool refuses `--learning on` before any heat). A claim until verified. Received 2026-12-24 01:43 UTC. -->

**Done: `--learning on` is refused at the gate and by `compare.mjs`, before any heat. But a registered plan can still set it (see Judged path).** Head `761407e08b7b956cea2207b5ed60e641f7ce0d1f` on `claude/relate-p1-compare2`, one commit on 8166aff. Full suite: 0 fail.

[run] = run by me, [read] = read in code.

**Premise: it holds.**
- Nothing under `src/` defines `rememberLearning`; only `minds-runner.mjs` names it, and it throws without it [read].
- `--mind built`, `--mind present` and `--candidate on` each failed at the first minded heat [run].
- No test races a heat with it. Tests only build arms, keys or plans [read].

**Change**
- `comparisonArms` refuses `learning: 'on'` whenever a mind column is named: "--learning on cannot race: no mind in this build keeps what it learned from one heat to the next". The gate gets it through its N3 check. A caller that names no mind (only checking arm names) is not refused. `off` and the setting itself are unchanged.
- The header comment of `compare.mjs` says so too.

**Tests.** Each fails on 8166aff and passes now [run]:
- `comparison-plan`: all three minds, with and without an arm.
- `experiment-plan`: the gate refuses `on` and starts the same plans with `off`.
- `compare-failure`: refused before a heat. Every heat is rigged to fail otherwise, the control's too.

One existing test changed: the report test built its learning arms with `mind: 'built'`, which is now refused. It passes `mind: undefined`; its assertion is the same.

**Judged path: `measure-plan.mjs` at 048d315 (`claude/relate-p1-marks3`)**
- It does not fix learning to off. The default is `off`, but `FLAGS.learning` allows `['on', 'off']` [read].
- It calls `comparisonArms` only when `ablate` is not empty. In a scratch merge with my head, a plan with learning on and `ablate: ["trunks"]` was refused, and one with `ablate: []` was accepted, as cell `x-1-r2-unpaced-rising-wolf-1-on` [run].
- `measureGaps` reports it as "learning off (this plan sets on)" [read]. I did not check whether that stops a held-out run from starting. If it does not, such a plan could spend its block on cells that all fail.
- Smallest fix: `learning: ['off']` in `FLAGS`. Several tests there set `on` and would need changing.

**For the marks3 merge**
- Its test "a plan has no more cells than one matrix can start" (`tests/measure-plan.test.js:140`) fails once merged, because it lists `trunks` with `knows-own` [run]. The join branch already refused that pair at my base 5a1ea0dd. The other 44 tests in that file passed.
- `CONTRIBUTING.md` and `scripts/test-shards.mjs` conflict in that merge. I changed neither file.

**Wall time alone, three runs, seconds, at 761407e** [run]

| File | 1 | 2 | 3 |
|---|---|---|---|
| `compare-heats` (new) | 95.2 | 96.1 | 100.2 |
| `compare-failure` (new) | 22.2 | 22.3 | 21.6 |
| `comparison-plan` | 0.7 | 0.8 | 0.8 |
| `experiment-plan` | 7.2 | 7.4 | 7.3 |

- These replace the 92 s and 18 s in my first report. `compare-failure` and `experiment-plan` gained cases.
- `compare-heats` starts six comparisons at once, so it will take longer on a runner with fewer than my 4 cores.
- I did not measure coverage times.

**Checks at 761407e, alone** [run]
- `pnpm format:check`: passes.
- `pnpm test`: `# tests 2121`, `# pass 2119`, `# fail 0`, 1 skipped, 1 todo (relatedb/relate#2165), 1704 s.

**`git diff --stat 8166aff HEAD`**
```
scripts/relate/compare.mjs         |  3 ++-
scripts/relate/comparison-plan.mjs |  5 +++++
tests/compare-failure.test.js      |  8 ++++++++
tests/comparison-plan.test.js      | 12 +++++++++++-
tests/experiment-plan.test.js      |  7 +++++++
5 files changed, 33 insertions(+), 2 deletions(-)
```

**Guide, outside my files:** `CONTRIBUTING.md:216` says `--learning on` "needs a build with cross-heat recall and fails if the field cannot remember". It should say that it is refused in this build.
