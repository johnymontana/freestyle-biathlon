# Job brief: piece H, the built mind in a browser, and the guides

This is "the job brief" of `verify.md` for the verifier of piece H, and of `fix.md` for a later fixer.
Read `common.md` first, then your role's file, then this.

- **Branch:** `claude/relate-p1-h`. Your prompt names the commit (HEAD).
- **BASE:** `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a`, the head of `claude/relate-decisions` (pull
  request #432) when the piece was begun.
- **Builder's report:** `p1-h-report.md` beside this file. Open it only at the step `verify.md` names.
- **Showcase files**, if published beside this file: `p1-h-capture.txt` and `p1-h-race.png` (section 7).
  Open them with the report, not before.

Lines marked **(claim)** could not be checked by the author of this brief. The rest was read in the code at
BASE or in the job logs named.

## 1. What this piece is

The **mind** is a rival's private Relate graph and the code that decides from it, with `?relate=1`. At
BASE a rider's graph remembers each tree it struck or saw struck, and returns the ones ahead to go
round. **Piece H adds no behaviour.** It measures that mind in a browser, keeps the checks honest for
it, and makes the guides true. So the lane's test is not H's to pass, and H must not claim an effect. Its
own question is: could its prints, tests or guides mislead whoever decides from them?

Words used below:

- **Decision read**: the one query a turn waits for. `mind.turn`, or the **wide read**
  `mind.turnAhead`, which also returns struck trees in a column `trunks`. The wide read is sent only
  while a tree the rider knows of may be ahead.
- **Record**: all a turn writes, sent to the race worker as one message and committed in one
  transaction. `mind.recordStrike` (one struck tree) runs only inside a record.
- **Hold**: a decision tied to a place, here "go round this tree".
- **Late**: the decision came after its deadline of twelve race ticks. **Missed**: it never came.
  **Empty**: a finished turn with nothing to write. **Unread**: its decision read failed.
  **Skipped**: a slot in which no turn began; no mark counts it.
- **The page's Relate time**: what message handling costs the page in a frame. The worker's own time is
  not in it.
- **Battery saver**: graphics setting `quality: 0`. Riders think at most twice a second, not five times.

**The default mind**, against which every guide sentence is checked (`openMinds` in
`src/relate/minds.js`, and the same in `scripts/relate/minds-runner.mjs`):

| Part | Default | Kept behind an option |
| --- | --- | --- |
| Tree learning | on: `knows: 'saw'`, `teach: 'strikes'` (a strike teaches whether or not the rider fell) | `knows: 'none'` switches it off; `'own'`, `'down'`, `'marks'`; `teach: 'falls'` |
| Lanes along the private route (`routes`) | off | yes |
| Lanes round believed ice and wells (`hazards`) | off | yes |
| Shortcut trial and its refusal (`trials`, `veto`) | off | yes |
| Payoffs (`payoffs`) | off; still written (`mind.report`), never ranked or chosen in a race | yes |
| Feelings; getting up from bad snow | on, unchanged | |

A default turn sends one decision read and at most one record. `map.replan`, `map.reprice`,
`mind.rank`, `mind.shortcut` and `mind.tryLine` are not sent in a default race.

Decisions of issue #430 that bear on H: 10 (payoffs stay off), 11 (the map is judged where trees stand
on the piste, elsewhere "nothing to learn, no effect"), 13 (the trial is another pull request), 15
(learning by sight ships; reading a mark is an option, off), 18 (work 2 will judge the slow-device marks
on a page that keeps real time; until then today's frame check is what there is). Decision 5 (400
held-out seeds) and 14 (a second block) concern falls and overtakes: H raced and claims nothing there.

## 2. The hard marks, and how each is measured today

From issue #430, "Hard, block a merge", word for word (M5: the lane's own rule):

- **M1.** "`THROTTLE=4` frame check: page median under 3.5 ms and p95 under 7 ms, with the race worker
  slowed as well."
- **M2.** "Late turns under 2% at 4×, over at least 150 turns."
- **M3.** "At 4× with the worker slowed, at least 90% of finished turns commit all their writes. [...] a
  decision on time from a mind that could not record what it saw does not count." The builder's brief
  and the test at BASE count only "the finished turns that had something to write": empty turns are left
  out (counted in, 490 of 669 at BASE would be 73%). Any text that gives the share must say so.
- **M4.** "WebAssembly growth over one Rising Wolf heat with seven minds under 20 MiB, and `mind-memory`
  green." (The builder's brief said "over the circuit of the memory test". The report should give both.)
- **M5.** Everything stays behind `?relate=1`, in the lazy chunk, and out of `Glacier-Rush.html`.

The registered rules for #432 (comment on #430, 2026-12-23, 14:32 UTC) say: "The other hard marks (a
silent mind equals its control; no golden heat moves; frame cost, late turns and committed records at
four times slowdown; memory) come from CI and the frames workflow on the same commit." **So no figure
of the builder's machine or of yours settles M1 to M4.**

**Frames, M1 to M3.** `tests/browser/frame-budget.spec.js`, with `tests/browser/race-worker-cpu.js`.

```sh
pnpm build                                                       # it serves dist/ on port 4185
THROTTLE=1 pnpm test:frames > <scratch>/f1.log 2>&1              # about 6 minutes on GitHub
THROTTLE=4 SLOW_RACE_WORKER=1 pnpm test:frames > <scratch>/f4.log 2>&1   # about 31 minutes there
```

- `THROTTLE` (default 4) slows the page's thread through the DevTools protocol. Chromium refuses that for
  a dedicated worker, so `SLOW_RACE_WORKER=1` runs the same built race module in a separate renderer and
  slows that too, after timing a loop there (it prints `factor`; it must exceed half the rate).
- It races a Quick Run at `?relate=1&rivals=7&run=13&perf=1` (Rising Wolf, seven minds), Battery saver,
  480 by 270, for 60 s of race time. With 4 and the slowed worker it races at least two heats, and up to
  six until 150 turns have finished, and pools them. Otherwise it races one.
- It prints for each sample: frames; page median, 95th percentile and maximum; what the slow frames paid
  for; countdown draws and gate steps (stages of opening the minds before Go); a block with timeouts by
  statement, retries, records, finished, late, skipped, missed; and per statement the count, median and
  95th percentile of engine time. Then the pooled `4x records {...}` and `4x decision deadline {...}`.
- **Never run two at once** (one port), nor beside other work. Each copy needs its own `pnpm build`.

**Memory, M4.** CI's job `mind-memory`, on Node 24:
`node --test --test-isolation=none tests/circuit/memory.test.js`. Node 22 refuses that flag;
`--experimental-test-isolation=none` works on both. It races 36 headless heats (seeds 1 to 12, three
times, rules 2, seven minds) in each of two processes, with belief history on and off.

**The two builds, M5, and size.** `pnpm build`, `pnpm offline`, then
`node --test tests/distribution.test.js` and `pnpm size` (limits in `scripts/size-budget.json`).

**The browser.** The repository pins Playwright 1.66.1, which wants Chromium build 1260 (161.0.8219.4).
The frame check needs only its headless shell. If none is found, follow `common.md`: install into a
scratch directory (`PLAYWRIGHT_BROWSERS_PATH=<dir> pnpm exec playwright install chromium`) and export
that variable for every browser run. If the download is refused, say which build you used instead, or
that you could not run it. The builder used the older build 1243 **(claim)**.

## 3. What a cloud machine can show, and what to compare with

Your timings are **indicative**. GitHub's runners give the figures that count. The workflow "Race engine
frame measurements" (`.github/workflows/mind-frames.yml`) runs at 1x, 4x and 6x for a pull request that
touches the mind or the frame test. `claude/relate-p1-h` has no pull request, so it has no such run;
the merged commit on #432 gets one.

GitHub at BASE, run 51356130541, jobs `measure (1)` 158664046584, `(4)` 158664045702, `(6)`
158664046415:

| | 1x (worker not slowed) | 4x, two samples | 6x |
| --- | --- | --- | --- |
| Page median / 95th percentile, ms | 0.1 / 2.5 | 0.6 / 3.4 | 0.4 / 4.6 |
| Turns / finished | 366 / 366 | 669 / 669 | 301 / 300 |
| Late / missed | 0 / 0 | 0 / 0 | 0 / 1 |
| Committed / failed / empty / unread | 255 / 0 / 111 / 0 | 490 / 0 / 179 / 0 | 222 / 0 / 77 / 1 |
| Share committed | 100% | 100% | 100% |
| Skipped | 38 | 59 and 70 | 85 |
| `mind.turn` calls, median / 95th, ms | 366, 1.2 / 2.5 | 347, 5.7 / 11.9 and 336, 5.8 / 12.4 | 301, 7.4 / 15.2 |
| `mind.turnAhead` calls, median / 95th, ms | none | 7, 8.7 / 16.3 and 8, 10.0 / 13.4 | 18, 9.7 / 16.4 |
| Timed out, `mind.turn` / `mind.turnAhead` | 0 / 0 | 12 / 2 and 13 / 2 | 17 / 2 |

Other GitHub figures at BASE (CI run 51356130572): page alone at 4x, 95th percentile 5.8 ms, 349 turns,
0 late. Memory, first heat 8.5 MiB; per pass of twelve heats 13.375, 0, 0 with history and 14.5, 0, 0
without (job 158664046887). Sizes: entry JS 129.3 of 167.7 KiB; **all JS 578.7 of 581.6 KiB (99.5%)**; web
build 81,461.7 of 85,469.9 KiB; `Glacier-Rush.html` 81,941.7 of 86,002.8 KiB.

**How to compare.** Put four columns side by side: GitHub at BASE, the builder, you at HEAD, and you at
BASE where you ran it.

- H changes nothing the game ships, so HEAD and BASE must build the same game. Check it:
  `git diff --stat <BASE> <HEAD> -- src public index.html vite.config.js package.json pnpm-lock.yaml`
  prints nothing, and the files of `dist/assets` have the same names in both copies (names carry
  content hashes). Then a difference between HEAD and BASE is noise, or the cost of H's new prints.
- Compare shares, medians and "within the limit or not". Numbers of turns differ between machines, and
  GitHub's page 95th percentile has been up to 3.6 times a local one at 4x, more at 1x **(claim)**. A
  larger gap, or a mark met on one side and missed on the other, is a finding to describe, with both
  figures, the browser build and the processor count.
- At 1x a slow machine can fail with "no time for an exchange before the start" (`gateMs.length > 16`).
  That happened on the builder's machine at BASE too **(claim)**; GitHub had 27 gate steps. If it fails
  for you, run it once at BASE and report both. It is not H's fault if BASE fails as well.

**Limits of the frame check, which no text may hide:** it runs Battery saver; it draws about ten frames
for each second of race; and its race clock falls behind real time when a frame runs over 0.12 s, so it
gives the worker more time than a real device would and can understate late turns.

## 4. Requirements

"Report" means the builder's report.

### The offline file and the chunks

- **H1.** `tests/distribution.test.js` fails if any of these is in the offline file, each looked for by
  name: `mind.recordStrike`; `mind.turnAhead`; the two schema statements of
  `src/relate/statements/holds.js`, which are `mind.trunkKey` and `mind.strikeSeq`; and the capture
  statements added with the holds in `src/relate/statements/capture.js`: `capture.intentSeq`,
  `capture.loadHolds`, `capture.becauseOf` (new), `capture.loadIntents`, `capture.intentLog` (changed).
- **H2.** The names stand beside those checked at BASE, and none of those is gone.
- **H3.** The test was shown failing on a build with one of them forced in. Do it yourself, in
  `<scratch>/mut`: import `./relate/statements/holds.js` eagerly from `src/main.js` and use the import so
  that it is not dropped; again with `capture.js`. The unchanged BASE test should pass on the same
  fault. A test that stops at its first name proves only that name: show that every name survives
  minifying when forced in, or its check is empty.
- **H4.** The report says which chunk of the web build holds the new statements, and that the entry
  chunk (`dist/assets/index-*.js`) does not. Find it with `grep -rl 'mind.turnAhead' dist/assets`.

### Size

- **H5.** The report gives every line of `pnpm size` at HEAD and before the wiring (commit under H7; all JS
  was 578.0 KiB there **(claim)**), says which modules the new bytes are, and says whether dead code that
  only the old options reach could come out. It must not have been removed: the comparison arm `present`
  (the mind with all old options on) needs it.
- **H6.** A budget may move only if it was exceeded, by `node scripts/size-budget.mjs --update`, with the
  reason and numbers in the report. At BASE none is exceeded, so `scripts/size-budget.json` should not
  have changed.

### Frames

- **H7.** The report gives one run at 1x and two at 4x with the worker slowed, on the built mind, and one
  of each on the base of comparison, all from the same machine and day, each with nothing else running. For
  each: turns, finished, late, committed, failed, empty, page median and 95th percentile. The report calls
  them local readings and says that GitHub gives the figures for the marks.
  - "Base" here means the code **before the wiring** (piece F), so that the two can differ. The commit
    just before it is `41bbd43714e65c87fe731e181071ab408c3ac13d`, in the history of BASE. If the report
    uses another, is it named, and is the comparison fair?
  - 4x runs on the builder's machine were stopped part-way. A run said to be missing for that is no fault.
- **H8.** The frame check also prints, for each sample: decision reads by name (`mind.turn`,
  `mind.turnAhead`) with median and 95th percentile; how many timed out and how many were retried;
  records with a strike in them; how many riders took a hold for a tree **before reaching it**.
- **H9.** These counts come from what the engine was sent, not from a second tally that could drift.
  Check the new prints against the older ones of the same run: reads by name against the per-statement
  lines, timeouts against `timeoutsByStatement`, strikes against the `mind.recordStrike` line. Say how
  a retry is recognised, and whether another message could be taken for one. "Before reaching it" cannot
  be read from messages: find where it comes from, and check it by hand for at least one hold.
- **H10.** They are diagnostics. None became an assertion that can fail by chance, unless the report
  shows from runs how often it would hold. None is called an effect, in a comment, a print or a guide.
- **H11.** The prints do not disturb what is measured. Look at when the new work runs (before or after
  the figures are taken), at any change of the page's address or of how messages pass, and whether an
  error in a new print could fail or hide a check. If an assertion moved, its text and limit are the
  same, and it still runs in every case in which it ran before.
- **H12.** The design's bar for the wide read: "at 4x, over at least two samples, no late turn", and
  decision reads that time out at most twice as often as on the base. If it is not met, no limit was
  tuned; the report gives the figures and says what the fallback would need: the trunk column as its own
  read, `mind.holds`. Judge the statement, not the machine.
  - **For your check, worked out from GitHub's logs by this brief's author:** at BASE at 4x, 29 of 698
    decision reads timed out (25 of 683 narrow, 4 of 15 wide), 4.2%. Before the wiring, at commit
    `6da3eeb` (run 51236797490), 5 of 289 did, 1.7%. That is more than twice. Each was retried in time and
    no turn was late. The two runs differ in more than the wiring (turns, runner, other fixes). Does the
    report contradict this? The bar is a design target, not a hard mark.
- **H13.** The first `mind.turnAhead` of a race at 4x is timed on its own, to show that warming it at
  seeding works (`src/relate/mind.js` sends it once while seeding): it must not be slower than the later
  ones by more than their spread. "Not shown", with the reason, is an honest answer.
- **H14.** The strike scan each turn (`perceive` in `src/rivals/perceive.js`) and the holds each
  tick (`heldSteer` in `src/rivals/holds.js`) are plain JavaScript that the monitor does not count. The
  report gives microseconds a turn and a tick, taken once in the page in a scratch build that was not
  committed. No timing code may be left in `src/`.

### Memory

- **H15.** The memory test was run as CI runs it. The report gives growth over the first heat and over the
  circuit against the 20 MiB mark, and the count of `Trunk` and `Strike` nodes for each heat **if** the
  test prints a census of nodes. (At BASE it prints none: `census` there counts bytes in the engine's
  allocator.) Changes to the test only cover the new nodes; no limit moved.

### One look at the game

- **H16.** `pnpm build`, `pnpm preview`, headless Chromium, `?relate=1&rivals=7&run=13`, a minute of race
  time: no console error, the monitor's Relate line is there and turns are counted. (The Relate line,
  key G, shows milliseconds a frame and how the course opened, not turns. Turns are in
  `window.glacierMindStats`, which exists only with `&perf=1`.)
- **H17.** A capture of that heat answers "who decided to go round a tree because of which strike" with at
  least one row. See section 7.
- **H18.** `?relate=1&rivals=3&run=1` (Logan Pass, nothing to learn) and `Glacier-Rush.html` opened from
  disk both start and race without an error. The second with the network off.

### The guides

- **H19.** `CONTRIBUTING.md`, "Rider minds", says what a mind does by default, what is kept behind an
  option and why, which tests to run (`tests/mind-trees.test.js` and `tests/mind-holds.test.js` among
  them), and where a course has nothing to learn.
- **H20.** It leaves a marked place for one short paragraph on the comparison tool's arms, which piece G
  writes, and for `tests/minds-equal.test.js`, which G adds and which is not on this branch. The report
  says so. A guide must not tell a reader to run a file that does not exist here.
- **H21.** `README.md`, `docs/gameplay.md` and `docs/balance.md` say nothing the new defaults made false (a
  rival planning a route on its private map, refusing a shortcut, acting on learned payoffs), changed in
  as few words as it takes. Nothing that does not exist yet is described: marks in the snow, riders
  telling each other in a race, the shortcut trial as a working default.
- **H22.** `AGENTS.md`, the item that begins "With `?relate=1`, every heat with a field". Its sentence "let
  one rider think per frame, pace engine calls across frames and skip a turn when Relate has spent 2 ms"
  is out of date. The proposed replacement: "let one rider think at a time and skip a turn when Relate has
  spent 2 ms of the page's time. With the race worker that counts only messages, and a turn's calls
  follow one another. Without it they are paced across frames." Also proposed: the two test files of H19
  in that section's list. **This file is standing instructions for agents, and only the maintainer can
  approve a change to it.** So: the report quotes old and new text; if the file is unchanged, that is
  right and not a finding. If it was changed, report it to the orchestrator as needing the maintainer's
  word. Either way check the proposed text against `src/relate/scheduler.js` and `frame()` and `pace()`
  in `src/relate/minds.js`.
- **H23.** Words, in every text H wrote: no rider knows a tree more than 80 m ahead (`VIEW.ahead`), and a
  course is ridden once, so never "for the rest of the heat"; a hold is a decision, not a turn of the
  skis, so "decided to go round", never "went round"; counts are not effects.

### The report, and handing over

- **H24.** `pnpm format:check` and `node --test tests/distribution.test.js` after a build pass. The builder
  did not run the whole suite, as told. A verifier does.
- **H25.** The report gives the commit, each file changed, each changed test with its old and new assertion
  and why it is no loosening, every proof with its command marked run, read or estimate, every departure
  from the brief, and what was not done.
- **H26.** A defect found under `src/` or `scripts/relate/` is in the report under "For the piece that owns
  <file>" with the measurement that shows it, not repaired here (exception in section 8).

## 5. No limit raised, no test loosened

These are the numbers at BASE in the files H may edit. Diff each. **Any raised limit, wider tolerance,
dropped case or skipped test is a blocker**, whatever the reason given. Refreshing the size budget is
the one exception, on the terms of H6.

- **`tests/browser/frame-budget.spec.js`**: `RACE_SECONDS` 60. `MEDIAN_MS` 3.5 at 4x, else 4. `P95_MS` 7 at
  4x, else 8. With `THROTTLE === 4 && SLOW_RACE_WORKER`: `FINISHED_TURNS` 150, `MIN_SAMPLES` 2, `SAMPLES`
  6; otherwise 1, 1, 1. `COMMIT_SHARE` 0.9. `late / turns < 0.02` at 4x. `RUN` 13, `rivals=7`,
  `quality: 0`, `adaptive: false`, 480 by 270. `WAIT` 1,800,000 ms. Some turn had something to record.
  Every sample: one race worker started; over 100 frames; more decisions in the second half; median and 95th percentile
  under the limits; no page error; `committed + failed + empty + unread === finished`; `failed` false; a
  worker in use. At 1x: countdown peak above 0 and at most 16.7 ms, and more than 16 gate steps.
- **`tests/browser/race-worker-cpu.js`**: slowdown `factor > rate / 2`; seven private graphs opened; seven
  distinct snapshots; the calibration loop (nine runs of 5,000,000, the third fastest).
- **`tests/circuit/memory.test.js`**: `LEFT_IN_USE` 16 KiB, `ALL_CLOSED` 128 KiB, `HEAT_MIB` 20,
  `SESSION_MIB` 22.5, history at most 1.25 times without it over three heats, 36 heats.
- **`tests/circuit/memory-run.js`**: seven minds, all closed; over 1,000 turns a heat; `late + errors`
  equal to 0; repeats equal the first pass in their counts; rules 2; seeds 1 to 12.
- **`scripts/size-budget.json`**, bytes: entry JS 171707, all JS 595532, web build 87521216,
  `Glacier-Rush.html` 88066821.
- **`tests/distribution.test.js`**: 45 scenery layers, 14 crest files, 14 packs, the exact list of lazy
  files, and each forbidden pattern.
- **Limits quoted in `CONTRIBUTING.md`** must still equal the tests'.

## 6. Must not change

- **N1.** Nothing under `src/`, `scripts/` (but `size-budget.json`, H6), `.github/`, `docs/adr/`,
  `src/assets/`, `tests/fixtures/`, nor `package.json`.
- **N2.** The rules of `common.md`. With an empty diff under `src/` and `scripts/relate/`, the frozen
  policies, the silent mind and the tape cannot have moved: show the empty diff, and run their tests once.
- **N3.** No assertion deleted. For each touched test file, compare the number of tests at BASE and HEAD.

## 7. The showcase capture and screenshot

They go into the pull request's showcase note. **Both must come from an unedited heat:** a real run of the
built game, no rows, riders or trees placed by hand, no query run on made-up data.

- **The capture:** the printed answer of `node scripts/relate/load-capture.mjs <file>.json`, whose section
  "who decided to go round a struck tree, and why" (statement `capture.becauseOf`) has at least one row:
  the rider, when it decided, how it knew, whose strike and at what time. A decision that came after the
  rider passed the tree, or a rider that struck it all the same, must be said beside it.
- **The screenshot:** one of the race on Rising Wolf, at twice the device scale (`deviceScaleFactor: 2`).
  It must show what its caption says: if that is a rider going round a struck tree, can a viewer see both?
- If the files are not beside this brief, say so.
- **Make your own capture once:** open the built game at `?relate=1&rivals=7&run=13&capture=1`, pick a
  rider and start, hold Arrow Up for a minute or more of race time, press Escape, choose **Save heat
  log**, and load the file with the command above. `raceSample()` in the frame test shows the
  first steps. If there is no row, race once or twice more and say how many you needed.
- For one row, check in the JSON that the strike is an event of kind `tree`, that it happened before the
  decision, and that the deciding rider was near enough to see it (80 m ahead or 20 m behind).

## 8. Files this piece may change (for the fixer)

- `tests/browser/frame-budget.spec.js`, `tests/browser/race-worker-cpu.js`, `tests/distribution.test.js`.
- `tests/browser/tree-log.js`: a new helper of the frame check **(claim)**. Not in the builder's list; the
  verifier says whether it was needed and disclosed. The fixer may edit it.
- `tests/circuit/memory.test.js` and `memory-run.js`: only to cover the new nodes, never a limit.
- `scripts/size-budget.json`: only by the script, only if a budget is exceeded.
- `CONTRIBUTING.md`; `README.md`, `docs/gameplay.md`, `docs/balance.md` only where a sentence about rider
  minds is not true.
- **Other pull requests.** `common.md` says to stop if another open one changes a file you need outside
  the lane's folders. On 2026-12-23 #432 and the lane's old drafts #408 and #409 changed some of these.
  They do not stop you (decision 2 replaces the drafts). Check again: any **other** one does.
- **Not `AGENTS.md`**, unless the prompt quotes the maintainer's own approval of the text.
- Nothing under `src/` or `scripts/relate/`. One exception: a one-line fix you can prove with a test, in a
  commit of its own, listed under "Changes outside my files".

## 9. What to check beyond `verify.md`

1. **The game itself is the same** (section 3), then the diff of every number (section 5).
2. **The frame check at HEAD**, alone: once at 1x, once at 4x with the slowed worker. Read the prints
   against each other (H9).
3. **If time allows, the wiring's cost:** `git worktree add --detach <scratch>/prewire 41bbd43`, install,
   copy HEAD's `tests/browser/` in, build, and run at 4x (another 15 to 35 minutes), next to your 4x run at
   HEAD. Give shares. One run a side shows a direction at most.
4. **Mutations.** At least eight, three of your own. Suggestions: a statement forced into the offline file
   (H3); one name misspelt in the new list; retries counted twice; the strike count taken from the wrong
   message; "before reaching it" turned round; a page error during the new prints; the memory run with
   `knows: 'none'` (does anything notice that no tree is learned?). A diagnostic without a test is no
   blocker; a wrong figure in it is a wrong result.
5. **The memory test** on Node 24 if you have it, else on Node 22 with the older flag.
6. **The guides, sentence by sentence.** List every sentence about rider minds in `CONTRIBUTING.md` (the
   section "Rider minds" with its subsections, and the capture section), `README.md` (the table row
   "Course graph and packs"), `docs/gameplay.md` (the item on `?relate=1` in the heats section),
   `docs/balance.md` and `AGENTS.md`: changed or not, true or false at HEAD, and the line of code that
   settles it. Figures in a guide need a source. Known ones, all on tuning seeds, falls at a tree in the control a heat: Rising Wolf about 10, Garden Wall 1.5, Numa
   Woods 0.03, Logan Pass and Lake McDonald none. **A guide that says what the code does not do is a
   blocker**, except the arms (next point).
7. **Finding T8 of the review of BASE**, a claim to test, not a result. It says that `CONTRIBUTING.md`
   lines 95, 97, 99 and 130 at BASE describe comparison arms (`map`, `payoffs`, `what-if`, `knowledge`)
   that switch off what is already off, so they race the same heats as the mind and read as "no effect".
   The reviewer's command, here on tuning seeds:

   ```sh
   node scripts/relate/compare.mjs --courses rising-wolf --seeds 2 --rules 2 \
     --ablate map,payoffs,what-if,knowledge --workers 2 --save-baseline <scratch>/t8.json --json \
     > <scratch>/t8-report.json
   ```

   In `t8.json` compare each arm's row with `mind`. Then say which guide sentences still describe those
   arms at HEAD. **The arms belong to piece G.** A sentence about them may have to wait for the merge:
   report it for the orchestrator, and do not grade H for it. Lines 180 and 182 at BASE (payoffs "remain
   available in either learning mode"; `pisteVetoes`, "the what-if ablation") may be the same case.
8. **Seeds.** H is judged on no heat result; a block in the prompt may stay unraced. A Quick Run in the
   browser draws its own random seed, usually a large number. That is no breach.

Time: about two hours of machine time without point 3, one job after another (an estimate: frames 40
minutes, `pnpm test` 16 or more, memory 3, the rest builds, mutations and captures). Read the guides while
nothing timed runs. If time runs short: points 1, 2 at 4x, 6, 4, then the rest.

## 10. Known open, not this piece

Do not grade H for these. Say of each you meet whether it still shows.

- **Piece F.** BASE holds the wiring as first built. Fixes on another branch are not in H. F's second
  verification left two "should fix" points: (1) after a **failed** record, an outside
  source of trees can teach a rider a turn or two earlier than its graph would; (2) no test fails
  if the comparison's runner taught by `'falls'` while the game teaches by `'strikes'`. An earlier point,
  fixed there and open here: a strike that can never be written blocks every later record. **How to
  tell:** all of that lies in `src/relate/minds.js`, `scripts/relate/minds-runner.mjs` and their tests.
  H's diff there is empty, so any fault in those files is not H's.
- **The comparison and judging tools** (`marks.mjs`, `measure-plan.mjs`, `comparison-plan.mjs`,
  `effects.mjs`): the same review found faults there, none in H's files.
- **Design records 0054 and 0055** still call routes, payoffs and the trial "implemented" without saying
  that they are off. Another piece corrects them.
- **A default mind still loads its map**, which no default turn reads **(claim)**. It costs opening time
  and memory; whether to skip it is open.
