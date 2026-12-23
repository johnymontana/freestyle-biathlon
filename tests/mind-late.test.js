// The counts of a mind's decisions that the browser check at 4× holds to its marks (openMinds in
// src/relate/minds.js, tests/browser/frame-budget.spec.js): on time, late, missed, unread.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Heat } from '../src/heat.js'
import { LAG, openMinds } from '../src/relate/minds.js'
import { turn } from '../src/relate/statements/mind.js'
import { course, engine, entries, lattice, lines } from './minds.js'

const tick = () => new Promise((resolve) => setImmediate(resolve))
const timeout = () => new Error('mind.turn: query timed out after 8ms')

// One skiing rider, whose decision reads the test answers. answer() lets the oldest one through to the
// graph, or fails it with an error.
async function rider(t) {
  const heat = new Heat(course, entries(1), { seed: 4, rules: '2' })
  heat.riders[0].race.phase = 'ski'
  const waiting = []
  const held = {
    ...engine,
    pageTime: () => 0,
    async call(db, statement, params, samples) {
      if (statement === turn) await new Promise((resolve, reject) => waiting.push({ resolve, reject }))
      return engine.call(db, statement, params, samples)
    },
  }
  const field = await openMinds(held, heat, { lines, lattice, callMs: 1, budgetMs: Infinity })
  t.after(() => field.close())
  const { stats } = field
  return {
    stats,
    waiting,
    async start() {
      field.frame()
      await tick()
      assert.equal(waiting.length, 1, 'no decision read was sent')
    },
    async answer(error) {
      const { resolve, reject } = waiting.shift()
      if (error) reject(error)
      else resolve()
      await field.settle()
    },
    ticks(n) {
      for (let i = 0; i < n; i++) heat.update(1 / 90, new Set(), 0)
    },
    counts: () => ({
      turns: stats.turns,
      onTime: stats.onTime,
      late: stats.late,
      missed: stats.missed,
      unread: stats.records.unread,
    }),
  }
}

test('a decision answered on its tick is on time, and one answered a tick later is late, once', async (t) => {
  const r = await rider(t)
  await r.start()
  r.ticks(LAG - 1)
  await r.answer()
  r.ticks(1)
  assert.deepEqual(r.counts(), { turns: 1, onTime: 1, late: 0, missed: 0, unread: 0 })

  // The rider thinks again after a fifth of a second.
  r.ticks(10)
  await r.start()
  r.ticks(LAG)
  assert.ok(r.stats.late > 0, 'a decision that was not there on its tick is not counted late')
  r.ticks(3)
  await r.answer()
  r.ticks(1)
  assert.deepEqual(r.counts(), { turns: 2, onTime: 1, late: 1, missed: 0, unread: 0 })
})

test('a decision whose read fails twice is missed and unread, and late too if it fails after its tick', async (t) => {
  const r = await rider(t)
  await r.start()
  // The first timeout is retried at once, so nothing is lost yet.
  r.waiting.shift().reject(timeout())
  await tick()
  assert.equal(r.waiting.length, 1)
  await r.answer(timeout())
  r.ticks(LAG)
  assert.deepEqual(r.counts(), { turns: 1, onTime: 0, late: 0, missed: 1, unread: 1 })

  r.ticks(10)
  await r.start()
  r.ticks(LAG)
  await r.answer(new Error('mind.turn: broken read'))
  r.ticks(1)
  assert.deepEqual(r.counts(), { turns: 2, onTime: 0, late: 1, missed: 2, unread: 2 })
})
