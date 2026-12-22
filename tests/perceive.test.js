// Race-situation perception (#202).
import assert from 'node:assert/strict'
import test from 'node:test'
import { Heat } from '../src/heat.js'
import { VIEW, WITNESSED, perceive } from '../src/rivals/perceive.js'
import * as catalog from '../src/relate/statements/mind.js'
import { read } from './count.js'
import { course, engine, entries, lattice, lines } from './minds.js'

const { createMind, freeMind, perceive: perceiveMind, decide } = await import('../src/relate/mind.js')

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
  // The next turn sees only what is new.
  assert.equal(got.next, heat.events.length)
  // A knockdown is logged on the rider knocked down; the other rider is the one who shoved.
  log('knockdown', 1020, { rider: 'w', actor: 'x', victim: 'w' })
  assert.deepEqual(
    perceive(me, heat, { since: got.next }).seen.map((e) => [e.kind, e.rider, e.other]),
    [['knockdown', 'w', 'x']],
  )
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
