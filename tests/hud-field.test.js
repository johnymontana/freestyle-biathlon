import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { gap } from '../src/heat.js'
import { startHeat } from '../src/rivals/field.js'
import { rival } from '../src/rivals/policy.js'
import {
  BEHIND_MOST,
  BEHIND_WITHIN,
  TAG_FAR,
  TAG_WITHIN,
  behindArrows,
  crewColour,
  livePlaces,
  placesByDistance,
  rangeSplit,
  riderPlaces,
  tagScale,
} from '../src/hud/field.js'
import { chips, readouts } from '../src/hud/readouts.js'
import { RULESETS } from '../src/race.js'
import { grid } from './grid.js'

const logan = makeCourse(grid, 'logan-pass')
const baked = (id) => JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url)))
const state = (d, x = 0, speed = 20, extra = {}) => ({ d, x, line: null, speed, phase: 'ski', ...extra })

test('a name tag shows within 150 m, shrinks with distance and hides in the range sight', () => {
  assert.equal(tagScale(0), 1)
  assert.equal(tagScale(10), 1)
  assert.ok(tagScale(80) < 1 && tagScale(80) > TAG_FAR)
  assert.equal(tagScale(TAG_WITHIN), TAG_FAR)
  assert.equal(tagScale(TAG_WITHIN + 0.1), 0)
  assert.equal(tagScale(Infinity), 0)
  assert.equal(tagScale(NaN), 0)
  assert.equal(tagScale(5, true), 0)
  for (let d = 0; d < TAG_WITHIN; d += 5)
    assert.ok(tagScale(d + 5) <= tagScale(d), 'never grows with distance')
})

test('the crew colour falls back to the rider colour until the cast has crews', () => {
  assert.equal(crewColour({ colour: '#d6342c', crew: null }), '#d6342c')
  assert.equal(crewColour({ colour: '#d6342c', crew: { colour: '#123456' } }), '#123456')
  assert.equal(crewColour(undefined), '#ffffff')
})

test('replay places order riders by distance behind those who finished, who get none', () => {
  const viewer = state(300)
  const states = [state(400), null, state(200), state(250, 0, 0, { phase: 'done' })]
  const { viewer: you, riders } = placesByDistance(viewer, states)
  assert.deepEqual(riders, [2, null, 4, null])
  assert.equal(you, 3)
})

test('no places on the tags while the field waits for the start', () => {
  const views = [{ rider: 'a' }, { rider: 'b' }]
  const live = new Map([
    ['a', 1],
    ['b', 2],
  ])
  assert.deepEqual(riderPlaces(views, state(0, 0, 0, { phase: 'count' }), [], live), [null, null])
  assert.deepEqual(riderPlaces(views, state(0), [], live), [1, 2])
  assert.deepEqual(behindArrows(state(10), [state(2, 0, 0, { phase: 'count' })]), [])
})

test('live places follow the heat standings and refresh on their own clock', () => {
  const heat = startHeat(logan, 3, { seed: 5, policy: rival, lines: baked('logan-pass') })
  const places = livePlaces(heat, 0.25)
  const first = places(0)
  assert.equal(first.size, 4)
  assert.deepEqual([...first.values()].toSorted(), [1, 2, 3, 4])
  assert.equal(places(0.1), first, 'reuses the order inside the refresh interval')
  assert.notEqual(places(0.3), first)
  const views = heat.riders.slice(1).map((rider) => ({ rider }))
  assert.deepEqual(
    riderPlaces(views, null, [], places(0.3)),
    views.map((v) => places(0.3).get(v.rider)),
  )
})

test('arrows point at riders within 15 m behind, nearest first, sized by closing speed', () => {
  const viewer = state(500, 0, 20)
  const others = [
    state(495, 4, 26), // 5 m behind, to the right, closing fast
    state(510, 0, 20), // ahead
    state(500 - BEHIND_WITHIN - 1, 0, 30), // too far behind
    state(488, -3, 18), // 12 m behind, to the left, dropping back
    null,
    { ...state(497), far: true },
    state(499, 0, 20, { phase: 'done' }),
  ]
  const arrows = behindArrows(viewer, others)
  assert.deepEqual(
    arrows.map((a) => a.i),
    [0, 3],
  )
  assert.equal(arrows[0].gap, 5)
  assert.ok(arrows[0].side > 0 && arrows[1].side < 0)
  assert.ok(arrows[0].size > arrows[1].size)
  assert.ok(Math.abs(arrows[0].size - 1.3) < 1e-9)
  assert.equal(arrows[1].size, 0.85)
  assert.ok(arrows[0].closing > 0 && arrows[1].closing < 0)
  const crowd = Array.from({ length: 6 }, (_, i) => state(499 - i))
  assert.equal(behindArrows(viewer, crowd).length, BEHIND_MOST)
})

test('the range readout gives place, seconds to the leader and the hold for misses', () => {
  assert.equal(rangeSplit(null, gap), null)
  const heat = startHeat(logan, 2, { seed: 9, policy: rival, lines: baked('logan-pass') })
  const [player, a, b] = heat.riders
  const fake = {
    player,
    riders: heat.riders,
    standings: () => [a, player, b],
  }
  player.race.penalty = 3
  const split = rangeSplit(fake, (x, y) => (x === player && y === a ? 4.25 : null))
  assert.deepEqual(split, { place: 2, of: 3, behind: 4.25, held: 3 })
  const chasing = rangeSplit(fake, () => -0.8)
  assert.equal(chasing.place, 2)
  assert.equal(chasing.behind, null, 'a split from before the range does not show the leader ahead')
  const leading = rangeSplit({ ...fake, standings: () => [player, a, b] }, () => 1)
  assert.equal(leading.place, 1)
  assert.equal(leading.behind, null)
  // Main's event formats (#193): no seconds readout alone, in Show Off or on an interval start.
  assert.equal(rangeSplit({ ...fake, riders: [player] }, gap), null, 'Time Challenge')
  assert.equal(rangeSplit({ ...fake, format: 'showoff' }, gap), null, 'Show Off')
  assert.equal(rangeSplit({ ...fake, start: { type: 'interval' } }, gap), null, 'Sprint')
  assert.ok(
    rangeSplit({ ...fake, format: 'race', start: { type: 'pursuit' } }, () => 2),
    'Pursuit',
  )
})

test('chips read the race and carry their meaning in text', () => {
  assert.deepEqual(chips({ penalties: 0, down: null }, { heat: {} }), [])
  const both = chips({ penalties: 3, down: { t: 0.4, recovery: 1.6 } }, { heat: {} })
  assert.deepEqual(
    both.map((c) => [c.id, c.text]),
    [
      ['held', '+3.0 s held'],
      ['down', 'Down · 1.2 s'],
    ],
  )
  assert.deepEqual(chips({ penalties: 3, down: null }, { heat: null }), [], 'no hold readout alone')
  for (const r of readouts) assert.equal(typeof r.read, 'function')
})

test('the unsteady, draft and blocked chips show only under rules 2 (#263)', () => {
  const run = { heat: { riders: [{ id: 'r3', name: 'Rider Three' }] } }
  const rider = (rules) => ({
    ruleset: RULESETS[rules],
    penalties: 0,
    down: null,
    balance: 0.2,
    tow: 0.6,
    heldBy: 'r3',
  })
  assert.deepEqual(
    chips(rider('2'), run).map((c) => c.text),
    ['Unsteady', 'Draft 60%', 'Blocked · Rider Three'],
  )
  assert.deepEqual(chips(rider('1'), run), [])
  // Steady, out of the wake and clear: none.
  assert.deepEqual(chips({ ...rider('2'), balance: 0.9, tow: 0.01, heldBy: null }, run), [])
  // Down replaces unsteady.
  const down = chips({ ...rider('2'), down: { t: 0, recovery: 2 } }, run).map((c) => c.id)
  assert.ok(down.includes('down') && !down.includes('unsteady'))
})
