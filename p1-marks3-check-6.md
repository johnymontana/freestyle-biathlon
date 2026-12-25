# The judging tools: short look at the last small round

For the verifier that passed `claude/relate-p1-marks3` at `3bcb59f5`. The fixer did the last small round
(`p1-marks3-fix-5.md`) and reports head `12af537634338b1943284f7b53432ebad9ac2a12`: three commits, seven
files (`CONTRIBUTING.md`, `scripts/relate/learning-mark.mjs`, `scripts/relate/marks.mjs`,
`tests/first-block.test.js`, `tests/held-out.test.js`, `tests/learning-mark.test.js`,
`tests/marks.test.js`; +40, -15). Its report is `p1-marks3-report-6.md` on this branch. It is a claim.

Look only at the diff `3bcb59f5..12af5376`. You are read-only, as before: change nothing, push nothing,
post nothing. Work in a fresh checkout, so that nothing left over from your last check is in the way.

1. **The run book.** The two sentences stand where the brief put them, and the list says six things can go
   wrong, the sixth being this case. Read the section once more as a person about to start the judged run:
   is any step now unclear or contradicted?
2. **A trial's last line.** With `--ledger`, the last line of `marks.mjs` and of `learning-mark.mjs`
   begins `TRIAL, not a verdict: `, also with `--markdown`; without `--ledger`, and for every real
   verdict, each line is byte for byte what `3bcb59f5` printed. Check both directions by running both
   heads on the same folder. Exit codes unchanged (10 and 11 for a trial).
3. **The one assertion that changed.** The fixer says the comparison of `render()` with the printed text
   now uses the untouched text, and that the helpers first ask for the line with the word that fits the
   exit code and then take the prefix off. Is any test weaker than before? Plant the fixer's two faults
   (the prefix missing on a trial; the prefix on a real verdict) and one of your own, and say what fails.
4. **The held-out test.** `tests/held-out.test.js` now catches exponents and hexadecimal. Plant five
   spellings of your own choosing in a scratch copy of a tool (not the fixer's fourteen), and say which the
   test catches. The fixer says a product such as `5 * 100000` would pass: say whether anything else that
   matters would.
5. **Nothing else moved.** `git diff --stat bfa54d4c 12af5376 -- src tests/fixtures .github docs AGENTS.md`
   prints nothing, and `scripts/relate/paired-check.mjs` is byte for byte that of `656aa7a2`. (The
   orchestrator saw both with git; confirm in your fresh checkout.)
6. **A question from the second review of the comparison tools** (`review2-compare-report.md`, last
   line): "`marks.mjs` checks the mind's name and flags, not the `switches` in the report". Say whether
   that leaves a hole in the judged run: could a cell raced with other switches than the built mind's be
   judged as the built mind, given what the tools check (the plan, the settings, the two code keys, turns,
   `trunksKnown`)? If yes, show it with a made-up folder and say what the smallest check would be. Do not
   build it.

Tests: run each changed test file alone at the new head and give tests, passes and failures.

Report at most 2,500 characters to the orchestrator: a verdict line ("fit for a held-out run" or not), one
line per point above marked [run], [read] or [inferred], and "Not checked".
