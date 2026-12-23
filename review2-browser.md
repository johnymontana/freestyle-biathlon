# Second review of #432, area `browser`: the web build, the offline file, the marks measured in a browser, the guides

Read `common.md`, `review2-common.md`, this, then the first round's report (`review-r1-browser-report.md`).
Your finding ids are `browser-1`, `browser-2` and so on. The first round's are B1 to B8.

## Your area

- how the page loads Relate: `src/main.js`, `src/relate/engine.js`, `world.js`, `pack.js`, `race-client.js`,
  and the race worker as the build ships it;
- `vite.config.js`, `scripts/offline.mjs`, `scripts/size-budget.mjs` and `.json`;
- `tests/browser/`, `tests/e2e/`, `tests/circuit/`, `tests/distribution.test.js`, `tests/relate-off.test.js`,
  `tests/relate-world.test.js`, `tests/mind-late.test.js` if your commit has it, `scripts/relate/memory-probe/`,
  and the jobs that run them in `.github/workflows/ci.yml` and `mind-frames.yml`;
- the guides: `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `docs/gameplay.md`, `docs/balance.md`,
  `scripts/relate/memory-probe/README.md`, and the decision records in `docs/adr/` that the pull request
  adds or edits. The passages on comparisons and on held-out runs are checked in depth by the areas
  `compare` and `judging`; you check that they agree with the rest of the guides.

## Check at least

1. **Without `?relate=1`, nothing of Relate is fetched.** The switch is on only when the first `relate`
   value in the address is exactly `1`. Build, serve `dist/`, and log every request: no `relate` at all,
   `relate=0`, `relate=true`, `relate=0&relate=1`, a run alone, a heat, a Pursuit, a Circuit heat, and a second
   run after going back to the menu. Do the end-to-end tests cover these, and do they fail when you take the
   guard away in your copy?
2. **`Glacier-Rush.html` holds nothing of Relate**, and in the web build the statements sit only in chunks
   that load on demand. This lists the names of all statements; search the offline file and the entry chunk
   for each:
   `grep -rhoE "'[a-z]+\.[A-Za-z]+'" src/relate/statements | tr -d "'" | sort -u`.
   Then force modules in, in your copy: a statement module the tests name, one they do not name, and a module of
   `src/relate/` with no statement in it, each with and without an `if (!__RELATE__)` around the import. Say
   which of them `tests/distribution.test.js` notices, and by which assertion.
3. **`src/main.js`.** `git diff origin/main...HEAD -- src/main.js` must show only the move of the mind's
   frame call in `stepRace`. Say what each changed line does in the countdown, the race and after the finish.
4. **The marks at four times slowdown.** Read `tests/browser/frame-budget.spec.js`, `race-worker-cpu.js`
   and the module that reads the saved heat log (`git ls-files | grep tree-log`).
   - Write down what each count means (turns, on time, late, missed, finished, committed, failed, empty,
     unread) from the code that adds to it in `src/relate/minds.js`. Compare with "Committed turns" and the
     hard marks in `review2-common.md`. Is every limit in the test the mark's limit?
   - Try to make the test pass on a broken game. In your copy, one at a time: make every second decision
     read fail; never count a late turn; make records fail; slow only the page. Rebuild after a change under
     `src/`. `RACE_SECONDS=15` shortens a heat for such trials; figures for a mark need the full 60.
   - How is the slowdown of page and worker measured, when, and what happens to a sample that falls short?
     Can a sample be thrown away because its result was bad? Does the job's time limit leave room for all the
     samples the test may ask for, at the speed GitHub's log shows?
   - At `THROTTLE=1` the test has checks on the countdown. What does it do to the page's clock there?
     Would it still fail for a start gate that is too slow, or for a tip that is never delivered?
   - What does the saved-log part print, and could a reader take it for an effect or a check?
   - Which changed files start the workflow "Race engine frame measurements"? Would a change to any file this
     check is built from start it?
5. **What GitHub measured for this commit.** Judge the marks from the job `measure (4)` of that workflow,
   which slows page and worker **(claim)**. `measure (1)` slows nothing, `measure (6)` is reported only, and CI's
   job `browser` slows the page alone. In the log, search for `Measured slowdown`, `Not pooled`, `4x records`
   (pooled counts, about 15 lines) and `4x decision deadline`. Recompute each share from the counts. For
   memory read the job `mind-memory`. CI's `frames` job is another check, of draw counts and CPU phases.
6. **Memory.** Does `tests/circuit/memory.test.js` measure the mark: one Rising Wolf heat, seven minds as
   the game opens them, growth under 20 MiB? Compare its limits with `main`'s and say whether anything was
   loosened. In your copy, leak a few rows a heat, and separately switch tree learning off: does it fail?
7. **Size.** The room left on each line of `pnpm size`. If `scripts/size-budget.json` differs from `main`'s,
   the reason must be stated in the pull request: for this check only, and last, you may read its description
   (`gh api repos/johnymontana/freestyle-biathlon/pulls/432 --jq .body`).
8. **The guides and records, sentence by sentence,** wherever they say what a rider does, what is on or off,
   what a command does or prints, or what a check measures. Include sentences the pull request did not touch
   but made false. Run the cheap commands. In particular:
   - the subsections of "Rider minds" in `CONTRIBUTING.md`, the lines on Relate in `AGENTS.md`, and the
     sentences on `?relate=1` in `docs/gameplay.md`;
   - records 0051 to 0055, 0057 and 0060: does each say what runs by default and which option turns the rest
     on, and does a dated note under an old decision contradict it, or other text left standing?
   - does the new record meet `docs/adr/README.md` (front matter, typed links, index row)?
   - do the guides state the limits of the 4x check and of the measured effect?
   - figures from earlier runs: does the sentence name commit, courses, rules, pacing and seeds, and say
     whether the graph or a JavaScript stand-in raced? Do not open those runs; list such figures under "Not
     verified".

   `AGENTS.md` is the maintainer's file. Report a false sentence there like any other.
9. **In a real browser, a rival goes round a tree it saw struck.** See below.

## A heat in the browser

First the game as a player gets it: `pnpm preview` serves `dist/` on port 4173. Open `?relate=1&rivals=7&run=13`
(Rising Wolf) for at least a minute of race time, `?relate=1&rivals=3&run=1` (Logan Pass), the same without
`relate=1`, and `Glacier-Rush.html` from disk with the network off. Read the console and the monitor's Relate
line (key G). These heats draw random seeds.

For a chosen seed use the game's test hooks (`src/e2e.js`). Save this outside the checkout:

```js
// node page.mjs <absolute path of the checkout> <seed> <log file>, while pnpm preview runs
import { createRequire } from 'node:module'
const [root, seed, file] = process.argv.slice(2)
const { chromium } = createRequire(root + '/package.json')('playwright')
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const browser = await chromium.launch({ args })
const page = await browser.newPage({ viewport: { width: 480, height: 270 } })
page.setDefaultTimeout(600_000)
page.on('pageerror', (e) => console.log('page error', e.message))
await page.goto(`http://127.0.0.1:4173/?relate=1&run=13&rivals=7&capture=1&e2e&seed=${seed}`)
await page.locator('#start').click()
await page.waitForFunction(() => window.__rush?.state()?.phase === 'count')
await page.evaluate(async () => {
  for (let n = 0; ; n++) {
    // The pilot steers the player a quarter of the time, so that rivals stay ahead.
    const s = window.__rush.advance(1 / 30, { pilot: n % 90 < 25, settle: false })
    if (s.phase === 'done' || s.d > s.length - 25) return
    await new Promise((r) => setTimeout(r, 6)) // lets the race worker answer
  }
})
await page.keyboard.press('Escape')
const saved = page.waitForEvent('download')
await page.getByRole('button', { name: 'Save heat log' }).click()
await (await saved).saveAs(file)
await page.getByRole('button', { name: 'Instant replay' }).click() // then #replayRider, #replayAngles, #replaySeek
await page.locator('#replay').waitFor()
await page.screenshot({ path: file + '.png' })
await browser.close()
```

Step in small slices as here: a long `advance` gives the worker no time to answer. `node
scripts/relate/load-capture.mjs <log file>` prints each hold with its cause. Pick a rider that saw a strike,
decided, and reached the tree; follow it in the replay past the tree and take pictures. The scene stops drawing
a tree on the piste once the **player** is past it (`src/forest.js`) **(claim)**, so choose a rival that got
there first. A hold is a decision, not a turn of the skis: show what the rider did. For the same seed with tree
learning off, set `knows: 'none'` in `MIND` (`src/relate/minds.js`) in your copy and build that. First race one
build twice on one seed, to learn whether a page heat repeats at all. If you cannot show it, say so.

## Run in full

`pnpm build`, `pnpm offline`, `pnpm size`, `pnpm test:e2e`,
`node --test tests/distribution.test.js tests/relate-off.test.js tests/relate-world.test.js tests/adr.test.js`,
`node --test tests/circuit/memory.test.js`. Then, with nothing else running:
`THROTTLE=1 pnpm test:frames` and `THROTTLE=4 SLOW_RACE_WORKER=1 pnpm test:frames`. Your own timings are
**indicative only**: judge the marks from GitHub's logs and put yours beside them, with the browser build and
processor count. Describe a large disagreement as a finding.

## Add to the report

- A table of the marks: the mark, the test's limit, GitHub's figure (job id), yours, the measured slowdown,
  and what the figure does not show.
- The guide statements you checked, by file. Each false or outdated one is a finding that quotes the
  sentence and the code line against it.
