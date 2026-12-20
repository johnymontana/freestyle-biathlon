import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCourse } from '../src/geo.js'
import { Race, shove, shoveKeys, wipeout, rangeRunIn } from '../src/race.js'
import { Heat } from '../src/heat.js'
import { actions } from '../src/controls.js'
import { baseline } from '../src/rivals/policy.js'
import { fieldFor } from '../scripts/relate/heat-runner.mjs'
import { grid } from './grid.js'

const logan = makeCourse(grid, 'logan-pass')
const dt = 1 / 60
// Open snow on Logan Pass, well short of the first range's run-in.
const open = logan.ranges[0] - 120

// Two riders, the first shoving when told; neither steers.
function pair({ rules = '2', gap = 1, side = 1 } = {}) {
  const press = { side: 0 }
  const drive = (rider) => {
    rider.input.steer = 0
    rider.input.keys = new Set(
      rider.id === 'a' && press.side ? [press.side > 0 ? shoveKeys.right : shoveKeys.left] : [],
    )
  }
  const entries = ['a', 'b'].map((id) => ({ id, name: id.toUpperCase(), drive }))
  const heat = new Heat(logan, entries, { seed: 1, rules })
  const [a, b] = heat.riders
  while (a.race.phase !== 'ski') heat.update(dt, new Set(), 0)
  for (const r of [a, b]) {
    Object.assign(r.race, { d: open, speed: 14, v: 0, elapsed: 20 })
    // Skipped gates, crystals and jumps stay behind, so they score nothing on the next tick.
    for (const item of r.race.items) if (item.d < open + 1) item.done = true
  }
  a.race.x = 0
  b.race.x = side * gap
  return { heat, a, b, press }
}
// One tick with the shover pressing towards side, then released.
function shoveOnce(heat, press, side = 1) {
  press.side = side
  heat.update(dt, new Set(), 0)
  press.side = 0
}
const kinds = (heat, kind) => heat.events.filter((e) => e.kind === kind)

test('the shove keys are the race codes the controls bind', () => {
  const code = (id) => actions.find((a) => a.id === id).code
  assert.equal(code('shoveLeft'), shoveKeys.left)
  assert.equal(code('shoveRight'), shoveKeys.right)
})

test('a shove in reach costs the victim balance, pushes it aside and pays the shover', () => {
  for (const side of [1, -1]) {
    const { heat, a, b, press } = pair({ side })
    const boost = a.race.boost
    shoveOnce(heat, press, side)
    const [e] = kinds(heat, 'shove')
    assert.ok(e, 'a shove event')
    assert.equal(e.rider, 'a')
    assert.deepEqual([e.actor, e.victim, e.side, e.fell], ['a', 'b', side, false])
    assert.ok(Math.abs(b.race.balance - (1 - shove.balance)) < 1e-9)
    assert.equal(Math.sign(b.race.v), side)
    assert.ok(Math.abs(a.race.boost - boost - shove.boost) < 1e-9, `${boost} ${a.race.boost}`)
    assert.ok(a.race.speed < b.race.speed)
    assert.equal(b.race.down, null)
    assert.equal(kinds(heat, 'knockdown').length, 0)
  }
})

test('a shove with no rider in reach is a miss that still spends the cooldown', () => {
  for (const [gap, side] of [
    [shove.across + 0.3, 1],
    [1, -1],
  ]) {
    const { heat, a, b, press } = pair({ gap })
    shoveOnce(heat, press, side)
    assert.equal(kinds(heat, 'shove').length, 0)
    assert.equal(b.race.balance, 1)
    assert.ok(a.race.shoveWait > shove.cooldown - 2 * dt)
  }
  // Out of reach along the course.
  const { heat, b, press } = pair()
  b.race.d = open + shove.along + 0.5
  shoveOnce(heat, press)
  assert.equal(kinds(heat, 'shove').length, 0)
})

test('a rider can shove again only after the cooldown', () => {
  const { heat, a, b, press } = pair()
  shoveOnce(heat, press)
  assert.equal(kinds(heat, 'shove').length, 1)
  // Holding the key through the cooldown shoves once more, cooldown seconds later.
  press.side = 1
  let t = 0
  while (kinds(heat, 'shove').length < 2 && t < 3) {
    // Keep the pair level and in reach.
    Object.assign(b.race, { d: a.race.d, x: a.race.x + 1, v: 0, balance: 1 })
    heat.update(dt, new Set(), 0)
    t += dt
  }
  const [first, second] = kinds(heat, 'shove')
  assert.ok(second, 'a second shove')
  assert.ok(Math.abs(second.t - first.t - shove.cooldown) < 2 * dt, String(second.t - first.t))
})

test('an unsteady, landing or airborne rider is knocked down, naming the shover', () => {
  const setups = [(race) => (race.balance = wipeout.unsteady - 0.05), (race) => (race.landing = 0.5)]
  for (const setup of setups) {
    const { heat, b, press } = pair()
    setup(b.race)
    shoveOnce(heat, press)
    const [e] = kinds(heat, 'shove')
    assert.equal(e.fell, true)
    const [k] = kinds(heat, 'knockdown')
    assert.deepEqual([k.rider, k.actor, k.victim], ['b', 'a', 'b'])
    assert.ok(b.race.down)
    const fall = kinds(heat, 'fall').find((f) => f.rider === 'b')
    assert.deepEqual([fall.cause, fall.actor], ['knockdown', 'a'])
  }
  // In the air the arc finishes first and the fall comes on landing, still naming the shover.
  const { heat, a, b, press } = pair()
  b.race.jump()
  assert.ok(b.race.air)
  shoveOnce(heat, press)
  assert.equal(kinds(heat, 'knockdown').length, 1)
  assert.equal(b.race.down, null)
  for (let t = 0; t < 10 && !b.race.down; t += dt) heat.update(dt, new Set(), 0)
  const fall = kinds(heat, 'fall').find((f) => f.rider === 'b')
  assert.deepEqual([fall?.cause, fall?.actor], ['knockdown', 'a'])
  assert.notEqual(a.race.down?.cause, 'knockdown')
})

test('a shove and its knockdown come before the fall they cause', () => {
  const { heat, b, press } = pair()
  b.race.balance = 0.1
  shoveOnce(heat, press)
  const order = heat.events.filter((e) => e.kind !== 'go').map((e) => e.kind)
  assert.deepEqual(order.slice(0, 3), ['shove', 'knockdown', 'fall'])
  // The player hears them in the same order: the knockdown, then the wipeout.
  const heard = []
  const p = pair()
  const said = []
  p.heat.notify = (msg, sound, kind) => heard.push(kind) && said.push(msg)
  p.heat.player = p.b
  p.b.race.balance = 0.1
  shoveOnce(p.heat, p.press)
  assert.deepEqual(heard, ['knockdown', 'fall'])
  // Addressed to the player, while the log keeps naming both riders.
  assert.equal(said[0], `${p.heat.riders.find((r) => r !== p.b).name} knocked you down`)
})

test('one airborne rider shoved twice is knocked down once, by the first shover', () => {
  const press = { on: true }
  const drive = (rider) => {
    rider.input.steer = 0
    const key = { a: shoveKeys.right, c: shoveKeys.left }[rider.id]
    rider.input.keys = new Set(press.on && key ? [key] : [])
  }
  const heat = new Heat(
    logan,
    ['a', 'b', 'c'].map((id) => ({ id, name: id, drive })),
    { seed: 1, rules: '2' },
  )
  const [a, b, c] = heat.riders
  while (a.race.phase !== 'ski') heat.update(dt, new Set(), 0)
  for (const [r, x, d] of [
    [a, 0, open + 0.5],
    [b, 1, open],
    [c, 2, open],
  ]) {
    Object.assign(r.race, { d, x, v: 0, speed: 14, elapsed: 20 })
    for (const item of r.race.items) if (item.d < open + 1) item.done = true
  }
  b.race.jump()
  heat.update(dt, new Set(), 0)
  press.on = false
  assert.equal(kinds(heat, 'shove').length, 2)
  const knocks = kinds(heat, 'knockdown')
  assert.equal(knocks.length, 1)
  assert.equal(knocks[0].actor, 'a', 'the leader acts first')
  for (let t = 0; t < 10 && !b.race.down; t += dt) heat.update(dt, new Set(), 0)
  assert.equal(kinds(heat, 'fall').find((f) => f.rider === 'b')?.actor, 'a')
})

test('a rider knocked down earlier in the tick lands no shove of its own', () => {
  // b leads and shoves a, who is unsteady and also pressing shove towards b.
  const keys = { a: shoveKeys.right, b: shoveKeys.left }
  const drive = (rider) => {
    rider.input.steer = 0
    rider.input.keys = new Set([keys[rider.id]])
  }
  const heat = new Heat(
    logan,
    ['a', 'b'].map((id) => ({ id, name: id, drive })),
    { seed: 1, rules: '2' },
  )
  const [a, b] = heat.riders
  while (a.race.phase !== 'ski') heat.update(dt, new Set(), 0)
  Object.assign(a.race, { d: open, x: 0, v: 0, speed: 14, elapsed: 20, balance: 0.1 })
  Object.assign(b.race, { d: open + 1, x: 1, v: 0, speed: 14, elapsed: 20 })
  for (const r of [a, b]) for (const item of r.race.items) if (item.d < open + 2) item.done = true
  heat.update(dt, new Set(), 0)
  const shoves = kinds(heat, 'shove')
  assert.deepEqual(
    shoves.map((e) => e.actor),
    ['b'],
  )
  assert.ok(a.race.down)
  assert.equal(a.race.boost, 0)
})

test('a rider in a range run-in cannot be shoved', () => {
  const { heat, a, b, press } = pair()
  a.race.d = logan.ranges[0] - rangeRunIn - 1
  b.race.d = logan.ranges[0] - rangeRunIn + 0.5
  for (const item of b.race.items) if (item.d < b.race.d + 1) item.done = true
  assert.ok(a.race.canShove && b.race.runIn)
  shoveOnce(heat, press)
  assert.equal(kinds(heat, 'shove').length, 0)
})

test('a steady rider on the snow is not knocked down, and a downed rider is not a target', () => {
  const { heat, b, press } = pair()
  shoveOnce(heat, press)
  assert.equal(b.race.down, null)
  assert.equal(kinds(heat, 'knockdown').length, 0)
  const second = pair()
  second.b.race.fall('tree')
  shoveOnce(second.heat, second.press)
  assert.equal(kinds(second.heat, 'shove').length, 0)
})

test('shoves are refused early in the race, near a range, in the air and under rules 1', () => {
  const refused = [
    ({ a }) => (a.race.elapsed = shove.start - 1),
    ({ a, b }) => {
      for (const r of [a, b]) r.race.d = logan.ranges[0] - rangeRunIn + 5
    },
    ({ a }) => a.race.jump(),
  ]
  for (const setup of refused) {
    const p = pair()
    setup(p)
    shoveOnce(p.heat, p.press)
    assert.equal(kinds(p.heat, 'shove').length, 0)
    assert.equal(p.a.race.shoveWait, 0, 'a refused shove spends no cooldown')
  }
  const old = pair({ rules: '1' })
  shoveOnce(old.heat, old.press)
  assert.equal(kinds(old.heat, 'shove').length, 0)
  assert.equal(old.a.race.shoving, 0)
  // A Race alone reads the key but has no one to reach.
  const solo = new Race(logan, () => {}, Math.random, { rules: '2' })
  Object.assign(solo, { phase: 'ski', d: open, speed: 14, elapsed: 20 })
  solo.update(dt, new Set([shoveKeys.right]), 0)
  assert.equal(solo.shoving, 1)
  solo.update(dt, new Set([shoveKeys.right]), 0)
  assert.equal(solo.shoving, 0)
})

test('in a heat of shoving riders every shove and knockdown names both riders', () => {
  // Baseline riders that also shove whenever the key is free: the heat finds any victim.
  const field = fieldFor(logan.run, 3, 8).map((e, i) => {
    const drive = baseline(e.persona)
    return {
      ...e,
      drive: (rider, heat, dt) => {
        drive(rider, heat, dt)
        rider.input.keys.add(i % 2 ? shoveKeys.left : shoveKeys.right)
      },
    }
  })
  const heat = new Heat(logan, field, { seed: 3, rules: '2' })
  for (let k = 0; k < 900 / dt && !heat.done; k++) heat.update(dt, new Set(), 0)
  assert.ok(heat.done)
  const ids = new Set(heat.riders.map((r) => r.id))
  const events = heat.events.filter((e) => e.kind === 'shove' || e.kind === 'knockdown')
  assert.ok(kinds(heat, 'shove').length > 0)
  for (const e of events) {
    assert.ok(ids.has(e.actor) && ids.has(e.victim) && e.actor !== e.victim, JSON.stringify(e))
    assert.equal(e.rider, e.kind === 'shove' ? e.actor : e.victim)
  }
  // Every knockdown is one fall, naming the same shover; an airborne victim falls on landing.
  const pairs = (list) => list.map((e) => e.join(' ')).sort()
  const falls = heat.events.filter((e) => e.kind === 'fall' && e.cause === 'knockdown')
  assert.deepEqual(
    pairs(falls.map((e) => [e.rider, e.actor])),
    pairs(kinds(heat, 'knockdown').map((e) => [e.victim, e.actor])),
  )
})
