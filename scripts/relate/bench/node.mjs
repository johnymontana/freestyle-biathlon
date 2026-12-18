// Runs the Relate benchmark suite in Node: pnpm relate:bench [-- --quick]
// Prints one table and writes the full result to .cache-assets/relate-bench.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../../../src/terrain.js'
import { loadEngine } from '../engine.mjs'
import { runAll } from './workloads.mjs'

const quick = process.argv.includes('--quick')
const started = performance.now()
const { RelateDb, memory } = await loadEngine()
const initMs = performance.now() - started
const data = gunzipSync(readFileSync(new URL('../../../src/assets/geo/glacier.bin', import.meta.url)))
const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))

const result = await runAll({
  RelateDb,
  memory,
  now: () => performance.now(),
  quick,
  grid,
  initMs,
  log: (message) => console.error(`[${((performance.now() - started) / 1000).toFixed(1)} s] ${message}`),
})
result.engine = `node ${process.version}`

const cell = (v) => (v == null ? '' : v.toFixed(3))
const table = [
  ['workload', 'measure', 'median ms', 'p95 ms', 'worst ms', 'note'],
  ...result.rows.map((r) => [
    r.workload,
    r.measure,
    cell(r.median),
    cell(r.p95),
    cell(r.worst),
    r.note ?? '',
  ]),
]
const widths = table[0].map((_, i) => Math.max(...table.map((line) => line[i].length)))
for (const line of table)
  console.log(
    line
      .map((v, i) => (i >= 2 && i <= 4 ? v.padStart(widths[i]) : v.padEnd(widths[i])))
      .join('  ')
      .trimEnd(),
  )

const out = new URL('../../../.cache-assets/relate-bench.json', import.meta.url)
mkdirSync(new URL('.', out), { recursive: true })
writeFileSync(out, JSON.stringify(result, null, 1) + '\n')
console.error(`wrote ${out.pathname}`)
