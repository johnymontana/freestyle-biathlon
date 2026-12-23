# Two Medicine, rules 3: why the mind's field falls more

## Answer

**The extra falls are mostly chance, landing on a real fault in the baked line.** No intent makes a rider fall more in the shortcut.

- **The fault.** The baked line runs 2.0 m off the middle of the last shortcut, and balance drains past 2.2 m. A rider whose fixed lane offset for the last leg is over about 1.2 m on that side falls more often than not, in either field.
- **The trigger.** The mind changes one tactic, usually long before the shortcut. Rider timings shift, so riders use a different number of random draws, and some draw a different last-leg lane. Under rules 3, seeds 1–100, more bad lanes came up for the mind. Under rules 2 it went the other way.
- **The repeats.** A fallen rider stands up where it fell and aims at the same bad offset. The control does the same.

Commit 53fa118. The checkout is unchanged. Scripts are in `/tmp/work` on my machine. Later runs replay each mind heat from its logged intents; every replay matched the live fall count.

## 1. Totals

[run: `compare.mjs --courses two-medicine --seeds 100 --rules 3`; `totals.mjs`]

| | control v3 | mind |
|---|---|---|
| falls | 719 | 766 (you had 769) |
| balance / knockdown | 311 / 408 | 357 / 409 |
| in last shortcut | 272 | 319 |
| elsewhere | 447 | 447 |
| riders entering | 755 | 755 |
| riders who fell there | 63 | 70 |
| repeats there | 209 | 249 |

- All 47 extra falls are in the shortcut: 7 first falls and 40 repeats. 46 are balance falls.
- At 30 fps it is 719 against 769 [run].
- 75 of the 100 heats end identically. In the shortcut the mind has more falls in 9 heats and fewer in 2.
- The mind's only intents here were respect (789) and grudge (407). There were **no** recover, held, map or piste intents.
- The course has no snow model and no trees in its lattice, so tree learning cannot matter.

## 2. What starts the first fall

Last-leg lane offset towards the line's side, against falling [run: `entr.mjs`, rules 3]:

| lane offset | control: fell / entered | mind: fell / entered |
|---|---|---|
| under 0.8 m | 9 / 569 | 8 / 562 |
| 0.8 to 1.2 m | 7 / 104 | 12 / 106 |
| over 1.2 m | 47 / 82 | 50 / 87 |

**Traced extra falls** [run: `trace.mjs`, `div.mjs`]. The rider's aim is line + lane + wobble. The line is +2.0 m in all of them, though seed 98's "show" line returns to 0 for part of the way.

| seed, rider | lane: control → mind | distance from middle at first fall | first difference in the heat |
|---|---|---|---|
| 3, 11 | 0.00 → 1.31 | 3.4 m | t 58.5 s, rider-10: settle, respect |
| 29, 10 | −0.93 → 1.35 | 3.5 m | t 20.2 s, rider-02: settle, respect |
| 44, 05 | −0.49 → 1.17 | 3.3 m | t 15.8 s, rider-09: settle, respect |
| 58, 05 | −1.55 → 1.50 | 3.4 m | t 53.1 s, rider-08: draft, respect |
| 81, 10 | 0.79 → 1.38 | 4.0 m | t 43.4 s, rider-02: settle, respect |
| 83, 08 | −0.11 → 1.54 | 3.7 m | t 15.8 s, rider-10: settle, respect |
| 91, 10 | 0.00 → 1.18 | 3.9 m | t 21.7 s, rider-09: settle, respect |
| 98, 07 | −0.40 → 1.21 | 3.7 m | t 18.8 s, rider-09: settle, respect |

- **All eight are "the field arriving differently because of something much earlier".** The gap is 37 to 81 s.
- **The pattern is the same each time.** The rider enters near the middle, drifts to its aim, is pulled back by the first gate, then drifts out again. It sits at 3 to 4 m and loses all its balance before the kicker at 2229 m.
- **Contact is not the main cause.** 14 of the mind's 70 fallers, and 11 of the control's 63, had a bump or shove in the shortcut before their first fall. In the table, 44 was bumped, 81 was shoved, and 58 came in with balance at 0.77. Their aims were already past the strip.
- **Source of the first intent.** It is `feel()` in `think.js`, reading the feelings in `mind.turn`, decided 12 ticks earlier. "Settle, respect" is the veto on attacking a teammate. It replaced a block or shove the rule would have made.
- **One exception.** Seed 1, rider-05 has the same lane in both arms. In the mind heat another rider shoved it down at 2364 m. That follows a grudge block at 1878 m, on the last leg.

**Where the 47 come from** [run: `misc.mjs`]:

| riders | control falls | mind falls |
|---|---|---|
| last-leg lane or line redrawn (57) | 13 | 54 |
| same lane and line (691) | 257 | 262 |
| entered in only one arm (14) | 2 | 3 |

**Do late intents matter?** I dropped every intent a rider took after the second range. Shortcut falls went from 319 to 317 [run: `exp.mjs cut`]. So intents near the shortcut explain about 2 of the 47.

**Is it chance?** I ran the control with no mind and forced fresh last-leg draws [run: `redraw.mjs`]:

| | shortcut falls |
|---|---|
| control as raced | 272 |
| control, same riders redrawn as the mind redrew (40 variants) | mean 292, sd 15 |
| control, all riders redrawn (12 variants) | mean 330, sd 36 |
| mind | 319 |

- The control's 272 is a lucky draw: only 1 of 12 full redraws was that low.
- The mind's 319 is ordinary for a full redraw and high for the smaller one (3 of 40 reached it). That is unlucky, not proof of an effect.
- Falls come in clumps of about 4.5 per fallen rider, so seven riders make the whole gap.

## 3. Repeats

- **Where it restarts.** It stands at the same sideways place, 3 to 4 m out, with balance 0.5. In the traces it does so after 0.5 s, because the ordinary `recover` tactic presses reset.
- **What it aims at.** Line + lane + wobble again. `recover` asks for an aim within 4 m of the middle, but `aimOf` in `policy.js` ignores every tactic's aim on a fork [read].
- **How fast it falls again.** Usually 0.8 to 1 s later, as the 0.8 s protection ends.
- **The mind is not worse at this.** A fall is followed by another 78.1% of the time for the mind and 76.8% for the control. Under rules 2 it is 78.2% and 80.1% [run].
- Your "42 of 49 had already fallen" is what this rate gives, not a separate effect.
- **Recovery intents change nothing here,** because none were issued.

## 4. Rules 2 against rules 3

- The rule sets differ only in the range and in leaps over animals [read]. Strip, drain, shoves and recovery are the same.
- Under rules 2, shortcut falls were 326 for the control and 307 for the mind. All falls were 786 and 766 [run].
- Control riders with a lane of 1 m or more fell at the same rate: 54 of 136 (rules 3) and 56 of 134 (rules 2).
- Among redrawn riders, lanes of 1 m or more went from 10 to 14 under rules 3, and from 21 to 15 under rules 2. The sign follows the draws.
- I found nothing in rules 3 that causes an excess.

## 5. Hidden Lake's first shortcut

The strip width, the 2.0 m offset (mirrored) and the speed (about 33 m/s) are the same. **It is shorter, so balance lasts.**

| riders with lane ≥ 1 m on the line's side, fast or safe line | Two Medicine | Hidden Lake |
|---|---|---|
| shortcut length | 343 m | 210 m |
| entry to gates and kicker | 62, 124, 170 m | 38, 76, 105 m |
| time on snow before the kicker | 3.9 s | 2.7 s |
| balance drained before the kicker | 0.93 | 0.32 (highest total 0.94) |

- Riders do not drain in the air, and little snow is left after the landing.
- The control had 0 falls in 168 entries [run]. Only 20 riders are in the Hidden Lake column.

## 6. Smallest changes

All are experiments in scratch copies: rules 3, seeds 1–100 [run: `exp.mjs`]. The table shows shortcut falls, with all falls in brackets:

| change | control | mind |
|---|---|---|
| none | 272 (719) | 319 (766) |
| mind: hold within 1 m of the middle for the whole shortcut | unchanged | 2 (447) |
| mind: the same hold only after a fall there | unchanged | 75 (529) |
| baked line on the middle of shortcuts | 3 (451) | 2 (447) |
| policy: aim kept within 1.7 m on shortcuts | 3 (445) | 2 (441) |

- **(a) First fall, in the line: my recommendation.** Lanes −2, 0 and +2 cost exactly the same in the shortcut [run: `plan.mjs`]. The planner enters at +2 and has no reason to move. The lattice counts risk only past 2.2 m, so +2 looks safe.
  - A risk margin alone moves the "safe" and "show" lines to the middle, but not "fast", which ignores risk.
  - "Fast" also needs a small cost for riding off the middle. With both, all three lines ran on the middle.
  - This changes the control's results too, and needs new lines, packs and golden heats. The frozen policy code stays as it is.
- **(a) and (b), in the mind.** A band hold from entry to exit stops both. A hold only after a fall stops the repeats (75 falls, 72 riders) but not the first falls. Neither changes the control. The mind would then beat the control only by avoiding a line fault, so read that gain with care.
- **In the policy.** It would take a limit on line + lane + wobble inside shortcuts, or letting `recover` steer there. v2 and v3 are frozen, so this is not proposed.

**For the outcome mark:** while the line stays as it is, redrawing all lanes moves this shortcut's total by about 36 falls per 100 heats. That is about 5% of all falls, as large as the 1.05 limit's margin. Over 400 heats it should be about half that share [estimate].

## Not verified

- Whether the mind has a small real effect here. The data allow one, and more seeds would be needed.
- The line change on any other course, or its effect on overtakes and race quality.
- The holds in a live mind. The experiments added a hold to replayed intents, and a live mind would decide with different timing.
- Everything the mind disturbs upstream. The redraw test changes only the last-leg draws. An earlier test with small sideways pushes barely changed the heats, so I discarded it.
- Whether slope matters at Hidden Lake, Hidden Lake with minds, and its second shortcut.
- The 30 fps falls by place.