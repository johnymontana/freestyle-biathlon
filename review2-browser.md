# Second review of #432, area `browser`: the web build, the offline file, the marks measured in a browser, the guides

The first round's report of this area is `review-r1-browser-report.md`; its findings are B1 to B8.

## Your area

- how the page loads Relate: `src/main.js`, `src/relate/engine.js`, `world.js`, `pack.js`, `race-client.js`,
  and the race worker as the build ships it;
- `vite.config.js`, `scripts/offline.mjs`, `scripts/size-budget.mjs` and `.json`;
- `tests/browser/`, `tests/e2e/`, `tests/circuit/`, `tests/distribution.test.js`, `tests/relate-off.test.js`,
  `tests/relate-world.test.js`, `tests/mind-late.test.js` if your commit has it, `scripts/relate/memory-probe/`,
  and the jobs that run them in `.github/workflows/ci.yml` and `mind-frames.yml`;
- the guides: `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `docs/gameplay.md`, `docs/balance.md`,
  `scripts/relate/memory-probe/README.md`, and the decision records in `docs/adr/` that the pull request
  adds or edits. `compare` and `judging` check the passages on comparisons and held-out runs in depth;
  you check that those agree with the rest.

## Check at least

1. **Without `?relate=1`, nothing of Relate is fetched.** The switch must be on only when the first
   `relate` value in the address is exactly `1`. Serve the build and log every request: no `relate`, `relate=0`,
   `relate=true`, `relate=0&relate=1`; a run alone, a heat, a Pursuit, a Circuit heat, a second run after the
   menu. What of this do the tests cover, and do they fail when you take the guard away in your copy?
2. **`Glacier-Rush.html` must hold nothing of Relate**, and the web build's statements must sit only in
   chunks loaded on demand. Search the offline file and the scripts every visit loads for each of these names:

   ```sh
   cat src/relate/statements/*.js | tr '\n' ' ' | grep -oE "statement\( *'[^']+'" | cut -d"'" -f2 | sort -u
   ```

   It misses names built from templates: search for `career.restore` too.

   Then force modules into the offline file, in your copy: a statement module that
   `tests/distribution.test.js` names, one it does not, and a module of `src/relate/` without statements, each
   with and without `if (!__RELATE__)` around the import. Which does the test notice, by which assertion?
3. **`src/main.js`.** `git diff origin/main...HEAD -- src/main.js` may show only the change #432
   inherited in `stepRace`, around the mind's frame call, and `git diff 53fa118..HEAD -- src/main.js`
   nothing but what came from `main` (decision 7). Say what each changed line does in the
   countdown, the race and after the finish.
4. **The marks at four times slowdown.** Read `tests/browser/frame-budget.spec.js`, `race-worker-cpu.js`
   and the reader of the saved heat log (`git ls-files | grep tree-log`).
   - Say what each count means (turns, on time, late, missed, finished, committed, failed, empty, unread)
     from the code that adds to it in `src/relate/minds.js`. Compare with "Committed turns" and the hard marks
     in `review2-common.md`. Is every limit in the test the mark's limit?
   - Try to make the test pass on a broken game. In your copy, one at a time: make every second decision
     read fail; never count a late turn; make records fail; slow only the page. Rebuild after a change under
     `src/`. `RACE_SECONDS=15` shortens a heat for such trials; a mark needs the full 60. Run the unchanged build at
     that length first; if it fails there (the 4x check needs 150 finished turns), lengthen the heat.
   - How and when is the slowdown of page and worker measured, and what happens to a sample that falls
     short? Can a sample be dropped because its result was bad? Does the job's time limit leave room for all
     the samples the test may ask for, at the speed GitHub's log shows?
   - At `THROTTLE=1` the test checks the countdown. Does it change the page's clock there? Would it fail
     for a start gate that is too slow, and for a tip that is never delivered?
   - Would a change to any file this check is built from start the workflow "Race engine frame
     measurements" (`mind-frames.yml`)?
5. **What GitHub measured for this commit.** Judge the marks from that workflow's job `measure (4)`,
   which slows page and worker **(claim)**; CI's job `browser` slows the page alone. Search the log for
   `Measured slowdown`, `Not pooled`, `4x records` (pooled counts, about 15 lines) and `4x decision deadline`,
   and recompute each share from the counts. Read memory from the job `mind-memory`. CI's `frames` job is a
   different check.
6. **Memory.** Does `tests/circuit/memory.test.js` measure the mark: one Rising Wolf heat, seven minds as
   the game opens them, growth under 20 MiB? Compare its limits with `main`'s and say whether anything was
   loosened. In your copy, leak a few rows a heat, and separately switch tree learning off: does it fail?
7. **Size.** Give the room left on each line of `pnpm size`. If `scripts/size-budget.json` differs from
   `main`'s, the pull request must state the reason: for this only, and last, you may read its description
   (`gh api repos/johnymontana/freestyle-biathlon/pulls/432 --jq .body`).
8. **The guides and records, sentence by sentence,** wherever they say what a rider does, what is on or off,
   what a command does or prints, or what a check measures, including sentences the pull request did not touch
   but made false. Run the cheap commands. In particular:
   - all of "Rider minds" in `CONTRIBUTING.md`, the lines on Relate in `AGENTS.md` with its lists of test
     files (decision 23), and the sentences on `?relate=1` in `docs/gameplay.md`;
   - records 0051 to 0055, 0057 and 0060: does each say what runs by default and which option turns the
     rest on? Do the dated notes agree with the code and with each other?
   - does the new record meet `docs/adr/README.md` (front matter, typed links, index row)?
   - do the guides state the limits of the 4x check and of the measured effect?
   - figures from earlier runs: does the sentence say what was raced (courses, rules, pacing, seeds, and
     whether the graph or a JavaScript stand-in)? Do not open those runs; list the figures as not verified.
9. **In a real browser, a rival goes round a tree it saw struck.** See below.

## A heat in the browser

First as a player gets it: `pnpm preview` serves `dist/` on port 4173. Open `?relate=1&rivals=7&run=13`
(Rising Wolf) for at least a minute of race time, `?relate=1&rivals=3&run=1` (Logan Pass), the same without
`relate=1`, and `Glacier-Rush.html` from disk with the network off. Each must race without an error. Read the
console and the monitor's Relate line (key G). These heats draw random seeds: use them to look, not for figures.

To race a seed of your block, use the game's test hooks (`src/e2e.js`). Save this outside the checkout:

```js
// CHROMIUM_KEEP_GL_SWITCHES=1 node page.mjs <absolute path of the checkout> <seed> <log file>, while pnpm preview runs
import { readFileSync } from 'node:fs'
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
    // The pilot steers the player part of the time only, so that rivals stay ahead.
    const s = window.__rush.advance(1 / 30, { pilot: n % 90 < 25, settle: false })
    if (s.phase === 'done' || s.d > s.length - 25) return
    await new Promise((r) => setTimeout(r, 6)) // lets the race worker answer
  }
})
await page.keyboard.press('Escape')
const saved = page.waitForEvent('download')
await page.getByRole('button', { name: 'Save heat log' }).click()
await (await saved).saveAs(file)
await page.locator('#panel').getByRole('button', { name: 'Instant replay' }).click()
await page.locator('#replay').waitFor()
await page.getByRole('button', { name: 'Pause replay' }).click()
const { intents, riders } = JSON.parse(readFileSync(file, 'utf8'))
for (const { rider, t } of intents.filter((i) => i.holds?.length)) {
  await page.locator('#replayRider').selectOption({ label: riders.find((r) => r.id === rider).name })
  for (const at of [t, t + 1, t + 2, t + 3]) {
    await page.locator('#replaySeek').evaluate((el, v) => ((el.value = v), el.dispatchEvent(new Event('input'))), at)
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    await page.screenshot({ path: `${file}-${rider}-${at.toFixed(1)}.png` })
  }
}
await browser.close()
```

Keep the slices small: a long `advance` gives the worker no time to answer.
`node scripts/relate/load-capture.mjs <log file>` prints each hold with its cause. The script takes four pictures
of each rider that decided. Find one that saw a strike, decided and passed the tree; change the times and the
camera (`#replayAngles`) as you need, and use a window of 1280 x 720 for pictures you mean to show.
The scene stops drawing a tree on the piste once the **player** is past it (`src/forest.js`) **(claim)**, so pick a rival that got there first. A hold is a decision, not a turn of the
skis: show what the rider did. For the same seed with
tree learning off, set `knows: 'none'` in `MIND` (`src/relate/minds.js`) in your copy and build that; first race
one build twice on one seed, to learn whether a page heat repeats at all. If you cannot show it, say so.

## Run in full

`pnpm build`, `pnpm offline`, `pnpm size`, `pnpm test:e2e`,
`node --test tests/distribution.test.js tests/relate-off.test.js tests/relate-world.test.js tests/adr.test.js`,
`node --test tests/circuit/memory.test.js`. Then, with nothing else running:
`CHROMIUM_KEEP_GL_SWITCHES=1 THROTTLE=1 pnpm test:frames` and
`CHROMIUM_KEEP_GL_SWITCHES=1 THROTTLE=4 SLOW_RACE_WORKER=1 pnpm test:frames`. Your own timings are
**indicative only**: put them beside GitHub's, with the browser build and processor count.

## Add to the report

- A table of the marks: the mark, the test's limit, GitHub's figure (job id), yours, the measured slowdown,
  and what the figure does not show.
- The guide statements you checked, by file. A false one is a finding that quotes the sentence and the code.
