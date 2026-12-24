# Job brief: the mind's fourth fix round, after the second review round of #432

Written on 2026-12-24 for the fixer of the rider mind. You start from your own branch,
`claude/relate-p1-mind`, at `672cd206d337ce1bae72ea557e50babc5b2064a9` (verified). Merge nothing else
into it. `common.md` holds the rules that do not bend. Everything below marked **claim** comes from
another worker's report: see it yourself before you rely on it.

Read first, on the briefs branch: `review2-graph-report.md` (findings graph-1 to graph-6),
`p1-mind-verify-report-3.md` (section 5: the corrections to your proposals for N2, N3 and N6), and
`review2-mind-report.md` for context only (its two notes on the hold are with the hold's builder).

The second review round found no fault in how a rival learns and acts, and the learned-tree graph was
right in every check. What it found are gaps: tests that would not notice a change, time limits that
pass what they are meant to catch, and a few counts with two meanings. This round closes them.

## Files

**Not yours in this round** (another builder is changing them now): `src/rivals/holds.js`,
`src/rivals/minded.js`, `tests/holds.test.js`, `tests/capture-holds.test.js`. Change no file under
`docs/`, no `AGENTS.md`, no `CONTRIBUTING.md`, nothing under `.github/`, and not
`scripts/test-shards.mjs`: give me instead the sentences your change makes untrue, with the wording
you propose, and the wall time of every test file you add or lengthen.

## The items

**A. Your three proposals, as corrected by the verifier.**
- N2 as you proposed it.
- N3 as you proposed it, with the sentence "A strike or intent from a later turn is kept."
- N6: refuse in `intend()` before the call, with the list of names in a small file of its own
  (`record.js` says "import nothing of the game here"). Say in the code's comment and in your report
  what the verifier added: a refused name throws, so that record fails 16 times before it is let go,
  and on a worker it takes a good strike of the same record with it. Give the size of the built
  worker and of all JavaScript before and after.

**B. graph-1 (should fix): nothing notices if a rider's feelings stop carrying to the next Circuit
heat under the race worker.** The claim: in `save()` in `src/relate/minds.js`, the line
`mind.social?.fresh?.push(...done.fresh)` alone brings the causes a record wrote back to the page;
with it deleted, 23 named test files still pass, and one of six later heats of a four-heat event
races differently. Add a test with a worker engine and an `event` that expects the second heat's
minds to start with the first heat's causes. It must fail with that line deleted. Keep it short if
a shorter way than whole heats shows the same; say how long it takes.

**C. graph-2 and graph-5: time limits that pass what they are for.** The orchestrator's ruling,
which replaces "a fifth of a unit" for this statement:
- The 95th-percentile limit on `mind.turnAhead` must (1) fail when every third call takes 14 ms
  longer (the game stops a read at 8 ms), and (2) stand at least twice above the worst
  95th percentile you measure over 20 runs of the file alone, with CI's figure (0.0195 of a unit)
  beside yours. The reviewer proposes about 1/15 of a unit. Take it if both conditions hold;
  otherwise give the measurements and the limit that meets both; if none does, say so, stop on
  this item and give the options you see (for example, holding the share of calls slower than the
  game's own timeout).
- Nothing reads the budgets that `mind.turnAhead` (2 ms) and `mind.recordStrike` (4 ms) declare, and
  the live median of `recordStrike` was 4.1 ms (**claim**). Either a test holds each to what it
  declares, in calibration units, or the declared numbers are corrected to what you measure and the
  statement's comment says what the number is. Say which, and why.
- With 14 ms on every third call of all twelve statements, only the `usual` record fails its limit
  (**claim**). For each other limit in `tests/timing/record.test.js`, say whether it is meant to
  catch that, and tighten those that are, by the same two conditions.
- `mind.turn`, `mind.absent` and the countdown statements are held to fixed milliseconds times six.
  Say what you measured for `mind.turn` and `mind.absent` and whether their limits should be in
  units; change them only with measurements. The countdown statements of the gossip and paddock
  modules are as on `main`: leave them, and list them as not covered.
- These tests run alone in the serial timing job. The maintainer's rule stands: never skip, delete
  or loosen a test to get green; a timing test that fails under load is a failing test, to be
  calibrated with measurements or moved to a serial job.

**D. graph-3 and the rest of G5: changes that no test catches.** For each, either a test that fails
when the change is made, or, where the clause cannot matter, remove it and show that nothing moves.
- `dropOldest` without `|| next.record.intent` (an older intent then replaces a newer one).
- `HAND_ONS` 13 instead of 12: one test holds the number of failing turns before a record is let go
  as a literal. Check the guide's "sixteen failing turns" against the code and give me the right
  sentence if it is wrong.
- `settled()` without `state.intended = sig`, and without `state.looked = looked`: tests that count
  the writes over several turns.
- **`mind.turnAhead` returning strikes the rider has no `LEARNED` link to.** A committed test cuts
  the link, once for `LEARNED` and once for `AT`, and expects no hold and no reason, where the uncut
  graph gives both. This is the pull request's central claim (the graph decides, and the reason
  comes from the query that walked it), so it must be held by a committed test and not only by a
  reviewer's script.
- `measures.learnedStrikes` with `LIMIT 40`: a test with more than 40, or say what the limit is for.
- `mind.recordStrike`: the `<=` and the tie-break. `mind.turnAhead`: the belief run filter.
- The remaining ones in graph-3's last bullet and in the row G5 of the report's table (`forkView`
  far end, `mind.choice` without `LIMIT 1`, the two indexes, and so on): list them as not covered,
  one line each on why a default race cannot meet them.

**E. graph-4: a write with no effect can count as done.**
- `mind.witness`, `mind.report` and `mind.intends` return no row even when they work, so an answer
  of `[]` counts as committed (**claim**). Give each a `RETURN` so that the record can check it like
  the others, **if that is a small change**: the statement keeps its name and meaning, predicates on
  row variables stay in `WHERE`, and Cypher stays in `src/relate/statements/`. Show the timing
  before and after and the record tests. If it needs more than a `RETURN` and a row check, build
  nothing and report what it would need.
- Without a worker, a revision that fails is lost though its record then commits. Change nothing:
  give me one sentence for the pull request's list of limits.

**F. graph-6: `dropped` has two meanings.** An intent let go after its last pass counts as dropped;
one still waiting when the field closes does not. Make the count mean one thing and say what, or
say why two meanings are right. Name every report, table and mark that reads `dropped`.

## What must not move

None of A to F is meant to change a race in which nothing fails. Show it: the mind's heats on
Rising Wolf, tuning seeds 1 to 10, rules 2 and 3, unpaced and at 30 drawn frames, are the same
events byte for byte at your final commit as at `672cd206`. If any differs, say which item moved
it and stop on that item. Also: the frozen policies (`node scripts/relate/frozen-policies.mjs
--compare <main>` as you ran it before), a silent mind against its control, and a tape re-raced
with Relate absent.

## Checks at your final commit, each run by you

`pnpm format:check`. Each changed or new test file alone, three times, with wall times. `pnpm test`
once, as one command, alone on the machine (`# tests`, `# pass`, `# fail`; never
`node --test --test-force-exit`). `pnpm build`, `pnpm offline`, `pnpm size` (all JavaScript stood at
579.1 of 581.6 KiB; give the new figure; do not refresh the budget: if it does not fit, say by how
many bytes and stop there). `git diff --stat 672cd206 HEAD`.

## Your report

Up to 9,000 characters, the outcome first. For each of A to F: done or not; the test that holds it
and the planted fault that test fails on; anything you decided. Then "what must not move" with how
each was shown, the checks, the sentences for the guides, and what is not verified. Mark every
figure as run by you, read, or reported by another. Push to `claude/relate-p1-mind` only; no force.
