# Work 4: the paddock earns its place (build design)

Every figure is marked. **Checked**: `paddock-p0-skeptic-report.md`. **Reported**: the experimenters (`paddock-p0-a-report.md`, `-b-`, `-c-`, `paddock-p0-c-addendum.md`) or #430. **Read**: in code at `a85a87d`, the head of #432, and work 2's tools on its branches at `f892644` (worker) and `d2f22e0` (page). **Estimate**: mine, with no run behind it. (new): the name does not exist yet. Go by names: code moves.

Falls are the whole field's per heat; "at 30" means 30 frames a second. All race figures come from a stand-in, a JavaScript list with no graph, with the hold at `53fa118` and the lines from before work 1c. Both change, so all must be raced again (section 7).

## 1. Outcome

1. A rider that hits a tree, or sees one hit, says so. Every rider within 300 m that has the tree still ahead and does not know of it is told.
2. The paddock is a public graph of what riders say. It lives from the loading screen to the end of the heat.
3. A query on it decides who is still to be told. The news goes into the listener's own graph, where a decision reads it.
4. The rider goes round the tree with the hold it already uses for trees it saw. The hold's cause names who hit the tree and who told.
5. Expected on Rising Wolf at 30: 3.06 fewer falls a heat [2.74, 3.38] than with sight alone, about a quarter (rules 2: 0.680 of the control's falls, 0.931 with sight). Overtakes stay level (0.994 and 1.009 of the control under rules 2 and 3). All checked.
6. Elsewhere it is small or absent: Mount Brown 0.25 fewer [0.14, 0.37], Iceberg Lake 0.15 fewer [0.05, 0.25] (checked), no fall saved on Logan Pass or Lake McDonald (reported).
7. The player sees rivals stop hitting one tree in turn, and a warning of a struck tree it has not seen.
8. A plain list would race the same heat. The graph gives one place to ask who knows what, and why.
9. Friendship and passing news on add nothing measurable (checked) and are not built.

## 2. What exists today (read)

- **Sight.** `perceiveRace` reports strikes in view, 80 m ahead and 20 m behind on the rider's own snow. The turn's record writes them (`mind.recordStrike`), the next turn reads them (`mind.turnAhead`), and `holdsFor` makes the hold an `intent` carries.
- **`told`** ends `STRIKE_SOURCES` in `src/relate/record.js`, and nothing writes it.
- **The countdown.** `startGate` in `src/relate/gossip.js` builds a paddock from each mind's exports, then lets one pair a frame trade tips on ice, wells and jumps. After Go nothing touches it. After too short a countdown there is none.
- **The reads.** `src/relate/statements/paddock.js` has `disputed`, `tipChain`, `whoKnows`, `crewKnowledge`, `feudTriangles`, `playerBlind` and `offers`. All concern snow, none trees.
- **The player** has no mind, only a `Rival` node in each rival's graph.
- **The debug panel** draws the paddock once: `unchangedGraph` in `src/relate/graph-reads.js` takes it as fixed after Go.

Dropped from the survey: the audience by feelings, the chain of friends (-0.06 falls [-0.17, 0.06] against 300 m; checked), and keeping back what has no audience.

## 3. The design: how news travels

### 3.1 The steps

| Step | Where | When |
| --- | --- | --- |
| 1 Learn | teller's graph | the turn's record commits, as today |
| 2 Say | paddock, `paddock.say` (new) | right after that commit, in one message to the worker |
| 3 Decide, 4 mark | paddock, `paddock.stillToTell` (new), `paddock.told` (new) | same transaction |
| 5 Carry | page, a queue per listener: no relate reads another | when the reply comes |
| 6 Write | listener's graph, `mind.recordStrike` with `how: 'told'` | with the record of the listener's next turn |
| 7 Act | `mind.turnAhead` → `holdsFor` → `intent` | on the listener's turn after that, in force 12 ticks later |

**Why the news rides in the listener's record.** It adds no message, and the record's rules cover it: all or nothing, retried, counted in the 90% mark. The price is one more turn: 0.2 to 0.3 s at five turns a second (every 16 ticks, 0.27 s, at 30; checked), 0.5 s at two. At 2 s a hop, 300 m keeps 86% of its gain (checked). Piece 0 measures this delay. If it costs over a tenth of the gain, this design comes back for a **direct form**: told strikes sent at once to each listener between turns. That adds up to about 74 messages a heat, holds up turns (section 8), and needs its own rules for retry and the 90% mark.

### 3.2 Publishing

A rider says a strike it learned **first hand** (`crashed` or `saw`), once per tree. A told rider says nothing until it sees or hits the tree itself. `mark` is not first hand (section 6.3).

`learned()` in `src/relate/minds.js` already runs when strikes have reached the graph, with rows `{seq, how, fall, d}`. A tell needs more, so `mind.recordStrike` also returns the trunk's key and `x`, and `strike()` in `record.js` adds these with `line`, `rider` and `t`. `learned()` puts a first-hand row in `state.toSay` (new), unless its trunk is in `state.said` (new). A strike comes again with its fall; without that guard riders since come into reach would be told. The turn sends `toSay` after `save()` commits, so no rider tells what its graph does not hold.

The turn takes a snapshot before its first `await`: the tick, and `d` for each rider still out. The query uses it, so a headless heat repeats from its seed.

**The order of tells.** The paddock is shared, so who tells first matters. Where calls are not paced, a tell (a turn's or the player's) waits until every turn and every player's message that began before its own turn or message has ended, well or badly. Of two begun in one draw, the player's message is the earlier. No two can wait for each other: each waits only for earlier ones, before it opens a transaction, and the earliest waits for none. With pacing one turn is under way at a time, so the rule is not applied there (a turn put off by a time-out resumes only when no other records, so both could wait for ever). There the player's message may overlap a turn: the first to arrive tells first, and the tape keeps the holds. Ticks in the paddock are those on which the turn or message began.

**The player** is the one exception to "built from what minds say": the page publishes its rows from heat events. A tree it hits is told on like any other (question 5). A tree it saw hit, by the rule of `perceive`, is only noted, so that no warning follows.

- **Who it is.** The option `player` (new) of `openMinds`: a rider's id, by default that of `heat.player`. It goes to `openPaddock`, which today knows a player only by the `human` drive.
- **Where it was.** `perceive` needs `places`, which the field notes only for riders with a mind. So `frame()` notes the player's too, before it can return early: at most a draw late, under 1 m at 25 m/s at 30.
- **When.** `frame()` sends at most one message a draw, with all new strikes, and with pacing none while one is open. It is due `LAG` ticks after it was sent, and `dueNext` and `settle()` count it like a turn.

### 3.3 The paddock's rows

New labels beside the countdown's `Rider`, `Claim` and `Spot`:

```
(:Rider)-[:SAYS]->(:News {key, how, seq, t, tick})-[:OF]->(:Tree {key, run, line, d, x})
(:News)-[:BY]->(:Rider)              who hit the tree
(:News)-[:TOLD {tick}]->(:Rider)     who was told, by this rider's news
(:Rider)-[:NOTED]->(:Tree)           the player saw it hit
```

`NOTED` is left out of the count of riders who know, and never shown as something the player said.

`News.key` is teller and tree, so a rider says a tree once. Strikes at one trunk become one `Tree` by the rule `mind.recordStrike` uses: the same event first, else the nearest within `SAME_TRUNK` (3 m along, 2 m across).

### 3.4 Deciding who is told

```
paddock.stillToTell   (read, 2 ms)
MATCH (t:Tree) WHERE t.key = $tree
UNWIND $field AS f
MATCH (r:Rider)
WHERE r.id = f.id AND f.d < t.d AND abs(f.d - $at) <= $reach
  AND NOT EXISTS { MATCH (r)-[:SAYS]->(:News)-[:OF]->(t) }
  AND NOT EXISTS { MATCH (r)<-[:TOLD]-(:News)-[:OF]->(t) }
  // a filter by feelings would go here
RETURN r.id AS id ORDER BY id
```

`$field` is the snapshot of riders with a mind still racing, without the teller and any that is not to hear (3.8). `$at` is the teller's place. `$reach` is `SHOUT = 300` metres (new), either way along the course, on any snow, forks included. It was chosen by riders reached (93% told among passages at an unseen struck tree, 82% at 200 m; checked), not by falls.

**This is the query that decides.** A listener that knows the tree but has not said so yet is told in vain; its graph keeps the surer source.

**The one place for a filter.** Friendship would be one more line at the comment, the teller's feelings passed in `$field` and not kept. Cost at 30 on Rising Wolf (reported unless marked):

| Filter | Effect |
| --- | --- |
| leave out riders the teller resents | 0.10 falls more [0.03, 0.16] |
| friends only; crew only | 40%; 37% of the gain of telling everyone is left |
| friends anywhere, others within 80 m | 54% is left |
| the same, passed on in chains | -3.11 (checked), as good as 300 m, but slow news hurts it more: at 4 s a hop 32% is left, against 62% (checked) |

### 3.5 Delivering and holding

The reply names everyone this news has told, so a lost reply loses nobody. The page puts a row in each listener's `state.mail` (new): `{seq, d, x, line, rider, t, fall, how: 'told', teller, ready}`. `rider` hit the tree and `teller` told of it. `ready` is the tick the teller's turn began plus `LAG`, and no turn that begins earlier takes the row.

A turn takes mail only when it builds its record, so a failed decision read loses none. It takes at most `MAIL = 2` rows (new), nearest trees ahead first; the rest wait a turn. Rows for trees it has passed are dropped and counted; `covers()` leaves out what the graph has.

`mind.recordStrike` gains one parameter, `$teller`, and one link in the listener's own graph: `(:Strike)-[:TOLD_BY]->(:Rival)` (new). `mind.turnAhead` returns `teller` in `why` when `how` is `told`, and otherwise **leaves the key out** (a `CASE` between two maps): `holdsFor` copies `why` whole, so a null would change every other tape. If the rider later sees the tree, `how` becomes the surer source and `teller` goes.

**Forks.** Today a rider on a fork asks for no trees (`wide` in `turn()`), too late for one just past its end: on Rising Wolf the tree at 1669 m stands 23 m after a fork rejoins (read). While telling is on, it asks for trees past the end of its fork, still with `line: -1`, and the hold acts once it is back on the piste. With telling off the read stays as it is, so the off arm is exactly the mind of #432.

### 3.6 The tape

Holds are on the tape already, each with its `cause`. A told hold adds one key to the cause: `{kind: 'trunk', how: 'told', rider, t, seq, heat, trunk, teller}`. `teller` appears only when `how` is `told`, so all other tapes keep their form.

`tapedMinds` replays the hold from it with no paddock, no mail and no Relate. Not on the tape: who was told but decided nothing, and the player's warning.

`holdRows` in `scripts/relate/explore-capture.js` throws on an unknown key, so `teller` joins its `CAUSE` list, its row and `loadHolds` in `src/relate/statements/capture.js`. And the key must never be `from`: a band hold has one, the metre where it starts, in the same flat row and `Hold` node, and the cause would overwrite it.

### 3.7 The reason path

`mind.turnAhead`, the query behind the hold, also returns why. It walks `(me)-[:LEARNED]->(:Strike)-[:AT]->(:Trunk)`, and from the strike `BY` to who hit it and `TOLD_BY` to who told.

No second read walks the public path: with one hop it would name the same three riders.

Honest to show: a plain shout takes **one hop**, so at most three names: who hit it, who saw it and told, who was told. About half the first tellers had hit the tree themselves (1,171 against 1,276 that only saw; checked). The words keep them apart: "hit it and told" or "saw it hit and told".

### 3.8 The switches

Two options of `openMinds`, with their defaults in `MIND`:

- `tells` (new): `'asked'` (the query decides; the default), `'everyone'` (every rider with a mind still short of the tree by the snapshot is told, as `news-all` did, and the deciding query is not run), `'none'`. In `perRider`, a rider with `'none'` neither tells nor is told. A rider with `knows: 'none'` or `'own'` is never told either, or the arm `trunks` would still learn trees and spoil #432's learning mark.
- `tips` (new): `true`. With `false` the countdown trades nothing.

With `'none'` for all, the paddock gets no race writes.

## 4. The fate of each paddock read

| Read | Fate | What it does then |
| --- | --- | --- |
| `whoKnows` | **Decides**, as `paddock.stillToTell` | Chooses who is told |
| `tipChain` | **Shows**, replaced by `TOLD_BY` in the deciding read | By the hold's cause, in work 7's caption and work 5's rider panel. Until work 7 lands, only in debug views |
| `playerBlind` | **Shows**, as `paddock.playerAhead` | A warning on the player's screen, in the heat |
| `offers` | Used today, in the countdown | Section 5 |
| `disputed`, `crewKnowledge`, `feudTriangles` | No use in a heat | Options below |

The old forms of the first three then serve only tests and the explorer (question 2).

**What the deciding query adds.** Not falls. Telling everyone saved 3.23 and telling within 300 m 3.06 (checked), so reach costs a little. It saves deliveries, and **how many is not known**. When everyone short of the tree is told, 52 to 70% are in vain (Iceberg Lake to Rising Wolf at 30; reported), as the listener knows the tree or was told already. Reach alone saved about a tenth at 200 m (0.028 rows read a turn against 0.031; reported). The rest must come from the two `NOT EXISTS` rules, which no arm measured; piece 0 counts them. And it gives the public record of who knows.

**Options for the maintainer.**

`disputed` finds two riders who say different things of one place. A struck tree never is; snow can be, but does not steer by default.
- (a) Remove it. **Recommended.**
- (b) A results line, "Juno said ice; Wren found it clear". Minds must then publish what they disprove.
- (c) Lies about trees, exposed by a later rider. Large, and a first heat has none (they need a grudge above 0.8; it starts at 0.35; read).

`crewKnowledge` finds what only one crew knows. A plain shout leaves nothing in one crew.
- (a) Remove it. **Recommended.**
- (b) A results line, "only this crew knew": almost always empty.
- (c) A crew channel. It keeps 37% of the gain (reported).

`feudTriangles` finds two riders with a grudge against the same third.
- (a) Remove it.
- (b) A results line, "Wren and Tobin both have it in for you". One export per mind at the finish.
- (c) The two work together against the third: a new tactic with its own marks. Large.
- **Recommended: (b) if work 7 wants it, else (a).**

## 5. The countdown exchange and the border with work 6

**What it still carries.** Beliefs about ice, wells and jumps. With `hazards: false`, the default, they do not steer. Little is left (read): a believed hazard can call off a tactic or prompt a recovery, and work 1b's shortcut trial would price them. Two heats raced the same with tips on and off (reported). #60's old result (41 falls against 54, 20 seeds) came from two riders alone, a mind that steered round ice, and an arm that also gave a grudge.

**Should it carry trees from an earlier Circuit heat?** Not in work 4. Work 6's first pull request seeds each rider's own trees, and the shout covers a tree once one rider hits it again. If riders new to the field then fall more at remembered trees, `paddock.say` with the earlier heat's number could carry them at the countdown.

**The border.** Work 4 owns the paddock and news within a heat, work 6 what lasts between heats. The paddock never lasts. A told tree does, as `told`, with `teller` if work 6 chooses. Once work 6 lands, `covers()` must compare heat and sequence number together.

**Three boxes of #430.** Code and tests come in 4a (pieces A and B, and C for the page); the two measurements are piece F's, in 4c.

1. **Count at real speed.** The gate reports `{due, done, delivered}` (new) in `stats.exchanges` (new). Run a countdown at real 60 and 30 on work 2's real-time page (`tests/browser/pace.html`), which draws the countdown too, at 1× and 4×, 20 starts each, full field on Rising Wolf. 39 to 49 exchanges are due, one a frame (reported).
2. **Race it again, 100 seeds.** The arm `tips-off` (new) differs only in `tips`: same feelings, same draws, same field. Rising Wolf, rules 2 and 3, at 30 and unpaced. `scripts/relate/gossip.mjs` stops giving the pair a grudge and uses the same switch.
3. **No `'bluff'` in the public graph.** `mislead` publishes a lie with `source: 'saw'` and `publication` in `src/relate/paddock.js` stops accepting `'bluff'`. The listener finds who told a false tip by the walk that exists, `mind.failedTips`: a disproved belief, then `HEARD_FROM`. The assertion on `'bluff'` in `tests/paddock.test.js` turns round: such a claim is refused.

**Recommendation.** If `tips-off` shows no difference, remove the exchange with `mislead`; else keep it.

## 6. What a player sees

### 6.1 In the race

- **Rivals** no longer pile up at one tree (6.2), hard to see.
- **A warning.** "Struck tree ahead, left · Wren hit it". It comes from `paddock.playerAhead` (new): trees ahead of the player that at least one rival has named and that the player has neither hit nor seen hit. It returns who hit it and how many riders know. **It costs no message:** in a heat with a player, each `tell` and each note of the player's sightings runs it last, and the reply carries its rows. The page shows the line when such a tree is within `WARN = 150` metres (new), about 6 s at 25 m/s, once a tree. So the worker gets the same messages on or off.
- It goes through `notify` in `src/main.js`, never on a range, and gives way to a fall.

### 6.2 Captures

#63's two captures (decision 32), from unedited heats on Rising Wolf, saved with the heat capture of #68:

1. **Told, and goes round.** A rider that never had the strike in view, whose hold has `how: 'told'`, passes the tree clear.
2. **Not told, and falls there.** The same seed and rider with telling off.

Choose by rule: rules 3 at 30, the lowest seed of **23291 to 23390** (the skeptic's block, already spent) where both hold for the same rider at 1382 or 1669 m. On the old hold and lines falls there went from 6 to 2 in seed 23291, 4 to 2 in 23310 and 8 to 2 in 23350 (checked). If no seed qualifies, say so on #63. Label each an example.

### 6.3 The border with work 7

| Work 4 | Work 7 |
| --- | --- |
| `teller` in the hold's cause | The caption "Going round the tree Juno hit. Wren told it", shown when the hold first steers |
| The warning line, plain text | The mark on the struck tree, name tags, the look of any notice |
| `News` and `TOLD` in the paddock | Any story on the results card, with its own read |

Work 7 switches on reading marks. A rider that learned a tree from its mark does not tell of it until work 7 has raced telling with marks on.

## 7. Marks and measurement

### 7.1 The first experiment

The stand-in on the experiment's branch, **tuning seeds 1 to 100**. The branch stands on `53fa118`, so **step one** is to merge in `main` with #432's corrected hold and 1c's lines, and to check again that `news-sight` is the game's mind (596 of 600 heats before; reported). Rules 2 and 3 on Rising Wolf, Mount Brown and Iceberg Lake at 30, and Rising Wolf also unpaced. **Not at 60:** until work 2 lands that races as unpaced (#430). C races it then.

| Arm | What it is |
| --- | --- |
| `news-sight` | nobody tells |
| `news-sight-piste` | (new): the same, but no trees for a rider on a fork, as in the built off arm (3.5). All other arms give them |
| `news-near300` | the rule of this design; a new entry in `AUDIENCES` and `RULES` of `scripts/relate/news.mjs` |
| `news-near300-next` | (new): the same, read one turn later and at most two rows a turn, as 3.5 builds it |
| `news-near200` | the smaller reach |
| `news-all` | the ceiling |

It also **counts**, in the same heats: first-hand learnings a heat and a turn, with an audience or without, each one row to tell (section 8); and for `news-near300` and `news-all` the deliveries and those in vain, with and without the two `NOT EXISTS` rules of 3.4 (a count only: what they leave out is in vain).

What each result would change:

- **Rising Wolf, `news-near300-next` minus `news-sight`.** If the interval reaches zero, or the gain is under 1 fall a heat, stop and go to the maintainer with options. This arm minus `news-sight-piste` is what the built mark should show.
- **`-next` keeps less than 90% of the gain of `news-near300`:** back to design for the direct form of 3.1.
- **200 m does as well:** keep 300 m.
- **More falls on Mount Brown or Iceberg Lake,** with the whole interval above zero: the hold sends riders into neighbouring trees again, and work 4 waits for its fix. On the old hold about two thirds of the falls saved on Iceberg Lake came back at those trees (checked).

### 7.2 To be registered on #430 before any held-out seed

Judged courses are those of decision 11: Logan Pass, Rising Wolf, Lake McDonald, Garden Wall, Numa Woods. Rules 2 and 3. Held-out seeds from 500001 up, raced once, only in the gated workflow.

1. **Hard marks for the mind with telling on** (decisions 5, 14 and 17). In each of the 20 cells in work 2's columns `60` and `30` (`--device 1x`), over 400 seeds, against the control: falls ratio at most 1.05, overtakes ratio at least 0.95. At most two cells that miss go to a second registered block of 400, judged on all 800. `unpaced` and `30-4x` are reported. Marks 2 and 3 get one block and no second.
2. **The telling mark.** Rising Wolf, on minus off, where off is the arm `tell-off` (`tells: 'none'`). The first 100 seeds of the block, rules 2 and 3 pooled, falls of the whole field, bootstrap as in `scripts/relate/learning-mark.mjs` (95% percentile, both rulesets of a seed drawn together). **It passes if the whole interval is below zero in `60` and in `30`.**
3. **The same on a slow device** (decision 17). In the column `30-4x` (`--device 4x`) the whole interval is below zero too. The gain there is reported as a share of that in `30`.
4. **Course by course.** On minus off for every judged course, and for Mount Brown and Iceberg Lake on verification seeds. Courses with nothing to gain are in the same table. A heat in which nobody strikes a tree must be the same on and off; if not, that is a fault.
5. **Overtakes with it.** Overtakes and clean overtakes, on against off, beside every falls figure.

Reported only, on verification seeds the orchestrator assigns before the run:

- **Half the field.** `--split tell-off`: one half tells and hears, the other does neither, as the skeptic raced it. Halves swapped by `gridHalves`, 100 seeds. Expected for a told rider: 0.37 falls fewer [0.30, 0.45], 0.71 s faster [0.52, 0.91], 0.30 places better [0.15, 0.46]. The others fell 0.04 more and lost 0.15 places (all checked).
- **Without the deciding query.** `tell-everyone` minus the built mind: falls, deliveries, those in vain, engine time. Expected: falls level or slightly better, more deliveries (piece 0 says how many).
- **Tips off.** `tips-off` against the built mind, 100 seeds (section 5, box 2).
- **Turns lost to telling** (section 8).
- **The player's warning,** section 7.3.

Measures, by decision 6: falls, tree falls at a tree struck earlier in the heat, finish time, places, overtakes. `crashesHeard` in `scripts/relate/compare.mjs`, `null` until now, becomes falls at a tree the rider had been told of in time. Trees said, riders told, told in vain and holds with `how: 'told'` are **diagnostics**, no evidence of an effect.

### 7.3 The player's warning

The scripted players in `scripts/relate/players.mjs` do not look at trees. So count first, on tuning seeds: how often does the `average` player on Rising Wolf, with seven rivals, fall at a tree hit earlier? If under 0.2 a heat, say so: the warning is shown, not proven.

Otherwise race 100 seeds, the warning on and off, with the scripted player named by `player` (3.2). Once warned, the player waits its own `reaction`, then steers clear with `heldSteer`. Measure its falls at struck trees, all its falls and its place. That is the worth **to someone who heeds it**; say so.

### 7.4 Marks that must stay

Median under 3.5 ms and p95 under 7 ms on the page at `THROTTLE=4`. On the real-time page at 2 and 5 turns a second (decision 18): under 2% late decisions over at least 150 turns, and at least 90% of finished turns with all writes committed. WASM memory grows less than 20 MiB over a Rising Wolf heat with seven minds. A silent mind races as its control. The golden heats do not move.

## 8. Slow devices and cost

| Cost | How much |
| --- | --- |
| Messages | One `tell` for each turn that learned a tree first hand, and at most one a draw for what the player hit or saw. At least 16 a heat on Rising Wolf (rows with a listener at 300 m, checked). In truth more; piece 0 counts them |
| Rows said in one turn | With a listener at most 2 at 300 m (checked). All: piece 0 |
| Statements in a `tell` | `say`, `stillToTell` and `told` a tree, 3 to about 9, and `playerAhead` once if there is a player |
| Told rows written to minds | At most 2 a record and about 74 a heat (reported, everyone told) |
| Paddock rows | At most 8 `News`, 7 `TOLD` and 1 `NOTED` a struck tree: with 10 trees 80, 70 and 10 (estimate) |
| Engine time of one `tell` | About 10 to 15 ms idle, from drafts: telling 3.0 to 5.4 ms at the median, new strike 5.0 to 7.8 (reported). About 40 to 60 ms at 4× (estimate). Before a decision nothing new runs but one optional link in `mind.turnAhead` |
| Worker time a heat at 4× | Tells times 40 to 60 ms: about 1 s at 16 tells, 3 to 4 s at 60 (estimate) |

**The frame.** The engine runs in the race worker, so the page pays only for messages. If it runs on the page, telling is off (a `tell` could take several frames' budget): the field sees a finite `callMs` and no `engine.tell`. Headless runs tell: `callMs` is not finite, or the paced engine has a `tell` (piece B).

**The 8 ms limit** does not apply to a `tell`, as to a record: a slow device finishes it late.

**What a rider's `tell` costs a slow device is turns, not late decisions.** A decision has 12 ticks: about 100 ms at 60 draws, 133 at 30. With pacing no turn starts while a rider is recording, and a `tell` is part of its turn's `recording`. So no decision waits behind it, but every rider's next turn does, by 40 to 60 ms at 4×, one or two draws at 30. The late mark cannot see this, so C measures **turns per rider per second at 4×, on against off**. A loss above 5% (my limit) goes to #430 with options. The player's message is in no `recording`: a turn waits one draw for it (ADR 0053), then starts, and its decision can wait behind it. The late mark sees that; C's run with a stand-in reports it.

**The burst.** 0.32% of turns at 300 m have more than two rows to read, at most seven (checked).

**The 90% mark.** A turn with something to say counts as committed only if its `tell` commits too. If not, the turn fails with reason `tell`, and the news waits in `state.toSay` for the next turn, for `HAND_ONS` tries. Turns with a listener were 0.7% of all when everyone is told (reported). At three times that, were every tell to fail, the share would move about two points (estimate).

**Two turns a second**: 200 m still saves 2.92 falls, the mixed chain 3.17 (checked; 300 m not raced, lost turns not modelled).

**When the engine fails,** `stopTurns` ends the minds as today and drops mail and `toSay`. **Budget for the build.** #432 leaves about 2.4 KiB of JavaScript (#430). This needs more: measure, then ask.

## 9. Pieces

Two pull requests, **4a** telling (A, B, C, D, G) and **4b** the player's warning (E), and one set of measurements, **4c** the exchange (F), which changes no file. Piece 0 comes first and is not merged. Removals that follow the maintainer's answers get a brief of their own after those; no piece here owns them.

### 9.1 Who owns which file

A piece edits only its own files. Braces join names in one folder.

| Piece | Files |
| --- | --- |
| 0 | On the experiment's branch: `scripts/relate/{news,news-report}.mjs`, `tests/stand-in-news.test.js` |
| A | `src/relate/{telling (new),gossip,paddock,race-host,race-client}.js`, `src/relate/statements/telling.js` (new), `tests/{telling (new),paddock,gossip,race-client,relate-batches}.test.js`; `tests/distribution.test.js` in 4a, then E's |
| B | `src/relate/{minds,record}.js`, `src/relate/statements/{holds,capture}.js`, `scripts/relate/{explore-capture.js,minds-runner.mjs,gossip.mjs}`, `tests/{mind-telling (new),mind-holds,mind-defaults,capture-holds,intent,mind-trees,mind-record,minds-equal}.test.js` |
| C | `scripts/relate/{compare,comparison-plan,mind-measures,measure-plan,telling-mark (new),telling-capture (new)}.mjs`, `scripts/relate/measure-plan.json`, `tests/{telling-mark (new),telling-capture (new),comparison-plan,mind-measures,measure-plan,split-field}.test.js`, `tests/browser/{frame-budget.spec,race-worker-cpu}.js`; of work 2, `scripts/relate/{slow-worker.mjs,delays.mjs,worker-delays.json}`, `tests/{slow-worker,delays}.test.js`, `tests/browser/{pace.html,pace-harness.js,pace.spec.js}` |
| D | `src/relate/{debug,graph-reads,graph-overlay,graph-view}.js`, `src/relate/statements/graph-view.js`, `scripts/relate/explore-store.js`, `tests/{graph-view,graph-layout}.test.js` |
| E | `src/relate/warning.js` (new), `src/main.js`, `scripts/relate/{players,player-warning (new)}.mjs`, `tests/warning.test.js` (new), `docs/gameplay.md`; `tests/distribution.test.js` in 4b, from A once 4a is merged |
| F | None: it runs what A, B and C built |
| G | One record in `docs/adr/ADR/` (new), `docs/adr/README.md`, `AGENTS.md` (E adds its line once 4a is merged), `CONTRIBUTING.md` |

**Outside `src/relate`, `src/rivals` and `scripts/relate`:** `src/main.js` (E, a few lines), the size budget's file if a raise is agreed, tests and documents. If another open pull request changes any, stop and tell the maintainer. Now #432, #408 and #409 change `src/main.js`.

### Piece 0: race the rule again

Section 7.1. **Done when** step one is checked, the table is posted with intervals for every course and arm and the counts, and one line says which form of delivery to build. **Must not** touch held-out seeds, or change a rule after seeing the result. **Needs:** the hold fix and 1c.

### Piece A: the paddock lives and answers

**Builds.** The statements of sections 3 and 6 in `statements/telling.js`, with two uniqueness constraints (`Tree.key`, `News.key`). `tellTurn(engine, handle, message)` (new) runs `say`, `stillToTell`, `told` and `playerAhead` in one transaction and returns `{told: [{seq, tree, d, to}], ahead, calls}`. The client gets `engine.tell(handle, message, samples)` (new) and the host an op `tell` (new), built like `record`: facts only, its writing statements outside the host's open catalogue. A message says how to decide, by query or everyone short of the tree, and may mark a row as only to note. `openPaddock` takes the player's id.

**The opening.** `openPaddock` runs on the loading screen, once the minds are seeded. `startGate` and `buildPaddock` take that store as an option and add claims to it. A countdown cut short leaves the claims it had loaded and the store open. `linkPaddock` sets `linked` (new) on the paddock. `gossip.mjs` (B) and `explore-store.js` (D) read a missing paddock as "the countdown did not finish"; both test `linked` instead, in 4a.

It also makes section 5's changes to `gossip.js` and `paddock.js`: `tips`, the exchange counts and no `'bluff'`.

**Tests** in `tests/telling.test.js`:
- 'a rider says a tree once, and two strikes at one trunk are one tree'
- 'the query names riders in reach, short of the tree, who neither said it nor were told'
- 'a rider past the tree, home, out of reach or on the list twice is not told'
- 'a rider on a fork is told'
- 'a told rider that later says the tree itself tells only those still to be told'
- 'the paddock holds who hit the tree, who told and who was told, one hop apart'
- 'a tell is all or nothing, and the same tell sent again changes nothing'
- 'the worker and the page path leave the same paddock'
- 'the player’s read names trees a rival named and the player neither hit nor saw hit'
- 'a player named by id is no rival, whatever its drive'
- 'nothing private enters the paddock'

In existing files: 'a paddock opened before the countdown outlives one cut short' (`tests/paddock.test.js`), 'the gate counts exchanges due, done and delivered' (`tests/gossip.test.js`), 'the race worker takes a tell only as facts' (`tests/race-client.test.js`) and `paddock.say` with 500 riders' rows sent one by one (`tests/relate-batches.test.js`). In 4a the names of the new statements join the list in `tests/distribution.test.js`.

**Done when** these pass, the pull request gives the medians in Node on an idle machine, and the countdown delivers the same as before, telling or not. **Must not change:** any countdown result but the published source of a lie, or any existing statement. **Needs:** #432.

### Piece B: a rider hears and acts

**Builds.** Sections 3.2, 3.5, 3.6 and 3.8 in `minds.js`: `toSay`, `said`, `mail`, the snapshot of places, the `tell` after the commit, the read from a fork, the player's rows, id and places, the counts in `stats.telling` (new), `field.unseen` (new) (the latest `ahead` rows, for E) and `field.paddock`. The last stays `null` until the gate has linked its claims or stopped, and gives the live paddock from Go. The teller's `recording` promise includes its `tell`, so `settle()` waits for it. Where calls are not paced, a tell waits until every turn and player's message that began before its own has ended, well or badly (3.2). The field opens the paddock, so its `close()` frees it. `minds-runner.mjs` passes the options on and gives `mindEngine({ worker: true })` a `tell`. `gossip.mjs` changes as in section 5 and A.

**Tests** in `tests/mind-telling.test.js`:
- 'a rider out of view of a strike is told, writes it with its next record and holds from the turn after'
- 'the hold says who hit the tree and who told, from the walk that decided'
- 'news is not taken by a turn that began less than twelve ticks after the teller’s'
- 'places are those of the tick the teller’s turn began'
- 'at most two told trees go in one record, the nearest first, and none is lost'
- 'a decision read that fails keeps the mail'
- 'a tell that fails counts its turn as failed and goes with the next'
- 'a tree told and then seen is known as seen, and its hold has no teller key'
- 'a strike whose fall comes later is not told twice'
- 'closing the field frees the paddock, also when the countdown never used it'
- 'an engine on the page with paced calls does not tell'
- 'the trees the player has not seen come with a tell and no message of their own'
- 'without tips the heat keeps its field, feelings and draws'
- 'a rider on a fork asks for trees past its end, and holds once back on the piste'
- 'with telling off a heat is the heat of a mind that cannot tell'
- 'a rider that learns of no tree is told of none'
- 'a heat with told holds replays from its tape with Relate absent, once through a file'
- 'awaiting each turn in its frame or only when due gives the same heat, the same causes on the tape and the same rows in the paddock' (two riders and the player learn of one strike within 12 ticks, well before the finish)
- 'the player’s strike is told on, and what the player saw is only noted'
- 'a scripted player named by id is noted, judged from where it was, and gets its rows of trees ahead'
- 'two strikes the player learns of in one draw go in one message'

**Existing tests that assume sight alone.** The set-up of `tests/mind-trees.test.js` and `tests/minds-equal.test.js` now names `tells: 'none'`; no assertion changes. Two keep the default and also count at most one `tell` a turn: 'a default heat is one read and at most one record a turn, and nothing old steers it', and in `tests/mind-record.test.js` 'a turn sends its decision read and at most one message of writes, and reads no traffic back'.

Also: `teller` survives a capture, a band hold keeps its `from`, and an old capture still loads (`tests/capture-holds.test.js`); the new defaults are pinned (`tests/mind-defaults.test.js`); a silent mind with telling on races as `v2` and `v3` (`tests/intent.test.js`).

**Compared with the stand-in.** On ten tuning seeds of Rising Wolf the built mind and `news-near300-next` give the same standings and falls, or each difference is traced to its first tick and explained. **Done when** all of that holds, 'a heat is the same whether each turn resolves in its own frame or just before it takes effect' (`tests/mind-loop.test.js`) passes unedited, `mind.recordStrike` and `mind.turnAhead` stay under the present limits of `tests/timing/record.test.js`, which B does not edit, and the comparison with `main` by `scripts/relate/frozen-policies.mjs` is clean. **Must not change:** the first three columns of `mind.turnAhead`, any hold with a cause other than `told`, any random draw, any golden heat. **Needs:** A, and work 1b and work 3 merged, since both edit `minds.js` and `record.js`.

### Piece C: arms, measures, marks

**Builds.** The arms `tell-off`, `tell-everyone` and `tips-off`; `tell-off` for `--split`, by `tells` in `PER_RIDER`; the measures of 7.2; the plan's second arm beside `REPORTED_ARM`; `telling-mark.mjs`, which gives the verdict of marks 2 and 3 from a fetched folder, none for another plan. `telling-capture.mjs` finds and saves the pair of 6.2 by its rule.

**Work 2's worker learns the `tell`.** `slow-worker.mjs` would stop at a `tell`. It now prices one like a `record`: a fixed part plus one draw for each statement in the reply's `calls`, with a replayed trace's time spread likewise. `delays.mjs` reads such messages, and `worker-delays.json` gets the times of each new or changed race statement from a fresh browser trace with telling on.

**Work 2's page learns the switches.** `load()` in `pace-harness.js` passes `tells`, `tips` and `player` to `openMinds`; the measure keeps the `calls` of a `tell` and reports tells, turns per rider per second, and `stats.exchanges` for F. `pace.spec.js` runs it on and off. One more run is reported, never judged: a rider with a mind stands in for the player, and what it sees struck (or hits) is also sent as the player's messages. At 30 drawn frames and 4×, at two and at five turns a second, it reports turns lost or late against the same run without the stand-in. `frame-budget.spec.js` counts tells beside records.

**Tests:** 'a tell costs its statements and its transaction', 'every statement of a default heat that tells has a time', 'the page opens minds that do not tell', 'the arm trunks neither learns nor hears', 'tell-everyone sends no deciding query', 'a split makes the off half neither tell nor hear', 'told in time means in force a whole dodge before the tree', 'the mark passes only with both intervals below zero', 'no verdict for a retry, a second block or another plan', 'a capture pair needs a told rider that never saw the strike and falls at that tree untold'.

**Done when** a tuning run of 10 seeds fills every column, the same folder gives the same verdict twice, both captures replay from their tapes and pass that check (or no seed qualifies), and the built game meets 7.4. **Must not:** loosen a limit in `frame-budget.spec.js`, change the price of any other message, or change the verdict of `learning-mark.mjs`. **Needs:** A, B and work 2.

### Piece D: the live Paddock panel

**Builds.** `graph.paddock` returns trees, news and who was told, within its present caps, news first. `unchangedGraph` stops taking the paddock as fixed after Go; it compares a count of tells (`paddock.said` (new), raised by B). `debug.js` passes that count and corrects its comment "Tips stop at Go". `Tree` and `News` get colours in `graph-view.js`. `explore-store.js` tests `linked`.

**Tests:** 'the panel is read again after a tell and not without one', 'the view shows who told whom of a tree and no private node', 'trees and news have colours of their own'. 'only reuse the public graph after tips stop and before the finish' (`tests/graph-layout.test.js`) moves to the new rule and still checks that nothing is read without a change. **Done when** the panel stays inside work 5's rate of one read each 250 ms. **Must not** add a debug message to the worker. **Needs:** A and B. **Order with work 5** (same files): D goes first. If work 5's first pull request lands before, D starts from it and also owns its `tests/debug.test.js`.

### Piece E: the player's warning

**Builds.** `warning.js` holds pure functions over B's `field.unseen`: which tree to announce, and the words. `players.mjs` gets a player that heeds it; `player-warning.mjs` races 7.3.

**Tests:** 'a struck tree a rival named and the player has not seen is announced once', 'nothing is said of a tree the player hit or saw hit', 'no warning on a range or after a fall', 'the words tell apart who hit it and who saw it', 'the warning is absent from the offline file'. **Done when** the count of 7.3 is posted, the race too if it allows it, and screenshots on desktop and at 390 px show the line clear of the timer and the touch controls. **Must not** change a heat: for a player that does not heed, messages and events are the same on and off, also in `30-4x`. **Documents:** one line in `docs/gameplay.md`, and `tests/warning.test.js` in `AGENTS.md`'s test list. **Needs:** A and B.

### Piece F: the exchange

The measurements of boxes 1 and 2 in section 5. **Done when** both tables are on #430 with the recommendation. **Must not** remove anything. **Needs:** A, B and C.

### Piece G: the record and the documents

One record, numbered when it lands. It **refines** ADR 0057 (five sentences stop being true: "Begin during the countdown of every heat, including every heat of a circuit event.", "Open and warm the named reads in one frame.", "Stop at the first start and discard an incomplete build.", "The paddock receives no race-frame writes." and "The paddock is a snapshot."), ADR 0060 (nothing writes `told` yet) and ADR 0053 (the turn gains the `tell`). It depends on ADR 0051. It says what the graph is for, that a plain list races the same, and why friendship does not decide.

Lines that become untrue (decision 23: quote old and new in the pull request):
- `AGENTS.md`, "Use the Relate development tools": the list of what runs behind `?relate=1` lacks the paddock.
- `AGENTS.md`, after "With `?relate=1`, every heat with a field": one bullet on what riders tell, the `tell` after a commit, and that the paddock holds only what riders say.
- `AGENTS.md`, the test list after it: add `tests/{telling,mind-telling,telling-mark,telling-capture,paddock}.test.js`.
- `CONTRIBUTING.md`, "Rider minds": "It learns of a strike by hitting the tree itself, or ..." gains the third way, and the table of options gains `tells` and `tips`.

It publishes the captures outside `main`, linked on #63. **Test:** `tests/adr.test.js`. **Must not** edit an older record. **Needs:** the measured figures and C's captures.

## 10. Order and dependencies

- **#432:** everything.
- **1c, the lines:** the figures. Lines on Rising Wolf move by up to 7.5 m (reported).
- **1b, the trial:** merge order in `minds.js`, `record.js`, `race-host.js`. Tips feed its price (F).
- **2, the fair comparison:** C and F. Without it A and B can be built, not judged.
- **3, feelings:** merge order in `minds.js`, `record.js`. The shout reads none.

**Early:** piece 0 once the hold and the lines are fixed, on its own branch, and A right after #432. **Not before 1b and 3:** B, and never beside work 6's piece on the mind. The order: 0, A, B, C and D side by side, G, then the judged run of 4a. E and F can wait.

## 11. What needs the maintainer

1. **Should friendship decide who is told?** For the story only: it saves no more falls, mostly fewer (3.4). Built without it.
2. **`disputed`, `crewKnowledge`, `feudTriangles`:** remove, or give them a use (section 4). Recommended: remove, but for a feud line if work 7 wants one. **The old `whoKnows`, `tipChain` and `playerBlind` about snow:** remove, whatever the answer to 3.
3. **The countdown exchange:** remove it if F finds no difference? Recommended.
4. **The raise of the JavaScript budget,** with the measured figure.
5. **Does the player's own crash warn the rivals?** Built as yes: it makes the player matter to the field, though the page says it and no mind does. If no, the crash is only noted and one test changes.
6. **Is one hop enough of a story?** #430 asks for longer chains. They save no more falls. Recommended: close that box.

Only 4 holds up 4a.

## 12. Risks, largest first

1. **The gain shrinks once the hold and the lines are fixed.** 83% of it comes from two trees on one course, at 1382 and 1669 m (the rest gives -0.51 [-0.77, -0.26]; checked). A better line may clear them by itself. Piece 0 decides this first. If it is gone, the warning alone is not enough.
2. **A told rider avoids one tree and hits the next.** Seen on Iceberg Lake. More riders hold, so a fault in the hold grows. Watch falls within 60 m of a told tree.
3. **The point of the lane is not shown.** No gain here needs a graph; work 4 must not claim one.
4. **Tells take turns from every rider on a slow device** (section 8). If the loss passes 5% or mark 3 fails: send several turns' news in one `tell`, or do not say what has no rider in reach (a weaker record of who knows).
5. **One turn later is too late** at two turns a second. Piece 0 measures five; C measures two.
6. **The warning annoys, or helps nobody.** It can go.
7. **Merge trouble** with works 1b, 3 and 6.

## 13. Not verified

- Nothing was run for this design; query times come from similar drafts.
- Every race figure after the hold and line fixes, and 300 m unpaced, at 60, at two turns a second or on Garden Wall.
- What the extra turn costs, how many tells a heat makes and turns they cost at 4×, and how many deliveries the query saves.
- How often the player falls at a tree struck before, whether 150 m is a good distance to warn, whether a warning helps, and a paddock's memory over a heat.
- A real player's own view and timing: in C's run a rider stands in, and the 5% limit covers the rivals' tells alone.
- Whether the read from a fork alone changes falls: the mark covers both together.
- Work 2's `delays.mjs`, `worker-delays.json` and `--device`, and works 3, 5, 6 and 7, are known from designs only.
