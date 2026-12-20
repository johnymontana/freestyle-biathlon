// Runs the Relate benchmark suite in Node: pnpm relate:bench [-- --quick]
// Prints one table and writes the full result to .cache-assets/relate-bench.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../../../src/terrain.js'
import { now } from '../../../src/relate/execute.js'
import { isWasmTrap, loadEngine } from '../engine.mjs'

// engine.js reads __RELATE__, which Vite defines and Node does not, so workloads loads after it.
globalThis.__RELATE__ = false
const { PACK_COURSE, runAll } = await import('./workloads.mjs')

const quick = process.argv.includes('--quick')
// --first=built or --first=parts runs that world graph open first; pack is the default.
const first = process.argv.find((a) => a.startsWith('--first='))?.slice(8)
const started = now()
const { RelateDb, memory } = await loadEngine()
const initMs = now() - started
const data = gunzipSync(readFileSync(new URL('../../../src/assets/geo/glacier.bin', import.meta.url)))
const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))

// Node has no import.meta.glob: hand openWorld the pack as a data: URL, which fetch reads.
const pack = '../assets/packs/' + PACK_COURSE + '.rl.gz'
const packs = {
  [pack]: async () =>
    'data:application/gzip;base64,' +
    readFileSync(new URL('../../../src/' + pack.slice(3), import.meta.url)).toString('base64'),
}

const result = await runAll({
  RelateDb,
  isWasmTrap,
  memory,
  packs,
  first,
  quick,
  grid,
  initMs,
  log: (message) => console.error(`[${((now() - started) / 1000).toFixed(1)} s] ${message}`),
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
