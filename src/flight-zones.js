import { MathUtils, Vector3 } from 'three'
import { gradeFor } from './flight-grades.js'
import { HUT, hutOn } from './flight-dressing.js'
import { dress, outline } from './flight-pads.js'
import { cover, elevation, mix } from './terrain.js'

// The landing zones of flight rules 2 (#346–#348): each site's ring, clearing and kind from its
// pilot grade, shaped into the prepared surface that flightGround serves to physics and scenery
// alike. Rules 1 keeps one level 22 m shelf in a 56 m clearing with a 12 m ring everywhere.
//
// Local metres per site: u runs along the approach heading toward the pad and v to its right.
// A slope falls toward +v, across the approach, so the approach follows the contour.
const SHELF = 22,
  JOIN = 40,
  CLEARING = 56,
  NEAR = JOIN + 12, // as rules 1: within this the hazard is the zone's
  SKID = Math.hypot(1, 1.5), // the farthest skid point from the origin, as flight-ground
  SWEEP = 8, // the swept rotors' radius, as flight-ground
  CONFINED = 34, // the clearing of a confined site, with forest all round it to CLEARING
  TIMBER = 6, // trees are planted this far inside the forest envelope, so crowns stay within it
  FALL = 0.8, // metres the sides of a ridge, knoll or toe-in bar fall per metre out
  MARGIN = 4, // and this far out no natural ground stands within LIP of the shelf
  LIP = 0.5,
  YARD = [12, 18], // a practice box's level shelf, and where it has eased into the ground
  OPEN = 80, // the clearing round it, out past where the circuit lines up
  BLEND = 26 // metres out by which the sides have eased into the natural slope

// Raised kinds and their shelves: a disc of radius r, or a rectangle a along the approach by b
// across it. Each holds every centre whose skids fit inside the site's ring, so a landing the
// ring allows never reads as the shelf's edge.
const shapes = {
  ridge: { a: 11, b: 11 },
  knoll: { r: 13 },
  'toe-in': { a: 2.5, b: 6 },
}
// Approach fixes and the autopilot's hover: rules 1's 160 m out and 144 m up, closer and lower
// over the timber of a confined clearing for a steep approach.
const steep = Object.freeze({ out: 90, up: 60 })

const cues = {
  slope: 'Hold level · uphill skid first',
  'toe-in': 'Toes on the bar · tail over the edge',
}

function build(grid, site, handling, practice) {
  const spec = { ...gradeFor(site.id), ...practice }
  // Assisted lands at Rising Wolf on a knoll instead of the toe-in, so the tour always ends
  // (#348); the ring and site id stay.
  const kind = spec.kind === 'toe-in' && handling === 'assisted' ? 'knoll' : spec.kind
  const slope = spec.slope ?? 0
  const t = Math.tan(MathUtils.degToRad(slope))
  const sh = Math.sin(site.heading),
    ch = Math.cos(site.heading)
  const shape = shapes[kind]
  const zone = {
    site,
    kind,
    ring: spec.ring,
    slope,
    // The Handling the zone was built for, so changing it in the air changes neither the shape
    // nor the slope rule until the next flight.
    handling,
    // The direction the surface falls, east and south, and the plane's normal.
    fall: { x: ch, z: sh },
    up: new Vector3(t * ch, 1, t * sh).normalize(),
    shape,
    approach: kind === 'confined' ? steep : null,
    cue: kind === 'toe-in' ? cues[kind] : slope > 0 ? cues.slope : null,
    level: elevation(grid, site.x, site.z),
    reach: JOIN,
  }
  // Metres along and across the approach.
  zone.local = (x, z) => {
    const dx = x - site.x,
      dz = z - site.z
    return [dx * sh - dz * ch, dx * ch + dz * sh]
  }
  // How far outside the shelf a point lies, and the shelf's height at its nearest point.
  const plane = (v) => zone.level - t * v
  function outside(u, v) {
    if (shape.r) {
      const d = Math.hypot(u, v)
      return [d - shape.r, plane(d > shape.r ? (v * shape.r) / d : v)]
    }
    const uc = MathUtils.clamp(u, -shape.a, shape.a),
      vc = MathUtils.clamp(v, -shape.b, shape.b)
    return [Math.hypot(u - uc, v - vc), plane(vc)]
  }
  zone.outside = (x, z) => outside(...zone.local(x, z))[0]
  const natural = (u, v) => elevation(grid, site.x + u * sh + v * ch, site.z - u * ch + v * sh)

  if (shape) {
    // Raise the shelf until no natural ground within MARGIN of it stands within LIP of it, so it
    // falls away on every side.
    const extent = shape.r ?? Math.hypot(shape.a, shape.b)
    for (let u = -extent - MARGIN; u <= extent + MARGIN; u++)
      for (let v = -extent - MARGIN; v <= extent + MARGIN; v++) {
        const [out, edge] = outside(u, v)
        if (out <= MARGIN) zone.level = Math.max(zone.level, natural(u, v) + LIP + zone.level - edge)
      }
    zone.reach = extent + BLEND
  }

  // The surface within the zone's reach.
  zone.height = (x, z) => {
    const [u, v] = zone.local(x, z)
    const nature = elevation(grid, x, z)
    if (shape) {
      const [out, edge] = outside(u, v)
      if (out <= 0) return plane(v)
      // The sides fall away, then ease into the natural slope.
      const side = Math.max(nature, edge - FALL * out)
      return mix(side, nature, MathUtils.smoothstep(out, MARGIN + 4, BLEND))
    }
    const d = Math.hypot(u, v)
    // Exactly rules 1's shelf when level.
    return d <= SHELF ? plane(v) : mix(plane(v), nature, MathUtils.smoothstep(d, SHELF, JOIN))
  }
  // Where the shelf's plane is the surface the skids meet. Behind a toe-in bar that is the bar,
  // since only the toes touch.
  zone.on = (x, z) => {
    if (kind === 'toe-in') return zone.safe(x, z)
    const [u, v] = zone.local(x, z)
    return shape ? outside(u, v)[0] <= 0 : u * u + v * v <= SHELF * SHELF
  }
  // A centre from which every skid can stand on the shelf with the rotors clear.
  zone.safe = (x, z) => {
    const [u, v] = zone.local(x, z)
    // A toe-in from either side: facing the mountain, the tail hangs over the rising slope.
    // Across it the front of both skids must fit, not the whole aircraft's reach.
    if (kind === 'toe-in') return Math.abs(u) <= shape.a + 3 && Math.abs(v) <= shape.b - 1 + 1e-9
    if (shape?.r) return Math.hypot(u, v) <= shape.r - SKID
    if (shape) return Math.abs(u) <= shape.a - SKID && Math.abs(v) <= shape.b - SKID
    return Math.hypot(u, v) <= SHELF - SWEEP
  }
  zone.inRing = (x, z) => {
    const [u, v] = zone.local(x, z)
    if (kind !== 'toe-in') return u * u + v * v <= (zone.ring + 1e-9) ** 2
    return Math.abs(u) <= shape.a + 4 && Math.abs(v) <= shape.b
  }
  // The toe-in bar, where the front of the skids rests.
  zone.onBar = (p) => {
    const [u, v] = zone.local(p.x, p.z)
    return Math.abs(u) <= shape.a + 1e-9 && Math.abs(v) <= shape.b + 1e-9
  }
  // Metres from the nearest skid point that must stay on to the edge of the ring, or of the bar
  // for the front of the skids, negative outside.
  zone.edge = (skids) =>
    Math.min(
      ...(kind === 'toe-in' ? [skids[0], skids[2]] : skids).map((p) => {
        const [u, v] = zone.local(p.x, p.z)
        return kind === 'toe-in'
          ? Math.min(shape.a - Math.abs(u), shape.b - Math.abs(v))
          : zone.ring - Math.hypot(u, v)
      }),
    )
  return zone
}

// Install the zones on a flight ground: `landingZones({ handling })` is the `zones` argument of
// flightGround. Handling is read once, when the flight starts. Flight school (#354) can reshape the
// base's zone into a practice pad, and adds the clearings of its boxes.
export function landingZones({ handling = 'standard', school } = {}) {
  return function install(ground, grid) {
    const zones = ground.sites.map((site) =>
      build(grid, site, handling, site.role === 'base' && school?.zone),
    )
    const boxes = school?.boxes.map((p) => ({ ...p, level: elevation(grid, p.x, p.z) })) ?? []
    const boxAt = (x, z, r) => boxes.find((p) => (x - p.x) ** 2 + (z - p.z) ** 2 <= r * r)
    const bySite = new Map(zones.map((z) => [z.site, z]))
    // Each zone's centre and squared reach.
    const spots = new Float64Array(zones.flatMap(({ site, reach }) => [site.x, site.z, reach * reach]))
    const nearest = ({ x, z }) =>
      zones.reduce((a, b) =>
        Math.hypot(x - a.site.x, z - a.site.z) <= Math.hypot(x - b.site.x, z - b.site.z) ? a : b,
      )
    const within = (x, z, r) => zones.find(({ site }) => (x - site.x) ** 2 + (z - site.z) ** 2 <= r * r)
    const { normal, land, hazard, obstacle } = ground
    const base = { normal, land, hazard, obstacle }
    // The hut at the base (#359), the one thing dressed at a pad that can be hit.
    const hut = hutOn(ground.sites.find((site) => site.role === 'base'))
    Object.assign(ground, {
      zone: (site) => bySite.get(site),
      // The ring of a site, or of the one nearest a position.
      ring: (p) => (bySite.get(p) ?? nearest(p)).ring,
      outline: (site, radius, width) => outline(bySite.get(site), radius, width),
      dress: (...scene) => dress(zones, ground, school, ...scene),
      ringAt: (x, z) => zones.find((zone) => zone.inRing(x, z))?.site,
      height(x, z) {
        // Sampled for every blade point, so find the zone without a call for each.
        for (let i = 0; i < zones.length; i++) {
          const dx = x - spots[3 * i],
            dz = z - spots[3 * i + 1]
          if (dx * dx + dz * dz <= spots[3 * i + 2]) return zones[i].height(x, z)
        }
        const nature = elevation(grid, x, z)
        const box = boxes.length && boxAt(x, z, YARD[1])
        if (!box) return nature
        return mix(box.level, nature, MathUtils.smoothstep(Math.hypot(x - box.x, z - box.z), ...YARD))
      },
      normal(x, z) {
        const zone = zones.find((zone) => zone.on(x, z))
        return zone ? zone.up.clone() : base.normal(x, z)
      },
      land(x, z) {
        if (boxAt(x, z, OPEN)) return 0
        const zone = within(x, z, CLEARING)
        if (zone?.kind !== 'confined') return base.land(x, z)
        const kind = cover(grid, x, z)
        if (Math.hypot(x - zone.site.x, z - zone.site.z) >= CONFINED) return 1
        return kind === 1 || kind === 2 ? 0 : kind
      },
      clear(x, z) {
        const zone = within(x, z, 62)
        return (
          !!boxAt(x, z, OPEN + 6) ||
          (!!zone && (zone.kind !== 'confined' || within(x, z, CONFINED + TIMBER) === zone))
        )
      },
      obstacle: (x, z) => (hut(x, z) ? ground.height(x, z) + HUT.up : base.obstacle(x, z)),
      hazard(x, z) {
        if (hut(x, z)) return 'base hut'
        if (boxAt(x, z, YARD[0])) return null
        const zone = within(x, z, NEAR)
        if (!zone) return base.hazard(x, z)
        if (!zone.safe(x, z)) return 'shelf edge'
        const tilt = Math.acos(Math.min(1, ground.normal(x, z).y))
        return tilt > MathUtils.degToRad(zone.slope + 3) ? 'slope' : null
      },
      approach(site) {
        const { out, up } = bySite.get(site)?.approach ?? { out: 160, up: 144 }
        const { x, z, heading } = site
        return {
          x: x - out * Math.sin(heading),
          y: ground.height(x, z) + up,
          z: z + out * Math.cos(heading),
          heading,
        }
      },
      hover: (site) => bySite.get(site)?.approach,
    })
  }
}
