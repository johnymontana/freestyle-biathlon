// The trees a rider knows somebody struck: how a strike enters its graph with the turn's record, and
// how one read gives the trunks ahead with the reason for each.
import assert from 'node:assert/strict'
import test from 'node:test'
import { rows } from '../scripts/relate/engine.mjs'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { Heat } from '../src/heat.js'
import { circuitFeelings } from '../src/relate/feelings.js'
import { startGate } from '../src/relate/gossip.js'
import { changedMind } from '../src/relate/history.js'
import { laneAt } from '../src/relate/senses.js'
import { stationAt } from '../src/relate/lattice.js'
import {
  createMind,
  crashed,
  disprove,
  freeMind,
  observe,
  perceive,
  readTurn,
  seedSteps,
  turnWindow,
} from '../src/relate/mind.js'
import { repriceMany } from '../src/relate/pricing.js'
import { raceHost } from '../src/relate/race-host.js'
import {
  applyRecord,
  hasWork,
  mindView,
  observations,
  recordTurn,
  SAME_TRUNK,
  STRIKE_SOURCES,
  strike,
} from '../src/relate/record.js'
import { recordStrike, turnAhead } from '../src/relate/statements/holds.js'
import { heard, turn } from '../src/relate/statements/mind.js'
import { allEdges, allNodes } from '../src/relate/statements/shortcut.js'
import { read } from './count.js'
import { course, engine, entries, lattice, lines, mindHeat } from './minds.js'

const riders = entries()
const [me, ana, ben] = riders.map((r) => r.id)
const RUN = lattice.meta.run

async function openMind(t, options = {}) {
  const social = circuitFeelings().seed({ ...riders[0].persona, id: me }, riders.slice(1))
  const mind = await createMind(engine, riders[0].persona, {
    lattice,
    lines,
    seed: 7,
    social,
    rivals: social.rivals,
    ...options,
  })
  t.after(() => freeMind(engine, mind))
  return mind
}

// Strikes as perceive() reports them. The fall comes two events after the strike.
const place = { line: -1, d: 603.25, x: -3.1 }
const own = (seq, at) => ({
  seq,
  how: 'crashed',
  mine: true,
  rider: me,
  ...place,
  t: 40,
  fall: seq + 2,
  ...at,
})
const saw = (seq, at) => ({ seq, how: 'saw', mine: false, rider: ana, ...place, t: 41, fall: seq + 2, ...at })
const mark = (seq, at) => ({
  seq,
  how: 'mark',
  mine: false,
  rider: null,
  ...place,
  t: null,
  fall: null,
  ...at,
})
const blank = (t) => ({
  t,
  traffic: null,
  seen: [],
  felt: [],
  crashes: [],
  saw: [],
  absent: [],
  strikes: [],
  report: null,
  intent: null,
})

const learnAll = async (mind, strikes, now = 50) => {
  for (const s of strikes) assert.equal(await strike(engine, mind, s, now), true)
}
const ahead = async (mind, { d = 550, to = 750, line = -1 } = {}) =>
  (await readTurn(engine, mind, 55, [], { d, to, line })).trunks
const n = (mind, pattern) => read(mind.handle, `MATCH ${pattern} RETURN count(*) AS n`)[0].n
const known = (mind) =>
  read(
    mind.handle,
    `MATCH (:Self)-[k:LEARNED]->(s:Strike)-[:AT]->(p:Trunk) OPTIONAL MATCH (s)-[:BY]->(who)
     RETURN s.heat AS heat, s.seq AS seq, s.t AS t, s.fall AS fall, k.how AS how, k.sure AS sure, k.t AS learned,
            who.id AS by, p.key AS trunk ORDER BY seq`,
  )

function contents({ handle }) {
  const nodes = new Map(
    rows(handle, allNodes).map((v) => [v.id, JSON.stringify([v.labels, Object.entries(v.props).sort()])]),
  )
  const links = rows(handle, allEdges).map((e) =>
    JSON.stringify([nodes.get(e.src), e.kind, nodes.get(e.dst), Object.entries(e.props).sort()]),
  )
  return [[...nodes.values()].sort(), links.sort()]
}

test('a strike the rider saw is one trunk, tied to its spot, with who struck it, when and how it knows', async (t) => {
  const mind = await openMind(t)
  await learnAll(mind, [saw(12)])
  assert.deepEqual(known(mind), [
    {
      heat: 1,
      seq: 12,
      t: 41,
      fall: 14,
      how: 'saw',
      sure: 1,
      learned: 50,
      by: ana,
      trunk: `${RUN}:-1:603250:-3100`,
    },
  ])
  const cell = lattice.cells.find((c) => c.station === 60 && c.lane === laneAt(place.x))
  assert.deepEqual(
    read(
      mind.handle,
      'MATCH (p:Trunk)-[:ON]->(s:Spot) RETURN p.run AS run, p.line AS line, p.d AS d, p.x AS x, s.key AS key, s.station AS station, s.lane AS lane, s.run AS on',
    ),
    [{ run: RUN, ...place, key: cell.key, station: 60, lane: cell.lane, on: RUN }],
  )
  // The row a turn reads, whole.
  assert.deepEqual(await ahead(mind), [
    {
      d: 603.25,
      x: -3.1,
      why: { how: 'saw', rider: ana, t: 41, seq: 12, heat: 1, trunk: `${RUN}:-1:603250:-3100` },
    },
  ])
})

test('a trunk is tied to the lattice cell the rider struck it in, anywhere on the piste', async (t) => {
  const mind = await openMind(t)
  const keys = new Map(lattice.cells.map((c) => [c.station + ':' + c.lane, c.key]))
  const places = [
    [0, 0],
    [14.99, -10.4],
    [15, 1.25],
    [615, -6.25],
    [course.length, 11],
  ]
  for (const [i, [d, x]] of places.entries()) {
    await learnAll(mind, [saw(i, { d, x })])
    const [{ key }] = read(
      mind.handle,
      'MATCH (s:Strike)-[:AT]->(:Trunk)-[:ON]->(spot:Spot) WHERE s.seq = $i RETURN spot.key AS key',
      { i },
    )
    assert.equal(key, keys.get(stationAt(d, lattice.meta.stations) + ':' + laneAt(x)), `${d}, ${x}`)
  }
})

test('strikes on both sides of one trunk are one trunk, and trunks 13 m apart are two', async (t) => {
  const mind = await openMind(t)
  await learnAll(mind, [saw(12), saw(20, { rider: ben, d: 604.5, x: -1.5 })])
  // Neither the second side nor a cell of its own is kept: the place stays that of the first strike.
  assert.equal(n(mind, '(p:Trunk)'), 1)
  assert.equal(n(mind, '(:Trunk)-[:ON]->(:Spot)'), 1)
  assert.equal(n(mind, '(:Strike)-[:AT]->(:Trunk)'), 2)
  await learnAll(mind, [saw(30, { d: 616.35 })])
  assert.equal(n(mind, '(p:Trunk)'), 2)
  assert.deepEqual(
    (await ahead(mind)).map((r) => [r.d, r.x, r.why.seq]),
    [
      [603.25, -3.1, 12],
      [616.35, -3.1, 30],
    ],
  )
  // Just past either limit is another trunk, and so is the same place on another run.
  await learnAll(mind, [saw(40, { x: -1.05 }), saw(41, { d: 600.2 })])
  assert.equal(n(mind, '(p:Trunk)'), 4)
  await learnAll({ ...mind, run: 1 }, [saw(42)])
  assert.equal(n(mind, '(p:Trunk)'), 5)
})

test('a strike just as far off as the limit is another trunk, and one between two joins the same one either way', async (t) => {
  const { along, across } = SAME_TRUNK
  const mind = await openMind(t)
  await learnAll(mind, [
    saw(1, { d: 600, x: 0 }),
    saw(2, { d: 600 + along, x: 0 }),
    saw(3, { d: 600, x: across }),
  ])
  assert.equal(n(mind, '(p:Trunk)'), 3)
  // As near to both: the first by name, whichever of them the rider learned of first.
  for (const pair of [
    [saw(1, { d: 700, x: 0 }), saw(2, { d: 704, x: 0 })],
    [saw(1, { d: 704, x: 0 }), saw(2, { d: 700, x: 0 })],
  ]) {
    const other = await openMind(t)
    await learnAll(other, [...pair, saw(3, { d: 702, x: 0 })])
    const [{ d }] = read(other.handle, 'MATCH (s:Strike)-[:AT]->(p:Trunk) WHERE s.seq = 3 RETURN p.d AS d')
    assert.equal(d, 700)
  }
})

test('the wider read gives beliefs about the snow of the rider’s own run alone, as the usual one does', async (t) => {
  const mind = await openMind(t, { scouting: 0 })
  const cell = (st) => lattice.cells.find((c) => c.station === st && c.lane === 4 && c.line === -1)
  const belief = (st) => ({
    kind: 'ice',
    spot: cell(st).key,
    station: st,
    lane: 4,
    conf: 0.9,
    t: 1,
    source: 'saw',
  })
  await observe(engine, mind, belief(55))
  // What a rider keeps from another course at the same station.
  await observe(engine, { ...mind, run: RUN + 1 }, { ...belief(56), spot: 'elsewhere' })
  assert.equal(n(mind, `(b:Belief) WHERE b.run = ${RUN + 1} AND b.st = 56`), 1)
  for (const wide of [undefined, { d: 550, to: 750, line: -1 }]) {
    const { beliefs } = await readTurn(engine, mind, 55, [], wide)
    assert.deepEqual(
      beliefs.map((b) => b.st),
      [55],
    )
  }
})

test('a strike beside a known trunk leaves no stray spot', async (t) => {
  const mind = await openMind(t, { scouting: 0 })
  await learnAll(mind, [saw(12, { d: 604, x: -3.7 })])
  const spots = n(mind, '(s:Spot)')
  // Within reach of the trunk, but over the edge of the next station and the next lane.
  await learnAll(mind, [saw(20, { d: 606, x: -4 })])
  assert.notEqual(stationAt(604), stationAt(606))
  assert.notEqual(laneAt(-3.7), laneAt(-4))
  assert.equal(n(mind, '(p:Trunk)'), 1)
  assert.equal(n(mind, '(s:Spot)'), spots)
})

test('with many trunks known each strike joins the nearest, and stays there when learned again', async (t) => {
  const mind = await openMind(t)
  // Past the row count at which an inline map over several rows goes wrong (relatedb/relate#2165).
  const many = Array.from({ length: 150 }, (_, i) => saw(i, { d: 10 + i * 13.1, x: (i % 5) - 2 }))
  await learnAll(mind, many)
  assert.equal(n(mind, '(p:Trunk)'), 150)
  await learnAll(
    mind,
    many.map((s) => ({ ...s, seq: s.seq + 1000, d: s.d + 1, x: s.x + 1.6 })),
  )
  assert.equal(n(mind, '(p:Trunk)'), 150)
  assert.equal(n(mind, '(a:Strike)-[:AT]->(p:Trunk)<-[:AT]-(b:Strike) WHERE b.seq = a.seq + 1000'), 150)

  // Two trunks within reach of one strike: the nearer, over both distances and not along alone.
  const other = await openMind(t)
  await learnAll(other, [saw(1, { d: 700, x: 0 }), saw(2, { d: 700.5, x: 3 })])
  await learnAll(other, [saw(3, { d: 700.2, x: 1.8 })])
  const at = (seq) =>
    read(other.handle, 'MATCH (s:Strike)-[:AT]->(p:Trunk) WHERE s.seq = $seq RETURN p.d AS d', { seq })
  assert.deepEqual(at(3), [{ d: 700.5 }])
  // A trunk learned later stands nearer to an old strike than its own. The strike is not moved.
  await learnAll(other, [saw(4, { d: 800 }), saw(5, { d: 802.9 }), saw(6, { d: 805.7 })])
  await learnAll(other, [own(5, { d: 802.9 })])
  assert.deepEqual(at(5), [{ d: 800 }])
  assert.deepEqual(at(6), [{ d: 805.7 }])
})

test('the surest way a rider ever knew a strike is kept, whichever came first', async (t) => {
  assert.deepEqual(STRIKE_SOURCES, ['crashed', 'saw', 'mark', 'told'])
  // One strike has one rider, so only the way it became known differs.
  const forms = Object.fromEntries(STRIKE_SOURCES.map((how) => [how, { ...own(12), how }]))
  forms.mark = mark(12)
  for (const a of STRIKE_SOURCES)
    for (const b of STRIKE_SOURCES) {
      const mind = await openMind(t)
      await learnAll(mind, [forms[a]], 50)
      await learnAll(mind, [forms[b]], 60)
      const sure = Math.min(STRIKE_SOURCES.indexOf(a), STRIKE_SOURCES.indexOf(b))
      const [row, ...more] = known(mind)
      assert.deepEqual(more, [])
      assert.deepEqual([row.how, row.sure, row.learned], [STRIKE_SOURCES[sure], sure, 50], `${a}, ${b}`)
      await freeMind(engine, mind)
    }
})

test('a trunk seen, then hit, keeps both strikes and gives the crash as its reason', async (t) => {
  for (const order of [
    [saw(12), own(20)],
    [own(20), saw(12)],
  ]) {
    const mind = await openMind(t)
    await learnAll(mind, order)
    assert.deepEqual(
      known(mind).map((k) => [k.seq, k.how, k.by]),
      [
        [12, 'saw', ana],
        [20, 'crashed', me],
      ],
    )
    const [{ why }] = await ahead(mind)
    assert.deepEqual([why.how, why.rider, why.seq, why.t], ['crashed', me, 20, 40])
    // Known equally well, the earliest strike is the reason.
    await learnAll(mind, [own(15, { t: 38 })])
    assert.equal((await ahead(mind))[0].why.seq, 15)
  }
})

test('a mark says neither who nor when, and seeing the strike as well adds both', async (t) => {
  const mind = await openMind(t)
  await learnAll(mind, [mark(12)])
  assert.equal(n(mind, '(:Strike)-[:BY]->()'), 0)
  assert.deepEqual(
    known(mind).map(({ t, fall, by }) => ({ t, fall, by })),
    [{ t: null, fall: null, by: null }],
  )
  const why = { how: 'mark', rider: null, t: null, seq: 12, heat: 1, trunk: `${RUN}:-1:603250:-3100` }
  assert.deepEqual((await ahead(mind))[0].why, why)
  await learnAll(mind, [saw(12)])
  assert.deepEqual(
    known(mind).map(({ t, fall, by }) => ({ t, fall, by })),
    [{ t: 41, fall: 14, by: ana }],
  )
  assert.deepEqual((await ahead(mind))[0].why, { ...why, how: 'saw', rider: ana, t: 41 })
  // The mark is still there on the next look. It takes nothing away.
  await learnAll(mind, [mark(12)])
  assert.deepEqual((await ahead(mind))[0].why, { ...why, how: 'saw', rider: ana, t: 41 })
  assert.equal(n(mind, '(:Strike)-[:BY]->()'), 1)
  assert.equal(known(mind)[0].fall, 14)
})

test('a fall that follows is added to the strike the rider already saw', async (t) => {
  const mind = await openMind(t)
  await learnAll(mind, [saw(12, { fall: null }), saw(12)])
  assert.deepEqual(
    known(mind).map((k) => k.fall),
    [14],
  )
})

test('a later heat of a circuit keeps its strikes apart from an earlier one with the same number', async (t) => {
  const mind = await openMind(t)
  await learnAll(mind, [saw(12)])
  await learnAll({ ...mind, social: { ...mind.social, heat: 2 } }, [saw(12, { rider: ben })])
  assert.deepEqual(
    read(mind.handle, 'MATCH (s:Strike)-[:BY]->(r) RETURN s.heat AS heat, r.id AS by ORDER BY heat'),
    [
      { heat: 1, by: ana },
      { heat: 2, by: ben },
    ],
  )
  assert.equal((await ahead(mind))[0].why.heat, 1)
})

test('a strike with the number of one from an earlier heat goes to the trunk at its own place', async (t) => {
  const mind = await openMind(t)
  await learnAll(mind, [saw(12)])
  await learnAll({ ...mind, social: { ...mind.social, heat: 2 } }, [saw(12, { d: 700, rider: ben })])
  assert.deepEqual(
    read(
      mind.handle,
      'MATCH (s:Strike)-[:AT]->(p:Trunk) RETURN s.heat AS heat, s.seq AS seq, p.d AS d ORDER BY heat, d',
    ),
    [
      { heat: 1, seq: 12, d: 603.25 },
      { heat: 2, seq: 12, d: 700 },
    ],
  )
  assert.deepEqual(
    (await ahead(mind)).map((r) => [r.d, r.why.heat, r.why.rider]),
    [
      [603.25, 1, ana],
      [700, 2, ben],
    ],
  )
})

test('only trunks ahead, in reach, on this run and on this line are returned', async (t) => {
  const mind = await openMind(t)
  await learnAll(mind, [saw(1, { d: 549 }), saw(2, { d: 570 }), saw(3, { d: 750 }), saw(4, { d: 770 })])
  await learnAll({ ...mind, run: 1 }, [saw(5, { d: 600 })])
  await engine.call(mind.handle, recordStrike, {
    ...{ heat: 1, seq: 6, run: RUN, line: 0, d: 610, x: 0, key: 'fork', spot: 'fork', station: 61, lane: 11 },
    ...{ along: 3, across: 2, how: 'saw', sure: 1, mine: false, rider: ana, t: 1, fall: null, now: 1 },
  })
  assert.equal(n(mind, '(p:Trunk)'), 6)
  // Offsets on a fork are measured on another line, so the same figures are another trunk.
  await learnAll(mind, [saw(7, { d: 611, x: 0 })])
  assert.equal(n(mind, '(p:Trunk)'), 7)
  const at = async (where) => (await ahead(mind, where)).map((r) => r.d)
  assert.deepEqual(await at(), [570, 611, 750])
  assert.deepEqual(await at({ d: 611 }), [750])
  assert.deepEqual(await at({ line: 0 }), [610])
  assert.deepEqual(await at({ d: 800, to: 1000 }), [])
})

test('a seeded mind has an index on strike numbers and holds one trunk per key', async (t) => {
  const mind = await openMind(t)
  const indexes = read(mind.handle, 'SHOW INDEXES')
    .filter((r) => ['Trunk', 'Strike'].includes(r.labelsOrTypes?.[0]))
    .map((r) => [r.name, r.state, r.labelsOrTypes, r.properties, r.owningConstraint])
    .sort()
  assert.deepEqual(indexes, [
    ['strike_seq', 'ONLINE', ['Strike'], ['seq'], null],
    ['trunk_key', 'ONLINE', ['Trunk'], ['key'], 'trunk_key'],
  ])
  await learnAll(mind, [saw(12)])
  const [{ key }] = read(mind.handle, 'MATCH (p:Trunk) RETURN p.key AS key')
  assert.throws(() => read(mind.handle, 'CREATE (:Trunk {key: $key})', { key }), /trunk_key/)
  assert.equal(n(mind, '(p:Trunk)'), 1)
})

test('a strike no statement can describe is refused before it reaches the graph', async (t) => {
  const mind = await openMind(t)
  await assert.rejects(strike(engine, mind, { ...saw(1), how: 'guessed' }, 1), /unknown strike source/)
  await assert.rejects(strike(engine, mind, { ...saw(1), line: 0 }, 1), /piste/)
  assert.equal(n(mind, '(p:Trunk)'), 0)
  assert.equal(await strike(engine, null, saw(1), 1), null)
})

test('a turn whose only news is a strike has something to write', () => {
  assert.equal(hasWork(blank(1)), false)
  assert.equal(hasWork({ ...blank(1), strikes: [saw(12)] }), true)
  assert.equal(observations({ ...blank(1), strikes: [saw(12), mark(20)] }), 2)
  // Records made before a turn reports strikes have no such list.
  const { strikes, ...older } = blank(1)
  assert.equal(hasWork(older), false)
  assert.equal(observations(older), 0)
})

test('a record writes its strikes by either path and says which, and a failed one leaves nothing', async (t) => {
  const [whole, stepped] = [await openMind(t), await openMind(t)]
  const strikes = [saw(12), own(20, { d: 604.5, x: -1.5 }), mark(30, { d: 640 })]
  const first = { ...blank(50), strikes }
  const before = contents(whole)
  // The last statement of the record throws: no such parameter can be stored.
  const intent = { tactic: 'settle', target: { not: 'a value' }, lane: null, expiry: 1, reason: 'map' }
  const send = (records) =>
    recordTurn(engine, whole.handle, structuredClone({ mind: mindView(whole), records }))
  await assert.rejects(send([{ ...first, intent }]), /mind\.intends/)
  assert.deepEqual(contents(whole), before)
  assert.equal(whole.struck, undefined)

  // The next turn writes it whole, ahead of its own.
  const second = { ...blank(51), strikes: [mark(40, { d: 660 })] }
  const written = [
    { seq: 12, how: 'saw', fall: 14, d: 603.25 },
    { seq: 20, how: 'crashed', fall: 22, d: 603.25 },
    { seq: 30, how: 'mark', fall: null, d: 640 },
    { seq: 40, how: 'mark', fall: null, d: 660 },
  ]
  const done = await send([first, second])
  assert.deepEqual(done.strikes, written)
  assert.deepEqual(
    done.calls.map(([name]) => name),
    Array(4).fill('mind.recordStrike'),
  )
  assert.deepEqual(
    known(whole).map((k) => [k.seq, k.learned]),
    [
      [12, 50],
      [20, 50],
      [30, 50],
      [40, 51],
    ],
  )

  // The page's calls are their own transactions: what failed is taken up where it stopped.
  const left = structuredClone(first)
  let calls = 0
  const failing = { ...engine, call: (...args) => (++calls === 2 ? null : engine.call(...args)) }
  assert.equal(await applyRecord(failing, stepped, left), null)
  assert.deepEqual(
    left.strikes.map((s) => s.seq),
    [20, 30],
  )
  assert.ok(await applyRecord(engine, stepped, left))
  assert.equal(hasWork(left), false)
  assert.ok(await applyRecord(engine, stepped, structuredClone(second)))
  assert.deepEqual(stepped.struck, written)
  assert.deepEqual(contents(stepped), contents(whole))
})

test('the race worker takes a strike only in a record, and the wider read from a turn', async (t) => {
  const dispatch = raceHost(await mindEngine())
  const mind = await openMind(t)
  const steps = seedSteps(riders[0].persona, {
    ...{ lattice, lines, seed: 7, social: mind.social, rivals: mind.social.rivals },
  })
  const handle = await dispatch({ op: 'seed', steps: steps.map(([s, params]) => [s.name, params]) })
  t.after(() => dispatch({ op: 'free', handle }))
  const call = { op: 'call', handle, statement: 'mind.recordStrike', params: {} }
  await assert.rejects(dispatch(call), /Unknown race statement/)
  const records = [{ ...blank(50), strikes: [saw(12)] }]
  const done = await dispatch({ op: 'record', handle, mind: mindView(mind), records })
  assert.deepEqual(
    done.strikes.map((s) => s.seq),
    [12],
  )
  const params = { ...turnWindow(55, RUN, []), line: -1, d: 550, to: 750 }
  const [row] = await dispatch({ op: 'call', handle, statement: 'mind.turnAhead', params })
  assert.equal(row.trunks[0].why.rider, ana)
})

test('the seed runs the wider read once, so the first in a race is not the first', async () => {
  const ran = []
  const watched = {
    ...engine,
    transaction: (handle, fn) =>
      engine.transaction(handle, (tx) =>
        fn({ call: (statement, params) => (ran.push(statement.name), tx.call(statement, params)) }),
      ),
  }
  const mind = await createMind(watched, riders[0].persona, { lattice, lines, seed: 7 })
  await freeMind(engine, mind)
  assert.equal(ran.filter((name) => name === 'mind.turnAhead').length, 1)
  assert.ok(ran.indexOf('mind.turnAhead') > ran.indexOf('mind.indexPlan'))
})

test('the wider read agrees with mind.turn on every decision of a heat', async () => {
  let compared = 0
  let withTrunks = 0
  const both = {
    ...engine,
    async call(handle, statement, params, samples) {
      const out = await engine.call(handle, statement, params, samples)
      if (statement !== turn) return out
      const d = params.s * 10
      const [{ trunks, ...same }] = rows(handle, turnAhead, { ...params, line: -1, d, to: d + 200 })
      assert.deepEqual(same, out[0])
      compared++
      if (trunks.length) withTrunks++
      return out
    },
  }
  const { heat, field } = await mindHeat({
    engine: both,
    knows: 'none',
    async onOpen(field) {
      const trees = [saw(1, { d: 300 }), saw(2, { d: 900 }), saw(3, { d: 1500 })]
      for (const { mind } of field.minds()) {
        await learnAll(mind, trees, 0)
        // The riders' turns are not told, or they would send the wider read themselves.
        mind.struck = []
      }
    },
  })
  assert.ok(heat.done)
  assert.equal(field.stats.errors, 0)
  assert.ok(compared > 1000 && withTrunks > 100, `${compared} compared, ${withTrunks} with trunks`)
})

// The snow a rider meets in every way a price could move: a sighting, a crash and a disproof.
async function snow(call, mind, record) {
  const [a, b] = lattice.cells.filter((c) => c.lane < 9 && c.ice > 0.3)
  const at = (c) => ({ kind: 'ice', spot: c.key, station: c.station, lane: c.lane })
  if (record) {
    const it = { ...blank(5), saw: [{ ...at(a), conf: 0.9 }], crashes: [{ ...at(b), t: 5 }], absent: [] }
    const gone = { ...blank(6), absent: [at(a)] }
    const message = structuredClone({ mind: mindView(mind), records: [it, gone] })
    return (await recordTurn(engine, mind.handle, message)).calls.map(([name]) => name)
  }
  const names = []
  const watched = { ...engine, call: (h, s, p) => (names.push(s.name), call(h, s, p)) }
  assert.ok(await perceive(watched, mind, { seen: [] }, [{ ...at(a), conf: 0.9 }], 5, []))
  assert.ok(await crashed(watched, mind, { ...at(b), t: 5 }))
  assert.ok(await disprove(watched, mind, { ...at(a), t: 6 }))
  assert.ok(await observe(watched, mind, { ...at(b), conf: 0.2, t: 7, source: 'saw' }))
  return names
}

test('with reprices off the snow is recorded and no price moves, after a sighting, a crash or a disproof', async (t) => {
  const prices = (mind) =>
    read(
      mind.handle,
      'MATCH (a:MCell)-[e:MGLIDE]->(b:MCell) RETURN a.id AS a, b.id AS b, e.cost AS cost ORDER BY a, b',
    )
  for (const record of [true, false]) {
    const [on, off] = [true, false].map((reprices) => openMind(t, { map: true, scouting: 0, reprices }))
    const [priced, plain] = [await on, await off]
    const before = prices(plain)
    const names = await snow(engine.call, plain, record)
    assert.ok(names.includes('mind.sawSnow') && names.includes('mind.crashed'), names.join())
    assert.ok(names.includes('mind.absent'), names.join())
    for (const name of ['mind.recordSnow', 'map.reprice']) assert.ok(!names.includes(name), name)
    assert.deepEqual(prices(plain), before)
    // The default moves them, and both believe the same of the snow.
    const usual = await snow(engine.call, priced, record)
    assert.ok(usual.includes('map.reprice'))
    assert.equal(usual.includes('mind.recordSnow'), record)
    assert.notDeepEqual(prices(priced), before)
    assert.equal(plain.unpriced ?? null, null)
    if (!record) assert.deepEqual(await changedMind(engine, plain), await changedMind(engine, priced))
    const beliefs = (mind) =>
      read(
        mind.handle,
        'MATCH (b:Belief) RETURN b.key AS key, b.conf AS conf, b.source AS source, b.t AS t ORDER BY key',
      )
    assert.deepEqual(beliefs(plain), beliefs(priced))
  }
})

test('repriceMany succeeds at once with reprices off, and says null only for a mind it cannot price', async (t) => {
  const mind = await openMind(t, { map: true, reprices: false })
  const beliefs = [{ station: 60, lane: 4, kind: 'ice', conf: 1 }]
  const silent = { ...engine, call: () => assert.fail('no statement is due') }
  assert.equal(await repriceMany(silent, mind, beliefs), true)
  assert.equal(await repriceMany(silent, { ...mind, reprices: true, map: undefined }, beliefs), null)
  await freeMind(engine, mind)
  assert.equal(await repriceMany(silent, mind, beliefs), null)
})

test('a tip at the start gate is believed with reprices off, and prices nothing', async (t) => {
  const run = async (reprices) => {
    const names = []
    const watched = {
      ...engine,
      transaction: (handle, fn, options) =>
        engine.transaction(
          handle,
          (...both) =>
            fn(...both.map((tx) => tx && { call: (s, params) => (names.push(s.name), tx.call(s, params)) })),
          options,
        ),
    }
    const heat = new Heat(course, entries(2), { rules: '2', seed: 1 })
    const minds = []
    for (const [i, rider] of heat.riders.entries()) {
      const { id, name } = heat.riders[1 - i]
      const options = { lattice, lines, rivals: [{ id, name, respect: 0.9 }], seed: 1, scouting: i ? 0 : 1 }
      const mind = await createMind(engine, rider.persona, { ...options, map: true, reprices })
      t.after(() => freeMind(engine, mind))
      minds.push(mind)
    }
    const gate = startGate(watched, minds, heat)
    t.after(() => gate.close())
    for (let frame = 0; !gate.done; frame++) {
      assert.ok(frame < 100)
      await gate.frame()
    }
    return { names, tips: await engine.call(minds[1].handle, heard) }
  }
  const [on, off] = [await run(true), await run(false)]
  assert.ok(on.names.includes('map.reprice'))
  assert.ok(off.names.includes('mind.listen') && !off.names.includes('map.reprice'))
  assert.ok(off.tips.length > 0)
  assert.deepEqual(off.tips, on.tips)
})
