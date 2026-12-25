# Final report of the comparison-tools fixer at the wrap-up (2026-12-25, 14:48 UTC). A claim, not checked.
`eed06ada69854450da0a1077d41c3a11fe8c61de` is pushed to `claude/relate-p1-compare2`. Tree clean, nothing running.

compare-1 to compare-6 (the six findings of the second review of the comparison tools): all reproduced and fixed. All but compare-3 (guide text) have tests, and every planted fault was caught.
- 1: `compare-heats` recounts overtakes, falls and times
- 2: the gate refuses `1.e6`, `Infinity`
- 3: two guide sentences
- 4: new `compare-baseline` test; switches in `compare-heats`
- 5: both files say what they hold; `effects.mjs` refuses mismatches
- 6: placebo note

Run on this head, 0 fail: `compare-heats` 87 s, `compare-baseline` 10 s (new, needs a shard entry), `comparison-plan` 0.8 s, `experiment-plan` 6 s, `split-field` 82 s; `format:check`. Scratch merge with marks3 `12af5376`: all 7 judging test files pass.

No heat changed: Rising Wolf, rules 2, seeds 1-3, `trunks`: rows and report equal. The saved `key` differs, as it must: it hashes the tools' code. Old and new `baselineKey` agree on the same tree.

Unfinished: full `pnpm test`, stopped at the wrap-up after 1425 passes and 0 failures. CI not checked.

For later:
- `effects.mjs` now refuses results saved before this change.
- The race key changes, as `scripts/relate` changed.
- Existing assertions kept; `split-field`'s made-up cells gained the new fields.
