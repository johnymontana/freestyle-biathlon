# The judging tools of #432: verifier's short check of the fourth round, second part

**PASS WITH FINDINGS: fit for a held-out run.** No must-fix. One should-fix in the run book. It changes the code key, so take it before the first block or leave it.

Head `3bcb59f5a06be35bd79b88496a756a269d90fc86`. All [run] unless marked. I raced seeds 24441-24444 (five judged courses) and 24441 (the other nine), rules 2 and 3, three pacings, arm `trunks`. My folders repeat those rows under labels from 999000001, with falls planted: they say nothing about the mind. No held-out seed raced, nothing posted, no workflow started. Pushes went only to a bare repository on this machine.

| Point | Result |
| --- | --- |
| 1. Round 3 findings | **closed**, one wording left (below) |
| 2. Learning on | **refused in every form** |
| 3. Changed checkout | **refused**; interval unchanged |
| 4. Trials, 10 and 11 | **sound**, one note |
| 5. Run book | **works word for word** |
| 6. Held-out line | gap is real, small, cheap to close |
| 7. Replacement block | **not plain enough**: should fix |

**1.**
- F1: a cut-down rehearsal of 100 seeds still starts, and the next first block now begins with `Held-out plan: plan r1, seeds 999005001 to 999005100, its code not recorded`.
- F2: the three steps work. `--after p1-final` is refused; `--after p1-retry` starts and names both earlier blocks.
- F3, N1, N3: closed. N2: a clause in the guide.
- I planted 30 faults: my 9 round 3 survivors that mattered, the two old ones and 19 new. **All 30 are caught.** Not planted again: the judge comparing `code` alone, which changes nothing.

**2.** Refused with `flags.learning cannot be on`: a first block with and without arms, a rehearsal, a second block, a follow-up, a tuning plan with `ablate: []` or the arm `learning`. The value as a list, and that arm with the flag off, are refused too. A manual start sets no flags and all its cells end in `-off`. The five changed tests are not weaker: the settings check loops over all settings alike [read], and learning on has its own test.

**3.** `learning-mark.mjs` exits 2 for an edited judge, a changed document and a stray file (`this checkout cannot judge`), and for a committed edit of either (`is not the judge of plan p1-final`). A touched ledger alone is allowed. Against `3e121acf`: all 28 course and pacing pairs of one folder, and 20 made-up samples, equal to the last digit. The interval functions are the same text.

**4.** Trials gave 10 and 11 with a `TRIAL` line, and `"trial": true, "verdict": null` in JSON; real verdicts gave 0 and 1. An edited judge with `--ledger` exits 10. The helpers first refuse a raw 0 or 1 and ask for the trial signs, so no older assertion is weaker. Neither can be taken for the other by exit code. By one copied line it can: see the first note.

**5.** Local bare origin; the fetch from GitHub was not walked. Exit codes:

| Folder | `marks` | `learning-mark` | `paired-check` |
| --- | --- | --- | --- |
| rehearsal | 2, the guide's exact line | 2 | 2, information only |
| first block | 0 PASS | 0 PASS | 0 PASS |
| trees without effect | 0 PASS | 1 MISS | 1 MISS |
| 60 fps parts | 2, asks for `sixty` | 0 PASS | 0 PASS |
| follow-up | 1 MISS, 2 of 30 cells | 2 | 2 |
| second block | 0 PASS, decision 14 | 2 | 2 |
| a Garden Wall cell missing | 2 | 2 | 0 PASS, as the guide warns |
| `--from` one late | - | - | 2 |

- My second block held one missed cell at two pacings (unpaced and 60), so 8 cells.
- The interval tools agree: equal means on the three courses, ends within 0.025, same verdicts.
- `paired-check.mjs` on a block at 24441: `INFORMATION ONLY`, exit 2, no line with PASS or MISS.
- With first block, follow-up and second block registered, six test files give 75 pass, 0 fail.

**6.** I wrote the condition as `from < 5e5 + 1` and left the import in place: both test files still pass. No harm today, since the value is equal. Cheapest cure: add `|\b5e5\b` to the pattern in `tests/held-out.test.js`. Not worth a round of its own.

**7. Should fix.** The run book says it in one sentence at the end of "After a lost run". Someone whose block merely *started nothing* reads the paragraph above, which gives the `--after` command and no warning. I built that case:

- `marks.mjs`: exit 0, PASS
- `learning-mark.mjs`: exit 2, `is a retry after plan p1-final`
- `paired-check.mjs`: **exit 0, PASS**

The list "Five things can go wrong" does not name it. Two additions:
- after "Register new ones ... started nothing.": "Such a block can settle the falls and overtakes marks only. The learned trees then have no verdict, whatever `paired-check.mjs` prints."
- the same as a sixth point in that list.

**Notes**
- A trial's last line still reads `PASS: ...` or `MISS: ...`; the `TRIAL` line stands above the table. Copied alone, it looks like a verdict. `TRIAL, not a verdict: PASS ...` would end that.
- `marks.mjs` still exits 1 if it cannot load [read]. The run book's rule on exit codes covers it.

**Tests at the head**, in three groups side by side: `marks` 25; `marks-real` and `paired-check` 260; `measure-plan`, `learning-mark`, `first-block`, `held-out`, `fill-plan`, `code-key` 75. No failure. `paired-check.mjs` equals `656aa7a2`'s. The checkout is clean.

**One line to look at:** `git diff --stat bfa54d4c HEAD -- src tests/fixtures` is not empty here: one file, one line. Your brief says the two are equal. I have not looked into it yet and will send what it is.

**Not checked:** full `pnpm test`, build, Node 24, coverage, shard times; anything on GitHub; 400 different real heats.

---

**Correction by the verifier, sent a minute later, word for word:** Correction to my report on `3bcb59f5`, section "One line to look at": it is wrong, please strike it. `git diff --stat bfa54d4c HEAD -- src tests/fixtures` prints nothing [run], so `src` and `tests/fixtures` equal the joined head's, as your brief says. The "one file, one line" I saw was my own planted edit for point 6 in a scratch copy, printed by the next command. Nothing else in the report changes: PASS WITH FINDINGS, one should-fix (point 7).

(The orchestrator's own check at 13:36 UTC gave the same: that diff is empty.)
