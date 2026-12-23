// Independent of the timing suites. Previous fixtures can leave enough free
// WASM pages to hide a regression, including the whole cost of the first heat.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

// Bytes that a pass of twelve heats may leave in use beyond the same heats a pass
// earlier. See CONTRIBUTING.md for the measurements behind it.
const LEFT_IN_USE = 16 * 1024
// The course alone holds about 9 MB. With that closed too, only small caches remain.
const ALL_CLOSED = 128 * 1024
// One heat may grow WASM by 20 MiB. A longer session gets room for one more request
// as long as the longest: a mind's write-ahead log growing to 2.4 MiB.
const HEAT_MIB = 20
const SESSION_MIB = 22.5

async function circuit(mode) {
  const script = fileURLToPath(new URL('./memory-run.js', import.meta.url))
  const { stdout } = await promisify(execFile)(process.execPath, [script, mode])
  const { heats, closed } = JSON.parse(stdout)
  assert.equal(heats.length, 36)
  return { heats, closed }
}

test('Rising Wolf frees what twelve seven-mind heats used each time they repeat', async (t) => {
  const [on, off] = await Promise.all([circuit('on'), circuit('off')])
  const growth = ({ heats }, count) => heats[count - 1].end - heats[0].opened
  const first = growth(on, 1)
  const withHistory = growth(on, 3)
  const withoutHistory = growth(off, 3)
  t.diagnostic(`Growth in MiB, first heat ${first}, three heats on ${withHistory}, off ${withoutHistory}`)
  const runs = [
    ['on', on],
    ['off', off],
  ]
  // Report every figure before the first assertion can stop the test.
  const left = runs.map(([mode, run]) => {
    const { heats, closed } = run
    const strikes = heats.slice(0, 12).map((h) => h.work.strikes)
    t.diagnostic(`Struck trees the riders wrote down in each heat, history ${mode}: ${strikes.join(', ')}`)
    t.diagnostic(`WASM MiB after each heat with history ${mode}: ${heats.map((h) => h.end).join(', ')}`)
    const passes = [growth(run, 12), heats[23].end - heats[11].end, heats[35].end - heats[23].end]
    t.diagnostic(`Growth in MiB per pass with history ${mode}: ${passes.join(', ')}`)
    t.diagnostic(`Bytes in use after each heat with history ${mode}: ${heats.map((h) => h.used).join(', ')}`)
    const more = heats.slice(12).map((h, i) => h.used - heats[i].used)
    t.diagnostic(`Bytes in use beyond the same heat a pass earlier, history ${mode}: ${more.join(', ')}`)
    const blocks = heats.slice(12).map((h, i) => h.live - heats[i].live)
    t.diagnostic(`Blocks in use beyond the same heat a pass earlier, history ${mode}: ${blocks.join(', ')}`)
    t.diagnostic(`In use with the course closed too, history ${mode}: ${JSON.stringify(closed)}`)
    return more
  })
  // Or the figures leave out what a rider remembers of struck trees.
  for (const [mode, { heats }] of runs)
    assert.ok(
      heats.some((h) => h.work.strikes > 0),
      `No rider learned of a struck tree with history ${mode}`,
    )
  assert.ok(first < HEAT_MIB, `First heat grew by ${first} MiB`)
  assert.ok(withHistory <= 1.25 * withoutHistory, 'History added over 25% across three heats')
  for (const [i, [mode, run]] of runs.entries()) {
    // Closing the minds must give back what the heat used.
    const most = Math.max(...left[i])
    assert.ok(most <= LEFT_IN_USE, `A repeat with history ${mode} left ${most} more bytes in use`)
    assert.ok(run.closed.used <= ALL_CLOSED, `${run.closed.used} bytes in use with every graph closed`)
    // Linear memory never shrinks, and the allocator adds pages when no free block
    // is long enough, however much is free in total. A repeat may therefore grow.
    const session = growth(run, 36)
    assert.ok(session < SESSION_MIB, `36 heats with history ${mode} grew WASM by ${session} MiB`)
  }
})
