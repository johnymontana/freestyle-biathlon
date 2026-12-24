// What a rider learned by crashing stays learned by crashing, however often it sees the place again.
// The source decides what the rider tells the others and what the panels show as the reason.
import assert from 'node:assert/strict'
import test from 'node:test'
import { crashed, createMind, disprove, freeMind, observe } from '../src/relate/mind.js'
import { mindView, recordTurn } from '../src/relate/record.js'
import { sawSnow } from '../src/relate/statements/mind.js'
import { recordSnow } from '../src/relate/statements/record.js'
import { read } from './count.js'
import { engine, entries, lattice, lines } from './minds.js'

const patches = lattice.cells.filter((c) => c.ice > 0.3)
const at = (c) => ({ kind: 'ice', spot: c.key, station: c.station, lane: c.lane })
const persona = entries()[0].persona

const sources = (mind, spots) => {
  const held = read(mind.handle, 'MATCH (b:Belief) RETURN b.key AS key, b.source AS source, b.conf AS conf')
  return spots.map(({ spot }) => {
    const { source, conf } = held.find((b) => b.key === 'ice@' + spot) ?? {}
    return [source, conf]
  })
}
const changes = (mind) =>
  read(
    mind.handle,
    'MATCH (r:Revision) RETURN r.belief AS belief, r.source AS source, r.cause AS cause ORDER BY r.seq',
  )

// The two statements a sighting can take: with its price on a map in one, and on its own.
for (const [statement, map] of [
  [sawSnow, false],
  [recordSnow, true],
])
  test(`a crash stays the source of a belief when the rider sees the place again (${statement.name})`, async (t) => {
    const mind = await createMind(engine, persona, {
      lattice,
      lines,
      map,
      seed: 7,
      rivals: [{ id: 'ana', name: 'Ana' }],
    })
    t.after(() => freeMind(engine, mind))
    // Patches the rider has not scouted.
    const free = patches.map(at).filter((p) => !sources(mind, [p])[0][0])
    const [hit, seen, told, other] = [0, 3, 6, 9].map((i) => free[i])
    const names = []
    const watched = {
      ...engine,
      transaction: (handle, fn, options) =>
        engine.transaction(
          handle,
          (tx) => fn({ call: (s, ...rest) => (names.push(s.name), tx.call(s, ...rest)) }),
          options,
        ),
    }
    const look = async (spots, conf, t) => {
      const record = {
        t,
        seen: [],
        felt: [],
        crashes: [],
        absent: [],
        saw: spots.map((s) => ({ ...s, conf })),
      }
      const done = await recordTurn(
        watched,
        mind.handle,
        structuredClone({ mind: mindView(mind), records: [record] }),
      )
      mind.revisionSeq = done.revisionSeq
    }
    await crashed(engine, mind, { ...hit, t: 1 })
    await observe(engine, mind, { ...told, conf: 1, t: 1, source: 'told', rival: 'ana' })
    // In one statement with a fresh sighting and with a tip, which seeing for itself does replace.
    await look([hit, seen, told], 0.9, 2)
    assert.deepEqual(sources(mind, [hit, seen, told]), [
      ['crashed', 0.95],
      ['saw', 0.9],
      ['saw', 0.95],
    ])
    // The crash is not a change of source either, so its history gains nothing from the sighting.
    assert.deepEqual(changes(mind), [
      { belief: 'ice@' + hit.spot, source: 'crashed', cause: 'crashed' },
      { belief: 'ice@' + told.spot, source: 'told', cause: 'told' },
      { belief: 'ice@' + told.spot, source: 'saw', cause: 'saw' },
    ])
    // Again and again, also after the rider once found the ice gone.
    await look([hit], 0.9, 3)
    await disprove(engine, mind, { ...hit, t: 4 })
    await look([hit, other], 0.9, 5)
    assert.deepEqual(sources(mind, [hit, other]), [
      ['crashed', 0.5],
      ['saw', 0.9],
    ])
    assert.deepEqual(
      changes(mind)
        .filter((r) => r.belief === 'ice@' + hit.spot)
        .map((r) => [r.source, r.cause]),
      [
        ['crashed', 'crashed'],
        ['crashed', 'nothing-there'],
        ['crashed', 'saw'],
      ],
    )
    assert.deepEqual(
      [...new Set(names)].filter((n) => /Snow$/.test(n)),
      [statement.name],
    )
  })
