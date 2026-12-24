// A record is all there or absent, also when a statement fails without an error: it answers with no
// row where it always has one. recordTurn must then refuse the whole message.
import assert from 'node:assert/strict'
import test from 'node:test'
import { rows } from '../scripts/relate/engine.mjs'
import { circuitFeelings } from '../src/relate/feelings.js'
import { createMind, freeMind } from '../src/relate/mind.js'
import { mindView, recordTurn } from '../src/relate/record.js'
import { allEdges, allNodes } from '../src/relate/statements/shortcut.js'
import { engine, entries, lattice, lines } from './minds.js'

const riders = entries()
const [me, ana] = riders.map((r) => r.id)
const patches = lattice.cells.filter((c) => c.ice > 0.3 || c.well > 0.2)
const at = (c, conf) => ({
  kind: c.ice > 0.3 && c.ice >= c.well ? 'ice' : 'well',
  spot: c.key,
  station: c.station,
  lane: c.lane,
  conf,
})
const strike = (seq) => ({
  seq,
  how: 'crashed',
  mine: true,
  rider: me,
  line: -1,
  d: 500 + 100 * seq,
  x: -3,
  t: 8,
  fall: seq + 2,
})
const blank = (t) => ({
  t,
  traffic: null,
  seen: [],
  felt: [],
  crashes: [],
  saw: [],
  absent: [],
  strikes: [],
  report: null,
  intent: null,
})
// A turn with every kind of write. The rider already holds the first two patches.
const [held, gone, hit] = [patches[0], patches[6], patches[12]]
const full = () => ({
  ...blank(9),
  strikes: [strike(1), strike(2), strike(3)],
  seen: [
    { seq: 5, kind: 'overtake', rider: ana, other: me, d: 1, t: 8 },
    { seq: 6, kind: 'fall', rider: me, other: null, d: 1, t: 8 },
  ],
  crashes: [{ ...at(hit), t: 8, event: 6 }],
  saw: [at(held, 0.3)],
  absent: [at(gone)],
  report: {
    key: 'c|draft|' + ana,
    context: 'c',
    target: ana,
    tactic: 'draft',
    gain: 0.5,
    scars: [{ d: 1, x: 0 }],
  },
  intent: { tactic: 'settle', target: null, lane: null, expiry: 12, reason: 'map' },
})

async function openMind(t, map) {
  const social = circuitFeelings().seed({ ...riders[0].persona, id: me }, riders.slice(1))
  const options = { lattice, lines, map, seed: 7, social, rivals: social.rivals }
  const mind = await createMind(engine, riders[0].persona, options)
  t.after(() => freeMind(engine, mind))
  const known = { ...blank(1), saw: [at(held, 0.9), at(gone, 0.9)] }
  mind.revisionSeq = (await send(engine, mind, [known])).revisionSeq
  return mind
}
const send = (db, mind, records) =>
  recordTurn(db, mind.handle, structuredClone({ mind: mindView(mind), records }))

const size = ({ handle }) => ({
  nodes: rows(handle, allNodes).length,
  links: rows(handle, allEdges).length,
})
const contents = ({ handle }) => [rows(handle, allNodes), rows(handle, allEdges)]

// The engine whose nth call of the named statement inside a transaction writes nothing and answers
// with no row. `sent` lists the calls up to it and any after it.
function silent(name, nth) {
  const sent = []
  return {
    ...engine,
    sent,
    transaction: (handle, fn, options) =>
      engine.transaction(
        handle,
        (tx) =>
          fn({
            async call(statement, params, samples) {
              sent.push(statement.name)
              const count = sent.filter((n) => n === name).length
              if (statement.name === name && count === nth) return []
              return tx.call(statement, params, samples)
            },
          }),
        options,
      ),
  }
}

// What fails, the statement and which call of it, and whether the rider plans on a map.
for (const [what, name, nth, map] of [
  ['the first of three strikes', 'mind.recordStrike', 1, false],
  ['a strike between two others', 'mind.recordStrike', 2, false],
  ['the last of three strikes', 'mind.recordStrike', 3, false],
  ['a sighting', 'mind.sawSnow', 1, false],
  ['a sighting, priced on a map,', 'mind.recordSnow', 1, true],
  ['the revision of a belief seen again', 'mind.reviseLocal', 1, false],
  ['the revision of a belief seen again, on a map,', 'mind.reviseLocal', 1, true],
  ['a crash', 'mind.crashed', 1, false],
  ['the revision after a crash', 'mind.reviseSeen', 1, false],
  ['the revision of a belief found untrue', 'mind.reviseLocal', 2, false],
  ['what the rider witnessed', 'mind.witness', 1, false],
  ['what its last tactic earned', 'mind.report', 1, false],
  ['its intent', 'mind.intends', 1, false],
])
  test(`a record is refused whole when ${what} writes nothing`, async (t) => {
    const mind = await openMind(t, map)
    const [before, held] = [size(mind), contents(mind)]
    // The turn before it waits in the same message, so it must go too.
    const records = [{ ...blank(8), strikes: [strike(4)] }, full()]
    const db = silent(name, name === 'mind.recordStrike' ? nth + 1 : nth)
    await assert.rejects(send(db, mind, records), /mind\.record: a statement wrote too little/)
    // It got that far, and nothing was sent after it.
    assert.equal(db.sent.at(-1), name)
    assert.deepEqual(size(mind), before)
    assert.deepEqual(contents(mind), held)
    // The same message goes in once every statement answers.
    const done = await send(engine, mind, records)
    assert.deepEqual(
      done.strikes.map((s) => s.seq),
      [4, 1, 2, 3],
    )
    const after = size(mind)
    assert.ok(after.nodes > before.nodes && after.links > before.links, JSON.stringify({ before, after }))
  })
