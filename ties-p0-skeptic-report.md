# Skeptic's report: ties between riders (ties-p0)

## 1. Outcome
**Six claims: 2 hold, 4 hold with a caveat, none refuted outright. But two statements built on them fail: "what a player would see", and "leave decision 20 unbuilt".**
- **Build on:** the pair (no shove on a crew-mate; a rider who never shoves returns the shove) cuts falls on fresh seeds: -0.27 a heat [-0.42, -0.12], the report's own figure. No hard mark is missed at 30.
- **Do not claim:** an effect on Rising Wolf (none), on time or place (none), that a player sees it in most heats (about 1 in 3), or that the graph decides anything (a list gives the same heat).
- **Decision 20:** the mild rules raced do nothing, and the runs were large enough to show that. A stronger rule I tried in scratch raised shoves on the player from 0.30 to 2.00 a heat. The door is not closed.

## 2. What changed
Nothing. HEAD `40392ca`, BASE `53fa118`, `git status --short` empty, nothing pushed or posted. My scripts and rows are only in this machine's scratchpad.

## 3. Verdicts
All figures [run] unless marked. "Fresh" = seeds 23091-23190, 8 riders, normal, mass start. Five courses = Logan Pass, Rising Wolf, Lake McDonald, Garden Wall, Numa Woods. "No minds" = the ties on the frozen control. 95% bootstrap over seeds, 20,000 draws, start 20261223; a seed's cells are averaged first.

| # | Claim | Verdict | Report | Mine |
|---|---|---|---|---|
| 1 | The pair cuts falls on top of the mind | **holds with a caveat** | -0.27 [-0.46, -0.09], 30 and unpaced | fresh, 30, rules 2+3, 1,000 pairs: **-0.265 [-0.418, -0.117]**; on the piste -0.150 [-0.282, -0.022] |
| 2 | The pair keeps both hard marks | **holds at 30** | 20 of 20 cells | fresh, 10 of 10 cells at 30; pooled falls 0.900 [0.872, 0.928], overtakes 0.997 [0.984, 1.011] |
| 3 | A list would race the same heats; the graph gives the reason | **holds with a caveat** | stated, not tested | 16 heats with a real graph arm: 0 of 38,534 decisions differ |
| 4 | A grudge against the player shows nothing in any form raced | **holds with a caveat** | no effect | same for the five player rules together; a stronger form does show |
| 5 | A truce on blocks does not pass | **holds** | no gain | no gain; the riders it spares lose time |
| 6 | The truce saves falls through fewer shoves, not through who is spared | **holds with a caveat** | difference per shove [-0.012, 0.050] | 0.037 [0.001, 0.074] per net shove: could be partly who |

**What would have refuted each, written before racing**
- 1: an interval that reaches 0 or leaves out -0.27.
- 2: a pooled ratio outside a mark, or a cell outside on both seed sets.
- 3: any heat that differs.
- 4: a raced form giving +0.5 shoves on the player, +0.5 s blocked, 0.3 places or 1 s; or runs too small to see that.
- 5: a clear gain in the spared mates' time, place or falls.
- 6: an interval that leaves out 0. Mine does, by 0.001, on one of two ways of counting. Truce minus sham in all falls is -0.147 [-0.325, 0.028], so I call it open, not refuted.

### Claim 1: the pair
**What riders did, fresh, 30, off to on, a heat**
- Shoves on mates 4.06 to 0.002; knockdowns of mates 0.38 to 0.001.
- Returned shoves 0 to 2.97; these cause 0.11 knockdowns.
- All shoves 23.8 to 23.0. All knockdown falls -0.26 [-0.36, -0.16].

**What a table of results would show**
- Falls: yes, 5% fewer.
- Overtakes a km: -0.14 [-0.53, 0.26]. No.
- Mean finish: -0.01 s [-0.12, 0.11]. No.
- Place of the three Stillwater riders (05, 08, 12): 0.00 [-0.07, 0.06]. No.
- A scripted player's own time, place and falls (no minds, rules 3): no change. Place 0.00 [-0.12, 0.12] average, -0.03 [-0.09, 0.04] novice.

**What a player would see.** The report's "83% of heats" and "three times a heat" count the whole field. I counted shoves within 40 m ahead of a scripted player on the same snow (no minds, rules 3, 500 heats a cell):

| Player | Mates' shoves in view, off | Heats with one | Returned shoves in view, on | Heats with one |
|---|---|---|---|---|
| Average | 0.55 | 32% | 0.29 | 21% |
| Novice | 0.53 | 29% | 0.26 | 19% |

The first change is something that no longer happens, which a player is unlikely to notice [inferred]. The game puts up a shove message only when the player is one of the two riders [read, `src/heat.js:535`]. The visible part is a rider hitting back at the *player*: 0.21 a heat when the player shoves (2.76 shoves given), 0.20 for a novice.

**By course, mind, 30, fresh, on minus off**

| Course | Falls, rules 2 | Falls, rules 3 | Piste, pooled | Fork, pooled |
|---|---|---|---|---|
| Logan Pass | -0.52 [-0.87, -0.19] | -0.38 [-0.72, -0.06] | **-0.39 [-0.66, -0.13]** | -0.06 |
| Rising Wolf | -0.24 [-0.94, 0.45] | +0.47 [-0.10, 1.03] | **+0.16 [-0.30, 0.60]** | -0.05 |
| Lake McDonald | -0.35 [-0.89, 0.17] | -0.56 [-1.09, -0.07] | +0.02 [-0.17, 0.21] | **-0.47 [-0.94, -0.04]** |
| Garden Wall | -0.32 [-0.67, 0.03] | +0.02 [-0.38, 0.42] | -0.15 [-0.45, 0.16] | -0.01 |
| Numa Woods | -0.41 [-0.71, -0.12] | -0.36 [-0.60, -0.13] | **-0.40 [-0.62, -0.18]** | +0.01 |

- Logan Pass alone: holds. Rising Wolf alone: does not show. The two pooled: -0.17 [-0.46, 0.11], could not tell.
- Rules 3 alone, which the game races: -0.16 [-0.34, 0.02], not clear on its own.
- Seed halves: -0.38 [-0.63, -0.14] and -0.15 [-0.33, 0.02], same sign. Without the three best seeds: -0.20.
- **Once forks are fixed:** expect the piste figure, about -0.15 to -0.3 a heat, mostly from Logan Pass and Numa Woods [inferred]. The fork part on my seeds is chance (section 5).

**Who pays.** Split field, on half minus off half: falls +0.04 a rider [0.01, 0.08] (mind, rules 3, 30, 60 seeds) and +0.025 [0.003, 0.048] (no minds, both rules, 100 seeds). Time and place show no difference. This agrees with the report.

**shove-back is not "returns the last shove".** It is a standing licence against that rider for the rest of the heat. Of 1,317 returned shoves (no minds, rules 3), 11% were a second or later answer to the same shove, and 14% came more than 10 s after it. The report states the duration, but its headline does not.

### Claim 3: list or graph
- **Nothing raced in the experiment used a graph for a tie.** Both arms are a crew field and an array in JavaScript [read, `stand-in-ties.mjs`, `mates` and `lastOf`].
- I built the graph arm in scratch. The crew came from a `CREW` walk in each mind, and the last shover from its `Cause` nodes. A list got each shove at the tick the graph held it. Sixteen heats at 30 or unpaced, rules 2 or 3, all five courses: same crew, same shover at every decision, same events.
- The graph held a shove 0.08 to 0.22 s after it landed (heat medians; longest 0.27 s), against 0.6 s in the stand-in. No device delay is charged, so this says nothing about a slow phone.
- **What the graph adds is only the reason.** For the truce, a walk (me, crew, him) returns it, but once at opening, not when a shove is spared. For the return, the proposed `mind.react` hands back what it has just written; it walks to nothing. In both cases JavaScript picks the side and the moment, then attaches the stored reason [read in the report's drafts].

### Claim 4: the grudge against the player
- **Raced by the report:** block, close pass, wait, draw alongside, aimed shove, and a seed of 0.6 in the mind's graph. Players: average, plus novice, and expert on `hard`, for all rules together. The scripted player never shoves.
- **Where the script rides** (place of 8, no minds, rules 3):

| Player | 10% | 30% | 50% | 90% | Final | Wins |
|---|---|---|---|---|---|---|
| Average | 7.1 | 5.8 | 4.9 | 4.6 | 4.73 | 26% |
| Novice | 7.5 | 7.5 | 7.1 | 7.1 | 7.32 | 1% |

So the average script starts at the back, then rides mid-field. It wins more than the band for eight riders (12.5% to 20%, `docs/balance.md`). The novice trails all heat. I have no data on real people, so "like a person" is untested.

**All five player rules together, fresh, rules 3, 500 pairs a row**

| Setting | Shoves on the player by the three | Player's place | Player's time |
|---|---|---|---|
| Average | 0.30 to 0.35, +0.05 [0.00, 0.10] | +0.03 [-0.09, 0.15] | +0.04 s [-0.39, 0.45] |
| Average, started among the three | +0.05 [-0.01, 0.11] | -0.03 [-0.16, 0.11] | -0.18 s [-0.72, 0.37] |
| Novice | +0.04 [0.01, 0.08] | -0.01 [-0.06, 0.04] | +0.20 s [-0.09, 0.50] |

- These leave out every effect I had named as mattering, so the null is real **for these rules**. Seconds with one of the three close ahead of the average player: +0.03 [-0.16, 0.22].
- Starting among the three doubles the time in reach (2.2 to 4.7 s a heat, all three added) and changes nothing. **So time in reach is not the whole cause: the rules are too mild.** They act only where the ordinary rule had nothing better to do, or on its own passes and shoves.
- A player who shoves, with the pair on: shoves on the player by any rival go up by about 0.16 a heat (average) and 0.17 (novice). Place and time do not change.

**A form that is visible.** My own, one version, fixed before I saw a result, no minds, rules 3. Within 30 m of the player, for at most 15 s a heat, riders 06, 07 and 12 ride to the player's side (offset 1.05 m). Ahead of the player they drop tuck and boost, and brake if more than 3 m ahead; behind, they tuck and boost. They shove when in reach, rider 12 included. Never on a fork or within 120 m before one, nor at a range approach.

| Measure | Average player | Novice player |
|---|---|---|
| Shoves on the player by the three | 0.30 to 2.00 | 0.22 to 2.11 |
| Heats with at least one | 24% to 75% | 18% to 73% |
| Player's falls | +0.02 [-0.06, 0.10] | +0.18 [0.11, 0.24] |
| Player's place | 0.00 [-0.19, 0.19] | -0.09 [-0.17, 0.00] |
| **Cost to the three: time** | +1.26 s [1.00, 1.52] | +1.17 s [0.89, 1.46] |
| **Cost to the three: place** | +0.38 [0.27, 0.50] | +0.32 [0.22, 0.42] |
| Overtakes a km, field | +22% | +23% |

Total falls do not change. The extra overtakes are probably two riders swapping places side by side [inferred]; check that before counting them as racing. A smaller time budget is the obvious cheaper version; I did not race one.

### Claim 5: the other nulls
- I repeated only the strongest, `truce-block`. The report names no best cell, so I raced all ten (no minds, fresh).
- Falls -0.08 [-0.26, 0.09], and 0.01 [-0.16, 0.19] against redrawn heats. Overtakes 0.991.
- Riders 05 and 08, who only receive this truce, are **slower**: +0.21 s [0.03, 0.39]. That fits the brief's warning that a block also gives a tow. Rising Wolf rules 3 is at 1.055 for falls.
- Feuds, tow and the graph seed (`player-seed`): not repeated. `feud-pass` is "too small", not "nothing": its own interval, +0.33 [0.07, 0.60], leaves out zero.

## 4. Harness
No fault found that changes a claim. Checks that held:
- `git diff --stat`: five new files, nothing under `src/`.
- Control and default mind equal at BASE and HEAD: 6 of 6 heats in each of four settings.
- First difference: 12 on/off pairs, one of them with no action and no difference. In the other 11 the heats part at or just after the arm's first action. The off log is empty.
- The experiment's 11 tests: a rule I broke on purpose fails 2. On HEAD, that file's run exited with an error under a 100 s limit while races filled the machine, and my filter hid the cause. **So I have no clean pass of it.**
- My own counters equal the tool's on 1,000 of 1,000 control heats.
- Tuning seeds, 30, rules 2, falls against the brief's control table: shove-back alone 1.050 on Lake McDonald and 1.080 on Numa Woods, exactly the report's. The pair there: 0.98 and 0.92.

## 5. Simpler explanations
- **Chance.** Off heats with new draws from the arm's first action (two salts, no minds): falls on the piste +0.03 and +0.02, but **falls in forks -0.13 [-0.25, -0.02] and -0.11 [-0.25, 0.02]**. So my off arm was unlucky in forks, and every arm gained about 0.1 there for nothing. Against the redraws the pair still saves 0.275 falls [0.109, 0.436], all on the piste. The effect is not chance.
- **Fork trap.** Leaving out the 70 pairs with a rider who fell three times or more in forks: -0.20 [-0.34, -0.06].
- **shove-back alone costs falls:** +0.11 [-0.01, 0.22] fresh, +0.20 [0.03, 0.38] against redraws. The report's "only together" is right.
- **Fewer shoves.** The sham pairs save 0.25 falls on the piste, the truce 0.36, for about the same number of shoves fewer.

## 6. Hard marks at 30, fresh, worst first
- Pair, falls: Garden Wall r3 0.986 [0.879, 1.106]; Rising Wolf r3 0.943 [0.891, 1.000].
- Pair, overtakes: Logan Pass r3 0.966 [0.932, 0.999]; Garden Wall r2 0.978 [0.937, 1.020].
- The default mind alone, falls: Numa Woods r2 1.051 [1.004, 1.112], outside by less than one fall in 100 heats. The pair has 0.901 there.
- **Where the later tree-hold fixes could matter:** Rising Wolf first, because the pair against the mind there is already 1.04 [0.99, 1.10] under rules 3. Then Numa Woods r2 for the mind alone, and Logan Pass r3 overtakes.

## 7. The three questions for the maintainer
1. **"Leave decision 20 unbuilt": not supported.** The evidence supports "do not build these mild forms". The maintainer has already decided there should be a grudge, so the question is its price: *may three riders each give up about 1.2 s and a third of a place to go after the player, who is then shoved in about 3 heats of 4 instead of 1 in 4?* To answer, they need a clip or a play session, the novice's extra falls (+0.18), and one smaller budget. "First measure shove-back against a player who shoves" is now done: about 0.2 returned shoves a heat, too few to stand in for the grudge.
2. **"Is a tie that a list could decide enough?": a fair question, but its reason needs rewording.** "Passes your test on outcomes" is true for falls only. The maintainer should see that no graph decided anything, that the list gives the same heat, and that the reason is attached to the decision, not found by it. Whether that is enough is their judgement; the data cannot settle it.
3. **"Stillwater riders shove back, only with the truce": supported.** Say also that it lasts the whole heat, adds about 0.1 knockdowns a heat, and shows near the player in about 1 heat in 5.

## 8. Not checked
- The pair **unpaced on top of the mind**; the sham and redraws on top of the mind.
- Each player rule alone, `player-seed`, seconds of `block` as the report counts them, the expert player and `hard` difficulty.
- Feuds, tow, the 1.2 s delay, the wider source. No tuning repeat without minds.
- My visible grudge with minds, under rules 2, or tuned at all.
- The merged mind with the tree-hold fixes; pursuit starts; a browser; a slow device.
- Plan changes: I cut the tuning repeat without minds and three player cells for time. My first player runs had left the player out; I found it, kept those rows as no-player heats and raced them again.

## 9. For the orchestrator
**Wording I would accept**
- 1: "The two ties cut falls by about 5% (0.15 to 0.3 a heat), mostly on Logan Pass and Numa Woods; none shown on Rising Wolf; no change in time or place."
- 3: "A list makes the same choices. The graph stores and returns the reason."
- 4: "Rules that act only when a rider has nothing better to do leave no mark on the player."
- 6: "Most of the saving comes from fewer shoves; whether sparing mates adds to it is open."

**The one measurement worth most:** the pair on the final mind with fixed forks, Rising Wolf and Logan Pass, rules 3, at 30, 400 seeds.

**Seeds used up:** 23091-23190, all of them. Tuning: 1-100 on Lake McDonald and Numa Woods, rules 2; 1-16 or fewer elsewhere, for checks and timing.
