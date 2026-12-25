# Final report of the browser-checks fixer at the wrap-up (2026-12-25, 14:46 UTC). A claim, not checked.
Round 3: all four items coded and pushed; full suite NOT run on this head.
Head d1dbb76d68323003fbf7c09818fd0c2adff3c1d6 on claude/relate-p1-browser. Tree clean, all runs stopped.

R1 done. Launches of 15 s races, refusal-only failures / passes:
- 6x loaded: before 3/0 of 6, after 0/0 of 6
- 6x alone: before 0/6 of 6, after 0/6 of 6
- 4x loaded: before 0/0 of 2, after 0/0 of 2
- 4x alone: after 0/2 of 2; before not finished (stopped)
Refusals no longer fail it, but under load it still fails every time on the page marks (6x median 4.0-5.3 ms or p95 18-21; 4x p95 15.5-15.7). So a loaded machine still gives a red check. No limit moved. Counted 6x loaded samples measured 5.3-9.1x before the race; one worker read 4.64x after it (that launch failed anyway).
M1 done: 17 planted faults, all caught. M2 done: 12, all caught. Countdown comment done.

Run on this code: format:check passes; tree-log, frame-marks, mind-late tests 17 pass, 0 fail.
Not run on it: pnpm test, build, offline, size, 60 s races, 1x, Chromium 1260 (used build 1243), GitHub runners.

Next session: a finer step than a third of the rate would overshoot less (one page read 9.07x at 8 asked); untried. CONTRIBUTING needs: "Where a reading before the heat is low, more is asked of the throttle, up to twice the rate, and the heat is still judged by the rate it is named for."
