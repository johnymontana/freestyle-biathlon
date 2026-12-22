// Run from the checkout being measured. See README.md for the two #414 probes.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { census } from './heap.mjs'

const [mode, detail = '', ...rest] = process.argv.slice(2)
if (!['on', 'off'].includes(mode) || !['', '--commits', '--wal'].includes(detail) || rest.length)
  throw new Error('Usage: node scripts/relate/memory-probe/run.mjs on|off [--commits|--wal]')
const wal = detail === '--wal'
const count = wal ? 1 : 36
const log = (row) => console.error(JSON.stringify(row))

// Fail closed on an unfamiliar build. Only engine.mjs loads Relate.
const binary = readFileSync('node_modules/@relate/relate-wasm/relate_bg.wasm')
const sha = createHash('sha256').update(binary).digest('hex')
assert.equal(sha, 'c2fd5f360a50acbc919ba24bd8aebe9f40b79e55e6b6acf8b1d748a8cdeaa84e')
const { loadEngine } = await import(pathToFileURL('scripts/relate/engine.mjs'))
const { RelateDb, memory } = await loadEngine()
const origin = memory.buffer.byteLength
assert.equal(origin, 19005440)
log({ node: process.version, sha, origin, mode, detail })

let heat = 0
let op = 0
let open = 0
let closed = 0
let racing = false
const ids = new WeakMap()
for (const method of ['begin', 'commit', 'rollback', 'execute', 'free']) {
  const run = RelateDb.prototype[method]
  RelateDb.prototype[method] = function (...args) {
    if (!ids.has(this)) ids.set(this, ++open)
    assert.ok(this.__wbg_ptr)
    op++
    const capacity = memory.buffer.byteLength
    const watch = heat && detail && (method === 'commit' || method === 'free')
    const before = watch ? census(memory.buffer, origin) : undefined
    const result = run.apply(this, args)
    if (method === 'free') {
      assert.equal(this.__wbg_ptr, 0)
      closed++
    }
    const delta = memory.buffer.byteLength - capacity
    if (heat && delta > 0) {
      const decode = wal && racing && method === 'commit'
      const stats = census(memory.buffer, origin, decode ? capacity : Infinity)
      const at = { heat, op, handle: ids.get(this), method, delta }
      log({ event: 'grow', ...at, stmt: args[0]?.slice(0, 75), before, stats })
      for (const seed of stats.logs) log({ event: 'committed-wal', ...at, ...seed })
    }
    return result
  }
}

const finishes = []
globalThis.memoryProbe = (event) => {
  if (event === 'start') {
    heat++
    op = 0
    return
  }
  racing = event === 'opened'
  const stats = census(memory.buffer, origin, wal && racing ? 0 : Infinity)
  const row = { event, heat, op, open, closed, ...stats }
  if (event === 'end') {
    assert.equal(closed, heat * 8)
    assert.equal(open, closed + 1)
    const previous = finishes[heat - 13]
    if (previous) {
      row.deltaUsed = stats.used - previous.used
      row.deltaLive = stats.live - previous.live
      row.deltaFree = stats.free - previous.free
    }
    finishes.push(stats)
  }
  log(row)
}

// Use the real circuit fixture, including its checks on repeated work. Add
// observation points in this process only. WAL mode finishes the first heat.
const fixture = pathToFileURL('tests/circuit/memory-run.js')
registerHooks({
  load(url, context, next) {
    const result = next(url, context)
    if (url !== fixture.href) return result
    let source = Buffer.from(result.source).toString()
    function mark(anchor, replacement) {
      assert.equal(source.split(anchor).length, 2, `Check memory-run.js for ${anchor}`)
      source = source.replace(anchor, replacement)
    }
    mark('i < 36', `i < ${count}`)
    mark('const seed = (i', "globalThis.memoryProbe('start'); const seed = (i")
    mark('opened = mib()', "opened = mib(); globalThis.memoryProbe('opened')")
    mark('heats.push({ work', "globalThis.memoryProbe('end'); heats.push({ work")
    return { ...result, source }
  },
})
await import(fixture)
assert.equal(finishes.length, count)
assert.equal(open, closed)
globalThis.memoryProbe('closed')
