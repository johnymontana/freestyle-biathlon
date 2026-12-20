// The Relate bench page's wipe (#70): it removes only the bench's own stores, never the player's
// career store or anything else Relate keeps on the same origin.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { benchStores, careerStores, wipeStores } from '../scripts/relate/bench/wipe.js'

const notFound = () => Object.assign(new Error('not found'), { name: 'NotFoundError' })

// A FileSystemDirectoryHandle stand-in holding nested folders; an empty one stands in for a file.
function folder(tree) {
  const entries = new Map(Object.entries(tree).map(([name, sub]) => [name, folder(sub)]))
  return {
    entries,
    async getDirectoryHandle(name) {
      if (!entries.has(name)) throw notFound()
      return entries.get(name)
    },
    async *keys() {
      yield* entries.keys()
    },
    // As the real handle does: a folder with contents goes only with { recursive: true }.
    async removeEntry(name, { recursive = false } = {}) {
      if (!entries.has(name)) throw notFound()
      if (entries.get(name).entries.size && !recursive)
        throw Object.assign(new Error('not empty'), { name: 'InvalidModificationError' })
      entries.delete(name)
    },
  }
}

const names = (dir) => [...dir.entries.keys()].sort()

// What an origin may hold: the player's career, a store of another name, the bench's stores.
const origin = () =>
  folder({
    relate: {
      career: { wal: {} },
      other: { wal: {} },
      bench: { catalog: {} },
      'many-1': { catalog: {} },
      'many-12': { catalog: {} },
      'bench-career': { catalog: {} },
      many: { catalog: {} },
    },
    cache: {},
  })

test("the storage rows' wipe removes opfs://bench and opfs://many-N only", async () => {
  const root = origin()
  assert.deepEqual((await wipeStores(root, benchStores)).sort(), ['bench', 'many-1', 'many-12'])
  assert.deepEqual(names(root), ['cache', 'relate'])
  assert.deepEqual(names(root.entries.get('relate')), ['bench-career', 'career', 'many', 'other'])
  assert.deepEqual(names(root.entries.get('relate').entries.get('career')), ['wal'])
})

test("the career rows' wipe removes opfs://bench-career only", async () => {
  const root = origin()
  assert.deepEqual(await wipeStores(root, careerStores), ['bench-career'])
  assert.deepEqual(names(root.entries.get('relate')), [
    'bench',
    'career',
    'many',
    'many-1',
    'many-12',
    'other',
  ])
})

test('a wipe on an origin with no Relate folder, or twice over, is a no-op', async () => {
  const empty = folder({ cache: {} })
  assert.deepEqual(await wipeStores(empty, benchStores), [])
  assert.deepEqual(names(empty), ['cache'])
  const root = origin()
  await wipeStores(root, benchStores)
  assert.deepEqual(await wipeStores(root, benchStores), [])
  assert.ok(root.entries.get('relate').entries.has('career'))
})
