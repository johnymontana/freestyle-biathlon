**Verdict: pass with findings.** No blocker, one "should fix", seven notes.

Checked `4f48fb25617ab3714c3766a983dbc26ae2383dc4` against START `2cc5fa38` (merge-base prints START). Node 22.24, 4 cores.

- The three fixes hold. 296 of 296 START/HEAD heat pairs are identical in events, intents, finish times and scores, record counts and statement counts [run].
- No good record was thrown away: 0 of about 354,500 guarded answers at HEAD came back short, and no record failed or was dropped [run].
- The timing test passed 30 of 30 idle and 30 of 30 beside four busy processes [run].
- `pnpm test`: 2019 tests, 2017 pass, 0 fail, 1 skipped, 1 known TODO (#2165) [run].
- Main finding (S1): `mind.report`, one of the four statements the check cannot see, does fail silently in default rules 3 heats. The payoff of `charge` and `ease` is never written. This was there before the branch and changes no race today.

## 1. Requirements

| Requirement | State | How shown |
|---|---|---|
| G3: an incomplete record is refused whole, with a test | built | `tests/record-abort.test.js` 10/10 at HEAD, 5 of 10 fail at START; mutants in section 4 [run] |
| G4: calibrated limits, serial place, `recordStrike` declares a budget | built | 60 of 60 runs pass; all three of the report's mutants fail it [run] |
| G5, first point: a crash stays the source | already true, test added | 2/2 at START, 2/2 at HEAD, 0/2 on the mutant [run] |
| Must not change: how the default mind races | holds | section 3 [run] |
| Must not change: frozen policies | holds | `frozen-policies.mjs --compare <START> --jobs 4`: "911 heats compared on 14 courses, 0 differ" [run] |
| Must not change: fixtures and assets | holds | `git diff --stat 53fa118 HEAD -- tests/fixtures src/assets` prints nothing [run] |
| Only the allowed files | holds | five files, +422 -6; no existing test touched [run] |
| No Cypher outside `src/relate/statements/` | holds | the grep of `verify.md` prints nothing [run] |

**G5 reading.** The fixer is right. The reviewer listed it under "other changes no test caught", which describes a mutation. Both statements already hold the `CASE WHEN previous = 'crashed'` clause at START [read]. With `bl.source = 'saw'` in both, the test fails with `+ 'saw' - 'crashed'` [run].

## 2. Findings

### S1, should fix: a payoff for `charge` or `ease` is lost in a record that counts as committed
**Where:** `src/relate/statements/learn.js:24` (`MATCH (t:Tactic {name: $tactic})`), `src/rivals/intent.js:13` (`TACTIC_NAMES`), `src/relate/minds.js:151`.
**What is wrong:** a mind is seeded with the nine names of `TACTIC_NAMES`. Under rules 3 the range tactics `charge` and `ease` are tracked and reported too. They have no Tactic node, so the MATCH finds nothing, nothing is written, and no error comes back.
**Evidence [run]:** I read the payoff's count before and after every report, default mind, unpaced:

| Course, rules | Seeds | Reports lost |
|---|---|---|
| Rising Wolf, 3 | 22561 to 22564 | 3, 0, 1, 1 of about 98 to 114 a heat; all `charge` or `ease` |
| Garden Wall, 3 | 22561 to 22563 | 0 |
| Rising Wolf, 2 | 22561, 22562 | 0 |

**Effect:** none on a race today, because `payoffs` is off by default [read]. With `payoffs` on, what those tactics earned is missing from the graph. A record that is "all there or absent" is not true for it.
**Smallest fix:** seed the two names, or do not report them; add a test. **Do not close the gap with a `RETURN` and a check alone.** I tried that on Rising Wolf, rules 3, seeds 22561 to 22564: failed records went from 0 to 12, 0, 4, 4, and 5, 0, 1, 1 observations were dropped, because each such report is refused four times and then let go [run].

### The other three unseen statements

| Statement | Silent failure seen? | Cost to close |
|---|---|---|
| `mind.witness` | no, every write found afterwards in the nine heats above [run] | a returned count |
| `mind.intends` | no, every one found afterwards; `intent()` refuses names outside `TACTIC_NAMES` [run, read] | a `RETURN` and one length check |
| `map.reprice` | not sent in a default race (`reprices` is false) [run, read] | needs care: no row is right when no price moves |

### Notes
- **N1. A sighting that can never write now holds a rider up for longer than one record.** See section 5. It is bounded for one cell. If the whole statement never writes, that rider's records fail for most of the heat. This is exactly what a throwing statement already did at START. I know of no input that causes it.
- **N2. The timing test judges medians.** With `recordStrike` slowed on every third call it passes: median 3.27 ms, p95 44.8 ms [run]. A p95 limit would catch it. In 60 runs p95 stayed at or under 0.079 of a unit for `recordStrike` and 0.065 for `turnAhead`; the mutant's was 0.50. A p95 limit of 1/5 for both would leave a margin of 2.5 or more.
- **N3. No shipped code reads a declared cost.** See section 6.
- **N4. `mind.turnAhead` should declare 2.** See section 6.
- **N5.** `tests/timing/record.test.js` takes 8.6 to 10.2 s and has no entry in `scripts/test-shards.mjs`. `record-abort` takes 4.9 s and `crash-source` 2.5 s; both are under the table's 5 s plain limit [run]. I did not time coverage; the fixer's 5.5 s is under its 10 s limit [read].
- **N6.** The changed crash and disproof answers hardly occur in heats: 4 crashes and 0 disproofs in the 296 HEAD heats [run]. They rest on the unit tests and my built cases.
- **N7.** The after-write comparison is what makes the G3 test strong (mutant `late` in section 4). Keep it.

## 3. The change in `record.js`

| Function | Before | Now |
|---|---|---|
| `perceive`, a sighting answers fewer rows than sent, or none | carried on as written | null |
| `crashed`, no row | false, crash taken off the record | null, crash kept |
| `crashed`, `disprove`: the revision wrote nothing | false | null |

**Callers [read].** In shipped code only `applyRecord` reaches them. It treats null as "not whole".
- **Race worker:** `race-host.js` calls `recordTurn`, which throws; the transaction rolls back and the record waits in `minds.js`.
- **Page path:** `save()` in `minds.js` calls `applyRecord` directly and throws; parts already written stay written and are off the record.
- Both paths drop the oldest record once more than three wait.
- `mind.js` only re-exports them. `think.js` does not use them.

**Can a good answer look like a failure?** I found no case. Spot and Belief keys are unique by constraint and `sense()` gives distinct cells, so a sighting returns one row per input [read]. "No belief to disprove" and "crash changed nothing" still answer false [read].

**Heats [run].** Default mind, eight riders, normal difficulty, Rising Wolf and Garden Wall, rules 2 and 3, START against HEAD:

| Path | Pacing | Seeds | Pairs | Differ |
|---|---|---|---|---|
| through `race-host.js` | 30 | 22561 to 22590 | 120 | 0 |
| through `race-host.js` | unpaced | 22561 to 22590 | 120 | 0 |
| page, simulated clock | 30 | 22561 to 22570 | 40 | 0 |
| page, simulated clock | unpaced | 22561 to 22564 | 16 | 0 |

HEAD totals: 278,826 records committed, 0 failed, 0 dropped, 4,648 strikes written, 1,480 intents with holds, 9,041 `turnAhead` reads.

"Through `race-host.js`" means `connectRace` and `raceHost` in one process with cloned messages, not a real browser worker. The simulated clock charges each statement a fixed cost near its measured median (2.5 ms for a strike).

## 4. Mutants

| Mutant | `record-abort` | Older tests |
|---|---|---|
| the report's: `throw` becomes `continue` | 10 of 10 fail | all pass |
| a waiting record in the same message is kept | 10 fail | pass (not run: `mind-trees`, `mind-loop` result not read) |
| everything is committed, then refused (`late`) | 10 fail | all pass |
| `late`, and the test compares counts only before the write | **0 fail** | not run |
| a sighting's empty answer is accepted | 2 fail | all pass |
| a crash's empty answer is accepted | 1 fails | not run |
| a strike's empty answer is accepted | 3 fail | not run |
| a disproof's failed revision is accepted | 1 fails | not run |
| the untouched message is refused too | 10 fail | `mind-record` 12, `mind-holds` 3, `crash-source` 2 fail |

Older tests: `mind-record`, `mind-holds`, `mind-trees`, `mind-loop`, plus the new `crash-source`. So `record-abort` is the only guard of this line [run].

**Timing mutants [run]:** slow `turnAhead` 0.297 of a unit (limit 0.05), fails; slow `recordStrike` 0.400 (limit 0.1), fails, and the busy record too (0.561, limit 0.5); four statements slowed together, each named, fails; every third `recordStrike` slowed, **passes** (N2).

## 5. Fit with the mind's fixes
Head of `claude/relate-p1-mind`: `8152072fcfa2ae932cba4d9511e0f2741e962425`. The trial merge has no conflict. On the merge, run one at a time: record-abort 10, mind-record 17, mind-trees 24, mind-holds 22, minds-equal 32, mind-loop 23 pass; 0 fail [run].

**A statement that never writes** (Rising Wolf, rules 2, seed 1, unpaced). HEAD and the merge give the same failure counts:

| What never writes | Failed records | Recovers? |
|---|---|---|
| one sighted cell | 14 in a row, 8 observations dropped (0 at START, which lost it silently) | yes, once out of view |
| one crash | 4 | yes |
| one disproof | 5 through the worker, 1 on the page | yes |
| every sighting (`sawSnow` always empty) | 2,071 failed, 62 committed; longest run of one rider 232 | no, not while cells stay in view |
| every disproof, with false tips planted at 40 stations | 1,108 failed, 593 committed; longest run 14 | in between |

No single record is refused for ever: each is let go after its fourth refusal. In the fourth row new records keep bringing the same fault. START with `sawSnow` throwing gives the same figures to the digit (2,071, 62, 1,480 dropped), so an empty answer now counts as an error always did [run]. I graded this a note for that reason. If you read "refused for ever" as covering a wholly broken statement, it is yours to raise.

## 6. Timing and declared costs
**Shares of the unit [run].** Unit 86 to 93 ms idle, 91 to 183 ms loaded; 30 runs each:

| | Idle | Loaded | Limit / slowest |
|---|---|---|---|
| usual record | .032-.035 | .021-.036 | 2.8 |
| busy record | .179-.192 | .122-.227 | 2.2 |
| `recordStrike` | .031-.032 | .019-.036 | 2.8 |
| `turnAhead` | .016-.018 | .011-.018 | 2.7 |
| every other statement | up to .019 | up to .018 | 2.7 or more |

These agree with the report's ranges.

**Who reads a declared cost.** The field is `budgetMs` on a statement. Nothing in `src/` reads it from a statement; the `budgetMs` in `minds.js` and `scheduler.js` is the frame budget, a different value [read]. Only tests read it, through `assertBudget`, and none does so for `recordStrike` or `turnAhead`. The scheduler and the page path count measured time.

**So a record with a strike is still sent on the page path.** With the simulated clock at 30, all 40 pairs have the same strikes and holds. With the real clock (Rising Wolf, rules 3, seeds 22561 to 22568, two runs each) heats do not repeat even on one commit. HEAD minus START was +1.75 ± 3.86 strikes a heat (28.8 and 30.6) and +0.12 ± 1.22 intents with holds; 0 failed or dropped [run].

**`turnAhead` at 2.** 48 heats (seeds 22561 to 22563, both courses and rules, both paths, both pacings) against HEAD: 47 identical at once. The other differed only because my simulated clock rounds differently after other heats in the process. In the same order HEAD gives the same heat, and with exact costs they agree [run]. **Recommendation: declare 2.** It changes no race, and the test's own median is 1.41 to 1.60 ms idle.

## 7. The whole [run]
- `format:check` clean; `build` and `offline` pass; the record message is in `dist/assets/relate/` and not in `Glacier-Rush.html`.
- `pnpm size`: all JS 578.6 of 581.6 KiB, entry 129.2.
- The full test run includes the silent-mind and replay-from-tape tests; all pass.
- Nothing pushed or posted; `git status --short` is empty; scratch copies removed. No held-out seed and no pursuit start raced.

## 8. Not verified
- Nothing in a browser or a real worker thread; no `pnpm perf` or `test:e2e`.
- Node 24, GitHub's runners, and coverage timings.
- The page path was raced on 10 and 4 seeds a cell, not 30.
- I did not repeat the fixer's 40 heats on tuning seeds or its per-heat timing table; my block covers the same claim on other seeds.
- The merge was tested, not raced against HEAD.

## 9. For the orchestrator
- Your message had me read the fixer's report before forming my own view, against `verify.md` step 1.
- S1 touches `src/rivals/intent.js` or `src/relate/minds.js`, which this fixer could not change. It fits the mind fixer.
- Decisions: `turnAhead` at 2 (I recommend yes), and whether to add a p95 limit (N2).
