// One label engine for every map: numbered course pins, place names and,
// later, every other name. It only decides where marks go; layers draw them.
//
// A candidate is { class, priority, anchor: [x, y], size, slots, inset, keep, force }:
// - slots: positions to try in order, in CSS pixels. Defaults to [anchor].
// - inset: how far a slot must stay inside the map edge. Default 0.
// - size: radius of the mark's body. Marks of one class with a body keep
//   their bodies apart and ignore each other's keep distance.
// - keep: room to leave around every other placed or taken point, as a radius
//   or as [half width, half height] of a box.
// - force: place at the first slot that is on the map and outside the
//   excluded rectangles, whatever else is near.
// Candidates go in descending priority, then in the order given.
//
// Options: width and height of the map; exclude, a rectangle list per class
// (open rectangles { left, top, right, bottom }, missing sides unbounded) for
// buttons and panels the caller keeps clear; taken, points already marked.
// Returns the placed candidates, each with x and y, in placement order.

const inside = (r, x, y) =>
  x > (r.left ?? -Infinity) &&
  x < (r.right ?? Infinity) &&
  y > (r.top ?? -Infinity) &&
  y < (r.bottom ?? Infinity)

const near = (keep, dx, dy) =>
  typeof keep === 'number' ? Math.hypot(dx, dy) < keep : Math.abs(dx) < keep[0] && Math.abs(dy) < keep[1]

export function placeLabels(candidates, { width, height, exclude = {}, taken = [] } = {}) {
  const order = candidates
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (b.c.priority ?? 0) - (a.c.priority ?? 0) || a.i - b.i)
  const placed = []
  const points = taken.map(([x, y]) => ({ x, y, class: null }))
  for (const { c } of order) {
    const rects = exclude[c.class] ?? [],
      inset = c.inset ?? 0
    const body = c.size != null
    for (const [x, y] of c.slots ?? [c.anchor]) {
      if (x < inset || x > width - inset || y < inset || y > height - inset) continue
      if (rects.some((r) => inside(r, x, y))) continue
      if (
        body &&
        placed.some(
          (p) => p.class === c.class && p.size != null && Math.hypot(x - p.x, y - p.y) < c.size + p.size,
        )
      )
        continue
      if (
        !c.force &&
        c.keep != null &&
        points.some((p) => !(body && p.class === c.class) && near(c.keep, x - p.x, y - p.y))
      )
        continue
      placed.push({ ...c, x, y })
      points.push({ x, y, class: c.class })
      break
    }
  }
  return placed
}

// Rectangles as { left, top, right, bottom } for the engine's exclude option.
export const rect = (left, top, right, bottom) => ({ left, top, right, bottom })
