// The world graph for the course being skied (#44): opened on the loading screen, the last
// course's freed. The pack module loads on the first open, through `loadPack`: the caller's
// import of src/relate/pack.js, which main.js compiles out of the offline file.
import { loadRelate } from './engine.js'

// `engine()` resolves to what loadRelate() does; tests pass their own.
export function relateWorld(loadPack, engine = loadRelate) {
  let pack
  return {
    // Resolves to the performance monitor's note, ' · <source> in <n> ms', when this call opened
    // the course's world; null when it was already open, unavailable, or freed meanwhile.
    async open(course) {
      pack ??= loadPack()
        .then(({ openWorld, worldSlot }) => ({ openWorld, slot: worldSlot() }))
        .catch((error) => console.warn('Relate world unavailable', error))
      const { openWorld, slot } = (await pack) ?? {}
      if (!slot || slot.current?.id === course.id) return null
      let start
      const opened = await slot.open(course, async () => {
        const relate = await engine()
        start = performance.now()
        const world = await openWorld(relate, course).catch((error) =>
          console.warn('Relate world unavailable', error),
        )
        return world && { ...world, id: course.id }
      })
      return opened && ` · ${opened.source} in ${Math.round(performance.now() - start)} ms`
    },
    free: () => pack?.then((loaded) => loaded?.slot.free()),
  }
}
