// Prototype (#430, work 7): the mark a struck tree carries, in one of two looks or both. Reached
// only from debug.js, with ?relate=1&graphs=debug&marks=natural, patrol, both or none. Scenery
// only: it changes nothing in a race, no collision, no map and no replay tape.
import { snowHeight } from '../snowpack.js'

// How far along the course from its tree a strike may lie, in metres. Trees on the piste stand
// at least 13 m apart, so the nearest within this is the tree.
export const REACH = 1.5

const LOOKS = { none: [], natural: ['natural'], patrol: ['patrol'], both: ['natural', 'patrol'] }
const parts = {
  natural: () => import('./mark-boughs.js').then((m) => m.boughs),
  patrol: () => import('./mark-patrol.js').then((m) => m.patrol),
}

// The trees on the piste struck in these heat events, each once in course order, and the piste
// strikes that match no tree. A strike in a fork is left out: riders read marks on the piste only.
export function struckTrees(events, trees) {
  const piste = trees.filter((t) => t.line === null)
  const struck = new Set()
  const lost = []
  for (const e of events) {
    if (e.kind !== 'tree' || e.line !== -1) continue
    let best = null
    for (const t of piste) if (!best || Math.abs(t.d - e.d) < Math.abs(best.d - e.d)) best = t
    if (best && Math.abs(best.d - e.d) <= REACH) struck.add(best)
    else lost.push(e)
  }
  return { trees: piste.filter((t) => struck.has(t)), lost }
}

// A point on the drawn snow `d` metres down the course and `x` across, with the course's heading
// there. The snow is asked for its own height, and the formula stands in where it has none.
export function footing(world, d, x) {
  const { course } = world.race
  const p = course.at(d)
  const at = world.camera.position.clone()
  at.set(p.x - p.dz * x, 0, p.z + p.dx * x)
  at.y = p.y + snowHeight(course, p, x, d) + (course.snow?.sample(d, x).height ?? 0)
  at.y = world.contact?.(d, at)?.point.y ?? at.y
  return { at, dx: p.dx, dz: p.dz, grade: p.grade }
}

export async function strikeMarks({ world, run, look = 'none' }) {
  const all = world.race.course.snow?.trees ?? []
  const loaded = new Map()
  const made = new Map()
  let current = LOOKS[look] ? look : 'none'
  let shown = []
  let held = false
  let disposed = false
  let seen = -1

  async function load(name = 'both') {
    for (const part of LOOKS[name]) if (!loaded.has(part)) loaded.set(part, await parts[part]())
  }
  await load(current)

  const handle = {
    world,
    run,
    load,
    get current() {
      return current
    },
    get shown() {
      return shown
    },
    // Changes the look at once if its parts are loaded.
    async look(name) {
      await load(name)
      current = name
      handle.show(shown)
    },
    // Draws exactly these trees as struck, never one more: [] puts the scene back as it was. A
    // tree that is not on the course is a test's extra place, with a `seed` of its own.
    show(trees) {
      if (disposed) return
      const order = (t) => (all.includes(t) ? all.indexOf(t) : all.length + t.seed)
      shown = [...new Set(trees)].sort((a, b) => order(a) - order(b))
      const spots = shown.map((tree) => ({ tree, seed: order(tree) }))
      for (const [part, make] of loaded) {
        const on = LOOKS[current].includes(part)
        if (!made.has(part) && on && spots.length) made.set(part, make(world, all.length + 8))
        made.get(part)?.show(on ? spots : [])
      }
      const shade = LOOKS[current].includes('natural') ? (handle.shade ?? loaded.get('natural').shade) : 1
      world.woodland?.shade?.(shade === 1 ? [] : shown, shade)
    },
    // Stops follow(), so that a script decides what shows.
    hold(on = true) {
      held = on
      seen = -1
    },
    // Shows the heat's strikes so far. Called each frame, it works only when an event is new.
    follow() {
      const { events } = run.heat
      if (held || disposed || events.length === seen) return
      seen = events.length
      const { trees } = struckTrees(events, all)
      if (trees.length !== shown.length || trees.some((t, i) => t !== shown[i])) handle.show(trees)
    },
    dispose() {
      if (disposed) return
      handle.show([])
      disposed = true
      for (const part of made.values()) part.dispose()
      made.clear()
      if (globalThis.window?.glacierMarks === handle) delete window.glacierMarks
    },
  }
  if (globalThis.window) window.glacierMarks = handle
  return handle
}
