// A field whose riders try the shortcuts they must enter from a jump (tests/trial.test.js) before the
// heat, and move across for one on the first turn that has to decide it.
import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { isWasmTrap, loadEngine } from '../scripts/relate/engine.mjs'
import { grid, heatSetup, linesFor } from '../scripts/relate/heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { entranceRows, entrances } from '../scripts/relate/stand-in.mjs'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { createEngine } from '../src/relate/engine.js'
import { doorsOf } from '../src/relate/entrance.js'
import { courseLattice } from '../src/relate/lattice.js'
import { LAG, openMinds, tapedMinds } from '../src/relate/minds.js'
import { tryForks } from '../src/relate/trial.js'
import { minded } from '../src/rivals/minded.js'
import { cast } from '../src/rivals/personas.js'
import { read } from './count.js'
import { PRESENT } from './present-mind.js'

const engine = await mindEngine({ worker: true })
const numa = makeCourse(grid, 'numa-woods')
const lattice = courseLattice(numa)
const lines = linesFor(numa)
const TRIAL = ['mind.wayIn', 'mind.meansTo', 'mind.tryLine', 'mind.shortcut', 'map.trialRoute']

const fieldOf = (course, lines, n, rules = '2') =>
  new Heat(
    course,
    cast.slice(1, n + 1).map((p) => ({ id: p.id, name: p.name, persona: p, drive: minded(p, lines) })),
    { seed: 4, rules },
  )

// Three riders of Numa Woods stood where a test wants them: `me` at the start of the row for its
// shortcut, with a clear way, a rival 40 m ahead of it and a third out of sight. Nobody moves unless the
// test moves it. answer(name, handle, rows) may give a call other rows, or a promise of them. sent has
// the names of every statement sent, before the heat (opening) and in it.
async function stage(t, { answer = (name, rider, rows) => rows, db = engine, ...options } = {}) {
  const heat = fieldOf(numa, lines, 3)
  const [me, rival, other] = heat.riders
  const [door] = doorsOf(heat)
  const sent = []
  let field = null
  const who = (handle) => field?.minds().find(({ mind }) => mind.handle === handle)?.id
  const traced = {
    ...db,
    async call(handle, statement, params, samples) {
      sent.push({ name: statement.name, rider: who(handle), params })
      return answer(statement.name, who(handle), await db.call(handle, statement, params, samples))
    },
    transaction: (handle, fn, options) =>
      db.transaction(
        handle,
        (tx) =>
          fn({
            call(statement, params, samples) {
              sent.push({ name: statement.name, rider: who(handle), params })
              return tx.call(statement, params, samples)
            },
          }),
        options,
      ),
  }
  field = await openMinds(traced, heat, { lines, lattice, budgetMs: Infinity, ...options })
  t.after(() => field.close())
  const opening = sent.splice(0).map((c) => c.name)
  const place = (rider, d, x = 0, more = {}) => Object.assign(rider.race, { phase: 'ski', d, x, ...more })
  place(me, door.from + 5)
  place(rival, door.from + 45, -3 * door.side)
  place(other, 1500)
  // Frames until `rider` has started its next turn, whose reads may still be out.
  async function begin(rider = me) {
    const from = sent.length
    for (let i = 0; !sent.slice(from).some((c) => c.rider === rider.id); i++) {
      assert.ok(i < 100, 'the rider never thinks')
      field.frame()
      await setImmediate()
      heat.clock += 0.1
    }
    return from
  }
  // Ends that turn and takes it up. -> the read it sent and what the rider then keeps to.
  async function end(from, rider = me) {
    await field.settle()
    heat.ticks += LAG
    for (const r of heat.riders) field.due(r, heat)
    const reads = sent.slice(from).filter((c) => c.rider === rider.id && c.name.startsWith('mind.turn'))
    assert.equal(reads.length, 1)
    return { read: reads[0].name, params: reads[0].params, holds: field.holds(rider) ?? [] }
  }
  const look = async (rider) => end(await begin(rider), rider)
  return { heat, field, me, rival, other, door, sent, opening, place, begin, end, look }
}

const count = (names, name) => names.filter((n) => n === name).length

test('by default each rider tries each door once before the heat, and none in it', async (t) => {
  const s = await stage(t)
  for (const name of ['mind.loadFork', 'mind.tryLine', 'mind.wayIn', 'mind.meansTo'])
    assert.equal(count(s.opening, name), 3, name)
  for (const name of ['mind.shortcut', 'map.trialRoute']) assert.equal(count(s.opening, name), 0, name)
  const { tried, failed, ms, found, asked, given } = s.field.stats.ways
  assert.deepEqual([tried, failed, ms.length, found.length, asked, given], [3, 0, 3, 3, 0, []])
  for (let i = 0; i < 4; i++) await s.look()
  assert.ok(!s.sent.some((c) => TRIAL.includes(c.name)))
  assert.ok(!s.heat.intents.some((it) => it.reason === 'piste'))
})

test('a clear way and a rival ahead put the band on the first turn inside the row, with its reason', async (t) => {
  const s = await stage(t)
  const { heat, field, me, door } = s
  s.place(me, door.from - 1)
  assert.equal((await s.look()).read, 'mind.turn')
  s.place(me, door.from)
  const turn = await s.look()
  assert.equal(turn.read, 'mind.turnAhead')
  assert.deepEqual([turn.params.d, turn.params.to, turn.params.line], [door.from, door.from + 200, -1])
  const { saves } = field.stats.ways.found.find((w) => w.rider === me.id)
  const band = {
    ...{ kind: 'band', line: -1, from: door.from, to: door.enter, lo: 6.5, hi: null },
    cause: { kind: 'entry', fork: door.i, saves, t: 0 },
  }
  assert.ok(saves > 0)
  assert.deepEqual(turn.holds, [band])
  const logged = () => heat.intents.filter((it) => it.rider === me.id && it.holds)
  assert.equal(logged().length, 1)
  assert.equal(logged()[0].tick, heat.ticks)
  assert.deepEqual(logged()[0].holds, [band])
  assert.deepEqual(
    field.stats.ways.given.filter((g) => g.rider === me.id),
    [{ rider: me.id, fork: door.i, d: door.from }],
  )
  // Not for that fork again.
  s.place(me, door.from + 30)
  for (let i = 0; i < 3; i++) assert.equal((await s.look()).read, 'mind.turn')
  assert.equal(logged().length, 1)
})

test('a rider told no is not asked again, whoever comes into view', async (t) => {
  const s = await stage(t)
  s.place(s.rival, 1600)
  const first = await s.look()
  assert.equal(first.read, 'mind.turnAhead')
  assert.deepEqual(first.holds, [])
  s.place(s.rival, s.door.from + 45, -3)
  for (let i = 0; i < 3; i++) {
    const next = await s.look()
    assert.deepEqual([next.read, next.holds], ['mind.turn', []])
  }
  assert.ok(!s.field.stats.ways.given.some((g) => g.rider === s.me.id))
})

test('only a rider in view counts as the rival to catch', async (t) => {
  for (const [what, d, more, sent] of [
    ['79 m ahead', 79, {}, true],
    ['81 m ahead', 81, {}, false],
    ['still at the range', 20, { phase: 'range' }, false],
    ['on other snow', 20, { line: numa.glades[0] }, false],
  ]) {
    const s = await stage(t)
    s.place(s.rival, s.me.race.d + d, -3, more)
    assert.equal((await s.look()).holds.length, Number(sent), what)
  }
})

test('the answer is the one of the moment the turn began, however late its read comes back', async (t) => {
  for (const [what, before, after, me, sent] of [
    ['the rival has gone', [45, -3], [900, -3], [25, 1], true],
    ['the rival has come', [900, -3], [45, -3], [25, 1], false],
    ['a rider now stands in the way', [45, -3], [45, 5], [25, 1], true],
    ['the way has cleared', [45, 5], [45, -3], [25, 1], false],
    ['the rider has passed its rival', [15, -3], [15, -3], [40, 1], true],
    ['the rider has moved past the one in its way', [45, 5], [45, 5], [25, 8], false],
  ]) {
    let release
    const gate = new Promise((resolve) => (release = resolve))
    const s = await stage(t, {
      answer: async (name, rider, rows) => (name === 'mind.turnAhead' && (await gate), rows),
    })
    const { door, heat } = s
    s.place(s.rival, door.from + before[0], before[1])
    const from = await s.begin()
    assert.equal(s.sent.at(-1).name, 'mind.turnAhead')
    heat.ticks += 7
    s.place(s.me, door.from + me[0], me[1])
    s.place(s.rival, door.from + after[0], after[1])
    release()
    const turn = await s.end(from)
    assert.equal(turn.holds.length, Number(sent), what)
    const given = s.field.stats.ways.given.filter((g) => g.rider === s.me.id)
    assert.deepEqual(
      given.map((g) => g.d),
      sent ? [door.from + 5] : [],
    )
  }
})

test('a read that is missed has answered nothing: the rider is asked on its next turn', async (t) => {
  for (const miss of [null, new Error('mind.turnAhead: query timed out after 8ms')]) {
    t.mock.method(console, 'warn', () => {})
    let missed = 0
    const s = await stage(t, {
      answer(name, rider, rows) {
        if (name !== 'mind.turnAhead' || rider !== 'rider-02' || missed++) return rows
        if (miss) throw miss
        return miss
      },
    })
    assert.equal(s.me.id, 'rider-02')
    const first = await s.look()
    assert.deepEqual([first.read, first.holds], ['mind.turnAhead', []])
    const next = await s.look()
    assert.deepEqual([next.read, next.holds.length], ['mind.turnAhead', 1])
    assert.equal((await s.look()).read, 'mind.turn')
  }
})

test('a turn that asks on a fork of its own brings in no tree of the piste', async (t) => {
  const s = await stage(t, {
    answer(name, rider, rows) {
      if (name === 'mind.turnAhead') rows[0].trunks = [{ d: 720, x: 0, why: null }]
      return rows
    },
  })
  s.place(s.me, 700, 0, { line: numa.glades[0] })
  const turn = await s.look()
  assert.equal(turn.read, 'mind.turnAhead')
  assert.ok(!turn.holds.some((h) => h.kind === 'avoid'))
})

test('with trials off, or a source of entrances from outside, no fork is tried', async (t) => {
  const asked = []
  const entry = { rows: (rider, at) => (asked.push([rider.id, at.d]), []) }
  for (const options of [{ trials: false }, { entry }, { map: false }]) {
    const s = await stage(t, options)
    for (const name of ['mind.loadFork', 'mind.tryLine', 'mind.wayIn', 'mind.meansTo'])
      assert.equal(count(s.opening, name), 0, name)
    const turn = await s.look()
    assert.deepEqual([turn.read, turn.holds], ['mind.turn', []])
    assert.equal(s.field.stats.ways.tried, 0)
  }
  assert.ok(asked.length > 0)
})

test('trials are a switch of each rider', async (t) => {
  const s = await stage(t, { perRider: (r) => ({ trials: r.id !== 'rider-02' }) })
  assert.equal(count(s.opening, 'mind.loadFork'), 2)
  assert.deepEqual(
    s.field.stats.ways.found.map((w) => w.rider),
    [s.rival.id, s.other.id],
  )
  assert.equal((await s.look()).read, 'mind.turn')
  assert.equal((await s.look(s.rival)).read, 'mind.turnAhead')
})

test('the mind as it was tries nothing before the heat, has no Fork, and still refuses one on the way', async (t) => {
  const s = await stage(t, PRESENT)
  for (const name of ['mind.loadFork', 'mind.tryLine', 'mind.wayIn', 'mind.meansTo'])
    assert.equal(count(s.opening, name), 0, name)
  assert.equal(count(s.opening, 'mind.shortcut'), 3)
  assert.equal(count(s.opening, 'map.trialRoute'), 3)
  const { handle } = s.field.minds()[0].mind
  assert.deepEqual(read(handle, 'MATCH (f:Fork) RETURN f.i AS i'), [])
  // Scars at the gate make the shortcut dear, and the trial on the approach refuses it.
  for (let i = 0; i < 9; i++)
    read(handle, 'CREATE (:Scar {run: $run, at: point({x: $d, y: 5.0})})', {
      run: numa.run,
      d: s.door.enter,
    })
  s.place(s.me, s.door.enter - 70, 0, { next: s.door.i })
  await s.look()
  assert.ok(
    ['mind.shortcut', 'mind.tryLine', 'map.trialRoute'].every((n) => s.sent.some((c) => c.name === n)),
  )
  assert.ok(!s.sent.some((c) => c.name === 'mind.wayIn' || c.name === 'mind.turnAhead'))
  s.place(s.me, s.door.enter - 45)
  await s.look()
  assert.ok(s.heat.intents.some((it) => it.reason === 'piste' && it.rider === s.me.id))
})

// Whole heats, as the comparisons set them up. What the graph adds to the cause of a band is the one
// thing in which a built heat may differ from the stand-in's.
const courses = new Map([['numa-woods', { course: numa, lattice }]])
async function race(id, seed, rules, { entry, engine: db = engine, ...arm }) {
  if (!courses.has(id)) {
    const course = makeCourse(grid, id)
    courses.set(id, { course, lattice: courseLattice(course) })
  }
  const it = courses.get(id)
  it.world ??= await courseWorld(engine, it.course)
  const setup = heatSetup(it.course, { seed, riders: 8, rules, difficulty: 'normal', policy: 'mind' })
  const entries = setup.make()
  let source = null
  const { heat, field } = await runMindHeat(it.course, entries, {
    ...{ seed, rules, start: setup.start, engine: db, world: it.world, lattice: it.lattice },
    ...{ lines: setup.lines, brains: entries.brains, ...setup.options, ...arm },
    entry: entry && ((heat) => (source = entry(heat))),
  })
  return { heat, stats: field?.stats, source, setup }
}
// The rule as it was raced in the experiments, its rows given only to riders the graph found a way for.
const standIn = (found, held) => (heat) => {
  const source = entrances(heat, { chase: true })
  const { glades } = heat.course
  const forks = entranceRows(heat).map((r) => glades.find((g) => g.enter === r.to).i)
  const forkOf = (row) => glades.find((g) => g.enter === row.to).i
  const has = (rider, fork) => found.some((w) => w.rider === rider && w.fork === fork)
  return {
    ...source,
    rows(rider, at, witnessed) {
      return source.rows(rider, at, witnessed).filter((row) => {
        if (!has(rider.id, forkOf(row))) held.add(rider.id + '@' + forkOf(row))
        return has(rider.id, forkOf(row))
      })
    },
    sent: () =>
      source
        .linedUpAt()
        .map(({ rider, row, d }) => ({ rider, fork: forks[row], d }))
        .filter(({ rider, fork }) => has(rider, fork)),
  }
}
const plain = (heat) => ({
  events: heat.events,
  finishes: heat.riders.map((r) => [r.id, r.finishedAt, r.race.score]),
  intents: heat.intents.map((it) =>
    it.holds
      ? {
          ...it,
          holds: it.holds.map((h) => (h.kind === 'band' ? { ...h, cause: { kind: h.cause.kind } } : h)),
        }
      : it,
  ),
})
const tenth = (v) => Math.round(v * 10) / 10
const given = (stats) => stats.ways.given.map((g) => ({ ...g, d: tenth(g.d) }))
async function same(id, seed, rules, built) {
  const held = new Set()
  const stand = await race(id, seed, rules, { trials: false, entry: standIn(built.stats.ways.found, held) })
  assert.deepEqual(plain(built.heat), plain(stand.heat))
  assert.deepEqual(given(built.stats), stand.source.sent())
  assert.equal(built.stats.errors, 0)
  for (const name of TRIAL) assert.equal(built.stats.calls[name], undefined, name)
  return { held: [...held] }
}

const numaBuilt = await race('numa-woods', 1, '2', { trials: true })

test('a built heat on Numa Woods is the heat the plain rule races', async () => {
  assert.equal(numaBuilt.stats.ways.found.length, 8)
  assert.ok(numaBuilt.stats.ways.given.length > 0, 'nobody lined up, so the pair shows nothing')
  assert.deepEqual((await same('numa-woods', 1, '2', numaBuilt)).held, [])
})

test('and on Hidden Lake under rules 3, but for the rider whose graph says no', async () => {
  const built = await race('hidden-lake', 10, '3', { trials: true })
  assert.ok(built.stats.ways.given.length > 0, 'nobody lined up, so the pair shows nothing')
  const { held } = await same('hidden-lake', 10, '3', built)
  assert.deepEqual(held, ['rider-06@2'])
})

test('from a mass start nobody lines up on Logan Pass, and the heat is the one without a trial', async () => {
  const built = await race('logan-pass', 1, '2', { trials: true })
  const { ways } = built.stats
  assert.deepEqual([ways.found.length, ways.asked, ways.given], [8, 8, []])
  assert.deepEqual((await same('logan-pass', 1, '2', built)).held, [])
  const off = await race('logan-pass', 1, '2', { trials: false })
  assert.deepEqual(plain(off.heat), plain(built.heat))
})

test('a default heat on Numa Woods replays from its tape with Relate absent', () => {
  const tape = JSON.parse(JSON.stringify(numaBuilt.heat.intents))
  assert.ok(tape.some((it) => it.holds?.some((h) => h.kind === 'band' && h.cause.fork === 1)))
  const { setup } = numaBuilt
  const entries = setup.make()
  const heat = new Heat(numa, entries, { seed: 1, rules: '2', start: setup.start, ...setup.options })
  tapedMinds(heat, tape, entries.brains)
  while (!heat.done && heat.clock < 900) heat.update(1 / 60, new Set(), 0)
  assert.deepEqual(heat.events, numaBuilt.heat.events)
  assert.deepEqual(plain(heat).finishes, plain(numaBuilt.heat).finishes)
  assert.deepEqual(heat.intents, numaBuilt.heat.intents)
})

test('a trial that throws costs that rider its ways, warns once, and nobody else anything', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const [{ rider: unlucky }] = numaBuilt.stats.ways.given
  const at = numaBuilt.heat.riders.findIndex((r) => r.id === unlucky)
  let n = 0
  const db = {
    ...engine,
    trial(handle, asks) {
      if (n++ === at) return Promise.reject(new Error('mind.wayIn: no'))
      return tryForks(engine, handle, asks)
    },
  }
  const built = await race('numa-woods', 1, '2', { trials: true, engine: db })
  const { tried, failed, found, given } = built.stats.ways
  assert.deepEqual([tried, failed, found.length], [8, 1, 7])
  assert.equal(warn.mock.callCount(), 1)
  assert.ok(!found.some((w) => w.rider === unlucky))
  assert.ok(given.length > 0 && !given.some((g) => g.rider === unlucky))
  const { held } = await same('numa-woods', 1, '2', built)
  assert.deepEqual(held, [unlucky + '@1'])
})

test('when every trial throws there is one warning, and nobody has a way', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const trial = () => Promise.reject(new Error('mind.wayIn: no'))
  const s = await stage(t, { db: { ...engine, trial } })
  assert.equal(warn.mock.callCount(), 1)
  const { tried, failed, found } = s.field.stats.ways
  assert.deepEqual([tried, failed, found], [3, 3, []])
  assert.equal((await s.look()).read, 'mind.turn')
})

test('an engine that fails while opening leaves the riders to the rule, and the heat finishes', async () => {
  const { RelateDb } = await loadEngine()
  for (const last of [false, true]) {
    let trials = 0
    class Failing extends RelateDb {
      execute(text, params) {
        if (text.includes('OPENS') && text.includes('dijkstra') && ++trials === (last ? 3 : 1))
          throw new WebAssembly.RuntimeError('unreachable')
        return super.execute(text, params)
      }
    }
    const failing = createEngine({ RelateDb: Failing, isWasmTrap, timeoutMs: 0 })
    const heat = fieldOf(numa, lines, 3)
    const field = await openMinds(failing, heat, { lines, lattice, budgetMs: Infinity })
    // The next rider's mind cannot open, or the field finds the engine failed.
    if (last) assert.equal(field.failed, true)
    else assert.equal(field, null)
    while (!heat.done && heat.clock < 900) {
      field?.frame()
      await field?.settle()
      heat.update(1 / 60, new Set(), 0)
    }
    assert.ok(heat.done)
    assert.ok(!heat.intents?.some((it) => it.tactic !== null))
    await field?.close()
  }
})
