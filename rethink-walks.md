# Direction B: decisions that need walks

> One of five reports written on 2026-12-25 for the rethink of the graph's part (issue #430, decisions 35 and 38).
> It is one reader's report: a claim, not a checked result. The comment on #430 was checked against the sources by
> independent checkers; where the two differ, the comment is the checked text.
> Known corrections to this report:
> - Section 2a: "at most about 0.8 falls a heat, on one course" is not a ceiling. The count leaves out the 12 times a fork would have bypassed the tree (11 of them on the other courses), and with memory of earlier heats more trees are known.
> - "The common brief" is the table of figures the five readers started from. It is not published.
> - Section 3, the line test: the comment adds one arm, the plain rule that steers round any tree in view, as a reference outside the success rule, and counts some 13,000 heats.

**Outcome.** I expect no candidate to show that a game graph decides better than plain data. One is worth a cheap test, if the maintainer wants a last one: **planning a line past several known trees, fork choice included.** I put the chance that it beats both the hold and a two-tree list at about 1 in 10. A walk can beat a *single lookup*; it cannot beat *plain data structures*, because the same walk over a few dozen facts is a short loop.

**[count]** = my own count, [run]: v3 without minds, rules 3, Normal, seeds 1-12, five courses with struck trees (Rising Wolf, Iceberg Lake, Mount Brown, Garden Wall, Josephine Bowl), 60 heats. It counts chances, not effects, and is unreviewed. Script and saved output: `rethink-script-walks-count.mjs`, `rethink-script-walks-count12.txt`.

## 1. What a rival decides today [read]

| Decision | Facts used | Looks ahead |
|---|---|---|
| Line, own lane, forks (`policy.js:355`) | traits, a draw, baked line | one leg, chosen once |
| Tuck, boost, brake (`policy.js:382`) | slope, boost, snow | 18 m |
| Draft, slingshot, undercut, block, shove (`tactics.js:150`) | nearest rider ahead and behind, riders in reach, tow, balance | 30 m; bend at 20 m |
| Jump and trick (`policy.js:478`); recover | baked jump fits, flair; own balance | one flight; none |
| Range: ease, charge, wait, leave (`policy.js:431`, `tactics.js:280`) | accuracy near it, wind, pulse, rider behind | 120 m |
| Grudge or respect (`think.js:160`) | nearest rider, stored feeling | 40 m |
| Hold round a tree (`holds.js:88`) | known trees, one at a time | acts at 60 m, read to 200 m |
| Shortcut trial (off, `shortcut.js:22`) | believed ice, scars, traffic | 78 m before the fork |

Only the trial searches a path.

## 2. Candidates

**a. A line past known trees.**
- *Walk:* `(me)-[:LEARNED]->(:Strike)-[:AT]->(:Trunk)` priced onto the map, then the cheapest path of about 20 steps, forks included.
- *Sceptic's rule:* the hold with its neighbour fix (`origin/claude/relate-p1-hold`). It checks trees up to 5 m beyond the held one, not the next one 15 m on.
- *Do they differ?* Seldom. If every rider knew every strike so far, a second known tree spoiled the hold's side while the other side was clear in **10 of 119 threatened passages on Rising Wolf, 0 of 37 elsewhere** [count, crude geometry]. So the gain is at most about 0.8 falls a heat, on one course [inferred].
- *Forks:* a rider passed a fork entry on the piste, then came at a known tree the fork would have bypassed, 12 times in 60 heats [count]. It needs telling or memory: a tree is learned from at most 80 m, usually after the entry.
- *Cost:* the 200 m query already exists (`map.js:203`). It took **0.41 ms in the graph against 0.05 ms in JavaScript**; to the finish, 0.9 to 2.4 against 0.07 [run, Node on a shared machine]. So it fits a turn on a desktop.
- *Just shortest path in an array?* Yes: `planner.js`, 105 lines, exact.
- *Warning:* following this query's route saved 2.2 to 2.9 falls on Rising Wolf, but what riders learned added 1% of that [-15%, 15%] (ADR 0054, notes).

**b. A clear corridor.** Three lines of JavaScript: is any known tree or rider in this lane? A rider stood in the hold's way in 8 of 156 threatened passages [count]. Drop it.

**c. Second-order ties.**

| Ordered pairs in a field of eight (56), 100 line-ups [run] | Normal | Hard |
|---|---|---|
| Crew-mate or ally (one hop) | 11.0 | 14 |
| Friend of a friend, not already a friend | **0** | 4 |
| Written rival (one hop) | 7.7 | 10 |
| A friend's written rival, not one's own | 8.7 | 13 |

- *Tow for a friend of a friend:* no such pair exists at Normal, and a tow for a direct mate already showed nothing (`ties-p0-report.md`).
- *Answer a shove a mate took:* 4.4 openings a heat, against 16.6 to answer one's own [count]. Built today, but it adds 0.1 grudge against a threshold of 0.6 (`statements/feelings.js`, `think.js:20`), so it rarely acts alone [inferred].
- *Two victims of one shover, near each other:* 5.9 openings a heat [count].
- These can pick another rider than the one-hop rule, but an 8 by 8 table or a scan of the shove log gives the same answer.

**d. News along chains.** Chains matter only if riders may not shout. A short voice range is honest at speed, but it would be chosen to need chains, and chains are slow: at 2 s a hop the chain already does worse than the shout (+0.48 falls [0.16, 0.83], `paddock-p0-skeptic-report.md`). Contrived as a decision.

**e. Cause chains.** "Which shove put me into that tree?" A shove came within 3 s before **5 of 174 tree falls** [count]. The chains are nearly always one link long [inferred], so whom to avoid is the last shover: one lookup.

**f. What-if in a rolled-back transaction.** A constant yes gave the same heat in 17 of 18 (common brief).

**g. The train ahead (mine).** `(me)-[:BEHIND*1..4]->(rider)`: before pulling out, look past the rider ahead for a gap. Policy sees only the nearest.
- It is common: in **825 of 2,179 slingshots (38%)** another rider was within 8 m in front of the target [count].
- But the obvious walk rule, "wait in a train", looks wrong, so drop it. Five seconds later, riders who pulled out into a train had gained 0.79 places, against 0.48 without one [count, uncontrolled].

## 3. Experiments that can fail

Both use JavaScript stand-ins; no graph is built first.

**First: the line past known trees.**
- *Knowledge, equal in all arms:* (i) told within 300 m; (ii) trees from ten earlier heats.
- *Arms:* no trees; the fixed hold; the fixed hold that also looks at the next known tree; the plan (known trees only, piste and forks). A fifth, the plan with no known trees, shows what the map's own prices do.
- *Stage 1:* Rising Wolf, rules 3, 30 frames, seeds 1-30. **Stop if the plan's first side or branch differs from the fixed hold's in under 5% of threatened passages.**
- *Stage 2:* Rising Wolf, Iceberg Lake, Mount Brown, Garden Wall; rules 2 and 3; seeds 1-100; 30 frames, Rising Wolf unpaced as well.
- *Success:* on Rising Wolf the plan has at least 0.3 fewer falls a heat than the better hold arm, the interval excludes zero, overtakes are at least 0.95 of the control, and the plan with no known trees does not explain it.
- *Refuted if:* the interval reaches zero, or the two-tree rule is within 0.15 falls.
- *Cost:* about 10,000 heats plus the earlier heats for memory. At my 0.8 s of CPU each: over 2 CPU hours, more with minds [inferred].

**Second: "shove one and the crew answers", with a player.** A player could notice this one.
- *Arms:* off; only the victim answers (one hop); the victim's crew answers too (two hops); a sham in which as many random riders answer.
- *Setup:* a scripted player who shoves; average and novice; Logan Pass, Rising Wolf, Numa Woods; rules 3; seeds 1-100: 2,400 heats, under 1 CPU hour [inferred].
- *Success:* at least 0.5 more shoves on the player a heat than when only the victim answers, by crew-mates, at under 0.5 s a rider.
- *Refuted if:* the interval includes zero. If the sham does the same, *who* answers matters only to the story.
- A strong form will show but costs those riders about 1.2 s (`ties-p0-skeptic-report.md`, claim 4).

**Run the line first:** only there could the walk choose *better*, not just differently.

## 4. Honest prior [inferred]

| Candidate | An effect, and better than the best list rule |
|---|---|
| Line past known trees | about 10%; one course; the hold fix takes much of it |
| Crew answers | about 30% for a visible effect; near 0% for beating a list |
| Train | about 5% |
| Corridor, chains, causes, what-if, friend of a friend | under 3% each |

**Unlikely for all.** Eight riders make 56 ordered pairs, and a heat teaches a handful of trees (12 in 12 Rising Wolf heats [count]). Every walk that small is a short loop.

So "what plain data structures do not" is **not a claim this game can support for decisions**. A true claim would be: *each rival's decision, its reason and its history live in one store, and new questions across riders are a query, not new code.* That is directions A and C. Plain code could do that too; the graph saves writing it [inferred].

## 5. If the line experiment succeeds

- *To build:* learned trees as prices on the private map (today `pricing.js` prices only snow and good lines); forks joined to it; the plan as a hold with its reason, so tapes replay without Relate; one more read on the turn; an ADR.
- *Marks:* falls and overtakes on 400 held-out seeds in every cell; plan against the two-tree hold on 100; late turns under 2% and p95 under 7 ms at 4x; the silent mind unchanged.

## What I could not check

- Whether v3's chances match those of riders with minds, or the fixed hold's real behaviour: my test used straight lines and a simplified hold.
- Any effect on a race: I compared no arms.
- Query time on a phone, in a browser, or at 4x.
- Whether a fork beats a detour in time, and what a real player makes of a crew's answer.
