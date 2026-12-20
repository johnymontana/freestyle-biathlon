// Removes the bench's own stores from the origin's file system and nothing else. Relate keeps a
// store opfs://<name> in the folder relate/<name>, beside the player's opfs://career when the
// origin has run the game with ?relate=1, so the bench never removes the relate folder itself.

// The storage rows' stores: opfs://bench and opfs://many-1, -2, …
export const benchStores = (name) => name === 'bench' || /^many-\d+$/.test(name)
// The career rows' store.
export const careerStores = (name) => name === 'bench-career'

// Removes each relate/<name> for which ours(name) holds; returns the names removed.
export async function wipeStores(root, ours) {
  const relate = await root.getDirectoryHandle('relate').catch((e) => {
    if (e.name === 'NotFoundError') return null
    throw e
  })
  if (!relate) return []
  const names = []
  for await (const name of relate.keys()) if (ours(name)) names.push(name)
  for (const name of names)
    await relate.removeEntry(name, { recursive: true }).catch((e) => {
      if (e.name !== 'NotFoundError') throw e
    })
  return names
}
