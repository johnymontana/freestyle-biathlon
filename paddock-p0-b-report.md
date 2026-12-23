## 1. Outcome
- All six of my cells are raced and pushed: Rising Wolf unpaced, Garden Wall at 30 and unpaced, rules 2 and 3, seeds 1-100, all 16 arms. Nothing is missing.
- **Rising Wolf unpaced agrees with the first worker's result at 30.** `news-mixed-chain` saves **3.13 falls a heat [2.78, 3.47]** more than sight, 0.92 of `news-all` (-3.38). Every rule beats sight with an interval clear of zero, in both seed halves and both rule sets.
- **On Garden Wall telling is worth very little:** at most 0.19 falls a heat, out of about 3.5. `news-mixed-chain` saves 0.13 at 30 [0.03, 0.22] and 0.13 unpaced [0.04, 0.21]. On rules 3 unpaced no rule is clearly below zero.
- **Hard marks: no news rule is over a line in any of my six cells.** The one miss is the known one, `news-sight` (and `mind`) on Garden Wall, rules 2, unpaced: 1.063 [0.990, 1.137]. Every rule is better than sight there. The upper ends of the intervals still pass 1.05, and tuning seeds judge no mark.

## 2. What changed
Branch `claude/relate-paddock-exp-b`, head `59f36bf`, six commits, one a cell. Only files under `scripts/relate/exp-rows/paddock/` were added; nothing in `src/`, `tests/` or any script changed. **Commit raced: `965442d`** (later commits on my branch add rows only).
- `<course>-rules<R>-<pacing>.jsonl`: 1,800 rows a cell (100 seeds, 18 columns), 10,800 in all. The control's column is named `v2` for both rule sets, as the tool names it; on rules 3 it is policy v3.
- `<cell>-seeds1.report.json` and `-seeds51.report.json`: the comparison's own report for each half.
- One field beyond your list: `repeatsAt` on Rising Wolf news rows (repeat tree falls by trunk), since the table by trunk could not be recomputed without it.

## 3. What I ran
- `node --test tests/stand-in-news.test.js`: 11 of 11 pass. [run]
- **Proof, Rising Wolf at 30, seeds 1-10, rules 2 and 3:** `news-sight` equals `mind` (falls and every finish time) in 20 of 20 heats. [run]
- In my six cells it is equal in 596 of 600: 97 on Rising Wolf rules 2, 99 on Garden Wall rules 2 at 30, 100 in the other four. I re-raced the three Rising Wolf heats (seeds 45, 75, 100). Both sides hold the same decisions until they part. The only difference I found is that the graph's rows give a trunk's place to the millimetre and the stand-in keeps the full number. [run; that this is the cause is inferred.] I did not trace the one Garden Wall heat.
- Each cell was two commands (seeds 1-50, 51-100), four workers, all arms together, 23 to 29 minutes each. No pursuit start, no held-out seed.
- **`news-report.mjs` crashes at `965442d`** (`rows.filter is not a function`). I repaired nothing in the checkout. I used a patched scratch copy, then the version now on `claude/relate-paddock-exp`. Both print the same Rising Wolf and Garden Wall at 30 tables.
- The tables below come from my own script over the committed rows. The figures I compared with the report script agree.
- No turn was read or recorded off its starting tick.

## 4. Findings
Every figure here is **[run]** by me unless marked. RW is Rising Wolf, GW Garden Wall, unp unpaced, r2/r3 the rule sets. Brackets are 95% intervals, paired by seed. "Pooled" averages the two rule sets for each seed first. Minus means less than `news-sight`. Arm names drop `news-`.

**Falls without repeats inside shortcuts:** each difference equals the one for all falls. No rule changed the number of such repeats in any heat.

### Rising Wolf unpaced, pooled, against news-sight
| Rule | Falls | Tree falls | Repeat tree falls | Overtakes/km | Mean finish s | Winning finish s |
|---|---|---|---|---|---|---|
|now|-3.49[-3.87,-3.11]|-3.49[-3.85,-3.13]|-3.68[-3.99,-3.37]|.04[-.46,.54]|-.81[-.96,-.66]|-.23[-.44,-.03]|
|all|-3.38[-3.74,-3.03]|-3.42[-3.77,-3.08]|-3.58[-3.89,-3.28]|-.19[-.68,.30]|-.78[-.95,-.62]|-.20[-.40,-.01]|
|crew|-1.51[-1.82,-1.21]|-1.50[-1.77,-1.22]|-1.58[-1.83,-1.33]|.04[-.36,.43]|-.31[-.44,-.19]|-.05[-.17,.08]|
|friends|-1.61[-1.91,-1.31]|-1.59[-1.86,-1.32]|-1.68[-1.93,-1.42]|.11[-.30,.51]|-.36[-.49,-.24]|-.07[-.20,.05]|
|friends-pass|-2.06[-2.37,-1.74]|-2.04[-2.33,-1.74]|-2.07[-2.34,-1.80]|.08[-.32,.48]|-.44[-.57,-.30]|-.10[-.24,.03]|
|friends-chain|-2.09[-2.41,-1.77]|-2.08[-2.39,-1.78]|-2.15[-2.44,-1.87]|-.08[-.49,.33]|-.45[-.59,-.31]|-.08[-.22,.06]|
|near80|-1.08[-1.37,-.80]|-1.12[-1.39,-.85]|-1.20[-1.44,-.96]|.07[-.31,.45]|-.19[-.31,-.06]|-.06[-.22,.09]|
|near80-pass|-1.78[-2.08,-1.49]|-1.83[-2.11,-1.55]|-1.97[-2.23,-1.70]|.08[-.29,.45]|-.39[-.50,-.27]|-.09[-.24,.06]|
|near200|-2.77[-3.10,-2.43]|-2.81[-3.12,-2.50]|-2.98[-3.26,-2.71]|-.24[-.71,.23]|-.66[-.82,-.51]|-.21[-.41,-.01]|
|soon|-1.90[-2.20,-1.60]|-1.98[-2.25,-1.70]|-2.18[-2.43,-1.93]|-.09[-.57,.38]|-.40[-.55,-.25]|-.16[-.36,.04]|
|open|-3.32[-3.67,-2.97]|-3.33[-3.66,-3.00]|-3.50[-3.80,-3.19]|-.28[-.77,.21]|-.76[-.93,-.60]|-.25[-.44,-.05]|
|open-pass|-3.40[-3.75,-3.05]|-3.44[-3.78,-3.09]|-3.58[-3.89,-3.28]|-.20[-.68,.28]|-.79[-.95,-.62]|-.21[-.41,-.01]|
|mixed|-1.97[-2.24,-1.69]|-1.96[-2.22,-1.70]|-2.07[-2.31,-1.83]|-.06[-.48,.37]|-.43[-.56,-.30]|-.10[-.24,.05]|
|mixed-pass|-2.89[-3.23,-2.55]|-2.91[-3.23,-2.59]|-3.05[-3.35,-2.75]|-.14[-.59,.32]|-.70[-.85,-.54]|-.18[-.36,.00]|
|mixed-chain|-3.13[-3.47,-2.78]|-3.15[-3.49,-2.81]|-3.31[-3.62,-3.01]|-.18[-.65,.29]|-.74[-.90,-.58]|-.20[-.38,-.01]|

Falls again, by half and by rule set:

| Rule | seeds 1-50, pooled | seeds 51-100, pooled | rules 2 | rules 3 |
|---|---|---|---|---|
|now|-3.48[-4.04,-2.92]|-3.50[-4.03,-2.97]|-3.12[-3.64,-2.60]|-3.86[-4.36,-3.36]|
|all|-3.39[-3.93,-2.85]|-3.38[-3.85,-2.91]|-2.96[-3.46,-2.46]|-3.81[-4.27,-3.35]|
|crew|-1.45[-1.87,-1.03]|-1.58[-2.03,-1.13]|-1.34[-1.78,-.90]|-1.69[-2.04,-1.34]|
|friends|-1.54[-1.96,-1.12]|-1.68[-2.13,-1.23]|-1.37[-1.82,-.92]|-1.85[-2.20,-1.50]|
|friends-pass|-2.07[-2.52,-1.62]|-2.04[-2.50,-1.58]|-1.85[-2.35,-1.35]|-2.26[-2.64,-1.88]|
|friends-chain|-2.15[-2.63,-1.67]|-2.03[-2.48,-1.58]|-1.95[-2.42,-1.48]|-2.23[-2.63,-1.83]|
|near80|-.88[-1.25,-.51]|-1.29[-1.74,-.84]|-1.14[-1.56,-.72]|-1.03[-1.36,-.70]|
|near80-pass|-1.69[-2.06,-1.32]|-1.88[-2.34,-1.42]|-1.60[-2.01,-1.19]|-1.97[-2.37,-1.57]|
|near200|-2.80[-3.28,-2.32]|-2.73[-3.21,-2.25]|-2.49[-2.97,-2.01]|-3.04[-3.44,-2.64]|
|soon|-1.75[-2.19,-1.31]|-2.05[-2.46,-1.64]|-1.80[-2.26,-1.34]|-2.00[-2.36,-1.64]|
|open|-3.31[-3.85,-2.77]|-3.33[-3.79,-2.87]|-2.95[-3.44,-2.46]|-3.69[-4.13,-3.25]|
|open-pass|-3.38[-3.92,-2.84]|-3.42[-3.90,-2.94]|-3.00[-3.50,-2.50]|-3.80[-4.26,-3.34]|
|mixed|-1.93[-2.27,-1.59]|-2.00[-2.45,-1.55]|-1.88[-2.32,-1.44]|-2.05[-2.42,-1.68]|
|mixed-pass|-2.96[-3.44,-2.48]|-2.82[-3.32,-2.32]|-2.67[-3.12,-2.22]|-3.11[-3.56,-2.66]|
|mixed-chain|-3.15[-3.69,-2.61]|-3.10[-3.56,-2.64]|-2.79[-3.28,-2.30]|-3.46[-3.92,-3.00]|

- Share of `news-all` / `news-now`: crew .45/.43, friends .48/.46, friends-pass .61/.59, friends-chain .62/.60, near80 .32/.31, near80-pass .53/.51, near200 .82/.79, soon .56/.54, open .98/.95, open-pass 1.00/.97, mixed .58/.56, mixed-pass .85/.83, mixed-chain .92/.90.
- **What feelings change:** mixed minus near80 -0.88 [-1.11, -0.65]; with pass -1.10 [-1.34, -0.87]; open minus all +0.07 [0.00, 0.13].
- **Passing on:** mixed-pass minus mixed -0.93 [-1.15, -0.70]; mixed-chain minus mixed-pass -0.23 [-0.35, -0.12].
- **A rule without feelings:** mixed-chain minus near200 -0.36 [-0.54, -0.18].
- **Delay:** all minus now +0.10 [-0.06, 0.27].
- No rule moves overtakes. Every rule shortens the mean finish; the winner's gain is 0.25 s at most.
- **By trunk** (repeat tree falls at 1129 / 1382 / 1654 / 1669 m). Sight itself: 0.69 / 1.32 / 0.16 / 1.82. Change under all: -0.52 / -1.31 / -0.03 / -1.58; near200: -0.32 / -1.31 / -0.04 / -1.21; mixed-pass: -0.36 / -1.20 / -0.04 / -1.32; mixed-chain: -0.45 / -1.25 / -0.03 / -1.47. No rule clearly changes the trunk at 1654 m.

### Garden Wall at 30, pooled, against news-sight
| Rule | Falls | Tree falls | Repeat tree falls | Overtakes/km | Mean finish s |
|---|---|---|---|---|---|
|now|-.17[-.27,-.07]|-.16[-.24,-.08]|-.15[-.21,-.09]|.06[-.12,.24]|-.08[-.18,.02]|
|all|-.16[-.26,-.06]|-.14[-.22,-.07]|-.14[-.19,-.08]|.12[-.04,.28]|-.06[-.15,.03]|
|crew|-.04[-.11,.03]|-.06[-.11,.00]|-.06[-.09,-.02]|.07[-.05,.19]|-.04[-.09,.02]|
|friends|-.07[-.15,.01]|-.08[-.14,-.02]|-.06[-.10,-.02]|.06[-.06,.18]|-.02[-.09,.04]|
|friends-pass|-.13[-.22,-.03]|-.13[-.20,-.05]|-.10[-.14,-.05]|.06[-.08,.20]|-.08[-.15,-.01]|
|friends-chain|-.12[-.22,-.02]|-.13[-.20,-.05]|-.10[-.14,-.05]|.06[-.08,.20]|-.08[-.15,-.01]|
|near80|-.06[-.13,.02]|-.04[-.10,.01]|-.04[-.07,-.01]|.02[-.08,.12]|-.01[-.08,.05]|
|near80-pass|-.06[-.15,.04]|-.06[-.12,.01]|-.06[-.10,-.01]|.07[-.05,.19]|-.03[-.09,.03]|
|near200|-.14[-.23,-.04]|-.13[-.20,-.05]|-.10[-.15,-.06]|.10[-.04,.24]|-.06[-.13,.01]|
|soon|-.13[-.23,-.03]|-.12[-.18,-.05]|-.12[-.16,-.07]|.12[-.03,.27]|-.05[-.14,.04]|
|open|-.16[-.26,-.06]|-.14[-.22,-.07]|-.14[-.19,-.08]|.12[-.05,.28]|-.07[-.16,.02]|
|open-pass|-.17[-.26,-.07]|-.14[-.22,-.07]|-.14[-.19,-.08]|.14[-.03,.30]|-.06[-.16,.03]|
|mixed|-.11[-.20,-.02]|-.10[-.16,-.04]|-.08[-.12,-.04]|.10[-.03,.23]|-.04[-.12,.04]|
|mixed-pass|-.14[-.23,-.05]|-.14[-.20,-.07]|-.10[-.15,-.05]|.14[.00,.28]|-.06[-.14,.02]|
|mixed-chain|-.13[-.22,-.03]|-.13[-.20,-.06]|-.11[-.16,-.06]|.15[.00,.30]|-.06[-.14,.03]|

Falls again, by half and by rule set:

| Rule | seeds 1-50, pooled | seeds 51-100, pooled | rules 2 | rules 3 |
|---|---|---|---|---|
|now|-.20[-.32,-.08]|-.14[-.31,.03]|-.18[-.35,-.01]|-.16[-.28,-.04]|
|all|-.17[-.32,-.02]|-.15[-.29,-.01]|-.19[-.35,-.03]|-.13[-.24,-.02]|
|crew|-.05[-.15,.05]|-.03[-.14,.08]|-.03[-.13,.07]|-.05[-.14,.04]|
|friends|-.07[-.18,.04]|-.07[-.20,.06]|-.10[-.22,.02]|-.04[-.13,.05]|
|friends-pass|-.17[-.31,-.03]|-.08[-.21,.05]|-.17[-.32,-.02]|-.08[-.18,.02]|
|friends-chain|-.17[-.31,-.03]|-.07[-.20,.06]|-.17[-.32,-.02]|-.07[-.17,.03]|
|near80|-.06[-.18,.06]|-.05[-.15,.05]|-.05[-.19,.09]|-.06[-.13,.01]|
|near80-pass|-.06[-.21,.09]|-.05[-.15,.05]|-.02[-.16,.12]|-.09[-.18,.00]|
|near200|-.14[-.28,.00]|-.13[-.26,.00]|-.12[-.25,.01]|-.15[-.26,-.04]|
|soon|-.15[-.29,-.01]|-.11[-.24,.02]|-.14[-.29,.01]|-.12[-.23,-.01]|
|open|-.17[-.32,-.02]|-.15[-.29,-.01]|-.18[-.33,-.03]|-.14[-.25,-.03]|
|open-pass|-.17[-.32,-.02]|-.16[-.30,-.02]|-.19[-.35,-.03]|-.14[-.25,-.03]|
|mixed|-.10[-.22,.02]|-.12[-.25,.01]|-.14[-.28,.00]|-.08[-.18,.02]|
|mixed-pass|-.18[-.33,-.03]|-.10[-.21,.01]|-.18[-.33,-.03]|-.10[-.19,-.01]|
|mixed-chain|-.15[-.29,-.01]|-.10[-.22,.02]|-.14[-.28,.00]|-.11[-.21,-.01]|

### Garden Wall unpaced, pooled, against news-sight
| Rule | Falls | Tree falls | Repeat tree falls | Overtakes/km | Mean finish s |
|---|---|---|---|---|---|
|now|-.19[-.29,-.09]|-.17[-.26,-.09]|-.16[-.22,-.10]|.12[-.02,.25]|-.07[-.15,.01]|
|all|-.16[-.25,-.07]|-.18[-.26,-.10]|-.14[-.20,-.08]|.13[-.02,.28]|-.06[-.15,.03]|
|crew|-.04[-.10,.01]|-.05[-.10,.00]|-.05[-.09,-.01]|.05[-.03,.14]|-.04[-.10,.03]|
|friends|-.04[-.10,.02]|-.05[-.11,.01]|-.04[-.09,.00]|.03[-.05,.12]|-.01[-.08,.06]|
|friends-pass|-.07[-.14,.00]|-.09[-.16,-.02]|-.09[-.13,-.04]|.07[-.04,.19]|-.04[-.11,.03]|
|friends-chain|-.07[-.15,.00]|-.09[-.16,-.02]|-.09[-.13,-.04]|.08[-.04,.20]|-.03[-.10,.04]|
|near80|-.07[-.12,-.02]|-.08[-.13,-.03]|-.04[-.08,-.01]|.02[-.07,.10]|-.01[-.05,.03]|
|near80-pass|-.06[-.12,.01]|-.07[-.14,-.01]|-.06[-.10,-.01]|.06[-.04,.16]|-.01[-.05,.04]|
|near200|-.11[-.19,-.03]|-.13[-.21,-.05]|-.10[-.15,-.05]|.10[-.04,.24]|-.05[-.12,.02]|
|soon|-.13[-.22,-.03]|-.15[-.23,-.07]|-.13[-.18,-.07]|.08[-.06,.22]|-.05[-.13,.03]|
|open|-.15[-.24,-.07]|-.17[-.26,-.09]|-.14[-.20,-.08]|.09[-.06,.23]|-.07[-.15,.02]|
|open-pass|-.16[-.25,-.07]|-.18[-.26,-.10]|-.14[-.20,-.08]|.13[-.02,.28]|-.06[-.15,.03]|
|mixed|-.07[-.14,.00]|-.09[-.15,-.02]|-.07[-.11,-.03]|.04[-.05,.13]|-.04[-.11,.04]|
|mixed-pass|-.09[-.18,.00]|-.11[-.19,-.03]|-.10[-.15,-.04]|.08[-.05,.21]|-.03[-.11,.05]|
|mixed-chain|-.13[-.21,-.04]|-.15[-.23,-.07]|-.12[-.17,-.07]|.14[.00,.28]|-.06[-.14,.02]|

Falls again, by half and by rule set:

| Rule | seeds 1-50, pooled | seeds 51-100, pooled | rules 2 | rules 3 |
|---|---|---|---|---|
|now|-.24[-.38,-.10]|-.14[-.28,.00]|-.27[-.44,-.10]|-.11[-.22,.00]|
|all|-.18[-.33,-.03]|-.14[-.25,-.03]|-.26[-.41,-.11]|-.06[-.15,.03]|
|crew|-.04[-.11,.03]|-.05[-.13,.03]|-.06[-.16,.04]|-.03[-.10,.04]|
|friends|-.03[-.12,.06]|-.05[-.14,.04]|-.07[-.17,.03]|-.01[-.09,.07]|
|friends-pass|-.09[-.21,.03]|-.05[-.15,.05]|-.09[-.21,.03]|-.05[-.13,.03]|
|friends-chain|-.10[-.21,.01]|-.05[-.15,.05]|-.10[-.22,.02]|-.05[-.13,.03]|
|near80|-.09[-.18,.00]|-.05[-.10,.00]|-.13[-.23,-.03]|-.01[-.03,.01]|
|near80-pass|-.08[-.20,.04]|-.03[-.10,.04]|-.10[-.21,.01]|-.01[-.07,.05]|
|near200|-.12[-.26,.02]|-.10[-.20,.00]|-.15[-.29,-.01]|-.07[-.16,.02]|
|soon|-.15[-.29,-.01]|-.10[-.22,.02]|-.20[-.35,-.05]|-.05[-.14,.04]|
|open|-.18[-.33,-.03]|-.13[-.24,-.02]|-.25[-.40,-.10]|-.06[-.15,.03]|
|open-pass|-.18[-.33,-.03]|-.14[-.25,-.03]|-.26[-.41,-.11]|-.06[-.15,.03]|
|mixed|-.08[-.20,.04]|-.06[-.15,.03]|-.13[-.26,.00]|-.01[-.09,.07]|
|mixed-pass|-.17[-.31,-.03]|-.01[-.12,.10]|-.17[-.31,-.03]|-.01[-.10,.08]|
|mixed-chain|-.16[-.30,-.02]|-.09[-.17,-.01]|-.21[-.35,-.07]|-.04[-.12,.04]|

- On Garden Wall feelings change nothing clear in falls, except mixed-pass minus near80-pass at 30: -0.09 [-0.15, -0.02]. Passing on adds nothing clear to mixed. mixed-chain and near200 are level (+0.01 at 30, -0.01 unpaced).
- Finish times and overtakes barely move. The winning finish changes for no rule: -0.03 to 0.00 s at 30 (every interval includes zero and lies within [-0.10, 0.06]), -0.07 to +0.01 s unpaced (within [-0.16, 0.08]).

**Halves of the other measures.** Tree falls and repeat tree falls have the same sign in both halves for every rule in all three views, and so does the mean finish on Rising Wolf. Overtakes and winning finish change sign between halves for several rules. There is no room for their intervals by half; the committed rows give them.

### Hard marks: ratio to the control
`mind` equals sight to within 0.001 in every cell.

**Falls, line 1.05:**

| Column | RW unp r2 | RW unp r3 | GW 30 r2 | GW 30 r3 | GW unp r2 | GW unp r3 |
|---|---|---|---|---|---|---|
|sight|.877[.831,.922]|.948[.913,.984]|1.039[.974,1.103]|.959[.881,1.038]|1.063[.990,1.137] OVER|.924[.848,1.001]|
|now|.637[.599,.675]|.627[.591,.663]|.989[.923,1.054]|.913[.834,.992]|.989[.917,1.061]|.892[.812,.973]|
|all|.649[.610,.688]|.631[.596,.666]|.986[.923,1.049]|.922[.843,1.000]|.992[.924,1.060]|.907[.826,.988]|
|crew|.774[.738,.810]|.808[.776,.840]|1.030[.965,1.095]|.945[.866,1.024]|1.047[.975,1.119]|.916[.837,.994]|
|friends|.772[.735,.808]|.794[.763,.826]|1.011[.946,1.076]|.948[.868,1.027]|1.044[.972,1.117]|.922[.839,1.004]|
|friends-pass|.735[.698,.771]|.760[.728,.792]|.992[.930,1.054]|.936[.857,1.015]|1.039[.965,1.113]|.910[.830,.989]|
|friends-chain|.727[.690,.764]|.763[.730,.796]|.992[.930,1.054]|.939[.859,1.018]|1.036[.964,1.107]|.910[.830,.989]|
|near80|.789[.748,.830]|.863[.828,.897]|1.025[.961,1.089]|.942[.865,1.019]|1.028[.955,1.100]|.922[.845,.999]|
|near80-pass|.754[.712,.796]|.784[.748,.821]|1.033[.967,1.099]|.933[.857,1.010]|1.036[.962,1.110]|.922[.841,1.002]|
|near200|.685[.644,.726]|.695[.663,.728]|1.006[.941,1.070]|.916[.838,.994]|1.022[.950,1.094]|.904[.826,.982]|
|soon|.738[.698,.779]|.782[.749,.815]|1.000[.932,1.068]|.924[.845,1.004]|1.008[.935,1.082]|.910[.829,.991]|
|open|.650[.611,.689]|.641[.607,.675]|.989[.927,1.051]|.919[.840,.997]|.994[.926,1.063]|.907[.826,.988]|
|open-pass|.646[.607,.685]|.632[.597,.667]|.986[.923,1.049]|.919[.840,.997]|.992[.924,1.060]|.907[.826,.988]|
|mixed|.732[.695,.769]|.778[.743,.812]|1.000[.935,1.065]|.936[.858,1.014]|1.028[.953,1.102]|.922[.839,1.004]|
|mixed-pass|.672[.635,.708]|.689[.654,.725]|.989[.928,1.050]|.930[.852,1.008]|1.017[.943,1.090]|.922[.839,1.004]|
|mixed-chain|.662[.624,.701]|.660[.624,.696]|1.000[.938,1.062]|.927[.849,1.006]|1.006[.940,1.071]|.913[.831,.995]|

**Overtakes per km, line 0.95** (every ratio is 0.98 or more, so two decimals):

| Column | RW unp r2 | RW unp r3 | GW 30 r2 | GW 30 r3 | GW unp r2 | GW unp r3 |
|---|---|---|---|---|---|---|
|sight|.99[.96,1.02]|1.01[.98,1.03]|1.01[.99,1.04]|1.01[.99,1.03]|1.00[.98,1.03]|1.01[.99,1.02]|
|now|.99[.96,1.03]|1.00[.98,1.03]|1.02[.99,1.05]|1.01[.99,1.03]|1.01[.98,1.03]|1.01[.99,1.03]|
|all|.99[.95,1.02]|1.00[.98,1.02]|1.02[.99,1.05]|1.01[.99,1.03]|1.01[.98,1.03]|1.01[.99,1.03]|
|crew|.99[.96,1.02]|1.00[.98,1.03]|1.02[.99,1.05]|1.01[.99,1.03]|1.00[.98,1.03]|1.01[.99,1.03]|
|friends|1.00[.96,1.03]|1.01[.99,1.03]|1.02[.99,1.05]|1.01[.99,1.03]|1.00[.98,1.03]|1.01[.99,1.03]|
|friends-pass|1.00[.97,1.03]|1.00[.98,1.03]|1.02[1.00,1.05]|1.01[.99,1.03]|1.01[.98,1.03]|1.01[.99,1.03]|
|friends-chain|.99[.96,1.03]|1.00[.98,1.02]|1.02[1.00,1.05]|1.01[.99,1.03]|1.01[.98,1.03]|1.01[.99,1.03]|
|near80|1.00[.97,1.03]|1.00[.98,1.02]|1.02[.99,1.05]|1.01[.99,1.03]|1.00[.98,1.03]|1.00[.99,1.02]|
|near80-pass|.99[.96,1.02]|1.01[.99,1.03]|1.02[.99,1.05]|1.01[.99,1.03]|1.01[.98,1.04]|1.00[.99,1.02]|
|near200|.98[.95,1.02]|1.00[.98,1.02]|1.02[1.00,1.05]|1.01[.99,1.03]|1.01[.98,1.03]|1.01[.99,1.03]|
|soon|.99[.95,1.02]|1.00[.98,1.02]|1.02[.99,1.05]|1.01[.99,1.03]|1.00[.98,1.03]|1.01[.99,1.03]|
|open|.98[.95,1.02]|1.00[.97,1.02]|1.02[.99,1.05]|1.01[.99,1.03]|1.00[.98,1.03]|1.01[.99,1.03]|
|open-pass|.99[.95,1.02]|1.00[.98,1.02]|1.02[.99,1.05]|1.02[1.00,1.03]|1.01[.98,1.03]|1.01[.99,1.03]|
|mixed|.99[.96,1.02]|1.00[.98,1.02]|1.02[1.00,1.05]|1.01[.99,1.03]|1.00[.98,1.03]|1.01[.99,1.03]|
|mixed-pass|.99[.96,1.02]|1.00[.98,1.02]|1.03[1.00,1.05]|1.01[.99,1.03]|1.00[.98,1.03]|1.01[.99,1.03]|
|mixed-chain|.99[.95,1.02]|1.00[.98,1.02]|1.03[1.00,1.05]|1.01[.99,1.03]|1.01[.98,1.04]|1.01[.99,1.03]|

- Over the line: `mind` and `news-sight` on GW unpaced rules 2 only. Every rule is better there (falls: "rules 2" column of the Garden Wall unpaced table); crew, friends, friends-pass, friends-chain, near80-pass and mixed are not clearly so.
- Closest to the line among the rules: crew 1.047 and friends 1.044, same cell.

### Trees struck that the rider never saw struck (description only)
Rule sets together, a heat: passages / told / in force 60 m before / gone round / share that struck the tree.

| | RW unp | GW 30 | GW unp |
|---|---|---|---|
| sight | 14.6 / 0 / 0 / 0 / 28% | 1.8 / 0 / 0 / 0 / 8% | 1.8 / 0 / 0 / 0 / 8% |
| near200 | 16.9 / 13.8 / 12.3 / 10.0 / 6% | 1.9 / 1.2 / 1.2 / 0.9 / 2% | 1.8 / 1.1 / 1.1 / 0.8 / 2% |
| mixed-chain | 17.1 / 15.6 / 14.1 / 11.5 / 4% | 1.9 / 1.5 / 1.5 / 1.1 / 2% | 1.8 / 1.5 / 1.5 / 1.2 / 1% |
| all | 17.3 / 16.9 / 15.5 / 12.5 / 2% | 2.0 / 1.9 / 1.9 / 1.4 / 0% | 1.8 / 1.8 / 1.8 / 1.4 / 0% |

- Under mixed-chain, 43% (RW), 46% (GW 30) and 50% (GW unp) of trees gone round came by a chain over one hop.
- **Cost of mixed-chain**, rows published / read a heat: 31.5 / 77.9 on RW, about 4.8 / 8.5 on GW. In vain: 75% and about 60%. Most in one turn on RW: 2 published, 9 read.

### Beside the bar
The bar is not mine to judge. My cells add no rule that misses a hard mark where sight does not. Garden Wall gives about a twentieth of Rising Wolf's gain.

## 5. Not verified
- Held-out seeds, the variants (shuffled, delays, half-deaf), position, other courses.
- Real engine time: unpaced and 30 both charge none.
- Chance: 15 rules were tried on one set of seeds, so the best look a little better than they are.
- I ran no `pnpm test`, format or build; I changed no code.

## 6. For the orchestrator
- Your message named `news-mixed-chain` for an item waiting on a rule name. None of mine waited: it is in every cell above, so no addendum is needed.
- **What I would check next:** (1) `news-mixed-chain` and `near200` on Mount Brown and Iceberg Lake, to see whether Rising Wolf stands alone; (2) both on Rising Wolf with a slow device's delays; (3) Garden Wall rules 2 unpaced on verification seeds, where sight sits at the line.
- My commits carry the session link but no co-author line, because your rules ask for no model names in messages.
