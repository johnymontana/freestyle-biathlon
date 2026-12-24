<!-- The mind verifier's short check of the mind's third round (tests only) and of the proposals for N2, N3 and N6. Received 2026-12-24 01:25 UTC. -->

**Verdict: PASS.** S1 and N1 are settled at `672cd206d337ce1bae72ea557e50babc5b2064a9`; no new finding in the tests. The N6 proposal needs two corrections. All [run] unless marked.

**1. Files.** Only `mind-measures.test.js` and `mind-record.test.js`, +54 -9.

**2. S1.** Five wrong ways to set `at`:

| Fault | "trees a rider knew" | 40-strike test |
|---|---|---|
| first by number (`there[0].t`) | fails | fails |
| last by number | fails | fails |
| latest time | fails | fails |
| time of the surest row | fails | fails |
| only a tree's first ten rows | passes (small case) | fails |

**3. N1.** Right code: 11 carried, 6 replaced, 25 dropped. The parent test always fails with its subtest.

| Fault in `dropOldest` | Fails |
|---|---|
| older overwrites newer | first subtest only |
| replaced one counted | second only |
| mine: intent takes the next record's time | first only |
| mine: every pass counted | second only (69) |
| mine: observations counted only with an intent | second only (17) |
| mine: intent never handed on | parent, before the subtests |

No replaced intent: cut to 2 or 3 rounds, the test fails with "no intent was replaced before it was written". True as reported.

**4. N7: close it.** All three statements are true: my idle medians reached 2.34 ms; `assertBudget` defaults to a factor of 6, so a declared 1 passes too; pinning repeats the constant. I see no meaningful test.

**5. Proposals.**
- **N2: right and complete.** Built in scratch: after two failed turns, `close()` adds the observations plus 1, on both paths, with and without a strike waiting. I did not try two different intents waiting; one in all is right, since the newest replaces the rest [read].
- **N3: right.** Built the test: one bad strike, a good intent of the same turn, both paths: 16 failed, 2 dropped, no `INTENDS`. One wording fix: "What is from a later turn is kept" contradicts the sentence before it, since later sightings are dropped. Write "A strike or intent from a later turn is kept."
- **N6: right place, reason half true.**
  - Refusing in `intend()` before the call is right, and so is not doing it in the Cypher: the old `INTENDS` is deleted first [read]. With it, both names throw and `intent.test.js` passes 47 of 47. I did not check that an earlier intent survives; no call is made, so it must [inferred].
  - `race.js` is not new to the worker. `record.js` already imports `learn.js`, which imports `rivals/learn.js`, and that imports `race.js`, `intent.js` and `tactics.js`. The built worker already loads the shared engine chunk.
  - New in the built worker: tactics, intent, holds and follow code, about 11.5 KB raw. All JS 579.0 to 579.3 of 581.6 KiB.
  - A small file for the list is still better: `record.js` says "import nothing of the game here".
  - Missing from the proposal: a refused name throws, so that record fails 16 times before it is let go, taking a good strike with it on a worker [read]. Acceptable for a programming error, but say so.

**6. Checks.** `format:check` clean. Alone, three times, all pass: `mind-measures` 14 tests, 2.2, 2.5, 2.5 s; `mind-record` 19 tests, 89.1, 90.8, 84.8 s. The fixer had 64 to 66 s for the latter; I did not time 692b383 here, so I cannot say whether it grew.

**Not verified:** full `pnpm test` at this commit; a browser. Checkout clean, scratch copies removed, nothing pushed or posted.
