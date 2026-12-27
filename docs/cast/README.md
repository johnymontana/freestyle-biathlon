# The cast

This directory is a [Relate Markdown vault](https://relatedb.ai/docs/guides/storage/obsidian-vault/), like the [decision records](../adr/README.md). It holds the twelve computer riders of Glacier Rush and the four crews they ride for. [ADR 0031](../adr/ADR/0031.md) records why the cast lives here.

The notes are the source of truth. [`scripts/cast.mjs`](../../scripts/cast.mjs) turns them into [`src/rivals/cast.js`](../../src/rivals/cast.js), which [`src/rivals/personas.js`](../../src/rivals/personas.js) loads. The game never reads the vault, but the generated module carries every field, prose included, in the game bundle: about 2 KB compressed.

## Crews and riders

| Crew                             | Rider                                 | Role         | Jacket    | Signature |
| -------------------------------- | ------------------------------------- | ------------ | --------- | --------- |
| [Iceline](Crew/iceline.md)       | [Wren Aldous](Rider/rider-01.md)      | expert       | `#008fff` | cork      |
|                                  | [Tobin Reyes-Hart](Rider/rider-04.md) | novice       | `#b8c4ff` | spin      |
|                                  | [Juno Kask](Rider/rider-11.md)        | wildcard     | `#00c2c7` | cross     |
| [Old Growth](Crew/old-growth.md) | [Ilse Brandvold](Rider/rider-02.md)   | expert       | `#47965e` | flip      |
|                                  | [Pip Callaway](Rider/rider-03.md)     | novice       | `#7ae318` | daffy     |
|                                  | [Hollis Greer](Rider/rider-10.md)     | steady       | `#00585e` | grab      |
| [Stillwater](Crew/stillwater.md) | [Noor Halvorsen](Rider/rider-05.md)   | sharpshooter | `#5a2d91` | grab      |
|                                  | [Elias Moon](Rider/rider-08.md)       | cautious     | `#828fb4` | spin      |
|                                  | [Kestrel Abara](Rider/rider-12.md)    | contender    | `#00028a` | cork      |
| [Chinook](Crew/chinook.md)       | [Lio Fairweather](Rider/rider-06.md)  | showman      | `#c03ad8` | rodeo     |
|                                  | [Bram Kettle](Rider/rider-07.md)      | bold         | `#fff04a` | front     |
|                                  | [Sunny Albrecht](Rider/rider-09.md)   | all-rounder  | `#1b1b24` | flip      |

## A rider's note

The frontmatter carries everything the game reads. The prose below it is for people.

| Field                                                                 | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                                                                | The permanent id, such as `"rider-01"`. Never reuse, rename or derive it from list order.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `title`, `short`                                                      | Full name, and the first name that callouts and barks use. First initials stay distinct.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `pronouns`                                                            | For the announcer: `she/her`, `he/him` or `they/them`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `role`                                                                | A one-word part in the field. The rival tests look for `expert`, `novice`, `sharpshooter`, `showman`, `bold` and `cautious`.                                                                                                                                                                                                                                                                                                                                                                                                              |
| `home`, `story`                                                       | Where the rider is from, and one line about them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `jacket`, `trousers`, `trim`, `headwear`, `skis`                      | The five livery slots that the palette mask in #164 paints. `trim` is the crew's.                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `build`, `headwear_style`, `pack`                                     | The outline variants from #165: `lean`, `standard` or `broad`; `helmet`, `beanie`, `bobble`, `cap` or `headband`; `none`, `hip`, `vest` or `daypack`.                                                                                                                                                                                                                                                                                                                                                                                     |
| `signature`                                                           | A trick key from `moves` in [`src/freestyle.js`](../../src/freestyle.js).                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `voice`                                                               | Direction for the rider's voice lines (#182).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `stance`, `stance_reason`                                             | The rider's starting stance toward the player, `rival`, `wary`, `neutral` or `friendly`, and one line on why. A `rival` starts every heat with a grudge against the player at Standard and Expert ([ADR 0066](../adr/ADR/0066.md)): they tell the player nothing, and after one shove they may block or shove back. The line-up card says so before the race. A Circuit heat has no such card, so its player is not told beforehand. Three riders have it. The other stances are words for the cast sheet and change nothing in the game. |
| `skill`, `risk`, `aggression`, `accuracy`, `flair`, `mistake`, `form` | Persona numbers from 0 to 1, as [`src/rivals/policy.js`](../../src/rivals/policy.js) reads them.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `prone`, `standing`, `composure`                                      | Shooting numbers from 0 to 1 for the graded range (#323), as [`src/rivals/marksman.js`](../../src/rivals/marksman.js) reads them: skill at each stage, and how well the rider holds up under pressure. Each defaults to `accuracy` when left out.                                                                                                                                                                                                                                                                                         |

Links are typed lists of `[[Rider/rider-NN]]` targets. `MEMBER_OF` names the rider's one crew. `ALLY` and `RIVAL` run both ways, so list them in both notes. `MENTORS` runs one way, from the mentor. Every rider has at least one rival.

## Change the cast

1. Edit the notes. Keep each id. A new rider takes the next unused `rider-NN`.
2. Run `pnpm cast` to regenerate `src/rivals/cast.js`, then `node --test tests/cast.test.js`.
3. A change to persona numbers moves rival heats: run `node --test tests/rival-policy.test.js tests/rival-field.test.js` as well.
4. A change to a rider's look (palette or silhouette) changes its portrait: run `pnpm cast:cards` and commit the [portraits](../assets.md#rider-portraits) and `inputs.json`.

[`tests/cast.test.js`](../../tests/cast.test.js) checks every field, the crews, the links, that the generated module is current, and that the jackets stay apart from each other, from the four colours of the player's red-orange jacket in `scripts/skier.py` and from the snow under normal vision and the three common colour-vision deficiencies.

## Query the cast

```sh
relate query --database docs/cast --snapshot-format markdown --read-only --mode jsonl \
  'MATCH (r:Rider)-[:MEMBER_OF]->(c:Crew) OPTIONAL MATCH (r)-[l:ALLY|RIVAL|MENTORS]->(o:Rider) RETURN c.title AS crew, r.title AS rider, collect(type(l) + " " + o.title) AS links ORDER BY crew, rider'

relate query --database docs/cast --snapshot-format markdown --read-only --mode jsonl \
  'MATCH (a:Rider)-[:RIVAL]->(b:Rider) WHERE a.name < b.name RETURN a.title, b.title ORDER BY a.title'
```

## Review before release

The cast is original work drafted for review. Before it ships to players, a person checks it, and [#75](https://github.com/johnymontana/freestyle-biathlon/issues/75) lists it for the rights review. Check that:

- no name matches a real athlete or a character from another game, and no look copies one;
- the homes, crews and stories read well to people from those places;
- the palettes read apart on screen as well as in the test, including beside the player;
- the pronouns and voice directions suit the voices #182 will cast.
