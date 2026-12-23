# Job: check work 1b, the shortcut trial (verifier)

Read `common.md` first, then `trial.md` beside this file. `trial.md` is the builder's brief: your list
of what must hold, and the explanation of every term used here. You are a **fresh verifier**: you did
not build this, and you report what you find.

- **Your checkout:** branch `claude/relate-trial`. **You push nothing** and change nothing in that
  checkout. Experiments and wrong versions of the code go into scratch clones outside it.
- **BASE** is the commit of `claude/relate-decisions` the builder started from (`53fa118` or later):
  `git fetch origin claude/relate-decisions && git merge-base HEAD FETCH_HEAD`.
  If the clone is too shallow, `git fetch --unshallow` first. If the result is the head of
  `claude/relate-trial` itself, the branch was merged since: BASE is then the parent of the builder's
  first commit.
- **The builder's report** is in your starting message, or beside this file as `trial-report.md`. If it
  is in neither, work from the branch alone and say so. **Do not read it until you have your own view**
  from `trial.md`, the diff (`git diff BASE...HEAD`) and your own runs. Then treat it as a claim and
  check its claims by running something that would fail if they were false.
- If `claude/relate-trial` is not on GitHub or holds no code, the builder may have stopped at a check of
  section 5 of `trial.md`. Then check that reason alone, by running it, and report.

**Seeds: 20961 to 20990 and no others.** They are for checking, never for tuning, and nobody has raced
them. Three exceptions, all on tuning seeds: repeating heats of the builder's proof C (part 2), the
repeated falls (part 4), and the test files, which bring their own seeds. Never race a seed of 100001 or
above: a pursuit start set up by `heatSetup` without `pursuit: 'par'` does so by itself. About 110
heats are enough for the checks below; more do not turn them into a measurement of the marks.

## What this piece claims

With minds on, each rival's own map graph is asked on the loading screen, once for each shortcut that has
an entrance before a jump, whether going through is quicker for that rider. If so, a `MEANS_TO` edge with
the seconds saved is written: its **way**. On the rider's first turn inside the entrance's row, its one
graph read returns that way, and it lines up if the course to the fork's side is clear and a rival is
ahead in view (the rule **chase**). The heats must equal those raced with the plain JavaScript
**stand-in** (`entrances(heat, { chase: true })` in `scripts/relate/stand-in.mjs`), event for event, for
riders with a way.

Its honest limit: a fixed rule for each fork gives the same heats. A report, comment or message that
claims the graph rides better than a rule is a false claim, and a blocker.

These are decided, so they are not findings: the default is on (`trials = true` in `openMinds`) on this
branch only; no trial runs during a race; the trial on the loading screen has no 8 ms limit; nobody lines
up from a mass start on Logan Pass and Rising Wolf; no course is left out or switched off; the changes
under `scripts/`, in the browser and circuit tests, the size budget and the guides are left to the pull
request and only listed. What is a finding: a needed change missing from that list.

## 1. Is it an effect or a label?

Set heats up with the recipe in section 8 of `trial.md`. `runMindHeat` names `trials = false` itself:
**pass `trials: true`, or you race the trial switched off.**

- **On against off.** Default against `trials: false` on Numa Woods, six seeds, rules 2 and 3 (24 heats,
  unpaced). Compare shortcuts taken, finish times and places, paired by seed, with intervals. Count
  outcomes, never ways, rows or bands. If they do not move, it is a label, however many ways are found:
  blocker. Expected from 100 tuning seeds: about 2.3 more shortcuts a heat and a mean finish about 1.1 s
  earlier. Six seeds can show that the effect is there, not its size.
- **Take the graph out.** In a scratch clone, delete the `MEANS_TO` edges after the minds have opened, or
  make `mind.wayIn` return nothing. The heats must equal `trials: false`. If riders still line up, the row
  does not come from the graph: blocker.
- **Put a constant yes in place of the trial.** The heats should be the same wherever the trial said yes.
  That is the honest limit above. Check that code comments and the report say it.
- **Change one price.** In one rider's graph raise the price of the way in, so that the piste wins. Pick a
  rider that lined up. That rider must have no way and stop lining up, and the heat must equal the
  stand-in's with that rider's rows held back. If it still lines up, the comparison decides nothing:
  blocker. (Others may then act differently later in the heat, because the heat itself has changed.)

## 2. Is it what was raced?

- **Your own pairs.** Built against the stand-in, with your own comparison code, not the builder's: every
  event in order with its fields, every finish, every intent; only `fork`, `saves` and `t` in the cause of
  a band may differ. All five raced courses (Numa Woods, Iceberg Lake, Hidden Lake, Logan Pass, Rising
  Wolf), rules 2 and 3, some unpaced and some at 30.
- **A pair in which nobody lined up proves nothing** on the first three courses. For each pair print who
  has a way, who was sent on each side and where. If you meet empty pairs on Iceberg Lake or Hidden Lake,
  take further seeds from your block and say how many were empty.
- **Riders without a way.** Equality is asked only of riders with one, so the stand-in's rows are held back
  from the others. That filter could hide a fault: a trial that never says yes would make every pair equal.
  Write your own filter and list each row held back with that rider's two route weights from its graph.
  Expected: none on Numa Woods and Iceberg Lake; on Hidden Lake's second entrance at most `rider-06`; more
  at Hidden Lake's first, where nobody is sent anyway.
- **Logan Pass and Rising Wolf, mass start:** built, stand-in and `trials: false` all three equal. Check
  the builder's reason in the code: at the first turns no rider is more than 2 m ahead of another.
- **The heats of the experiment.** Repeat at least four of the 12 in the table of proof C, one a course at
  least, and compare with the table (`finishes` too, if you can download the saved heats as `trial.md`,
  section 2, shows; that section also says how each figure is counted and rounded).
- **Three courses nobody had raced:** Many Glacier, Piegan Shoulder, Josephine Bowl. One seed each, rules
  3: built against stand-in, and who was sent. If anybody was, check that the builder's report says so at
  the top.
- **The door and its price.** Work out by hand for one coarse-map and one fine-map rider, on Numa Woods
  and on Logan Pass: the entrance cell is at the take-off; the price is the old crossing's `unit` plus a
  dry flight down the centre lane; the flight is not counted twice; the prices of the other cells in the
  shortcut have not moved.

## 3. Do the rules hold?

- **The trial leaves nothing.** Take a checksum of all nodes and edges before and after a rider's trials:
  only `MEANS_TO` may be new. Make it throw at each step (price, question, write): nothing is written for
  that rider at any fork, the others keep theirs, one warning is printed, and the heat races to its end.
  The statement limit is back afterwards every time, on the page's path and the worker's.
- **Nothing is tried during the race.** List by name every statement a default heat sends after its first
  update. `mind.tryLine`, `mind.wayIn`, `mind.meansTo`, `mind.shortcut` and `map.trialRoute` must not be
  there, nor any `piste` intent.
- **Nothing is known that the rider could not see.** The rows, the view and the gap use only riders in
  the view of `ridersInView()`, at the moment the turn began, also when the read returns later. No mind
  reads another's graph. Nothing new reads the course's list of trees.
- **The worker's door stays narrow.** A message cannot name `mind.wayIn` or `mind.meansTo`, or carry query
  text. `src/relate/trial.js` imports nothing of the game. Cypher stands only as named constants in
  `src/relate/statements/`.
- **The old minds are as they were.** The old mind (`PRESENT` in `tests/present-mind.js`), an outside
  `entry`, and `trials: false` race what they raced at BASE: at least one heat each on a course with an
  entrance, at BASE and at the head, equal in every event. For the old mind compare the statements sent
  while opening as well.
- **The tape.** A default heat in which somebody was sent replays from a file with Relate absent, equal in
  every event. `tapedMinds` needs none of the new modules.
- **A silent mind** still equals its control, `v2` under rules 2 and `v3` under rules 3, on Numa Woods.
- **Untouched files.** `git diff --stat BASE...HEAD` lists only files section 4 of `trial.md` allows. No
  baked line, course, golden file or frozen policy moved. Any edit under `scripts/` breaks the brief.
- **No test loosened.** Read each existing test the diff changes. Tests that now name `trials: false` must
  keep their assertions and have a twin for the default. The old trial's timing limits are unchanged; the
  new trial's own limit rests on figures in its comment.

## 4. The repeated falls in the Numa Woods shortcut

The builder had to find out whether riders that fall again and again there are caught by the **fork trap**
(decision 19, explained under check 4 in `trial.md`): a baked line 2.0 m off the middle of a strip 2.2 m
wide on each side, plus a rider's own wide lane on that side.

- Read the baked offsets yourself in `src/assets/lines/numa-woods.json` for fork index 1 (stations 87 to
  113; `lane` 15 is 2 m to the negative side, 16 the middle), for the `fast`, `safe` and `show` lines.
- Race at least one of the listed cases (tuning seed 81, rules 2, unpaced; or 56, rules 3, at 30) with the
  settings given there. Log, in a scratch clone, which line and lane the rider drew, and where it was at
  each fall. Does it agree with the builder's table and answer?
- Check that no band still steered the rider inside the shortcut. If one did, the builder should have
  stopped: blocker.
- Check that the report does not claim more than it shows. "Caused by the trap" needs a heat in which the
  line was moved in a scratch clone and the falls went; without that it is an inference.

## 5. Do the tests catch wrong code?

Run the builder's two new test files (`tests/trial.test.js`, `tests/mind-trial.test.js`) and every changed
one. Then break a scratch clone, one change at a time, and see whether a test fails:

- judged one turn late; judged on every turn; the margin at 0; the check for a clear way left out;
- the view taken after the read has come back; a missed read taken as an answer;
- `from` moved by a metre; the wrong side; the door at the old gate station; the flight counted twice;
- the trial commits; a way written although the trial said no; the statement limit not put back;
- the rider's second fork never tried; the outside `entry` and the trial both on;
- and at least three of your own that the builder does not list.

A wrong version that matters and passes every test is a finding. Run the tests before you break anything,
so that you know they pass.

## 6. The hand-off checks

With nothing else running: `pnpm format:check`, `pnpm test`, `pnpm build`, `pnpm offline`, `pnpm size`,
and `node --test --experimental-test-isolation=none tests/circuit/memory.test.js` (CI spells the flag `--test-isolation=none`, which Node 22 refuses with "bad option"; the older spelling works on Node 22 and 24). A failure in `pnpm size` or
`tests/distribution.test.js` that comes only from the new names or the growth is expected to be **in the
builder's report** with its figure; if it is not there, that is a finding. For any other failure say
whether BASE fails in the same way.

Read the builder's list of what the pull request still needs, against the list in section 10 of
`trial.md`, and check two or three of its lines by applying them in a scratch clone: above all that, with
`trials = true` in `scripts/relate/minds-runner.mjs`, a headless default heat really runs the trial.

Browser frames are optional. If the builder gives figures, say whether they answer the question that
matters: at 4 times slower, does a rider that is asked at 690 m get across before the jump at 760 m?

## What your report must add

Use the sections of `common.md`, with these changes:

- **Outcome** starts with one word, **pass** or **fail** (fail if there is any blocker), then the head
  commit you checked and BASE, then one line: effect or label, with the figure that shows it.
- **What changed** is "nothing": you push nothing.
- **Findings**: grade each one **blocker** (a wrong result, a broken rule, a false claim), **should fix**,
  or **note**. For each give the file and line, what you ran, what it printed, and the smallest fix. Do
  not invent faults. If there is no blocker, say what you tried that could have found one.
- One line for each of the six parts: held, did not hold, or not checked and why.
- The table of your pairs: course, seed, rules, pacing, riders with a way, sent, rows held back, equal.
- The wrong versions you made and which test caught each.
- The builder's claims you checked, those that did not hold, and those you did not check.
