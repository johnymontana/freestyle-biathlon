# Second reading of the work 6 survey (recall and lasting memory)

## 1. Verdict

**The design stands with corrections.** Lasting trees work, and it is the memory that works.

- **Overtakes claim: only partly right. Do not quote its sentence to the maintainer.** On 100 fresh seeds (rules 2 and 3, 30 frames), ten heats of trees take falls from 12.49 to 4.47 a heat and overtakes to **0.938 [0.921, 0.955]** of the control. Most of the lost passes surround falls. A smaller part, about 1 to 2 passes a heat (2% to 5% of ordinary passing), is real passing lost.
- **Wrong places do not help.** Against the pull request's mind, real places save 6.8 falls a heat, trees shifted 40 m **add** 0.6, and mirrored trees save 1.0.
- **The strike collision is real at 97371ae, and nothing in the game today can trigger it.** It is a note for work 6, not a fault to stop #432.
- **Dropping recall, habits and the whole saved mind is supported.** All three figures reproduce.
- **A smaller first step exists that the survey does not propose as one:** trees that last for one Circuit event. It needs no career schema, no storage and no `src/main.js` edit. One earlier heat of trees kept 0.975 of the control's overtakes, so the mark as written may hold.

**Before a builder starts, fix:** the `BY` type clash, the ADR number, stale trees after a course change, seeding time, the cold career store, and who owns `race-host.js`, `record.js` and `mind.js`.

**Setup.** My checkout is `c73508c`. Survey figures were re-raced at `53fa118` and new checks at `97371ae`; the two race identically (12 of 12 heats). The draft is `8c2de1e`. Eight riders, normal difficulty. Intervals are 95% bootstraps that resample seeds, with a seed's rules 2 and 3 heats kept together. Everything is **[run]** by me unless marked. No tracked file changed and no held-out seed was raced.

## 2. The three checks you asked for

### (a) Overtakes: Rising Wolf, 30 frames, seeds 22741–22840, 200 heats an arm

**How it is counted [read].** `Heat.passes()` logs an overtake when a pair changes order by more than 2 m, on snow or at a range. The marks tool divides mean `overtakesPerKm` by the control's. `compare.mjs` already has the survey's window: `recoveryOvertakes` counts passes where either rider fell or missed a target in the last 5 s.

**My arm.** Each rider got every strike it learned in its ten previous heats, read from its own graph and written through #432's `strike()`: 9.7 trees a rider on average. With nothing carried, 12 of 12 heats equal the plain mind.

| A heat | Control | #432 mind | Ten heats of trees | Trees − control | Ratio |
| --- | ---: | ---: | ---: | --- | --- |
| Falls | 12.49 | 11.28 | 4.47 | −8.02 [−8.41, −7.64] | 0.358 |
| All overtakes | 65.85 | 66.56 | 61.78 | −4.07 [−5.27, −2.92] | **0.938 [0.921, 0.955]** |
| Outside 2 s of a fall or miss | 56.93 | 57.72 | 55.85 | −1.08 [−2.08, −0.07] | 0.981 [0.964, 0.999] |
| Outside 5 s | 43.80 | 44.67 | 45.72 | +1.92 [1.06, 2.75] | 1.044 [1.024, 1.064] |
| Outside 10 s | 32.99 | 33.66 | 36.05 | +3.05 [2.34, 3.78] | 1.093 [1.069, 1.116] |
| Made on a rider down or standing up | 5.57 | 5.41 | 3.79 | −1.78 [−2.12, −1.44] | 0.681 |
| All others (passed rider upright) | 60.28 | 61.15 | 57.98 | −2.30 [−3.42, −1.25] | 0.962 [0.944, 0.979] |

"Standing up" is the 0.8 s of protection after a rider rises. Counting falls alone as mistakes gives 0.980, 1.037 and 1.069 at 2, 5 and 10 s.

| By rules | Control falls | Falls with trees | All overtakes | Outside 5 s | Passed rider upright |
| --- | ---: | ---: | --- | --- | --- |
| 2 | 13.15 | 4.86 | 0.948 [0.919, 0.976] | 1.067 [1.037, 1.097] | 0.979 [0.951, 1.007] |
| 3 | 11.83 | 4.08 | 0.929 [0.904, 0.956] | 1.024 [0.997, 1.050] | 0.945 [0.921, 0.973] |

**Is the drop wholly passes that a fall made? No, mostly.**

- **The window decides the answer.** At 5 s and 10 s nothing outside is lost. At 2 s a little is. Counting only riders on the ground explains 1.8 of the 4.1.
- **That does not make the rest real passing.** A rider gets up at 9 m/s and is passed for seconds afterwards. Passes 2.4 to 5 s after a fall drop from 5.04 to 2.46 a heat.
- **The 5 s and 10 s counts flatter the feature.** Fewer falls leave more time that counts as clean. I corrected for this with the rate of on-snow passes per minute that two riders spend within 30 m of each other, away from falls, applied to all their time together.

| Ordinary on-snow passes, corrected (5 s) | Control | With trees | Ratio |
| --- | ---: | ---: | --- |
| Fresh seeds, 97371ae | 43.73 | 42.82 | 0.979 [0.960, 1.000] |
| Rules 3 alone | 43.66 | 42.23 | 0.967 [0.940, 0.996] |
| Seeds 1–50, 53fa118 | 46.00 | 43.77 | 0.952 [0.920, 0.984] |

- The **rate** of passing does not drop (3.49 to 3.55 a minute). Riders spend 3.8% less time near each other, and heats end 2.3 s sooner.
- **Unpaced** (50 fresh seeds, both rules): overtakes 0.920 [0.891, 0.952], falls 0.360. The miss is there too.

### (b) Wrong places: same course, rules, pacing and 100 seeds

| Carried trees | Falls | Against #432's mind | Overtakes / control | Finish against #432's mind |
| --- | ---: | --- | ---: | --- |
| None (#432) | 11.28 | – | 1.011 | – |
| Real places | 4.47 | **−6.81 [−7.18, −6.43]** | 0.938 | −2.07 s |
| Shifted +40 m | 11.84 | +0.56 [+0.13, +1.01] | 1.060 | +1.07 s |
| Mirrored | 10.29 | −0.99 [−1.35, −0.61] | 1.012 | −0.06 s |
| Moved 750 m up the course (my addition) | 11.40 | +0.13 [−0.33, +0.56] | 1.015 | −0.32 s |

- **The place is what helps.** The survey's first doubt is settled in its favour.
- The first two controls are not clean. Of 16 struck places, 6 shifted and 9 mirrored ones still land beside a real trunk, which probably explains the mirror's small gain **[inferred]**. In the 750 m arm no carried tree stands near a trunk, and it does nothing to falls.
- **Wrong trees do harm.** Falls and finish time both rise with the 40 m shift. That matters for stored trees after a course change (section 4, A).

### (c) The collision

Reproduced at 97371ae, both halves:

- **Graph:** event 7 at 300 m, then event 7 at 380 m, leaves one row at 300 m.
- **`covers()`:** with the carried strike under heat 99, so that graph keys differ, the rider's real strike (event 588 at 1,159.6 m) is still never learned.

```js
// node c.mjs, from the root of a checkout of 97371ae
const at = (p) => import('file://' + process.cwd() + '/' + p)
const { grid, heatSetup } = await at('scripts/relate/heat-runner.mjs')
const { mindEngine, runMindHeat } = await at('scripts/relate/minds-runner.mjs')
const { makeCourse } = await at('src/geo.js')
const { strike } = await at('src/relate/record.js')
const { statement } = await at('src/relate/statements/index.js')
const all = statement('x', `MATCH (:Self)-[:LEARNED]->(s:Strike)-[:AT]->(p:Trunk)
  RETURN s.heat AS heat, s.seq AS seq, p.d AS d ORDER BY d`, 'read', null)
const course = makeCourse(grid, 'rising-wolf'), engine = await mindEngine({ worker: true })
const hit = (seq, d) => ({ seq, how: 'crashed', mine: true, rider: null, line: -1, d, x: 8, t: 1, fall: 0 })
const read = (m) => engine.call(m.handle, all, {})
async function race(onOpen, onDone) {
  const s = heatSetup(course, { seed: 1, riders: 8, rules: '2', difficulty: 'normal', policy: 'mind' })
  const e = s.make()
  await runMindHeat(course, e, { seed: 1, engine, lines: s.lines, brains: e.brains, ...s.options, onOpen, onDone })
}
let id, first
await race(async (f) => { // 1. the graph
  const { mind } = f.minds()[0]
  await strike(engine, mind, hit(7, 300), -1); await strike(engine, mind, hit(7, 380), 5)
  console.log(mind.social.heat, await read(mind))
}, () => {})
await race(() => {}, async (f) => {
  for (const m of f.minds()) if (!first && (first = (await read(m.mind))[0])) id = m.id
  console.log(id, 'learns', first)
})
const of = (f) => f.minds().find((m) => m.id === id).mind
await race(async (f) => { // 2. covers(): carried under heat 99, so the graph keys differ
  const mind = of(f); mind.social.heat = 99
  await strike(engine, mind, hit(first.seq, course.length - 1), -1); mind.social.heat = 1
}, async (f) => console.log((await read(of(f))).filter((r) => r.seq === first.seq)))
```

**Can anything carry a strike today? No [read].** `remember()` (`src/main.js:992`) calls `circuitFeelings.finish()`, which keeps only the causes of grudges and respect. Minds are freed with the heat, and `openMinds` starts each rider with an empty `told` list. In a Circuit the heat number also rises.

## 3. The claims, graded

| # | Claim | Grade | How checked |
| --- | --- | --- | --- |
| 1 | Draft merge: 7 conflicts on `main`, 21 on #432, 11 hunks in `minds.js` | Stands | `git merge-tree`; also 21 and 11 at 97371ae |
| 2 | Career schema 2 is taken on `main` | Stands | read: `career-shape.js`; `main` uses it for `SHOT`, the draft for `MindMemory` |
| 3 | ADR 0059 is taken; #409 uses 0060 | Stands, incomplete | **0060 is also used by #432 and by `claude/relate-fork-lines`.** Work 6 needs 0061 or later |
| 4 | `main` carries grudges and respect in a Circuit, not trees | Stands | read |
| 5 | Only the draft ships with learning on | Stands | read: its `main.js` diff has no switch |
| 6 | Habits are rejected; 6 `PROD` guards on `main`, more in the draft | Stands | read |
| 7 | Rising Wolf control 12.53 falls, 69.4 overtakes, 46.3 outside 5 s; mind 11.04, 68.8, 46.3 | Stands | re-raced: 12.53, 69.37, 46.34; 11.04, 68.81, 46.28 |
| 8 | Ten heats: −6.23 falls, overtakes 0.926; outside 5 s 46.8 | Stands | −6.35 [−6.98, −5.75], 0.920 [0.893, 0.948]; 46.81 |
| 9 | One heat: −2.69 falls | Stands | −2.77 [−3.29, −2.22] |
| 10 | Mount Brown −0.97, Iceberg Lake −0.82, Garden Wall −0.64; overtakes level | Stands | −1.05, −0.84, −0.70; overtakes 1.001 to 1.007 (50 seeds) |
| 11 | "Every lost overtake is within 5 s of a mistake; other passes are unchanged" | **Partly wrong** | Section 2(a) |
| 12 | Lasting trees "cannot ship on Rising Wolf in any form I tried" under the mark | **Wrong for one heat of memory** | Overtakes 0.975 [0.944, 1.009] on seeds 1–50. The survey printed only the falls of that arm |
| 13 | Recall does no better than "jump at a ramp" | Stands on falls | Below |
| 14 | Habits changed 0 of 40 heats | Stands | 30 of 30 identical. By heat 3 all skilled rivals held habits; no habit intent was issued |
| 15 | The whole saved mind costs shortcuts and seconds | Stands, but the headline misleads | Below |
| 16 | The draft's demonstration: 16 to 12 falls with learning, 15 to 23 without | Stands | Same four numbers |
| 17 | Restoring real records misses 100 ms (median +438 ms, 70–81 KB) | Stands; size differs | Rising Wolf records (72–83 KB): +259 ms, 1 of 20 under 100. Logan Pass (23–33 KB): +75 ms, 13 of 20 |
| 18 | The named restore test has a limit of 100 × 6 | Stands | 81 ms; read |
| 19 | 578.7 of 581.6 KiB used | Stands | 578.7 at 53fa118; **578.8 at 97371ae** |
| 20 | `mind.turnAhead` median 0.55–0.70 ms | Not reproduced; my machine is slower | 0.80 to 1.02 ms, p95 1.3 to 1.7. **No test holds it to its 1 ms** |
| 21 | Seeding eight minds takes 28–37 ms | **Not reproduced** | One strike a tree (79 rows): 217–264 ms. All strikes (298 rows): 770–950 ms |
| 22 | Showcase query runs; 82 nodes and 214 links after 50 heats | Stands | 84 and 231; median 1.2 ms. Its schema clashes with the career (A) |
| 23 | A Circuit event is three heats on one course | Stands | read: `src/circuit.js` |
| 24 | Career runs of ten heats, the payoffs table, trees by own strikes or three heats | Not checked | – |

**Draft arms, seeds 1–30, rules 2, unpaced**

| | Falls | Overtakes | Shortcuts | Finish |
| --- | --- | --- | --- | --- |
| Rising Wolf, recall − off | −1.77 [−2.73, −0.83] | −7.97 [−15.6, −0.4] | +0.90 | −1.69 s |
| Rising Wolf, fixed rule − off | −2.53 [−3.90, −1.20] | −13.5 [−19.1, −7.7] | +1.87 | −2.14 s |
| Rising Wolf, recall − fixed | +0.77 [−0.53, 1.93] | +5.5 [−1.2, 12.1] | −0.97 | +0.45 s [−0.38, 1.26] |
| Logan Pass, recall − fixed | −0.07 [−0.50, 0.37] | +0.2 | 0.0 | −0.35 s [−0.61, −0.11] |
| Logan Pass, whole mind − off | −0.33 [−1.23, 0.50] | +4.8 | −1.37 | +0.97 s [0.31, 1.69] |
| Lake McDonald, whole mind − off | −1.13 [−2.33, −0.07] | −1.6 | −3.73 | +1.69 s [1.06, 2.26] |
| Rising Wolf, whole mind − off | −2.83 [−4.10, −1.60] | −5.6 | −0.33 | −1.13 s |

- 89% to 99% of recalled moves were `jump`.
- **"Harmful" is about the draft only.** Shortcut refusals rose from 0 to 53 a heat on Logan Pass and from 0 to 23 on Lake McDonald. #432 has that refusal off, with routes and hazard lanes. The reason to drop saved beliefs is that they steer almost nothing in #432, not that they do harm. Falls went down on two of the three courses.

## 4. The design, piece by piece

**The maintainer's test.** Trees (A, B, C together) pass it. E is visible. D, F and G are tooling and change nothing for a player.

**Size.** The survey gives no estimate for any piece. 2.8 KiB is left, and lazy chunks count. A, B, C and E must share it with works 1b to 5. I expect it not to fit **[inferred]**. `AGENTS.md` lets a pull request raise the budget with a reason. F frees little, since the guards already strip tool statements **[inferred]**.

**Put first: a Circuit-only step (B-lite).** Keep each rider's trees beside the causes in the Circuit event's memory. `remember()` is already called at `main.js:992`, so `main.js` needs no edit **[inferred]**. That call does not wait, so keep the rows in the page as strikes commit. Files: `feelings.js`, `record.js`, `minds.js`, one statement file and `race-host.js`. A player meets it in the semi-final and final.

| Piece | What must change before a builder starts |
| --- | --- |
| **A. Career graph** | **`BY` is taken.** `TYPES` in `career-shape.js` maps each type to one pair of labels, and `BY` is Moment to Rider. `rows.js` would refuse a backup holding Strike-BY-Rider. Use another name (`STRUCK_BY`), here and in the showcase query. **Store a course fingerprint** (`latticeHash`) with the trees and drop them when it differs: wrong places add falls |
| **B. Trees in a mind** | Its collision test cannot pass without C's `covers()` change, so give both to one builder. **Do not reuse `social.heat`** as the number that never repeats: feelings age by it (`feelings.js`). Seed in one batched statement with one strike a tree: `recordStrike` per row costs about 3 ms and would use the 100 ms alone. It must be registered in `race-host.js`, which B does not list |
| **C. Session** | **A cold store.** The career opens at the first heat's results. ADR 0047 allows an earlier open and measured about 1.4 s to start the worker on a phone. "100 ms or start fresh" would then lose the memory in the first heat of most visits. Open it when the course is chosen, and count how often it is late. **Name the `main.js` lines** (at 97371ae): options to `openMinds` (1410–1417), `careerPanel` (1459), the save in `fieldDone` (1538–1547), the early open near `thinking` (1671) |
| **D. Measurement** | "Overtakes with and without mistakes" exists as `recoveryOvertakes`; report it, and add the 2 s count and the corrected rate. `trunksIn()` throws at 11 strikes or 6 trunks in one view, so carry one strike a tree. Work 2 rewrites the same four files; do D after it, not "first" |
| **E. Screen** | Fine. "Learned from your crash" needs a new read; name it |
| **F. One catalog** | Shares `race-host.js` with B, C, work 1b and work 4. Do it alone, before B or after C |
| **G. Browser timing** | Must include the cold worker start and a 4× slowdown. Nearly every turn now sends the wider read: 382 calls became 10,672 over six heats |

**Order.** The survey's order puts two builders in one file. Work 1b changes `mind.js`, `minds.js`, `think.js`, `race-host.js` and `statements/holds.js`; `claude/relate-p1-limits` changes `record.js`; work 4 plans to change `record.js` and `race-host.js`. I would do:

1. #432, then 1b and 1c.
2. The Circuit-only step (B with `covers()`), one builder.
3. Work 2, then D.
4. A, then C with E.
5. F alone, and G last.

**Rules.** I found no breach of decisions 1 to 20, apart from decision 2, which the survey itself raises. Decision 3 is the open point: overtakes is a hard mark. The unnamed `main.js` lines are the other gap.

## 5. What the survey left out

- **Hard marks with learning on** (a checkbox) were raced only at 30. Unpaced, overtakes miss as well: 0.920.
- **Stale trees** after a re-bake, a course change or work 1c.
- **Cold start** of the career worker, and JavaScript size per piece.
- **One heat of memory passes the overtakes mark on tuning seeds.** The survey had raced that arm.
- **How riders repeat.** Rivals are picked for each heat, so "after about eight heats" means eight heats *that rival* raced.

## 6. Questions for the maintainer

**1. How is the overtakes mark judged for a feature that removes falls?** Truly theirs, because it changes a hard mark; two other works need the answer. With ten heats of trees on Rising Wolf: falls −64%, all overtakes 0.938, outside 5 s of a fall or miss 1.044, ordinary passing corrected for clean time 0.979 (0.952 on the tuning seeds).
- (a) *Recommended:* for such a feature, both the count outside 5 s and the corrected count must reach 0.95, with the full count printed beside them. Cost: a new measure to write and register before the run. It is close to the line on tuning seeds, so it is a real test.
- (b) Judge only the count outside 5 s. Cost: that count rises whenever falls drop, so it would hide some lost passing.
- (c) Keep the mark. Cost: ten heats of memory cannot ship on Rising Wolf; one heat probably can.

*Do not say "real passing does not drop". Say "most of the drop is passes around falls, and 2% to 5% of ordinary passing goes too".*

**2. How long do rivals remember?** Truly theirs, because it sets how hard a returning player's field gets.
- (a) *Recommended first:* one Circuit event. After one heat: 2.8 fewer falls and 0.7 s sooner on Rising Wolf. No storage. It may keep the mark as written; two heats of memory, as in the final, are not measured (the survey's three-heat arm read 0.946, just under).
- (b) For good at Normal and Expert, and within the heat at Relaxed. After ten heats: 6.8 fewer falls and 2 s sooner. Needs A, C, G and question 1.
- (c) For good at every level.

**3. May work 6 leave out the draft's recall, habits and whole-mind restore?** Theirs, because decision 2 says adopt.
- (a) *Recommended:* leave them out; keep the save queue, the forget flow and their tests. #61 stays open with these figures, and habits go to #205.
- (b) Ship recall and say that a fixed rule matches it. Cost: overtakes on Rising Wolf fall to 0.88 of the same mind without it, and it takes size.
- (c) Redesign the rewards first, as research.

**Not for the maintainer:** the ADR number, the schema number, the size budget and exempting one course.

## 7. Not checked

- **Browser:** start time, frames, memory and late turns.
- **Pacing:** 60 frames and slow devices.
- **Not raced:** ten-heat careers in sequence, two or three heats of memory, only own strikes, payoffs, recall under rules 3 or paced, and any lasting tree after the 1c line fix.
- **Riders with few heats:** in the 50-seed blocks (tuning and unpaced), a rarely picked rider had up to ten earlier heats, not always ten.
- **My corrected passing rate** assumes that riders near each other pass at the same rate just after a fall as at other times. It is an estimate, not a count.
- **Suites:** no `pnpm test`. I ran build, offline and size at 53fa118 and 97371ae, and `tests/mind-memory.test.js` in the draft with two scratch switches added (13 pass).
