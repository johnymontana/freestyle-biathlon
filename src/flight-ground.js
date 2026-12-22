import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { MAIN_ROTOR, SKID_POINTS, TAIL_ROTOR } from './airframe.js'
import { RING_RADIUS, siteAt, sites } from './flight-sites.js'
import { cover, elevation, mix, tileAt } from './terrain.js'

const SHELF = 22,
  JOIN = 40,
  CLEARING = 56
const SKID_RADIUS = Math.max(...SKID_POINTS.map(({ x, z }) => Math.hypot(x, z)))
const SWEEP = Math.ceil(
  Math.max(MAIN_ROTOR.radius, Math.hypot(TAIL_ROTOR.x, TAIL_ROTOR.z) + TAIL_ROTOR.radius),
)
const SUPPORT = 0.1

// Sample the swept discs independently of blade phase and drawing detail.
function rotorDisc(hub, vertical) {
  const points = [hub]
  for (const r of [hub.radius / 2, hub.radius]) {
    const n = 4 * Math.ceil((Math.PI * r) / 2)
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n
      const d = r * Math.cos(a)
      points.push({
        x: hub.x + (vertical ? 0 : d),
        y: hub.y + (vertical ? d : 0),
        z: hub.z + r * Math.sin(a),
      })
    }
  }
  return points
}
const mainDisc = rotorDisc(MAIN_ROTOR, false)
const tailDisc = rotorDisc(TAIL_ROTOR, true)

// In an unblended tile a bilinear patch reaches its extrema at its corners.
// Include every cell centre line crossing the square around the footprint.
function cuts(v, origin, step, radius) {
  const bounds = [v - radius, v + radius]
  const first = Math.ceil((v - radius - origin) / step - 0.5)
  for (let t = origin + (first + 0.5) * step; t < v + radius; t += step) bounds.push(t)
  return bounds
}

const hazards = [null, 'forest', 'rock', 'water', 'ice']

// The same prepared surface and obstacle envelope serve flight physics and
// flight scenery. The racing surface and the underlying terrain stay intact.
// Flight rules 2 passes `zones` (landingZones in flight-zones.js), which reshapes each site's
// landing zone (#346); every internal call goes through `ground` so the zones apply throughout.
export function flightGround(grid, zones) {
  function height(x, z) {
    const site = siteAt(x, z, JOIN)
    if (!site) return elevation(grid, x, z)
    const level = elevation(grid, site.x, site.z)
    const d = Math.hypot(x - site.x, z - site.z)
    if (d <= SHELF) return level
    return mix(level, elevation(grid, x, z), MathUtils.smoothstep(d, SHELF, JOIN))
  }

  function normal(x, z) {
    const { height } = ground
    return new Vector3(
      height(x - 5, z) - height(x + 5, z),
      10,
      height(x, z - 5) - height(x, z + 5),
    ).normalize()
  }

  // Flight trees and rocks, including overhangs, must stay within their
  // mapped cells and below these ceilings on every graphics profile.
  function land(x, z) {
    const kind = cover(grid, x, z)
    return (kind === 1 || kind === 2) && siteAt(x, z, CLEARING) ? 0 : kind
  }

  function obstacle(x, z) {
    const kind = ground.land(x, z)
    return ground.height(x, z) + (kind === 1 ? 34 : kind === 2 ? 3 : 0)
  }

  function clearance(x, y, z) {
    return y - ground.obstacle(x, z)
  }

  function hazard(x, z) {
    if (siteAt(x, z, SHELF - SWEEP)) return null
    if (siteAt(x, z, JOIN + RING_RADIUS)) return 'shelf edge'
    const tile = tileAt(grid, x, z)
    const { step, w, h } = tile
    const margin = tile === grid.at(-1) ? 0 : 120
    const radius = step === 10 ? 2 : 1
    // Never trust a single clear pixel, the clamped grid edge or the inset
    // blend. Require a homogeneous neighbourhood at native resolution.
    for (let i = -radius; i <= radius; i++) {
      for (let j = -radius; j <= radius; j++) {
        const a = x + i * step,
          b = z + j * step
        if (
          a < tile.x + margin ||
          a >= tile.x + w * step - margin ||
          b < tile.z + margin ||
          b >= tile.z + h * step - margin ||
          tileAt(grid, a, b) !== tile
        )
          return 'boundary'
        const kind = cover(grid, a, b)
        if (kind !== 0) return hazards[kind] ?? 'unknown'
      }
    }
    if (ground.normal(x, z).y < Math.cos(MathUtils.degToRad(3))) return 'slope'
    // Screen the gear for support, the tail sweep for uphill obstacles and
    // the surrounding clearing for abrupt changes in terrain.
    for (const r of [SKID_RADIUS, SWEEP, RING_RADIUS]) {
      const xs = cuts(x, tile.x, step, r)
      const zs = cuts(z, tile.z, step, r)
      let low = Infinity,
        high = -Infinity
      for (const a of xs) {
        for (const b of zs) {
          const y = ground.height(a, b)
          low = Math.min(low, y)
          high = Math.max(high, y)
        }
      }
      if (r === SWEEP && high - ground.height(x, z) > 0.35) return 'uneven'
      if (high - low > (r === SKID_RADIUS ? SUPPORT : 1)) return 'uneven'
    }
    return null
  }

  // Metres, radians clockwise from grid north. Positive pitch raises the
  // nose and positive bank lowers the right skid. Origin between the skids.
  function footprint({ x, y, z, heading = 0, pitch = 0, bank = 0 }) {
    const rotation = new Quaternion().setFromEuler(new Euler(pitch, -heading, -bank, 'YXZ'))
    const point = new Vector3()
    function gap(local) {
      point.copy(local).applyQuaternion(rotation)
      return clearance(x + point.x, y + point.y, z + point.z)
    }

    const skids = SKID_POINTS.map((p) => {
      const clearance = gap(p)
      return { x: x + point.x, y: y + point.y, z: z + point.z, gap: clearance }
    })
    const skidGap = Math.min(...skids.map((p) => p.gap))
    const ring = ground.ringAt(x, z)
    const site = ring && skids.every((p) => ground.ringAt(p.x, p.z) === ring) ? ring : null
    const mainGap = Math.min(...mainDisc.map(gap))
    const tailGap = Math.min(...tailDisc.map(gap))
    const bellyGap = gap({ x: 0, y: 0.54, z: 0 })
    const blocked = ground.hazard(x, z)
    const clear = !blocked && mainGap > 0 && tailGap > 0 && bellyGap > 0
    const supported = clear && Math.abs(skidGap) <= 1e-7 && skids.every((p) => p.gap <= SUPPORT)
    return { skids, skidGap, mainGap, tailGap, bellyGap, site, blocked, clear, supported }
  }

  // Surveyed recovery fixes. Spawn level and stationary, facing the pad.
  function approach({ x, z, heading }) {
    const y = ground.height(x, z) + 144
    return { x: x - 160 * Math.sin(heading), y, z: z + 160 * Math.cos(heading), heading }
  }

  // `ring` is a site's ring radius, `ringAt` the site whose ring holds a point and `clear` says
  // where the scenery plants no trees.
  const ground = { height, normal, land, obstacle, clearance, sites, hazard, footprint, approach }
  Object.assign(ground, { ring: () => RING_RADIUS, ringAt: siteAt, clear: (x, z) => siteAt(x, z, 62) })
  zones?.(ground, grid)
  return ground
}
