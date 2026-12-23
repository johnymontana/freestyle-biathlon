import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { assertBudget, isWasmTrap, loadEngine, measure, rows, run } from '../scripts/relate/engine.mjs'
import { makeCourse } from '../src/geo.js'
import { CENTRE_LANE, courseLattice, GLADE_LANES, LANES, PISTE } from '../src/relate/lattice.js'
import { branch } from '../src/speed.js'
import * as catalog from '../src/relate/statements/mind.js'
import { lineSteps } from '../src/relate/lines.js'
import { TrappingDb, count, read } from './count.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const { BELIEF_KINDS, beliefKey, createMind, decide, freeMind, observe, resent, scoutingFor, seedSteps } =
  await import('../src/relate/mind.js')

const relate = await loadEngine()
const engine = createEngine({ RelateDb: relate.RelateDb, isWasmTrap })
const lattice = courseLattice(makeCourse(grid, 'rising-wolf'))
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
const q = (text) => ({ name: 'test', text })

const persona = (i, skill = 0.9) => ({
  id: 'r' + i,
  name: 'Rider ' + i,
  skill,
  risk: 0.5,
  aggression: 0.5,
  accuracy: 0.8,
  flair: 0.4,
})
const field = (self) =>
  Array.from({ length: 8 }, (_, i) => ({ id: 'r' + i, name: 'Rider ' + i })).filter((r) => r.id !== self)
const options = (p, seed = 11) => ({ lattice, lines, rivals: field(p.id), seed })
const paramsOf = (steps, statement) => steps.find(([s]) => s === statement)[1]

// Runs the seeding steps synchronously on a fresh handle through the Node gateway.
function seedSync(p, opts = options(p)) {
  const db = new relate.RelateDb()
  for (const [statement, params] of seedSteps(p, opts)) run(db, statement, params)
  return db
}
// A mind for tests that check what decide, observe and resent return, not how fast: the 8 ms race
// timeout is lifted so a loaded machine cannot fail them. The budgets test times those calls.
async function patientMind(p) {
  const mind = await createMind(engine, p, options(p))
  mind.handle.setStatementTimeout(0)
  return mind
}
const labels = (db) =>
  Object.fromEntries(
    read(db, 'MATCH (n) RETURN labels(n)[0] AS label, count(*) AS n').map((r) => [r.label, r.n]),
  )

// Memory first, before other tests grow the wasm heap. Wasm memory never shrinks, so a
// rebuild that reuses what the freed minds released leaves it where it was.
test('eight minds use under 40 MiB above the engine baseline, and a rebuild does not grow memory', async () => {
  const mib = () => relate.memory.buffer.byteLength / 2 ** 20
  const build = () =>
    Promise.all(Array.from({ length: 8 }, (_, i) => createMind(engine, persona(i), options(persona(i)))))
  const base = mib()
  const minds = await build()
  const grown = mib() - base
  assert.ok(grown < 40, `eight minds grew memory by ${grown.toFixed(1)} MiB`)
  const rebuild = async () => {
    await Promise.all(minds.splice(0).map((m) => freeMind(engine, m)))
    minds.push(...(await build()))
  }
  // The allocator may settle on the first rebuild; after that, rebuilds reuse what was freed.
  const first = mib()
  await rebuild()
  assert.ok(mib() - first < 1, `the first rebuild grew memory from ${first} to ${mib()} MiB`)
  const settled = mib()
  for (let round = 0; round < 4; round++) await rebuild()
  assert.equal(mib(), settled, `four more rebuilds grew memory from ${settled} to ${mib()} MiB`)
  await Promise.all(minds.map((m) => freeMind(engine, m)))
})

test('a seeded mind for Rising Wolf has the expected node counts by label and one Self', async () => {
  const p = persona(0)
  const steps = seedSteps(p, options(p))
  const { beliefs } = paramsOf(steps, catalog.loadBeliefs)
  const mind = await createMind(engine, p, options(p))
  const shortcutSpots = lattice.cells
    .filter(
      (c) =>
        c.line >= 0 &&
        lattice.glades[c.line].type === 'shortcut' &&
        Math.abs(GLADE_LANES[(c.lane - LANES.length) % GLADE_LANES.length]) <= branch.shortcut.narrow,
    )
    .map((c) => c.key)
  assert.ok(shortcutSpots.length)
  assert.deepEqual(mind, {
    handle: mind.handle,
    id: 'r0',
    run: 13,
    stations: lattice.meta.stations,
    shortcutSpots,
    line: 'fast',
    closed: false,
  })
  assert.deepEqual(labels(mind.handle), {
    Self: 1,
    Rival: 7,
    Spot: new Set(beliefs.map((b) => b.spot)).size,
    Belief: beliefs.length,
    Step: lattice.meta.stations,
    // The nine tactics of #201, and the range's charge and ease.
    Tactic: 11,
  })
  assert.equal(
    count(mind.handle, 'MATCH (:Step)-[r:THEN]->(:Step) RETURN count(r)'),
    lattice.meta.stations - 1,
  )
  assert.deepEqual(
    read(mind.handle, 'MATCH (me:Self) RETURN me.lineLanes AS lanes')[0].lanes,
    read(mind.handle, 'MATCH (s:Step) RETURN s.lane AS lane ORDER BY s.station').map((s) => s.lane),
  )
  assert.equal(count(mind.handle, 'MATCH (:Belief)-[r:ABOUT]->(:Spot) RETURN count(r)'), beliefs.length)
  // The study's mind held 800 beliefs about 786 places.
  assert.ok(beliefs.length > 300 && beliefs.length < 1000, `${beliefs.length} beliefs`)
  assert.ok(beliefs.every((b) => BELIEF_KINDS.includes(b.kind) && b.key === beliefKey(b.kind, b.spot)))
  await freeMind(engine, mind)
})

test('a mind holds no :Cell nodes and refers to places by lattice cell key', async () => {
  const mind = await createMind(engine, persona(1), options(persona(1)))
  assert.equal(count(mind.handle, 'MATCH (c:Cell) RETURN count(c)'), 0)
  const keys = new Set(lattice.cells.map((c) => c.key))
  const spots = read(mind.handle, 'MATCH (s:Spot) RETURN s.key AS key')
  assert.ok(spots.length > 0 && spots.every((s) => keys.has(s.key)))
  await freeMind(engine, mind)
})

test('scouting draws from the seeded generator and grows with skill', () => {
  const beliefs = (p, seed) => paramsOf(seedSteps(p, options(p, seed)), catalog.loadBeliefs).beliefs
  const expert = persona(2, 1)
  const novice = persona(2, 0)
  assert.deepEqual(beliefs(expert, 5), beliefs(expert, 5))
  assert.notDeepEqual(beliefs(expert, 5), beliefs(expert, 6))
  const hazards = (bs) => bs.filter((b) => b.kind === 'ice' || b.kind === 'well').length
  const all =
    lattice.cells.filter((c) => c.ice > 0.3).length + lattice.cells.filter((c) => c.well > 0.2).length
  assert.equal(scoutingFor(expert), 0.9)
  assert.equal(scoutingFor(novice), 0.15)
  assert.ok(hazards(beliefs(expert, 5)) > 0.75 * all, 'an expert knows most icy and tree-well cells')
  assert.ok(hazards(beliefs(novice, 5)) < 0.3 * all, 'a novice knows few')
})

test('decide returns the next eight stations of the run, the next five steps and nearby feelings', async () => {
  const p = persona(3)
  const mind = await patientMind(p)
  // A belief about the same stations on another run must not be returned.
  run(mind.handle, catalog.loadBeliefs, {
    beliefs: [
      {
        key: 'ice@r1:s62:l4',
        spot: 'r1:s62:l4',
        run: 1,
        station: 62,
        lane: 4,
        kind: 'ice',
        conf: 1,
        t: 0,
        source: 'told',
      },
    ],
  })
  const { beliefs } = paramsOf(seedSteps(p, options(p)), catalog.loadBeliefs)
  const line = lines.lines.fast
  for (const station of [0, 60, 120, lattice.meta.stations - 3]) {
    const got = await decide(engine, mind, { station, run: 13, near: ['r1', 'r5', 'nobody'] })
    const expected = beliefs
      .filter((b) => b.station >= station && b.station < station + 8)
      .map((b) => ({ st: b.station, lane: b.lane, kind: b.kind, conf: b.conf, source: b.source }))
    const order = (bs) =>
      bs.toSorted((a, b) => a.st - b.st || a.lane - b.lane || a.kind.localeCompare(b.kind))
    assert.deepEqual(order(got.beliefs), order(expected), `beliefs at ${station}`)
    const next = Array.from({ length: Math.min(5, lattice.meta.stations - station) }, (_, k) => station + k)
    assert.deepEqual(
      got.steps.map((s) => [s.i, s.st, s.lane]),
      next.map((i) => [i, i, line.lane[i]]),
    )
    assert.deepEqual(got.feelings.map((f) => f.id).toSorted(), ['r1', 'r5'])
    assert.ok(got.feelings.every((f) => f.respect === 0.5 && f.grudge === 0))
  }
  assert.deepEqual((await decide(engine, mind, { station: 10, run: 13, near: [] })).feelings, [])
  await freeMind(engine, mind)
})

test('observe averages confidence on a known belief and creates one belief and one spot on a new one', async () => {
  const p = persona(4)
  const mind = await patientMind(p)
  const before = labels(mind.handle)
  const [known] = read(
    mind.handle,
    `MATCH (b:Belief)-[:ABOUT]->(s:Spot) WHERE b.kind = 'ice'
       RETURN b.key AS key, b.conf AS conf, s.key AS spot, s.station AS station, s.lane AS lane LIMIT 1`,
  )
  const seen = {
    kind: 'ice',
    spot: known.spot,
    station: known.station,
    lane: known.lane,
    conf: 0.2,
    t: 31.5,
    source: 'saw',
  }
  assert.equal(await observe(engine, mind, seen), true)
  const [after] = read(
    mind.handle,
    'MATCH (b:Belief) WHERE b.key = $key RETURN b.conf AS conf, b.t AS t',
    known,
  )
  assert.equal(after.conf, (known.conf + 0.2) / 2)
  assert.equal(after.t, 31.5)
  assert.deepEqual(labels(mind.handle), { ...before, Revision: 1 })
  const fresh = lattice.cells.find(
    (c) => !read(mind.handle, 'MATCH (s:Spot) WHERE s.key = $key RETURN s', c).length,
  )
  const crashed = {
    kind: 'well',
    spot: fresh.key,
    station: fresh.station,
    lane: fresh.lane,
    conf: 1,
    t: 40,
    source: 'crashed',
  }
  await observe(engine, mind, crashed)
  assert.deepEqual(labels(mind.handle), {
    ...before,
    Spot: before.Spot + 1,
    Belief: before.Belief + 1,
    Revision: 2,
  })
  const got = await decide(engine, mind, { station: fresh.station, run: 13, near: [] })
  assert.ok(got.beliefs.some((b) => b.kind === 'well' && b.lane === fresh.lane && b.conf === 1))
  await assert.rejects(observe(engine, mind, { ...crashed, kind: 'lava' }), /unknown belief kind/)
  await freeMind(engine, mind)
})

test('resent grows the grudge and the losses against one rival', async () => {
  const mind = await patientMind(persona(5))
  assert.equal(await resent(engine, mind, 'r2', 0.25), true)
  await resent(engine, mind, 'r2', 0.25)
  const feel = read(
    mind.handle,
    'MATCH (:Self)-[f:FEELS]->(r:Rival) RETURN r.id AS id, f.grudge AS grudge, f.losses AS losses ORDER BY id',
  )
  assert.deepEqual(
    feel.find((f) => f.id === 'r2'),
    { id: 'r2', grudge: 0.5, losses: 2 },
  )
  assert.ok(feel.filter((f) => f.id !== 'r2').every((f) => f.grudge === 0 && f.losses === 0))
  await freeMind(engine, mind)
})

test('the belief load takes 1,000 rows in one call and the step chain 400 steps', () => {
  const db = new relate.RelateDb()
  for (const s of catalog.schema) run(db, s)
  // 1,000 rows about 700 spots: three kinds share some spots.
  const beliefs = Array.from({ length: 1000 }, (_, i) => {
    const spot = `r13:s${i % 700}:l${(i % 700) % 9}`
    const kind = BELIEF_KINDS[Math.floor(i / 700) + (i % 2)]
    return {
      key: beliefKey(kind, spot),
      spot,
      run: 13,
      station: i % 700,
      lane: (i % 700) % 9,
      kind,
      conf: 0.5,
      t: 0,
      source: 'scouted',
    }
  })
  run(db, catalog.loadBeliefs, { beliefs })
  const keys = new Set(beliefs.map((b) => b.key))
  assert.equal(count(db, 'MATCH (b:Belief) RETURN count(b)'), keys.size)
  assert.equal(count(db, 'MATCH (s:Spot) RETURN count(s)'), 700)
  assert.equal(count(db, 'MATCH (:Belief)-[r:ABOUT]->(:Spot) RETURN count(r)'), keys.size)
  const steps = Array.from({ length: 400 }, (_, i) => ({
    i,
    station: i,
    lane: i % 9,
    action: ['ride', 'jump', 'fork'][i % 3],
  }))
  run(db, catalog.loadSteps, { steps: steps.toReversed() })
  assert.deepEqual(
    read(db, 'MATCH (s:Step) RETURN properties(s) AS step ORDER BY s.i').map((r) => r.step),
    steps,
  )
  assert.equal(count(db, 'MATCH (a:Step)-[:THEN]->(b:Step) WHERE b.i = a.i + 1 RETURN count(*)'), 399)
  assert.equal(count(db, 'MATCH ()-[r:THEN]->() RETURN count(r)'), 399)
  db.free()
})

test('budgets: seed 250 ms, decide 2 ms, observe 1 ms, resent 0.5 ms', (t) => {
  const p = persona(6)
  assertBudget('seed', () => seedSync(p).free(), 250, undefined, 10, 2)
  const db = seedSync(p)
  let i = 0
  const near = ['r1', 'r2', 'r3']
  assertBudget('decide', () => rows(db, catalog.decide, { s: i++ % 170, run: 13, near }), 2)
  const cells = lattice.cells
  assertBudget(
    'observe',
    () => {
      const c = cells[(i++ * 7) % cells.length]
      run(db, catalog.observe, {
        key: beliefKey('ice', c.key),
        spot: c.key,
        run: 13,
        st: c.station,
        lane: c.lane,
        kind: 'ice',
        conf: 0.7,
        t: i,
        source: 'saw',
      })
    },
    1,
  )
  assertBudget('resent', () => run(db, catalog.resent, { id: near[i++ % 3], d: 0.01 }), 0.5)
  // The decision as one call against its three parts as separate calls (#58 keeps the cheaper).
  const parts = [
    q(`MATCH (s:Spot)<-[:ABOUT]-(b:Belief) WHERE s.station >= $s AND s.station < $s + 8 AND s.run = $run
       RETURN s.station AS st, s.lane AS lane, b.kind AS kind, b.conf AS conf`),
    q(`MATCH (a:Step {station: $s})-[:THEN*0..4]->(n:Step)
       RETURN n.i AS i, n.station AS st, n.lane AS lane, n.action AS action`),
    q(
      'MATCH (:Self)-[f:FEELS]->(r:Rival) WHERE r.id IN $near RETURN r.id AS id, f.grudge AS grudge, f.respect AS respect',
    ),
  ]
  const one = measure(() => rows(db, catalog.decide, { s: i++ % 170, run: 13, near }))
  const three = measure(() => {
    const params = { s: i++ % 170, run: 13, near }
    for (const part of parts) rows(db, part, params)
  })
  t.diagnostic(`decide: one call ${one.toFixed(3)} ms, three calls ${three.toFixed(3)} ms`)
  db.free()
})

test('every function resolves to null once the engine has failed', async () => {
  const p = persona(7)
  const mind = await createMind(engine, p, options(p))
  const broken = createEngine({ RelateDb: TrappingDb, isWasmTrap })
  assert.equal(await createMind(broken, p, options(p)), null)
  // Relate off: loadRelate() resolved to null.
  assert.equal(await createMind(null, p, options(p)), null)
  assert.equal(await createMind(broken, p, options(p)), null)
  const belief = { kind: 'ice', spot: 'r13:s1:l1', station: 1, lane: 1, conf: 1, t: 0, source: 'saw' }
  assert.equal(await decide(broken, mind, { station: 0, run: 13, near: [] }), null)
  assert.equal(await observe(broken, mind, belief), null)
  assert.equal(await resent(broken, mind, 'r1', 1), null)
  await freeMind(engine, mind)
})

test('plan steps mark the jumps a line takes and the station it forks into a glade', () => {
  // The safe line on Rising Wolf takes jumps.
  const safe = lineSteps(lattice, lines, 'safe')
  const jumps = lines.lines.safe.jumps.map((id) => Math.round(lattice.features[id].d / lines.step))
  assert.ok(jumps.length > 0)
  assert.deepEqual(
    safe.filter((s) => s.action === 'jump').map((s) => s.station),
    jumps.toSorted((a, b) => a - b),
  )
  // A line that forks into the first glade only, built from the fast line with its own forks
  // (fork branches, #151) taken back to the piste's centre lane, and the glade's cells.
  const [glade] = lattice.glades
  const cells = lattice.cells.filter((c) => c.line === glade.i && c.lane === 9 + glade.i * 5 + 2)
  const line = structuredClone(lines.lines.fast)
  line.glade.forEach((g, s) => {
    if (g === PISTE) return
    line.glade[s] = PISTE
    line.lane[s] = CENTRE_LANE
    line.x[s] = 0
  })
  for (const c of cells) {
    line.lane[c.station] = c.lane
    line.glade[c.station] = glade.i
  }
  const forked = { ...lines, lines: { ...lines.lines, fast: line } }
  const steps = lineSteps(lattice, forked, 'fast')
  assert.deepEqual(
    steps.filter((s) => s.action === 'fork').map((s) => s.station),
    [cells[0].station],
  )
  const p = persona(1)
  const { beliefs } = paramsOf(seedSteps(p, { ...options(p), lines: forked }), catalog.loadBeliefs)
  assert.deepEqual(
    beliefs.filter((b) => b.kind === 'shortcut').map((b) => b.spot),
    [cells[0].key],
  )
})

test('seeding refuses lines from another course, a missing line or a missing seed', () => {
  const p = persona(2)
  const logan = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))
  assert.throws(() => seedSteps(p, { ...options(p), lines: logan }), /do not fit run 13/)
  assert.throws(() => seedSteps({ ...p, line: 'reckless' }, options(p)), /no baked reckless line/)
  assert.throws(() => seedSteps(p, { ...options(p), seed: undefined }), /integer seed/)
  // Same run and a hash, but built from a lattice with fewer stations or another step.
  const short = {
    ...lines,
    lines: { ...lines.lines, fast: { ...lines.lines.fast, lane: lines.lines.fast.lane.slice(1) } },
  }
  assert.throws(() => seedSteps({ ...p, line: 'fast' }, { ...options(p), lines: short }), /stale/)
  assert.throws(() => seedSteps(p, { ...options(p), lines: { ...lines, step: lines.step + 1 } }), /stale/)
  const lane = lines.lines.fast.lane.with(5, 99)
  const off = { ...lines, lines: { ...lines.lines, fast: { ...lines.lines.fast, lane } } }
  assert.throws(
    () => seedSteps({ ...p, line: 'fast' }, { ...options(p), lines: off }),
    /leaves the lattice at station 5/,
  )
})

test('a null mind, from an engine that had failed, resolves to null everywhere', async () => {
  const belief = { kind: 'ice', spot: 'r13:s1:l1', station: 1, lane: 1, conf: 1, t: 0, source: 'saw' }
  assert.equal(await decide(engine, null, { station: 0, run: 13 }), null)
  assert.equal(await observe(engine, null, belief), null)
  assert.equal(await resent(engine, null, 'r1', 1), null)
  assert.equal(await freeMind(engine, null), null)
  // A wrong belief is refused whether or not the engine still works.
  await assert.rejects(observe(engine, null, { ...belief, kind: 'lava' }), /unknown belief kind lava/)
})

test('a mind with no Self decides null', async () => {
  const mind = await patientMind(persona(5))
  run(mind.handle, { name: 'test', text: 'MATCH (me:Self) DETACH DELETE me' })
  assert.equal(await decide(engine, mind, { station: 0, run: 13 }), null)
  await freeMind(engine, mind)
})

test('a mind is freed once, and answers null after that', async () => {
  const p = persona(4)
  const mind = await createMind(engine, p, options(p))
  let frees = 0
  const counting = { ...engine, free: (handle) => (frees++, engine.free(handle)) }
  await freeMind(counting, mind)
  assert.equal(await freeMind(counting, mind), null)
  assert.equal(frees, 1)
  assert.equal(await decide(engine, mind, { station: 0, run: 13 }), null)
  assert.equal(await resent(engine, mind, 'r1', 1), null)
})
