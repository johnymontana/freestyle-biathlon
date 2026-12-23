# Marks experiment, second worker: Garden Wall, Iceberg Lake, Mount Brown, Numa Woods (and the Logan Pass / Lake McDonald check)

Every figure is **[run]** by me unless marked [read] or [inferred]. Tuning seeds 1 to 100, eight riders, normal difficulty, mass start. Heats ran on 56ab6805. "Pooled" = rules 2 and 3 averaged per seed. Intervals are 95%, paired by seed.

## 1. Outcome

- **"It holds elsewhere" (rule 3, my half): shown for 25, 40 and 80 m, at 30 and unpaced.** Falls a heat against `saw`, Garden Wall + Iceberg Lake + Mount Brown pooled, at 30: **25 m -0.12 [-0.15, -0.08]; 40 m -0.35 [-0.41, -0.29]; 80 m -0.25 [-0.30, -0.19]**. Unpaced: -0.13 [-0.17, -0.10]; -0.41 [-0.47, -0.35]; -0.27 [-0.33, -0.21]. Rules 2 alone is clear at each distance and pacing. Rising Wolf and the final verdict are the first worker's.
- **The curve is not flat here.** 25 m gives about a third of what 40 m gives. 40 m beats 25 m by 0.23 [0.18, 0.29] at 30.
- **40 m beats 80 m on the pool, by 0.11 [0.06, 0.15] at 30, only because of Iceberg Lake.** There, riders who read to 80 m hit another tree more often (section 4). On Mount Brown 80 m is slightly better; on Garden Wall the two cannot be told apart.
- The gains are small in absolute terms: at most 0.6 falls a heat at 30 (0.8 unpaced), on courses with 3.5 to 8 falls. Numa Woods: nothing.
- No mark arm crosses a hard mark in any cell.
- Nothing was cut.

## 2. What changed

Branch `claude/relate-marks-exp-b`, head 89e0439, from 56ab6805. Only row files, all in `scripts/relate/exp-rows/`:
- `marks-b-stage2-30.csv`: 4,000 rows (with the control)
- `marks-b-stage2-unpaced.csv`: 3,200 rows (its control is in the 30 file, `fps` = none)
- `marks-b-check.csv`: 96 rows

No code changed. No pull request, no comment.

## 3. What I ran

| Check | Result |
| --- | --- |
| Section 6 tests | 87 pass, 0 fail, before racing and again after |
| Unused hook against BASE 53fa118: Garden Wall, seeds 1-2, rules 2 and 3, 30 and unpaced, `none`/`saw`/`marks` | 24 of 24 hashes equal |
| Hidden-looks table | equals the brief in every number |
| `saw` / `control` on Garden Wall and Numa Woods | all 8 cells give section 7's falls and overtakes ratios |
| Fill proof: heats with no struck piste tree raced anyway | 420 of 420 hash equal to `saw` |
| Logan Pass, Lake McDonald: `m25g`, `m40g`, `m80g` against `saw`, seeds 1-3, both rules, both pacings | 72 of 72 hashes equal; no tree struck |
| `pnpm format:check` | passes |
| `pnpm test`, idle machine, at 89e0439 | 2006 tests: 2004 pass, 0 fail, 1 skipped, 1 todo |

**Heats in the stage rows:** 4,903 raced with minds (420 of them the fill proofs), 800 control, 1,497 filled; total 7,200. Also 96 check heats, 48 for the BASE proof, 976 diagnostic. Racing took 2 h 31 min (17:24 to 19:55 UTC); the diagnostic took 29 min more.

**Raced in two parts:** your message naming 25 m was queued at 17:59 UTC; I read it at 18:18. By then 30 was done without it and Garden Wall unpaced had started. So `m25g` was added afterwards, on the same seeds, for all four courses at 30 and for Garden Wall and Numa Woods unpaced. Iceberg Lake and Mount Brown unpaced had every arm together, as seeds 1-50 then 51-100.

## 4. Findings

### Falls a heat, and each arm minus `saw`

| Course | Rules | Pacing | control | saw | 25 m | 40 m | 80 m |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Garden Wall | 2 | 30 | 3.63 | 3.77 | 3.63: -0.14 [-0.28, -0.01] | 3.52: -0.25 [-0.41, -0.10] | 3.55: -0.22 [-0.38, -0.07] |
| Garden Wall | 3 | 30 | 3.44 | 3.30 | 3.16: -0.14 [-0.23, -0.06] | 3.20: -0.10 [-0.20, 0.00] | 3.19: -0.11 [-0.21, -0.01] |
| Garden Wall | 2+3 | 30 | 3.54 | 3.54 | 3.40: -0.14 [-0.23, -0.06] | 3.36: -0.17 [-0.28, -0.08] | 3.37: -0.17 [-0.27, -0.07] |
| Iceberg Lake | 2 | 30 | 4.64 | 4.50 | 4.39: -0.11 [-0.18, -0.05] | 3.90: -0.60 [-0.77, -0.44] | 4.31: -0.19 [-0.32, -0.08] |
| Iceberg Lake | 3 | 30 | 4.74 | 4.69 | 4.57: -0.12 [-0.20, -0.05] | 4.11: -0.58 [-0.73, -0.44] | 4.45: -0.24 [-0.37, -0.12] |
| Iceberg Lake | 2+3 | 30 | 4.69 | 4.59 | 4.48: -0.12 [-0.17, -0.07] | 4.00: -0.59 [-0.70, -0.48] | 4.38: -0.21 [-0.31, -0.13] |
| Mount Brown | 2 | 30 | 8.01 | 7.76 | 7.65: -0.11 [-0.22, -0.02] | 7.46: -0.30 [-0.43, -0.18] | 7.44: -0.32 [-0.47, -0.19] |
| Mount Brown | 3 | 30 | 9.10 | 8.43 | 8.34: -0.09 [-0.16, -0.03] | 8.15: -0.28 [-0.40, -0.17] | 8.03: -0.40 [-0.54, -0.27] |
| Mount Brown | 2+3 | 30 | 8.55 | 8.10 | 8.00: -0.10 [-0.17, -0.04] | 7.80: -0.29 [-0.38, -0.20] | 7.74: -0.36 [-0.47, -0.26] |
| **Three pooled** | 2 | 30 | 5.43 | 5.34 | 5.22: -0.12 [-0.18, -0.07] | 4.96: -0.38 [-0.47, -0.30] | 5.10: -0.24 [-0.32, -0.17] |
| **Three pooled** | 3 | 30 | 5.76 | 5.47 | 5.36: -0.12 [-0.16, -0.07] | 5.15: -0.32 [-0.40, -0.25] | 5.22: -0.25 [-0.32, -0.18] |
| **Three pooled** | 2+3 | 30 | 5.59 | 5.41 | 5.29: -0.12 [-0.15, -0.08] | 5.06: -0.35 [-0.41, -0.29] | 5.16: -0.25 [-0.30, -0.19] |
| Garden Wall | 2 | unpaced | 3.63 | 3.86 | 3.68: -0.18 [-0.31, -0.06] | 3.58: -0.28 [-0.45, -0.13] | 3.60: -0.26 [-0.42, -0.12] |
| Garden Wall | 3 | unpaced | 3.44 | 3.18 | 3.10: -0.08 [-0.15, -0.01] | 3.11: -0.07 [-0.14, -0.01] | 3.14: -0.04 [-0.13, 0.05] |
| Garden Wall | 2+3 | unpaced | 3.54 | 3.52 | 3.39: -0.13 [-0.20, -0.07] | 3.35: -0.17 [-0.27, -0.10] | 3.37: -0.15 [-0.24, -0.07] |
| Iceberg Lake | 2 | unpaced | 4.64 | 4.56 | 4.40: -0.16 [-0.25, -0.08] | 3.86: -0.70 [-0.88, -0.53] | 4.25: -0.31 [-0.44, -0.19] |
| Iceberg Lake | 3 | unpaced | 4.74 | 4.73 | 4.56: -0.17 [-0.25, -0.10] | 3.89: -0.84 [-1.03, -0.66] | 4.44: -0.29 [-0.44, -0.16] |
| Iceberg Lake | 2+3 | unpaced | 4.69 | 4.64 | 4.48: -0.17 [-0.23, -0.11] | 3.88: -0.77 [-0.91, -0.64] | 4.34: -0.30 [-0.40, -0.21] |
| Mount Brown | 2 | unpaced | 8.01 | 6.98 | 6.90: -0.08 [-0.19, 0.00] | 6.73: -0.25 [-0.39, -0.13] | 6.71: -0.27 [-0.41, -0.14] |
| Mount Brown | 3 | unpaced | 9.10 | 8.91 | 8.80: -0.11 [-0.22, -0.03] | 8.61: -0.30 [-0.44, -0.18] | 8.48: -0.43 [-0.58, -0.29] |
| Mount Brown | 2+3 | unpaced | 8.55 | 7.95 | 7.85: -0.10 [-0.17, -0.04] | 7.67: -0.28 [-0.37, -0.18] | 7.59: -0.35 [-0.46, -0.25] |
| **Three pooled** | 2 | unpaced | 5.43 | 5.13 | 4.99: -0.14 [-0.19, -0.09] | 4.72: -0.41 [-0.50, -0.33] | 4.85: -0.28 [-0.36, -0.21] |
| **Three pooled** | 3 | unpaced | 5.76 | 5.61 | 5.49: -0.12 [-0.17, -0.07] | 5.20: -0.40 [-0.49, -0.33] | 5.35: -0.25 [-0.33, -0.18] |
| **Three pooled** | 2+3 | unpaced | 5.59 | 5.37 | 5.24: -0.13 [-0.17, -0.10] | 4.96: -0.41 [-0.47, -0.35] | 5.10: -0.27 [-0.33, -0.21] |

Numa Woods, every mark arm, both pacings: rules 2 0.00; rules 3 -0.01 [-0.03, 0.00]. Control / saw: rules 2 2.76 / 2.78 at 30 and 2.76 / 2.86 unpaced; rules 3 2.53 / 2.49 and 2.53 / 2.58. At 30, 5 of 200 `saw` heats struck a piste tree.

Cells not clear by themselves: Garden Wall rules 3 (40 m at 30 touches zero; 80 m unpaced is not clear) and Mount Brown rules 2 unpaced at 25 m (touches zero).

**Halves of the seeds**, three courses, rules pooled (1-50, then 51-100):

| | 25 m | 40 m | 80 m |
| --- | --- | --- | --- |
| 30 | -0.13, -0.11 | -0.34, -0.36 | -0.25, -0.24 |
| unpaced | -0.15, -0.11 | -0.38, -0.43 | -0.31, -0.22 |

All twelve intervals lie below zero.

### One distance against another (paired, rules pooled; minus = the first falls less)

| Course | 40 - 25, at 30 | 40 - 80, at 30 | 40 - 80, unpaced |
| --- | --- | --- | --- |
| Garden Wall | -0.04 [-0.11, 0.05] | -0.01 [-0.07, 0.06] | -0.03 [-0.10, 0.04] |
| Iceberg Lake | -0.48 [-0.59, -0.37] | **-0.38 [-0.46, -0.30]** | **-0.47 [-0.56, -0.38]** |
| Mount Brown | -0.19 [-0.27, -0.12] | +0.07 [0.02, 0.13] | +0.08 [0.03, 0.13] |
| Three pooled | -0.23 [-0.29, -0.18] | -0.11 [-0.15, -0.06] | -0.14 [-0.19, -0.10] |

80 m also beats 25 m on the pool: -0.13 [-0.18, -0.08] at 30.

### Which trees the gain comes from

Repeat falls at a tree already struck in the heat, at 30, seeds 1-100, rules 2 / rules 3 a heat:

| Tree | control | saw | 25 m | 40 m | 80 m |
| --- | --- | --- | --- | --- | --- |
| Iceberg Lake 1794 m | 0.96 / 1.06 | 0.75 / 0.80 | 0.62 / 0.66 | 0.19 / 0.19 | 0.05 / 0.03 |
| Mount Brown 1990 m | 0.48 / 0.76 | 0.34 / 0.48 | 0.28 / 0.39 | 0.08 / 0.19 | 0.03 / 0.07 |
| Garden Wall 1626 m | 0.15 / 0.17 | 0.14 / 0.08 | 0.07 / 0.04 | 0.03 / 0.03 | 0.03 / 0.02 |
| Garden Wall 1367 m | 0.02 / 0.05 | 0.03 / 0.05 | 0.01 / 0.01 | 0 / 0 | 0 / 0 |

- Iceberg Lake and Mount Brown: **one tree each** carries the gain. Garden Wall: mostly 1626 m, then 1367 m; the rest are 0.02 or less.
- At 25 m most repeat falls on the two big trees remain, so Rising Wolf's gain at 25 m does not carry over in size.

**Why 80 m loses to 40 m on Iceberg Lake.** The rows show 80 m has fewer repeat falls (0.09 against 0.23) but more tree falls in all (1.65 against 1.29). To find where, I re-raced `saw` and the three arms at 30 on seeds 1-40, both rules, on the three courses (960 heats, scratch script, not committed). Falls and tree falls matched the committed rows in all 960.
- Falls at the tree at **1768 m**: `saw` 0.16, 25 m 0.18, 40 m 0.18, **80 m 0.58**. 80 m minus `saw`: +0.41 [0.29, 0.54].
- Falls at 1794 m: `saw` 1.59, 25 m 1.45, 40 m 1.06, 80 m 0.96.
- **[inferred]** Three trees stand almost in line: 1746 m (x 7.2), 1768 m (x 7.5), 1794 m (x 8.4). A hold steers from 60 m before its tree and aims 2.2 m to its side, and nothing beyond 9.3 m is allowed **[read, `holds.js`]**. So the only side left at 1794 m is x 6.2, which passes 1.3 m from the unmarked tree at 1768 m. A 40 m reader starts to steer only near or past that tree. I did not trace a single pass.
- This is a fault in how a hold picks its path, not a cost of reading far. If a hold took the course's other trees into account, 80 m might match or beat 40 m here; untested.

### Mount Brown: piste falls beside all falls
Pooled against `saw`. At 30, piste falls: 25 m -0.07 [-0.12, -0.03]; 40 m -0.26 [-0.35, -0.18]; 80 m -0.33 [-0.44, -0.24]. Unpaced: -0.07, -0.25, -0.33, all clear. The gain is on the piste; the fork fault is not producing it.

### Other measures, three courses pooled, 30, against `saw`

| | 25 m | 40 m | 80 m |
| --- | --- | --- | --- |
| Tree falls | -0.10 [-0.13, -0.07] | -0.32 [-0.37, -0.28] | -0.23 [-0.28, -0.18] |
| Repeat tree falls | -0.10 [-0.13, -0.07] | -0.32 [-0.37, -0.28] | -0.40 [-0.46, -0.35] |
| Overtakes per km | -0.02 [-0.06, 0.03] | +0.03 [-0.03, 0.10] | +0.01 [-0.06, 0.07] |
| Mean finish, s | -0.03 [-0.06, -0.01] | -0.14 [-0.17, -0.11] | -0.07 [-0.11, -0.03] |
| First to last, s | -0.08 [-0.18, 0.01] | -0.41 [-0.52, -0.31] | -0.22 [-0.37, -0.08] |

Another winner than under `saw`, of 200 heats at 30 (25 / 40 / 80 m): Garden Wall 11 / 11 / 7; Iceberg Lake 0 / 1 / 0; Mount Brown 0 / 3 / 2; Numa Woods 0. Marks almost never change who wins.

### Hard marks (ratio to the control; tuning seeds, so no verdict)

Falls, limit 1.05:

| Course, rules | Pacing | saw | 25 m | 40 m | 80 m |
| --- | --- | --- | --- | --- | --- |
| Garden Wall 2 | 30 | 1.039 | 1.000 [0.94, 1.06] | 0.970 [0.91, 1.04] | 0.978 [0.92, 1.04] |
| Garden Wall 3 | 30 | 0.959 | 0.919 [0.84, 0.99] | 0.930 [0.85, 1.01] | 0.927 [0.85, 1.01] |
| Garden Wall 2 | unpaced | **1.063** | 1.014 [0.95, 1.09] | 0.986 [0.92, 1.06] | 0.992 [0.93, 1.06] |
| Garden Wall 3 | unpaced | 0.924 | 0.901 [0.83, 0.98] | 0.904 [0.83, 0.98] | 0.913 [0.84, 0.99] |
| Iceberg Lake 2 | 30 | 0.970 | 0.946 [0.92, 0.98] | 0.841 [0.80, 0.88] | 0.929 [0.89, 0.97] |
| Iceberg Lake 3 | 30 | 0.989 | 0.964 [0.94, 1.00] | 0.867 [0.83, 0.90] | 0.939 [0.91, 0.97] |
| Iceberg Lake 2 | unpaced | 0.983 | 0.948 [0.91, 0.99] | 0.832 [0.79, 0.88] | 0.916 [0.88, 0.96] |
| Iceberg Lake 3 | unpaced | 0.998 | 0.962 [0.93, 1.00] | 0.821 [0.78, 0.86] | 0.937 [0.91, 0.97] |
| Mount Brown 2 | 30 | 0.969 | 0.955 [0.89, 1.03] | 0.931 [0.86, 1.00] | 0.929 [0.86, 1.00] |
| Mount Brown 3 | 30 | 0.926 | 0.916 [0.85, 0.99] | 0.896 [0.83, 0.97] | 0.882 [0.82, 0.95] |
| Mount Brown 2 | unpaced | 0.871 | 0.861 [0.78, 0.94] | 0.840 [0.76, 0.92] | 0.838 [0.76, 0.92] |
| Mount Brown 3 | unpaced | 0.979 | 0.967 [0.88, 1.07] | 0.946 [0.86, 1.04] | 0.932 [0.84, 1.03] |
| Numa Woods 2 | 30 | 1.007 | 1.007 [0.97, 1.05] | same | same |
| Numa Woods 3 | 30 | 0.984 | 0.980 [0.94, 1.02] | same | same |
| Numa Woods 2 | unpaced | 1.036 | 1.036 [0.98, 1.10] | same | same |
| Numa Woods 3 | unpaced | 1.020 | 1.016 [0.98, 1.06] | same | same |

- The only cell over the line is `saw` itself on Garden Wall, rules 2, unpaced (the known one). All three distances bring it back under.
- Overtakes per km, limit 0.95: every arm in every cell lies between 0.982 and 1.022; the lowest interval end is 0.957 (Mount Brown, rules 3, unpaced).
- Logan Pass and Lake McDonald: marks race exactly as `saw`, so the brief's ratios for `saw` stand.

### For the maintainer's choice, from these courses only
- Look (a), about 40 m, gives up nothing against look (b), 80 m, on the pool; it is ahead by 0.11 falls. That lead depends on one row of trees on one course. Without Iceberg Lake the two are within 0.1 falls on each course.
- If look (a) can be told only at 25 m, it keeps about a third of the gain here.
- `m40g` assumes the mark is in the crown, 3 m up. For a mark on the snow the ground hides many looks at 40 m (the brief's figures, [read]).

## 5. Not verified

- **Chance.** No redraws here (stage 3 is the first worker's). Paired intervals do not separate reading marks from heats merely drifting apart. The per-tree counts argue against chance, but do not prove it.
- The cause at 1768 m is inferred from geometry and counts. The per-tree counts of *all* falls rest on seeds 1-40 at 30; unpaced, only repeat falls by tree are known.
- I did not repeat the first worker's proofs 2 to 4, or check its Rising Wolf figures.
- 50 m, 60 m, distances without ground, `down`, `none`, two turns a second and the split field were not raced here.
- Tuning seeds only, mass start only, no real device's delay, no player, and other trees hiding a mark are not modelled.

## 6. For the orchestrator

- Cuts: none.
- "Holds elsewhere" passes for all three distances. For 25 m it is a small effect (2% of falls), so please do not let "shown" stand without its size.
- Suggested follow-up: make an `avoid` hold check the other piste trees on its way, then re-race Iceberg Lake at 80 m. Until then 80 m is understated on any course with trees in a row.
- Worth asking the first worker: does Rising Wolf show new first falls at a neighbouring tree at 80 m? Compare tree falls less repeat tree falls between `m40g` and `m80g`.
- To repeat a cell: `node scripts/relate/mark-exp.mjs "$PWD" --arms control,saw,m25g,m40g,m80g --course iceberg-lake --fps 30 --seeds 1-100 --part 0/4 --out <file> --fill --prove 2`. To repeat a sum: `node scripts/relate/mark-intervals.mjs m40g saw falls scripts/relate/exp-rows/marks-b-stage2-30.csv garden-wall,iceberg-lake,mount-brown 2,3 30`. My table script does the same sums; I compared the two on one early partial cell and they were identical.
