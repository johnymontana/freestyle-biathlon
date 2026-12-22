import { lines } from './geo.js'
import { clearOf } from './flight-group.js'
import { stakeSpot } from './flight-whiteout.js'
import { clamp } from './terrain.js'

// Where the sock, wands and base buildings of flight rules 2 stand (#359), and what the wind does
// to them. Pure rules with no drawing: flight-markers.js draws them. Only the hut is an obstacle.
export const HUT = Object.freeze({ u: 40, v: -14, long: 6, deep: 4, up: 6 })
const SOCK_OUT = 25, // metres from the ring
  TIGHT = 30, // metres from the centre at most in a confined clearing, short of its timber
  SWING = [35, -35, 55, -55, 75, -75, 100, -100], // degrees off the approach's far side, in the order tried
  LANE = 10, // metres either side of the approach to a confined clearing's poles
  SAFE = 2.8, // metres the snow may dip below a wand: a shelf's own shoulder is up to 2.6
  BEYOND = Array.from({ length: 12 }, (_, i) => i + 1), // metres past it that this holds for
  CORRIDOR = 3 // metres either side of the approach line kept clear
const DEG = Math.PI / 180
const level = { kind: 'shelf', slope: 0 }

// A point u metres along the site's approach heading and v to its right.
export function spot({ x, z, heading }, u, v = 0) {
  const s = Math.sin(heading),
    c = Math.cos(heading)
  return { x: x + u * s + v * c, z: z - u * c + v * s }
}

export const onApproach = (u, v) => u < 0 && u > -60 && Math.abs(v) < CORRIDOR

// The windsock: beyond the pad from the approach, clear of the rotors, on open ground, and of the
// places tried the one nearest the pad's own height, so it shows against the snow.
function sockSpot(site, ring, kind, ground) {
  const far = kind === 'confined' ? Math.min(TIGHT, ring + SOCK_OUT) : ring + SOCK_OUT
  const pad = ground.height(site.x, site.z)
  let best = null
  for (const swing of SWING) {
    const p = spot(site, far * Math.cos(swing * DEG), far * Math.sin(swing * DEG))
    if (ground.land(p.x, p.z)) continue
    const off = Math.abs(ground.height(p.x, p.z) - pad)
    // The first within a few metres will do.
    if (!best || off < best.off - 3) best = { ...p, off }
  }
  return best && { x: best.x, z: best.z }
}

// Wands stand along a raised shelf's edge only where the mountain carries on from it, so a gap in
// them is a drop.
function safeEdge(site, { kind, shape }, ground) {
  const n = 16,
    out = 0.6
  const found = []
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n
    const reach = shape.r ?? Math.min(shape.a / Math.abs(Math.cos(a)), shape.b / Math.abs(Math.sin(a)))
    const at = (r) => [r * Math.cos(a), r * Math.sin(a)]
    const edge = reach + (kind === 'toe-in' ? out : -out)
    const height = (r) => {
      const { x, z } = spot(site, ...at(r))
      return ground.height(x, z)
    }
    const [u, v] = at(edge)
    const floor = height(edge) - SAFE
    if (onApproach(u, v) || BEYOND.some((r) => height(edge + r) < floor)) continue
    // The cabin hangs over the middle of a toe-in bar's far side.
    if (kind === 'toe-in' && Math.abs(v) < 4) continue
    found.push(spot(site, u, v))
  }
  return found
}

// The number painted in a ring: the run it starts, the one the tour is set to where a pad serves
// two, or the run that ends at a pickup.
export function runAt(site, target) {
  const id = site.pickup ?? (site.courses.includes(target) ? target : site.courses[0])
  return lines.find((line) => line.id === id)?.run ?? null
}

export function dressing(site, ground) {
  const { kind, shape } = ground.zone?.(site) ?? level
  const ring = ground.ring(site)
  const out = {
    role: site.role,
    kind,
    ring,
    sock: sockSpot(site, ring, kind, ground),
    wands: [],
    poles: [],
    posts: [],
  }
  if (shape) out.wands = safeEdge(site, { kind, shape }, ground)
  else if (site.role === 'drop')
    for (const a of [45, 135, 225, 315])
      out.wands.push(spot(site, (ring + 0.6) * Math.cos(a * DEG), (ring + 0.6) * Math.sin(a * DEG)))
  if (kind === 'confined') out.poles = [spot(site, -32, -LANE), spot(site, -32, LANE)]
  if (site.role === 'base') {
    // Clear of the departure to the north-east and of flight school's boxes.
    Object.assign(out, {
      deck: kind === 'shelf',
      hut: spot(site, HUT.u, HUT.v),
      drums: spot(site, HUT.u - 5, HUT.v + 6),
      parked: spot(site, 8, 44),
    })
    for (let k = 0; k < 6; k++) {
      const a = (30 + 60 * k) * DEG
      out.posts.push(spot(site, (ring + 1.6) * Math.cos(a), (ring + 1.6) * Math.sin(a)))
    }
  }
  return out
}

// Skis and packs beside a waiting group, shifted from under an aircraft down low beside them.
export function pileSpot(site, flight) {
  const s = Math.sin(site.heading),
    c = Math.cos(site.heading)
  const { x, z } = stakeSpot(site)
  const p = { x: x - 2.4 * c, z: z - 2.4 * s }
  return flight && flight.height < 6 ? clearOf(flight, p) : p
}

// The base hut as an obstacle, HUT.up metres over the ground it stands on (#359).
export function hutOn(site) {
  const s = Math.sin(site.heading),
    c = Math.cos(site.heading)
  return (x, z) => {
    const dx = x - site.x,
      dz = z - site.z
    return (
      Math.abs(dx * s - dz * c - HUT.u) <= HUT.deep / 2 && Math.abs(dx * c + dz * s - HUT.v) <= HUT.long / 2
    )
  }
}

// How a sock stands in the surface wind: `dir` radians clockwise from north that it streams to, and
// `fill`, 0 hanging at 2 m/s and under and 1 straight out at 8 m/s.
export function sockPose({ wx, wz, speed }, rest = 0) {
  return { dir: speed > 0.3 ? Math.atan2(wx, -wz) : rest, fill: clamp((speed - 2) / 6, 0, 1) }
}

// Points down the middle of a sock or along a flag's top edge, as [out, down] shares of its
// length: it drops from the mouth and straightens as it fills.
export function stream(fill, n) {
  const points = [[0, 0]]
  for (let i = 1; i <= n; i++) {
    const a = (1 - fill) * 1.45 * Math.min(1, (i - 0.5) / (0.35 * n)) + 0.06
    const [o, d] = points[i - 1]
    points.push([o + Math.cos(a) / n, d + Math.sin(a) / n])
  }
  return points
}

// How strongly loose snow streams over a pad, from 2.5 m/s to full at 8.
export const drifting = (speed) => clamp((speed - 2.5) / 5.5, 0, 1)
