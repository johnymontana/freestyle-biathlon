<!-- The judging tool's fixer, first report of the fourth round, at 3e121acf. Received 2026-12-24 02:38 UTC. Three follow-ups were still in its queue when it wrote this. -->

# p1-marks3, fourth round

**The three judging tools now stand together on one head, `3e121acfd10653d3ff75661c9915c81d2474b51c`, and the import fault is mended.** `pnpm test` alone: 2414 tests, 2412 pass, 0 fail, 1 skipped, 1 todo [run]. `git diff --stat a85a87de HEAD -- src` prints nothing. No held-out seed raced.

**My slip:** d4f09f4 was pushed with `tests/test-shards.test.js` failing (286 s a unit shard, limit 285). 3e121ac mends it.

## 1. Merges
- **a85a87de** (b0326bf): one conflict, `scripts/test-shards.mjs`. I kept the join branch's comments and entries, and my times for my files.
- **39b62224** (4b90ccc): no conflict, as it does not touch the shard table. Its two files are unchanged, and I read only the header of `paired-check.mjs`.
- `claude/relate-p1-interval2` already holds one more commit, 22a65110 ("Refuse a folder without code keys ..."). You have not named it, so I did not merge it.

## 2. The import fault (68ccb0f)
It reproduced: at the merge `tests/learning-mark.test.js` fails at import.
- `measure-plan.mjs` now has `heardFirsts`, which decides whether a block may be judged as the first. Both `marks.mjs` and `learning-mark.mjs` ask it, with the order of history. `firstBlock` uses it to name the first block in refusals.
- The interval code is unchanged, and no code went from or to `paired-check.mjs`.
- One existing test passes its history in the new form. Its assertion is the same.

`tests/first-block.test.js` feeds the same folders to both tools:

| Ledger's history | Verdict from both |
| --- | --- |
| first block, then a refused retry (entry kept, removed, or placed first in the file) | the first block |
| retry with `after` and a reason | the first block |
| both listed in one commit, or on unrelated branches | none |
| first entry lost and put back after the retry | the retry's block, until `after` is added; then the first block |
| other racing code beside it | the first block |
| rehearsal | none |

**One difference stays, by the registered rule:** a retry with a reason gets a verdict from `marks.mjs`, but none from `learning-mark.mjs`, which judges once.

Without `--ledger` I ran the mended tool in a scratch checkout (in the test) and in the clone.

Seven faults put in: five were caught at once. One needed a new assertion, now in. The last was a condition that cannot occur, so I removed it.

## 3. A failure to start
- `learning-mark.mjs` loads `measure-plan.mjs` inside a guard. A missing name, broken syntax or a missing file now gives `No verdict: this tool cannot start: ...` and exit 2. Each is tested.
- It cannot catch a fault in its own file, and `marks.mjs` has no such guard: it still exits 1 if it cannot load. The run book says that an exit code counts only beside `PASS` or `MISS`, for all three tools.

## 4. Shard table
Three runs each, alone, Node 22, idle, in seconds. Entries are plain, coverage; coverage was run once.

| File | Runs | Entry |
| --- | --- | --- |
| marks | 42.4, 43.8, 44.4 | 44, 50 |
| measure-plan | 33.8, 35.6, 36.0 | 36, 37 |
| marks-real | 18.7, 17.8, 18.4 | 18, 23 |
| learning-mark | 18.1, 16.6, 17.8 | 18, 26 |
| paired-check | 6.7, 6.2, 6.7 | 7, 12 |
| first-block (new) | 5.7, 5.5, 5.8 | 6, 8 |

`marks` took 51 s before. It now starts the tool's three output forms side by side, with every assertion kept. **The five unit shards stand at 284 to 285 s against a limit of 285, so the next slow test needs a sixth shard.** I left the counts alone.

## 5. Run book
It now has: the exit code rule; both interval tools on the rehearsal and on the first block's folder alone; no `--ledger`; `--from` read from the ledger entry; what "agree" means (equal means, ends within 0.05, same verdict; explain a gap above 0.01); no verdict while they differ; and the three cases you named.

## 6. The chain in the clone [run]
At d4f09f4; only tests and the shard table changed since. Real rows of tuning seeds 1 to 6, raced again with the merged code and repeated under other labels, with some falls planted. **It says nothing about the mind.**

| Folder | `marks` | `learning-mark` | `paired-check` |
| --- | --- | --- | --- |
| rehearsal | 2, the guide's exact line | 2, `has no registered range of 400 seeds` | 2, `INFORMATION ONLY, NOT A REGISTERED BLOCK`, `No verdict: information only.` |
| first block, level | 0, PASS, 40 checks | 0, PASS | 0, PASS |
| first block, 60 fps parts | 2, asks for `sixty` | 0, PASS | 0, PASS |
| follow-up | with `--sixty`: 1, MISS, 2 of 30 cells | 2, names p1-final | 2, `a 60-frame follow-up` |
| second block | with both: 0, PASS under decision 14 | 2, names p1-final | 2, `a second block` |
| one Garden Wall cell missing | 2, `cells are missing` | 2, `did not race the arm trunks` | **0, PASS** |
| `--from` one seed late | not affected | not affected | 2, `is outside the block` |
| checkout without the entry | 2, `record block` | 2, `record block` | not run; reads no ledger |

On the first block the upper ends were -0.145 and -0.340 (`learning-mark`), -0.14 and -0.34 (`paired-check`).

## 7. Checks at the head
`pnpm format:check` and `pnpm build` pass. Alone, no failures: marks 25, measure-plan 45, marks-real 2, fill-plan 3, code-key 2, held-out 8, learning-mark 11, paired-check 252, first-block 3.

## 8. For you
- **`learning-mark.mjs` does not check that its checkout is the registered judge,** as `marks.mjs` does since S2. An edited copy would give a verdict without a word. You did not ask for it. I would add it.
- The header of `paired-check.mjs` calls a run "information only" for `--from` below 100001. The rule is now 500001. A real block lies above both, so no verdict changes.
- Not verified: anything on GitHub, Node 24, browser tests. The full mutation list was not run again.
