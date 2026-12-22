// The park's five course districts (#287) and each course's difficulty class.
// A course's `region` (src/geo.js, src/descents.js) names its district, or
// REGION_DISTRICT does; the park view groups pins by district and frames a
// district on demand.

// In the order the keyboard and the place menu walk them, west to east.
export const DISTRICTS = Object.freeze([
  Object.freeze({ id: 'bowman', name: 'North Fork' }),
  Object.freeze({ id: 'mcdonald', name: 'Lake McDonald' }),
  Object.freeze({ id: 'divide', name: 'Logan Pass' }),
  Object.freeze({ id: 'many', name: 'Many Glacier' }),
  Object.freeze({ id: 'two', name: 'Two Medicine' }),
])
export const districtById = (id) => DISTRICTS.find((d) => d.id === id)

// Terrain regions with no district of their own: the Iceberg cirque is in Many Glacier.
const REGION_DISTRICT = Object.freeze({ iceberg: 'many' })

// The district a course belongs to.
export const districtOf = (course) =>
  districtById(REGION_DISTRICT[course.region] ?? course.region) ?? DISTRICTS[0]

// Each district with its courses and the box around their lines, in local metres:
// [{ id, name, courses, l, t, r, b, x, z }], only districts with courses.
const frames = new WeakMap()
export function districtFrames(courses) {
  if (frames.has(courses)) return frames.get(courses)
  const out = DISTRICTS.map((d) => {
    const own = courses.filter((c) => districtOf(c) === d)
    if (!own.length) return null
    let l = Infinity,
      t = Infinity,
      r = -Infinity,
      b = -Infinity
    for (const c of own)
      for (const p of c.pts) {
        l = Math.min(l, p.x)
        r = Math.max(r, p.x)
        t = Math.min(t, p.z)
        b = Math.max(b, p.z)
      }
    return { ...d, courses: own, l, t, r, b, x: (l + r) / 2, z: (t + b) / 2 }
  }).filter(Boolean)
  frames.set(courses, out)
  return out
}

// Difficulty classes, easiest first. A course's class is the higher of its
// level's class and, for the off-piste descents, its difficulty out of 6.
export const CLASSES = Object.freeze(['easy', 'intermediate', 'advanced', 'expert'])
const LEVEL = { Open: 0, Steep: 1, Wooded: 1, Bumps: 2, Expert: 2, 'Double black': 3, Backcountry: 3 }
export function difficultyClass(course) {
  const off = course.difficulty >= 4 ? 3 : course.difficulty >= 3 ? 2 : 0
  return CLASSES[Math.max(LEVEL[course.level] ?? 1, off)]
}

// The view that frames a district's courses in a w by h map with room for
// numbered pins: no closer than `most` pixels per metre, so the pins still show.
export function districtView(frame, w, h, most) {
  const span = Math.max(frame.r - frame.l, 600),
    depth = Math.max(frame.b - frame.t, 600)
  const k = Math.min((0.5 * w) / span, (0.5 * h) / depth, most)
  return { x: frame.x, z: frame.z, k }
}

// Centre and scale that frame the park boundary in w by h with a margin, a
// share of the map on every side, inside room kept at [top, right, bottom, left] px.
export function parkFrame(boundary, w, h, margin = 0.04, room = null) {
  const [top, right, bottom, left] = room ?? [0, 0, 0, 0]
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity
  for (const ring of boundary)
    for (const [x, z] of ring) {
      l = Math.min(l, x)
      r = Math.max(r, x)
      t = Math.min(t, z)
      b = Math.max(b, z)
    }
  const iw = w - left - right,
    ih = h - top - bottom
  const k = Math.min((iw * (1 - 2 * margin)) / (r - l), (ih * (1 - 2 * margin)) / (b - t))
  // Shift the centre so the park sits in the middle of the room left.
  return { x: (l + r) / 2 - (left - right) / 2 / k, z: (t + b) / 2 - (top - bottom) / 2 / k, k }
}
