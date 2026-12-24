<!-- The judging-tool verifier's report on the third fix round at 048d315c. Received 2026-12-24 02:14 UTC. -->

**PASS WITH FINDINGS.** No blocker. B1 to B4 no longer reproduce and the run book works as written. Three should-fix findings. Any fix changes the code key, so decide on them before the first block is registered.

Checked: `048d315c4f31ae6bab541c0843bfb3951def020e` on 21ec154. Every figure is run by me unless marked [read] or [inferred]. One new heat cell, on tuning seed 1; the rows for the folders are my earlier ones from tuning seeds 1-8. Labels from 999000001 were never raced. Nothing was posted and no workflow started; the only pushes went to a bare scratch repository on this machine.

## 1. My own findings

| | Grade | At the new head |
| --- | --- | --- |
| B1 | fixed | rewound and deleted branch: `Refused: run 100 raced plan p1-final on held-out seeds from 999000001, and no ledger here lists it. Put its entry back ...` |
| B2 | fixed | 2 x 200, 399 seeds and a missing arm are refused before the start |
| B3 | fixed | rehearsal, first block and `sixty` committed: seven test files, 99 pass, 0 fail; only plan and ledger differ |
| B4 | fixed | a wrong race key is refused, and the mutation is caught |
| S1 | fixed | after a refused retry, `p1-final` keeps its verdict, with `Registered later: plan p1-retry ...` |
| S2 | fixed | `most: 1.2` uncommitted: `this checkout cannot judge`; committed: `is not the judge of plan p1-final` |
| S3, S4, S5 | fixed | my S3 and S4 mutations are caught; times in point 8 |
| S6 | partly | step 4 is right, but see F2 |

## 2. What the fixer would attack first

**(a) `checkLost`: 18 histories against a stand-in for GitHub.**
- Refused by name: a lost first, second (also of 60 fps cells), rehearsal or orphaned `sixty`; cancelled or queued jobs; two lost runs with one entry back; seeds listed for another plan; half the seeds listed. `compare (x)` stops with `cannot tell which seeds`.
- Not noticed: all jobs skipped (right); only one block raced; four lost plans of 100; jobs no longer named `compare (...)`, which needs a workflow edit.
- On GitHub's real list (33 runs) the look-up passes, even if every commit counted as lost. Old runs will not bar the real block.

**(b) `precedes`: 12 histories with merges, tags and squashes.**
- A retry counts as first in one case: the first block's commit was lost, the retry was pushed, and the first entry was put back later. The first then gets no verdict until the retry has `after` and `reason`. The retry normally never raced, so it has no folder to judge.
- If GitHub's run had been deleted and the retry did race, its verdict would stand and say of the block that really came first: `The gate starts no such block`. That is named, but false (N1).
- A pull request with a refused retry that is squashed onto main lists both in one commit. Neither then has a verdict from main. Judge before merging.

**(c) Run book:** followed word for word against a local bare origin, except the fetch from GitHub.

| Step | Gate | `marks.mjs` |
| --- | --- | --- |
| rehearsal | 144 cells | exit 2, last line equals the guide's exactly |
| first | 144, rehearsal named first | exit 2 (I had planted a 60 fps difference) |
| `sixty` | 40 | exit 1, prints two cells for `second` |
| `second` | 8 | exit 0, PASS under decision 14 |

Both keys stayed the same throughout.

## 3. The rehearsal form

| Misuse | Printed |
| --- | --- |
| first block on its seeds, also by hand with its entry removed | `overlap the spent block 999005001-999005010` |
| two rehearsals on the same code, then a first block | both start; the first block prints two `Rehearsal:` lines |
| edited to 400 or 100 seeds, flag left in the entry | `a rehearsal has "rehearsal": true and 10 seeds` |
| flag in the plan only | `must both say "rehearsal": true, or neither` |
| a course or ruleset removed, 4 riders | `rehearses another shape than the registered one: it lacks ...` |
| all ten seeds in one block | starts, 84 cells; it still judges nothing |
| named in `after` / `second` / `sixty` | `has no first block` / `must name a plan with one range of 400 seeds` (both) |
| flag taken out of the ledger later | a first block still names it, from history |
| its folder as a first block | exit 2, the expected gaps |
| its folder as `--second` / `--sixty` | `is not a second block` / `is not a 60 fps follow-up` |
| **edited to 100 seeds, flag out of both files** | **starts 84 cells; the next first block says nothing (F1)** |

## 4. Lost blocks and silent second races

**Raced twice without a line:**
- through plans of up to 100 seeds (F1);
- if GitHub's run was deleted or has expired *and* no branch or tag holds the commit [read; the fixer's own test shows it].

**Lost without a line:** I found no such order. In a lost-run refusal the local check says `Comparison: ...` and the refusal comes after the push, in the log of the `plan` job. The retry's 400 seeds are then spent.

**The run book should tell the person who starts the run:**
1. Rehearse directly before the first block, and rewind or delete no branch in between. The rehearsal goes through the same look-up on GitHub, so a lost run costs ten seeds, not 400 [read].
2. After every push, open the `plan` job and read its first line. The local check is not the last word.
3. The recovery in F2.

## 5. The eight changed assertions

I ran the old four test files against the new code, with only the renamed import adapted. Exactly four tests fail:
- the partial first plan (B2), `learning: on` (S3) and history without `--ledger` (S1, S2): these follow your rulings;
- the wording of the unknown kind.

The old forms of the rest still pass. The new ones are at least as strong: four blocks instead of three, race key files named instead of looped over, and one more forbidden word. For history without `--ledger`, "old block first: refused" is still held, and the opposite order is new. None is weaker.

## 6. Planted faults

52 planted, 40 caught, 12 survive.

**My twelve old survivors: 10 caught, 2 still survive.** The report's "12 of 12" is not right.
- `otherFirsts` comparing race keys by 8 digits: harmless.
- entries of the same push not looked at (`now`): little harm, as only its last commit races.

**Forty new: 30 caught, 10 survive.**

| Survivor | Matters? |
| --- | --- |
| gate does not print the `Rehearsal:` lines (only the field is tested) | yes, F3 |
| `marks.mjs` looks for rehearsals in the current ledger only | yes, F3 |
| `TRIAL, no verdict to report` removed | yes, F3: with `--ledger` a softened judge exits 0 with PASS |
| `checkLost`: one listed start is enough (`some` for `every`) | yes, F3 |
| `checkLost` skipped for a second plan | a little |
| manual start passes no entries to `checkLost` | a little |
| skipped jobs counted in `checkLost` | a little: a needless refusal |
| `precedes` without `block.same`, or without the plan id (two) | a little: wrong wording |
| judge compares `code` only | no: `code` covers every raced file |

Caught, among others: the limit at 101, 400 and 100 seeds; the rehearsal's shape, keys and flags; `every` for `some` in `precedes`, its order turned round, other branches not read; the 60 fps exception too wide, too narrow or missing; the judge check removed or its error swallowed. `measure-plan.test.js` or `marks.test.js` caught most, `fill-plan.test.js` the rest.

## 7. The tuning cell

A plan with one tuning and one held-out seed went through `--ci` (2 cells). I ran the step's own text from the YAML, with a wrapper in front of `node` that stops any held-out cell that has leave:
- tuning cell: `RELATE_HELD_OUT_RUN` unset, exit 0, raced seed 1;
- held-out cell: variable set to the run's id, stopped by my wrapper before racing;
- held-out cell with the `export` line removed: exit 1, `seed 999009001 is held out, so runHeat may not race it`.

## 8. The whole

- `pnpm format:check`: pass.
- Each file alone, Node 22: `marks` 25, `measure-plan` 45, `marks-real` 2, `code-key` 2, `fill-plan` 3, `held-out` 8; no failure.

| Three runs, seconds | Mine | Entry |
| --- | --- | --- |
| `marks` | 50.1, 50.0, 48.7 | 55 |
| `measure-plan` | 30.9, 29.2, 30.0 | 36 |
| `marks-real` | 17.9, 18.7, 17.3 | 20 |

The plain entries are plausible. The coverage figures are estimates; I did not run coverage.
- `pnpm test`, one command, alone: `# tests 2102`, `# pass 2100`, `# fail 0`, 1 skipped, 1 todo.
- `git diff --stat 21ec154 HEAD -- src '*.json' .github` prints nothing. The checkout is clean.

## Findings

**Should fix**
- **F1. A plan of 100 seeds is a full, unnamed first look at the learning mark.** That mark is judged on exactly the first 100 seeds. A plan of 100 with `trunks` starts, lacks only `400 held-out seeds`, and the first block that follows prints nothing. The guide only asks people to say so themselves. Cure: for a first block, print one line for every other listed held-out plan with an id, as `Rehearsal:` does. Reproduce: `fill-plan.mjs rehearsal`, keep one block of 100 seeds, remove the flag and keys, commit, check; then `fill-plan.mjs first`.
- **F2. The recovery after a lost run is not in the guide in full, and its last sentence misleads there.** Once the lost entry is back, `--after p1-final` is refused, because the refused retry now counts too. What works: (1) put the entry back; (2) give the refused retry `"after": "p1-final"` and a reason, in a ledger-only commit; (3) register the new block with `--after p1-retry`. It then names both.
- **F3. Four outputs or conditions without a test** (point 6), three of them lines that a reader depends on.

**Notes**
- N1. `Registered later: ... The gate starts no such block` claims more than history can show. "Check that it never raced" would be true.
- N2. A judge changed under `git update-index --assume-unchanged` is not noticed. That takes intent.
- N3. `--json --ledger` marks a trial only by `ledgerHistory: false`.

## Not verified

- Anything on GitHub beyond reading its list of runs: the matrix, a real refusal in CI, keys from a real runner, fetching these plans.
- 400 different real heats; coverage times; Node 24, `build` and browser runs at this head.
- N1 with real folders: I ran the function on made-up histories.
