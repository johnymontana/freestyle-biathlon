Verdict: blockers found

# 1. Outcome
- The mind itself holds up: silent = control, tape replay without Relate, determinism, next-turn use, hold end, and options off all passed.
- Blockers M1 to M3 are in the comparison tool and the records: the tool can't race trunks on/off, four documented ablation arms race the default mind against itself, and ADR 0051/0054/0055 and CONTRIBUTING describe parts that are off and omit the part that is on.
- Should fix: riders learn some strikes that were outside their view when they happened (M4), and no unit test I ran ties the game's mind to the measured one (M5).
- Removing one hold at a time (282 holds, 25 heats): 57 strikes prevented, 4 caused.

# 2. What changed
Nothing. Reviewed `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a`. `git status --short` is empty; my worktrees are removed.

# 3. What I ran [run]
- 19 test files of the area, with portable-math and golden-heats: 300 pass, 0 fail, 0 skipped (concurrency 2, my heats partly running).
- Rising Wolf, rules 3, seeds 21101-21125, learning on/off, falls a heat (control / on / off):

| pacing | falls | on minus off, 95% |
|---|---|---|
| unpaced | 12.96 / 12.24 / 13.12 | -0.88 [-1.71, -0.05] |
| 30 | 12.96 / 12.12 / 13.12 | -1.00 [-2.20, 0.20] |

The switch changed all 50 heats. This is too few seeds to judge the size.
- `frozen-policies.mjs --compare <main> --courses rising-wolf,logan-pass,garden-wall --seeds 1,2`: 97 heats, 0 differ.

**Check 1, options**

| option | game (`src/main.js:1410`) | `runMindHeat` | `openMinds` default |
|---|---|---|---|
| map / knows / teach | not passed | true / saw / strikes | same |
| routes, payoffs, trials, hazards, veto | not passed | false | false |
| trunks, entry | not passed | null | null |
| history / luck | not passed | true / undefined | true / 0 |
| rate | 2 or 5 by graphics level | 5 | 5 |
| budgetMs | not passed (2 ms) | Infinity unpaced, else 2 | scheduler's 2 |
| callMs | 1 | Infinity unpaced, else 1 | Infinity |
| event | Circuit event or null | undefined unless given | undefined |
| world, lines, brains | yes | yes | null / none / from drives |

Steering options are equal today. Differences that can change a race: rate 2 on Battery saver, Circuit feelings, the 8 ms statement timeout and real worker delay, 90 Hz steps against 60 (so 12 ticks is 0.13 s against 0.20 s), and `frame()` after the steps instead of before. The game also has a player plus rivals, not eight minds.

# 4. Findings

## M1, blocker: the tool can't race the registered on/off comparison
- **Where:** `scripts/relate/comparison-plan.mjs`, `comparisonArms`.
- **Wrong:** `--ablate trunks` needs `--candidate on`, which swaps the graph for the JavaScript stand-in. The learned-trees mark can't be raced on the built mind.
- **Shown:** `node scripts/relate/compare.mjs --courses rising-wolf --seed-start 1 --seeds 1 --rules 2 --ablate trunks` prints `Error: --ablate trunks requires --candidate on`.
- **Settle:** a default-mind arm with `knows: 'none'`.

## M2, blocker: four documented ablation arms are the default mind again, with no warning
- **Where:** `SWITCHES` in `comparison-plan.mjs`; CONTRIBUTING.md, "Rider minds" (`Add --ablate map,payoffs,what-if ... switching off one decision at a time`, and the sample held-out plan with `map, knowledge, payoffs, what-if`).
- **Wrong:** routes, payoffs and trials are already off, so these arms switch nothing off, and `knowledge` only blinds a map nothing steers by. The report shows a zero effect for features that never ran. The tool refuses such duplicate arms under `--candidate on`, but not here. Breaks criterion 5.
- **Shown:** `node scripts/relate/compare.mjs --courses rising-wolf --seed-start 21151 --seeds 3 --rules 2 --ablate map,knowledge,payoffs,what-if --workers 3 --save-baseline ab.json --json`. In `ab.json`, all four arms have the same `finishes` and `falls` as `mind` on all 3 seeds. On seed 21150 I also compared events: all 1151 identical in each arm.
- **Settle:** refuse arms equal to the mind, or make them switch the part on; correct the guide and sample plan.

## M3, blocker: the records describe a mind the game doesn't race
- **Where:** `docs/adr/ADR/0051.md`, `0054.md`, `0055.md`; CONTRIBUTING.md "Rider minds".
- **Wrong:**
  - 0054 (`availability: implemented`, edited here) says that once a second a rider plans 200 m with Dijkstra and follows it, and ranks payoffs before a contest. 0055 says riders complete a shortcut trial and a `piste` veto keeps them off. All are off by default, and neither record says so.
  - CONTRIBUTING says pacing covers "the next 200 m of the rider's private route and a ranking for the next close contest".
  - 0051 says "A mind names a tactic; it never steers". `holding()` in `src/rivals/minded.js` now overwrites `rider.input.steer`.
  - Nothing in `docs/` or the root guides describes learned trees or holds: `grep -rln "holds.js\|learned tree\|struck tree" docs *.md` prints nothing.
- **Shown:** a default heat (Rising Wolf, rules 3, seed 21101) sends only `mind.turn`, `turnAhead`, `recordStrike`, `sawSnow`, `reviseLocal`, `report`, `witness`, `cleanPass`, `react`, `defendMate`, `intends`, and the start gate's `paddock.offers`. No `map.replan`, `map.reprice` or `mind.rank`.
- **Settle:** state the defaults in 0054/0055 and CONTRIBUTING, and record holds, refining 0051.

## M4, should fix: riders learn strikes they could not see when they happened
- **Where:** `src/rivals/perceive.js`, `inView` and `strikesIn`.
- **Wrong:** an event is tested against where the rider is on its next turn, not where it was at the strike. A strike over 80 m ahead counts once the rider has closed in. A strike on the piste counts for a rider who was on a fork and has since merged. This misses criterion 1 at the margin.
- **Size:** 50 heats (seeds 21101-21125, rules 3, unpaced and 30): 28 of 961 "saw" lessons had neither strike nor fall in view when it happened, and 22 of 542 holds rest on them. Furthest 85.4 m; longest wait from strike to lesson 0.52 s. Battery saver's two turns a second should widen it [inferred].
- **Shown:** run `node r.mjs <checkout> 21121 30` and `node r.mjs <checkout> 21120 30`:
```js
const root = 'file://' + process.argv[2] + '/', seed = +process.argv[3], fps = process.argv[4]
const { courseWorld, mindEngine, runMindHeat } = await import(root + 'scripts/relate/minds-runner.mjs')
const { grid, heatSetup } = await import(root + 'scripts/relate/heat-runner.mjs')
const { makeCourse } = await import(root + 'src/geo.js')
const course = makeCourse(grid, 'rising-wolf'), engine = await mindEngine({ worker: true })
const world = await courseWorld(engine, course)
const s = heatSetup(course, { seed, riders: 8, rules: '3', difficulty: 'normal', policy: 'mind' }), en = s.make()
const at = []
const { heat } = await runMindHeat(course, en, { seed, rules: '3', start: s.start, fps, engine, world,
  lines: s.lines, brains: en.brains, ...s.options,
  each(h) { while (at.length < h.events.length) at.push(new Map(h.riders.map((r) => [r.id, [r.race.d, r.race.line?.i ?? -1]]))) } })
const seen = (id, e) => { const [d, line] = at[e.seq].get(id); return line === e.line && e.d - d <= 80 && d - e.d <= 20 }
for (const i of heat.intents) for (const h of i.holds ?? []) {
  const e = heat.events[h.cause.seq]
  const fall = heat.events.find((f) => f.seq > e.seq && f.rider === e.rider && f.kind === 'fall')
  if (e.rider !== i.rider && !seen(i.rider, e) && !(fall?.cause === 'tree' && fall.t < i.t && seen(i.rider, fall)))
    console.log(i.rider, 'holds trunk', e.d.toFixed(1), 'struck at', e.t.toFixed(2), 'when it was at [d, line]', at[e.seq].get(i.rider), 'hold at', i.t.toFixed(2))
}
process.exit(0)
```
Output: `rider-09 holds trunk 1129.2 struck at 65.17 when it was at [d, line] [ 1047.72, -1 ] hold at 65.78` (81.4 m) and `rider-09 holds trunk 1669.5 struck at 102.77 ... [ 1645.63, 2 ] hold at 103.25` (on fork 2).
- **Settle:** test view against the watcher's place and line at the event, or have the maintainer accept "in view on the next turn" and write it down.

## M5, should fix: no test I ran ties the game's mind to the measured mind
- **Where:** defaults in `src/relate/minds.js` (`openMinds`), repeated in `scripts/relate/minds-runner.mjs` (`runMindHeat`); call at `src/main.js:1410`.
- **Wrong:** the values are written twice and the tools pass theirs explicitly. If one side moves, the marks are judged on a mind the game doesn't race. They are equal at this commit, so no result is wrong today.
- **Shown:**
  - `knows = 'saw'` to `'down'` in `openMinds`: `mind-trees` (15), `mind-loop` + `intent` (70), and shortcut, mind-record, holds, mind-holds, perceive, mind-map, gossip, mind-turn all pass. One failure, a `feelings.test.js` timing limit, came under load and passed alone (8/8). `down` changes the race on seeds 21102 and 21104 of 21101-21104.
  - `knows: 'none'` added after `brains,` in the `openMinds` call of `src/main.js`: the 114 tests in files that name `main.js` pass. No file in `tests/browser` or `tests/e2e` mentions `knows` or holds.
- **Settle:** one shared defaults object, plus a test that the game passes no steering option.

## M6, note: a hold can send a rider across the trunk
- **Where:** `heldSteer`, `src/rivals/holds.js`. The hold's x is the edge the striker slid off, not the trunk's middle, so the nearer way round can be misjudged.
- **Shown:** each hold removed from the tape in turn, race re-run (282 holds, unpaced, seeds 21101-21125): neither run struck 210, prevented 57, caused 4, struck either way 11. Falls up to 38 m past the tree: 38 with the hold, 67 without. Caused: 21112 rider-05, 21107 rider-06, 21113 rider-08 and rider-11, all at the trunk near 1129 m.

## Riders followed (Rising Wolf, rules 3, unpaced; seconds and metres)

| seed, rider | strike learned of | learned | hold from | hold ends | at the tree |
|---|---|---|---|---|---|
| 21102, rider-12 | rider-02, 1382.3/-8.4, 90.27 | 90.32 | 90.73, d 1331 | d 1387 | passed at -6.5; strikes and falls without the hold |
| 21103, rider-09 | rider-07, 1382.4/-8.4, 98.45 | 98.52 | 98.93, d 1316 | d 1387 | passed at -6.5; strikes and falls without it. Also an M4 case (82 m) |
| 21101, rider-10 | rider-11, 1555.4/-9.0, 100.83 | 100.85 | 101.27, d 1480 | d 1560 | passed at -6.9, then struck the next, unknown tree at 1570 |
| 21113, rider-08 | rider-07, 1129.4/-4.1, 64.97 | 65.17 | 65.58, d 1099 | d 1134 | **worse:** steered from -4.4 to -5.7, struck the far edge, fell; clear without it |
| 21120, rider-08 | rider-07, 1129.3/-5.5, 65.63 | 65.80 | 66.22, d 1107 | d 1134 | struck at -4.15 and fell, with or without it |

## Checks that held
1. Silent: 6 heats (Rising Wolf, Logan Pass seed 21130; Garden Wall 21131; rules 2 and 3), 6206 events, 0 differ. One extra random draw fails 10 tests.
2. Tape through JSON, `@relate/relate-wasm` import throwing: 50 heats, all with holds; 47,990 events and 2,805 intents, 0 differ.
3. Repeat: 4 pairs (rules 2 and 3, unpaced and 30), 3,698 events, 0 differ. 60 equals unpaced on seed 21140, rules 3.
4. No hold came under 0.39 s after its lesson; every cause matched a real strike by that rider at that time.
5. Holds: at most 2 at once, none past its place, no holder beyond 11 m on the piste. Gates over 8 heats: 822 on, 822 off.
6. Each option alone: `routes`, `hazards`, `payoffs` add only their own statements and reasons. `trials` or `veto` alone changes no event; together they give `piste`.
7. Mutations caught: fixed-time hold (5 fail), same-turn use (7), out-of-view learning (4), constant `how` (1) or rider (3), longer hold (2), fork check removed (1), edge removed (1), steering while down (1), `teach` default (9), `hazards` default (1).
8. No native maths in `minds.js`, `think.js`, `record.js` or `src/rivals`. `portable-math.test.js` covers all of `src/rivals` but not `src/relate`.

# 5. Not verified
- The browser: real worker delay, late answers, Battery saver's rate, Circuit events. The game side of check 1 is [read].
- Failed records written later: only through the existing tests.
- Holds on courses other than Rising Wolf, beyond 3 Garden Wall heats; rules 2 holds, beyond 5 Rising Wolf heats.
- Frozen policies on the other 11 courses and seeds 3-5.
- `pnpm test`, build, size and perf were not run. Mutations ran against selected files, not the whole suite.

# 6. For the orchestrator
- I graded M4 "should fix" because `perceive()` defines view at the turn. If "within what a rider can see" means at the strike, it breaks criterion 1.
- By the letter of the grades M5 could be a blocker (tests pass on wrong code a mark depends on). I graded lower because the code is right today.
- M1 and M2 belong to the measuring-tools area too, M3 to the guides.
- `docs/gameplay.md:600` says a mind can pick "saving boost". I saw no default intent do that, and `conserve` comes only from the parts that are off [read].
