# Job: join the pieces of package 1 and fix the findings that need all of them (join fixer)

Read `common.md`, then `fix.md`, then this file, then your starting message. Your starting message
names the exact commits to merge and brings findings that arrived after this file was written
(2026-12-23). Where it names a later commit or settles a choice, it wins over this file.

## 1. What this is about

Package 1 of issue #430 is pull request #432, branch `claude/relate-decisions`. In it a rider's
private Relate graph (its **mind**) remembers the trees the rider struck or saw struck, and returns
the ones to go round. The pull request stands at `53fa118c0928a57b3c9550d31c4c5a46e5f4d95a`,
called **BASE** here. Since then several pieces were built on branches of their own. You join them
into one branch, then fix the review findings that no single piece could fix alone.

Words used below:

- **control**: the frozen rule policy a mind is compared with: `v2` under rules 2, `v3` under rules
  3. Saved rows call it `v2` in both cases.
- **built mind**: the mind the game opens behind `?relate=1`. It learns struck trees
  (`knows: 'saw'`, `teach: 'strikes'`). Planned routes, payoffs, shortcut trials, hazards and the
  veto are off.
- **mind column**: the mind a comparison races beside the control. **Arm**: the same mind with one
  thing changed. The arm `trunks` is the mind without learned trees.
- **present**: the earlier mind, with the five parts above on and no learned trees.
- **stand-in**: `scripts/relate/stand-in.mjs`, a JavaScript model of the learned-tree graph.
  **Candidate**: a mind fed by the stand-in (`compare.mjs --candidate on`).
- **cell**: one course, one rule set and one pacing (unpaced, 60 or 30 drawn frames a second).
- **plan**: `scripts/relate/measure-plan.json`, what GitHub races for the marks. **Ledger**:
  `scripts/relate/held-out-blocks.json`, which held-out seeds are taken. **Gate**: the script that
  decides whether a push starts a run (`measure-plan.mjs`, `experiment-plan.mjs`).
- **tuning seeds**: heat seeds 1 to 100, the only ones you race unless you are given a block.

Your checkout is BASE. Your one branch is `claude/relate-p1-join`; it is new, and you make it from
BASE. Only the orchestrator pushes `claude/relate-decisions`.

```sh
git fetch origin claude/relate-decisions
git checkout -b claude/relate-p1-join 53fa118c0928a57b3c9550d31c4c5a46e5f4d95a
```

If the branch is already on GitHub, someone began the job: check it out and go on from its tip.

## 2. How the job runs

Three stages. **Each ends with a push and a short message**, because the orchestrator forwards your
commit to the pull request, where GitHub's checks run on it. Send it with the tool `send_message`,
`session_id` set to `"@parent"`: the full commit id, the stage, what passed, what did not, what
waits. This adds to what `common.md` says about your final report; it does not replace it. If the
tool is missing or fails, go on: the push is what counts, and your report says it. Do not wait for
an answer. A message from the orchestrator that arrives while you work is part of your starting message.

`fix.md` asks for a copy of the code as it was before (`<scratch>/before`). You need two: BASE, for
the frozen-policy check of stage 1, and your own commit at the end of stage 1, for the findings.

One merge or one finding per commit. Never amend or rebase. Push after each finding.

Time, on four cores: one run of 4.3 takes about 35 minutes (`pnpm test` took 24 before piece G), and
you need three, one a stage. You race almost no heats yourself. Run nothing beside a timed job.

## 3. Files

You may change:

- anything a merge brings in, only to resolve a conflict in it;
- `scripts/test-shards.mjs`, `.github/workflows/ci.yml` (shard counts and the coverage merge line
  only), and the one sentence in `CONTRIBUTING.md` that gives the shard counts;
- `scripts/relate/`: `compare.mjs`, `comparison-plan.mjs`, `effects.mjs`, `experiment-plan.mjs`,
  `experiment-plan.json` (the one edit in requirement 6), a new `learning-mark.mjs`; and, once the
  judging tool is merged, `measure-plan.mjs` and `marks.mjs`;
- their tests, `tests/race-client.test.js`, and new test files for the above;
- what a finding in your starting message needs, if that message gives it to you.

`fix.md` forbids edits to three plan files because a push that changes one can spend seeds. That
stands for `measure-plan.json` and `held-out-blocks.json`. For `experiment-plan.json` this brief allows
exactly one edit. It starts nothing: `relate-experiment.yml` runs only on a push to a branch named
`claude/relate-exp-...`, and the plan keeps its id.

You may not change:

- `src/main.js`. Finding B6 (some Relate chunks load without `?relate=1`, `src/main.js:1398` and
  `:1789`) waits for the maintainer. Leave it.
- `AGENTS.md`, unless your starting message quotes the maintainer's permission.
- the frozen policies `baseline`, `v2`, `v3` (`src/rivals/policy.js`, `tactics.js`, `marksman.js`);
  any golden file, baked line or pack.
- anything under `docs/`, and the rest of `CONTRIBUTING.md`. A docs fixer works on a branch made
  from your first push. There is an HTML comment in `CONTRIBUTING.md` that begins
  `<!-- Piece G:`. It is meant for that fixer: leave it. If a fix of yours makes a guide sentence
  wrong, quote the sentence in your report.
- any budget, time limit or tolerance; any test, to make it looser or to skip it.
  JavaScript stands at 578.7 of 581.6 KiB, so shipped code has almost no room.

Another fixer works on the mind itself (`src/rivals/perceive.js`, `src/relate/minds.js`,
`scripts/relate/minds-runner.mjs`: findings M4 to M6 of the review), on `claude/relate-p1-mind`, not on
GitHub when this was written. Do not work on those files unless a finding is given to you. That branch
may come to you as a merge. It puts the mind's defaults in one exported place in `minds.js`; from then on
`BUILT_FLAGS` (requirement 1) must come from there.

Other open pull requests: today #408 and #409, older drafts of this lane. Both change
`CONTRIBUTING.md`, `tests/distribution.test.js` and `tests/race-client.test.js`; #408 also
`scripts/relate/compare.mjs`, #409 also `scripts/size-budget.json`. They do not stop you. Any
other one that changes a file you need outside `src/relate`, `src/rivals` and `scripts/relate` does:
stop on that file and report.

## 4. Stage 1: the join

### 4.1 The merges

Fetch each branch, check that its tip is the commit your starting message names (or the one here if
it names none), and merge that commit, in this order:

| order | branch | commit | what it brings |
| --- | --- | --- | --- |
| 1 | `claude/relate-prefix` | `a41ee054344f5bd4de2a32f7c562c1e32bc72b63` | four small fixes: verification seeds 20001 to 29999 in `experiment-plan.mjs`, `test:timing` on Node 22, two guide sentences, 4 unit and 9 coverage shards |
| 2 | `claude/relate-p1-adr` | `ff466b9e99f78f512cbd1a527c520a9407a45cf0` | `docs/adr/ADR/0060.md` and its index row |
| 3 | `claude/relate-p1-h` | `cd245e2bfb820881931e9354eac611399afdca3d` | piece H: the built mind in browser, memory and distribution tests; "Rider minds" in `CONTRIBUTING.md` rewritten |
| 4 | `claude/relate-p1-g` | `42ec11de5ceced7bfb43be65942e88cbd4a549e1` | piece G: `compare.mjs` races the built mind; no-op arms refused; new `tests/minds-equal.test.js` |

```sh
git merge --no-ff --no-edit <full commit id>
```

`--no-ff` matters: the first branch descends from BASE, and a plain merge would leave no merge
commit. Branches 1, 3 and 4 start at BASE. Branch 2, like the judging tool of stage 2, starts at an older
commit of the pull request (`c323f62`): `git diff BASE <tip>` then shows false removals, so read
`git diff BASE...<tip>` (three dots). If a branch has moved past the commit named, merge the named one
and say so.

**No file conflicted** when these four were merged in this order on 2026-12-23, nor when
`claude/relate-p1-marks2` at `bab2e50` was merged after them. Later commits may conflict. Then:

- `CONTRIBUTING.md` (changed by 1, 3 and by the judging tool): keep every side's text in its own
  passage. "Rider minds" is piece H's version. The shard sentence and the timing sentences are
  branch 1's, with your final shard numbers. Marks and measurement text is the judging tool's.
- `tests/experiment-plan.test.js` (changed by 1 and 4): keep the cases of both. The verification
  range is 20001 to 29999.
- `scripts/test-shards.mjs`: keep every entry. If both sides give a file a time, take the longer.
- `scripts/relate/comparison-plan.mjs`, `compare.mjs`: piece G's version is the meaning to keep.
- Anything else: read both commits, keep both intentions, and describe it in the report. If the two
  intentions exclude each other, leave that merge out, go on with the rest and report it.

After each merge, conflict or not, read `git diff HEAD^1 --stat` and run the tests of the files both
sides touch.

The starting message may name further branches: `claude/relate-p1-f` (fixes to the wiring in
`src/rivals/minded.js` and `src/relate/minds.js`), `claude/relate-p1-writes`, `claude/relate-p1-mind`.
None is on GitHub yet. Merge each only when it is named, after these four, in the order given. If one
arrives in a later stage, merge it before your next finding and run the tests of the files it touches,
always with `tests/minds-equal.test.js`; 4.3 follows at the end of the stage.

### 4.2 The shard table

GitHub shares the Node test files among several runners. `scripts/test-shards.mjs` holds the seconds
of each long file in `SECONDS`, as `[plain, under coverage]`; a file without an entry counts as 1 and
2 seconds. `tests/minds-equal.test.js` has none.

1. Time it alone on the idle machine: `time node --test tests/minds-equal.test.js`. Piece G's
   builder measured 96 s (365 s of CPU) on four cores and suggested 100 plain, 130 under coverage.
2. Add the entry in alphabetical order, **in the same commit as the new counts**. Without an entry the
   file counts as 1 s, and the shard test passes while one runner really takes about 360 s. In the comment
   above the table say that this file's coverage time is an estimate. Two corrections from the check of
   branch 1 go with it: the usage example in line 1 says "coverage 3/8 ... the third of eight" (give the
   real count), and the times of `marks`, `measure-plan` and `timing/shortcut` are those of run
   51356130572 **divided by 0.72**, because that runner was slow; the comment does not say so.
3. Choose the counts. Compute them, do not guess:

```sh
node -e "import('./scripts/test-shards.mjs').then(({shards}) => {
  for (const [suite, n] of [['unit',4],['unit',5],['coverage',9],['coverage',10]])
    console.log(suite, n, shards(suite, n).map((s) => s.seconds + 's/' + s.files.length).join(' '))
})"
```

`tests/test-shards.test.js` allows a 10-minute runner at most 285 s of table time, and wants
`map-cache.test.js` alone on the first coverage runner. The sum with the four branches merged:

- no entry: 263 s in four unit runners;
- `[100, 130]`: **288 s in four, too much**; 230 s in five; in nine coverage runners `map-cache` is **no
  longer alone**; in ten it is, and the others hold at most 245 s.

So use **five unit runners and ten coverage runners**: the orchestrator ruled so after the checker of
branch 1 tried both (4 and 9 fail two of the six shard tests, 5 and 10 pass all). Change that only if your
measured time makes 5 and 10 fail.

4. Change these together: both `shard: [...]` lists in `.github/workflows/ci.yml`; the list in
   `coverage/coverage-{1,2,...}/lcov.info` in the same file; and the sentence in `CONTRIBUTING.md`
   that begins "CI shares the uninstrumented files among" (the two number words only).
5. Never raise a job's time limit or the numbers in `tests/test-shards.test.js`. Repeat the sum
   whenever a later merge or finding adds a slow test.

### 4.3 The checks of a join

Run them in this order, with nothing else running:

```sh
pnpm install --frozen-lockfile
pnpm format:check
pnpm build && pnpm offline && pnpm size
node --test tests/test-shards.test.js tests/distribution.test.js tests/adr.test.js \
  tests/minds-equal.test.js tests/comparison-plan.test.js tests/experiment-plan.test.js
pnpm test
git diff --stat 53fa118c0928a57b3c9550d31c4c5a46e5f4d95a -- tests/fixtures src/assets
node scripts/relate/frozen-policies.mjs --compare <a checkout of BASE> --jobs 4
```

- The `git diff` must print **nothing**: no piece adds or changes a fixture or an asset.
- The last command races the frozen policies here and in a checkout of BASE and must end with
  `911 heats compared on 14 courses, 0 differ` (about 4 minutes; its seeds are fixed in
  the script). Make that checkout with `git worktree add --detach <scratch>/base 53fa118c...` and install its
  packages first. In stages 2 and 3 you may leave it out if
  `git diff --stat <your last checked commit> HEAD -- src scripts/relate/heat-runner.mjs
  scripts/relate/golden.mjs scripts/relate/players.mjs` prints nothing: show that instead.
- Note `pnpm size` on BASE too.

**If a test fails after a merge,** find which side broke it: run it on BASE, on the branch's own
tip, and after each merge. If it fails on the branch alone, the fault is that branch's: fix it if the
file is in your list, else report it. If it passes on both sides and fails together, the join is
wrong: find what the two disagree on and fix that. If it fails now and then, repeat it on the idle
machine and count, here and on BASE. **Never edit a test to get green.** A test may change only when
it asserts the old behaviour that a piece set out to change; show the old and new line in the report.

A merge you cannot get right is backed out before you push (`git reset --hard` is fine for unpushed
work). Report it and go on.

**Stop here:** push, send the message, then go on to stage 2.

## 5. Stage 2: the comparison and judging tools

First merge `claude/relate-p1-marks2`, the judging tool, at the commit your starting message or a
later message names. On 2026-12-23 it was at `bab2e50`, being checked, with more work due: do not merge
that on your own account. Its files: `marks.mjs`,
`measure-plan.mjs`, `fetch-measure.mjs`, `code-key.mjs`, `mind-frames.yml`, `tests/marks.test.js`,
`tests/measure-plan.test.js`, part of `CONTRIBUTING.md`. After the merge run those two test files, time
them for the shard table, and run `tests/test-shards.test.js`, `tests/comparison-plan.test.js` and
`tests/experiment-plan.test.js`. 4.3 comes at the end of the stage.

**If no commit is named, do not wait and do not touch those files.** Do now: 2 (its own files), 3,
4 (experiment gate), 5, 6 (the committed experiment plan), 7 and 8. Report the rest as waiting: 1, the
arm in 2, 4 (measurement gate), 6 (`measure-plan.mjs` and its tests).

Line numbers of the evidence are those at BASE unless said. After the merges, search for the text.
Reproduce each finding first, as `fix.md` says.

### 1 (T1 and ruling J4, blocker). `marks.mjs` refuses every real result

`compare.mjs` saves all its settings, defaults included. `marks.mjs` refuses any saved setting that
the plan or `DEFAULTS` in `measure-plan.mjs` does not name (`marks.mjs:81`, `measure-plan.mjs:37`).
`compare.mjs:89` always saves `candidate: "off"`. After piece G it also saves `mind: "built"`,
`knows: "saw"` and `teach: "strikes"`. So held-out seeds raced now would give no verdict. Evidence:

```sh
node scripts/relate/compare.mjs --courses rising-wolf --seed-start 1 --seeds 2 --rules 2 \
  --ablate placebo --workers 2 --json
```

prints those settings, and `marks.mjs`, given `candidate: 'off'` in a cell, exits 2 with "raced
--candidate off, not left out as its plan says".

Fixed means: `marks.mjs` expects exactly the settings a plan's race has, those four included, and
still refuses a race of any other mind (`mind: "present"`, `candidate: "on"`, another `knows`).

A trap: `tests/measure-plan.test.js`, "the settings a plan leaves out are the ones compare.mjs
races", wants each entry of `DEFAULTS` to be a default in the options of `compare.mjs`.
`candidate` is; `mind`, `knows` and `teach` are not, since `compare.mjs` fills them in later. Tests
also pass `DEFAULTS` as a plan's `flags`, so what you add there would have to be allowed as a flag. A
separate exported constant, `{ candidate: 'off', mind: 'built', ...BUILT_FLAGS }` with `BUILT_FLAGS`
(`knows`, `teach`) from `comparison-plan.mjs`, used by `marks.mjs` beside `DEFAULTS`, avoids both. A
measurement plan goes on refusing the flags `candidate`, `mind`, `knows` and `teach`: it judges the
built mind only.

The test that must exist: it runs the real `compare.mjs` on two tuning seeds and one course, takes
the report and the saved baseline it wrote, and gives them to `marks.mjs` in a made-up result folder.
`tests/marks.test.js` shows the folder's form (`results()`). As `marks.mjs` wants a held-out block of
full size, the test changes the seed numbers in the saved rows and repeats both rows equally often (so the
report's means still fit). **It keeps `settings` as `compare.mjs` wrote it**, apart from the values that
say which cell it is: `seeds`, `seed-start`, `rules`, `fps`, `courses`, `ablate`. It must reach a verdict
(exit 0 or 1), fail on the code before your fix, and stop with a refusal when one setting is altered. No
held-out seed is raced: only numbers in a file change, and the made-up ones are 940001 and up, as in the
other tests. One run with `--ablate trunks` is enough; cells whose plan has no arm drop that key. The
test must also check that every key `compare.mjs` saved is one the tool knows, so the next new option
fails here and not after the seeds are spent. It races about six heats: give its time to the shard table.

### 2 (rest of T6, blocker). The registered result for learned trees cannot be produced

What was registered on #430 (comment of 2026-12-23, 14:32 UTC), before any held-out seed was raced:
learning passes when it "lowers falls a heat on Rising Wolf, with the 95% interval of the paired
difference (on minus off, rules 2 and 3 together, 200 heats) wholly below zero, unpaced and again at
30 frames. Falls are all falls in the heat, as `compare.mjs` counts them. The interval is a bootstrap
over heats, computed twice by separate code." On is the `mind` row, off the arm `trunks`, on the
first 100 seeds of the block. Garden Wall and Numa Woods are printed beside it and not judged.

- **The arm.** Piece G lets `compare.mjs` race `trunks` on the built mind. Show that `checkPlan` in
  `measure-plan.mjs` accepts it (it did in a trial merge) and add that to `tests/measure-plan.test.js`.
- **The interval.** `effects.mjs` cannot give it. It keeps rules apart, divides falls by the number
  of riders and uses a t interval. It also refuses a folder whose cells hold different courses
  ("have a different courses"), and the judging tool's plans race one course per cell. Reproduce that
  with two made-up cells.

Fixed means:

- A new `scripts/relate/learning-mark.mjs <folder>` reads a result folder and gives, for each of
  unpaced and 30: heats, mean falls a heat on and off, the mean difference, its 95% interval, and pass or
  miss for Rising Wolf. The same figures for the other courses that raced the arm are marked "not
  judged". A heat's falls are `mind.falls` and `trunks.falls` of a row in `baseline.json`, not divided by
  riders. The block is the range the ledger registers for the folder's plan, read as `marks.mjs` reads
  it, with the same `--ledger FILE` for tests.
- The interval: take the 200 differences (falls of the whole heat, on minus off, one per seed and
  rule set), draw 200 of them with replacement, take the mean, 10,000 times, and read the 2.5th and
  97.5th percentiles. The random numbers come from a fixed seed in the file, so the same folder
  always prints the same result. Pass only if the upper end is below zero.
- It refuses, with exit 2 and the reason: a rule set or pacing missing; a seed missing, twice, or
  raced under one rule set only; other than the first 100 seeds of the block; cells of different
  commits, plans or settings; a mind that is not the built one. Exit 0 is a pass, 1 a miss.
  Cells at 60 frames, other arms and later blocks in the folder are passed over, not refused.
- `effects.mjs` reads folders with one course per cell. It must still refuse two cells that hold the
  same seed of the same course, rule set and pacing.
- A new `tests/learning-mark.test.js` on made-up rows: a clear pass, a clear miss, an interval that
  touches zero, a pass at one pacing only (a miss), rows whose pooled result differs from each rule
  set's, each refusal, and the same output twice. One case has differences you can check by hand.
  Extend `tests/split-field.test.js`, which covers `effects.mjs`, for the second point.

The orchestrator writes the second computation separately: share no code with it.

### 3 (T10, should fix). The report does not say which mind was raced

After piece G the printed header names the switches of the mind column (`described()` in
`compare.mjs`), and the saved settings name `mind`, `knows` and `teach`. The JSON still says nothing
of routes, payoffs, trials, hazards, veto and entry, nor what each arm changed.

Fixed means: the JSON of `--json` holds the resolved switches of the mind column and of every arm,
split arms included, taken from the objects that are raced (`comparisonArms`, `splitArms`) and not
written a second time. A split arm's object holds only what it changes; say so. A switch that is a
function is given by a name. Put it in a new top-level field, **not** inside `settings`: `marks.mjs`
and `effects.mjs` compare `settings`. Test, without racing the candidate: the field for the built mind,
`--mind present`, `--candidate on` and the arm `trunks`, and that a changed default changes the field.

### 4 (T11, note). A plan commit may also change code

Both gates start a run when the last commit changes the plan **and**, say, `src/relate/think.js`.
The guide asks for a commit of its own; nothing checks.

Fixed means: `experiment-plan.mjs` refuses a last commit that changes any file but its plan;
`measure-plan.mjs` allows its plan and the ledger only. Refuse **only where the push would otherwise
start a run**: a commit that starts nothing today (another branch, a merge, a plan with its old id) must
still start nothing without an error, or ordinary pushes turn red. The message names the other file. The
workflow of the experiment gate fetches two commits, which is enough to list the files of the last.

Existing tests put other files into a plan commit, for example "another script must be in the commit
and take the seeds it is given" in `tests/experiment-plan.test.js`. Split those commits in two, script
first; keep every assertion. Add one test per gate, each with code beside the plan. If the refusal
turns out to break a use that a guide describes, leave this note open and say so.

### 5 (T12, note). A plan can ask for a pursuit start

The experiment gate accepts `"flags": {"start": "pursuit"}`. `compare.mjs` has no such option, but an
experiment's own script may pass it to `startFor` in `scripts/relate/heat-runner.mjs`, which first
races a heat on the seed plus 100000: a held-out seed.

Fixed means: the gate refuses the flags `start` and `pursuit`, and any flag value that contains the
word `pursuit` (`mass,pursuit` is a legal value today), with the reason. Tests: each of these, and one
ordinary flag that still passes. A comment line says that this is no proof against every script.

### 6 (ruling G4, blocker). Two plans name arms that no longer exist

Piece G refuses the arms `map`, `knowledge`, `payoffs` and `what-if` on the built mind, because
those parts are off. Two places still name them:

- `dispatchPlan` in `measure-plan.mjs`, the plan of a comparison started by hand, lists `map,
  knowledge, payoffs, what-if, repeat`. And `checkPlan` calls `comparisonArms` and `splitArms`
  without `mind`, in which case nothing is refused. So the gate says yes and `compare.mjs` then fails
  in every cell.
- `scripts/relate/experiment-plan.json` (id `exp-arms-1`) names the same arms and no mind.

Fixed means:

- `checkPlan` passes `mind: 'built'` to both functions.
- `dispatchPlan` lists `trunks` and `repeat`, unless your starting message says otherwise.
- `experiment-plan.json` gets `"mind": "present"` in its `flags`, id and all else unchanged: only
  that mind takes these arms.
- `tests/measure-plan.test.js` and `tests/marks.test.js` use the four old names in many plans.
  Replace each by an arm of the built mind (`trunks`, `knows-own`, `knows-down`, `knows-marks`,
  `teach-falls`, `placebo`, `repeat`; `present` for whole-field arms only), assertion for assertion.
  The number of cases must not fall. Cases that test a refusal must still fail for their own reason: the
  one with `map: 'off'` may keep the arm `map`, because "requires --map on" is checked first. The test of
  the manual start names the old list twice; it takes the new one.
- New tests: a plan with each old arm is refused by `checkPlan`; every cell of `dispatchPlan` and of
  the committed experiment plan gives arguments whose arms `comparisonArms` accepts, with the mind
  chosen as `compare.mjs` chooses it.

### 7 (ruling G1, rest of T9). Arms of the candidate that change nothing

**Only if your starting message says piece G's fixer has not done it.** Under `--candidate on` the
arms `map` and `what-if` equal the candidate, whose routes and trials are off, and are accepted at
`42ec11d`. `knowledge` only changes a map that nothing steers by. Fixed means: `aroundCandidate` in
`comparison-plan.mjs` refuses all three as it refuses its other equal arms, and `splitArms` refuses them
under `--candidate on` too (it refuses none today), with a test for each and one showing that `trunks`
still passes. The ruling names `map` and `what-if`; `knowledge` is a claim: show by reading or on one
tuning heat that it changes nothing, else leave that arm.

### 8 (X1, blocker). `tests/race-client.test.js` fails now and then

At BASE, "a story window beyond committed passes and splits saves a worker poll without hiding new
rows" failed once in a full `pnpm test`, and "early splits save a poll while passes, range swings and
comebacks match the live graph" failed in 2 of 8 runs of the whole file, on another machine. A
session in the game skips a write once the page has spent 2 ms on messages (`FLUSH_SKIP_MS` in
`src/relate/heat-graph.js`; `openHeatSession` in `src/relate/heat-session.js` reads
`engine.pageTime()`). In the test that time is real, so a slow moment makes `session.flush(0)` return
false (read, not measured). **The measured cause comes in your starting message;** if it does not,
measure it: record `pageTime()` at the failing assertion over repeated runs.

- First look at `main`. By reading, `main` has the file but neither test, and its
  `openHeatSession` does not read `pageTime`, so the fault is this pull request's own. Confirm it and
  look at main's other flush tests, and report it.
- Fixed means: these tests run on a clock the test controls, so that message time is what the test
  says it is. The file already replaces `performance.now` in its last watchdog test. **Never a longer
  limit, a retry, or a changed 2 ms rule.** Keep the cure in the test if you can: work under way
  elsewhere changes `src/relate/race-client.js`, and shipped code has little room.
- Show: the failure forced on demand with the old test (a clock that jumps by 2 ms), the same jump
  handled as intended by the new one, and 30 clean runs of the file, ten of them with every core busy.
  Add a case that says a flush **is** skipped once 2 ms are spent, if no test says so yet.

**Stop here:** run 4.3 again on the head, push, send the message with the numbers of the requirements
done and those that wait.

## 6. Stage 3: findings that arrive later

Three reviewers of BASE and the checkers of pieces G and H and of the judging tool are still at work. Your starting message or a later message lists what they found and gives you. Work each
list by `fix.md`: reproduce, fix or show wrong with a run, one commit each, with a test that fails
before and passes after. The maintainer's rule: "Do not argue a finding away; fix it or show evidence
it is wrong."

- Blockers first. If a finding belongs to a file you may not change, say so at once in a message.
- A finding on a piece may already be fixed at a later commit of that branch. Look before you fix.
- One further finding is expected: the countdown check at 1x speed in
  `tests/browser/frame-budget.spec.js` wants more than 16 steps and got 11 on two slower machines and
  27 on GitHub (B7). It is yours only if a message gives it to you. The number is not to be lowered.

Judge every change by the lane's test: with the feature switched off, does a rider do something
different, and would a player or a comparison table notice? None of your fixes should change how a rider
races. If one does, show it on tuning seeds, on and off, and say so first in the report.

**Stop here:** 4.3 once more on the final head, push, message, then the final report. If no list has
come when stage 2 is done, finish with the report: do not wait.

## 7. What the report must also hold

Beside the six sections of `common.md` and the table of `fix.md`:

- each merge: branch, commit merged, merge commit, conflicts and how each was resolved;
- the time you measured for `tests/minds-equal.test.js`, the shard counts and the largest shard;
- each finding: its id, commit, the run that showed the fault and the run that shows it gone;
- `pnpm size` at BASE, after the join and at the end;
- the result of the frozen-policy check and of the fixture diff on the final head;
- every existing test you changed, old line beside new, and why;
- what still waits, and for which commit or answer;
- guide sentences your fixes made wrong, for the docs fixer.
