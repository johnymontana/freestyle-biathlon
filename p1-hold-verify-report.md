# Report of the independent verifier of the hold fix, cut short at the wrap-up (2026-12-25, 14:48 UTC)
VERDICT SO FAR: pass with findings, incomplete. No blocker found on b6a6042a (BASE a85a87d). The full gate is NOT run. All [run] by the verifier unless marked.

DONE (verification seeds 24321-24420)
- Iceberg Lake, 100 seeds, pooled rules 2+3, unpaced / 30. Falls at 1768 m: control .020/.020, learning off .020/.015, BASE .110/.115, HEAD .015/.020; HEAD-BASE -.095 [-.140,-.055] at both. All falls HEAD-BASE -.110 [-.175,-.055] / -.125 [-.190,-.070]; HEAD-off -.245/-.290, both clear of 0. 1746 and 1794 m unchanged. The swap is gone.
- Rising Wolf, 100 seeds, HEAD on-off falls: -.975 [-1.320,-.620] unpaced, -.930 [-1.255,-.600] at 30: mark's sign holds. Falls/control .928, .931; overtakes .990, .991 (pooled).
- Lone holds: Iceberg 4702/4702 turns bit-equal to BASE. Rising Wolf 7279 of 75241 differ, Garden Wall 1514 of 10538 (partial seeds); in all, a kept side was in force and BASE would let go, change side or take another trunk.
- Trees read: only own snow, inside the stretch. Code reads only the rider's Race.
- Off arm = BASE: 80/80 heats (2 courses, 10 seeds a cell). Control 250/250 (5 courses).
- Tape replay, Relate blocked: 112/112 equal, each with a neighbour in a hold's stretch.
- No diff in statements, fixtures, assets, policies. portable-math passes.

SEED CHANGE in tests/mind-trees.test.js: NOT a loosening. Rules 2, seeds 1-30: the equality holds on 30/30 at BASE and HEAD. Scene exists at BASE on 18 seeds (3 yes, 5 no), at HEAD on 16 (3 no, 5 yes). The old fault planted at HEAD fails on seed 5.

FINDINGS
1. Should fix: the hold lets go once the rider's own steer clears the HELD tree, even when in line with a neighbour (holds.js, `clear >= HOLDS.clear`). Seed 24348, rules 2, 30, Iceberg, rider-12: steered to x 7.3, released at 1758 m, hits 1768 (x 7.5); without the hold it hits 1794 instead. Rising Wolf: 9 of 1944 steered passes hit a neighbour not hit without the hold; the 3 traced show this. Rare: a trial fix (stay until clear of neighbours too) changed tree strikes on 305 replayed tapes only 3481 to 3473.
2. Should fix, test gaps: 28 faults planted, 4 survive holds, mind-holds, capture-holds, mind-trees and intent tests: edge ignored for a kept side; aim outside the last tree, not the outermost; a waiting side not dearer; CROSSING 0.2.
3. Note: only the held tree's side is kept, so the aim can swap sides of a neighbour: 10 of 314 passes (120 heats).
4. Note: 0.4 s is safe: one-rider sweeps on 6 courses barely change from 0.3 to 0.9.

NOT REACHED: pnpm test, format, build, offline, size; frozen-policies, golden heats; Heat.update timing (one call, busy machine: about .06 against .045 us); the three-way merge tests (merged cleanly, tests not run); Rising Wolf HEAD against BASE and falls by tree; the 20 cells; Mount Brown, Numa Woods, Logan Pass, Lake McDonald, Josephine; builder's own figures; off arm on 3 more courses; six traces (4 made); doc wording.
