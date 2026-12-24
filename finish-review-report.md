**PASS WITH FINDINGS** (no blocker). HEAD 25a6f59, BASE c73508c. All figures were run by me unless marked [read] or [inferred].

One point needs your ruling. With `relate=1` and active minds, a skip can move a rival's finish time slightly. BASE already does this when the player presses Continue once, so I grade it a pre-existing note (N1), not a blocker.

## Root cause (found before reading the diff)
BASE `src/finish/finale.js`:
- `skip()` (or a third Continue) calls `flow.skip()`, so `flow.done` is true at once.
- `enter()` then returns early because `!settled`, relying on `frame()` to run the field home.
- `frame()` starts with `if (flow.done) return`, so nothing runs the field, `onSettled` never fires and `end()` is never reached.
- `active` was `!flow.done`, so main.js also thought the flow was over while no results panel existed.

I reproduced it in Node and in all three browsers. The fix makes `frame()` and `active` test `shown !== 'results'` instead of `flow.done`.

**BASE has a second route to the same freeze.** Continue twice also freezes if the wait lasts over 6 s of frame time, because the podium hold expires while the field is still out. Shown in Node with 0.12 s frames and a stuck field: BASE never ends, HEAD shows results after 60 frames. HEAD skips the podium in that case.

## Acceptance criteria
- **(a) Met.** Node: Esc, bar Skip, board Skip, Continue x2 and x3, pad B, pad A x3. Browser: table below. The controller was tested in Node only.
  - Longest `frame()` in Node on an idle machine: 11.8 ms (7 rivals, 4 courses). Two built worst cases gave 32 to 73 ms with other work running.
  - Browser, longest animation callback during the wait: 21 to 196 ms, with two outliers. WebKit once took 419 ms (683 ms before the skip). Chromium Esc on run=1 took 3.4 s, but BASE took 6.2 s at the same point, so it is not the fix; probably first-draw shader work [inferred].
  - Drawn frames took up to about 7 s on this software renderer, before the skip as well as after.
- **(b) Met.** Exactly one settled and one results call in 96 heats x 7 ways, including mashed input during the wait. The career held the heat once in every `relate=1` browser run that reached results.
- **(c) Met without Relate.** 24 heats per rule set (3, 1b, 2, 1), 4 courses, 1/3/7 rivals, seeds 24132-24155. Times, places, scores, awards, splits, hits and events were identical across all 7 ways, and BASE = HEAD unskipped in 96 of 96. Rivals were still out in 92 of 96. With `relate=1`, see N1.
- **(d) Met.** Everyone home, then Esc: results in the same call. Continue x2: podium, then results. I ran this at HEAD only; equality with BASE is [read].
- **(e) Met.** Race, Show Off, Pursuit, Sprint and Individual use this flow; all advanced after Esc with the same results as unskipped (the Pursuit field was already home). Time Challenge, solo, tour and practice never reach it [read, main.js:3353]. Circuit in Chromium: HEAD Esc recorded once and moved to the semi-final (stage 0 to 1). BASE Esc froze with nothing recorded.
- **(f) Met.** Replay opened and closed back to the results, and "Run again" gave a second heat that could be skipped (all three engines, and offline).
- **(g) Met in Node.** Dispose during the wait: no callbacks, no ticks, bar gone. The page offers no menu or restart during the wait [read].
- **(h) Met.** `FINISH_LIMIT` (120 s) at 2 s a frame caps the wait at 60 frames. Seven rivals that never move: 60 frames, shown as DNF. Player home at 20 s: 56 frames. Ordinary heats: 1 to 22.
- **(i) Met.** Two files: `finale.js` (+4/-2, two of them comments) and `tests/finish.test.js`. main.js untouched.

## What changes for a player during the wait
main.js never reads `stage`. It reads `active` in four places [read]:
- 2702: `key()` returns false once the flow is done, so Esc does nothing more.
- 2706: other keys are blocked (pause, map, monitor, peak names).
- 2747: replay is blocked.
- 3118: the pad goes to the board's buttons (now no-ops) or to `finish.pad` (ignored).

This is right: it lasts about 8 to 22 frames, and those keys would close the board or open replay on an unfinished heat. Camera, caption bar and board stay up until the results. I found nothing that now runs later or longer than intended.

## Tests and planted faults
`finish.test.js` at HEAD: 15 pass. HEAD's file on BASE: 9 pass, 6 fail, all with `[]` instead of `['settled','results']`, which is the fault itself.

| Planted fault | Caught by |
|---|---|
| `frame()` returns once flow done | 6 tests (Esc, board Skip, Continue x3, more input, circuit, closed finale) |
| `active` false at flow end | 3 (Esc, board Skip, Continue x3) |
| field run inside the skip | 4 (Esc, board Skip, more input, closed finale) |
| callback twice (fast-forward) | 7 |
| results never shown | 8 |
| results never shown after a wait | 7 |
| one rider left out after a skip | 4 (Esc, board Skip, Continue x3, more input) |
| finish time +1 tick on skip | 3; +1 tick at the end of the wait: 4 |
| **callback twice when the field gets home in the run-out** | **survives** |
| **bar's Skip button does nothing** | **survives** |
| **pad B does nothing** | **survives** |
| **bar not removed at results / at dispose** | **survives (two faults)** |
| one rider left out in the shared `finisher()` | survives this file; I did not run other files against it |

**Stand-in page:** the CSS hook and fake `document` stay in this file's process, since `node --test` isolates files and neither script turns that off. The file passes on Node 22.12.0, 22.24 and 24.24. Under coverage flags on 24.24 it passes beside prerace and hud-field. I did not run the 3-shard command. The stand-in returns a new node for each `querySelector` and ignores `remove()`, which is why the bar faults survive.

## Browsers
Address: `/?run=13&rivals=3&seed=24131&e2e&finale&capture=1`, driven by `__rush.advance({pilot:true, settle:false})`. Against a hand-skied race, the pilot skis, the seed is fixed, `stepRace` stops at the line and personal bests are not saved. Chromium and WebKit: headless, from the pinned Playwright's own install, not the wrapper. Firefox: headed under Xvfb with `webgl.force-enabled`, since headless gave no WebGL 2. Cells give drawn frames, then seconds from skip to results; seconds reflect software rendering.

| Way | BASE | HEAD |
|---|---|---|
| Chromium Esc, run=13 | frozen | 14 f, 6.3 s (relate) |
| Chromium board Skip | frozen | 14 f, 8.3 s; relate 14 f, 15 s |
| Chromium Continue x3 | frozen | 14 f, 10.5 s; relate 14 f, 16 s |
| Chromium bar Skip by touch | frozen | 18 f, 26 s |
| Chromium Continue x2 | 58 f, 111 s | 58 f, 110 s |
| Chromium run=1, 7 rivals, seed 24133: Esc / board | frozen / frozen | 12 f, 7.4 s / 12 f, 10.4 s |
| Chromium, offline file, network blocked: Esc / board | frozen / not run | 14 f, 13.8 s / 14 f, 13.8 s |
| Firefox Esc / board | frozen / frozen | 14 f, 9.5 s / 14 f, 6.4 s (relate) |
| WebKit Esc / board | frozen (relate) / frozen | 14 f, 4.7 s / 14 f, 4.2 s (relate) |
| Skip once all home | next frame | next frame |

"Frozen" means at least 24 drawn frames and 12 s, then Esc, Enter, Space, P and I with no results. At HEAD "Save heat log" gave a file every time, and the career held 1 heat. One HEAD Continue x2 run hit my 120 s limit; a rerun passed.

## Checks at HEAD
- `format:check`, `build`, `offline`: pass.
- prerace + finish + hud-field: 31 pass. golden-heats + replay: 48 pass. Fixtures diff: empty.
- `pnpm test`, alone, 299 s: tests 1730, pass 1728, fail 0, skipped 1, todo 1.
- `pnpm size`: pass; all JS 97.3%.
- `finish.test.js` alone: BASE 1.18, 1.17, 1.19 s; HEAD 3.05, 3.01, 3.04 s. That is +1.9 s of your 15 s.

## Author's claims
- **Stand:** Esc and board Skip freeze BASE; Continue x3 does; 9/6 and 15; the `pnpm test` totals; size 97.3%; Time Challenge never uses the flow [read].
- **Partly:** "Continue twice does not freeze" holds for ordinary waits, not for one over 6 s of frame time (above).
- **Partly:** 12 to 15 frames in Chromium. I got 14, and 18 once by touch.
- **Too weak:** "intents can differ although finish results are equal". Finish results can differ too, at BASE (N1).

## Findings
**Blockers:** none.

**Should fix**
- **S1.** No test covers the bar's own Skip button or pad B, though both are early-skip paths. To reproduce, empty the button's `onclick` or pad B's `skip()` in `finale.js`; 15 still pass. Both work today, so this is only a coverage gap.

**Notes**
- **N1 (pre-existing, for the maintainer).** With `relate=1`, minds think once per drawn frame, so how fast the field is run home changes what they decide. With engine timing held fixed in Node, 2 of 15 heats changed a rival's time after a skip; no place changed. mount-brown, 3 rivals: seed 24176, rider-05 132.925 to 132.247 s; seed 24177, rider-10 114.064 to 114.042 s. **BASE gives the same two changes from one early Continue.** With real-time pacing, two unskipped BASE runs of one seed also differ, places included (WebKit, seed 24131: winning rival at 114.789 s, then 116.178 s). This strains AGENTS.md's "skipping must never change a result", but the fix did not cause it.
- **N2.** `?e2e` pages do not step minds after the line, so equal `relate=1` results there prove nothing about skipping. My coarse-step runs logged 0 intents; with 0.1 s steps they logged 4 to 14.
- **N3.** The double-callback fault in the run-out branch survives because the tests' one heat never gets home within the run-out.
- **N4.** After an early Skip from the bar, nothing on screen says the field is finishing. It is brief at normal frame rates.

## Not verified
- A hand-skied race without `?e2e`, a real GPU, a physical phone or a real controller.
- `relate=1` in a live page with minds stepping during the wait (Node only).
- `pnpm perf`, `test:e2e`, `test:frames`, `test:career`, the sharded coverage command.
- Circuit in Firefox or WebKit, or beyond the first round.

I committed, pushed and posted nothing; my scratch worktrees are removed.
