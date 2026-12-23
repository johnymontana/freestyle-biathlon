// The rule for which marks of struck trees a rider can read (#430), and the option that takes it.
import assert from 'node:assert/strict'
import test from 'node:test'
import { Heat } from '../src/heat.js'
import { perceive } from '../src/rivals/perceive.js'
import { EYE, legible } from '../scripts/relate/mark-sight.mjs'
import { course, entries } from './minds.js'

// A made-up course whose snow lies at `height(d)`, the same all the way across.
const made = (height) => ({
  at: (d) => ({ x: 0, y: height(d), z: d, dx: 0, dz: 1 }),
  glades: [],
  snow: { sample: () => ({ height: 0 }) },
})
const at = (course, d, lateral = 0) => ({ race: { d, lateral, lift: 0, course } })
const strike = { d: 1000, ax: 2 }

test('a mark is read up to its distance, and not once the tree is passed', () => {
  const reads = legible(40)
  assert.equal(reads(at(course, 960), strike), true)
  assert.equal(reads(at(course, 959.99), strike), false)
  assert.equal(reads(at(course, 1000), strike), true)
  assert.equal(reads(at(course, 1000.01), strike), false)
})

test('a crest hides a mark behind it, and flat snow does not', () => {
  const flat = made(() => 0)
  const reads = legible(80, { ground: true })
  assert.equal(reads(at(flat, 940), strike), true)
  // The line from the eye at EYE to the mark at 3 m stands about 2.35 m up half way.
  assert.ok(EYE < 3)
  const crest = (top) => made((d) => Math.max(0, top - Math.abs(d - 970)))
  assert.equal(reads(at(crest(2), 940), strike), true)
  assert.equal(reads(at(crest(3), 940), strike), false)
  // From the crest on, the mark is in the open.
  assert.equal(reads(at(crest(3), 972), strike), true)
  // Without the ground the crest does not matter, and a higher mark shows over it.
  assert.equal(legible(80)(at(crest(3), 940), strike), true)
  assert.equal(legible(80, { ground: true, height: 6 })(at(crest(3), 940), strike), true)
  // A rider in the air sees over it too.
  const flying = at(crest(3), 940)
  flying.race.lift = 3
  assert.equal(reads(flying, strike), true)
})

test('a rider learns no mark that the option refuses, and asks again on the next look', () => {
  const heat = new Heat(course, entries(2), { seed: 1, rules: '2' })
  const [me] = heat.riders
  Object.assign(me.race, { phase: 'ski', d: 1000, x: 0, line: null })
  const hit = (d) =>
    heat.events.push({ seq: heat.events.length, t: 5, rider: 'x', kind: 'tree', d, x: 1, line: -1, ax: 1 })
  hit(1030)
  hit(1070)
  hit(1090)
  const since = heat.events.length
  const look = (marks) => perceive(me, heat, { since, teach: 'strikes', marks }).strikes.map((s) => s.d)
  assert.deepEqual(look(false), [])
  assert.deepEqual(look(true), [1030, 1070])
  assert.deepEqual(look(legible(80)), [1030, 1070])
  assert.deepEqual(look(legible(40)), [1030])
  const asked = []
  const refuse = (...args) => (asked.push(args), false)
  assert.deepEqual(look(refuse), [])
  assert.deepEqual(look(refuse), [])
  assert.deepEqual(
    asked.map(([rider, s, h]) => [rider === me, s.d, h === heat]),
    [1030, 1070, 1030, 1070].map((d) => [true, d, true]),
  )
  me.race.d = 1035
  assert.deepEqual(look(legible(40)), [1070])
})
