# exp-built-0: the built mind against the control on tuning seeds (orchestrator's quick read)

Run 51357337354 on branch `claude/relate-exp-built0` at `bd5ed17` (the base `53fa118`, which is the
head of draft pull request #432 after the wiring piece, plus the plan). Seeds 1 to 100 (two blocks
of 50), the five comparison courses, rules 2 and 3, unpaced and 30 drawn frames a second. Columns:
the control and the mind as `compare.mjs` races it with no `--candidate` flag, which at this commit
is the game's default mind (learned trees by sight, teaching by strikes; payoffs, routes, hazards,
veto, trials and the entrance off). No arm. This is an early warning on tuning seeds, not a
judgement; gate I (`exp-built-1`, with the arm that switches learning off) follows piece G.

The table as `quick-marks.py` prints it is in `p1b/exp-o/built0-marks.txt`.

## What it shows

1. **Overtakes per kilometre: 0.986 to 1.015 of the control's in all 20 cells.** None near 0.95.
2. **Falls: 0.878 to 1.063 of the control's.** 19 of 20 cells are inside the mark on the point
   estimate. Garden Wall, rules 2, unpaced is 1.063 [0.991, 1.136] (at 30: 1.039). This is the cell
   already known from the stand-in on these same seeds (1.04 to 1.06), which on 400 verification
   seeds came out at 0.93 to 1.01 (run 51310419805). It is not new with the built graph: the built
   mind's falls there equal the stand-in's to the second decimal.
3. **Rising Wolf: falls 0.88 of the control's under rules 2 and 0.94 to 0.95 under rules 3**, tree
   falls 10.76 to 9.15-9.27 a heat (rules 2) and 9.80 to 9.04-9.10 (rules 3); the field finishes
   0.3 to 0.4 s sooner. Against the control, not against learning off.
4. **No late turn in any of the 2,000 minded heats.**
5. **The built graph races the stand-in's heat.** On Rising Wolf and Garden Wall, 794 of 800 heats
   have the same falls, overtakes and mean finish as the stand-in at the same level (`saw`,
   `strikes`; column `teach-strikes` of exp-holds-2, run 51300559795); the control is the same in
   800 of 800. On Logan Pass and Numa Woods, 800 of 800 heats equal the stand-in without an
   entrance (exp-entry-2). The six that differ are on Rising Wolf (5) and Garden Wall (1), where
   the verifier of the wiring piece found a place stored to a different last digit.
6. From the stand-in on the same seeds, learning on against off (quiet mind) on Rising Wolf:
   12.92 to 11.47 falls a heat at 30 under rules 2, 12.09 to 11.29 under rules 3 (unpaced: 12.85 to
   11.40 and 12.08 to 11.39). Garden Wall: about 0.05 a heat. The built mind's own arm is raced in
   gate I.

## Not shown here

- Learning on against off for the built graph itself (gate I).
- Anything on held-out seeds.
- 60 drawn frames a second (not raced; it equals unpaced until work 2).
