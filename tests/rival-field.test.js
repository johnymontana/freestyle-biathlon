import { rival, v2 } from '../src/rivals/policy.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { exitHold, missPenalty } from '../src/race.js'
import { makeCourse } from '../src/geo.js'
import { human, lanes } from '../src/heat.js'
import { simulate } from '../scripts/relate/heat-runner.mjs'
import {
  FINISH_LIMIT,
  MAX_RIVALS,
  PLAYER,
  holdLeft,
  finisher,
  heatSeed,
  rivalCount,
  rulesFor,
  soloRules,
  rivals,
  startHeat,
} from '../src/rivals/field.js'
import {
  ordinal,
  placeCall,
  placeCaller,
  position,
  results,
  standingsTable,
} from '../src/rivals/standings.js'
import { grid } from './grid.js'
import { aimNextTarget, shootNextTarget } from './race-input.js'

const logan = makeCourse(grid, 'logan-pass')
const baked = (id) => JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url)))
const dt = 1 / 90

test('rivalCount reads ?rivals=N beside ?run, at most 7, and tells none from no count', () => {
  assert.equal(rivalCount('?run=13&rivals=3'), 3)
  assert.equal(rivalCount('?rivals=40'), MAX_RIVALS)
  assert.equal(rivalCount('?rivals=0'), 0, 'alone')
  for (const search of ['', '?run=13', '?rivals', '?rivals=', '?rivals=two', '?rivals=-2', '?rivals=3x'])
    assert.equal(rivalCount(search), null, `"${search}" asks for no count`)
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
  for (let k = 0; k < 4 / dt; k++) heat.update(dt, new Set(['ArrowUp']), 0.3)
  for (const r of rivals(heat)) assert.equal(r.race.tuck < 0.01, true)
  assert.ok(heat.player.race.tuck > 0.5)
  assert.deepEqual(heard, ['Go!'])
})

test('an armed heat on Logan Pass finishes; rivals leave each range from their own offset', () => {
  const heard = []
  const heat = startHeat(logan, 3, {
    seed: 5,
    notify: (msg) => heard.push(msg),
    policy: rival,
    lines: baked('logan-pass'),
  })
  const left = new Map()
  for (let k = 0; k < 300 / dt && heat.player.race.phase !== 'done'; k++) {
    shootNextTarget(heat.player.race)
    heat.update(dt, new Set(), 0)
    for (const r of rivals(heat))
      if (r.race.phase === 'leaving' && !left.has(r.id + r.race.next)) left.set(r.id + r.race.next, r.race.x)
  }
  assert.equal(heat.player.race.phase, 'done')
  assert.ok(finisher(heat).finish())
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

test('under rules 3 the player aims through the heat and rival policy v2 still clears the ranges', () => {
  const heat = startHeat(logan, 3, { seed: 5, rules: '3', policy: v2, lines: baked('logan-pass') })
  const player = heat.player.race
  for (let k = 0; k < 300 / dt && !heat.done; k++) {
    const aim = aimNextTarget(player)
    heat.update(dt, new Set(aim?.breath ? ['ShiftLeft'] : []), 0, aim)
    if (player.phase === 'done') finisher(heat).finish()
  }
  assert.equal(player.phase, 'done')
  assert.deepEqual([player.fired, player.hits, player.rounds], [10, 10, 8])
  for (const r of rivals(heat)) assert.ok(r.race.phase === 'done' && r.race.fired >= 10, r.id)
})

test('a finisher stops after FINISH_LIMIT seconds of race time', () => {
  const heat = startHeat(logan, 2, { seed: 3 })
  // Rivals who hold the brake cannot finish in time.
  for (const r of rivals(heat)) r.drive = (rider) => (rider.input.keys = new Set(['ArrowDown']))
  heat.player.race.phase = 'done'
  // A slice at a time, as the game spreads it over frames.
  let calls = 1
  const field = finisher(heat)
  while (!field.finish(2)) calls++
  assert.equal(calls, FINISH_LIMIT / 2)
  assert.equal(heat.done, false)
  assert.ok(Math.abs(heat.clock - FINISH_LIMIT) < 0.1, String(heat.clock))
  assert.equal(field.finish(2), true)
  assert.equal(field.settled, true)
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
  heat.update(1 / 60, new Set(), 0)
  for (const rider of [p, r]) {
    assert.equal(rider.race.phase, 'leaving')
    // Race holds the rider itself: the exit hold, then missPenalty per miss.
    assert.ok(Math.abs(rider.race.clock - (exitHold + 2 * missPenalty)) < 1e-9, String(rider.race.clock))
    assert.equal(rider.race.penalties, 3)
  }
  assert.equal(missPenalty, 1.5)
  // The range readout counts the penalty down, then the exit hold; a solo race shows none.
  assert.ok(Math.abs(holdLeft(p.race) - 3) < 1e-9)
  p.race.clock = exitHold
  assert.equal(holdLeft(p.race), 0)
  // A clean range adds nothing.
  const clean = startHeat(logan, 1, { seed: 6 })
  Object.assign(clean.player.race, { phase: 'range', targets: [true, true, true, true, true], clock: 0 })
  clean.update(1 / 60, new Set(), 0)
  assert.equal(clean.player.race.penalties, 0)
  assert.equal(holdLeft(clean.player.race), 0)
  // Under rules 2 the rules hold the rider by the same amount.
  const two = startHeat(logan, 0, { seed: 6, rules: '2' })
  Object.assign(two.player.race, { phase: 'range', targets: [true, true, true, false, false], clock: 0 })
  two.update(1 / 60, new Set(), 0)
  assert.equal(two.player.race.penalties, 3)
})

test('position, place calls and the results table follow the win rule', () => {
  const heat = startHeat(logan, 3, { seed: 2, policy: rival, lines: baked('logan-pass') })
  const none = new Set()
  for (let t = 0; t < 30; t += 1 / 60) heat.update(1 / 60, none, 0)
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
  while (!heat.done && heat.clock < 400) heat.update(1 / 60, new Set(['ArrowUp']), 0)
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
    assert.equal(row.time, heat.netTime(rider))
    assert.equal(row.held, rider.race.penalties)
  }
})

test('rivals start and shoot in their lanes; rules 2 gives every rider the seeded lanes instead', () => {
  const one = startHeat(logan, 3, { seed: 5 })
  assert.deepEqual(
    one.riders.map((r) => [r.race.x, r.race.rangeLane]),
    [
      [0, 0],
      [-7.5, -7.5],
      [-5, -5],
      [-2.5, -2.5],
    ],
  )
  const two = startHeat(logan, 3, { seed: 5, rules: '2' })
  assert.deepEqual(
    two.riders.map((r) => r.race.rangeLane),
    lanes(4, 5),
  )
})

test('pnpm relate:heats records a rival field as it does a baseline one, and refuses an unknown policy', () => {
  const cast = simulate(logan, { seed: 1, riders: 3, policy: 'rival' })
  assert.equal(cast.record.policy, 'rival')
  assert.equal(cast.record.start, 'mass')
  assert.ok(cast.record.quality && cast.record.riders.every((r) => r.place > 0))
  // Rivals race as a Quick Run heat does: misses are held.
  assert.ok(cast.heat.riders.every((r) => r.race.missPenalty === missPenalty))
  const base = simulate(logan, { seed: 1, riders: 3 })
  assert.equal('policy' in base.record, false)
  // Rival records carry the traits a baseline record does, and the scripted player keeps lane 0.
  assert.equal('colour' in cast.record.riders[0], false)
  const scripted = simulate(logan, { seed: 1, riders: 3, policy: 'rival', level: 'average' })
  assert.equal(scripted.heat.riders.find((r) => r.id === 'you').race.rangeLane, 0)
  assert.throws(() => simulate(logan, { seed: 1, riders: 3, policy: 'rivl' }), /unknown policy/)
})

test('the place caller reads twice a second, settles through the start, and spaces its calls', () => {
  const heat = startHeat(logan, 2, { seed: 3 })
  let place = 3
  const order = () => {
    const [p, a, b] = [heat.player, ...rivals(heat)]
    return place === 1 ? [p, a, b] : place === 2 ? [a, p, b] : [a, b, p]
  }
  heat.standings = order
  const tick = placeCaller(heat)
  assert.equal(tick(0, 0).place, 3)
  assert.equal(tick(0.3, 0.3), null, 'no readout within half a second')
  // A change while the start pack settles is not called.
  place = 2
  assert.equal(tick(1, 1).call, null)
  place = 1
  assert.equal(tick(7, 7).call, 'Up to 1st')
  // A second change within four seconds waits.
  place = 2
  assert.equal(tick(8, 8).call, null)
  assert.equal(tick(11.5, 11.5).call, 'Down to 2nd')
})

test('by default a heat with rivals races rules 3, ?rules=1 keeps it on 1b, and a run alone races 1b', () => {
  // The graded range is the default (ADR 0050, #329).
  assert.equal(rulesFor('', 7), '3')
  assert.equal(rulesFor('?run=13&rivals=3', 3), '3')
  assert.equal(rulesFor('?rules=1', 5), '1b')
  // Only a way back to the solo rules: other values race the default.
  assert.equal(rulesFor('?rules=3', 5), '3')
  assert.equal(rulesFor('?rules=2', 0), '1b')
  assert.equal(rulesFor('', 0), '1b')
})

test('?range=1 keeps the old range for one release: rules 2 in a heat, 1 alone or with ?rules=1', () => {
  assert.equal(rulesFor('?range=1', 7), '2')
  assert.equal(rulesFor('?run=13&range=1&rivals=3', 3), '2')
  assert.equal(rulesFor('?range=1&rules=1', 5), '1')
  assert.equal(rulesFor('?range=1&rules=3', 5), '2')
  assert.equal(rulesFor('?range=1&rules=2', 0), '1')
  assert.equal(rulesFor('?range=1', 0), '1')
})

test('the standings count falls under rules with falls only', () => {
  const time = (t) => t.toFixed(2)
  for (const rules of ['1', '2']) {
    const heat = startHeat(logan, 2, { seed: 3, rules })
    const [, a] = heat.riders
    // Two falls for one rival under rules 2; rules 1 has none to count.
    a.race.phase = 'ski'
    for (let k = 0; k < 2; k++) {
      a.race.balance = 0
      a.race.protect = 0
      a.race.knockdown()
      a.race.down = null
    }
    const rows = results(heat)
    const table = standingsTable(rows, false, time)
    if (rules === '2') {
      assert.equal(rows.find((r) => r.id === a.id).falls, 2)
      assert.ok(rows.every((r) => Number.isInteger(r.falls)))
      assert.match(table, /<th>Race time<\/th><th>Falls<\/th><th>Score<\/th>/)
      assert.equal(table.match(/<tr/g).length, rows.length + 1)
      assert.equal(table.split('<th>').length, table.split('</tr>')[1].split('<td>').length)
    } else {
      assert.ok(rows.every((r) => r.falls === null))
      assert.equal(table.includes('Falls'), false)
    }
  }
})

test('?range=2 still selects the graded range: 1b alone, 3 in a heat (ADR 0050)', () => {
  assert.equal(rulesFor('?range=2', 0), '1b')
  assert.equal(rulesFor('?range=2', 3), '3')
  assert.equal(rulesFor('?run=13&range=2&rivals=7', 7), '3')
  assert.equal(rulesFor('?range=2&rules=1', 3), '1b')
  // Only ?range=1 keeps the old range; any other value races the default, the graded range.
  assert.equal(rulesFor('?range=1', 3), '2')
  assert.equal(rulesFor('?range=3', 0), '1b')
  assert.equal(rulesFor('?range=', 3), '3')
  // A heat that cannot load its rivals races alone, keeping its range.
  assert.deepEqual(['1', '2', '1b', '3'].map(soloRules), ['1', '1', '1b', '1b'])
})
