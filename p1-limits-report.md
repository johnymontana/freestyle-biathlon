# Report: p1-limits (G3, G4, G5 first point)

## 1. Outcome
- No measured race result changed: 40 heats of the default mind have identical events, intents and finish times before and after [run].
- Three findings given: G3 and G4 fixed. G5 is shown wrong as a fault: the code already does what the comment says. The missing test behind it is added.
- G3 went further than the review. The check caught only strikes and a sighting's revision; a sighting, crash or disproof that wrote nothing was committed as complete. That needed a small change in `src/relate/record.js`.
- Full `pnpm test` on the final head: 2019 tests, 2017 pass, 0 fail, 1 skipped, 1 known TODO (relatedb/relate#2165), 20 min [run].
- For you: `mind.turnAhead` keeps its declared 1 ms at the median in most heats, not at p95 or with a heavy memory. I left it at 1 (section 4).

## 2. What changed
Branch `claude/relate-p1-limits`. BASE 53fa118. START 2cc5fa3 (merge of aeed851, clean). Head 4f48fb25617ab3714c3766a983dbc26ae2383dc4, pushed.

| Commit | Finding | Content |
|---|---|---|
| 84da32d | G3 | new `tests/record-abort.test.js` |
| 2dbc24d | G3 | `src/relate/record.js`, five more cases |
| 6d9d586 | G5 | new `tests/crash-source.test.js` |
| 4f48fb2 | G4 | new `tests/timing/record.test.js`; `recordStrike` declares 4 ms in `holds.js` |

START..HEAD: 5 files, +422 -6. Nothing under `tests/fixtures` or `src/assets` against BASE. No existing test changed.

## 3. Checks (Node 22.24, 4 cores) [run]
- Before the last push: the seven listed test files plus my two, 151 pass, 0 fail. Timing files: 3 pass, 0 fail, with `node --test --experimental-test-isolation=none tests/timing/*.test.js`, because Node 22 refuses the script's flag. `format:check` clean.
- `pnpm build`, `pnpm offline`, `pnpm size` pass. All JS: 578.8 KiB at START, 578.6 at head, budget 581.6. Entry JS 129.2, unchanged.
- `tests/race-client.test.js` did not fail in the full run.

New files alone, for the shard table:

| File | Plain | Coverage |
|---|---|---|
| `record-abort.test.js` | 4.6 s | 5.5 s |
| `crash-source.test.js` | 2.5 s | 3.2 s |
| `timing/record.test.js` | **9.3 s** | not in coverage |

Only the last passes 5 s; the join fixer should add its entry.

## 4. Findings

| Id | Grade | Reproduced? | Result |
|---|---|---|---|
| G3 | should fix | yes | fixed, 84da32d and 2dbc24d |
| G4 | should fix | yes, both statements | fixed, 4f48fb2 |
| G5, first point | note | the mutation yes, the fault no | shown wrong; test added, 6d9d586 |

### G3
**Test.** One statement inside `recordTurn` answers `[]` without running. The test expects a rejection, the same node and relationship counts and the same contents. An earlier waiting record is in the same message and must go too. Then the untouched message must commit.

**Mutant** (`throw` replaced by `continue`), on the five cases of 84da32d: `# pass 0 # fail 5`, each `Missing expected rejection.` Unchanged code: 5 pass.

**The gap.** With five more cases, the code before 2dbc24d gave `# pass 5 # fail 5`: sighting (`sawSnow`, `recordSnow`), crash, the revision after a crash, the revision after a disproof. Causes: `[]` from a sighting is truthy, and `crashed` and `disprove` answer `false` both for "nothing to change" and for "the revision wrote nothing". They now answer null for a failed write. After the fix: 10 pass.

I know of no input that makes the real engine answer these with no row, so this is protection, not a repair of something seen in heats.

**Still unseen by the check:** `mind.witness`, `mind.intends`, `mind.report` and `map.reprice` return no rows by design. For the reactions (`cleanPass`, `react`, `defendMate`) and `mind.absent`, no row is a legitimate answer. Catching the first four needs a `RETURN` in each statement. I left that open.

### G4
**In heats** [run]: Rising Wolf, rules 3, unpaced, seeds 1 to 3, each raced three times. Median / p95 in ms, range over the seeds:

| | Samples per seed | Idle | Beside three heats |
|---|---|---|---|
| `mind.turn` | 8229-8355 | 0.28-0.36 / 0.52-0.66 | 0.32-0.35 / 0.63-0.64 |
| `mind.turnAhead` | 51-147 | 0.70-0.86 / 0.99-1.33 | 0.53-0.94 / 1.41-2.68 |
| `mind.recordStrike` | 39-108 | 2.08-2.39 / 2.89-3.44 | 2.23-2.74 / 3.13-4.76 |
| whole record | 2508-2724 | 1.38-1.78 / 3.25-3.72 | 1.71-1.92 / 4.37-6.14 |

**The test** uses the calibration unit, as `timing/payoff.test.js` does, and runs in the serial timing folder. It times 160 of each on eight fresh minds with 20 to 40 known strikes, which is deliberately heavy: riders ended six Rising Wolf heats with 0 to 7. A usual record is two sightings with a revision. A busy record is everything at once.

Medians over 38 runs, 20 idle and 18 beside three heats; the unit was 64 to 118 ms:

| | ms idle | ms loaded | Units idle | Units loaded | Limit |
|---|---|---|---|---|---|
| usual record | 2.35-3.24 | 2.35-3.28 | .026-.041 | .027-.041 | 1/10 |
| busy record | 13.3-18.3 | 13.7-20.4 | .145-.222 | .174-.233 | 1/2 |
| `recordStrike` | 2.25-3.13 | 2.19-3.22 | .024-.036 | .027-.036 | 1/10 |
| `turnAhead` | 1.25-1.81 | 1.28-1.97 | .014-.022 | .015-.022 | 1/20 |
| `cleanPass` | 1.14-1.59 | 1.15-1.65 | .012-.020 | .013-.018 | 1/20 |
| `defendMate` | 1.28-1.77 | 1.26-1.83 | .014-.022 | .015-.020 | 1/20 |
| `crashed` | 0.92-1.29 | 0.92-1.32 | .010-.016 | .011-.015 | 1/20 |
| `reviseLocal` | 1.07-1.49 | 1.06-1.53 | .012-.019 | .013-.017 | 1/20 |

`witness`, `react`, `reviseSeen`, `sawSnow`, `report` and `intends` are also held to 1/20. Limits are 2.1 to 2.8 times the slowest run, or more.

**Mutants:**
- Slow `turnAhead`: `median 19.172 ms, 0.2773 of a 69.1 ms unit, limit 0.05`, `# fail 1`.
- Slow `recordStrike`: `median 26.603 ms, 0.3948 of a 67.4 ms unit, limit 0.1`; the busy record also failed (0.5995, limit 0.5), `# fail 1`.
- `cleanPass`, `defendMate`, `crashed` and `reviseLocal` slowed together: each named as over its limit (0.24 to 0.38, limit 0.05).
- Unchanged code with the final limits: 10 of 10 idle, 10 of 10 beside three heats.

**`recordStrike` declares 4 ms.** Its median in single heats was 2.2 to 3.75 ms.

**`turnAhead` declares 1 ms, unchanged.**
- Single-heat medians were 0.66 to 0.93 ms in five of six heats and 1.31 ms in the sixth (rules 3, seed 3, 30 samples).
- Called back to back it takes 0.28 to 0.69 ms with 1 to 40 known strikes. In the test, between writes and with eight trunks in its window, it takes 1.25 to 1.97 ms.
- 1 ms is true as a usual median. 2 ms would be truthful for a heavy memory as well.

### G5, first point
The review lists this under "other changes no test caught": it describes a mutation. `sawSnow` and `recordSnow` both hold `CASE WHEN previous = 'crashed' THEN previous ELSE 'saw' END`, so no test of it can fail on BASE. There was no Cypher change to make, and no question about #2165.
- The new test passes on START (2 of 2). With `bl.source = 'saw'` in both statements it fails 2 of 2 (`+ 'saw' - 'crashed'`).
- **Who reads the source** [read]: what a mind publishes to the paddock (a low reading counts as evidence if its source is 'saw' or the belief is in doubt), the revision history (a change of source is a revision), and the inspect panel. The marker colours and the tip queries only ask whether it is 'told'. The reads behind riding decisions, `mind.turn` and `mind.turnAhead`, do not return it.

### Heats before and after [run]
Default mind, eight riders, normal difficulty, unpaced, Rising Wolf and Logan Pass, rules 2 and 3, seeds 1 to 10.
- START against the code with the G3 fix: 40 of 40 identical in events, intents and finish times. The later commits only add tests and the declared budget.
- START against the G5 mutant: also 40 of 40 identical. No rider saw again a patch it had crashed at; there were two such crashes in all.

## 5. Not verified
- Timings on GitHub's runners or on Node 24. The margin of about two is from this machine only.
- The timing test judges medians. A slowdown of fewer than half the calls passes it.
- Nothing in a browser; no `pnpm perf` or `pnpm test:e2e`.
- No paced heats were compared. I did not race the 22431 to 22460 block, a held-out seed or a pursuit start.
- The changed null answers on the path without a race worker were checked only by the existing tests.

## 6. For the orchestrator
- Decision: keep 1 ms for `turnAhead`, or declare 2.
- Decision: accept the `record.js` change. To drop it, revert 2dbc24d alone; 84da32d stands without it.
- A second verifier should look first at `crashed`, `disprove` and `perceive` in `record.js`: they now answer null where they answered false or carried on. `minds.js`, which another fixer is changing, reaches them through `applyRecord`.
