You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md
    git show FETCH_HEAD:fix.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you fix **one finding of the independent review of pull request #432**: Relate code loads on a page that does not carry `?relate=1`. `fix.md` is your role brief. The finding and the orchestrator's ruling are below; there is no other job brief.

Fixed for this run:
- Your checkout is the head of pull request #432: 53fa118c0928a57b3c9550d31c4c5a46e5f4d95a (branch `claude/relate-decisions`; check with `git rev-parse HEAD`). It is called BASE here.
- The one branch you may push: `claude/relate-p1-b6`, created from BASE. Nothing else is pushed, no pull request is opened, nothing is posted on GitHub.
- You make NO change to `src/main.js`. The maintainer decided that this pull request adds no further edits to that file. Nor to `AGENTS.md`, `CONTRIBUTING.md`, anything under `docs/`, a workflow file under `.github/`, a budget, a limit, a frozen policy or a golden file.
- No heat needs racing for this job. If you race one to see a page work, use tuning seeds 1 to 100; never a held-out seed (100001 and above), never a pursuit start.
- Small commits, one purpose each, plain messages; never amend or rebase.

Beyond the briefs, the orchestrator adds:

1. **The finding, in the reviewer's words (finding B6, graded "should fix, already on `main`"):**

   > **Where:** src/main.js:1398 and :1789.
   > **What is wrong:** `relateWorlds` is guarded by `__RELATE__` but not by `relateOn`. A plain `?rivals=3&run=1` page fetches pack, lattice, lanes, course and statements from `assets/relate/` (10 KB). No WASM and no course pack. AGENTS.md:32 says "only with `?relate=1`". `main` fetches four of these; this PR adds lanes (87 bytes).
   > **How I showed it:** Playwright request log on both builds.
   > **What would settle it:** Guard it with `relateOn`.

   The rule it breaks is one of the maintainer's rules that do not bend: "Everything stays behind ?relate=1, in the lazy chunk, and out of Glacier-Rush.html."

2. **What the orchestrator read in the code (check it yourself).** At BASE, `src/main.js` line 112 imports `enabled as relateOn` from `./relate/engine.js`. Line 1398 is `const relateWorlds = __RELATE__ ? relateWorld(() => import('./relate/pack.js'), loadRelate) : null`, and line 1789 calls `relateWorlds?.open(course, signal)` on the loading screen whether or not the address carries the flag. `relateWorld` and `worldSlot` live in `src/relate/world.js`, which already imports from `./engine.js`.

3. **The ruling.** Cure it inside `src/relate/` (most likely in `src/relate/world.js`: an open that returns nothing at once, before the pack module or the engine is asked for, when Relate is not switched on by the address), so that `src/main.js` stays as it is. If the cure cannot be had without changing `src/main.js`, stop: report exactly which lines would have to change and why nothing under `src/relate/` can do it. The orchestrator then asks the maintainer.

4. **Fixed means all of these.** (a) In the web build (`pnpm build`, then `pnpm preview`), a page without `?relate=1` requests no file under `assets/relate/` and no Relate WebAssembly: on a plain run (`?run=1`), a run with rivals (`?rivals=3&run=1`, and `&run=13`), and through the menu into a heat of another format if you can drive one. Show the request log before and after. (b) With `?relate=1` everything is as before: the pack opens (the monitor's Relate line, key G, as the guides describe), minds race, and the same files are requested as at BASE; show the request log of `?relate=1&rivals=3&run=13` before and after. (c) The offline file `Glacier-Rush.html` still carries no Relate code (`pnpm offline`, `node --test tests/distribution.test.js`). (d) `pnpm size` before and after: all JavaScript stood at 578.7 of 581.6 KiB at BASE; never raise the budget; if the change cannot fit, stop and report.

5. **Tests that must exist afterwards.** (1) A unit test (in `tests/relate-world.test.js` or a new file) that an open asks for neither the pack module nor the engine when Relate is not switched on, and still does both when it is; read how `enabled` is worked out in `src/relate/engine.js` and keep the test honest in Node, where there is no address bar (inject the switch; do not stub the module under test). (2) A check in a browser on the built web bundle that a page without the flag requests nothing under `assets/relate/`. Put it where an existing CI job already runs browser specs (read `.github/workflows/ci.yml`, `package.json` and `tests/browser/`, `tests/e2e/` to find which job runs what; do not change the workflow). Say in your report which job will run it and how long it takes. (3) Show that each new test fails on BASE (paste the failing run) and passes on your commit.

6. **Look wider than the two lines.** After your change, list everything a page without the flag still requests whose path or content has to do with Relate (for example baked lines, which are meant to load without Relate, see `src/relate/lines.js`), and say for each whether it is meant. Search for any other place that reaches a Relate chunk without the flag (`git grep -n "import('./relate" src`, and the dynamic imports inside `src/relate/`).

7. **Checks before the push:** `pnpm install --frozen-lockfile`; `pnpm format:check`; `node --test tests/relate-world.test.js tests/relate-pack.test.js tests/packs.test.js tests/distribution.test.js tests/lines.test.js` and your new files; `pnpm build`; `pnpm offline`; `pnpm size`; the browser check; then the whole `pnpm test` once (about 25 minutes; one test is known to fail now and then at BASE and belongs to another fixer: `tests/race-client.test.js`; if it fails, run it again alone, report it and do not touch it).

Your final message is your report in the form your briefs give, up to 20000 characters: the outcome first; the commit you pushed; what changed, file by file; the request logs before and after, without and with the flag; each new test with its failing run on BASE and its passing run; pnpm size before and after; which CI job runs the browser check; everything a page without the flag still requests that has to do with Relate; what you did not verify. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
