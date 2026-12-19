import { rival } from '../src/rivals/policy.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { missPenalty } from '../src/race.js'
import { makeCourse } from '../src/geo.js'
import { human } from '../src/heat.js'
import {
  FINISH_LIMIT,
  MAX_RIVALS,
  PLAYER,
  HOLD_PER_MISS,
  holdLeft,
  armHeat,
  ordinal,
  placeCall,
  position,
  results,
  finishHeat,
  heatSeed,
  rivalCount,
  rivals,
  startHeat,
  updateHeat,
} from '../src/rivals/field.js'
import { grid } from './grid.js'
import { shootNextTarget } from './race-input.js'

const logan = makeCourse(grid, 'logan-pass')
const baked = (id) => JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url)))
const dt = 1 / 90

test('rivalCount reads ?rivals=N beside ?run and clamps it to 0..7', () => {
  assert.equal(rivalCount(''), 0)
  assert.equal(rivalCount('?run=13'), 0)
  assert.equal(rivalCount('?run=13&rivals=3'), 3)
  assert.equal(rivalCount('?rivals=0'), 0)
  assert.equal(rivalCount('?rivals=-2'), 0)
  assert.equal(rivalCount('?rivals=40'), MAX_RIVALS)
  assert.equal(rivalCount('?rivals=two'), 0)
  assert.equal(rivalCount('?rivals='), 0)
})

test('heatSeed draws from crypto.getRandomValues', () => {
  const fake = { getRandomValues: (a) => ((a[0] = 1234), a) }
  assert.equal(heatSeed(fake), 1234)
  assert.ok(Number.isInteger(heatSeed()))
})

test('a heat puts the player in the centre and the rivals beside it, and keeps the seed', () => {
  const heard = []
  const heat = startHeat(logan, 3, { seed: 77, notify: (msg) => heard.push(msg) })
  assert.equal(heat.seed, 77)
  assert.equal(heat.player.id, PLAYER)
  assert.equal(heat.riders.length, 4)
  assert.equal(heat.player.race.x, 0)
  assert.deepEqual(
    rivals(heat).map((r) => r.race.x),
    [-7.5, -5, -2.5],
  )
  assert.equal(new Set(rivals(heat).map((r) => r.id)).size, 3)
  // Unarmed rivals hold still and the player's inputs reach only the player.
  for (let k = 0; k < 4 / dt; k++) updateHeat(heat, dt, new Set(['ArrowUp']), 0.3)
  for (const r of rivals(heat)) assert.equal(r.race.tuck < 0.01, true)
  assert.ok(heat.player.race.tuck > 0.5)
  assert.deepEqual(heard, ['Go!'])
})

test('an armed heat on Logan Pass finishes; rivals leave each range from their own offset', () => {
  const heard = []
  const heat = startHeat(logan, 3, { seed: 5, notify: (msg) => heard.push(msg) })
  armHeat(heat, baked('logan-pass'), rival)
  const left = new Map()
  for (let k = 0; k < 300 / dt && heat.player.race.phase !== 'done'; k++) {
    shootNextTarget(heat.player.race)
    updateHeat(heat, dt, new Set(), 0)
    for (const r of rivals(heat))
      if (r.race.phase === 'leaving' && !left.has(r.id + r.race.next)) left.set(r.id + r.race.next, r.race.x)
  }
  assert.equal(heat.player.race.phase, 'done')
  assert.ok(finishHeat(heat))
  assert.ok(heat.done)
  for (const r of rivals(heat)) assert.ok(r.finishedAt > 0)
  assert.deepEqual(
    [...left.values()].toSorted((a, b) => a - b),
    [-7.5, -7.5, -5, -5, -2.5, -2.5],
  )
  // Rivals never reach the event banner.
  const names = rivals(heat).map((r) => r.name)
  assert.ok(heard.every((msg) => !names.some((n) => msg.includes(n))))
  assert.equal(heard.filter((msg) => msg === 'Finish').length, 1)
})

test('finishHeat stops after FINISH_LIMIT seconds of race time', () => {
  const heat = startHeat(logan, 2, { seed: 3 })
  // Rivals who hold the brake cannot finish in time.
  for (const r of rivals(heat)) r.drive = (rider) => (rider.input.keys = new Set(['ArrowDown']))
  heat.player.race.phase = 'done'
  // A slice at a time, as the game spreads it over frames.
  let calls = 1
  while (!finishHeat(heat, 2)) calls++
  assert.equal(calls, FINISH_LIMIT / 2)
  assert.equal(heat.done, false)
  assert.ok(Math.abs(heat.clock - FINISH_LIMIT) < 0.1, String(heat.clock))
  assert.equal(finishHeat(heat, 2), true)
})

test('a miss holds a heat rider 1.5 s at the range exit, and a clean range adds no hold', () => {
  const heat = startHeat(logan, 1, { seed: 6 })
  const [r] = rivals(heat)
  const p = heat.player
  for (const rider of [p, r]) {
    rider.race.phase = 'range'
    rider.race.targets = [true, true, true, false, false]
    rider.race.clock = 0
  }
  r.drive = () => {}
  const heard = []
  heat.notify = (msg) => heard.push(msg)
  updateHeat(heat, 1 / 60, new Set(), 0)
  for (const rider of [p, r]) {
    assert.equal(rider.race.phase, 'leaving')
    assert.ok(
      Math.abs(rider.race.clock - (1.65 + 2 * HOLD_PER_MISS - 1 / 60)) < 0.02,
      String(rider.race.clock),
    )
    assert.equal(rider.held, 3)
  }
  // The banner keeps the range result; the hold is logged and counted down in the range readout.
  assert.ok(!heard.some((m) => m.startsWith('Hold')))
  assert.deepEqual(
    heat.events.filter((e) => e.kind === 'hold').map((e) => [e.rider, e.hold]),
    [
      ['player', 3],
      [r.id, 3],
    ],
  )
  assert.ok(Math.abs(holdLeft(heat) - 3) < 1e-9)
  // A clean range adds nothing.
  const clean = startHeat(logan, 1, { seed: 6 })
  clean.player.race.phase = 'range'
  clean.player.race.targets = [true, true, true, true, true]
  clean.player.race.clock = 0
  updateHeat(clean, 1 / 60, new Set(), 0)
  assert.equal(clean.player.held, undefined) // Under rules 2 the Race holds the rider itself, by the same amount, and the heat adds nothing.
  assert.equal(HOLD_PER_MISS, missPenalty)
  const two = startHeat(logan, 0, { seed: 6, rules: '2' })
  Object.assign(two.player.race, { phase: 'range', targets: [true, true, true, false, false], clock: 0 })
  updateHeat(two, 1 / 60, new Set(), 0)
  assert.equal(two.player.race.phase, 'leaving')
  assert.equal(two.player.held, undefined)
  assert.ok(Math.abs(two.player.race.penalty - 2 * missPenalty) < 1e-9)
  assert.ok(!two.events.some((e) => e.kind === 'hold'))
})

test('position, place calls and the results table follow the win rule', () => {
  const heat = startHeat(logan, 3, { seed: 2 })
  armHeat(heat, baked('logan-pass'), rival)
  const none = new Set()
  for (let t = 0; t < 30; t += 1 / 60) updateHeat(heat, 1 / 60, none, 0)
  const order = heat.standings()
  const at = position(heat)
  assert.equal(at.of, 4)
  assert.equal(at.place, order.indexOf(heat.player) + 1)
  // The player only stood still, so it is last with a gap to the rider ahead and none behind.
  assert.equal(at.place, 4)
  assert.equal(at.behind, null)
  assert.ok(at.ahead == null || at.ahead > 0)
  assert.equal(placeCall(0, 3), null)
  assert.equal(placeCall(3, 3), null)
  assert.equal(placeCall(4, 2), 'Up to 2nd')
  assert.equal(placeCall(1, 4), 'Down to 4th')
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23].map(ordinal), [
    '1st',
    '2nd',
    '3rd',
    '4th',
    '11th',
    '12th',
    '13th',
    '21st',
    '22nd',
    '23rd',
  ])
  // Run the field home: finished riders rank by finish time, holds included, gaps from the winner.
  heat.player.drive = human
  while (!heat.done && heat.clock < 400) updateHeat(heat, 1 / 60, new Set(['ArrowUp']), 0)
  const table = results(heat)
  assert.equal(table.length, 4)
  assert.deepEqual(
    table.map((r) => r.place),
    [1, 2, 3, 4],
  )
  const finished = table.filter((r) => r.finished)
  for (let i = 1; i < finished.length; i++) assert.ok(finished[i].time >= finished[i - 1].time)
  assert.equal(finished[0].behind, 0)
  assert.equal(table.filter((r) => r.player).length, 1)
  for (const row of finished) {
    const rider = heat.riders.find((r) => r.id === row.id)
    assert.equal(row.time, rider.finishedAt)
    assert.equal(row.held, rider.held ?? 0)
  }
})
