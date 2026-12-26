# Range playtest checklist

Use this list for the human playtest of the [graded range](gameplay.md#graded-range) ([#329](https://github.com/johnymontana/freestyle-biathlon/issues/329)). It adds to the [playtest protocol](playtest.md): keep its consent note, player codes and export. The graded range is the default, so the address needs no `?range=2`.

## Before the round

- [ ] Five players: two new to the game, two regulars, one who knows biathlon. Codes P1 to P5. Write down which codes are new players and which are regulars, because the log does not say.
- [ ] Devices: at least one phone (touch), one mouse and keyboard, one gamepad. Unplug or turn off a gamepad nobody is using: the log counts a run as `pad` when one is connected as the run starts. Press a button on the gamepad in use before the first run, so the browser reports it.
- [ ] Each device opens `?playtest=P<n>`, and the last player's log is exported and cleared.
- [ ] Fresh profile on each device, so every range card shows. Practice then offers grade 1 only, and later the grades reached and the next.
- [ ] Settings left at their defaults: **Zero the sight for me** off, **Range help** on Standard, **Aim assist** on, **Difficulty** on Standard, **Quick Run event** on Race. The log keeps the first three for each run.
- [ ] One dry run by one person through courses 1 to 3 and one heat. Make the report from it and check its range tables fill.

**What the log captures.** For each range the log holds the targets hit, shots, spares used, seconds, penalty loops, breath holds, sight clicks and arrival pulse. For each run it holds the course's grade, the two range settings, aim assist and aim mode, and whether the run was assisted ([the full list](playtest.md#what-the-log-holds)). The observer does not copy these. The observer writes down what the log leaves out: practice sets, Time Challenge medals, places in heats, range cards, and what the player says and does.

## Session order

- [ ] **Practice, new players only.** One set of five prone at grade 1 from **Practice** on the title screen. Practice is not logged, so write down the hits.
- [ ] **Courses 1 to 13 alone, in order** (`?playtest=P1&run=1&rivals=0` to `?playtest=P1&run=13&rivals=0`). One finished run each; the player may retry. Split over two sittings if needed, breaking after Lake McDonald (7). Leave out Iceberg Lake (14): it shares grade 8 with Piegan Shoulder, so it adds no new idea, and after Rising Wolf it would answer “easier” to the first question.
- [ ] **Three heats with seven rivals:** Logan Pass, Lake McDonald and Rising Wolf (`?playtest=P1&run=1&rivals=7`, then `run=7` and `run=13`), at Standard difficulty.
- [ ] **Time Challenge, regulars only.** One each on Logan Pass, Hidden Lake and Reynolds Creek (`?playtest=P1&run=1&format=time`, then `run=2` and `run=3`), and one on a course from Numa Woods on. Only a Time Challenge gives a medal for time. Write down the medal.
- [ ] Export the log file after the last run.

## Observer sheet

One row per range. The log has the numbers.

| Player | Course | Alone or heat | Stage | Card read, skipped or timed out | Asked for help with | What the player said about each miss | What the observer saw |
| ------ | ------ | ------------- | ----- | ------------------------------- | ------------------- | ------------------------------------ | --------------------- |
|        |        |               |       |                                 |                     |                                      |                       |

For each heat also note the player's place, and whether a place changed at a range. For each Time Challenge note the medal. Note any setting the player changes, and when.

## Ask after every course

1. Was the shooting harder than on the last course? (harder, same, easier)
2. For each miss: was it your fault? (yes, no) If no, what caused it?
3. What was new at this range, and did you understand it?

## Watch for at each grade

| Grade | Course          | Check                                                                                                                                                     |
| ----: | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
|     1 | Logan Pass      | Finds breath hold unprompted. Understands prone first, standing second.                                                                                   |
|     2 | Hidden Lake     | Notices the pulse on the run-in and eases off before the range, or says why not.                                                                          |
|     3 | Reynolds Creek  | Notices recoil and the bolt delay. Any shot pulled by firing mid-swing?                                                                                   |
|     4 | Many Glacier    | Sees the wind flag and the wind in the panel.                                                                                                             |
|     5 | Two Medicine    | Finds **Load** when the magazine is empty. Finds **Leave**.                                                                                               |
|     6 | Bowman Lake     | Understands “half zeroed”. Finds the sight clicks on their device. Clicks the right way, about two more.                                                  |
|     7 | Lake McDonald   | Waits for a lull in a gust, or holds off.                                                                                                                 |
|     8 | Piegan Shoulder | Notices two spares, not three. On a gamepad, mouse or keyboard, notices aim assist is gone.                                                               |
|     9 | Numa Woods      | Notices the sight is no longer zeroed at all, and that the wind's side can flip.                                                                          |
|    10 | Josephine Bowl  | Copes with one spare.                                                                                                                                     |
|    11 | Garden Wall     | Reaction to no spares: fair or punishing?                                                                                                                 |
|    12 | Mount Brown     | Notices a shakier hold, and on touch that aim assist is gone. The card says the tremor grows through the bout; the game only makes the whole hold larger. |
|    13 | Rising Wolf     | Still wants to shoot it again after a bad range.                                                                                                          |

## Things the scripts could not judge

These were tuned against scripted shooters or chosen without a person playing. Each needs a yes, a no or a number from the round.

- [ ] **Half zero at grades 6 to 8.** Does Two Medicine to Bowman Lake feel like a step or a wall? Do players understand that the game resets the clicks at each range there, and that from Numa Woods their clicks carry to the second range?
- [ ] **Time Challenge medals.** Do regulars win a medal on Logan Pass, Hidden Lake and Reynolds Creek about as often as they expect to? Can the best player reach gold?
- [ ] **Medals from grade 9.** Does the medal there, or its absence, read as earned or as unfair?
- [ ] **Range card.** Is 15 seconds long enough to read a card, and does anyone miss one because it went by itself? Does anyone not realise the race is paused?
- [ ] **Penalty loop.** Is 1.5 seconds a miss felt at all? Too light, too heavy?
- [ ] **Rivals at the range.** Do rivals look beatable at the range on each of the three heat courses? Does the player gain or lose places there, and notice?
- [ ] **Range time.** Does anyone feel rushed or bored on the mat?
- [ ] **Touch.** Release to fire against Tap to fire; reach of **Breath**, ◀ ▶, **Load** and **Leave** in portrait and landscape; whether a finger covers a target.
- [ ] **Gamepad.** Right stick speed at grade 13's small targets; D-pad clicks while holding LT.
- [ ] **Biathlon player.** What is wrong or missing against the sport: breath and pulse, prone and standing sizes, wind and clicks, spares, the loop?
- [ ] **Replay.** After one range, open the replay: does the sight trail match what the player remembers? Do they find the **Shooter** camera?
- [ ] **Practice.** Does a regular who struggles at a grade think to open practice, and does it help?

## Pass marks

From #329. The first column says where the answer comes from.

| Source                                   | Pass mark                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------- |
| Answers                                  | “Easier than the last course” is under 10% of the answers.                |
| Report, **Range grades**, regulars' logs | Regulars hit 85 to 95% at grades 1 to 4 and 65 to 85% at grades 10 to 13. |
| Report, **Ranges**, new players' rows    | New players hit at least 60% at grade 1 after the one practice set.       |
| Answers                                  | At least 80% of misses are called the player's own fault.                 |
| Report, **Devices at grade 13**          | No device's hit rate is more than 10 points below the others.             |
| Report, **Range grades**                 | Median range time is between 10 and 25 seconds.                           |
| Observer                                 | Nobody asks to turn the range off.                                        |

`hitRate` is hits a shot, as on the results screen, so a spare that fixes a miss still lowers it. `cleared` is the share of the five targets hit. #329 does not say which it means; judge by `hitRate`, which the scripted bands use, and give both in the report.

## After the round

- [ ] Run `node scripts/playtest-report.mjs path/to/round/` and add the observer sheets and answers below its tables. For the regulars' pass marks, run it again on the regulars' files alone.
- [ ] Write the report in `docs/`, with the tables per grade and per device. Keep logs and sheets out of Git.
- [ ] List every pass mark missed, with the tuning that answers it (`src/range-grades.js`, `src/marksmanship.js`, `PAR_SHOOTER` in `scripts/relate/bake.mjs`).
- [ ] After any tuning, run `pnpm relate:quality -- --range --gate` and bake the pars again with `node scripts/relate/bake.mjs --par 3,1b`. Rewrite the golden heats with `node scripts/relate/golden.mjs --write`, check that only the rules `3` and `1b` heats changed, and give the reason in the pull request.
- [ ] Settle the five decisions still open in [#306](https://github.com/johnymontana/freestyle-biathlon/issues/306). The sixth was settled on 2026-12-20.
- [ ] Freeze rules `3` in [ADR 0036](adr/ADR/0036.md)'s sense, and review the `status` of [ADR 0050](adr/ADR/0050.md), which is still `proposed`. Its `availability` is already `implemented`.
- [ ] Mark the `range` milestone closed in `scripts/relate/quality-bands.json`, so that the range gate fails CI instead of warning, and close #329 and #130.

The default was already switched to the graded range in #411, ahead of this round.
