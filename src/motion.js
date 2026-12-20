import * as T from 'three'
import { clamp, mix } from './geo.js'
import { allMoves } from './economy.js'

const vec = (...xyz) => new T.Vector3(...xyz)
const rotation = (x, y, z) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'))
const pi = Math.PI
const smooth = (t) => {
  const f = clamp(t, 0, 1)
  return f * f * (3 - 2 * f)
}
const windowed = (t, start, end) => smooth((t - start) / (end - start))
const envelope = (f, inTime, outTime) => smooth(f / inTime) * smooth((1 - f) / outTime)
const down = vec(0, -1, 0)
const up = vec(0, 1, 0)

// Accelerate into the rotation, carry momentum, then check the rotation.
// The integral reaches exactly one turn with zero speed at both ends.
function revolution(t) {
  const ramp = 0.205
  const start = (x) => (x * x) / (2 * ramp * (1 - ramp))
  if (t < ramp) return start(t)
  if (t > 1 - ramp) return 1 - start(1 - t)
  return (t - ramp * 0.5) / (1 - ramp)
}

// The snow stops the skis first. Knees, shoulders and head bottom out later.
export function absorption(impact, delay = 0) {
  if (!impact) return 0
  const t = impact.t - delay
  const load = clamp(impact.speed / 16, 0.36, 1.18)
  const sink = 0.085 + 0.052 * load
  const up = sink + (impact.stomp ? 0.21 : 0.31)
  const flex = windowed(t, 0, sink) * (1 - windowed(t, sink, up))
  const recoil = impact.stomp ? 0.095 : 0.165
  const rebound = recoil * windowed(t, sink, up) * (1 - windowed(t, up, up + 0.15))
  return (flex - rebound) * (0.36 + 0.64 * load)
}

// Bend in the requested plane while maintaining two fixed segment lengths.
// Targets beyond reach are pulled onto the reachable sphere before solving.
export function joint(start, end, pole, upper, lower) {
  const dir = end.clone().sub(start)
  const d = clamp(dir.length(), Math.abs(upper - lower) + 0.002, upper + lower - 0.001)
  if (dir.lengthSq() < 1e-9) dir.copy(down)
  dir.normalize()
  end.copy(start).addScaledVector(dir, d)
  pole.addScaledVector(dir, -dir.dot(pole))
  if (pole.lengthSq() < 1e-7) pole.set(1, 0, 0).cross(dir)
  if (pole.lengthSq() < 1e-7) pole.set(0, 1, 0).cross(dir)
  const x = (upper * upper - lower * lower + d * d) / (2 * d)
  return start
    .clone()
    .addScaledVector(dir, x)
    .addScaledVector(pole.normalize(), Math.sqrt(Math.max(0, upper * upper - x * x)))
}

// Metres from the joint centres in scripts/skier.py. The forearm ends at the pole grip.
export const bones = { thigh: 0.456, shin: 0.433, upper: 0.332, fore: 0.336 }
// How far through its pose a move is at air time t, from 0 to 1. A held grab (#156) waits at the
// peak while held: the first half of its own duration plays before the hold and the rest after.
// A move with no hold plays straight through, as before.
export function progress(m, t) {
  const hold = m.hold ?? 0
  const span = m.end - m.t - hold
  const e = t - m.t
  return clamp((e < span / 2 ? e : Math.max(span / 2, e - hold)) / span, 0, 1)
}
export function motion(r, t, slopeUp = null) {
  const flight = r.air
  const remaining = flight ? flight.duration - flight.t : 0
  const flightWeight = flight ? smooth(flight.t / 0.215) * smooth(remaining / 0.265) : 0
  const ground = 1 - flightWeight
  const trick = flight?.rot.at(-1)
  const f = trick ? progress(trick, flight.t) : 0
  const direction = trick?.side ?? 1
  // A signature trick (#158) takes a base move's shape and turns it more times.
  const shape = trick && (allMoves[trick.type]?.pose ?? trick.type)
  const turns = (trick && allMoves[trick.type]?.turns) ?? 1
  const key = (name, attack = 0.31, release = 0.31) => (shape === name ? envelope(f, attack, release) : 0)
  const grab = key('grab', 0.34, 0.32),
    mute = key('cross', 0.35, 0.33),
    split = key('daffy', 0.41, 0.37)
  const roll = key('rodeo', 0.29, 0.34),
    cork = key('cork', 0.34, 0.32),
    spin = key('spin', 0.34, 0.34)
  const back = key('flip'),
    front = key('front')
  // A tweak (#156) twists a held grab further across the body.
  const tweak = (trick?.tweak ?? 0) * (grab + mute + split)
  const compact = roll + cork + back + front
  const turn = 2 * pi * revolution(f) * turns
  const around = shape === 'spin' || shape === 'rodeo' ? turn : shape === 'cork' ? 2 * turn : 0
  const somersault = shape === 'flip' || shape === 'rodeo' ? turn : shape === 'front' ? -turn : 0
  const wind = direction * Math.sin(2 * pi * f) * envelope(f, 0.13, 0.13)
  const twist = wind * (spin + cork + roll)
  const contact = r.contact
  const soft = (contact?.powder ?? 0) * ground
  const slide = (contact?.slip ?? 0) * ground
  const legTravel = (contact?.legs.value ?? 0) * ground
  const stroke = Math.tanh((contact?.legs.velocity ?? 0) * 0.35) * ground
  const rough = (contact?.roughness ?? 0) * ground
  const pressure = 1 + ((contact?.pressure ?? 1) - 1) * ground
  const bias = (contact?.bias ?? 0) * ground
  const impact = absorption(r.impact)
  const kneeFlex = impact + legTravel / 0.22
  const spineFlex = Math.min(1.32, absorption(r.impact, 0.036) + ((contact?.body.value ?? 0) * ground) / 0.29)
  const settle = absorption(r.impact, 0.071)
  const travel = clamp((r.stanceSpeed ?? r.speed) / 19, 0, 1)
  const wake = Math.sin(t * 2.76) * 0.047 * travel
  const change = clamp(r.edgeChange ?? 0, -1, 1) * ground
  const steer = clamp(r.turn + (r.bend ?? 0) + wake, -1, 1)
  const transfer = clamp((r.weight?.velocity ?? 0) / 7, -1, 1) * ground
  const lean = mix(steer, r.weight?.value ?? steer, 0.65)
  const carve =
    clamp(lean, -1, 1) *
    ground *
    (1 - 0.38 * slide) *
    (0.46 + 0.54 * travel) *
    (1 + 0.14 * Math.min(0, pressure - 1))
  const edge = Math.abs(carve)
  const tuck = ground * clamp(r.tuck + (r.boostFlash ?? 0) * 0.12, 0, 1) * (1 - edge * 0.7)
  const brake = (r.braking ?? 0) * ground
  const approach = r.approach
  const timeToLip = approach ? (approach.d - r.d) / Math.max(7, r.speed) : 10
  const onLip = approach ? smooth((approach.width - Math.abs(r.x - approach.x)) / 1.25) : 0
  const coil =
    onLip *
    windowed(timeToLip, 0.04, 0.22) *
    (1 - windowed(timeToLip, 0.22, 0.65)) *
    (r.launchReady ? 1 : 0.57)
  const extend = flight
    ? (flight.ramp ? 1 : windowed(flight.t, 0, 0.072)) * (1 - smooth(flight.t / 0.18))
    : onLip * (1 - smooth(timeToLip / 0.14))
  const ready = flight ? smooth((0.34 - remaining) / 0.31) : r.impact ? 1 - smooth(r.impact.t / 0.16) : 0
  const open = flightWeight * (1 - compact - grab - mute - split - spin)
  const chatter = travel * (Math.sin(t * 12) * 0.003 + Math.sin(t * 6.13) * 0.006) * ground
  const drift = flight ? Math.sin(5.14 * flight.t) * open : 0
  const yaw = -clamp(Math.atan2(r.v ?? 0, Math.max(18, r.speed)) * 0.81 + r.turn * 0.1, -0.61, 0.61) * ground
  const pivot = rotation(
    somersault + cork * 1.06 + 0.08 * open,
    yaw + direction * around,
    direction * (roll * 0.96 + cork * 0.94 + spin * 0.145 + 0.42 * tweak) + 0.24 * mute - 0.16 * grab,
  )
  // The feet ride the local mesh. Balance the upper body relative to the
  // longer downhill grade, expressed in the skier's turned coordinate frame.
  const balance = new T.Quaternion()
  if (slopeUp) {
    const localUp = slopeUp.clone().applyQuaternion(pivot.clone().invert())
    balance.rotateTowards(new T.Quaternion().setFromUnitVectors(up, localUp), 0.39)
  }
  const counter = (amount) => new T.Quaternion().slerp(balance, amount)
  const seat =
    0.21 * impact +
    0.144 * coil +
    0.115 * tuck +
    0.088 * brake +
    0.17 * edge -
    0.048 * Math.abs(change) -
    0.028 * Math.abs(transfer)
  // Keep room to retract the legs even when already low in a tuck or turn.
  const compression = clamp(seat + legTravel * (1 - 1.42 * Math.max(0, seat)), -0.102, 0.395)
  const hips = vec(
    carve * 0.487 - 0.034 * change + 0.064 * bias,
    0.923 - compression + 0.061 * extend - 0.026 * ready + chatter - 0.036 * flightWeight + 0.041 * compact,
    0.124 +
      0.066 * soft +
      compression * 0.41 -
      0.045 * stroke +
      0.043 * tuck -
      0.055 * extend +
      0.014 * ready,
  ).applyQuaternion(counter(0.38))
  const torso = rotation(
    -0.502 +
      (contact ? 0.46 * Math.atan(r.grade) * ground : 0) +
      soft * 0.13 -
      0.46 * tuck -
      0.204 * brake -
      0.33 * spineFlex -
      0.067 * rough -
      0.052 * stroke -
      0.255 * coil +
      0.095 * extend +
      0.232 * flightWeight -
      0.125 * spin -
      0.56 * compact -
      0.21 * front +
      0.15 * back +
      0.22 * grab -
      0.56 * mute +
      0.117 * split,
    0.39 * carve +
      0.092 * change +
      0.082 * transfer +
      0.65 * twist -
      0.66 * grab +
      0.44 * mute +
      0.37 * split,
    -0.222 * carve +
      0.105 * bias +
      0.104 * change -
      0.54 * grab -
      0.44 * mute -
      0.23 * split +
      direction * (0.14 * roll - 0.13 * cork),
  )
  torso.premultiply(counter(0.76))
  const pelvis = rotation(
    -0.14 - 0.15 * kneeFlex + 0.046 * stroke,
    0.18 * carve - 0.22 * twist - 0.165 * grab + 0.28 * mute,
    -0.097 * carve + 0.21 * bias,
  ).premultiply(counter(0.52))
  const atTorso = (x, y, z) => vec(x, y, z).applyQuaternion(torso).add(hips)
  const gaze = rotation(
    -0.065 +
      (contact ? 0.63 * Math.atan(r.grade) * ground : 0) -
      0.17 * tuck -
      0.26 * settle -
      0.066 * spineFlex -
      0.27 * ready -
      0.13 * coil -
      0.32 * front +
      0.235 * back -
      0.36 * (grab + mute),
    -0.19 * carve - 0.19 * change + 0.85 * twist - 0.88 * grab + 0.51 * mute + 0.28 * split,
    -0.085 * carve - 0.36 * grab - 0.32 * mute + 0.095 * twist,
  )
  gaze.premultiply(counter(0.94))
  const head = torso.clone().invert().multiply(gaze)
  let lowerBy = 0
  const legs = [-1, 1].map((s) => {
    const inside = s * carve
    const hip = vec(s * 0.104, 0, 0)
      .applyQuaternion(pelvis)
      .add(hips)
    const ankleRoll = -carve * (0.82 - 0.059 * inside) - transfer * 0.085
    const tip = rotation(
      s * (contact?.tip ?? 0) * ground +
        0.059 * soft +
        0.075 * open -
        0.29 * compact -
        0.74 * grab -
        0.23 * s * grab -
        0.91 * s * split -
        0.135 * s * mute +
        0.084 * spin,
      0.062 * s * open + 0.56 * s * mute + 0.15 * s * split + 0.16 * twist - 0.093 * grab - 0.055 * s * brake,
      ankleRoll +
        0.114 * s * open +
        0.26 * s * compact +
        0.21 * s * mute +
        0.41 * s * grab +
        0.132 * s * split,
    )
    const stance =
      0.166 +
      0.04 * slide +
      0.027 * rough -
      0.023 * soft +
      0.07 * edge +
      0.036 * brake +
      0.04 * ready +
      0.039 * open -
      0.042 * spin -
      0.037 * tuck
    const ski = vec(
      s * stance + 0.015 * carve + 0.055 * mute,
      s * (contact?.split ?? 0) * ground +
        0.055 * Math.abs(Math.sin(ankleRoll)) +
        0.116 * open +
        0.138 * spin +
        0.37 * compact +
        0.212 * split +
        grab * (s === 1 ? 0.465 : 0.245) +
        mute * (s === -1 ? 0.415 : 0.318),
      -0.127 * inside -
        0.089 * s * bias +
        0.049 * change * s +
        split * s * 0.403 +
        0.12 * compact +
        0.162 * grab -
        0.04 * mute -
        0.106 * s * open -
        0.086 * s * spin,
    )
    const ankleOffset = vec(0, 0.191, -0.014).applyQuaternion(tip)
    const ankle = ankleOffset.clone().add(ski)
    // On snow, bring the pelvis within reach of BOTH planted boots
    // before solving either leg. Never tow the outside ski off its edge.
    if (!flight || flightWeight === 0) {
      const span2 = (hip.x - ankle.x) ** 2 + (hip.z - ankle.z) ** 2
      const height = Math.sqrt(Math.max(0, (bones.thigh + bones.shin - 0.02) ** 2 - span2))
      lowerBy = Math.max(lowerBy, hip.y - ankle.y - height)
    }
    return { s, hip, ankle, ankleOffset, ski, tip }
  })
  hips.y -= lowerBy
  for (const leg of legs) {
    const { s, hip, ankle, ankleOffset, ski } = leg
    hip.y -= lowerBy
    leg.knee = joint(
      hip,
      ankle,
      vec(0.12 * s + 0.695 * carve + 0.22 * s * compact + 0.36 * mute, 0, -1),
      bones.thigh,
      bones.shin,
    )
    ski.copy(ankle).sub(ankleOffset)
  }
  const limbs = legs.map((leg) => {
    const { s } = leg
    const shoulder = atTorso(s * 0.198, 0.5, -0.02)
    const inside = s * carve
    const spread =
      0.437 +
      0.081 * slide +
      0.082 * rough +
      0.064 * soft +
      0.226 * open +
      0.109 * edge +
      0.101 * brake -
      0.167 * tuck +
      0.105 * split -
      0.058 * compact
    const palm = vec(
      s * spread + carve * 0.372 + change * 0.097 - bias * 0.16,
      0.853 -
        0.156 * inside -
        0.046 * edge -
        0.133 * tuck -
        0.165 * spineFlex +
        0.072 * stroke -
        s * transfer * 0.067 -
        0.161 * coil +
        0.139 * extend +
        0.326 * open +
        s * 0.072 * drift +
        0.15 * spin +
        0.081 * split * s +
        0.105 * ready +
        chatter +
        0.027 * Math.sin(t * 4.8 + s),
      -0.337 -
        0.032 * tuck -
        0.111 * change * s -
        0.077 * ready +
        0.186 * coil -
        0.096 * brake -
        0.114 * inside -
        0.095 * kneeFlex -
        0.061 * rough -
        0.105 * transfer * s +
        0.118 * s * drift,
    )
    // Keep the hands forward when the skier folds. Lead the next turn
    // with one wrist and let the opposite pole trail through the release.
    const plant = s * (transfer + 0.46 * bias)
    palm.applyQuaternion(counter(0.51))
    const reachPoint = shoulder
      .clone()
      .add(
        vec(
          s * (0.17 + 0.11 * rough - 0.1 * tuck),
          -0.31 + 0.09 * stroke - 0.06 * plant + 0.12 * tuck,
          -0.36 - 0.092 * plant - 0.06 * kneeFlex,
        ),
      )
    palm.lerp(reachPoint, 0.56 * ground)
    // A small reserve in the elbow keeps it off the straight-arm IK limit.
    const armLength = (bones.upper + bones.fore) * (1 - 0.117 * ground)
    palm.sub(shoulder).clampLength(0, armLength).add(shoulder)
    if (compact || spin || grab || mute || split) {
      const rotationPose = atTorso(
        s * (0.324 + 0.105 * split + 0.295 * (grab + mute)),
        0.195 + 0.24 * spin + 0.195 * (grab + mute + split) - 0.112 * s * twist,
        -0.372 + 0.123 * split - 0.12 * spin + s * 0.115 * wind,
      )
      palm.lerp(rotationPose, compact + spin + grab + mute + split)
    }
    // The right glove grips the right tail or reaches across to the left
    // ski under the toe. Both targets are in the corresponding ski's frame.
    const reach = s === 1 ? grab + mute : 0
    let hold = null
    if (reach) {
      const board = grab ? legs[1] : legs[0]
      hold = vec(grab ? 0.057 : -0.049, 0.058, grab ? 0.632 : -0.409)
        .applyQuaternion(board.tip)
        .add(board.ski)
      palm.lerp(hold, reach)
    }
    const elbow = joint(
      shoulder,
      palm,
      vec(s * (0.815 + 0.88 * tuck), -0.54 + 0.48 * tuck, 1 - 0.63 * grab),
      bones.upper,
      bones.fore,
    )
    const trail = vec(
      s * (0.185 + 0.251 * edge + 0.53 * open + 0.27 * compact + 0.41 * reach) - 0.18 * carve,
      -0.49 -
        0.124 * inside -
        0.24 * change * s +
        0.195 * tuck +
        0.084 * spineFlex -
        0.23 * Math.max(0, plant) +
        0.1 * stroke +
        0.24 * open -
        0.34 * (split + spin) -
        0.09 * s * drift +
        0.27 * compact +
        0.37 * reach +
        0.081 * Math.sin(3.4 * t + s),
      0.82 + 0.17 * tuck - 0.27 * inside - 0.23 * change * s - 0.35 * plant - 0.17 * rough,
    )
    // Sweep the free pole away from the forearm as the hand reaches over
    // the shoulder. Keep the shaft clear of the jacket through the release.
    if (s === -1 && grab) trail.lerp(vec(-1, -0.23, -0.28), grab)
    trail.normalize()
    if (ground > 0) {
      // The pole basket may skim the snow, never pass through the ground.
      const lowerLimit = -Math.max(0.01, palm.y - 0.032) / 1.298 - flightWeight
      if (trail.y < lowerLimit) {
        trail.y = 0
        trail.setLength(Math.sqrt(1 - lowerLimit * lowerLimit))
        trail.y = lowerLimit
      }
    }
    const grip = new T.Quaternion().setFromUnitVectors(down, trail)
    const load = clamp((1 - inside) * 0.5 + s * bias, 0, 1) * ground
    return { ...leg, shoulder, elbow, palm, hold, grip, load }
  })
  return {
    pivot,
    hips,
    torso,
    pelvis,
    head,
    limbs,
    carve,
    kneeFlex,
    spineFlex,
    pressure,
    flightWeight,
    ready,
    coil,
    twist,
  }
}
