import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fixtureFor, fields, goldenHeats, goldenRules, regenerate } from '../scripts/relate/golden.mjs'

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

for (const rules of goldenRules)
  test(`golden heats under rules ${rules} match the saved summary for every course`, () => {
    const saved = JSON.parse(readFileSync(fixtureFor(rules), 'utf8'))
    const now = JSON.parse(JSON.stringify(goldenHeats(rules)))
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
        `golden heat ${id} under rules ${rules} differs at ${diff}. If intended, regenerate with: ${regenerate}`,
      )
    }
  })

test('rules 1 golden heats have no falls', () => {
  const saved = JSON.parse(readFileSync(fixtureFor('1'), 'utf8'))
  for (const [id, heat] of Object.entries(saved)) assert.equal(heat.events.fall, undefined, id)
})
