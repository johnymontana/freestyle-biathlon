// The race worker owns the world, heat and private minds in a single WASM instance.
// Accept statement names only. A capture, rider or caller cannot supply query text.
import { recordTurn } from './record.js'
import { tryForks } from './trial.js'
import { openSeeded, readSnapshot, writeSteps } from './seed.js'
import * as course from './statements/course.js'
import * as heat from './statements/heat-graph.js'
import * as mind from './statements/mind.js'
import * as map from './statements/map.js'
import * as learn from './statements/learn.js'
import * as feelings from './statements/feelings.js'
import * as history from './statements/history.js'
import { holdsSchema, loadFork, turnAhead } from './statements/holds.js'
import * as senses from './statements/senses.js'
import * as paddock from './statements/paddock.js'
import { conditions, tryLine } from './statements/shortcut.js'

const statements = new Map()
for (const catalog of [
  // A race opens the pack or builds the course graph on a missing pack.
  // Leave the baking tools and exploration queries in Node and the dev build.
  import.meta.env?.PROD
    ? [
        course.cellIdUnique,
        course.cellStationIndex,
        course.cellPosIndex,
        course.featureDIndex,
        course.loadCourse,
        course.loadCells,
        course.loadGlides,
        course.loadFeatures,
        course.loadTrees,
        course.loadGlades,
        course.linkFeatures,
        course.readCourse,
        course.snow,
      ]
    : course,
  heat,
  mind,
  map,
  learn,
  feelings,
  history,
  senses,
  paddock,
  { conditions, tryLine },
  // mind.recordStrike is left out, as mind.recordSnow is: only a record writes it. mind.wayIn and
  // mind.meansTo are too: only a trial sends them.
  { holdsSchema, loadFork, turnAhead },
]) {
  for (const item of Object.values(catalog).flat()) if (item?.text) statements.set(item.name, item)
}

// Keep the developer catalogs out of an ordinary race, including the worker's initial load.
// Only allow these fixed read statements. Never pass a caller's text to the engine.
async function debugCatalog(name) {
  if (typeof name !== 'string' || statements.has(name)) return
  if (name.startsWith('graph.')) {
    const { world, heat, mind, paddock } = await import('./statements/graph-view.js')
    for (const s of [world, heat, mind, paddock]) statements.set(s.name, s)
  } else if (name.startsWith('inspect.')) {
    const reads = await import('./statements/inspect.js')
    for (const s of Object.values(reads).flat()) if (s?.text) statements.set(s.name, s)
  }
}

function lookup(name, rollback = false) {
  const query = statements.get(name)
  if (!query || (query === tryLine && !rollback)) throw new Error('Unknown race statement')
  return query
}

function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

// The transaction callback runs in the page. Keep the gateway's transaction open across
// its requests, so ordinary reads, another transaction and free() wait on the same lock.
export function raceHost(engine) {
  let next = 1
  const handles = new Map()
  const transactions = new Map()
  const abort = new Error('Transaction abandoned')
  function store(table, value) {
    if (!value) return null
    const key = next++
    table.set(key, value)
    return key
  }
  function begin(db, handle, rollback, pair) {
    if (pair != null && !handles.has(pair)) throw new Error('Unknown race handle')
    const ready = deferred()
    const finish = deferred()
    const entry = { finish, handle, pair, rollback }
    entry.done = engine.transaction(
      db,
      async (tx, other) => {
        entry.tx = tx
        entry.other = other
        ready.resolve(store(transactions, entry))
        if (!(await finish.promise)) throw abort
        return true
      },
      { rollback, pair: handles.get(pair) },
    )
    // begin may fail before the callback is entered.
    entry.done.then(() => ready.resolve(null), ready.reject)
    return ready.promise
  }
  return async (request, samples) => {
    const { op, handle, statement, params, tx, rollback, pair, bytes, options, steps } = request
    if (op === 'ready') return true
    if (op === 'seed') {
      const entries = steps.map(([name, params]) => [lookup(name), params])
      return store(handles, await openSeeded(engine, entries))
    }
    if (op === 'create') return store(handles, engine.create(options))
    if (op === 'openBundle') return store(handles, engine.openBundle(bytes))
    if (op === 'commit' || op === 'abort') {
      const entry = transactions.get(tx)
      transactions.delete(tx)
      entry.finish.resolve(op === 'commit')
      try {
        return await entry.done
      } catch (error) {
        if (error !== abort) throw error
        return false
      }
    }
    if (op === 'call' && !statements.has(statement)) await debugCatalog(statement)
    if (op === 'call' && tx) {
      const entry = transactions.get(tx)
      const active = entry && (entry.handle === handle ? entry.tx : entry.pair === handle && entry.other)
      if (!active) throw new Error('Unknown race transaction')
      return active.call(lookup(statement, entry.rollback), params, samples)
    }
    // Resolve optional catalogs before taking the lock. Keep the same
    // read-only check on the registered statements as for every snapshot.
    if (op === 'readSnapshot') {
      for (const [name] of steps) if (!statements.has(name)) await debugCatalog(name)
    }
    const db = handles.get(handle)
    if (!db) throw new Error('Unknown race handle')
    // Facts only: the statements a record runs are fixed in record.js.
    if (op === 'record') return recordTurn(engine, db, request)
    if (op === 'trial') return tryForks(engine, db, request, samples)
    if (op === 'stories') {
      // A live poll is not a snapshot transaction. Each of these four
      // catalog reads still runs with the race statement timeout.
      const rows = await Promise.all(
        Object.entries(heat.stories).map(async ([name, query]) => [
          name,
          await engine.call(db, query, params),
        ]),
      )
      return Object.fromEntries(rows)
    }
    if (op === 'writeSteps' || op === 'readSnapshot') {
      const entries = steps.map(([name, params]) => [lookup(name), params])
      return op === 'readSnapshot' ? readSnapshot(engine, db, entries) : writeSteps(engine, db, entries)
    }
    if (op === 'free') {
      handles.delete(handle)
      return engine.free(db)
    }
    if (op === 'begin') return begin(db, handle, rollback, pair)
    if (op !== 'call') throw new Error('Unknown race operation')
    return engine.call(db, lookup(statement), params, samples)
  }
}
