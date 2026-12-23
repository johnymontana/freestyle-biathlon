// A rider asks its own graph whether a shortcut it must enter from a jump is quicker than the piste
// (src/relate/trial.js), and who then moves across for it (src/relate/entrance.js). No whole heat here:
// tests/mind-trial.test.js races them.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { isWasmTrap, loadEngine } from '../scripts/relate/engine.mjs'
import { grid, linesFor } from '../scripts/relate/heat-runner.mjs'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { entranceRows, entrances } from '../scripts/relate/stand-in.mjs'
import { makeCourse } from '../src/geo.js'
import { Heat, passMargin } from '../src/heat.js'
import { createEngine } from '../src/relate/engine.js'
import { doorsOf, linesUp } from '../src/relate/entrance.js'
import { CENTRE_LANE, canonical, cellId, courseLattice } from '../src/relate/lattice.js'
import { crossing, doorTrial, mapSteps, shortcuts } from '../src/relate/map.js'
import { createMind, freeMind, seedSteps } from '../src/relate/mind.js'
import { connectRace } from '../src/relate/race-client.js'
import { raceHost } from '../src/relate/race-host.js'
import { mindSeed, openSeeded } from '../src/relate/seed.js'
import { loadFork, meansTo } from '../src/relate/statements/holds.js'
import { shortest, trialRoute } from '../src/relate/statements/map.js'
import { allEdges, allNodes, tryLine, wayIn } from '../src/relate/statements/shortcut.js'
import { tryFork, tryForks } from '../src/relate/trial.js'
import { cast } from '../src/rivals/personas.js'
import { STEP, clamp } from '../src/terrain.js'
import { lineSpeed, steadySpeed } from '../src/speed.js'
import { read } from './count.js'

const engine = await mindEngine()

const ALL = [
  ...['bowman-lake', 'garden-wall', 'hidden-lake', 'iceberg-lake', 'josephine-bowl', 'lake-mcdonald'],
  ...['logan-pass', 'many-glacier', 'mount-brown', 'numa-woods', 'piegan-shoulder', 'reynolds-creek'],
  ...['rising-wolf', 'two-medicine'],
]

const places = new Map()
function placeOf(id) {
  if (!places.has(id)) {
    const course = makeCourse(grid, id)
    places.set(id, { course, lattice: courseLattice(course), lines: linesFor(course) })
  }
  return places.get(id)
}

// Eight riders on the start line, as the game sets them.
const startLine = (course, rules = '2') =>
  new Heat(
    course,
    cast.slice(0, 8).map((p) => ({ id: p.id, name: p.name, persona: p, drive() {} })),
    { seed: 1, rules },
  )

const seeding = (id, persona, seed, doors) => {
  const { lattice, lines } = placeOf(id)
  return { lattice, lines, map: true, seed: mindSeed(seed, persona.id), doors }
}

// A rider's mind on a course with its doors, and the facts of its trials from `at`.
async function open(t, id, persona, { seed = 1, at } = {}) {
  const { course, lattice } = placeOf(id)
  const heat = startLine(course)
  const doors = doorsOf(heat)
  const mind = await createMind(engine, persona, seeding(id, persona, seed, doors))
  t?.after(() => freeMind(engine, mind))
  const forks = shortcuts(lattice)
  const { d, lateral } = heat.riders[0].race
  const facts = (from = at ?? { d, lateral }) =>
    doors.map((door) => doorTrial(lattice, persona, forks.get(door.i), door, from))
  return { mind, heat, doors, forks, facts, lattice, course }
}

async function checksum(handle, db = engine) {
  const hash = createHash('sha256')
  for (const statement of [allNodes, allEdges]) {
    const rows = await db.call(handle, statement)
    assert.ok(rows.length > 500)
    hash.update(canonical(rows))
  }
  return hash.digest('hex')
}

test('a thousand trials leave the whole graph as it was, and so does one that fails half way', async (t) => {
  const { mind, facts } = await open(t, 'numa-woods', cast[4])
  const [it] = facts()
  const before = await checksum(mind.handle)
  const first = await tryFork(engine, mind.handle, it)
  assert.equal(first.fork, 1)
  assert.ok(first.saves > 0)
  for (let i = 0; i < 1000; i++) assert.deepEqual(await tryFork(engine, mind.handle, it), first)
  assert.equal(await checksum(mind.handle), before)

  let priced = null
  const broken = {
    ...engine,
    transaction: (handle, fn, options) =>
      engine.transaction(
        handle,
        (tx) =>
          fn({
            async call(statement, params) {
              if (statement !== wayIn) return tx.call(statement, params)
              priced = (await tx.call(allEdges)).filter((e) => e.props.cost === it.price).length
              throw new Error('cut off')
            },
          }),
        options,
      ),
  }
  await assert.rejects(tryFork(broken, mind.handle, it), /cut off/)
  assert.equal(priced, 1, 'the door had its price when the trial failed')
  assert.equal(await checksum(mind.handle), before)
})

test('the saving is the difference of two plans, at a door price of the crossing and a dry flight', async (t) => {
  for (const [id, persona] of [
    ['numa-woods', cast[0]],
    ['numa-woods', cast[4]],
    ['logan-pass', cast[5]],
    ['hidden-lake', cast[8]],
  ]) {
    const { mind, facts, doors, forks, lattice } = await open(t, id, persona)
    for (const [k, it] of facts().entries()) {
      const { from, to, key, price, fork } = it
      const { stride } = mind.map
      const { unit, gate, side, first } = crossing(forks.get(fork), stride)
      const start = Math.floor(doors[k].takeoff / STEP / stride) * stride
      assert.ok(start < gate)
      assert.equal(key, cellId(start, side) + ':' + (first - 1))
      // The centre lane's dry seconds from the take-off to the gate, a metre at a time over the map.
      const { flair, risk } = persona
      const show = flair * flair
      const discount = (0.45 * show) / (risk * risk + 0.2 + (1 - risk) ** 2 + show)
      let flight = 0
      for (let st = start; st < gate; st++) {
        const [a, b] = [lattice.cells[cellId(st, CENTRE_LANE)], lattice.cells[cellId(st + 1, CENTRE_LANE)]]
        const course = { run: lattice.meta.run, seed: lattice.meta.run - 1 }
        const v = clamp(steadySpeed(a.grade) + lineSpeed(course, b.d, 0), 8, 40)
        const gate = lattice.features.some(
          (f) =>
            f.kind === 'gate' && f.line < 0 && Math.round(f.d / STEP) === st + 1 && Math.abs(f.x) <= f.width,
        )
        const dry = Math.hypot(b.wx - a.wx, b.wz - a.wz) / v
        flight += Math.round(dry * (gate ? 1 - discount : 1) * 1000) / 1000
      }
      assert.ok(Math.abs(price - unit - flight) < 1e-9, `${id}: ${price} is not ${unit} + ${flight}`)

      const [piste] = await engine.call(mind.handle, shortest, { from, to })
      const [through] = await engine.transaction(
        mind.handle,
        async (tx) => {
          await tx.call(tryLine, { keys: [key], prices: { [key]: price } })
          return tx.call(trialRoute, { from, to })
        },
        { rollback: true },
      )
      const way = await tryFork(engine, mind.handle, it)
      assert.ok(way.saves > 0)
      assert.ok(Math.abs(way.saves - (piste.weight - through.weight)) < 1e-9)
    }
  }
})

// Every rider of the cast from each start slot of an eight-rider field: [riders with a way from every
// slot, riders with one from some].
const ways = async (id, seed = 1) => {
  const out = {}
  for (const persona of cast) {
    const { mind, heat, facts } = await open(null, id, persona, { seed })
    for (const { race } of heat.riders)
      for (const it of facts({ d: race.d, lateral: race.lateral })) {
        const way = await tryFork(engine, mind.handle, it)
        ;((out[it.fork] ??= {})[persona.id] ??= []).push(way?.saves ?? 0)
      }
    await freeMind(engine, mind)
  }
  return out
}

test('every rider finds a way on seven of the courses with a door', async () => {
  for (const id of [
    ...['numa-woods', 'iceberg-lake', 'logan-pass', 'rising-wolf', 'many-glacier'],
    ...['piegan-shoulder', 'josephine-bowl'],
  ]) {
    const forks = Object.entries(await ways(id))
    assert.equal(forks.length, 1, id)
    for (const [fork, riders] of forks)
      for (const [rider, saves] of Object.entries(riders))
        assert.ok(
          saves.every((s) => s > 0),
          `${id} fork ${fork}: ${rider} ${saves}`,
        )
  }
})

test('on Hidden Lake the piste is as quick for some: who has no way there', async () => {
  const none = (riders) =>
    Object.entries(riders)
      .filter(([, saves]) => saves.some((s) => !s))
      .map(([id, saves]) => id + ' ' + saves.map((s) => (s ? 'y' : '-')).join(''))
  // Heat seed 2: by its scouting rider-06 finds the second door no quicker, by a hundredth of a second.
  const { 0: first, 2: second } = await ways('hidden-lake', 2)
  assert.deepEqual(none(second), ['rider-06 --------'])
  // Nobody gets across from the far side of the start line before the first jump. Slot 8 is there.
  // From most slots that rider finds the piste as quick here too.
  assert.deepEqual(
    none(first),
    cast.map(({ id }) => id + (id === 'rider-06' ? ' y-y---y-' : ' yyyyyyy-')),
  )
})

test('no way from past the take-off, nor from too far across to reach the door', async (t) => {
  const { mind, facts, doors } = await open(t, 'rising-wolf', cast[0])
  const [{ takeoff, side }] = doors
  const ask = (d, lateral) => tryFork(engine, mind.handle, facts({ d, lateral })[0])
  assert.ok(await ask(0, 0))
  assert.equal(await ask(takeoff + STEP, side * 5), null)
  assert.ok(await ask(takeoff - STEP, side * 5))
  assert.equal(await ask(takeoff - STEP, side * -5), null)
})

test('a course without such a fork, or rules without branches, has no door, no Fork and no trial', async (t) => {
  for (const id of ['garden-wall', 'lake-mcdonald'])
    assert.deepEqual(doorsOf(startLine(placeOf(id).course)), [])
  const { mind } = await open(t, 'garden-wall', cast[0])
  assert.deepEqual(read(mind.handle, 'MATCH (f:Fork) RETURN f.i AS i'), [])
  assert.deepEqual(doorsOf(startLine(placeOf('numa-woods').course, '1')), [])
})

test('the doors are the rows the stand-in raced, on every course', () => {
  let doors = 0
  for (const id of ALL) {
    const { course } = placeOf(id)
    const heat = startLine(course)
    const rows = doorsOf(heat)
    assert.deepEqual(
      rows.map(({ from, enter, side, across }) => ({ from, to: enter, side, across })),
      entranceRows(heat),
      id,
    )
    for (const { i, run, enter, takeoff } of rows) {
      assert.equal(course.glades.find((g) => g.i === i).enter, enter)
      assert.equal(run, course.run)
      assert.ok(takeoff < enter)
    }
    doors += rows.length
  }
  assert.equal(doors, 9)
})

test('without doors the seed is what it was, and with one only the way into that fork changes', async () => {
  const persona = cast[4]
  const { course, lattice } = placeOf('hidden-lake')
  const doors = doorsOf(startLine(course))
  assert.deepEqual(
    doors.map((d) => d.i),
    [0, 2],
  )
  const named = (steps) => steps.map(([s, params]) => [s.name, params])
  const { doors: _, ...before } = seeding('hidden-lake', persona, 1, [])
  const plain = named(seedSteps(persona, before))
  assert.deepEqual(named(seedSteps(persona, { ...before, doors: [] })), plain)
  assert.equal(plain.filter(([name]) => name === 'mind.shortcut').length, 1)
  assert.equal(plain.filter(([name]) => name === 'map.trialRoute').length, 1)

  const cuts = (steps) => named(steps).filter(([name]) => name === 'map.loadCut')
  const [first, second] = cuts(mapSteps(lattice, persona))
  const one = mapSteps(lattice, persona, [], [doors[1]])
  const [same, moved] = cuts(one)
  assert.deepEqual(same, first)
  const { entry, ...rest } = second[1]
  const { entry: door, ...others } = moved[1]
  assert.deepEqual(others, rest)
  assert.ok(door < entry)
  assert.deepEqual(
    named(one)
      .filter(([name]) => name === loadFork.name)
      .map(([, p]) => p),
    [
      {
        entry: door,
        ...{ i: 2, run: course.run, side: doors[1].side, enter: doors[1].enter },
        ...{ from: doors[1].from, across: 6.5 },
      },
    ],
  )
  // No race with doors sends these two.
  assert.ok(!named(one).some(([name]) => name === 'mind.shortcut' || name === 'map.trialRoute'))
  const others2 = (steps) =>
    named(steps).filter(
      ([name]) => !['map.loadCut', 'mind.loadFork', 'mind.shortcut', 'map.trialRoute'].includes(name),
    )
  assert.deepEqual(others2(one), others2(mapSteps(lattice, persona)))
})

test('who lines up is the rule the stand-in raced', () => {
  // Fork 0 of Rising Wolf is on the left and Numa Woods has one on the right.
  for (const id of ['numa-woods', 'rising-wolf']) {
    const heat = startLine(placeOf(id).course)
    const [{ enter, from, side }] = doorsOf(heat)
    const at = { d: from + 10, lateral: 1 * side }
    const o = (ahead, across, more) => ({ d: at.d + ahead, lateral: across * side, down: null, ...more })
    const cases = [
      ['nobody in view', [], false],
      ['abreast, out of the way', [o(0, -3)], false],
      ['a rival 30 m ahead', [o(30, -3)], true],
      ['one 30 m behind', [o(-30, -3)], false],
      ['one 1.9 m ahead', [o(1.9, -3)], false],
      ['one exactly 2 m ahead', [{ ...o(0, -3), d: at.d + passMargin }], false],
      ['one 2.1 m ahead', [o(2.1, -3)], true],
      ['one between the rider and the side', [o(30, 4)], false],
      ['one between that is down', [o(30, 4, { down: 'tree' })], false],
      ['one down out of the way', [o(30, -4, { down: 'tree' })], true],
      ['one behind it between', [o(30, -3), o(-15, 4)], false],
      ['one exactly level across', [o(30, 1)], true],
      ['one past the entrance on that side', [{ ...o(0, 9), d: enter + 1 }], true],
      ['one at the entrance on that side', [{ ...o(0, 9), d: enter }], true],
    ]
    const answers = cases.map(([what, riders, expected]) => {
      const source = entrances(heat, { chase: true })
      const rows = source.rows({ id: 'me' }, at, { riders })
      const mine = linesUp({ to: enter, side }, at, riders)
      assert.equal(mine, rows.length === 1, `${id}: ${what}`)
      assert.equal(mine, expected, `${id}: ${what}`)
      return mine
    })
    assert.ok(answers.includes(true) && answers.includes(false))
  }
})

test('an untimed transaction lifts the statement limit and puts it back, also after a throw', async () => {
  const { RelateDb } = await loadEngine()
  const limits = []
  class Db {
    db = new RelateDb(false, null, null)
    setStatementTimeout(ms) {
      limits.push(ms)
    }
    begin() {
      limits.push('begin')
    }
    rollback() {
      limits.push('rollback')
    }
    commit() {
      limits.push('commit')
    }
  }
  const timed = createEngine({ RelateDb: Db, isWasmTrap, timeoutMs: 8 })
  const db = timed.create()
  const run = async (options, fn = async () => 1) => {
    limits.length = 0
    await timed.transaction(db, fn, options).catch(() => {})
    return [...limits]
  }
  const fail = async () => {
    throw new Error('no')
  }
  assert.deepEqual(await run({ rollback: true, untimed: true }), [0, 'begin', 'rollback', 8])
  assert.deepEqual(await run({ rollback: true, untimed: true }, fail), [0, 'begin', 'rollback', 8])
  assert.deepEqual(await run({ rollback: true }), ['begin', 'rollback', 8])
  assert.deepEqual(await run({ rollback: true }, fail), ['begin', 'rollback', 8])
  assert.deepEqual(await run({}), [0, 'begin', 'commit', 8])
  // A trial asks for it.
  let asked
  await tryFork({ transaction: async (_, fn, options) => ((asked = options), null) }, null, {})
  assert.deepEqual(asked, { rollback: true, untimed: true })
})

test('a trial starts where the rider does: the start line for the first fork, else the range before it', async (t) => {
  const { course, facts, mind } = await open(t, 'hidden-lake', cast[0])
  assert.equal(mind.map.stride, 1)
  const [first, later] = facts({ d: 12, lateral: 4.9 })
  assert.equal(first.from, cellId(1, 6))
  assert.equal(later.from, cellId(Math.floor(course.ranges[1] / STEP), CENTRE_LANE))
})

test('the time of a trial is that of its own statements, whatever else the engine does meanwhile', async (t) => {
  // Each reading of this clock is one ms after the last, so every guarded call takes one.
  let ticks = 0
  const { RelateDb } = await loadEngine()
  const own = createEngine({ RelateDb, isWasmTrap, timeoutMs: 0, now: () => ticks++ })
  const { doors, facts } = await open(t, 'numa-woods', cast[4])
  const handle = await openSeeded(own, seedSteps(cast[4], seeding('numa-woods', cast[4], 1, doors)))
  const other = own.create()
  const samples = []
  const before = own.elapsed()
  const busy = async () => {
    for (let i = 0; i < 20; i++) await own.call(other, { name: 'other', text: 'RETURN 1' })
  }
  await Promise.all([tryForks(own, handle, { forks: facts(), t: 0 }, samples), busy()])
  // The price, the question and the write.
  assert.deepEqual(samples, [3])
  assert.ok(own.elapsed() - before > 23)
  await assert.rejects(tryForks(own, handle, { forks: [{ ...facts()[0], fork: 7 }], t: 0 }, samples))
  assert.deepEqual(samples, [3, 2])
  await own.free(other)
  await own.free(handle)
})

test('the ways are written last and together: a throw on the second fork leaves neither', async (t) => {
  const { mind, facts } = await open(t, 'hidden-lake', cast[8], { at: { d: 0, lateral: 3 } })
  const forks = facts()
  assert.equal(forks.length, 2)
  const before = await checksum(mind.handle)
  await assert.rejects(
    tryForks(engine, mind.handle, { forks: [forks[0], { ...forks[1], fork: 1 }], t: 0 }),
    /the trial of fork 1 went through 2/,
  )
  assert.equal(await checksum(mind.handle), before)
  const ways = await tryForks(engine, mind.handle, { forks, t: 0 })
  assert.deepEqual(
    ways.map((w) => w.fork),
    [0, 2],
  )
  const held = read(
    mind.handle,
    'MATCH (:Self)-[m:MEANS_TO]->(f:Fork) RETURN f.i AS fork, m.saves AS saves, m.t AS t ORDER BY fork',
  )
  assert.deepEqual(
    held,
    ways.map((w) => ({ ...w, t: 0 })),
  )
})

test('the race worker tries the forks from facts alone, and takes neither statement by name', async (t) => {
  const own = await mindEngine()
  let db
  const { create } = own
  own.create = (options) => (db = create(options))
  const dispatch = raceHost(own)
  const sent = []
  const worker = {
    postMessage(message) {
      const { id, ...request } = structuredClone(message)
      sent.push(request)
      queueMicrotask(async () => {
        const samples = []
        const data = await dispatch(request, samples).then(
          (result) => ({ id, result, sample: samples[0], took: 1e6 }),
          (error) => ({ id, error: error.message, took: 0 }),
        )
        worker.onmessage({ data: structuredClone(data) })
      })
    },
    terminate() {},
  }
  const race = await connectRace(worker)
  const persona = cast[8]
  const { mind, facts, doors } = await open(t, 'hidden-lake', persona, { at: { d: 0, lateral: 3 } })
  const asks = { forks: facts(), t: 0 }
  const handle = await openSeeded(race, seedSteps(persona, seeding('hidden-lake', persona, 1, doors)))
  sent.length = 0
  const samples = []
  const ways = await race.trial(handle, asks, samples)
  assert.ok(samples.length === 1 && samples[0] > 0 && samples[0] < 1e5, `${samples} ms`)
  assert.deepEqual(sent, [{ op: 'trial', handle, ...asks }])
  assert.deepEqual(ways, await tryForks(engine, mind.handle, asks))
  assert.equal(ways.length, 2)
  assert.deepEqual(read(db, 'MATCH ()-[m:MEANS_TO]->() RETURN count(m) AS n'), [{ n: 2 }])
  assert.equal(await checksum(db, own), await checksum(mind.handle))
  for (const statement of [wayIn, meansTo]) {
    await assert.rejects(race.call(handle, statement, {}), /Unknown race statement/)
    await assert.rejects(
      race.transaction(handle, (tx) => tx.call(statement, {})),
      /Unknown race statement/,
    )
  }
})
