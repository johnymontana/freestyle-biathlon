Verdict: blockers found

# 1. Outcome
- Three blockers, all in the guides and decision records. They describe the old mind (route steering, payoffs, shortcut trial) as the one that races. Learned trees, the feature this PR ships, is in no guide or record.
- Worst case: the comparison CONTRIBUTING.md tells people to run races the same heat twice. The arms `map`, `knowledge`, `payoffs` and `what-if` gave identical heats on 4 of 4 seeds.
- The code in my area holds: size, offline file, `src/main.js`, memory, and GitHub's 4x figures are inside their limits.
- The 4x late-turn figure is weak evidence: one 60 s race took about 16 minutes on GitHub. No guide says so.
- `THROTTLE=1 pnpm test:frames` failed on my machine, on a countdown check. The same check fails there on `main`, and GitHub passes it.

# 2. What changed
Nothing. Reviewed 53fa118c0928a57b3c9550d31c4c5a46e5f4d95a. `git status --short` is empty. Scratch worktrees removed.

# 3. What I ran
All [run] at 53fa118, Node 22.24, 4 processors, Chromium 159.0.8154.112 (build 1243). The repo pins build 1260; I linked the installed one in its place.
- `pnpm build`, `pnpm offline`, `pnpm size`: exit 0.
- `node --test tests/distribution.test.js tests/adr.test.js`: 10 pass, 0 fail.
- `pnpm test:e2e`: 32 pass, 0 fail.
- `node --test tests/circuit/memory.test.js`: pass.
- `THROTTLE=1 pnpm test:frames`: FAIL, "no time for an exchange before the start" (B7).
- `THROTTLE=4 SLOW_RACE_WORKER=1 pnpm test:frames`: pass.
- Seeds raced: 21401-21410. The browser heats use random seeds.

## Marks (GitHub: job 158664045702, `measure (4)`; memory: job 158664046887)
| Mark | Test limit | GitHub | Mine | What it does not show |
|---|---|---|---|---|
| Page median < 3.5 ms | same, each heat and pooled | 0.6 | 0.2 | Only page time on Relate messages. The page's own work for a turn is not in it [read] |
| Page p95 < 7 ms | same | 3.4 (1,226 frames, 2 heats) | 1.6 | Same |
| Late < 2% over 150+ turns | same; needs 150 finished | 0 of 669 | 0 of 481 | Battery saver, two turns a second at most, race clock far behind real time (B4) |
| 90% of turns commit | 90% of turns with something to write | 490 of 490; 179 empty turns left out | 372 of 372; 108 empty | Same slow clock |
| Memory < 20 MiB, one Rising Wolf heat | same | 8.5 | 8.5 | Node, rules 2, unpaced; not a browser |

- The race worker is slowed too, in a separate renderer. A timing loop confirms it: factor 3.40 and 3.52 on GitHub, 2.96 and 3.12 here. The test accepts anything above 2.
- Counting empty turns as commits also gives 100%, since none failed.
- `measure (1)`: median 0.1, p95 2.5, 0 late of 366. `measure (6)`: 0.4 and 4.6, 0 late and 1 missed of 301. CI `browser` (page slowed only): 0.1 and 5.8, 0 late of 349.

# 4. Findings

## B1, blocker: the documented comparison races the same heat twice
**Where:** CONTRIBUTING.md:95 and the paragraphs after it, including the recommended pass-mark plan; `SWITCHES` in scripts/relate/comparison-plan.mjs; src/relate/minds.js:264-267.

**What is wrong:** The guide says `--ablate map,payoffs,what-if` races each seed "switching off one decision at a time", and says the same of `knowledge` and of `--split`. These parts are already off (`routes`, `payoffs`, `trials` = false), so each arm equals the mind. The guide's plan for the marks lists `["map","knowledge","payoffs","what-if","repeat"]`, all no-ops. The one feature that is on has no usable arm: `--ablate trunks` is refused without `--candidate on`. Breaks criterion 5.

**How I showed it:**
```
node scripts/relate/compare.mjs --courses rising-wolf --seed-start 21401 --seeds 4 --rules 2 --fps unpaced --ablate map,knowledge,payoffs,what-if,placebo --workers 4 --save-baseline b.json --json > rep.json
node -e 'for(const r of JSON.parse(require("fs").readFileSync("b.json")).baseline[0])console.log(r.seed,["map","knowledge","payoffs","what-if"].map(a=>JSON.stringify(r[a])===JSON.stringify(r.mind)))'
```
All 16 comparisons print `true`. `--split map,payoffs,what-if` on seed 21401 gives a difference of 0 in all nine measures. `--ablate trunks` prints `Error: --ablate trunks requires --candidate on`.

**What would settle it:** An arm that turns tree learning off for the built mind, a refusal of arms that equal it (the tool already does this under `--candidate on`), and a guide that names the real arms.

## B2, blocker: guides and records present switched-off features as what a rider does
**Where, with the code that contradicts it (defaults at src/relate/minds.js:258-268; src/main.js:1410 overrides none of them):**
- CONTRIBUTING.md:81: "Pacing covers the next 200 m of the rider's private route and a ranking for the next close contest." Neither runs.
- CONTRIBUTING.md:83: compare `map: 'blind'` with `map: true` "to measure the effect of belief prices on the piste", and "Beliefs still reach the emergency dodge and shortcut trial". Nothing reads those prices, and dodge and trial are off. B1's `knowledge` arm is this comparison: identical heats.
- CONTRIBUTING.md:180: "In-heat payoffs remain available in either learning mode." They are recorded, never acted on.
- ADR 0054:40: "Once a second on the piste, plan across the next 200 m". `routes = false`. Its passages on choosing by payoffs are also off.
- ADR 0055:32: "Complete at most one trial per rider and shortcut". `trials = false`.
- docs/gameplay.md:600: a mind can pick "saving boost". The only code that issues `conserve` outside payoffs needs `veto` (src/relate/think.js:213), which is off.

**How I showed it:** `git grep -n -i "off by default" -- docs/adr/ADR/005[1-5].md` finds nothing. I raced 36 heats (Rising Wolf, Logan Pass, Garden Wall; rules 2 and 3; seeds 21405-21410) and counted tactic and reason in `heat.intents`: only recover, held, respect, grudge and returns to the rule. No `map`, `hazard`, `payoff`, `piste` or `conserve`.

**What would settle it:** State in 0054, 0055 and CONTRIBUTING.md that these are off by default and name the option for each. Correct the player guide.

## B3, blocker: learned trees are undocumented, and two records contradict the code
**Where:** docs/adr/, AGENTS.md, CONTRIBUTING.md.

**What is wrong:**
- No guide or record mentions struck trees, `knows`, `teach` or holds. The PR adds no decision record, though docs/adr/README.md asks for one for a lasting design choice or a change to a shared contract.
- ADR 0051:40 says "A mind names a tactic; it never steers", and :56 "a mind cannot give a rider an input v2 could not". Now `heldSteer` replaces the policy's steering (src/rivals/minded.js:53-55).
- ADR 0053:34-38 says to pace the remaining writes across frames, resume a write that timed out in the rider's next slot and "Keep successful writes". With the race worker a turn is one all-or-nothing record (src/relate/minds.js:605). ADR 0054:66 ("If a belief has committed, keep its outstanding price") has the same fault. CONTRIBUTING.md:81 describes the record correctly.

**How I showed it:** [read], plus `git grep -n -i "struck\|heldSteer\|LEARNED" -- AGENTS.md CONTRIBUTING.md docs/adr`, which finds nothing about this feature.

**What would settle it:** A new record for learned trees, holds and the one-record turn, linked to 0051, 0053 and 0054, with an index row.

## B4, should fix: the guide leaves out the known limits of the 4x check
**Where:** CONTRIBUTING.md:85-89.

**What is wrong:** It never says that the test runs Battery saver (`quality: 0`, two turns a second) or that the race clock falls behind real time. Decision 18 records both limits.

**How I showed it:** In job 158664045702, sample 1 begins 14:29:03 and reports 60.1 s raced at 14:45:06, loading included: 963 s for 60 s of race, 619 frames, about 1.5 s of real time a frame. A decision has twelve ticks, 0.13 s of race time, so the worker gets seconds to answer. Statements did time out there (14 and 18 across the two samples) and no turn was late.

**What would settle it:** Two sentences in the guide.

## B5, should fix: the offline check does not know the new statements
**Where:** tests/distribution.test.js, "Relate is compiled into the web build and out of the offline file".

**What is wrong:** It looks for a fixed list of names. `mind.recordStrike` and `mind.turnAhead` are not on it. Today's offline file is clean.

**How I showed it:** In a copy, add to the end of src/main.js:
```
if (location.hash === '#rev') import('./relate/statements/holds.js').then((m) => (window.rev = m))
```
Then run that test and `pnpm offline`. The test passes, and `Glacier-Rush.html` contains both names. Another test in the same file does fail, because the web build gains a chunk, so CI would go red for a different reason. Hence not a blocker. Importing src/relate/statements/record.js is caught.

**What would settle it:** Assert that no module under src/relate/statements/ is in the offline build.

## B6, should fix, already on `main`: Relate code loads without `?relate=1`
**Where:** src/main.js:1398 and :1789.

**What is wrong:** `relateWorlds` is guarded by `__RELATE__` but not by `relateOn`. A plain `?rivals=3&run=1` page fetches pack, lattice, lanes, course and statements from `assets/relate/` (10 KB). No WASM and no course pack. AGENTS.md:32 says "only with `?relate=1`". `main` fetches four of these; this PR adds lanes (87 bytes).

**How I showed it:** Playwright request log on both builds.

**What would settle it:** Guard it with `relateOn`. Decision 7 bars more edits to src/main.js here, so it needs its own PR.

## B7, note: the 1x countdown check depends on the machine
tests/browser/frame-budget.spec.js:214 wants more than 16 gate steps. I got 11 in three 1x runs, and 11 in two on `main`. GitHub got 27. I did not find the cause.

## B8, note: "Healthy runs moved by at most 6,264 bytes in the first few repeats and 100 after that"
CONTRIBUTING.md:192. GitHub's run for this commit shows 800 bytes on the last heat, mine 560. The limit is 16 KiB, so only the sentence is wrong.

## Checks that held
- `src/main.js` changes only `stepRace`. Countdown: the mind's frame call stays before the steps. Race: it now follows them, before drawing. Finish: `stopTurns()` replaces it. The debug view's call moves after the steps.
- Budget file unchanged. Room left: entry JS 38.4 KiB, all JS 2.9 KiB (99.5% used), web build 4,008 KiB, offline file 4,061 KiB. CI printed the same.
- The offline file holds none of the new statement names; its only `src/relate/` modules are lines.js and stories.js.
- Four browser heats ran without a page or console error: Rising Wolf with 7 minds (65 s; 299 turns, 0 late, 217 commits, 0 failed), Logan Pass with and without Relate, and the offline file with the network off (20 s each).
- The monitor's Relate line read "0.10 ms Relate per frame · pack in 10238 ms".
- The memory test now limits bytes left in use instead of page growth. Issue #430 asks for that, and the 20 MiB limit is unchanged.
- `measure-plan.mjs --before` and `experiment-plan.mjs --branch` answer as the guide says.

## Guide statements checked
- CONTRIBUTING.md: true for the one-record turn, backlog of three, frame limits, sample counts, CI shards, shortcut limits, verification seeds 20001-20999 and the marks tool's shape. False: B1, B2, B8. Incomplete: B4.
- AGENTS.md: the added lines match the code. Line 32 is false (B6).
- docs/gameplay.md: line 600 (B2). README.md: nothing false found.
- ADRs: 0051, 0053, 0054, 0055 (B2, B3). Front matter and links pass tests/adr.test.js.

# 5. Not verified
- I did not see a rider go round a struck tree on screen, and my Rising Wolf browser heat recorded no strike. GitHub's 4x heats recorded 10 and 19. My headless Rising Wolf heats carried 108 holds in 12 heats, which is no evidence of an effect.
- The browser heats ran 20 to 65 s, not to the finish.
- `frozen-policies.mjs --compare`, `pnpm test`, `pnpm perf`, `pnpm format:check` and the CI `frames` job's figures: not run or read.
- ADR 0052, 0056, 0057 and 0058 and docs/balance.md were only searched.

# 6. For the orchestrator
- For the tools reviewer: `COMPARISON_COURSES` (scripts/relate/measure-plan.mjs:33) has three courses, without Garden Wall and Numa Woods. marks.mjs demands and judges 60 fps cells too, so it does not match the registered 20-cell design.
- `placebo` left falls and finish times unchanged on all 4 seeds, so it says little about noise for this mind.
- I graded B1 to B3 as blockers under your rule on false guide statements. None is a fault in how the riders race.
