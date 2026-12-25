// A rider decides to go round a tree it learned was struck, from its own graph: what a turn perceived
// is written with its record, and the rider's next turn reads it back and acts on it.
import assert from 'node:assert/strict'
import test from 'node:test'
import { rows } from '../scripts/relate/engine.mjs'
import { heatSetup } from '../scripts/relate/heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { trunkMemory } from '../scripts/relate/stand-in.mjs'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { stationAt } from '../src/relate/lattice.js'
import { turnWindow } from '../src/relate/mind.js'
import { HORIZON } from '../src/relate/think.js'
import { read } from './count.js'
import { grid } from './grid.js'
import { course, dt, engine, entries, finishes, lattice, lines } from './minds.js'
import { PRESENT } from './present-mind.js'

const { KNOWS, LAG, TEACH, openMinds, tapedMinds } = await import('../src/relate/minds.js')

const worker = await mindEngine({ worker: true })
const mm = (v) => Math.round(v * 1000) / 1000
const RUN = lattice.meta.run

// Three riders of a real field, stood where a test wants them: the watcher, 60 m behind one that will
// strike a tree, and a third far below both. Nobody moves unless the test moves it.
// spoil(call) may give a call { rider, name, params or records } another answer: null, rows, or an
// Error to throw. `sent` lists every call of a turn. wait: the seconds between two rounds, for a rate at
// which a rider thinks less often.
async function stage(t, { db = worker, spoil = () => {}, trunks, wait = 0.25, ...options } = {}) {
  const heat = new Heat(course, entries(3), { seed: 4, rules: '2' })
  const [watcher, striker, other] = heat.riders
  const sent = []
  let field = null
  const answer = (handle, call) => {
    if (!field) return undefined
    call.rider = field.minds().find(({ mind }) => mind.handle === handle)?.id
    sent.push(call)
    const given = spoil(call)
    if (given instanceof Error) throw given
    return given
  }
  const traced = {
    ...db,
    async call(handle, statement, params, samples) {
      const given = answer(handle, { name: statement.name, params })
      return given === undefined ? db.call(handle, statement, params, samples) : given
    },
    ...(db.record && {
      async record(handle, message, samples) {
        const given = answer(handle, { name: 'mind.record', records: structuredClone(message.records) })
        return given === undefined ? db.record(handle, message, samples) : given
      },
    }),
  }
  const source = trunks?.(heat)
  field = await openMinds(traced, heat, { lines, lattice, budgetMs: Infinity, trunks: source, ...options })
  t.after(() => field.close())
  const place = (rider, d) => Object.assign(rider.race, { phase: 'ski', d })
  place(watcher, 400)
  place(striker, 460)
  place(other, 620)
  // One turn of every rider, and the tick on which it takes effect. -> what those turns sent.
  async function round() {
    const from = sent.length
    const { turns } = field.stats
    for (let i = 0; field.stats.turns < turns + heat.riders.length; i++) {
      assert.ok(i < 50, 'no rider thinks')
      field.frame()
      await field.settle()
    }
    heat.clock += wait
    heat.ticks += LAG
    for (const r of heat.riders) field.due(r, heat)
    return sent.slice(from)
  }
  const by = (calls, rider) => calls.filter((c) => c.rider === rider.id)
  const strikesIn = (calls) =>
    calls.flatMap((c) => c.records ?? []).flatMap((r) => r.strikes.map((s) => ({ ...s, now: r.t })))
  const reads = (calls) => calls.filter((c) => c.name === 'mind.turn' || c.name === 'mind.turnAhead')
  await round()
  return {
    ...{ heat, field, watcher, striker, other, sent, place, round },
    // What the watcher's turn of the next round read, the strikes it recorded and the holds it has after.
    async look() {
      const calls = by(await round(), watcher)
      const [turn, ...more] = reads(calls)
      assert.deepEqual(more, [])
      const holds = field.holds(watcher) ?? []
      return { read: turn.name, params: turn.params, strikes: strikesIn(calls), holds, calls }
    },
    strike: (rider = striker) => (heat.log(rider, 'tree', ''), heat.events.at(-1)),
    fall(rider = striker) {
      heat.log(rider, 'fall', '', { cause: 'tree' })
      rider.race.down = { cause: 'tree', t: 0, recovery: 9, side: 1 }
      return heat.events.at(-1)
    },
    graph: (rider = watcher) => field.minds().find(({ id }) => id === rider.id).mind.handle,
  }
}
const trunksIn = (handle) => read(handle, 'MATCH (p:Trunk) RETURN count(p) AS n')[0].n

test('a strike seen on one turn is written with it, and read back and acted on from the next', async (t) => {
  const s = await stage(t)
  const { heat, watcher, striker } = s
  const narrow = turnWindow(stationAt(400, lattice.meta.stations), RUN, [striker.id])
  // Nothing known: the read of a mind without trees.
  const before = await s.look()
  assert.deepEqual([before.read, before.params], ['mind.turn', narrow])
  assert.deepEqual([before.strikes, before.holds], [[], []])

  const tree = s.strike()
  const perceived = await s.look()
  assert.deepEqual([perceived.read, perceived.params], ['mind.turn', narrow])
  assert.deepEqual(perceived.holds, [])
  const told = { how: 'saw', mine: false, rider: striker.id, line: -1, d: 460, x: mm(tree.ax), fall: null }
  assert.deepEqual(perceived.strikes, [{ seq: 0, ...told, t: mm(tree.t), now: tree.t }])
  assert.equal(trunksIn(s.graph()), 1)

  const next = await s.look()
  assert.equal(next.read, 'mind.turnAhead')
  assert.deepEqual(next.params, { ...narrow, line: -1, d: 400, to: 400 + HORIZON })
  assert.deepEqual(next.strikes, [])
  const cause = {
    ...{ kind: 'trunk', how: 'saw', rider: striker.id, t: mm(tree.t), seq: tree.seq, heat: 1 },
    trunk: [RUN, -1, 460000, Math.round(tree.ax * 1000)].join(':'),
  }
  const hold = { kind: 'avoid', line: -1, d: 460, x: mm(tree.ax), cause }
  assert.deepEqual(next.holds, [hold])
  // It is on the log once, as an intent that says nothing else.
  const logged = () => heat.intents.filter((e) => e.rider === watcher.id && e.holds)
  const [entry] = logged()
  const turnAt = heat.clock - 0.25
  assert.deepEqual(entry, {
    ...{ tick: heat.ticks, t: heat.clock, rider: watcher.id, tactic: 'settle', target: null, lane: null },
    ...{ expiry: turnAt + 1, reason: 'held', holds: [hold] },
  })
  assert.equal((await s.look()).read, 'mind.turnAhead')
  assert.equal(logged().length, 1)

  // On a fork the trunk is not on its own snow. Back on the piste it is, until the rider is past it.
  watcher.race.line = course.glades[0]
  assert.equal((await s.look()).read, 'mind.turn')
  watcher.race.line = null
  assert.equal((await s.look()).read, 'mind.turnAhead')
  s.place(watcher, 460)
  assert.equal((await s.look()).read, 'mind.turn')
  // Neither the one far below, which saw nothing, nor the one that struck it ever asks for more.
  for (const r of [s.other, striker])
    assert.ok(!s.sent.some((c) => c.rider === r.id && c.name === 'mind.turnAhead'))
  assert.equal(trunksIn(s.graph(s.other)), 0)
  assert.equal(trunksIn(s.graph(striker)), 1)
  assert.equal(s.field.stats.errors, 0)
})

test('a nearer tree learned of later does not end the wider read before the further one is passed', async (t) => {
  const s = await stage(t)
  s.strike()
  await s.look()
  s.place(s.striker, 430)
  s.strike()
  await s.look()
  assert.equal(trunksIn(s.graph()), 2)
  s.place(s.watcher, 440)
  const { read: asked, holds } = await s.look()
  assert.equal(asked, 'mind.turnAhead')
  assert.deepEqual(
    holds.map((h) => h.d),
    [460],
  )
})

test('each level learns from what it names and from all the one before it does', async (t) => {
  // Three ways for the watcher to come to a tree, and one tree of its own. -> its next look.
  const scenes = {
    own(s) {
      s.strike(s.watcher)
      s.place(s.watcher, 390)
    },
    seen: (s) => void s.strike(),
    async lying(s) {
      s.place(s.watcher, 300)
      s.strike()
      s.fall()
      assert.deepEqual((await s.look()).strikes, [])
      s.place(s.watcher, 400)
    },
    async scar(s) {
      await scenes.lying(s)
      s.striker.race.down = null
    },
  }
  const learns = {
    none: {},
    own: { own: 'crashed' },
    saw: { own: 'crashed', seen: 'saw' },
    down: { own: 'crashed', seen: 'saw', lying: 'saw' },
    marks: { own: 'crashed', seen: 'saw', lying: 'saw', scar: 'mark' },
  }
  assert.deepEqual(Object.keys(learns), KNOWS)
  for (const [knows, table] of Object.entries(learns))
    for (const [scene, set] of Object.entries(scenes)) {
      const s = await stage(t, { knows })
      await set(s)
      const how = table[scene]
      const what = knows + ', ' + scene
      const { strikes } = await s.look()
      assert.deepEqual(
        strikes.map((x) => x.how),
        how ? [how] : [],
        what,
      )
      const { read: asked, holds } = await s.look()
      assert.equal(asked, how ? 'mind.turnAhead' : 'mind.turn', what)
      assert.deepEqual(
        holds.map(({ cause }) => cause.how),
        how ? [how] : [],
        what,
      )
      if (how) {
        const [{ cause }] = holds
        const who = { crashed: s.watcher.id, saw: s.striker.id, mark: null }[how]
        assert.deepEqual([cause.rider, cause.t === null], [who, how === 'mark'], what)
        assert.equal(cause.seq, 0)
      }
      // What stays in view is not written again.
      assert.deepEqual((await s.look()).strikes, [], what)
      if (knows === 'none') assert.equal(trunksIn(s.graph()), 0)
      await s.field.close()
    }
})

test('with falls a strike teaches once it brought the rider down, and with strikes at once', async (t) => {
  assert.deepEqual(TEACH, ['falls', 'strikes'])
  for (const teach of TEACH) {
    const s = await stage(t, { teach })
    s.strike()
    const strike = (await s.look()).strikes
    assert.deepEqual(
      strike.map((x) => x.fall),
      teach === 'strikes' ? [null] : [],
    )
    assert.equal((await s.look()).holds.length, strike.length)
    // The fall is added to what the graph has, and gives no second hold.
    s.fall()
    assert.deepEqual(
      (await s.look()).strikes.map((x) => [x.seq, x.fall]),
      [[0, 1]],
    )
    assert.equal((await s.look()).holds.length, 1)
    assert.deepEqual(read(s.graph(), 'MATCH (x:Strike) RETURN x.seq AS seq, x.fall AS fall'), [
      { seq: 0, fall: 1 },
    ])
  }
})

test('an unknown level or teaching is refused, for the field and for one rider', async () => {
  const open = (options) =>
    openMinds(engine, new Heat(course, entries(1), { seed: 1 }), { lines, ...options })
  for (const bad of [{ knows: 'heard' }, { knows: null }, { teach: 'marks' }]) {
    await assert.rejects(open(bad), /struck trees/)
    await assert.rejects(open({ perRider: () => bad }), /struck trees/)
  }
})

test('one rider can have a level of its own', async (t) => {
  const s = await stage(t, { perRider: (r) => (r.id === entries(1)[0].id ? { knows: 'none' } : {}) })
  s.place(s.other, 420)
  s.strike()
  await s.round()
  await s.round()
  assert.equal(s.field.holds(s.watcher), null)
  assert.equal(s.field.holds(s.other).length, 1)
})

test('a missed decision read leaves the holds alone, and a route still ends with it', async (t) => {
  for (const routes of [false, true]) {
    let miss = false
    const s = await stage(t, {
      routes,
      spoil({ name, rider }) {
        if (rider !== entries(1)[0].id) return undefined
        // A route that leaves the rider's lane for the next one, whatever its map would say.
        if (name === 'map.shortest' || name === 'map.replan') return [{ lanes: [4, 6, 6, 6, 6, 6] }]
        return miss && name === 'mind.turnAhead' ? null : undefined
      },
    })
    const log = () => s.heat.intents.filter((e) => e.rider === s.watcher.id)
    s.watcher.race.x = 0
    s.strike()
    await s.look()
    const { holds } = await s.look()
    assert.equal(holds.length, 1)
    assert.equal(log().at(-1).reason, routes ? 'map' : 'held')
    const { length } = log()
    miss = true
    assert.deepEqual((await s.look()).holds, holds)
    assert.equal(s.field.stats.missed, 1)
    assert.deepEqual(
      log()
        .slice(length)
        .map((e) => e.reason),
      routes ? ['rule'] : [],
    )
  }
})

test('the wider read is retried at once too, before the next draw', async (t) => {
  let fail = false
  const s = await stage(t, {
    callMs: 1,
    spoil({ name }) {
      if (!fail || name !== 'mind.turnAhead') return undefined
      fail = false
      return new Error('mind.turnAhead: query timed out after 8ms')
    },
  })
  s.strike()
  await s.look()
  fail = true
  const from = s.sent.length
  s.field.frame()
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve))
  const reads = s.sent.slice(from).filter((c) => c.name === 'mind.turnAhead')
  assert.equal(reads.length, 2)
  assert.equal(reads[0].params, reads[1].params)
  assert.deepEqual([s.field.busy, s.field.stats.retries, s.field.stats.errors], [false, 1, 0])
})

// The watcher's looks from the round of a strike on, while the first `bad` rounds cannot write its
// record: on the worker the whole record fails, and on the page a statement after the strikes or, with
// `at`, that one. trunks: a source in place of the graph. alone: the strike is all its turn has to
// write.
const TRAFFIC = ['mind.perceive', 'mind.refreshNear', 'mind.situation']
async function faulty(
  t,
  { bad, db = worker, at = db.record ? ['mind.record'] : TRAFFIC, alone = false, ...options },
) {
  let left = 0
  const s = await stage(t, {
    db,
    ...options,
    spoil: ({ name, rider }) =>
      left > 0 && at.includes(name) && rider === entries(1)[0].id
        ? new Error(name + ': test failure')
        : undefined,
  })
  // With the traffic in it no turn's record is empty, whatever else the turn perceived.
  s.field.watch(!alone)
  await s.round()
  s.strike()
  const looks = []
  for (left = bad; looks.length < bad + 3; left--) {
    // The traffic must change for the page to write it.
    s.watcher.race.d += 1
    looks.push({ ...(await s.look()), trunks: trunksIn(s.graph()) })
  }
  assert.equal(s.field.stats.records.failed, bad)
  return { ...s, looks }
}
const heldFrom = (looks) => looks.findIndex((l) => l.holds.length)

test('a strike in a record that failed is written whole on the next turn, and acted on the turn after', async (t) => {
  const { looks, field } = await faulty(t, { bad: 1 })
  assert.deepEqual(
    looks.map((l) => [l.read, l.trunks, l.holds.length]),
    [
      ['mind.turn', 0, 0],
      ['mind.turn', 1, 0],
      ['mind.turnAhead', 1, 1],
      ['mind.turnAhead', 1, 1],
    ],
  )
  // The same record again, first and with its own time.
  const [first, second] = looks.map((l) => l.calls.find((c) => c.name === 'mind.record').records)
  assert.deepEqual(second[0].strikes, first[0].strikes)
  assert.equal(second[0].t, first[0].t)
  assert.deepEqual(second[1].strikes, [])
  assert.equal(field.stats.records.dropped, 0)
})

test('a dropped record passes its strikes on to the next, and none is lost, doubled or counted', async (t) => {
  for (const knows of ['saw', 'marks']) {
    const { looks, field } = await faulty(t, { bad: 9, knows })
    assert.equal(heldFrom(looks), 10)
    for (const { read, trunks } of looks.slice(0, 9)) assert.deepEqual([read, trunks], ['mind.turn', 0])
    // Each message carries it once, though its first record is long gone and the mark is still in view.
    for (const { strikes } of looks.slice(0, 10)) assert.deepEqual([strikes.length, strikes[0].seq], [1, 0])
    assert.equal(looks[9].holds.length, 0)
    assert.equal(looks[9].trunks, 1)
    assert.equal(field.stats.records.dropped, 0)
  }
})

// The failing turns after which a strike is let go: its own, three that its first record waits for, and one
// for each of the twelve times it is handed on. The guide says sixteen, so it is written out here.
const LET_GO = 16

test('a strike that can never be written is let go and counted, and later records get in', async (t) => {
  for (const db of [worker, engine]) {
    const what = db === worker ? 'worker' : 'page'
    const s = await stage(t, {
      db,
      spoil({ name, rider, records }) {
        if (rider !== entries(1)[0].id) return undefined
        const writes = name === 'mind.recordStrike' || records?.some((r) => r.strikes.length)
        return writes ? new Error(name + ': test failure') : undefined
      },
    })
    const { records } = s.field.stats
    const { failed } = records
    s.strike()
    for (let i = 1; i < LET_GO; i++) await s.look()
    assert.deepEqual([records.failed - failed, records.dropped], [LET_GO - 1, 0], what)
    await s.look()
    assert.deepEqual([records.failed - failed, records.dropped], [LET_GO, 1], what)
    // The strike still cannot be written, and an overtake the rider has a feeling about is.
    s.heat.log(s.striker, 'overtake', '', { passed: s.watcher.id })
    await s.look()
    assert.deepEqual([records.failed - failed, records.dropped], [LET_GO, 1], what)
    const seen = read(s.graph(), 'MATCH (x:Seen) RETURN x.seq AS seq')
    assert.deepEqual(seen, [{ seq: s.heat.events.at(-1).seq }], what)
    assert.equal(trunksIn(s.graph()), 0, what)
    assert.equal(s.field.holds(s.watcher), null, what)
  }
})

test('an intent that can never be written is let go and counted as a strike is, and later records get in', async (t) => {
  for (const db of [worker, engine]) {
    const what = db === worker ? 'worker' : 'page'
    let bad = null
    const s = await stage(t, {
      db,
      spoil({ name, rider, params, records }) {
        if (rider !== entries(1)[0].id) return undefined
        // The first intent the rider has, known by its time.
        const writes =
          name === 'mind.intends'
            ? [params.t]
            : (records ?? []).filter((r) => r.intent).map((r) => r.intent.t ?? r.t)
        bad ??= writes[0]
        return writes.includes(bad) ? new Error(name + ': test failure') : undefined
      },
    })
    const { records } = s.field.stats
    // Down for longer than a reset takes, it means to recover and to nothing else.
    s.watcher.race.down = { cause: 'balance', t: 99, recovery: 999, side: 1 }
    for (let i = 1; i < LET_GO; i++) await s.look()
    assert.ok(Number.isFinite(bad), what)
    assert.deepEqual([records.failed, records.dropped], [LET_GO - 1, 0], what)
    await s.look()
    assert.deepEqual([records.failed, records.dropped], [LET_GO, 1], what)
    s.strike()
    await s.look()
    assert.deepEqual([records.failed, records.dropped], [LET_GO, 1], what)
    assert.equal(trunksIn(s.graph()), 1, what)
  }
})

test('with a worker a strike of the same turn is let go with an intent that can never be written, a later one is not', async (t) => {
  for (const db of [worker, engine]) {
    const what = db === worker ? 'worker' : 'page'
    let bad = null
    const s = await stage(t, {
      db,
      spoil({ name, rider, params, records }) {
        if (rider !== entries(1)[0].id) return undefined
        // The first intent the rider has, known by its time.
        const writes =
          name === 'mind.intends'
            ? [params.t]
            : (records ?? []).filter((r) => r.intent).map((r) => r.intent.t ?? r.t)
        bad ??= writes[0]
        return writes.includes(bad) ? new Error(name + ': test failure') : undefined
      },
    })
    const { records } = s.field.stats
    // Down for longer than a reset takes, it means to recover and to nothing else.
    s.watcher.race.down = { cause: 'balance', t: 99, recovery: 999, side: 1 }
    const first = s.strike()
    await s.look()
    s.place(s.striker, 430)
    const later = s.strike()
    for (let i = 2; i < LET_GO; i++) await s.look()
    assert.ok(Number.isFinite(bad), what)
    assert.deepEqual([records.failed, records.dropped], [LET_GO - 1, 0], what)
    await s.look()
    // A worker writes them together or not at all, and nothing says which of the two could not be written:
    // both have been passed on as often. On the page the strike is in the graph since its own turn.
    const lost = db === worker
    assert.deepEqual([records.failed, records.dropped], [LET_GO, lost ? 2 : 1], what)
    await s.look()
    assert.deepEqual([records.failed, records.dropped], [LET_GO, lost ? 2 : 1], what)
    assert.deepEqual(
      read(s.graph(), 'MATCH (x:Strike) RETURN x.seq AS seq ORDER BY seq'),
      (lost ? [later] : [first, later]).map(({ seq }) => ({ seq })),
      what,
    )
  }
})

test('a good intent is let go with a strike of its turn that cannot be written, by either path', async (t) => {
  for (const db of [worker, engine]) {
    const what = db === worker ? 'worker' : 'page'
    const s = await stage(t, {
      db,
      spoil({ name, rider, records }) {
        if (rider !== entries(1)[0].id) return undefined
        const writes = name === 'mind.recordStrike' || records?.some((r) => r.strikes.length)
        return writes ? new Error(name + ': test failure') : undefined
      },
    })
    const { records } = s.field.stats
    // Down for longer than a reset takes, it means to recover and to nothing else.
    s.watcher.race.down = { cause: 'balance', t: 99, recovery: 999, side: 1 }
    s.strike()
    for (let i = 1; i < LET_GO; i++) await s.look()
    assert.deepEqual([records.failed, records.dropped], [LET_GO - 1, 0], what)
    await s.look()
    assert.deepEqual([records.failed, records.dropped], [LET_GO, 2], what)
    await s.look()
    assert.equal(records.failed, LET_GO, what)
    assert.deepEqual(read(s.graph(), 'MATCH ()-[i:INTENDS]->() RETURN i.t AS t'), [], what)
  }
})

test('what still waits when a field closes counts as dropped, an intent as a strike', async (t) => {
  for (const db of [worker, engine])
    for (const [strikes, down, lost] of [
      [0, true, 1],
      [1, false, 1],
      [1, true, 2],
    ]) {
      const what = `${db === worker ? 'worker' : 'page'}, ${strikes} strikes, intent: ${down}`
      let bad = false
      const s = await stage(t, {
        db,
        spoil({ name, rider, records }) {
          if (!bad || rider !== entries(1)[0].id) return undefined
          return records || /recordStrike|intends/.test(name) ? new Error(name + ': test failure') : undefined
        },
      })
      bad = true
      if (down) s.watcher.race.down = { cause: 'balance', t: 99, recovery: 999, side: 1 }
      if (strikes) s.strike()
      for (let i = 0; i < 2; i++) await s.look()
      const { records } = s.field.stats
      assert.deepEqual([records.failed, records.dropped], [2, 0], what)
      await s.field.close()
      assert.equal(records.dropped, lost, what)
    }
})

test('a turn writes an intent once and looks at the snow again only once it has moved', async (t) => {
  const patch = lattice.cells.find((c) => c.ice > 0.3 && c.lane === 4 && c.line === -1 && c.station > 45)
  const hazard = { key: patch.key, st: patch.station, lane: patch.lane, ice: patch.ice, well: 0 }
  const s = await stage(t, { world: () => ({ hazards: [hazard] }) })
  // At a stand it sees the patch ahead, and it means to recover and to nothing else.
  s.place(s.watcher, (patch.station - 3) * 10)
  s.watcher.race.x = 0
  s.watcher.race.down = { cause: 'balance', t: 99, recovery: 999, side: 1 }
  const sent = async () => {
    const records = (await s.look()).calls.flatMap((c) => c.records ?? [])
    return [records.filter((r) => r.saw.length).length, records.filter((r) => r.intent).length]
  }
  assert.deepEqual(await sent(), [1, 1])
  for (let i = 0; i < 4; i++) assert.deepEqual(await sent(), [0, 0], `turn ${i}`)
  s.place(s.watcher, (patch.station - 3) * 10 + 10)
  assert.deepEqual(await sent(), [0, 0], 'one station on')
  s.place(s.watcher, (patch.station - 3) * 10 + 20)
  assert.deepEqual(await sent(), [1, 0], 'two stations on')
  assert.deepEqual(await sent(), [0, 0])
})

// A rider decides from its graph, and the reason comes from the walk that found the tree: Self to the
// strike by LEARNED, the strike to its trunk by AT. Without either link the strike and the trunk are both
// still there, and nobody holds.
const CUTS = {
  LEARNED: 'MATCH (:Self)-[k:LEARNED]->(:Strike) DELETE k',
  AT: 'MATCH (:Strike)-[k:AT]->(:Trunk) DELETE k',
}
const cut = (handle, link) => rows(handle, { name: 'test.cut', text: CUTS[link], kind: 'write' })

test('with the link to a strike or to its trunk cut, a rider neither holds nor gives a reason', async (t) => {
  for (const link of [null, ...Object.keys(CUTS)]) {
    const s = await stage(t)
    const tree = s.strike()
    await s.look()
    const has = () =>
      read(
        s.graph(),
        `RETURN COUNT { (:Strike) } AS strikes, COUNT { (:Trunk) } AS trunks,
         COUNT { (:Self)-[:LEARNED]->(:Strike) } AS learned, COUNT { (:Strike)-[:AT]->(:Trunk) } AS at`,
      )
    assert.deepEqual(has(), [{ strikes: 1, trunks: 1, learned: 1, at: 1 }])
    if (link) cut(s.graph(), link)
    assert.deepEqual(has(), [
      { strikes: 1, trunks: 1, learned: link === 'LEARNED' ? 0 : 1, at: link === 'AT' ? 0 : 1 },
    ])
    for (let i = 0; i < 2; i++) {
      const { read: asked, holds } = await s.look()
      // It asks its graph either way. Only the answer differs.
      assert.equal(asked, 'mind.turnAhead', `${link}`)
      assert.deepEqual(
        holds.map(({ d, cause }) => [d, cause.how, cause.rider, cause.seq]),
        link ? [] : [[460, 'saw', s.striker.id, tree.seq]],
        `${link}`,
      )
    }
    const reasons = s.heat.intents.filter((e) => e.rider === s.watcher.id).map((e) => e.reason)
    // Once the hold is taken up the rule goes on.
    assert.deepEqual(reasons, link ? [] : ['held', 'rule'], `${link}`)
    assert.equal(s.field.stats.errors, 0)
    await s.field.close()
  }
})

test('the graph and a source in its place let go of a strike on the same turn', async (t) => {
  const trunks = (heat) => trunkMemory(heat, { knows: 'saw', teach: 'strikes' })
  for (const [bad, from] of [
    [LET_GO - 1, LET_GO],
    [LET_GO, -1],
  ])
    for (const alone of [false, true])
      for (const options of [{}, { trunks }])
        assert.equal(
          heldFrom((await faulty(t, { bad, alone, ...options })).looks),
          from,
          `${bad} bad rounds, alone: ${alone}`,
        )
})

test('on the page a strike counts as known once it is in the graph, whatever fails after it', async (t) => {
  const later = await faulty(t, { bad: 1, db: engine })
  assert.deepEqual(
    later.looks.map((l) => [l.read, l.trunks, l.holds.length]),
    [
      ['mind.turn', 1, 0],
      ['mind.turnAhead', 1, 1],
      ['mind.turnAhead', 1, 1],
      ['mind.turnAhead', 1, 1],
    ],
  )
  const itself = await faulty(t, { bad: 1, db: engine, at: ['mind.recordStrike'] })
  assert.deepEqual(
    itself.looks.map((l) => [l.read, l.trunks, l.holds.length]),
    [
      ['mind.turn', 0, 0],
      ['mind.turn', 1, 0],
      ['mind.turnAhead', 1, 1],
      ['mind.turnAhead', 1, 1],
    ],
  )
})

test('a source of trunks takes the graph’s place, and hears all that the graph is told, as soon', async (t) => {
  // On the page a statement after the strike fails, so there the traffic is always in the record.
  for (const [db, knows, alone] of [
    [worker, 'saw', false],
    [worker, 'saw', true],
    [worker, 'marks', true],
    [engine, 'saw', false],
  ])
    for (const bad of [0, 1, 3, 4, 6]) {
      const graph = await faulty(t, { bad, db, knows, alone })
      const heard = []
      const outside = await faulty(t, {
        bad,
        db,
        knows,
        alone,
        trunks(heat) {
          const { rows, observe } = trunkMemory(heat, { knows, teach: 'strikes' })
          return {
            rows,
            observe(rider, w) {
              if (rider === heat.riders[0]) heard.push([w.from, w.to])
              observe(rider, w)
            },
          }
        },
      })
      const what = `${bad} bad rounds, ${db === worker ? 'worker' : 'page'}, ${knows}, alone: ${alone}`
      assert.equal(heldFrom(outside.looks), heldFrom(graph.looks), what)
      assert.ok(heldFrom(graph.looks) > 0, what)
      // As many records written, failed and empty: what holds one up holds up the other.
      assert.deepEqual(outside.field.stats.records, graph.field.stats.records, what)
      // Every turn's events, once each and in order.
      assert.equal(heard.length, graph.field.stats.turns / 3)
      heard.forEach(([from], i) => assert.equal(from, heard[i - 1]?.[1] ?? 0))
      // Nothing of it goes to the graph or is read there.
      assert.equal(trunksIn(outside.graph()), 0)
      assert.ok(!outside.sent.some((c) => c.name === 'mind.turnAhead' || c.name === 'mind.recordStrike'))
      assert.ok(outside.sent.every((c) => (c.records ?? []).every((r) => !r.strikes.length)))
    }
})

// A whole heat of eight minds as the game races it, on the race worker's engine. The minds are the
// default ones but for `options`. calls: how often a turn sent each statement, by name.
const courses = new Map()
const KNOWN =
  'MATCH (:Self)-[:LEARNED]->(:Strike)-[:AT]->(p:Trunk) WHERE p.d > $d AND p.d <= $to RETURN DISTINCT p.key AS trunk'
async function race(id, { rules = '2', seed = 1, fps = 'unpaced', after = () => {}, ...options } = {}) {
  if (!courses.has(id)) {
    const at = makeCourse(grid, id)
    courses.set(id, { at, world: await courseWorld(worker, at) })
  }
  const { at, world } = courses.get(id)
  const setup = heatSetup(at, { seed, riders: 8, rules, difficulty: 'normal', policy: 'mind' })
  const field = setup.make()
  // What each turn's graph knew to be ahead on the rider's own snow as the turn asked for its decision,
  // read from the graph itself, whatever the turn asked it.
  const ahead = []
  // The strikes sent to be written, and to whose graph.
  const wrote = []
  const told = []
  // How many events there were when each rider last looked.
  const looked = new Map()
  let open = null
  const watched = {
    ...worker,
    call(handle, statement, ...rest) {
      if (open && (statement.name === 'mind.turn' || statement.name === 'mind.turnAhead')) {
        const { id } = open.field.minds().find(({ mind }) => mind.handle === handle)
        const { race } = open.heat.riders.find((r) => r.id === id)
        looked.set(id, open.heat.events.length)
        const known = race.line ? [] : read(handle, KNOWN, { d: race.d, to: race.d + HORIZON })
        for (const { trunk } of known) ahead.push({ rider: id, tick: open.heat.ticks, trunk })
      }
      return worker.call(handle, statement, ...rest)
    },
    async record(handle, message, samples) {
      const strikes = message.records.flatMap((r) => r.strikes)
      wrote.push(...strikes)
      told.push(...strikes.map((s) => ({ rider: message.mind.id, seq: s.seq, how: s.how })))
      const done = await worker.record(handle, message, samples)
      after(handle, message.mind.id)
      return done
    },
  }
  const { heat, field: minds } = await runMindHeat(at, field, {
    ...{ seed, rules, start: setup.start, engine: watched, world, lines: setup.lines, brains: field.brains },
    onOpen: (minds, heat) => void (open = { field: minds, heat }),
    ...{ fps, ...setup.options, ...options },
  })
  const { calls, ...stats } = minds.stats
  // Raced again from its log of intents with no Relate.
  function again(intents) {
    const riders = setup.make()
    const copy = new Heat(at, riders, { seed, rules, start: setup.start, ...setup.options })
    tapedMinds(copy, intents, riders.brains)
    while (!copy.done) copy.update(dt, new Set(), 0)
    return copy
  }
  return {
    heat,
    stats,
    ahead,
    wrote,
    told,
    looked,
    calls: Object.fromEntries(Object.entries(calls).map(([k, v]) => [k, v.length])),
    again,
  }
}
const treesHit = (heat) => heat.events.filter((e) => e.kind === 'tree' && e.line === -1).length
const holdsOn = (heat) => heat.intents.flatMap((e) => (e.holds ?? []).map((h) => ({ ...h, by: e })))

// What steered a rider before it learned of trees, by the statement each part sends and the reason
// its intents give.
const OLD = ['map.replan', 'map.reprice', 'mind.rank', 'mind.shortcut', 'mind.tryLine']
const OLD_REASONS = ['hazard', 'map', 'payoff', 'piste']

test('a default heat is one read and at most one record a turn, and nothing old steers it', async (t) => {
  // In the first heat two strikes bring nobody down, which some seeds have none of.
  for (const [id, rules, seed] of [
    ['rising-wolf', '2', 7],
    ['rising-wolf', '3', 1],
    ['numa-woods', '2', 1],
    ['numa-woods', '3', 1],
  ]) {
    const raced = await race(id, { rules, seed })
    const { heat, calls, stats } = raced
    const what = `${id}, rules ${rules}`
    t.diagnostic(JSON.stringify({ what, calls, holds: holdsOn(heat).length, trees: treesHit(heat) }))
    assert.ok(heat.done && stats.turns > 1000, what)
    assert.deepEqual([stats.errors, stats.missed, stats.late, stats.records.failed], [0, 0, 0, 0], what)
    for (const name of [...OLD, 'mind.choice', 'mind.recordSnow']) assert.equal(calls[name], undefined, name)
    assert.deepEqual(
      heat.intents.filter((e) => OLD_REASONS.includes(e.reason)),
      [],
      what,
    )
    assert.equal(calls['mind.turn'] + (calls['mind.turnAhead'] ?? 0), stats.turns, what)
    assert.equal(calls['mind.record'], stats.records.committed, what)
    assert.ok(calls['mind.record'] < stats.turns, what)
    // What a tactic earned is still written down.
    assert.ok(calls['mind.report'] > 0, what)
    if (id !== 'rising-wolf') continue

    // Every hold is for a tree that another rider had struck, at least one of the rider's own turns
    // before the one that took it.
    const holds = holdsOn(heat)
    assert.ok(holds.length > 0, what)
    for (const { d, x, cause, by } of holds) {
      const strike = heat.events[cause.seq]
      assert.deepEqual([strike.kind, strike.line, strike.rider], ['tree', -1, cause.rider], what)
      assert.equal(mm(strike.t), cause.t)
      assert.ok(Math.abs(strike.d - d) < 3 && Math.abs(strike.ax - x) < 2)
      assert.ok(by.t - strike.t > 0.39, `${by.t - strike.t} s`)
    }
    // A strike teaches by itself: with teach at 'falls' none is written before its fall is known.
    assert.ok(
      raced.wrote.some((strike) => strike.fall === null),
      what,
    )
    // And the other way: each tree a rider's graph has ahead of it when a turn begins is held by the
    // tick that turn takes effect.
    assert.ok(raced.ahead.length >= holds.length, what)
    for (const { rider, tick, trunk } of raced.ahead)
      assert.ok(
        holds.some((h) => h.by.rider === rider && h.by.tick <= tick + LAG && h.cause.trunk === trunk),
        `${what}: ${rider} holds nothing for ${trunk} from tick ${tick}`,
      )
    if (rules !== '2') continue
    await t.test('and it replays from its tape with Relate absent, the reasons and causes too', () => {
      assert.ok(heat.intents.some((e) => e.reason === 'held'))
      const tape = JSON.parse(JSON.stringify(heat.intents))
      const copy = raced.again(tape)
      assert.deepEqual(copy.events, heat.events)
      assert.deepEqual(finishes(copy), finishes(heat))
      assert.deepEqual(copy.intents, heat.intents)
      // A tape from before the reason was there says map in its place.
      const old = tape.map((e) => (e.reason === 'held' ? { ...e, reason: 'map' } : e))
      assert.deepEqual(raced.again(old).events, heat.events)
    })
  }
})

test('each old part still steers a rider when it is named', async () => {
  const { heat, calls } = await race('rising-wolf', { seed: 4, ...PRESENT })
  for (const name of OLD) assert.ok(calls[name] > 0, name)
  const reasons = new Set(heat.intents.map((e) => e.reason))
  for (const reason of OLD_REASONS) assert.ok(reasons.has(reason), reason)
  assert.ok(!reasons.has('held'))
  assert.deepEqual(holdsOn(heat), [])
  assert.equal(calls['mind.recordStrike'], undefined)
})

test('learning of trees changes a heat where riders strike them and none where they do not', async () => {
  for (const id of ['logan-pass', 'lake-mcdonald', 'rising-wolf']) {
    const [on, off] = [await race(id), await race(id, { knows: 'none' })]
    assert.deepEqual(holdsOn(off.heat), [])
    assert.equal(off.calls['mind.turnAhead'] ?? off.calls['mind.recordStrike'], undefined)
    if (id === 'rising-wolf') {
      assert.notDeepEqual(on.heat.events, off.heat.events)
      // Up to the first hold they are one heat.
      const { t } = on.heat.intents.find((e) => e.holds)
      const before = (list) => list.filter((e) => e.t < t)
      assert.ok(before(on.heat.events).length > 0)
      assert.deepEqual(before(on.heat.events), before(off.heat.events))
      assert.deepEqual(before(on.heat.intents), before(off.heat.intents))
      // With the links cut after every record, one or the other by rider, all is stored and nothing is held.
      const links = Object.keys(CUTS)
      const loose = await race(id, {
        after: (handle, rider) => cut(handle, links[parseInt(rider.slice(-2)) % 2]),
      })
      assert.ok(loose.wrote.length > 0 && loose.calls['mind.turnAhead'] > 0)
      assert.deepEqual(holdsOn(loose.heat), [])
      assert.deepEqual(loose.heat.events, off.heat.events)
      assert.deepEqual(loose.heat.intents, off.heat.intents)
      continue
    }
    assert.equal(treesHit(on.heat), 0, id)
    assert.deepEqual(on.heat.events, off.heat.events, id)
    assert.deepEqual(on.heat.intents, off.heat.intents, id)
    assert.deepEqual(on.calls, off.calls, id)
    assert.deepEqual(finishes(on.heat), finishes(off.heat), id)
  }
})

// Where the watcher is as things happen 460 m down the course, and where its next turn finds it, by the
// strike it learns of from that: none, or one and the event number of the fall it knows of.
const WAYS = {
  'too far off as it was struck, near by the turn': {
    then: (s) => s.place(s.watcher, 379),
    next: (s) => s.place(s.watcher, 385),
    learns: [],
  },
  'on a fork as it was struck, back on the piste by the turn': {
    then: (s) => (s.watcher.race.line = course.glades[0]),
    next: (s) => (s.watcher.race.line = null),
    learns: [],
  },
  'in view as it was struck, on a fork by the turn': {
    then: (s) => s.place(s.watcher, 380),
    next: (s) => (s.watcher.race.line = course.glades[0]),
    learns: [null],
  },
  'in view as it was struck, out of view behind by the turn': {
    then: (s) => s.place(s.watcher, 480),
    next: (s) => s.place(s.watcher, 481),
    learns: [null],
  },
  'too far off as it was struck, near as the rider came down': {
    then: (s) => s.place(s.watcher, 379),
    fall: (s) => s.place(s.watcher, 380),
    next: () => {},
    learns: [1],
  },
  'too far off as the rider came down too': {
    then: (s) => s.place(s.watcher, 370),
    fall: (s) => s.place(s.watcher, 379),
    next: (s) => s.place(s.watcher, 390),
    learns: [],
  },
  'near as it was struck, too far off as the rider came down': {
    then: (s) => s.place(s.watcher, 480),
    fall: (s) => s.place(s.watcher, 481),
    next: (s) => s.place(s.watcher, 470),
    learns: [null],
  },
}
// Plays one of them, with the drive of each tick asking for the watcher's holds as it does in a heat.
function play(s, { then, fall, next }) {
  then(s)
  s.strike()
  s.field.holds(s.watcher)
  if (fall) {
    fall(s)
    s.fall()
    s.field.holds(s.watcher)
  }
  next(s)
}

test('a rider learns of what was in view from where it was then, not from where its turn finds it', async (t) => {
  for (const timing of [
    { rate: 5, wait: 0.25 },
    { rate: 2, wait: 0.6 },
  ])
    for (const [way, scene] of Object.entries(WAYS)) {
      const what = `${way}, ${timing.rate} turns a second`
      const s = await stage(t, timing)
      play(s, scene)
      const { strikes } = await s.look()
      assert.deepEqual(
        strikes.map((x) => x.fall),
        scene.learns,
        what,
      )
      assert.equal(trunksIn(s.graph()), scene.learns.length, what)
      // From above the tree on the piste, the next turn acts on what the graph holds and on nothing else.
      s.watcher.race.line = null
      s.place(s.watcher, 390)
      const { read: asked, holds } = await s.look()
      assert.equal(asked, scene.learns.length ? 'mind.turnAhead' : 'mind.turn', what)
      assert.equal(holds.length, scene.learns.length, what)
      assert.equal(s.field.stats.errors, 0, what)
      await s.field.close()
    }
})

test('a strike whose turn could not read is judged from the same place on the turn after', async (t) => {
  for (const [way, scene] of Object.entries(WAYS)) {
    let bad = false
    const s = await stage(t, {
      spoil: ({ name, rider }) =>
        bad && name === 'mind.turn' && rider === entries(1)[0].id ? null : undefined,
    })
    play(s, scene)
    bad = true
    const { unread } = s.field.stats.records
    assert.deepEqual((await s.look()).strikes, [], way)
    assert.equal(s.field.stats.records.unread, unread + 1, way)
    bad = false
    // Meanwhile it moved on, and something else happened.
    s.place(s.watcher, s.watcher.race.d + 1)
    s.heat.log(s.other, 'gate', '')
    assert.deepEqual(
      (await s.look()).strikes.map((x) => x.fall),
      scene.learns,
      way,
    )
    await s.field.close()
  }
})

test('a turn keeps the places of the events it has yet to take in, and none from before them', async (t) => {
  const looks = []
  const s = await stage(t, {
    trunks: (heat) => ({ rows: () => [], observe: (r, w) => r === heat.riders[0] && looks.push(w) }),
  })
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 3; k++) {
      s.heat.log(s.other, 'gate', '')
      s.field.holds(s.watcher)
    }
    await s.look()
  }
  const kept = looks.slice(-4).map(({ from, places }) => places.map((p) => p.to - from))
  assert.deepEqual(kept, Array(4).fill([1, 2, 3]))
})

test('what happened before a field was opened is not learned by sight', async (t) => {
  const heat = new Heat(course, entries(2), { seed: 4, rules: '2' })
  const [watcher, striker] = heat.riders
  for (const [r, d] of [
    [watcher, 400],
    [striker, 460],
  ])
    Object.assign(r.race, { phase: 'ski', d })
  heat.log(striker, 'tree', '')
  const field = await openMinds(worker, heat, { lines, lattice, budgetMs: Infinity })
  t.after(() => field.close())
  for (let i = 0; i < 20; i++) {
    field.frame()
    await field.settle()
    heat.clock += 0.05
    heat.ticks++
    for (const r of heat.riders) field.due(r, heat)
  }
  const graph = (r) => field.minds().find(({ id }) => id === r.id).mind.handle
  assert.deepEqual([trunksIn(graph(watcher)), trunksIn(graph(striker))], [0, 1])
  assert.equal(field.stats.errors, 0)
})

test('over a heat the strikes a rider saw are those in its view as they happened, all of them and no other', async (t) => {
  // Seeds with a strike that was out of a rider's view and in the view of its next turn.
  for (const options of [
    { rules: '2', seed: 5 },
    { rules: '3', seed: 8, fps: '30' },
    { rules: '3', seed: 8, rate: 2 },
  ]) {
    const what = JSON.stringify(options)
    // Where every rider stood at the end of the tick of each event.
    const places = []
    const { heat, told, looked, stats } = await race('rising-wolf', {
      ...options,
      each(h) {
        while (places.length < h.events.length)
          places.push(new Map(h.riders.map((r) => [r.id, [r.race.d, r.race.line ? r.race.line.i : -1]])))
      },
    })
    assert.deepEqual([stats.records.failed, stats.records.unread], [0, 0], what)
    const inView = new Set()
    let closedIn = 0
    for (const e of heat.events) {
      const fell = e.kind === 'fall' && e.cause === 'tree'
      if (e.kind !== 'tree' && !fell) continue
      const strike = fell
        ? heat.events.findLast((x) => x.seq < e.seq && x.kind === 'tree' && x.rider === e.rider)
        : e
      if (strike.line !== -1) continue
      for (const [rider, [d, line]] of places[e.seq]) {
        // What came after its last look a rider never learns.
        if (rider === e.rider || e.seq >= (looked.get(rider) ?? 0)) continue
        if (line === e.line && e.d - d <= 80 && d - e.d <= 20) inView.add(rider + ' ' + strike.seq)
        else if (line === e.line && e.d - d > 80 && e.d - d < 90) closedIn++
      }
    }
    const saw = new Set(told.filter((s) => s.how === 'saw').map((s) => s.rider + ' ' + s.seq))
    assert.deepEqual([...saw].sort(), [...inView].sort(), what)
    assert.ok(saw.size > 5 && closedIn > 0, what)
    t.diagnostic(`${what}: ${saw.size} lessons, ${closedIn} strikes or falls just out of view`)
  }
})
