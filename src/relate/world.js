// The world graph for the course being skied (#44): opened on the loading screen, the last
// course's freed. The pack module loads on the first open, through `loadPack`: the caller's
// import of src/relate/pack.js, which main.js compiles out of the offline file.
import { loadRelate } from './engine.js'

async function release(world) {
  try {
    await world?.free()
  } catch (error) {
    console.warn('Relate world free failed', error)
  }
}

// Holds the one world in use and the key it was opened for. An open that settles after free()
// or a later open() is freed, not kept.
export function worldSlot() {
  let current = null
  let key = null
  let opens = 0
  function free() {
    opens++
    const world = current
    current = key = null
    return release(world)
  }
  return {
    get current() {
      return current
    },
    free,
    // Resolves to the world open for `next`: the current one when its key matches, otherwise a
    // new one from `opener()` (a world or null). Null when the open fails or is superseded.
    async open(next, opener) {
      if (current && key === next) return current
      const freeing = free()
      const ticket = opens
      await freeing
      const world = await opener()
      if (ticket === opens) {
        current = world
        key = world ? next : null
        return world
      }
      await release(world)
      return null
    },
  }
}

// Stands in for the pack module when it fails to load: every open finds no world.
const unavailable = { open: async () => null, free: async () => {} }

// `engine()` resolves to what loadRelate() does; tests pass their own.
export function relateWorld(loadPack, engine = loadRelate) {
  let worlds
  const load = () =>
    loadPack().then(
      ({ openWorld }) => {
        const slot = worldSlot()
        return {
          async open(course) {
            const before = slot.current
            const world = await slot.open(course.id, async () =>
              openWorld(await engine(), course).catch((error) => {
                console.warn('Relate world unavailable', error)
                return null
              }),
            )
            return world && world !== before ? world : null
          },
          free: () => slot.free(),
        }
      },
      (error) => {
        console.warn('Relate world unavailable', error)
        return unavailable
      },
    )
  return {
    // Resolves to the performance monitor's note, ' · <source> in <n> ms', when this call opened
    // the course's world; null when it was already open, unavailable, or freed meanwhile.
    async open(course) {
      const world = await (await (worlds ??= load())).open(course)
      return world ? ` · ${world.source} in ${Math.round(world.ms)} ms` : null
    },
    free: () => worlds?.then((loaded) => loaded.free()),
  }
}
