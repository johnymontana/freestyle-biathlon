import assert from 'node:assert/strict'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { courseLattice } from '../src/relate/lattice.js'
import { THINK, intentFrom } from '../src/relate/think.js'
import { PLAYER } from '../src/rivals/field.js'
import { courseWorld, mindEngine } from '../scripts/relate/minds-runner.mjs'
import { STOPS, UNTIL, raceOne, stopOf } from '../scripts/relate/payback.mjs'
import { grid } from './grid.js'

// The scripted player of #457 and the count of what stops a grudge (scripts/relate/payback.mjs).
const course = makeCourse(grid, 'rising-wolf')
const lattice = courseLattice(course)
const engine = await mindEngine()
const world = await courseWorld(engine, course)

test('the scripted player shoves one rival twice, and that rider holds a strong grudge', async () => {
  const heat = await raceOne(course, { seed: 1, rivals: 5, difficulty: 'normal' }, { engine, world, lattice })
  const { target, shoves, grudge, strongAt } = heat.shover
  assert.equal(shoves.length, 2)
  assert.ok(shoves.every((s) => s.d < UNTIL * course.length))
  assert.ok(grudge >= THINK.grudge)
  assert.ok(strongAt > shoves[1].t)
  // Its own graph gives both shoves as the cause.
  const causes = heat.sources.filter((s) => s.rider === target && s.against === PLAYER)
  assert.deepEqual(
    causes.map((c) => c.why),
    ['shoved', 'shoved'],
  )
  // Each turn that a grudge might have moved is told apart as intentFrom decides it.
  assert.ok(heat.turns.stops.length > 0)
  assert.equal(heat.turns.disagree, 0)
})

const persona = { aggression: 0.8, risk: 0.5 }
const at = { clock: 10, station: 5, lane: 4, lateral: 0, balance: 1, down: false }
const rider = (along, more) => ({
  id: 'player',
  along,
  across: 1,
  closing: 0,
  grudge: 0.6,
  respect: 0.5,
  ...more,
})
const mate = { mate: true }

test('each stop is the first condition of the decision that a turn fails', () => {
  const cases = {
    unsteady: [[rider(-1)], { balance: 0.6 }],
    other: [[rider(-5), rider(-1, { id: 'x', grudge: 0 })]],
    closing: [[rider(-5, { closing: 2.1 })]],
    side: [[rider(-5, { across: 1.3 })]],
    along: [[rider(5)]],
    aggression: [[rider(-1)], {}, { aggression: 0.4 }],
    mate: [[rider(-1, mate)]],
    traffic: [[rider(-1), rider(30, { id: 'x', grudge: 0 })]],
    snow: [[rider(-1)], {}, {}, [{ st: 5, lane: 4, kind: 'ice', conf: 1 }]],
    given: [[rider(-1)]],
  }
  assert.deepEqual(Object.keys(cases), [...STOPS])
  for (const [stop, [near, more, traits, beliefs = []]] of Object.entries(cases)) {
    const decision = { near, beliefs, steps: [] }
    const [p, a] = [
      { ...persona, ...traits },
      { ...at, ...more },
    ]
    assert.equal(stopOf(near[0], decision, p, a), stop)
    const it = intentFrom(decision, p, a, undefined, { hazards: false })
    assert.equal(it?.reason === 'grudge', stop === 'given', stop)
  }
})
