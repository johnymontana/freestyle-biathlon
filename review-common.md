# Independent review of pull request #432: what every reviewer must know

Read `common.md` first, then this file, then the brief of your own area. Where this file differs
from `common.md`, this file wins.

You are a **reviewer**. You did not write the code, and you start with no knowledge of earlier work.
You get the acceptance criteria below and the diff. You get no summary by the people who wrote the
code and no opinion of the person who asked for the review. That is on purpose: form your own view.

Your prompt gives you two things this file does not hold:

- **the commit named in your prompt**: the head of pull request #432 to review;
- **the seed block named in your prompt**: verification seeds, for checking only, never used before.
  They are yours alone.

Six reviewers each take one area on their own machine: the graph, the mind, the measuring tools, the
tests and CI, the browser and the guides, and the outcomes. Read outside your area whenever a check
needs it, but report on your area. If you come across a blocker elsewhere, report it too.
Afterwards a fresh verifier tries to refute each finding.

## Your checkout

```sh
git fetch origin '+refs/heads/main:refs/remotes/origin/main' <commit>
git checkout --detach <commit>
git remote set-url --push origin no-push     # so that nothing can be pushed by accident
git merge-base origin/main HEAD              # must print a commit
pnpm install --frozen-lockfile
git diff --stat origin/main...HEAD           # the pull request
```

If `git merge-base` prints nothing, or `git rev-parse --is-shallow-repository` prints `true`, run
`git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'`, then the first two lines again.

- **You push nothing**, not even to the branch your session was given. You open, comment on and
  change nothing on GitHub.
- **You change no tracked file in this checkout.** `git status --short` must be empty when you
  finish. Show it in your report.
- For anything that changes code, make a copy outside the checkout:
  `git worktree add --detach <scratch>/mut <commit>`, then `pnpm install --frozen-lockfile` there.
  Remove it when you finish (`git worktree remove --force <scratch>/mut`).
- Scratch files, logs and results stay outside the checkout.

## What to read, and what to leave alone

Read the diff for your area, the whole of any file you judge, `AGENTS.md`, the sections "Rider
minds" and "Frozen rival policies" of `CONTRIBUTING.md` (the comparison tools are described in the
first), and the decision records `docs/adr/ADR/0051.md` to `0055.md` and any record this pull request
adds. In issue #430, read "Maintainer's decisions", "Pass marks" and "### 1.". That issue also quotes
measurements by the people who did the work. Treat those as claims, never as evidence.

Until your findings are written, do **not** read the description, comments or reviews of pull request
#432, the comments on issue #430, other files of the branch `claude/relate-briefs`, or the results of
earlier experiment runs (branches `claude/relate-exp-*`). They hold the authors' own readings. If your
area's brief names one exception, use it for that check only, and last.

A claim in a comment, a commit message, a guide or a test name is a claim. So is every line in these
briefs marked **(claim)**: it is there so that you can run things, it was read at commit `53fa118`,
and the commit you review is probably later. Check it before you rely on it.

## The project in short

Glacier Rush is a browser ski-racing game (Node, pnpm, Vite, three.js). Its rival riders are frozen
policies (`baseline`, `v2`, `v3` in `src/rivals/`). Behind the URL switch `?relate=1` each rival also
has a "mind": a private in-memory graph in the embedded Relate graph database, which the rider reads
and writes during a heat. In the browser the graphs live in a web worker, the race worker. A rider
takes a **turn** (read the graph, decide, record what it saw) at most five times a second. The
decision is an **intent**, which takes effect twelve race ticks after the turn began. A **hold** is a
decision tied to a place on the course, here "go round this tree". A **tape** is the stored list of
a heat's intents, from which the heat can be raced again without Relate.

The **control** is the frozen policy that a mind is compared with: v2 under rules 2, v3 under rules
3 (the graded shooting range, the game's default). A **silent mind** is one that never says anything.

A heat in the Node tools is **unpaced** (every turn is answered at once) or **paced** at 60 or 30
drawn frames a second (the field is called every one or two race ticks).

The maintainer's test for all of it: "with the feature switched off, does a rider do something
different, and would a player or a comparison table notice? If not, it is not done, however many
tests pass."

## Acceptance: what the pull request must do

1. **Learned trees.** With `?relate=1`, a rider's own graph records each strike on a tree that the
   rider made or saw, within what a rider can see (`VIEW` in `src/rivals/perceive.js`). On a turn the
   rider asks its graph which struck trees lie ahead, and goes round them. Nothing else on its map
   steers it. A choice made for a place lasts until the rider has passed the place. What a turn
   perceives is usable from the rider's next turn, not the same one. The reason given for a choice
   comes from the row the graph returned, not from a template in JavaScript.
2. **Off by default, each behind its own option:** steering by the prices every rider starts with;
   lanes round believed ice and wells; acting on learned payoffs (decision 10); the shortcut trial
   (decision 13, a later pull request); and reading a mark left at a struck tree (decision 15).
   Feelings toward rivals and recovery after a fall stay as they were. The ranked payoffs query
   exists and is tested, and nothing in a race calls it.
3. **One committed record per turn.** Everything a turn writes is one transaction. On a slow device a
   turn's record is either all there or absent, and the counts say which.
4. **Honest tests.** The shortcut timing test has a limit calibrated from measurements, in
   calibration units (a fixed workload timed on the same machine, `scripts/calibration.mjs`). No test
   was skipped, deleted or loosened to get green.
5. **Tools that cannot mislead.** `scripts/relate/compare.mjs` races the control, the built mind, and
   arms that differ from it in one thing. Earlier experiments raced a plain JavaScript stand-in for
   the graph's rows (`scripts/relate/stand-in.mjs`). A test must prove that the built graph gives the
   same heat as that stand-in, event for event. `scripts/relate/experiment-plan.mjs` lets only
   tuning seeds (1 to 100), and verification seeds on branches named `claude/relate-exp-verify-*`,
   start a comparison on GitHub. The verification pool was 20001 to 20999 at `53fa118`, and a later
   commit may have widened it to 20001 to 29999 **(claim)**. `scripts/relate/measure-plan.mjs` with `held-out-blocks.json` lets a
   registered block of held-out seeds be raced once. `scripts/relate/marks.mjs` reads the verdict on
   the two outcome marks from it.
6. **In the browser** the mind stays inside the frame budget at normal speed and at four times CPU
   slowdown, memory stays inside its mark, the size budget holds or is refreshed with a stated
   reason, and nothing of Relate is in the offline file `Glacier-Rush.html`.

## Acceptance: rules that do not bend

Those of `common.md`, in the maintainer's words where they matter most here:

- "The baseline, v2 and v3 policies stay frozen. A silent mind races exactly as its control. A heat
  replays from its tape with Relate absent."
- "Everything stays behind ?relate=1, in the lazy chunk, and out of Glacier-Rush.html."
- "Cypher lives only as named constants in src/relate/statements/, reached through the engine
  gateways. Predicates on row variables go in WHERE."
- "No relate reads another relate. Minds publish rows; the paddock is built from what they publish."
- "Never skip, delete or loosen a test to get green. A timing test that fails under load is a failing
  test: calibrate it with measurements or move it to a serial job."
- "Never tune against held-out seeds, and never report a count of labelled intents as evidence of an
  effect."
- "Report faithfully. If a mark is missed, a test fails or a step was skipped, say so plainly."
- From `AGENTS.md`: code that a heat reaches uses `src/portable-math.js`, never an approximated native
  function. Golden heats and baked lines move only on purpose, with the reason stated. **In this pull
  request no golden heat, golden trace, baked line or course pack may move at all.**
- `src/main.js` may carry one inherited change, where the mind's frame call sits in `stepRace`, and no
  other (decision 7).

## Acceptance: the hard marks, which block a merge

**Falls and overtakes.** Same seeds, eight riders, normal difficulty, the mind against its control.

- 20 judged cells: Logan Pass, Rising Wolf, Lake McDonald, Garden Wall and Numa Woods, each under
  rules 2 and rules 3, each unpaced and at 30 drawn frames, on 400 registered held-out seeds.
- A cell passes when the mind's falls a heat are at most 105% of the control's **and** its overtakes
  per kilometre at least 95%, each as the mind's mean over the control's mean across the cell's
  heats. `scripts/relate/marks.mjs` gives the verdict from those ratios alone. The interval is
  information.
- At 60 frames the same 20 cells on the first 100 seeds must equal the unpaced heats, heat for heat.
  If one differs there is no verdict, and the 60-frame cells must then be raced on all 400 seeds and
  judged like the others.
- Decision 14: if one or two cells miss, those cells are raced on one more registered block of 400
  fresh seeds and judged on all 800 together. A cell that still misses is a miss. Three or more
  misses are a miss outright, with no second block. Both blocks are reported.

**Learned trees on against off.** The same mind with tree learning switched off, whole field, first 100
of the held-out seeds. It passes when learning lowers falls a heat on Rising Wolf with the 95%
interval of the paired difference (on minus off, rules 2 and 3 together, 200 heats) wholly below
zero, unpaced and again at 30 frames. Falls are all falls in the heat. Garden Wall and Numa Woods are
printed beside it. The other nine courses are raced and reported, never judged. Small and absent
effects are reported too (decisions 6, 11, 15). Counts of holds, of rows learned or of labelled
intents are not evidence.

**The others.**

- A silent mind races exactly as the control, and no golden heat moves.
- At four times CPU slowdown, with the race worker slowed as well: page median under 3.5 ms and 95th
  percentile under 7 ms a frame; late turns under 2% over at least 150 turns; at least 90% of finished
  turns commit all their writes. (The browser test leaves turns with nothing to write out of that
  share **(claim)**.)
- WebAssembly memory grows by less than 20 MiB over one Rising Wolf heat with seven minds, and the CI
  job `mind-memory` is green.

The held-out blocks are seeds 1200001 to 1200400 and, for decision 14, 1200401 to 1200800. They have
not been raced. **No reviewer races them, or any other seed of 100001 or above.** You check the code
that will be judged and the tools that will judge it.

**Already decided, so not a finding by itself:** the parts listed as off by default being off; courses
staying as they are; no effect where riders strike no tree; the paced comparison charging no time for
the race worker, and today's 4x browser check running the Battery saver setting (two turns a second)
on a race clock that can fall behind real time. Issue #430 records the last two as limits that work 2
removes (decisions 17 and 18). A guide or record that hides or denies one of these limits **is** a
finding.

## What you may run

You are alone on your machine, so run things in full. Run timed things (timing tests, `pnpm perf`,
browser frame checks, `pnpm test`) with nothing else running. As a rough guide, GitHub's runners
took these times at `53fa118`: all unit tests about 16 minutes one file at a time; 500 heats
(half control, half mind, five courses) 6 to 9 minutes with `--workers 3`; the browser frame check
about 6 minutes at 1x and 32 minutes at 4x.

**Long jobs:** start them in the background with their output in a file, read code meanwhile, and
wait for them. Do not send your final message while a job you need is still running: once you end,
nobody continues your work.

**Seeds:** tuning seeds 1 to 100 for anything, and your own block for checks that need unused seeds.
Nothing else. Do not use a pursuit start with `heatSetup` or `heats.mjs` unless you set
`pursuit: 'par'`: by default it first races another heat on your seed plus 100000, which is a
held-out number (`startFor` in `scripts/relate/heat-runner.mjs`) **(claim)**. A mass start, the
default, does not. Typing a held-out number into a plan that a checker must refuse is fine. Racing it
is not.

**A comparison with tree learning on and off (claim, check the usage text at the top of the file):**

```sh
node scripts/relate/compare.mjs --courses rising-wolf --seed-start <first> --seeds <n> \
  --rules 2 --fps unpaced --ablate trunks --workers 3 \
  --save-baseline <scratch>/rw-r2-unpaced.json --json > <scratch>/rw-r2-unpaced-report.json
```

- With no `--candidate` flag the `mind` column is meant to be the mind the game opens. The arm
  `trunks` is meant to be that mind with tree learning off (`knows: 'none'`), and `placebo` the same
  mind with other random draws, which shows what chance alone changes.
- At `53fa118` the tool refused `--ablate trunks` without `--candidate on`, and its `--candidate on`
  comparisons were mislabelled. If the commit you review still refuses it, that is a finding (the
  tool cannot race the registered comparison). Then race the arm with your own script, below.
- One call races one rule set at one pacing, on one or more courses (`--courses a,b`). `--rules` takes
  2 or 3, `--fps` takes `unpaced`, `60` or `30`, and `--ablate trunks,placebo` races both arms.
- In the saved file, `baseline` is a list with one entry for each course, in the order of `--courses`.
  Each entry lists one row a seed, with the keys `seed`, `v2`, `mind` and one key for each arm.
  **`v2` is the control under either rule set.** Rows hold totals (`falls`, `treeFalls`,
  `overtakesPerKm`, `meanFinish`), not events. `finishes` holds each rider's finish time by rider id,
  from which you can work out places in a mass start **(claim)**.

**Your own script,** when you need a heat's events. Save it outside the checkout, import by absolute
path, and import `minds-runner.mjs` before anything of `src/relate/`. Pass `fps` as the string `'30'`
or `'60'`: the number 30 would silently race at 60. The author of this brief has not run it:

```js
// node own.mjs <absolute path of the checkout>
const root = 'file://' + process.argv[2] + '/'
const { courseWorld, mindEngine, runMindHeat } = await import(root + 'scripts/relate/minds-runner.mjs')
const { grid, heatSetup, runHeat } = await import(root + 'scripts/relate/heat-runner.mjs')
const { makeCourse } = await import(root + 'src/geo.js')

const course = makeCourse(grid, 'rising-wolf')
const engine = await mindEngine({ worker: true })
const world = await courseWorld(engine, course)
const base = { seed: 1, riders: 8, rules: '3', difficulty: 'normal' }

async function mind(options = {}, fps = 'unpaced') {
  const setup = heatSetup(course, { ...base, policy: 'mind' })
  const entries = setup.make()
  const { heat } = await runMindHeat(course, entries, {
    seed: base.seed, rules: base.rules, start: setup.start, fps, engine, world,
    lines: setup.lines, brains: entries.brains, ...setup.options, ...options,
  })
  return heat                                     // heat.events, heat.intents, heat.riders
}
function control() {
  const setup = heatSetup(course, { ...base, policy: 'v3' })         // 'v2' under rules '2'
  return runHeat(course, setup.make(), {
    seed: base.seed, rules: base.rules, start: setup.start, ...setup.options,
  }).heat
}
const on = await mind()
const off = await mind({ knows: 'none' })         // tree learning off
const falls = (h) => h.events.filter((e) => e.kind === 'fall').length
console.log(falls(control()), falls(on), falls(off))
await world.free()
```

**GitHub's results for the commit** (only `gh api` works, not `gh pr` or `gh issue`):

```sh
R=repos/johnymontana/freestyle-biathlon
gh api "$R/actions/runs?head_sha=<commit>&per_page=20" \
  --jq '.workflow_runs[] | [.id,.name,.status,.conclusion] | @tsv'
gh api "$R/actions/runs/<run id>/jobs?per_page=100" --jq '.jobs[] | [.id,.name,.conclusion] | @tsv'
gh api "$R/actions/jobs/<job id>/logs" > <scratch>/job.log      # search it, do not print it whole
```

Pull request jobs that check out without a `ref` build GitHub's merge of the head with `main`, not
the bare head **(claim)**. If a run has not finished, wait for it. If you cannot read a log, say so.

## How to judge

- For each thing in your area that matters, try to make it fail. Change the code in your copy and see
  that a test notices: a test that passes on wrong code is a finding. Feed a tool the input it should
  refuse.
- When a mutation makes no test fail, check first that the changed code really ran.
- Do not invent faults: where a check holds, say so. Do not soften a blocker because the code looks
  careful.

Grades:

- **blocker**: a wrong result; a broken rule from the lists above; a hard mark that cannot be trusted;
  a test that passes on wrong code where a mark or a rule depends on it; a false statement in a guide
  or record about what the code does.
- **should fix**: a real defect that is none of those.
- **note**: worth knowing, no change needed before the merge.

## Your final message

It is read by the orchestrator and handed to the verifier, who has your words and nothing else. So
each finding must stand on its own. Use the sections of `common.md` in this form:

1. **Outcome.** The first line is `Verdict: no blocker` or `Verdict: blockers found`. Then at most six
   plain lines.
2. **What changed.** "Nothing", the commit you reviewed (`git rev-parse HEAD`), and the empty
   `git status --short`.
3. **What I ran.** The commands that matter and what they printed.
4. **Findings.** Most severe first. For each one:
   - **Id** (the letter in your brief and a number) and **grade**;
   - **Where**: file and line at the reviewed commit, or the command;
   - **What is wrong**: one to three plain sentences, with the criterion it breaks;
   - **How I showed it**: the exact command or the exact code change, and the output that shows it.
     Someone with only this text and a checkout must be able to repeat it, so put a short script in
     full;
   - **What would settle it**: the change you ask for, or the evidence that would show you wrong.

   Then **Checks that held**: at most eight, one line each. If there are no findings, say so.
5. **Not verified.** Everything in your brief that you did not check, or checked only partly.
6. **For the orchestrator.** Readings you had to choose, and anything another area should look at.

If the message grows past the length `common.md` gives, shorten sections 3 and 6 first, never the
evidence of a finding.
