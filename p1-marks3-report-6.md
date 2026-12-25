<!-- The judging tools' fixer: report on the last small round before the first block, at 12af5376 on `claude/relate-p1-marks3`, word for word (claims). Received 2026-12-25 13:44 UTC. -->

The last small round is done and pushed. Head `12af537634338b1943284f7b53432ebad9ac2a12` on `claude/relate-p1-marks3`, three commits on `3bcb59f5`, nothing merged, no force.

1. Run book: your two sentences follow "... the block that started nothing.", and the list now says "Six things can go wrong", with this case as the sixth. No test holds that text.

2. Trials: the last line of `marks.mjs` and `learning-mark.mjs` with `--ledger` now begins `TRIAL, not a verdict: ` before PASS or MISS, also in `--markdown`. "No verdict: ..." lines and all real verdicts read as before. `tests/marks.test.js`, `tests/learning-mark.test.js` and `tests/first-block.test.js` hold it. The helpers first ask for that line with the word that fits the exit code, then take the prefix off, so the older assertions stand. One assertion changed: the comparison of `render()` with the printed text now uses the untouched text. Planted: without the prefix, `marks` fails 12, `learning-mark` 4, `first-block` 1; with the prefix on real verdicts too, `marks` and `first-block` fail 1 each.

3. Held-out line: `tests/held-out.test.js` now also catches exponents and hexadecimal. I planted 14 spellings in `paired-check.mjs`, one at a time (such as `5e5 + 1`, `500_001`, `500001n`, `50e4 + 1`, `.5e6`, `0x7A121`), and each failed the test. It still reads text: a product like `5 * 100000` would pass. The tool is restored and is byte for byte that of `656aa7a2`.

Tests at this head, each file alone (tests / pass / fail):
- marks 25 / 25 / 0
- marks-real 2 / 2 / 0
- paired-check 258 / 258 / 0
- measure-plan 46 / 46 / 0
- learning-mark 11 / 11 / 0
- first-block 4 / 4 / 0
- held-out 9 / 9 / 0
- fill-plan 3 / 3 / 0
- code-key 2 / 2 / 0
- test-shards 7 / 7 / 0

`pnpm format:check` passes. No wall time in the shard table needs to change: marks 40 s, measure-plan 28, marks-real 16, learning-mark 15, paired-check 7, first-block 6, all below their entries.

Nothing changed under `src/`, `.github/` or `docs/`, nor in `AGENTS.md`. The verifier saw one changed line in `git diff --stat bfa54d4c HEAD -- src tests/fixtures`. Here that command prints nothing at this head, so I can't explain their line from my side; a leftover in their checkout is only my guess.

Not run: full `pnpm test`, build, coverage, the chain with real rows. No block registered and no held-out seed raced.

---

Checked by the orchestrator at 13:56 UTC on 2026-12-25 with git alone: the head is `12af537634338b1943284f7b53432ebad9ac2a12`, three commits on `3bcb59f5`, seven files (+40, -15: `CONTRIBUTING.md`, `scripts/relate/learning-mark.mjs`, `scripts/relate/marks.mjs` and four test files); `git diff --stat bfa54d4c 12af5376 -- src tests/fixtures .github docs AGENTS.md` prints nothing; `scripts/relate/paired-check.mjs` equals that of `656aa7a2`. The tests were not re-run by the orchestrator; the verifier looks at this round next.
