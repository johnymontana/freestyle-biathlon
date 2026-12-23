**Verdict: FAIL, on one blocker in `learning-mark.mjs` (B1: it judges a retry block as if it were the registered one). Its arithmetic is right, and every other finding in the job is fixed.**

HEAD e879cdc8e091caadb0ef08174bcc712553c963d8, START 97371ae261d0213a1bafa83f60b03c7ab15a5858. Node 22.24.0, 4 cores. [run] = run by me, [read] = read in code, [inferred] = reasoned.

- My own computation and the tool agree on real heats: means exactly, interval ends within 0.010 (0.05 allowed).
- The tool resamples whole seeds, as amended at 18:16.
- Frozen policies: 911 heats on 14 courses, 0 differ. `pnpm test`: 2072 tests, 2070 pass, 0 fail.
- Piece G's B1 is cured. Its S1, S2 and S3 still reproduce.
- 18 files differ, none under `src/`, `tests/fixtures` or `src/assets` [run].

## 1. Findings

**B1, blocker. A retry on a later block gets a clean PASS.** `scripts/relate/learning-mark.mjs:150`
- The tool judges the first 100 seeds of whatever range the ledger gives the folder's plan. The rule registers the first 100 seeds of block 1200001 to 1200400, and gives this mark no second try. Decision 14 covers only the cells against the control.
- If the second block (1200401 on) is raced under its own plan with the arm `trunks`, its folder prints PASS and exits 0, even after a miss on the first block.
- Shown with made-up rows [run]: ledger `[{start: 998999601, seeds: 400, plan: 'v'}, {start: 999000001, seeds: 200, plan: 'v2'}]`, a folder of plan `v2`, `node scripts/relate/learning-mark.mjs <folder> --ledger <file>`. Result: exit 0, PASS, nothing about block `v`.
- In mitigation: the tool prints the seeds it judged, and `p1-join.md` asked for "the range the ledger registers for the folder's plan". I grade it a blocker by the letter of your item 8. It is the same hole as T5 in `marks.mjs`.
- Smallest fix: name the registered first seed (1200001) in the file, with an override for tests, and exit 2 on any other range.

**S-a, should fix. The tool cannot tell whether the two columns are what they claim to be.** `learning-mark.mjs`, `readCell`
- It checks `settings`, but not the new `switches` field or the rows' own marks. All of these exit 0 with PASS [run]:
  - made-up rows in which learning costs one fall a heat, with `mind` and `trunks` swapped in the rows and the report;
  - real cells with the control's row (`v2`) in the mind's place in one cell;
  - real cells whose `switches.mind.knows` says `none`.
- I found no way for `compare.mjs` at HEAD to write such a folder, so I did not grade it a blocker. But no test guards that wiring (S2 below).
- Fix: require `switches.mind.knows === 'saw'` and `switches.arms.trunks.knows === 'none'`. Also require `trunksKnown` to be an object in every `mind` row and null in every `trunks` row. In my real cells it was so for the rows I looked at (tuning seed 1, rules 2 and 3).

**S1 (piece G), should fix, still open.** `--ablate trunks,knows-own` is accepted and races one heat twice.
- `node scripts/relate/compare.mjs --courses rising-wolf --seed-start 1 --seeds 1 --rules 2 --ablate trunks,knows-own --workers 1 --json --save-baseline F`
- Finishes and falls by cause of the two arms are equal, under rules 2 and 3 [run].
- `--split trunks,knows-own` is accepted too on the built mind. With `--candidate on`, `--ablate` accepts the pair, and `--split` does not know the names [run].

**S2 (piece G), should fix, still open.** Four faults in `compare.mjs` survive `split-field`, `learning-mark`, `compare-control` and `comparison-plan` together [run]:
- line 389: `arms[name]` replaced by `arms.mind`, so every arm races as the mind;
- line 298: `arm.knows !== 'none' && {` replaced by `false && {`, so graphs are never read;
- line 190: `decided` always null;
- line 245: the header always says "on".

With the first fault, `switches` would still report the arms as asked for, because it is read from the plan of arms and not from the heat [read].

**S3 (piece G), should fix before the held-out run, still open.** `scripts/relate/mind-measures.mjs:170`
- Called with a made-up view, `trunksIn` accepts 5 trunks, 10 strikes and 299 edges. It throws at 11 strikes, at 6 trunks and at 300 edges [run].
- One throw loses the whole job. In a scratch copy with the strike limit set to 1, `compare.mjs --courses logan-pass,rising-wolf --seed-start 1 --seeds 1 --riders 4 --workers 1 --json --save-baseline F` finished Logan Pass, then exited 1 with an empty report and no baseline. The message names a rider and a station, but no course or seed [run].
- Largest view on Rising Wolf, seeds 22681 to 22740, the `mind` column [run]:

| Rules, pacing | Trunks (throws at 6) | Strikes (11) | Edges (300) | Views with 5 / 6 strikes |
|---|---|---|---|---|
| 2, unpaced | 4 | 6 | 62 | 5 / 1 |
| 2, 30 | 4 | 5 | 60 | 3 / 0 |
| 3, unpaced | 3 | 4 | 57 | 0 / 0 |
| 3, 30 | 3 | 5 | 58 | 3 / 0 |

**Notes**
- **N1.** The report understates the two broken commits. At adc1f1c and 8358e32, `comparison-plan.mjs` is a syntax error (`node --check`: line 193, line 146), so nothing that imports it loads. See item 5.
- **N2.** The experiment gate still starts a plan with `flags: {"format": "all"}` [run]. A branch script passing that on as `quality.mjs --format all` does would race a pursuit from the seed plus 100000 [read]. `quality.mjs` itself is refused, as it takes no `--seed-start` [read]. The gate's comment admits it cannot see into scripts. Refusing the flag `format` closes this one.
- **N3.** A plan naming the dead arms (`map`, `knowledge`, `payoffs`, `what-if`) still starts, with or without `candidate: on`, and every race cell then fails [run the gate and the arm check]. No seeds are lost. The new test covers only the committed plan.
- **N4.** If Garden Wall or Numa Woods is absent, the tool gives its verdict without saying so [run]. The rule wants both printed.
- **N5.** `comparison-plan.mjs:304` says each entry holds "every switch". `luck` is absent unless set, and `teach` is absent for the present mind and the candidate [run].
- **N6.** The refusal of "different code" compares `measure.code`, which today's workflow does not write [read]. The commit check covers it meanwhile.

## 2. `learning-mark.mjs`

I wrote my version (Python, numpy generator) from the rule text before opening the tool. I had already read the fixer's description of the method, because your message lists the report among the files to read first.

**Real cells.** Rising Wolf, rules 2 and 3, unpaced and 30, seeds 22681 to 22740, `--ablate trunks`, with the workflow's outputs but 4 workers. Raced in a copy of HEAD with one added log line; seed 22681, rules 2 unpaced, equals plain HEAD in every field. A registered block needs 100 seeds and I had 60, so rows 61 to 100 repeat rows 1 to 40 under labels from 999000001. The figures below therefore test the tool and are no estimate of the effect.

| Pacing | Mean, both | Tool | Mine |
|---|---|---|---|
| unpaced | -1.275 | -1.570 to -0.985 | -1.575 to -0.975 |
| 30 | -1.035 | -1.325 to -0.745 | -1.325 to -0.750 |

**The effect on the 60 seeds without repeats** (on minus off, falls a heat, my code) [run]:

| Pacing | Rules 2, t interval | Rules 3, t interval | Both, bootstrap over seeds |
|---|---|---|---|
| unpaced | -1.533 ± 0.606 | -1.250 ± 0.552 | -1.392 (-1.783 to -1.017) |
| 30 | -1.250 ± 0.653 | -1.033 ± 0.483 | -1.142 (-1.517 to -0.767) |

**Seeds or single pairs?** Made-up data: half the differences -3, half +2, mean -0.5 [run].

| A seed's two pairs | Tool | Mine by seed | Mine by single pair |
|---|---|---|---|
| alike | -1.0 to 0, miss | -1.0 to 0, miss | -0.85 to -0.15, would pass |
| opposed | -0.5 to -0.5, pass | -0.5 to -0.5 | -0.85 to -0.175 |

The tool draws whole seeds.

**Attempts at a wrong verdict** [run]
- Exit 2 with a plain reason: a seed missing; a seed twice, in place of another or as an extra row; a cell across seed 100; two commits, also when only a 60-frame cell differs; two plans; each of 14 altered settings, among them `mind`, `candidate`, `knows`, `teach` and `ablate knows-marks`; rules 2 without 3; no 30-frame cells; a cell folder missing; the arm raced only in a later block; two ranges; an unregistered range; tuning seeds only; falls that are null.
- Rightly passed over: bad 60-frame cells, no 60-frame cells, a later block that is bad or missing.
- Rightly accepted: rows in reverse order; the 100 seeds split 60 and 40 over two cells.
- An upper end of exactly 0 is a miss.
- Wrongly accepted: B1 and S-a.

12 of 12 mutants caught by its test: single-pair resampling, last seed never drawn, `<= 0`, 95th percentile, either pacing enough, code unchecked, straddle allowed, report unchecked, sign reversed, rules 3 dropped, settings unchecked, unsorted means.

## 3. The experiment gate (T11, T12, G4)

Scratch clone without a remote, `experiment-plan.mjs --branch claude/relate-exp-t` [run].

| Tried | Result |
|---|---|
| Plan alone; code first, then plan | starts |
| Merge as last commit, also one that edits the plan inside the merge | "the last commit is a merge" |
| Plan, then `git revert` of it | **starts** the old plan `exp-arms-1` again; `CONTRIBUTING.md:191` says so |
| Plan renamed away | "there is no experiment plan" |
| Renamed back with a new id | "the last commit adds the plan file. Change its id in a later commit to start" |
| Two plan commits in one push | starts the last only; the first is dropped without a message |
| Dead arms | starts (N3) |
| Start 100001; range 99902 to 100001, also on a verify branch; 29950 to 30049 on a verify branch | refused, names the allowed seeds |
| Plan plus code; plan plus a file-mode change | refused, names the file (START started both) |
| Plan plus code, then a new id alone | starts; by then the code is a commit of its own |
| `start: pursuit`, `start: mass`, `pursuit: par`, `knows: pursuit` | refused as a possible pursuit start (START started them) |
| `format: all` | starts (N2) |

G4: the committed plan's arms are refused by `comparisonArms` at START and accepted at HEAD. The id is unchanged [run].

## 4. Piece G's B1

**Cured in every mode** [run on the arm functions; three of the refusals also through `compare.mjs`].
- Candidate: `map`, `knowledge` and `what-if` are refused under `--ablate` and `--split`; `payoffs` is refused under both with `--payoffs off`.
- Built mind: all four refused under both.
- Present mind: all four accepted under both, as they should be.
- What is left of two equal columns is `repeat`, by design, and the pair in S1.
- I did not race every accepted arm again; that they differ rests on the earlier verifier.

## 5. The other findings

| Id | Fault at START | At HEAD | Mutants of the fix |
|---|---|---|---|
| X1 | the two tests fail at 9 of 60 points where the page clock jumps 2.5 ms | 0 of 60 | skip rule removed; `>` for `>=`: both caught |
| T12, T11, G4 | item 3 | item 3 | 5 of 5 caught |
| G1 | accepted | refused | 3 of 3 caught |
| T10 | no `switches` field | present and right (item 7) | 2 of 2 caught |
| T6, `effects.mjs` | "have a different courses", on two real one-course cells | reads them | 3 of 3 caught |
| W2 | title claimed more than the test shows [read] | title and comment fit the test [read] | failed record thrown away: caught |
| S1 (graph test) | no per-heat check for a hold [read] | present | see below |
| S3 (control) | not re-raced at START; the reviewer's mutant repeated | caught | v2 for both, v3 for both, wrong label: all caught |
| S7 | named only in a README | runs in `pnpm test` | count off by 8 bytes: caught |
| S11 | comment claimed an old limit [read] | corrected [read] | comment only |

**S1 mutant.** I dropped all holds in seed 6 on both sides. HEAD fails with "no rider held for a tree". START's test also fails, but on the notice measures. So the new line gives a clearer message, and I did not find a fault that only it catches.

**Assertions in existing tests**
- `experiment-plan`: three commits split in two, assertions the same.
- `split-field`, `minds-equal`: one check each added, stronger.
- `race-client`: same assertions on a controlled clock, plus one new test at the 2 ms edge.
- `mind-record`: title only. `memory-census`: moved, import changed.
- None is weaker. No skip, todo, retry or timeout was added [run, grep].

## 6. Item 5: the two commits

The cause is N1. At both commits `comparison-plan.test.js` and `experiment-plan.test.js` fail to load [run]. `split-field`, `minds-equal`, `measure-plan`, `marks` and `holds` also reach the broken module or its scripts, so expect them to fail as well [inferred]. 0ebdca3 passes the first two (37 pass, 0 fail) [run]. HEAD is not affected.

## 7. Item 6: `switches`

I logged the resolved options inside `openMinds` for each heat and compared them with the JSON [run, Logan Pass, seed 1, 2 or 4 riders].
- Equal for the built mind, `trunks`, `present`, `placebo`, `--knows marks` with `teach-falls`, `--mind present` with `map`, `what-if` and `knowledge`, and the candidate with three arms.
- For `--split trunks` the two halves opened with `knows: none` and `saw`, and swapped in the second heat.
- For the candidate I could confirm only that a source was present, not its name.

## 8. The whole

- `format:check`, `build`, `offline`, `size` pass. All JS 578.8 of 581.6 KiB, entry JS 129.2 KiB.
- `pnpm test`, once, alone: 2072 tests, 2070 pass, 0 fail, 1 skipped, 1 todo (relatedb/relate#2165), 1572 s. No failure needed a second run.
- `frozen-policies.mjs --compare START --jobs 4`: 911 heats, 0 differ.
- New test files timed alone: `learning-mark` 19.0 s (table 20), `compare-control` 6.8 s (table 10), `memory-census` 0.1 s (no entry needed). `minds-equal` 108.8 s.
- Shards by the table: unit at most 237 s, coverage at most 267 s.
- The report's M1 figures repeat: seed 1, rules 2, mind 10 falls and 89.896 s, `trunks` 11 and 89.992 s.

`git status --short` is empty, scratch worktrees are removed, nothing was pushed or posted. No held-out seed and no pursuit start of mine was raced.

## 9. Not verified

- The tool on the one-course-per-cell plans of marks3, which is not merged.
- Garden Wall and Numa Woods on fresh seeds. I raced Rising Wolf only.
- The view limits for `knows-marks`, and on other courses.
- Coverage times, Node 24, `pnpm perf`, e2e, browser and memory jobs, CI results.
- X1 with every core busy: I forced the clock jump instead.

## 10. For the orchestrator

- Before any held-out seed is raced: fix B1, S-a and S3. Each is a few lines. S2's test guards the same wiring as S-a.
- If you hold that a reader will always check the printed seeds, B1 becomes a should fix. I would not rely on that.
