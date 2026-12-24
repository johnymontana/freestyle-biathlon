<!-- Builder A's report on part 2 of work 2's piece A (page heats replayed in Node; the built game replayed in Node). A claim until verified. Received 2026-12-24 01:34 UTC. -->

# Report: work 2, piece A, part 2 (proofs 1 and 2)

## 1. Outcome

- **Proof 1 holds: 27 of 27 fresh page heats replay in Node with no difference**, answers compared. They cover 1x, 4x and 6x, 60 and 30 draws, 2 and 5 turns a second, and both rule sets.
- That includes the cases nobody had tried: **37 late turns, 198 answers with an error (81 of them stopped decision reads, each sent again), 6x, and 60 draws.**
- **Proof 2 holds: the built game itself replays in Node.** 2,071 steps of its own `stepRace` (countdown and 20 race seconds) gave the same messages and the same standings.
- **What this does not show:** a replay is told when each answer was handled. So these proofs show that the client, minds, queries and race are the same, not that the simulated worker's own timing is right. That is proof 3.

**Head: `512fc0d` on `claude/relate-pace-a`, pushed.** It merges `fb7cde8` (`d3d84a0`). BASE of part 1 is unchanged.

## 2. What changed

Only `tests/browser/pace.spec.js`. Against `fb7cde8`, my branch still differs in its five files in `tests/browser/` and in nothing under `src/`.

- `304d018`: after test 1, every heat is replayed through `runMindHeat` with `device: { replay }`. Two tests show that this can fail. `GAME=1` adds proof 2.
- `512fc0d`: fixes one of those two tests, which had no intent to change when a short heat logged none.

## 3. Proof 1 [run]

Eight minds, normal difficulty, mass start, whole heats, recorded at `304d018`. RW Rising Wolf, LP Logan Pass.

| Setting | Heats | Same | Messages | Answers with an error | Turns | Late | Records committed |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1x, 60 draws, 5 turns, rules 3 | RW, LP, seeds 1-2 | 4/4 | 19,073 | 0 | 10,810 | 0 | 2,114 |
| 1x, 30, 5, rules 3 | RW, LP, seeds 1-2 | 4/4 | 16,643 | 0 | 9,304 | 0 | 1,911 |
| 1x, 60, 2, rules 3 | RW, seed 1 | 1/1 | 3,438 | 0 | 1,191 | 0 | 696 |
| 1x, 30, 5, rules 3, second renderer | RW, seed 1 | 1/1 | 4,589 | 0 | 2,404 | 0 | 829 |
| 4x, 30, 5, rules 3 | RW, LP, seeds 1-2 | 4/4 | 10,968 | 11 | 7,278 | 0 | 1,706 |
| 4x, 30, 2, rules 3 | RW, seeds 1-2 | 2/2 | 4,318 | 5 | 2,113 | 1 | 1,264 |
| 4x, 60, 5, rules 3 | RW, seeds 1-2 | 2/2 | 6,683 | 19 | 3,969 | 7 | 1,505 |
| 4x, 60, 2, rules 3 | RW, seeds 1-2 | 2/2 | 4,974 | 12 | 2,292 | 3 | 1,329 |
| 6x, 30, 5, rules 3 | RW, LP, seeds 1-2 | 4/4 | 9,311 | 115 | 6,154 | 15 | 1,547 |
| 1x, 30, 5, rules 2 | RW, seed 1 | 1/1 | 4,544 | 0 | 2,358 | 0 | 864 |
| 4x, 30, 5, rules 2 | RW, seed 1 | 1/1 | 2,515 | 4 | 1,472 | 1 | 701 |
| 6x, 30, 5, rules 2 | RW, seed 1 | 1/1 | 2,061 | 32 | 1,159 | 10 | 613 |

- **Compared:** messages (name, op, graph, draw, digest, tx, pair, gap, place, error), draws, 856 intents, events, splits, finishes and counts. Because of notes N2 and N5, the spec also compares intents, events, splits, finishes and counts directly, without the tool.
- **Not compared:** page costs, worker times and `took`, which the replay is told, and what an answer held. A wrong answer would show only through what followed from it.
- Test 1 (Node without Relate) also holds in 27 of 27.
- No heat was refused and no record failed. **Both marks hold again** at 4x and 30 draws: 0 late of 7,278 at 5 turns, 1 of 2,113 at 2.

**It can fail**, checked in all 12 runs:
- One decision answer moved one draw later stops the replay, which names the message. In 6 of the 12 runs the moved answer also missed its tick, so it would have made the turn late.
- One changed intent is named as `intent 0`.

## 4. Proof 2 [run]

The built game at `?e2e&seed=1&relate=1&rivals=7&run=13`, 1x, one tick a call, the pilot as player. Node builds the heat again with `startHeat`, `mindedField` and the pilot, and steps T's loop with that player.

- **Same:** 1,461 messages with their answers, 165 of them records; the standings; the count of each kind of event; and the player's place, speed, tuck, hits and score. Three more full runs on other builds of the page's timing also matched.
- **It can fail:** another difficulty, two turns a second, no pilot, another seed, or a player's place off by 1e-6 m are each caught.
- **Limits:**
  - One course, one seed, rules 3, 1x. One tick a call, so it says nothing about 60 or 30 draws.
  - **The page stops drawing after loading.** With software drawing it managed only about 1.5 steps a second. Under `?e2e` the frame loop only draws and never steps the race [read].
  - Intents are compared only through the records and the race, since the page does not show them.
  - It waits for every loading message first, as I warned it should.

**Does the real game start its countdown while still loading? Not in the four starts I tried [run]:** the normal game, not `?e2e`, on Rising Wolf and Logan Pass, at 1x and 4x, with both cards dismissed at once. Nothing was open at the first draw. Loading ended before the line-up card appeared, by 0.7 to 3.4 s after the last loading message was sent. A Quick Run shows that card, which helps; the Circuit has its own flow and I did not try it.

## 5. Checks

| Check | Commit | Result |
| --- | --- | --- |
| Tests, in three parallel parts, then `tests/timing` alone; not as one `pnpm test` | `304d018` | 2,063 tests, 2,060 pass, **1 fail**, 1 skipped, 1 todo |
| `format:check` | `512fc0d` | pass |
| `build`, `offline` | `304d018` | pass |
| `pnpm size`, as the merge brings piece B's shipped edit | `304d018` | all ok; all JS 578.4 of 581.6 KiB (99.5%) |
| `BROWSERS=chromium pnpm test:career` | `304d018` | 8 of 8 |
| `pace.spec.js` with `GAME=1` | `512fc0d`, just before the commit | 6 of 6 |
| `pace-worker`, `pace-harness` or `slow-worker` in the built files | `304d018` | none |

- **The failure** is "early splits save a poll…" in `tests/race-client.test.js`, the unstable one you named. The file then passed 6 of 6 times alone. I did not touch it.
- `512fc0d` changes one browser spec, which `pnpm test` does not run.

## 6. Not verified

- Seed 3 of the original table, and 60 draws at 6x.
- Proof 3, any real device, and the pinned Chromium (this is build 1243).
- Proof 2 through a range, at a finish, slowed, or on another course.
- The frame test was not run again after merging B, though B changed `race-client.js`. **I suggest it runs before this lands.**

## 7. For you

**Commands,** for when the format goes to 3 and these must be made again. No trace is committed. On these machines add `CHROMIUM_KEEP_GL_SWITCHES=1` and point Playwright at `/opt/pw-browsers/chromium`.

```sh
# proof 1, one row; the settings are those of the table
THROTTLE=6 DRAWS=30 TURNS=5 RULES=3 COURSES=rising-wolf,logan-pass SEEDS=1,2 PACE_OUT=<dir> \
  node --test tests/browser/pace.spec.js
# the second-renderer row adds SLOW_RACE_WORKER=1
# proof 2, with the 20-second smoke heat
pnpm build && GAME=1 node --test tests/browser/pace.spec.js
```

- **Time:** 2.2 to 2.9 minutes a heat, the replay included. Proof 2 takes 40 seconds. The 27 heats took 72 minutes, one after another.
- **For the workflow:** only `GAME=1` needs a build. The exit code is also 1 when a replay differs, after the files are written.
- **For piece B:** I found nothing wrong in it. Its replay needed no change for page traces.
- **After the third round of the trace tool:** I need to merge it and record again. My spec uses `compareTraces` with `answers: true` for proof 1 and `minds: false` for test 1.

Tuning seeds 1 and 2 only. No held-out seed was raced.
