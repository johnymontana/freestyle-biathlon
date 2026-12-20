import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  RelateError,
  batches,
  buildDb,
  isWasmTrap,
  loadEngine,
  rows,
  run,
  script,
  withDb,
} from '../scripts/relate/engine.mjs'
import { atLeast } from '../scripts/relate/cli.mjs'
import { sample } from '../scripts/relate/measure.mjs'
import { KINDS, statement } from '../src/relate/statements/index.js'

const { RelateDb } = await loadEngine()
const q = (text) => ({ name: 'test', text })

function seeded() {
  const db = new RelateDb()
  script(db, [
    q('CREATE (:Parent {id: 1}), (:Parent {id: 2}), (:Parent {id: 3})'),
    q('MATCH (p:Parent) UNWIND range(1, 4) AS k CREATE (:Child {k: k})-[:IN]->(p)'),
  ])
  return db
}

test('creates nodes and passes parameters', () => {
  const db = new RelateDb()
  run(db, q('CREATE (:Thing {n: $n})'), { n: 7 })
  assert.deepEqual(rows(db, q('MATCH (t:Thing) RETURN t.n AS n')), [{ n: 7 }])
  db.free()
})

test('an error envelope becomes a RelateError', () => {
  const db = new RelateDb()
  const bad = q('NOT CYPHER')
  assert.throws(
    () => run(db, bad),
    (error) =>
      error instanceof RelateError && error.statement === bad && typeof error.detail.error === 'string',
  )
  db.free()
})

test('free() releases the handle', () => {
  const db = new RelateDb()
  db.free()
  assert.throws(() => db.execute('RETURN 1', null))
})

test('begin, rollback and commit follow the type definitions', () => {
  const db = new RelateDb()
  const count = () => rows(db, q('MATCH (x:X) RETURN count(*) AS n'))[0].n
  db.begin()
  assert.throws(() => db.begin(), /already in a transaction/)
  run(db, q('CREATE (:X)'))
  db.rollback()
  assert.equal(count(), 0)
  assert.throws(() => db.rollback(), /no transaction/)
  db.begin()
  run(db, q('CREATE (:X)'))
  db.commit()
  assert.equal(count(), 1)
  assert.throws(() => db.commit(), /no transaction/)
  db.free()
})

const where = q(`MATCH (p:Parent {id: 1}) UNWIND range(1, $n) AS i
  MATCH (c:Child)-[:IN]->(p) WHERE c.k = i % 4 + 1 RETURN count(*) AS n`)
const inline = q(`MATCH (p:Parent {id: 1}) UNWIND range(1, $n) AS i
  MATCH (c:Child {k: i % 4 + 1})-[:IN]->(p) RETURN count(*) AS n`)

test('relatedb/relate#2165: the WHERE form returns 500 for 500 rows', () => {
  const db = seeded()
  assert.equal(rows(db, where, { n: 500 })[0].n, 500)
  db.free()
})

test('relatedb/relate#2165: the inline form succeeds at 128 rows', { todo: true }, () => {
  const db = seeded()
  assert.equal(rows(db, inline, { n: 128 })[0].n, 128)
  db.free()
})

test('statement catalog entries are frozen and kinded', () => {
  const s = statement('a', 'RETURN 1', 'read', 5)
  assert.ok(Object.isFrozen(s))
  assert.ok(KINDS.includes(s.kind))
  assert.throws(() => statement('b', 'RETURN 1', 'oops', 5))
})

test('only scripts/relate/engine.mjs imports @relate/relate-wasm', () => {
  const root = resolve(fileURLToPath(import.meta.url), '../..')
  const allowed = new Set(['scripts/relate/engine.mjs', 'src/relate/boot.js'])
  const offenders = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (/\.(m?js|html)$/.test(entry.name)) {
        const rel = relative(root, path)
        if (!allowed.has(rel) && /['"]@relate\/relate-wasm/.test(readFileSync(path, 'utf8')))
          offenders.push(rel)
      }
    }
  }
  for (const dir of ['src', 'scripts', 'tests']) walk(join(root, dir))
  assert.deepEqual(offenders, [])
})

globalThis.__RELATE__ = false
const { createEngine, enabled, loadRelate } = await import('../src/relate/engine.js')

test('the browser engine stays off without __RELATE__', async () => {
  assert.equal(enabled, false)
  assert.equal(await loadRelate(), null)
})

test('the browser engine runs statements, transactions and timing', async () => {
  const engine = createEngine({ RelateDb, isWasmTrap })
  const db = engine.create()
  await engine.transaction(db, (tx) => tx.call(q('CREATE (:Thing {n: $n})'), { n: 3 }))
  await assert.rejects(
    engine.transaction(db, () => Promise.reject(new Error('stop'))),
    /stop/,
  )
  // The first read on a handle compiles cold and can pass the 8 ms race timeout on a busy runner.
  // This test checks what reads return, not how fast, so lift the timeout the transactions restored.
  db.setStatementTimeout(0)
  assert.deepEqual(await engine.call(db, q('MATCH (t:Thing) RETURN t.n AS n')), [{ n: 3 }])
  await assert.rejects(engine.call(db, q('NOT CYPHER')), /^RelateError: test: syntax error/)
  await engine.warm([[q('MATCH (t:Thing) RETURN t.n AS n')]])
  assert.ok(engine.spent() > 0)
  assert.equal(engine.spent(), 0)
  await engine.free(db)
})

test('a trapped engine resolves later calls with null and the caller continues', async () => {
  class TrappingDb {
    setStatementTimeout() {}
    execute() {
      throw new WebAssembly.RuntimeError('unreachable')
    }
  }
  const engine = createEngine({ RelateDb: TrappingDb, isWasmTrap })
  let failures = 0
  engine.onFailure(() => failures++)
  const db = engine.create()
  // Stands in for game code: a missing answer falls back and the heat goes on.
  async function heat() {
    const rows = await engine.call(db, q('RETURN 1 AS n'))
    return rows ?? 'fallback'
  }
  assert.equal(await heat(), 'fallback')
  assert.equal(await heat(), 'fallback')
  assert.equal(failures, 1)
  assert.equal(engine.create(), null)
})

test('sample returns n samples and calls fn n + warm times with the index', () => {
  const calls = []
  const samples = sample((i) => calls.push(i), 5, 3)
  assert.equal(samples.length, 5)
  assert.deepEqual(calls, [0, 1, 2, 3, 4, 5, 6, 7])
})

test('warm() runs each statement with its parameters and rethrows errors', async () => {
  const engine = createEngine({ RelateDb, isWasmTrap })
  await engine.warm([[q('RETURN $x AS x'), { x: 1 }]])
  await assert.rejects(engine.warm([[q('NOT CYPHER')]]), RelateError)
})

test('a call outside an open transaction waits and survives its rollback', async () => {
  const engine = createEngine({ RelateDb, isWasmTrap })
  const db = engine.create()
  let outside
  await assert.rejects(
    engine.transaction(db, async (tx) => {
      await tx.call(q('CREATE (:Thing {by: "tx"})'))
      outside = engine.call(db, q('CREATE (:Thing {by: "outside"})'))
      await new Promise((resolve) => setTimeout(resolve, 5))
      await tx.call(q('CREATE (:Thing {by: "tx"})'))
      throw new Error('stop')
    }),
    /stop/,
  )
  await outside
  assert.deepEqual(await engine.call(db, q('MATCH (t:Thing) RETURN t.by AS by')), [{ by: 'outside' }])
  await engine.free(db)
})

test('transactions on one handle run one after the other and outside calls stay outside', async () => {
  const engine = createEngine({ RelateDb, isWasmTrap })
  const db = engine.create()
  const log = []
  let outside
  const first = engine.transaction(db, async (tx) => {
    log.push('first start')
    await tx.call(q('CREATE (:Thing {by: "first"})'))
    outside = engine.call(db, q('CREATE (:Thing {by: "outside"})'))
    await new Promise((resolve) => setTimeout(resolve, 5))
    log.push('first end')
    throw new Error('first')
  })
  const second = engine.transaction(db, async (tx) => {
    log.push('second start')
    await tx.call(q('CREATE (:Thing {by: "second"})'))
    throw new Error('second')
  })
  await assert.rejects(first, /first/)
  await assert.rejects(second, /second/)
  await outside
  assert.deepEqual(log, ['first start', 'first end', 'second start'])
  assert.deepEqual(await engine.call(db, q('MATCH (t:Thing) RETURN t.by AS by')), [{ by: 'outside' }])
  await engine.free(db)
})

test('a transaction whose begin() throws restores the race timeout', async () => {
  const timeouts = []
  class FailingBeginDb {
    setStatementTimeout(ms) {
      timeouts.push(ms)
    }
    begin() {
      throw new Error('begin failed')
    }
  }
  const engine = createEngine({ RelateDb: FailingBeginDb, isWasmTrap })
  const db = engine.create()
  const raceTimeoutMs = timeouts[0]
  await assert.rejects(
    engine.transaction(db, () => {}),
    /begin failed/,
  )
  assert.deepEqual(timeouts, [raceTimeoutMs, 0, raceTimeoutMs])
})

test('free() during an open transaction waits for it to end', async () => {
  const engine = createEngine({ RelateDb, isWasmTrap })
  const log = []
  const handle = {
    setStatementTimeout() {},
    begin: () => log.push('begin'),
    commit: () => log.push('commit'),
    rollback: () => log.push('rollback'),
    free: () => log.push('free'),
  }
  let freed
  await engine.transaction(handle, async () => {
    freed = engine.free(handle)
    await new Promise((resolve) => setTimeout(resolve, 5))
    log.push('fn end')
  })
  await freed
  assert.deepEqual(log, ['begin', 'fn end', 'commit', 'free'])
})

test('batches splits rows into steps of at most the given size', () => {
  const s = statement('test.load', 'UNWIND $rows AS r CREATE (:N {v: r})', 'write', null)
  const steps = batches(s, 'rows', [1, 2, 3, 4, 5], 2)
  assert.deepEqual(
    steps.map(([st, p]) => [st.name, p.rows]),
    [
      ['test.load', [1, 2]],
      ['test.load', [3, 4]],
      ['test.load', [5]],
    ],
  )
  assert.equal(batches(s, 'rows', [1, 2, 3], Infinity).length, 1)
})

test('buildDb frees its handle and rethrows when a step fails', async () => {
  const engine = await loadEngine()
  const freed = []
  const counting = {
    RelateDb: class extends engine.RelateDb {
      free() {
        freed.push(this)
        super.free()
      }
    },
  }
  const ok = statement('test.ok', 'CREATE (:N)', 'write', null)
  const bad = statement('test.bad', 'MATCH (n:N) RETURN n.', 'read', null)
  assert.throws(() => buildDb(counting, [[ok], [bad]]), RelateError)
  assert.equal(freed.length, 1)
  const db = buildDb(counting, [[ok]])
  assert.equal(rows(db, statement('test.count', 'MATCH (n:N) RETURN count(n) AS n', 'read', null))[0].n, 1)
  assert.equal(freed.length, 1)
  db.free()
})

test('atLeast compares versions part by part', () => {
  const min = [1, 6, 0]
  for (const v of [
    [1, 6, 0],
    [1, 6, 3],
    [1, 10, 0],
    [2, 0, 0],
  ])
    assert.ok(atLeast(v, min), v.join('.'))
  for (const v of [
    [1, 5, 9],
    [0, 9, 9],
    [1, 0, 0],
  ])
    assert.ok(!atLeast(v, min), v.join('.'))
})

// After a wasm trap, free() throws "attempted to take ownership of Rust value while it was
// borrowed" (relatedb/relate#2209). That must never replace the error that caused it.
class TrappedDb {
  freed = 0
  execute() {
    throw new Error('first: the step failed')
  }
  free() {
    this.freed++
    throw new Error('attempted to take ownership of Rust value while it was borrowed')
  }
}

test('buildDb rethrows the failing step, not a throw from free()', () => {
  const made = []
  const engine = {
    RelateDb: class extends TrappedDb {
      constructor() {
        super()
        made.push(this)
      }
    },
  }
  assert.throws(() => buildDb(engine, [[q('RETURN 1')]]), /first: the step failed/)
  assert.equal(made[0].freed, 1)
})

test('withDb frees the handle and keeps the first error', () => {
  const db = new TrappedDb()
  assert.throws(() => withDb(db, (d) => d.execute()), /first: the step failed/)
  assert.equal(db.freed, 1)
  let freed = 0
  const real = new RelateDb()
  const spy = { execute: (...a) => real.execute(...a), free: () => (freed++, real.free()) }
  assert.equal(
    withDb(spy, (d) => rows(d, q('RETURN 2 AS n'))[0].n),
    2,
  )
  assert.equal(freed, 1)
  const other = { free: () => freed++ }
  assert.throws(() => withDb(other, async () => 1), /synchronous fn/)
  assert.equal(freed, 2)
})
