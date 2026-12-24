<!-- The verifier's short re-check of piece T's fourth fix round at f03ca5f1. Received 2026-12-24 01:47 UTC. -->

**Verdict: PASS WITH FINDINGS** for piece T at f03ca5f1427d0030657257e7c2f3bd9462827e23. HEAD itself has no blocker, no should-fix and no new note. The two should-fix items below belong to the builders' branches. Figures are run by me unless marked [read].

**1. S2: fixed.** Seven loosenings of the seed rule (my four, plus neighbours allowed, the range between the named seeds allowed, and refusing only at first) each fail "a test that names its seeds can make a heat of no other".

**2. N1: fixed.** All seven of my old survivors are caught, none is left: the four on seeds by the test above; null check on the first entry only and the upper limit on `draw` by "a damaged trace is refused..."; the tie by "a finish that only one trace holds...". I did not replant the other 57.

**3. N6: right.** On a real trace (seed 24192), old and new code side by side:
- Two riders exchanged: "finish 2 (rider-05) in draw 5805: index is 5, not 2; only the order of the riders in the list differs". 5805 is rider-05's own draw; before it said 5656, rider-10's.
- Three rotated, 0 and 7 exchanged, two riders still out exchanged, format 1, `minds: false`: right too.
- Unchanged from a6ca1d1: equal lists, exchange with a changed time, exchange with a missing rider (both ways), one missing, one time, one message.
- Six planted faults in the new lines are all caught by "riders who differ in the finish...".
- Callers: none reads this field for a finish. B reads `first` and `text`. A (now 304d0184) reads `first`, `text`, and `field` once, for an intent (pace.spec.js:651) [read].

**4. N5: true.** An open message with worker times is accepted; one with `took`, `receive`, an error or a place is refused.

**5. Nothing else moved.** My damage script on the 30 saved traces prints exactly what it did at a6ca1d1: 30 accepted, 1,870 refused, same texts. The `src tests/fixtures` diff prints nothing.

**6. Merges.** No conflicts with A (304d0184) or B (f8926441).

| Merge | turn-trace, compare, heat-field | slow-worker as is | with the one line |
| --- | --- | --- | --- |
| A | 48 of 48 | 14 of 15 | 15 of 15 |
| B | 48 of 48 | 14 of 15 | 15 of 15 |

**7.** `format:check` passes. Alone: turn-trace 20 of 20, compare 23 of 23, heat-field 5 of 5.

## Findings

**S1, should fix, in B, and now in A as well.** A has merged B's tests/slow-worker.test.js, so both need the one-line change (`Object.assign(m, { gap: null, place: null, took: 0, receive: 0, error: null })`). Without it: "message 215 (mind.turn) has part of an answer and no gap".
- Show: merge either into HEAD, `node --test tests/slow-worker.test.js`.

**S2, should fix, in A, not caused by HEAD. A's page spec fails by chance.** "a replay with one answer a draw later, or one intent changed..." needs an intent in the 20 s smoke heat, and some heats have none: `no intent to change` (pace.spec.js:646 or so).
- It failed 2 of 5 runs on A alone and 2 of 5 on A merged with HEAD. Intents a run: 12, 0, 2, 9, 0 alone; 0, 7, 4, 15, 0 merged.
- The two trees differ only in turn-trace.mjs and piece T's test files. The page races in real time, so the heat differs from run to run.
- Fix: a longer smoke heat, or another heat when the first has no intent. Do not skip the test when there is none.
- Show: `node --test tests/browser/pace.spec.js`, several times (here with executablePath /opt/pw-browsers/chromium and `CHROMIUM_KEEP_GL_SWITCHES=1`).

**Correction to my last report.** I gave A's page spec as 4 of 4 on the merge. That heat had **0 intents**, so its replay "from its intents" showed only that the field without decisions races alike. The merged runs above with 4 to 15 intents passed that comparison, so the conclusion stands on those.

## Not verified
The whole suite, the frozen policies and coverage at this head; A's `GAME=1` proof; 60 draws or slowed pages; whole page heats; Node 24. I read the fixer's fourth report before my checks had finished. I raced only tuning seed 1 on the page, plus the seeds in the tests; the 30 traces were the saved ones. Nothing committed, pushed or posted; scratch worktrees removed.
