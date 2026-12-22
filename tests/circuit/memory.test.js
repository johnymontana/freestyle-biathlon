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
  assert.equal(heats.length, 36)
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
    const deltas = [growth(heats, 12), heats[23].end - heats[11].end, heats[35].end - heats[23].end]
    t.diagnostic(`Growth in MiB per pass with history ${mode}: ${deltas.join(', ')}`)
  }
  assert.ok(first < 20, `First heat grew by ${first} MiB`)
  assert.ok(withHistory <= 1.25 * withoutHistory, 'History added over 25% across three heats')
  // Linear memory cannot shrink. History must reuse its first pass for both
  // repeats. The control has needed extra pages as late as heat 16 in 1.7.0.
  // Require a full pass without growth there too, with no additional retries.
  assert.equal(on[35].end, on[11].end, 'WASM grew during a repeat with history')
  assert.equal(off[35].end, off[23].end, 'WASM grew on the final pass without history')
})
