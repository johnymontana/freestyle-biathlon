import * as T from 'three'
import { clamp, mix } from './terrain.js'
import { lateralOf } from './race.js'

// A pass or fall moment frames both riders while the other is within PAIR_RANGE metres (#67).
export const PAIR_RANGE = 60
// The camera keeps this many metres of snow either side of the pair, and goes no further out.
const PAIR_MARGIN = 4
const PAIR_MAX = 120
const PAIR_FADE = 10

// Where the other rider of a looping pass or fall moment is from the player, in metres along the
// player's course and across it, with a weight that fades from 1 to 0 over the last PAIR_FADE
// metres before PAIR_RANGE, so the camera eases out rather than cutting. Null when the rider is off
// the tape now or out of range. view.pair is its id; the states come from the tape, never the
// live heat. Along and across are measured on the player's tangent, which is close enough at
// these gaps on a bend or across fork lines.
export function pairOffset(view) {
  const { state: r, pair } = view
  const other = pair != null && r.rivals?.find((o) => o?.id === pair)
  if (!other) return null
  const along = other.d - r.d
  const across = other.lateral - lateralOf(r)
  const gap = Math.hypot(along, across)
  if (gap >= PAIR_RANGE) return null
  return { along, across, weight: clamp((PAIR_RANGE - gap) / PAIR_FADE, 0, 1) }
}

// Keep the camera in the course frame. It follows the jump arc without
// inheriting the skier's somersault, ski chatter, or rotation about the hips.
export function frameReplay(world, view, p, foot, hang) {
  const { camera } = world
  const { state: r, angle, pitch, zoom, distance, top, bottom } = view
  const behind = Math.cos(angle),
    side = Math.sin(angle)
  const tilt = clamp(pitch + behind * Math.atan(p.grade) * (1 - hang * 0.65), -1.17, 1.36)
  let radius = (distance * (1 + hang * 0.3)) / zoom
  // With a pair, aim halfway between the riders and back off until both fit across the frame.
  // The field of view below shows at least about 0.7 m across per metre of radius: in landscape
  // its height does, and in portrait it widens to keep that width.
  const pair = pairOffset(view)
  // How far the aim moves towards the midpoint, in metres along the course and across it.
  let shift = 0,
    sideways = 0
  if (pair) {
    const span = Math.hypot(pair.along, pair.across) + 2 * PAIR_MARGIN
    radius = mix(radius, clamp(span / 0.7, radius, PAIR_MAX), pair.weight)
    shift = (pair.along / 2) * pair.weight
    sideways = (pair.across / 2) * pair.weight
  }
  const ahead = -behind * radius * Math.cos(tilt),
    across = side * radius * Math.cos(tilt)
  const aim = foot.clone()
  aim.x += p.dx * shift - p.dz * sideways
  aim.z += p.dz * shift + p.dx * sideways
  if (r.contact && !r.air && !r.ramp) {
    // Keep the bumps visible, while still following large elevation changes.
    aim.y = mix(aim.y, p.y + r.contact.camera, 0.45)
  }
  // The midpoint's drop, after the bump smoothing so it is not partly undone.
  aim.y -= p.grade * shift
  aim.y += 0.84
  camera.position.set(
    aim.x + p.dx * ahead - p.dz * across,
    aim.y + radius * Math.sin(tilt),
    aim.z + p.dz * ahead + p.dx * across,
  )
  // A clear eye point can still hide the boots behind an intervening
  // snow rib. Check three points along the sightline down to the bindings.
  if (r.lift < 3) {
    const probe = new T.Vector3()
    for (const f of [0.32, 0.64, 1]) {
      probe.lerpVectors(foot, camera.position, f)
      // The ground under the probe, which moves with the aim when a pair shifts it.
      probe.y = p.y - p.grade * (shift + ahead) * f
      const hit = world.contact(r.d + (shift + ahead) * f, probe, world.props.ramps.get(r.ramp))
      if (hit) {
        const clearance = f === 1 ? 0.62 : 0.1
        const ankle = foot.y + 0.15
        camera.position.y = Math.max(camera.position.y, ankle + (hit.point.y + clearance - ankle) / f)
      }
    }
  }
  camera.lookAt(aim)
  // Place the skier in the space between the title and transport controls.
  const safe = clamp(1 - (top + bottom) / innerHeight, 0.42, 1)
  const height = Math.max(2.88 / safe, 3.15 / camera.aspect)
  camera.fov = 2 * T.MathUtils.radToDeg(Math.atan(height / (2 * 4.45)))
  camera.setViewOffset(innerWidth, innerHeight, 0, (bottom - top) * 0.5, innerWidth, innerHeight)

  // Only omit nearby obstacles that pass directly between lens and rider. With a pair, a tree may
  // still hide the other rider: the sightline test stays on the player.
  // This affects the replay draw list alone, never collision detection.
  const dx = camera.position.x - foot.x,
    dz = camera.position.z - foot.z
  const length2 = dx * dx + dz * dz
  return (x, z, width) => {
    const vx = x - foot.x,
      vz = z - foot.z
    const u = (vx * dx + vz * dz) / length2
    return u > 0.05 && u < 1.15 && (vx - u * dx) ** 2 + (vz - u * dz) ** 2 < width * width
  }
}

const focus = new T.Vector3()
const other = new T.Vector3()
const pair = new T.Vector3()
const hangOf = (r) => (r.air ? Math.sin((r.air.t / r.air.duration) * Math.PI) : 0)

// The replay camera on the rider the view follows (#187): the player, or a rival's state from
// the tape. A second rider within PAIR_WITHIN metres is framed too: the camera aims between them
// and backs off to hold both. stand(state, out) writes where a rider stands. Reads only the
// sampled states, so seeking is unaffected. Returns frameReplay's sightline test. trackAt(state)
// gives the track point on a rider's own line, glades included.
export function frameRider(
  world,
  view,
  p,
  foot,
  hang,
  stand,
  trackAt = (s) => s.course.at(s.d),
  within = 10,
) {
  const r = view.state
  const rivals = r.rivals ?? []
  const index = view.following ? view.tape.rivals.findIndex((t) => t.id === view.following) : -1
  const s = index >= 0 ? rivals[index] : null
  let subject = r
  if (s && !s.far) {
    subject = s
    p = trackAt(s)
    foot = stand(s, focus)
    hang = hangOf(s)
  }
  // Following the player alone keeps the player centred.
  if (subject === r) return frameReplay(world, view, p, foot, hang)
  // The nearest other rider in reach, the player included.
  let near = null
  let gap = within
  for (const o of [r, ...rivals]) {
    if (!o || o === subject || o.far || o.phase === 'done' || Math.abs(o.d - subject.d) > within) continue
    const at = o === r ? other.copy(world.player.root.position) : stand(o, other)
    const d = at.distanceTo(foot)
    if (d < gap) {
      gap = d
      near = pair.copy(at)
    }
  }
  const aim = near ? near.add(foot).multiplyScalar(0.5) : foot.clone()
  const shot = Object.create(view, {
    state: { value: subject },
    distance: { value: view.distance * (near ? 1 + gap / 7 : 1) },
  })
  return frameReplay(world, shot, p, aim, hang)
}
