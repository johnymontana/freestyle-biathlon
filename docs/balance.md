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

One command says whether a rule change made racing better. It simulates seeded heats (Logan Pass, four riders and 30 seeds by default), loads them into a Relate store, runs `heats.quality` and `heats.playerResults`, and prints each measure against its band in [`scripts/relate/quality-bands.json`](../scripts/relate/quality-bands.json). `--rules 2` runs the heats under rules version 2 (ADR 0036). `--start pursuit` staggers the start so the rider expected to be slowest goes first, with expected times from the previous heat of the same field on another seed, or from par with `--pursuit par`; `--start interval` sends riders 15 s apart and ranks them by net time. `--policy rival` or `--policy v2` races riders from the cast on the tuned rival policy or policy v2 (#152) instead of the seeded baseline field. With v2 or v3 (the graded range, `--rules 3`), `--difficulty easy|normal|hard` races that difficulty's riders under the heat director (#153, `src/rivals/director.js`). `pnpm relate:quality -- --fields` races the band file's `fields` matrix, each difficulty at four, six and eight riders with the average scripted player, and prints the player's win rate and mean place beside the leader's gap (`firstToSecond`) and `fieldWithin30` from heats of the same field with no player, with the win-rate band scaled to the field and whether the row falls inside it. It reports only and never fails. `--heats <file>` reads a heats file instead of simulating, `--bands <file>` reads other bands, and `--json` prints the rows.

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

## The graded range by grade

```sh
pnpm relate:quality -- --range
pnpm relate:heats -- --rules 3 --difficulty normal --courses all --riders 8 --seeds 20
pnpm relate:balance
```

The first command judges the graded range ([ADR 0050](adr/ADR/0050.md), #328) against the `range` section of the band file, and `--gate` makes a miss fail once the milestone is closed. CI runs it in a job of its own. `--seeds` sets the heats of every course. It measures two groups:

- **Reference shooters.** [`scripts/relate/shooter.mjs`](../scripts/relate/shooter.mjs) shoots each range through the player's own aim, breath and sight clicks, at a skill from 0 to 1 that sets its reaction, its aim error and which habits it has. `novice` (0.15) neither holds its breath nor clicks the sight. `club` (0.55) does both. `elite` (1) also arrives with a calm pulse, fires between heartbeats and waits for lulls. They are scripts, not people: the playtest in #329 has the last word.
- **The field.** Heats of eight riders of the cast on policy v3 under rules 3.

With `--rules 3`, `pnpm relate:balance` adds `range by grade`, one row per difficulty, course and stage: `hitRate`, `clean` (ranges with all five down), `time` and `slow` (median and 95th percentile seconds from the stop to leaving), `mat` (median seconds on the mat), `spares`, `misses` left standing and `penalty` seconds per range, `causes` of the missed shots, and `changes`, the place changes at that range per heat. `reference shooters` gives the same courses shot by the three scripts. A miss is put down to what it would not have missed without: the pulse, the wind, a pulled trigger, strain or pressure, and otherwise the hold itself.

Hit rates are percent of shots, prone / standing. Measured on 2026-12-22 with 100 ranges a stage for each shooter, 100 Normal heats on grades 1, 7 and 13 and 50 on the others, and 20 Easy and Hard heats a course:

| Grade | Course          | Novice      | Club        | Elite       | Club time | Easy field  | Normal field | Hard field  | Normal time | Place changes at a range |
| ----- | --------------- | ----------- | ----------- | ----------- | --------- | ----------- | ------------ | ----------- | ----------- | ------------------------ |
| 1     | logan-pass      | 94.9 / 97.7 | 100 / 100   | 100 / 100   | 10.6 s    | 88.6 / 85   | 90.5 / 88.1  | 91 / 89.1   | 14.1 s      | 28%                      |
| 2     | hidden-lake     | 91.2 / 92.4 | 100 / 100   | 100 / 100   | 10.6 s    | 86.8 / 82.1 | 89.8 / 85    | 90.6 / 86.2 | 14.3 s      | 42%                      |
| 3     | reynolds-creek  | 87 / 89     | 99.8 / 100  | 100 / 100   | 10.7 s    | 88.8 / 85.1 | 90.5 / 87.1  | 92.5 / 89.1 | 14.7 s      | 27%                      |
| 4     | many-glacier    | 82.1 / 81.9 | 99.8 / 99.6 | 100 / 100   | 10.7 s    | 88.3 / 82.7 | 90.3 / 85.3  | 92 / 86.7   | 14.9 s      | 34%                      |
| 5     | two-medicine    | 62.1 / 75.6 | 98.4 / 98.6 | 100 / 100   | 10.8 s    | 87.3 / 81.4 | 89 / 83.6    | 90.7 / 85.8 | 15.2 s      | 28%                      |
| 6     | bowman-lake     | 42.7 / 58.4 | 98.4 / 95.4 | 100 / 99.6  | 10.9 s    | 85.5 / 80.5 | 87.9 / 85.1  | 88.9 / 86.4 | 15.3 s      | 21%                      |
| 7     | lake-mcdonald   | 28.5 / 44.2 | 90.9 / 91.2 | 100 / 99.6  | 11 s      | 84.9 / 81.3 | 87.4 / 84.7  | 89.9 / 85.5 | 16.6 s      | 20%                      |
| 8     | piegan-shoulder | 16.3 / 37   | 79.9 / 86.6 | 100 / 99.4  | 11.7 s    | 83 / 76.8   | 87 / 79.9    | 88.8 / 82.6 | 17.2 s      | 28%                      |
| 8     | iceberg-lake    | 16.3 / 33.1 | 80.3 / 86.4 | 100 / 99.8  | 11.8 s    | 83.5 / 76.2 | 87 / 81      | 89.9 / 82.3 | 17.1 s      | 24%                      |
| 9     | numa-woods      | 3.4 / 22.4  | 57.2 / 70.4 | 100 / 97.3  | 15.7 s    | 80.4 / 76.9 | 84.7 / 78.4  | 87.3 / 81.9 | 17.3 s      | 26%                      |
| 10    | josephine-bowl  | 2.3 / 17.5  | 47.3 / 64.3 | 100 / 96.9  | 15.8 s    | 78.8 / 73.5 | 84 / 76.2    | 85.9 / 79.4 | 17.4 s      | 23%                      |
| 11    | garden-wall     | 1.4 / 15.4  | 37.8 / 58.8 | 100 / 91.6  | 14.9 s    | 77.5 / 73.4 | 82.4 / 78.1  | 86.3 / 79.9 | 17.3 s      | 21%                      |
| 12    | mount-brown     | 0.2 / 13.8  | 25.3 / 47.8 | 97.8 / 88.6 | 16.7 s    | 76.1 / 70   | 81.3 / 76.5  | 83.8 / 77.5 | 17.4 s      | 22%                      |
| 13    | rising-wolf     | 0.6 / 11    | 18.7 / 37.8 | 96.4 / 83.1 | 18.4 s    | 73.1 / 70.3 | 78.7 / 75.2  | 81.8 / 76.5 | 17.7 s      | 23%                      |

What it says:

- Every band passes. The three shooters never do better at a harder grade, club falls 72 points from grade 1 to 13, elite still hits 90% overall at grade 13, and novice hits 96% at grade 1.
- A novice, who never clicks the sight, falls by 10 to 18 points a grade from grade 4 to 9: 82, 68, 50, 36, 27 and 13% of shots over both stages. The sight is zeroed for the wind up to grade 5, for half the mean wind at grades 6 to 8 and not at all from grade 9. It was the player's to click from grade 6 before, and the novice fell 36 points there. Club and elite click the rest in while getting onto the mat, so their figures and the pars barely move.
- Club's median time clears the 10 s floor by 0.6 s at grade 1. A faster player is under it: elite takes about 9 s up to grade 6, and novice 9.2 to 9.7 s up to grade 3, since neither needs a second look at a large disc.
- Hidden Lake, a short course, makes 42% of its place changes at a range. The 20 to 40% band is judged on the three gate courses, and Lake McDonald sits at its lower edge.
- Hard hits at most 4 points more than Normal. Its riders are quicker on the mat and on skis rather than much sharper.

### Medals alone

A Time Challenge on the graded range is judged against the `1b` par, whose riders ski as the baseline field does and all shoot as `PAR_SHOOTER` in [`scripts/relate/bake.mjs`](../scripts/relate/bake.mjs): the reference shooter at skill 0.75, a club player with quicker hands and no elite habits. It is tuned so that the average scripted player wins about as many medals on the early courses as under rules 1 with the old range. An elite shooter in the par left it 8 in 100 on Logan Pass, and the `club` preset gave it 76. Runs of 100 that win any medal, 100 seeds a level, with the expert's golds:

| Course          | Average, rules 1 | Average, 1b | Novice, rules 1 | Novice, 1b | Expert golds, rules 1 | Expert golds, 1b |
| --------------- | ---------------: | ----------: | --------------: | ---------: | --------------------: | ---------------: |
| logan-pass      |               28 |          36 |               0 |          0 |                    41 |               44 |
| hidden-lake     |               48 |          47 |               0 |          0 |                    91 |               92 |
| reynolds-creek  |               59 |          65 |               0 |          0 |                    18 |               21 |
| many-glacier    |               99 |          98 |               0 |          1 |                    46 |               59 |
| two-medicine    |               91 |          93 |               0 |          0 |                    14 |               19 |
| bowman-lake     |               32 |          30 |               0 |          0 |                    11 |               19 |
| lake-mcdonald   |               87 |          77 |               0 |          0 |                    31 |               30 |
| piegan-shoulder |               87 |          73 |               0 |          0 |                    44 |               57 |
| numa-woods      |               93 |          60 |               3 |          0 |                    36 |               75 |
| josephine-bowl  |               87 |          38 |               6 |          0 |                    25 |               35 |
| garden-wall     |              100 |          87 |              26 |          7 |                    16 |               42 |
| mount-brown     |              100 |          73 |              18 |          0 |                    31 |               65 |
| rising-wolf     |               72 |          47 |               7 |          6 |                    29 |               41 |

From grade 9 an average player misses, and each miss is a lap, so it wins fewer medals than under rules 1. The table covers runs 1 to 13. Iceberg Lake has a `1b` par but has not been measured this way.

## Explore with the native CLI

The native `relate` CLI can read the heats file directly, without loading it into a store. `--fetch-params` binds the whole file to a parameter:

```sh
relate query --database .cache-assets/relate/heats.rl --fetch-params heats=.cache-assets/relate/heats.json \
  'UNWIND $heats.heats AS h UNWIND h.riders AS r
   RETURN h.course AS course, round(avg(r.score)) AS meanScore ORDER BY meanScore DESC'
```

To keep the graph, run the statements from `src/relate/statements/heats.js` against that database: the indexes first, then `heats.loadHeats` with `$heats` set to the heats (each given a `key` of course and seed, and each rider a run `key` of the heat key, a slash and the rider id), then `heats.loadEvents` in batches of 2,000 with `run` set to the run key and `station` to the nearest lattice station. `scripts/relate/heats-graph.mjs` does exactly this. Keep event predicates in `WHERE` (relatedb/relate#2165).
