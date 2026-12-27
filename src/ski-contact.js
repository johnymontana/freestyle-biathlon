import { clamp, mix } from './terrain.js'
import { cos, exp, hypot, sin, square, tanh } from './portable-math.js'

// The HUD message for a tree strike. Reports find strikes by their 'tree' event kind.
const TREE_STRIKE = 'Tree strike'
// From how much ice or tree well under the skis on the player is told of it: by the readout above the
// speedometer (./hud/surface.js), and after a heat by the card of what the rivals knew (./relate/ridden.js).
export const UNDERFOOT = { ice: 0.42, well: 0.2 }

export function suspension() {
  return {
    powder: 0,
    ice: 0,
    well: 0,
    moguls: 0,
    sink: 0,
    legs: spring(),
    body: spring(),
    pressure: 1,
    bias: 0,
    roughness: 0,
    split: 0,
    tip: 0,
    bank: 0,
    slope: 0,
    slip: 0,
    shock: 0,
    camera: 0,
  }
}

// Exact underdamped step with a constant target over one physics tick.
// Velocities persist through reversals and after the last bump.
export function spring() {
  return { value: 0, velocity: 0 }
}

export function stepSpring(state, target, frequency, damping, dt) {
  const w = 2 * Math.PI * frequency
  const decay = damping * w
  const rate = Math.sqrt(w * w - decay * decay)
  const attenuation = exp(-decay * dt)
  const c = attenuation * cos(rate * dt)
  const s = (attenuation * sin(rate * dt)) / rate
  const x = state.value - target
  const v = state.velocity
  state.value = target + x * c + (v + decay * x) * s
  state.velocity = v * c - (w * w * x + decay * v) * s
}

// Sample both skis on the skier's actual traverse, including a forest fork.
// The longer chord looks a fraction of a second ahead. Subtracting its
// interpolated height rejects even a steep, uniformly inclined surface.
function absorb(r, surface, dt, moving) {
  const {
    course: { snow },
    speed,
    d,
    lateral: x,
    line,
    contact: s,
  } = r
  const forward = r.air?.forward ?? speed / hypot(1, r.grade)
  const drift = clamp(r.v / Math.max(forward, 7), -1.25, 1.25)
  const origin = line?.offset(d) ?? 0
  const height = (along, across = 0) => {
    const branch = line ? line.offset(clamp(d + along, line.enter, line.exit)) - origin : 0
    return snow.sample(d + along, x + drift * along + branch + across).height
  }
  const reach = 0.79 / hypot(1, drift)
  const width = 0.19
  const fl = height(reach, -width),
    fr = height(reach, width)
  const bl = height(-reach, -width),
    br = height(-reach, width)
  const left = height(0, -width),
    right = height(0, width)
  const cross = (fr + br - fl - bl) / (4 * width)
  // Continue reading the slope below the skier in flight for the impact
  // velocity at touchdown. The legs and edges are unloaded until then.
  s.slope = (bl + br - fl - fr) / (4 * reach)
  const archL = left - 0.5 * (fl + bl)
  const archR = right - 0.5 * (fr + br)
  const arch = (archL + archR) * 0.5
  const ease = (rate) => 1 - exp(-rate * dt)
  const track = (key, target, rate) => {
    s[key] = mix(s[key], moving ? target : 0, ease(rate))
  }
  track('bank', clamp(cross, -0.44, 0.44), 15)
  track('tip', clamp((fr - fl - br + bl) / 3.16, -0.116, 0.116), 42)
  track('split', clamp(0.5 * (right - left) - width * mix(cross, s.bank, 0.45), -0.064, 0.064), 38)
  track('bias', clamp((archR - archL) * 2.8 + s.split * 2, -0.31, 0.31), 26)

  const pace = clamp(speed / 21, 0, 1)
  const lead = Math.min(1.35, forward * (0.042 + dt * 0.5))
  const span = 2.5 / hypot(1, drift)
  const before = height(lead - span),
    after = height(lead + span)
  const crest = height(lead) - (before + after) * 0.5
  const relief = clamp(Math.abs(crest) * 2.6, 0, 1)
  track('roughness', relief * pace, relief > s.roughness ? 22 : 5)
  // The legs shorten as the snow rises. Leave some travel in reserve
  // for the next trough and cushion the end of both strokes.
  const stroke = crest * (0.48 + 0.39 * pace) * (1 - 0.26 * s.powder)
  const travel = stroke > 0 ? 0.245 : 0.131
  const flex = travel * tanh(stroke / travel) + 0.053 * s.roughness + s.shock * 0.17
  stepSpring(s.legs, moving ? flex : 0, 5.9, 0.73 + 0.18 * clamp(s.powder, 0, 1), dt)
  stepSpring(s.body, s.legs.value, 4.35, 0.81, dt)

  // Convex snow unloads the edges. Concave snow presses them into the
  // trough. Bound the normal acceleration so a fast crest remains skiable.
  const curvature = (-2 * arch) / (reach * reach)
  const bend = 1 + square(r.grade + s.slope)
  const normal = (curvature * forward * forward) / (9.81 * bend * Math.sqrt(bend))
  const cushion = 1 - 0.5 * clamp(s.powder, 0, 1)
  const impact = r.impact ? clamp(r.impact.speed / 17, 0, 1) * exp(-r.impact.t * 13) : 0
  const pressure = 1 + cushion * 0.86 * tanh(normal * 0.095) + impact
  s.pressure = mix(s.pressure, moving ? Math.min(pressure, 2) : 1, ease(45))
  // Let the camera settle onto the runout even before the skis touch it.
  const baseline = 0.5 * surface.height + 0.25 * (before + after)
  s.camera = mix(s.camera, r.ramp ? 0 : baseline, ease(7))
}

export function ride(r, dt, dir, brake, tuck) {
  const {
    course: { snow },
    speed: v,
    d,
    lateral: x,
    contact: s,
  } = r
  const moving = !r.air && !r.ramp
  const surface = snow.sample(d, x)
  const ease = (rate) => 1 - exp(-rate * dt)
  for (const key of ['powder', 'ice', 'well', 'moguls'])
    s[key] = mix(s[key], moving ? surface[key] : 0, ease(23))
  s.shock = Math.max(0, s.shock - dt * 1.85)
  const { ice, powder, well } = s
  const slip = clamp(ice * 0.83 + well * 0.45 + s.shock * 0.43, 0, 0.9)
  absorb(r, surface, dt, moving)
  s.sink = mix(s.sink, clamp(powder * (0.32 - 0.19 * clamp(v / 32, 0, 1)) + 0.1 * well, 0, 0.18), ease(19))
  s.slip = mix(s.slip, slip, ease(12))
  if (r.air) {
    r.v = mix(r.v, dir * (r.line ? 5.22 : 7.54), ease(4))
    return
  }
  // Gravity parallel to the slope, speed-dependent snow resistance and
  // aerodynamic drag. The speed floor keeps shallow traverses playable.
  const grade = clamp(r.grade + s.slope, -0.55, 1.25)
  const gravity = (9.81 * grade) / hypot(1, grade)
  const drag = (0.0069 - (tuck ? 0.00185 : 0)) * v * v
  const plough = powder * (1.55 + 0.113 * v) + well * (7 + 0.48 * v)
  // Work lost to repeated flexion and to pushing snow out of a trough.
  const compression = Math.max(0, s.pressure - 1)
  const grip = 1 + 0.46 * Math.min(0, s.pressure - 1) + 0.14 * compression
  const loss =
    (1 - ice * 0.77) * (0.7 + 0.09 * Math.abs(r.v)) +
    0.21 * Math.abs(s.legs.velocity) +
    1.3 * compression +
    1.8 * s.shock +
    plough
  const acceleration = gravity + 3.75 + (r.boosting ? 13 : tuck ? 1.7 : 0) - drag - loss
  const pace = brake ? Math.min(acceleration, (7 - v) * (3.3 - ice * 2.66) * grip) : acceleration
  r.speed = clamp(v + pace * dt, Math.min(7, v + dt * 4), 51)
  const response = (9.4 - 2.8 * powder) * (1 - slip) * grip
  const cut = (r.line ? 9 : 13) * (1 - 0.33 * powder - 0.24 * ice - 0.48 * well)
  const downhill = -9.81 * s.bank * (0.35 + slip)
  r.v = mix(r.v, dir * cut, ease(response)) + downhill * dt
}

export function collide(r, d0, x0) {
  const s = r.contact
  if (!s) return
  const near = r.course.snow.bins[Math.floor(r.d / 8)]
  if (!near) return
  for (const tree of near) {
    if (tree.d <= d0 || tree.d > r.d || r.lift > tree.h || tree.line !== r.line) continue
    const dx = mix(x0, r.lateral, (tree.d - d0) / (r.d - d0)) - tree.x
    if (Math.abs(dx) > tree.trunk) continue
    const away = dx < 0 ? -1 : 1
    r.speed *= 0.35
    if (r.air) r.air.forward *= 0.45
    r.x += away * (tree.trunk - Math.abs(dx))
    r.v = away * 4.1
    r.streak = 0
    r.treeHits++
    s.shock = 1
    r.say('tree', TREE_STRIKE, 'miss')
  }
}
