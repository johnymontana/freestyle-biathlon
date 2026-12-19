import { rival } from '../src/rivals/policy.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import {
  FINISH_LIMIT,
  MAX_RIVALS,
  PLAYER,
  armHeat,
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
