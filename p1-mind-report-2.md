# p1-mind, second round: all six items done, one caveat on the full suite
Head: `claude/relate-p1-mind` at 692b38370597307ce50b17064e20afbfccf30058. I ran every figure below myself.

**Caveat.** `pnpm test` ran once, alone, at 66ead24: 2077 tests, 2074 pass, 1 FAIL, 1 skipped, 1 known TODO. The failure was mine: `tests/mind.test.js` counts a seeded mind's nodes, and item 2 makes `Tactic` 11 instead of 9. 692b383 changes that one number (still an exact count) and nothing else; the file now gives 15 pass, 0 fail. I did not repeat the 25-minute suite on 692b383.

| Item | Commit | Result |
|---|---|---|
| 1 merge of limits 4f48fb2 | e8769cd624e97af7433c3b21eef6943083fac8a6 | no conflict |
| 2 lost reports (S1) | 0670f5e0bdd109426b7450802db96f06b6255f5b, test count in 692b383 | fixed |
| 3 N4, N2 of limits | 68806dd499806da7d1ac2c4d2ed52cfd93ba3c13 | done |
| 4 `trunksIn` (S3 of G) | c21a56587293e342fa592013aca3d92204406fe8 | fixed |
| 5 N1, N2 of the mind check | 66ead24b7c640125ff93fb3c2d2d177aaade2f45 | done |
| 6 good strikes lost | no change | 0 |

**2.** I seeded `charge` and `ease`, because not reporting them would drop a real outcome and its scars. An intent still cannot name them. The new test in `tests/learn.test.js` writes a report for every tactic; at e8769cd it fails with the two missing.
- Reports lost, before -> after: rules 3, worker, 17 of 2,135 -> 0; rules 3, page, 13 of 932 -> 0; rules 2, none before or after.
- Two existing assertions held the fault and changed: the seeded names in `tests/intent.test.js` (nine -> those nine plus the two) and the count in `tests/mind.test.js` (9 -> 11).

**Same heats for items 2 to 4 together.** Rising Wolf, default mind, rules 2 and 3, unpaced and 30, e8769cd against 66ead24: worker 40 heats (seeds 22376-22385), page path on a simulated clock 20 heats (22386-22390). Events, intents, finishes with scores, and record counts are equal in 60 of 60.

**3.** `mind.turnAhead` declares 2 ms. Both statements have a p95 limit of 1/5 of a unit. Unchanged code passed 20 of 20 idle and 20 of 20 beside four busy processes, so your limit stands. A `recordStrike` slowed on every third call fails (0.236).

| Highest p95 share | idle | busy |
|---|---|---|
| recordStrike | 0.058 | 0.097 |
| turnAhead | 0.032 | 0.070 |

The busy figures are above the verifier's 0.079 and 0.065; the margin is still 2 or more.

**4.** A new statement without a limit, `measures.learnedStrikes` in `src/relate/statements/measures.js`, replaces the views and their bounds.
- The test puts 40 strikes on 12 trunks, 18 of them on one; at e8769cd it throws "more in the graph ... than one view shows".
- `trunksIn` gives the same result in all 60 heats above (1,411 trunks). `trunksKnown` and the other figures are computed from that and the events, both equal, so they are unchanged [inferred; I did not diff whole reports].
- Nothing in `src/` imports the file, and its name is not in `dist/` (unzipped .gz included) or `Glacier-Rush.html`.
- Three tests changed with it: the bounds tests went, since the bounds are gone; reading by distance now runs on a real graph; an unreadable graph still throws.

**5.** N1: the whole-heat test is kept. N2: a new test in `tests/mind-trees.test.js` checks that a turn keeps only the places of events it has yet to take in. It fails when the trimming line is removed.

**6.** Good strikes let go with an intent that cannot be written: **0** in the 40 worker heats (1,152 strikes), and 0 in the 20 page heats (589). No record failed and nothing was dropped in any of them.

**Checks at 66ead24.** Frozen policies against main c73508c: 911 heats on 14 courses, 0 differ. Silent mind = control 8 of 8, tapes without Relate 8 of 8 (22391-22392). Format, build and offline pass. All JS 579.0 of 581.6 KiB (578.9 at 8152072; I did not measure the bare merge). Fixtures and assets unchanged. The focused files ran inside the full suite, not as a separate run.

**Sentences for the docs fixer** (read on `claude/relate-p1-docs`). This round makes none untrue. From the first round:
- `CONTRIBUTING.md`, Rider minds: "A dropped record's intent passes on too, if the next record has none of its own." Incomplete: at most twelve times, then let go and counted as dropped, as a strike is.
- Same paragraph: "One that can never be written ... is let go after sixteen failing turns and counted as dropped once." Incomplete: with a worker, a good strike or intent of the same turn goes with it.
- Record 0060: "`scripts/relate/minds-runner.mjs` has the same defaults." It has none; they are `MIND` in `src/relate/minds.js`.
- Record 0060: "A list that rounds and merges places as the graph does races the same heats event for event." True, but it must now also judge view from where the rider was at the strike.
- Record 0060, 794 of 800 heats and the stand-in's effect figures: raced with the old view rule.

**Not verified.** Nothing in a browser or a real worker thread; no `pnpm perf`, e2e or coverage. Before and after heats on Rising Wolf only.

**For the join fixer.** Times alone: `timing/record` 10.1 s, `learn` 5.0 s, `mind-measures` 2.2 s; none of these, nor `mind-trees` and `minds-equal`, has an entry in `scripts/test-shards.mjs`.

**For the verifier, look first at:** the changed assertions in `intent`, `mind` and `mind-measures`; and the seeding with `payoffs` on, which I did not race. There `mind.rank` can now return rows for the two names; `learnedIntent` filters them by the contest's choices [read].
