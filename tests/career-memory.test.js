// #381. Exercise the worker channel, durable and fallback reopens, and the
// actual settings slot. No renderer or separate per-rival store is involved.
import assert from 'node:assert/strict'
import test from 'node:test'
import * as client from '../src/relate/career.js'
import { careerSlot } from '../src/relate/career-slot.js'
import { SCHEMA, SHAPE } from '../src/relate/career-shape.js'
import { MIND_BYTES, MIND_VERSION } from '../src/relate/mind-record.js'
import { device, spawner } from './career-fixtures.js'

function page(d) {
  return careerSlot(
    async () => ({ ...client, openCareer: (opts) => client.openCareer({ ...spawner(d), ...opts }) }),
    { profile: { data: { onboarding: {} }, save() {} } },
  )
}

const record = (rider, heat = 1) => ({
  rider,
  version: MIND_VERSION,
  heat,
  feelings: [{ id: 'player', respect: 0.55, grudge: 0.45, quiet: 0, wins: 0, losses: 3 }],
  scars: [{ course: 'rising-wolf', run: 13, heat, tactic: 'block', d: 400, x: 2 }],
  habits: [],
  payoffs: [],
  beliefs: [],
  revisions: [],
  episodes: [],
})
const capture = (ids) => ({
  course: { id: 'rising-wolf', run: 13 },
  seed: 5,
  events: [],
  riders: ['you', ...ids].map((id) => ({ id, name: id, player: id === 'you' })),
  result: ['you', ...ids].map((id, i) => ({
    id,
    place: i + 1,
    finished: true,
    time: 145 + i,
    score: 4600 - i,
  })),
})

for (const durable of [true, false])
  test(
    'one career commit saves the field, and forgetting preserves the races (' +
      (durable ? 'durable' : 'memory') +
      ')',
    async (t) => {
      const d = device({ durable })
      const ids = ['alex', 'bea']
      const memories = new Map(ids.map((id) => [id, record(id)]))
      const first = page(d)
      const before = await first.open()
      t.after(() => before.close())
      assert.deepEqual(await first.loadRivals(ids), new Map())
      assert.equal(await first.recordHeat(capture(ids), { memories }), 1)
      assert.equal((await before.stats()).commits, 1)
      const locked = page(d)
      assert.deepEqual(await locked.loadRivals(ids), new Map())
      assert.equal(await locked.forgetRivals(null), false)
      before.close()

      const second = page(d)
      const career = await second.open()
      t.after(() => career.close())
      assert.deepEqual(await second.loadRivals(ids), memories)
      const replacement = new Map([['alex', record('alex', 2)]])
      const save = second.recordHeat(capture(ids), { memories: replacement })
      const load = second.loadRivals(['alex'])
      assert.equal(await save, 2)
      assert.deepEqual(await load, replacement)
      assert.equal((await career.exportFile()).nodes.filter((n) => n.label === 'MindMemory').length, 2)
      const standings = () => career.call('career.headToHead', { a: 'player', b: 'alex' })
      assert.deepEqual(await standings(), [{ wins: 2, losses: 0 }])
      assert.equal(await second.forgetRivals(undefined), false)
      assert.equal(await second.forgetRivals('alex'), true)
      assert.deepEqual(await second.loadRivals(ids), new Map([['bea', record('bea')]]))
      assert.equal(await second.forgetRivals(null), true)
      assert.equal((await career.call('career.counts'))[0].heats, 2)
      assert.deepEqual(await standings(), [{ wins: 2, losses: 0 }])
      career.close()
      const third = page(d)
      t.after(async () => (await third.open()).close())
      assert.deepEqual(await third.loadRivals(ids), new Map())
    },
  )

test('backups check every saved row before restore, and schema 1 imports without memories', async (t) => {
  const slot = page(device())
  const career = await slot.open()
  t.after(() => career.close())
  const rows = new Map([['alex', record('alex')]])
  await slot.recordHeat(capture(['alex']), { memories: rows })
  const text = await slot.backup()
  assert.equal(client.checkBackup(text).ok, true)
  const alter = (change) => {
    const file = JSON.parse(text)
    const n = file.nodes.find((n) => n.label === 'MindMemory')
    change(n, file)
    return JSON.stringify(file)
  }
  const invalid = [
    alter((n) => (n.props.rows = 'not JSON')),
    alter((n) => (n.props.rider = 'bea')),
    alter((n) => (n.props.rows = JSON.stringify({ ...record('alex'), Seen: [] }))),
    alter((n) => (n.props.rows = JSON.stringify({ ...record('alex'), scars: [{ d: 3 }] }))),
    alter((n) => (n.props.rows = ' '.repeat(MIND_BYTES) + n.props.rows)),
    alter((n) => (n.props.version = MIND_VERSION + 1)),
    alter((n, file) => file.nodes.push({ ...n, id: 999 })),
    alter((n, file) => (file.nodes.find((x) => x.props.id === 'alex').props.kind = 'player')),
  ]
  for (const bad of invalid) {
    assert.equal(client.checkBackup(bad).ok, false)
    assert.ok((await slot.restore(bad)).error)
  }
  assert.deepEqual(await slot.loadRivals(['alex']), rows)
  await slot.forgetRivals(null)
  assert.equal((await slot.restore(text)).counts.heats, 1)
  assert.deepEqual(await slot.loadRivals(['alex']), rows)
  const stale = alter((n) => (n.props.version = MIND_VERSION - 1))
  assert.equal((await slot.restore(stale)).counts.heats, 1)
  assert.equal((await slot.loadRivals(['alex'])).size, 0)
  const old = alter((n, file) => {
    file.schema = file.nodes.find((x) => x.label === 'Meta').props.schema = 1
    file.nodes = file.nodes.filter((x) => x !== n)
  })
  assert.equal((await slot.restore(old)).counts.heats, 1)
  assert.equal((await career.exportFile()).schema, SCHEMA)
})

test('a failed worker read stays distinct from a successful empty load', async (t) => {
  const slot = page(device())
  const career = await slot.open()
  t.after(() => career.close())
  assert.deepEqual(await slot.loadRivals(['alex']), new Map())
  t.mock.method(career, 'call', async () => null)
  assert.equal(await slot.loadRivals(['alex']), null)
})

test('forget and restore follow unfinished snapshots, and a failed write does not block reads', async (t) => {
  const slot = page(device())
  const career = await slot.open()
  t.after(() => career.close())
  const ids = ['alex']
  const original = new Map([['alex', record('alex')]])
  const commit = (memories) => slot.recordHeat(capture(ids), { memories })
  await commit(original)
  const backup = await slot.backup()
  for (const restore of [false, true]) {
    const snapshot = Promise.withResolvers()
    const saving = slot.settle(null, snapshot.promise, commit)
    const change = restore ? slot.restore(backup) : slot.forgetRivals('alex')
    snapshot.resolve(new Map([['alex', record('alex', 2)]]))
    await Promise.all([saving, change])
    assert.deepEqual(await slot.loadRivals(ids), restore ? original : new Map())
  }
  const warn = t.mock.method(console, 'warn', () => {})
  slot.settle(null, null, () => Promise.reject(new Error('write failed')))
  assert.deepEqual(await slot.loadRivals(ids), original)
  assert.equal(warn.mock.callCount(), 1)
})

test('seven full-size memories save and restore as one field without trapping the worker', async (t) => {
  const slot = page(device({ reopen: false }))
  const career = await slot.open()
  t.after(() => career.close())
  const ids = Array.from({ length: 7 }, (_, i) => 'rider-' + i)
  const memories = new Map(ids.map((id) => [id, record(id)]))
  const bytes = (row) => new TextEncoder().encode(JSON.stringify(row)).length
  for (const m of memories.values()) {
    const scar = m.scars[0]
    const extra = Math.floor((MIND_BYTES - bytes(m)) / (bytes(scar) + 1))
    m.scars.push(...Array.from({ length: extra }, () => ({ ...scar })))
    // Use the remaining bytes in two valid course identifiers.
    const left = MIND_BYTES - bytes(m)
    m.scars[0].course += 'a'.repeat(Math.floor(left / 2))
    m.scars[1].course += 'a'.repeat(Math.ceil(left / 2))
    assert.equal(bytes(m), MIND_BYTES)
  }
  assert.equal(await slot.recordHeat(capture(ids), { memories }), 1)
  const text = await slot.backup()
  assert.equal((await slot.restore(text)).counts.heats, 1)
  const loaded = await slot.loadRivals(ids)
  assert.equal(loaded.size, 7)
  for (const id of ids) assert.deepEqual(loaded.get(id), memories.get(id))
})

test('the worker writes and reads 500 memory rows in one call each', async (t) => {
  const slot = page(device({ reopen: false }))
  const career = await slot.open()
  t.after(() => career.close())
  const ids = Array.from({ length: 500 }, (_, i) => 'rider-' + i)
  const memories = new Map(ids.map((id) => [id, record(id)]))
  const rows = client.heatRecord(capture(ids), { memories })
  assert.equal(rows.memories.length, 500)
  assert.equal(
    await career.transaction(async (tx) => {
      await tx.call('career.saveRiders', { riders: rows.riders })
      await tx.call('career.saveRivals', { memories: rows.memories })
      return true
    }),
    true,
  )
  assert.deepEqual(await slot.loadRivals(ids), memories)
})

test('fifty heats replace the same eight saved minds within the backup limits', async (t) => {
  const slot = page(device({ reopen: false }))
  const career = await slot.open()
  t.after(() => career.close())
  const ids = Array.from({ length: 8 }, (_, i) => 'rider-' + i)
  let memories
  for (let i = 1; i <= 50; i++) {
    memories = new Map(ids.map((id) => [id, record(id, i)]))
    // A larger last batch exercises the worker and backup string limits,
    // including the extra escaping in the enclosing career JSON.
    if (i === 50)
      for (const m of memories.values())
        m.scars = Array.from({ length: 500 }, (_, d) => ({ ...m.scars[0], d }))
    assert.equal(await slot.recordHeat(capture(ids), { memories }), i)
  }
  const text = await slot.backup()
  const file = JSON.parse(text)
  const bytes = new TextEncoder().encode(text).length
  assert.ok(bytes < SHAPE.maxBytes)
  assert.equal(client.checkBackup(text).ok, true)
  const saved = file.nodes.filter((n) => n.label === 'MindMemory')
  assert.equal(saved.length, 8)
  assert.ok(saved.every((n) => new TextEncoder().encode(n.props.rows).length <= MIND_BYTES))
  const start = performance.now()
  const loaded = await slot.loadRivals(ids)
  t.diagnostic(
    JSON.stringify({
      bytes,
      nodes: file.nodes.length,
      links: file.rels.length,
      loadMs: performance.now() - start,
    }),
  )
  assert.deepEqual(loaded, memories)
})
