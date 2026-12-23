# Survey: work 8 of #430 and "Needs the maintainer"

Base: `main` c73508c; #432 head 53fa118. Read-only: no tracked file changed, nothing pushed or posted. Marks: [run], [read], [inferred].

## Outcome
- #201 and #202 can be closed, each with one note. #72, #205, #207, #208 are unbuilt (some parts exist); #210 is an unstarted spike.
- #100, #101, #220 are still true.
- Two traps: work 6 asks to save player habits, but the habit schema is #205 (work 8). On courses 1–7 a rider has zero hazard beliefs, so #63's two "ice" captures cannot be staged there.
- Three things people will need are missing: the blind A/B alias, a way to read the render bench on a phone, and minds-on/off in the playtest log.

[run] `pnpm build`, `pnpm offline`, `pnpm size` (ok: entry 95.6%, all JS 97.3%); `node --test` intent, perceive, distribution, mind-loop, relate-engine: 52 tests, 51 pass, 0 fail, 1 todo.

## 1. The issues

### To build or finish
**#72 field by query, nemesis, drift.** Unbuilt in play.
- Exists [read]: `nemesis`, `lastFive`, `specialists` in `src/relate/statements/career.js:245-283`, called only by `tests/career.test.js` [run grep]. `career-write.js:124` records traits each heat.
- Left: a query-backed field with fallback; nemesis captions (countdown, results); stance on the line-up card; the `BEAT` chain line; the drift rules and bounds; a 200-heat difficulty check.
- Issue errors [read]: `src/rivals/field.js` is not new, and `pickField` already names a JavaScript function (`src/circuit.js:164`).
- Depends on: work 6 (career that lasts); work 3 (grudge toward the player, decision 20); work 7 (what the player sees). Release blocked on #75.

**#205 models of other riders.** Unbuilt.
- [run grep] No `TENDS` or `Habit` on `main`. #408 has `// No Habit schema yet (#205)` and `habits: []` (`src/relate/mind-memory.js:94,105` on that branch); its `shadow.js` reads fork tendencies of the player only.
- Left: all six steps. Payoffs already keyed by opponent (`src/rivals/learn.js`) are not habits.
- Depends on: #61 (in work 6's draft); work 1 (the one-record-per-turn write path); work 4 if habits are told; work 7 for the voiced surprise.
- **Order conflict [read]:** work 6 ("Save the player's habits") and #381 need this schema. Move the schema into work 6, or that checkbox to work 8.

**#207 mind ontology and persona vault.** Unbuilt.
- [run] No `src/relate/mind-ontology.yaml`, no `scripts/relate/minds.mjs`. WASM 1.7.0 still answers `preview feature 'ontology' is not enabled`; 1.7.0 is still npm `latest`, so use the Node-validation fallback.
- [run] Starting from a bundle: `openBundle` is read-only. [read, `relate.d.ts`] `cloneBundle(bytes, uri)` copies into an OPFS store in a dedicated worker, not into memory. Step 5 therefore still waits on relatedb/relate#2167 unless minds become durable stores.
- Left: YAML, statement check, starter-mind build, schema version and migration, the 300 ms target.
- Depends on: works 1, 3, 4, 6 settling the schema. Draft #408 defines its own `MIND_VERSION`, so fix one version scheme in work 6, not after.

**#208 race knowledge for groomed courses.** Unbuilt.
- [run, scratch script, veteran scouting 0.86, fast line, seed 1] Courses 1–7 have 0 ice, well or deep-powder cells. A veteran on Logan Pass holds 175 `goodLine` + 2 `shortcut` beliefs, about 7.0 per 8-station window; the issue asks for 10.
- [read] `BELIEF_KINDS` (`src/relate/mind.js:21`) has none of the eight new kinds. Corduroy and chop do exist on runs 1–7 (`src/speed.js:38-65`), so those beliefs have something true to say.
- Left: all six steps and the lint.
- "Minds beat v2 on runs 1–7" needs a belief that changes speed or passing; #430 records that knowing ice, wells or powder moved no result. Depends on work 2 (fair comparison) and work 4 (tips).

**#210 heat director relate (spike).** Not started.
- [read] The JavaScript director is in `src/rivals/director.js`; no director relate exists.
- Left: the spike, the comparison over 100 seeds, the composed-store cost, the recorded verdict.
- Depends on: work 4 (live paddock with shown feelings), work 3 (grudge pairs that occur in one heat). #181, #180, #187 are consumers only.

### Check and close
**#201 tactic vocabulary: close.** [run] `tests/intent.test.js` passes: tactic constant equals seeded `Tactic` nodes (:17), silent engine equals v2 (:100), tape carries intents (:135); `tests/mind-loop.test.js:192` replays a minded heat with the engine's call throwing. ADR 0051 exists [read]. Remaining: only the ontology comparison; move it to #207.

**#202 perception: close after #432.** [run] `tests/perceive.test.js` covers the fixture set, the shove 200 m ahead and the 32-`Seen` cap. Frame budget at 4× with perception: #430 comment reports median 0.6 ms, p95 3.4 ms on #432 [read, not re-run]. The 6× miss the issue cites is now "reported", not a blocker (#430): record the figure when closing. Build step 1's "exertion" does not exist in `Race` (`perceive.js:62`): drop it.

### Clean-ups
| Issue | Still true? | Left | When |
|---|---|---|---|
| #100 lock helper | Yes [read]: wait loops inline three times in `src/relate/engine.js` (`call`, `transaction`, `free`); no helper | `handle-lock.js`; existing tests unchanged | Next PR that touches `engine.js`. #432 already edits it (+9/−3) without this |
| #101 `withTransaction` | Yes, and wider [run grep]: `.begin/.commit/.rollback` also in `career-host.js` (several), `bench/career-worker.js`, `churn.mjs` | One helper in `execute.js`; decide whether the career host and `churn.mjs` are in scope, or the acceptance line cannot be met | With #100; work 6 touches `career-host.js` |
| #220 lazy chunk | Half [read]: the folder rule is done; `src/main.js:112-117` still imports **six** `./relate/` modules statically (`engine`, `world`, `stories`, `career-slot`, `career-settings`, `lines`; the issue names three) | Make lazy, or (recommended [inferred]) allow named facades and change the line | A PR editing `main.js`; check open PRs first |

## 2. Evidence #63 asks for
Save every item at the moment it is made, with commit, courses, rules, pacing and seeds. Put tables in the PR body or an issue comment: Actions artifacts expire (#432's comparison 90 days, frame reports 30, screenshots 14) [read].

| Item | Work that produces it | Save at that moment | Exists today? |
|---|---|---|---|
| Tables, 100 seeds, Logan Pass, Rising Wolf, Lake McDonald, v2 vs minds | 1, 1b, 1c, 2 onward | `report.json`/`baseline.json` and the Markdown table | Yes, old: #63 comments (2026-12-21, `25390ef`/`ff3265d`). Stale |
| Perception, gossip, learning each switchable | 2 (tool), 4, 6 | the on/off arms | Partly: `--senses`, `--map`, `--ablate`; learning needs work 6 |
| Time and score spread | every table | table | Yes [run] |
| Overtakes/km and recovery overtakes | every table | table | Yes [run] |
| Distinct lanes per station | every table | table | Yes (`lanesPerStation`) |
| Falls into hazards heard / not heard about | 4 | per-crash list with whether the rider was told | **No**: `null` (`compare.mjs:99-100`) |
| How often a told belief changed a line | 4 | on/off difference in what riders did (a count of intents is not evidence, decision 6) | **No**: `null` (:101) |
| #154 race-quality measures, both fields; bands not worsened | every table; #399 | table plus `relate:quality` output | Yes [run] |
| Capture: rider avoids something it was told about | 4 (telling) | heat capture JSON (intent log, seed, build) + one sentence | No |
| Capture: rider hits what it was not told about | 4 | same, same seed as above if possible | No |
| Capture: rider blocks a rival it resents | 3 (and 20) | same; note the grudge's cause | No |
| Frame test at 1×, 4×, 6× | 1, 2, 5, 7 | log lines, commit, runner | 4× per push; 1× and 6× in #432's `mind-frames.yml` |
| `compare.mjs` deterministic | exists | a repeat-run equality | Yes [read; `repeat` arm] |
| `pnpm test` needs no browser; `test:browser` documented | exists | — | Yes (`CONTRIBUTING.md:83`) [read] |
| Blind alias `?blind=a` / `?blind=b` | 7 (no work names it: assign it) | the mapping, kept from players | **No** [run grep] |
| Legibility: right rider named, minds vs v2 | after 7, playtest | per player: answer, truth from the capture, which block | No |
| Recommendation for #30 | last | comment on #30 and #63 | No |

The three captures as written assume ice. Courses 1–7 have none [run], and ice moved no result [read, #430]. Retarget captures 1 and 2 at trees on Rising Wolf (maintainer's call).

## 3. Gate #30
**Must see** (the issue's list, with its source):
1. The #63 report: same seeds, #154 bands not worsened (#430: all bands pass before the gate; #399).
2. Blind legibility: the right rider named more often with minds.
3. Frame cost, eight riders, 4×.
4. #27 phone results and the #175 device matrix (open).
5. #28 size-build result (closed).
6. Download cost on a preview: transfer size of module and one pack, against #177 (open).
7. Playtest on Logan Pass and Rising Wolf, at least three people, blind.
8. Open engine defects, starting with relate#2165; #31.
9. Map or payoff changed what a rider did; "never" means the minds are lookups.
10. Three of five players trace a move back through its reason path; the paddock answers a cross-rider question on screen.
11. Also from elsewhere: 6× figures and the learning-on comparison (#430); review #75.

**The decision:** on by default in web, by device tier, or hold; plus precache of the module, the offline file, and ADR `decided`/`decided_by`, roadmap #23. Working default: web on, offline on v2.

**What #23 says [read]:** gate 3 is #30: "minds beat policy v2 in a blind test of 'which rider had it in for you' and do not worsen the bands. The download is measured." Its label-phase exit test adds median under 4 ms, p95 under 8 ms at 4×. Gate wording is provisional until #197.

**Outline of the recommendation (not written):** (a) one-line choice and tier; (b) hard and band marks, cell table; (c) what a player notices: legibility, reason path, paddock question, clips; (d) what the graph gave that plain data would not, with on/off effects, including the null ones; (e) cost: download, start-up, frame, late turns, memory, by device; (f) risks: relate defects, #75, unmeasured devices; (g) what would reverse it.

## 4. Checklists (times are estimates [inferred])

### Getting a build (all checks)
- [read] Every PR gets a Vercel preview; the Vercel bot comment on the PR has the link. #432's: the address in the Vercel bot's comment on pull request #432 (`gh api repos/johnymontana/freestyle-biathlon/issues/432/comments`). Production (`main`): `https://freestyle-biathlon.vercel.app`.
- [run] Both answered 200 from this container without a login. The preview also serves `/scripts/relate/bench.html`; production gives 404 for it (`vite.config.js`: preview only; ADR 0016 keeps production to the web build).
- Switch minds on: `/?relate=1&run=13&rivals=3` (up to `rivals=7`). Off: drop `relate=1`. Extras: `&capture=1` (pause/results offer **Save heat log**), `&perf=1`, `&playtest=P1`, `&minds=debug` (pause → **Rider minds**), `&graphs=debug` (F3). Never use the debug flags in a blind test.
- Test online: the Relate files are not precached, so `?relate=1` offline runs without minds [read].
- A preview follows the branch head. Keep a heat log each session; it records the build.
- "Minds loaded" sign: press **G** (or tap the race timer); the Relate line shows `pack in N ms` [read]. With `minds=debug`, the **Rider minds** entry appears.

### A. Phone, iPhone Safari only (#27) — about 45 min
Needs an iPhone; a Mac with Safari Web Inspector for step 5.
1. Note model, iOS, warm or cool. Low Power Mode off.
2. Open `<preview>/scripts/relate/bench.html?quick=1`, wait for "Done", **Copy JSON**, paste in #27. Then without `?quick=1`.
3. Turn Low Power Mode on; repeat the full run; turn it off.
4. Open `<preview>/?relate=1&run=13&rivals=7&perf=1&capture=1`. Race twice. Write down: loading time, the monitor's FPS, P95 and Relate line, quality shown (`Auto · …`), any stall, crash or reload, warmth. Save the heat log.
5. Mac connected, at the finish, in the console: `copy(window.glacierMindStats)` and `copy(window.glacierRelate)`. Record turns, late, skipped, errors; median and p95 of Relate ms.
6. Repeat 4 with Graphics → Battery saver, and once without `relate=1` to compare.
- Render bench (#173): `?bench=13&rivals=0|3|5|7&quality=0|1|2`. **Gap [read, `main.js:1868`]:** the report is in a hidden element and console only, so a phone needs the Mac. A Copy button would remove that.
- **Now:** all of it (bench, and the game on #432's preview). **End only:** the figure used for #30, after work 2 and on the final build.

### B. Safari (Mac, and iPhone for touch) — about 30 min
1. Open `?relate=1&run=13&rivals=3&capture=1`. No error notice; monitor shows the pack line.
2. Race to the finish: rivals move normally, captions appear, results show the story and **Watch** buttons; replay seeks.
3. Run `?relate=1&run=1&rivals=3`, then return to the menu and start again (memory, worker restart).
4. Settings → Save: **Back up career**, **Restore career** with that file; reload and repeat; open a second tab and play; then a private window. Play must continue in all.
5. Console: note any error. With `minds=debug`, open **Rider minds** in a pause and in replay.
6. Write: version, each step pass/fail, console text, heat log.
- **Now:** all. Repeat after works 5 (inspector), 6 (saved minds), 7 (UI). CI's `career` job already runs the store in WebKit and Firefox, report-only; it does not run the game with minds there [read].

### C. Firefox (desktop) — about 30 min
Same as B. Also check the console for a failed module worker (the game then falls back to minds on the page, `loadRelate` in `main.js`) and say if frames stutter. **Now**, same repeats.

### D. Physical controller — about 30 min per controller type
1. Pair, press a button, open `?relate=1&run=13&rivals=3&graphs=debug&minds=debug`.
2. Menus with D-pad/stick; A starts and jumps; B boosts; LT/RT brake/tuck; range: right stick aim, LT hold, RT fire; right stick press shoves; Menu pauses; View replays.
3. Debug: hold Back + A toggles graphs; Back + B inspects in replay; Back + D-pad up/down riders, left panels, right node; a tap of Back still opens replay.
4. Finish: results, **Watch**, restart, all without mouse. Write controller, browser, OS, any dead or double action.
- **Now:** steps 1–4. **Again after works 5 and 7** (new panels), and #190 (open).

### E. Playtest (#209, #30, #63) — 5 players, about 30 min each, about 4 h with setup and report
Protocol: `docs/playtest.md` [read]: 5 players, 2 not used to racing games, at least one phone and one keyboard, consent note, codes P1–P5.
1. Before: dry run with one person. Observer prepares two links, A and B (minds on/off), order alternated between players and hidden from them; until `?blind=` exists, the observer types the URL and covers the address bar.
2. Warm-up 3 min on Logan Pass (`?playtest=P1&run=1`); runs 15 min.
3. Block 1: two heats, `?playtest=P1&run=13&rivals=5&capture=1` (+`&relate=1`), then Logan Pass; save each heat log. Block 2: the other setting.
4. Ask: which rider had it in for you, and why, in which block? Name a rival and something it did because of something earlier. Then the protocol's survey.
5. Write per heat: player code, block, minds on/off, answer, truth from the heat log, right/wrong. Export the playtest log; run `node scripts/playtest-report.mjs <folder>`.
- **The log records neither `relate` nor a heat summary** (`src/telemetry.js`) [run grep, read]: the sheet must.
- Pass lines: #209 four of five name a rival and an action from an earlier event; #30 three of five trace it through the reason path, and minds beat v2 on "which rider".
- **Only at the end** (works 3, 4, 7: grudges, paddock, reason paths, tells, dossier). An early two-person round on #432 could find control and readability problems, but proves nothing for the gate: the player sees almost nothing of the mind yet [inferred].

## 5. Out of date, with corrections
| Where | Says | Correct |
|---|---|---|
| #63, #30, #23 | frame budget 4/8 ms at 4× | #430 hard mark 3.5/7 ms, late turns <2%, ≥90% of turns commit |
| #63 | three courses, 100 seeds | five courses; 400 held-out seeds for falls/overtakes (decisions 5, 11, 14, 17) |
| #63 | minds on the page thread | they run in a worker [read] |
| #63 | `?field=a` | `?blind=a` (its own header) |
| #63 | gossip switch waits on #60 | #60 is merged; the measures are still `null` [run] |
| #30 | "how often" map or payoff changed a move | on/off effects only (decision 6); payoffs off until work 6 (10) |
| #30 / #209 | three of five vs four of five; "at least three people" vs five | one set of pass lines before the playtest |
| #201 | reasons `rule, recover, hazard, grudge, respect` | also `map, payoff, piste` (`intent.js:26`) |
| #202 | `Seen` written, never read | `statements/feelings.js` and `history.js` read them |
| #207 | waits on #2167 for `cloneBundle` | method exists but needs OPFS; in-memory writable open still missing |
| #27 | three devices incl. Android | iPhone and Safari only (comment 2026-12-18) |
| #27 | preview redirects to Vercel login | 200 without login now [run] |
| #27 | bench models the game | its frame workload thinks on the page; the game now uses a worker, so game figures (A4–5) are needed too [inferred] |
| #75 | blocks release of cast, voices, music | cast, announcer and stems are already on `main` [read] and so in production [inferred]. **Maintainer:** review what shipped, and add player grudges (decision 20) and reason retelling to the description |
| #31 | ontology request | a bullet only; no paste-ready draft. Needed for #207. Lane drafts in #31, posts nothing upstream |
| #31 | tick on new release | nothing to tick: 1.7.0 is latest [run] |

## 6. Not verified
- No browser run of the game: URL flags, menu labels, controller gestures and fallbacks are from code and docs. No phone, Safari, Firefox or controller.
- Preview and production checked by HTTP status and title only, from one container; a login could still apply elsewhere.
- Not run: full `pnpm test`, `pnpm perf`, frame or career browser tests. `compare.mjs` ran for 3 seeds only (rules 3, Rising Wolf, unpaced, `main`), to see which measures it prints; no figure from it is evidence.
- #432's frame and seed figures are from #430 comments. Its diff was listed, not reviewed.
- #61, #50, #203, #381 were read only in part; #175 and #177 only for state.
- All times in section 4 are estimates.
