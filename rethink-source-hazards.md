> Source for the rethink write-up on issue #430 (2026-12-25): the lane's first study of what there was to gain for a rider that knows the snow and the trees, of 2026-12-23. This file is the study itself (one analyst's claims).
> Read both files together: where they differ, the skeptic re-ran the arms on fresh seeds. The write-up's table (last row) and its section 2 quote the figures for the plain rule that steers round trees in view.
> Local paths are replaced by placeholders. The scratch branches and the saved outputs named here were local and are not published.

# Analysis H: where can what a rider knows about the snow change a result?

This work was done by two agents across a machine restart: the first built the harness and started the runs, the second re-ran every analysis, added the fork and tree-avoidance runs, and wrote this.

## What the design should rest on

- **Better knowledge of ice, wells and powder does not measurably change a result with today's prices and steering.** A mind that knows every hazard from the start, against one that uses only public prices: falls -0.28 a heat [-0.73, +0.17], mean time -0.17 s [-0.45, +0.11], overtakes +0.78 a km [-0.46, +2.03] [run]. The largest gains these intervals allow are about 0.7 falls and 0.5 s.
- **The one place it shows is Rising Wolf, rider against rider.** Riders who know everything beat riders who know only public prices by 0.60 s [0.11, 1.10], 0.36 of a place [0.05, 0.66] and 0.21 falls [0.08, 0.35]. On Numa Woods the same knowledge costs 0.30 s [0.04, 0.57]. Over the three courses, time and place are not distinguishable from zero [run].
- **The fork decision moves results more, and minds get it wrong.** On Garden Wall, being told to take the shortcut is worth 1.79 s [1.39, 2.19] and one place (0.99 [0.75, 1.24]) to a rider; on Lake McDonald about 1.5 s [1.26, 1.78]. Control riders take the Garden Wall shortcut 94% of the time, full minds 45%. Switching the fork trial off makes the full mind 2.44 s [1.64, 3.24] faster there and removes 1.20 tree falls [0.53, 1.87] [run].
- **Tree falls are the largest removable cost, but the rider needs reactions, not memory.** On Rising Wolf, control riders have 9.5 tree falls a heat. Letting them steer round a trunk they can see removes 8.3 falls [7.6, 9.0] and 2.9 s [2.5, 3.3]. Knowing every trunk in advance adds nothing to that [run].
- **A learned version of tree avoidance exists.** Avoiding only trunks someone has already hit in this heat removes 4.2 falls [3.5, 4.8] and 1.1 s [0.8, 1.5] on Rising Wolf. It is worth almost nothing on Garden Wall and nothing on Numa Woods. No mind records tree falls today [run; read, `src/relate/minds.js`].
- **It cannot change a result on Logan Pass or Lake McDonald.** They have no ice, wells, powder or piste trees [run].

The two large effects (forks and trees) come from arms that force or add behaviour. They show what is available, not what a finished feature would earn.

## How to read the figures

- **Arms.** `control`: policy v3, no mind. `noroutes`: mind with routes off. `public`: routes on, public prices only. `full`: the mind as built. `oracle`: knows every hazard cell from the start. `oracletrees`: oracle plus priced trunks. `trees`: public plus priced trunks. `true`: every cell priced at its true crossing time, trunks shut. `none`: routes on, knows nothing, senses off.
- **Courses.** RW Rising Wolf, NW Numa Woods, GW Garden Wall. Rules 3 unless stated.
- **Intervals.** 95%, paired by seed. A pooled figure is the mean over cells (course and rules). Negative is fewer falls or faster. "Not clear of zero" means the interval includes zero.
- **Seeds.** All from 1 to 40; the count is given with each table. Nothing here was checked on held-out seeds. Many arms were compared with no correction, so treat a single interval that only just clears zero as weak.
- **Code.** The arms run on scratch commits over a19ce3f, the map, payoffs and trial work.
- **Labels.** [run] is measured here, [read] is from code, [estimate] is reasoned.

Commands. Run in `<worktrees>/an-hazards`, branch `wip/an-hazards`:

```sh
O=<scratch>/hz/out
A="python3 -I scripts/relate/scratch/analyse.py $O"
T=scripts/relate/scratch
flock <worktrees>/.cpu.lock node $T/run.mjs --out $O   # C0: plays the heats in jobs.txt not yet in $O
$A crossings                    # C1  about 7 min, use the lock
$A outcomes                     # C2  per arm
$A pairs                        # C3  paired differences, groomed courses at the end
$A split                        # C4  half-field heats
$A anatomy                      # C5  every fall
$A follow                       # C6  plan against what was ridden
$A repeat                       # C7  trunks hit twice
python3 -I $T/trunks.py $O      # C8  what held the rider before a tree fall
python3 -I $T/forkside.py $O    # C9  time by shortcut taken
python3 -I $T/forkworth.py $O   # C10 take minus refuse, by rider
node $T/static.mjs              # C11 course contents and plans
node $T/worth.mjs               # C12 steady speeds and best lines
node $T/solo.mjs 100            # C13 solo runs
node $T/beliefs.mjs 3           # C14 beliefs
node $T/priced.mjs              # C15 tree prices reach the graph
```

Saved output is in `<scratch>/hz/` under the matching names (`pairs2.txt` for C3).

## 1. What the snow does to a rider

**Code** [read, `src/ski-contact.js`, `src/race.js`]. Ice cuts friction, so it is faster, and cuts grip. Powder and wells plough. None of them, nor bumps, causes a fall directly. A trunk hit cuts speed to 35%, and is a fall above 18 m/s.

**Matched crossings** [run, C1]: control, 40 seeds, against clean cells at the same station band and speed. "Pooled" is the three hazard courses.

| Rules 3 | Any fall within 2 s | Time over the next 60 m |
| --- | --- | --- |
| Ice, pooled | 0.91% to 0.84%, -0.07 points [-0.39, +0.24] | -0.031 s [-0.062, -0.010], faster |
| Ice, RW tree falls only | +0.40 points [0.06, 0.79] | -0.049 s [-0.098, -0.001] |
| Well, pooled | 6.9% to 38.4%, +31.5 points [27, 37] | +0.54 s [0.34, 0.71] |

- **Wells mark trees.** They stand beside trunks (nearest cell of 13 of 26 trunks on RW, 4 of 11 on NW, 12 of 20 on GW) [run, C11]. Almost all falls after a well are tree falls. Taking wells out of the physics changes falls by +0.12 [-0.10, +0.35] and time by -0.12 s [-0.23, 0.00].
- **Powder is the slow snow.** At a 0.35 grade the steady speed is 37.5 m/s clean, 38.5 on ice, 32.1 in powder 0.4 and 29.5 in powder 0.6 [run, C12].
- **Bumps** were read in code only, not measured by crossing.

What each hazard costs the field when removed from the physics [run, C3, 40 seeds, rules 3 and 2, six cells]:

| Removed | Falls a heat | Mean time |
| --- | --- | --- |
| Ice | -0.17 [-0.48, +0.15] | -0.30 s [-0.57, -0.02] |
| Wells | +0.12 [-0.10, +0.35] | -0.12 s [-0.23, 0.00] |
| Powder | +0.29 [-0.12, +0.69] | -3.10 s [-3.48, -2.72] |
| Trees | -3.97 [-4.16, -3.78] | -1.24 s [-1.36, -1.12] |

By course, trees cost 9.45 falls and 2.78 s on RW, 1.38 falls and 0.59 s on GW, and nothing on NW (rules 3).

**The map charges for the wrong things.** It prices ice at up to double, though ice is slightly faster, and charges for powder only above 0.6, though all powder slows. By steady speed, the line that is best at the map's prices takes 60.4 s on NW and 82.1 s on GW; straight down the centre takes 58.8 s and 78.8 s. On RW the map's line is quicker than the centre (59.6 s against 63.4 s; best possible 58.5 s) [run, C12]. This is a steady-speed model, not a race.

## 2. Anatomy of the falls

Falls a heat [run, C2]. Seeds: control 40; full 31 on hazard courses under rules 3, 20 under rules 2; 30 on the groomed courses.

| Course, rules | Control: all (tree, knockdown, balance) | Full: all (tree, knockdown, balance) |
| --- | --- | --- |
| RW 3 | 11.32 (9.50, 1.32, 0.50) | 10.00 (7.42, 1.90, 0.68) |
| RW 2 | 13.62 (11.28, 2.02, 0.33) | 11.00 (8.55, 1.80, 0.65) |
| NW 3 | 2.33 (0.03, 1.98, 0.33) | 2.61 (0.03, 2.26, 0.32) |
| NW 2 | 2.65 (0.03, 2.27, 0.35) | 2.85 (0.05, 2.60, 0.20) |
| GW 3 | 3.50 (1.30, 2.00, 0.20) | 4.45 (2.35, 1.84, 0.26) |
| GW 2 | 3.65 (1.32, 2.15, 0.17) | 4.60 (2.35, 2.15, 0.10) |
| Logan 3 | 4.12 (0, 3.62, 0.50) | 3.83 (0, 3.23, 0.60) |
| Logan 2 | 4.00 (0, 3.48, 0.53) | 3.83 (0, 3.17, 0.67) |
| Lake 3 | 4.97 (0, 2.73, 2.25) | 5.07 (0, 2.67, 2.40) |
| Lake 2 | 5.10 (0, 2.83, 2.27) | 5.33 (0, 2.90, 2.43) |

These columns use different seed counts. Paired, full minus control [run, C3]: on GW the full mind is **worse**, by +1.39 falls [0.37, 2.40] and +1.89 s [1.02, 2.77] under rules 3, and by +1.35 falls and +2.50 s under rules 2. On RW it has 2.70 fewer falls [0.59, 4.81] and is 1.50 s faster under rules 2; under rules 3 it has 2.06 fewer tree falls [0.96, 3.17], but total falls and time are not clear of zero. No landing falls were recorded.

**What the full mind's remaining tree falls share** (seeds 1 to 30) [run, C5 and C8]:

- All are on the piste. On RW three trunks take 76% (1669 m, 1129 m, 1382 m).
- The rider had the trunk in view: median 1.95 s before on RW, 2.2 s on GW.
- The map was rarely steering. One second before, 91% on RW and 64% on GW had no intent held; a map intent was held in 6% and 24%.
- Forks set most of them up. On RW, of 7.40 a heat: 3.50 within 60 m after a fork rejoins, 1.40 on the approach to a fork being taken, 0.93 within 2 s of being airborne, 0.87 near a gate, 0.43 with the rider's line down a fork it did not take.
- On GW that last cause leads: 1.10 of 2.33, against 0.33 of 0.90 for control and 3.38 of 4.21 with routes off. A mind that refuses the fork still aims at it, and rides the piste edge into the trees.

The cause labels are assigned in a fixed order, one per fall. They describe what was happening, not a proven cause.

**Lake McDonald rules 2: no extra knockdowns appeared on these 30 seeds** [run, C3]. Full minus control: knockdowns +0.03 [-0.44, +0.51], falls -0.10 [-0.64, +0.44]. Full minus routes off: +0.13 [-0.44, +0.70]. So there is no excess here to trace. An excess of up to half a knockdown is not ruled out. Its balance falls are 90% in the narrow shortcut; its knockdowns are 80% on the piste, with the victim airborne or just landed in 99% [run, C5].

**Logan Pass**: the full mind is faster than control, -0.63 s [-0.99, -0.27] under rules 3 and -0.59 s [-1.06, -0.12] under rules 2, on a course with no hazards. That gain is not snow knowledge. I did not find its cause.

## 3. Headroom

Seeds: rules 3, 30 or 31 for full, public and oracle, 24 for routes off, oracletrees and true, 20 for none and trees; rules 2, 20 throughout. **The brief asked for 40.** Levels, rules 3 [run, C2]. "Shortcuts" is riders of 8.

| Arm | RW falls (tree) / mean / median s | NW | GW | Shortcuts RW, NW, GW |
| --- | --- | --- | --- | --- |
| control | 11.32 (9.50) / 113.60 / 112.65 | 2.33 (0.03) / 110.20 / 109.45 | 3.50 (1.30) / 122.81 / 122.40 | 2.27, 1.70, 7.53 |
| noroutes | 11.79 (9.62) / 113.05 / 112.27 | 2.46 (0) / 109.94 / 109.20 | 6.04 (4.21) / 125.41 / 125.23 | 1.33, 1.17, 3.54 |
| none | 9.20 (7.05) / 112.80 / 112.35 | 2.30 (0.05) / 109.29 / 108.36 | 3.45 (1.45) / 121.04 / 120.51 | 2.10, 1.65, 7.10 |
| public | 10.00 (7.60) / 112.85 / 112.28 | 2.57 (0.03) / 110.40 / 109.74 | 5.20 (3.13) / 124.59 / 123.96 | 0.87, 0.93, 2.43 |
| full | 10.00 (7.42) / 112.58 / 112.04 | 2.61 (0.03) / 110.13 / 109.56 | 4.45 (2.35) / 123.99 / 123.03 | 1.13, 1.23, 3.58 |
| oracle | 9.43 (7.13) / 112.58 / 112.07 | 2.93 (0.03) / 110.67 / 109.84 | 4.53 (2.00) / 124.52 / 123.77 | 1.70, 0.37, 2.63 |
| oracletrees | 8.96 (6.83) / 112.14 / 111.67 | 3.00 (0.04) / 110.13 / 109.32 | 4.58 (2.25) / 124.39 / 123.44 | 1.83, 0.46, 2.71 |

Rules 2 levels are in `outcomes.txt`. Paired differences against public, pooled [run, C3]:

| Arm | Falls | Tree falls | Mean time s | Overtakes a km | Shortcuts |
| --- | --- | --- | --- | --- | --- |
| full (6 cells) | -0.13 [-0.58, +0.32] | -0.23 [-0.68, +0.23] | -0.25 [-0.61, +0.12] | +0.32 [-0.85, +1.49] | +0.49 [0.34, 0.64] |
| oracle (6) | -0.28 [-0.73, +0.17] | -0.43 [-0.86, 0.00] | -0.17 [-0.45, +0.11] | +0.78 [-0.46, +2.03] | +0.21 [0.04, 0.38] |
| oracletrees (6) | -0.32 [-0.76, +0.13] | -0.44 [-0.86, -0.02] | -0.19 [-0.50, +0.12] | +0.79 [-0.44, +2.03] | +0.21 [0.04, 0.38] |
| trees (3, rules 3) | -0.48 [-1.00, +0.03] | -0.48 [-0.95, -0.02] | -0.20 [-0.49, +0.08] | -0.41 [-0.87, +0.05] | +0.05 [-0.07, +0.17] |
| true (6) | -0.52 [-0.89, -0.14] | -0.43 [-0.76, -0.11] | -0.78 [-0.97, -0.58] | +0.04 [-1.09, +1.17] | +0.97 [0.80, 1.14] |

- **Median time:** full -0.41 s [-0.81, -0.01], oracle -0.28 [-0.70, +0.15], true -1.04 [-1.38, -0.70]. The oracle's winner is slower, +0.58 s [0.06, 1.10].
- **Routes help more than knowledge.** Public minus routes off: falls -1.09 [-1.57, -0.62], time -0.48 s [-0.92, -0.04].
- **Public prices alone cost time on GW.** Public minus none, GW: +2.85 s [2.29, 3.41], with far fewer shortcuts. The none arm also has its senses off, so this is not purely the prices.
- **True prices win through the fork, not the piste.** With fork trials off, true minus public is -0.05 s [-0.36, +0.25] and -0.23 falls [-0.74, +0.27] (20 seeds).
- **Knowledge with fork trials off.** Full minus public: -0.48 falls [-1.12, +0.16], -0.28 s [-0.71, +0.16] (20 seeds). This is unresolved, not zero.

### The fork decision

Half the field told to take the fork and half to refuse, then swapped; control policy, rules 3, 40 seeds [run, C4 and C10]. Riders who refuse use the piste centre, so this is the value of the fork itself, without the edge defect. Take minus refuse:

| Course | Shortcut, time s | Shortcut, place | Air branch, time s |
| --- | --- | --- | --- |
| GW | -1.79 [-2.19, -1.39] | -0.99 [-1.24, -0.75] | -0.29 [-0.72, +0.13] |
| Lake | -1.52 [-1.78, -1.26] | not tabulated | not run |
| RW | -0.33 [-0.83, +0.17] | -0.05 [-0.35, +0.25] | -1.32 [-1.57, -1.06], with +0.22 falls |
| NW | -0.22 [-0.45, +0.02] | -0.01 [-0.21, +0.19] | -0.35 [-0.71, +0.02] |
| Logan | -0.22 [-0.48, +0.05] | not tabulated | not run |

- These count what riders were told. The order moved GW riders by 95 points but RW by 27 and NW by 18, because a gate past the entrance overrides it. RW and NW therefore understate the value of a shortcut actually taken.
- No rider is quicker refusing on GW or Lake (0 of 9 each). On average 2 of 9 are on RW, 3 of 9 on NW and 4 of 9 on Logan. A real choice between riders could exist there, but those per-rider means are noisy.

What minds do on GW [run, C9]: shortcut taken by 94% of control riders, 89% none, 45% full, 44% routes off, 30% public, 33% oracle, 57% true, 94% with trials off.

| Change, GW, rules 3, 20 seeds [run, C3] | Mean time s | Tree falls |
| --- | --- | --- |
| Full mind, trials off | -2.44 [-3.24, -1.64] | -1.20 [-1.87, -0.53] |
| Routes off, trials off | -3.49 [-4.31, -2.67] | -2.50 [-2.99, -2.01] |
| Full mind, trials on, refused riders use the piste centre | -1.42 [-2.30, -0.53] | -0.55 [-1.50, +0.40] |
| Control, same centre rule, 40 seeds | -1.81 [-2.44, -1.19] | -0.50 [-0.95, -0.05] |

With trials off, the full mind is level with control on GW: -0.11 s [-1.16, +0.95]. Over three courses, trials off against full is -0.93 s [-1.39, -0.46], and overtakes do not move (0.00 [-1.54, +1.55]).

### Last-word tree avoidance

A scratch rule that moves the aim off a trunk just before contact, whatever else is steering. Rules 3, 40 seeds, minus control [run, C3]:

| Which trunks | RW falls | RW mean s | GW falls | GW mean s |
| --- | --- | --- | --- | --- |
| Every trunk, known in advance | -8.20 [-8.86, -7.54] | -2.72 [-3.11, -2.32] | -1.35 [-1.83, -0.87] | -0.82 [-1.34, -0.30] |
| Those in view | -8.28 [-8.97, -7.58] | -2.89 [-3.31, -2.47] | -1.27 [-1.73, -0.82] | -0.75 [-1.25, -0.25] |
| Those anyone has hit this heat | -4.15 [-4.81, -3.49] | -1.13 [-1.45, -0.80] | -0.23 [-0.39, -0.06] | -0.17 [-0.37, +0.04] |
| Those hit while this rider was within 120 m behind | -2.00 [-2.57, -1.43] | -0.56 [-0.84, -0.28] | -0.10 [-0.24, +0.04] | -0.10 [-0.28, +0.09] |

- On the full mind, with every trunk known in advance (20 seeds): RW falls -5.55 [-6.69, -4.41] and -1.62 s [-2.20, -1.03]; pooled falls -2.55 [-3.05, -2.05].
- **It costs overtakes.** Avoiding trunks in view takes 1.40 overtakes a km off control [0.92, 1.88]. The two learned versions do not (+0.11, not clear of zero).
- NW does not move.

## 4. Why the headroom is small

1. **Do hazards hurt?** Ice does not. Wells are a sign of trees. Powder does hurt, but the map ignores most of it.
2. **Does the reflex already avoid them?** It makes little difference. Senses off, public prices: falls -0.15 [-0.64, +0.34], time +0.15 s [-0.22, +0.52]. With senses off for both, oracle minus public is still -0.28 falls [-0.96, +0.39] and -0.08 s [-0.58, +0.42]. So the reflex is not hiding the value of knowledge [run, C3, 20 seeds].
3. **Does steering follow the plan?** Only partly. Knowledge changes the first step of the plan in 27% to 34% of replans. Full minds are on the planned lane 48% to 57% of the time and within one lane 82% to 89%. When the plan wants a move, a map intent is held 23% to 32% of the time. The cells ridden barely change: 73.8 hazard cells a heat for full against 72.9 for public on RW [run, C6, rules 3].
4. **Is the plan dropped in traffic?** Often. When the plan wants a move, a tactic is aiming elsewhere 37% to 41% of the time under rules 3 and 56% on RW under rules 2 [run, C6].
5. **Does the usual line avoid hazards anyway?** Partly. The public plan meets a hazard within four stations in 22% to 34% of replans. The groomed baked line does cross ice (19% of it on RW), which costs nothing [run, C6 and C11].

**Following the plan more strictly does not fix it as built.** Riders made to follow the whole path had more tree falls with public prices, +1.05 [0.59, 1.51]. With oracle and tree prices, strict following gained on RW (-3.40 falls [-5.61, -1.19], -2.37 s [-3.06, -1.67]) and lost on GW (+1.60 falls [0.02, 3.18]), both against strict public following (20 seeds) [run, C3].

My reading: the wrong prices and the weak link from plan to steering both matter, and forks and tactics take over exactly where the trees are. The runs do not split the shares.

## 5. Riders who know, against riders who do not

Four oracle riders against four public riders, then swapped. Rules 3, 40 seeds. Oracle minus public for the same rider [run, C4]:

| | All | RW | NW | GW |
| --- | --- | --- | --- | --- |
| Place | -0.04 [-0.19, +0.11] | -0.36 [-0.66, -0.05] | +0.14 [-0.03, +0.30] | +0.09 [-0.19, +0.36] |
| Time s | -0.16 [-0.43, +0.11] | -0.60 [-1.10, -0.11] | +0.30 [0.04, 0.57] | -0.17 [-0.74, +0.40] |
| Falls | -0.09 [-0.15, -0.03] | -0.21 [-0.35, -0.08] | -0.04 [-0.09, +0.02] | -0.03 [-0.12, +0.07] |
| Net passes | +0.05 [-0.10, +0.20] | +0.36 [0.05, 0.66] | -0.15 [-0.32, +0.02] | -0.06 [-0.34, +0.22] |

Part of the course difference is forks: oracle riders take more shortcuts on RW (+0.08 a rider) and fewer on NW and GW (-0.08 each).

True prices against public (20 seeds): time -0.58 s [-0.94, -0.22], place -0.11 [-0.25, +0.03]. Nearly all of it is GW, -1.29 s [-2.15, -0.43], with 0.24 more shortcuts a rider.

## 6. What else could be learned

From 3 heats a course, 24 minds each [run, C14], and the code [read, `src/relate/mind.js`, `minds.js`, `map.js`, `gossip.js`]:

| Belief | Written? | Read? | Could it change a result? |
| --- | --- | --- | --- |
| Ice, wells, powder scouted before the start | Yes: per mind 132 to 186 ice, 4 to 19 wells, 0 to 145 powder | Yes, by the map | Little, as above |
| Ice and wells seen in the heat | 170 to 235 sightings, only 15 to 25 new; 0.7 to 1.5 change confidence by over 0.1 | Yes | Little: about 71% is already known at the start |
| Told by others | 1 to 2 a mind | Yes | Little |
| Where a rider ahead fell | Crash beliefs come only from balance falls; none appeared. Tree falls are never recorded | Yes, if written | **Yes on RW, if tree falls are recorded** |
| A faster rider's line (`goodLine`) | Only at scouting, 126 to 175 a mind, from the baked line. Never in a heat, never from a rider | Yes, as a discount | Not tested |
| Shortcuts | About 2 a mind, scouted | Yes, in the fork trial | **Yes, but the trial must be right first** |
| Disproved beliefs | None appeared: `observe()` has no caller in the heat | - | No |

- Every scouted snow belief is true, because it is copied from the real lattice. Minds differ in how much they know, never in being wrong.
- **Repeat trunks:** on RW, 44% of the full mind's tree falls and 54% of control's are at a trunk already hit in that heat; 21% of both come 0.7 to 3 s after the hit [run, C7].

## Options for the design

| Option | What it would move | What would falsify it |
| --- | --- | --- |
| **A. Correct the fork decision.** Price both sides by true time, and give a refused rider a piste line | GW about -2.4 s and -1.2 tree falls a heat for the full mind; pooled -0.9 s; overtakes unchanged. Lake is already taken by 7.4 of 8 riders, so little to gain | On fresh seeds, full minus control mean time on GW is still above zero, or GW tree falls stay above control |
| **B. Remember where riders fell**, by seeing it or being told, and steer round it with the last word | RW -2.0 (seen) to -4.2 falls (all known) and -0.6 to -1.1 s; near zero on GW, zero on NW | On RW, the interval for falls against the same mind without the memory includes zero, or riders do not visibly move at a trunk already hit |
| **C. A sight reflex for trunks** | RW -8.3 falls and -2.9 s on control. On the full mind only the known-in-advance version was run: -5.6 and -1.6 s; about -1.4 overtakes a km | It is not evidence of learning. It should also shrink B, because 'known' adds nothing over 'in view' |
| **D. Reprice the snow:** no charge for ice, charge all powder | Not shown to help: true prices with trials off give -0.05 s [-0.36, +0.25]. It would stop riders avoiding faster snow | Already unsupported at 20 seeds |
| **E. More or better ice and well beliefs** | At most about 0.7 falls and 0.5 s by these intervals; best estimates -0.28 and -0.17 s | Would need oracle minus public clear of zero on time |

**Recommendation:** do A first. It is a defect that makes the full mind worse than control on GW, and it muddies every other comparison there. Then test B as the feature that shows learning, before deciding on C, because C removes most of what B can earn. Do D only as part of A's pricing. Do not spend on E.

## Not verified

- **Seeds 31 to 40 (rules 3) and 21 to 40 (rules 2)** for the headroom arms. Stopped for time with 411 heats left. The list is in `scripts/relate/scratch/jobs.txt`; C0 resumes it.
- **Any finding on fresh seeds.** Everything is on tuning seeds, and options A and B were found on the seeds that measure them.
- **Options A to C as features.** They were measured with scratch hooks, B and its sight comparison on the control policy only. B on the full mind was not run. It needs new arms in `lib.mjs` (`full` with `dodge: 'heard'`, `'saw'` and `'sight'`), RW and GW, seeds 1 to 40.
- **B's spread of news.** The "anyone has hit" row assumes every rider knows at once. Real gossip is slower.
- **Full mind with senses off.** Only public and oracle were run that way. Add `full-blindfold rising-wolf,numa-woods,garden-wall 3 1-20` to `jobs.txt`.
- **A faster rider's line.** Never written in a heat, so never tested. It needs a writer first.
- **Bumps**, by matched crossing.
- **Why the full mind is faster on Logan Pass.** Run `public` and `none` there, seeds 1 to 30.
- **The value of shortcuts actually taken on RW and NW.** Needs a forced arm that also overrides the gate aim.
- **Harness identity.** The first agent checked control and full against an untouched checkout on seed 1 only. I rechecked three seed 1 heats against the stored rows after adding hooks.
- **`oracletrees` is a fair null.** Tree prices do reach the graph and change plans (29, 14 and 26 cells) [run, C15], but strict following was needed before they moved falls on RW.

One run of `same.mjs` (13 heats, about 42 s) was outside the CPU lock, slightly over the 30 s rule.

## ADR notes

- **Decision to record, if accepted:** the fork trial compares true crossing times, and a refusal hands the rider a piste line.
- **Alternatives measured:** no trial at all (GW -2.44 s, but no choice left to the mind); centre line after refusal alone (GW -1.42 s, keeps the wrong refusals); better snow knowledge (oracle, -0.07 s on GW [-0.81, +0.68]).
- **Consequences:** more riders in the GW shortcut. The frozen control policy also rides the edge after missing a fork (-1.81 s with the centre rule), so part of any gain over control comes from a defect that control keeps.
