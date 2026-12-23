You are a worker in the Relate rider-minds lane of johnymontana/freestyle-biathlon (the game "Glacier Rush"). An orchestrator session started you. You work alone on this machine, and nobody answers questions while you work.

Your instructions are on the branch `claude/relate-briefs`. That branch holds briefs only: it is not part of the code and is never merged. Read first, completely, in this order:

    git fetch origin claude/relate-briefs
    git show FETCH_HEAD:common.md

If the fetch is refused, try `git fetch origin +refs/heads/claude/relate-briefs:refs/remotes/origin/claude/relate-briefs` and read from `origin/claude/relate-briefs`.

Your job: you close one hole in the repository's CI on `main`, as a small pull request of its own that the maintainer asked for. **The hole:** the workflow `.github/workflows/ci.yml` has a job `coverage-tests` that runs the tests under coverage in three shards, and a job `coverage` that `needs` it and merges the shards' reports. `coverage` is one of the five checks the branch protection of `main` requires (`verify`, `browser`, `frames`, `coverage`, `quality`). When a shard of `coverage-tests` fails, `coverage` does not run: GitHub marks it skipped, and a skipped required check counts as passing. So a pull request with a failing coverage shard can be merged. This was seen on pull request #410 (Actions run 50941349697). **The goal:** the check named `coverage` concludes `failure` whenever any leg of `coverage-tests` did not succeed, and behaves as today when all legs pass. This job is outside the lane's usual files; the maintainer approved it. Read `common.md` for the rules that still apply to you (what you may push, what you never post).

Fixed for this run:
- BASE, your checkout: `c73508c600a61da3c65c4c2014321a9370151267`, the head of `main` (check with `git rev-parse HEAD`). Your branch: `claude/relate-ci-coverage`. Push only there.
- You change `.github/workflows/ci.yml` and nothing else, unless a test or a guide in the repository states how `coverage` behaves and would become untrue: then change that too and say so. No file under `src/`, `scripts/` or `tests/` changes for any other reason.
- You cannot start a workflow run, and you open no pull request. The orchestrator opens it and makes one proof run on a separate branch (your commit plus one deliberately failing test) to see `coverage` fail. Make that easy: say in your report exactly which one-line test file to add so that one coverage shard fails, and what each job should then conclude.
- No race is needed for this job. Never a seed of 100001 or above in anything you run.

Beyond the briefs, the orchestrator adds:

1. **Read first:** the whole of `.github/workflows/ci.yml`, every other file under `.github/workflows/`, `package.json` (the scripts `test:coverage` and whatever reads `COVERAGE_SHARD`), `scripts/coverage-summary.mjs`, and CONTRIBUTING.md and AGENTS.md where they describe CI. List every `needs:` in every workflow file, and say for each of the five required checks whether a failed, cancelled or timed-out dependency can leave it skipped. If another required check has the same hole, close it in the same way and say so; if a check that is not required has it, report it and leave it.

2. **What must hold after your change.** (a) Any leg of `coverage-tests` concludes failure, is cancelled, times out or is skipped: the check named `coverage` concludes `failure`, with a first line in its log that says which dependency did not succeed and why the job stops. It is never `skipped` and never `success` then. (b) All legs succeed: `coverage` runs exactly the steps it runs today, in the same order, with the same output. (c) The whole run is cancelled by a newer push (the workflow's concurrency group): say what `coverage` concludes then and why that is acceptable or not. (d) The job name `coverage` does not change, since the branch protection names it. (e) The pinned action versions stay as they are, with their comments. (f) A short comment in the workflow says why the job always runs, in plain words.

3. **Show that it is right without a runner.** You cannot run GitHub Actions here. So: check the file parses as YAML with a real parser; state the exact semantics you rely on (what `needs.<job>.result` holds for a matrix job when one leg fails, when one is cancelled, when the run is cancelled; what `if: always()` and `if: ${{ !cancelled() }}` do to a job whose dependency failed; that a failing step makes the job conclude failure), each with the passage of GitHub's documentation you take it from, fetched if your network allows it and otherwise marked as from memory. Where two forms would do, choose the one whose behaviour is documented most plainly, and say why. If the repository has a linter for workflows, run it.

4. **Do not widen the job.** No new job, no change to the shards or their number, no change to what is uploaded, no change to another job's steps or time limits. Another pull request of this lane (#432) also changes this file (the number of shards and how files are shared out); keep your diff as small as it can be so that the two merge without trouble, and say in your report which lines you touched.

5. **Hand-off checks:** `pnpm install --frozen-lockfile`; `pnpm format:check` (if the formatter covers workflow files, it must pass on yours); `node --test tests/distribution.test.js` and any test that reads the workflow files (search `tests/` and `scripts/` for `ci.yml` and `workflows`); `git diff --stat c73508c600a61da3c65c4c2014321a9370151267 HEAD` must show only the files you meant to change.

Your final message is your report in the form your briefs give, up to 9000 characters: the outcome first; the commit you pushed; the diff of the workflow in full; the table of `needs` and required checks; the semantics you rely on, each with its source; the one-line failing test for the proof run and what every job should conclude in it; what is not verified. Mark every figure as run by you, read, or inferred.

Also send the same report to the session that started you: call the `send_message` tool of the Claude Code Remote server with session_id "@parent" and the report as the message. If you do not have that tool, or the call fails, do not retry; just end with the report.
