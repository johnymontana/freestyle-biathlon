// Read-only diagnostics for the wasm32 allocator in the pinned build. See README.md.
import assert from 'node:assert/strict'

const magic = Buffer.from('MDBWAL03')
const sentinel = 40

function seedLog(buffer, pos, chunkBytes) {
  // In-use chunks can borrow the following chunk's 4-byte previous-size word.
  const bytes = Buffer.from(buffer, pos + 8, chunkBytes - 4)
  if (!bytes.subarray(0, magic.length).equals(magic)) return
  const seedBytes = bytes.readUInt32LE(12)
  assert.ok(seedBytes > 0 && 16 + seedBytes <= bytes.length, 'Invalid WAL seed length')
  const { lsn, ops } = JSON.parse(bytes.toString('utf8', 16, 16 + seedBytes))
  assert.equal(lsn, 1)
  const self = ops.find((op) => op.labels?.includes('Self'))
  if (!self) return
  const mind = self.properties.id.v
  const glides = ops.filter((op) => op.op === 'CreateRel' && op.rel_type === 'MGLIDE').length
  return { mind, glides, seedBytes, chunkBytes, end: pos + chunkBytes }
}

// With a WAL boundary, inspect large occupied chunks that reach beyond it.
// Take a fresh view after every engine call since growth detaches the old one.
export function census(buffer, origin, walBoundary = Infinity) {
  const words = new Uint32Array(buffer)
  const capacity = buffer.byteLength
  const end = capacity - sentinel
  const largeChunks = []
  const logs = []
  let used = 0
  let live = 0
  let free = 0
  let holes = 0
  let bigFree = 0
  let previousFree = 0
  let pos = origin
  while (pos < end) {
    const i = pos / 4
    // The low bits mark the previous and current chunks as in use.
    // A free chunk has a footer at the start of the following chunk.
    const header = words[i + 1]
    const size = header & ~7
    if (
      size < 16 ||
      pos + size > end ||
      Boolean(header & 1) !== (previousFree === 0) ||
      (previousFree && words[i] !== previousFree)
    )
      throw new Error(`Unexpected allocator header at ${pos}`)
    if (header & 2) {
      used += size
      live++
      previousFree = 0
      if (size >= 256 * 1024) {
        largeChunks.push(size)
        if (pos + size > walBoundary) {
          const log = seedLog(buffer, pos, size)
          if (log) logs.push(log)
        }
      }
    } else {
      free += size
      holes++
      previousFree = size
      bigFree = Math.max(bigFree, size)
    }
    pos += size
  }
  assert.equal(pos, end)
  assert.equal(words[pos / 4 + 1], sentinel)
  assert.equal(used + free, capacity - origin - sentinel)
  largeChunks.sort((a, b) => b - a)
  return { capacity, used, live, free, holes, bigFree, largeChunks, logs }
}
