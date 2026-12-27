// The world graph for the course being skied (#44): opened with a heat's minds (./start.js), the last
// course's freed. The pack module loads on the first open, through `loadPack`: the caller's
// import of src/relate/pack.js, which main.js compiles out of the offline file. With Relate off
// (./engine.js) an open loads nothing.
import { enabled, loadRelate } from './engine.js'

async function release(world) {
  try {
    await world?.free()
  } catch (error) {
    console.warn('Relate world free failed', error)
  }
}

// Holds the one world in use and the key it was opened for. An open that settles after free(),
// after a later open() or after its caller's `signal` aborts is freed, not kept.
export function worldSlot() {
  let current = null
  let key = null
  let pending = null
  function free() {
    pending?.abort()
    pending = null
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
    async open(next, opener, signal) {
      if (current && key === next) return current
      const freeing = free()
      const own = (pending = new AbortController())
      const abort = () => own.abort()
      signal?.addEventListener('abort', abort, { once: true })
      if (signal?.aborted) own.abort()
      await freeing
      const world = own.signal.aborted ? null : await opener()
      signal?.removeEventListener('abort', abort)
      if (!own.signal.aborted) {
        pending = null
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

const unopened = (error) => {
  console.warn('Relate world unavailable', error)
  return null
}

// `engine()` resolves to what loadRelate() does; tests pass their own.
export function relateWorld(loadPack, engine = loadRelate) {
  let worlds
  // The slot once the pack module has loaded, for `current`.
  let opened = null
  const load = () =>
    loadPack().then(
      ({ openWorld }) => {
        const slot = (opened = worldSlot())
        return {
          async open(course, signal) {
            const before = slot.current
            const world = await slot.open(
              course.id,
              () =>
                engine()
                  .then((relate) => openWorld(relate, course))
                  .catch(unopened),
              signal,
            )
            return world && world !== before ? { source: world.source, ms: world.ms } : null
          },
          free: () => slot.free(),
        }
      },
      (error) => {
        unopened(error)
        return unavailable
      },
    )
  return {
    // Resolves to { source: 'pack' | 'built', ms } when this call opened the course's world, and
    // to null when it was already open, is unavailable, or was freed or aborted meanwhile. It
    // never rejects. `signal` is the caller's: aborting it frees a world that is still opening.
    // With Relate off it is null before the pack module or the engine is asked for: main.js opens
    // the world of every run, whatever the address says.
    async open(course, signal) {
      if (!enabled) return null
      return (await (worlds ??= load())).open(course, signal)
    },
    free: () => worlds?.then((loaded) => loaded.free()),
    // The world open now ({ handle, source, ms, free }), or null: rider minds read the snow from
    // it on their turns (#59).
    get current() {
      return opened?.current ?? null
    },
  }
}
