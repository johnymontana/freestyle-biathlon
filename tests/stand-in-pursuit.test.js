// The pursuit of the ties experiment (#430, work 3): the rules of scripts/relate/stand-in-pursuit.mjs on small
// scenes, that a heat with none is as it was, and that the report keeps two players apart.
import test from 'node:test'
import assert from 'node:assert/strict'
import { cast } from '../src/rivals/personas.js'
import { frozenWatch } from '../scripts/relate/frozen-policies.mjs'
import { PURSUIT, createPursuits, unclear } from '../scripts/relate/stand-in-pursuit.mjs'
import { createTies, tieField } from '../scripts/relate/stand-in-ties.mjs'
import { raceTies, readArm, shoving } from '../scripts/relate/ties.mjs'
import { paired } from '../scripts/relate/ties-report.mjs'

const dt = 1 / 60
const PAIR = 'truce-shove+shove-back'

// Riders by number on open snow; `you` is the player. Every race can be changed between steps.
function scene(places, more = {}) {
  const riders = Object.entries(places).map(([n, at]) => {
    const race = {
      ...{ phase: 'ski', line: null, d: 500, lateral: 0, v: 0, speed: 25, balance: 1, boost: 50 },
      ...{ elapsed: 20, canShove: true, shoveWait: 0, down: null, air: null },
      ...at,
    }
    if (n === 'you') return { id: n, persona: null, race, random: () => 0 }
    const persona = cast.find((p) => p.id === n.replace('r', 'rider-'))
    return { id: persona.id, persona, race, random: () => 0 }
  })
  const course = { ranges: [], glades: [], length: 3000, ...more.course }
  return { riders, events: [], clock: 20, ticks: 1200, course }
}
const SEED = { pursuits: ['go-player'], budget: 10 }
const BACK = { pursuits: ['go-back'], for: 5 }
const near = { r06: {}, you: { d: 510, lateral: 1 } }

// The pursuits of a scene: ask(choice) for the first rider's answer, pass(n) to let ticks go by.
function hunt(places, settings = SEED, more = {}) {
  const heat = scene(places, more)
  const hunts = createPursuits(heat, settings)
  const [me] = heat.riders
  return {
    ...{ heat, hunts, me: me.race, other: heat.riders[1].race },
    ask: (choice, own) => hunts.decide(me, {}, choice, own),
    pass(n = 1) {
      for (let i = 0; i < n; i++) {
        heat.clock += dt
        heat.ticks++
        hunts.watch()
      }
    },
    log: (event) => heat.events.push({ line: -1, d: 500, ax: 0, t: heat.clock, ...event }),
  }
}
const starts = (places, settings, more) => hunt(places, settings, more).ask('settle') !== null

test('a pursuit starts on clear snow, within range, and only by who may', () => {
  assert.ok(starts(near))
  assert.ok(!starts({ r11: {}, you: near.you }), 'only the cast’s rivals of the player go')
  assert.ok(!starts(near, { ...SEED, difficulty: 'easy' }))
  assert.ok(!starts(near, { ...SEED, budget: 0 }))
  assert.ok(!starts({ r06: {}, you: { d: 531 } }))
  assert.ok(!starts(near, { ...SEED, range: 5 }))
  const first = { elapsed: 4 }
  for (const r06 of [first, { balance: 0.6 }, { air: {} }, { down: {} }, { line: { i: 0 } }])
    assert.ok(!starts({ ...near, r06 }), JSON.stringify(r06))
  for (const you of [{ air: {} }, { down: {} }, { phase: 'range' }]) assert.ok(!starts({ r06: {}, you }))
  for (const choice of ['recover', 'ease', 'charge', undefined]) assert.equal(hunt(near).ask(choice), null)
  assert.ok(hunt(near).ask('slingshot'))
  // The place 40 m on is clear at 160 m before a fork or a range, and not at 159.
  for (const at of [(d) => ({ ranges: [d] }), (d) => ({ glades: [{ enter: d, exit: d + 90 }] })]) {
    assert.ok(starts(near, SEED, { course: at(661) }))
    assert.ok(!starts(near, SEED, { course: at(660) }))
  }
  assert.ok(!starts(near, SEED, { course: { length: 580 } }))
  const course = { glades: [{ enter: 480, exit: 600 }], ranges: [], length: 3000 }
  assert.equal(unclear(course, 500), null, 'the piste beside a fork is clear')
  const snow = (s) => ({
    course: { snow: { sample: (d, x) => (d === 528 && x < 0.5 ? s : { ice: 0, well: 0 }) } },
  })
  assert.ok(!starts(near, SEED, snow({ ice: 0.6, well: 0 })))
  assert.ok(!starts(near, SEED, snow({ ice: 0, well: 0.3 })))
  assert.ok(starts(near, SEED, snow({ ice: 0.5, well: 0.25 })))
})

test('a rider goes to its own side of the target, or to the other when that is taken', () => {
  const { aside, lead } = PURSUIT
  const at = (places) => hunt(places).ask('settle')?.inputs.aim.at
  assert.equal(at(near), 1 - aside)
  assert.equal(at({ r06: { lateral: 2 }, you: { d: 510, lateral: 1, v: 2 } }), 1 + aside + 2 * lead)
  assert.equal(at({ ...near, r11: { d: 510 } }), 1 + aside)
  assert.equal(at({ r06: { lateral: 8.4 }, you: { d: 510, lateral: 8 } }), 8 - aside)
  assert.equal(at({ ...near, r11: { d: 510 }, r02: { d: 510, lateral: 2 } }), undefined)
  assert.equal(at({ ...near, r11: { d: 502, lateral: 1 } }), undefined, 'a rider beside it')
})

test('a known tree stops a start and ends a pursuit', () => {
  const h = hunt(near)
  h.log({ kind: 'tree', rider: 'rider-11', d: 550, ax: 2 })
  h.pass()
  assert.equal(h.ask('settle'), null)
  const far = hunt(near)
  far.log({ kind: 'tree', rider: 'rider-11', d: 581, ax: 2 })
  far.pass()
  assert.ok(far.ask('settle'), 'struck out of view')
  const holds = () => [{ kind: 'avoid', line: -1, d: 540, x: 3 }]
  assert.ok(!starts(near, { ...SEED, holds }))
  far.log({ kind: 'tree', rider: 'rider-11', d: 565, ax: 3 })
  far.pass()
  assert.deepEqual(far.ask(undefined), { release: true })
  assert.equal(far.hunts.log[0].why, 'tree')
})

test('speed, boost and brake follow the target, tick by tick', () => {
  const h = hunt(near)
  assert.deepEqual([h.ask('settle').inputs.tuck, h.ask().inputs.boost], [true, true])
  Object.assign(h.me, { speed: 31, d: 510 })
  assert.deepEqual({ ...h.ask().inputs, aim: 0 }, { aim: 0, tuck: false, boost: false, brake: false })
  // Ahead of it: brake only when well over, and stop as soon as the speed is right.
  Object.assign(h.me, { speed: 24, d: 514 })
  assert.equal(h.ask().inputs.brake, true)
  h.me.speed = 22.5
  assert.equal(h.ask().inputs.brake, true)
  h.me.speed = 21.8
  assert.deepEqual([h.ask().inputs.brake, h.ask().inputs.tuck], [false, false])
})

test('it shoves the target alone, after half a second beside it', () => {
  const beside = { r12: {}, you: { lateral: 1 } }
  const h = hunt(beside)
  assert.equal(h.ask('settle').name, 'settle')
  h.pass(29)
  assert.equal(h.ask().name, 'settle')
  h.pass(1)
  // Rider 12 is under aggression 0.5, and shoves in a pursuit all the same.
  assert.deepEqual([h.ask().name, h.ask().inputs.shove], ['shove', 1])
  for (const no of [{ canShove: false }, { shoveWait: 0.5 }, { balance: 0.6 }]) {
    const before = { ...h.me }
    Object.assign(h.me, no)
    assert.equal(h.ask().name, 'settle')
    Object.assign(h.me, before)
  }
  h.log({ kind: 'shove', actor: 'rider-12', victim: 'you' })
  h.pass()
  assert.equal(h.hunts.log[0].shoves.length, 1)
  h.heat.riders.push(scene({ r11: { lateral: 0.8 } }).riders[0])
  assert.equal(h.ask().name, 'settle', 'another rider is nearer')
})

test('it ends for each of its reasons, and rests', () => {
  const end = (change, choice, settings = SEED) => {
    const h = hunt(near, settings)
    h.ask('settle')
    h.pass()
    change?.(h)
    const it = h.ask(choice)
    return [h.hunts.log[0].why, it]
  }
  const release = { release: true }
  assert.deepEqual(
    end((h) => h.pass(600)),
    ['time', release],
  )
  assert.deepEqual(
    end((h) => (h.me.down = {})),
    ['down', release],
  )
  assert.deepEqual(
    end((h) => (h.other.down = {})),
    ['target down', release],
  )
  assert.deepEqual(
    end((h) => (h.other.line = { i: 0 })),
    ['target on a fork', release],
  )
  assert.deepEqual(
    end((h) => (h.me.balance = 0.44)),
    ['balance', release],
  )
  assert.deepEqual(
    end((h) => (h.heat.course.ranges = [630])),
    ['range ahead', release],
  )
  assert.deepEqual(end(null, 'ease'), ['choice', null])
  assert.deepEqual(
    end((h) => ((h.other.d = 541), h.pass(59))),
    [undefined, end()[1]],
  )
  assert.deepEqual(
    end((h) => ((h.other.d = 541), h.pass(60))),
    ['lost', release],
  )
  const h = hunt(near)
  h.ask('settle')
  h.me.phase = 'range'
  h.pass()
  assert.equal(h.hunts.log[0].why, 'at a range')
  h.me.phase = 'ski'
  assert.ok(h.hunts.active(h.heat.riders[0]), 'the brake is still to be let go')
  assert.deepEqual(h.ask(), release)
  h.pass(175)
  assert.equal(h.ask('settle'), null)
  h.pass(6)
  assert.ok(h.ask('settle'))
})

test('an earned pursuit goes after the last to shove, renewed by a new shove', () => {
  const places = { r06: {}, r02: { d: 510 }, r11: { d: 512, lateral: 4 }, r09: { d: 508, lateral: -4 } }
  const h = hunt(places, BACK)
  const shoved = (actor) => h.log({ kind: 'shove', actor, victim: 'rider-06' })
  assert.equal(h.ask('settle'), null)
  shoved('rider-02')
  h.pass(30)
  assert.equal(h.ask('settle'), null, 'too soon to tell')
  shoved('rider-09')
  h.pass(40)
  h.ask('settle')
  assert.equal(h.hunts.log[0].target, 'rider-02', 'a crew-mate is no target')
  shoved('rider-02')
  h.pass(260)
  shoved('rider-11')
  assert.ok(!h.ask().release, 'the second shove gave it five more seconds')
  h.pass(45)
  assert.deepEqual(h.ask(), { release: true })
  assert.equal(h.hunts.log[0].why, 'time')
  const seeded = hunt(near, { pursuits: ['go-player', 'go-player-back'], budget: 10, for: 10 })
  seeded.ask('settle')
  seeded.log({ kind: 'shove', actor: 'you', victim: 'rider-06' })
  seeded.pass(37)
  seeded.ask()
  assert.ok(seeded.hunts.log[0].earned)
})

test('one at a time gives the turn to the nearest who could start', () => {
  const one = { ...SEED, one: true }
  const three = { r06: {}, you: { d: 510 }, r07: { d: 506, lateral: 4 } }
  assert.equal(hunt(three, one).ask('settle'), null)
  assert.ok(hunt({ ...three, r07: { d: 506, lateral: 4, balance: 0.5 } }, one).ask('settle'))
  const h = hunt({ ...three, r07: { d: 495, lateral: 4 } }, one)
  assert.ok(h.ask('settle'))
  h.heat.riders[2].race.d = 509
  assert.equal(h.hunts.decide(h.heat.riders[2], {}, 'settle'), null)
})

test('over a mind, a pursuit prevents, drops or gives way', () => {
  const block = { name: 'block', inputs: {} }
  const draft = { name: 'draft', inputs: {} }
  const h = hunt(near)
  assert.equal(h.ask('settle', draft), null)
  assert.deepEqual(h.hunts.mind, { prevented: 1, dropped: 0 })
  assert.ok(h.ask('settle', block))
  assert.equal(h.ask(undefined, draft).name, 'settle')
  assert.equal(h.hunts.mind.dropped, 2)
  assert.deepEqual(h.ask(undefined, { name: 'settle', inputs: { forks: false } }), { release: true })
  assert.equal(h.hunts.log[0].why, 'mind')

  // The field asks the mind once a tick, and lays what ends a pursuit over the release.
  const { heat, hunts } = hunt(near)
  const [rider] = heat.riders
  let answer = null
  const asked = { due: 0, inputs: 0 }
  const mind = { due: () => (asked.due++, !!answer), inputs: () => (asked.inputs++, answer) }
  const field = tieField(heat, createTies(heat, {}), { mind, hunts })
  const view = { beside: [] }
  field.due(rider, heat)
  assert.equal(field.inputs(rider, view, heat, 'settle').name, 'settle')
  assert.equal(field.due(rider, heat), true)
  field.inputs(rider, view, heat)
  assert.deepEqual(asked, { due: 2, inputs: 1 })
  answer = { name: 'conserve', inputs: { tuck: true, forks: false } }
  field.due(rider, heat)
  const inputs = { tuck: true, boost: false, brake: false, forks: false }
  assert.deepEqual(field.inputs(rider, view, heat), { name: 'conserve', inputs })
  assert.equal(hunts.log[0].why, 'mind')
})

test('the shoving player waits its reaction time, and shoves the nearer side', () => {
  const heat = scene({ you: {}, r06: { lateral: 1 }, r02: { lateral: -0.95 } })
  const [you] = heat.riders
  you.input = { keys: new Set() }
  const drive = shoving((r) => r.input.keys.clear(), { reaction: 0.3 })
  for (let i = 0; i < 17; i++) drive(you, heat, dt)
  assert.equal(you.input.keys.size, 0)
  drive(you, heat, dt)
  assert.deepEqual([...you.input.keys], ['Comma'])
  you.race.shoveWait = 1
  drive(you, heat, dt)
  assert.equal(you.input.keys.size, 0)
})

test('without time a pursuit leaves the heat as it is, and a seed gives the same heat twice', async () => {
  const run = async (arm) => {
    const watch = frozenWatch()
    let heat
    const each = (h) => (watch.each(h), (heat = h))
    const job = { course: 'logan-pass', seed: 1, rules: '3', level: 'average', arm }
    const row = await raceTies(job, { each })
    return { row, digest: watch.result(heat) }
  }
  const [off, none] = [await run(PAIR), await run(PAIR + '+go-player@budget=0')]
  assert.deepEqual(none.digest, off.digest)
  const arm = PAIR + '+go-player@budget=10'
  const [a, b] = [await run(arm), await run(arm)]
  assert.deepEqual(a, b)
  assert.ok(a.row.pursuits.length > 0)
  assert.notDeepEqual(a.digest, off.digest)
  assert.deepEqual(readArm(arm).hunt, { pursuits: ['go-player'], budget: 10 })
  assert.throws(() => readArm(PAIR + '@budget=10'), /unknown setting/)

  // The same course and seed with a novice in the file must not stand for the average player's heat.
  const novice = { ...off.row, level: 'novice', overtakes: 999 }
  for (const [name, base] of [
    ['control', 'control'],
    ['mind', 'mind'],
  ]) {
    const on = { ...a.row, base: name }
    const [[{ off: was }]] = paired([off.row, novice, on], arm, PAIR, { base, offBase: 'control' }).values()
    assert.equal(was.overtakesPerKm, off.row.overtakes / off.row.km)
  }
})
