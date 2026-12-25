// One record a turn: what a rider saw reaches its graph whole or not at all, and is not lost.
import assert from 'node:assert/strict'
import test from 'node:test'
import { rows } from '../scripts/relate/engine.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { Heat } from '../src/heat.js'
import { circuitFeelings } from '../src/relate/feelings.js'
import { openMinds, tapedMinds } from '../src/relate/minds.js'
import { createMind, freeMind } from '../src/relate/mind.js'
import { applyRecord, mindView, observations, recordTurn } from '../src/relate/record.js'
import { connectRace } from '../src/relate/race-client.js'
import { raceHost } from '../src/relate/race-host.js'
import * as catalog from '../src/relate/statements/mind.js'
import { allEdges, allNodes } from '../src/relate/statements/shortcut.js'
import { read } from './count.js'
import { course, dt, engine, entries, finishes, lattice, lines, world } from './minds.js'
import { PRESENT } from './present-mind.js'

const traffic = new Set(['mind.perceive', 'mind.refreshNear', 'mind.situation'])
const settle = () => new Promise((resolve) => setImmediate(resolve))

// Every node and link of a graph, whatever ids the store gave them.
function contents(handle) {
  const nodes = new Map(
    rows(handle, allNodes).map((n) => [n.id, JSON.stringify([n.labels, Object.entries(n.props).sort()])]),
  )
  const links = rows(handle, allEdges).map((e) =>
    JSON.stringify([nodes.get(e.src), e.kind, nodes.get(e.dst), Object.entries(e.props).sort()]),
  )
  return [[...nodes.values()].sort(), links.sort()]
}

const patches = lattice.cells.filter((c) => c.ice > 0.3 || c.well > 0.2)
const sight = (c, conf) => {
  const kind = c.ice > 0.3 && c.ice >= c.well ? 'ice' : 'well'
  return {
    kind,
    spot: c.key,
    station: c.station,
    lane: c.lane,
    conf: conf ?? (kind === 'ice' ? c.ice : c.well),
  }
}
const blank = (t) => ({
  t,
  traffic: null,
  seen: [],
  felt: [],
  crashes: [],
  saw: [],
  absent: [],
  report: null,
  intent: null,
})

test('the merged snow statement leaves the graph the separate statements leave', async (t) => {
  const used = {}
  for (const skill of [0.3, 0.6, 0.9])
    for (const map of [true, 'blind', false]) {
      const persona = { ...entries()[0].persona, skill }
      const open = () => createMind(engine, persona, { lattice, lines, map, seed: 7 })
      const [one, many] = [await open(), await open()]
      t.after(() => Promise.all([freeMind(engine, one), freeMind(engine, many)]))
      for (let k = 0; k < 60; k++) {
        // Neighbouring patches often share a cell of a coarse map. Repeats reach the chain cap.
        const at = Math.floor(k / 10) * 3
        const pair = [patches[at], patches[at + 1 + (k % 2)]].map((c) => sight(c, k % 3 ? undefined : 0.05))
        const record = { ...blank(k), saw: pair }
        const done = await recordTurn(
          engine,
          one.handle,
          structuredClone({ mind: mindView(one), records: [record] }),
        )
        one.revisionSeq = done.revisionSeq
        for (const [name] of done.calls) used[name] = (used[name] ?? 0) + 1
        assert.ok(await applyRecord(engine, many, structuredClone(record)))
      }
      assert.ok(one.revisionSeq > 20)
      assert.equal(one.revisionSeq, many.revisionSeq)
      assert.deepEqual(contents(one.handle), contents(many.handle))
    }
  // Two sightings on one cell of a coarse map, and a mind without a map, keep the separate ones.
  assert.ok(used['mind.recordSnow'] > 60 && used['mind.sawSnow'] > 60, JSON.stringify(used))
  assert.ok(used['map.reprice'] > 0)
})

test('a record is all or nothing: a failing statement leaves the graph and the caller as they were', async (t) => {
  const mind = await createMind(engine, entries()[0].persona, { lattice, lines, map: true, seed: 7 })
  t.after(() => freeMind(engine, mind))
  const before = contents(mind.handle)
  const record = {
    ...blank(1),
    saw: [sight(patches[0])],
    crashes: [{ ...sight(patches[4]), t: 1, event: 0 }],
    seen: [{ seq: 0, kind: 'fall', rider: mind.id, other: null, d: 1, t: 1 }],
    // No such parameter can be stored: the last statement of the record throws.
    intent: { tactic: 'settle', target: { not: 'a value' }, lane: null, expiry: 1, reason: 'map' },
  }
  const message = structuredClone({ mind: mindView(mind), records: [record] })
  await assert.rejects(recordTurn(engine, mind.handle, message), /mind\.intends/)
  assert.deepEqual(contents(mind.handle), before)
  assert.equal(mind.revisionSeq, undefined)
  const good = { mind: mindView(mind), records: [{ ...record, intent: null }] }
  assert.equal((await recordTurn(engine, mind.handle, good)).revisionSeq, 1)
  assert.notDeepEqual(contents(mind.handle), before)
})

test('a rider answers every event of a record, each once, also when a call fails between them', async (t) => {
  const riders = entries()
  const self = { ...riders[0].persona, id: riders[0].id }
  const others = riders.slice(1, 5).map(({ id, persona }) => ({ id, name: id, persona }))
  const seen = others.map(({ id }, seq) => {
    const kind = seq === 1 ? 'shove' : 'overtake'
    return { seq, kind, rider: id, other: self.id, d: 10 + seq, t: 5 + seq }
  })
  const open = async () => {
    const social = circuitFeelings().seed(self, others)
    const options = { lattice, lines, map: true, seed: 7, social, rivals: social.rivals }
    const mind = await createMind(engine, self, options)
    t.after(() => freeMind(engine, mind))
    return mind
  }
  const [whole, stepped, broken] = [await open(), await open(), await open()]
  const record = { ...blank(9), seen }
  const done = await recordTurn(
    engine,
    whole.handle,
    structuredClone({ mind: mindView(whole), records: [record] }),
  )
  assert.deepEqual(
    done.calls.map(([name]) => name),
    ['mind.witness', 'mind.cleanPass', 'mind.react', 'mind.cleanPass', 'mind.cleanPass'],
  )
  assert.deepEqual(
    done.fresh.map((e) => e.seq),
    seen.map((e) => e.seq),
  )
  assert.ok(await applyRecord(engine, stepped, structuredClone(record)))
  assert.deepEqual(contents(stepped.handle), contents(whole.handle))
  // The page's calls are their own transactions: what failed is taken up where it stopped.
  const left = structuredClone(record)
  const failing = {
    ...engine,
    call: (handle, statement, params) =>
      statement.name === 'mind.react' ? null : engine.call(handle, statement, params),
  }
  assert.equal(await applyRecord(failing, broken, left), null)
  assert.deepEqual(
    left.felt.map((e) => e.seq),
    [1, 2, 3],
  )
  assert.ok(await applyRecord(engine, broken, left))
  assert.deepEqual(contents(broken.handle), contents(whole.handle))
})

// The engine as the page reaches it through the race worker, with the messages it sends.
async function remote() {
  const dispatch = raceHost(await mindEngine({ timeoutMs: 0 }))
  const sent = []
  const worker = {
    postMessage(message) {
      sent.push(message)
      const { id, ...request } = structuredClone(message)
      queueMicrotask(async () => {
        let data
        try {
          data = { id, result: await dispatch(request), took: 0.2 }
        } catch (error) {
          data = { id, error: error.message, took: 0.2 }
        }
        worker.onmessage({ data: structuredClone(data) })
      })
    },
    terminate() {},
  }
  return { sent, engine: await connectRace(worker) }
}

for (const [who, mind] of [
  ['', PRESENT],
  [', and by default nothing else', {}],
])
  test(
    'a turn sends its decision read and at most one message of writes, and reads no traffic back' + who,
    async (t) => {
      const { sent, engine: page } = await remote()
      const heat = new Heat(course, entries(), { seed: 4, rules: '2' })
      const field = await openMinds(page, heat, { ...mind, lines, lattice, world: () => world, callMs: 1 })
      t.after(() => field.close())
      const named = (from) =>
        sent
          .slice(from)
          .map((m) => (m.op === 'call' ? m.statement : m.op))
          .filter((n) => n !== 'free')
      for (let i = 0; i < 1500; i++) {
        field.frame()
        await settle()
        await field.settle()
        heat.update(dt, new Set(), 0)
      }
      const { stats } = field
      assert.ok(stats.turns > 200)
      assert.equal(stats.finished, stats.turns)
      // What came before the first decision loaded the graphs.
      const start = sent.findIndex((m) => m.statement === 'mind.turn')
      const calls = named(start)
      // Nothing is written outside a record, and no turn makes two.
      const old = [
        'map.replan',
        'mind.rank',
        'begin',
        'commit',
        'abort',
        'mind.shortcut',
        'mind.tryLine',
        'map.trialRoute',
      ]
      const reads = new Set(['mind.turn', 'record', ...(mind.routes ? old : ['mind.turnAhead'])])
      assert.deepEqual(
        [...new Set(calls)].filter((n) => !reads.has(n)),
        [],
      )
      // The only other transaction is a shortcut trial, which always rolls back.
      for (const m of sent.slice(start)) if (m.op === 'begin') assert.equal(m.rollback, true)
      const { committed, failed, empty, unread, dropped } = stats.records
      assert.equal(calls.filter((n) => n === 'record').length, committed)
      assert.ok(committed > 50 && empty > 50, `${committed} committed, ${empty} empty`)
      assert.equal(committed + empty, stats.finished)
      assert.deepEqual([failed, unread, dropped], [0, 0, 0])
      // With no debug view attached the traffic is never sent or written.
      for (const m of sent.slice(start)) for (const r of m.records ?? []) assert.equal(r.traffic, null)
      for (const name of traffic) assert.equal(stats.recorded[name], undefined)
      assert.ok(stats.recorded[mind.routes ? 'mind.recordSnow' : 'mind.sawSnow'] > 0)
      if (!mind.routes) {
        assert.equal(calls.filter((n) => n.startsWith('mind.turn')).length, stats.turns)
        for (const name of ['mind.recordSnow', 'map.reprice']) assert.equal(stats.recorded[name], undefined)
      }
      assert.equal(
        stats.onTime + stats.late + stats.missed + heat.riders.filter((r) => r).length >= stats.turns,
        true,
      )

      // A debug view brings it back from the next turn on.
      field.watch()
      for (let i = 0; i < 60; i++) {
        field.frame()
        await settle()
        heat.update(dt, new Set(), 0)
      }
      assert.ok(stats.recorded['mind.perceive'] > 0)
    },
  )

test('a heat with no view attached never writes the traffic, by either path', async () => {
  for (const worker of [true, false]) {
    const db = await mindEngine({ worker })
    const own = await courseWorld(db, course)
    const { heat, field } = await runMindHeat(course, entries(), {
      seed: 4,
      engine: db,
      world: own,
      lines,
      lattice,
    })
    assert.ok(heat.done)
    assert.ok(field.stats.turns > 1000)
    for (const name of traffic) assert.equal(field.stats.calls[name], undefined)
    await own.free()
  }
})

for (const [who, mind] of [
  ['', PRESENT],
  [', by default', {}],
])
  test(
    'one record a turn races the same heat as a call per statement, and its tape replays without Relate' +
      who,
    async () => {
      const run = async (worker) => {
        const db = await mindEngine({ worker })
        const own = await courseWorld(db, course)
        const graphs = []
        const { heat, field } = await runMindHeat(course, entries(), {
          ...mind,
          seed: 6,
          engine: db,
          world: own,
          lines,
          lattice,
          each: (h, f) => h.done && graphs.push(...f.minds().map(({ mind }) => contents(mind.handle))),
        })
        await own.free()
        return { heat, stats: field.stats, graphs }
      }
      const one = await run(true)
      const many = await run(false)
      assert.ok(one.heat.intents.length > (mind.routes ? 100 : 20))
      assert.deepEqual(one.heat.intents, many.heat.intents)
      assert.deepEqual(one.heat.events, many.heat.events)
      assert.deepEqual(finishes(one.heat), finishes(many.heat))
      assert.deepEqual(one.graphs, many.graphs)
      assert.deepEqual(one.stats.records, many.stats.records)

      const again = new Heat(course, entries(), { seed: 6, rules: '2' })
      tapedMinds(again, one.heat.intents)
      while (!again.done) again.update(dt, new Set(), 0)
      assert.deepEqual(finishes(again), finishes(one.heat))
      assert.deepEqual(again.events, one.heat.events)
    },
  )

// A field of one rider at an ice patch whose records fail while `failing()` says so.
async function faulty(t, failing, { failRead, ...options } = {}) {
  const db = await mindEngine({ worker: true })
  const messages = []
  let reads = 0
  const slow = {
    ...db,
    async call(handle, statement, ...rest) {
      if (statement === catalog.turn && ++reads === failRead) throw new Error('mind.turn: test failure')
      return db.call(handle, statement, ...rest)
    },
    async record(handle, message, samples) {
      messages.push(structuredClone(message))
      if (await failing(messages.length)) throw new Error('mind.sawSnow: test failure')
      return db.record(handle, message, samples)
    },
  }
  const patch = world.hazards.find((h) => h.ice > 0.3 && h.lane === 4 && h.st > 4)
  const heat = new Heat(course, entries(1), { seed: 4, rules: '2' })
  Object.assign(heat.riders[0].race, { phase: 'ski', d: (patch.st - 1) * 10 })
  const field = await openMinds(slow, heat, {
    ...options,
    lines,
    lattice,
    callMs: 1,
    budgetMs: Infinity,
    world: () => ({ hazards: [patch] }),
  })
  t.after(() => field.close())
  const step = async () => {
    field.frame()
    await settle()
    heat.update(dt, new Set(), 0)
  }
  return { field, heat, patch, messages, step, mind: field.minds()[0].mind }
}

// The next turn starts from the newest record that waits, so nothing here shows when the rider's bookkeeping
// moves on. For the strikes it does matter: tests/mind-trees.test.js holds that no turn asks for a tree, and
// no source hears of one, before the record is written.
test('a failed record is sent again before the next turn’s, unchanged, until it is written', async (t) => {
  const { field, messages, step, mind, patch } = await faulty(t, (n) => n <= 2)
  for (let i = 0; i < 300 && messages.length < 4; i++) await step()
  const { records, errors, finished } = field.stats
  assert.deepEqual([records.failed, records.dropped, errors], [2, 0, 2])
  assert.deepEqual(records.reasons, { 'mind.sawSnow': 2 })
  assert.equal(records.committed + records.failed + records.empty, finished)
  // The first turn's sighting is sent again, first and with its own time, and only once written.
  const [first, second, third, fourth] = messages.map((m) => m.records)
  assert.ok(first[0].saw.length)
  assert.deepEqual(second[0], first[0])
  assert.deepEqual(third[0], first[0])
  assert.ok(!fourth.some((r) => r.t === first[0].t))
  assert.deepEqual(
    read(mind.handle, 'MATCH (b:Belief) WHERE b.key = $key RETURN b.source AS source', {
      key: 'ice@' + patch.key,
    }),
    [{ source: 'saw' }],
  )
})

for (const [who, mind] of [
  ['', PRESENT],
  [', by default', {}],
])
  test(
    'a record that can never be written is dropped after three turns, and what it held is counted' + who,
    async (t) => {
      const { field, messages, step } = await faulty(t, () => true, mind)
      for (let i = 0; i < 600 && messages.length < 8; i++) await step()
      const { records } = field.stats
      assert.ok(Math.max(...messages.map((m) => m.records.length)) <= 4)
      assert.equal(records.committed, 0)
      assert.ok(records.dropped > 0)
      // The rider still decides from what its graph held, and plans on it where it steers by a route.
      if (mind.routes) assert.ok(field.stats.recorded['map.replan'] >= 1)
      else assert.equal(field.stats.recorded['map.replan'], undefined)
      assert.equal(field.stats.missed, 0)
      // Closing counts what was still waiting.
      const { dropped } = records
      await field.close()
      assert.ok(records.dropped > dropped)
    },
  )

test('a turn that outlives the close counts what it could not write', async (t) => {
  let fail
  const { field, messages, step } = await faulty(t, () => new Promise((resolve) => (fail = resolve)))
  for (let i = 0; i < 300 && !fail; i++) await step()
  assert.ok(field.busy)
  const made = messages[0].records[0].saw.length
  assert.ok(made > 0)
  await field.close()
  assert.ok(field.busy)
  assert.equal(field.stats.records.dropped, 0)
  fail(true)
  await field.settle()
  assert.equal(field.stats.records.failed, 1)
  assert.ok(field.stats.records.dropped >= made)
})

test('every finished turn is counted once, also one whose decision read throws', async (t) => {
  const { field, step } = await faulty(t, (n) => n === 2, { failRead: 3 })
  while (field.stats.turns < 12) await step()
  await field.settle()
  const { committed, failed, empty, unread } = field.stats.records
  assert.equal(unread, 1)
  assert.equal(failed, 1)
  assert.equal(committed + failed + empty + unread, field.stats.finished)
})

test('a turn whose look at the snow throws is counted as failed, by either path', async (t) => {
  for (const worker of [true, false]) {
    const db = await mindEngine({ worker })
    const own = await courseWorld(db, course)
    let looks = 0
    const broken = {
      ...db,
      async call(handle, statement, ...rest) {
        if (statement.name === 'senses.inView' && ++looks % 3 === 0)
          throw new Error('senses.inView: test failure')
        return db.call(handle, statement, ...rest)
      },
    }
    const heat = new Heat(course, entries(1), { seed: 4, rules: '2' })
    // A world without its stored hazard list is read through the engine.
    const field = await openMinds(broken, heat, {
      lines,
      lattice,
      callMs: 1,
      budgetMs: Infinity,
      world: () => ({ handle: own.handle }),
    })
    t.after(() => field.close().then(() => own.free()))
    for (let i = 0; i < 1500; i++) {
      field.frame()
      await settle()
      heat.update(dt, new Set(), 0)
      const { committed, failed, empty, unread } = field.stats.records
      // At every draw, also between a turn's record and its replan.
      assert.equal(committed + failed + empty + unread, field.stats.finished)
    }
    await field.settle()
    const { records, errors } = field.stats
    assert.ok(looks >= 9, `${looks} looks`)
    assert.equal(records.failed, Math.floor(looks / 3))
    assert.equal(errors, records.failed)
    assert.deepEqual(records.reasons, { 'senses.inView': records.failed })
    assert.deepEqual([records.unread, records.dropped], [0, 0])
  }
})

test('the intent of a dropped record is written by the next one', async (t) => {
  let failing = 0
  // Whether each message was written.
  const wrote = []
  const fails = () => {
    wrote.push(failing <= 0)
    return failing-- > 0
  }
  // The rider rides alone. What it means to do changes often only with a route to follow.
  const { field, heat, messages, step, mind } = await faulty(t, fails, PRESENT)
  const newest = () => messages.flatMap((m) => m.records).findLast((r) => r.intent)
  // When each turn that meant something new did so. An intent taken over has a time of its own.
  const meant = () =>
    messages.flatMap((m) => m.records).flatMap((r) => (r.intent && r.intent.t === undefined ? [r.t] : []))
  const ends = []
  let carried = 0
  for (let round = 0; round < 15 && !heat.done; round++) {
    failing = 8
    for (let i = 0; i < 600 && failing > 0; i++) await step()
    for (let i = 0; i < 14; i++) await step()
    await field.settle()
    const { intent, t: at } = newest()
    if (intent.t !== undefined) carried++
    const { tactic, target, lane, expiry, reason } = intent
    ends.push([read(mind.handle, 'MATCH (:Self)-[i:INTENDS]->() RETURN i.t AS t')[0].t, Math.max(...meant())])
    assert.deepEqual(
      read(
        mind.handle,
        `MATCH (:Self)-[i:INTENDS]->(t:Tactic) RETURN t.name AS tactic, i.target AS target, i.lane AS lane,
         i.expiry AS expiry, i.reason AS reason, i.t AS t`,
      ),
      [{ tactic, target, lane, expiry, reason, t: intent.t ?? at }],
    )
  }
  assert.ok(carried > 0, 'no intent outlived its record')

  const sent = (list) => list.flatMap((m) => m.records)
  const written = sent(messages.filter((_, i) => wrote[i]))
  // The intents written, and any that still waits at the end.
  const reached = new Set(written.flatMap((r) => (r.intent ? [r.intent.t ?? r.t] : [])))
  for (const r of messages.at(-1).records) if (r.intent) reached.add(r.intent.t ?? r.t)
  const replaced = new Set(meant().filter((at) => !reached.has(at)))
  assert.ok(replaced.size > 0, 'no intent was replaced before it was written')
  await t.test('and one that waits does not take the place of a newer one', () => {
    for (const [held, newest] of ends) assert.equal(held, newest)
  })
  await t.test('and one that a newer one replaced does not count as dropped', () => {
    // What was sent and never written, each record once. Those of the last message were written or still wait.
    const kept = new Set([...written, ...messages.at(-1).records].map((r) => r.t))
    const lost = new Map(sent(messages).flatMap((r) => (kept.has(r.t) ? [] : [[r.t, observations(r)]])))
    assert.ok(lost.size > 0)
    assert.equal(
      field.stats.records.dropped,
      [...lost.values()].reduce((n, some) => n + some, 0),
    )
  })
  t.diagnostic(`${carried} carried, ${replaced.size} replaced, ${field.stats.records.dropped} dropped`)
})

test('of two intents that wait when a field closes only the newer counts as dropped', async (t) => {
  const { field, messages, step } = await faulty(t, () => true, PRESENT)
  const waiting = () => messages.at(-1)?.records ?? []
  const intents = () => waiting().filter((r) => r.intent).length
  for (let i = 0; i < 3000 && !(intents() > 1 && !field.busy); i++) await step()
  assert.ok(intents() > 1, 'no two intents waited together')
  const { dropped } = field.stats.records
  const seen = waiting().reduce((sum, r) => sum + observations(r), 0)
  await field.close()
  // The fourth record of a message was the one too many, and its oldest is gone already.
  const gone = waiting().length > 3 ? observations(waiting()[0]) : 0
  assert.equal(field.stats.records.dropped - dropped, seen - gone + 1)
})

test('on simulated time a paced heat repeats exactly, however busy the machine is', async () => {
  const run = async () => {
    let ms = 0
    const db = await mindEngine({ now: () => (ms += 0.35) })
    const own = await courseWorld(db, course)
    const { heat, field } = await runMindHeat(course, entries(), {
      seed: 5,
      engine: db,
      world: own,
      lines,
      lattice,
      fps: '30',
    })
    await own.free()
    return {
      intents: heat.intents,
      ends: finishes(heat),
      turns: field.stats.turns,
      ms: field.stats.elapsed(),
    }
  }
  const first = await run()
  assert.ok(first.turns > 200)
  assert.deepEqual(await run(), first)
})

test('the graphs still explain a crash and a grudge when only events with a reader are witnessed', async () => {
  const { field, heat } = await runMindHeat(course, entries(), {
    seed: 4,
    engine: await mindEngine({ worker: true }),
    lines,
    lattice,
    each(h, f) {
      if (!h.done) return
      for (const { id, mind } of f.minds()) {
        for (const e of read(
          mind.handle,
          'MATCH (s:Seen) RETURN s.kind AS kind, s.rider AS rider, s.other AS other',
        )) {
          const team = mind.social.team
          assert.ok(
            (e.kind === 'fall' && e.rider === id) ||
              (e.kind === 'overtake' && e.other === id) ||
              (e.kind === 'shove' && team.includes(e.other)),
            JSON.stringify(e),
          )
        }
      }
      const n = (q) => f.minds().reduce((s, { mind }) => s + read(mind.handle, q)[0].n, 0)
      assert.ok(n('MATCH (:Rival)-[:BECAUSE]->(c:Cause) RETURN count(c) AS n') > 0)
    },
  })
  assert.ok(heat.done)
  assert.equal(field.stats.records.failed, 0)
})
