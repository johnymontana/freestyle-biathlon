> Source for the rethink write-up on issue #430 (2026-12-25): the lane's first study of what there was to gain for a rider that knows the snow and the trees, of 2026-12-23. This file is its skeptic's report, which corrects several of the study's claims.
> Read both files together: where they differ, the skeptic re-ran the arms on fresh seeds. The write-up's table (last row) and its section 2 quote the figures for the plain rule that steers round trees in view.
> Local paths are replaced by placeholders. The scratch branches and the saved outputs named here were local and are not published.

# Skeptic's check of Analysis H (hazards)

## Outcome

- **Holds: the Garden Wall fork defect.** Minds refuse a shortcut worth about 1.9 s to a rider, and the full mind is 2.4 s slower than control there. But only removing the trial was tested. The analyst's own "true time" arm still refused it 43% of the time, so option A as written ("price both sides by true time") has no measurement behind it.
- **Holds, smaller on a mind: remembering where riders fell (option B).** I ran it on the full mind, which the analyst did not. Rising Wolf: 2.8 fewer falls and 0.6 s, against 4.2 to 4.4 falls and 1.1 s on control.
- **Holds with caveats: steering round trunks in view.** About a fifth of the gain comes from steering in the air, which riders cannot do today. It costs 2.5 to 3.7 overtakes a km on Rising Wolf, not 1.4.
- **Not supported as worded: "better snow knowledge does not measurably change a result".** On fresh seeds, oracle against public prices on Rising Wolf and Garden Wall together is -0.63 s [-1.17, -0.10]. Numa Woods was not re-run, and the oracle was slower there on tuning seeds.
- **Not supported: the Rising Wolf rider-against-rider win in falls and places.** On fresh seeds: 0.00 falls and -0.07 of a place. Only the time gain keeps its sign, and it is not clear of zero.

The order A then B still stands. "Do not spend on E" is weaker than the report says.

## How I checked

- Seeds **20401 to 20430**, rules 3, unpaced, 30 per arm. Eight riders a heat, paired by seed. 95% intervals, with the seed (or the swapped pair of heats) as the unit.
- Worktree `<worktrees>/sk-hazards`, now removed. Branch `wip/sk-hazards` keeps commits 3f5860a, 7035447, 4eed3d9 and f328b5a, over 1b4266b.
- My runner accepts only seeds 20001 to 20999. I added the arms `full-heard`, `full-sight`, `full-saw`, `notrials-heard`, `oracle-notrials`, `ctl-ground-sight`, `ctl-ground-heard` and `ctl-far-known`. Not all were run: see "Not verified".

```sh
O=<scratch>/hz-sk/out
T=scripts/relate/scratch
flock <worktrees>/.cpu.lock node $T/run.mjs --out $O --minutes 6   # twice: 618 and 171 heats, 0 errors
python3 -I $T/skeptic.py $O                 # fresh seeds, saved as hz-sk/fresh.txt
python3 -I $T/skeptic.py <analyst out> $O   # both sets together, saved as hz-sk/both.txt
```

**Harness** [run]. For Garden Wall seed 7, I ran control, full and public through an untouched export of a19ce3f (`hz-sk/ident.mjs`). All eight finish times match the stored rows in each arm. One seed only.

**Figures against files** [run]. I wrote my own tables over the analyst's result files. They reproduce the outcome, paired and swapped-half figures I compared. The crossing, fork-side, follow and trunk figures I looked up match their saved outputs. I found no figure that contradicts its file. Three points of presentation:

- The six-cell pooled intervals rest on **20 seeds**, because the script keeps only seeds present in every cell. The report gives "30 or 31" beside them.
- Lake McDonald's fork interval treats riders in a heat as independent. By heat pair it is [-1.77, -1.26], so nothing changes.
- The report says ridden hazard cells "barely change" and quotes only Rising Wolf. On Numa Woods and Garden Wall the full mind rides 6% to 7% fewer (68.3 against 73.8, and 119.5 against 127.5).

## Claims

"Analyst" is tuning seeds [read]. "Fresh" is mine [run]. "Both" pools the two sets [run]; it includes the seeds the claims were found on.

### 1. Better snow knowledge does not measurably change a result: NOT SUPPORTED as worded

Oracle minus public:

| | Falls | Mean time s |
| --- | --- | --- |
| Analyst, six cells, 20 seeds | -0.28 [-0.73, +0.17] | -0.17 [-0.45, +0.11] |
| Fresh, Rising Wolf | -0.47 [-1.66, +0.73] | -0.54 [-1.27, +0.18] |
| Fresh, Garden Wall | -0.17 [-1.00, +0.67] | -0.73 [-1.47, +0.02] |
| Fresh, both courses | -0.32 [-0.97, +0.34] | **-0.63 [-1.17, -0.10]** |

- The knowledge riders already have also helps on Garden Wall. Full minus public: fresh -0.93 s [-1.67, -0.19]; both sets -0.80 s [-1.31, -0.28] and -0.63 falls [-1.20, -0.06], with one more rider a heat in the shortcut.
- This is not proof of a general gain. Numa Woods is missing from my runs, and on tuning seeds the oracle was +0.27 s there.
- **Confound.** The oracle also knows every ice cell inside the shortcuts, and the fork trial charges for them. So better knowledge makes the faulty trial refuse more: 0.37 riders a heat take the Numa Woods shortcut, against 0.93 [read]. The limit of "0.7 falls and 0.5 s" was measured with that defect in place. The arm that removes it, oracle with trials off, was never run by the analyst. I got only 2 or 3 heats a course.
- The limit is a pooled one. Single-course intervals allow more: -0.78 s on Rising Wolf rules 3 and -1.29 s on rules 2 [read].

### 2. On Rising Wolf, riders who know beat riders who do not: NOT SUPPORTED for falls and place

| Oracle minus public, same rider | Analyst, 40 seeds | Fresh, 30 seeds | Both, 70 |
| --- | --- | --- | --- |
| Time s | -0.60 [-1.10, -0.11] | -0.43 [-0.91, +0.05] | -0.53 [-0.87, -0.19] |
| Place | -0.36 [-0.66, -0.05] | -0.07 [-0.36, +0.21] | -0.24 [-0.45, -0.03] |
| Falls | -0.21 [-0.35, -0.08] | 0.00 [-0.17, +0.16] | -0.12 [-0.23, -0.02] |

A time gain of about half a second is plausible. Part of it is forks: oracle riders took more shortcuts in both sets (+0.08 a rider).

### 3. Minds get the Garden Wall fork wrong: HOLDS WITH A CAVEAT

| Garden Wall | Analyst | Fresh |
| --- | --- | --- |
| Take minus refuse, time s | -1.79 [-2.19, -1.39] | -1.89 [-2.48, -1.30] |
| Take minus refuse, place | -0.99 [-1.24, -0.75] | -0.89 [-1.18, -0.60] |
| Shortcut taken: control, full, public | 94%, 45%, 30% | 97%, 41%, 29% |
| Full minus control, s | +1.89 [1.02, 2.77] | +2.39 [1.66, 3.12] |
| Full minus control, falls | +1.39 [0.37, 2.40] | +1.03 [0.32, 1.75] |
| Trials off minus full, s | -2.44 [-3.24, -1.64] | -2.27 [-3.03, -1.50] |
| Trials off minus full, tree falls | -1.20 [-1.87, -0.53] | **-0.47 [-1.07, +0.14]** |

Lake McDonald holds too: fresh -1.85 s [-2.22, -1.48].

- **The time gain is solid; the tree-fall gain is probably smaller than stated.** Both sets give -0.76 [-1.21, -0.31]. With trials off, the full mind still has 0.52 more tree falls than control [0.06, 0.98].
- **It brings the mind level with control, not ahead:** +0.12 s [-0.54, +0.78].
- **"Correct the pricing" is untested.** With true prices and the trial on, riders took the shortcut 57% of the time and gained 1.00 s, not 2.4 [read]. The trial also charges for ice, scars and traffic on the fork side (`whatIf` in `src/relate/shortcut.js`, `conditions` in its statements) [read], which that arm left alone. The -2.4 s belongs to "never refuse".
- **No rider gains from refusing there.** So on Garden Wall and Lake this is a repair, not a demonstration of a graph deciding something.
- **Rising Wolf matters more than reported.** Taking its shortcut: fresh -0.75 s [-1.23, -0.27] and -0.33 of a place [-0.65, -0.02]; the analyst had -0.33 s, not clear of zero. Both sets: -0.51 s [-0.86, -0.16].

### 4. Steering round trunks in view removes most tree falls, and knowing them in advance adds nothing: HOLDS WITH A CAVEAT

Rising Wolf, minus control:

| Arm | Falls | Mean s | Overtakes a km |
| --- | --- | --- | --- |
| In view, analyst | -8.28 [-8.97, -7.58] | -2.89 [-3.31, -2.47] | -2.46 [-3.66, -1.26] |
| In view, fresh | -8.53 [-9.29, -7.78] | -2.52 [-3.03, -2.00] | **-3.69 [-5.48, -1.89]** |
| In view, no steering in the air, fresh | -6.93 [-7.62, -6.25] | -2.01 [-2.46, -1.55] | -2.57 [-4.17, -0.98] |
| Every trunk known, acting up to 150 m ahead, fresh | -8.03 [-9.05, -7.02] | -2.75 [-3.34, -2.16] | -2.94 [-4.55, -1.34] |

- **The hook also steers in mid-air.** The policy does not steer there (`steer` in `src/rivals/follow.js`). Without it the gain is 6.9 falls and 2.0 s.
- **The analyst's "known" against "in view" could hardly differ.** The rule acts only 20 to 60 m ahead, and every rider in the cast sees at least 70 m. I let foresight act up to 150 m ahead. It still added nothing clear: +0.50 falls [-0.13, +1.13], -0.23 s [-0.72, +0.26]. So the conclusion survives for this kind of steering. It does not rule out planning a whole line round trees.
- **The overtakes cost is understated.** The report's 1.40 averages in two courses with few tree falls.
- **Garden Wall's time gain did not repeat:** fresh -0.17 s [-0.60, +0.25]. The falls did, at -0.67 [-1.22, -0.12].

### 5. Avoiding only trunks someone has hit works on Rising Wolf: HOLDS WITH A CAVEAT

| Rising Wolf | Falls | Mean s |
| --- | --- | --- |
| Hit by anyone, control, analyst | -4.15 [-4.81, -3.49] | -1.13 [-1.45, -0.80] |
| Hit by anyone, control, fresh | -4.37 [-5.15, -3.58] | -1.08 [-1.42, -0.75] |
| The same, no steering in the air, fresh | -3.93 [-4.84, -3.03] | -1.03 [-1.37, -0.68] |
| Seen from up to 120 m behind, control, fresh | -2.30 [-3.05, -1.55] | -0.58 [-0.99, -0.18] |
| **Hit by anyone, on the full mind, fresh** | **-2.77 [-3.54, -1.99]** | **-0.59 [-0.88, -0.30]** |

- **Plan for the last row, not the first.** The full mind already has fewer tree falls to remove.
- It is still a best case: every rider knows at once, through a scratch hook. "Seen" on the full mind was not run and should be smaller.
- Overtakes do not move on the full mind: 0.00 a km [-1.06, +1.06].
- It is a one-course feature. Garden Wall fresh: -0.20 falls [-0.41, +0.01], -0.02 s [-0.17, +0.14].
- The mechanism is visible. Tree falls at a trunk already hit drop from 44% to 16% of a mind's tree falls.

### 6. Ice does not hurt, so stop charging for it: NOT SUPPORTED (from the analyst's own runs; not re-run)

- Crossing ice is slightly faster over the next 60 m. But taking ice out of the physics makes the field **faster**: -0.30 s [-0.57, -0.02] over six cells, and about 1 s on Garden Wall (-0.93 [-1.80, -0.06] and -1.04 [-2.01, -0.07]) [read]. The report prints the pooled figure and still concludes "Ice does not".
- A cost that shows over a whole run but not in the next 60 m is possible, for example through lower grip or bunching. Nobody has measured which.

## What this means for the options

- **A:** do it, but state the target as "a mind stops refusing the Garden Wall shortcut". Test the changed trial itself. Expect level with control on time, and fewer than 1.2 tree falls.
- **B:** expect at most about 2.8 falls and 0.6 s on Rising Wolf, and nothing visible elsewhere.
- **C:** price it at 2.5 to 3.7 overtakes a km on Rising Wolf. The project is already short on overtakes.
- **D:** do not remove the ice charge on this evidence.
- **E:** leave it for now, but measure the headroom again after A.

## Not verified

- **Numa Woods and all of rules 2** on fresh seeds.
- **Oracle against public with trials off.** Run `oracle-notrials,public-notrials rising-wolf,numa-woods,garden-wall 3 20401-20430`. The arm is on `wip/sk-hazards`. This decides how firm "do not spend on E" is.
- **`full-saw` and `full-sight`**, `true` on Garden Wall, trials off on Rising Wolf and Numa Woods, and the oracle split on Numa Woods and Garden Wall. I withdrew my third turn on the CPU lock: I was past the 90 minutes and it had about ten jobs ahead of it.
- **Matched crossings, the fall anatomy and the Logan Pass gain.** Checked against saved output only.
- **The current package branch.** Everything ran on a19ce3f plus hooks. `src/race.js` has changed since (jumps can clear animals).
- **Paced heats.** Everything here is unpaced, and the design targets 30 frames a second.

I changed the order and seed count of my job list while my first job was queued, before any result existed. I first planned 40 seeds for the control and swap arms and cut them to 30 to fit. After seeing two turns of results I moved Numa Woods and the trials-off arms to the front of a third turn that never ran.
