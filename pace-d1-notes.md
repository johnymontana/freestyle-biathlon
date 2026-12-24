# Notes on the brief of piece D1

Line numbers are at: B `f8926441`, T `a6ca1d1b`, comparison tool `761407e0`, #432 joined `a85a87de`, A's page `d2f22e0a`.

**What I ran.** Reading, and about 25 single heats (rising-wolf, seed 1, 8 riders) on a throwaway merge of the four commits, with the conflicts joined by hand. The clone is deleted. These are marked [tried]. One seed proves no equality in general; the brief asks the builder for more.

## a. Decisions taken

| # | Question | Options | Taken, and why |
| --- | --- | --- | --- |
| 1 | What the old paced cell is called | drop it; call it `none`; a word of its own | `--device instant`. `none` has the game's ticks and is another heat (contradiction 1). **For the orchestrator:** keep the word, or drop the old cell |
| 2 | Options with a default or without | `--device none` by default; no default | No default for `--device` and `--stale-delays`. A default would enter every report's `settings`, and the judges would refuse all unpaced cells (contradiction 6) |
| 3 | How a plan names a column | `devices` list beside `fps`; objects; one word | One word in `fps`: `"30-4x"`. A product of two lists races unwanted pairs, and blocks may not share seeds, so blocks could not repair it |
| 4 | Cell name | device after the rate; at the end; `id` in the name | `<plan>-r<rules>-<fps>-<device>[-stale]-<start>`. Unpaced names do not move. **For the orchestrator:** for D2 I suggest `<plan>-r<rules>-<fps>-<device>-<course>-<start>-<learning>` |
| 5 | Identity of the times | file hash; version number; hash of the numbers | Short hash of the plain numbers, scale and draws. `baselineKey` already hashes the source files, so the `id` is mainly for reports and for never pooling two tables |
| 6 | Stale: a warning or a needed option | warn only; `--stale-delays on` | Needed, as the design has it. It takes a value because the plan's gate reads arguments as pairs |
| 7 | `6x` | invent times; scale 4x; refuse | Refused until piece C measures it. `4x-by3` is the design's "three times 4x": times tripled, timeout rates not |
| 8 | Which minds may race on a device | all; the built one | The built one and its arms. The old mind stops for a missing time [tried]: `map.reprice`, `mind.rank`, `mind.shortcut` |
| 9 | Draws at 30 | even (3 ticks); mixed 3 and 4 (`mixedDraws(0.37)`) | Even, as in the design. **For the orchestrator, before any judged run:** B's builder recommends the mix as what a page does. It moves the control's overtakes by +2.32 [0.62, 4.03] (reported). One place in the code changes it |
| 10 | Which figures of "what a cell reports" come in D1 | D2 has them in the design's section 5 | D1, as you decided. Kept apart in a `pacing` block, so unpaced and `instant` bytes stay |
| 11 | The `delays` step without A's page | wait; take the page in; gate and stand-in | The gate refuses `delays` while the page is not in the commit; the step is tested with a stand-in |
| 12 | The committed plan `exp-arms-1` | leave bare rates valid; rewrite | Its paced columns become `60-instant` and `30-instant`, the heats it raced. The id stays, so nothing starts |
| 13 | Traces from a cell | through the script only; an option | New `--save-trace DIR`. Without it "a trace recorded in a cell replays" has nothing to test |
| 14 | Shard table | add entries; report times | Report only. B's own entry broke the table's test (reported) |

## b. Not settled

1. **Largest risk: the riders' graphs after a heat on a device.** The report of learned trees needs them, and nothing in the base reads them. The brief gives a cure that worked once [tried]: a wrapper around the engine inside `slowWorker`. All 8 riders were read (2 to 4 trunks each) and the trace was the same bytes with and without. If B's merge settles it otherwise, the brief says to keep B's way. **Tell B's builder**, who meets this conflict first.
2. **The start commit does not exist.** A trial merge of B and T had no conflict. The comparison tool then conflicts in `minds-runner.mjs` and `scripts/test-shards.mjs`; #432 at `a85a87de` also in `heat-runner.mjs`. The `minds-runner.mjs` conflict is where point 1 arises.
3. **B's independent verification was not in when I wrote.** What the brief says of B is reported or read, except the few [tried] items.
4. **The age of a decision** as the larger of 12 ticks and the late answer is my reading of the code. The builder must check it.
5. **How much the hand-set times mislead.** They are too short for heat graph writes and stories at 4x (10/25 ms against 26/91, 9/18 against 34/64, median/p95, reported). `4x-by3` may bracket it; nobody has shown that.
6. **Where the page runs on a GitHub runner** is reported by A's builder from one machine, not from a runner. The slowdown factors there are unknown.
7. **Cost.** "About 5 runner-hours" for the four columns, one arm and 100 seeds is my sum from B's reported speed. M1 and M2 replace it.
8. `paired-check.mjs` is on none of the four commits I read. The brief forbids the file by name all the same.

## c. Where the code contradicts the design

1. **The old paced cell is not `60-none` or `30-none`.** Design section 3 lists only those as cells without delay. In code a device always ticks 1/120 or 1/90 s (`minds-runner.mjs` 57 to 65 at B). Today's paced cell ticks 1/60 s, and its control has no `dt` (`compare.mjs` 265). Raced on one seed, they differ: 11 falls against 12 at 30 [tried].
2. **"This needs no new code in the game" holds, but the graph read after the heat does not work.** `compare.mjs` 302 to 304 calls `trunksIn(engine, rider)`; `mind-measures.mjs` 157 uses `mind.handle` as a graph. With a device it is a number: `db.execute is not a function` [tried]. Through the client: `Unknown race statement` [tried] (`src/relate/race-host.js` 68; the catalogs begin at 18).
3. **`--device 6x`** is in the design's option list. `DEVICES` has `none`, `1x`, `4x` (`slow-worker.mjs` 173).
4. **D1's file list is too short.** It also needs `slow-worker.mjs` (an export, the graph read), `effects.mjs` (rate alone at 58 to 63, the order at 136) and `fetch-measure.mjs` (pattern `EXPERIMENT`, 22). None of these is D2's.
5. **`CONTRIBUTING.md` 137** says the heat always steps at 60 Hz and `--fps 60` equals unpaced. Both end with D1. The brief has the builder report new wording.
6. **D1 cannot leave the judged path whole.** `measure-plan.mjs` 425 to 439 writes `--fps 30` and `60` without a device, so its paced cells are refused by `compare.mjs` before a heat. And `marks.mjs` 128 and `learning-mark.mjs` 117 refuse a report with a setting the plan does not name. So **register no judged plan from this branch between D1 and D2.** Judged runs of #432 come from #432's own branch and are not touched.
7. **`--mind present` on a device** cannot run (decision 8), though the design speaks of every column for "the mind".
8. **The ticks alone move the control.** The design says so for the judge (60 no longer equals unpaced). Seen here too: at both rates and both rules the control differs from unpaced on seed 1 [tried]. With even draws `runHeat` with `dt` and `runDrawnHeat` gave the same heat in all four cases [tried].
