# Work 5, "inspect": build design

How to read the figures. "Second reading" means the report `work5-survey-check.md`. "Read in the code" gives a file and line at cc565eda, built on pull request #432. Line numbers will move: search by name. Everything else is "to be measured".

## 1. Purpose

Work 5 lets a developer look inside the riders' graphs during a race and ask why a rider did something. Today looking changes the race. After this work it does not. It is a developer tool: it changes nothing a player sees and no rider outcome. Its own marks (decision 28):

1. Looking leaves a simulated heat identical.
2. No debug message reaches the race worker.
3. Every panel answers within 250 ms on a device four times slower (decision 31).

The pull request says that an identical heat is proved **only on a simulated clock**, which counts the mirror's page time, and any slowing of the race worker by it, as zero.

### What each view shows that plain data could not

A `Map` could give any single sentence below. The graph earns its place where the answer is a path or the question is new.

| View | What it adds |
| --- | --- |
| Overlay | The path the query walked, lit in the drawn graph: rider, how it learned, whose strike, which trunk, which spot. |
| Inspector | One walk returns a belief, its earlier values in order, what caused each change, and the rider who told it or the event that was seen. |
| Explorer | Any new question, typed as Cypher against a rider's own graph. |

## 2. State

### What exists

| Statement | Where |
| --- | --- |
| The debug module calls `field.watch()`. From then on each turn also records traffic and every witnessed event. | `src/relate/debug.js:34`; `src/relate/minds.js:830`, 915 |
| Overlay and inspector both read through the race worker. Live reads first wait for the field to settle. | `src/relate/debug.js:42`, 52-66, 122-135 |
| The game does not call the field's `frame()` in a pause, so engine time spent on replies in a pause counts against the first frame after resume. | `src/relate/minds.js:927-931`; `src/main.js:2044`, 3218 |
| The inspector runs every export of its catalog in one snapshot, and joins revisions to beliefs in JavaScript. | `src/relate/inspect.js:14-37`; 112 and 129-132 |
| The deciding query returns `why {how, rider, t, seq, heat, trunk}` from its own walk. The hold keeps it in the heat's intent log, as page data. | `src/relate/statements/holds.js:66-83`; `src/relate/think.js` (`holdsFor`); `src/relate/minds.js:804` |
| An intent that only carries holds never becomes an `INTENDS` link. | `src/relate/minds.js:825-826` |
| No view reads the `Seen` cause of a revision. | `src/relate/statements/history.js:42-50` |
| `graph.mind` draws trunks and strikes, but no `Revision` or `Cause`, and returns the whole `Self`. | `src/relate/statements/graph-view.js:38-58` |
| The explorer races rules 2 for six seconds and then stops. | `scripts/relate/explore-store.js` (`snapshot`) |

### What was measured (second reading)

Tuning seeds 1, 2 and 4 only, simulated at 30 drawn frames a second. "11 of 11" is one Garden Wall heat.

| Finding | Figure |
| --- | --- |
| Overlay on the race worker, 4x slower simulated device | intents changed in 3 of 3 heats, events in 2 of 3 |
| `watch()` alone, no overlay | the same: 3 of 3 and 2 of 3 |
| A pause that copies eight minds, 4x, one heat (Rising Wolf, rules 2, seed 1) | with a page cost for replies (4.4 microseconds per KB, times four) the heat differs afterwards through the race worker and is the same from a mirror; with a cost near zero it is the same either way |
| Closed against mirror | identical in 4 of 4 simulated heats |
| Mirror graph against race graph | equal in 11 of 11, apart from `NEAR` and the live fields of `Self` |
| Lag of the mirror behind the commit | median 10 ms, p95 26 to 30, worst 64 to 83 |
| First hold for a struck tree in the heat looked at | 45.8 s. Six seconds of racing shows none. |

### What is ruled out

| Idea | Why not |
| --- | --- |
| Cheaper reads, reads only in a pause, or copies on demand, from the race worker | Each needs messages to it. `watch()` alone changes heats, and so does a pause that reads. |
| Keep `watch()` and copy its records | The riders' own graphs would still differ from an unwatched race. |
| A test that a real browser heat is identical | Two real heats always differ. |

### The six points of the second reading

A pause changes a heat: all views read the mirror only (A). Simulated proof only: must-fail arms (B) and a browser measurement (section 5). `src/main.js` needs no edit: `raceEngine()` reads the flags (A). Shared files: one owner per file and wave. Size: question (a). Test rule for the reason: remove a link of the walk, not `BY`, and the row must vanish (C).

## 3. Pieces

### First commit, before A and E1 start

`tests/graph-layout.test.js` tests both `debug.js` (A) and the drawing (E1). Move its `graphFixture` and the three tests that use it (lines 7 to 146) unchanged into a new `tests/debug.test.js`, which A owns. The rest of the file stays and is E1's.

### A. The mirror

A second worker, running the unchanged `race-worker.js`, gets every committed write and answers all inspection reads.

**Builds**

- `src/relate/mirror.js`: `mirrored(engine, start)` returns an engine with the same methods, plus `mirror`. `start()` opens the second worker and resolves to its connected engine, or null. `raceEngine()` passes the real one, B's loop the simulated one.
- `engine.mirror` has `status()`; the reads `readSnapshot(handle, steps, samples)` and `call(handle, statement, params, samples)`, which `graph-reads.js` uses; one write, `perceive(handle, params)`, for the tap; `memoryBytes()` and `pageTime()`. All take the race engine's handles.
- `raceEngine()` imports it lazily, only with `minds=debug` or `graphs=debug`. If `mirror.js` or its worker cannot load, `raceEngine()` catches it and returns the race engine with the mirror `off`: looking must never move the race to the page engine. The mirror's connection does not get `glacierRaceProbe`, which counts race messages.
- One `new Worker(...)` for both, in a helper in `race-client.js` that takes the name: `(name) => new Worker(new URL('./race-worker.js', import.meta.url), { type: 'module', name })`. Browser checks tell the workers apart by `name: 'mirror'`. **No second literal anywhere:** the plugin `relate-module-workers` in `vite.config.js` rewrites only the first in `race-client.js` and in `career.js`; any other would get its own copy of the worker, loader and catalogs. The plugin leaves the options alone, and the build tool (7.3.8) accepts a variable name while `type` is a literal (read in its code, not run).
- `field.tap(listener)` in `minds.js`: hands out `{ rider, t, situation, near, seen }` as a turn starts. It writes and sends nothing. `field.watch` stays: the explorer, `tests/mind-loop.test.js` and B's must-fail arm use it.
- `readSnapshot` in `race-client.js` takes a third argument, `samples`, as `call` does. It feeds the read time the overlay shows.
- `debug.js`: no `field.watch()`, no wait for `settle()`, both views on `engine.mirror`. The `spent` it gives the overlay is the page time of the race engine **plus** that of the mirror since the last frame. The riders' own budget still counts the race engine only.

**The status.** `engine.mirror.status()` returns `{ state, reason }`. With a debug flag set, `engine.mirror` exists even if the second worker never started.

| State | Meaning |
| --- | --- |
| `starting` | Not yet `ready`. Writes and reads queue in order. No answer in 30 s: `off`, and the queue is dropped. |
| `live` | The oldest open message is at most 250 ms old. |
| `behind` | It is older than that. Goes back to `live` by itself. |
| `off` | Failed or absent. Final until the page is reloaded. Reads return null at once. |

The game opens one race engine for each page (`loadRelate` in `src/main.js`), so one mirror serves every heat of that page. Never start it again at the next heat: the new copy would lack the course graph and meet handles it does not know.

`debug.js` shows the state and reason ("Inspection is off: ... Reload to start it again."), and nothing when `live`. It does so with either flag alone. A missing `engine.mirror` (race on the page engine) is `off`.

**The results screen.** `heat-session.js` waits for `snapshot()` before it reads the result rows, so a stalled mirror could hold them for 30 s. In `debug.js` that promise settles within 1 s, and at once when the mirror is `off`. A panel read too late says "Read unavailable".

**Rules for the wrapper**

| Case | Rule |
| --- | --- |
| Which calls are copied | `create`, `seed`, `openBundle`, `writeSteps`, `record`, writing `call`s, `free`, and `trial` from work 1b. Never reads, failed writes, or a transaction with `rollback: true`. |
| When | Only after the race worker has reported the commit. |
| Parameters | `structuredClone` when the call is handed to the race worker, before its answer is awaited: `minds.js` changes some records later in place. In a buffered transaction, clone at each call. Send the clone after the commit; drop it if the write fails. |
| Transactions | Buffer the writing calls in order, for both graphs of a pair. Send them as one group at commit. |
| Null results | `transaction` returns null for a failed commit and for a callback that returned null (`race-client.js:113`). Box the callback's value, `async (...a) => ({ value: await fn(...a) })`. A null box means no commit. |
| The 8 ms limit of a plain call (`engine.js:11`) | Send single writes through `writeSteps` and single reads through `readSnapshot`. Both run in a transaction, which lifts the limit: a write the race worker finished must not time out here. If `begin` fails on a read-only course pack (check), read packs with a plain call and report a timeout. |
| Shape of the wrapper | Own, enumerable methods, because `gossip.js:140` spreads the engine. Copy property descriptors, so that `failed` stays a live getter. |
| Handles | A map from race handle to mirror handle. A write to an unknown handle sets `off`. It is never read from the race engine. The tap's `perceive` is the exception: for a mind already freed it is dropped and never sent, so the end of a heat cannot switch inspection off. |
| Failure | A failed write or a dead worker sets `off`. A failed read, or a read of a freed graph, is null for that panel only. No page-engine fallback, no write skipped. |

**Traffic: the selected rider only.** All eight cost more (section 7). `debug.js` keeps each rider's last tap on the page. It sends the selected rider's as it arrives, and again when the selection changes: the whole `situation` and `near`, with the statement `mind.perceive`. Not with `perceive()` in `record.js`, which notes what it wrote on the race's own mind. Witnessed events from the tap are listed as "seen this turn". The tap never writes `:Seen` rows. The copy has those the rider's own record wrote: events it reacts to and the fall behind a crash (`wanted` in `minds.js`; 3 to 15 per mind, second reading). Call an event "kept" only if the copy holds its number (`Seen.seq`).

**Owns:** `src/relate/mirror.js` (new), `src/relate/race-client.js`, `src/relate/debug.js`, `src/relate/minds.js` (the tap, and the comments on `watched` and `watch`), `src/relate/record.js` (the comment on `writeTraffic` only), `tests/mirror.test.js` (new), `tests/debug.test.js` (new, from the first commit), `tests/race-client.test.js`, `tests/distribution.test.js`, the new decision record, `docs/adr/README.md`, `CONTRIBUTING.md`, `AGENTS.md`, and `scripts/size-budget.json` if the budget must move.

**Tests in `tests/mirror.test.js`**

- every method of the race engine is classified as write, read or plain
- a write reaches the mirror only after its commit
- a failed or rolled-back write never reaches the mirror
- a transaction whose callback returns null and commits is still copied
- a pair commits to both copies or to neither
- a parameter changed while the race worker still works on the write, or before a transaction commits, does not change the copy
- the mirror graphs equal the race graphs after a heat, apart from `NEAR` and live `Self` fields
- a dead mirror leaves the race running, says inspection is off, and no read falls back to the race engine
- when the race worker dies, `failed` turns true on the wrapped engine, `onFailure` fires, and the riders go on as without a mirror
- when `mirror.js` or its worker cannot load, the race still runs on the race worker and the mirror is `off`
- writes made while the mirror starts arrive in order
- the status is `behind` after 250 ms without an answer and `live` again after it
- one mirror serves two heats: the graphs of the first are freed and those of the second are equal
- a mirror that is off stays off in the next heat, which races as without it
- a tap, or a change of rider, for a freed mind is dropped and the mirror stays `live`
- replies to the mirror are not charged to the riders
- the tap sends nothing and an unwatched field keeps the same `:Seen` rows

**Test in `tests/race-client.test.js`:** "`raceEngine()` without flags starts one worker and no mirror". It also finds no `mirror` import and the base engine unwrapped.

**Tests in `tests/debug.test.js`.** In the fixture the race engine throws on any read. Only the assertions that a read waits for a turn go, **by design**, and the pull request says so. The 2 ms limit, the four reads a second and the quiet cases stay, re-timed where the wait set their times. The gate-tips test stays as it is.

- a read goes to the mirror while a turn is in flight and never to the race engine
- no read starts in a frame that has spent 2 ms on Relate, whichever engine spent it (#383)
- reads keep to four a second, counted from when a read ran (#383)
- no read starts when hidden, in replay or disposed
- one of the two flags alone still shows why inspection is off
- a stalled mirror holds the results for at most 1 s
- only the selected rider's traffic is sent, and a new selection sends its last

**Acceptance checks**

```sh
node --test tests/mirror.test.js tests/debug.test.js tests/graph-layout.test.js tests/inspect.test.js \
  tests/mind-loop.test.js tests/race-client.test.js tests/distribution.test.js tests/adr.test.js
grep -n "field.watch" src/relate/debug.js           # no line
git diff --stat origin/main -- src/main.js src/relate/race-worker.js src/relate/race-host.js   # empty
pnpm build && pnpm offline && pnpm size
ls dist/assets/relate/race-worker-*.js              # exactly one file
```

Start `pnpm dev` once with `?relate=1&graphs=debug`: both workers must answer.

**Must not touch:** `src/main.js`, `race-worker.js`, `race-host.js`, `engine.js`, `heat-session.js`, anything in `src/rivals/`, any file of B, C, D or E1.

### B. The proof

Same pull request as A. A without B is not finished.

**Builds**

- `tests/inspect-loop.js`: one heat on the simulated worker of work 2, with a script of inspection acts: switch panel, switch rider, pause, inspect all, resume, seek in replay. A pause needs a step of its own: `field-loop.mjs` refuses a draw without ticks, the slow worker's `draw()` does not.
- `tests/inspect-identity.test.js` (short heats, in `pnpm test`), `scripts/relate/inspect-check.mjs` (the full matrix of section 5) and `tests/browser/inspect.spec.js` (answer times, real-device comparison).
- `--arm closed` of `inspect-check.mjs` runs on a commit without this work. So at the top `inspect-check.mjs`, `inspect-loop.js` and `slow-worker.mjs` import no file this work adds (except each other), no export the base lacks, and not `debug.js`. What they do import, the base has: `slow-worker.mjs` takes `race-client.js`, `race-host.js`, `field-loop.mjs` and `turn-trace.mjs`; the loop needs `minds.js` and `held-out.mjs`. An arm that needs `mirror.js` or `debug.js` imports it when it runs. The output of this arm names no commit and no real time.
- An option in `tests/browser/pace-harness.js` (work 2's real-time page, which calls `connectRace` itself): a second worker, the engine wrapped with `mirrored()`, and panel reads at the overlay's rate.

**The simulated mirror, in `scripts/relate/slow-worker.mjs`.** B adds:

1. A second worker with its own engine instance, queue and time table, on the **same** clock.
2. The answers of both reach the page in one order, by due time. On a tie the race worker's comes first.
3. An option that makes race work take longer while it overlaps with work of the mirror.
4. An option that adds the page's cost of mirror messages to the time the draw keeps the page busy, which both workers share.
5. `receive` also gets the size of the reply. Without it a large copy is as cheap as a small one, and the pause arm cannot fail.

Points 3 and 4 are on only in the last must-fail arm, so the passing arm leaves both costs out. The present tests in `tests/slow-worker.test.js` pass unmodified; B adds tests for points 1 to 5.

**Held-out seeds.** `inspect-check.mjs` and `inspect-loop.js` call `guardSeed` (`scripts/relate/held-out.mjs`, on #432) before they build anything. `tests/held-out.test.js` has two lists. The first must equal the files under `scripts/` whose text has `new Heat(` or `startHeat(`. The heat is built in `tests/inspect-loop.js`, so B's tool does not belong there. B adds both files to the second list, where `scripts/bench.mjs` stands, each with its number of `guardSeed` calls. E2 does the same for its capture script.

**Owns:** the four files above, `scripts/relate/slow-worker.mjs`, `tests/slow-worker.test.js`, `tests/browser/pace-harness.js`, `tests/browser/race-worker-cpu.js` (slow and record both workers by name), `tests/held-out.test.js`, `scripts/test-shards.mjs` (a new file needs no entry; add the time of a slow one). `package.json` only if the browser check gets its own script.

**Tests in `tests/inspect-identity.test.js`**

- a heat with both debug views on is the same heat, message for message and tick for tick
- pausing to inspect every rider leaves the rest of the heat the same
- the heat replays from its tape with the mirror on and with Relate absent
- no `graph.` or `inspect.` message reaches the race worker
- the comparer reports a difference when (four tests) the views share the race worker; `watch()` is on; a pause reads from the race worker; the mirror slows the race worker, or the page

The last four must fail the comparison. If one comes out equal, change the seed or the heat length. Never loosen the test.

**Acceptance checks**

```sh
node --test tests/inspect-identity.test.js tests/held-out.test.js tests/slow-worker.test.js
node scripts/relate/inspect-check.mjs --courses rising-wolf,garden-wall,logan-pass --seeds <tuning seeds>
THROTTLE=4 node --test tests/browser/inspect.spec.js
```

With the debug flags off, the messages must equal the base commit's. Commit first: B's files go over a checkout of the base. Run this as one script under **bash** (zsh does not split `$closed`). If it stops early, run its last line before the next try.

```bash
set -e
head=$(git rev-parse HEAD)
git worktree add --detach ../inspect-base "$(git merge-base origin/main HEAD)"
(cd ../inspect-base && pnpm install --frozen-lockfile && git checkout "$head" -- \
  scripts/relate/inspect-check.mjs scripts/relate/slow-worker.mjs tests/inspect-loop.js)
closed="node scripts/relate/inspect-check.mjs --arm closed --courses rising-wolf,garden-wall,logan-pass --seeds <tuning seeds>"
$closed > ../closed-head.txt
(cd ../inspect-base && $closed) > ../closed-base.txt
test -s ../closed-head.txt                        # not empty
diff ../closed-base.txt ../closed-head.txt        # no difference
git worktree remove --force ../inspect-base
```

The base must hold work 2's simulated worker, which is merged before B starts. This comparison calls `connectRace` itself. That `raceEngine()` starts no mirror without flags is tested by A.

**Must not touch:** anything under `src/`, and `tests/browser/pace.spec.js`.

### D. The explorer

**Builds**

- A rules choice, 3 by default, and a stop time, 60 s by default. The text says how long that takes (to be measured).
- The riders shoot as the game's do. `snapshot` passes `mindedField(brains, { graded })` from `src/rivals/minded.js` as the policy, as `src/main.js` does, with `graded` true when the ruleset has `range: 2`. Plain `minded` leaves `graded` false, and `startHeat` cannot set it. If the rules choice also reaches the 20 s sample, which races `v2`, that takes `v3` when graded.
- A worked example, "why did this rider go round that tree?", that takes the first tree hold in `heat.intents`, opens the graph of the rider who made it, and runs the reason walk with the parameters of its cause. If there is none, it says so and names the course, seed and time. No report has a hold before 60 s in the explorer's own default heat under rules 3. So race a few tuning seeds first, and choose the default seed or stop time so that the example finds one.
- Examples for a belief's history and a feeling's causes.
- #432's two `guardSeed` calls stay: `tests/held-out.test.js` counts them.
- The page works at 360 px without scrolling sideways.

**Owns:** `scripts/relate/explore-store.js`, `explore.js`, `explore.html`, `explore.css`, `src/relate/statements/explore.js`, `tests/explore.test.js`.

**Tests:** "the explorer stops at the chosen time under the chosen rules"; "a tree hold in the explorer's heat resolves to one path"; "with no tree hold the example says so"; "under rules 3 the explorer's riders shoot as the game's do"; the three existing tests keep running every listed read and plan.

The rules 3 test compares the model, not the hit rate: each rival's shots come from the graded model (`marksman` in `src/rivals/policy.js`), and a plain `minded` field fails the test. The explorer has no difficulty setting, so the game's caps on stage skill (`difficultyCast`) do not apply.

**Acceptance check:** `node --test tests/explore.test.js`, then open the page and run the tree example with the default choices. It names a rider and a time.

**Must not touch:** `explore-capture.js` (work 3 and draft #408 change it), and anything under `src/` except its own catalog, `statements/explore.js`. The walk's text sits there, with the pattern of `inspect.why`. `capture.becauseOf` does not serve: it reads a loaded heat capture, not a rider's graph.

### E1. The panels

**Builds**

- One panel at a time below 650 px. Today all share at most 31% of the height (`graph-overlay.css:121`). The pull request says that this replaces #383's "stacks its panels".
- "No career yet" instead of an empty picture when the career is empty, kept apart from a failed read.
- A `graph.mind` that returns a trimmed `Self` (section 4).
- Colours and short labels for `Trunk`, `Strike`, `Revision`, `Seen`, `Cause`, and for `Fork` from work 1b.
- Drawn nodes for `Strike` and `Cause` named by heat and number. Today `graph-reads.js:16` uses the number alone. Numbers start again every heat, so restored causes of earlier Circuit heats can merge with new ones.

**Owns:** `src/relate/graph-overlay.js`, `graph-overlay.css`, `graph-view.js`, `graph-reads.js`, `src/relate/statements/graph-view.js`, `tests/graph-view.test.js`, `tests/graph-layout.test.js`.

**Tests:** "a narrow screen shows one panel and can reach the others"; "an empty career says so"; "the mind graph returns its rider's name, time and situation, and no lane costs"; "two causes with one number from two heats are two nodes, and each link ends at its own"; "every label a mind can hold has a colour".

**Acceptance check:** `node --test tests/graph-view.test.js tests/graph-layout.test.js`.

**Must not touch:** `debug.js`, `inspect.js`, `unchangedGraph` in `graph-reads.js` (open question c).

### C. Why

**Builds**

- `src/relate/statements/why.js` with the four statements of section 4, re-exported by `statements/inspect.js`. The worker's debug catalog then finds them, with no new chunk.
- An explicit list of reads in `inspectMind`: the new reads need parameters of their own.
- A **Why** section for the selected rider's latest decision. It shows **every hold** of the rider's latest logged intent that has holds, in the order `holdsFor` gives them (trunks, then entries). Later intents leave out holds the rider already keeps, so one without holds does not count here. Each hold has two parts that are never mixed:
  1. **Decided from.** The cause on the hold, as the deciding query returned it: how, who, when. This is the reason.
  2. **The same walk on the copy,** from `inspect.why`. This is the evidence as it stands now.
- A **History** view per belief. In a live pause a click on a belief runs the one walk of `inspect.whyBelief`. A mind keeps its newest 32 `Seen` rows (`mind.witness`), so a change can have `Revision.event` and no `BECAUSE` link to that event: the view then says "event no longer kept".
- **The copy for a replay.** A replay reads nothing: the graph may be freed. The snapshot of `inspectMind` therefore keeps `inspect.revisions`, and a replay shows History from it: cause, teller and event number, but not the event itself. The snapshot also takes `inspect.why` for every hold of that same intent, one read each, in the same order and the same request, with the logged cause beside each. Without a hold it sends no such read, and Why says so. If a hold is one of work 1b's `entry` holds, `inspect.whyEntry` takes the place of `inspect.why` for it. `inspect.whyFeeling`, like `inspect.whyBelief`, runs only on a click in a live pause; a replay shows the feelings and says that their causes are not in the copy.

They can differ: a rider that saw a tree struck and later hit it has "saw" in part 1 and "crashed" in part 2. Show both.

Only holds carry a cause in the log. For any other intent the view says "what the rider holds on this now", not "decided from", unless work 3 or 4 logs a cause. JavaScript only formats: it adds no fact and joins no lists, except that a replay picks a belief's rows out of `inspect.revisions` by key, as today.

**Owns:** `src/relate/statements/why.js` (new), `src/relate/statements/inspect.js`, `src/relate/inspect.js`, `inspect.css`, `tests/why.test.js` (new), `tests/inspect.test.js`.

**Tests in `tests/why.test.js`**

- without `LEARNED`, `AT` or `ON` there is no reason
- without `BY` the reason stays and the name goes
- every tree hold in a raced heat resolves to exactly one path
- the walk and the logged cause agree on the strike, its heat and its trunk
- a belief's history comes back newest first with the rider or event behind each change
- a belief with one revision, and one without any, both answer
- a feeling comes back with its latest causes and its rival; without `BECAUSE` no cause comes back
- if work 1b merged: an entrance comes back with its fork, its cells and what it saves; without `MEANS_TO` there is no answer
- a rider hears nothing here that its own graph does not hold
- each why read stays within its calibrated 3 ms

**Tests in `tests/inspect.test.js`**

- in a replay History, and Why for every hold, answer from the copy, with no read
- a change whose event is gone says "event no longer kept"

**Acceptance check:** `node --test tests/why.test.js tests/inspect.test.js`. Then delete the `[:ON]` part of the pattern by hand: a test must fail.

**Must not touch:** `race-host.js`, `history.js`, `holds.js`, `feelings.js`, the overlay files.

### E2. The lit path and the pictures

**Builds**

- A fifth overlay panel, **Why**, that draws what `inspect.why` returned with the walk lit.
- A capture script that takes the overlay, the inspector and the explorer on desktop and at 360 px. It passes its seed through `guardSeed`.
- The explorer's tree example runs C's `inspect.why`, and its own copy of the text goes.
- The Why panel, the Why section and the History view join B's script of acts (with times for the new reads) and browser check, which also opens History and Why in a replay. All three marks are checked again: decision 31 says every panel.

**Takes over once A, B, C, D and E1 are done:** `graph-overlay.js`, `graph-reads.js`, `graph-view.js`, `debug.js`, `tests/graph-view.test.js`, `scripts/relate/explore-store.js`, `src/relate/statements/explore.js`, `tests/explore.test.js`, `tests/debug.test.js` (it tests which panels are read), `tests/held-out.test.js`, `tests/inspect-loop.js`, `tests/browser/inspect.spec.js`, and the shared files of the second pull request: `tests/distribution.test.js` (overlay and inspector both import `why.js`, which may then get a chunk of its own; an inference), `AGENTS.md`, `CONTRIBUTING.md`, `scripts/test-shards.mjs`, `scripts/size-budget.json`. **New:** `scripts/relate/inspect-shots.mjs`.

**Tests:** "the lit path is exactly the links the query returned"; "a panel with no reason says so".

**Acceptance checks:** the capture script gives six pictures, and each lit path matches the printed rows. Then, all green:

```sh
node --test tests/debug.test.js tests/graph-view.test.js tests/explore.test.js tests/distribution.test.js \
  tests/held-out.test.js
pnpm build && pnpm offline && pnpm size
# and all the commands of piece B again, the closed arm against this pull request's own base
```

### Order

| Wave | Pieces | Waits for |
| --- | --- | --- |
| 0 | The split of `tests/graph-layout.test.js` | #432 merged |
| 1 | A, D, E1 side by side | The split. See question (d). |
| 2 | B | A, and work 2's simulated worker merged |
| 3 | C (may run beside B) | works 3 and 4 merged |
| 4 | E2 | all others |

No two pieces of one wave share a file. A and B own the shared files in the first pull request only: the other pieces hand `AGENTS.md` and `CONTRIBUTING.md` lines to A's owner and shard times to B's. In the second, C hands them to E2's (decision 23).

Each pull request ends with #430's showcase note. The first carries pictures of the phone layout made by hand, the second those of the script. No picture goes into Git.

## 4. Graph design

### Labels and links

No new label, relationship type, key or index. Work 5 only reads. The shapes stand in the statements below. Seeks: index `mind.strikeSeq` on `Strike.seq`, unique key `Belief.key`, index on `Rival.id`. `Fork` is scanned: few nodes.

### New statements, in `src/relate/statements/why.js`

All are reads with a budget of 3 ms, the calibrated regression check.

**`inspect.why`**. Parameters come from the hold's logged cause.

```cypher
MATCH (s:Strike) WHERE s.seq = $seq AND s.heat = $heat
MATCH walk = (me:Self)-[k:LEARNED]->(s)-[:AT]->(p:Trunk)-[:ON]->(at:Spot)
WHERE p.key = $trunk
OPTIONAL MATCH by = (s)-[:BY]->(who)
RETURN [n IN nodes(walk) | CASE WHEN n = me
          THEN {id: id(n), labels: labels(n), properties: {id: me.id, name: me.name}}
          ELSE n END]
       + CASE WHEN who IS NULL OR who = me THEN [] ELSE [who] END AS nodes,
       relationships(walk) + coalesce(relationships(by), []) AS edges,
       k.how AS how, k.t AS learned, who.id AS rider, s.t AS t
```

Expected plan: an index seek on `Strike.seq`, a filter on `heat`, then expansions of one step.

**`inspect.whyBelief`**

```cypher
MATCH (b:Belief) WHERE b.key = $key
OPTIONAL MATCH (b)-[w:WAS]->(top:Revision)
OPTIONAL MATCH walk = (top)-[:BEFORE*0..7]->(r:Revision)
OPTIONAL MATCH (r)-[c:BECAUSE]->(who)
WITH b, w, r, c, who, last(relationships(walk)) AS before ORDER BY r.seq DESC
WITH b, w, collect(DISTINCT r) AS revisions, collect(DISTINCT who) AS causes,
     collect(DISTINCT before) AS chain, collect(DISTINCT c) AS because
RETURN [b] + revisions + causes AS nodes,
       CASE WHEN w IS NULL THEN [] ELSE [w] END + chain + because AS edges
```

A belief without a revision gives one row: itself and no links. Expected plan: a unique index seek on `Belief.key`, then a bounded expansion: a belief keeps at most eight revisions (`history.js`).

**`inspect.whyFeeling`**. Check it again after work 3, which owns this shape.

```cypher
MATCH (r:Rival) WHERE r.id = $rival
MATCH (me:Self)-[f:FEELS]->(r)
OPTIONAL MATCH (r)-[b:BECAUSE]->(e:Cause)
WITH me, f, r, b, e ORDER BY e.heat DESC, e.seq DESC LIMIT 8
WITH me, f, r, collect(DISTINCT e) AS causes, collect(DISTINCT b) AS because
RETURN [{id: id(me), labels: labels(me), properties: {id: me.id, name: me.name}}, r] + causes AS nodes,
       [f] + because AS edges
```

**`inspect.whyEntry`**. Only if work 1b merges with `MEANS_TO` as its branch has it.

```cypher
MATCH (me:Self)-[m:MEANS_TO]->(f:Fork) WHERE f.i = $fork
OPTIONAL MATCH (f)<-[o:OPENS]-(c:CutCell)
WITH me, m, f, collect(c) AS cells, collect(o) AS opens
RETURN [{id: id(me), labels: labels(me), properties: {id: me.id, name: me.name}}, f] + cells AS nodes,
       [m] + opens AS edges, m.saves AS saves, m.t AS t
```

### One changed statement

In `graph.mind`, change the first return item only:

```cypher
RETURN [n IN visible | CASE WHEN n:Self
          THEN {id: id(n), labels: labels(n), properties: n {.id, .name, .t,
            .place, .gapAhead, .gapBehind, .boost, .balance, .chain, .toRange, .toFinish, .tow, .penalties, .view}}
          ELSE n END] AS nodes,
```

After name and time these are the fields of `situation` in `src/rivals/perceive.js`. The long array of lane costs and the persona numbers go. `id` stays: `tests/browser/race-worker-cpu.js` reads it.

### Names

No statement uses the four new names today (searched). Search again at build time. Draft #408 also changes `statements/inspect.js`.

### To check before writing code on top

1. Relate accepts a list that mixes nodes and maps.
2. `id(n)` equals the `start_node` and `end_node` values that `graph-reads.js:8-31` matches on.
3. A list built from a plain variable and a collected list (`[b] + revisions`), and `OPTIONAL MATCH` of a path from a null node. No statement in the repository does either today.
4. The plan of each statement. None was run.

If 3 fails, return the parts as separate columns. If 1 or 2 fails, return the nodes plainly and trim `Self` in the panel.

## 5. Measurement plan

### Identity, on the simulated clock

| Item | Values |
| --- | --- |
| Courses | Rising Wolf, Garden Wall, Logan Pass |
| Rules | 2 and 3 |
| Frame rates | unpaced, 60, 30 |
| Device | 1x and 4x at 60 and 30; `unpaced`, one tick of 1/60 s a draw, runs only without a device's delays (`none`) |
| Arms | closed (no debug flag, no mirror, no `raceDebug`: with `graphs=debug` the overlay opens by itself); mirror with the script of acts; and the must-fail arms of piece B |
| Compared | message digests **and their times**, intents, events, splits, finish times, counts of turns, tape replay |
| Seeds | tuning seeds 1 to 100 while building; for the final check, seeds the orchestrator assigns from the verification pool |

No held-out seed is raced. `inspect-check.mjs` also runs two fault arms: the race worker dies with the mirror on, and the mirror dies. Both must end as the same heat without a mirror would.

With the debug flags off, the message stream must be identical to the base commit's on the same seeds. `inspect-check.mjs --arm closed` prints a digest for each heat, and the commands in piece B compare the two lists. Then the lane's judged marks carry over. Decision 28 replaces the lane's rule of an on-against-off difference in rider outcomes.

### A real device

Use work 2's real-time page (`tests/browser/pace.html`, unmerged), with the mirror off and on.

**Check the instrument first.** A slowed worker runs in a frame on `localhost`, because Chromium cannot slow a worker. A second frame on the same host would normally share its thread, so the mirror would block the race worker (an inference, not run). Put the mirror's frame on another site, for example `mirror.localhost` (check that the test server answers there). Then print a check: a busy loop in one frame must not delay an answer from the other, both ways round. If it does, take no figure and no mark from this set-up.

| Item | Values |
| --- | --- |
| Runs | at least five alternating pairs per setting, same seed inside a pair |
| Settings | 1x, and 4x with the page and both workers slowed |
| Compared | median and p95 engine time of `mind.turn`, `mind.turnAhead` and `record`; turns closed per race second; late turns; frames |

If the median engine time of a turn is more than 10% higher with the mirror on, the pull request says so in its first paragraph. Not gated.

### Answer time

`tests/browser/inspect.spec.js` with `THROTTLE=4`: every panel, every inspector section, every rider, once cold and then repeatedly.

- **From:** the click, or for a live panel the request of its read. **To:** the panel shows the new content. The overlay's turn-taking between panels is not part of it.
- **A miss:** any read over 250 ms, and any read without an answer: a null, a timeout, "Read unavailable", "Mind unavailable".
- **The mark:** no miss at all. The worst is printed by name, with the number of reads of each panel, which must be above zero.

The same run checks the game's own wiring. At the race worker it counts `graph.*` and `inspect.*` messages and records with traffic: all zero, while the count of all its messages is not. **The career panel counts.** "No career yet" is an answer; a null is a miss. Its first read opens the store, so the check waits for the open store, as it waits for the mirror to be `live`. It prints both start times apart, and says that the career worker is not slowed.

Known so far (second reading): simulated at 4x, worst 80 ms; Chromium with the page alone slowed 4x, medians 45 to 85 ms and p95 up to 202. With both workers slowed too, which is the mark: to be measured.

### Reasons

In every raced heat of the identity matrix, count tree holds, holds that resolve to one path, and holds that do not. The third count must be zero. Report the counts per course. Rising Wolf must give more than zero.

## 6. Marks

| Mark | Tool | Built by |
| --- | --- | --- |
| Looking leaves the simulated heat identical, and the proof can fail | `tests/inspect-identity.test.js`, `scripts/relate/inspect-check.mjs` | B, on work 2's tools (unmerged); E2 adds its views |
| No debug message reaches the race worker | the same, by message name; `tests/browser/inspect.spec.js` on the game | B, E2 |
| Every panel answers within 250 ms at 4x | `tests/browser/inspect.spec.js` | B, E2 |
| Each read stays under 3 ms, calibrated | `tests/inspect.test.js`, `tests/graph-view.test.js` | exists; C and E1 extend it |
| Reasons come from the walk | `tests/why.test.js` | C |
| A heat replays from its tape without Relate | `tests/inspect-identity.test.js` | B |
| Out of `Glacier-Rush.html` and of a normal heat | `tests/distribution.test.js` | exists; A extends it |
| Silent mind as control; size; frame budget | `tests/intent.test.js`, golden heats; `pnpm size`; `pnpm test:frames` | exist |
| Pictures on desktop and at 360 px | `scripts/relate/inspect-shots.mjs` | E2 |

The 3 ms test is a regression check only (decision 31). Unscaled, `graph.world` takes 4.0 to 5.6 ms and `graph.mind` 3.6 to 4.8, once 8.0 (second reading).

## 7. Size, memory and frame cost

### Size

All compressed. Budget for all JavaScript: 581.6 KiB (read in the code, `scripts/size-budget.json`). Room left by #432 at a515fe8: 2.4 KiB (#430), and works 1b to 4 use it first. The mirror without tap and status: +0.9 KiB (second reading). Tap, status, C, E1 and E2: to be measured, per piece. The entry chunk must not grow: all of this is lazy. D ships nothing.

### Keeping it out

- **Out of `Glacier-Rush.html`:** only `race-client.js`, which is not in the offline build, imports `mirror.js`. A adds `mirror` to the list that `tests/distribution.test.js:291` bans, and to the exact list of lazy chunks at 93-130, where `race-worker.js` stays a single entry.
- **Out of a normal `?relate=1` heat:** the import sits behind the two debug flags. A's test in `tests/race-client.test.js` checks it.

### Memory and processor time

- The mirror costs 67 MiB in Node over a full Rising Wolf heat, and 51 MiB in Chromium after 25 s with the course pack (second reading), only with a debug flag.
- Mirror busy, 4x simulated: 22% with one rider's traffic (this design), 36% with all eight (second reading).
- If the race worker were 30% slower while the mirror is busy, the heat changes: 13 falls against 16 (second reading).
- Page time to clone and post a write twice: to be measured. The page budget is 2 ms per frame.

## 8. Files outside the three folders

| File | Why | Also changed by an open pull request |
| --- | --- | --- |
| `tests/mirror.test.js`, `tests/debug.test.js`, `tests/why.test.js`, `tests/inspect-identity.test.js`, `tests/inspect-loop.js`, `tests/browser/inspect.spec.js` | new | no |
| `tests/distribution.test.js` | new lazy chunk, banned offline | #432, #408, #409 |
| `tests/race-client.test.js` | `samples` of `readSnapshot`, the flags | #432, #408, #409 |
| `tests/graph-view.test.js`, `tests/graph-layout.test.js` | E1's changes; three tests move out | #432 |
| `tests/inspect.test.js`, `tests/explore.test.js` | new reads, parameters per read | none found; check again |
| `tests/browser/race-worker-cpu.js` | slow and record both workers | #432; work 2's branch also changes it |
| `tests/slow-worker.test.js`, `tests/browser/pace-harness.js` | the mirror in both | no; new on work 2's branches |
| `tests/held-out.test.js` | its list of tools | #432 |
| `scripts/test-shards.mjs` | only for the time of a slow new test file | #432; work 2's branches too |
| `package.json` | only for a browser script | #432 |
| `AGENTS.md` | one bullet; new test files in the rider-minds list (decision 23) | #432 |
| `CONTRIBUTING.md`, new record in `docs/adr/ADR/`, `docs/adr/README.md` | see below | #432, #408, #409 |
| `scripts/size-budget.json` | only with an approved raise | #409 |

`src/main.js`, `vite.config.js` (one worker literal, piece A) and `.github/workflows/ci.yml` are **not** touched. The other open ones, #434 (only `ci.yml`) and #437 (a proof run), share nothing. #432 merges first. The drafts #408 and #409 share files with this work, so **the orchestrator tells the maintainer in one line before the build starts**. Check the list again on the day.

**The decision record.** ADR 0058 says that open debug panels spend part of the race's query allowance, which stops being true. A note in ADR 0053 says that `NEAR` is written only while a debug view is attached: after A, in the copy only. The new record `REFINES` 0058 and names 0053. Take the next unused number at build time.

**`AGENTS.md`.** New bullet: "With `minds=debug` or `graphs=debug`, `src/relate/mirror.js` copies each committed write to a second worker, and every inspection reads that copy, never a race graph. Classify a new method of the race engine in `mirror.js`."

**`CONTRIBUTING.md`.** "Six seconds" for the explorer becomes the default time and the rules choice (from D). The line that traffic is written "only while a debug view is attached" becomes: never to a race graph, only to a debug view's copy.

## 9. Dependencies on other works

| Work | What work 5 needs or must follow |
| --- | --- |
| 1c, the fork trap | Races change: re-pick the must-fail heats if they no longer differ. |
| 1b, the trial | A new engine operation, `trial`, copied as a write after its commit. New `Fork`, `MEANS_TO`, `OPENS` and holds of kind `entry`: hence `inspect.whyEntry`. |
| 2, the fair comparison | Hard dependency of B: `slow-worker.mjs`, `field-loop.mjs`, `heat-field.mjs`, `turn-trace.mjs`. It gives `connectRace` a third argument, which A must keep. `slowWorker` throws for a statement it has no time for, so B must supply times for `graph.*` and `inspect.*`. |
| 3, feelings | Its piece P2 edits `inspect.js` and `statements/inspect.js`, and plans to remove `trust`, which the Rivals tab shows. C starts after it. |
| 4, the paddock | Makes the paddock live after Go. The mirror must copy its writes in pairs, in order. See question (c). |
| 6 and 7, later | They meet A's classification test. |

If work 2 is late, A can be built but not merged.

## 10. What needs a person

- [ ] A real phone: can panels be read, switched and closed by touch? Do they hide the race display? Does the page survive a full heat with both workers?
- [ ] Safari and Firefox: do both workers start?
- [ ] A physical controller, with the new Why panel.
- [ ] Read three reasons against what the race showed.

## 11. Open questions for the orchestrator

**(a) May the JavaScript budget rise for work 5?**

1. Yes, once, with the measured figure and the reason. **Recommended.** Works 1b to 4 use the room first, and work 7's drafts weigh about 7.7 KiB (#430).
2. No. Then C and E2 go in only as far as they fit.
3. Do not count debug-only chunks. That changes the check for everybody.

**(b) One pull request or two?**

1. Two: A, B, D and E1 first, then C and E2. **Recommended.** The first fixes a fault.
2. One. The fix then waits for works 3 and 4.

**(c) Who changes `unchangedGraph`, which assumes a still paddock?**

1. Work 4's P6, which makes the paddock live. **Recommended.**
2. E1, if P6 is dropped.

**(d) May D and E1 start before their turn?**

1. Yes, on a branch. **Recommended.** They share no file with works 1c, 1b or 2 today.
2. Keep the lane order strictly.

## 12. Not verified

- Nothing was run for this design: no test, build, browser, race or Cypher.
- Whether the build tool takes the worker helper as read, whether `begin` works on a read-only course pack, and whether `structuredClone` of every write stays cheap at 4x on the page.
- No belief revision with an event as its cause was found in the one mind looked at (second reading). The test must therefore seed one.
- CI does **not** run a new browser file by itself (`package.json:29-30` name single files). `inspect.spec.js` is run by hand and its output goes in the pull request.
- The final shapes of works 1b to 4.
