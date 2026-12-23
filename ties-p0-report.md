# Report: ties between riders, first measurement (work 3, ties-p0)

## 1. Outcome
**Two ties pass the test, and they work best together.** (a) A rider shoves no crew-mate (`truce-shove`). (b) A rider who never shoves shoves back the last one who shoved it (`shove-back`, my own candidate). On top of the default mind, 5 courses, rules 2 and 3, unpaced and 30, seeds 1-100: shoves on mates 4.00 -> 0.01 a heat, 2.9 returned shoves from riders who gave none, falls -0.27 a heat [-0.46, -0.09]. Both hard marks hold in all 20 cells, against the mind and against the control.
**The grudge against the player (decision 20) fails in every form I raced.** Truce on blocks, feud, tow and seeding do not pass either.
Two limits: the truce saves falls because there are fewer shoves, not because mates are spared. And a crew list plus an array of shoves would give the same race.

## 2. What changed
BASE `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a`. Branch `claude/relate-ties-exp`, head `2188df9` (1976865, cb363c7, bf55d61, 61901c3, a51bdd0, 3a69a51, 2188df9), pushed. `git diff --stat BASE..HEAD`, all new files, nothing under `src/`:
```
scripts/relate/stand-in-ties.mjs | 383   the rules and the field that binds them
scripts/relate/ties-measures.mjs | 217   what happened between each pair
scripts/relate/ties-report.mjs   | 346   paired tables, marks, split field
scripts/relate/ties.mjs          | 214   the runner, one JSON line a heat
tests/stand-in-ties.test.js      | 238   11 tests
```

## 3. What I ran [run]
- `pnpm format:check` clean. `pnpm test` on an idle machine: 2014 tests, 2012 pass, 0 fail, 1 skipped, 1 known TODO. `pnpm build` and `pnpm offline` both exit 0.
- The control reproduces your table exactly in all 14 cells. Mind against control on Garden Wall, rules 2, unpaced gives your 1.063 [0.991, 1.136].
- With all arms off, base A equals v2 (no player) and v3 (average player), and base B equals the mind, by `frozenWatch`; one course, one seed each.
- Arms were raced at several commits, because I added arms as I went. At head I re-raced 180 heats of 9 arms: 0 differ.
- One bug found and fixed: with both truces on, a spared shove could come back. I dropped those rows and raced that arm again.

Base A = control plus ties, 7 courses x 2 rules x 100 seeds = 1,400 pairs an arm (I added Hidden Lake and Many Glacier, as you suggested). Base B = mind plus ties, 5 courses x 2 rules x 2 pacings x 100 = 2,000 pairs. Pooled intervals treat a seed as one cluster over its cells.

## 4. Findings

**Ground**, control, no player, 1,400 heats. Seconds and counts are for each pair present.

| Pair | Pairs a heat | s within 20 m | s in tow | s in shove reach | Shove / block / pass / tow chances | Shoves | Knockdowns |
|---|---|---|---|---|---|---|---|
| Mates | 5.46 | 20.1 | 8.1 | 2.20 | 1.92 / 3.30 / 1.73 / 1.38 | 0.67 | 0.09 |
| Listed rivals | 3.13 | 17.2 | 6.7 | 1.75 | 1.44 / 2.71 / 1.45 / 1.00 | 0.79 | 0.12 |
| All others (yardstick) | 19.4 | 18.1 | 7.3 | 1.93 | 1.61 / 2.89 / 1.56 / 1.08 | 0.82 | 0.11 |
| Rider and its last shover (from the shove on) | 13.3 | 7.7 | 3.6 | 1.20 | 1.18 / 1.04 / 0.74 / 0.39 | 0.78 | 0.23 |
| 06, 07, 12 with the player (average) | 2.32 | 14.2 | 4.5 | 1.03 | 0.32 / 1.40 / 0.50 / 0.47 | 0.14 | 0.01 |

- Listed rivals meet no more than strangers. At a shove chance on a rival the control already shoves 37% of the time.
- Control on the player, a heat: the three shove him 0.33 times and block him 1.43 s; the other rivals 0.72 times and 2.52 s. For each pair that is the same (0.14 and 0.15 shoves). I did not split the others by aggression.
- Episodes each arm would change a heat: truce-shove 3.8, truce-block 7.1, sham 4.2, feud-pass 8.2, shove-back 3.0, tow 1.8, feud-aside 1.2, feud-target 0.09; with a player: pass 0.71, wait 0.62, block 0.53, player-shove 0.00. Lake McDonald has the most for shoves and passes, Hidden Lake the fewest for most arms.

**Verdicts, base A** (on minus off a heat, 95%)

| Arm | What riders did | Falls | Overtakes, ratio | Time or place | Worst cell: falls; overtakes | Verdict |
|---|---|---|---|---|---|---|
| truce-shove | shoves on mates 3.67 -> 0.006, knockdowns 0.48 -> 0.003 | -0.40 [-0.54, -0.25] | 0.990 | finish -0.12 s [-0.20, -0.04] | 0.998; **0.941 Rising Wolf r2** | **passes** |
| sham | sham shoves 4.01 -> 0.008 | -0.35 [-0.45, -0.25] | 0.993 | -0.12 s | 1.039; 0.958 | reference |
| shove-back | returned shoves 0 -> 3.01 [2.86, 3.17] | +0.14 [0.04, 0.23], ratio 1.025 | 0.996 | none | **1.090 Lake McDonald r2 [1.03, 1.15]**, 1.062 Numa r2; 0.976 | **passes, but not alone** |
| both together | mates 0.006, returned 2.89 | -0.28 [-0.42, -0.14] | 0.993 | -0.08 s [-0.16, -0.01] | 1.027; 0.969 | **passes** |
| truce-block | blocks on mates 12.2 -> 5.4 s, but mates get 0.92 s less tow [-1.4, -0.4] | -0.01 [-0.19, 0.17] | 0.994 | spared mates -0.06 s [-0.16, 0.05] | **1.083 Logan r3**; 0.955 | does not |
| feud-pass | shoves on the target +0.33 on 4.94 [0.07, 0.60], knockdowns none | +0.03 [-0.12, 0.18] | 1.000 | -0.06 s | **1.067 Many Glacier r2**, **1.055 Logan r3**; 0.963 | does not: one shove in three heats |
| feud-seek (mine) | shoves on the target +0.13 [-0.03, 0.29] | -0.05 | 1.000 | none | 1.028; 0.985 | does not |
| feud-aside | tow the target gets -0.07 s [-0.22, 0.08] | +0.01 | 0.997 | none | **1.052 Logan r3**; 0.983 | does not |
| tow | mate's tow +0.41 s on 18.5; 0.29 tows completed | +0.05 | 0.997 | towed mate -0.09 s [-0.25, 0.07] | **1.052 Garden Wall r3**; 0.973 | does not |
| feud-target | 0.15 choices; rivals +0.00 | -0.03 | 1.000 | none | 1.004; 0.989 | dead (20 seeds, 2 courses) |
| player-block | blocks on you 1.43 -> 1.69 s [+0.16, +0.36] | -0.02 | 0.996 | you +0.17 s [0.00, 0.34] | **1.101 Numa r3**; 0.978 | does not: 0.26 s a heat |
| player-pass | shoves on you +0.04 [0.01, 0.07] | +0.01 | 1.002 | the three lose 0.14 s | **1.062, 1.058 Logan r2, r3**; 0.988 | does not |
| player-wait | blocks on you +0.08 s | -0.02 | 0.999 | none | 1.015; 0.990 | does not |
| player-seek (mine) | nothing | 0.00 | 1.002 | none | 1.021; 0.993 | does not |
| player-shove | 0 choices | 0 | 1.000 | none | 1.000; 1.000 | dead (20 seeds, 2 courses) |

- **Truce against sham.** Piste falls saved for each shove spared: 0.113 [0.083, 0.141] and 0.093 [0.067, 0.119]; difference [-0.012, 0.050]. The saving is on the piste: fork falls +0.02 [-0.06, 0.10].
- **Who pays (split field).** A rider with the truce loses 0.10 s [0.05, 0.16] and falls 0.03 more. In a whole field, riders with a shoving mate gain 0.17 s and fall 18% less. A rider with shove-back pays nothing: time -0.01 s [-0.06, 0.03], falls -0.015 [-0.03, 0.00].
- **Counting from 1.2 s, not 0.6.** Returned shoves 2.48, not 3.01; falls ratio 1.017.
- **Wider source (a crew-mate seen shoved), added to shove-back:** +0.33 shoves [0.14, 0.52], falls +0.04 [-0.01, 0.09]. It changes little, so nothing here needs the survey's cross-crew query.
- **Truce falling back to `settle`** instead of picking again: falls +0.08 [-0.03, 0.19], overtakes a km +0.24 [-0.02, 0.50]. No clear difference.
- **All player arms together, base A.** Average: shoves on you +0.04, blocks +0.24 s. Expert on `hard`: +0.02 (not clear), +0.20 s. Novice: +0.01 (not clear), +0.13 s. Time and place are not clear at any level. Cells outside the falls mark: 2, 4 and 5 of 14, all pooled ratios 0.99 to 1.01.

**Base B**

| Arm | Against the mind | At 30 alone | Hard marks against the control |
|---|---|---|---|
| truce-shove | mates 4.00 -> 0.006; falls -0.34 [-0.53, -0.16] | falls -0.32 [-0.51, -0.13] | falls 0.900, overtakes 0.991; no cell outside |
| shove-back | returned 2.98; falls +0.04 [-0.06, 0.13] | returned 2.99 | falls 0.968, overtakes 0.997; **3 cells outside: Numa r2 1.083 and 1.080, Lake McDonald r2 at 30, 1.0502** |
| both | mates 0.006; returned 2.95; falls -0.27 [-0.46, -0.09] | falls -0.28 [-0.47, -0.09] | falls 0.912 (worst 0.983), overtakes 0.992 (worst 0.972); **no cell outside** |
| player-seed (50 seeds) | shoves on you -0.001; blocks -0.01 s [-0.03, 0.01] | not split out | no cell outside |

The mind's own learned trees account for about 0.21 of the falls in the control comparison; use the first column for the ties.

**What a player would see.** Team-mates never shove each other; today it happens in 83% of heats and one knocks another down in 39%. The three Stillwater riders, who never shove, hit back about three times a heat, in 87% of heats.

**Fixed rule or graph**
- Truce: a crew list chooses the same. The graph adds only the path as the reason (me - crew - him).
- Shove-back: the last entry of an array chooses the same. The graph adds which shove, when and where. Claim no more for either.

**The build, both ties together**
1. **Rules**: new `src/rivals/ties.js`, and a `ties` field in `src/rivals/intent.js`. The two rules move over from the stand-in, applied when the rule decides. Tests: new `tests/ties.test.js`, `tests/intent.test.js`. Needs nothing first.
2. **Graph**: `src/relate/statements/feelings.js`, `statements/mind.js`, `statements/inspect.js`, `feelings.js`, `mind.js`, `inspect.js`. Keep `Crew` (the truce's reason). Remove `trust`, `wins`, `losses`. Tests: feelings, mind, inspect, relate-batches, race-client.
3. **Wiring**, after 1 and 2: `minds.js`, `think.js`, `record.js`, `race-host.js`, `statements/capture.js`, `scripts/relate/explore-capture.js` (the survey says it would drop `ties` silently; I did not check). Tests: mind-loop, mind-record, race-client, heat-capture, distribution.
4. **Measuring**: switches `truce` and `return` in `openMinds` and `compare.mjs`.
- *How long a tie lasts*: the truce, the whole heat. The return, until someone else who is no mate shoves the rider, or the heat ends. Neither needs renewing.
- *`feel()`*: I recommend removing its shove, block and stand-down when the ties land. I raced the ties only with `feel()` still on, so that removal needs its own on/off.
- *Decision 20*: `circuitFeelings().seed` in `feelings.js` is where `stance` and the difficulty would enter. At `easy` rider 04 is also marked rival, so test the difficulty and not only the stance. Do not build it yet (point 1 below).

Cypher. Both statements ran in a scratch script on one seeded mind, not in a heat:
```
// mind.spares, read once at opening
MATCH (me:Self)-[mine:CREW]->(c:Crew)<-[theirs:CREW]-(r:Rival)
RETURN r.id AS rider, 'truce' AS tie, [me.id, c.id, r.id] AS nodes, [type(mine), type(theirs)] AS links
ORDER BY rider
// mind.react, only the end changes; it already runs for each shove suffered
CREATE (r)-[b:BECAUSE]->(e:Cause {...as now...})-[h:HURT]->(me)
RETURN properties(e) AS event, r.id AS rider, f.mate AS mate, [r, e] AS nodes, [b, h] AS links
```
So the return needs no new statement: the write that records the shove gives back the tie. Asking the graph for the latest cause instead took a median 7.3 ms with 500 causes; do not do that. `mind.spares` took 0.08 ms. Return ids and not the `Self` node, which carries `lineLanes`. The survey's draft query runs but returned no row in my case, where the shover had no crew-mate in the field: it can never name the shover itself.

**What work 2 may change.** Truce: nothing, it is known at the start. Shove-back: it depends on when the shove is recorded; 1.2 s costs about a sixth of the returned shoves.

## 5. Not verified
- **"Survives at 30" does not test the recording delay of shove-back.** The stand-in counts a shove 0.6 s after it lands at any pacing. Only the 1.2 s arm, in base A, speaks to a slower device.
- Tuning seeds only; no held-out figure.
- shove-back was never raced with a player in the field. The scripted player never shoves, so a rival hitting a human back is not measured.
- Cut: `player-seed` at 50 seeds, not 100; split fields for tow and the feud arms; feud-pass with the wider source or at 1.2 s; base B for arms that failed in base A; all arms together (I raced the two that passed).
- No browser, no 4x device, no `pnpm size` or `perf` (no shipped code changed).

## 6. For the orchestrator
Readings I took: a mate who shoved is skipped and the last non-mate shover is the target; feud-aside holds its place for 3 s; tow leaves `shove`, `send` and `undercut` alone. Sham pairs, fixed before racing: 02-06, 07-11, 09-10, 09-11. Row files are in this machine's scratchpad only; the runner reproduces them.

For the maintainer:
1. **Decision 20 has no visible effect in any form tried.** The three are within shove reach of the player about a second each a heat, and the graph seed changed nothing. *Recommend: leave it unbuilt, and first measure shove-back against a player who shoves; rider 12 is one of the three.*
2. **Is a tie that a crew list and an array could decide enough for work 3?** *Recommend: yes, said plainly in the pull request; it passes your test on outcomes, and the graph supplies the reason.*
3. **Stillwater riders start to shove (cast aggression 0.20 to 0.45).** *Recommend: yes, only in return, and only together with the truce, since alone it misses the falls mark in 3 cells.* No new rivalries in the cast: listed rivals already meet as often as strangers, and the feud arms did little.
