# Job: try to refute an experiment before a design rests on it (skeptic)

Read `common.md` first, then this file, then the files your prompt names. You are a **skeptic**. You
did not run the experiment. Its author reports what should be built, and the orchestrator will build
it, or ask the maintainer about it, on the strength of that report. Your job is to break the report
if it can be broken, and to say plainly which parts stand.

**Your prompt gives you:**

- the experiment's own brief, a file beside this one (for example `ties-p0.md` or `paddock-p0.md`);
- the experimenter's report, beside it as `<job>-report.md` (for example `ties-p0-report.md`);
- the branch and commit with the experiment's tools and any saved results, called **HEAD** here;
- a **verification block**: seed numbers nobody has raced, for you alone.

Read files of the briefs branch with `git fetch origin claude/relate-briefs`, then
`git show FETCH_HEAD:<file>`.

If something is missing, carry on and say so. Without a report in either place, stop: there is nothing
to test. Without a block, race no fresh seed; then no claim about an effect can get better than "holds
with a caveat".

**You push nothing and post nothing**, not even to the branch your session was given. This replaces what
`common.md` says about committing and pushing.

## Words

- **The control**: the riders with a frozen rule policy and no mind, v2 under rules 2 and v3 under
  rules 3. In the rows `compare.mjs` saves, its key is `v2` under both rule sets.
- **The mind**: the default mind of the checkout, a private Relate graph for each rider. It goes round
  trees it struck or saw struck in this heat.
- **An arm**: one version of the field, for instance the mind plus one new rule. **On** has the
  feature, **off** is the same field without it. **The reference** is the arm the others are compared
  with. It is not always the control.
- **A cell**: one course under one rule set at one pacing.
- **Pacing**: `unpaced` answers every turn of a mind at once. `30` lets minds work only at 30 drawn
  frames a second. At `53fa118`, `60` races exactly as `unpaced`. No pacing charges the time a real
  device needs, so nothing here is evidence about a slow device.
- **A stand-in**: a plain JavaScript model of a graph feature, raced to see whether the feature could
  matter before the graph is built (`scripts/relate/stand-in.mjs` is the one for learned trees).
- **A ceiling**: an arm given more than a real rider could have, to show the most a feature could win.
- **Tuning seeds**: 1 to 100. The experiment used them, and chose its best arm on them.
- **The fork trap**: a fault in the baked line of some courses. Inside a shortcut the line runs 2.0 m
  off the middle, and past 2.2 m a rider loses balance. Riders fall there again and again, with or
  without minds. It is fixed separately (decision 19 in issue #430).

## Set up

```sh
git fetch origin '+refs/heads/<branch>:refs/remotes/origin/<branch>' \
  '+refs/heads/claude/relate-decisions:refs/remotes/origin/claude/relate-decisions'
git checkout --detach <HEAD>
git remote set-url --push origin no-push          # nothing can be pushed by accident
git merge-base HEAD origin/claude/relate-decisions
pnpm install --frozen-lockfile
```

- **BASE** is the commit the experiment started from. The report names it; the merge base above should
  agree. If the clone is too shallow, run `git fetch --unshallow origin` first. If the merge base is
  HEAD itself, the branch has been merged since: use the report's BASE.
- Change no tracked file here. `git status --short` must be empty at the end; show it.
- Changes to code go into copies outside the checkout: `git worktree add --detach <scratch>/mut <HEAD>`,
  then `pnpm install --frozen-lockfile` there. Make one at BASE too. Remove them when you finish.

For races of your own you need a short script. `review-common.md`, beside this file, has one under "Your
own script": it races one heat of the control and one of the mind and returns the events. Use only that
part and its notes on the saved rows; the rest is for reviewers of another job. An arm that is an option
of `runMindHeat` goes into the options of its `mind()`; take the exact option from the experiment's tool.
If the tool exports a function that races one heat, call that instead. Your script uses one core: for
many heats start three copies, each with a third of the seeds.

**Seeds.** Your block for fresh evidence; 1 to 100 for repeating the experiment's own heats and for
looking at single heats. Nothing else, and never 100001 or above. A pursuit start breaks this by itself:
with `start: 'pursuit'` or `format: 'pursuit'`, `heatSetup` first races a heat at your seed plus 100000
unless you pass `pursuit: 'par'`. A mass start, the default, does not. If the experiment's tool refuses
seeds above 100, or always starts at 1, change that in a scratch copy and say so: this brief allows you
your block.

## Step 1. Write the claims down first

Read the experiment's brief and its report. List **at most six claims**: those that would change what
gets built or what the maintainer is asked. Usually they are:

- "arm X does something a player would notice" (the reason to build it);
- "it does not cost falls or overtakes" (the hard marks);
- "Y does nothing, so do not build it" (a null result closes a door, so it needs as much proof);
- "it matters *who* is told or spared, not only how many" (the reason to use a graph's ties);
- "it survives at 30", and any figure that sits close to a bar.

Before you measure anything, write for each claim:

1. the exact figure, with its seeds, rules, pacing and reference;
2. **what result would refute it**: for an effect, a size or a sign; for a null, the smallest effect
   that would have changed the decision;
3. which heats you will race for it, how many, and how you will compute the figure.

Put this in a scratch file with the time, and copy it into your report. If you change the plan after
seeing a result, say what and why.

## Step 2. Does the tool do what the report says?

Do this before you race. A fault here can overturn a claim with no racing at all. Read
`git diff BASE...HEAD` completely, and the unchanged functions it calls.

**The default is untouched.**

- `git diff --stat BASE...HEAD`: what does the experiment's brief allow to change? Anything under
  `src/`, a baked line, a golden file or a default of an existing script is a finding.
- The control and the default mind must race as before. Run the same command in the copy at BASE and in
  the checkout at HEAD, for rules 2 and 3, `unpaced` and `30`:

  ```sh
  node scripts/relate/compare.mjs --courses rising-wolf,garden-wall --seeds 3 --rules 2 --fps 30 \
    --workers 3 --save-baseline <scratch>/base-2-30.json --json > /dev/null
  ```

  Then compare the rows. (The `key` in the file changes with any edited script; leave it out.)

  ```sh
  node -e 'const [a, b] = process.argv.slice(1).map((f) =>
    JSON.parse(require("fs").readFileSync(f)).baseline.flat())
  const eq = require("util").isDeepStrictEqual
  for (const k of ["v2", "mind"])
    console.log(k, a.filter((r, i) => r.seed === b[i].seed && eq(r[k], b[i][k])).length, "of", a.length)' \
    <scratch>/base-2-30.json <scratch>/head-2-30.json
  ```

  All 6 heats must be equal, in each of the four pairs of files: heats repeat exactly from their seed,
  and no measured time enters them. If only a field that the experiment added differs, leave it out and
  say so.
- With its option left out or null, the experiment's own runner must give the control's heat (or the
  default mind's), event for event. If the experiment has a test for this, run it. Then alter one
  choice in a scratch copy and see that the test fails.

**Each arm does what its name says, and nothing else.** For every arm behind a claim:

- **Read what it may use.** A rider sees others up to 80 m ahead and 20 m behind, on its own piece of
  snow (`VIEW` in `src/rivals/perceive.js`). Look for reads of far-off riders, of `heat.events` beyond
  that view, of the course's list of trees, of the future, or of another rider's store. An arm that
  uses them is a ceiling, whatever the report calls it.
- **Look at the ceiling arm.** What is it given that a real rider could never have: no delay, everyone
  told, knowledge the tool took from the event list? How many things differ between it and the arm
  below it? If two differ, the step between them cannot be credited to one.
- **The first difference test.** Take three seeds on which the arm acted. Compare the on heat with the
  off heat, event by event. They must be the same up to the arm's first action, and the first
  difference should concern the rider that acted or one it met. A difference before that is a leak.
- **The off arm is off, and only where it should be.** Log every action of the arm with rider and tick
  (in a scratch copy, if the tool keeps no such log). With the arm off there must be none. In a split field (half the riders on, half off, then swapped)
  there must be none by a rider of the off half, and the two heats must hold opposite halves
  (`gridHalves` in `scripts/relate/split-field.mjs`).
- **Pairing.** On and off use the same seeds, course, rules, pacing, difficulty and number of riders,
  and the same scripted player if there is one. No seed is missing, doubled or dropped without a word.
- **The arm draws nothing** from `rider.random`. One extra draw changes the rest of the heat by chance.
- **A shuffled arm really shuffles.** Print its pairs for 20 seeds. `randomFrom(seed)` starts at 0.236
  for seed 1 and at 0.275 for seed 100, so a shuffle seeded with the bare heat seed barely varies.
- **The start.** `compare.mjs` races mass starts only. If the feature depends on who is near whom, a
  claim about "the game" or the Circuit reaches further than the data.

At `53fa118`, `compare.mjs --candidate on` mislabels its arms. If the experiment used it at a commit
without a fix, every figure from it needs your own heats.

## Step 3. Work the numbers out twice

**Write your own analysis code before you open the experimenter's.** Do not use the repository's
tools for it either. The rules:

- **The heat is the unit.** Riders in one heat are not independent. Work out one figure a seed and
  arm, then the difference on minus off for that seed. For a split field, average the two swapped heats
  of a seed first. To pool cells, average a seed's cells first: 100 seeds in two cells are 100 units,
  never 200.
- **Intervals** are 95%, by bootstrap over seeds: draw the seeds with replacement 20,000 times, take
  the 2.5% and 97.5% points, and start the generator from a fixed number that you state (use 20261223).
  For a ratio, divide the mean of on by the mean of the control inside each draw.
- **Watch for few heats carrying the result.** Drop the one, then the three seeds that help it most.
  Look at the two halves of the seeds apart.

This script does the sums for `compare.mjs` files. It gave the published figure on an older experiment.
Use it to check your own code, or adapt it:

```js
// node own.mjs <on> <off> <measure> <course index> <baseline.json> [more files with the same arms]
import { readFileSync } from 'node:fs'
const [on, off, key, at, ...files] = process.argv.slice(2)
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
let state = 20261223 // a fixed start
const random = () => {
  let t = (state = (state + 0x6d2b79f5) | 0)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const bySeed = new Map() // seed -> its cells, each [on, off]
for (const file of files)
  for (const row of JSON.parse(readFileSync(file)).baseline[Number(at)])
    bySeed.set(row.seed, [...(bySeed.get(row.seed) ?? []), [row[on][key], row[off][key]]])
const units = [...bySeed.values()].map((cells) => [0, 1].map((i) => mean(cells.map((c) => c[i]))))
const figures = (us) => {
  const [a, b] = [0, 1].map((i) => mean(us.map((u) => u[i])))
  return [a - b, a / b]
}
const draws = Array.from({ length: 20000 }, () =>
  figures(units.map(() => units[Math.floor(random() * units.length)])),
)
console.log(units.length, 'seeds; cells a seed:', [...new Set([...bySeed.values()].map((c) => c.length))])
for (const [i, name] of ['difference', 'ratio'].entries()) {
  const xs = draws.map((d) => d[i]).sort((x, y) => x - y)
  console.log(name, ...[figures(units)[i], xs[499], xs[19499]].map((v) => v.toFixed(3)))
}
```

If "cells a seed" prints more than one number, the files do not hold the same seeds: stop and see why.

**Saved rows** of `compare.mjs`: `baseline` has one list a course, in the order of `--courses`. Each
row has `seed`, `v2`, `mind` and one key an arm. Useful fields: `falls`, `treeFalls`,
`repeatTreeFalls`, `overtakesPerKm`, `meanFinish`, `shoves`, `finishes` (time by rider id; places
follow from it in a mass start), and `fallsByCause`, which holds the fall events themselves, with
`rider`, `t`, `d` and `line` (-1 on the piste, else the index of the fork).
A runner of the experiment's own may write another format; its brief or header says which.

### First pass: the experiment's own heats

- **If rows were saved** (on the branch, or as files of a GitHub run named in your prompt:
  `node scripts/relate/fetch-measure.mjs --run <run id> --out <folder outside the checkout>`), work out
  every figure behind your claims from them. A table of results on the branch is not rows: it is part
  of the report, to be tested like it.
- **If they were not**, which is likely, make them again. A heat repeats exactly from its seed and
  commit, so the experimenter's own command at the commit it was raced on must give the same heats. Do
  this for the one cell or pair of cells that decides the main claim, all 100 seeds, or the half (1 to
  50) if the report gives the halves apart.
- A mean that differs from the report by more than rounding is a finding, not noise. Find the cause:
  another commit, other flags, a dropped seed, other pooling. Interval ends may differ a little.

### Second pass: your verification block

Race the deciding cells again, all arms of a claim in one command on the same seeds. This is the only
evidence free of choice: the experiment tried many arms on seeds 1 to 100, so its best arm looks
better there than it is.

**How many seeds.** Half-widths of the interval, worked out from saved rows of an earlier experiment
(`fa322f1`, tuning seeds, 30 frames, tree learning on against off):

| Measure | Heats | 100 seeds | about 50 seeds |
| --- | --- | --- | --- |
| Falls a heat, Rising Wolf | one rule set | 0.5 | 0.7 |
| Falls a heat, Rising Wolf | rules 2 and 3 pooled | 0.33 | 0.47 |
| Falls a heat, Garden Wall | pooled | 0.09 | 0.12 |
| Overtakes a km, Rising Wolf | pooled | 0.55 | 0.8 |
| Falls against the control, as a ratio | one rule set, Rising Wolf / Garden Wall | 0.04 / 0.06 to 0.08 | 0.055 / 0.09 to 0.11 |

They shrink with the square root of the seeds, and an arm that disturbs heats more has wider ones.
Work out before racing whether your seeds can show what you look for. **Twelve seeds show a direction
at most.** For the main claim use the whole block, up to 100 seeds; for others not under 50.

### Reading the result

- **Does the sign hold?** Your fresh interval leaves out zero on the claimed side.
- **Does the size hold?** Their figure lies inside your fresh interval. If a bar matters (1.0 fall, say),
  compare the interval with the bar, not only the mean.
- **"No effect"** needs an interval that leaves out every effect that would matter, on both sides. An
  interval that includes zero and also includes a useful effect means "could not tell". Say which.
- Give the fresh figure first. You may add one over tuning and fresh seeds together, marked as holding
  the seeds the claim was found on.
- Count the report's intervals. About one in 20 leaves out zero by chance alone.

## Step 4. Look for the simpler explanation

Test at least the first three for the main claim. For each, say what you ran and what it showed.

1. **Chance.** How far do the same riders drift apart when only the random draws change?
   - Compare the arm with **the off heat with new draws from the moment the arm first acted.** In a
     script of your own, pass this as `each` to `runHeat` or `runMindHeat`; if you already pass one,
     call both. For each seed take `tick` from the arm's log (60 times its `t`, rounded, if it holds
     seconds), or else from the `t` of the first event that differs. If the arm never acted on a
     seed, change nothing there.

     ```js
     const { randomFrom } = await import(root + 'src/botany.js') // root: file://<checkout>/
     const { riderSeed } = await import(root + 'src/heat.js')
     const redraw = (tick, seed, salt) => (heat) => {
       if (heat.ticks !== tick) return
       for (const r of heat.riders) r.random = randomFrom(riderSeed(seed, r.id + '/redraw/' + salt))
     }
     ```

     Keep `riderSeed`: `randomFrom` gives nearly the same first number for neighbouring seeds, so
     seeds counted up rider by rider would make all riders draw alike.

     A redraw minus the off arm has no cause but chance: give its mean and interval beside the
     claimed effect. Race two or three salts, average them for each seed, and work out the arm minus
     that average as well: it shows whether the off arm was itself lucky. If the effect does not
     stand against it, or single redraws reach the claimed size, the claim is not supported. The
     author of this brief has read the code for this but not raced it: check on one seed that the
     heat is the same before the tick and changes after it. A rider keeps the lane it drew for the
     leg it is on, and graded-range shots have their own streams, which stay.
   - **The `placebo` arm of `compare.mjs` is weak for today's mind.** It changes only the minds' own
     draws. The default mind uses those for what a rider scouted of ice, wells and good lines, and
     hardly acts on that (read in the code at `53fa118`, not raced). So a quiet `placebo` says little
     about how much chance can move.
   - An example of what this catches: on Two Medicine the mind had 47 more falls in 100 heats than the
     control, all in one shortcut. The control had 272 falls there. With only its riders' lanes for the
     last leg drawn anew it had 330 on average.
2. **One course or one rule set carries it.** Give every cell beside the pooled figure. Does the pooled
   effect remain with the strongest course left out? Opposite signs in two cells or two halves of the
   seeds must not hide in a mean. Rules 3 is what the game races.
3. **A fault elsewhere gives the gain.** Above all the fork trap: falls saved inside shortcuts, mostly
   with cause `balance` and by a rider that already fell there, are never the feature's. Work out the
   effect again (a) without falls whose `line` is 0 or more, and (b) without every pair of heats in
   which a rider fell three times or more in one fork, in either arm. A stuck rider is passed by most of
   the field, so overtakes move with it. Marked by such falls: Two Medicine, Bowman Lake, Reynolds
   Creek, Mount Brown, Piegan Shoulder, and at times Numa Woods.
4. **It is gone at 30.** Compare the same arms unpaced and at 30, on the same seeds. Where the arm runs
   without any mind, both pacings are the same heat by construction, and equality proves nothing; the
   claim then needs heats with minds.
5. **A count stands in for an outcome.** Intents, holds, messages, rows, chances and "changed choices"
   are never evidence. Evidence is falls, overtakes, finish time and place, and what a rider visibly did
   on the course: a tree gone round, a pass completed, a rival spared.
6. **Less of something, not the right one.** Would the same number of actions on the wrong riders do as
   well? That is what a sham arm (wrong pairs) or a shuffled arm (names permuted) tests. Check that it
   acts about as often, and compare the gain for each action if it does not.
7. **It moved instead of going away.** A fall, shove or place saved for one rider may be paid by another.
   Look at the riders without the feature. In a whole field the mean place cannot change.

Then ask the lane's one question for yourself, from outcomes only: with the feature off, does a rider
do something different, and would a player or a comparison table notice? Watch three heats event by
event and describe in a line each what a player would have seen.

If the report says the *graph* wins something, check it. A stand-in is a list in JavaScript, so its gain
is evidence for the behaviour, never for a graph. If a fixed rule would do the same, the report must
say so.

## Step 5. The hard marks, for every arm the report recommends

- **Falls a heat at most 1.05 times the control's, and overtakes per kilometre at least 0.95 times**, as
  the ratio of the two means, in every cell the arm was raced in. For an arm raced with a scripted
  player, the control is the same heat with that player.
- Work out both ratios with intervals, from the experiment's rows where you have them and from your
  fresh heats. Name each cell outside a mark, by how much, and whether its interval includes the mark.
  Say how many falls or overtakes decide it: one earlier rule passed its worst cell by less than one
  fall in 100 heats, and its report did not say so.
- At 100 seeds this is a warning and no verdict. By an earlier estimate a mind truly level with the
  control passes every cell only about three times in ten (decision 5). The known case is Garden Wall,
  rules 2, unpaced: the default mind stands at 1.063 [0.991, 1.136] on seeds 1 to 100. An early stand-in
  for it showed the same there, and 0.932 [0.897, 0.967] on 400 fresh seeds. Say whether the arm is
  better or worse than the default mind in the same cell.
- A cell outside on the tuning seeds **and** on yours counts against the claim. A pooled ratio outside a
  mark refutes "keeps both marks".

## Step 6. Verdicts

One for each claim:

| Verdict | When |
| --- | --- |
| **holds** | The tool does what it says, your figure from their heats agrees, and your fresh heats show the claim at the size that matters |
| **holds with a caveat** | It stands in a narrower form. Write that form out: "under rules 3 the gain is 0.6 places, not 0.9"; "for a mass start only" |
| **not supported** | The evidence is too thin to build on: could not tell, a harness fault you cannot size, chance as large as the effect |
| **refuted** | A measurement, or a line of code, shows it false. Give it |

**When in doubt, "not supported".** Do not wave a claim through because the report reads well, and do not
invent a fault: where a check holds, say so. If you could not test a claim, write "not checked" and why.
Never settle a disagreement by racing more seeds until it comes out; race what you planned.

## How much to race, and in what order

You are alone on a machine like a four-core GitHub runner. There, with three workers, a heat with minds
took 1.5 to 3 s of wall time, and 500 heats (half control, half mind) 6 to 9 minutes. Heats without
minds are cheaper. Time ten of each first, and plan from that. **Two to three hours of racing is
reasonable, about 3,000 heats with minds at most.** Run long jobs in the background with their output in a
file, one at a time, in pieces of under an hour; read code meanwhile. Do not send your final message
while a job you need is running.

Example: control, default mind, reference, best arm, its shuffled twin and the ceiling, on Rising Wolf
at 30, both rule sets, 100 fresh seeds: 1,000 heats with minds, 25 to 50 minutes.

1. The unchanged-default check and the first difference test (minutes).
2. Their main cell again on tuning seeds, if no rows were saved.
3. **The main claim on your block**: at 30, rules 2 and 3, with its reference, the control, and the sham
   or shuffled twin beside it.
4. The redraw check for the main claim.
5. The cell nearest a hard mark, for each recommended arm.
6. The other claims, those that decide a build first.
7. The main claim unpaced; further courses.

If time runs short, cut from the bottom. Cut claims and courses before seeds. List what you cut.

## Traps in the two experiments planned first

If your job is another one, skip this.

**`ties-p0.md`** (rules about named pairs of riders: spare a crew-mate, go for a rival, tow a mate, a
grudge against the player):

- Its runner, read at `cb363c7` (a later commit may differ): `scripts/relate/ties.mjs` exports
  `raceTies(job, watch)`. `job` is `{ course, seed, rules, arm, base, fps, level, swap }`, with any seed;
  `watch.each(heat)` runs after every update, so the redraw goes there. The command line starts at seed 1
  and stops at 100. In a row, `falls` is `{ piste, fork }`, each by cause, `overtakes` is a count (divide by
  `km`), and `riders` holds places and times. The control is arm `none` with base `control`; with base
  `mind`, `none` is the default mind.
- Most of it races "base A": ties laid on the control, without minds. Unpaced and 30 are the same heat
  there. Only "base B" (ties on top of the default mind) says anything about 30.
- A shove spared a mate may hit someone else. Look at all shoves and all falls, not only the mates'.
- The arm `sham` spares other pairs. Its number of spared shoves differs, so compare falls saved for each
  shove spared, with an interval.
- In base B the mind's own answer must be asked for first, always, and kept where it acts. The one
  exception its brief allows is a shove or block of the mind's own, which a truce may replace.
- With a scripted player the heat director already makes rivals block that player. The player arms must
  be compared with the control that has the same player.
- A split field shows what the giver of a truce or tow pays. What the mate gains must be measured apart.
- Contact, not intent, may cause an effect: count bumps and the riders' distance.

**`paddock-p0.md`** (riders tell each other of struck trees):

- The reference is `news-sight` (riders learn only what they see), not the control and not a mind
  without trees. Check that `news-sight` equals the `mind` column in falls, finish times and overtakes in
  about 99 of 100 heats. (Other fields differ, because only a stand-in reports what riders knew.)
- `news-now` is told to all with no delay and also skips the wait of one turn: a ceiling. `news-all` has
  the delay.
- The full tables should be in `scripts/relate/news-results.md` on its branch, as its last commit.
- What the feelings add is `news-mixed` minus `news-near80`, and the best such rule minus its shuffled
  twin. An arm that saves many falls because it tells many riders shows nothing about friends.
- No rider may use news before the delay is over, before the teller's record was written, or after the
  tree. Print the timeline of one told tree and check it tick by tick.
- The report's shares of "trees gone round" compare different sets of passages. They are a description.
- The bar was fixed beforehand: 1.0 fall a heat better than `news-sight`, on Rising Wolf at 30, rule sets
  pooled, interval clear of zero, both halves of the seeds with the same sign, and no cell outside a
  hard mark where `news-sight` is inside. More than a dozen arms were tried on one set of seeds.

## What earlier skeptics found, to show what pays

- An arm called "true prices" still refused the shortcut 43% of the time: the gain belonged to a
  different arm, and the proposed fix had never been measured.
- A win for riders with better knowledge was gone on 30 fresh seeds: 0.00 falls, where the report had
  0.21 fewer.
- "Better knowledge does not change a result" rested on -0.17 s [-0.45, +0.11] over 20 seeds. On 30 fresh
  seeds, on two of the courses, it was -0.63 s [-1.17, -0.10]. The null was "could not tell".
- All heats had a mass start, and the report did not say so. The course where the rule worked is a
  pursuit in the Circuit.
- "Costs no falls" rested on an interval that reached +5.6%.
- A pooled zero hid +0.18 falls in one half of the seeds and -0.28 in the other.
- A report explained a step by timing it had read in older code. The raced commit had changed it.

## Your report

Use the sections of `common.md`, with these inside them. Keep to its length: shorten lists of commands
before evidence.

- **Outcome.** First line: how many claims hold, hold with a caveat, are not supported, are refuted. Then
  what the orchestrator may build on, and what not, in at most four lines.
- **What changed.** "Nothing", with HEAD, BASE and the empty `git status --short`.
- **Verdicts.** A table: claim, verdict, their figure, my figure (from their heats / from fresh seeds),
  command. Every figure with rules, pacing, seeds and interval. Below it, for each claim, what would have
  refuted it as you wrote it in step 1.
- **Harness findings.** Each with file and line at HEAD, what is wrong, which claim it touches, how you
  showed it. Then one line for each check that held.
- **Simpler explanations tested.** One line each: what you ran, what it showed.
- **Hard marks.** Arm, cell, both ratios with intervals, tuning and fresh; the worst cells first.
- **Not checked.** Every claim, arm, course, rule set or pacing you left out, and why.
- **For the orchestrator.** The wording you would accept for each claim that did not hold as written; what
  one further measurement would settle most; your seeds, resamples and generator start.

Seeds you raced are used up. Name exactly which.
