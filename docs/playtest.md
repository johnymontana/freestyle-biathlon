# Playtest protocol

People judge whether Glacier Rush is fun. The race-quality numbers in the [balance report](balance.md#race-quality) say whether a heat was close. Only people can say whether losing felt fair, whether rivals seemed different from each other and whether they wanted another race. This protocol puts their answers beside a log of what they did (#196).

Hold one round at each gate on the [roadmap](https://github.com/johnymontana/freestyle-biathlon/issues/23):

| Gate | Round asks                                                             | Pass (start)                                                     |
| ---- | ---------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 1    | Race quality: was the race close, and did losing feel fair?            | Every session reports a close finish.                            |
| 2    | Telling riders apart: after two heats, can players name three riders?  | Players name three riders by sight or sound.                     |
| 3    | Minds against policy v2, blind (#30): “Which rider had it in for you?” | Players name the right rider more often with minds than without. |

The pass lines are start values. The maintainer sets them with the exit criteria in #197. After each round, link the report from the gate issue.

The [range playtest checklist](playtest-range.md) adapts this protocol for the graded range (#329).

## Who plays

- Five players a round. Two of them should not play racing games.
- One observer runs the session and fills in the sheet. The observer does not coach.
- Give each player a code, P1 to P5. Codes, not names, go in the log, the sheet and the report.
- Mix devices when the round allows: at least one phone and one keyboard player.

## Before the session

1. Read the consent note aloud and wait for a yes.
2. Open the game with the player's code: `https://<host>/?playtest=P1`, or `Glacier-Rush.html?playtest=P1` for the offline file. Without `?playtest` nothing is logged.
3. If the device was used for an earlier session, open **How to play → Playtest log** and choose **Clear log** after that player's file is safe.
4. Set up the round: the courses, whether the player rides alone, and for gate 3 whether minds are on. A Quick Run brings rivals unless the address has `&rivals=0` or the player chooses **Ride alone**, and the game remembers that choice, so put the number in the address: `&rivals=0` for a run alone. Rivals in the web build have minds, for example with `?playtest=P1&run=13&rivals=5`. Add `&relate=0` for the same rivals without them. Do not tell the player which.

### Consent note

> This is a test of the game, not of you. I will watch and take notes on what happens in the game. The game keeps a log on this device of your runs: courses, times, scores, falls, retries, where you stopped, how you shot at each range and the game settings. It also records the date and time of the session. It records no name, no audio, no video and no keystrokes, and it is not sent anywhere. At the end I will copy the log as a file. You can stop at any time, and you can ask me to delete your log and notes. Is that all right?

## Session script

About 30 minutes.

1. **Warm-up, 3 minutes.** Logan Pass (`?run=1`). Let the player find the controls. Answer only questions about controls.
2. **Runs, 15 minutes.** Logan Pass, then Rising Wolf (`?run=13`), then the player's choice. They may retry or quit whenever they like. Note retries and quits on the sheet.
3. **Gate task, 5 minutes.** Gate 1: two more runs on one course. Gate 2: two heats, then ask the player to name three riders. Gate 3: one block with minds on and one without, in an order the player does not know.
4. **Survey, 5 minutes.** Ask the questions below in order and write the answers in the player's words.
5. **Export, 1 minute.** Open **Playtest log** from the pause menu, the results panel or **How to play**, and choose **Export file**. The file is named `glacier-rush-playtest-P1-<date>.json`.

## Observer sheet

One row per run.

| Player | Run | Course | Retry? | Fell? | Quit at (phase, where) | What the player said | What the observer saw |
| ------ | --- | ------ | ------ | ----- | ---------------------- | -------------------- | --------------------- |
|        |     |        |        |       |                        |                      |                       |

Also note: any moment the player asked for help, any control they never found, and the first time they smiled or swore.

## Survey

Score each from 1 (not at all) to 5 (very), then ask why.

1. When you lost, did it feel fair?
2. Did the other riders seem different from each other? Name any you remember.
3. Was the finish close?
4. Did you want another race?
5. What was hardest to understand?
6. Gate 3 only: which rider had it in for you, and in which block?

## Make the report

Put every exported file for the round in one folder, then run:

```sh
node scripts/playtest-report.mjs path/to/round/
```

It prints one Markdown report with a table per player, per course, of quit points and of heats, and three on the graded range. `--json` prints the rows instead. Add the observer sheets and the survey answers below the tables, and link the report from the gate issue. Keep the logs and sheets out of Git.

The range tables read the runs at the graded range:

- **Ranges:** one row per player, course, stage and `alone` or `heat`, with the hit rate, the share of targets cleared, the median range time, the pulse, and the mean spares, breath holds, clicks and loops a range. `assists` lists the help in force in any of those runs: `aim` where the grade gives that device aim assist, `zero` for **Zero the sight for me** and `steadier` for **Range help → Steadier**.
- **Range grades:** the same across players for each grade, naming each course shot at it, with the hit rate prone and standing and the share of ranges shot in an assisted run.
- **Devices at grade 13:** the hit rate by `touch`, `pad` or `keys` (keyboard and mouse), and how many points it is below the best device.

`hitRate` is hits a shot, as the results screen gives it. A range the player quit from counts in the hit rate but not in the cleared share, the time or the loops.

## What the log holds

[`src/telemetry.js`](../src/telemetry.js) logs only with `?playtest` in the address. It keeps the log under `rush.playtest` in the browser's local storage until the player exports or clears it. It never sends anything over the network, and the browser smoke test checks that no request carries the log.

Each run records:

- the course, its run number, the rules version and whether it was a Quick Run or part of the tour;
- which retry it was, and its start time from the start of the session;
- the outcome: finished, or quit with where the player left (restart, menu or page), the phase and how far down the course;
- the run time, score, falls, tree strikes, hits, shots, gates and tricks;
- the settings that shape play: graphics quality and adaptive quality, aim mode, scope, assist, swapped and scaled touch controls, tilt and the performance monitor, and whether touch or a gamepad was in use;
- at the graded range, under `range`: the course's range grade; whether **Zero the sight for me** and **Range help → Steadier** were on; whether the run counted as assisted; and for each range reached:
  - the stage, prone or standing;
  - the targets hit of five, the shots fired and the spares used;
  - the seconds from the stop to skiing on, and the penalty loops skied, both empty for a range the player quit from;
  - how many times the player held their breath, and how many sight clicks they made. The clicks the game makes to zero the sight are not counted;
  - the pulse on arrival;
- a slot for a heat summary with the race-quality measures. The game does not fill it yet, even in a heat with rivals, so every run logs none. The report reads `place` and `measures` from it once it does; that shape is provisional.

The range record holds counts and times only, never which key was pressed or when. A breath hold is counted each time the hold starts, including when the player arrives with Shift still held from a boost. A run at the old range (`?range=1`) has no range record, and neither have logs made before it was added; the report reads both. Range practice is not logged.

A reload keeps the log and starts a new session in it, under the player code in the address. A run left by closing the page is recorded as a quit at `page`. A run cut off by a crash or a killed tab is recorded as a quit at `lost` when the game next opens. In the report a restart counts as a quit, and the run after it as a retry.

## Dry run

Before the first round, run the whole protocol with one person and make the report from their file. Fix the script or the sheet where the session stumbled.
