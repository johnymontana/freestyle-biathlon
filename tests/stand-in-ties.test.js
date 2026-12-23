// The ties experiment (#430, work 3): the candidate rules of scripts/relate/stand-in-ties.mjs, and that a
// heat with every one of them off is the control's.
import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCourse } from '../src/geo.js'
import { cast } from '../src/rivals/personas.js'
import { difficultyCast } from '../src/rivals/director.js'
import { tactics } from '../src/rivals/tactics.js'
import { frozenWatch } from '../scripts/relate/frozen-policies.mjs'
import { heatSetup, runHeat } from '../scripts/relate/heat-runner.mjs'
import { SHAM, TIES, createTies, grudges, mates, rivals } from '../scripts/relate/stand-in-ties.mjs'
import { raceTies, readArm } from '../scripts/relate/ties.mjs'
import { grid } from './grid.js'

const course = makeCourse(grid, 'hidden-lake')

// Riders by number on open snow at { d, lateral }, the one that decides first,, and the view a rider has of them.
function scene(places, { events = [], clock = 20, ranges = [], glades = [] } = {}) {
  const riders = Object.entries(places).map(([n, at]) => {
    const race = { phase: 'ski', line: null, d: 0, lateral: 0, speed: 20, ...at }
    if (n === 'you') return { id: 'you', persona: null, race }
    const persona = cast.find((p) => p.id === n.replace('r', 'rider-'))
    return { id: persona.id, persona, race }
  })
  const log = events.map((e) => ({ kind: 'shove', line: -1, d: 0, ...e }))
  return { riders, events: log, clock, course: { ranges, glades } }
}
function viewFor(heat, more = {}) {
  const [me, ...rest] = heat.riders
  const near = rest.map((o, k) => {
    const along = o.race.d - me.race.d
    const across = o.race.lateral - me.race.lateral
    return { i: k + 1, along, gap: Math.abs(along), across, speed: 20, down: false, air: false }
  })
  const by = (list) => list.sort((a, b) => a.gap - b.gap)[0] ?? null
  const beside = near.filter((o) => o.gap < 2 && Math.abs(o.across) <= 1.2)
  return {
    ...{ d: me.race.d, lateral: me.race.lateral, balance: 1, boost: 50, tow: 0, inside: 0 },
    ...{ down: false, air: false, canShove: true, place: 2, toLeader: 0, lead: 0, lastLeg: false },
    ...{ chase: null, hold: null, mode: null },
    ahead: by(near.filter((o) => o.along > 0)),
    behind: by(near.filter((o) => o.along <= 0)),
    beside: beside.map((o) => ({ i: o.i, side: Math.sign(o.across), knockable: false })),
    ...more,
  }
}
// What `arms` make of the rule's `name` for the first rider of the scene.
function ask(arms, name, places, { view, inputs, ...settings } = {}) {
  const heat = scene(places, settings)
  const v = viewFor(heat, view)
  const ties = createTies(heat, { arms, ...settings })
  return ties.decide(heat.riders[0], v, { name, inputs: inputs ?? tactics[name](v) })
}
const right = { inputs: { shove: 1 } }

test('crew-mates come before listed rivals, and the sham pairs are neither', () => {
  const field = difficultyCast('normal', cast).map((persona) => ({ id: persona.id, persona }))
  const pairs = (is) =>
    field.flatMap((a, i) =>
      field.slice(i + 1).flatMap((b) => (is(a, b) ? [a.id.slice(6) + '-' + b.id.slice(6)] : [])),
    )
  assert.deepEqual(pairs(mates).sort(), ['02-10', '05-08', '05-12', '06-07', '06-09', '07-09', '08-12'])
  assert.deepEqual(pairs(rivals).sort(), ['06-11', '07-08', '07-10', '09-12'])
  for (const pair of SHAM) {
    const [a, b] = pair.map((id) => field.find((r) => r.id === id))
    assert.ok(!mates(a, b) && !rivals(a, b))
    assert.ok(a.persona.aggression >= 0.5 && b.persona.aggression >= 0.5)
  }
})

test('a truce sends a shove elsewhere, or asks the rule again', () => {
  const mate = { r07: { d: 0 }, r06: { d: 0.5, lateral: 1 } }
  // Behind it there is nothing better to do; ahead of it, it has a tow.
  assert.equal(ask(['truce-shove'], 'shove', { r07: {}, r06: { d: -0.5, lateral: 1 } }).name, 'settle')
  assert.equal(ask(['truce-shove'], 'shove', mate).name, 'draft')
  assert.equal(ask(['truce-shove'], 'shove', mate, { settle: true }).name, 'settle')
  assert.deepEqual(ask(['truce-shove'], 'shove', { ...mate, r11: { lateral: -1 } }, right).inputs, {
    shove: -1,
  })
  // The nearest on that side is no mate, so the shove stands. So does one at a rider of another crew.
  assert.equal(ask(['truce-shove'], 'shove', { ...mate, r11: { lateral: 1 } }, right), null)
  assert.equal(ask(['truce-shove'], 'shove', { r07: {}, r11: { lateral: 1 } }), null)
  assert.equal(ask(['sham'], 'shove', { r07: {}, r11: { lateral: 1 } }).arm, 'sham')
  assert.equal(ask(['sham'], 'shove', mate), null)
  assert.equal(ask([], 'shove', mate), null)
})

test('a truce blocks no mate', () => {
  const heat = { r07: { d: 20 }, r06: { d: 14 } }
  const hold = { i: 1, gap: 6, across: 0 }
  assert.equal(ask(['truce-block'], 'block', heat, { view: { hold } }).name, 'settle')
  assert.equal(ask(['truce-block'], 'block', heat, { view: { place: 1 } }).name, 'settle')
  assert.equal(ask(['truce-block'], 'block', { r07: { d: 20 }, r11: { d: 14 } }, { view: { hold } }), null)
  // Both truces together: the shove spared is not chosen again in place of the block spared after it.
  const pair = { r07: {}, r06: { d: -0.5, lateral: 1 } }
  const both = ask(['truce-shove', 'truce-block'], 'shove', pair, { view: { hold: { ...hold, gap: 0.5 } } })
  assert.equal(both.name, 'settle')
})

test('a feud goes for a listed rival, or for the last to shove once it had time to tell', () => {
  const heat = { r07: {}, r02: { lateral: 1 }, r10: { lateral: -1 }, r06: { d: 50 } }
  const arm = ['feud-target']
  assert.deepEqual(ask(arm, 'shove', heat, right).inputs, { shove: -1 })
  assert.equal(ask(arm, 'shove', heat, { inputs: { shove: -1 } }), null)
  const by = (t, actor) => ({ ...right, events: [{ actor, victim: 'rider-07', t }] })
  assert.equal(ask(arm, 'shove', heat, by(10, 'rider-02')), null)
  assert.deepEqual(ask(arm, 'shove', heat, by(19.9, 'rider-02')).inputs, { shove: -1 })
  // A mate who shoved is no target, and leaves the listed rival one.
  assert.deepEqual(ask(arm, 'shove', heat, by(10, 'rider-06')).inputs, { shove: -1 })
  assert.equal(ask(arm, 'shove', heat, { ...right, glades: [{ enter: 100, exit: 200 }] }), null)
  const seen = { ...right, events: [{ actor: 'rider-02', victim: 'rider-09', t: 10 }] }
  assert.deepEqual(ask(arm, 'shove', { ...heat, r09: { d: 9 } }, seen).inputs, { shove: -1 })
  assert.equal(ask(arm, 'shove', { ...heat, r09: { d: 9 } }, { ...seen, wide: true }), null)
})

test('a feud passes close, moves aside or shoves back', () => {
  const pass = ask(['feud-pass'], 'slingshot', { r07: {}, r10: { d: 6 } })
  assert.deepEqual([pass.name, pass.inputs.aim], ['slingshot', { follow: 1, offset: TIES.pass }])
  assert.equal(ask(['feud-pass'], 'slingshot', { r07: {}, r11: { d: 6 } }), null)
  const near = { r07: {}, r10: { d: 4, lateral: 3 } }
  assert.deepEqual(ask(['feud-seek'], 'settle', near).inputs, { aim: { follow: 1, offset: -TIES.pass } })
  assert.equal(ask(['feud-seek'], 'draft', near), null)
  assert.equal(ask(['feud-seek'], 'settle', { r08: {}, r07: { d: 4, lateral: 3 } }), null)
  const back = { r08: { d: 20 }, r07: { d: 10 } }
  assert.deepEqual(ask(['feud-aside'], 'settle', back).inputs, { aim: { at: 1.9 } })
  assert.equal(ask(['feud-aside'], 'draft', back, { inputs: {} }), null)
  assert.equal(ask(['feud-aside'], 'settle', { r07: { d: 20 }, r08: { d: 10 } }), null)
  const events = [{ actor: 'rider-02', victim: 'rider-08', t: 10 }]
  const beside = { r08: {}, r02: { lateral: -1 } }
  assert.deepEqual(ask(['shove-back'], 'settle', beside, { events }).inputs, { shove: -1 })
  assert.equal(ask(['shove-back'], 'settle', beside), null)
})

test('a tow lasts until the mate is there, and then rests', () => {
  const heat = scene({ r07: { d: 300 }, r06: { d: 288 } })
  const ties = createTies(heat, { arms: ['tow'] })
  const at = (gap, clock) => {
    Object.assign(heat, { clock })
    heat.riders[1].race.d = 300 - gap
    const v = viewFor(heat)
    return ties.decide(heat.riders[0], v, { name: 'settle', inputs: {} })
  }
  const first = at(12, 20)
  assert.deepEqual([first.name, first.inputs.boost, first.inputs.aim.follow], ['block', false, 1])
  assert.equal(at(7, 22).arm, 'tow')
  assert.equal(at(5, 23), null)
  assert.deepEqual(
    ties.tows.map((t) => [t.why, t.s]),
    [['came', 3]],
  )
  assert.equal(at(12, 30), null)
  assert.equal(at(12, 33.5).arm, 'tow')
  assert.equal(at(12, 40), null)
  const shoved = [{ actor: 'rider-06', victim: 'rider-07', t: 1 }]
  const pair = { r07: { d: 300 }, r06: { d: 288 } }
  assert.equal(ask(['tow'], 'settle', pair, { events: shoved }), null)
  assert.equal(ask(['tow'], 'settle', pair, { ranges: [400] }), null)
  assert.equal(ask(['tow'], 'settle', { r07: { d: 300 }, r11: { d: 288 } }), null)
})

test('three riders hold a grudge against the player, and none at the easiest difficulty', () => {
  const who = (level) =>
    difficultyCast(level, cast)
      .filter((persona) => grudges({ persona }, level))
      .map((p) => p.id)
  assert.deepEqual(who('normal'), ['rider-06', 'rider-07', 'rider-12'])
  assert.deepEqual(who('hard'), ['rider-06', 'rider-07', 'rider-12'])
  assert.deepEqual(who('easy'), [])
  const near = { r06: { d: 20 }, you: { d: 14 } }
  assert.equal(ask(['player-block'], 'settle', near).inputs.aim.follow, 1)
  assert.equal(ask(['player-block'], 'settle', near, { difficulty: 'easy' }), null)
  assert.equal(ask(['player-block'], 'settle', { r11: { d: 20 }, you: { d: 14 } }), null)
  const far = { r06: { d: 40 }, you: { d: 20 } }
  assert.deepEqual(ask(['player-wait'], 'settle', far).inputs, { boost: false })
  assert.equal(ask(['player-wait'], 'settle', { ...far, r11: { d: 30 } }), null)
  const beside = { r06: {}, r11: { lateral: 1 }, you: { lateral: -1 } }
  assert.deepEqual(ask(['player-shove'], 'shove', beside, right).inputs, { shove: -1 })
  assert.equal(ask(['player-pass'], 'slingshot', { r06: {}, you: { d: 6 } }).arm, 'player-pass')
  assert.equal(ask(['player-seek'], 'settle', { r06: {}, you: { d: 4 } }).arm, 'player-seek')
  assert.equal(ask(['player-seek'], 'settle', { r12: {}, you: { d: 4 } }), null)
})

test('no tie acts on a rider that recovers, comes to a range or is off the snow', () => {
  const mate = { r07: {}, r06: { lateral: 1 } }
  for (const name of ['recover', 'ease', 'charge'])
    assert.equal(ask(['truce-shove'], name, mate, right), null)
  for (const view of [{ down: true }, { air: true }])
    assert.equal(ask(['truce-shove'], 'shove', mate, { ...right, view }), null)
})

test('with every arm off the control races unchanged, with and without a player', async () => {
  for (const [rules, policy, level] of [
    ['2', 'v2', null],
    ['3', 'v3', 'average'],
  ]) {
    const setup = heatSetup(course, { seed: 3, riders: 8, rules, difficulty: 'normal', level, policy })
    const plain = frozenWatch()
    const options = { seed: 3, rules, start: setup.start, each: plain.each, ...setup.options }
    const { heat } = runHeat(course, setup.make(), options)
    const watch = frozenWatch()
    let raced
    const each = (h) => (watch.each(h), (raced = h))
    const row = await raceTies({ course: course.id, seed: 3, rules, level, ground: true }, { each })
    assert.deepEqual(watch.result(raced), plain.result(heat))
    assert.deepEqual(row.changed, {})
  }
})

test('the same seed with ties gives the same heat twice', async () => {
  const job = { course: course.id, seed: 3, rules: '2', arm: 'truce-shove+truce-block' }
  const [a, b, off] = [await raceTies(job), await raceTies(job), await raceTies({ ...job, arm: 'none' })]
  assert.deepEqual(a, b)
  assert.notDeepEqual(a.pairs, off.pairs)
  assert.throws(() => readArm('truce'), /unknown arm/)
})

test('with every arm off the field over the minds changes nothing', async () => {
  const { courseWorld, mindEngine, runMindHeat } = await import('../scripts/relate/minds-runner.mjs')
  const { courseLattice } = await import('../src/relate/lattice.js')
  const engine = await mindEngine({ worker: true })
  const world = await courseWorld(engine, course)
  const setup = heatSetup(course, { seed: 3, riders: 8, rules: '3', difficulty: 'normal', policy: 'mind' })
  const entries = setup.make()
  const plain = frozenWatch()
  const { heat } = await runMindHeat(course, entries, {
    ...{ seed: 3, rules: '3', start: setup.start, each: plain.each, engine, world },
    ...{ lattice: courseLattice(course), lines: setup.lines, brains: entries.brains },
    ...setup.options,
  })
  await world.free()
  const watch = frozenWatch()
  let raced
  const each = (h) => (watch.each(h), (raced = h))
  await raceTies({ course: course.id, seed: 3, rules: '3', base: 'mind' }, { each })
  assert.ok(raced.intents.length > 0, 'the minds said nothing')
  assert.deepEqual(raced.intents, heat.intents)
  assert.deepEqual(watch.result(raced), plain.result(heat))
})
