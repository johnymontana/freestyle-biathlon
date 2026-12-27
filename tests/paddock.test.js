import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { assertBudget, isWasmTrap, loadEngine, rows, run, withDb } from '../scripts/relate/engine.mjs'
import { makeCourse } from '../src/geo.js'
import { cast, TRAITS } from '../src/rivals/personas.js'
import { courseLattice } from '../src/relate/lattice.js'
import { createMind, freeMind, observe } from '../src/relate/mind.js'
import {
  ask,
  buildPaddock,
  claimKey,
  closePaddock,
  confirm,
  linkPaddock,
  openPaddock,
  opening,
  playerTips,
  publication,
  publish,
  publishTo,
  tipGroups,
} from '../src/relate/paddock.js'
import { publishClaims, publishFeelings, witness } from '../src/relate/statements/mind.js'
import * as p from '../src/relate/statements/paddock.js'
import { shortcuts } from '../src/relate/shortcut.js'
import { holders, TrappingDb, read } from './count.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const relate = await loadEngine()
const engine = createEngine({ ...relate, isWasmTrap, timeoutMs: 0 })
const runNumber = 13
const riders = ['a', 'b', 'c', 'you'].map((id) => ({
  id,
  name: id,
  player: id === 'you',
  crew: id === 'c' ? 'teal' : 'red',
  persona: cast[0],
  skill: 1,
}))
const spot = (station, lane = 4) => 'r13:s' + station + ':l' + lane
function claim(station, kind, conf, to = [], from = null) {
  return {
    kind,
    conf,
    t: station,
    station,
    lane: 4,
    spot: spot(station),
    to,
    from,
    source: from ? 'told' : 'saw',
  }
}
const data = [
  {
    id: 'a',
    shows: [{ id: 'c', respect: 0.2, grudge: 0.8, t: 1 }],
    claims: [
      claim(4, 'ice', 0.9, ['b']),
      claim(6, 'well', 0.8, ['b', 'you']),
      claim(7, 'ice', 0.9),
      claim(22, 'well', 1),
      { ...claim(24, 'ice', 0.9, ['b', 'you']), source: 'bluff' },
      { ...claim(26, 'ice', 0.9, ['b']), source: 'bluff' },
    ],
  },
  {
    id: 'b',
    shows: [{ id: 'c', respect: 0.1, grudge: 0.9, t: 2 }],
    claims: [
      claim(4, 'ice', 0.7, ['c'], 'a'),
      claim(6, 'well', 0.7, ['you']),
      claim(7, 'goodLine', 0.1, ['you']),
      claim(22, 'well', 0.1),
    ],
  },
  {
    id: 'c',
    shows: [],
    claims: [
      claim(4, 'ice', 0.1, [], 'b'),
      claim(6, 'well', 0.6),
      // Too unsure to be passed on, and cut off by the start.
      claim(8, 'ice', 0.5),
      { ...claim(9, 'ice', 0.9), offers: ['you', 'b'] },
      { ...claim(9, 'goodLine', 0.9), offers: ['you'] },
      { ...claim(10, 'well', 0.9), offers: ['b'] },
    ],
  },
]
const claims = data.flatMap((r) =>
  r.claims.map((c) => ({ ...c, id: r.id, key: claimKey(r.id, c.kind, c.spot) })),
)
const crews = new Map(riders.map((r) => [r.id, r.player ? null : r.crew]))
const shown = data.flatMap((r) => r.shows.map((f) => ({ ...f, owner: r.id })))
const windowed = ({ s, ahead }) => claims.filter((c) => c.station >= s && c.station < s + ahead)
const same = (a, b) => a.spot === b.spot && a.kind === b.kind
const expected = {
  disputed(params) {
    const ahead = windowed(params)
    return ahead
      .filter((c) => c.conf > 0.5)
      .flatMap((a) =>
        ahead
          .filter((b) => b.conf < 0.2 && same(a, b))
          .map((b) => ({ spot: a.spot, kind: a.kind, holder: a.id, doubter: b.id })),
      )
  },
  tipChain({ key }) {
    let c = claims.find((c) => c.key === key)
    const chain = []
    while (c) {
      chain.push(c.id)
      if (!c.from) return [{ origin: c.id, source: c.source, t: c.t, chain }]
      c = claims.find((o) => o.id === c.from && same(o, c))
    }
    return []
  },
  whoKnows() {
    const sure = claims.filter((c) => ['ice', 'well'].includes(c.kind) && c.conf > 0.5 && c.source !== 'told')
    const groups = Map.groupBy(sure, (c) => [c.id, c.kind, c.source].join())
    return [...groups.values()]
      .map((of) => ({ id: of[0].id, kind: of[0].kind, source: of[0].source, spots: of.map((c) => c.spot) }))
      .sort((a, b) => (a.id + a.kind + a.source < b.id + b.kind + b.source ? -1 : 1))
  },
  crewKnowledge({ crew }) {
    return claims
      .filter((c) => crews.get(c.id) === crew && c.to.length && c.to.every((id) => crews.get(id) === crew))
      .map(({ key }) => ({ key }))
      .sort((a, b) => (a.key < b.key ? -1 : 1))
  },
  feudTriangles({ g }) {
    return shown
      .filter((f) => f.grudge > g)
      .flatMap((a) =>
        shown
          .filter((b) => b.grudge > g && a.id === b.id && a.owner < b.owner)
          .map((b) => ({ a: a.owner, b: b.owner, target: a.id })),
      )
  },
  playerBlind(params) {
    const groups = Map.groupBy(windowed(params), (c) => c.kind + '@' + c.spot)
    return [...groups.values()]
      .filter((group) => group.length >= 3 && !group.some((c) => c.to.includes('you')))
      .map((group) => ({ spot: group[0].spot, kind: group[0].kind, n: group.length }))
  },
  playerTips() {
    const told = claims.filter((c) => c.to.includes('you') && ['ice', 'well'].includes(c.kind))
    return told
      .map(({ kind, spot, station, lane, id }) => ({ kind, spot, station, lane, teller: id }))
      .sort((a, b) => a.station - b.station)
  },
  unsaid() {
    const cut = claims.filter((c) => c.offers?.includes('you') && ['ice', 'well'].includes(c.kind))
    return cut.map(({ id, kind, spot }) => ({ id, kind, spot }))
  },
}

test('the public reads agree with the published rows, including doubts and the player without a crew', async (t) => {
  const graph = await openPaddock(engine, riders)
  t.after(() => closePaddock(engine, graph))
  for (const r of data.toReversed()) await publishTo(engine, graph, { id: r.id, run: runNumber }, r)
  await linkPaddock(engine, graph)
  const windows = [
    { s: 0, ahead: 20 },
    { s: 4, ahead: 2 },
    { s: 6, ahead: 16 },
    { s: 22, ahead: 1 },
  ]
  const cases = {
    disputed: windows,
    tipChain: [...claims.map(({ key }) => ({ key })), { key: 'unknown' }],
    whoKnows: [{}],
    crewKnowledge: [{ crew: 'red' }, { crew: 'teal' }],
    feudTriangles: [{ g: 0.7 }, { g: 0.8 }],
    playerBlind: windows,
    playerTips: [{}],
    unsaid: [{}],
  }
  assert.deepEqual(await playerTips(engine, graph), [
    { kind: 'well', spot: spot(6), station: 6, lane: 4, tellers: ['a', 'b'] },
    // Nothing in what the player reads before the race tells a bluff from the rest.
    { kind: 'ice', spot: spot(24), station: 24, lane: 4, tellers: ['a'] },
  ])
  // The spots in a row of whoKnows are in no order.
  const plain = (rows) => rows.map((r) => (r.spots ? { ...r, spots: r.spots.toSorted() } : r))
  for (const [name, inputs] of Object.entries(cases))
    for (const params of inputs)
      assert.deepEqual(
        plain(await ask(engine, graph, name, params)),
        plain(expected[name](params)),
        name + ' ' + JSON.stringify(params),
      )
  await assert.rejects(ask(engine, graph, 'constructor'), /unknown paddock/)
})

test('ice and a tree well at one spot are two tips to the player', async (t) => {
  const graph = await openPaddock(engine, riders)
  t.after(() => closePaddock(engine, graph))
  const claims = [claim(6, 'ice', 0.9, ['you']), claim(6, 'well', 0.8, ['you'])]
  await publishTo(engine, graph, { id: 'a', run: runNumber }, { shows: [], claims })
  const place = { spot: spot(6), station: 6, lane: 4, tellers: ['a'] }
  assert.deepEqual(await playerTips(engine, graph), [
    { kind: 'ice', ...place },
    { kind: 'well', ...place },
  ])
})

test('two listeners can repeat one source while an unpublished source stays missing', async (t) => {
  const graph = await openPaddock(engine, riders)
  t.after(() => closePaddock(engine, graph))
  const ice = (id) => claimKey(id, 'ice', spot(5))
  for (const id of ['b', 'c']) {
    await publishTo(
      engine,
      graph,
      { id, run: runNumber },
      {
        claims: [claim(5, 'ice', 0.6, [], 'a'), claim(6, 'well', 0.7, [], 'a')],
      },
    )
  }
  await publishTo(engine, graph, { id: 'a', run: runNumber }, { claims: [claim(5, 'ice', 1)] })
  assert.equal(tipGroups(graph.heard).length, 2)
  await linkPaddock(engine, graph)
  const idle = { transaction: () => assert.fail('no further links to write') }
  assert.equal(await linkPaddock(idle, graph), true)
  for (const id of ['b', 'c']) {
    const [origin] = await ask(engine, graph, 'tipChain', { key: ice(id) })
    assert.deepEqual(origin.chain, [id, 'a'])
    assert.deepEqual(await ask(engine, graph, 'tipChain', { key: claimKey(id, 'well', spot(6)) }), [])
  }
  assert.deepEqual(await ask(engine, graph, 'tipChain', { key: claimKey('a', 'well', spot(6)) }), [])
})

test('only typed claims about the current run leave the publication step', () => {
  const mind = { id: 'a', run: runNumber }
  const c = claim(5, 'ice', 1)
  for (const invalid of [
    { kind: 'Step' },
    { source: cast[0] },
    { spot: 'r4:s5:l4' },
    { conf: Infinity },
    { t: null },
    { lane: -1 },
  ]) {
    assert.throws(() => publication(mind, { claims: [{ ...c, ...invalid }] }), /invalid public claim/)
  }
  const { steps } = publication(mind, { claims: [{ ...c, source: 'bluff', persona: cast[0] }, c] })
  assert.equal(steps[0][1].claims.length, 1)
  assert.equal(steps[0][1].claims[0].source, 'bluff')
  assert.ok(!('persona' in steps[0][1].claims[0]))
})

test('offers only become public deliveries when acknowledged and reveal no pre-existing knowledge', async (t) => {
  const graph = await openPaddock(engine, riders)
  t.after(() => closePaddock(engine, graph))
  const ice = { ...claim(5, 'ice', 1), offers: ['b', 'c', 'you'] }
  await publishTo(engine, graph, { id: 'a', run: runNumber }, { claims: [ice] })
  assert.deepEqual(await holders(engine, graph, ice.spot), [['a', null]])
  const [offer] = await ask(engine, graph, 'offers', { from: 'a', to: 'b' })
  assert.deepEqual(offer, {
    key: 'ice@' + ice.spot,
    kind: 'ice',
    spot: ice.spot,
    station: 5,
    lane: 4,
    conf: 1,
    t: 5,
    source: 'saw',
  })
  await confirm(engine, graph, {
    from: 'a',
    to: 'b',
    facts: [{ ...offer, source: 'told', teller: 'a', conf: 0.6 }],
  })
  await confirm(engine, graph, { from: 'a', to: 'c', facts: [{ ...offer, source: 'saw', conf: 0.2 }] })
  assert.deepEqual(await holders(engine, graph, ice.spot), [
    ['a', 'b'],
    ['a', 'c'],
    ['b', null],
  ])
  assert.deepEqual(await ask(engine, graph, 'offers', { from: 'a', to: 'b' }), [])
  assert.deepEqual(await ask(engine, graph, 'tipChain', { key: claimKey('b', 'ice', ice.spot) }), [
    { origin: 'a', t: 5, source: 'saw', chain: ['b', 'a'] },
  ])
})

test('a failed engine or a cancelled countdown releases its copy without another write', async () => {
  const broken = createEngine({ RelateDb: TrappingDb, isWasmTrap })
  assert.equal(await openPaddock(null, riders), null)
  assert.equal(await openPaddock(broken, riders), null)
  const job = buildPaddock(engine, riders, [])
  const { value: copy } = await job.next()
  await job.return()
  assert.equal(copy.closed, true)
  assert.equal(await ask(engine, copy, 'disputed', { s: 0, ahead: 20 }), null)
  assert.equal(await publishTo(engine, copy, { id: 'a' }, data[0]), null)
  assert.equal(await closePaddock(engine, copy), null)
})

const course = makeCourse(grid, 'rising-wolf')
const lattice = courseLattice(course)
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
const field = cast.slice(0, 8)
const seed = (persona, scouting) =>
  createMind(engine, persona, {
    lattice,
    lines,
    seed: 23,
    scouting,
    rivals: field.filter((r) => r !== persona),
  })

test('only ice and wells on the signed shortcut strip can leave the piste in a publication', async (t) => {
  const mind = await seed(field[0], 0)
  t.after(() => freeMind(engine, mind))
  const fork = shortcuts(lattice).get(0)
  const cell = lattice.cells.find((c) => c.lane === fork.lane && c.ice === 1)
  const fact = (station, lane, kind = 'ice') => ({
    ...claim(station, kind, 1),
    lane,
    spot: spot(station, lane),
  })
  const outside = lattice.cells.find((c) => c.line === fork.i && !fork.lanes.includes(c.lane))
  const scenic = lattice.cells.find((c) => c.line !== -1 && c.line !== fork.i)
  for (const invalid of [
    fact(outside.station, outside.lane),
    fact(scenic.station, scenic.lane),
    fact(0, fork.lane),
    fact(cell.station, cell.lane, 'goodLine'),
    fact(cell.station, cell.lane, 'shortcut'),
    fact(lattice.meta.stations, 4),
  ]) {
    assert.throws(() => publication(mind, { claims: [invalid] }), /invalid public claim/)
  }
  const real = fact(cell.station, cell.lane)
  await observe(engine, mind, real)
  await observe(engine, mind, fact(outside.station, outside.lane))
  await observe(engine, mind, fact(scenic.station, scenic.lane))
  await observe(engine, mind, fact(cell.station, cell.lane, 'goodLine'))
  const { claims } = await publish(engine, mind)
  assert.deepEqual(
    claims.map((c) => c.spot),
    [cell.key],
  )
  const row = publication(mind, { claims }).steps[0][1].claims[0]
  assert.deepEqual(Object.keys(row).sort(), ['conf', 'key', 'kind', 'lane', 'source', 'spot', 'station', 't'])
})

test('a private plan, attributes and unexpressed feelings never leave a rider', async (t) => {
  const a = await seed(field[0], 0)
  t.after(() => freeMind(engine, a))
  const b = field[1]
  const c = field[2]
  await observe(engine, a, { ...claim(10, 'ice', 0.1), source: 'saw' })
  await observe(engine, a, { ...claim(11, 'ice', 0.1), source: 'scouted' })
  await observe(engine, a, { ...claim(12, 'well', 0.8), source: 'crashed' })
  await engine.call(a.handle, witness, {
    seen: [{ kind: 'shove', rider: a.id, other: b.id, seq: 1, t: 10, d: 120 }],
  })
  const output = await publish(engine, a)
  assert.deepEqual(
    output.claims.map((c) => c.spot),
    [spot(10), spot(12)],
  )
  assert.deepEqual(output.shows, [{ id: b.id, respect: 0.5, grudge: 0, t: 10 }])
  const graph = await openPaddock(engine, field)
  t.after(() => closePaddock(engine, graph))
  await publishTo(engine, graph, a, { ...output, feelings: [{ id: c.id, grudge: 1 }] })
  const labels = read(graph.handle, 'MATCH (n) RETURN DISTINCT labels(n)[0] AS name ORDER BY name')
  assert.deepEqual(
    labels.map((r) => r.name),
    ['Claim', 'Rider', 'Spot'],
  )
  const attrs = read(graph.handle, 'MATCH (n) RETURN properties(n) AS attrs')
  for (const { attrs: values } of attrs)
    for (const k of [...TRAITS, 'persona', 'trust', 'mate', 'grudge', 'respect'])
      assert.ok(!Object.hasOwn(values, k), k)
  assert.deepEqual(read(graph.handle, 'MATCH (a)-[:SHOWS]->(b) RETURN b.id AS id'), [{ id: b.id }])
})

test('open, each export, each load and the final link take separate frames and rebuild deterministically', async (t) => {
  const minds = await Promise.all(field.slice(0, 2).map((r) => seed(r)))
  t.after(() => Promise.all(minds.map((m) => freeMind(engine, m))))
  async function snapshot() {
    const job = buildPaddock(engine, field, minds)
    for (let frame = 0; frame < 1 + 2 * minds.length; frame++) {
      const { done, value } = await job.next()
      assert.equal(done, false)
      assert.equal(
        read(value.handle, 'MATCH (c:Claim) RETURN count(c) AS n')[0].n,
        40 * Math.floor(frame / 2),
      )
    }
    const { done, value } = await job.next()
    assert.equal(done, true)
    const all = read(value.handle, 'MATCH (c:Claim) RETURN properties(c) AS claim ORDER BY c.key')
    await closePaddock(engine, value)
    return all
  }
  const first = await snapshot()
  assert.equal(first.length, 80)
  assert.deepEqual(first, await snapshot())
})

// Run the same statements through the synchronous gateway to include parse,
// parameter marshalling and commit in the timing of a build.
function transaction(db, steps) {
  db.begin()
  for (const [s, params] of steps) run(db, s, params)
  db.commit()
}

test('eight Rising Wolf riders fit the publication, build, memory and read budgets', async (t) => {
  const minds = []
  t.after(() => Promise.all(minds.map((m) => freeMind(engine, m))))
  for (const persona of field) minds.push(await seed(persona))
  const samples = { samples: 5, warmup: 1 }
  const take = (mind) => {
    const db = mind.handle
    const claims = rows(db, publishClaims, { run: mind.run, lanes: 9, shortcuts: mind.shortcutSpots })
    const feelings = rows(db, publishFeelings)
    // One or two recipients per claim. Alternate the listeners in stable
    // order to exercise a representative number of SHARED_WITH links.
    claims.forEach((c, i) => (c.to = [feelings[i % 7].id, ...(i % 2 ? [feelings[(i + 1) % 7].id] : [])]))
    return publication(mind, { claims })
  }
  const open = () => {
    const db = new relate.RelateDb()
    transaction(db, opening(field))
    return db
  }
  const build = () => {
    const db = open()
    const heard = []
    const earlier = new Map()
    for (const mind of minds) {
      const { steps } = take(mind)
      for (const c of steps[0][1].claims) {
        const id = c.kind + '@' + c.spot
        if (earlier.has(id)) heard.push({ key: c.key, from: earlier.get(id) })
        else earlier.set(id, c.key)
      }
      transaction(db, steps)
    }
    const { stats } = run(db, p.linkHeard, { heard: tipGroups(heard) })
    assert.equal(stats.relationships_created, heard.length)
    return { db, heard }
  }
  const before = relate.memory.buffer.byteLength
  const { db, heard } = build()
  try {
    const growth = (relate.memory.buffer.byteLength - before) / 1048576
    t.diagnostic('Paddock growth ' + growth + ' MiB, ' + heard.length + ' linked tips')
    assert.ok(growth < 3, 'eight-rider paddock grew by ' + growth + ' MiB')
    const setup = assertBudget('paddock.open', () => open().free(), 6, samples)
    const publish = assertBudget('publish both reads', () => take(minds[0]), 15, samples)
    const { steps } = take(minds[0])
    const staged = open()
    let load, link
    try {
      load = assertBudget(
        'load one rider',
        () => {
          staged.begin()
          for (const [s, params] of steps) run(staged, s, params)
          staged.rollback()
        },
        20,
        samples,
      )
      link = assertBudget(
        'link tips',
        () => {
          db.begin()
          run(db, p.linkHeard, { heard: tipGroups(heard) })
          db.rollback()
        },
        5,
        samples,
      )
    } finally {
      staged.free()
    }
    const total = assertBudget('open and publish eight minds', () => build().db.free(), 180, {
      samples: 3,
      warmup: 1,
    })
    t.diagnostic(JSON.stringify({ setup, publish, load, link, total }))
    const [sample] = take(minds[0]).steps[0][1].claims
    const params = {
      s: sample.station,
      ahead: 20,
      key: heard[0].key,
      crew: field[0].crew,
      g: 0.5,
      from: field[0].id,
      to: field[1].id,
    }
    for (const statement of Object.values(p.reads)) {
      const ms = assertBudget(statement.name, () => rows(db, statement, params), statement.budgetMs, {
        samples: 20,
        warmup: 3,
      })
      t.diagnostic(statement.name + ' median ' + ms.toFixed(3) + ' ms')
    }
  } finally {
    db.free()
  }
})

test('paddock loads accept 500 rows in one call', () => {
  const list = Array.from({ length: 500 }, (_, i) => ({
    id: 'r' + i,
    name: 'Rider ' + i,
    crew: 'a',
    player: false,
  }))
  const claims = list.map(({ id }, i) => ({
    ...claim(i, 'ice', 0.9),
    key: claimKey('r0', 'ice', spot(i)),
    to: [id],
    offers: [id],
  }))
  const shows = list.map(({ id }) => ({ id, respect: 0.8, grudge: 0.2, t: 1 }))
  withDb(new relate.RelateDb(), (db) => {
    for (const s of p.schema) run(db, s)
    for (const [s, params] of [
      [p.loadRiders, { riders: list }],
      [p.loadClaims, { rider: 'r0', run: runNumber, claims }],
      [p.loadShared, { claims }],
      [p.loadOffers, { claims }],
      [p.loadShows, { rider: 'r0', shows }],
    ]) {
      const time = assertBudget(
        s.name + ' 500 rows',
        () => {
          db.begin()
          run(db, s, params)
          db.rollback()
        },
        100,
        { samples: 3, warmup: 1 },
      )
      assert.ok(time > 0)
      const { stats } = run(db, s, params)
      assert.ok((stats.nodes_created || stats.relationships_created) >= 500, s.name)
    }
  })
})
