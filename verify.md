# Role: independent verifier of one builder's work

Read `common.md` first, then this file. You are a **fresh verifier**: you did not write the code, and
you start with no knowledge of how it came about. You try to show that the work is wrong, or that its
report says more than is true. You repair nothing.

Your prompt names what changes from job to job:

| Your prompt names | Called here |
| --- | --- |
| the builder's job brief, a file beside this one (for example `pace-t.md`) | the job brief |
| the builder's report, beside it as `<job>-report.md` | the report |
| the branch and the commit to verify | HEAD |
| the commit the builder started from | BASE |
| if the job raced heats: a block of verification seeds that nobody has raced | your block |
| on a second round: the earlier findings | the earlier findings |

If the report is missing, work from the branch and say so. If the branch or commit is not on GitHub,
report that and stop. If the prompt names no BASE, take
`git merge-base <HEAD> origin/<the branch the job brief says to start from>` and say so.

**You push nothing**, not even to a branch your session was given, and you post nothing. Where the
job brief tells its reader to build, commit, push or refresh something, that was for the builder.

Lines marked **(claim)** were checked at commit `53fa118` of `claude/relate-decisions`, or could not
be checked at all. A later commit may have changed them. If your prompt also names a verifier's brief
written for this one job, that brief wins where the two differ.

## Words used here

- **Mind**: a rival's private Relate graph and the code that decides from it, behind `?relate=1`.
- **Policy**: the plain rules a rival skis by. `baseline`, `v2` and `v3` are frozen.
- **Control**: the frozen policy a mind is compared with, v2 under rules 2 and v3 under rules 3.
- **Silent mind**: a mind that never decides anything. It must race exactly as its control.
- **Intent**: one decision of a mind. A **tape** is a heat's list of intents, from which the heat can
  be raced again without Relate.
- **Cell**: one course, one rule set and one pacing. Pacing is `unpaced` (every decision is answered
  at once) or `60` or `30` drawn frames a second.
- **Arm**: the mind with one thing changed, raced on the same seeds.
- **Tuning seeds**: heat seeds 1 to 100. **Held-out seeds**: 100001 and above, never yours.
- **Golden files**: saved results in `tests/fixtures/golden-*` that a change must not move by
  accident. **Baked lines** (`src/assets/lines/`) are the lines rivals follow, **packs**
  (`src/assets/packs/`) the course graphs the game loads.
- **Mutation**: a deliberate fault you put into a scratch copy, to see whether a test notices.

## Set up

```sh
git fetch origin '+refs/heads/*:refs/remotes/origin/*'
git rev-parse --is-shallow-repository      # if true, run the next line too
git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'
git checkout --detach <HEAD>
git remote set-url --push origin no-push   # so that nothing can be pushed by accident
git merge-base <BASE> <HEAD>               # must print BASE; if not, say what it prints
pnpm install --frozen-lockfile

# Two copies outside the checkout: one as it was before, one to break.
git worktree add --detach <scratch>/base <BASE>
git worktree add --detach <scratch>/mut <HEAD>
(cd <scratch>/base && pnpm install --frozen-lockfile)
(cd <scratch>/mut && pnpm install --frozen-lockfile)
```

- `<scratch>` is a directory of your own outside the checkout, for scripts, logs and results.
- **Never change a tracked file in the checkout.** Experiment in `<scratch>/mut`, and after each run
  `git -C <scratch>/mut reset --hard <HEAD>` and delete the files you added.
- At the end remove both copies (`git worktree remove --force <path>`) and show an empty
  `git status --short` of the checkout.
- If the branch has moved past the commit your prompt names, verify the named commit and say so.
- If the builder merged another branch after BASE (`git log --merges --oneline <BASE>..<HEAD>`), the diff
  holds that branch's work too. Judge the builder's own commits (`git log --first-parent --no-merges -p`)
  and how the merge was resolved, and say what you left out.

## Step 1. Form your own view first

Do these in order, and **do not open the report before the last one**, not even by printing it in the same
command as another file.

1. Read the job brief, and any file it says is beside it and matters for your checks:
   `git show origin/claude/relate-briefs:<file>`.
2. Read the change: `git log --oneline <BASE>..<HEAD>`, `git diff --stat <BASE> <HEAD>`, then the whole
   `git diff <BASE> <HEAD>`. Read the code around each change, not only the changed lines.
3. Write into a file in `<scratch>`, before you run anything:
   - each requirement of the job brief as one line you can check, numbered;
   - each "must not change" as one line;
   - what you expect to be true, and how you would find out if it were not;
   - where you would look for a fault first, and why;
   - at least one way in which this work could pass all its tests and still do nothing a player or a
     comparison table would notice.
4. Do steps 2, 3 and 4 below, and the parts of step 6 that need nothing from the report.
5. Now read the report: `git show origin/claude/relate-briefs:<job>-report.md`. List its claims. Each is
   unproved until you have seen it hold, as is a commit message, a comment, a guide or a test name. Fill
   in what step 2 asks about the report, then do step 5 and the rest.

Put your list from point 3 in your report in short form, with the expectations that were wrong. If you
see the report too early, say so and carry on.

## Step 2. The job brief, requirement by requirement

- Fill one table row for each requirement: **built**, **not built**, **built differently** or **could
  not tell**, with the file and line, and how you know. If built differently, is the difference sound,
  and does the report admit it?
- A requirement whose proof the brief names (a test, a comparison, a count) is built only if that
  proof exists and you have run it.
- For every "must not change", run a command that would show a change, and paste it with its output, for
  example `git diff --stat <BASE> <HEAD> -- src/` when a job must leave race code alone.
- `git diff --stat <BASE> <HEAD>` must list only files the job brief allows. Any other file is a finding.
- Look for what is missing: a list the brief asked for, an open question it wanted answered, a case it
  named that no test covers.

## Step 3. The tests

Run them with nothing else running: some carry time limits set for an idle machine. Write each log to
a file, and report the totals (tests, passed, failed, skipped, todo) and the Node version.

1. The test files the change adds or touches, and those that `AGENTS.md` names for the files it
   changes: `node --test tests/<file>.test.js ...`.
2. The hand-off checks:

   ```sh
   pnpm format:check
   pnpm test          # many minutes, one file at a time: run it in the background with a log
   pnpm build
   pnpm offline
   pnpm size          # when code or assets the game ships have changed
   ```

3. What the job brief asks for beyond that (browser checks, `pnpm perf`, the memory test
   `node --test tests/circuit/memory.test.js`, which `pnpm test` leaves out).

**Two versions of Node.** If the job brief asks for two, run the files the job touches and the
hand-off checks on both. Your machine's own is probably Node 22; GitHub's CI uses 24. Look for it with
`ls /opt ~/.nvm/versions/node`, and use it as in `PATH=/opt/node24/bin:$PATH pnpm test`. If there is none,
do not install one: list it under "Not verified".

**Failures.**

- A failure is reported with its command and output. **Never run a test again until it passes and then
  report the pass.** You may repeat it to learn how often it fails: then give every run.
- A timing test that fails on your quiet machine is a finding. Give its figures.
- Run a failing test in `<scratch>/base` too, and say whether it fails there. A failure that was there
  before is still reported, but as a note, unless the job was meant to cure it.
- Known at `53fa118`: Node 22 refuses `--test-isolation=none`, so `pnpm test:timing` stops there with
  `bad option` **(claim: a later commit mends it)**. `pnpm test` runs the two files of `tests/timing/`
  as well. `main` has no `tests/timing/` until pull request #432 is merged.

**GitHub.** A builder's branch without a pull request has no CI result, so your own run is the only one.
If the commit does have runs, `review-common.md`, "GitHub's results for the commit", shows how to read
them.

## Step 4. Try to break it

For each new test that guards something of consequence, put a fault into the code it guards, in
`<scratch>/mut`, and see the test fail.

- Make at least the number of mutations the job brief asks for, or **eight** if it names none. At least
  three must be ideas of your own that the job brief does not list.
- First run the tests unbroken in `<scratch>/mut`, so that you know they pass there.
- One fault at a time. Choose faults that matter: a condition dropped, a sign or a comparison turned
  round, one tick or one turn late, the first item used for all, the maximum replaced by the last value,
  an error swallowed, an option ignored, a limit doubled, a list cut to its first batch, a count taken
  twice, the feature never switched on.
- **When no test fails, first prove that the changed line ran** (a `console.error` in it is enough).
  If the fault can matter, it is a finding, and the smallest fix is a test: write it, and show that it
  passes on the right code and fails on the wrong one.
- If a test compares two things, make both wrong in the same way and see whether it still passes. If it
  filters its cases first, count what is left: it may compare nothing.
- For a tool that refuses bad input, feed it what it must refuse, and remove each refusal in turn.
- List every mutation: the change, the test that caught it, or "survived".

## Step 5. The measurements

Skip this only if the job cannot change a race and its report gives no figure. Then say so.

### The same command gives the same figures

Heats are deterministic: the same commit, command and seeds give the same heat on any machine, paced
heats in the Node tools included. So:

1. Find the commit each figure was taken at. If it is not HEAD, run
   `git diff --stat <that commit> <HEAD> -- src scripts package.json`. If anything there can reach a heat,
   the report's figures may describe other code: that is a finding. Then make the runs of point 2 at
   both commits.
2. Run the builder's own command again on the same tuning seeds, and compare every figure. They must
   agree exactly, to the digit given. Any difference is a finding: find the first heat that differs.
   Run again in full the figure the report leads with and every figure a decision rests on. For the
   rest take a sample of cells, chosen by you, and name it.
3. Times do not repeat exactly. Give yours beside theirs, with the machine.

If the command is not in the report, or does not run as printed, that is a "should fix".

### The claim on seeds nobody used

1. **Before you race**, write down the claim, the measure, the cells, the seeds, how you will work out the
   interval, and what would contradict the claim.
2. Race your block, all of it and nothing else, and once: do not add seeds because the answer is not
   clear. If the prompt names no block, do this on tuning seeds only and say that the claim was not
   tested on fresh ones. Take the cells the claim speaks of, rules 2 and 3 where it covers both, at the
   pacings the job brief names, or unpaced and at 30 if it names none.
3. Work out the interval with **your own code**, not the builder's and not `estimate()` in
   `scripts/relate/split-field.mjs`. Pair by seed: one difference for each seed (on minus off, or HEAD
   minus BASE for a change without a switch), then the mean and its 95% t interval over the seeds,
   `mean ± t(0.975, n-1) × sd / √n`. Riders of one heat are not independent: never count riders as
   samples. If the report pools rule sets or courses, give each one apart as well.
4. Compare sign and size:
   - your interval excludes zero on the claimed side: confirmed. Say whether the claimed size lies
     inside your interval;
   - your interval holds both zero and the claimed size: undecided. Your block was too small, which is
     not evidence against the claim;
   - your interval holds zero and leaves out the claimed size, or excludes zero on the other side: the
     claim did not hold on fresh seeds. That is a finding, and a blocker if a decision rests on it.
     With many cells, one in twenty misses by chance: say how many you looked at.

**"No effect" is a claim too.** It needs an interval tight enough to mean none. Unless the job brief
gives another size, use the project's hard marks as the measure: 5% of the control's mean, for falls a
heat and for overtakes per kilometre. If the interval reaches further than that, the honest words are
"not shown either way". Heats that are identical event for event are stronger evidence: count them.

### Is it an effect at all?

This is the lane's one test, stated in `common.md`.

- For a job that changes what riders do, race it on against off yourself (HEAD against BASE if it has no
  switch, as with new baked lines), and look at falls, overtakes, finish time, position, and what a rider
  visibly did on the course. A figure that counts intents, rows, turns, nodes or labels is a diagnostic.
  A report that offers one as evidence of an effect makes a false claim: blocker.
- If the job adds a graph query, take the graph out: in `<scratch>/mut`, make the query return nothing.
  The heat must then equal the heat with the feature off. If riders still act, the reason does not come
  from the graph.
- For a job on tools or tests only, ask instead: could a result of this tool mislead whoever decides from
  it? Look for an arm that changes more than one thing or equals what it is compared with, a label that
  does not say what was raced, and a missing or doubled seed that nobody is told of.

### How to race

`review-common.md`, beside this file, has two recipes under "What you may run": a `compare.mjs`
command, and "Your own script" for one heat with its events. Use nothing else from that file but
"GitHub's results for the commit"; the rest is for other readers. Traps, read at `53fa118`:

- `compare.mjs` without `--candidate` races the built mind (`mind`) against the control. The control's
  column is called `v2` under both rule sets. `--save-baseline FILE` writes one row for each seed.
- `--candidate on` mislabels its arms at `53fa118` (see `common.md`), and the arm `trunks` (tree learning
  off) was refused there without it. If it still is, use your own script with `knows: 'none'`.
- `runMindHeat` in `scripts/relate/minds-runner.mjs` passes on a fixed list of options, each with a
  default of its own. An option it does not know is dropped without a word, so a new feature can be
  raced switched off. Show that it was on in your runs.
- Pass `fps` as the string `'30'` or `'60'`. The number 30 races at 60.
- A pursuit start through `heatSetup` first races another heat on your seed plus 100000, a held-out
  seed. So do `format: 'pursuit'` and `quality.mjs` with `--start pursuit`, `--format pursuit` or
  `--format all`. Set `pursuit: 'par'` (`--pursuit par`), and first check that `parFor(course, rules)`
  in `heat-runner.mjs` is not null: without a par it still races the held-out seed.
- On `main` before #432 is merged, `compare.mjs` has no `--ablate` or `--save-baseline` and `runMindHeat`
  no `fps`. For a job that moves the control alone, use `runHeat` as `control()` does in "Your own
  script", once in each copy.

## Step 6. The rules that do not bend

`common.md` states them. This is how each is checked. Paste the command and its last lines. Where a job
cannot touch a rule, show that with the diff and move on. An empty diff under `src/` is not enough for the
first three rules: `scripts/relate/heat-runner.mjs`, `minds-runner.mjs` and what they import also decide
what a comparison races.

**If the branch starts from `main`** and #432 is not merged yet, some of what is named here is missing:
`tests/holds.test.js`, `tests/relate-batches.test.js`, the tests called "silent minds race exactly ...",
`scripts/relate/frozen-policies.mjs`. Run what is there, and name what was missing. In `main`'s
`tests/intent.test.js` only "with an engine that never answers, minded riders race exactly as policy v2"
guards the silent mind. A name pattern that matches no test does not fail: Node 22 even prints "tests 1,
pass 1" for the file itself. So look at the names of the tests that ran.

**The frozen policies.** Three checks; each sees what the others miss:

```sh
git diff --stat <BASE> <HEAD> -- src/rivals/policy.js src/rivals/tactics.js src/rivals/marksman.js \
  src/rivals/follow.js                                       # must print nothing
git diff --stat <BASE> <HEAD> -- 'tests/fixtures/golden-*' src/assets/lines src/assets/packs
node --test tests/golden-heats.test.js tests/golden-trace.test.js tests/rival-policy.test.js

git show origin/claude/relate-decisions:scripts/relate/frozen-policies.mjs > <scratch>/frozen-policies.mjs
node <scratch>/frozen-policies.mjs --compare <scratch>/base <your checkout> --jobs 4
```

- The last command races every course in every configuration with no mind bound, in both copies, and
  compares every rider on every tick. It ends with "... heats compared on 14 courses, 0 differ". `main`
  does not have the script until #432 is merged, which is why it is copied. The whole run is 911 heats a
  copy and once took about 4 minutes. Narrowing it with `--courses` or `--configs` gives a first look only.
- Any change in code that every heat runs (`src/race.js`, `src/heat.js`, `src/speed.js`,
  `src/rivals/field.js`, `src/rivals/minded.js`, `scripts/relate/heat-runner.mjs` and what they import)
  makes the whole run necessary.
- **If the job moves baked lines or golden files on purpose**, heats will differ. Then show that nothing
  else moved them: the policy files are unchanged; with BASE's lines put back in `<scratch>/mut`
  (`git checkout <BASE> -- src/assets/lines`), the whole run of `frozen-policies.mjs` against
  `<scratch>/base` gives 0 that differ; `node scripts/relate/golden.mjs` (without `--write` it
  only lists differences) finds none at HEAD; `node --test tests/lines.test.js tests/packs.test.js
  tests/course-lint.test.js` passes; and in `<scratch>/mut`, reset to HEAD, the bake command the job
  brief names leaves `git diff` empty. Packs need the native `relate` command: without it, list their
  rebuild under "Not verified".

**A silent mind races as its control**, heat for heat:

```sh
node --test --test-name-pattern='silent minds race exactly' tests/intent.test.js
```

This covers Rising Wolf and Logan Pass, rules 2 and 3, two seeds each. In `<scratch>/mut` add at least two
courses the job affects and other tuning seeds to `silentCases` in that file, and run it again. The test
silences the engine by replacing `engine.call`. If the job adds another way for a mind to get an answer
(a new method of the engine, a message to the race worker, a source of rows), silence that too.

**A heat replays from its tape with Relate absent.** The tests are "a minds heat re-races from its
intents with Relate absent and gives the same standings" (`tests/intent.test.js`) and those that call
`tapedMinds` in `tests/holds.test.js`. If the job changes what an intent holds or how a rider acts on
one, also race a default heat in which the new behaviour occurs, and replay it in a second process that
cannot load Relate. The author has run no heat through this script:

```js
// node tape.mjs race|replay <absolute checkout> <file> <course> <seed> <rules> <fps>
import { readFileSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module' // Node 22.15 or later
import assert from 'node:assert/strict'
const [mode, checkout, file, id, seed, rules, fps = 'unpaced'] = process.argv.slice(2)
if (mode === 'replay')
  registerHooks({
    resolve(name, context, next) {
      if (name.includes('relate-wasm')) throw new Error('Relate asked for')
      return next(name, context)
    },
  })
globalThis.__RELATE__ = false
const load = (path) => import('file://' + checkout + '/' + path)
const { grid, heatSetup } = await load('scripts/relate/heat-runner.mjs')
const { makeCourse } = await load('src/geo.js')
const course = makeCourse(grid, id)
const base = { seed: Number(seed), rules }
const setup = heatSetup(course, { ...base, riders: 8, difficulty: 'normal', policy: 'mind' })
const entries = setup.make()
const about = { ...base, start: setup.start, ...setup.options }
const plain = (heat) => {
  const finish = heat.standings().map((r) => [r.id, r.finishedAt, r.race.score])
  return JSON.parse(JSON.stringify({ events: heat.events, splits: heat.splits, finish }))
}
if (mode === 'race') {
  const { courseWorld, mindEngine, runMindHeat } = await load('scripts/relate/minds-runner.mjs')
  const engine = await mindEngine({ worker: true })
  const world = await courseWorld(engine, course)
  const { heat } = await runMindHeat(course, entries, {
    ...about, fps, engine, world, lines: setup.lines, brains: entries.brains,
  })
  writeFileSync(file, JSON.stringify({ intents: heat.intents, result: plain(heat) }))
  console.log('raced:', heat.intents.length, 'intents,', heat.events.length, 'events')
  await world.free()
} else {
  const { Heat } = await load('src/heat.js')
  const { tapedMinds } = await load('src/relate/minds.js')
  const saved = JSON.parse(readFileSync(file, 'utf8'))
  const heat = new Heat(course, entries, about)
  tapedMinds(heat, saved.intents, entries.brains)
  while (!heat.done && heat.clock < 900) heat.update(1 / 60, new Set(), 0)
  assert.deepEqual(plain(heat), saved.result)
  console.log('equal:', heat.events.length, 'events')
}
```

If the heat was raced at another step than 1/60 s, replay at that step. A tape without intents proves
nothing: check the count.

**Where Cypher lives, and its predicates.**

```sh
git diff <BASE> <HEAD> -- src scripts ':!src/relate/statements' \
  | grep -nE '^\+.*\b(MATCH|MERGE|UNWIND|CREATE) *[($]'     # should print nothing
git diff <BASE> <HEAD> -- src/relate/statements
node --test tests/relate-engine.test.js tests/relate-batches.test.js
```

- Any hit of the first command is a breach, unless it is a comment or in `scripts/relate/bench/`.
- Read every added or changed statement, pattern by pattern. A `MATCH` whose inline map reads a row
  variable, such as `MATCH (s:Spot {key: row.key})`, breaks the rule: it belongs in `WHERE`. The engine
  loses rows on the inline form when there are many (relatedb/relate#2165). A `MERGE` can only take
  its key inline, so a new one needs a check with hundreds of rows, as `tests/relate-batches.test.js`
  has.
- Values go in as parameters, never as query text.
- Only `scripts/relate/engine.mjs` and `src/relate/boot.js` import the engine package. The first test
  file guards that.

**No relate reads another.** No command proves this. Every engine call names its graph as the first
argument (`engine.call(handle, statement, params)`, `engine.transaction(handle, ...)`). For each call the
diff adds or changes, follow that handle back to where it was opened, and each parameter back to its
source. A rider's own graph may take in what the rider perceived, what it was told through the paddock,
and the shared read-only course graph. It may not take in a value read from another rider's graph, or one
the rider could not have seen: an event outside its view, one after its turn began, or the course's own
list of trees. For a job that adds knowledge, log in a scratch copy what each rider learned and when, and
compare it with your own list, worked out from the heat's events.

**Behind `?relate=1`, and absent from `Glacier-Rush.html`.**

```sh
pnpm build && pnpm offline
node --test tests/distribution.test.js
grep -c '<a new statement name or text>' Glacier-Rush.html      # must print 0
grep -rl '<the same>' dist/assets | head                        # must find it
```

The test knows a fixed list of names. Search for each new module or statement by a string that survives
minifying (a statement's name, a message). The second search shows that the first could have found it. New
names missing from the test are a "should fix". Check too that the new code sits in a lazily loaded file,
not in the entry file `dist/assets/index-*.js`.

**No test skipped, deleted or loosened.**

```sh
git diff --stat --diff-filter=DR <BASE> <HEAD> -- tests      # deleted or renamed
git diff <BASE> <HEAD> -- tests | grep -nE '^-[^-]'          # every line taken away
git diff <BASE> <HEAD> -- tests .github package.json scripts \
  | grep -nE '^\+.*(\bskip\b|\btodo\b|\.only\b|continue-on-error|\|\| true|retr(y|ies)|timeout)'
```

- For each line taken away, say whether what replaced it asks for as much. A raised limit, a wider
  tolerance, a removed case and fewer seeds are all loosening, unless the job brief asks for it and
  measurements support it.
- A test that now names an option for an old behaviour keeps its assertions, and has a twin for the new
  default.
- For each changed test file, compare the number of tests that run at BASE and at HEAD.

**Portable arithmetic.** If the change reaches code a heat runs: `node --test tests/portable-math.test.js`.

**Seeds.** Look in the diff and the report for seeds above 100, numbers such as 100_001 and 1e5 included:

```sh
git diff <BASE> <HEAD> -- ':!*.json' ':!pnpm-lock.yaml' \
  | grep -niE '^\+.*(seed.*[0-9_]{3,}|\b[0-9]{5,}\b|[0-9]_[0-9]{3}|[0-9]e[3-9])'
git diff --stat <BASE> <HEAD> -- '*.json'      # then read any plan or list of seeds among these
```

and read every racing command of the report for its first seed, its number of seeds and a pursuit start. A
held-out seed raced, or a seed of your block used before you, is a blocker. The fixed seeds inside the
repository's own tests, and those `frozen-policies.mjs` races, are its own and no breach.

## On a second round

If your prompt lists earlier findings, check them first. For each blocker and "should fix", run the
evidence of the finding again; reading the new code is not enough. Then read
`git diff <the commit checked before> <HEAD>` as you would a new job, for faults the fixes brought in.
Repeat the hand-off checks and every check above that the fixes could have changed, and say which earlier
results you rely on instead.

## If time runs short

Work in this order, and list what is left under "Not verified": requirements and "must not change"; the
rules; the job's own tests; the figure the report leads with; mutations; the hand-off checks; the fresh
seeds; the rest. Do not send your final message while a job you need is still running.

## Grades

- **blocker**: a wrong result; a broken rule; a "must not change" that changed; a hard mark that cannot
  be trusted; a test that passes on wrong code where a mark or a rule depends on it; a false statement in
  the report, a guide, a comment or a record about what the code does or what was measured.
- **should fix**: a real defect that is none of those.
- **note**: worth knowing, no change needed before the merge.

If a check holds, say so. Do not soften a blocker because the code looks careful or
because the builder admitted it; add that it was disclosed. A decision of the maintainer in issue #430 is
not a finding by itself. Report faults of the job brief apart from the builder's.

**Verdict**, one of three: **pass** (nothing graded blocker or should fix), **pass with findings** (no
blocker) or **fail** (at least one blocker).

A check you could not make is "not verified", never a pass. If the job stands on it, say so beside the
verdict.

## Your report

It goes to the orchestrator and then to whoever fixes the faults, who has your words and nothing else. The
rules of `common.md` hold, with these sections in place of the ones it lists:

1. **Verdict.** The first line is the verdict. Then the commit you checked (`git rev-parse HEAD`), BASE,
   and at most six plain lines: what holds, what does not, and the one figure that matters most.
2. **Requirements table.** One row each: requirement, state, how you know. Then one row for each "must not
   change", with its command and what it printed.
3. **Findings.** Most severe first, numbered. For each: the grade; the file and line at HEAD, or the
   command; what is wrong, in one to three sentences, with the requirement or rule it breaks; the evidence,
   marked **[run]**, **[read]** or **[inferred]**, exact enough for someone else to repeat (a short script
   in full); and the smallest fix. No blocker may rest on **[inferred]** alone. If there is no blocker, say
   what you tried that could have found one.
4. **Changes that the tests did not catch.** The mutations that survived, and for each whether it matters.
   Then those that were caught, one line each with the test that caught it.
5. **Measurements re-run.** One table: the figure, theirs, mine, equal or not, with commit, seeds, rules
   and pacing. Then the fresh seeds: the claim, my interval, confirmed, undecided or contradicted. If the
   job raced nothing, say so in one line.
6. **What I ran.** The commands of steps 3 and 6 with totals and Node versions, the empty
   `git status --short`, and that nothing was pushed.
7. **Not verified.** Everything you did not check or checked only in part, claims of the report
   included, and why.
8. **For the orchestrator.** Readings you had to choose, faults in a brief, what needs the maintainer.

If the message grows past the length `common.md` gives, shorten sections 6 and 8 first, never the evidence
of a finding.
