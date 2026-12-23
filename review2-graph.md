# Second review of #432: the graph and its statements

Read `common.md`, `review2-common.md`, this file, then the first round's report of this area,
`review-r1-graph-report.md`. Your finding ids are `graph-1`, `graph-2` and so on. The ids G1 to G6 belong
to that report: decide each afresh, as `review2-common.md` says.

## Your area

- `src/relate/statements/`: Cypher texts as constants, `statement(name, text, kind, budget)`. Read
  `holds.js` and `record.js` first;
- `src/relate/`: `engine.js`, `mind.js`, `map.js`, `learn.js`, `pricing.js`, `record.js`,
  `heat-session.js`, `race-host.js`, `race-client.js`, `race-worker.js`, `graph-reads.js`, `debug.js`,
  `world.js`, and the part of `minds.js` that keeps, sends and drops records (`save`, `dropOldest`,
  `handOn`, `settled`, `countRecord`);
- a heat stored as a graph: `statements/capture.js` and `graph-view.js`, `scripts/relate/load-capture.mjs`,
  `explore-capture.js`, `explore-store.js`;
- what a tool reads from a rider's graph after a heat: `trunksIn` in `scripts/relate/mind-measures.mjs`
  and its statement;
- the tests of all these, and the graph passages of `CONTRIBUTING.md` ("Rider minds") and of
  `docs/adr/ADR/0053.md`, `0054.md`, `0055.md` and `0060.md`.

Where to start **(claims)**: `recordTurn` in `record.js` writes a turn's **record**, all that the turn has
to write, in one transaction. `mind.recordStrike` writes one strike inside it. `mind.turn` is the read a
turn decides on, and `mind.turnAhead` is the same read with one column more, `trunks`: the struck trees
ahead, each with its reason (`why`). In the graph a struck tree is a `Trunk`, a strike a `Strike`, and
`(:Self)-[:LEARNED]->(:Strike)-[:AT]->(:Trunk)` says how the rider knows of it.

## Check at least

1. **Where Cypher lives.** In `src/` and `scripts/` every Cypher text must be a named constant in
   `src/relate/statements/`, sent only through `scripts/relate/engine.mjs` or `src/relate/engine.js`. This finds
   candidates, not proof:
   `git grep -nE '\b(MATCH|MERGE|CREATE|UNWIND|DELETE)\b *[({:$]' -- src scripts ':!src/relate/statements'`.
   Say which hits `main` already had. Can a caller send the race worker query text, or a statement that
   only a record or a tool may send?
2. **Predicates on row variables** belong in `WHERE`. In an inline property map they can give wrong rows
   (relatedb/relate#2165). Read every statement the pull request adds or changes, pattern by pattern,
   `MERGE` included. Where a map does read a row variable, run it with several hundred rows and compare.
   Parameters must be small and batched (relatedb/relate#2209): what is the largest parameter each of
   these statements can get late in a heat, and with a full backlog of unwritten records?
3. **Strikes in, trees out.** Can two nodes stand for one tree, or one for two? Can a strike be counted
   twice, lost, or lose the surest way it was known? Does the read return only what lies ahead, within its
   horizon, on the rider's run and on the piste? What of an empty graph, the start line, the last station?
   Are its first columns those of `mind.turn` on the same graph? Write down what you expect, then run it.
4. **The reason comes from the walk.** Cut the link and both the hold and its reason must go. Do it on a
   small graph (first script below), for `LEARNED` and for `AT`, and in whole heats (second script): with
   the link cut after every record no hold for a tree may appear in `heat.intents`, and the heat must have
   the events of one with `knows: 'none'`. Follow `why` from the row to the intent: does JavaScript add or
   replace any of it?
5. **One committed record per turn.** Make each kind of write fail, in turn, in three ways: it throws, it
   answers with no row, it answers with fewer rows than it was given.
   - What is left in the graph and in the rider's bookkeeping on the page? List each write that could fail
     in silence and be reported as done.
   - What happens to later turns, once and when the same thing fails every time? One item that can never
     be written must not keep the rider's other records out for the rest of the heat. The script `poison.mjs`
     in the first round's report shows one way; try an answer of `[]` too, and other statements.
   - Are the counts of committed, failed, empty, unread and dropped right, each item once?
   - Without a race worker the page writes the record statement by statement **(claim)**. When does the
     game do that, and do the guide and records say what then holds?
6. **No graph reads another.** Follow each handle from opening to use. A rider's record may hold only
   what that rider perceived. Explain every transaction over two graphs.
7. **The payoffs query** (`mind.choice`) must return its choice as the first row and be tested, and
   nothing in a default race may call it. Check all three.
8. **Time limits.** Take the list of statements a default race sends from `field.stats.calls`, in heats
   under both rule sets, and add what the seeding and the countdown send. For each one name the test that
   limits its time. Then slow it in your copy: every call, and only every third call. Does a test fail? Is
   each limit a multiple of a reference timed in the same run, with measurements behind it? What reads the
   declared budget, and which timeout applies inside a transaction? Check the ruling on statement
   times in `review2-common.md`.
9. **Cost.** Time the turn's read, a strike's write and a whole record on the graph a real rider has late
   in a Rising Wolf heat, in calibration units (`calibrationUnit()` in `scripts/calibration.mjs`), several
   times on the idle machine. Is the graph in the timing test at least as heavy as a real one? How much
   room is there?
10. **Mutations.** In each statement the pull request adds or changes, in `record.js` and in the record
    part of `minds.js`: drop a condition, turn a relationship round, move a boundary, remove a guard. List
    every change that no test caught, and whether it can alter a race, a shown reason or a figure.
11. **Where pieces meet.** Does `trunksIn` count everything a graph holds, however much that is, and
    agree with your own query? Do a capture's holds and strikes match the heat they came from? Do the
    guide's and records' sentences on what is written, kept, passed on, dropped and counted, with their
    numbers, match the code?

## Two scripts

Save them outside the checkout. The first opens one rider's mind (`node small.mjs <checkout>`):

```js
const root = 'file://' + process.argv[2] + '/'
const { engine, entries, lattice, lines } = await import(root + 'tests/minds.js')
const { rows } = await import(root + 'scripts/relate/engine.mjs')
const { createMind, freeMind, readTurn } = await import(root + 'src/relate/mind.js')
const { mindView, recordTurn } = await import(root + 'src/relate/record.js')
const { circuitFeelings } = await import(root + 'src/relate/feelings.js')
const riders = entries(), [me, other] = riders.map((r) => r.id)
const social = circuitFeelings().seed({ ...riders[0].persona, id: me }, riders.slice(1))
const mind = await createMind(engine, riders[0].persona,
  { lattice, lines, seed: 7, social, rivals: social.rivals })
const ask = (text) => rows(mind.handle, { name: 'mine', text })      // a query of your own
const record = { t: 41, traffic: null, seen: [], felt: [], crashes: [], saw: [], absent: [],
  report: null, intent: null,
  strikes: [{ seq: 1, how: 'saw', mine: false, rider: other, line: -1, d: 603.25, x: -3.1, t: 41, fall: 3 }] }
const message = structuredClone({ mind: mindView(mind), records: [record] })
mind.revisionSeq = (await recordTurn(engine, mind.handle, message)).revisionSeq
const ahead = async () => (await readTurn(engine, mind, 55, [], { d: 550, to: 750, line: -1 })).trunks
console.log(JSON.stringify(await ahead()))
ask('MATCH (:Self)-[k:LEARNED]->(:Strike) DELETE k')
console.log(JSON.stringify(await ahead()))
await freeMind(engine, mind)
```

The second goes into `own.mjs` of `review2-common.md`, before its last line. `onDone` gives you every
rider's open graph at the end of a heat:

```js
const cut = { name: 'mine.cut', text: 'MATCH (:Self)-[k:LEARNED]->(:Strike) DELETE k', kind: 'write' }
const severed = { ...engine, record: async (handle, message, samples) => {
  const done = await engine.record(handle, message, samples)
  await engine.call(handle, cut)
  return done
} }
const without = await race('mind', { engine: severed,
  onDone: (field) => { for (const { id, mind } of field.minds()) { /* query mind.handle */ } } })
console.log(without.heat.intents.filter((i) => i.holds?.length).length, falls(without))
```

## Run in full

On the unchanged checkout, one file at a time and nothing else running:

```sh
for t in mind-holds mind-record record-abort crash-source mind-map mind mind-turn mind-loop mind-trees \
  mind-measures minds-equal mind-history learn shortcut race-client relate-batches relate-engine \
  relate-world capture-holds graph-view payoff-choice timing/record timing/payoff timing/shortcut
do echo "== $t"; node --test --test-reporter=tap tests/$t.test.js | grep -E '^(not ok|# (pass|fail|skipped|todo))'; done
```

Then the checks above. On seeds of your block, race Rising Wolf, where riders strike many trees,
under rules 2 and 3, and one course with few strikes.

## Add to the report

A table of the statements the pull request adds or changes: name; sent in a default race or not; whether
check 2 holds; the test that limits its time; the mutation that no test caught, if any.
