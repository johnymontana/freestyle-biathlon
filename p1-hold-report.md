# p1-hold report

Figures are **[run]** by me unless marked. Seeds are tuning seeds 1-100. Brackets are 95% bootstrap intervals over seeds (10,000 draws, generator start 20261224). "Pooled" is rules 2 and 3.

## Outcome
**The Iceberg Lake swap is gone.** Falls a heat at 1768 m, pooled:

| | control | BASE | now | now minus BASE |
|---|---|---|---|---|
| at 30 | 0.01 | 0.11 | 0.02 | -0.09 [-0.14, -0.05] |
| unpaced | 0.01 | 0.14 | 0.03 | -0.12 [-0.17, -0.07] |

- I sampled 8 of the neighbour falls left, on a draft of the fix at 30. All 8 also happen with the hold removed.
- **Worse:** 1794 m on Iceberg, rules 2 unpaced, +0.04 [0.01, 0.08]. All falls in that cell still drop, -0.08.
- No judged falls or overtakes figure is clearly worse. Rising Wolf all falls: gain not shown.
- Commit `b6a6042`, pushed.

**Departures from the brief**
1. A side once begun is now kept, so **property 4 (lone tree bit for bit) holds only until BASE would have changed side or let go**.
2. I changed one seed in `tests/mind-trees.test.js`, which is outside your file list (3 to 5). In the old heat nobody now comes just out of view of a strike, so its precondition failed. No assertion changed, and seed 5 fails on the planted old fault.
3. The hold sits where the strike left the rider (9.0 m at 1794), so BASE aims at about 6.8 m, not 6.24.

## The rule
1. Read the trees on the rider's snow, from its place to 5 m past the held tree, from the contact check's own bins.
2. One the way round would pass within 1.7 m joins the obstacle: aim 2.2 m outside the outermost, due at the first.
3. A rider on the wrong side of such a tree, with under 6 m + 0.4 s to go, keeps its own steer until past it. Once in front of the trunk it goes through.
4. The cheaper side inside the edge wins.
5. That side is kept for the pass, even if the rider's own steer would pass on the other.

## Shapes and kept side
400 Rising Wolf heats re-raced from BASE's tapes, 3,644 holds. Decisions are fixed by the tape; **I did not race B as full minded heats**.

| | BASE | A | B (wait) | A + kept | B + kept |
|---|---|---|---|---|---|
| struck held tree + another in the stretch | 258 | 221 | 207 | **148** | 152 |

- On Iceberg, another tree struck, at 30 (199 holds): 25, 1, 2, 1, 2.
- Without the kept side B is slightly better; with it they tie. I chose A + kept, your preferred shape.
- **B's late start:** in a one-rider sweep at 8-48 m/s it still clears 1794 m, except one start in 1,272, which A also hits.
- **State** lives in the drive's closure in `minded.js`, one drive a heat. Test: "forgotten with the heat"; it fails if the state is shared.

Hold removal, one at a time, from BASE's tapes:

| Rising Wolf | prevented | caused | other tree struck |
|---|---|---|---|
| rules 3 unpaced | 170 to 166 | 7 to 4 | 15 to 1 |
| rules 2 at 30 | 154 to 158 | 7 to 3 | 30 to 16 |

Prevented is 324 in total both times. Passes with a side change: 213 of 2,414 to 14 of 2,456 (minded heats).

## Other decisions (tests in `holds.test.js`)
- No side inside the edge: go round the held tree alone, as BASE ("no way round").
- Two held trees: one after the other ("two held trunks").
- A given `side` wins if inside the edge, as before ("same side").

## Minded heats, now minus BASE, pooled

| | falls | overtakes | finish s |
|---|---|---|---|
| Iceberg 30 | -0.10 [-0.14, -0.05] | -0.01 | -0.04 |
| Iceberg unpaced | -0.12 [-0.17, -0.07] | +0.03 | -0.04 |
| Rising Wolf 30 | -0.08 [-0.29, 0.14] | +0.50 [-0.09, 1.09] | -0.10 |
| Rising Wolf unpaced | -0.12 [-0.36, 0.13] | +0.34 [-0.39, 1.09] | -0.12 |
| Mount Brown 30 (50 seeds) | -0.04 [-0.08, -0.01] | -0.08 | -0.02 |
| Mount Brown unpaced (50) | -0.02 [-0.05, 0.00] | +0.02 | -0.02 |

- Rising Wolf by tree, 30 / unpaced: 1129 m -0.13 / -0.14 (both clear of zero); 1382 m -0.04 / -0.10; 1654 m +0.02 / +0.03; 1669 m +0.09 / +0.04 (noise).
- Mount Brown 1990 m: -0.03 / -0.02.
- **Learning on minus off, Rising Wolf:** -1.10 [-1.41, -0.80] at 30, -1.09 [-1.38, -0.81] unpaced. BASE: -1.02 and -0.97.
- **Garden Wall rules 2 unpaced:** 1.050 of control [0.977, 1.132]; BASE 1.055. Not moved; still on the line.
- **Identical to BASE:** Logan Pass, Lake McDonald, Numa Woods 360 of 360 (30 seeds; no holds there). Iceberg 336/400, Mount Brown 172/200, Garden Wall 81/100, Rising Wolf 111/400.
- **Passes steered otherwise than BASE would:** Iceberg 70 (3 struck; 51 of 72 before), Rising Wolf 693 (59), Garden Wall 26 (0), Mount Brown 29 (0; 3 before). Strikes on all steered Rising Wolf passes: 246 to 173.

## Properties
1. 24 of 24 heats replay tick for tick, Relate absent. Hold and tape shapes unchanged.
2. No statement changed (diff).
3. `trunks` arm: 40 of 40 heats equal BASE.
4. First choice at a lone tree equals BASE's formula (table test); see departure 1.
5. `portable-math` passes.
6. One call: lone tree about 0.1 to 0.26 µs, three in line 0.06 to 0.3, else unchanged. `Heat.update` test passes.
7. Golden heats and rival policy pass.

Of the new tests, 6 fail at BASE; the other 4 fail on planted faults.

## Checks
- `pnpm test` at `b6a6042`: 2162 tests, 2160 pass, 0 fail, 1 skipped, 1 todo. The first run, at `af17c71`, failed on the seed above, as did the 13-file command (295 of 296). I did not repeat that command; the full run covers its files.
- Format, build, offline and size pass (last three at `af17c71`; only a test changed since). All JS 579.6 of 581.6 KiB.
- `holds.test.js` 46-58 s (BASE 51-57); `capture-holds` 2.6-2.8 s (2.3-2.8).
- `holds.js:14-15` comment corrected.

## Wording
- **ADR 0060:80**, replace "It then aims 2.2 m to one side.": "It then aims 2.2 m to one side and keeps to that side until it is past. A tree on its own snow that this way would pass within 1.7 m, up to 5 m past the struck one, is passed on the same side. If it is too late to get across in front of one, the rider waits until it is past."
- **ADR 0060:56**, add: "The way round a struck tree does read the trees beside it, from the snow the rider skis on. They never make a hold."
- **CONTRIBUTING:85**, add at the end: "The way round also keeps clear of the trees beside it, and the rider keeps the side it began."

## Not verified
Held-out or fresh seeds; 60 frames; a player; a browser; the other seven courses. The 0.4 s was tuned on Iceberg Lake only. I did not replay the reviewer's own case.
