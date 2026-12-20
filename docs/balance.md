# Balance report

`pnpm relate:balance` answers balance questions about simulated heats in Cypher. It loads a heats file into an in-memory Relate store and prints one Markdown table per report. The statements are in `src/relate/statements/heats.js` and the loader is `scripts/relate/heats-graph.mjs`.

## Simulate

```sh
pnpm relate:heats -- --courses all --riders 8 --seeds 20
```

This runs real `Race` code for every rider, stepped together by [heat.js](../src/heat.js) and driven by the frozen `baseline` policy in [rivals/policy.js](../src/rivals/policy.js), and writes `.cache-assets/relate/heats.json` (`--out` changes the path). Each seed gives the same field on a course, so a rerun with the same flags gives the same file. Twenty seeds on all 13 courses is the full sample; `--seeds 5` is enough to try a change.

## Run the report

```sh
pnpm relate:balance
```

Options go after `--`: `--heats <file>` reads another heats file, `--course <id>` picks the course for the strike-station table, and `--json` prints each report's rows as JSON instead of tables.

## Read the tables

| Table                       | Question it answers                                                                                                                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `difficulty`                | Heats per difficulty (#153) and field size, with each scripted player level's win rate beside its band scaled to the field. The other tables pool difficulties and field sizes.    |
| `heats.byRiskAppetite`      | Runs, mean score, forest forks and tree strikes per run for cautious (risk under 0.35), balanced (under 0.65) and bold riders. A bold rider should not score far below the others. |
| `heats.overtakesPerKm`      | Passes per kilometre by course. Low rows are processions.                                                                                                                          |
| `heats.treeStrikesByCourse` | Runs, tree strikes and strikes per run by course. Strikes should come from a few courses, not all of them.                                                                         |
| `heats.strikeStations`      | The ten lattice stations (`STEP` m apart) with the most tree strikes on one course. The course defaults to the one with most strikes per run.                                      |
| `heats.scoreSpread`         | Mean score of the first-place rider minus the last-place rider, by course. A negative spread means the winner scored less than the last rider.                                     |
| `heats.hitsByAccuracy`      | Mean hits and bullseyes per run for low (under 0.55), medium (under 0.75) and high accuracy riders.                                                                                |
| `heats.quality`             | The race-quality measures below, averaged per course and field size.                                                                                                               |
| `heats.playerResults`       | Win rate, mean place and share of ski time within 30 m of a rival for each scripted player level, by course and field size.                                                        |
| `heats.shots`               | Shots, misses and miss rate per course and range, from the `shot` events that heats under rules 2 log (#149). Rules 1 heats log none.                                              |
| `boosting into a range`     | Under the graded range (`--rules 3`, #311): ranges reached after boosting inside the last 100 m against the rest, with the mean arrival pulse and the share of targets missed.     |

## Race quality

```sh
pnpm relate:quality
pnpm relate:quality -- --courses logan-pass,lake-mcdonald,rising-wolf --riders 6 --seeds 100 --player novice,average,expert
```

One command says whether a rule change made racing better. It simulates seeded heats (Logan Pass, four riders and 30 seeds by default), loads them into a Relate store, runs `heats.quality` and `heats.playerResults`, and prints each measure against its band in [`scripts/relate/quality-bands.json`](../scripts/relate/quality-bands.json). `--rules 2` runs the heats under rules version 2 (ADR 0036). `--start pursuit` staggers the start so the rider expected to be slowest goes first, with expected times from the previous heat of the same field on another seed, or from par with `--pursuit par`; `--start interval` sends riders 15 s apart and ranks them by net time. `--policy rival` or `--policy v2` races riders from the cast on the tuned rival policy or policy v2 (#152) instead of the seeded baseline field. With v2, `--difficulty easy|normal|hard` races that difficulty's riders under the heat director (#153, `src/rivals/director.js`). `pnpm relate:quality -- --fields` races the band file's `fields` matrix, each difficulty at four, six and eight riders with the average scripted player, and prints the player's win rate and mean place beside the leader's gap (`firstToSecond`) and `fieldWithin30` from heats of the same field with no player, with the win-rate band scaled to the field and whether the row falls inside it. It reports only and never fails. `--heats <file>` reads a heats file instead of simulating, `--bands <file>` reads other bands, and `--json` prints the rows.

```sh
pnpm relate:quality -- --gate
```

The bands are milestone exit criteria (#197). Each band names its milestone, and each measure prints `pass` or `fail`. `--gate` runs the settings under `gate` in the band file: gate 1 from roadmap #23, heats under rules 2 over 100 seeds on Logan Pass, Lake McDonald and Rising Wolf, with all three scripted players. Gate 1 asks for rider policy v2 (#152), so the gate's heats race riders from the cast on it, with their miss holds, as a Quick Run heat does, at Normal difficulty under the heat director (#153). A fail stops the command with exit code 1 only under `--gate` and only once its milestone is marked `"closed": true` in the band file. Until then it prints `fail (warns until Race 1 closes)`. Without `--gate` every fail is report only. Under `--gate`, a gate course or player level with no heats, or a band that names a measure the report does not have, stops the command whatever the milestone, because the gate could not judge it. CI runs `--gate` in its own job and adds the tables to the job summary. `fallsPerRider` is `falls` divided by the field size. The scripted players' win-rate bands are written for the field size under `playerField` (four riders), and each row is judged against its band scaled by that size divided by the row's: with eight riders the average player's 0.25 to 0.4 becomes 0.125 to 0.2, and with six 0.167 to 0.267 (#153). A larger field leaves the player a smaller fair share of wins. A solo heat has no band, and a failure names its field size. The bands start from the roadmap review's proposals and are tuned after the first playtest round ([playtest protocol](playtest.md)). When you close a milestone, set `closed` in the same pull request, so CI enforces its bands from then on.

The measures come from [`scripts/relate/race-quality.mjs`](../scripts/relate/race-quality.mjs), which watches each heat tick by tick. `pnpm relate:heats` stores them on each heat in the heats file.

| Measure                      | Meaning                                                                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `passesOnSnow`               | Overtakes while both riders ski. A pair changes order only once 2 m apart along the course.                                                                               |
| `closePasses`                | Passes on snow with the two riders within 2 m across.                                                                                                                     |
| `leadChanges`                | Changes of the leader, a rider 2 m clear of everyone else, after the first 6 s. Start-line ties and riders level on distance never count.                                 |
| `firstToSecond`              | Seconds between the first and second finishers.                                                                                                                           |
| `firstToLast`                | Seconds between the first and last finishers.                                                                                                                             |
| `within30`                   | Share of each rider's ski time with another rider within 30 m along the course, averaged over the field.                                                                  |
| `falls`                      | `fall` events. Zero until riders can fall (#148).                                                                                                                         |
| `rangeShare`                 | Share of all place changes made while the two riders were not both skiing, which means one shoots or waits at a range exit. Pooled over the heats, not averaged per heat. |
| `range1Share`, `range2Share` | The same share split by range: place changes at or just after the first range, and at or just after the second.                                                           |

`--player` adds heats with a scripted player in place of the first rider: `novice`, `average` or `expert`, from [`scripts/relate/players.mjs`](../scripts/relate/players.mjs). They stand in for a person, who reacts late, reads the course a short way ahead and aims with error. The game never imports them. The field measures come only from heats without a player. A heat in which a rider has not finished after 900 s is refused, and the run stops with an error, so no finish gap is measured without its slowest rider. On Logan Pass with four `baseline` riders the measures match the roadmap review: 0.17 passes on snow, 0.1 lead changes, 2.7 s first to second and 8.6 s first to last.

## Explore with the native CLI

The native `relate` CLI can read the heats file directly, without loading it into a store. `--fetch-params` binds the whole file to a parameter:

```sh
relate query --database .cache-assets/relate/heats.rl --fetch-params heats=.cache-assets/relate/heats.json \
  'UNWIND $heats.heats AS h UNWIND h.riders AS r
   RETURN h.course AS course, round(avg(r.score)) AS meanScore ORDER BY meanScore DESC'
```

To keep the graph, run the statements from `src/relate/statements/heats.js` against that database: the indexes first, then `heats.loadHeats` with `$heats` set to the heats (each given a `key` of course and seed, and each rider a run `key` of the heat key, a slash and the rider id), then `heats.loadEvents` in batches of 2,000 with `run` set to the run key and `station` to the nearest lattice station. `scripts/relate/heats-graph.mjs` does exactly this. Keep event predicates in `WHERE` (relatedb/relate#2165).
