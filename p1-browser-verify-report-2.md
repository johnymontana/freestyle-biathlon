**Addition to my report: commit 81db891. PASS WITH FINDINGS, no blocker in this commit.** My FAIL on ea7b680 (V1, the countdown check) stands, because 81db891 does not touch it. All figures are [run] unless marked. Your message reached me only after I had sent the first report.

## A. The tree log (81db891)

It changes only `tree-log.js` and its print in `frame-budget.spec.js`. Prettier is clean, and no CI has run on the commit.

Method: Rising Wolf in Node, 8 riders, 30 draws a second, race-worker recording, normal difficulty, compared with each rider's true position on every tick.

| Seeds, rules 2 and 3 | Decisions | Truly in time | Counted before (too late) | Counted now (too late) | In time but dropped now | Error p95, before / now | Largest error now |
|---|---|---|---|---|---|---|---|
| **22961-22990, 60 heats** | 541 | 499 | 513 (23) | 362 (**0**) | **137 (27%)** | 0.59 / 0.12 s | 0.93 s |
| 1-12, 24 heats | 203 | 188 | 192 (7) | 144 (0) | 44 | 0.62 / 0.12 s | 0.63 s |
| 13-24, 24 heats | 224 | 199 | 201 (9) | 139 (0) | 60 | 0.55 / 0.18 s | 0.92 s |

- **Main claim holds:** none of the 645 decisions it counted, over 108 heats, was too late.
- **It now undercounts,** by about a quarter over whole heats. The browser log stops near 65-70 s, where more is left out because riders have not reached the tree yet.
- **The margin is not a guarantee.** On seed 19, rules 2, it counted a decision as 0.92 s early that was really 0.08 s early.

### Findings
- **U1, should fix: the printed output does not say that it undercounts.** It shows `ridersInTime` beside `inTimeOver: 0.6`, and times with `~`. "A later one may have been in time too" is only a code comment (`frame-budget.spec.js`, `printTrees`). `metHeld` undercounts in the same way with no hint. Fix: print one line such as "at least; about a quarter of the decisions in time are left out".
- **U2, should fix: I could not reproduce the fixer's figures, and one is in a code comment.** Heats are deterministic, but no command is given.
  - Seeds 1-12: theirs 201 decisions, 178 in time, 189 before (13 too late), 131 now. Mine are in the table.
  - Rules 3, seed 4: theirs 17 / 14 / 16 (2 too late) / 12. Mine 14 / 13 / 14 (1) / 10. Two other set-ups did not match either.
  - The comment above `IN_TIME` says "0.61 s at most" for those 24 heats. I get 0.63 there and up to 0.93 on other seeds. A reader could take 0.6 for a safe bound. Fix: give the command, and say larger errors occur.
- **U3, should fix: it needs a small test.** The smallest is one made-up heat: a rider at 50 m at 2.5 s, fallen at 60 m from 3 to 6 s, at 100 m at 8 s, with a struck tree at 80 m (reached at 7 s). Decisions at 6.3, 6.5 and 7.1 s must give in time, not, not, and `held` likewise. I wrote it in a scratch copy: it passes, and it fails when the events are left out, when the margin is dropped, or when `met` keeps the old rule.

## B. Browser runs at 81db891 (keep: build 1243 with the GL switch)

| | turns | finished | on time | late | missed | unread | failed | committed | empty | median / p95 ms | seconds |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 4x, both slowed, 2 samples | 791 | 791 | 788 | 0 | 0 | 0 | 0 | 579 | 212 | 0.3 / 2.5 | 505 |
| 1x | 438 | 438 | 437 | 0 | 0 | 0 | 0 | 305 | 133 | 0.1 / 1.6 | 237 |

Both pass. The 1x run gave 59 gate steps and 43 tips. These agree with the fixer's corrected figures. Slowdown readings were 3.69 to 4.30, none refused.

## C. The countdown: old and new check, both ways

Gate check only, unchanged game, `THROTTLE=1`:

| | switch kept | switch dropped | pinned 1260 |
|---|---|---|---|
| old check, 97371ae | **passes**, 26 steps | **fails**, 11 | passes, 27 |
| new check, ea7b680 | passes, 59 | passes, 59 | passes, 61 |

- **Did the old check already pass on a healthy browser?** Yes, on both. The fixer's correction is right: the cause was the wrapper, not a slow machine.
- **What B7 still buys:**
  - The result no longer depends on how the browser draws. The old check passed by 9 or 10 steps.
  - It now asks for a delivered tip. That catches a first tip held back until after Go: 17 steps, which the step count alone would accept.
- **What it costs in truth:** each counted 1/60 s lasts about half a second to a second of real time here, so a gate with slow messages still finishes. With 300 ms added to those replies, a page really drawing at 60 Hz delivers 0 tips. The new check passes it. The old one failed it with the switch kept (14 steps) and passed it on 1260 (21).
- **Recommendation:** keep the tip assertion, count only tips to rivals (V2), and replace the pacing with empty WebGL draw calls until Go. That gave a true 60 Hz countdown on both browsers and told the good and slow gates apart.

## D. Not verified
- The tree log on courses other than Rising Wolf, or against true positions in a browser heat. My browser heats had 2 and 0 decisions.
- `pnpm test` at 81db891: not rerun, since the commit changes nothing under `src/` and no file that suite runs [read].
- GitHub's runners.

No tracked file changed, nothing pushed or posted, scratch copies removed, no held-out seed raced.
