# Browser checks of #432: verifier's report on the fixer's round 2

**PASS WITH FINDINGS.** 3920337eda181d3b3f196d1640992a5e6cafe2a3: no blocker, 3 should-fix. V1 is cured. Fix R1 (refusals under load) before the branch joins.

Figures are run by me unless marked [read]. **pin** = Chromium 1260, the build Playwright asks for; I had it from round one and installed nothing. **keep / wrap** = build 1243, GL switch kept / dropped.

## 1. Earlier findings
| | |
|---|---|
| V1, V2 | settled (table below) |
| V3 job limit | open: workflow file, not on this branch |
| V4 | settled: "refused heat not judged" is the fixer's mutation, caught by test 7 [read] |
| V5 | open: guide wording, section 6 |
| N1 | partly: M1 |
| N2, N3, N4 | settled [read] |
| U1, U2 | settled |
| U3 | partly: M2 |

## 2. Countdown (1x; steps / tips to rivals)
| Build | keep | wrap | pin |
|---|---|---|---|
| unchanged | 59/36 pass | 59/36 pass | 57/34 pass (full 60 s) |
| P, slow publication | 12/0 fail | 12/0 fail | - |
| L, slow replies | 11/0 fail | 11/0 fail | 11/0 fail |
| only the player told | 18/0 fail | 18/0 fail | 18/0 fail |
| first tip after Go | 17/0 fail | 17/0 fail | - |
| gate ends early / every 12th frame | 16/0, 13/0 fail | - | - |

- **Cost:** nothing drawn by WebGL is exercised in the countdown, nor its competition for processor time. The 16.7 ms page peak is therefore judged under less load than before. The comment admits the graphics-card part, not the peak (note). Drawing resumes after Go.
- `src` diff is empty; `dist/` equals START's, file by file.

## 3. Refusals
| Full run | Slowdown, page before/after; worker before/after | Refused | turns | late | missed | unread | committed |
|---|---|---|---|---|---|---|---|
| 6x pin | 6.08/6.18; 5.91/6.40 | 0 | 307 | 0 | 1 | 1 | 232 of 233 |
| 6x keep | 6.41/6.01; 5.67/6.12 | 0 | 330 | 0 | 0 | 0 | 243 of 243 |
| 6x keep | 6.35/6.22; 5.60/6.03 | 0 | 356 | 0 | 0 | 0 | 268 of 268 |
| 4x keep | 4.25/4.20; 3.81/4.25 and 4.29/4.24; 3.72/4.14 | 0 | 825 | 0 | 0 | 0 | 589 of 589 |
| 4x keep | 4.24/4.07; 4.09/4.10 and 4.19/4.22; 3.72/3.59 | 0 | 770 | 0 | 0 | 0 | 543 of 543 |

All pass.

**R1, should fix: under load the check fails by refusal alone.** First readings of a fresh browser at 6x (limit 5.1), taken as the spec takes them:

| | page low | worker low |
|---|---|---|
| pin, idle | 0 of 12 | 0 of 12 |
| keep, idle | 0 of 24 | 6 of 24 (lowest 4.12) |
| pin, 4 busy processes | **8 of 8** | 6 of 8 |
| keep, 4 busy processes | 6 of 8 | 4 of 8 |

- **Is the reading wrong?** I found no sign of it. Under load the throttle itself seems to deliver less [inferred], so 0.85 should stay.
- **Chance of failure at 6x** (four refusals, p⁴, if independent) [inferred]: at p = 25% (keep, idle) 0.4%; at the fixer's 2 of 4, 6%; with 4 busy processes, near certain. For joint 4x it is p⁴(5-4p).
- **GitHub:** it uses 1260 with nothing else of ours running, so probably rare. But 12 clean launches only bound p below about 22%, and no check has run on this commit.
- **Cure, no mark loosened:** when a reading before the race is low, raise the rate asked for and read again on the same page, until it reaches 0.85 of the mark's rate; then race at that rate. Pin, 4 busy processes, 6 launches:

| Asked | page low | worker low |
|---|---|---|
| 6 | 5 of 6 | 5 of 6 |
| 8 | 1 of 6 | 2 of 6 |
| 10 | 0 of 6 | 0 of 6 (6.52 to 8.94) |

  Keep the reading after the race as it is. More pairs alone will not cure load. Reading again at the same rate helps only a little: keep, idle, still 2 of 24 low.
- **Reproduce:** start four `node -e 'for(;;);'`, then `THROTTLE=6 SLOW_RACE_WORKER=1 pnpm test:frames`. I measured the readings, not that whole run.

## 4. Marks' arithmetic
The spec uses `frame-marks.js` and holds no second copy [read]. I planted 33 faults: 22 caught, 11 survived.

- **Caught, by test:** 1: failed left out of the share. 3: late left out; larger of late and missed; pooled loss unjudged. 4: 4x median and p95 limits; p95 unjudged; p95 taken as the median; percentile one lower; `>150`. 5: waiting up to 70; unfinished bound. 6: most, spares, guard by turns, early refusal uncounted, loop ended early. Several tests: marks inverted, one sample enough, last sample only, empty in the share, unread outside the sum.
- **M1, should fix, survivors that matter:** 2% limit off for page-only 4x (the CI `browser` job); marks applied to page-only 4x; 1x/6x median limit 40 and p95 limit 80; p95 made p90; only the first sample's frames; frames unsorted; "nothing to record" check dropped. Two small tests catch all eight (tried): `marksFor` at (1), (4, page only), (4), (6), and `pool` on two samples holding 100 down to 1, expecting median 51 and p95 96.
- Notes: `>=` made `>` at 90%; lower bound on waiting dropped; refusals reset by a good sample.

## 5. Tree log
Seeds 24451-24480, rules 2 and 3, 60 heats: 532 decisions, 495 in time, 356 counted, **0 too late**, 139 left out (28%), error p95 0.22 s, largest 1.00 s. The printed line is truthful: "about a quarter", "off by a second". In the first 65 s, which is what the browser sees, it leaves out more: 99 of 248.

- **M2, should fix:** 16 faults, 7 caught, 9 survived: dropped holds counted; other kinds of hold counted; an unknown time counted as in time; in `met`, rider ignored, any tree matched, first striker included, passing before the strike; glade strikes counted; every strike a new trunk. Add a second tree, a dropped hold and an unreached tree to the made-up heat.

## 6. Guide sentences
1 to 7 are true. 8 needs a change: the page still draws its menus, and "on any machine" is too strong (142 to 181 frames in the last 3 s here). Say: "At 1× the WebGL draw calls do nothing from the line-up card to Go, so that the countdown runs in about real time."

## 7. Whole
`pnpm test`: 2,061 tests, 2,059 pass, 0 fail, 1 skipped, 1 todo. Format, build, offline, size: exit 0.

## Not checked
GitHub's runners; joint 4x on pin (cut off by the restart); page-only 4x; Node 24. My first fault builds used the wrong commit; I discarded and reran them. Nothing pushed or posted; checkout clean.
