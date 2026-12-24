# Work 6, lasting memory: build design

Line numbers are those of pull request #432 at `a85a87d`. They will move. "Survey" is `work6-survey.md`, "check" is `work6-survey-check.md`; where they differ, the check wins. "The draft" is #408 at `8c2de1e`.

## 1. Purpose

A rival that learned of a struck tree keeps it for its next heat on that course, and goes round it from the first metre. Today every heat starts with empty minds.

**Feature off:** the rider skis into the same trees again. On Rising Wolf at 30 frames, ten heats of carried trees cut falls from 11.28 to 4.47 a heat (check 2a, with a stand-in; the build: to be measured).

**What the graph adds, said plainly.** Per rider, a plain list of places would race the same. The claim is that the query that finds the tree ahead also returns the reason: whose strike, how it knows, and in which earlier heat.

In the career one strike is one node, shared by all who know of it, so "whose crash taught whom" is one walk. No rider decides by it and no screen shows it until work 7.

## 2. State

### What the code does today

| Statement | Read in the code at |
| --- | --- |
| A rider's trees are `(:Self)-[:LEARNED]->(:Strike)-[:AT]->(:Trunk)`, written one strike a call | `src/relate/statements/holds.js:29-60` |
| The turn reads trees ahead and their reason in one walk | `holds.js:66-83`; `holdsFor` in `src/relate/think.js` |
| A strike is keyed by heat and event number; outside the Circuit the heat is 1 | `src/relate/record.js:199`; `src/relate/feelings.js:12` |
| "Already known" compares the event number only, not the heat | `src/relate/minds.js:92-95` |
| Which trees a rider holds is page state, empty at first: `told`, `furthest` | `minds.js:389-390`, filled at `634-639` |
| A Circuit event keeps the causes of feelings across settled heats, in the page, by event object. A heat left early keeps none | `feelings.js:6-61`; `src/main.js:989-995`; `minds.js:1017` |
| An event stores its own difficulty. At Normal its heats race the *easy* band, so `pace` is not the setting | `circuit.js:55-82`, `src/rivals/director.js:25` |
| The career store is at schema 2, opens at the first heat's results, and writes one transaction a heat | `career-shape.js:7`; `career-slot.js`; `career-write.js:107-129` |
| Seeding checks only that baked lines have a `latticeHash`. Our fingerprint is the baked file's; `tests/lines.test.js` keeps it equal to the course | `src/relate/mind.js:97` |
| A Circuit heat can be retried without limit; a lost heat is remembered | `src/circuit.js:11-15`; `main.js:989-995` |
| `charge` and `ease` payoffs are mended in #432 | `SEEDED_TACTICS`, `mind.js:26` |

### What was measured

| Finding | Source |
| --- | --- |
| Ten heats of trees, Rising Wolf, 30 frames, rules 2 and 3, 100 fresh seeds: falls 0.358 of the control; all overtakes **0.938** [0.921, 0.955]; outside 5 s of a mistake 1.044 [1.024, 1.064]; ordinary passing corrected 0.979 [0.960, 1.000] | check 2a |
| Corrected, rules 3: 0.967 [0.940, 0.996]; both, seeds 1 to 50: **0.952** [0.920, 0.984] | check 2a |
| One earlier heat, Rising Wolf, same pacing and rules, seeds 1 to 50: −2.77 falls [−3.29, −2.22]; all overtakes 0.975 [0.944, 1.009] | check |
| Wrong places, as the first row: trees moved 40 m add 0.56 falls, 750 m 0.13. The place is what helps | check 2b |
| Ten heats, 50 seeds, falls: Mount Brown −1.05, Iceberg Lake −0.84, Garden Wall −0.70 | check |
| Trees written one call at a time: 217 to 264 ms over eight minds | check |
| Lasting payoffs, at 30, tuning seeds, before the charge/ease mend: falls −0.08 [−0.5, 0.3], overtakes −1.9 [−3.7, −0.1] | survey, not checked |

### Ruled out

- The draft's recall, habits and whole-mind restore: decision 27. Recall against a fixed rule: +0.77 falls [−0.53, 1.93] (Rising Wolf, seeds 1 to 30, rules 2, unpaced). Habits changed 0 of 30 heats. Restore added 259 ms (check).
- `social.heat` as the strike number: feelings age by it (`feelings.js:18,38`).
- A mind reading the career graph: "No relate reads another relate." The page passes rows.
- Reading each mind at the finish: a quick restart frees it first.

### The draft's 54 files

Start from the draft's branch, merge `main`, continue on `claude/relate-lasting`. **In PR 1 all 54 files take `main`'s version, and the draft's new files are deleted.** "PR 2": it brings back the version of `8c2de1e`. "Drop": it never returns.

| File | Do | Reason |
| --- | --- | --- |
| `src/main.js` | PR 2, change | Early open, ordered save, forget |
| `src/relate/career-host.js` | PR 2, change | Keep the check of a forget |
| `src/relate/career-settings.js`, `tests/memory-settings.test.js` (new) | PR 2, keep | Forget one or all |
| `src/relate/career-shape.js` | PR 2, change | Schema 3: nodes, not text |
| `src/relate/{career-slot,career}.js` | PR 2, change | Keep the save queue |
| `src/relate/career-write.js` | PR 2, change | Keep `queued()` and "failed read is not empty" |
| `src/relate/feelings.js` | PR 2, change | Keep `forget`; drop `tracked` |
| `src/relate/learning-loop.js` (new) | PR 2, change | "100 ms or start fresh" moves to `lasting.js` |
| `src/relate/rows.js` | PR 2, change | Keep "repeats", "predates its schema", "no matching rider" |
| `src/relate/statements/career.js`, `tests/career.test.js` | PR 2, change | Keep the migration's form |
| `tests/career-memory.test.js` (new) | PR 2, change | Same seven cases, on trees, in `career-trees.test.js` |
| `tests/{distribution,feelings}.test.js` | PR 2, change | Keep the offline check and "forgetting a rival …" |
| `tests/learning-loop.test.js` (new) | PR 2, change | Three cases go to `lasting.test.js` |
| `CONTRIBUTING.md`, `docs/adr/ADR/0059.md`, `docs/adr/README.md` | drop | Describe recall; 0059 is taken |
| The draft's other 14 files in `scripts/` and `tests/` | drop | Tools and tests of the two rows below |
| `src/relate/{episodes,mind-memory,mind-record,shadow}.js`, `src/relate/statements/{episodes,mind-memory,shadow}.js` (new) | drop | Recall, whole-mind restore, habits |
| `src/relate/{map,mind,minds,pack,race-host,think}.js`, `src/relate/statements/{capture,history,inspect,map,mind}.js`, `src/rivals/intent.js`, `vite.config.js` | drop | Wiring of those; the split by `PROD` |

## 3. Pieces

**Two pull requests, in turn.**

- **PR 1, the Circuit event:** A, B, C, after works 1 to 4. No storage, no edit to `src/main.js`, no new screen.
- **PR 2, the career:** D, E, F, G, H.

### PR 1

**A. The mind side.** One builder.
- *Builds:*
  - New `src/relate/lasting.js`: the event's memory, `eventTrees(event)`. It returns `{ number, rows(id), finish(byRider) }`. It keeps the **last two settled heats** of the event, lost ones too, each as `{ number, saved, rows }`. `rows(id)` is one row a trunk over both: the surest, then the earliest. Past 16 trees it keeps the surest, then the newest, as the career does. `number` is this heat's strike number: one more than any number it holds. An event with `difficulty === 'easy'` carries nothing. No event: `number` 1, no rows, nothing kept.
  - `openMinds` takes `memory`, a source of that shape, by default `eventTrees(event)`. It is no switch: say so in the pull request.
  - New switch `lasting: true` in `MIND`, per rider. Off: the rider gets no rows.
  - `turnAhead` also returns `carried` (`k.t` is −1); `readTurn` keeps it on the reason only when true. So a hold in a saved heat says that its strike is of an earlier one.
  - `field.trees()`: for each rider, the strikes of **this heat** that were **committed**, never carried ones.
  - `remember()` also calls `memory.finish(field.trees())`.
  - The seed runs `mind.seedTrees` in one batch after the beliefs. Carried rows fill `told` and `furthest`.
  - `covers()` compares heat and event number. New strikes carry `memory.number`, sent to the worker beside `social`.
- *Owns:* `src/relate/{lasting,minds,mind,record,race-host}.js`, `src/relate/statements/{lasting,holds}.js`, `tests/lasting.test.js` (new), `tests/{mind-trees,mind-holds,mind-record,mind-defaults}.test.js`, `tests/timing/lasting.test.js` (new), `tests/circuit/{memory.test,memory-run}.js`, and one line each of `tests/comparison-plan.test.js` and `tests/marks-real.test.js` (the new switch: both list all of them) and of `tests/distribution.test.js` (`mind.seedTrees` joins `treeStatements`).
- *Tests in `tests/lasting.test.js`:*
  - "a tree learned in one circuit heat is ahead of the rider at the start of the next"
  - "a rider that was not there carries nothing"
  - "strikes with one event number in two heats stay two strikes" (graph and `covers()`)
  - "the reason names the earlier heat and the striker, also one not in this field"
  - "only the last two settled heats of an event are carried, however often it is retried"
  - "a relaxed event carries nothing"
  - "a heat left early adds nothing"
  - "heat one with lasting on equals heat one with it off, tick for tick"
  - "a heat with carried trees replays from its tape without Relate"
  - "500 carried trees seed in one call, each with its own place"
- *Acceptance:*
  1. `node --test` passes on every test file it owns and on `tests/golden-heats.test.js`.
  2. `git diff --stat main -- tests/fixtures` is empty.
  3. `frozen-policies.mjs --compare <checkout of main>` reports equality.
  4. Without the heat in `covers()`, then in the MERGE of `recordStrike`, the third test fails.
  5. `grep -rn "MATCH\|MERGE" src/relate/lasting.js` finds nothing.
  6. `tests/circuit/memory.test.js` passes, limits unchanged. Its twelve heats share one event, so they now carry trees; it asserts that some rider did.
  7. `tests/timing/lasting.test.js` times opening seven minds with `mind.seedTrees`, 16 trees each, against opening them without, in the serial run of `tests/timing`. It prints median and worst, and holds the statement's 10 ms budget once that is measured. The 100 ms mark is H's.
- *Must not touch:* `src/main.js`, `src/rivals/`, `feelings.js`, `scripts/`.

**B. The measure and the sequences.** One builder, two stages.
- *B1, beside A:* new `scripts/relate/passing.mjs` (observer: one heat to raw sums, section 5) and `scripts/relate/passing-mark.mjs` (folder to verdict). The second judges falls and both counts in each cell and counts the missed cells. The full overtakes count is printed and never changes its exit code. `marks.mjs`, which fails on that count, gives no verdict here.
  - *What a verdict needs.* `passing-mark.mjs` exits 2 unless the folder holds all 20 judged cells, each with all 400 seeds once, from one commit and one code key; the control is that of the rule set (`v2`, `v3`); `memory` and `heats` are as registered; the seeds are the plan's registered range; and `otherFirsts` passes: another first block on the same racing code is allowed if the ledger names it in `after`, with a `reason`; any other is refused. A second block meets the same for its one or two cells. It reuses the checks of `measure-plan.mjs` (`checkPlan`, `entryOf`, `otherFirsts`, `everListed`), as `marks.mjs` does. `checkPlan` refuses the flags `memory` and `heats` until B2 adds them, so B1's tests run the other checks on planted folders without it.
- *B2, after A:* `compare.mjs` gains `--memory heat|event` and `--heats N`; left out, they mean `heat` and 1. New `scripts/relate/sequences.mjs` runs N heats of one line-up, sharing one event object. Arms `lasting` (off) and `lasting-shifted` (trees moved 40 m, a control). `learnedStrikes` also returns the heat, so carried trees are not counted as learned now. `split-field.mjs` takes the halves it is given. The comment on `RECOVERY` in `compare.mjs` calls a missed target a missed gate: correct it.
  - *`learning` stays as a fixed `off`* in plans, cell names, saved settings and the switches of a report, so every tool and saved folder of #432 still reads. What goes is the value `on` and all it did: the arm `learning`, the session of each arm, the single worker (`comparison-plan.mjs`, `compare.mjs`), and the calls of `rememberLearning` (`minds-runner.mjs`). `FLAGS.learning` in `measure-plan.mjs` becomes `['off']`. The cases that set `on` in `tests/{comparison-plan,measure-plan,marks}.test.js` change with it. In `tests/split-field.test.js` the case `learning: 'on'` goes, with the refusal in `splitArms` (`compare.mjs` and `FLAGS` refuse `on` first); a case for `--split lasting` comes, and `PER_RIDER` in `comparison-plan.mjs` takes `lasting`. `fetch-measure.mjs`, both plan files and the other tests that pass `learning: 'off'` need no edit.
  - *The plan.* `measure-plan.mjs` takes the flags `memory` and `heats`, and holds this work's plan shape; `fill-plan.mjs` writes it. The two are saved only when given and are not in `DEFAULTS`: #432's folders lack them, and `marks.mjs` and `learning-mark.mjs` refuse a setting that differs from the plan's. The shape must let one block race the arm `lasting` on two courses only: today `ablate` holds for every course of a block, and blocks may not overlap.
  - *A second block* is checked before it races, by `checkFollows` in `measure-plan.mjs`. It needs:
    - `marksGaps`, which it runs on the first plan, asks for #432's shape and reports every flag but `learning` that differs from `DEFAULTS`. For a plan that sets `memory` it asks for this work's shape instead, and accepts `memory` and `heats` at this work's registered values (`event`, 3) only. Other plans: as today. `readRun` in `marks.mjs` must then refuse a plan that sets `memory`: only these gaps stopped it.
    - `checkFollows` compares the two plans' flags over the keys of `DEFAULTS` only. It also compares `memory` and `heats`, reading one left out as `heat` or 1, and, only for a plan with `memory`, refuses a cell this work does not judge (section 5): `checkSecond` takes an unpaced one.
    - `fillPlan` writes both flags into a second plan too; today it sets only `learning`.
    - For a plan with `memory`, `show` names `passing-mark.mjs` as judge.
  - *Saved baselines.* `baselineKey` in `comparison-plan.mjs` drops any setting it does not name. It gains `memory` and `heats`, one left out read as `heat` or 1. A baseline of #432 needs no exception: the key covers all code in `src` and `scripts/relate`, so later code refuses it. In `tests/comparison-plan.test.js`, "baseline reuse allows a new arm but rejects a new seed order or learning mode" gets a case for `memory` and one for `heats` in place of the one for `learning`.
  - `PRESENT` and `LEFT_OFF` in `comparison-plan.mjs` name `lasting: false`, so that past experiments read as they were raced; so does `tests/present-mind.js`, which a test holds equal to `PRESENT`.
  - `learning-mark.mjs` judges on against off (bootstrap over seeds, both rule sets), but only the arm `trunks`, unpaced and at 30. It gains the arm `lasting`, the judged heat, a choice of columns, real against shifted places, the true event, and experiment folders (verification seeds have no ledger entry). For that arm it accepts the plan's `memory` and `heats`, and asks for Garden Wall beside Rising Wolf, not Numa Woods. Its `trunks` form stays as registered. `effects.mjs` only prints: no figure changes its exit code.
  - *Saved heats.* `explore-capture.js` ties every hold to this heat's event with the strike's number. A carried strike now gets no `BECAUSE`; heat and number stay on the hold, and `load-capture.mjs` prints them as an earlier heat's. `graph-reads.js` names a strike `heat:seq`; `graph.mind` orders strikes by heat, then number.
- *Owns:* the three new scripts; `scripts/relate/{compare,minds-runner,mind-measures,comparison-plan,experiment-plan,measure-plan,fill-plan,marks,learning-mark,effects,split-field,load-capture}.mjs`; `scripts/relate/explore-capture.js`; `src/relate/graph-reads.js`; `src/relate/statements/{measures,capture,graph-view}.js`; `scripts/relate/worker-delays.json` (new times for changed statements); the test file of each, `tests/fill-plan.test.js` too, with `tests/{compare-arms,capture-holds,graph-view,marks,split-field}.test.js`, `tests/split-heats.js` and `tests/present-mind.js`.
- *Planted cases:* a pass 4.9 s after a fall is out, 5.1 s in; the passed rider's mistake counts; `gate-miss` is not a mistake; a range pass counts in count 1 and not in count 2; a pair 31 m apart adds no time; twice the clean time at one passing rate leaves count 2 level; no clean time gives no verdict; a rider keeps its half through a sequence; falls missed in one cell and a count in two others gives three missed cells. No verdict: a missing cell, a missing seed, a wrong `heats`, a second first block, two commits in one folder, two code keys, the wrong control policy; B2 runs these again on a plan that `fill-plan.mjs` wrote. In `tests/measure-plan.test.js`: a second plan written by `fill-plan.mjs` is accepted; one with another `heats`, and one without `memory`, are refused. `marks.mjs` exits 2 on a full folder of a plan with `memory`. `learning-mark`: a pass, a miss in one column, a missing arm. Saved heats: a carried strike whose number equals an event of today gets no `BECAUSE`, and the log reads back unchanged; two strikes with one number in two heats are two nodes.
- *Acceptance:*
  1. Those test files pass.
  2. `passing.mjs` on commit `97371ae`, control, Rising Wolf, 30 frames, rules 2 and 3, seeds 22741 to 22840, gives the check's control figures: 43.80 (outside 5 s) to two decimals, and 43.73 (corrected) within 1%. Otherwise stop and report; no mark is registered.
  3. Heat 1 is identical with `lasting` on and off, on 10 seeds.
  4. `passing-mark.mjs` and `learning-mark.mjs` exit 0 on a pass, 1 on a miss, 2 without a verdict, on planted folders.
  5. Time ten heats in each column on a runner (section 5, "Cost").
  6. `--learning on` and `--ablate learning` are refused, and `CONTRIBUTING.md` no longer offers them (C); `grep -rn "rememberLearning" scripts src` is empty.
  7. `learning-mark.mjs` and `marks.mjs` still read a folder saved by #432, with the result they gave before. `node --test` passes on `tests/{marks,marks-real,fill-plan,holds,minds-equal,mind-defaults,split-field}.test.js`.
- *Must not touch:* the rest of `src/`.

**C. Page timing and papers.** After A and B. *Page:* a variant of `tests/browser/frame-budget.spec.js` that races heat 1 of a Rising Wolf event at normal speed and measures heat 2 under the same limits. The menu gives at most five rivals, so it starts from a stored event: difficulty `normal`, seven rivals of the easy band (nine cast riders fit; `readEvent` accepts it). It fails unless heat 2 has seven open minds and one carried a tree. *Owns:* that test, `tests/browser/race-worker-cpu.js`, `.github/workflows/mind-frames.yml`, the new decision record (next unused number at build time; refines 0060 and 0056), `docs/adr/README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `docs/gameplay.md`, `scripts/test-shards.mjs`, `tests/test-shards.test.js`. *Acceptance:* the page marks of section 6, before any held-out seed; `node --test tests/adr.test.js tests/test-shards.test.js`; `AGENTS.md` names `lasting.js` and the new tests.

**Order in PR 1:** A beside B1, B2, tuning, C, verification, held out.

### PR 2

**D. One statement catalog.** Alone and first, as PR 2's first commits.
  - The statements `intended`, `decide`, `observe` and `resent` move from `statements/mind.js` to a new `statements/mind-tools.js`, and the functions of those names from `mind.js` to a new `mind-tools.js`. Only tools and tests import them.
  - **No course statement moves.** The race worker always registers, by name, the thirteen of production today, and `nextGate`, which `tests/race-client.test.js` reads.
  - Nothing depends on `PROD`. The seed's warm call of `decide` goes.
- *Owns:* `src/relate/{race-host,mind,mind-tools}.js`, `src/relate/statements/{mind,mind-tools}.js`, `scripts/relate/{explore-store.js,gossip.mjs}`, `tests/catalog.test.js` (new: names are unique; no statement file reads `import.meta.env`). Imports only: `tests/shortcut.js`, `tests/{crash-source,gossip,intent,mind,mind-history,mind-holds,mind-loop,mind-turn,paddock,perceive,shortcut}.test.js`.
- *Acceptance:* `grep -rn "import.meta.env?.PROD" src/relate` is empty (four files need plain `import.meta.env` for Vite); `node --test tests/distribution.test.js tests/race-client.test.js`, both unchanged, and the tests above pass; `pnpm build && pnpm offline && pnpm size` shows no growth above 0.3 KiB; ten Rising Wolf heats equal those before the change.
- *Must not touch:* any query text.

**E. The career's trees.**
- *Builds:* all of schema 3 (section 4), its migration, the backup checks, and `taught` in a file no build imports.
- *Owns:* `src/relate/{career-shape,career-write,career-host,career,rows}.js`, `src/relate/statements/{career,career-trees,career-tools}.js`, `tests/career-trees.test.js`, `tests/career-fixtures.js`, `tests/{career,career-store,rows}.test.js`.
- *Tests:* "trees commit with their heat's result or not at all"; "a failed read is not an empty one"; "a course with a new fingerprint loads none and drops the old ones"; "strike numbers never repeat after 500 heats are pruned"; "trees and the next number come from one read, also on a read-only career"; "a seventeenth tree drops the least sure, then the oldest"; "forgetting one rider keeps what others know, and results"; "backup, forget, restore brings trees back"; "schema 1 and 2 files import with no trees"; "a career at every limit restores, and its file is under `maxBytes`"; "new strikes at 98 m and 102 m, a stored trunk at 100 m: one memory a rider, and the backup restores". Untrusted files, a case each: trees under schema 2, unknown `how`, a line other than −1, a place out of range, a bad fingerprint, a repeated trunk key or strike id, a strike with no trunk or two, two strikers, two memories of one trunk by one rider, a memory held by the player, too many trees, a strike number above the newest heat, a `__proto__` key, a strike whose `id` is not its `heat:seq`, a trunk whose `key` is not that of its `run`, `line`, `d` and `x`, a `sure` that is not the rank of its `how`. The last three each get a check in `rows.js`; a test holds its key and ranks equal to those `strike()` and `STRIKE_SOURCES` in `record.js` give.
- *Acceptance:* its test files pass; without each new check in `rows.js` in turn, a named test fails.
- *Must not touch:* `minds.js`, `src/main.js`.

**F. The session.** After E.
- *Builds:* `careerTrees(...)` in `lasting.js`, a second source for `openMinds`, passed as `memory`. It opens the career when the player chooses to race, and waits at most 100 ms for the field's trees once the lines are ready. After that the heat uses the event's trees, or none; the late answer is dropped and counted. The two sources are **never mixed** in one heat. `field.trees()` goes into the same transaction as the result, and on commit the event's record takes the career number (section 4, "Numbers"). Difficulty `easy` neither loads nor saves: the event's own `difficulty` in a Circuit heat, else `difficultyOf` of the setting, never `pace` (at Normal the Circuit's pace is `easy`). A rider forgotten during a heat saves nothing from it. Forget also clears the event's trees and causes.
- *Owns:* `src/relate/{lasting,career-slot,career-settings,feelings}.js`, `src/main.js`, `tests/{lasting,memory-settings,feelings,distribution,career,career-store}.test.js` (the last two after E), `tests/e2e/smoke.e2e.js`, and one line of `tests/mind-defaults.test.js`: `memory` joins `PLAIN`, the options the game may name.
- *Lines in `src/main.js`:* `openMinds` (1410-1417); the career slot and settings (1450-1459); the save in `fieldDone` (1538-1547); the early open in `chooseRider` (1021), `circuitMenu` (917) and beside `thinking` (1671).
- *Tests:* "a slow career read cannot delay the first turn or replace a live mind"; "a cold store still saves the first heat and overwrites nothing"; "an immediate restart waits for the last save"; "two late heats in a career whose heat 1 holds the same event numbers keep their own trees"; "relaxed reads and writes nothing"; "a Circuit heat at Normal loads and saves"; "a second tab races on event memory".
- *In `tests/distribution.test.js`:* `career.taught` and the statements of `payoff-memory.js` join `toolStatements`; `career.saveTrunks` joins `treeStatements`, those that must be lazy.
- *Acceptance:* every test file it owns; `Glacier-Rush.html` holds none of `seedTrees`, `LEARNED`, `Forget this rival` (`tests/distribution.test.js`); without `?relate=1` no career file is requested: the cases "… requests no Relate file" of `tests/e2e/smoke.e2e.js`, with one new case each for the rider select (`&prerace`) and the Circuit menu, which today's cases skip.

**G. Career sequences and the payoffs table.** Beside E for payoffs, after E for the career arm.
- *Builds:* `--memory career`, in the plan's flags, shape and registered values too (PR 2: ten heats): each heat saves and loads through E's own statements on a Node handle. `payoff-memory.mjs`: a table of payoffs carried across ten heats, written into each mind through the runner's `onOpen` hook.
- *Owns:* `scripts/relate/{sequences,compare,minds-runner,payoff-memory,comparison-plan,experiment-plan,measure-plan,fill-plan}.mjs`, `src/relate/statements/payoff-memory.js`, `tests/{sequences,payoff-memory,compare-arms,measure-plan,fill-plan}.test.js`.
- *Acceptance:* heat 1 equals the control mind; the table read back after ten heats equals the rows written; with payoffs off, carrying the table changes no heat.

**H. Browser timing and papers.** Last. *Owns:* `tests/timing/lasting.test.js`, `tests/browser/career.spec.js`, `tests/browser/frame-budget.spec.js` (C's variant, now with a stored career of 16 trees a rider), `scripts/size-budget.json` if needed, a second decision record (refines 0047), and piece C's documents. *Acceptance:* section 6's timing marks.

**Order in PR 2:** D; E beside G's payoffs; F; G's career arm beside H's tests; documents.

## 4. Graph design

### In a mind

| Element | Change |
| --- | --- |
| `Strike {heat, seq, t, fall}` | plus `by`, the striker's id. `heat` is now the strike number, which never repeats |
| `LEARNED {how, sure, t}` | `t` is −1 for a carried tree: known before the start |

A carried tree keeps how it was learned. New in `statements/lasting.js`, one strike a tree, distinct keys:

```cypher
// mind.seedTrees, write, budget 10 ms for 16 trees
UNWIND $trees AS r
MATCH (me:Self)
MERGE (spot:Spot {key: r.spot})
  ON CREATE SET spot.run = r.run, spot.station = r.station, spot.lane = r.lane
CREATE (p:Trunk {key: r.key, run: r.run, line: r.line, d: r.d, x: r.x})-[:ON]->(spot)
CREATE (s:Strike {heat: r.heat, seq: r.seq, t: r.t, fall: r.fall, by: r.by})-[:AT]->(p)
CREATE (me)-[:LEARNED {how: r.how, sure: r.sure, t: -1}]->(s)
WITH me, r, s
OPTIONAL MATCH (who:Rival) WHERE who.id = r.by
FOREACH (_ IN CASE WHEN r.by = me.id THEN [1] ELSE [] END | CREATE (s)-[:BY]->(me))
FOREACH (o IN CASE WHEN who IS NULL THEN [] ELSE [who] END | CREATE (s)-[:BY]->(o))
RETURN count(s) AS trees
```

The `MERGE` key reads a row variable and cannot be a `WHERE`; piece A's 500-row test holds it.

Changed: `mind.recordStrike` sets `s.by = coalesce(s.by, CASE WHEN $mine THEN me.id ELSE $rider END)`, since `$rider` is null for a rider's own strike, and also returns the trunk's `key` and `x`, so the page knows which tree the graph chose. `mind.turnAhead` returns `rider: coalesce(who.id, s.by)`, so a striker missing from today's field still has an id. A screen finds the name with `persona(id)` in `src/rivals/personas.js`.

### In the career, schema 3

| Element | Properties | Rule |
| --- | --- | --- |
| `Trunk` | `key`, `run`, `course`, `hash`, `line`, `d`, `x` | `key` unique, index on `run`. `hash`: the course's `latticeHash` |
| `Strike` | `id` (`heat:seq`), `heat`, `seq`, `t`, `fall` | `id` unique. `heat` is a property, not a link, so pruning a heat leaves it |
| `(Rider)-[:LEARNED]->(Strike)` | `how`, `sure` | At most one per rider and trunk |
| `(Strike)-[:STRUCK_AT]->(Trunk)`, `-[:STRUCK_BY]->(Rider)` | | Exactly one trunk. At most one rider, the player too |

No name collides with `career-shape.js:9-20`; `BY` is not reused. New file `statements/career-trees.js`:

```cypher
// career.loadTrees, read, 4 ms. One row: the next number and the trees, from one snapshot.
OPTIONAL MATCH (h:Heat)
WITH coalesce(max(h.n), 0) + 1 AS next
RETURN next, COLLECT {
  MATCH (p:Trunk) WHERE p.run = $run AND p.hash = $hash
  MATCH (me:Rider)-[k:LEARNED]->(s:Strike)-[:STRUCK_AT]->(p) WHERE me.id IN $riders
  OPTIONAL MATCH (s)-[:STRUCK_BY]->(who:Rider)
  WITH me, k, s, p, who ORDER BY me.id, p.d, p.x, p.key
  RETURN {rider: me.id, key: p.key, d: p.d, x: p.x, how: k.how,
    heat: s.heat, seq: s.seq, t: s.t, fall: s.fall, by: who.id} } AS trees

// career.dropStale, write, 2 ms
MATCH (p:Trunk) WHERE p.run = $run AND p.hash <> $hash
OPTIONAL MATCH (s:Strike)-[:STRUCK_AT]->(p)
DETACH DELETE s, p

// career.saveTrunks, write, 4 ms. Answers which stored trunk each row is.
UNWIND $trunks AS r
OPTIONAL MATCH (p:Trunk)
WHERE p.run = $run AND abs(p.d - r.d) < $along AND abs(p.x - r.x) < $across
WITH r, p ORDER BY (p.d - r.d) * (p.d - r.d) + (p.x - r.x) * (p.x - r.x), p.key
WITH r, head(collect(p)) AS old
FOREACH (_ IN CASE WHEN old IS NULL THEN [1] ELSE [] END |
  CREATE (:Trunk {key: r.key, run: $run, course: $course, hash: $hash, line: -1, d: r.d, x: r.x}))
RETURN r.key AS key, coalesce(old.key, r.key) AS trunk

// career.saveStrikes, write, 4 ms
UNWIND $strikes AS r
MATCH (p:Trunk) WHERE p.key = r.trunk
OPTIONAL MATCH (known:Strike) WHERE known.id = r.id
WITH r, p, known WHERE known IS NULL
OPTIONAL MATCH (w:Rider) WHERE w.id = r.by
CREATE (s:Strike {id: r.id, heat: r.heat, seq: r.seq, t: r.t, fall: r.fall})-[:STRUCK_AT]->(p)
FOREACH (o IN CASE WHEN w IS NULL THEN [] ELSE [w] END | CREATE (s)-[:STRUCK_BY]->(o))

// career.saveLearned, write, 6 ms. A surer way replaces a weaker one.
UNWIND $learned AS r
MATCH (me:Rider) WHERE me.id = r.rider
MATCH (s:Strike)-[:STRUCK_AT]->(p:Trunk) WHERE s.id = r.strike
OPTIONAL MATCH (me)-[k:LEARNED]->(:Strike)-[:STRUCK_AT]->(q:Trunk) WHERE q.key = p.key
WITH me, s, r, collect(k) AS old, min(k.sure) AS best
WHERE best IS NULL OR r.sure < best
FOREACH (k IN old | DELETE k)
CREATE (me)-[:LEARNED {how: r.how, sure: r.sure}]->(s)

// career.trimTrees, write, 4 ms. Keeps the surest, then the newest, $keep = 16.
MATCH (me:Rider)-[k:LEARNED]->(s:Strike)-[:STRUCK_AT]->(p:Trunk) WHERE p.run = $run AND me.id IN $riders
WITH me, k, s ORDER BY k.sure, s.heat DESC, s.seq DESC
WITH me, collect(k) AS all
UNWIND all[$keep..] AS k DELETE k

// career.forgetTrees, write, 6 ms. $id null: everyone.
MATCH (me:Rider)-[k:LEARNED]->(:Strike) WHERE $id IS NULL OR me.id = $id DELETE k

// career.dropLooseStrikes, then career.dropLooseTrunks, write, 4 ms each
MATCH (s:Strike) WHERE NOT EXISTS { (:Rider)-[:LEARNED]->(s) } DETACH DELETE s
MATCH (p:Trunk) WHERE NOT EXISTS { (:Strike)-[:STRUCK_AT]->(p) } DETACH DELETE p

// career.taught, read, to be measured, in statements/career-tools.js: whose crash taught whom
MATCH (a:Rider)<-[:STRUCK_BY]-(s:Strike)<-[:LEARNED]-(b:Rider), (s)-[:STRUCK_AT]->(p:Trunk)
WHERE a.id <> b.id
RETURN a.name AS teacher, b.name AS taught, count(DISTINCT p) AS trees
ORDER BY trees DESC, teacher, taught LIMIT 20
```

All budgets are to be measured. Plans, which E's tests prove with `EXPLAIN`: `loadTrees`, `dropStale`, `saveTrunks` and `trimTrees` seek `Trunk.run`; `saveStrikes` and `saveLearned` seek the unique keys and `Rider.id`. E first checks that a delete and a create in one row behave in `saveLearned`; if not, split it.

**Save order in one transaction:** the result as today, then `dropStale`, `saveTrunks`, `saveStrikes`, `saveLearned`, `trimTrees`, the loose nodes. Only strikes **made in this heat** are saved, under its number `n`, never carried rows. Rows are first merged in the page (3 m along, 2 m across, `SAME_TRUNK`): each mind names a tree after its first strike. Two rows 4 m apart can still get one stored trunk from `saveTrunks`, so `career-write.js` then keeps one memory for each rider and stored trunk: the surest, then the earliest. The player's id is mapped as in `heatRecord`, and back.

**Numbers.** `loadTrees` goes through the save queue, so a save under way is in the answer. One read gives both: the worker runs one statement a call and refuses a transaction on a read-only career. The running heat takes that number, or one more than the highest in the event when the event is the source. So a carried and a new strike never share a key.

In the event each settled heat keeps its number until its save commits, then takes the career number `n`. At every finish and commit, unsaved records are lifted above the highest number in the event. So no two ever share a number. A running mind keeps the numbers it was seeded with.

**Limits.** Sixteen trees a rider and course, held by `trimTrees`. With 12 cast riders and 14 courses: at most 5,376 more nodes and 8,064 more links, on about 15,700 and 46,600 (`career-shape.js:33`). `maxNodes` rises from 20,000 to 22,000; `maxRels` 60,000 holds. E measures a full career's file against `maxBytes` (8 MB), and stops if it does not fit.

**Backup, restore, forget.** The dump reads every node and link. A restore replaces the store. Forget deletes a rider's links, then what nobody remembers; results stay. Older builds open schema 3 read-only and refuse its file.

## 5. Measurement plan

### The two counts of decision 25

| Term | Definition |
| --- | --- |
| Mistake | An event `fall`, or `miss`: a shot that missed its target. A `gate-miss` is not one (`src/race.js:1217,1617`) |
| Tainted | The rider made a mistake in the last 5 s, 5.0 included, as in `recoveryOvertakes` |
| Overtake | An event `overtake`: a pair changed order by more than 2 m, on snow or at a range |
| **Count 1** | Overtakes where neither rider of the pair is tainted, a heat |
| Together | Seconds in which both riders of a pair ski (`phase === 'ski'`) within 30 m along the course, summed over pairs |
| Clean together | The part where neither is tainted |
| Clean snow passes | Count 1 overtakes where both riders ski |
| **Count 2** | clean snow passes ÷ clean together × together, a heat |

Fewer falls leave more clean time, so count 1 rises by itself.

**Pooling.** In a cell, sum the raw figures over its heats, then divide. Mind ÷ control must be at least 0.95 for both counts in every judged cell. Interval: 10,000 bootstrap draws over seeds, printed, not judged. No verdict if clean together is 0.

**Printed for each cell:** falls; all overtakes and their ratio; both counts; the raw sums; finish time. Count 2 has little room and may fail.

### Sequences

A block has *S* = 100 seeds and starts at *b*; 400 seeds are four blocks. It gives 100 sequences. Sequence *s* ends on seed *b+s*. The heat *j* places before the end uses seed *b* + ((*s* + 37·*j*) mod 100). So each heat position covers the block's seeds once, no other seed is used, and all arms on a block share their earlier heats. Sequences share seeds, so they are not fully independent.

The last heat's seed sets the line-up of the whole sequence, and the control races only that heat. Real fields change, so this is the upper end of memory. A split field's halves are chosen once a sequence, by rider id.

| Run | Arms | Heats | Judged heat |
| --- | --- | --- | --- |
| PR 1 | control; `mind` (event memory); `lasting` off; `lasting-shifted` | 3 | the 3rd: the most an event carries (two heats), so hardest on overtakes. 1 and 2 printed |
| PR 1, true event | `mind`; `lasting` off. Below | 3 | 3rd |
| PR 1, reported | split field: half with `lasting`, half without, then swapped | 3 | 3rd |
| PR 2 | control; `mind` (career); `lasting` off; `lasting-shifted` | 10 | the 10th. Every heat printed |
| PR 2, payoffs | `mind`; `mind` with payoffs and the carried table | 10 | 10th |

- **Courses.** Judged: the five of the marks (Logan Pass, Rising Wolf, Lake McDonald, Garden Wall, Numa Woods). Mount Brown and Iceberg Lake: reported, never held out.
- **Columns.** Judged for falls, count 1 and count 2: 60 and 30 at normal speed, rules 2 and 3, five courses: 20 cells (decision 17). Reported beside them: unpaced, and work 2's slow-device column at 30. After work 2, "60 as played" carries a device's delays and is no longer the unpaced race, as it is in #432. If work 2's columns are not there when this work is judged, the pull request says so plainly, and does not print one column twice under two names.
- **A second block (decision 14).** A cell that misses any of the three marks on its 400 seeds is one missed cell. At most two may race a second registered block of 400, and all three marks are then judged on 800. Three or more are a miss.
- **Seeds.** Tuning: 1 to 100. Finished choice: 100 verification seeds the orchestrator assigns. Held out, once each pull request: 400 for control and `mind` in the judged cells; the first block of 100 for the reported columns and for `lasting` off.
- **The effect** is one measure: fewer falls, `lasting` on minus off in the judged heat, rules 2 and 3 together, on Rising Wolf. The interval must lie wholly below 0 in each of the four columns. The rest is only printed.
- **The shifted arm:** on Rising Wolf at 60 and at 30, real places must save more falls than shifted ones, with an interval clear of 0, on verification seeds. If not, stop before the held-out run.
- **The true event**, the player's own case: six riders (a scripted player, five rivals), Rising Wolf, difficulty `normal`, each heat's band from `stageBand`, line-ups from a Circuit the control played, the same in both arms; 60 and 30, rules 2 and 3 together, 100 verification seeds. `lasting` on must give fewer falls than off, interval below 0 in both columns, or stop before the held-out run.
- **Fading.** If the effect is gone at 30 or on the slow column, change how far ahead a mind asks.
- **Payoffs** are switched on only if the interval of one measure (falls, position or finish; the same in every column, named before the verification run) leaves out 0 in the good direction in every column, with count 1 and 2 kept. If nothing shows on tuning seeds, no held-out seeds are spent and the table goes to #430. **On a pass nothing ships yet:** the storage of payoffs is designed as its own piece, and the switch stays off until it is built.

**Registered on #430 before any held-out seed:** this section, the commit, the tools and the blocks.

### Cost

Estimates, at 6 s a heat (`work2-design.md`; finer ticks may double it). The off arm shares heat 1.

| Held-out run | Heats, PR 1 | Heats, PR 2 |
| --- | ---: | ---: |
| 20 judged cells × 400 seeds × (control + sequence) | 32,000 | 88,000 |
| Reported columns: 20 cells × 100 | 8,000 | 22,000 |
| `lasting` off: Rising Wolf and Garden Wall, 2 rule sets, 4 columns, × 100 | 3,200 | 14,400 |
| **Total; runner-hours; hours at 8 jobs** | **43,200; 72; 9** | **124,400; 207; 26** |

The rest is not held out. Verification, 60 and 30, four courses, other arms and the true event on Rising Wolf only: about 15,000 heats (25 h) for PR 1, 36,000 (59 h) for PR 2. Payoffs on tuning seeds, two courses: 16,000 (27 h).

**Runners.** A job stops at 240 minutes (the job `compare` of `mind-frames.yml`); a plan holds at most 256 cells (`CELLS` in `measure-plan.mjs`). A job is one course, rule set, column and block: at most 600 heats in PR 1, 1,100 in PR 2, where a cell with an off arm is split in two. That is 100 and 116 jobs. Tuning and verification jobs stop at 120 minutes (the job `cell` of `relate-experiment.yml`), and an experiment plan holds at most 24 cells: B2 cuts them to fit. If its timing puts a job above 180 minutes, stop and report.

## 6. Marks

All are judged with memory on, the `mind` arm's default.

| Mark | Judged by | Exists? |
| --- | --- | --- |
| Falls at most 1.05 of the control, every judged cell | `scripts/relate/passing-mark.mjs` | B1 |
| Count 1 and count 2 at least 0.95; missed cells counted over all three marks | the same | B1 |
| `lasting` on against off: fewer falls on Rising Wolf, all four columns | `scripts/relate/learning-mark.mjs` | yes; B2 extends it |
| Real places beat shifted ones; fewer falls in the true event | the same, verification seeds | B2 |
| Silent mind equals the control; no golden heat moves | `tests/intent.test.js`, `tests/golden-heats.test.js`, `frozen-policies.mjs` | yes |
| Page median under 3.5 ms, p95 under 7 ms at 4x | `tests/browser/frame-budget.spec.js` | yes; C and H add carried trees |
| Late turns under 2%, at least 90% of turns commit | the same page; the real-time page of work 2 | work 2 |
| WebAssembly growth under 20 MiB a heat | `tests/circuit/memory.test.js` (`mind-memory` job) | yes; A runs it with carried trees |
| Eight minds load stored trees in under 100 ms more, on a desktop, median and worst of 20 | `tests/timing/lasting.test.js` (serial) and a browser run | H; no factor |
| The first heat of a visit gets its memory | `career.spec.js`: late reads at most 1 of 20 cold starts at 1x. At 4x the limit is written down after a first set of 20, never above 5, and a fresh 20 are judged | H |

If the overtakes marks fail at ten heats, do not tune. Options for the maintainer: the event step only; fewer heats of memory; accept the price.

## 7. Size, memory, frames

- **JavaScript.** Budget 581.6 KiB (`scripts/size-budget.json`), 578.8 used at `97371ae` (check); works 1b to 4 come first. My guess: PR 1 adds 1 KiB, PR 2 adds 3 to 4, so **PR 2 probably does not fit**. Recommended: then raise the budget, with each piece's bytes.
- **Frames.** No new call in a race. `turnAhead` finds up to 16 trunks: C and H judge the page.
- **Loading.** The career worker took up to 1.4 s to start on a phone (ADR 0047), hence the early open.

## 8. Files outside `src/relate`, `src/rivals`, `scripts/relate`

Open pull requests as of 2026-12-23.

| File | Piece | Reason | Also changed by |
| --- | --- | --- | --- |
| `src/main.js` | F | Source, save with trees, early open, forget | #432, #408, #409 |
| `AGENTS.md`, `docs/gameplay.md` | C, H | Decision 23; what rivals remember | #432 |
| `CONTRIBUTING.md`, `docs/adr/README.md`, new records | C, H | New options and tool; decisions | #432, #408, #409 |
| `.github/workflows/mind-frames.yml` | C | Page timing on carried trees | #432 |
| `scripts/test-shards.mjs`, `tests/test-shards.test.js` | C, H | New test files need a time | #432 |
| `tests/e2e/smoke.e2e.js` | F | No Relate file on the two early opens | #432 |
| `scripts/size-budget.json` | H, if needed | Section 7 | #409 |
| `tests/` as in section 3 | all | | #432, #408, #409 |

**File conflict: `src/main.js`.** #432 merges first and keeps its one inherited change to the file (when `stepRace` calls the minds). #408 and #409 are this lane's own earlier drafts. Both change `src/main.js`. #408 is closed when PR 2 opens, and #409 is closed by work 7; neither is ever merged, so neither counts. If any other open pull request changes `src/main.js` when piece F starts, the builder stops and reports. On 2026-12-24 neither draft changed `tests/e2e/smoke.e2e.js`; the builder checks this again when piece F starts.

## 9. Dependencies on unmerged works

| Work | Assumed | Re-check when it lands |
| --- | --- | --- |
| 1c, baked lines in forks | Lines move up to 7.5 m on Rising Wolf, so riders strike other trees | Section 2's figures are then old: re-race tuning first |
| 2, fair comparison | `--device`, `worker-delays.json`, and its owner's `compare.mjs` | B2 needs it. B1 does not |
| 3, feelings with causes | Rewrites `feelings.js` | If it exports a forget, F calls it |
| 4, paddock | Writes `told` and changes `turnAhead`, `recordStrike`, `record.js`, `race-host.js` | A told tree carries as `told`, without its chain. Measure `lasting` with news on: both save the same falls |

A and work 4's mind piece touch the same files: never together.

## 10. What needs a person

- [ ] A Circuit event on Rising Wolf at Normal, then Relaxed: do rivals seem to learn? After retries, is it too hard, or forgotten too soon?
- [ ] Chrome, Safari, Firefox: race, reload, race; back up, forget one, forget all, restore.
- [ ] A phone at 390 px and a controller: forget, confirm, cancel; a cold start.
- [ ] A second tab, private browsing: the heat starts. A schema 2 career keeps its history.

## 11. Open questions for the orchestrator

1. **How much does an event carry?** (a) *Recommended:* the last two settled heats, as many as a final sees, so the judged third heat is the most there is. It narrows decision 26 for retries only: a tree gone round twice is forgotten in a third try, until PR 2 ends this wherever the career opens. Tell the maintainer before the build. A waits for the answer on this one number; it is a constant, so the rest of A can start. (b) All of them: then PR 1 must also be judged at ten heats, at the cost of PR 2.
2. **The order.** Default: #430's. PR 1 right after work 2 would settle strike numbers and `s.by`, which news also needs, but memory must then be measured again after work 4. Only the maintainer can choose that.
3. **The fingerprint covers all of the lattice**, so a snow change also drops a course's trees. (a) *Recommended:* accept. (b) A new hash of tree places only.

**For the orchestrator to do:** post the recall figures on #61 and leave it open; move habits to #205; say on #381 what is left (feelings, payoffs and belief history are not saved); close #408 when PR 2 opens.

## 12. Not verified

- Nothing was run, no Cypher either.
- Whether real sequences match the stand-in; what two heats of memory do, also in the true event; anything after 1c.
- Whether count 2 reproduces the check's figure. Here a pair need not be on one line of a fork; the check does not say.
- That the draft merges cleanly. Works 1b to 4 were read as designs or branches.
