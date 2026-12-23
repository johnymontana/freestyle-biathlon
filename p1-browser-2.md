# Browser checks of pull request #432: second round of fixes

A fresh verifier checked your work at `ea7b6802645f109e429bdd3da448a8788656d1d6` (the commit before your head `81db891`). Its report is `p1-browser-verify-report.md` on this branch. Verdict: **fail, one blocker**. Your fixes for S2 and W3 hold. The countdown check (finding B7) does not do what its comment says.

Read the report completely. It was made by running things, but it is still a report: for each finding, look for yourself first. Then fix it, or show evidence that it is wrong. Do not argue a finding away.

Continue on `claude/relate-p1-browser`, from your head `81db891331d916438a6fb8da669b8d48533a6f97`.

## What to do

1. **V1, blocker: the countdown check passes for a game in which no tip can arrive before Go.** The verifier built two broken games (its faults P and L: a slow publication and slow replies in `src/relate/race-worker.js`, outside the engine). On a page that really draws every 16.7 ms, neither delivers a tip before Go. Your check passes both. The cause it gives: the check counts time inside the engine only, and its pacing gives each counted 1/60 s about half a second of real time.
   - The check at normal speed must fail for both of those builds and pass for the unchanged one. Show all three, on Playwright's own Chromium and on the wrapper with and without `CHROMIUM_KEEP_GL_SWITCHES=1`.
   - It must not fail on a healthy machine because of a local browser setup. That was the reason for B7: the old check gave 11 gate steps on the wrapper.
   - The verifier's smallest fix: at `THROTTLE=1`, make the WebGL2 draw calls empty until Go and drop the pacing, so that the countdown is a real 60 Hz one. It says this told the three builds apart on both browsers. Use it or a better one. If any pacing stays, say what it cannot see.
   - Every comment says what the check measures and no more. Lines 58 to 60 and 357 are wrong today.
2. **V2: one tip to the player satisfies "a tip was delivered".** With `hear()` in `src/relate/gossip.js` made to return `null`, no rival ever learns a tip, and the check passes. It must fail for that build. Count a tip only when a rival received it.
3. **V4: a refused sample's lost decisions are thrown away.** A sample slowed too little for the 4x mark is still held to the limits on late and missed decisions. Losing 5% of decisions at 3.2x is worse news for the mark, not no news.
4. **N1: no committed test covers the check's own arithmetic.** Put the pooling and its limits where a unit test can reach them, and test them on made-up samples. Each of the verifier's five mutations must then fail a test: unread turns left out of the denominator or counted as committed, missed decisions left out of the numerator, 0.02 made 0.2, the guard of 150 turns removed, the share taken over all turns. The spec then uses the same code: do not keep two copies.
5. **N4:** the pooled table prints `first: undefined`. Mend or remove it.
6. **N2 and N3:** say in a comment what the slowdown reading does not see (a slowdown lost in mid-race; no upper bound). Change nothing else for them unless you find a fault.

Not yours:
- **V3**, the time limits of the workflow jobs, goes to the fixer that joins the branches. In your report, give the longest path of samples that still passes, and how long one sample took on your machine at 4x and 6x, so that the limits can be set from measurements.
- **V5**, the guide, goes to the docs fixer. In your report, list every sentence of `CONTRIBUTING.md` that your two rounds make untrue, with the true wording.

## Rules

- You may change `tests/browser/frame-budget.spec.js`, `tests/browser/race-worker-cpu.js`, `tests/mind-late.test.js`, and new files under `tests/` for item 4. Nothing under `src/`, no workflow file, no fixture.
- Never skip, delete or loosen a test. No limit is lowered: the 16-step and 16.7 ms limits, the 2% and the 90% stay. For every assertion you change, say what it guarded before and what guards that now.
- The broken builds are made in scratch copies. Never commit one.
- Seeds for Node heats: verification seeds 24041 to 24070, and tuning seeds 1 to 100. Never a seed of 100001 or above. The browser heats use the game's own random seeds; say so.

## Before you report

Run, alone on the machine, and give the results:

- the check at `THROTTLE=1` on the unchanged build and on the fault builds P, L and the `hear()` one, as a table of steps, tips and verdict for each browser setup
- one full run at `THROTTLE=4 SLOW_RACE_WORKER=1`, with turns, late, missed, unread, failed, committed, median and p95
- `node --test` on the new unit test and `tests/mind-late.test.js`, and the table of mutations with the test that caught each
- `pnpm format:check`, `pnpm build`, `pnpm offline`, `pnpm size`
- `pnpm test` as one command (`# tests`, `# pass`, `# fail`, the time; never `--test-force-exit`)
- `node scripts/relate/frozen-policies.mjs --compare 97371ae2` (0 heats may differ), and that `dist/` is the same as at your start

## Report

At most 9,000 characters: the outcome first; the commit you pushed; each finding with what you changed and the run that shows it fixed, or the evidence that it is wrong; the figures asked for under "Not yours"; what you ran; what is not verified. Mark every figure as run by you, read, or inferred. Send it with send_message to "@parent".
