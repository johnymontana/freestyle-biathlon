<!-- Review round 2 of pull request #432, area `mind`, on a85a87d. The reviewer's report, word for word. Received 2026-12-24 01:37 UTC. -->

Verdict: blockers found

# 1. Outcome
- One blocker, in a guide and not in the code: `AGENTS.md` says something about rider minds that this pull request made untrue, and its test lists name none of the new files (criterion 7, decision 23). The guide pass you announced can settle it.
- I found no fault in how a rival learns and acts. M1, M2, M4 and M5 are gone. M3 is gone from the records and CONTRIBUTING. M6 still holds as a note.
- Sight, 100 Rising Wolf heats: 1,828 lessons by sight, 0 outside the view, 0 missed. The same audit at `53fa118` finds 101 out-of-view lessons and 67 missed.
- One hold removed at a time (233 holds, 25 heats): 42 strikes prevented, 3 caused.
- Silent minds, tapes without Relate, repeats and frozen policies: 0 differences.

# 2. The first round's findings
All [run] unless marked.

| id | finding | now | what decided it |
|---|---|---|---|
| M1 | tool can't race trees on/off | gone | `compare.mjs … --ablate trunks` runs on the built mind. Its `switches` differ only in `knows`: `saw` / `none` |
| M2 | four arms repeat the mind | gone | `--ablate map`, `knowledge`, `payoffs`, `what-if`, one call each: all refused, "would race the same heats twice … It switches off a part of --mind present" |
| M3 | records describe another mind | gone in 0051, 0053-0055, 0060, CONTRIBUTING and gameplay [read against code]; `AGENTS.md` remains | mind-1 |
| M4 | strikes learned from outside the view | gone | audit in section 4: 0 of 1,828, against 101 at `53fa118` |
| M5 | no test ties the game's mind to the measured one | gone | moved each side in turn (default, game call, runner, comparison arm): `mind-defaults.test.js` fails each time |
| M6 | a hold can steer across the trunk | still holds, note | mind-2 |

# 3. What changed
Nothing. `git rev-parse HEAD`: `a85a87de3aa126330ba2848a39735b24dccb16d8`. `git status --short` is empty. My worktrees are removed.

# 4. What I ran [run]
Seeds are from 23391-23420 unless stated. No browser was used.

- **The brief's test command, before any batch of heats:** 352 pass, 0 fail, 0 skipped, 623 s. I ran five single trial heats and the refused `compare.mjs` calls beside its later files.
- **Frozen policies:** `frozen-policies.mjs --compare <main c73508c> --courses rising-wolf,garden-wall --jobs 2`: "130 heats compared on 2 courses, 0 differ" (the tool's default seeds).
- **Tree learning on/off,** Rising Wolf, rules 3, seeds 23391-23410. Too few seeds to judge the size.

| pacing | falls a heat: control / on / off | on minus off, 95% | heats changed |
|---|---|---|---|
| unpaced | 12.45 / 11.70 / 12.65 | -0.95 [-1.75, -0.20] | 20 of 20 |
| 30 | 12.45 / 11.55 / 12.45 | -0.90 [-1.75, -0.10] | 20 of 20 |

**Check 1, options.** Game call and defaults are [read]; `mind-defaults.test.js` passes.

| option | game (`src/main.js:1410`) | `runMindHeat` | comparison, built | default |
|---|---|---|---|---|
| map, knows, teach | not passed | passes undefined, so default | from `MIND` | true, saw, strikes |
| routes, payoffs, trials, hazards, veto | not passed | same | from `MIND` | false |
| trunks, entry | not passed | null | null | null |
| history, luck | not passed | default | not named | true, 0 |
| rate | 2 or 5 by graphics level | 5 | 5 | 5 |
| budgetMs | not passed (2) | Infinity unpaced, else 2 | same | 2 |
| callMs | 1 | Infinity unpaced, else 1 | same | Infinity |
| event | Circuit event or null | undefined | undefined | undefined |

No steering option differs. These can still change a race: two turns a second on Battery saver, Circuit feelings, real worker delay and timeouts, 90 Hz steps, `frame()` after the steps instead of before, and a player in the field.

**Check 5, audit.** Rising Wolf, seeds 23391-23415, 25 heats a row. I took each rider's place at the end of the tick of each event, wrapped `engine.record`, and compared every lesson and hold with it.

| commit, rules, pacing, turns/s | lessons by sight | out of view | in view, never learned | holds | holds on out-of-view lessons |
|---|---|---|---|---|---|
| a85a87d, 3, unpaced, 5 | 400 | 0 | 0 | 233 | 0 |
| a85a87d, 3, unpaced, 2 | 451 | 0 | 0 | 202 | 0 |
| a85a87d, 2, 30, 5 | 529 | 0 | 0 | 300 | 0 |
| a85a87d, 3, 30, 2 | 448 | 0 | 0 | 198 | 0 |
| 53fa118, 3, unpaced, 5 | 394 | 12 | 8 | 242 | 12 |
| 53fa118, 3, unpaced, 2 | 477 | 38 | 24 | 228 | 28 |
| 53fa118, 2, 30, 5 | 542 | 18 | 9 | 310 | 15 |
| 53fa118, 3, 30, 2 | 469 | 33 | 26 | 226 | 30 |

- At a85a87d no hold came from the turn that saw the strike, none lacked a recorded lesson, and every hold stood at a place its rider had recorded. The shortest wait from strike to hold was 0.417 s.
- Garden Wall, rules 2, 30, two turns, 6 heats: 9 lessons, 0 faults. At `53fa118`: 2 missed.

**Check 6, holds.** 25 heats, rules 3, unpaced, 233 holds:

| prevented | caused | struck either way | neither |
|---|---|---|---|
| 42 | 3 | 6 | 182 |

From 62 m before the tree to 40 m past it, with the hold / without:
- falls 24 / 43
- gates missed 83 / 86
- strikes on other trees 20 / 12

No holder went beyond 9.6 m from the centre.

**What the choice of place costs.** Hold places sit 0.65 m from the trunk's middle on average, 0.81 m at most. I moved every hold to the middle and re-raced the 25 tapes: 280 piste-tree strikes and 289 falls as built, 278 and 298 at the middle, 304 and 313 with no holds. So no cost shows. Only my script read the course's trees; no hold does [read].

**Riders followed** (Rising Wolf unless named; seconds, metres):

| rules, pacing, seed, rider | strike learned of | hold from | hold ends | at the tree |
|---|---|---|---|---|
| 3, unpaced, 23391, rider-06 | rider-02 at 1146.1/-5.7, 66.60 | 67.08, d 1131 | d 1151 | passed at -3.8; strikes and falls without the hold |
| 3, unpaced, 23393, rider-11 | rider-10 at 1590.1/-8.5, 99.38 | 99.95, d 1557 | d 1595 | passed at -6.4; strikes without it |
| 2, 30, 23391, rider-07 | rider-10 at 1129.3/-4.2, 47.88 | 48.38, d 1099 | d 1135 | passed at -6.3, missed the gate at 1137 |
| Garden Wall 3, 30, 23391, rider-09 | rider-11 at 2318.2/-2.7, 108.73 | 109.25, d 2318 | d 2323 | hold came as it passed, 2.9 m clear |
| 3, unpaced, 23397, rider-06 | rider-09 at 1129.5/-4.1, 63.93 | 64.47, d 1075 | d 1135 | **worse:** went out to -7.7, came back, struck and fell; clear without it |
| 3, unpaced, 23409, rider-11 | rider-06 at 1129.5/-4.1, 64.78 | 65.28, d 1074 | d 1135 | **worse:** see mind-2 |
| 3, unpaced, 23415, rider-06 | rider-10 at 1146.1/-5.7, 58.92 | 59.52, d 1135 | d 1151 | **worse:** struck without falling; clear without it |

# 5. Findings

## mind-1, blocker: `AGENTS.md` describes the old pacing and names none of the new tests
- **Where:** `AGENTS.md:34` and the test command two bullets below it ("Run `node --test tests/intent.test.js …`").
- **What is wrong:** line 34 says `minds.js`, `think.js` and `scheduler.js` "pace engine calls across frames". On `main` that was so. Here a race worker, the normal case, is not paced: `pace()` in `src/relate/minds.js:463` returns at once when `engine.record` exists. CONTRIBUTING says so too ("A turn's calls follow one another without waiting for a drawn frame"), so the guides contradict each other. The file also never mentions learned trees or holds, and lists none of the new test files. This breaks criterion 7 and decision 23.
- **How I showed it:**
  - `git show origin/main:src/relate/minds.js | grep -A1 "function pace"` prints `if (!pacing || engine.elapsed() - callMark < callMs) return null`. The same grep at this commit prints `if (!pacing || engine.record || clock.work() - callMark < callMs) return null`.
  - With a worker engine and `callMs: 1`, one `frame()` sent `mind.turn, mind.record` and the turn was finished.
  - `for t in mind-trees mind-holds mind-record mind-late mind-defaults holds minds-equal payoff-choice; do grep -c "tests/$t.test.js" AGENTS.md; done` prints 0 eight times. All eight files exist.
- **What would settle it:** correct line 34 (one record a turn, no pacing with a worker, holds as the one thing that steers) and add the new files to the list. If the coming guide pass does this, only that diff needs checking.

## mind-2, note (was M6): a hold can change its mind close to the trunk and steer into it
- **Where:** `heldSteer` in `src/rivals/holds.js`, where the side is chosen afresh every tick.
- **What is wrong:** the side depends on where the policy wants to go, and that moves with the next gate. A rider can start across, then be turned back beside the trunk. It caused 3 strikes against 42 prevented, so the hold is still a clear gain.
- **How I showed it:** `node one.mjs <checkout> 23409 rider-11 1129.5`:
```js
const root = 'file://' + process.argv[2] + '/', seed = +process.argv[3], id = process.argv[4], D = +process.argv[5]
const { courseWorld, mindEngine, runMindHeat } = await import(root + 'scripts/relate/minds-runner.mjs')
const { grid, heatSetup } = await import(root + 'scripts/relate/heat-runner.mjs')
const { makeCourse } = await import(root + 'src/geo.js'), { Heat } = await import(root + 'src/heat.js')
const { tapedMinds } = await import(root + 'src/relate/minds.js')
const course = makeCourse(grid, 'rising-wolf'), engine = await mindEngine({ worker: true })
const set = () => { const s = heatSetup(course, { seed, riders: 8, rules: '3', difficulty: 'normal', policy: 'mind' }), en = s.make(); return { s, en, o: { seed, rules: '3', start: s.start, ...s.options } } }
const a = set(), world = await courseWorld(engine, course)
const { heat } = await runMindHeat(course, a.en, { ...a.o, engine, world, lines: a.s.lines, brains: a.en.brains })
const mine = (h) => h.riders.find((r) => r.id === id).race
function again(tape, say) {
  const b = set(), h = new Heat(course, b.en, b.o)
  tapedMinds(h, tape, b.en.brains)
  while (!h.done) { h.update(1 / 60, new Set(), 0); const r = mine(h); if (say && h.ticks % 12 === 0 && r.d > D - 22 && r.d < D + 2) console.log('d', r.d.toFixed(0), 'x', r.x.toFixed(2), 'steer', h.riders.find((q) => q.id === id).input.steer.toFixed(2)) }
  return h.events.filter((e) => e.rider === id && Math.abs(e.d - D) < 3 && /^(tree|fall)$/.test(e.kind)).map((e) => e.kind + ' at x ' + e.x.toFixed(2))
}
console.log('with', again(heat.intents, true))
console.log('without', again(heat.intents.map((i) => (i.rider === id && i.holds ? { ...i, holds: i.holds.filter((k) => Math.abs(k.d - D) > 3) } : i))))
process.exit(0)
```
Output:
```
d 1111 x -6.80 steer -0.38
d 1118 x -6.13 steer 1.00
d 1125 x -4.96 steer -0.88
d 1130 x -5.84 steer 1.00
with [ 'tree at x -5.63', 'fall at x -5.63' ]
without []
```
- **What would settle it:** nothing before the merge. Later, keep the chosen side once a rider is near the trunk, and measure.

## mind-3, note: lessons from a fall go slightly past the reading of sight, and one comment is loose
- **Where:** `strikesIn` in `src/rivals/perceive.js`; comment at `src/rivals/holds.js:14-15`.
- **What is wrong:** a rider that saw only the fall also learns the exact place of a strike it did not see. The common brief's reading allows only strikes in view. ADR 0060 and CONTRIBUTING state the wider rule openly. The comment says a hold's cause is "who fell there and when"; it is who struck and when.
- **How I showed it:** 5 of the 1,828 lessons were of this kind, all under rules 2 at 30, and no hold rests on one.
- **What would settle it:** accept the wider rule, or drop it. It decided no hold in these heats.

## Checks that held
1. Silent = control: 4 ways (no mind bound, reads answer null, brain mute, rows empty), Rising Wolf and Garden Wall, rules 2 and 3, 2 seeds each: 32 comparisons over 8 heats (8,052 control events), 0 differ. An extra draw or a changed steer fails tests.
2. Tape through JSON with `relate-wasm` blocked: 34 heats, 32,912 events, 727 intents, 175 holds, 0 differ. 24 of these heats had late answers. A script that opens minds dies under the block.
3. Same seed twice, unpaced and at 30, and 60 against unpaced: 13 heats, 12,689 events, 0 differ.
4. Slowed engine at 30: 576 and 600 late turns in 6 heats each, 44 and 46 holds still made, 0 missed. A test covers a hold surviving a missed read.
5. Failed records (seed 23391): one failure lost and doubled nothing. All of one rider's failing hurt only that rider (141 dropped, counted). A strike or intent that can never be written failed 16 turns, was let go and counted, and later records got in.
6. A default heat sends `mind.turn`, `turnAhead`, `record`, `recordStrike`, `sawSnow`, `reviseLocal`, `intends`, `report`, `witness`, `react`, `defendMate`, `cleanPass`, `crashed`. Each option alone adds only its own statements or reasons; `trials` or `veto` alone changes no event.
7. All 26 planted faults were caught, including the eight in the brief. For "never let go", my first version hung the test; a second version failed 4 tests.
8. No golden, trace, baked line or pack moved (`git diff origin/main...HEAD --name-only`). `portable-math.test.js` follows `src/rivals` and its imports, not `minds.js`, `think.js` or `record.js`; I found no native maths, clock or `Math.random` in those three. `lattice.js` has `Math.hypot` and `10 **`, as on `main`.

# 6. Not verified
- The game in a browser: real worker delay, Battery saver, Circuit feelings, 90 Hz. The game side of check 1 is [read].
- The audit and hold removal on courses other than Rising Wolf, beyond 6 Garden Wall heats. Hold removal under rules 2 or at 30.
- Tree learning on/off under rules 2, and seeds 23416-23420.
- Experiment figures quoted in the records (`exp-…` runs): not checked.
- Mutations stopped at the first failing file and left out `minds-equal`. `pnpm test`, build, size and perf were not run.

# 7. For the orchestrator
- I graded mind-1 a blocker by the letter of criterion 7. No code has to change for it.
- For `compare`: the report's `switches` leave out `history` and `luck`, though `MIND` has both.
