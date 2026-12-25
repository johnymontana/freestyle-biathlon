// The reader of Relate's heap that the mind-memory job counts leaks with (scripts/relate/memory-probe).
import assert from 'node:assert/strict'
import test from 'node:test'
import { census } from '../scripts/relate/memory-probe/heap.mjs'

// A free chunk, an occupied chunk and the top free chunk.
const start = 32
const size = 256 * 1024
const end = start + size
function fixture() {
  const bytes = Buffer.alloc(end + 64 + 40)
  bytes.writeUInt32LE(start | 1, 4)
  bytes.writeUInt32LE(start, start)
  bytes.writeUInt32LE(size | 2, start + 4)
  bytes.writeUInt32LE(64 | 1, end + 4)
  bytes.writeUInt32LE(40, end + 64 + 4)
  return bytes
}

test('counts whole chunks, tracks the largest hole and rejects an inconsistent layout', () => {
  const bytes = fixture()
  assert.deepEqual(census(bytes.buffer, 0), {
    capacity: bytes.length,
    used: size,
    live: 1,
    free: 96,
    holes: 2,
    bigFree: 64,
    largeChunks: [size],
    logs: [],
  })
  for (const offset of [4, start, start + 4, end + 4, end + 64 + 4]) {
    const broken = fixture()
    broken.writeUInt32LE(0, offset)
    assert.throws(() => census(broken.buffer, 0))
  }
})

test('decodes the first log record only in a live chunk crossing the boundary', () => {
  const bytes = fixture()
  const ops = [
    { labels: ['Self'], properties: { id: { v: 'test' } } },
    { op: 'CreateRel', rel_type: 'MGLIDE' },
    { op: 'CreateRel', rel_type: 'OTHER' },
  ]
  const payload = JSON.stringify({ lsn: 1, ops })
  bytes.write('MDBWAL03', start + 8)
  bytes.writeUInt32LE(payload.length, start + 20)
  bytes.write(payload, start + 24)
  assert.deepEqual(census(bytes.buffer, 0).logs, [])
  assert.deepEqual(census(bytes.buffer, 0, end).logs, [])
  assert.deepEqual(census(bytes.buffer, 0, end - 1).logs, [
    { mind: 'test', glides: 1, seedBytes: payload.length, chunkBytes: size, end },
  ])
  bytes.writeUInt32LE(size, start + 20)
  assert.throws(() => census(bytes.buffer, 0, 0), /WAL seed length/)
})
