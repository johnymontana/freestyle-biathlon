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
| `heats.byRiskAppetite`      | Runs, mean score, forest forks and tree strikes per run for cautious (risk under 0.35), balanced (under 0.65) and bold riders. A bold rider should not score far below the others. |
| `heats.overtakesPerKm`      | Passes per kilometre by course. Low rows are processions.                                                                                                                          |
| `heats.treeStrikesByCourse` | Runs, tree strikes and strikes per run by course. Strikes should come from a few courses, not all of them.                                                                         |
| `heats.strikeStations`      | The ten lattice stations (`STEP` m apart) with the most tree strikes on one course. The course defaults to the one with most strikes per run.                                                          |
| `heats.scoreSpread`         | Mean score of the first-place rider minus the last-place rider, by course. A negative spread means the winner scored less than the last rider.                                     |
| `heats.hitsByAccuracy`      | Mean hits and bullseyes per run for low (under 0.55), medium (under 0.75) and high accuracy riders.                                                                                |

## Explore with the native CLI

The native `relate` CLI can read the heats file directly, without loading it into a store. `--fetch-params` binds the whole file to a parameter:

```sh
relate query --database .cache-assets/relate/heats.rl --fetch-params heats=.cache-assets/relate/heats.json \
  'UNWIND $heats.heats AS h UNWIND h.riders AS r
   RETURN h.course AS course, round(avg(r.score)) AS meanScore ORDER BY meanScore DESC'
```

To keep the graph, run the statements from `src/relate/statements/heats.js` against that database: the indexes first, then `heats.loadHeats` with `$heats` set to the heats (each given a `key` of course and seed, and each rider a run `key` of the heat key, a slash and the rider id), then `heats.loadEvents` in batches of 2,000 with `run` set to the run key and `station` to the nearest lattice station. `scripts/relate/heats-graph.mjs` does exactly this. Keep event predicates in `WHERE` (relatedb/relate#2165).
