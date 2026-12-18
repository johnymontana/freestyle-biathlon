import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fixture, fields, goldenHeats, regenerate } from '../scripts/relate/golden.mjs'

const saved = JSON.parse(readFileSync(fixture, 'utf8'))
const now = JSON.parse(JSON.stringify(goldenHeats()))

// Counts and order must match exactly; time within 0.25 s and score within 1%.
const close = {
  time: (a, b) => a === b || Math.abs(a - b) <= 0.25,
  score: (a, b) => Math.abs(a - b) <= Math.abs(a) * 0.01,
}
const same = (field, a, b) => (close[field] ?? Object.is)(a, b)

// Returns the first difference as "rider field: saved -> now", or null.
function firstDifference(a, b) {
  if (a.run !== b.run) return `run: ${a.run} -> ${b.run}`
  const order = (x) => x.order.join(',')
  if (order(a) !== order(b)) return `finishing order: ${order(a)} -> ${order(b)}`
  for (const id of a.order)
    for (const f of fields)
      if (!same(f, a.riders[id][f], b.riders[id]?.[f]))
        return `${id} ${f}: ${a.riders[id][f]} -> ${b.riders[id]?.[f]}`
  for (const kind of new Set([...Object.keys(a.events), ...Object.keys(b.events)]))
    if (a.events[kind] !== b.events[kind]) return `events ${kind}: ${a.events[kind]} -> ${b.events[kind]}`
  const set = (x) => x.passes.map((p) => p.join('>')).sort()
  if (set(a).join() !== set(b).join()) return `passes: ${set(a).join(' ')} -> ${set(b).join(' ')}`
  return null
}

test('golden heats match the saved summary for every course', () => {
  assert.deepEqual(
    Object.keys(now).sort(),
    Object.keys(saved).sort(),
    `courses changed; regenerate with: ${regenerate}`,
  )
  for (const id of Object.keys(saved)) {
    const diff = firstDifference(saved[id], now[id])
    assert.equal(
      diff,
      null,
      `golden heat ${id} differs at ${diff}. If intended, regenerate with: ${regenerate}`,
    )
  }
})
