# Piece D1: the orchestrator's rulings on the brief's open points

1. **`--device instant` stays.** It is the old paced cell bit for bit, and the judged cells of pull request #432 are that cell. Later tables can then repeat them.
2. **Draws at 30: built even (three ticks a draw), as the design has it, with the mix behind the one place in the code that changes it.** Which of the two a judged column uses is decided before any judged run of work 2, from the tick counts per draw that the real-time page records at 30 draws a second at 1x and at 4x. Until then every table says which it used.
3. **The judged cell name for D2** is `<plan>-r<rules>-<fps>-<device>-<course>-<start>-<learning>`, as the brief's notes suggest.
4. **Register no judged plan from work 2's branch between D1 and D2.** Judged runs of #432 come from #432's own branch.
5. **For B's builder at the merge of #432's head** (not part of D1): the comparison reads each rider's graph after a heat, which fails on a device; a wrapper around the engine inside `slowWorker` cured it in one tried heat with the trace unchanged. And the test "every tool that builds a heat is known" in `tests/held-out.test.js` counts the calls of `guardSeed` in `minds-runner.mjs` as one, which B's two calls change.
