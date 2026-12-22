// Independent of the timing suites. Previous fixtures can leave enough free
// WASM pages to hide a regression, including the whole cost of the first heat.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

async function circuit(mode) {
  const script = fileURLToPath(new URL('./memory-run.js', import.meta.url))
  const { stdout } = await promisify(execFile)(process.execPath, [script, mode])
  const heats = JSON.parse(stdout)
  assert.equal(heats.length, 24)
  return heats
}

test('Rising Wolf reuses WASM memory when repeating twelve seven-mind heats', async (t) => {
  const [on, off] = await Promise.all([circuit('on'), circuit('off')])
  const growth = (heats, count) => heats[count - 1].end - heats[0].opened
  const first = growth(on, 1)
  const withHistory = growth(on, 3)
  const withoutHistory = growth(off, 3)
  t.diagnostic(`Growth in MiB, first heat ${first}, three heats on ${withHistory}, off ${withoutHistory}`)
  for (const [mode, heats] of [
    ['on', on],
    ['off', off],
  ]) {
    t.diagnostic(`WASM MiB after each heat with history ${mode}: ${heats.map((h) => h.end).join(', ')}`)
  }
  assert.ok(first < 20, `First heat grew by ${first} MiB`)
  assert.ok(withHistory <= 1.25 * withoutHistory, 'History added over 25% across three heats')
  // Linear memory cannot shrink. Compare two identical workloads, including
  // reopening the field, so a larger race in the first pass cannot look like
  // failure to reuse memory from that race.
  assert.equal(on[23].end, on[11].end, 'WASM grew on the second pass with history')
  assert.equal(off[23].end, off[11].end, 'WASM grew on the second pass without history')
})
