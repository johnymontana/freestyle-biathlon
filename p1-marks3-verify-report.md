**Verdict: FAIL. Do not register a held-out block with this tool yet.** Four blockers. For three of them I tried a small fix in a scratch copy; the fourth needs a one-line test. The verdict arithmetic is right in every case I planted.

HEAD 81ab7198ca48e50bbfd7e30e6618ed29033b37e6, START 7766ead (an ancestor). Everything below is **[run]** by me unless marked [read] or [inferred]. Heats raced: tuning seeds 1-8 only. Verification seeds 22871-22900 were not used. Labels from 999000001 were never raced. Nothing pushed or posted, no workflow started.

- Arithmetic: 45 planted cases with a due verdict, 45 right.
- 60 fps against unpaced: 116 pairs of real heats (14 courses, rules 2 and 3), equal in every saved field for control, mind and `trunks`. At 30 fps the control is equal in 116 of 116, the mind in none.
- 77 mutations: 65 caught, 12 survived.
- `pnpm test`, alone on the machine: 2087 tests, 2085 pass, 0 fail, 1 skipped, 1 todo.

## 1. Blockers

**B1. After a rebase, or once the first plan's branch is deleted, a second first block starts and passes, and nothing names the first.** `measure-plan.mjs`, `checkRuns` and `everListed`. Both tools find earlier blocks only in ledger versions that a branch or tag still holds.
- Tried: register and start `p1-final`; drop its commit (force-push, then an ordinary push, or a new branch with the old one deleted); register `p1-retry` on the same code.
- Gate, run as `--ci` with a stand-in for GitHub's API that listed the first run and its 144 jobs: `Comparison: the plan changed in the last commit of this push. // 144 cells`.
- `marks.mjs` on a full folder of real rows, for the deleted-branch case: exit 0, `PASS: all 40 checks meet their mark.` The output does not contain `p1-final`.
- The gate has already read the first run's job names when it says this. The guide forbids rewinding such a branch; no tool enforces it.
- Fix, tried: in `checkRuns`, for each earlier run of an unknown commit, refuse if it raced more than one held-out start under a plan id that this ledger lacks. Both cases then give `Refused: run 100 raced plan p1-final on held-out seeds, and no ledger here lists it: put its entry back`. Once the entry is back, the existing checks should name it [inferred].
```js
// in checkRuns({ env, plan, ledger = [], known, get }), before the loop over `compared`; decideRun passes result.ledger
const lost = Map.groupBy(
  compared.map(({ name }) => CELL.exec(name)).filter((c) => c?.[1] && Number(c[2]) >= HELD_OUT), ([, id]) => id)
for (const [id, cells] of lost)
  need(plan.sixty || ledger.some((e) => e.plan === id) || new Set(cells.map((c) => c[2])).size === 1,
    `run ${run.id} raced plan ${id} on held-out seeds, and no ledger here lists it: put its entry back`)
```

**B2. A full look at 400 (or 399) seeds in another form is not counted, and the real first block that follows is not told of it.** `isFirst`, `measure-plan.mjs`.
- One plan with two ranges of 200: 144 cells start, and `marks.mjs` would print all ratios. The next plan of 400 on the same code starts with no line about it. The same with 399 seeds, which the fixer did not list.
- You lean to only stating the two-range case. By your own grade it is a blocker, and the change you favour for open point 1 closes it if the limit is "more than 100 held-out seeds" instead of "400 or more".
- Fix, tried: in `pushedPlan`, for a plan without `second` or `sixty` and with more than 100 held-out seeds, `need(!marksGaps(plan, ledger).length, ...)`. Two ranges, 399 seeds and a missing `trunks` arm are then all refused before a seed is spent. One existing test must change (`a second plan that could never be judged does not start`), because it starts a partial first plan.

**B3. Registering the real block breaks a test, and mending that test bars the second block and the 60 fps follow-up.** `tests/measure-plan.test.js:35` builds its made-up histories on the live ledger.
- With the commit of `fill-plan.mjs first` in place, `node --test tests/measure-plan.test.js` gives 40 pass, 1 fail: `the same racing code gets no new first block, unless the ledger says why`.
- CI would be red from the registering commit on. Any edit to the test changes the code key, and the gate then refuses the follow-ups: `this commit holds other code than plan p1-final raced`.
- Fix, tried: `const spent = load(LEDGER).filter(({ code }) => !code)`, and `checkPlan(load(PLAN), load(LEDGER))` in the first test. The affected tests then pass with the block registered. Must be merged before the block.

**B4. No test guards the gate's race-key check of a ledger entry.** `range.code === keys.code && range.race === keys.race` in `pushedPlan`.
- Drop the second half and all tests pass. An entry with a wrong `race` then starts a retry on the same code, called `Earlier first block: ... for other racing code`.
- At HEAD the check works. The missing test, which passes at HEAD and fails on the mutation, goes after line 1111:
`assert.throws(() => at(null, () => retry({ race: 'd'.repeat(64) })), /is for other code than this commit/)`

## 2. Should fix

- **S1. A refused retry takes the verdict from the real first block.** Push a retry that the gate refuses: nothing races, but its ledger entry is now in history. `marks.mjs` on `p1-final` then says `plan p1-final is a new first block for racing code that already had one: plan p1-retry`. Removing the entry does not help. Recovery, tried: give the `p1-retry` entry `"after": "p1-final"` and a `reason`, in a ledger-only commit.
- **S2. `marks.mjs` does not check that it is itself the registered judge.** With `most: 1.05` edited to `1.2` in the checkout, a folder with a miss gives exit 0, PASS, without a warning. Compare the checkout's race key with the run's and refuse or print the difference.
- **S3. A plan with `"learning": "on"` gets a verdict** (`marksGaps` exempts `learning`), though the registered mind has cross-heat learning off. `fill-plan.mjs` writes `off`, but no test holds it there (mutation 74). Remove the exemption.
- **S4. More limits without a test** (section 6): the upper end of the first 100 seeds in `marksGaps`; seed 100 itself in the 60 fps comparison; the arm `trunks` on only part of the first 100; a range listed before the push under the same id; the lockfile in the race key.
- **S5. Shard table.** Alone here on Node 22: `marks` 50 s (table: 8), `measure-plan` 28 s (table: 12), `marks-real` 18 s (no entry). The table is in seconds of a GitHub runner, so take CI's times.
- **S6. Guide, step 4** says that if a run started nothing, use a new id and a new block. On the same code the gate refuses that without `after` and `reason`. Say so there. The guide also has no rehearsal.

## 3. A silent second try (item 2)

First block registered and started, then:

| Attempt | Gate | What the reader sees |
| --- | --- | --- |
| same plan / same seeds, new id / same id, new seeds | no start | unchanged / overlap / range not covered |
| new id and seeds | refused | first plan, seeds, race key |
| after one space in a guide | refused | same |
| after a comment in `src/heat.js`, or in `marks.mjs` | **starts** | `Earlier first block: ...` with both keys |
| first entry removed (before, or in the same commit), moved, or edited (race key, 399 seeds, `secondOf`) | refused | first plan named |
| code changed and changed back | refused | first plan named |
| retry inside the force-push | no start | history rewritten |
| **push after a force-push that dropped it** | **starts** | **nothing (B1)** |
| other branch, first branch still there, or tagged | refused | first plan named |
| **other branch, first branch deleted** | **starts** | **nothing (B1)** |
| `after` without `reason`, or a one-word reason | refused | says what is missing |
| `after` with a reason | starts | `SECOND FIRST BLOCK: ...` first |
| third block naming only the first | refused | second plan named |
| **first look as 2 x 200, or 399 seeds** | **starts** | **nothing (B2)** |

`marks.mjs` uses the same function on the same history. I ran that function after the rebase, deleted-branch, 2 x 200, 399 and rehearsal cases: it named nothing.

**The three open points**
1. *A 400-seed plan without the whole shape.* Honest mistake: a hand edit that drops `trunks` or a course. Cost: 400 seeds, and the right plan is then refused without `after`. Close it, as in B2.
2. *Two ranges of 200.* Honest mistake: registering by halves. The same six lines close it. Close it.
3. *A comment under `src/`.* Honest mistake: tidying after a miss, then racing again. Closing it needs a key that ignores comments, which is fragile. State it in the pull request and require the `Earlier first block` line to be copied there.

## 4. The race key (item 3)

I traced the files opened by one paced `compare.mjs` heat with the arm `trunks`, and by `marks`, `measure-plan`, `code-key` and `fetch-measure`. The compare job runs only `code-key.mjs`, `compare.mjs`, `jq` and `pnpm install`.
- **Outside the key: only the ledger**, which `marks.mjs` reads and which must be outside. No page, no file under `tests/` or `public/`. The installed packages it opened are `three` and `@relate/relate-wasm`, both held by the lockfile.
- Not covered by any key: the Node version (`node-version: 24` floats) and the runner image.
- **Wider than needed:** 559 files, among them `src/carto`, `src/audio`, `src/hud`, `src/finish`, the bake and golden scripts, and the browser-frames job of the workflow. A change there cannot alter a heat, yet it turns the refusal into a line of text. I would leave it: a narrower list could miss a file.
- What costs a block is the full code key: any commit but plan and ledger after the first run bars the follow-ups.

## 5. The arithmetic (item 4)

Full-shape folders from real rows (8 seeds on the five judged courses, 2 on the other nine), repeated and relabelled. I set the judged cells level first, so this says nothing about the mind. My own sums for all 56 listed cells agree with the tool to 2e-16.

| Planted | Result |
| --- | --- |
| falls 1.0499 / 1.05 / 1.0501; overtakes 0.9501 / 0.95 / 0.9499 (two cells each) | pass / pass / miss |
| falls 1.050000002, overtakes 0.949999998 | miss |
| falls 1.0500000003 | pass (rounded to nine decimals) |
| ratio of means 1.064 where the mean of ratios is 0.99 | miss |
| one miss, two misses | exit 1, prints the right `second` |
| second block 1.02 after 1.06 (1.04 on 800) | pass |
| second block 1.05 or 1.2 after 1.06 | miss |
| falls mended but overtakes missed; one of two mended | miss |
| second block lacks one of the two missed cells | no verdict |
| three misses, alone or with a second block | miss outright / no verdict |
| one 60 fps heat differs on seed 1, 58 or 100 | no verdict, asks for `sixty` |
| follow-up that repeats | exit 0, 60 checks |
| follow-up that does not repeat, or was not called for | no verdict |
| one miss at 60; then mended on a second block | exit 1; exit 0 |
| two misses plus one at 60; three at 60 | miss outright |
| a reported course at twice the falls, and different at 60 | exit 0 |

- **On the line: it passes, and the tables say "at most 1.05" and "at least 0.95".**
- If a plan races 60 fps beyond the first 100 and only seed 101 differs, there is no verdict. J3 would ignore seed 101. The registered shape never races it: note.

## 6. Mutations (item 5)

77, run against `marks`, `measure-plan`, `code-key`, `fill-plan` and `marks-real`. Survivors:

| Change | Matters? |
| --- | --- |
| gate compares only `code`, not `race` | **yes, B4** |
| `start + CHECK_SEEDS` one too many: 60 fps on seeds 2-101 counts as the first 100 | yes, S4 |
| 60 fps comparison stops at the 99th seed | yes, S4 |
| `trunks` on any part of the first 100 is enough | yes, S4 (the learning mark rests on it) |
| a range listed before the push is allowed for the same id | yes, S4 |
| lockfile left out of the race key (the test loops over the list itself) | yes, S4 |
| `fill-plan` writes `learning: on` | yes, S3 |
| entries of the same push not looked at (`now`) | little: only its last commit races |
| `race`, or `code`, compared by its first 8 digits (two mutations) | no: chance alone could fool it |
| first plan of 400 or more accepted in `checkFirst` | no: `marksGaps` refuses it |
| follow-up compared on the mind only | no: `checkControls` covers the control |

Caught: thresholds, `<` for `<=`, coarser rounding, ratio upside down, mean of ratios, second block alone, one mark enough, rules 3 dropped, v2 as control under rules 3, `after` without `reason`, `after` chain cut, history not read, keys mixed, 60 fps misses not counted, `race` missing from `measure.json`, and others.

## 7. Run book (item 6)

Every gate and `marks.mjs` step was run in a clone, as `--before` and as `--ci`. The push and the fetch of these plans were not. **Use it only after B1-B4 are fixed and merged into `claude/relate-decisions`.** SEED values are yours to choose.

**Before anything**
```sh
git fetch origin '+refs/heads/*:refs/remotes/origin/*'     # full clone; never shallow
git switch claude/relate-decisions && git pull --ff-only && pnpm install --frozen-lockfile
git status --short --untracked-files=all                   # must print nothing
node scripts/relate/code-key.mjs                           # write down code and race
```
The pull request must be open, into `main`, without conflicts. From (b) until the last verdict, push nothing but plan and ledger commits: no guide, no test, no merge of main. Never push a plan commit to another branch first: it then never starts. Keep result folders outside the checkout.

**Check and push, the same for every plan (call it CHECK)**
```sh
git diff --stat                                            # only the files named below
git commit -am "Register <id>"
git fetch origin
node scripts/relate/measure-plan.mjs --before origin/claude/relate-decisions
git push origin HEAD:claude/relate-decisions               # spends the seeds
```
Right: first line `Comparison: the plan changed in the last commit of this push.`, the same two keys as above, the cell count, and `Not checked here: the earlier runs on GitHub.` If it says `Refused` or `No comparison`, do not push: undo the commit (S1).

**(a) Rehearsal: ten fresh seeds in the full matrix.** `fill-plan.mjs` has no form for it.
```sh
node scripts/relate/fill-plan.mjs first p1-rehearsal --start SEED0 --date YYYY-MM-DD
node -e '
const fs=require("fs"),[P,L]=["scripts/relate/measure-plan.json","scripts/relate/held-out-blocks.json"]
const p=JSON.parse(fs.readFileSync(P)),l=JSON.parse(fs.readFileSync(L)),e=l.at(-1);let at=e.start
p.purpose="Rehearses the run of the marks on ten seeds. Judges nothing."
e.measured="A rehearsal on ten seeds, which judges nothing";e.seeds=10;delete e.code;delete e.race
;[3,3,2,2].forEach((n,i)=>{Object.assign(p.blocks[i],{start:at,seeds:n});at+=n})
fs.writeFileSync(P,JSON.stringify(p));fs.writeFileSync(L,JSON.stringify(l))'
pnpm exec prettier --write scripts/relate/measure-plan.json scripts/relate/held-out-blocks.json
```
CHECK: two files, `144 cells`, and a line that `marks.mjs` will give no verdict. SEED0 to SEED0+9 must lie outside both real blocks; an overlap makes the real block impossible.
- It must be registered, needs no keys and no `after`, does not change either key and **cannot bar the real block**. I ran it followed by (b), (c) and (d).
- The later block does **not** name it. Mention it in the pull request.

**(b) First block**
```sh
node scripts/relate/fill-plan.mjs first p1-final --start 1200001 --date YYYY-MM-DD
```
CHECK: two files, `144 cells`, and **no** line about a missing verdict, `Earlier first block` or `SECOND FIRST BLOCK`.

**(c) 60 fps follow-up, only if `marks.mjs` asks for it**
```sh
node scripts/relate/fill-plan.mjs sixty p1-final-sixty --of p1-final
```
CHECK: the plan file alone, `40 cells`, `marks.mjs judges this with the results of plan p1-final, by --sixty`.

**(d) Second block, for the one or two cells that `marks.mjs` printed after "second"**
```sh
node scripts/relate/fill-plan.mjs second p1-final-second --of p1-final --start 1200401 --date YYYY-MM-DD \
  --cell garden-wall:2:unpaced --cell rising-wolf:3:60
```
CHECK: two files, `4 cells` or `8 cells`, `... by --second`. A cell at 60 needs (c) first. The gate cannot know which cells missed, so copy them exactly. One second block only.

**(e) Reading.** On the newest plan commit, clean, after a full fetch:
```sh
node scripts/relate/fetch-measure.mjs p1-final --run RUN_ID --out ../results/p1-final      # likewise the others
node scripts/relate/marks.mjs ../results/p1-final
node scripts/relate/marks.mjs ../results/p1-final --sixty ../results/p1-final-sixty
node scripts/relate/marks.mjs ../results/p1-final --second ../results/p1-final-second
node scripts/relate/marks.mjs ../results/p1-final --sixty ../results/p1-final-sixty --second ../results/p1-final-second
```
- Fetch is right when it ends with `commit <id>`, no `missing` line, exit 0. `--run` avoids paging through every artifact of the repository.
- Rehearsal: exit 2, and the only things missing are `400 held-out seeds (this plan has 10)`, 60 fps on the first 100 of the five courses (`3 of them`), the reported courses and `trunks` on the first 100. Any other message is a fault in the chain.
- Verdicts: 0 pass, 1 miss, 2 none. Never use `--ledger`. Add `--markdown` for the pull request.
- Failed cells: **Re-run failed jobs**, never all jobs.
- If a registered block starts nothing, its seeds are lost, and the new plan needs `--after p1-final --reason "..."`.

## 8. Changed assertions (item 7)

None is weaker. No test was deleted; one was renamed. `marks` went from 13 to 23 tests, `measure-plan` from 33 to 41.
- Control differs at 60 fps: still exit 2, now with a message that offers no follow-up. The control has no pacing in `compare.mjs`, so this cannot happen in a sound run [read].
- `fps: 60` in `second.cells`: allowed by J2; 45 is refused in its place, and the condition at the gate has its own test.
- Squashed branch: the old case remains, plus one that carries another file.
- `map` to `trunks`, pair counts (10 and 14 to 28; 8 to 36 reported) and gap texts follow the new shape.

## 9. Workflow (item 8)

One step changed: the runner writes both keys into `measure.json`. No trigger, permission or condition changed. `actionlint` 1.7.7: exit 0.
- Full shape: 144 cells (limit 256), 144 different names, longest job name 59 characters, `CELLS` 30,785 bytes (limit for one variable 131,072).
- Artifacts take two pages of the list; `findCells` handles that [read]. I fetched the old run of `p1-smoke-2`: four cells downloaded, then named as missing because names now hold the course, and `marks.mjs` refused them for lack of keys. Both are right for an old run.
- At eight at a time I expect about three hours [inferred from my heats on a busy machine]. Rehearse first.

## 10. Requirements

| Item | State |
| --- | --- |
| T1 / finding 4, finding 5 / O3, S3, note 9 | built; real reports are read, wrong arms, control and swapped rows refused |
| J1 | **built with holes: B1, B2, B4** |
| J2 | built; the whole chain (c), (d), (e) works |
| J3 | built; upper end untested (S4) |
| Finding 6, pooling | built and guarded |
| Finding 7, T11 | built |
| Registered shape | built; exemption for `learning` (S3) |
| Guide, `fill-plan.mjs` | built; S6, and B3 on the first real use |
| Nothing under `src/`, no JSON changed | `git diff --stat 7766ead HEAD -- src '*.json'` prints nothing |

The fixer's figures that I repeated hold: 144 / 40 / 8 cells, 60 equal to unpaced, 2085 pass. "All mutations caught now" does not hold for half-conditions such as B4.

## 11. Other checks

`pnpm format:check`, `build`, `offline`, `size`: pass (all JS at 99.5% of its budget, not from this change). The five focused files: 70 of 70 on Node 22.24.0, each alone, and on Node 24.24.0, side by side. No timing test failed. `git status --short` is empty.

**Notes.** A reason of twenty letters `a` is accepted. A refused plan commit that keeps the id `p1-final` but changes its settings bars the second block until the plan file is put right again (`checkFollows` takes the newest version). Hundred-seed plans and manual starts are never named to a later first block.

## 12. Not verified

- Anything on GitHub: a matrix of 144 jobs, keys from a real runner, the live look-up of earlier runs.
- 400 different real heats; the time of a cell on a runner.
- The three fixes beyond the cases named here and `tests/measure-plan.test.js`. With all three in and the block registered, only the test named in B2 fails.
- `pnpm perf`, browser and coverage runs.
