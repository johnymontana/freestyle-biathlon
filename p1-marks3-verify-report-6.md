<!-- The judging tools: the verifier's short look at the last small round (3bcb59f5..12af5376), word for word. Received 2026-12-25 14:04 UTC. -->

**Fit for a held-out run.** Head `12af5376`, fresh checkout. No must-fix, no should-fix.

1. **Run book** [read]: both sentences are in place, and the list says six, this case sixth. No step is contradicted. One wording: "After a lost run" still ends "only a ruling in the pull request can settle that mark", while the new text says "stop there and ask the maintainer". Same meaning, two phrasings.
2. **Trial's last line** [run]: both heads on three made-up folders (level, miss, 60 fps gap), 30 outputs each, keys and commit masked. All real outputs, all JSON and every "No verdict" are identical. Each trial with a result differs in its last line only, by the prefix, `--markdown` too. Exit codes equal: 10, 11, 0, 1, 2.
3. **Changed assertion** [run]: no test is weaker. Prefix missing: `marks` 12 fail, `learning-mark` and `first-block` 5 together. Prefix on real verdicts: 1 in `marks`, 1 in the other two. My own (prefix missing in markdown only): `marks` 6 fail.
4. **Held-out test** [run]: caught `5_00_001`; missed `5.00001e5`, `0b1111010000100100001`, `1e6 / 2 + 1`, `499_999 + 2`. None matters: nobody writes them by accident. The likely slip, the old 100001, passes this text test, but `paired-check`'s own tests caught it last round. It reads only `.mjs` files directly in `scripts/relate` [read].
5. **Nothing else moved** [run]: both git comparisons print nothing.
6. **Switches: no hole in an honest run, but nothing checks them** [run]. I set `routes`, `payoffs`, `trials` and `hazards` to true in every `report.json`: all three tools exit 0, PASS. With `switches` deleted, `marks` and `paired-check` still PASS; `learning-mark` refuses, as it reads `knows` only. In a real run `compare.mjs` works the switches out from its settings and the code [read]. The settings are checked, both keys tie the code to the registered commit, and tests there pin the built mind. So it takes a forged report, or a commit registered with failing tests. Smallest check: in `readCell` of `marks.mjs`, compare `switches.mind` with a written-out object, beside `RACED`. It changes both keys, so before the first block or not at all. I would not hold the run for it.

**Tests, each file alone** [run], tests/pass/fail: `marks` 25/25/0, `learning-mark` 11/11/0, `first-block` 4/4/0, `held-out` 9/9/0.

**Not checked:** full `pnpm test`, build, format, coverage, Node 24, anything on GitHub, and the comparison review's own findings (its compare-1 test would also change the code key).
