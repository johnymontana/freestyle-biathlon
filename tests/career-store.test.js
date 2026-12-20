// The career store's worker side and page client (#70, ADR 0047), run in Node on a MessageChannel
// with the Node engine standing in for the durable store. tests/browser/career.spec.js runs the
// real worker in browsers.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MessageChannel } from 'node:worker_threads'
import { isWasmTrap, loadEngine } from '../scripts/relate/engine.mjs'
import { DUMP_FORMAT, careerHost, dump, load, migrate, named, serve } from '../src/relate/career-host.js'
import { careerLine, openCareer } from '../src/relate/career.js'
import { careerSlot } from '../src/relate/career-slot.js'
import { Profile } from '../src/profile.js'
import { SCHEMA, catalog, engineVersion, migrations } from '../src/relate/statements/career.js'
import { statement } from '../src/relate/statements/index.js'

const engine = { ...(await loadEngine()), isWasmTrap }
// The engine's own version, which the store records in :Meta.
const VERSION = JSON.parse(new engine.RelateDb().execute(engineVersion.text, null)).rows[0].version
const meta = [{ schema: SCHEMA, engine: VERSION }]

// A Web Locks stand-in shared by the "tabs" of one test.
function lockManager() {
  const held = new Set()
  return {
    async request(name, { ifAvailable }, cb) {
      assert.ok(ifAvailable)
      if (held.has(name)) return cb(null)
      held.add(name)
      try {
        return await cb({ name })
      } finally {
        held.delete(name)
      }
    },
  }
}

// An IndexedDB stand-in: one record, cloned like structured clone.
function memoryIdb({ failLoad = false, failSave = false } = {}) {
  const idb = {
    record: null,
    load: async () => {
      if (failLoad) throw new Error('IndexedDB blocked')
      return idb.record && structuredClone(idb.record)
    },
    save: async (file) => {
      if (failSave) throw new Error('Quota')
      idb.record = structuredClone(file)
    },
  }
  return idb
}

// One "device": a durable store that outlives tabs, kept as a dump between opens. `commits` counts
// the engine's own commits on it, migrations included.
function device({ durable = true } = {}) {
  let saved = null
  const d = {
    commits: 0,
    locks: lockManager(),
    idb: memoryIdb(),
    handle: null,
    openDurable: async (e) => {
      if (!durable) throw new Error('No origin private file system')
      const db = new e.RelateDb()
      if (saved) load(db, saved)
      const commit = db.commit.bind(db)
      db.commit = () => {
        commit()
        d.commits++
        saved = dump(db)
      }
      d.handle = db
      return db
    },
    get saved() {
      return saved
    },
  }
  return d
}

// A worker stand-in: the host serves one end of a channel, the client gets the other.
function spawner(options) {
  const spawned = []
  const spawn = () => {
    const { port1, port2 } = new MessageChannel()
    const host = careerHost({ start: async () => engine, ...options })
    serve(host, port1)
    const worker = {
      host,
      postMessage: (m) => port2.postMessage(m),
      set onmessage(fn) {
        port2.onmessage = fn
      },
      onerror: null,
      terminate() {
        host.close()
        port1.close()
        port2.close()
      },
    }
    spawned.push(worker)
    return worker
  }
  return { spawn, spawned }
}

const riders = [
  { id: 'you', name: 'You', kind: 'player' },
  { id: 'kai', name: 'Kai', kind: 'ai' },
]
const saveRiders = (list) => (tx) => tx.call('career.saveRiders', { riders: list })

test('the page may name only catalog statements, and migrations go one schema at a time', () => {
  assert.equal(migrations.length, SCHEMA)
  for (const s of [...catalog.reads, ...catalog.writes]) assert.equal(named.get(s.name), s)
  for (const step of migrations.flat()) assert.ok(!named.has(step.name), step.name)
})

test('data written in one session is read in the next', async () => {
  const d = device()
  const first = await openCareer(spawner(d))
  assert.equal(first.status, 'durable')
  assert.equal(careerLine(first), 'Career saved on this device.')
  const wrote = await first.transaction(async (tx) => {
    await saveRiders(riders)(tx)
    return 'ok'
  })
  assert.equal(wrote, 'ok')
  first.close()
  const second = await openCareer(spawner(d))
  assert.equal(second.status, 'durable')
  assert.deepEqual(
    (await second.call('career.riders')).map((r) => r.id),
    ['kai', 'you'],
  )
  assert.deepEqual(await second.call('career.readMeta'), meta)
  second.close()
})

test('a session of heats makes one durable commit per heat, after the migration at open', async () => {
  const d = device()
  const career = await openCareer(spawner(d))
  assert.equal(d.commits, SCHEMA, 'one commit per migration step at open')
  for (let heat = 0; heat < 12; heat++)
    await career.transaction(async (tx) => {
      await saveRiders([{ id: 'r' + heat, name: 'R', kind: 'ai' }])(tx)
      await saveRiders(riders)(tx)
    })
  // A failed heat write rolls back and commits nothing.
  assert.equal(
    await career.transaction(async (tx) => {
      await saveRiders(riders)(tx)
      throw new Error('no moments')
    }),
    null,
  )
  assert.equal(d.commits, SCHEMA + 12)
  const stats = await career.stats()
  assert.deepEqual([stats.commits, stats.rollbacks], [12, 1])
  assert.equal((await career.call('career.riders')).length, 14)
  career.close()
})

test('the worker refuses Cypher text, unknown names and writes outside their transaction', async () => {
  const career = await openCareer(spawner(device()))
  assert.equal(await career.call('MATCH (n) DETACH DELETE n'), null)
  assert.equal(await career.call('career.saveRiders', { riders }), null)
  // A plain call cannot join another caller's open transaction.
  await career.transaction(async (tx) => {
    const stray = [{ id: 'x', name: 'X', kind: 'ai' }]
    assert.equal(await career.call('career.saveRiders', { riders: stray }), null)
    await saveRiders(riders)(tx)
  })
  assert.deepEqual(
    (await career.call('career.riders')).map((r) => r.id),
    ['kai', 'you'],
  )
  assert.equal(career.status, 'durable')
  career.close()
})

test('a commit that fails without a trap rolls back, and the next heat still writes', async () => {
  const d = device()
  const career = await openCareer(spawner(d))
  const commit = d.handle.commit
  d.handle.commit = () => {
    d.handle.commit = commit
    throw new Error('Disk full')
  }
  assert.equal(await career.transaction(saveRiders(riders)), null)
  assert.deepEqual(await career.call('career.riders'), [])
  assert.deepEqual(await career.transaction(saveRiders(riders)), [])
  assert.equal((await career.call('career.riders')).length, 2)
  career.close()
})

test('a second tab gets none while the first holds the lock, without starting Relate', async () => {
  const d = device()
  const first = await openCareer(spawner(d))
  let started = 0
  const start = async () => (started++, engine)
  const second = await openCareer(spawner({ ...d, start }))
  assert.equal(first.status, 'durable')
  assert.deepEqual([second.status, second.reason], ['none', 'locked'])
  assert.equal(started, 0)
  assert.equal(careerLine(second), 'Another tab holds the career.')
  assert.equal(await second.call('career.riders'), null)
  assert.equal(await second.transaction(async () => 'never'), null)
  first.close()
  // A tab opened after the first closed gets the career.
  const third = await openCareer(spawner(d))
  assert.equal(third.status, 'durable')
  third.close()
})

test('a failing Web Locks API is unsupported, not another tab', async () => {
  const locks = { request: () => Promise.reject(new DOMException('opaque origin', 'SecurityError')) }
  const career = await openCareer(spawner({ ...device(), locks }))
  assert.deepEqual([career.status, career.reason], ['none', 'unsupported'])
  assert.equal(careerLine(career), 'Career unavailable.')
  assert.equal((await openCareer(spawner({ ...device(), locks: undefined }))).reason, 'unsupported')
})

test('without the file system the career lives in memory and survives a reload through IndexedDB', async () => {
  const d = device({ durable: false })
  const first = await openCareer(spawner(d))
  assert.equal(first.status, 'memory')
  assert.equal(careerLine(first), 'Career saved in this browser.')
  await first.transaction(saveRiders(riders))
  assert.equal(d.idb.record.format, DUMP_FORMAT)
  assert.equal((await first.stats()).saves, 1)
  first.close()
  const second = await openCareer(spawner(d))
  assert.equal(second.status, 'memory')
  assert.equal((await second.call('career.riders')).length, 2)
  assert.deepEqual(await second.call('career.readMeta'), meta)
  // The restored store keeps the schema's constraint: a known rider is renamed, not duplicated.
  await second.transaction(saveRiders([{ id: 'kai', name: 'Kai R.', kind: 'ai' }]))
  assert.deepEqual(
    (await second.call('career.riders')).map((r) => r.name),
    ['Kai R.', 'You'],
  )
  second.close()
})

test('a restored dump keeps the uniqueness constraint and indexes of its schema', () => {
  const db = new engine.RelateDb()
  migrate(db)
  db.execute("CREATE (:Rider {id: 'x', name: 'X', kind: 'ai'})", null)
  const copy = new engine.RelateDb()
  load(copy, dump(db))
  const duplicate = JSON.parse(copy.execute("CREATE (:Rider {id: 'x'})", null))
  assert.match(duplicate.error, /ConstraintValidationFailed/)
  const indexes = JSON.parse(copy.execute('SHOW INDEXES', null)).rows.map((r) => r.name)
  for (const name of ['rider_id', 'heat_n', 'heat_run']) assert.ok(indexes.includes(name), name)
  assert.ok(!indexes.some((name) => name.startsWith('restore_')))
  db.free()
  copy.free()
})

test('a failed IndexedDB save keeps the heat for this tab and the line says so', async () => {
  const d = { ...device({ durable: false }), idb: memoryIdb({ failSave: true }) }
  const lines = []
  const career = await openCareer({ ...spawner(d), onChange: (c) => lines.push(careerLine(c)) })
  await career.transaction(saveRiders(riders))
  assert.equal((await career.call('career.riders')).length, 2)
  assert.equal(career.saved, false)
  assert.deepEqual(lines, ['Career lasts until this tab closes.'])
  career.close()
})

test('a dump that will not load stays in place, and this tab starts empty and unsaved', async () => {
  const d = device({ durable: false })
  d.idb.record = { format: DUMP_FORMAT, schema: 1, nodes: [{ id: 1, label: 'Rider' }], rels: 'x' }
  const career = await openCareer(spawner(d))
  assert.equal(career.status, 'memory')
  assert.equal(careerLine(career), 'Career lasts until this tab closes.')
  await career.transaction(saveRiders(riders))
  assert.equal(d.idb.record.rels, 'x', 'the unreadable dump is not saved over')
  career.close()
})

test('with all storage blocked the career is none, and every call resolves to null', async () => {
  const d = { ...device({ durable: false }), idb: memoryIdb({ failLoad: true }) }
  const career = await openCareer(spawner(d))
  assert.deepEqual([career.status, career.reason], ['none', 'storage'])
  assert.equal(careerLine(career), 'Career unavailable.')
  assert.equal(await career.call('career.riders'), null)
  assert.equal(await career.transaction(async () => 1), null)
  // The lock is released for a later tab.
  const later = await openCareer(spawner({ ...d, openDurable: device().openDurable }))
  assert.equal(later.status, 'durable')
  later.close()
})

test('a worker that cannot start, a Relate that fails to load or a silent worker all give none', async () => {
  const failed = await openCareer({
    spawn: () => {
      throw new Error('Workers blocked')
    },
  })
  assert.deepEqual([failed.status, failed.reason], ['none', 'worker'])
  const start = () => Promise.reject(new Error('wasm blocked'))
  const engineless = await openCareer(spawner({ ...device(), start }))
  assert.deepEqual([engineless.status, engineless.reason], ['none', 'engine'])
  const silent = await openCareer({ spawn: () => ({ postMessage() {}, terminate() {} }), openMs: 20 })
  assert.deepEqual([silent.status, silent.reason], ['none', 'timeout'])
})

test('killing the worker mid-session makes pending and later calls resolve to null', async () => {
  const s = spawner(device())
  const lines = []
  const career = await openCareer({ ...s, callMs: 50, onChange: (c) => lines.push(careerLine(c)) })
  assert.equal(career.status, 'durable')
  // The worker stops answering, as when its thread dies without an error event.
  s.spawned[0].postMessage = () => {}
  assert.equal(await career.call('career.riders'), null)
  assert.equal(career.status, 'none')
  assert.deepEqual(lines, ['Career unavailable.'])
  assert.equal(await career.call('career.riders'), null)
  assert.equal(await career.transaction(async () => 1), null)
})

test('a parameter that cannot be cloned fails that call only', async () => {
  const career = await openCareer(spawner(device()))
  assert.equal(await career.call('career.riders', { f: () => 1 }), null)
  assert.equal(career.status, 'durable')
  assert.deepEqual(await career.call('career.riders'), [])
  career.close()
})

test('a trap in the worker engine ends the career for the page, not the game', async () => {
  const d = device()
  const career = await openCareer(spawner(d))
  d.handle.execute = () => {
    throw new WebAssembly.RuntimeError('unreachable')
  }
  assert.equal(await career.call('career.riders'), null)
  assert.deepEqual([career.status, career.reason], ['none', 'failed'])
  assert.equal(await career.call('career.riders'), null)
})

test('a store with a newer schema opens read-only: reads work, writes are skipped', async () => {
  const d = device()
  const first = await openCareer(spawner(d))
  await first.transaction(saveRiders(riders))
  first.close()
  // A newer release migrated the store past this code's schema.
  const newer = structuredClone(d.saved)
  newer.nodes.find((n) => n.label === 'Meta').props.schema = SCHEMA + 1
  const before = d.commits
  const openDurable = async (e) => {
    const db = new e.RelateDb()
    load(db, newer)
    return db
  }
  const career = await openCareer(spawner({ ...d, openDurable }))
  assert.equal(career.status, 'durable')
  assert.equal(career.readOnly, true)
  assert.equal((await career.call('career.riders')).length, 2)
  assert.equal(await career.transaction(saveRiders([])), null)
  assert.equal(d.commits, before)
  career.close()
})

test('a migration that fails rolls back and opens the career read-only at its old schema', async () => {
  const d = device()
  const first = await openCareer(spawner(d))
  await first.transaction(saveRiders(riders))
  first.close()
  const broken = [...migrations, [statement('career.broken', 'MATCH (n) RETURN n.', 'schema', null)]]
  const career = await openCareer(spawner({ ...d, steps: broken }))
  assert.deepEqual([career.status, career.readOnly], ['durable', true])
  assert.deepEqual(await career.call('career.readMeta'), meta)
  assert.equal((await career.call('career.riders')).length, 2)
  career.close()
  // A good second migration runs once, and only once.
  const heatAt = statement('career.heatAt', 'CREATE INDEX heat_at FOR (h:Heat) ON (h.at)', 'schema', null)
  const added = [...migrations, [heatAt]]
  const upgraded = await openCareer(spawner({ ...d, steps: added }))
  assert.equal(upgraded.readOnly, false)
  assert.deepEqual(await upgraded.call('career.readMeta'), [{ schema: SCHEMA + 1, engine: VERSION }])
  upgraded.close()
  const commits = d.commits
  ;(await openCareer(spawner({ ...d, steps: added }))).close()
  assert.equal(d.commits, commits)
})

test('a store that will not open falls back to memory and is never written', async () => {
  const d = device()
  const openDurable = async () => {
    throw new Error('Written by a newer engine')
  }
  const career = await openCareer(spawner({ ...d, openDurable }))
  assert.equal(career.status, 'memory')
  await career.transaction(saveRiders(riders))
  assert.equal(d.commits, 0)
  assert.equal(d.idb.record.format, DUMP_FORMAT)
  career.close()
})

test('a dump round-trips every label and relationship type', () => {
  const db = new engine.RelateDb()
  db.execute(
    `CREATE (a:Rider {id: 'a', name: 'A', kind: 'ai'}), (b:Rider {id: 'b', name: 'B', kind: 'player'}),
       (h:Heat {n: 1, run: 13, course: 'rising-wolf', at: 1, seed: 7}), (s:Stop {site: 'hidden-lake'}),
       (m:Moment {kind: 'pass', t: 3.5, d: 120}), (t:Trait {skill: 0.5, risk: 0.2, aggression: 0.1,
         accuracy: 0.9, flair: 0.4, asOf: 1}), (:Meta {schema: 1, engine: '1.7.0'}),
       (a)-[:RODE {pos: 1, time: 90.5, score: 1200}]->(h), (b)-[:RODE {pos: 2, time: 91, score: 1000}]->(h),
       (a)-[:BEAT {n: 3}]->(b), (m)-[:IN]->(h), (m)-[:BY]->(a), (m)-[:PASSED]->(b),
       (h)-[:AT_STOP]->(s), (a)-[:PERSONA]->(t)`,
    null,
  )
  const before = dump(db)
  const copy = new engine.RelateDb()
  load(copy, structuredClone(before))
  const after = dump(copy)
  const order = (x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1)
  const shape = ({ nodes, rels }) => ({
    nodes: nodes.map(({ label, props }) => ({ label, props })).sort(order),
    rels: rels.map(({ type, props }) => ({ type, props })).sort(order),
  })
  assert.deepEqual(shape(after), shape(before))
  assert.equal(after.rels.length, 8)
  // No restore keys are left behind.
  assert.ok(after.nodes.every((n) => !('_k' in n.props)))
  db.free()
  copy.free()
})

test('the slot opens the career once, at the first heat, and asks for persistence once', async () => {
  const store = new Map()
  const storage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  }
  const d = device()
  let loads = 0
  let asked = 0
  const lines = []
  const slot = () =>
    careerSlot(
      async () => {
        loads++
        return { careerLine, openCareer: (options) => openCareer({ ...spawner(d), ...options }) }
      },
      {
        profile: new Profile({ storage, courses: [], siteIds: [] }),
        storage: { persist: async () => (asked++, true) },
        onLine: (text) => lines.push(text),
      },
    )
  const first = slot()
  assert.equal(loads, 0, 'nothing opens before a heat')
  const career = await first.afterHeat()
  await first.afterHeat()
  assert.equal(loads, 1)
  assert.equal(asked, 1)
  assert.deepEqual(lines, ['Career saved on this device.'])
  assert.deepEqual(JSON.parse(store.get('glacier.profile.v1')).onboarding, { career: true, persist: true })
  // The line follows the career when it ends.
  career.close()
  assert.deepEqual(lines, ['Career saved on this device.', 'Career unavailable.'])
  // A later page load on the same profile does not ask again.
  const again = await slot().afterHeat()
  assert.equal(asked, 1)
  again.close()
  // A module that fails to load gives the unavailable line and no career.
  const broken = careerSlot(() => Promise.reject(new Error('offline')), {
    profile: new Profile({ storage, courses: [], siteIds: [] }),
    storage: {},
    onLine: (text) => lines.push(text),
  })
  assert.equal(await broken.afterHeat(), null)
  assert.equal(lines.at(-1), 'Career unavailable.')
})
