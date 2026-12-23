# Job: fix the findings of an independent check (fixer)

Read `common.md` first, then this file, then the job brief your prompt names, then the findings. You
are a **fixer**: a builder who continues a branch that somebody else built and a fresh verifier or
reviewer has checked. You start with no knowledge of that work. A second verifier, on another
machine, checks your result afterwards.

The maintainer's rules for this step:

> "Do not argue a finding away; fix it or show evidence it is wrong."
>
> "Never skip, delete or loosen a test to get green."

## 1. What your prompt gives you

- **The job brief**: the file the work was built from, beside this one (for example `trial.md`). It
  says what the piece must do, which files may be edited and what must not change. All of that binds
  you too. Its steps for starting ("create your branch", "check first, before you build") are done. If
  the file named is a reviewer's or verifier's brief (for example `review-common.md`), only its
  acceptance criteria, its rules and its explanations of terms bind you. What it says about pushing
  nothing, changing no file, what not to read, and seeds is for that role, not for you.
- **The findings**: in the prompt, or beside this file as `<job>-findings.md`. Each has an id, a grade
  (**blocker**, **should fix** or **note**), a file and line, the evidence and a suggested fix. If a
  second check has given a finding a verdict or another grade, the later one counts. A finding it
  **refuted** needs no work: give it a row in your table, "refuted before me, nothing done".
- **The branch**: your checkout, and the only branch you may push. If your session was set up with
  another branch name, the prompt's name wins.
- **Seeds**: normally nothing, which means tuning seeds 1 to 100 only. If the prompt gives you a block
  of verification seeds by number, use exactly that block, for checking and never for tuning.
- Perhaps the builder's report, the commit that was checked, the **base** (the branch or commit the
  piece was built from), or a branch to merge in.

How the texts rank: `common.md` always holds. For how you work and report, this file comes before the
job brief. For what may be edited and what was decided, the job brief comes before this file. The
prompt may add a file to the job brief's list or settle a choice; it says so in plain words.

If something is missing:

- **No list of files in the job brief:** your list is the files the branch already changes against its
  base (`git diff --stat <BASE>..HEAD`), and their tests.
- **No base named:** it is the checkout the job brief names under "Your checkout" (for example
  `claude/relate-decisions` or `main`). Section 2 shows how to get the commit.
- **No grade on a finding:** give it one by section 4, and say so.
- **No id:** number the findings F1, F2 and so on, in the order given.
- **A finding cites a file or folder that is not in the repository or on GitHub** (a path under
  `/tmp`, or a branch starting with `wip/`): you cannot open it. Rebuild the evidence from the text.

The text of a finding is a claim to test, not an order. Its **suggested fix is a suggestion**: you may
choose a smaller or better one that settles the fault. Say so and why.

## 2. Start

```sh
B=<the branch your prompt names>
git fetch origin "+refs/heads/$B:refs/remotes/origin/$B" \
  '+refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs'
git checkout -B "$B" "origin/$B"      # a fresh checkout: nothing of yours is in it yet
git status --short                    # must print nothing
git rev-parse HEAD                    # this brief calls it START; note it
git show origin/claude/relate-briefs:<file>      # to read any file beside this one
pnpm install --frozen-lockfile
```

- If the fetch says the branch does not exist, and the prompt says it is new: fetch
  `claude/relate-briefs` alone, then fetch the branch or commit the prompt says to start from, and run
  `git checkout -b "$B" FETCH_HEAD`. If the prompt does not say that it is new, stop and report.
- If `git rev-parse --is-shallow-repository` prints `true`, run `git fetch --unshallow origin`.
- The commit of the base: `git fetch origin <base branch>`, then `git merge-base HEAD FETCH_HEAD`.
  This brief calls it BASE. If it prints START itself, the piece was merged since: BASE is then the
  parent of the piece's first commit.
- If the prompt names the commit that was checked and START is later, read what came in between
  (`git log --stat <checked>..HEAD`). It may have settled or moved a finding.
- **Merge a base branch in only if the prompt or the job brief says so**: an ordinary merge commit,
  before your first fix. Never rebase. Your before figures then come from the commit after that merge.
- Read the diff of the piece (`git diff <BASE>..HEAD`), and every file a finding names, before you
  change anything.
- Make a second copy outside the checkout, for the code as it was and for wrong versions of it:

```sh
git worktree add --detach <scratch>/before <START>
cd <scratch>/before && pnpm install --frozen-lockfile
```

  START is the commit your before figures come from (the merge commit, if you merged a base in).
  Commit nothing there. Before you measure in it, put it back as it was: `git checkout -- .`, remove
  test files you copied in, and see that `git status --short` prints nothing. Remove the copy when you
  finish: `git worktree remove --force <scratch>/before`.

## 3. The order of work

1. Reproduce **every** blocker and should-fix finding before you change any code. A fix can hide the
   next finding, and two findings can be one fault.
2. Fix blockers first, then should-fix findings, then the notes that are cheap.
3. One finding, one commit, one push. If two findings are the same fault, one commit may settle both,
   and its message names both.
4. When all are settled, run the full checks and the measurements (sections 6 and 7) on the final
   head, then write the report.

If you see that you cannot finish, stop at the end of a finding, not in the middle of one, with what is
done pushed and the open ones listed.

### Reproduce first

Run the evidence as the finding gives it: the command, the failing test, or the reading of the code at
the line it names. Write down what you ran and what it printed.

- **Seeds you may not race.** A verifier often shows a fault on verification seeds. Unless your prompt
  gives you that block, do not race it, not even to reproduce. Look for the same fault on tuning seeds,
  or build a small made-up case. If you find it on neither, say so and work from the code.
- **A pursuit start races a held-out seed by itself**: `heatSetup` in `scripts/relate/heat-runner.mjs`
  first races a heat on your seed plus 100000, unless you pass `pursuit: 'par'`. Always pass it
  (`--pursuit par` for `scripts/relate/quality.mjs`). Even then it falls back to that earlier heat for
  a course without a baked lines file, that is, when `parFor(course, rules)` in the same file returns
  null. At `53fa118` all 14 courses have one.
- **The repository's own tests** bring their own seeds. Running them as they are is allowed.
- **A finding you cannot reproduce is not a finding shown wrong.** Look for the reason: another Node
  version, a loaded machine, a commit in between, incomplete evidence. If it still does not show,
  report it as "could not reproduce", with everything you tried, and count it under (c) of section 4.
  If the code at that line is nevertheless wrong by reading, fix it.

## 4. Settle each finding in one of three ways

Every blocker and every should-fix finding ends in exactly one of these. Say which.

- **Blocker**: a wrong result, a broken rule, a false claim, or a test that passes on wrong code where
  a mark or a rule depends on it.
- **Should fix**: a real defect that is none of those.
- **Note**: worth knowing. Fix it when it is cheap and inside your files; otherwise list it with one
  line on why you left it. No note is dropped without a word.

You do not change a grade. If you think one is wrong, treat the finding by the grade it has and say so.

### (a) Fixed

Write the test first. It must **fail before the fix and pass after it**, and you show both runs.

1. Add the test, in a test file your list allows, and run it on the unfixed code. It must fail **for
   the reason the finding gives**: read the assertion message. An import error, a typo or a missing
   option is not that failure.
2. Make the smallest change that removes the cause, not the symptom. Reformat nothing around it.
3. Run the test again, then the test files the change can reach.
4. Commit test and fix together, so that no pushed commit is red by design. The second verifier can
   repeat the failure by copying your test file into a copy of the code as it was.

To run one test: `node --test --test-name-pattern='<part of its name>' tests/<file>.test.js`. Check in
the output that your test really ran. A pattern that matches nothing also ends in green.

Three kinds of finding need another form of the same proof:

- **"No test notices this wrong code."** The code is right and the gap is in the tests, so change only
  the test. Make the wrong version the finding describes in `<scratch>/before`, copy your new test
  there, and show that it fails there and passes on the real code. Make sure that the changed lines
  really ran. Try one or two close variants of the wrong version as well. Commit `50b014b`, in the
  history of `claude/relate-decisions`, is an example: it changes `tests/perceive.test.js` and nothing
  else.
- **A false statement** in a comment, a guide, a test name or an option's help. Correct it to what the
  code does, and show the lines of code or the output it now agrees with. If the false statement
  stands in the builder's report, no commit can fix it: write the corrected sentence in your own report.
- **A fault no test can catch**, such as a cost on a real device. Show the measurement before and
  after, made the same way, and say why there is no test.

**Existing tests.** Never skip, delete or loosen one, and never raise a limit, a budget or a band
unless the job brief allows it with measurements. If your fix makes an existing test fail, first assume
that the fix is wrong. If the test asserts the very fault the finding describes, correct that
assertion, keep every other one, and show old and new side by side in the report. If the test names an
old behaviour that lives on behind an option, keep its assertions and let it name the option. In any
other case leave the test alone and treat the finding as (c).

**A feature that changes nothing.** If the finding says that a feature makes no difference to a race,
more intents, rows or labels do not fix it. Only a difference in falls, overtakes, finish time or
place, or in what a rider visibly did, on the same seeds with the feature on and off, does. If that
needs another design than the job brief allows, it is (c).

### (b) Shown wrong

You hold evidence that the finding is false: a command and its output, or the code that prevents the
fault, with file and line. "It looks right to me", "it is unlikely" and "I could not reproduce it" are
not evidence. Change nothing for it. Give the evidence so that somebody with only your report and a
checkout can repeat it. If part of the finding holds, fix that part and say which part does not.

A decision in issue #430 or in the job brief can also settle a finding: a thing that was decided is not
a fault. Quote the decision and its number.

### (c) Not fixed, because something stands in the way

You could not reproduce it, or the fix needs a file outside your list, would break a rule or a "must
not change" line, reopens a decision, or needs seeds or a machine you do not have. Then stop on
**that finding**, leave the code as it is, and go on with the others. Report exactly what stands in
the way, with the file and the line of the brief, and the smallest change that would settle the
finding, written out line by line where you can. Do not make the change "just this once", and do not
hide the fault behind a workaround.

### What you find on the way

- A fault your own fix brought in is yours: repair it before you go on.
- Any other new fault: describe it in the form of a finding, with evidence, under "New findings". Do
  not fix it, unless a finding you were given cannot be settled without it. Do not go looking for more.

## 5. What must stay as it is

- **The job brief's list of files and its "must not change" list.** A fix that needs a file outside
  the list is reported, not made. Check with `git diff --stat <START>..HEAD` before every push.
- **The frozen policies** `baseline`, `v2` and `v3` (`src/rivals/policy.js`, with the tactics and the
  marksman they use), and every default the job brief does not tell you to change.
- **Golden heats, golden trace, baked lines and packs**, unless the job brief is about moving them:
  `git diff --stat <START>..HEAD -- tests/fixtures src/assets` prints nothing, apart from a new
  fixture that only your own new test reads. Do not run `scripts/relate/golden.mjs --write`,
  `bake.mjs` or `packs.mjs` to make a test pass. If a golden heat moves, your fix reached a race it
  should not have reached. Find out why. If the job brief is about moving them (`forklines.md`, for
  example) and your fix moves them again, refresh them the way that brief says, in a commit of their
  own with the reason, and list what moved.
- **The plans that start comparisons on GitHub**: `scripts/relate/measure-plan.json`,
  `experiment-plan.json` and `held-out-blocks.json` in the same folder. A push that changes one can
  spend held-out seeds.
- **A tuned number.** A fix may make a price, a threshold or a limit correct. It does not search for a
  value that gives nicer figures. If a correct fix makes the feature weaker, report that.
- **What was decided.** The job brief's decisions and those in issue #430 are not reopened.

## 6. Run again everything the fix could have moved

**After each fix, before you push it:** its new test, the test files the change can reach, and
`pnpm format:check`. Those are "your checks" in the sense of `common.md` for a push in between. The
full checks come at the end, and the work is not handed over before them.

**On the final head, with nothing else running:**

```sh
pnpm format:check
pnpm test           # about 16 minutes on a GitHub runner; run it in the background, output to a file
pnpm build
pnpm offline
pnpm size           # when anything under src/ changed
```

- `AGENTS.md` also asks for `pnpm perf` and `pnpm test:e2e` when a change can affect simulation speed or
  start-up, and names focused tests for each part of the code. Follow it for the parts you touched.
- Add the checks the job brief names for its hand-off.
- If the job brief asks for `tests/circuit/memory.test.js` with `--test-isolation=none`: Node 22 may
  refuse that flag. `--experimental-test-isolation=none` is the older name of the same thing.
- If a test fails that your change cannot have touched, run that file alone at your head and in
  `<scratch>/before`, and report both results with their numbers. Do not repair it by loosening it.
- Wait for every job you started before you send your report. Nobody continues it after you.

**The proofs of the job brief.** Go through its list of proofs and ask of each whether your fixes could
have changed its answer. If yes, run it again as the brief says. If no, say so in one line with the
reason. A change to what a rider decides, reads or records usually reaches these: heats
that must equal other heats, the replay from a tape without Relate, and the silent mind against its
control.

## 7. Measurements: before and after, side by side

If a fix can change a figure the piece was judged by, measure it again:

- **The same settings as before**: the same tuning seeds, courses, rule sets, pacings, options and
  script. A new set of seeds would mix the fix with chance. If the old figures came from seeds you may
  not race, measure before and after on tuning seeds, and say that the old figures are not repeated.
- **Both sides raced by you**: the before figures in `<scratch>/before`, the after figures at your
  head. Compare your before figures with those in the builder's report, if you have it. If they differ,
  find out why first.
- **The differences paired by seed, with an interval.** Give the before value, the after value, the
  change with its 95% interval, and the control's value where there is one. (The control is the frozen
  policy the mind is compared with: `v2` under rules 2, `v3` under rules 3.)
- **On against off, when the piece is a feature.** The test of this lane is what a rider does
  differently with the feature switched off. So give that difference before and after your fixes too.

**Which tool.** Use the script or tool the job brief or the finding used. `scripts/relate/compare.mjs`
serves where it can race the piece at all:

- It races the mind with the defaults of `scripts/relate/minds-runner.mjs`, not those of the game. At
  `53fa118` that file sets `trials = false`, so `compare.mjs` never races the shortcut trial: the figures
  would be equal and mean nothing. Then use the job brief's own recipe.
- At `53fa118` it also refuses `--ablate trunks` (the mind with tree learning off) without
  `--candidate on`, and `common.md` forbids that flag there. Then race the off side with `runMindHeat`
  and `knows: 'none'`. `review-common.md`, beside this file, has a script to start from ("Your own
  script"; its author had not run it). Run it over all your seeds and pair the differences by seed.
- For a piece that changes only the control (baked lines, for example), compare the column `v2`.

Race both sides in full. The option `--baseline` cannot help here: it refuses a file saved from other
code. Read the usage text at the top of the tool in your checkout. One call races one rule set at one
pacing, so repeat it for each cell (one course, one rule set, one pacing) you measure:

```sh
# once in <scratch>/before and once in your checkout, with another file name
node scripts/relate/compare.mjs --courses rising-wolf --seeds 100 --rules 2 --fps unpaced --workers 3 \
  --save-baseline <scratch>/before.json --json > <scratch>/before-report.json
```

`--seeds 100` starts at seed 1. The saved file holds, under `baseline`, one list for each course in the
order of `--courses`, with one entry a seed: `v2` is the control under either rule set, `mind` is the
built mind, and each arm of `--ablate` has its own name. This script pairs one column of a file with
one column of another, or of the same file. Save it outside the checkout:

```js
// node pair.mjs <absolute path of a checkout> <first.json> <second.json> [column] [second's column]
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
const [root, first, second, one = 'mind', two = one] = process.argv.slice(2)
const { estimate } = await import('file://' + root + '/scripts/relate/split-field.mjs')
const [a, b] = [first, second].map((f) => JSON.parse(readFileSync(f, 'utf8')).baseline)
const keys = ['falls', 'treeFalls', 'overtakesPerKm', 'meanFinish']
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
const outcome = (h) => [h.finishes, h.winner, h.shortcuts, ...keys.map((k) => h[k])]
if (a.length !== b.length) throw new Error('the courses differ')
a.forEach((rows, i) => {
  if (rows.length !== b[i].length || rows.some((r, j) => r.seed !== b[i][j].seed))
    throw new Error('the seeds differ')
  const pairs = rows.map((r, j) => [r, b[i][j]])
  const moved = (p, q) =>
    pairs.filter(([x, y]) => !isDeepStrictEqual(outcome(x[p]), outcome(y[q]))).length
  console.log(`course ${i + 1}: ${pairs.length} seeds; heats that differ:`, moved(one, two))
  console.log('  control heats that differ:', moved('v2', 'v2'))
  for (const key of keys) {
    const d = estimate(pairs.map(([x, y]) => y[two][key] - x[one][key]))
    const row = {
      first: mean(pairs.map(([x]) => x[one][key])),
      second: mean(pairs.map(([, y]) => y[two][key])),
      control: mean(pairs.map(([, y]) => y.v2[key])),
      change: d.mean,
      interval: d.interval,
    }
    console.log('  ' + key, JSON.stringify(row))
  }
})
```

Before against after: `node pair.mjs <checkout> before.json after.json`. On minus off, in one file with
an arm of `--ablate`: `node pair.mjs <checkout> after.json after.json <arm> mind`. The script
compares finish times, winner, shortcuts, falls and overtakes, not every event. A figure printed as
`null` means that the file lacks that measure.

**"Control heats that differ" must be 0**, unless the job itself changes baked lines, courses or the
race: no fix to a mind can move the frozen policy. If it is not 0, stop and find out what your
change reached. If "heats that differ" is 0 for the mind too, the fix changed no result on these seeds.
That is a result too: say it.

**If a fix changes a measured result, say so plainly at the top of your report**, whichever way it
went, with the old and the new figure. Every report or guide that quotes the old figure is then out of
date: name the places you know of. If the piece now misses a mark it met before, that comes first of all.

## 8. Commits and pushes

- One commit for each finding settled by a change. The message says what was wrong and what changed,
  and ends its first paragraph with the finding's id, for example: "Count a strike that could never be
  written, so that later records get in (finding 2 of the check at 1a2b3c4)".
- **Push after each fixed finding**: `git push -u origin <branch>`. New commits only. Never amend,
  rebase, squash or force-push. If a pushed commit was wrong, repair it with another commit.
- If the push is refused because the branch moved, fetch it and read what came in. Then merge
  `origin/<branch>` with an ordinary merge commit, run the touched tests again, push, and report it.
- If the branch has an open pull request, each push starts its checks on GitHub. That is fine. You post
  nothing there.
- A finding shown wrong, or not fixed, gets no commit.

## 9. What your report must add

Use the sections of `common.md`, with these additions. When space is short, cut sections 3 and 6
before you cut the evidence for a finding.

**1. Outcome.** In this order: any measured result a fix changed, or "no measured result changed" with
how you know; then the counts: given, fixed, shown wrong, not fixed (how many of those you could not
reproduce), notes left; then whether the full checks pass on the final head.

**2. What changed.** The branch, BASE, START and the final head, each commit with its finding, and the
output of `git diff --stat <START>..HEAD`.

**4. Findings and measurements.**

- One table with a row for **every** finding you were given, notes included, in the order given:

| Id | Grade | Reproduced? | What I did |
| --- | --- | --- | --- |
| 1 | blocker | yes, by the finding's command | fixed in `<commit>` |
| 2 | should fix | yes, on tuning seed 14 | not fixed: needs `<file>`, outside the list |
| 3 | should fix | no | evidence it is wrong: `<file>:<line>` |
| 4 | note | read only | left: `<why>` |

- For each fix, a few lines: the cause; the change; the name of the test; the failing run before (the
  assertion message) and the passing run after; what you chose differently from the suggested fix.
- For each finding shown wrong: the command and its output, or the code.
- For each finding not fixed or not reproduced: what stands in the way or what you tried, and the exact
  change that would settle it.
- Existing tests you changed: old and new assertion side by side, and why the new one is not looser.
- The before and after table of every measurement you repeated, with commit, seeds, rules and pacing.
- New findings, if any.

**5. Not verified.** Among the rest: which proofs of the job brief you did not run again, and why.

**6. For the orchestrator.** Among the rest: **what a second verifier should look at first.** Name the
fix you are least sure of, the places the fixes could have broken something, and the cases your new
tests do not cover.

Before you send it, read the findings once more, one by one, and check that each has its row and that
each row says what you really did.
