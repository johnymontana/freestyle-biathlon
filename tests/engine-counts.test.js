import test from 'node:test'
import assert from 'node:assert/strict'
import { LOST, addCounts, engineCounts, engineLine, noCounts } from '../scripts/relate/engine-counts.mjs'
import { marksFor } from './browser/frame-marks.js'

const fine = { turns: 100, errors: 0, recordsUnread: 0, late: 0, missed: 0 }
// Four seeds of a cell with a mind and an arm. `change(rows)` edits them.
const cell = (change = () => {}) => {
  const rows = [1, 2, 3, 4].map((seed) => ({
    seed,
    v2: { falls: 1 },
    mind: { ...fine },
    trunks: { ...fine },
  }))
  change(rows)
  return engineCounts('a-cell', rows, ['mind', 'trunks'])
}

test('the counters of every heat with minds are added up, and the control has none', () => {
  const { counts, fault } = cell((rows) => {
    rows[1].mind.late = 3
    rows[2].trunks.missed = 4
  })
  assert.equal(fault, null)
  assert.deepEqual(counts, { heats: 8, turns: 800, errors: 0, recordsUnread: 0, late: 3, missed: 4 })
  assert.deepEqual(addCounts(noCounts(), counts), counts)
  assert.equal(
    engineLine(addCounts(counts, counts)),
    'Engine of the minds, in all 16 heats that have them: 1600 turns, 0 errors, 0 unread decisions, 6 late and 8 missed decisions.',
  )
})

test('one error or one unread decision is a fault, named with its column, count and first seed', () => {
  const said = (change) => cell(change).fault
  assert.equal(
    said((rows) => rows.slice(1).forEach((row) => (row.trunks.errors = 2))),
    'a-cell counts 6 errors and 0 unread decisions in the heats of trunks, the first on seed 2: the engine of its minds failed',
  )
  assert.match(
    said((rows) => (rows[3].mind.recordsUnread = 1)),
    /counts 0 errors and 1 unread decisions in the heats of mind, the first on seed 4/,
  )
})

test('late and missed decisions together stay under 2% of the turns of each column', () => {
  assert.equal(LOST, marksFor(4, true).lost)
  const said = (late, missed) => cell((rows) => Object.assign(rows[2].mind, { late, missed })).fault
  assert.equal(said(7, 0), null)
  assert.equal(said(3, 4), null)
  // Exactly 2% of the mind's 400 turns, and 1% of the cell's 800: the arm does not make up for the mind.
  const eight = /counts 4 late and 4 missed decisions in the 400 turns of mind, and they must be under 2%/
  assert.match(said(4, 4), eight)
  assert.match(said(8, 0), /counts 8 late and 0 missed/)
  assert.match(said(0, 8), /counts 0 late and 8 missed/)
})

test('a heat without a counter is a fault, and is not taken for one with none to count', () => {
  for (const key of Object.keys(fine))
    for (const [value, shown] of [
      [undefined, 'nothing'],
      [null, 'null'],
      ['0', '"0"'],
      [-1, '-1'],
      [0.5, '0.5'],
    ]) {
      const { fault } = cell((rows) => (rows[1].trunks[key] = value))
      assert.match(
        fault ?? 'none',
        new RegExp(`^a-cell has ${shown} for ${key} in the heat of trunks on seed 2, `),
      )
    }
  assert.match(
    cell((rows) => delete rows[0].mind).fault,
    /has nothing for turns in the heat of mind on seed 1, /,
  )
  // Raced without its minds.
  assert.match(
    cell((rows) => (rows[0].mind.turns = 0)).fault,
    /has 0 for turns in the heat of mind on seed 1, /,
  )
})
