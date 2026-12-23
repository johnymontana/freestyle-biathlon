**Verdict: FAIL for a held-out run.** None of your rulings J1, J2 and J3 is built. Against the job brief alone, the builder's work is a pass with findings: one untested rule, and known gaps the builder disclosed.

HEAD checked: bab2e5075efb3077d09a3de45a91489e8c55339c. BASE: c323f62c33e9ae84c31b2e189bccdfdbb4d613b7, an ancestor of HEAD and of 53fa118. Every figure is **[run]** by me unless marked otherwise.

- No attempt at a wrong pass from bad evidence worked: missing, doubled or foreign seeds, mixed commits, plans or code, a changed 60-frame heat, a misused second block.
- Three things do pass or start that you ruled out or that waste seeds: a silent retry (J1), a 60-frame check on any 100 seeds (J3), and a second plan on other code or settings.
- No report `compare.mjs` really wrote can be judged yet (T1). After the merge with G, four settings block it, not one. A five-line cure works and still refused the 8 false reports I tried.
- **Figure that matters most:** in 48 real pairs of heats (24 on each of two trees), the 60-frame rows equal the unpaced rows in every saved field. The 60-frame check will not refuse a good run for a counter.

## 1. Your three rulings

**J1, silent retry refused: NOT BUILT.** In a clone I committed the final template (`p1-final`), then the same plan as `p1-retry` on 400 fresh seeds. Both commits have code key `c496ff0d…`. The gate said `Comparison: the plan changed in the last commit of this push` and listed 144 cells. `marks.mjs` on such a folder, with the first range in the ledger, exits 0 with `PASS: all 40 checks` and never names the earlier block.
Smallest sound change (design, not prototyped):
- Give each 400-seed ledger entry a `code` field. The ledger is outside the key, so `node scripts/relate/code-key.mjs HEAD` can be run before the commit.
- `pushedPlan` refuses an entry whose `code` is not the key of HEAD. For a plan without `second`, it refuses if any earlier 400-seed entry (from `used`, so removed entries count) without `secondOf` has the same `code`. Otherwise it prints each earlier block and its code.
- `marks.mjs` requires `run.code` to equal the entry's `code`, makes the same refusal and prints the same lines.
- Tests: same key refused; same key with the old entry removed refused; other key accepted and both blocks named; wrong or missing `code` refused; pooled second plan still accepted; the same in `marks.mjs`.
- **Loophole to decide on:** the key covers every tracked file. One space added to `docs/adr/README.md` changed it. Under J1 as worded, a one-byte document edit buys a new first block. I suggest refusing on a second, narrower key (`src`, `scripts/relate`, lockfile), or at least printing which files differ.

**J2, executable 60-frame follow-up: NOT BUILT** (disclosed by the builder).
- 60 frames on all 400 seeds with one differing heat: exit 2, with the message telling you to do what was just done.
- A 60-only plan on the same block with a new id: `Refused: seeds 999000001-999000100 overlap the spent block 999000001-999000400`.

Smallest sound change:
- (a) Judging. In `readMarks`, when a judged 60-frame heat differs and all ten 60-frame cells hold all 400 seeds, judge them as ten more cells instead of stopping. I prototyped this: ratio 1.04 gave exit 0 (60 checks), 1.08 gave exit 1 (30 cells), 100 seeds only still gave exit 2, equal heats gave the old 40 checks.
- (b) Plan form. `"sixty": { "of": "<first plan>" }`, racing exactly five courses × rules 2 and 3 × 60 frames × the first plan's four blocks (40 cells), control and mind only. It needs no new ledger range. The gate must exempt exactly that range in `refuseSpent`, `checkRanges` and `checkRuns`, require the same code key, and allow it once.
- (c) `marks.mjs DIR --sixty DIR60`, with the same code and settings checks as `--second`.
- (d) `checkSecond` must then accept `fps: 60` cells. In my prototype a missed 60-frame cell is offered a second plan that the gate refuses today.
- Tests: each part of the form; other block, other code, a second follow-up; pass and miss of a 60-frame cell; three misses counted over 30 cells.

**J3, the FIRST 100 seeds: NOT BUILT.** 60 frames only on block 2, or only on block 4: exit 0, PASS. The gate starts the block-4 plan and names no gap (`measure-plan.mjs:329-333` only counts seeds).
Smallest change: in `marksGaps`, count only seeds `start` to `start+99` of the range. Prototyped: block 1 gives 0 gaps; blocks 2, 3 or 4 give 5 each; two half blocks covering the first 100 give 0; the first 50 plus block 2 gives 5. Tests: those four cases, and new wording in "a plan is told what the outcome marks would lack". The guide's "at least 100 of the held-out seeds" must change too.

## 2. Findings

**Blockers**
1. **J1.** A silent retry gets a verdict. The brief did not ask the builder for this refusal.
2. **J3.** A verdict on a shape that is not the registered one. B2 asked only for "at least 100".
3. **J2.** A differing 60-frame heat ends in no verdict for good. The guide (`CONTRIBUTING.md:125`) tells the reader to take a step no tool accepts.

**Blockers for the run, not this track's fault**

4. **T1 and the settings of G.** See section 3.
5. **After merging G, the gate accepts arms that `compare.mjs` refuses.** `map`, `knowledge`, `payoffs` and `what-if` pass `checkPlan`. On the merged tree, `compare.mjs --ablate map` exits 1 before racing: `--ablate map would race the same heats twice: the lanes along its map is off by default now`. Such cells fail on the runner after the block is registered. The guide's own example has `"ablate": ["map"]` (`CONTRIBUTING.md:141`), and `dispatchPlan` lists all four.
   Fix: pass `mind: 'built'` to `comparisonArms` and `splitArms` in `checkPlan`; use `trunks` in the guide and in `dispatchPlan`. Many tests in `measure-plan.test.js` use the arm `map` and must move to `trunks`.

**Should fix**

6. **No test guards the pooled ratio (D4, E7).** Pooling as the mean of the two blocks' ratios survives both test files, because every test has the same control mean in both blocks. The code itself is right: 31.6/30 = 1.05333 by hand and by the tool, where the mean of ratios, 1.045, would pass. This test passes on HEAD and fails on the mutation; append it to `tests/marks.test.js`:
```js
test('the ratio on 800 seeds is of the means over both blocks, not the mean of two ratios', (t) => {
  const change = (falls) => (cell) => {
    for (const row of cell.baseline[0]) (row.v2.falls = 40), (row.mind.falls = falls)
  }
  const one = { values: unpaced(2, 'rising-wolf', fell), cells: [wolf] }
  assert.equal(run(...pair(t, { ...one, change: change(41.8) })).status, 0)
  assert.equal(run(...pair(t, { ...one, change: change(41.81) })).status, 1)
})
```
7. **The gate starts a second plan that can never be judged** (disclosed). A second plan with `riders: 4`, and one whose commit also edits `src/relate/think.js`, both start 4 cells. `marks.mjs` then refuses them, but the seeds are spent and `already had a second block` bars another. With J1's `code` field the code half is one comparison. For settings, the gate can read the first plan from history.

**Notes**

8. T11 (a plan commit that also edits code starts) still reproduces. T12 (`start: pursuit`) is refused: `flags has an unknown key: start`.
9. If mind and control are swapped before the report is made, nothing can notice. If only the rows are swapped, it is refused.
10. The digest `key` in `baseline.json` is still ignored (T5c), but different code cannot pass, because `code` is compared.
11. The code key cannot see `node_modules`, the Node version, or a file marked assume-unchanged. The frozen lockfile covers the first on a runner; runners take the newest Node 24.
12. `CELLS` for 256 cells with the longest names and all arms is 100,039 bytes (limit 131,072). The longest job name is 87 characters.

## 3. A real result, end to end

**Merges.** HEAD + 53fa118: no conflict; the four plan and marks test files pass 69 of 69. HEAD + 42ec11d (which already contains 53fa118): no conflict; `marks`, `measure-plan`, `comparison-plan`, `experiment-plan`, `mind-trees`, `mind-measures` 106 of 106; `minds-equal` 32 of 32. `split-field` on this tree was cut off by my time limit: not verified. On the merged tree the final template with the real arm `trunks` passes the gate: 144 cells, no gap named.

**Races.** Rising Wolf and Garden Wall, rules 2 and 3, unpaced, 60 and 30, tuning seeds 1–6, mass start, 144 heats a tree counting control and mind, on 53fa118 and on the HEAD + 42ec11d merge.

| Tree | 60 vs unpaced, control | 60 vs unpaced, mind | 30 vs unpaced, mind |
| --- | --- | --- | --- |
| 53fa118 | 24/24 equal | 24/24 equal | 0/24 equal |
| merge with G | 24/24 equal | 24/24 equal | 0/24 equal |

No field differs at 60, G's new `decided` and `trunksKnown` included.

**Refusals, word for word** (merged files, seeds relabelled from 999000001; each line is what follows once the setting before it is taken out):
- `No verdict: real-r2-unpaced-rising-wolf-999000001-off raced --candidate off, not left out as its plan says`
- `… raced --mind built, not left out as its plan says`
- `… raced --knows saw, not left out as its plan says`
- `… raced --teach strikes, not left out as its plan says`
- then ratios, and `No verdict: the marks also need 400 held-out seeds (this plan has 6), logan-pass, lake-mcdonald, numa-woods, 60 fps on 100 held-out seeds of rising-wolf (this plan has 6), 60 fps on 100 held-out seeds of garden-wall (this plan has 6).`

Files from 53fa118 stop at `candidate` only. Nothing else in a real report stops the tool.

**Smallest cure**, tried on the merged tree. In `measure-plan.mjs`, importing `BUILT_FLAGS` from `comparison-plan.mjs`:
```js
export const RACED = { candidate: 'off', mind: 'built', ...BUILT_FLAGS } // knows saw, teach strikes
```
In `readCell` of `marks.mjs`, build `planned` from `{ ...DEFAULTS, ...RACED }`. Leave `DEFAULTS` and `FLAGS` alone, so no plan can set these. The real report is then readable as written. One cell with `mind=present`, `knows=none`, `knows=marks`, `teach=falls`, `candidate=on`, `late=on`, `payoffs=on` or no `mind` is refused by name. `marks.test.js` passes 13 of 13 with `RACED` in its helper and seven such cases added. Writing `saw` and `strikes` out is safer than the import: a later change of default could not then change what is judged.

## 4. The workflow file

The change to `mind-frames.yml` is one comment (24 → 144 cells) and, in the `compare` step, `code=$(node scripts/relate/code-key.mjs)` before any file is written, saved as `code` in `measure.json`.
- It adds no trigger, condition or permission. The `plan` job is untouched, so the change cannot start a run or skip the gate.
- I ran the step from the YAML on tuning seed 1: exit 0, `code` written. On a tree with extra files it exits 1 before racing.
- No expression inside a `run:` line; all actions pinned; every checkout has `persist-credentials: false`; permissions as at BASE. `actionlint` 1.7.7: exit 0, without shellcheck.
- What can start a run is the gate script: see findings 1, 2, 5 and 7.

## 5. Requirements

| Item | State | How shown |
| --- | --- | --- |
| A1–A4 own pacings and courses, names, 256 limit | built | 144-cell template; 280 cells refused; `selectCells`/`findCells` keep `p1-final` and `p1-final-second` apart and still find old names |
| B1, B2 comparison set and shape | built | each course, rule set or pacing left out, plan-wide or on one block: exit 2, named |
| B3–B5 60-frame check | built | unread, nested, extra or control-only field on one seed: exit 2 naming cell and seed; the compared fields are in the builder's report, not the tool's output |
| B6 reported courses | built | 2× falls on Iceberg Lake: exit 0, second table only |
| B7 flags check unchanged | built | T1 still fires |
| C1–C3 second plan and refusals | built | each refused as a commit, by name |
| C4, C5 same settings, same code | built in `marks.mjs` | four flags and another key refused; the key changes for `src/`, `scripts/`, lockfile, terrain, mode; not for plan and ledger |
| D1–D8 judging | built | one, two, three misses; one mark mended while the other misses: exit 1; text, markdown and JSON agree with exit codes |
| E1–E7 tests | built, except E7's pooling | finding 6 |
| E8 every refusal guarded | built for each one I removed | section 6 |
| F1 guide | built, with faults | both JSON examples pass the gate (96 and 4 cells); findings 3 and 5 |
| F2–F4 templates | built | `trunks` refused at HEAD: `--ablate trunks requires --candidate on`; with `placebo` 144 cells, then 8; every judged cell on four blocks, 60 frames and 14 courses on the first only; only plan and ledger change; same key throughout |
| G report | built | claims I checked hold |

**Must not change:** `git diff --stat BASE HEAD` over `src/`, `comparison-plan.mjs`, `compare.mjs`, `minds-runner.mjs`, `heat-runner.mjs`, `experiment-plan.mjs`, `ci.yml` and all JSON prints nothing. This track cannot reach a race. No test file is deleted, no skip added, no Cypher added.

**BASE refusals (task 4).** Comparing the message texts, none is gone except the 36-cell limit (A4). BASE's own `measure-plan.test.js` against HEAD's code fails only in tests that fix cell names, counts or that limit; its history, spent-seed, merge and earlier-run tests pass unchanged. `marks.mjs` messages were reworded for one course a cell and still fire.

**Section 5 of the brief.** T2, T3, T4 and T5b reproduce at BASE (exit 0, 1, 0, 0). At HEAD T2, T3 and T4 are cured; T5b is J1. T5a, T5d and this track's part of T6 are cured.

## 6. Attempts and mutations

| Task | Tried | Result |
| --- | --- | --- |
| 1a–1g | every case listed, each course and pacing | all as due |
| 1h | exactly at, and a hair either side of, both marks on 400 and 800 | all right |
| 1i, 1j, 1k | see note 9, J3, J2 | |
| 2a–2i | all; other cell order works; `"30"` as a string refused | all as due, except the gate (finding 7) and J1 |
| 3a–3g | all | all as due, except J1, J3 and finding 7 |

**79 mutations: 78 caught, 1 survived** (finding 6). They covered the new refusals in `marks.mjs`, `measure-plan.mjs` and `code-key.mjs`, those named in task 5, and older seed, settings and report checks. To save time I ran the most relevant tests first and both whole files only when none failed.

## 7. Checks

- Four focused files: Node 24.24.0, 69 of 69. On Node 22.24.0 they passed within the full run.
- Full `pnpm test` set, Node 22, split in two, not run as the one serial command. 140 files at three at a time: 1264 tests, 1260 pass, 1 skipped, 1 todo, and one failing test (counted twice, with its subtest): `graph.world: median 23.485 ms exceeds 3 ms x 6`, while my other jobs ran. The 44 files I picked as timing-related plus that one, serial on a quiet machine: 731 of 731, that median 11.06 ms. I read the failure as load.
- `pnpm format:check`, `pnpm build`, `pnpm offline`: pass.
- Nothing pushed or posted, no workflow started, no held-out seed raced. `git status --short` is empty; the worktrees are removed.

## 8. Not verified

- Anything on GitHub: a 144-job matrix, `code` from a real runner, fetching real artifacts, the live check of earlier runs.
- A verdict (exit 0 or 1) on real rows; only made-up folders have the full shape.
- 60 against unpaced beyond two courses and six seeds.
- J1's change and J2's plan form as code; `split-field` on the merged tree; `pnpm size`, `perf`, browser and memory tests; the builder's runner-time estimate.

## 9. For the orchestrator

- I opened the builder's report before the mutations and timed tests had finished, but after tasks 1–3 and 6. No grade rests on it.
- Order I suggest: merge G, then `RACED` and `mind: 'built'`, then J3, J1, J2, then the pooling test and the guide. Then race one tuning cell through the workflow and read it with `marks.mjs` before any seed is registered.
- For you or the maintainer: whether a document-only edit may unlock a new first block under J1.
