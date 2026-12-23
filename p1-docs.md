# Job brief: make the guides and the design records of #432 true (docs fixer)

You read `common.md`, then `fix.md`, then this file, then a short starting message. That message names
your checkout, your one branch and any later findings: this brief holds those of the first three of six
reviewers of pull request #432. All are on the branch `claude/relate-briefs`.

- **Checkout:** the first push of `claude/relate-p1-join`. The starting message names the commit. It is
  `53fa118` (head of #432, called BASE here) with four pieces merged: small fixes, the design record
  ADR 0060, piece H (browser checks and guides) and piece G (the comparison tool).
- **Your one branch:** `claude/relate-p1-docs`, new, made from that commit. The pull request's own branch,
  `claude/relate-decisions`, is pushed only by the orchestrator.
- **Job:** #432 is package 1 of issue #430. The guides and records must describe the mind the game
  really races. At BASE they described another one. That is graded a **blocker**.

The lane's one test is in `common.md`: with the feature off, does a rider do something different? For you
it means: never write that a feature does something for a race unless a figure below, or a file in the
checkout, shows it. Counts of intents, holds or labels are never evidence.

**How facts are marked.** Facts here were read in a trial merge of the four pieces, unless marked
**(claim)**: reported by somebody, not checked by me. Your checkout may differ. **Before each edit, search
for the quoted sentence**, by a few words without an apostrophe (the documents use the curly one) and
without a link (it is quoted here as plain text). If it is gone or already right, report that and change
nothing. Line numbers are left out because piece H moved them.

## 1. Words used here

- **Mind:** a rival's private graph and the code that reads it. **Built mind:** the mind with its default
  options, which is what the game races.
- **Control:** the frozen policy a mind is compared with, `v2` under rules 2, `v3` under rules 3.
- **Intent:** a mind's decision, written on the heat's tape. **Hold:** a decision that lasts until a place
  on the course, not for a time. The built mind has one kind: go round a struck tree.
- **Column:** one kind of heat in a comparison. `mind` is the mind as the command's flags set it.
- **Arm:** a further column, the mind with one part changed, asked for with `--ablate`.
- **Split:** one heat in which half the riders have a part and half do not (`--split`).
- **Cell:** one course, one rule set, one pacing. **Unpaced** heats have no drawn frames; `30` and `60`
  model that many drawn frames a second.
- **Stand-in:** plain JavaScript that takes the graph's place, used in earlier experiments
  (`--candidate on`).
- **Turn:** one read of the graph, a decision, then one write. **Record:** what a turn writes.
- **Late:** a decision that arrived after its deadline. **Missed:** a turn whose decision read failed.

## 2. What the built mind does (the truth the documents must match)

The defaults are in `openMinds` (`src/relate/minds.js`), repeated in `scripts/relate/minds-runner.mjs`.
`src/main.js` passes none of these options.

| Option | Default | So a rider by default |
| --- | --- | --- |
| `knows` | `'saw'` | learns of a struck tree from its own strike or one it sees |
| `teach` | `'strikes'` | learns from every strike, not only from falls |
| `routes` | `false` | does not follow the cheapest route on its map |
| `hazards` | `false` | does not take a lane round believed ice or wells |
| `trials`, `veto` | `false` | does not try a shortcut in a transaction, nor refuse one |
| `payoffs` | `false` | records what a tactic earned, but never acts on it |

- **On:** going round learned trees; feelings (block, shove, draft, stand down); recovering from bad
  snow. The first is new in #432.
- **Recorded, but not acted on:** payoff outcomes. Snow beliefs are recorded too. With `routes` and
  `veto` off they no longer change a price on the map. They still count in two places: a rider avoids a
  contest over ice or a well it believes in, and the recovery above.
- **A hold steers.** `holding()` in `src/rivals/minded.js` applies it last, to the steer the frozen policy
  returned, with `heldSteer` and `slewed` from `src/rivals/holds.js`. It acts from 60 m before the tree,
  only if the rider would pass within 1.7 m, aims 2.2 m aside and ends 5 m past the tree. Without a
  hold the steer is unchanged, so a silent mind still races exactly as its control.
- **With the race worker** (the normal case) a turn is one read and then one record: one message, one
  transaction, all or nothing. A record that fails goes with the next turn's. Above three waiting, the
  oldest is dropped and its intent and strikes pass on. The view of the traffic is written only while a
  debug view is attached.
- **Without a worker** the page writes the same record one statement at a time, paced over frames. The
  older rules on pacing, retrying and deferring writes still hold there.

## 3. Files

**You may change only:** `CONTRIBUTING.md`, `docs/gameplay.md`, and files under `docs/adr/`.
`tests/adr.test.js` only if a record's index needs it, and never to loosen it.

**Nothing else**, `README.md` included. `AGENTS.md` only if the starting message quotes the maintainer's
permission. If a true guide would need a code change, report it.

No held-out seed is raced and no workflow started. In a script of your own that calls `heatSetup`,
always pass `pursuit: 'par'`: a pursuit start otherwise races seed plus 100000, a held-out seed
(`fix.md`, section 3). `compare.mjs` has no pursuit start.

**Open pull requests.** #408 and #409 are older drafts of this same lane. Both change `CONTRIBUTING.md` and
`docs/adr/README.md`. They do not stop you (their records numbered 0059 and 0060 are other ones). Any other open pull request that touches one of your files
does: stop on that file and report it. When this was written only #432, #409 and #408 were open.

**Parts of the guide that belong to others:**

- **The measurement workflow.** Everything from "The **Race engine frame measurements** workflow runs
  the full paired matrix" to the heading "Experiment branches" is being rewritten on
  `claude/relate-p1-marks2`. You change there only what requirement D2.4 names.
- **The shard sentence** ("CI shares the uninstrumented files among four runners and coverage among
  nine") is the join fixer's.
- **The shell block under "Experiment branches"** that starts with `sha=$(git rev-parse HEAD)` is read by
  `tests/experiment-plan.test.js`, which takes the first indented `sh` block that starts with `sha=`.
  Leave it, and add no such block before it.

## 4. Requirements

Findings B1 to B8 are the browser reviewer's; T8 the tools reviewer's; M2, M3 the mind reviewer's; H and
G are piece reports. All were made at `53fa118`. Line numbers in them are out of date.

### D1. The guide says what the comparison tool can switch off (B1, T8, M2: blocker)

**The fault.** At `53fa118` the guide told people to run
`--ablate map,payoffs,what-if` and `--split map,knowledge,payoffs,what-if,placebo`, "switching off one
decision at a time". Those parts were already off. The arms raced the default mind against itself:
equal to `mind` in every field on 4 of 4 seeds (B1), and on 2 more (T8) **(claim)**.

Piece G changed the tool, not the guide: it now refuses such arms, so the guide's commands **fail**.
What the tool does at the join (its arm check was called directly, without racing):

| Mind column | `--ablate` accepts | `--split` accepts | Refuses |
| --- | --- | --- | --- |
| `--mind built` (default) | `trunks`, `knows-own`, `knows-down`, `knows-marks`, `teach-falls`, `present`, `repeat`, `placebo` | the same without `present` | `map`, `knowledge`, `payoffs`, `what-if` |
| `--mind present` | `map`, `knowledge`, `payoffs`, `what-if`, `repeat`, `placebo` | the same six | `trunks`, `present`, `knows-*`, `teach-*` |

- `trunks` is the mind with tree learning off (`knows: 'none'`). It is the on/off comparison of package
  1. `knows-own` races the same heats as `trunks`, since a rider never comes back to a tree in a heat.
- `knows-down`, `knows-marks` and `teach-falls` change how a rider learns.
- `present` is the mind from before the learned trees: routes, hazard lanes, trials, refusals and payoffs
  on, tree learning off. As an arm it races beside the built mind. As `--mind present` it is the column.
- `placebo` is the same mind with other random draws. **On the built mind it moves little:** a turn's draw
  is read only when payoffs are on (`src/relate/learn.js`), so only what a rider scouted before the
  start differs. At BASE it changed 2 of 12 Rising Wolf heats (T13) and 0 of 4 (B) **(claim)**.
- `repeat` is the same mind again and must change nothing.
- An arm equal to the column as flagged is refused, for example `knows-saw`, or `trunks` with
  `--knows none`. The refusal reads "would race the same heats twice".
- `learning` needs `--learning on`, which fails in this build.

**What to change** (all in "Rider minds" and "Other measurements of the minds"):

1. A **marked place** holds an HTML comment starting `<!-- Piece G: one short paragraph on the comparison
   tool's arms goes here`. Put the paragraph there: `--mind`, `--knows`, `--teach`, the arms above, and
   that an arm that would switch off nothing is refused. Remove the comment.
2. Add `tests/minds-equal.test.js` to the command that checks the default mind. The comment asks for it.
   It takes about 100 s **(claim)**. It checks that the graph and the stand-in race the same heats, event
   for event.
3. "Add `--ablate map,payoffs,what-if` to race each seed three more times…": lead with commands for the
   built mind. Keep the old arms only as `--mind present --ablate map,knowledge,payoffs,what-if`, and say
   that this measures parts the game does not use.
4. In the same paragraph, `mapLaneChanges` exists only with the `map` arm, so only with
   `--mind present`. The `--baseline FILE --ablate map` example needs another arm (`trunks`) or
   `--mind present` in **both** commands. Drop "The older `--map off` removes the private routes entirely",
   or say that the built mind follows no routes.
5. "Add `--split map,knowledge,payoffs,what-if,placebo`…": built-mind names first. `present` cannot be split.
6. "Add `knowledge` to the ablations to keep public route prices…": only with `--mind present`.
7. "`repeat` races a second all-on arm": it races the `mind` column again.
8. Under "Other measurements": `payoffTacticChanges`, `pisteVetoes` and the sentence on the what-if
   ablation describe parts that are off. Both counts are 0 for the built mind. Say they matter only with
   `--mind present`. "In-heat payoffs remain available in either learning mode": they are recorded, and
   acted on only with `payoffs: true`.
9. "`movesShare` is the fraction of all mind turns that overrode the rule tactic or supplied a different
   lane": true, but `watchMoves` in `scripts/relate/mind-measures.mjs` does not count holds. Going
   round a tree is **not** in this figure. Say so.
10. Mention `--candidate on` at most as the switch that puts the stand-in in the graph's place, as
    earlier experiments did. Do not race it.
11. "Compare `--fps unpaced` with `--fps 60` and `--fps 30`": for the built mind `60` races the same heats
    as `unpaced`, since the page is charged no engine time (issue #430, pass marks; 6 of 6 heats equal
    at BASE **(claim)**). Say so, and that only `30` differs.
12. The passages that call `placebo` the noise floor: add that on the built mind it often changes no
    heat, so it says little about chance.

**Courses matter.** The tool's default courses are Logan Pass, Rising Wolf and Lake McDonald. On Logan
Pass and Lake McDonald no rider can hit a tree on the piste, so there `trunks` and all `knows-*` and
`teach-*` arms equal `mind` even when everything works. The guide must say this, and its examples must
name `--courses rising-wolf` (or `rising-wolf,garden-wall`).

**Fixed means:** every comparison command in these sections runs to the end, and **no printed column
equals another by design**, apart from those the guide itself says are equal (`repeat`, `knows-own` with
`trunks`, 60 with unpaced). Section 5 shows how to prove it.

### D2. No document presents a switched-off part as what a rider does (B2, M2, M3: blocker)

1. **"Rider minds" in the guide.** Piece H rewrote it: three things a mind does, and a table of options. I
   found it true. Compare it with section 2 and report. The old sentences ("Pacing covers the next 200 m
   of the rider's private route…") are gone. One row needs a change: `payoffs` says "Acting on them
   changed no result within a heat". That is too strong. It won no place, but one experiment showed
   fewer overtakes (section 6). Write both.
2. **The paragraph on `routes: true` and `map: 'blind'`** is for a script, not for `compare.mjs`. Check
   that it still says that `routes` is needed.
3. **`docs/gameplay.md`**, the item "With `?relate=1` in the web build, each rival in a heat…". At BASE it
   said a mind may steer round trees and pick "saving boost". Piece H replaced that: a mind can draft or
   block by its feelings, and goes round a tree once it has seen a rider hit it. I found it true. Verify it
   against `feel` and `intentFrom` in `src/relate/think.js` and report. Search the file for other
   sentences about what a rival's mind does in a race.
4. **The sample held-out plan.** It is in the part that belongs to `claude/relate-p1-marks2`. Change two
   things only: `"ablate": ["map", "knowledge", "payoffs", "what-if", "repeat"]` in block `held-out-1`
   becomes `"ablate": ["trunks"]`, and "The first block also races the feature arms:" becomes a sentence
   saying that it also races the mind with tree learning off. `checkPlan` in
   `scripts/relate/measure-plan.mjs` accepts `trunks`. **Never put these examples into
   `measure-plan.json` or `held-out-blocks.json`, not even to try them.** Name this edit in the report: the
   other branch still has `["map"]` there, and whoever merges it must keep `trunks`.

### D3. Learned trees and holds are documented, and the older records point to them (B3, M3: blocker)

ADR 0060 records learned trees, holds and one record per turn. Its links (`REFINES` 0029, 0051 to 0055)
and its row in `docs/adr/README.md` are there. Check them. Then:

1. Its **Evidence** names `tests/mind-trees.test.js` in plain text because the file did not exist on that
   branch. It exists now: make it a link and add it to `governs`. Add `tests/minds-equal.test.js` to both.
2. The `payoffs` row says "No effect within one heat": correct as in D2.1.
3. "A strike is passed on at most twelve times…" and "A rider whose records fail for sixteen turns running
   forgets the strikes in the first of them" describe a limit named `HAND_ONS`. **It is not in your
   checkout**: it is a fix of the mind's own piece, merged later. Run `git grep HAND_ONS src`. If it
   prints nothing, leave both sentences, and report that they are true only once that fix is merged.
   Write no number for it in the guide.
4. Optional: "A plain list for each rider would steer as well" may add that, with places rounded alike, the
   list and the graph race the same heats event for event (`tests/minds-equal.test.js`). That list is the
   one piece G corrected, not the one the experiments raced: hence 794 of 800 there. Keep the two apart.

ADR 0060 is new and `proposed`, so you may edit its text. Leave `status` alone.

### D4. Dated notes in the older records (B2, B3, M3: blocker)

`AGENTS.md` says of the records: "Preserve earlier notes and only update their decision status after
maintainer review." So **do not rewrite an older record**. Add a section `## Notes` at the end of each,
with one bullet dated with the day you write it, in the form `docs/adr/ADR/0050.md` already uses
(`- 2026-12-23 (#432): …`). In each bullet:

- say plainly which sentence of the record no longer holds, or holds only behind an option;
- say what is true now, in one or two sentences, and why, with the source from section 6;
- link `[ADR 0060](0060.md)`, and say which of the record's rules still hold.

Do not change the front matter. `availability: implemented` stays right: the code is in the tree and
tested. 0060 already carries the typed links. Pull request #432 itself edited the text of 0053, 0054 and
0055 against `main` before you: neither undo that nor extend it.

| Record | Sentence at fault | What the note says |
| --- | --- | --- |
| 0051 | "**A mind names a tactic; it never steers.**" and "a mind cannot give a rider an input v2 could not" | A hold is the one exception: applied last, to the steer the policy returned (section 2). Without a hold the steer is unchanged. |
| 0051 | the reasons "(`rule`, `recover`, `hazard`, `grudge`, `respect`)" | `REASONS` in `src/rivals/intent.js` also has `map`, `payoff`, `piste` and `held`. |
| 0051 | "then writes perception, reads the decision and writes the intent", "a turn spans about four frames", "about one engine call" a frame | With the worker a turn is one read, then one record, and its calls do not wait for a drawn frame. The old pacing holds only without a worker. |
| 0053 | "Pace the remaining writes across frames", "If a write times out again it can resume once in the rider's next slot. Keep successful writes…" | With the worker one record, all or nothing. A failed one goes with the next turn's. The old text holds without a worker. |
| 0054 | "Once a second on the piste, plan across the next 200 m using Dijkstra's algorithm" | Off by default (`routes: true` turns it on), and so are price changes from beliefs. |
| 0054 | "In a wake from two to eight metres…" and "Within a single heat, require three shoves…" | Choosing by payoffs is off (`payoffs: true`). The paragraph before them, on recording outcomes, still holds. |
| 0054 | "send only the changed fields on each nearby rider link", "If a belief has committed, keep its outstanding price…", "If all attempts at recording the current traffic time out…" | With the worker a belief and its price are in one record. Traffic is written only while a debug view is attached. |
| 0055 | "Complete at most one trial per rider and shortcut…", "If the piste wins, a `piste` veto withdraws permission…" | Both off (`trials`, `veto`). The trial gets a pull request of its own after #432 and will stop refusing shortcuts (decisions 12 and 13). |
| 0057 | "The shortcut trial still uses the centre line…", "The trial also checks…" | One sentence: the trial that reads these warnings is off by default. (Same fault as B2, found by the brief's writer. Leave it out if you find a reader that is on, and say so.) |

What stays, for the bullets: 0051's turn order, fixed lag and fallback to the rule; 0053's deciding
before writing, single snapshot and twelve ticks; 0054's and 0055's mechanisms, behind their options.

### D5. The limits of the browser check at 4x (B4: should fix; ruling H4)

The guide says that at a page slowed 4 times at least 90% of the turns with something to record must
commit, and under 2% of decisions may be late. It leaves out what that check can and cannot show. Add
in a few sentences:

- It runs in **Battery saver**: the test sets `quality: 0`, `adaptive: false`. There a rider may start two
  turns a second. Every other graphics setting allows five (`rateFor` in `src/relate/scheduler.js`).
- **The race clock falls far behind real time.** On GitHub 60 s of race took 963 s, loading included. That is
  about ten drawn frames for each race second, and about 1.5 s of real time a frame. A worker then has
  far more real time to answer than on a phone, so the check **can understate late turns**.
- Say that a page running at real speed is planned for judging this (decision 18, work 2). Do not
  describe it as existing.
- **Never a bare "100%".** Write: 490 of 490 turns that had something to write committed all of it; 179
  finished turns had nothing to write; no record failed. That is GitHub's run of `53fa118`.

Name the commit beside each measured figure.

### D6. Numbers that are out of date, and the test's address (B8: note; H6)

1. **Memory.** The guide says "Healthy runs moved by at most 6,264 bytes in the first few repeats and 100
   after that" and "(59 KB measured)". On GitHub at `53fa118` (Node 24) the first repeated heat left 2,112 bytes more than the same heat a pass earlier, and no later
   one more than 800. The
   limit is 16 KiB. With the course closed 54,888 bytes stayed in use with belief history on and 46,528
   with it off. The limit is 128 KiB. Replace the figures and name the commit. The next sentence (a leak that
   left 63 KB) is unchecked: leave it and list it.
2. **The address.** The guide gives `?relate=1&rivals=7&run=13&perf=1`. Piece H's test opens the page with
   `&capture=1` as well. Check in `tests/browser/frame-budget.spec.js` and copy what it opens.

### D7. One sentence to look at

"Use 1–100 as the reference and reserve a separate 100 seeds until decisions are frozen" (the paragraph
on `compare.mjs`) does not fit what follows: marks are judged on 400 held-out seeds, registered by a plan.
Shorten it to: use seeds 1 to 100, and see the measurement workflow below for held-out seeds.

## 5. How to prove a guide true

`fix.md` section 4 (a) asks for a failing test. For a false sentence it accepts another proof: show the
code or the output the new sentence agrees with. Do this for every sentence you write.

**Commands.** Run every command in the paragraphs you change, at the smallest size: `--seeds 2`,
`--courses rising-wolf`, whatever count the guide gives. A mind heat takes about 8 s of processor time, one
Rising Wolf seed with control and mind about 21 s **(claim)**: some 80 heats, or 15 minutes of
processor time, in all. The memory test takes about three minutes: run it as the guide gives it.

**Do not run**, but compare with the code and list as not run: the browser commands (`pnpm test:browser`,
`test:frames`) and every command of the measurement workflow and "Experiment branches"
(`measure-plan.mjs`, `fetch-measure.mjs`, `marks.mjs`, any push they describe).

**Columns that are equal by design.** Save this outside the checkout. It compares outcomes, not labels:

```js
// node columns.mjs <report.json> <baseline.json>
import { readFileSync } from 'node:fs'
const [report, saved] = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')))
const KEYS = ['finishes', 'winner', 'shortcuts', 'falls', 'treeFalls', 'overtakesPerKm']
const outcome = (h) => JSON.stringify(KEYS.map((k) => h[k]))
saved.baseline.forEach((rows, i) => {
  const { course, split = {} } = report.report[i]
  const columns = Object.keys(rows[0]).filter((k) => !['seed', 'split'].includes(k))
  for (const [n, a] of columns.entries())
    for (const b of columns.slice(n + 1)) {
      const differ = rows.filter((r) => outcome(r[a]) !== outcome(r[b])).length
      console.log(course, a, b, differ ? `differ on ${differ} of ${rows.length} seeds` : 'EQUAL')
    }
  for (const [name, { seeds }] of Object.entries(split)) {
    const differ = seeds.filter((s) => Object.values(s.difference).some((v) => v)).length
    console.log(course, 'split', name, differ ? `differs on ${differ} of ${seeds.length} seeds` : 'EQUAL')
  }
})
```

```sh
mkdir -p <scratch>/c
node scripts/relate/compare.mjs --courses rising-wolf --seeds 2 --rules 2 --ablate trunks,knows-marks,teach-falls \
  --workers 2 --save-baseline <scratch>/c/baseline.json --json > <scratch>/c/report.json
node <scratch>/columns.mjs <scratch>/c/report.json <scratch>/c/baseline.json
```

With these file names `node scripts/relate/effects.mjs <scratch>/c`, which the guide also gives, can read the
folder. A command with `--baseline` saves no file: read its printed differences instead.

The script was tried on saved files of earlier experiments, not on output of the merged tool. Expect:

- In those stand-in heats (rules 2, unpaced, seeds 1 to 50, Rising Wolf) learning from falls and learning
  from strikes gave different heats on 18 of 50 seeds, seed 2 among them. The other pairs above differed
  on 49 or 50.
- On Garden Wall seeds 1 and 2 **every** arm was equal: few riders hit a tree there. Not a fault.
- If a pair is equal on two Rising Wolf seeds, race seeds 1 to 10 and give the number that differ. Equal on
  all ten: find out why before you keep the command in the guide.
- `knows-own` against `trunks`, and `repeat` against `mind`, are equal by design. If the guide names
  `knows-own`, it says so. `placebo` against `mind` may be equal on all ten seeds: report the number.

**Figures.** Copy each from section 6 or from a file in the checkout, never from memory, with its source
beside it (commit or run, courses, rules, pacing, seeds). **A sentence you cannot check is left out and
listed in your report.**

**Links and records.** `node --test tests/adr.test.js` must pass: it checks front matter, index rows, that
typed links also stand in the text, that `governs` paths exist, and local links in the guides. It passed
on my trial merge (2 of 2). `pnpm format:check` does not read Markdown, so do not reformat a file.
The read-only `relate` queries `AGENTS.md` asks for: skip them if the tool is not installed, and say so.

## 6. Figures you may use, with their sources

- **4x frames:** GitHub run 51356130541, job `measure (4)`, commit `53fa118`, two samples of 60 s of race on
  Rising Wolf. Page time a frame: median 0.6 ms, 95th percentile 3.4 ms. 669 turns finished, 0 late, 0
  missed; 490 of 490 with something to write committed; 179 had nothing to write; 0 records failed. First
  sample: 60.1 s of race, 619 drawn frames, 963 s of real time with loading (from the log's times).
- **Memory:** GitHub run 51356130572, job `mind-memory`, commit `53fa118`. Figures in D6.
- **Tree falls a heat in the control** (decision 11, tuning seeds 1 to 100): Rising Wolf about 10, Garden Wall
  1.5, Numa Woods 0.03, Logan Pass and Lake McDonald none. Seven of the 14 courses have no tree a rider can
  hit (ADR 0060 names them).
- **Tree learning, on against off:** Rising Wolf 1.12 falls saved a heat [0.81, 1.45], stand-in, tuning seeds,
  30 frames, rules 2 and 3 averaged (`exp-holds-2`, run 51300559795). In `exp-built-0` (run 51357337354)
  794 of 800 heats of the built graph had the same falls, overtakes and mean finish as the stand-in.
  Quote these only as stand-in figures. **The built graph's own figures belong in #432, not in a guide.**
- **Routes:** 2.2 to 2.9 fewer falls a heat on Rising Wolf at 30 frames, from the prices every rider starts with. The
  learned share was 1% [-15%, 15%] (`exp-arms-1`, run 51236797490, 100 tuning seeds).
- **Hazard lanes**, Rising Wolf: falls +0.11 a heat [-0.21, +0.43], overtakes -0.20 [-0.88, +0.45]
  (`exp-attrib-1`, run 51278280683). Say "nothing measurable", not "no effect".
- **Shortcut refusals**, Garden Wall: with the trial off the mind finished 2.27 s sooner, which only made it
  level with the control (+0.12 s [-0.54, 0.78]); 30 verification seeds, rules 3, unpaced.
- **Payoffs:** 0.00 places [-0.07, +0.06] over 400 paired heats, rules 3, unpaced, raced in JavaScript without
  Relate. And 0.45 fewer overtakes a kilometre [-0.70, -0.21] over 20 cells of tuning seeds
  (`exp-holds-1`, run 51278278911). Decision 10 keeps payoffs off until work 6 tests a table that lasts
  across heats.

## 7. Order of work, commits and checks

1. Start as in `fix.md` section 2, from the join commit (START). You need no second copy of the code.
2. For each of D1 to D7, first check whether the fault is still there. Write down what you found.
3. Fix D1 to D4 first (blockers), then D5 to D7, then the starting message's later findings. A finding
   that needs a file outside section 3 is reported.
4. **One commit for each finding**, with a plain message naming its id, pushed to `claude/relate-p1-docs`
   only. For D4 one commit for each record is fine. Never amend, rebase or force-push.
5. Before each push: `node --test tests/adr.test.js` and `git diff --stat <START>..HEAD` (your files only).
   When `CONTRIBUTING.md` changed, also `node --test tests/experiment-plan.test.js`. When
   `docs/gameplay.md` changed, also `node --test tests/guide-controls.test.js`.
6. On the final head, with nothing else running: `pnpm format:check` and `pnpm test`. `pnpm build`,
   `pnpm offline` and `pnpm size` cannot change with text alone: skip them and say so.

**Style.** Plain language, short sentences, no emojis. Explain a word at first use. Match the document's own
line style (the guide has one line for each paragraph).

## 8. Known and not yours

- **B6:** Relate code chunks load on a page without `?relate=1`. On `main` too. It waits for the maintainer.
  Do not touch it, and do not write in a guide that no Relate code loads without the flag.
- **B5, B7, M1, M4 to M6, T1 to T7, T9 to T13:** code and tests, for other workers. M4 changes when a rider counts
  as having *seen* a strike (at the strike, not at its next turn). "Up to 80 m ahead or 20 m behind"
  stays true, so write nothing more exact.
- **Starting a measurement by hand.** The guide's sentence "Someone who can dispatch workflows can instead
  give the first of 100 fresh seeds…" starts a plan that still names the refused arms, so it would fail.
  The cure is in `dispatchPlan` (`scripts/relate/measure-plan.mjs`), the join fixer's file. Leave the
  sentence and mention it.
- **The committed `scripts/relate/experiment-plan.json`** names old arms. Also the join fixer's. Never edit it.

## 9. What your report adds

Use the report form of `common.md` and `fix.md`. In addition:

- A table with a row for every finding (B1, B2, B3, B4, B8, T8, M2, M3, H4, H6, D7 and later ones):
  still there in the merged text or not; the commit; the proof.
- Every documented command you ran, with exit code and `columns.mjs` output; then those not run.
- Every sentence left out, or left standing, because you could not check it.
- What becomes true or false when other pieces merge (`HAND_ONS`, the sample plan's `trunks`, `dispatchPlan`).
