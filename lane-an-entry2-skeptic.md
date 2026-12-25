# Check of `an-entry2.md` (exp-entry-2)

**Verdict: holds in part.** Every headline figure repeats from my own script. The data are sound. What needs correcting is how far the figures reach:

1. **The run raced mass starts only, and the report never says so.** In the game's Circuit, Numa Woods is a Pursuit, Iceberg Lake a Sprint (15 s apart) and Hidden Lake a Show Off. The rule needs a rival within 80 m, so it depends on the start. The one course where it clearly works was not measured in its Circuit format. "Sends nobody at a start row" is also only shown for a mass start.
2. **R4 is passed by less than one fall.** Numa Woods, rules 2 unpaced: 289 falls against 276. The line is 289.8. One more fall in 100 heats and it fails.
3. **"Not falls" is not shown on Numa Woods.** The falls interval reaches above +5%.
4. **The gain is smaller under rules 3, which the game races.** The report pools it away: 0.64 places, not 1.08.

The recommendation stays a close call. These points weaken "build it" somewhat; they do not overturn it.

Figures are **[run]** unless marked. Work folder: `<scratch>/p1b/an-entry2-skeptic-work/`. I had my own numbers before listing the analyst's folder, and I did not open its scripts. Method: paired by seed, a t interval (`t`) beside a bootstrap of 20,000 draws with another seed. The two agree to about 0.015 on ratios. Positive falls and negative overtakes are costs. I raced nothing.

## Claims recomputed

| Claim | Analyst | Mine | Agree? |
|---|---|---|---|
| Seeds 1-100 once each, right block, same in every column | yes | 40 of 40 course-blocks | yes |
| `v2`, `mind`, `entry-clear` = `exp-entry-1` | 1,200 of 1,200 each | same, every field that run has | yes |
| Control = `exp-arms-1` (Logan Pass, Rising Wolf) | not checked | 800 of 800, every field | adds to it |
| Control unpaced = control at 30 | 1,000 of 1,000 | same | yes |
| `chase` = `mind` on Logan Pass, Rising Wolf | 800 of 800 | same; only `linedUpAt`, `asked`, `linedUp` left out | yes |
| Unfinished riders; late, skipped, missed or failed turns | 0 | 0 | yes |
| `chase` against control, falls, 20 cells | 0.879 to 1.047 | 0.879 to 1.047 | yes |
| `chase` against control, overtakes, 20 cells | 0.986 to 1.016 | same | yes |
| Closest cell: Numa Woods r2 unpaced, falls | 1.047 [0.926, 1.197] | 1.047 t [0.911, 1.183] | yes |
| same without seed 81 | 1.004 | 1.004 | yes |
| same cell, `mind` | 1.036 | 1.036 | yes |
| `clear` overtakes, Hidden Lake, four cells | 0.874, 0.875, 0.857, 0.849 | same; highest t limit 0.917 | yes |
| `clear` overtakes, Rising Wolf r2 unpaced, r3 unpaced, r3 at 30 | 0.928, 0.928, 0.942 | same; t [0.872, 0.983], [0.880, 0.976], [0.896, 0.989] | yes |
| `clear` overtakes, Numa Woods r2 unpaced | 0.941 | 0.941 t [0.908, 0.974] | yes |
| `chase` - `mind`, shortcuts (Numa / Iceberg / Hidden) | +2.33 / +0.61 / +0.35 | +2.33 t [2.18, 2.48] / +0.61 [0.50, 0.73] / +0.35 [0.26, 0.44] | yes |
| same, finish | -1.10 / -0.32 / -0.08 s | -1.10 t [-1.26, -0.93] / -0.32 [-0.44, -0.21] / -0.08 [-0.10, -0.06] | yes |
| same, overtakes/km (called null) | -0.03 / +0.03 / +0.04 | -0.03 t [-0.56, 0.49] / +0.03 [-0.34, 0.39] / +0.04 [-0.07, 0.15] | yes |
| same, falls (called null) | -0.04 / -0.10 / -0.01 | -0.04 t [-0.22, 0.15] / -0.10 [-0.30, 0.10] / -0.01 [-0.10, 0.07] | figures yes, reading see 3 |
| same, winning margin (called null) | +0.03 / -0.03 / -0.04 s | same | yes |
| `clear` - `mind`, overtakes/km, five courses | -1.12, -0.57, -3.72, -0.55, -2.20 | same; Logan Pass null, t [-1.55, 0.46] | yes |
| `clear` - `mind`, shortcuts, five courses | +2.97, +0.99, +2.23, +1.32, +1.24 | same, all clear | yes |
| `clear` - `mind`, falls, Numa / Iceberg / Logan (called null) | -0.07, -0.07, -0.23 | same, none clear | yes |
| `chase` - `clear`, Numa Woods: overtakes, lead changes, margin | +1.08, +0.77, -0.29 s | +1.08 t [0.64, 1.52], +0.77 [0.53, 1.02], -0.29 [-0.49, -0.08] | yes |
| Sent rider, Numa Woods | -2.78 s, -0.86 places, wins 6.4% to 17.1%, podium 31% to 47% | same; wins +10.7 points t [8.0, 13.4] | yes |
| Sent rider, Iceberg / Hidden | -0.99 s, -0.30 / -0.33 s, -0.19 | same | yes |
| Not sent, Numa Woods | +0.34 places, -0.43 s | same | yes |
| Leaders `clear` sent, wins `mind` / `clear` / `chase` | 49 / 63 / 35% | 50 / 63 / 35% (I count ties) | yes |
| Stuck riders | 6 of 1,424, 36 falls; `clear` 3 of 1,681, 26 | same | yes |
| All 20 cells pass at 400: `chase` | 0.52 / 0.36 | 0.53 / 0.35 | yes |
| same: `mind` | 0.82 / 0.57 | 0.82 / 0.58 | yes |
| Entrance rows on 8 of 14 courses, 3 mid-course | read from the brief | confirmed from the code | yes |

**Fields against the code.** They read as the report says. The control is policy v3 under rules 3, although the key says `v2`. The arms differ only in `entry`. `asked` counts rider and row pairs, `place` lets level riders share a place, `finishes` is each rider's finish time.

**Is `chase` a subset of `clear` while the heats match?** Yes, on a stronger check than the report's. In 1,906 heats the lists differ, and the first rider to differ is always one `clear` sent that `chase` never sent in that heat. 94 lists are equal.

## Why `chase` equals `mind` at a start row

The code explains it (`entrances()` in `stand-in.mjs`, `minds.js` line 80, `heat.js` line 41).

- These heats are mass starts: every delay is zero and all riders begin at the same distance.
- A rider is judged once, on its first turn inside the row, and the answer is kept. A rider thinks up to five times a second.
- Those first turns come very early. The riders `clear` sent were at 0 to 3 m (Hidden Lake), 2 to 6 m (Logan Pass) and 7 to 10 m (Rising Wolf).
- By then nobody is more than 2 m ahead of anyone in view, so all eight are refused for good. No row is given, so the heat is `mind`'s heat.
- It is a matter of timing, not of the course. A rider that falls behind at 50 m is not asked again.

## Wrong or overstated

1. **The reach of the result (lines 2, 3 and 10; section 7).** See 1 under "Missing". "At the other start rows I expect the same" is right for a mass start only.
2. **"Passes R4 as written" is thinner than it reads.** The deciding cell passes by less than one fall. Drawing 100 seeds again from these 100, `chase` passes R4's twelve cells in 0.43 of draws and `mind` in 0.61. The report gives chances for 400 seeds, not for the rule it says was passed. Only four of the twelve cells test the entrance, and those four share seeds.
3. **"It costs the others places, not falls" and "Falls: no cost in any cell".** The intervals hold zero, but they are too wide to say so on Numa Woods. Pooled, `chase` against `mind` runs from -8% to +5.6%. In rules 2 unpaced it reaches about +15%. Against the control the pooled ratio is 0.999 t [0.931, 1.067]. The right words are "no cost seen; a rise of 5% is not ruled out". For overtakes "no change" is fair: the limit is about 2%.
4. **The Numa Woods falls figure hides opposite signs.** In the shortcut and the 100 m after it, falls go up by 0.15 a heat, t [0.04, 0.26], in both blocks (+0.14 / +0.15). Beside the fork they go down by 0.13. The report gives the parts but not this sum. Part of it is only where riders are.
5. **"All are level" at a start row** is not exact. Places 1 to 8 appear there, so riders are apart by less than the 2 m margin.
6. **"I cannot say why" the others are faster.** Part of the reason is in the report's own table: 0.45 of the 5.72 riders not sent now enter the shortcut, and gain 2.24 s. That is about 0.18 of the 0.43 s. The other 0.25 s is unexplained.

## Missing

1. **The start format. This is the main gap.** `compare.mjs` passes no format, so every heat is a mass start. `src/formats.js` (`COURSE_FORMATS`) gives the Circuit's own format for each course **[read]**:

   | Course | Circuit format | What it means for `chase` |
   |---|---|---|
   | Numa Woods | Pursuit, delays up to 30 s | The field is spread early. Fewer may have a rival within 80 m at 690 m **[inferred]** |
   | Iceberg Lake | Sprint, 15 s apart | Often nobody within 80 m **[inferred]** |
   | Hidden Lake | Show Off, decided on score | Finish time and place are not the prize |
   | Logan Pass, Rising Wolf | Race, mass start | As measured: nothing |

   So on the three courses where the rule acts, the Circuit does not race what was measured. A Quick Run with a mass start does. In a Pursuit or Sprint the rule could also send riders at a start row, where a rider ahead has already gone. That is untested. A few heats per format would settle how often anyone is sent.
2. **The gain is smaller under rules 3**, the graded range the game uses for heats with rivals. Numa Woods, a sent rider:

   | | Rules 2 | Rules 3 | Difference |
   |---|---|---|---|
   | Places | -1.08 | -0.64 | 0.43 [0.17, 0.69] |
   | Wins, points | +13.9 | +7.6 | -6.3 [-11.5, -1.2] |
   | Seconds | -2.97 | -2.59 | not clear |

   Still clear of zero in rules 3, but "0.86 places" is a mix of the two.
3. **The stuck rider is mostly one rider.** Four of the six cases are `rider-05` (seeds 22 twice, 56, 81), who was sent about as often as the rest (101 of 912). The six are five rider and seed pairs, because seed 22 counts at both pacings. Five of the six were sent; one was not. They lose 3 to 19 s. That is a useful lead for tracing it. Six cases are few.
4. **Gains differ by rider.** On Numa Woods `rider-12` (-0.10 places) and `rider-08` (-0.27) gain little, `rider-11` gains 1.51. I looked at nine riders after the fact, so read it as a hint.
5. **Support the report could have used.** The first rider sent in a heat is the cleanest comparison, since nothing differs before it. On Numa Woods it gains 2.57 s t [2.20, 2.94] and 0.92 places [0.69, 1.15], and its wins go from 10.8% to 30.0%. So the headline gain is not an effect of selection. On Iceberg Lake only the first rider sent gains places (-0.39); later ones do not (-0.03 [-0.42, 0.36]).
6. **Support for "it comes from leaving the leader out".** On Numa Woods, where `clear` sent the leader (311 heats), `clear` loses 1.54 overtakes/km, t [-2.18, -0.89]. Where it did not (89 heats) it loses none: +0.35 [-0.54, 1.25]. Lead changes show the same. On Hidden Lake the leader is not the main story: `clear` already acts at the first row there.

No effect clear of zero in the main measures was left out. I found no difference that lives in one block only for `chase`, and no cost on one course hidden by a gain on another.

## How many intervals

The report prints about 760 intervals; about 30 are exactly zero. Around 37 of the rest would exclude zero by chance. 337 are starred, so the pattern is not chance, though many repeat the same heats. In the `chase` minus `mind` tables of section 3 it is 41 of about 130, where 6 or 7 would be chance. A strict correction over twelve pooled tests (three courses by shortcuts, finish, falls, overtakes) keeps all six shortcut and finish effects. The weak stars (shoves on Iceberg Lake, lead changes on Hidden Lake, range passes on Iceberg Lake) should not be leaned on. The report says some stars are luck but gives no count.

## Fresh seeds

None raced: the brief forbids it today. `chase` was designed after these same seeds failed two other rules, as the report says. In the earlier check a cost of `clear` on Rising Wolf did not repeat on twelve fresh seeds **[read, `an-entry-skeptic.md`]**. Nothing here has been seen on a fresh seed.

## Not verified

- How often `chase` sends anyone in a Pursuit, Sprint or Show Off, and what the gain is then.
- The rule's own tests; there is still no verification report. I read the rule and it does what the report says.
- Why riders get stuck, and why the others are faster.
- That the gaps at the start are under 2 m in every heat: inferred from the refusals and the code, not read from the rows.

## Commands

In the work folder: `node extract.mjs` (pairing checks, slim copy), `node geo.mjs`, `node rows14.mjs` (entrance rows on all 14 courses; builds courses, races nothing), `python3 -I mine.py`, then `riders.py` and `more.py`, run with the work folder on the path.
