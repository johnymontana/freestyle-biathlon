import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { entriesFromPersonas } from '../scripts/relate/heat-runner.mjs'
import { rival, v2, v3, formed, FORM, besideLeader, leaderOf } from '../src/rivals/policy.js'
import {
  MARKSMAN,
  firstShot,
  hitChance,
  nextShot,
  pressureOf,
  pulseExcess,
  readOf,
  rivalShot,
  shootingTraits,
  sigmaOf,
  windShift,
} from '../src/rivals/marksman.js'
import { rangeRandom } from '../src/marksmanship.js'
import { persona as castMember } from '../src/rivals/personas.js'
import {
  MISTIMED,
  RANGE_TACTICS,
  TACTICS,
  WEAKER,
  approachOf,
  chooses,
  choose,
  leaves,
  mistimes,
  patience,
  pick,
  rangeTactics,
  tactics,
  viewOf,
  waits,
} from '../src/rivals/tactics.js'
import { director } from '../src/rivals/director.js'
import { cast, lineup, validateCast } from '../src/rivals/personas.js'
import { grid } from './grid.js'

const dt = 1 / 60
const persona = (over = {}) => ({
  skill: 0.7,
  risk: 0.5,
  aggression: 0.5,
  accuracy: 0.8,
  flair: 0.5,
  ...over,
})
const entries = (n, over = () => persona()) =>
  entriesFromPersonas(Array.from({ length: n }, (_, i) => over(i)))

function run(heat) {
  for (let k = 0; k < 400 / dt && !heat.done; k++) heat.update(dt, new Set(), 0)
  return heat
}

for (const id of ['logan-pass', 'rising-wolf'])
  test(`eight baseline riders finish ${id} under 180 s`, () => {
    const heat = run(
      new Heat(
        makeCourse(grid, id),
        entries(8, (i) => persona({ skill: 0.45 + i * 0.07 })),
        { seed: 3 },
      ),
    )
    assert.ok(heat.done)
    for (const r of heat.riders) assert.ok(r.finishedAt < 180, `${r.id} ${r.finishedAt}`)
  })

test('a risk 0.9 rider takes more forest forks than a risk 0.1 rider over 10 seeds', () => {
  const course = makeCourse(grid, 'rising-wolf')
  const forks = (risk) => {
    let woods = 0
    for (let seed = 1; seed <= 10; seed++)
      woods += run(
        new Heat(
          course,
          entries(1, () => persona({ risk })),
          { seed },
        ),
      ).riders[0].race.woods
    return woods
  }
  assert.ok(forks(0.9) > forks(0.1))
})

test('the policy uses only rider.random, so a throwing Math.random breaks nothing', () => {
  const real = Math.random
  Math.random = () => {
    throw new Error('Math.random called')
  }
  try {
    assert.ok(run(new Heat(makeCourse(grid, 'logan-pass'), entries(4), { seed: 2 })).done)
  } finally {
    Math.random = real
  }
})

test('heats.mjs writes byte-identical output for one course and seed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'heats-'))
  const write = (name) => {
    const out = join(dir, name)
    execFileSync(
      process.execPath,
      ['scripts/relate/heats.mjs', '--courses', 'logan-pass', '--riders', '4', '--seeds', '1', '--out', out],
      { stdio: 'ignore' },
    )
    return readFileSync(out)
  }
  const a = write('a.json')
  assert.deepEqual(a, write('b.json'))
  assert.equal(JSON.parse(a).heats.length, 1)
})

// The tuned rival policy (#52): the whole cast, 50 seeds on each of Logan Pass and Rising Wolf.
const castHeats = (() => {
  let done = null
  return () => {
    if (done) return done
    done = []
    for (const id of ['logan-pass', 'rising-wolf']) {
      const course = makeCourse(grid, id)
      const lines = JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url)))
      for (let seed = 1; seed <= 50; seed++) {
        let calls = 0
        let spent = 0
        const timed = (drive) => (rider, heat, dt) => {
          const start = performance.now()
          drive(rider, heat, dt)
          spent += performance.now() - start
          calls++
        }
        const field = cast.map((p) => ({ id: p.id, name: p.name, persona: p, drive: timed(rival(p, lines)) }))
        const heat = run(new Heat(course, field, { seed }))
        done.push({ id, seed, heat, micros: (spent * 1000) / calls })
      }
    }
    return done
  }
})()
const byId = (heat, id) => heat.riders.find((r) => r.id === id)
const role = (name) => cast.filter((p) => p.role === name).map((p) => p.id)

test('every rival finishes every heat of the cast', () => {
  for (const { id, seed, heat } of castHeats())
    for (const r of heat.riders) assert.ok(r.finishedAt !== null, `${id} seed ${seed} ${r.id}`)
})

test('the cast clears 9 to 14 of 15 gates and hits 5 to 9.5 of 10 targets on average', () => {
  const riders = castHeats().flatMap(({ heat }) => heat.riders)
  const mean = (f) => riders.reduce((s, r) => s + r.race[f], 0) / riders.length
  assert.ok(mean('gates') >= 9 && mean('gates') <= 14, `gates ${mean('gates').toFixed(2)}`)
  assert.ok(mean('hits') >= 5 && mean('hits') <= 9.5, `hits ${mean('hits').toFixed(2)}`)
})

test('each expert beats each novice in at least 90% of heats', () => {
  const heats = castHeats()
  for (const e of role('expert'))
    for (const n of role('novice')) {
      const wins = heats.filter(({ heat }) => byId(heat, e).finishedAt < byId(heat, n).finishedAt).length
      assert.ok(wins >= 0.9 * heats.length, `${e} beat ${n} in ${wins} of ${heats.length}`)
    }
})

test('the showman lands more tricks than the cautious rider; the sharpshooter outshoots the bold rider', () => {
  const total = (id, f) => castHeats().reduce((s, { heat }) => s + byId(heat, id).race[f], 0)
  const [showman, cautious, sharpshooter, bold] = ['showman', 'cautious', 'sharpshooter', 'bold'].map(
    (r) => role(r)[0],
  )
  assert.ok(total(showman, 'tricks') > total(cautious, 'tricks'))
  assert.ok(total(sharpshooter, 'hits') > total(bold, 'hits'))
})

test('one rival drive call takes under 5 µs on average', () => {
  const heats = castHeats()
  const mean = heats.reduce((s, h) => s + h.micros, 0) / heats.length
  assert.ok(mean < 5, `${mean.toFixed(2)} µs`)
})

test('the rival policy never calls Math.random and repeats a heat from its seed', () => {
  const course = makeCourse(grid, 'rising-wolf')
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
  const heat = () =>
    run(
      new Heat(
        course,
        cast.slice(0, 6).map((p) => ({ id: p.id, name: p.name, persona: p, drive: rival(p, lines) })),
        { seed: 4 },
      ),
    )
  const real = Math.random
  Math.random = () => {
    throw new Error('Math.random called')
  }
  try {
    const a = heat()
    const b = heat()
    assert.deepEqual(a.events, b.events)
  } finally {
    Math.random = real
  }
})

test('the cast validates, and its ids are permanent', () => {
  validateCast(cast)
  assert.equal(cast.length, 12)
  // Renaming or reusing an id breaks saved data: this list only ever grows.
  assert.deepEqual(
    cast.map((p) => p.id),
    Array.from({ length: 12 }, (_, i) => 'rider-' + String(i + 1).padStart(2, '0')),
  )
  assert.equal(cast.filter((p) => p.skill >= 0.9).length, 2)
  assert.equal(cast.filter((p) => p.skill <= 0.5).length, 2)
  for (const r of ['sharpshooter', 'showman', 'bold', 'cautious']) assert.equal(role(r).length, 1, r)
  const dup = [...cast, { ...cast[3], name: 'Someone Else' }]
  assert.throws(() => validateCast(dup), /duplicate rider ID: rider-04/)
  assert.throws(() => validateCast([{ ...cast[0], mistake: undefined }]), /Invalid mistake/)
  assert.throws(() => validateCast([{ ...cast[0], id: 'Rider 1' }]), /Invalid or duplicate rider ID/)
})

test('lineup draws n distinct riders, repeatably for a course and seed', () => {
  const course = makeCourse(grid, 'logan-pass')
  const a = lineup(course, 5, 7)
  assert.equal(a.length, 5)
  assert.equal(new Set(a.map((p) => p.id)).size, 5)
  assert.deepEqual(lineup(course, 5, 7), a)
  assert.notDeepEqual(lineup(course, 5, 8), a)
  assert.equal(lineup(course, 40, 1).length, 12)
  assert.deepEqual(lineup(course, 0, 1), [])
})

test('rivals take turns to think, one per heat update, two to five times a second', () => {
  const course = makeCourse(grid, 'rising-wolf')
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
  const field = cast.slice(0, 8).map((p) => ({ id: p.id, name: p.name, persona: p, drive: rival(p, lines) }))
  const heat = new Heat(course, field, { seed: 12 })
  const skiing = new Map(heat.riders.map((r) => [r, 0]))
  let before = 0
  for (let k = 0; k < 900 / dt && !heat.done; k++) {
    heat.update(dt, new Set(), 0)
    const now = heat.riders.reduce((n, r) => n + (r.thoughts ?? 0), 0)
    assert.ok(now - before <= 1, `${now - before} riders thought on update ${k}`)
    before = now
    for (const r of heat.riders) if (r.race.phase === 'ski') skiing.set(r, skiing.get(r) + dt)
  }
  for (const r of heat.riders) {
    const rate = r.thoughts / skiing.get(r)
    const most = 2 + 3 * r.persona.skill
    assert.ok(rate <= most + 0.01 && rate >= most * 0.7, `${r.id}: ${rate.toFixed(2)} a second`)
  }
})

test('a rival drive reused in a new heat starts afresh', () => {
  const course = makeCourse(grid, 'logan-pass')
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))
  const p = cast[0]
  const drive = rival(p, lines)
  const once = () =>
    run(new Heat(course, [{ id: p.id, name: p.name, persona: p, drive }], { seed: 3 })).riders[0]
  const first = once()
  const second = once()
  assert.ok(second.thoughts > 0)
  assert.equal(second.thoughts, first.thoughts)
  assert.equal(second.race.gates, first.race.gates)
  assert.equal(second.finishedAt, first.finishedAt)
})

// Rider policy v2 (#152): the tactics, their choice and the policy that runs them.
const view = (over = {}) => ({
  phase: 'ski',
  d: 400,
  lateral: 0,
  speed: 20,
  boost: 50,
  balance: 1,
  down: false,
  air: false,
  tow: 0,
  canShove: false,
  lastLeg: false,
  place: 2,
  field: 4,
  toLeader: 1,
  lead: 0,
  inside: 0,
  ahead: null,
  behind: null,
  beside: [],
  ...over,
})
const near = (over = {}) => ({ i: 1, gap: 6, across: 0.5, speed: 20, down: false, air: false, ...over })
const bold = persona({ aggression: 0.8, mistake: 0 })

test('each tactic gives its own inputs', () => {
  assert.deepEqual(tactics.settle(view()), {})
  // Draft: off the leader's hip, away from the side it is on, tucked, saving boost.
  assert.deepEqual(tactics.draft(view({ ahead: near({ i: 3, across: 0.5 }) })), {
    aim: { follow: 3, offset: -TACTICS.hip },
    tuck: true,
    boost: false,
  })
  assert.equal(tactics.draft(view({ ahead: near({ across: -0.5 }) })).aim.offset, TACTICS.hip)
  // Slingshot: out to the side with more room, boosting.
  const left = tactics.slingshot(view({ lateral: 3, ahead: near({ across: 0 }) }))
  assert.deepEqual(left, { aim: { follow: 1, offset: -TACTICS.pullOut }, tuck: true, boost: true })
  assert.equal(
    tactics.slingshot(view({ lateral: -3, ahead: near({ across: 0 }) })).aim.offset,
    TACTICS.pullOut,
  )
  // Undercut: the inside of the bend, boosting only with boost to spare.
  assert.deepEqual(tactics.undercut(view({ inside: -1, boost: 50 })), {
    aim: { at: -TACTICS.inside },
    tuck: true,
    boost: true,
  })
  assert.equal(tactics.undercut(view({ inside: 1, boost: 10 })).boost, false)
  // Block: on the line of the rider behind.
  assert.deepEqual(tactics.block(view({ behind: near({ i: 2 }) })), {
    aim: { follow: 2, offset: 0 },
    tuck: true,
  })
  // Shove: an unsteady rider first, else the first in reach.
  const beside = [
    { i: 1, side: 1, knockable: false },
    { i: 2, side: -1, knockable: true },
  ]
  assert.deepEqual(tactics.shove(view({ beside })), { shove: -1 })
  assert.deepEqual(tactics.shove(view({ beside: beside.slice(0, 1) })), { shove: 1 })
  // Send it, conserve and recover.
  assert.deepEqual(tactics.send(view({ boost: 5 })), { send: true, tuck: true, boost: true, brake: false })
  assert.equal(tactics.send(view({ boost: 0 })).boost, false)
  assert.deepEqual(tactics.conserve(view()), { tuck: true, boost: false })
  assert.deepEqual(tactics.recover(view({ down: true, lateral: 7 })), {
    reset: true,
    tuck: false,
    boost: false,
    aim: { at: 4 },
  })
})

test('pick names a tactic by fixed rules from persona, gaps and boost', () => {
  const towed = { ahead: near({ gap: 5 }), tow: 1 }
  const cases = [
    [view({ down: true }), 'recover'],
    [view({ balance: 0.3 }), 'recover'],
    [view({ canShove: true, beside: [{ i: 1, side: 1, knockable: false }] }), 'shove'],
    [view(towed), 'slingshot'],
    [view({ ...towed, boost: 5 }), 'draft'],
    [view({ ahead: near({ gap: 10 }), inside: 1 }), 'undercut'],
    // With a usable tow the rider drafts rather than leave it for the inside.
    [view({ ahead: near({ gap: 10 }), inside: 1, tow: 0.6 }), 'draft'],
    [view({ ahead: near({ gap: 18 }) }), 'draft'],
    [view({ ahead: near({ gap: 18, down: true }) }), 'settle'],
    [view({ place: 1, behind: near({ gap: 5 }) }), 'block'],
    [view({ lastLeg: true, toLeader: 6 }), 'send'],
    [view({ place: 1, lead: 5 }), 'conserve'],
    [view(), 'settle'],
  ]
  for (const [v, name] of cases) assert.equal(pick(v, bold), name, JSON.stringify(v))
  // A timid rider neither shoves nor blocks.
  const timid = persona({ aggression: 0.2, mistake: 0 })
  assert.equal(pick(view({ canShove: true, beside: [{ i: 1, side: 1 }] }), timid), 'settle')
  assert.equal(pick(view({ place: 1, behind: near({ gap: 5 }) }), timid), 'settle')
})

test('a mistake is the weaker tactic, more often for a careless and less skilled rider', () => {
  const v = view({ ahead: near({ gap: 5 }), tow: 1 })
  assert.equal(choose(v, bold, 0), 'slingshot', 'mistake 0 never errs')
  const careless = persona({ skill: 0.4, mistake: 1 })
  const limit = careless.mistake * (1 - careless.skill) * TACTICS.mistake
  assert.equal(choose(v, careless, limit - 0.01), WEAKER.slingshot)
  assert.equal(choose(v, careless, limit + 0.01), 'slingshot')
  for (const [name, weaker] of Object.entries(WEAKER)) assert.ok(name in tactics && weaker in tactics)
})

test('viewOf sees the riders ahead, behind and in shove reach on the same snow', () => {
  const course = makeCourse(grid, 'logan-pass')
  const hold = (r) => ((r.input.steer = 0), r.input.keys.clear())
  const heat = new Heat(
    course,
    ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, drive: hold })),
    { seed: 1, rules: '2' },
  )
  while (heat.riders[0].race.phase !== 'ski') heat.update(dt, new Set(), 0)
  const at = course.ranges[0] - 150
  const place = (r, d, x) => Object.assign(r.race, { d, x, speed: 20, elapsed: 20 })
  const [a, b, c, d] = heat.riders
  place(a, at, 0)
  place(b, at + 10, 1)
  place(c, at + 1, -1)
  place(d, at - 20, 2)
  const v = viewOf(a, heat)
  assert.deepEqual([v.ahead.i, v.ahead.gap, v.ahead.across], [2, 1, -1], 'the nearest ahead')
  assert.deepEqual([v.behind.i, v.behind.gap], [3, 20])
  assert.deepEqual(
    v.beside.map((s) => [s.i, s.side]),
    [[2, -1]],
  )
  assert.deepEqual([v.place, v.field, v.canShove], [3, 4, true])
  assert.ok(Math.abs(v.toLeader - 10 / 20) < 1e-9)
  // The leader's lead over second.
  assert.ok(Math.abs(viewOf(b, heat).lead - 9 / 20) < 1e-9)
  // A downed rider is seen but cannot be shoved; riders at a range or on a fork are not seen.
  c.race.fall('tree')
  assert.deepEqual(viewOf(a, heat).beside, [])
  assert.equal(viewOf(a, heat).ahead.down, true)
  c.race.phase = 'range'
  b.race.line = course.glades[0]
  const far = viewOf(a, heat)
  assert.deepEqual([far.ahead, far.place], [null, 3], 'unseen riders still count for place')
})

test('policy v2 shoves, drafts and recovers, from the rider stream only, and repeats from its seed', () => {
  const course = makeCourse(grid, 'rising-wolf')
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
  const heat = () => {
    const h = new Heat(
      course,
      cast.slice(0, 6).map((p) => ({ id: p.id, name: p.name, persona: p, drive: v2(p, lines) })),
      { seed: 4, rules: '2' },
    )
    const used = new Set()
    for (let k = 0; k < 400 / dt && !h.done; k++) {
      h.update(dt, new Set(), 0)
      for (const r of h.riders) if (r.tactic) used.add(r.tactic)
    }
    return { h, used }
  }
  const real = Math.random
  Math.random = () => {
    throw new Error('Math.random called')
  }
  try {
    const a = heat()
    const b = heat()
    assert.ok(a.h.done)
    assert.deepEqual(a.h.events, b.h.events)
    for (const name of ['settle', 'draft', 'block', 'send', 'conserve'])
      assert.ok(a.used.has(name), `${name} in ${[...a.used]}`)
    assert.ok(a.h.events.some((e) => e.kind === 'shove'))
    // Over a few more seeds every tactic is used, and a rider that recovers from a fall resets.
    const used = new Set()
    let resets = 0
    for (const seed of [1, 2, 3, 5, 6]) {
      const h = new Heat(
        course,
        cast.slice(0, 6).map((p) => ({ id: p.id, name: p.name, persona: p, drive: v2(p, lines) })),
        { seed, rules: '2' },
      )
      for (let k = 0; k < 400 / dt && !h.done; k++) {
        h.update(dt, new Set(), 0)
        for (const r of h.riders) {
          if (r.tactic) used.add(r.tactic)
          if (r.race.down && r.tactic === 'recover' && r.input.keys.has('Space')) resets++
        }
      }
    }
    assert.deepEqual([...used].sort(), Object.keys(tactics).sort())
    assert.ok(resets > 0, 'a downed rider presses reset')
  } finally {
    Math.random = real
  }
})

test('one v2 drive call takes under 5 µs on average', () => {
  const course = makeCourse(grid, 'rising-wolf')
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
  const h = new Heat(
    course,
    cast.slice(0, 8).map((p) => ({ id: p.id, name: p.name, persona: p, drive: v2(p, lines) })),
    { seed: 2, rules: '2' },
  )
  let spent = 0
  let calls = 0
  for (const r of h.riders) {
    const drive = r.drive
    r.drive = (...args) => {
      const t = performance.now()
      drive(...args)
      spent += performance.now() - t
      calls++
    }
  }
  run(h)
  const micros = (spent * 1000) / calls
  assert.ok(micros < 5, `${micros.toFixed(2)} µs`)
})

test('the cast has a mistake and a form each, not all the same', () => {
  assert.ok(new Set(cast.map((p) => p.mistake)).size > 3)
  assert.ok(new Set(cast.map((p) => p.form)).size > 3)
})

test('form moves a v2 rider skill either way, and mistake defaults to 0.5', () => {
  const p = persona({ skill: 0.7 })
  assert.ok(Math.abs(formed({ ...p, form: 1 }).skill - (0.7 + FORM)) < 1e-9)
  assert.ok(Math.abs(formed({ ...p, form: 0 }).skill - (0.7 - FORM)) < 1e-9)
  assert.equal(formed({ ...p, form: 0.5 }).skill, 0.7)
  assert.equal(formed(p).skill, 0.7, 'no form is usual form')
  assert.equal(formed({ ...p, skill: 0.98, form: 1 }).skill, 1)
  assert.deepEqual([formed(p).mistake, formed({ ...p, mistake: 0.2 }).mistake], [0.5, 0.2])
})

// Policy v3 at the graded range (#323).
const shotAt = ({
  stage = 'prone',
  grade = 13,
  skill = 0.75,
  bpm = 130,
  pressure = 0,
  composure = 0.5,
} = {}) => sigmaOf({ stage, grade, skill, bpm, pressure, composure })

test('a v3 shot hits more with accuracy, and less with pulse, wind, pressure and standing at grade 13', () => {
  const p = (o, shift = 0) => hitChance(shotAt(o), shift)
  assert.ok(p({ skill: 0.95 }) > p({ skill: 0.75 }) && p({ skill: 0.75 }) > p({ skill: 0.45 }))
  assert.ok(p({ bpm: 120 }) > p({ bpm: 150 }) && p({ bpm: 150 }) > p({ bpm: 180 }))
  assert.equal(pulseExcess(110), 0)
  assert.equal(pulseExcess(180), 1)
  // The wind the rider fails to read moves the shot off centre.
  const read = readOf(0.75)
  assert.ok(p({}, 0) > p({}, windShift(0.5, read)) && p({}, windShift(0.5, read)) > p({}, windShift(1, read)))
  assert.ok(readOf(0.95) > readOf(0.45) && readOf(0.75, true) < readOf(0.75))
  assert.ok(p({}, windShift(1, readOf(0.95))) > p({}, windShift(1, readOf(0.45))))
  // Pressure costs a rider without composure more than one with it.
  const pressed = pressureOf({ beside: true, last: true, missed: true })
  assert.equal(pressed, 1)
  assert.equal(pressureOf({}), 0)
  assert.ok(p({ pressure: 0 }) > p({ pressure: pressed, composure: 0.2 }))
  assert.ok(p({ pressure: pressed, composure: 0.9 }) > p({ pressure: pressed, composure: 0.2 }))
  // The same rider is steadier prone than standing at grade 13.
  assert.ok(p({ stage: 'prone' }) > p({ stage: 'standing' }))
  // And steadier at grade 1 than at grade 13.
  assert.ok(p({ grade: 1 }) > p({ grade: 13 }))
})

test('rivalShot draws hits at the chance hitChance gives, from its seeded source only', () => {
  const sigma = shotAt({ skill: 0.6 })
  const random = rangeRandom(7, 0)
  let hits = 0
  const n = 4000
  for (let k = 0; k < n; k++) {
    const shot = rivalShot(random, { i: 2, sigma, shift: 0.2, radius: 0.2 })
    if (shot.i === 2) {
      hits++
      assert.ok(Math.hypot(shot.dx, shot.dy) < 1)
    }
  }
  assert.ok(Math.abs(hits / n - hitChance(sigma, 0.2)) < 0.03, `${hits / n} vs ${hitChance(sigma, 0.2)}`)
  const again = rangeRandom(7, 0)
  const first = rangeRandom(7, 0)
  assert.deepEqual(rivalShot(again, { i: 0, sigma, radius: 1 }), rivalShot(first, { i: 0, sigma, radius: 1 }))
})

test('a v3 rider takes longer to start and between shots the less accurate it is, and after a miss', () => {
  assert.ok(firstShot('prone', 0.5) > firstShot('prone', 0.9))
  assert.ok(nextShot(1, 0.5) > nextShot(1, 0.9))
  assert.ok(Math.abs(nextShot(1, 0.9, true) - nextShot(1, 0.9) - MARKSMAN.missed) < 1e-9)
})

test('shooting traits default from accuracy, and the cast has character', () => {
  assert.deepEqual(shootingTraits({ accuracy: 0.6 }), {
    accuracy: 0.6,
    prone: 0.6,
    standing: 0.6,
    composure: 0.6,
  })
  const noor = castMember('rider-05')
  const pip = castMember('rider-03')
  const hollis = castMember('rider-10')
  assert.ok(
    cast.every((p) => p === noor || p.prone < noor.prone),
    'Noor is the best prone',
  )
  assert.ok(
    cast.every((p) => p === pip || p.composure > pip.composure),
    'Pip cracks under pressure',
  )
  assert.ok(hollis.composure >= 0.9 && hollis.prone > hollis.accuracy, 'Hollis is slow and clean')
})

test('the leader is the furthest along, and of riders level the first there', () => {
  const r = (d, reachedAt, phase = 'range', next = 0) => ({ race: { d, phase, next }, reachedAt })
  const [a, b, c] = [r(500, 40), r(500, 38), r(400, 30, 'ski')]
  const heat = { riders: [a, b, c] }
  assert.equal(leaderOf(heat), b)
  assert.ok(besideLeader(a, heat))
  assert.ok(!besideLeader(c, heat))
  assert.ok(!besideLeader(b, { riders: [b, c] }))
})

test('policy v3 races as v2 off the graded range, and on it repeats from its seed without Math.random', () => {
  const course = makeCourse(grid, 'lake-mcdonald')
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/lake-mcdonald.json', import.meta.url)))
  const heat = (policy, rules) =>
    run(
      new Heat(
        course,
        cast.slice(0, 6).map((p) => ({ id: p.id, name: p.name, persona: p, drive: policy(p, lines) })),
        { seed: 4, rules },
      ),
    )
  assert.deepEqual(heat(v3, '2').events, heat(v2, '2').events)
  const real = Math.random
  Math.random = () => {
    throw new Error('Math.random called')
  }
  try {
    const a = heat(v3, '3')
    const b = heat(v3, '3')
    assert.ok(a.done)
    assert.deepEqual(a.events, b.events)
    // v3 loads its spares by hand, so a rider who used one spent time loading.
    for (const r of a.riders) assert.ok(r.race.fired >= 10 && r.race.rangeLog.length === 2, r.id)
    assert.notDeepEqual(
      a.riders.map((r) => r.race.hits),
      heat(v2, '3').riders.map((r) => r.race.hits),
    )
  } finally {
    Math.random = real
  }
})

// Policy v3's range tactics (#324).
test('each range tactic is chosen in its set-up and not in its opposite', () => {
  const p = (o = {}) => ({ skill: 0.7, aggression: 0.3, accuracy: 0.8, composure: 0.6, mistake: 0.5, ...o })
  const near = { toRange: 80, grade: 2, edge: 0, passOn: false }
  // Ease: an edge in accuracy, or a steep grade, near the range; not far from it or with neither.
  assert.equal(approachOf({ ...near, edge: 0.1 }, p(), 0.5), 'ease')
  assert.equal(approachOf({ ...near, grade: 9 }, p(), 0.5), 'ease')
  assert.equal(approachOf(near, p(), 0.5), null)
  assert.equal(approachOf({ ...near, toRange: 300, grade: 9 }, p(), 0.5), null)
  // Charge: an aggressive rider, or a pass on; never a calm rider with no pass.
  assert.equal(approachOf(near, p({ aggression: 0.9 }), 0.99), 'charge')
  assert.equal(approachOf({ ...near, passOn: true }, p(), 0.99), 'charge')
  assert.notEqual(approachOf({ ...near, grade: 9 }, p({ aggression: 0.1 }), 0.5), 'charge')
  // With reasons for both, aggression decides: an aggressive rider eases less.
  const share = (aggression) => {
    let eases = 0
    for (let k = 0; k < 100; k++)
      eases += approachOf({ ...near, grade: 9, passOn: true }, p({ aggression }), k / 100) === 'ease'
    return eases
  }
  assert.ok(share(0.2) > share(0.8))
  // Wait: a falling gust above the mean or a racing pulse; not a rising wind, nor once patience
  // or the time for it has run out.
  const mat = { wind: 0.9, mean: 0.6, falling: true, bpm: 130, waited: 0, t: 5 }
  assert.ok(waits(mat, p()))
  assert.ok(!waits({ ...mat, falling: false }, p()))
  assert.ok(waits({ ...mat, falling: false, bpm: 155 }, p()))
  assert.ok(!waits({ ...mat, wind: 0.4 }, p()))
  // A wind just above the mean of a gusty grade is no reason, and most riders shoot through one that
  // is, the composed less often (#328).
  assert.ok(waits({ ...mat, gust: 0.35 }, p()))
  assert.ok(!waits({ ...mat, wind: 0.65, gust: 0.35 }, p()))
  const chosen = (composure) =>
    Array.from({ length: 100 }, (_, k) => chooses(p({ composure }), k / 100)).filter(Boolean).length
  assert.ok(chosen(0.2) < chosen(0.9) && chosen(1) <= 50 && chosen(0.2) > 0)
  assert.ok(!waits({ ...mat, waited: patience(p()) }, p()))
  assert.ok(!waits({ ...mat, t: RANGE_TACTICS.late }, p()))
  assert.ok(patience(p({ composure: 0.9 })) > patience(p({ composure: 0.1 })))
  assert.ok(patience(p({ composure: 1 })) <= RANGE_TACTICS.wait)
  // Leave: one target up, a spare to load and the rider behind within the loading time.
  const empty = { standing: 1, spares: 2, behind: 1, loading: 2.5 }
  assert.ok(leaves(empty))
  assert.ok(!leaves({ ...empty, behind: 6 }))
  assert.ok(!leaves({ ...empty, standing: 2 }))
  assert.ok(!leaves({ ...empty, spares: 0 }))
  // A mistimed range tactic counts as a mistake does: more often for a careless, less skilled rider.
  const mistakes = (o) =>
    Array.from({ length: 1000 }, (_, k) => mistimes(p(o), k / 1000)).filter(Boolean).length
  assert.ok(mistakes({ mistake: 0.75, skill: 0.5 }) > mistakes({ mistake: 0.25, skill: 0.9 }))
  for (const [name, instead] of Object.entries(MISTIMED)) assert.notEqual(name, instead)
  assert.deepEqual(rangeTactics.ease({ boost: 50 }), { tuck: false, boost: false })
  assert.equal(rangeTactics.charge({ boost: 50 }).boost, true)
})

test('only policy v3 takes range tactics, and logs each in the heat event log', () => {
  const course = makeCourse(grid, 'rising-wolf')
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
  const heat = (policy, rules) => {
    const h = new Heat(
      course,
      cast.slice(0, 8).map((p) => ({ id: p.id, name: p.name, persona: p, drive: policy(p, lines) })),
      { seed: 2, rules },
    )
    const names = new Set()
    for (let k = 0; k < 400 / dt && !h.done; k++) {
      h.update(dt, new Set(), 0)
      for (const r of h.riders) if (r.tactic) names.add(r.tactic)
    }
    return { h, names, logged: h.events.filter((e) => e.kind === 'tactic') }
  }
  for (const [policy, rules] of [
    [v2, '3'],
    [v2, '2'],
    [v3, '2'],
  ]) {
    const { logged, names } = heat(policy, rules)
    assert.deepEqual(logged, [])
    for (const name of Object.keys(rangeTactics)) assert.ok(!names.has(name), name)
  }
  const { logged, names } = heat(v3, '3')
  const chosen = new Set(logged.map((e) => e.tactic))
  for (const name of ['ease', 'charge']) assert.ok(chosen.has(name) && names.has(name), name)
  for (const e of logged) assert.ok(typeof e.mistimed === 'boolean' && e.range >= 0, JSON.stringify(e))
  // baseline never chooses one either: it has no tactics at all.
  const base = new Heat(course, entries(4), { seed: 2, rules: '3' })
  run(base)
  assert.ok(!base.events.some((e) => e.kind === 'tactic'))
})

test('under the graded range the director sends no catch-up help for 5 s after a range', () => {
  const rider = (id, d, phase = 'ski') => ({ id, persona: {}, race: { d, phase, speed: 20 }, start: 0 })
  for (const range of [1, 2]) {
    const front = rider('front', 1000)
    const back = rider('back', 700, 'leaving')
    const heat = { riders: [front, back], course: { length: 3000 }, ruleset: { range }, clock: 10, ticks: 1 }
    const dir = director({ player: null })
    dir.update(heat)
    Object.assign(heat, { clock: 12, ticks: 2 })
    back.race.phase = 'ski'
    dir.update(heat)
    assert.equal(back.intent.mode, range === 2 ? null : 'risk', `range ${range} at 2 s`)
    Object.assign(heat, { clock: 15.6, ticks: 3 })
    dir.update(heat)
    assert.equal(back.intent.mode, 'risk', `range ${range} after 5 s`)
  }
})
