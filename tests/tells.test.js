import assert from 'node:assert/strict'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { Heat, human } from '../src/heat.js'
import { shove, shoveKeys } from '../src/race.js'
import { LAG, tapedMinds } from '../src/relate/minds.js'
import { intentFrom } from '../src/relate/think.js'
import { intent } from '../src/rivals/intent.js'
import { viewOf } from '../src/rivals/tactics.js'
import { riderTells } from '../src/rivals/tells.js'
import { grid } from './grid.js'

const course = makeCourse(grid, 'rising-wolf')
function field(drive = () => {}) {
  const notices = []
  const heat = new Heat(
    course,
    [
      { id: 'player', name: 'You', drive: human },
      { id: 'riv', name: 'Rival', drive },
    ],
    { seed: 3, rules: '2', notify: (msg, fx, kind) => notices.push({ msg, kind }) },
  )
  return { heat, rider: heat.riders[1], notices }
}

const move = (tactic, expiry = 1, target = 'player') => intent({ tactic, target, expiry, reason: 'grudge' })

test('a seeded heat gives fair warning before every targeted attack, including when re-raced from tape', () => {
  for (const hz of [60, 90]) {
    // From five metres the player closes into shove range before a block
    // matures. From nine metres there is still room to cover the line.
    for (const [tactic, along] of [
      ['block', -5],
      ['block', -9],
      ['shove', 0],
      ['slingshot', 5],
    ]) {
      const across = tactic === 'shove' ? 1 : 0
      const near = [{ id: 'player', along, across, grudge: 1 }]
      const it =
        tactic === 'slingshot'
          ? move(tactic)
          : intentFrom({ beliefs: [], near }, { aggression: 1 }, { clock: 0, balance: 1 })
      assert.equal(it.tactic, tactic)

      // Hold the real decision at its due tick. A tape with the marked intent
      // must produce the same event and withhold the attack until it matures.
      const live = field()
      live.heat.ticks = LAG
      for (let i = 0; i < LAG; i++) live.heat.clock += 1 / hz
      const marked = riderTells(true).take(live.rider, it, live.heat)
      const log = [{ tick: LAG, t: live.heat.clock, rider: live.rider.id, ...marked }]
      const attacks = []
      const gaps = []
      const { heat, rider, notices } = field((r, h) => {
        tape.due(r, h)
        const view = viewOf(r, h)
        const choice = tape.inputs(r, view, h)
        if (tactic === 'block' && h.clock >= live.heat.clock + 0.5 && h.clock < it.expiry)
          gaps.push(view.behind?.gap)
        r.input.keys.clear()
        if (h.ticks === LAG) assert.equal(choice?.name, 'settle')
        if (!choice || choice.name === 'settle') return
        assert.equal(choice.name, tactic)
        if (tactic === 'block') assert.ok(view.behind.gap >= shove.along)
        attacks.push(h.clock)
        if (tactic === 'shove') {
          assert.equal(choice.inputs.shove, 1)
          r.input.keys.add(shoveKeys.right)
        } else assert.equal(choice.inputs.aim.follow, 0)
      })
      const tape = tapedMinds(heat, JSON.parse(JSON.stringify(log)))
      // Two skiers already past the start. The gap can change during a tell.
      for (const r of heat.riders)
        Object.assign(r.race, { phase: 'ski', elapsed: 10, d: 15, x: 0, speed: 20, tow: 1, boost: 50 })
      heat.player.race.d += along
      heat.player.race.x += across
      for (let tick = 0; tick < hz; tick++) heat.update(1 / hz, new Set(), 0)
      const tells = heat.events.filter((e) => e.kind === 'tell')
      assert.equal(tells.length, 1)
      assert.equal(live.notices.length, 1)
      const [tell] = tells
      assert.equal(tell.t, live.heat.clock)
      assert.equal(tell.tactic, tactic)
      assert.equal(tell.target, heat.player.id)
      assert.equal(tell.rider, rider.id)
      assert.deepEqual(
        notices.filter((n) => n.kind === 'tell'),
        live.notices,
      )
      if (tactic === 'block' && along === -5) {
        assert.ok(gaps.length && gaps.every((gap) => gap < shove.along))
        assert.deepEqual(attacks, [], 'the warning cannot force an unsafe block')
        continue
      }
      assert.ok(attacks.length, tactic + ' executed')
      for (const t of attacks) assert.ok(t - tell.t >= 0.5 && t - tell.t <= 1)
      if (tactic === 'shove') assert.equal(heat.events.find((e) => e.kind === 'shove')?.t, attacks[0])
    }
  }
})

test('a refresh keeps the original warning and deadline, cancellation and changes start over', () => {
  const { heat, rider } = field()
  const tells = riderTells(true)
  const take = (it) => tells.take(rider, it, heat)
  const ready = (it) => tells.ready(rider, it, heat)
  const first = take(move('block'))
  heat.clock = 0.4
  const extended = take(move('block', 1.4))
  assert.equal(heat.events.length, 1)
  assert.ok(!ready(first) && !ready(extended))
  heat.clock = 0.5
  assert.ok(ready(extended))
  heat.clock = 1
  assert.ok(!ready(extended))
  const renewed = take(move('block', 2))
  assert.ok(!ready(renewed))
  heat.clock = 1.6
  assert.ok(ready(renewed))
  assert.ok(!ready(take(move('shove', 3))))
  take(null)
  heat.clock = 2.2
  const next = take(move('shove', 4))
  assert.ok(!ready(next))
  heat.clock = 3.3
  assert.ok(!ready(next))
  assert.deepEqual(
    heat.events.map((e) => e.t),
    [0, 1, 1.6, 2.2],
  )
})

test('late decisions cannot skip the lead time, and silence, old tapes and other targets stay unchanged', () => {
  const { heat, rider, notices } = field()
  const tells = riderTells(true)
  const old = riderTells()
  const block = move('block')
  assert.equal(old.take(rider, block, heat), block)
  assert.ok(old.ready(rider, block, heat))
  for (const it of [null, move('block', 1, 'another'), move('shove', 1, null), move('draft')]) {
    assert.equal(tells.take(rider, it, heat), it)
    assert.ok(tells.ready(rider, it, heat))
  }
  heat.clock = 0.6
  const late = tells.take(rider, block, heat)
  assert.ok(!tells.ready(rider, late, heat))
  assert.deepEqual(heat.events, [])
  assert.deepEqual(notices, [])
})
