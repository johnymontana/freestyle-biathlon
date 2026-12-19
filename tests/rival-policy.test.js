import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { entriesFromPersonas } from '../scripts/relate/heat-runner.mjs'
import { rival } from '../src/rivals/policy.js'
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
