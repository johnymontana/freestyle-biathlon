// Flight place callouts (#297): one short line when the helicopter crosses the
// Continental Divide, comes over a named valley, or passes within 1.5 km of a
// named glacier or lake, each once a tour. At most one every 40 seconds, none
// while quiet (an approach, a landing, a warning) and none with names off.
// DOM-free: the flight HUD draws the line in its banner stack.
import { glaciersAt, lakesAt, namesAt, watershed } from './data.js'
import { ringDistance } from './places.js'

export const CALLOUT = Object.freeze({ gap: 40, show: 6, near: 1500, valley: 1200, every: 0.5 })

// Named glaciers and the larger named lakes with a box grown by `near`, and GNIS valleys.
function features(park, near) {
  const box = (rings) => {
    let l = Infinity,
      t = Infinity,
      r = -Infinity,
      b = -Infinity
    for (const ring of rings)
      for (const [x, z] of ring) {
        l = Math.min(l, x)
        r = Math.max(r, x)
        t = Math.min(t, z)
        b = Math.max(b, z)
      }
    return [l - near, t - near, r + near, b + near]
  }
  const areas = [
    ...glaciersAt(park, 25).map((g) => ({ key: 'g:' + g.name, name: g.name, rings: g.rings })),
    ...lakesAt(park, 25)
      .filter((l) => l.name && l.rank <= 3)
      .map((l) => ({ key: 'l:' + l.name, name: l.name, rings: l.rings })),
  ].map((f) => ({ ...f, box: box(f.rings) }))
  const valleys = namesAt(park, { classes: ['valley'], rank: 3 }).map((g) => ({
    key: 'v:' + g.name,
    name: g.name,
    x: g.x,
    z: g.z,
  }))
  return { areas, valleys }
}

// The callout for a point, or null: the first unseen feature in order of the
// Divide, then glaciers and lakes within `near`, then valleys within `valley`.
export function placeAt(found, park, x, z, side, seen, limits = CALLOUT) {
  const now = watershed(park, x, z)
  const here = now ? (now === 'pacific' ? 'west' : 'east') : side
  if (side && here && here !== side && !seen.has('d:' + here))
    return {
      key: 'd:' + here,
      side: here,
      text:
        'Crossing the Continental Divide · ' +
        (now === 'pacific'
          ? 'waters run to the Pacific'
          : now === 'gulf'
            ? 'waters run to the Gulf of Mexico'
            : 'waters run to Hudson Bay'),
    }
  for (const f of found.areas) {
    if (seen.has(f.key) || x < f.box[0] || x > f.box[2] || z < f.box[1] || z > f.box[3]) continue
    if (f.rings.some((ring) => ringDistance(ring, x, z) <= limits.near))
      return { key: f.key, side: here, text: 'Passing ' + f.name }
  }
  for (const v of found.valleys)
    if (!seen.has(v.key) && Math.hypot(v.x - x, v.z - z) <= limits.valley)
      return { key: v.key, side: here, text: 'Over ' + v.name }
  return { key: null, side: here, text: null }
}

export function placeCallouts(park, limits = CALLOUT) {
  const found = features(park, limits.near)
  const seen = new Set()
  let side = null,
    since = limits.gap,
    check = 0,
    text = null,
    left = 0
  return {
    seen,
    // x, z: the aircraft; dt: seconds since the last call; quiet: an approach,
    // a landing or a warning; names: the Names toggle. Returns the line to show or null.
    update(x, z, dt, { quiet = false, names = true } = {}) {
      since += dt
      left -= dt
      if (left <= 0 || !names || quiet) text = null
      check -= dt
      if (check > 0) return text
      check = limits.every
      const hit = placeAt(found, park, x, z, side, seen, limits)
      // A crossing that cannot be said now is not said late: the side moves on.
      side = hit.side
      if (!hit.key || quiet || !names || since < limits.gap) return text
      seen.add(hit.key)
      since = 0
      left = limits.show
      return (text = hit.text)
    },
  }
}
