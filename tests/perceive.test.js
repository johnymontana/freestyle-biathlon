// Race-situation perception (#202).
import assert from 'node:assert/strict'
import test from 'node:test'
import { Heat } from '../src/heat.js'
import { VIEW, WITNESSED, perceive, strikeOf } from '../src/rivals/perceive.js'
import * as catalog from '../src/relate/statements/mind.js'
import { read } from './count.js'
import { course, dt, engine, entries, lattice, lines, mindHeat } from './minds.js'

const { createMind, freeMind, perceive: perceiveMind, decide } = await import('../src/relate/mind.js')
const standIn = await import('../scripts/relate/stand-in.mjs')

// A fixture heat of six riders placed by hand on Rising Wolf, all skiing on the piste.
function fixture() {
  const heat = new Heat(course, entries(6), { seed: 1, rules: '2' })
  const place = [
    // [d, lateral, speed]
    [1000, 0, 20],
    [1030, 1, 18], // 30 m ahead, in tow range of nothing (too far)
    [1008, 0.4, 19], // 8 m ahead and 0.4 across: a tow on offer
    [990, -2, 22], // 10 m behind, closing
    [1075, 3, 20], // 75 m ahead: in view
    [880, 0, 25], // 120 m behind: out of view
  ]
  heat.riders.forEach((r, i) => {
    const [d, lateral, speed] = place[i]
    Object.assign(r.race, {
      phase: 'ski',
      d,
      x: lateral,
      speed,
      boost: 40 + i,
      balance: 1,
      streak: i,
      line: null,
      next: 1,
    })
  })
  return heat
}

test('a rider perceives its place, gaps and the riders in view at a given frame', () => {
  const heat = fixture()
  const [me, ...others] = heat.riders
  const got = perceive(me, heat)
  assert.deepEqual(got.situation, {
    place: 4,
    // 8 m to the nearest rider ahead and 10 m to the nearest behind, at 20 m/s.
    gapAhead: 0.4,
    gapBehind: 0.5,
    boost: 40,
    balance: 1,
    chain: 0,
    toRange: 1227 - 1000,
    toFinish: Math.round((course.length - 1000) * 1000) / 1000,
    tow: 0,
    penalties: 0,
    view: VIEW.ahead + VIEW.behind,
  })
  // Nearest first, at most four, the rider 120 m back left out.
  assert.deepEqual(got.near, [
    { id: others[1].id, along: 8, across: 0.4, closing: 1, tow: true },
    { id: others[2].id, along: -10, across: -2, closing: 2, tow: false },
    { id: others[0].id, along: 30, across: 1, closing: 2, tow: false },
    { id: others[3].id, along: 75, across: 3, closing: 0, tow: false },
  ])
  // A look back further, as the look-back tactic gives, takes in the rider 120 m behind; four
  // still means four.
  assert.equal(perceive(me, heat, { behind: 130 }).near.length, VIEW.near)
  // A rider on another line, or not skiing, is out of view.
  others[1].race.line = course.glades[0]
  others[2].race.phase = 'range'
  assert.deepEqual(
    perceive(me, heat).near.map((n) => n.id),
    [others[0].id, others[3].id],
  )
})

test('a rider witnesses events in its view since its last turn, not a shove 200 m ahead', () => {
  const heat = fixture()
  const me = heat.riders[0]
  const log = (kind, d, extra = {}) =>
    heat.events.push({ seq: heat.events.length, t: 30, rider: 'x', kind, d, x: 0, line: -1, ax: 0, ...extra })
  log('shove', 1200, { actor: 'x', victim: 'y' })
  log('shove', 1010, { actor: 'x', victim: 'y' })
  log('overtake', 995, { passed: 'z' })
  log('fall', 975)
  log('gate', 1005)
  log('miss', 1001)
  // A strike in view is told in `strikes` alone.
  log('tree', 1003)
  const got = perceive(me, heat)
  assert.deepEqual(
    got.seen.map((e) => [e.kind, e.other]),
    [
      ['shove', 'y'],
      ['overtake', 'z'],
      ['miss', null],
    ],
  )
  assert.ok(got.seen.every((e) => WITNESSED.includes(e.kind)))
  assert.deepEqual(WITNESSED, ['shove', 'knockdown', 'fall', 'overtake', 'miss'])
  // The next turn sees only what is new.
  assert.equal(got.next, heat.events.length)
  // A knockdown is logged on the rider knocked down; the other rider is the one who shoved.
  log('knockdown', 1020, { rider: 'w', actor: 'x', victim: 'w' })
  assert.deepEqual(
    perceive(me, heat, { since: got.next }).seen.map((e) => [e.kind, e.rider, e.other]),
    [['knockdown', 'w', 'x']],
  )
})

// The places of a rider that has not moved since the heat began.
const stoodAt = ({ race }) => [{ to: Infinity, d: race.d, line: race.line ? race.line.i : -1 }]

// The fixture heat with a log to write struck trees in, and what its first rider, at 1,000 m, is told of
// them. A strike lies 1.2346 m across, and events come a second apart.
function struck() {
  const heat = fixture()
  const [me, other, third] = heat.riders
  const log = (kind, rider, d, extra = {}) => {
    const seq = heat.events.length
    heat.events.push({
      seq,
      t: seq + 0.12345,
      rider: rider.id,
      kind,
      d,
      x: 0,
      line: -1,
      ax: 1.23456,
      ...extra,
    })
    return seq
  }
  const tree = (rider, d, extra) => log('tree', rider, d, extra)
  const fall = (rider, d, extra) => log('fall', rider, d, { cause: 'tree', ...extra })
  const look = (options) => perceive(me, heat, { places: stoodAt(me), ...options }).strikes
  return { heat, me, other, third, tree, fall, look }
}
const strikes = { teach: 'strikes' }

test('a rider is told of the trunk it struck, wherever it slid to', () => {
  const { me, tree, fall, look } = struck()
  tree(me, 900.00049)
  assert.deepEqual(look(), [])
  const crashed = {
    seq: 0,
    how: 'crashed',
    mine: true,
    rider: me.id,
    line: -1,
    d: 900,
    x: 1.235,
    t: 0.123,
    fall: null,
  }
  assert.deepEqual(look(strikes), [crashed])
  fall(me, 930)
  assert.deepEqual(look(), [{ ...crashed, fall: 1 }])
  assert.deepEqual(look(strikes), [{ ...crashed, fall: 1 }])
  // Only what is new since the last look.
  assert.deepEqual(look({ since: 2, ...strikes }), [])
})

test('a rider is told of a strike in its view and of none outside it', () => {
  const { me, other, tree, look } = struck()
  const last = (d, extra) => {
    const since = tree(other, d, extra)
    return look({ since, ...strikes }).map((s) => [s.seq - since, s.how, s.mine, s.rider, s.d, s.fall])
  }
  const saw = (d) => [[0, 'saw', false, other.id, d, null]]
  assert.deepEqual(last(1080), saw(1080))
  assert.deepEqual(last(980), saw(980))
  assert.deepEqual(last(1081), [])
  assert.deepEqual(last(979), [])
  assert.deepEqual(last(1010, { line: 0 }), [])
  // On a fork it sees neither the piste nor, for now, a trunk struck on the fork.
  me.race.line = course.glades[0]
  assert.deepEqual(last(1010), [])
  assert.deepEqual(last(1010, { line: 0 }), [])
})

test('a strike in the air is told with the fall that follows on landing', () => {
  const { me, other, third, tree, fall, look } = struck()
  tree(other, 1050)
  // Another rider's strike in between is not the one.
  tree(third, 1052)
  assert.deepEqual(look(), [])
  assert.deepEqual(
    look(strikes).map((s) => [s.seq, s.fall]),
    [
      [0, null],
      [1, null],
    ],
  )
  fall(other, 1072)
  const saw = {
    seq: 0,
    how: 'saw',
    mine: false,
    rider: other.id,
    line: -1,
    d: 1050,
    x: 1.235,
    t: 0.123,
    fall: 2,
  }
  assert.deepEqual(look({ since: 2 }), [saw])
  // The strike was told before. It is told again with its fall.
  assert.deepEqual(look({ since: 2, ...strikes }), [saw])
  // In one look, both events make one strike, in the order the strikes came.
  assert.deepEqual(
    look(strikes).map((s) => [s.seq, s.fall]),
    [
      [0, 2],
      [1, null],
    ],
  )
  // A strike in view whose fall was out of view has no fall as far as the rider knows.
  me.race.d = 980
  assert.deepEqual(look(), [])
  assert.deepEqual(
    look(strikes).map((s) => [s.seq, s.fall]),
    [
      [0, null],
      [1, null],
    ],
  )
})

test('a fall in view tells of a strike that was not', () => {
  const { me, other, tree, fall, look } = struck()
  tree(other, 978)
  fall(other, 990)
  for (const options of [{}, strikes])
    assert.deepEqual(
      look(options).map((s) => [s.how, s.d, s.fall]),
      [['saw', 978, 1]],
    )
  // Not a fall out of view, a fall of another cause, or a strike on a fork.
  tree(other, 1081)
  fall(other, 1090)
  tree(other, 1100)
  fall(other, 1040, { cause: 'balance' })
  tree(other, 1010, { line: 0 })
  fall(other, 1030)
  assert.deepEqual(look({ since: 2 }), [])
  // Nor the rider's own on a fork.
  tree(me, 1000, { line: 0 })
  fall(me, 1000, { line: 0 })
  assert.deepEqual(look({ since: 8 }), [])
})

test('a mark is seen ahead on the rider’s own snow, and says neither who nor when', () => {
  const { heat, me, other, tree, fall, look } = struck()
  tree(other, 1079)
  const marks = { marks: true, since: 1 }
  assert.deepEqual(look({ ...marks, ...strikes, since: 1 }), [
    { seq: 0, how: 'mark', mine: false, rider: null, line: -1, d: 1079, x: 1.235, t: null, fall: null },
  ])
  // Without a fall it teaches only when strikes do.
  assert.deepEqual(look(marks), [])
  fall(other, 1095)
  const since = heat.events.length
  const seen = (options) => look({ marks: true, since, ...options }).map((s) => [s.seq, s.how, s.fall])
  assert.deepEqual(seen(), [[0, 'mark', null]])
  assert.deepEqual(look({ since }), [])
  // 81 m off, and behind, there is none. At 0 and 80 m there is.
  for (const [d, n] of [
    [998, 0],
    [999, 1],
    [1079, 1],
    [1079.1, 0],
  ]) {
    me.race.d = d
    assert.equal(seen().length, n, `from ${d} m`)
  }
  me.race.d = 1000
  // None from a fork, and none of a strike on one.
  me.race.line = course.glades[0]
  assert.deepEqual(seen(), [])
  me.race.line = null
  tree(other, 1010, { line: 0 })
  fall(other, 1010, { line: 0 })
  assert.deepEqual(seen(), [[0, 'mark', null]])
  // Its own old strike is a mark like any other. In the look that also saw or made a strike, it is that.
  const mine = tree(me, 1020)
  fall(me, 1020)
  assert.deepEqual(look({ marks: true, since: heat.events.length })[1], {
    ...{ seq: mine, how: 'mark', mine: false, rider: null, line: -1 },
    ...{ d: 1020, x: 1.235, t: null, fall: null },
  })
  assert.deepEqual(seen({ since: mine }), [
    [0, 'mark', null],
    [mine, 'crashed', mine + 1],
  ])
  const theirs = tree(other, 1030)
  fall(other, 1030)
  assert.deepEqual(seen({ since: theirs }).at(-1), [theirs, 'saw', theirs + 1])
})

test('a rider down at a tree in view ahead tells of its strike, until it is up', () => {
  const { heat, me, other, third, tree, fall, look } = struck()
  // An older fall of its own, a later one of another rider, and a trunk it slid into since are not what
  // it lies there from. All of them are in view.
  tree(other, 1060)
  fall(other, 1062)
  const strike = tree(other, 1070)
  fall(other, 1075)
  const theirs = tree(third, 1072)
  fall(third, 1076)
  const later = tree(other, 1078)
  const since = heat.events.length
  const lie = (over = {}) => {
    Object.assign(other.race, { d: 1079, line: null, down: { cause: 'tree', t: 1 } }, over)
    return look({ since, down: true })
  }
  const saw = {
    seq: strike,
    how: 'saw',
    mine: false,
    rider: other.id,
    line: -1,
    d: 1070,
    x: 1.235,
    t: 2.123,
    fall: strike + 1,
  }
  assert.deepEqual(lie(), [saw])
  assert.deepEqual(look({ since }), [])
  assert.deepEqual(look({ since, down: true, ...strikes }), [saw])
  // Surer than the mark at the same place, which is all that is left of the other strikes.
  assert.deepEqual(
    look({ since, down: true, marks: true, ...strikes }).map((s) => [s.seq, s.how]),
    [
      [0, 'mark'],
      [strike, 'saw'],
      [theirs, 'mark'],
      [later, 'mark'],
    ],
  )
  assert.equal(lie({ d: 1000 }).length, 1)
  assert.equal(lie({ d: 1080 }).length, 1)
  assert.deepEqual(lie({ d: 1081 }), [])
  assert.deepEqual(lie({ d: 999 }), [])
  assert.deepEqual(lie({ line: course.glades[0] }), [])
  assert.deepEqual(lie({ down: { cause: 'balance', t: 1 } }), [])
  assert.deepEqual(lie({ down: null }), [])
  // From a fork a rider does not see one lying on the piste, nor does a rider see itself.
  lie()
  me.race.line = course.glades[0]
  assert.deepEqual(look({ since, down: true }), [])
  me.race.line = null
  other.race.down = null
  me.race.down = { cause: 'tree', t: 1 }
  tree(me, 1000)
  fall(me, 1000)
  assert.deepEqual(look({ since: heat.events.length, down: true }), [])
})

test('down reads nothing of a rider that is out of view', () => {
  const { heat, me, look } = struck()
  heat.riders.slice(1).forEach((r, i) => {
    r.race.d = [1081, 999, 1010, 1300, 500][i]
    if (i === 2) r.race.line = course.glades[0]
    Object.defineProperty(r.race, 'down', { get: () => assert.fail(r.id + ' is out of view') })
  })
  assert.deepEqual(look({ down: true }), [])
  me.race.d = 1005
  assert.throws(() => look({ down: true }), /out of view/)
})

const LEVELS = [
  {},
  { teach: 'strikes' },
  { down: true },
  { marks: true },
  { teach: 'strikes', down: true, marks: true },
]

test('no option changes anything else a rider perceives, and the same look twice is the same', () => {
  const heat = new Heat(course, entries(), { seed: 4, rules: '2' })
  const since = new Map()
  const told = LEVELS.map(() => 0)
  while (!heat.done && heat.clock < 900) {
    heat.update(dt, new Set(), 0)
    if (heat.ticks % 12) continue
    for (const rider of heat.riders) {
      if (rider.race.phase !== 'ski') continue
      const from = since.get(rider) ?? 0
      const places = stoodAt(rider)
      const { strikes: usual, ...plain } = perceive(rider, heat, { since: from, places })
      assert.deepEqual(Object.keys(plain), ['situation', 'near', 'seen', 'next'])
      LEVELS.forEach((options, i) => {
        const { strikes: some, ...rest } = perceive(rider, heat, { since: from, places, ...options })
        assert.deepEqual(rest, plain)
        assert.deepEqual(perceive(rider, heat, { since: from, places, ...options }).strikes, some)
        // Each option adds: what the usual look tells is told under every one.
        for (const s of usual)
          assert.deepEqual(
            some.find((o) => o.seq === s.seq),
            s,
          )
        told[i] += some.length
      })
      since.set(rider, plain.next)
    }
  }
  assert.ok(heat.done)
  assert.ok(
    told.every((n, i) => (i ? n > told[0] : n > 0)),
    told.join(),
  )
})

test('over a heat a rider is told of the strikes the stand-in teaches it, from the same source', async () => {
  assert.equal(standIn.strikeOf, strikeOf)
  const kinds = []
  for (const teach of standIn.TEACH)
    for (const knows of ['saw', 'marks'])
      kinds.push({ teach, knows, marks: knows === 'marks', told: new Map() })
  // The heat is raced on the usual level. The others learn beside it and steer nobody.
  const trunks = (heat) => {
    for (const kind of kinds) kind.memory = standIn.trunkMemory(heat, kind)
    return {
      // Called in the tick of the look, so the heat is as the rider saw it.
      observe(rider, witnessed) {
        for (const { teach, marks, memory, told } of kinds) {
          const got = perceive(rider, heat, { since: witnessed.from, places: witnessed.places, teach, marks })
          assert.equal(got.next, witnessed.to)
          assert.deepEqual(got.seen, witnessed.seen)
          for (const { seq, how } of got.strikes) {
            const key = rider.id + '@' + seq
            told.set(key, [...(told.get(key) ?? []), how])
          }
          memory.observe(rider, witnessed)
        }
      },
      rows: (rider, at) => kinds.map(({ memory }) => memory.rows(rider, at))[0],
    }
  }
  await mindHeat({ trunks, routes: false, hazards: false, veto: false })
  const surest = (hows) => standIn.SOURCES.find((s) => hows.includes(s))
  for (const { teach, knows, memory, told } of kinds) {
    const name = `${knows} ${teach}`
    const rows = memory.learned()
    const keys = (r) => [...r.strikes].map((seq) => r.knower + '@' + seq)
    assert.deepEqual([...told.keys()].sort(), rows.flatMap(keys).sort(), name)
    for (const r of rows) assert.equal(surest(keys(r).flatMap((k) => told.get(k))), r.source, name)
    assert.ok(rows.some((r) => r.source === 'saw') && rows.some((r) => r.source === 'crashed'), name)
  }
})

test('perception reaches the mind: the situation, four NEAR riders replaced each turn and the newest 32 Seen', async () => {
  const heat = fixture()
  const me = heat.riders[0]
  const p = { ...me.persona, id: me.id, name: me.name }
  const rivals = heat.riders.slice(1).map((r) => ({ id: r.id, name: r.name, grudge: 0.7 }))
  const mind = await createMind(engine, p, { lattice, lines, rivals, seed: 9 })
  mind.handle.setStatementTimeout(0)
  try {
    const first = perceive(me, heat)
    assert.ok(await perceiveMind(engine, mind, first, [], 30))
    const near = () =>
      read(
        mind.handle,
        'MATCH (:Self)-[n:NEAR]->(r:Rival) RETURN r.id AS id, n.along AS along, n.across AS across, n.closing AS closing, n.tow AS tow ORDER BY id',
      )
    const byId = (a, b) => (a.id < b.id ? -1 : 1)
    assert.deepEqual(near(), first.near.toSorted(byId))
    // The decision row carries the situation and the riders in view with feelings about each.
    const row = await decide(engine, mind, { station: 100, run: 13, near: [] })
    assert.equal(row.situation.place, 4)
    assert.equal(row.near.length, 4)
    assert.ok(row.near.every((n) => n.grudge === 0.7))
    // One gap changes, the other links stay intact even when the order flips.
    // A missed write cannot become the baseline for the next perception.
    const shifted = { ...first, near: first.near.toReversed().map((n) => ({ ...n })) }
    shifted.near[0].along += 1
    assert.equal(await perceiveMind({ call: () => null }, mind, shifted, [], 30.2), null)
    const capture = {
      call(db, statement, params) {
        assert.equal(statement, catalog.refreshNear)
        assert.deepEqual(
          params.changes,
          Object.fromEntries(shifted.near.map(({ id, along }, i) => [id, i === 0 ? { along } : {}])),
        )
        return engine.call(db, statement, params)
      },
    }
    assert.ok(await perceiveMind(capture, mind, shifted, [], 30.4))
    assert.deepEqual(near(), shifted.near.toSorted(byId))
    const unchanged = {
      call(db, statement, params) {
        assert.equal(statement, catalog.situation)
        assert.deepEqual(params, { s: {}, t: 30.6 })
        return engine.call(db, statement, params)
      },
    }
    assert.ok(await perceiveMind(unchanged, mind, shifted, [], 30.6))
    assert.deepEqual(near(), shifted.near.toSorted(byId))
    // One rider leaves, another arrives, and all four attributes of a
    // retained link change. No duplicate or stale link can remain.
    Object.assign(heat.riders[1].race, { d: 1007, x: 0.2, speed: 17 })
    heat.riders[5].race.d = 1017
    heat.riders[2].race.phase = 'range'
    const next = perceive(me, heat)
    assert.ok(await perceiveMind(engine, mind, next, [], 31))
    assert.deepEqual(near(), next.near.toSorted(byId))
    // The first empty turn clears NEAR. On the next one, keep the complete
    // snapshot while sending only changed fields to the engine.
    for (const other of heat.riders.slice(1)) other.race.phase = 'range'
    const writes = []
    const traced = {
      call(handle, statement, params) {
        writes.push({ statement, params })
        return engine.call(handle, statement, params)
      },
    }
    assert.ok(await perceiveMind(traced, mind, perceive(me, heat), [], 31.2))
    assert.deepEqual(near(), [])
    assert.equal(writes[0].statement, catalog.perceive)
    me.race.boost = 52
    const alone = perceive(me, heat)
    // A missed write must leave this field pending for the next turn.
    assert.equal(await perceiveMind({ call: () => null }, mind, alone, [], 31.4), null)
    assert.ok(await perceiveMind(traced, mind, alone, [], 31.6))
    assert.equal(writes[1].statement, catalog.situation)
    assert.deepEqual(writes[1].params.s, { boost: 52 })
    const fresh = await decide(engine, mind, { station: 100, run: 13, near: [] })
    assert.equal(fresh.situation.boost, 52)
    assert.equal(fresh.situation.place, alone.situation.place)
    assert.equal(fresh.situation.t, 31.6)
    assert.deepEqual(fresh.near, [])
    // Forty witnessed events leave the newest 32.
    const seen = Array.from({ length: 40 }, (_, k) => ({
      seq: k,
      kind: 'overtake',
      rider: 'a',
      other: 'b',
      d: 1000,
      t: k,
    }))
    assert.ok(await perceiveMind(engine, mind, { ...first, seen }, [], 32))
    assert.equal(near().length, 4)
    const kept = read(mind.handle, 'MATCH (s:Seen) RETURN s.seq AS seq ORDER BY seq').map((r) => r.seq)
    assert.deepEqual(
      kept,
      Array.from({ length: 32 }, (_, k) => k + 8),
    )
    // What the rider saw of the snow is a belief from sight.
    const spot = lattice.cells.find((c) => c.station === 100 && c.lane === 4 && c.line === -1)
    await perceiveMind(
      engine,
      mind,
      { ...first, seen: [] },
      [{ kind: 'well', spot: spot.key, station: 100, lane: 4, conf: 0.6 }],
      33,
    )
    assert.deepEqual(
      read(
        mind.handle,
        'MATCH (b:Belief)-[:ABOUT]->(s:Spot) WHERE s.key = $k AND b.kind = $kind RETURN b.source AS source',
        {
          k: spot.key,
          kind: 'well',
        },
      ),
      [{ source: 'saw' }],
    )
    assert.equal(catalog.perceive.kind, 'write')
  } finally {
    await freeMind(engine, mind)
  }
})
