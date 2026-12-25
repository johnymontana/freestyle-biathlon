// When the heat log's reader for the browser frame check (tests/browser/tree-log.js) says that a rider
// decided in time to go round a struck tree.
import test from 'node:test'
import assert from 'node:assert/strict'
import { treeLog } from './browser/tree-log.js'

const avoid = (d, x, more) => ({ d, x, kind: 'avoid', cause: { how: 'saw' }, ...more })
const strike = (rider, t, d, ax, line = -1) => ({ rider, kind: 'tree', line, t, d, ax })
const at = (rider, d, t) => ({ rider, d, t })
const near = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-9, `${value} is not ${expected}`)

// `first` struck the tree at 80 m early on. `second` fell at 60 m and lay there from 3 to 6 s, which its
// splits at 50 and 100 m do not show, so it reached the tree at 7 s. It decides once, at `t`.
const decided = (t) => {
  const { holds, met } = treeLog({
    seed: 1,
    clock: 9,
    riders: [{ id: 'first' }, { id: 'second' }],
    events: [
      strike('first', 1, 80, 2),
      { rider: 'second', kind: 'fall', line: -1, t: 3, d: 60, ax: 0 },
      { rider: 'second', kind: 'bump', line: -1, t: 6, d: 60, ax: 0 },
    ],
    splits: [at('second', 50, 2.5), at('second', 100, 8)],
    intents: [{ rider: 'second', t, holds: [avoid(80, 2)] }],
  })
  assert.equal(holds.length, 1)
  assert.deepEqual([met.length, met[0].rider, met[0].struck], [1, 'second', false])
  near(holds[0].before, 7 - t)
  return { inTime: holds[0].inTime, held: met[0].held !== null }
}

test('a decision is in time, and its tree held, only well before the rider reaches the tree', () => {
  assert.deepEqual(decided(6.3), { inTime: true, held: true })
  assert.deepEqual(decided(6.5), { inTime: false, held: false })
  assert.deepEqual(decided(7.1), { inTime: false, held: false })
})

// Three riders at a steady 10 m/s, `a` in front, then `b` 5 s and `c` 10 s behind it. All of them have
// been logged as far as 200 m. The tree at 100 m stands on the left and one at 101 m on the right; the
// log ends before anyone comes to the one at 300 m.
test('every rider that comes to a struck tree is met there once, and held by its own decision for it', () => {
  const splits = Object.entries({ a: 0, b: 5, c: 10 }).flatMap(([rider, from]) =>
    [0, 100, 200].map((d) => at(rider, d, from + d / 10)),
  )
  const log = treeLog({
    seed: 7,
    clock: 30,
    riders: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    splits,
    events: [
      // Struck by `b` as it came to it, when `a` had long gone by, and again by `c`, a metre off.
      strike('b', 15, 100, -4),
      strike('c', 20, 101, -3.5),
      // A tree of its own beside it, struck by `a`.
      strike('a', 10.1, 101, 4),
      // In a glade, so no tree of the piste.
      strike('a', 15, 150, 0, 2),
    ],
    intents: [
      { rider: 'a', t: 2 },
      // `a` decides for the tree that it is the first to strike.
      { rider: 'a', t: 5, holds: [avoid(101, 4)] },
      { rider: 'b', t: 12, holds: [avoid(101, 4)] },
      {
        rider: 'c',
        t: 17,
        holds: [
          // Let go of, another kind of hold, and a tree that nobody reaches.
          avoid(101, 4, { drop: true }),
          { d: 101, x: 4, kind: 'enter' },
          avoid(300, 0),
          avoid(100, -4),
        ],
      },
    ],
  })
  assert.deepEqual([log.seed, log.through, log.strikes, log.trunks], [7, 30, 3, 2])

  const holds = log.holds.map(({ rider, d, x, inTime }) => [rider, d, x, inTime])
  assert.deepEqual(holds, [
    ['a', 101, 4, true],
    ['b', 101, 4, true],
    ['c', 300, 0, false],
    ['c', 100, -4, true],
  ])
  const [, second, unreached, third] = log.holds
  assert.equal(unreached.before, null)
  near(second.before, 3.1)
  near(second.metres, 31)
  near(third.before, 3)

  // `a` passed the left tree before it was struck, and is the first striker of the right one.
  const met = log.met.map(({ rider, d, held, struck }) => [rider, d, held !== null, struck])
  assert.deepEqual(met.toSorted(), [
    ['b', 101, true, false],
    ['c', 100, true, true],
    // `c` let its hold of this one go, and `b`'s is not its own.
    ['c', 101, false, false],
  ])
})

test('the first rider to strike a tree never counts as coming to a struck one', () => {
  // Between these two times the reader puts it at the tree a rounding error after its own strike.
  assert.ok(0.3 + (0.9 - 0.3) > 0.9)
  const { met, trunks } = treeLog({
    seed: 1,
    clock: 2,
    riders: [{ id: 'a' }],
    splits: [at('a', 50, 0.3)],
    events: [strike('a', 0.9, 80, 2)],
  })
  assert.deepEqual([trunks, met], [1, []])
})
