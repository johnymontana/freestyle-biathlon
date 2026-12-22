// One label engine for every map: numbered course pins, place names and,
// later, every other name. It only decides where marks go; layers draw them.
//
// A candidate is { class, priority, anchor: [x, y], size, slots, spare, inset, keep, force }:
// - slots: positions to try in order, in CSS pixels. Defaults to [anchor].
// - spare: a function giving more positions, called only when no slot is free.
// - inset: how far a slot must stay inside the map edge. Default 0.
// - size: radius of the mark's body. Marks of one class with a body keep
//   their bodies apart and ignore each other's keep distance.
// - keep: room to leave around every other placed or taken point, as a radius
//   or as [half width, half height] of a box.
// - force: place at the first slot that is on the map and outside the
//   excluded rectangles, whatever else is near.
// - named: a name. Each slot is then { x, y, boxes, ... } and the name takes
//   the first slot whose boxes { l, t, r, b } stay inside the map by inset,
//   clear of the excluded rectangles and of every box placed before, unless
//   forced. A box marked `s` (a symbol on its anchor) may touch obstacles.
//   A placed pin leaves a box for its body, and pins keep clear of names
//   placed before them.
// - free: a name that does not count towards the cap.
// Candidates go in descending priority, then in the order given.
//
// Options: width and height of the map; exclude, a rectangle list per class
// (open rectangles { left, top, right, bottom }, missing sides unbounded) for
// buttons and panels the caller keeps clear; taken, points already marked;
// obstacles, boxes names keep clear of; avoid, boxes { l, t, r, b } a pin keeps its body off
// unless it has nowhere else to go, such as a scale bar; cap, the most names to place.
// Returns the placed candidates, each with x and y, in placement order.

const inside = (r, x, y) =>
  x > (r.left ?? -Infinity) &&
  x < (r.right ?? Infinity) &&
  y > (r.top ?? -Infinity) &&
  y < (r.bottom ?? Infinity)

const near = (keep, dx, dy) =>
  typeof keep === 'number' ? Math.hypot(dx, dy) < keep : Math.abs(dx) < keep[0] && Math.abs(dy) < keep[1]

const hit = (a, b) =>
  a.l < (b.r ?? b.right ?? Infinity) &&
  a.r > (b.l ?? b.left ?? -Infinity) &&
  a.t < (b.b ?? b.bottom ?? Infinity) &&
  a.b > (b.t ?? b.top ?? -Infinity)

// Whether a pin at x, y, or with `leader` its leader from the anchor, touches a name.
function crosses(c, x, y, boxes, leader) {
  const [a, b] = c.anchor,
    marks = [{ l: x - c.size, t: y - c.size, r: x + c.size, b: y + c.size }]
  const steps = leader ? Math.ceil(Math.hypot(x - a, y - b) / 4) : 0
  for (let i = 1; i < steps; i++) {
    const u = a + ((x - a) * i) / steps,
      v = b + ((y - b) * i) / steps
    marks.push({ l: u, t: v, r: u, b: v })
  }
  return boxes.some((p) => !p.o && !p.p && marks.some((m) => hit(m, p)))
}

export function placeLabels(
  candidates,
  { width, height, exclude = {}, taken = [], obstacles = [], avoid = [], cap = Infinity } = {},
) {
  const order = candidates
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (b.c.priority ?? 0) - (a.c.priority ?? 0) || a.i - b.i)
  const placed = []
  const points = taken.map(([x, y]) => ({ x, y, class: null }))
  let boxes = obstacles.map((o) => ({ ...o, o: 1 }))
  let names = 0
  for (const { c } of order) {
    const rects = exclude[c.class] ?? [],
      inset = c.inset ?? 0
    if (c.named) {
      if (names >= cap && !c.force && !c.free) continue
      const slot = c.slots.find(
        (s) =>
          s.boxes.every(
            (q) => q.l >= inset && q.t >= inset && q.r <= width - inset && q.b <= height - inset,
          ) &&
          !s.boxes.some(
            (q) =>
              rects.some((r) => hit(q, r)) || (!c.force && boxes.some((p) => hit(q, p) && !(q.s && p.o))),
          ),
      )
      if (slot) {
        placed.push({ ...c, ...slot })
        boxes.push(...slot.boxes)
        if (!c.free) names++
      }
      continue
    }
    const body = c.size != null
    // A pin keeps its body and its leader off earlier names if it can, then
    // its body, and otherwise takes a slot and drops the names under it.
    const slots = [...(c.slots ?? [c.anchor])]
    const tries = (body ? [2, 1, 0] : [0]).map((strict) => ({ strict, from: () => slots }))
    if (c.spare) tries.push({ strict: 0, from: c.spare })
    for (const { strict, from } of tries) {
      const spot = from().find(([x, y]) => {
        if (x < inset || x > width - inset || y < inset || y > height - inset) return false
        if (rects.some((r) => inside(r, x, y))) return false
        if (
          body &&
          placed.some(
            (p) => p.class === c.class && p.size != null && Math.hypot(x - p.x, y - p.y) < c.size + p.size,
          )
        )
          return false
        if (
          !c.force &&
          c.keep != null &&
          points.some((p) => !(body && p.class === c.class) && near(c.keep, x - p.x, y - p.y))
        )
          return false
        if (
          strict &&
          avoid.some((q) => hit({ l: x - c.size, t: y - c.size, r: x + c.size, b: y + c.size }, q))
        )
          return false
        return !strict || !names || !crosses(c, x, y, boxes, strict > 1)
      })
      if (!spot) continue
      const [x, y] = spot
      const own = { l: x - c.size, t: y - c.size, r: x + c.size, b: y + c.size, p: 1 }
      // A pin with nowhere else to go takes the place of the names it covers.
      for (const p of strict ? [] : placed.filter((p) => p.named && p.boxes.some((q) => hit(q, own)))) {
        placed.splice(placed.indexOf(p), 1)
        boxes = boxes.filter((q) => !p.boxes.includes(q))
        names--
      }
      placed.push({ ...c, x, y })
      points.push({ x, y, class: c.class })
      if (body) boxes.push(own)
      // Names placed after a pin keep off its leader too.
      if (body && c.anchor) {
        const [a, b] = c.anchor,
          len = Math.hypot(x - a, y - b),
          steps = Math.floor((len - c.size) / 4)
        for (let i = 0; i <= steps; i++) {
          const u = a + ((x - a) * i * 4) / len,
            v = b + ((y - b) * i * 4) / len
          boxes.push({ l: u - 1, t: v - 1, r: u + 1, b: v + 1, p: 1 })
        }
      }
      break
    }
  }
  return placed
}

// Rectangles as { left, top, right, bottom } for the engine's exclude option.
export const rect = (left, top, right, bottom) => ({ left, top, right, bottom })
