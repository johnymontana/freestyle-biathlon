# Second independent review of pull request #432: what every reviewer must know

Read `common.md` first, then this file, then the brief of your own area (`review2-<area>.md`), then
the first round's report of your area. Where this file differs from `common.md`, this file wins. **Do not
run the command `common.md` gives for issue #430:** the one to use is below.

You are a **reviewer**. You did not write the code. You get the acceptance criteria, the diff and an
earlier independent reviewer's report, but no summary by the people who wrote the code. That is on
purpose: form your own view.

Your prompt gives you two things this file does not hold:

- **the commit named in your prompt**: the head of pull request #432 to review;
- **the seed block named in your prompt**: verification seeds, for checking only. They are yours alone.

A first round read commit `53fa118`. You review the whole pull request as it is now, with most care for
what changed since then: nobody has yet read that as a whole. Seven reviewers each take one area on
their own machine:

| Area | What it covers | First-round report |
| --- | --- | --- |
| `mind` | how a rival learns and acts | `review-r1-mind-report.md` |
| `graph` | the rider's private graph, its statements and records | `review-r1-graph-report.md` |
| `compare` | the tools that race one thing against another | `review-r1-tools-report.md`, findings T6 to T13 |
| `judging` | the path from held-out heats to a verdict | `review-r1-tools-report.md`, findings T1 to T6, T11, T13 |
| `tests` | the tests and CI | `review-r1-tests-report.md` |
| `browser` | the web build, size, memory, offline file, guides | `review-r1-browser-report.md` |
| `outcomes` | what the feature does to a race | `review-r1-outcomes-report.md` |

Read outside your area whenever a check needs it. Report on your area, and any blocker you meet
elsewhere.

## Your checkout

```sh
git fetch origin '+refs/heads/main:refs/remotes/origin/main' \
  '+refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs' <commit>
git checkout --detach <commit>
git remote set-url --push origin no-push     # so that nothing can be pushed by accident
git merge-base origin/main HEAD              # must print a commit
pnpm install --frozen-lockfile
git diff --stat origin/main...HEAD           # the pull request
git diff --stat 53fa118..HEAD                # what changed since the first round
git show origin/claude/relate-briefs:review-r1-<area>-report.md     # the table above has the name
```

If `git merge-base` prints nothing, or `git rev-parse --is-shallow-repository` prints `true`, run
`git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'`, then the first two commands
again. The second diff also holds whatever was merged from `main` since; the first does not.

- **You push nothing**, not even to the branch your session was given, and start no workflow.
- **You change no tracked file in this checkout.** `git status --short` must be empty at the end.
- For anything that changes code, make a copy outside the checkout:
  `git worktree add --detach <scratch>/mut <commit>`, then `pnpm install --frozen-lockfile` there.
  Remove it when you finish. Scratch files, logs and results stay outside the checkout too.

## What to read, and what to leave alone

Read the diff for your area, the whole of any file you judge, `AGENTS.md`, the sections "Rider
minds" (with its subsections) and "Frozen rival policies" of `CONTRIBUTING.md`, and the decision
records `docs/adr/ADR/0051.md` to `0055.md` and any record this pull request adds or changes.

Of issue #430 read only the maintainer's decisions, the pass marks and the rules, not the whole body: the
rest reports the authors' progress. This prints the part you need:

```sh
gh api repos/johnymontana/freestyle-biathlon/issues/430 --jq .body |
  awk '/^## Maintainer/{p=1} /^## Work, in order/{p=0} /^## Rules that are easy/{p=1} p'
```

Decisions 5 to 15 and 22 to 24 bear on this pull request. Decisions 17, 18 and 25 change later work and
leave this pull request's marks as registered. Whole sentences in italics there were added by
the authors. What they say was measured, found, done, corrected or filed is a claim, never evidence.

The rules by which held-out seeds will be judged are registered on that issue. Read the copy:
`git show origin/claude/relate-briefs:p1-judging-rules.md`. Its last two sections amend the text above
them. What it says about earlier figures and expected effects is a claim.

Until your findings are written, do **not** read the description, comments or reviews of pull request
#432, the comments on issue #430, any other file of the branch `claude/relate-briefs`, or saved results
of earlier runs (on `claude/relate-exp-*` or any other branch). They hold the authors' own readings. If
your area's brief names an exception, use it for that check only, and last. The description itself is no
area's to review in this round, so do not list it as a gap.

A comment, a commit message, a guide or a test name makes a claim. So does every line in these briefs
marked **(claim)**: it was read at an earlier commit than yours. Check it before you rely on it.

## The project in short

Glacier Rush is a browser ski-racing game (Node, pnpm, Vite, three.js). Its rival riders are frozen
policies (`baseline`, `v2`, `v3` in `src/rivals/policy.js` and what it imports). Behind the URL switch
`?relate=1` each rival also has a "mind": a private in-memory graph in the embedded Relate graph
database, which the rider reads and writes during a heat. In the browser the graphs live in a web
worker, the race worker. A rider takes a **turn** (read the graph, decide, record what it saw) at most
five times a second. The decision is an **intent**, which takes effect twelve race ticks after the turn
began. A **hold** is a decision tied to a place on the course, here "go round this tree". A **tape** is
the stored list of a heat's intents, from which the heat can be raced again without Relate.

The **control** is the frozen policy that a mind is compared with: v2 under rules 2, v3 under rules
3 (the graded shooting range, the game's default). A **silent mind** is one that never says anything.
An **arm** is the mind with one thing changed, raced on the same seeds.

A heat in the Node tools is **unpaced** (every turn is answered at once) or **paced** at 60 or 30
drawn frames a second (the field is called every one or two race ticks).

**The mind the game opens (claim).** `src/main.js` calls `openMinds` of `src/relate/minds.js` and names
no option that steers a rider. What steers is one frozen object there, `MIND`: `map` on, `knows: 'saw'`
(a rider learns of a strike it made or saw), `teach: 'strikes'` (every strike teaches, not only one that
ended in a fall), and `routes`, `payoffs`, `trials`, `hazards` and `veto` off. `compare.mjs` calls this
mind `built`. The mind measured must be the mind the game opens.

## Acceptance: what the pull request must do

The test for all of it is the one in bold in `common.md`: with the feature switched off, does a rider
do something different, and would anyone notice?

1. **Learned trees.** With `?relate=1`, a rider's own graph records each strike on a tree on the piste
   that the rider made or saw, within what a rider can see (`VIEW` in `src/rivals/perceive.js`). On a
   turn the rider asks its graph which struck trees lie ahead, and goes round them. Nothing else on its
   map steers it. A choice made for a place lasts until the rider has passed the place. What a turn
   perceives is usable from the rider's next turn, not the same one. The reason for a choice comes from
   the row returned by the query that walked the graph, not from a template in JavaScript.
2. **Off by default, each behind its own option:** steering by the prices every rider starts with;
   lanes round believed ice and wells; acting on learned payoffs (decision 10); the shortcut trial
   (decision 13, a later pull request); reading a mark left at a struck tree (decision 15). Feelings
   toward rivals and recovery after a fall stay as they were. The ranked payoffs query must exist and
   be tested, and nothing in a race may call it.
3. **One committed record per turn.** Everything a turn writes is one transaction. On a slow device a
   turn's record is either all there or absent, and the counts say which.
4. **Honest tests.** The shortcut timing test has a calibrated limit with measurements behind it. No
   test was skipped, deleted or loosened to get green. CI's required `verify` check must fail unless every
   unit shard passed (decision 24, in the form the authors added to it; treat it as a criterion here).
5. **Tools that cannot mislead.** `compare.mjs` races the control, the mind the game opens, and arms
   that differ from it in one thing. An arm that would switch off nothing, and two arms that race the
   same heats, are refused (`repeat` excepted: it is meant to equal the mind). A report says which mind
   and switches were raced. A test proves that the graph gives the same heat, event for event,
   as a plain JavaScript stand-in for its rows (`scripts/relate/stand-in.mjs`). A comparison on GitHub starts only on seeds its plan may use. A
   registered held-out block is raced once, and the verdict follows the registered rules alone.
6. **In the browser** the mind stays inside the frame budget at normal speed and at four times CPU
   slowdown, memory stays inside its mark, the size budget holds or is refreshed with a stated
   reason, and nothing of Relate is in the offline file `Glacier-Rush.html` or fetched without
   `?relate=1`.
7. **Guides and decision records describe the mind the game races**, the tools as they are, and the
   limits of what was measured. `AGENTS.md` keeps no line on rider minds that this pull request made
   untrue, and its lists of test files name the new ones (decision 23).

## Acceptance: rules that do not bend

All those under "Rules that do not bend" in `common.md`: they are the maintainer's, and each is a
criterion here. Four go further than that list:

- A timing test that fails under load is a failing test: "calibrate it with measurements or move it to
  a serial job."
- Code that a heat reaches uses `src/portable-math.js`, never an approximated native function
  (`AGENTS.md`).
- The rule about named Cypher constants governs the game and the tools. A test may read a graph with its
  own query text, sent through the gateway (decision 22).
- **In this pull request no golden heat, golden trace, baked line or course pack may move.**

## Acceptance: the hard marks, which block a merge

**Falls and overtakes.** Same seeds, eight riders, normal difficulty, the mind against its control.

- 20 judged cells: Logan Pass, Rising Wolf, Lake McDonald, Garden Wall and Numa Woods, each under
  rules 2 and rules 3, each unpaced and at 30 drawn frames, on 400 registered held-out seeds.
- A cell passes when the mind's falls a heat are at most 105% of the control's **and** its overtakes
  per kilometre at least 95%, each as the mind's mean over the control's mean across the cell's heats.
  `scripts/relate/marks.mjs` gives the verdict from those ratios alone. The interval is information.
- At 60 frames the same courses and rules on the first 100 seeds must equal the unpaced heats, heat for
  heat. If one differs there is no verdict, and the 60-frame cells must then be raced on all 400 seeds
  and judged like the others.
- Decision 14: if one or two cells miss, those cells are raced on one more registered block of 400
  fresh seeds and judged on all 800 together. A cell that still misses is a miss. Three or more
  misses are a miss outright, with no second block. Both blocks are reported.

**Learned trees on against off.** The same mind with tree learning switched off, whole field, first 100
of the held-out seeds. It passes when the 95% interval of the paired difference in falls a heat on
Rising Wolf (on minus off, all falls, rules 2 and 3 together, 200 pairs) is wholly below zero, unpaced
and again at 30 frames. The interval is a percentile bootstrap that
resamples the 100 seeds, each with both its pairs, 10,000 times. Two separately written programs compute
it and must agree as the registered rules say. Garden Wall and Numa Woods are printed beside it. All 14
courses are raced on the first 100 seeds at all three pacings and reported; the nine outside the five
above are never judged. Small and absent effects are reported too (decisions 11 and 15).

**The others.**

- A silent mind races exactly as the control, and no golden heat moves.
- At four times CPU slowdown, with the race worker slowed as well: page median under 3.5 ms and 95th
  percentile under 7 ms a frame; late turns under 2% over at least 150 turns; at least 90% of finished
  turns commit all their writes.
- WebAssembly memory grows by less than 20 MiB over one Rising Wolf heat with seven minds, and the CI
  job `mind-memory` is green.

The registered blocks are seeds 1200001 to 1200400 and, for decision 14, 1200401 to 1200800. **No
reviewer races them.** You check the code that will be judged and the tools that will judge it.

## Readings the pull request takes

Where a rule could be read in more than one way, these rulings say how. If one is wrong, or the code
does not follow it, say so with evidence.

- **Sight.** A rider learns by sight only of a strike that was within its view at the tick it happened,
  judged from the rider's own place and line at that tick. The pull request also counts a striker that
  came down in view, at the tick of the fall **(claim)**: the `mind` reviewer judges that.
- **Statement times.** `mind.turnAhead` (the read that returns the struck trees ahead) declares a limit
  of 2 ms. Its 95th percentile and that of `mind.recordStrike` (the write of a strike) must stay under a
  fifth of a calibration unit, a fixed workload timed on the same machine (`tests/timing/record.test.js`).
- **Committed turns.** A turn with nothing to write is left out of the 90% share. A turn that writes only
  an older, waiting record counts as committed. A turn whose decision read failed counts as finished
  and not committed. A missed decision counts with the late ones. A sample said to be at 4x must have
  measured at least 0.85 of that slowdown.
- **What must show a difference.** The mark "every feature shows an on-against-off difference" is judged
  here for learned trees only, on courses with trees on the piste (decisions 10, 11, 13, 15).
- **Pacing.** The paced comparison charges no time for the race worker, so 60 frames is meant to race
  exactly as unpaced, and pacing evidence rests on the 30-frame cells. Until a later pull request changes
  that, the slow-device marks are judged on today's browser test.
- **A second try.** Fresh seeds for code that already had its block are refused, apart from the second
  block of decision 14. The one other way is a register entry that names the earlier block and gives a
  reason, and both are then printed with the result.
- **Held-out seeds in the tools.** Seeds from 500001 up are held out and seeds below never are. The
  runners must refuse one outside the gated workflow. **Your own limit is lower: see "Seeds".**
- **`src/main.js`** keeps one inherited change, where the mind's frame call sits in `stepRace`, and gets
  no other (decision 7).

**Already decided, so not a finding by itself:** the parts listed as off by default being off; courses
staying as they are; no effect where riders strike no tree; and today's 4x browser check running the
Battery saver setting (two turns a second) on a race clock that can fall behind real time (decision 18).
A guide or record that hides or denies one of these limits **is** a finding. The race-quality bands are
only reported and block nothing, so no area races them.

## The first round's findings

Decide each finding of your area's report afresh on your commit, by running something. Report it as
**still holds**, **gone** or **changed**, with the command and the output that decided it. Its line
numbers and commands belong to `53fa118`, so find the place again. A changed line or a new test proves
nothing by itself: repeat what showed the fault, then try a second way to cause it.

Then look for what the changes since broke or left half done, above all where pieces meet: two tools
that must agree, a guide sentence about a tool that changed. Check the guides and decision records of your
area against the code, sentence by sentence where they say what a rider or a tool does.

## What you may run

Run things in full, and timed things with nothing else running. As a rough guide: `pnpm test` takes half
an hour; 500 heats 6 to 9 minutes with `--workers 3`; the browser frame check about 6 minutes at 1x and
over half an hour at 4x. Run long jobs in the background with their output in a file, and wait for them:
once you send your final message, nobody continues your work. Judge a test run by its `# pass` and
`# fail` counts, and never use `--test-force-exit`: it can exit 0 with failing or unrun tests. Rerun a
failed timing test alone before you call it a failure, and report both results.

**If time runs short,** do first the first round's blockers, then the checks a hard mark rests on, then
the rest in the order of your brief. List what you left out under "Not verified".

**Browser runs.** If a run says that the browser's executable does not exist, install the pinned build as
`common.md` says. If that download is refused, link the installed build under the number the error names:

```sh
# in a fresh shell, so that the variable still has the machine's own value
OLD=${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}; mkdir -p <scratch>/linked
for kind in chromium chromium_headless_shell; do
  ln -s "$(ls -d "$OLD/$kind"-* | tail -1)" <scratch>/linked/$kind-<number in the error>
done
export PLAYWRIGHT_BROWSERS_PATH=<scratch>/linked      # for every browser run
```

Always report the browser build you used, and that it was not the pinned one if so. Set
`CHROMIUM_KEEP_GL_SWITCHES=1`: some machines wrap Chromium in a script that otherwise drops the tests'
graphics switches, and such figures cannot be compared.

**Seeds.** Your own block for your evidence, tuning seeds 1 to 100 to reproduce something, nothing else.
**Race no seed of 100001 or above**, whatever a tool allows. A pursuit start in `heats.mjs` or
`heatSetup` first races another heat on your seed plus 100000 unless you set `pursuit: 'par'`
(`startFor` in `scripts/relate/heat-runner.mjs`); a mass start, the default, does not.
`frozen-policies.mjs` does the same in its `golden` set when Logan Pass is among the courses: leave
that set out with `--configs`, as `review2-outcomes.md` shows. If another tool derives such a seed, stop
it and say so. Two exceptions: the repository's own test suite races some such heats without minds (`tests/heat.test.js`,
`tests/golden-heats.test.js`), and you may run it as it stands; and a heat played by hand in the page draws
a random seed, as for any player, which is fine for looking but never a figure. Typing a held-out number
into a plan or a made-up results folder is fine. Racing it is not.

**The tools (claims; each file's header has its usage).** All are in `scripts/relate/`.

| Tool | What it is for |
| --- | --- |
| `compare.mjs` | races control, mind and arms on the same seeds |
| `effects.mjs DIR [--json]` | on minus off for each arm, as information |
| `frozen-policies.mjs --compare <checkout of main> --configs <names> --jobs 4` | the frozen policies against `main`, tick by tick |
| `experiment-plan.mjs --branch <name>` | what a push to an experiment branch would start |
| `fill-plan.mjs first\|second\|sixty <id> …` | writes the plan and register entry of a held-out run; starts nothing |
| `measure-plan.mjs [--before <commit>]` | checks the committed plan and lists its cells |
| `code-key.mjs [--json] [<commit>]` | names the code a run raced |
| `held-out.mjs`, `held-out-blocks.json` | the guard against held-out seeds; the register of blocks |
| `marks.mjs DIR [--sixty DIR] [--second DIR] [--json]` | the falls and overtakes verdict |
| `learning-mark.mjs DIR [--json]` | the on-against-off mark, first computation |
| `paired-check.mjs DIR --from <first seed> [--json]` | the same mark, second computation |

**A comparison with tree learning on and off:**

```sh
node scripts/relate/compare.mjs --courses rising-wolf --seed-start <first> --seeds <n> \
  --rules 2 --fps unpaced --ablate trunks --workers 3 \
  --save-baseline <scratch>/rw-r2-unpaced.json --json > <scratch>/rw-r2-unpaced-report.json
```

- One call races one rule set (`--rules 2` or `3`) at one pacing (`--fps unpaced`, `60` or `30`), on one
  or more courses (`--courses a,b`). **Name the courses:** two of the three defaults have no tree on the
  piste **(claim)**.
- `--ablate a,b` names the arms. An unknown name makes the tool list those it takes, and the header of
  `compare.mjs` says what each is meant to change **(claim)**. `trunks` is meant to be the built mind with
  tree learning off, `placebo` the same mind with other random draws, `repeat` the same mind again. Whether
  an arm changes that and nothing else, and whether one that changes nothing is refused, is for you to
  find out. `--mind present` races an earlier mind, which the game is not meant to use; it takes other names.
- `--candidate on` puts the JavaScript stand-in in the graph's place. The warning about it in `common.md`
  holds until you have seen for yourself what it races.
- The report is JSON. Read its keys, and find out whether they say which control, which mind and which
  switches were raced. In the saved file **(claims)**, `baseline` is a list with one entry for each
  course, in the order of `--courses`; each entry lists one row a seed, with the keys `seed`, `v2`, `mind` and one for each arm.
  **`v2` is the control under either rule set.** Rows hold totals (`falls`, `treeFalls`,
  `overtakesPerKm`, `meanFinish`) and `finishes`, each rider's finish time by rider id, not events.

**Your own script,** when you need a heat's events. Save it outside the checkout and import
`minds-runner.mjs` before anything of `src/relate/`. Pass `fps` as the string `'30'` or `'60'`: the
number 30 would silently race at 60.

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

async function race(policy, options = {}, fps = 'unpaced') {
  const setup = heatSetup(course, { ...base, policy })
  const entries = setup.make()
  const given = { seed: base.seed, rules: base.rules, start: setup.start, ...setup.options }
  if (policy !== 'mind') return runHeat(course, entries, given)
  return runMindHeat(course, entries, {
    ...given, fps, engine, world, lines: setup.lines, brains: entries.brains, ...options,
  })
}
const control = await race('v3')                       // 'v2' under rules '2'
const on = await race('mind')                          // on.field.stats counts its turns
const off = await race('mind', { knows: 'none' })      // tree learning off
const falls = ({ heat }) => heat.events.filter((e) => e.kind === 'fall').length
console.log(falls(control), falls(on), falls(off))     // also heat.intents, heat.riders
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

Some jobs build GitHub's merge of the head with `main`, not the bare head **(claim)**. Wait for a run
that has not finished. If you cannot read a log, say so.

## How to judge

- For each thing in your area that matters, try to make it fail. Change the code in your copy and see
  that a test notices: a test that passes on wrong code is a finding. Feed a tool the input it should
  refuse. When a mutation makes no test fail, check first that the changed code really ran.
- A statement about behaviour without a command and its output is not a finding. Where a check holds, say
  so. Do not soften a blocker because the code looks careful.

Grades:

- **blocker**: a wrong result; a broken rule from the lists above; a hard mark that cannot be trusted;
  a test that passes on wrong code where a mark or a rule depends on it; a false statement in a guide
  or record about what the code does.
- **should fix**: a real defect that is none of those.
- **note**: worth knowing, no change needed before the merge.

## Your final message

A verifier gets your words and nothing else, so each finding must stand on its own. Use the sections of
`common.md` in this form:

1. **Outcome.** The first line is `Verdict: no blocker` or `Verdict: blockers found`. Then at most six
   plain lines.
2. **The first round's findings.** A table: id, the finding in one line, *still holds / gone / changed*,
   the command that decided it and what it printed. One that is not gone also appears under Findings,
   with the grade you give it now.
3. **What changed.** "Nothing", the output of `git rev-parse HEAD` and the empty `git status --short`.
4. **What I ran.** The commands that matter and what they printed.
5. **Findings.** Most severe first. For each one:
   - **Id** and **grade**. The id is your area and a number (`graph-1`), so that it cannot be mistaken
     for a first-round id;
   - **Where**: file and line at the reviewed commit, or the command;
   - **What is wrong**: one to three plain sentences, with the criterion it breaks;
   - **How I showed it**: the exact command, script or code change in full, and the output that shows it,
     so that someone with only this text and a checkout can repeat it;
   - **What would settle it**: the change you ask for, or the evidence that would show you wrong.

   Then **Checks that held**: at most eight, one line each.
6. **Not verified.** Everything in your brief that you did not check, or checked only partly.
7. **For the orchestrator.** Readings you had to choose, and anything another area should look at.

If the message grows past the length `common.md` gives, shorten sections 4 and 7 first, never the
evidence of a finding.
