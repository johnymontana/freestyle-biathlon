# Job: can a rider go after someone, so that it shows? Second measurement of work 3 (experimenter)

Read `common.md` first. You are an **experimenter**. Code was read at `40392ca`.

## 1. Purpose

1. Round 1 found that a grudge against the player shows nothing while it acts only when the rule has nothing better to do. The three are within shove reach of the player for about a second each a heat. More time in reach alone did not help: the rules were too mild.
2. So round 2 builds one move, the **pursuit**: a rider goes to its target, matches its speed, rides beside it for a few seconds, and shoves.
3. Find out what riders and a player would see of it, toward the player (P) and between rivals (F), and what it costs whom.
4. Do not claim that a graph decided anything in these heats: the stand-in is plain JavaScript. A count of pursuits, tactics or labels is no effect.
5. What the grudge may cost, and whether a tie that a list could decide is enough, stay with the maintainer.

Decision 20, the grudge against the player, is in `ties-p0.md`, section 3.

## 2. Fixed for this run

- **Start:** branch `claude/relate-ties-exp` at `40392caec79c816cc114ba3476deac900b2fb2c1` (**BASE**; check it). Commit there and push only there.
- **Files you may change**, in `scripts/relate/`: `stand-in-ties.mjs`, `ties.mjs`, `ties-measures.mjs`, `ties-report.mjs`.
- **Files you may add**, there: `stand-in-pursuit.mjs` (the move), `ties-picture.mjs`, `ties-p1.svg`, `ties-p1-forms.md` (section 7); and `tests/stand-in-pursuit.test.js`. No existing test changes.
- **Never:** change a file under `src/` or `docs/`; post on GitHub; open a pull request; push to another branch; use the skeptic's figures as a target.
- **Seeds:** build, look, tune and race on **1 to 100**. Then exactly one confirmation on **24221 to 24320** (section 7). Never 100001 or above. Mass starts only: a pursuit *start* first races seed + 100000.
- **Setting:** eight riders, `normal`, mass start; `logan-pass`, `rising-wolf`, `lake-mcdonald`, `garden-wall`, `numa-woods`; rules 2 and 3. The game races rules 3: always give it alone as well.
- **The pair** means round 1's arm `truce-shove+shove-back`. Every arm below is raced on top of it.

## 3. Read first, in this order

On the briefs branch: `common.md`; `ties-p0.md`; `ties-p0-report.md`; `ties-p0-skeptic-report.md` (it wins over the report). Background: `work3-survey.md`.

In the repository: the four `ties` files of section 2 and `tests/stand-in-ties.test.js`; in `src/rivals/`, `policy.js` (`rival`), `minded.js`, `tactics.js` and `follow.js`; `src/heat.js`; `src/race.js` (`shove`, `canShove`, `runIn`, `stop`); `players.mjs`, `split-field.mjs` and `frozen-policies.mjs` (`frozenWatch`) in `scripts/relate/`.

**What of `ties-p0.md` still holds:** section 2's cast table; section 3 (decisions 19 and 20, the scripted player, the director); section 4 on how a tie reaches a rider, bases A and B, pacing and the order of authority, except where "The mind and the pursuit" below replaces it; section 6, except its list of files. This brief replaces the rest.

**Base A** is the frozen control plus ties, no Relate; pacing makes no difference. **Base B** is the default mind plus ties. **The control** is arm `none` in base A. Listed rivals: 06-11, 07-08, 07-10, 09-12; crew-mates never count.

## 4. The pursuit

### How a stand-in can do it (read in the code)

- Every tick the policy asks its brain `due(rider, heat)`. When true, and the tick is not the rider's own decision, it calls `inputs(rider, view, heat)` **without a choice** and takes up what comes back. No random number is drawn on that path. So a stand-in can steer **every tick**. Round 1's `tieField` returns null there.
- `inputs` may set `aim` (`{ at }`, an offset from the middle of the piste, or `{ follow, offset }`), `tuck`, `boost`, `brake` and `shove`; no steering, jump, trick or speed.
- What still acts over your `aim`: the rider's own wobble, a gate it has noticed, the last 40 m before a fork, a range's last 28 m and, in base B, a hold round a learned tree. A fork has no aim.
- **Brake only by the tick.** One tick of brake takes about 1.3 m/s off a rider at 27 m/s (1.1 or less on the snow courses). Held for one ordinary decision (0.2 to 0.3 s) it takes 10 m/s or more.
- What you set stays until something else sets it. So if the tick that ends a pursuit has **no choice**, return the release `{ name: 'settle', inputs: { tuck: true, boost: false, brake: false } }`, or a brake can stay on. If it **has a choice**, end the pursuit and return what round 1's code returns for that choice: the policy has just reset the brake itself.
- In base B, call the mind's `due` exactly once a tick, and its `inputs` only when there is a choice or its own `due` was true. Return `mindDue || running`.
- On every decision with a choice, call `heard` with what the rider takes up, the pursuit's answer included. Else the observer keeps counting an ended block.

**The mind and the pursuit.** This replaces two rules of `ties-p0.md`, section 4: a pursuit answers without a choice, and it goes before the mind's own intent.

- A pursuit does not start on a decision where the mind's own answer is not null and is no shove or block.
- While one runs, ask the mind as above and drop its answer. Two answers end the pursuit and are taken up: `recover`, and any with `forks: false` (the mind declines a fork). On a tick without a choice lay their inputs over the release above.
- The mind may then book a move the rider did not make. Report the starts it prevented and the answers dropped.

### Words

`gap` = target's `race.d` less the rider's: positive when the target is ahead. Offsets are `race.lateral`. "Same snow" means the same `lineKey`. Metres, seconds, m/s.

### Clear snow

A place `d` is **clear** when it is on the piste, more than **120 m** before the next fork's `enter`, more than **120 m** before the next range (policy v3 decides its approach there; use it under both rule sets), and more than **40 m** before the finish.

**How much snow that is** (read, not raced). Metres clear outside every fork, of the whole length: Logan Pass 476 of 2,002; Rising Wolf 361 of 1,798; Lake McDonald 1,312 of 3,504; Garden Wall 752 of 2,498; Numa Woods 472 of 1,998. If neither rider takes a fork, 64% to 82% is clear.

The fast and safe lines take two of the three forks on every course; the show line takes all three on Garden Wall and Numa Woods. The average player takes a fork 3 times in 10, the novice never. So there rival and player are often on different snow, and only the snow outside every fork is left, mostly in stretches of 1.5 to 4 s. **So 10 or 15 s may often be impossible to spend, and those arms may race many of the same heats.** Report the seconds really spent for every budget, and how many pursuits end at the margin before a fork.

### Start

A pursuit can start only at the rider's own decision (a `choice` is given), when all of this is true:

1. The arm names a target for this rider, never a crew-mate, and time is left (section 5).
2. The rider and the target ski, stand and are on the ground, on the piste, with `|gap| <= 30`. The rider's `race.elapsed` is at least 5 (no shove is allowed before).
3. The rider's place, the place 40 m further on, and the target's place are all clear.
4. The choice is not `recover`, `ease` or `charge`, and `balance > 0.6`. Any other choice is overridden, a slingshot too.
5. No **known tree**: no `tree` event of this heat on the piste that this rider suffered, or that lay in its view when it happened (80 m ahead to 20 m behind, as `watch` does), with a place 0 to 60 m ahead and within 3 m across of the rider or the target. In base B an `avoid` hold on the piste (`mind.holds`, `line` -1) counts as such a tree by the same distances, for the start and for the end.
6. No **ice or tree well**: on courses with `course.snow`, `snow.sample(d + 18, x)` has `ice <= 0.5` and `well <= 0.25`, at the rider's offset and at the place beside the target, each with its own `d`.
7. No **traffic**: no third rider within 2.5 m along and 1.2 m across of the rider, or of the place beside the target.
8. At least 3 s since this rider's last pursuit ended.

**The place beside the target** is `target.lateral + side * 1.05`. `side` is the side the rider is on now (+1 when level). If that place is beyond 8.5 m from the middle or taken, use the other side. If both fail, do not start. Choose the side again only while `|gap| > 4`; if both fail then, keep the side.

### Each tick

Return the name `settle`, or `shove` on a tick that shoves, with **all** of `aim`, `tuck`, `boost`, `brake`:

- `aim: { at: place beside the target + 0.3 * target.race.v }`. `v` is its speed across, and 0.3 s is the lead.
- Wanted speed `w = target speed + clamp(0.8 * gap, -4, 6)`.
- `tuck`: on when speed `< w`, off when `>= w`.
- `boost`: goes on when speed `< w - 3` and there is boost; goes off when `>= w`.
- `brake`: goes on only when `gap < -3` and speed `> w + 2`; goes off as soon as speed `<= w`. Never with boost.

In the air the policy ignores this; the clock runs on.

**Shove.** The rider has been **beside** the target for 0.5 s in all in this pursuit; `race.canShove`; `race.shoveWait <= 0`; `balance > 0.6`; and `inReach(rider, heat, s)` for one side `s` **is the target**. Then add `shove: s` for that tick. This holds for every pursuer, also below aggression 0.5. The pursuit goes on after a shove; the next one waits for the game's own 2 s.

**Beside** means: same snow, both skiing, `|gap| < 2` and at most 1.2 m across. **Skiing** means phase `ski` and not down, as `skis()` in the stand-in; ticks in the air count.

### End

At the first of: time spent; the rider or the target is down, at a range, finished or on a fork; either place is no longer clear; the choice is `recover`, `ease` or `charge`; `balance < 0.45`; a known tree by rule 5; `|gap| > 40` for 1 s together; for earned pursuits, `T` seconds since the wrong. Also end it from `watch` when the policy no longer asks, as at a range. Log each pursuit: rider, target, kind (seed, listed, earned), start and end (tick, clock, place), why it ended, and its shoves.

**The budget** counts every tick from start to end, the approach and the air included, summed over the heat for each rider.

### What you may tune

Two constants, on **seeds 1 to 20 and in base A only**, before the real races: the start range (30 or 15 m) and the lead (0.3 or 0 s). Choose by seconds beside the player in P1 at 10 s, pooled. Then fix both for every arm and report them.

### Off must equal round 1: prove it first

Keep the pursuits in a list of their own, `PURSUITS`, not in `ARMS`: the ground observer asks every name in `ARMS`. With no pursuit in the arm, `due` returns the mind's own answer and `inputs` runs round 1's code. Then show, with a second checkout of BASE beside yours:

1. `raceTies` of BASE and of your head give the same `frozenWatch` digests (through `watch.each`; read `result` once, at the end) and the same row but for new fields. Five courses, rules 2 and 3. Base A: `none` and the pair; no player, `average`, `novice`; seeds 1 to 5. Base B: the pair, unpaced and 30, seeds 1 and 2. **Every heat must be equal** before you race anything. Print the count.
2. A pursuit arm with a budget of 0 equals the pair, digest for digest.
3. In the test file: 2 on one course and one seed; the same seed twice gives the same heat; each start, shove and end rule on a small hand-made scene.

## 5. The arms

"Off" for every arm is the pair, same player, same seeds. **Also** compare each with the control, `none`.

| Arm | Who goes after whom | Trigger | Time | Players |
| --- | --- | --- | --- | --- |
| **P1** | 06, 07 and 12 after the player | the cast's seed (`grudges`) | 5, 10 and 15 s a heat each | average, novice |
| **P2** | as P1, but one at a time | as P1; none of the three is pursuing, and of those that **could start** the rider is the nearest. It keeps its turn until its pursuit ends | 15 s each | average |
| **P3** | any rival after the player | the **player** shoved it | until T = 5 or 10 s after that shove | the shoving player, average and novice |
| **P1+P3** | both | both | 10 s of seed; T = 10 | the shoving player, average |
| **F1** | a rider after a listed rival | in range | 5 and 10 s a heat each | none; average at 10 s |
| **F2** | a rider after the last rider who shoved it and is no crew-mate | that shove | until T = 5 or 10 s after it | none; average at 10 s |

- **P2:** "could start" means start rules 1 to 3 and 5 to 8 and `balance > 0.6`, leaving out the choice, which exists only on a rider's own tick. Nearest is the smallest `|gap|`; on a tie, field order.
- **F1:** go through the listed rivals within 30 m, nearest first, and take the first for which every start rule holds. Both riders of a pair may pursue at once, each on its own budget.
- An earned pursuit may start 0.6 s after the shove lands (`TIES.delay`). `T` counts from the shove, so T = 5 leaves at most 4.4 s. **P3** uses the player's latest shove on this rider, whoever shoved it since. **F2** uses the last shove by a rider who is no crew-mate. A newer such shove by the same rider renews `T`, in a running pursuit too. One by another rider (F2) changes the target only when the running pursuit has ended.
- **P1+P3:** a start is earned if a shove by the player on this rider counts and is younger than `T`, else it is a seed. A seed pursuit in which the player shoves becomes earned when that shove counts, and stops using the seed's budget from that tick. Race the better `T` of P3 and of F2 also at `delay=1.2`. `delay` holds for the pair's shove-back too, so **their off is the pair at `delay=1.2`**, with the same player.
- P3 and F2 have no cap a heat. Report the longest chain of shoves between one pair. If F2 is outside a pooled hard mark at both `T`, race it once with a cap of 15 s a rider, named as a rescue.
- **Bases.** All arms in base A. In base B only the chosen forms (section 8).
- `delay`, `budget`, `for`, `one` fit `readArm`'s `@` settings. Add the kind of player to the row and to `keyOf`; an old row without it is a player who does not shove. In `ties-report.mjs`, add level, difficulty and kind of player to `cellOf` **and** to the loose key in `paired()`, or the off heats of one player overwrite another's. Test it with two players in one file.

**The shoving player.** No scripted player of `players.mjs` presses the shove keys. Build a wrapper in the runner round the drive of the entry `you`, after `setup.make()`. It runs the scripted drive first, unchanged. Then:

- For each side, keep how long someone has been in reach there (`inReach(rider, heat, side)` not null), reset when nobody is.
- When `race.canShove`, `race.shoveWait <= 0`, `balance > 0.6`, and one side's time is at least the level's `reaction`, add that side's `shoveKeys` for this tick. With both sides ready, take the nearer rider.
- It draws no random number and steers toward no one. Report its shoves a heat.

**P3 with the average player who never shoves must do nothing:** prove it by equal digests with the pair, five courses, rules 2 and 3, seeds 1 to 20. Race it no further.

**Redraw reference, for chosen forms only** (`@redraw`). When the first pursuit of the heat would start, every rider except the player draws one number from `rider.random` instead, and no pursuit ever starts. The skeptic's two redraws (no minds) lowered fork falls by 0.13 and 0.11 a heat for nothing.

## 6. The measures

One value a heat; then on minus off by seed. Pool as `pooled` in `ties-report.mjs` does: a seed counts once. Give a 95% interval with every difference (`estimate`). A **cell** is one course, one rule set, one pacing, one player.

**What riders did**

- **Seconds beside** (section 4), over the whole heat, pursuit or not, on and off. Also **seconds near**: same snow, both skiing, within 5 m along and 3 m across. For P arms: the sum over the pursuers named by the arm with the player. For F1: over listed pairs. For F2: over a rider and its last shover who is no crew-mate, from that shove on.
- **Shoves on the target**: `shove` events with that `actor` and `victim`. **Knockdowns**: `fall` events with cause `knockdown`, that `actor` and that `rider`. For the player, split them by 06, 07, 12 and the others. Apart from these, count `bump` events between the two and falls with cause `balance` that name one as `actor` and the other as `rider`: 1.05 m is close to contact at 0.9 m.
- **A returned shove** is a shove on X by a rider whom X shoved at most `T` seconds before, counted the same way in the off heat.
- **Share of heats with at least one** shove on the player, off and on.
- Pursuits and their seconds a heat, how they ended, the median time from start to beside.

**The price**

- Time, place and falls of the pursuer and of the target. Falls on the piste and on forks apart, always.
- **Whom to average.** P1, P2: all of 06, 07 and 12 in the field, pursuing or not. F1: every rider with a listed rival in the field. P3 and F2: **the first rider to start a pursuit, and its target**. The heats are the same until that tick, so this is fair. Any later group is chosen by what happened: say so if you give it. Give two labelled figures: the price **for each heat with a pursuit** (say how many heats that is), and the **mean over all heats**, where a heat without one counts 0. Refutation uses the second.
- For the player: time, place, falls; the **novice's falls** on their own.

**Hard marks**, in every cell and pooled: falls a heat at most 1.05 times, overtakes a km at least 0.95 times, **both** the off arm and the control. Use `judge()` in `marks.mjs`. Name every cell outside, worst first, with its interval: on 100 seeds a warning. Outside when pooled is a miss.

**Overtakes, split**

- **A swap**: an `overtake` between a pursuer and its target (either passing the other), from the start of a pursuit to 1 s after its end. All else is an **other** overtake.
- The off arm has no pursuits, so also give a count that means the same in both heats: all overtakes **except** those between pairs the arm could name (P: each named rider with the player; F1: listed pairs). For F2 no such list exists.
- Judge the overtakes mark on both counts. If only the first passes, say that swaps carry it.

**What a player would see.** The skeptic's definition, coded: when a `shove` is logged, the player is skiing, the event's `line` is the player's line, and `0 <= event.d - player.d <= 40` after that update. Leave out shoves the player gives or gets. Give the count a heat and the share of heats with at least one. **Count twice, off and on:** all shoves, and only those between **named pairs** (F1: listed rivals; F2: a rider on its last shover, no crew-mate). P has no second count: the player is in every such pair. Do the same for knockdown falls. For F also give seconds beside between named pairs in view, pursuit or not.

**Split field**, to see who pays. One P arm (P1 at 10 s, average) and one F arm (the F form you would choose, no player), base A, rules 3. `gridHalves` gives the halves. The pair stays on for **every** rider; only pursuits are switched by half, so `on` needs a second form. For each rider the arm names (F2: all riders), take the heat in which it could pursue less the other. Average the riders, then the seeds.

## 7. Refutation, and the confirmation

**Write this before any confirmation seed is raced.** Commit and push `scripts/relate/ties-p1-forms.md` with: at most **three** forms (exact arm string, players, bases, pacing), the commit of the code, the primary measure of each, and the table below filled in for those forms. Then race 24221 to 24320 once, on the five courses, each form with its pair and `none`, in this order: base B at 30, rules 3 (form and pair; `none` comes from base A); base A, rules 3; base A, rules 2. A P1 or P2 form and an F form ride with the average player, a P3 form with the shoving average. P forms ride with the novice too (P3: the shoving novice), base A, rules 3 only. If this does not fit the time kept for it, fix fewer forms. No code of the forms or measures changes after that commit. If you then find a fault, report the run as spoiled and race no more seeds.

| Claim the report may make | What refutes it |
| --- | --- |
| The three visibly go after the player | shoves on the player by them rise by less than 0.5 a heat, or the interval reaches 0, in rules 3 alone |
| A smaller budget is cheaper | the pursuers' loss of time at 5 s is not clearly less than at 15 s (paired by seed), or the seconds really spent do not differ |
| One at a time costs less than three | paired P2 less P1 at 15 s: the interval of the pursuers' mean time reaches 0 |
| A rival answers a player who shoves (P3) | returned shoves on the player rise by less than 0.5 a heat over the pair, or the interval reaches 0 |
| A shoved rider goes after its shover (F2) | shoves by a rider on its last shover (no crew-mate) within `T` of that shove do not rise clearly over the pair |
| The player is not harmed | **harmed**: the interval of the player's place, time or a novice's falls lies wholly above 0. **Not shown either way**: it holds 0 but reaches +0.2 place, +0.5 s or +0.1 falls |
| Rivalries show in an ordinary heat | seconds beside and shoves between the named pairs do not both rise clearly, or the share of heats in which the average player has a shove between a named pair in view does not |
| The hard marks hold | pooled falls ratio above 1.05, or overtakes ratio below 0.95, against the pair or the control, or a cell outside on both seed sets; say so for a form not explored under rules 2 |
| There is more racing (not for F2: it has no such list) | overtakes without the named pairs do not rise |
| It holds beside the mind | the primary measure in base B at 30, rules 3, does not rise clearly, or rises by less than half of base A's |
| An earned arm stands a slower mind | its rise at `delay=1.2` over the pair at `delay=1.2` is not clear |
| A falls gain or loss comes from the move | it lies mostly in forks, or the redraw reference shows as much. Without the redraw, do not make this claim |

Primary measures: P1 and P2, shoves on the player by the three; P3, returned shoves on the player; F1, shoves between listed rivals; F2, shoves on the last shover within `T`. "Clearly" means that the 95% interval leaves out 0. What passes only on tuning seeds is not confirmed.

## 8. Order of work, budget, and what to cut

**About six hours of racing in all.** Two claims to plan with: 2 s of wall time a heat with minds, four at once; and about 0.1 ms an update for silent minds (rules 3), so perhaps 0.15 to 0.25 s a base A heat. Time three heats of each base first, on all cores, and write the plan in heats and hours. **Stop exploring when only the time for step 9 is left:** what the confirmation needs at your speeds, and never less than two hours.

One arm, one player and one rule set on five courses and 100 seeds is 500 heats. "Off" below is `none` and the pair.

| Step | What | Heats |
| --- | --- | --- |
| 1 | Install; run `tests/stand-in-ties.test.js`; repeat the control on two cells of `ties-p0.md`'s table. Build. **Prove off equals round 1.** Push | 1,500 |
| 2 | Look at three heats event by event (Lake McDonald and Rising Wolf among them). Tune the two constants (rules 3) and fix them | 400 |
| 3 | Base A, rules 3. Average: off, P1 at 5, 10, 15, P2, F1 and F2 at 10. No player: off, F1 and F2 at both times. Shoving average: off, P3 at both times | 9,000 |
| 4 | Base A, rules 3. Novice: off, P1 at 5, 10, 15. Shoving novice: off, P3 at the better `T` | 4,000 |
| 5 | Base A, rules 2, one time for each group. Average: off, P1. Shoving average: off, P3. No player: off, F1, F2 | 5,000 |
| 6 | Base A, rules 3: two split fields (2,000); at `delay=1.2`, P3 and its pair (shoving average), F2 and its pair (no player), 2,000; P1+P3 (500; its off is in step 3) | 4,500 |
| 7 | **Base B** at 30, rules 3: the pair and at most three chosen forms, with the players of section 7, no novice | up to 2,500 |
| 8 | The graph part, on an idle machine | - |
| 9 | Forms file, push, confirmation. Picture, full checks of `common.md` on an idle machine, report | up to 12,500, of them 2,500 in base B |

In all 34,400 heats of base A and 5,000 of base B. Base B is about 2.8 hours at 2 s. The rest needs base A at about 0.33 s.

**Only if time is left, in this order:** redraw for the chosen forms; base B rules 2 at 30; P2 with the novice; expert on `hard`; base B unpaced.
**If the plan is too long, cut in this order:** P1 at 15 s with the novice; F1 and F2 at 5 s; the split field of the P arm; step 5 for F; P3 at 5 s; the third form. **Never cut:** the proof of step 1, the rule that forms are fixed before the fresh block, the control, rules 3 for every group, and, for a form you recommend, 100 seeds and (P) the novice's falls. Say what you cut.

## 9. The graph part

In a scratch script outside the checkout, on one seeded mind (`createMind`, `mindEngine`). Commit no Cypher.

**The question:** whom do I go after **now**? In: the riders in range (`$near`), the clock and `T`. Out: one target, and the path that made it the target, returned by the same query.

**Do not scan causes:** asking for the latest took a median 7.3 ms with 500 causes. So keep one current link for each rival, replaced when a cause is written. A draft, **not run**: correct it and say what you changed.

```
// when a cause is written: it becomes the only LAST of that rival.
MATCH (me:Self)-[:FEELS]->(r:Rival) WHERE r.id = $by
CALL (r) { MATCH (r)-[old:LAST]->() DELETE old }
CREATE (r)-[:BECAUSE]->(c:Cause {seq: $seq, kind: $kind, t: $t, d: $d}), (r)-[:LAST]->(c), (c)-[:HURT]->(me)

// the choice. $near is a list of { id, k }, k = 0 for the nearest
UNWIND $near AS n
MATCH (me:Self)-[f:FEELS]->(r:Rival)-[l:LAST]->(c:Cause)-[h:HURT]->(me)
WHERE r.id = n.id AND (c.kind = 'seed' OR c.t > $now - $T)
  AND NOT EXISTS { MATCH (me)-[:CREW]->(:Crew)<-[:CREW]-(r) }
WITH me, f, r, l, c, h, n.k AS k,
     CASE c.kind WHEN 'knockdown' THEN 0 WHEN 'shove' THEN 1 ELSE 2 END AS rank
ORDER BY rank, c.t DESC, k LIMIT 1
RETURN r.id AS target, c.kind AS why, c.seq AS seq, c.t AS at, [me.id, r.id, c.seq, me.id] AS nodes,
       [type(f), type(l), type(h)] AS links
```

- The cast's seed is a `Cause` of kind `seed`, for the player and for listed rivals. It is written at opening and is the first `LAST`. A later wrong replaces it; once that wrong is older than `T`, the seed must count again. The draft loses it. Solve that without a scan (for example with a second link, `SEED`), and test it.
- **The order:** rank, then the newest wrong, then the nearest. All seeds have the same `t`, so among seeds the nearest wins, as in F1. The raced arms use the nearest (F1) and the last shover (F2). Say that the rank of a knockdown was not raced.
- Predicates on row variables go in `WHERE`. Return ids, never the `Self` node: it carries the whole planned line.
- **Test:** on at least 1,000 random states, the answer equals that of a plain function over arrays with the same order. Include crew-mates, a wrong too old, a seed after a wrong, and nobody in range.
- **Measure:** 50, 200 and 500 causes, spread over seven rivals and all on one: median and 95th percentile of the choice and of the write, warm, idle machine, at least 200 calls. Give round 1's way (latest cause by scan) beside it.
- **Plan:** run the statement with `EXPLAIN ` before it. `execute` in `src/relate/execute.js` returns `.plan`. Say where it starts and whether any step reads all causes.
- **Then say plainly** what a plain list or map would do as well, and what it could not do in one lookup. If nothing, write so. Name one question of two or more links that a list needs a hand-written join for (not raced).

## 10. The picture

`scripts/relate/ties-picture.mjs` re-races one heat from its arguments and writes an SVG. Use the form you would choose, a tuning seed, rules 3, and a pursuit with at least one shove. Give its seconds beside and the median.

Top-down strip: metres along left to right, offset up and down, from 3 s before the pursuit to 3 s after. Target and each pursuer: a line with a dot and time every second; riders within 20 m as thin grey lines; each shove with its time and who shoved whom; the start, "beside" and the end; the piste's edges; course, seed, rules, form and commit in the title. It must read in black and white. Commit it; give its command.

## 11. The report

Your final message, as `common.md` says, with its six sections, but at most **16,000 characters**. Give every figure's seeds, rules, base and pacing. Add:

1. **Outcome** first: for P and for F, does it show, to whom, at what price, and is it confirmed.
2. **Table of what riders did**, one row an arm: seconds spent, seconds beside, shoves and knockdowns on the target, share of heats, off to on, with intervals.
3. **Table of the price**, one row an arm: pursuer, target, novice's falls, field falls (piste, fork), overtakes (all, swaps, without named pairs), pooled ratios against pair and control, worst cells. Rules 3 alone and both together.
4. **The price curve** for P1: seconds really spent, shoves on the player, share of heats, the pursuers' time and place. Then **two or three options for the maintainer**, one line each with figures, and your choice and why.
5. **Tuning against confirmation**: both figures, the forms commit, which claims were refuted.
6. **The split fields, the graph part, the picture's command.**
7. **Limits, stated and not solved:** a shove counts 0.6 s after it lands (once 1.2 s); the stand-in acts on every tick, so "at 30" slows only the mind beside it, not one that must choose the target itself; no device's delays; no browser; scripted players are not people; known trees are those struck in view (base B: the mind's too).
8. **Not verified**, and what you cut.
9. **For the orchestrator:** readings you took, faults of this brief, and at most three questions for the maintainer, among them the two of section 1, point 5.

If nothing shows, or every form costs too much, say so in the first line: that is a full result.
