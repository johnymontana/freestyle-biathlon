# Architecture decision records

This directory is a [Relate Markdown vault](https://relatedb.ai/docs/guides/storage/obsidian-vault/). The [architecture overview](../../README.md#architecture) describes how the game fits together. The notes here explain why, what each choice costs and which source files and tests document its behavior.

The format follows the [Agent Memory ADR vault](https://github.com/neo4j-labs/agent-memory/tree/v1.0-graphrag-gds/docs/adr). The numbering and decisions belong to Glacier Rush.

## Decision index

| ID                  | Area         | Decision                                                                            |
| ------------------- | ------------ | ----------------------------------------------------------------------------------- |
| [0001](ADR/0001.md) | Distribution | Static web and standalone HTML builds                                               |
| [0002](ADR/0002.md) | Terrain      | One projected terrain grid for the atlas and race                                   |
| [0003](ADR/0003.md) | Simulation   | Small race steps independent of the display                                         |
| [0004](ADR/0004.md) | Terrain      | Shared snow field for geometry and ski contact                                      |
| [0005](ADR/0005.md) | Animation    | Skier pose from contact, tricks and impacts                                         |
| [0006](ADR/0006.md) | Replay       | Record state and reuse the rendered world                                           |
| [0007](ADR/0007.md) | Wildlife     | Repeatable habitat and randomized encounters                                        |
| [0008](ADR/0008.md) | Rendering    | A common weather field for light and shadows                                        |
| [0009](ADR/0009.md) | Audio        | Pre-rendered banks mixed in the browser                                             |
| [0010](ADR/0010.md) | Terrain      | Select and verify backcountry routes from the DEM                                   |
| [0011](ADR/0011.md) | Simulation   | One distance axis for the main course and forest forks                              |
| [0012](ADR/0012.md) | Rendering    | Distance-based detail and GPU instancing                                            |
| [0013](ADR/0013.md) | Rendering    | Regional material maps aligned to the elevation grid                                |
| [0014](ADR/0014.md) | Simulation   | Projected target hit testing and independent shooting rules                         |
| [0015](ADR/0015.md) | Simulation   | Stable course IDs, numeric links and personal bests                                 |
| [0016](ADR/0016.md) | Distribution | Publish the static Vite build and cache versioned assets on Vercel                  |
| [0017](ADR/0017.md) | Simulation   | Combine keyboard, analog and gesture input before the race step                     |
| [0018](ADR/0018.md) | Rendering    | Adapt rendering detail within a selected graphics profile                           |
| [0019](ADR/0019.md) | Distribution | Save complete static releases for installed and offline play                        |
| [0020](ADR/0020.md) | Animation    | Drive a Blender skier rig from the live pose solver                                 |
| [0021](ADR/0021.md) | Rendering    | Load editable wildlife and forest libraries from Blender                            |
| [0022](ADR/0022.md) | Rendering    | Layer regional scenery over the shared course grid                                  |
| [0023](ADR/0023.md) | Distribution | Compress the skier with the shared Blender export tools                             |
| [0024](ADR/0024.md) | Simulation   | Separate flight contact and tour progress from the ski race                         |
| [0025](ADR/0025.md) | Rendering    | Choose a local illustration when the title opens                                    |
| [0026](ADR/0026.md) | Simulation   | Raise the cruise ceiling and add a hands-off autopilot to the approach hover        |
| [0027](ADR/0027.md) | Distribution | Adopt Relate in stages behind one gateway                                           |
| [0028](ADR/0028.md) | Distribution | Ship baked lines and read-only course packs keyed by the lattice hash               |
| [0029](ADR/0029.md) | Simulation   | Keep rider minds and each heat's events in small relates of their own               |
| [0030](ADR/0030.md) | Simulation   | Resolve rider interaction in the heat after each rider's race step                  |
| [0031](ADR/0031.md) | Animation    | Keep the cast in a vault and dress every rider from one skier model                 |
| [0032](ADR/0032.md) | Rendering    | Give each graphics profile a rider budget with lower detail levels for rivals       |
| [0033](ADR/0033.md) | Audio        | Place race sounds on riders and let the music follow the race                       |
| [0034](ADR/0034.md) | Simulation   | Keep progression in one versioned local profile                                     |
| [0035](ADR/0035.md) | Simulation   | Compose competitive heats from one Race per rider                                   |
| [0036](ADR/0036.md) | Simulation   | Race formats, win rules and the rules version                                       |
| [0037](ADR/0037.md) | Simulation   | Make the racing line count: bends and groomed snow                                  |
| [0038](ADR/0038.md) | Simulation   | Type the forest forks as shortcut, air and safe branches                            |
| [0039](ADR/0039.md) | Simulation   | Hold riders before their race step and award shared crystals in the heat            |
| [0040](ADR/0040.md) | Simulation   | Trick and boost economy v2: holds, chains and the Rush tier                         |
| [0041](ADR/0041.md) | Simulation   | Run the circuit as three-heat events keyed by course id in the profile              |
| [0042](ADR/0042.md) | Simulation   | Run each event format as a named heat configuration, with a stored best ghost       |
| [0043](ADR/0043.md) | Simulation   | Save a heat as a capture file and load it into the heat event graph                 |
| [0044](ADR/0044.md) | Simulation   | Scale the player win-rate bands with the field size                                 |
| [0045](ADR/0045.md) | Simulation   | Compute the simulation and course building with portable maths                      |
| [0047](ADR/0047.md) | Distribution | Keep rivalry history in one durable career store owned by a worker                  |
| [0048](ADR/0048.md) | Map          | Draw every 2D map as a light winter relief from one style module                    |
| [0049](ADR/0049.md) | Simulation   | Freeze flight rules 1 and grade the tour's flying by landing site                   |
| [0050](ADR/0050.md) | Simulation   | Model biathlon shooting in target units behind a range rules flag, graded by course |
| [0051](ADR/0051.md) | Simulation   | Let rider minds name a tactic through a fixed intent contract, one turn a frame     |
| [0052](ADR/0052.md) | Simulation   | Capture minded turns and measure the moves they change                              |
| [0053](ADR/0053.md) | Simulation   | Decide from current traffic and the last recorded snow before writing a turn        |
| [0054](ADR/0054.md) | Simulation   | Reprice each rider’s private route and learn from repeated contests                 |
| [0055](ADR/0055.md) | Simulation   | Compare a shortcut with the piste inside a transaction that rolls back              |
| [0056](ADR/0056.md) | Simulation   | Remember why a rider changed a belief or holds a grudge                             |
| [0057](ADR/0057.md) | Simulation   | Compose a field’s published knowledge during the countdown                          |
| [0058](ADR/0058.md) | Simulation   | Inspect race graphs through fixed reads and replay snapshots                        |
| [0059](ADR/0059.md) | Wildlife     | Let a jump that clears a crossing animal pass over it                               |
| [0060](ADR/0060.md) | Simulation   | Steer riders round trees they learned of and hold the choice until past them        |
| [0061](ADR/0061.md) | Simulation   | Price the edge of a shortcut in every baked line                                    |
| [0062](ADR/0062.md) | Distribution | Turn Relate on by default in the web build and never wait for it                    |
| [0063](ADR/0063.md) | Simulation   | Bring rivals to a plain Quick Run race and let the player ride alone                |
| [0064](ADR/0064.md) | Simulation   | Show the player what the rivals told them before the start                          |
| [0065](ADR/0065.md) | Simulation   | Tell the player on the results who knew of the ice and wells they skied over        |
| [0066](ADR/0066.md) | Simulation   | Start three rivals with a grudge against the player                                 |
| [0067](ADR/0067.md) | Distribution | Count page views on Vercel deployments only                                         |
| [0068](ADR/0068.md) | Distribution | Deny hotlinks in the repository and leave other bot limits to the dashboard         |

`status` tracks review (`proposed`, `accepted`, `rejected` or `superseded`). `availability` tracks the code (`planned`, `implemented` or `historical`). A record stays a proposal until a maintainer reviews it. Use current source and tests to establish behavior.

## Query the graph

Read the [numbered notes](ADR/) directly or use the [Relate CLI](https://github.com/relatedb/relate) 1.6 or later. From the repository root, run `relate --version`. Read-only queries on a fresh checkout require no server or import. The [ontology](ontology.yaml) maps each quoted four-digit `name` to an `ADR` node and each relationship in frontmatter to an outgoing edge.

List the decisions, then read the whole replay note. Keep the inner double quotes in the ID parameter to preserve leading zeros.

```sh
relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl \
  'MATCH (a:ADR) RETURN a.name, a.title, a.status, a.availability ORDER BY a.name LIMIT 30'

relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl \
  --param 'id="0006"' 'MATCH (a:ADR {name: $id}) RETURN a.title, a.status, a.availability, a.body'
```

Find implemented terrain records and the notes that refer to the projected grid. The second query follows incoming links to ADR 0002.

```sh
relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl \
  'MATCH (a:ADR {area: "terrain", availability: "implemented"}) RETURN a.name, a.title ORDER BY a.name LIMIT 20'

relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl \
  'MATCH (a:ADR)-[r]->(b:ADR {name: "0002"}) RETURN a.name, a.title, type(r) ORDER BY a.name LIMIT 20'
```

Inspect the prerequisites of replay and count relationships by type.

```sh
relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl \
  'MATCH (a:ADR {name: "0006"})-[:DEPENDS_ON]->(b:ADR) RETURN b.name, b.title ORDER BY b.name LIMIT 20'

relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl \
  'MATCH (a:ADR)-[r]->(b:ADR) RETURN type(r) AS link, count(*) AS total ORDER BY link'
```

Find the decisions that govern a source file. Each note lists repository paths under `governs`, taken from its evidence.

```sh
relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl \
  --param 'file="src/replay.js"' 'MATCH (a:ADR) WHERE $file IN a.governs RETURN a.name, a.title ORDER BY a.name LIMIT 20'
```

## Add a record

1. Read the relevant decisions and check the current source. Use a record for a lasting design choice or a change to a shared contract. Describe routine fixes in the pull request.
2. Choose the next four-digit ID above the highest numbered file in [ADR/](ADR/). Keep the same ID in the filename, quoted `name`, heading and index. Never recycle an ID.
3. Create `ADR/NNNN.md` using the format below. Replace placeholders and use an existing area where possible. Omit irrelevant relationship keys. Include both the typed link for Relate and the ordinary relative link for GitHub.
4. Write the rationale, trade-offs and links to evidence. Update the index and run the checks below. Edit the Markdown directly with any writable vault session closed.

```markdown
---
type: ADR
name: 'NNNN'
title: 'Short decision title'
status: proposed
area: terrain
availability: planned
governs:
  - src/terrain.js
DEPENDS_ON:
  - '[[ADR/0002]]'
---

# ADR NNNN — Short decision title

## Context

What constraint led to this decision?

## Decision

What contract or approach should the project adopt?

## Reason

Why does it fit? Include alternatives when useful.

## Consequences

What must stay consistent? What costs or limitations follow?

## Evidence

[Terrain sampler](../../../src/terrain.js) · [ADR 0002](0002.md)
```

## Review and replace

- `DEPENDS_ON` points to a prerequisite. `REFINES` adds detail to a decision that still applies. `SUPERSEDES` points from a replacement to the earlier record.
- Start with `status: proposed`. Record a maintainer’s acceptance or rejection with `decided: "YYYY-MM-DD"` and `decided_by: maintainer`, update the reason and link the review if available. Use `"not recorded"` for unknown historical dates or deciders. Omit both fields for proposals.
- When a replacement is accepted, mark the earlier record `superseded`, keeping its original ID, decision metadata and body. For a partial change, identify the rule being replaced and the rules that still apply.
- Update `availability` independently when a change ships or retires. A proposal may already be implemented.

## Verify

Run `node --test tests/adr.test.js` for local checks of metadata, targets and documentation links. Re-run the relevant read-only queries. The following query should return no decisions missing a reason.

```sh
relate query --database docs/adr --snapshot-format markdown --read-only --mode jsonl \
  'MATCH (a:ADR) WHERE a.status <> "proposed" AND NOT (a.body =~ "(?ms).*^## Reason[ \\t]*\\n\\s*[^#\\s].*") RETURN a.name, a.title ORDER BY a.name LIMIT 30'
```

Keep only Markdown and `ontology.yaml` in the vault. Local Relate state, generated indexes, logs and locks stay out of Git.
