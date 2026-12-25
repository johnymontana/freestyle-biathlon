# Skeptic's check of an-overtakes.md (analysis O)

## Outcome

- **Holds for rules 2: fewer falls do not explain the shortfall on Rising Wolf.** My own seeds and my own prevention code give 0.03 overtakes lost per fall prevented (-0.58 to 0.57). With the analyst's heats: -0.01 (-0.38 to 0.35), 180 seeds. For the mind's 2.3 fewer falls that is 0.0 overtakes a heat, at most about 0.9.
- **Does not carry over to rules 3.** There I measure 0.51 lost per fall prevented (0.05 to 1.00), 60 seeds. That could be half or more of the rules 3 shortfall. The report never ran this test under rules 3 and lists it as a gap, but its headline "No" reads as covering both. It should say "rules 2".
- **Clean overtakes against 0.95: not settled.** On my seeds the Rising Wolf, rules 2 ratio is 0.978 at 10 s (0.920 to 1.043). Across falls-only definitions it is 0.972 to 0.993. No interval clears 0.95.
- **The answer does depend on the definition once misses count.** It runs from 0.904 to 1.035 on the same heats. Windows of 20 s or more on Rising Wolf hardly measure falls at all (section 3).
- **The mind does race duller there, by a fair yardstick.** Clean passes per second in which neither rider of the pair has just fallen: 0.941 of the control (0.902 to 0.982), 180 seeds. Preventing falls leaves that rate at 0.996 to 1.019.
- **Routes as the cause: supported on Rising Wolf, not on Logan Pass.** On my Logan Pass seeds switching routes off gives nothing back.
- **The "ways to judge" table is right in direction.** Two corrections: the present mind's chance of passing (a) is overstated, and (c) at 10 s is less certain to let a duller mind through than the report says.

Every figure is **[run]** (heats I raced or scripts I ran on the event files) unless marked **[read]** (computed by my script from saved rows) or **[estimate]**. Intervals are 95% bootstraps over seeds. Overtakes and falls are per heat unless marked.

## What I raced

Unpaced, verification pool, my own recorder (`sk-race.mjs`), control = the real v2 or v3 policy:

| Cell | Seeds | Fields |
|---|---|---|
| Rising Wolf, rules 2 | 20601-20680 (80) | control, mind, routes off, 1 in 5 falls prevented (two streams), 2 in 5 prevented, falls added |
| Rising Wolf, rules 3 | 20601-20660 (60) | control, mind, 1 in 5 and 2 in 5 prevented |
| Logan Pass, rules 2 | 20601-20660 (60) | control, mind, routes off |
| Lake McDonald, rules 2 | 20601-20650 (50) | control, mind, routes off. The analyst had not raced this cell |

All riders finished in every heat I read, mine and the analyst's. There is no survivor effect.

## 1. Saved rows

Every point estimate of the question 1 table and the question 3 arms table that I recomputed agrees to the printed digit; interval ends move by up to about 0.3 overtakes [read].

- **No slope there is strong enough to decide anything.** On Rising Wolf, rules 2 the paired difference in falls accounts for 1% of the variance in overtakes. Dropping the ten most influential seeds moves the paired slope from 0.50 to 0.98; a rank-based slope is 0.70. So a few heats do matter, but they pull the slope down, not up.
- **The slope answers a different question from the prevention test.** The report says so and rests on the test. I agree.
- **Per km against per heat is not a problem.** Course length is fixed within a cell, so the ratio is the same.
- **Logan Pass, rules 3 is the one cell with a clear paired slope:** 1.99 (1.19, 2.95). The report's table leaves this out (it is in `q1.txt`). Falls are level there, so it explains none of the loss.

## 2. Event by event, own classification

My code on the analyst's files reproduces its falls-only ratios to within 0.001. On my seeds, mind over control:

| Cell | All | 5 s | 10 s | 20 s | 40 s | By order |
|---|---|---|---|---|---|---|
| Rising Wolf r2, mine (80) | 0.980 (0.925, 1.041) | 0.977 | 0.978 (0.920, 1.043) | 0.988 | 0.972 | 0.991 (0.921, 1.069) |
| - analyst (100) | 0.956 | 0.977 | 0.992 | 0.979 | 0.961 | 0.963 |
| - both (180) | 0.966 (0.927, 1.008) | 0.977 (0.934, 1.021) | 0.986 (0.944, 1.030) | 0.983 | 0.966 | 0.975 (0.925, 1.025) |
| Rising Wolf r3, mine (60) | 0.973 | 0.977 | 0.980 (0.911, 1.058) | 0.980 | 0.955 | 0.955 |
| - both (110) | 0.960 (0.915, 1.005) | 0.959 | 0.963 (0.918, 1.010) | 0.963 | 0.921 (0.861, 0.980) | 0.942 (0.889, 0.993) |
| Logan Pass r2, mine (60) | 0.956 (0.913, 0.996) | 0.952 | 0.953 (0.900, 1.007) | 0.961 | 1.026 | 0.958 |
| - both (150) | 0.953 (0.928, 0.978) | 0.950 (0.919, 0.982) | 0.957 (0.923, 0.992) | 0.964 | 1.010 | 0.961 |
| Lake McDonald r2, mine (50) | 0.969 (0.917, 1.022) | 0.968 | 0.964 (0.911, 1.018) | 0.957 | 0.946 | 0.959 |

- Every 10 s ratio is above 0.95 as a point and every interval includes 0.95. **That is "could not tell", not "holds".**
- Under rules 3 the combined ratio falls below 0.95 at 40 s and by order.
- Counting misses, Rising Wolf r2, my seeds: with gate misses 0.991 to 1.035; with missed shots 0.965 (5 s), 0.970 (10 s) and **0.911** by order; all mistakes by order **0.904**. Anyone choosing a definition after seeing these numbers chooses the verdict.
- The correction about `recoveryOvertakes` is right: `compare.mjs` reads `miss`, which is a missed shot (`src/race.js` 1217). A missed gate is `gate-miss` (1617).

## 3. Could the conclusion be an artefact?

**Yes for long windows, no for the main conclusion.** Rising Wolf, rules 2, control, 180 seeds:

| T | Heat time within T of some fall | Pair time within T of a fall by either rider | Passes labelled fall-linked | Passing rate near a fall, against away from one |
|---|---|---|---|---|
| 5 s | 38% | 15% | 23% | 1.66x |
| 10 s | 54% | 26% | 28% | 1.13x |
| 20 s | 68% | 37% | 39% | 1.08x |
| 40 s | 79% | 47% | 47% | 1.02x |

- At 20 s and 40 s the label catches about as many passes as chance would. It measures how much time follows a fall, not what a fall causes. Only the 5 s window separates much.
- So a field that falls less gets a higher "clean" count for free. With falls prevented and nothing else changed, my seeds give 1.045 to 1.081 at 10 s and 1.082 to 1.156 by order. The report's "head start" is real.
- **The rate per clean pair-second removes that.** The mind is at 0.945 (0.888, 1.008) on my seeds and 0.941 (0.902, 0.982) combined at 10 s. Rules 3 combined: 0.935 (0.893, 0.978). Logan Pass combined: 0.959 (0.926, 0.993). This rate would be a cleaner candidate than any in the table, though the present mind is below 0.95 on it on Rising Wolf.

**Prevention test, repeated.** Overtakes lost per fall prevented:

| | Analyst | Mine | Both |
|---|---|---|---|
| Rising Wolf r2 | 0.06 (-0.41, 0.55) | 0.03 (-0.58, 0.57) | -0.01 (-0.38, 0.35) |
| Rising Wolf r3 | not run | **0.51 (0.05, 1.00)** | |

- The analyst's 0.47 on its first 57 seeds was noise.
- Adding falls (+1.5 a heat) gives 1.28 overtakes per fall added (-0.56, 3.45): too wide to use. It does not contradict the result, and does not confirm it.
- Under rules 3 the slope would explain 0.8 (0.05 to 1.9) of the 1.7 lost on my seeds. Applied to the saved rows it is about 1.2 of 1.2 over three pacings, or 1.3 of 2.4 unpaced [estimate]. The interval only just excludes zero and it is one test, so treat it as a serious possibility, not a finding.

**Routes on minus off, overtakes, unpaced:**

| | Saved, 200 seeds [read] | Mine | Both |
|---|---|---|---|
| Rising Wolf r2 | -1.67 (-3.88, 0.62) | -2.98 (-6.03, 0.04) | **-2.04 (-3.87, -0.22)** |
| Logan Pass r2 | -0.64 (-1.69, 0.40) | +0.72 (-1.30, 2.77) | -0.33 (-1.27, 0.64) |
| Lake McDonald r2 | +2.77 (1.39, 4.17) | +0.38 (-3.02, 3.86) | +2.30 (0.96, 3.64) |

- Rising Wolf: the report's 2.05 stands. Much of the original came from one saved cell (-6.03 at 60 frames, tuning seeds; the other five are -0.35 to -2.99), but fresh seeds support it.
- Logan Pass: the report's "about 1.0 of 1.5" is not supported when unpaced. With routes off the field is still at 0.942 (0.913, 0.969) of the control on my seeds. **Something other than routes costs passes there.** So "falls cannot be the reason on Logan Pass, so it is routes" fails at the second step.

## 4. Ways to judge

"Chance" is the chance of passing at 400 seeds.

| Candidate | The report's claim | My finding |
|---|---|---|
| (a) all overtakes | Catches a duller mind in nearly every case; a level mind passes | **Holds.** Level control made duller: 0%. Low-fall and duller: 0%, 0%, 0% on my rules 2 seeds and 0%, 0% under rules 3. Level mind: 100% |
| (a) "would also fail a mind for a real loss caused by fewer falls, but no such loss was found" | | **Rules 2 only.** Under rules 3, 2 in 5 falls prevented scores 0.969 (0.941, 0.998). It would still pass, but over half the 5% allowance is used up |
| (b) without `recoveryOvertakes` | Strictest on Logan Pass; lets a low-fall duller mind through | **Holds with a caveat.** Logan Pass: 0.932 on my seeds, 0.924 combined, chance 1%. Low-fall duller fields pass 11%, 28% and 100% on my seeds, so leakage is large only when many falls are avoided |
| (c) clean, 10 s | Lets a low-fall duller field through | **Holds, but closer to a coin toss.** 47%, 17%, 98% on my seeds against the report's 95, 100, 0, 100. Rules 3: 0% and 86% |
| (c) 20 s or by order | Same, worse | **Holds.** 100% in all three rules 2 fields. Rules 3: 97% to 100% with 2 in 5 prevented, 0% to 7% with 1 in 5 |
| (d) mixed | (a) where falls are level, weak on Rising Wolf | **Holds by construction.** It is (c) on Rising Wolf, so it inherits that leak. It also has a cliff at the 5% falls line, which Lake McDonald r2 sits on (falls 1.046 to 1.066 in the newer run [read]) |

**The present mind's chance under (a) is lower than 47%.** That figure treats the measured ratios as the truth. Allowing for not knowing them gives 27% over all 18 cells [read].

**The newer run looks worse** [read]. `exp-arms-1` (seeds 1-100, with the pending recording change) has its 60-frame rows identical to the unpaced ones. There, 5 of 18 cells are below 0.95: Logan Pass r2 at all three pacings (0.945 to 0.947) and Rising Wolf r3 unpaced and at 60 (0.944). The chance of passing all 18 is 2 to 4%. These are tuning seeds, which ran low before, so this is a warning and not a forecast. The report's 18 of 18 rests on paced rows from an older build.

## Verdicts

| Claim | Verdict |
|---|---|
| Fewer falls are not the main cause, Rising Wolf rules 2 | holds |
| The same, read as general | not supported for rules 3 |
| Clean overtakes are above 0.95 but not settled, Rising Wolf rules 2 | holds |
| Clean counts give a field that falls less a head start | holds |
| Routes are the best-supported cause | holds on Rising Wolf r2; not supported on Logan Pass r2 |
| Ways to judge | holds with a caveat |
| Shortfall is small, and 86% was the draw of seeds | holds: 0.861 on seeds 1-30, 1.001 on 31-100 [read]; 0.980 on my seeds |

## Not verified

- No events at 60 or 30 frames a second. Everything I raced is unpaced and on the `integ/p1` build at `a5e243b`, without the pending recording change.
- The rules 3 prevention result needs repeating on other seeds. About 150 more would settle whether it is above zero.
- Prevention on Logan Pass and Lake McDonald. Logan Pass rules 3 and Lake McDonald rules 3 event by event: I raced neither.
- Fall prevention keeps the analyst's design (balance at least 0.6, 2.4 s of protection), so both of us share any bias it brings. The falls-added check was meant to cover that and was too noisy.
- Sections 4 (H3, H4) and 6 of the report, and what costs passes on Logan Pass.
- I read the analyst's pass-by-place figures but did not re-derive them.

## Commands

Branch `wip/sk-overtakes`, `scripts/relate/scratch/`. Data: `<scratch>/p1b/an-overtakes-skeptic-data/`.

```
# under flock, from the worktree root
node scripts/relate/scratch/sk-race.mjs OUT rising-wolf 2 20601 40 v2,mind,mapoff,prevA,prevB,prev40,add3   # and 20641 40
node scripts/relate/scratch/sk-race.mjs OUT rising-wolf 3 20601 60 v2,mind,prevA,prev40
node scripts/relate/scratch/sk-race.mjs OUT logan-pass 2 20601 60 v2,mind,mapoff
node scripts/relate/scratch/sk-race.mjs OUT lake-mcdonald 2 20601 50 v2,mind,mapoff
# analysis
python3 -I sk-saved.py ; python3 -I sk-class.py mine|analyst|both COURSE RULES ; python3 -I sk-routes.py ; python3 -I sk-judge.py ; python3 -I sk-arms.py
```

The combined Rising Wolf rules 3 row used `sk-class-pair.py`, a copy restricted to the control and the mind (output `class-both-rw3.txt`).
