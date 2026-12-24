// When the heat log's reader for the browser frame check (tests/browser/tree-log.js) says that a rider
// decided in time to go round a struck tree.
import test from 'node:test'
import assert from 'node:assert/strict'
import { treeLog } from './browser/tree-log.js'

// One rider struck the tree at 80 m early on. The other fell at 60 m and lay there from 3 to 6 s, which
// its splits at 50 and 100 m do not show, so it reached the tree at 7 s. It decides once, at `t`.
const decided = (t) => {
  const tree = { d: 80, x: 2, kind: 'avoid', cause: { how: 'saw' } }
  const { holds, met } = treeLog({
    seed: 1,
    clock: 9,
    riders: [{ id: 'first' }, { id: 'second' }],
    events: [
      { rider: 'first', kind: 'tree', line: -1, t: 1, d: 80, ax: 2 },
      { rider: 'second', kind: 'fall', line: -1, t: 3, d: 60, ax: 0 },
      { rider: 'second', kind: 'bump', line: -1, t: 6, d: 60, ax: 0 },
    ],
    splits: [
      { rider: 'second', d: 50, t: 2.5 },
      { rider: 'second', d: 100, t: 8 },
    ],
    intents: [{ rider: 'second', t, holds: [tree] }],
  })
  assert.equal(holds.length, 1)
  assert.deepEqual([met.length, met[0].rider, met[0].struck], [1, 'second', false])
  assert.ok(Math.abs(holds[0].before - (7 - t)) < 1e-9, `${holds[0].before} s before the tree`)
  return { inTime: holds[0].inTime, held: met[0].held !== null }
}

test('a decision is in time, and its tree held, only well before the rider reaches the tree', () => {
  assert.deepEqual(decided(6.3), { inTime: true, held: true })
  assert.deepEqual(decided(6.5), { inTime: false, held: false })
  assert.deepEqual(decided(7.1), { inTime: false, held: false })
})
