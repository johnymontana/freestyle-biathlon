# p1-marks3, third round: report

## 1. Outcome
**B1 to B4, S1 to S6 and the rehearsal form are done. Your rulings on open points 1, 2 and 3 are built.** Nothing was shown wrong and nothing was left out. The tool is ready for a fresh verifier. Nothing has run on GitHub.

- Head: `048d315c4f31ae6bab541c0843bfb3951def020e`, seven commits on 21ec154. Nothing under `src/`, no JSON file and no workflow changed.
- `pnpm test` alone at the head: 2102 tests, 2100 pass, 0 fail, 1 skipped, 1 todo [run].
- The same totals in a clone with a first block registered (B3) [run].
- No held-out seed was raced. In the clone that cannot push I registered 1199001-1199010 and 1200001-1200800, to use the real commands. Nothing of that was pushed.

| Commit | Settles |
| --- | --- |
| 23f8eb5 | B3, B4, S4 |
| 6d31483 | B1 |
| a3f6fc2 | B2, S3 |
| 5696d5a | S1, S2 |
| 0f02c66 | rehearsal, run book, S6, open point 3 |
| f19170e | S5 |
| 048d315 | tests for five mutations that survived |

**Reproduced on 21ec154 before I changed anything [run]:** B1 (rewind), B2 (2 x 200 and 399 seeds), B3 (40 pass, 1 fail), B4 (the mutation passed all tests), S1, S3. Not run on the old code: B1's deleted branch, S2 and the S4 mutations. For those I rely on the verifier. With S2's or S4's change put into the new code, the new tests fail.

## 2. Blockers

**B1.** `checkRuns` refuses a plan with held-out seeds while an earlier run raced two or more held-out blocks under a plan id that no ledger lists for those seeds:

> run 40 raced plan p1-first on held-out seeds from 940001, and no ledger here lists it. Put its entry back in scripts/relate/held-out-blocks.json before anything else, as it was at commit ...: its seeds, and the "code" and "race" that its measure.json files hold

- Tested with a stand-in for GitHub's answers: the rewound branch, the deleted branch, the id listed for other seeds, the seeds listed for another plan, and the entry put back.
- With the entry back, the gate names the block as any other: `... already had one: plan p1-first on seeds 940001-940400`. With `after` and a reason it starts and names it.
- `marks.mjs` uses the same function on the same history, so it names a restored entry too. I tested that function, not a full folder for this case.
- A lost 60 fps follow-up needs no entry, since its first plan's covers it. A lost run of one block is let through: that is 100 seeds at most.
- **Limit:** the local `--before` check cannot see GitHub's runs. The refusal comes after the push, so the retry's own seeds are then spent.

**B2.** A plan without `second` or `sixty` that holds more than 100 held-out seeds must have the whole shape: `plan ... holds 399 held-out seeds. With more than 100 it must have the whole shape that marks.mjs judges, and it lacks ...`. Tested: 2 x 200, 399, 101, a missing pacing, the missing arm, missing courses. 100 seeds in any shape still start.

**B3.** The gate's tests have a ledger of their own. The live plan and ledger are checked only for their form, and that the four old blocks are still listed. Proof in the clone [run]:

| Step | Gate | Tests |
| --- | --- | --- |
| `first` registered | 144 cells | `pnpm test`: 2100 pass, 0 fail |
| `sixty` on top | 40 cells | six focused files, 0 fail |
| `second` on top | 8 cells | six focused files, 0 fail |

No commit changed anything but the plan and the ledger, and both keys stayed the same.

**B4.** Your verifier's test is in, for both keys, and for keys that differ only in the last digit.

## 3. Open point 3
The race key is unchanged. `marks.mjs` already printed `Earlier first block: ...` first, with a test. The guide now lists every line that must be copied into the pull request.

## 4. Should-fix
- **S1. Built.** The block that history listed first keeps its verdict: every commit that lists the other one must come after a commit that lists this one. It prints `Registered later: plan ..., for the same racing code and without a reason. The gate starts no such block, and history lists plan ... first.` Two blocks listed in one commit, or on unrelated branches, both get no verdict. The recovery by `after` is tested and in the guide.
- **S2.** `marks.mjs` compares both of its own keys with the run's.
  - Other code: `this checkout is not the judge of plan demo. Its keys are ..., and the run recorded .... Check out commit ..., or a later one that changed only the plan and the ledger`.
  - Uncommitted changes: `this checkout cannot judge: the checkout has changes that HEAD does not hold`. Changes to the plan and the ledger are allowed.
  - Tested with `most: 1.2`, committed and not. An edit to a document is refused too, because it changes the code key.
  - `--ledger FILE` skips the check. Its output now says `TRIAL, no verdict to report`, but the exit codes stay, as the tests need them.
- **S3.** The exemption is gone: `learning off (this plan sets on)`. A test holds all plan forms of `fill-plan.mjs` at `off`.
- **S4.** A test for each of the five.
- **S5.** My times, each file alone on Node 22: `marks` 53 s, `measure-plan` 36 s, `marks-real` 20 s. Table entries, plain and coverage: [55, 121], [36, 79], [20, 25]. The coverage figures are estimates. Shard counts unchanged.
- **S6.** Step 4 corrected, both notes of section 11 added.

## 5. Rehearsal
`fill-plan.mjs rehearsal <id> --start SEED --date YYYY-MM-DD` writes 144 cells on ten seeds (3, 3, 2, 2), with `"rehearsal": true` in the plan and the entry. It also writes the keys. The gate does not need them, but compares them when they are there.
- The gate starts it only in the registered shape, prints `This is a rehearsal, which judges nothing.`, and refuses seeds that overlap a registered block.
- It bars no first block on the same or other code, starts after one too, and cannot be named in `second` or `after`.
- A later first block on the same code prints `Rehearsal: plan p1-rehearsal, seeds 1199001 to 1199010`, in the gate and in `marks.mjs`. Without keys the line adds `, its code not recorded`. On other code there is no line.
- The exact last line of `marks.mjs` for a rehearsal is in the guide, and a test holds the two together.

**The whole chain in the clone, without `--ledger` [run]** (real rows of tuning seeds with other labels, some falls planted):

| Folder | Exit |
| --- | --- |
| rehearsal | 2, the expected gaps |
| first block, level rows | 0, 40 checks, rehearsal named first |
| first block, 60 fps parts | 2, asks for `sixty` |
| with `--sixty` | 1, 2 of 30 cells miss, prints `second` |
| with `--sixty` and `--second` | 0, PASS under decision 14 |

**Guide lines from my guard report:** I changed the two with "above 100000" (steps to start a run, and the manual start). The others are left to the docs fixer.

## 6. Changed assertions
| Test | Before | Now |
| --- | --- | --- |
| second plan after a partial first plan | the gate started a first plan with rules 2 only; its second plan was refused | the gate refuses that first plan; its second plan is still refused when history holds one |
| `learning: on` in `marksGaps` | no gap | a gap |
| committed plan and ledger | three old blocks listed by start | all four, by start and size |
| history read without `--ledger` | plan listed, then an old block, then the plan again: refused | old block first: refused. Plan first: the other is named (S1) |
| text for `--ledger` | must not say "ledger file alone" | nor "TRIAL" |
| race key files | looped over the list itself | names them |
| block recorded in an earlier commit | pushed after `back` | pushed after a new case, same assertion |
| `fill-plan` with an unknown kind | "first, second or sixty" | adds "rehearsal" |

None is weaker in my reading. The two that turned round (learning, history order) follow S3 and S1.

## 7. Mutations
Every `need(...)` in the three files switched off one at a time, plus 79 by hand.

| | Tried | Caught at first | Caught now |
| --- | --- | --- | --- |
| `need(...)` | 123 | 123 | 123 |
| by hand | 79 | 74 | 79 |
| of these, the verifier's 12 survivors | 12 | 8 | 12 |

The five were: keys compared by eight digits (two), a first plan of 400 or more, a follow-up compared on the mind only, and a lost run whose seeds are listed for another plan. Only tests changed after the run, and I ran those five again.

## 8. Checks at the head
`pnpm format:check`, `pnpm build`: pass. Alone: `marks` 25, `measure-plan` 45, `code-key` 2, `fill-plan` 3, `marks-real` 2, `held-out` 8, all without a failure. `actionlint` not run: the workflow is untouched.

## 9. Not verified
- Anything on GitHub: the matrix, real keys, the live look-up of a lost run, and that a held-out cell gets past the guard. The rehearsal shows these.
- 400 different real heats. Node 24, browser and coverage runs.
- A restored entry is believed. Wrong keys typed into it would make the lost block count as other code, and it would then be named, not refused.
- The rehearsal has no `tuning` block, so **it does not show that a tuning cell runs without the variable**, as your section 4 expects. A small tuning plan would show it.

## 10. What a verifier should try first
1. `checkLost` with odd histories: a lost second block, runs with skipped or renamed jobs, two lost runs.
2. `precedes` in `ledgerHistory`, with merges and tags: can a retry ever count as listed first?
3. The run book, word for word, in a clone.
