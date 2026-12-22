import * as T from 'three'
import { clamp, mix } from './geo.js'
import { allMoves } from './economy.js'
import { HEAT_CLOCK } from './range-grades.js'
import { MAT } from './marksmanship.js'

const vec = (...xyz) => new T.Vector3(...xyz)
const quat = () => new T.Quaternion()
const euler = new T.Euler()
const rotation = (out, x, y, z) => out.setFromEuler(euler.set(x, y, z, 'YXZ'))
const pi = Math.PI
const smooth = (t) => {
  const f = clamp(t, 0, 1)
  return f * f * (3 - 2 * f)
}
const windowed = (t, start, end) => smooth((t - start) / (end - start))
const envelope = (f, inTime, outTime) => smooth(f / inTime) * smooth((1 - f) / outTime)
const down = vec(0, -1, 0)
const up = vec(0, 1, 0)
const sweep = vec(-1, -0.23, -0.28)
const dir = vec()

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
// The result goes to out, which must not be start, end or pole.
export function joint(start, end, pole, upper, lower, out = vec()) {
  dir.copy(end).sub(start)
  const d = clamp(dir.length(), Math.abs(upper - lower) + 0.002, upper + lower - 0.001)
  if (dir.lengthSq() < 1e-9) dir.copy(down)
  dir.normalize()
  end.copy(start).addScaledVector(dir, d)
  pole.addScaledVector(dir, -dir.dot(pole))
  if (pole.lengthSq() < 1e-7) pole.set(1, 0, 0).cross(dir)
  if (pole.lengthSq() < 1e-7) pole.set(0, 1, 0).cross(dir)
  const x = (upper * upper - lower * lower + d * d) / (2 * d)
  return out
    .copy(start)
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

// shape is the base move a trick takes its pose from; a signature trick (#158) names one.
const key = (shape, f, name, attack = 0.31, release = 0.31) =>
  shape === name ? envelope(f, attack, release) : 0

// Race poses beyond skiing (#166): falls, contact, the start, the range and the finish. Each is a
// pure function of one frame of race state, so a replay seek lands on the same pose. Seconds:
// fall is the time to the snow and rise the get-up at the end of a wipeout's recovery; jostle
// rises and settles after a bump or shove; glance holds a look back; crouch builds through the
// countdown and push is the first double-pole stroke; sling takes the rifle off the back at a
// range and puts it back before the rider leaves; recoil is a shot's cooldown; getUp and turn end
// a graded range's prone and standing positions (#321); cheer and slump settle in after the finish.
export const BLEND = {
  fall: 0.45,
  rise: 0.9,
  jostle: [0.1, 0.55],
  glance: [0.3, 1.2, 0.45],
  crouch: 1.2,
  push: [0.95, 0.35],
  sling: 0.7,
  aim: [0.45, 0.4],
  getUp: 0.55,
  turn: 0.35,
  recoil: 0.23,
  cheer: 0.5,
}
// The rifle at the range (#166), in the torso's frame from the hips: the right palm under the
// grip and the left under the fore-end, 0.166 m further along the barrel, which points a little
// left of the chest so that, with the torso's turn at the range, it points downrange. The butt
// then sits in the front of the right shoulder. src/rider.js hangs the Rifle bone from these.
export const AIM = { grip: [0.09, 0.45, -0.343], fore: [0.04, 0.42, -0.501] }
// The graded range's shooting positions (#321, ADR 0050), from one frame of rangePose: the stage,
// the clock the range started on and the clock it was left on, the bolt's time, the breath's phase
// and the share of a hand-loaded spare still to go. Metres and radians in the skier's frame.
// yaw turns the whole body on the mat (+ to the left): prone lies 15° off the line of fire, the
// head to the right and the feet to the left, so the left elbow comes under the rifle; standing turns the left side to the
// targets, the feet across the line of fire. hips, torso and pelvis are the position's own; butt
// places the rifle's butt from the right shoulder, as seen down the range (x right, y up, -z
// downrange), and rise tips the barrel up. gaze tilts the head onto the stock (pitch, roll).
// elbow is each arm's bend direction (x outward), pole the poles' (x outward). Prone the skis lie flat and splayed behind,
// at ski from the hips' line, tips out by splay, and the poles lie on the snow. breath lifts the chest by that much pitch at the top of a breath.
export const STANCE = {
  prone: {
    yaw: -0.26,
    hips: [0.02, 0.13, -0.15],
    torso: [-1.12, -0.28, 0.06],
    pelvis: [-1.47, 0, 0],
    gaze: [0.02, -0.2],
    butt: [0.03, -0.04, -0.11],
    rise: 0.03,
    elbow: [
      [-0.3, -1, 0.1],
      [0.8, -1, 0.15],
    ],
    ski: [0.33, 0.86],
    splay: 0.28,
    pole: [0.85, -0.15, -0.05],
    breath: 0.035,
  },
  standing: {
    yaw: -1.45,
    hips: [-0.05, 1.04, 0.07],
    torso: [0.06, 0.32, -0.1],
    pelvis: [-0.06, 0.12, 0.05],
    gaze: [0.04, -0.18],
    butt: [0.05, 0.06, -0.05],
    rise: 0.02,
    elbow: [
      [0.05, -1, 0.25],
      [0.3, -0.15, -1],
    ],
    ski: null,
    splay: 0,
    pole: [0.25, -1, -0.4],
    breath: 0.02,
  },
}
// The rifle's palms are this far apart along the barrel (src/rider.js RIFLE.palms), and its butt
// this far behind the right palm.
const RIFLE_SPAN = 0.169
const RIFLE_BUTT = 0.234
// How each cause throws the rider: forward (+) or back (−), towards side (+1 right, −1 left)
// before a wipeout's own side, and how many sideways tumbles on the way down.
export const FALLS = {
  tree: { forward: -0.55, side: 1, tumble: 0 },
  landing: { forward: 0.65, side: 0.7, tumble: 1 },
  knockdown: { forward: 0.1, side: 1, tumble: 0 },
  balance: { forward: -0.2, side: -1, tumble: 0 },
}
// The weights motion() blends in for r, written into a (a fresh object if none). rifle says the rig carries a rifle it can take off its
// back; without one the range keeps the skiing pose. Fields that r lacks leave a pose out.
const ACT_FIELDS = [
  'lie',
  'rise',
  'forward',
  'side',
  'tumble',
  'jostle',
  'jostleSide',
  'shove',
  'shoveSide',
  'glance',
  'glanceSide',
  'crouch',
  'push',
  'stroke',
  'sling',
  'aim',
  'recoil',
  'graded',
  'prone',
  'stand',
  'bolt',
  'breath',
  'reload',
  'cheer',
  'slump',
]
export function acts(r, rifle = false, a = {}) {
  for (const k of ACT_FIELDS) a[k] = 0
  const d = r.down
  if (d) {
    const cause = FALLS[d.cause] ?? FALLS.balance
    const recovery = d.recovery ?? 2
    const fall = windowed(d.t, 0, BLEND.fall)
    a.rise = windowed(d.t, recovery - BLEND.rise, recovery)
    a.lie = fall * (1 - a.rise)
    a.forward = cause.forward
    a.side = cause.side * (d.side ?? 1)
    // The tumble finishes before the get-up starts; a whole turn ends where it began.
    const tumbling = Math.max(BLEND.fall, Math.min(2 * BLEND.fall, recovery - BLEND.rise))
    a.tumble = cause.tumble * revolution(clamp(d.t / tumbling, 0, 1))
  }
  const j = r.jostle
  if (j) {
    const [rise, settle] = BLEND.jostle
    a.jostle = windowed(j.t, 0, rise) * (1 - windowed(j.t, rise, rise + settle))
    a.jostleSide = j.side || 1
  }
  // The shove pose waits on #147, which sets r.shove = { t, side } on the rider who pushes.
  const s = r.shove
  if (s) {
    const [rise, settle] = BLEND.jostle
    a.shove = windowed(s.t, 0, rise) * (1 - windowed(s.t, rise + 0.1, rise + 0.1 + settle))
    a.shoveSide = s.side || 1
  }
  const g = r.glance
  if (g) {
    const [rise, hold, settle] = BLEND.glance
    a.glance = windowed(g.t, 0, rise) * (1 - windowed(g.t, rise + hold, rise + hold + settle))
    a.glanceSide = g.side || 1
  }
  if (r.phase === 'count') a.crouch = windowed(3 - (r.count ?? 3), 0, BLEND.crouch)
  else if (r.phase === 'ski' && r.elapsed < BLEND.push[0] + BLEND.push[1] && !d) {
    const [stroke, release] = BLEND.push
    a.push = 1 - windowed(r.elapsed, stroke, stroke + release)
    a.stroke = smooth(r.elapsed / stroke)
    // The countdown crouch unwinds into the stroke.
    a.crouch = a.push * (1 - a.stroke)
  }
  const m = r.rangePose
  if (rifle && m && (r.phase === 'range' || r.phase === 'leaving')) gradedActs(r, m, a)
  else if (rifle && (r.phase === 'range' || r.phase === 'leaving')) {
    // A range runs its clock down from 16 s, or under the graded range (ADR 0050) from clockStart;
    // leaving runs down the exit hold. A tape records no clockStart until #327, and under the graded
    // range records a clock only in a heat, where it starts at HEAT_CLOCK.
    const start = r.clockStart ?? ((r.clock ?? 16) > 16 ? HEAT_CLOCK : 16)
    const held = r.phase === 'range' ? start - (r.clock ?? start) : null
    a.sling = held === null ? windowed(r.clock ?? 0, 0.1, 0.1 + BLEND.sling) : windowed(held, 0, BLEND.sling)
    a.aim = held === null ? a.sling : windowed(held, BLEND.aim[0], BLEND.aim[0] + BLEND.aim[1])
    if (r.phase === 'range' && r.cooldown > 0) {
      // Under the graded range the bolt takes longer than the recoil pose (#312); bolt is its time.
      const since = (r.bolt ?? BLEND.recoil) - r.cooldown
      a.recoil = windowed(since, 0, 0.04) * (1 - windowed(since, 0.04, BLEND.recoil))
    }
  }
  if (r.phase === 'done') {
    const w = windowed(r.after ?? 0, 0, BLEND.cheer)
    if ((r.mood ?? 1) >= 0) a.cheer = w
    else a.slump = w
  }
  return a
}

// The graded range's weights (#321): getting into position takes the stage's mat time (#313), with
// the rifle off the back first; leaving, the rider gets up over BLEND.getUp (prone) or turns back
// over BLEND.turn (standing) and the rifle goes on the back over BLEND.sling, all before it leaves
// the mat. The bolt hand cycles while the bolt runs after the recoil, a hand-loaded spare is a reach
// to the stock (#316) and the chest follows the breath.
function gradedActs(r, m, a) {
  const prone = m.stage === 'prone'
  a.graded = 1
  let posture
  if (r.phase === 'range') {
    const settle = MAT[m.stage] ?? MAT.standing
    const on = m.start - (r.clock ?? m.start)
    a.sling = windowed(on, 0, 0.55 * settle)
    posture = windowed(on, 0.4 * settle, settle)
    a.aim = windowed(on, 0.6 * settle, settle)
    if (r.cooldown > 0) {
      const bolt = m.bolt ?? BLEND.recoil
      const since = bolt - r.cooldown
      a.recoil = windowed(since, 0, 0.04) * (1 - windowed(since, 0.04, BLEND.recoil))
      // The bolt: the right hand goes to the handle once the kick is past and back on the grip.
      const span = Math.max(0.1, bolt - BLEND.recoil)
      a.bolt = Math.sin(pi * clamp((since - BLEND.recoil * 0.6) / span, 0, 1))
    }
    a.reload = m.load > 0 ? Math.sin(pi * clamp(1 - m.load, 0, 1)) : 0
    a.breath = (m.breath ?? 0) * a.aim
  } else {
    // A rider held for misses skates to the penalty loop after stay seconds: up, and the rifle on
    // the back, by then.
    const since = (m.exit ?? 0) - (r.clock ?? 0)
    const stay = Math.max(0.05, m.stay ?? m.exit ?? 0)
    posture = 1 - windowed(since, 0, Math.min(prone ? BLEND.getUp : BLEND.turn, stay))
    const from = Math.min(0.1, 0.2 * stay)
    a.sling = 1 - windowed(since, from, Math.min(from + BLEND.sling, stay))
    a.aim = 1 - windowed(since, 0, Math.min(0.15, stay))
  }
  a.prone = prone ? posture : 0
  a.stand = prone ? 0 : posture
}

// A pose for motion() to fill. A rider keeps one and passes it every frame, so a call
// allocates nothing; the pose is valid until the next call with it.
export function motionFrame() {
  const limb = () => ({
    s: 0,
    hip: vec(),
    ankle: vec(),
    ankleOffset: vec(),
    ski: vec(),
    tip: quat(),
    knee: vec(),
    shoulder: vec(),
    elbow: vec(),
    palm: vec(),
    hold: null,
    grip: quat(),
    load: 0,
  })
  const frame = {
    pivot: quat(),
    hips: vec(),
    torso: quat(),
    pelvis: quat(),
    head: quat(),
    limbs: [limb(), limb()],
    carve: 0,
    kneeFlex: 0,
    spineFlex: 0,
    pressure: 1,
    flightWeight: 0,
    ready: 0,
    coil: 0,
    twist: 0,
    // How far the hips drop for a fall (#166), and the race pose weights from acts().
    sink: 0,
    act: acts({}),
  }
  Object.defineProperty(frame, 'scratch', {
    value: {
      balance: quat(),
      aim: quat(),
      inverse: quat(),
      counter: quat(),
      gaze: quat(),
      localUp: vec(),
      reach: vec(),
      offset: vec(),
      pose: vec(),
      pole: vec(),
      trail: vec(),
      hang: vec(),
      holds: [vec(), vec()],
      stance: quat(),
      facing: quat(),
      ground: vec(),
      rifle: [vec(), vec()],
    },
  })
  return frame
}

// rig: what the rig can do; rig.rifle says it has a Rifle bone for the range poses (#166).
const bareRig = Object.freeze({ rifle: false })
export function motion(r, t, slopeUp = null, out = motionFrame(), rig = bareRig) {
  const scratch = out.scratch
  const act = acts(r, rig.rifle, out.act)
  const lie = act.lie
  // Hands leave the poles' skiing line for these poses; legs and boots keep their solver.
  const handWeights = lie + act.sling + act.cheer + act.slump + act.crouch + act.push
  const hands = Math.min(1, handWeights)
  const rising = Math.sin(pi * act.rise) * (r.down ? 1 : 0)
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
  const grab = key(shape, f, 'grab', 0.34, 0.32),
    mute = key(shape, f, 'cross', 0.35, 0.33),
    split = key(shape, f, 'daffy', 0.41, 0.37)
  const roll = key(shape, f, 'rodeo', 0.29, 0.34),
    cork = key(shape, f, 'cork', 0.34, 0.32),
    spin = key(shape, f, 'spin', 0.34, 0.34)
  const back = key(shape, f, 'flip'),
    front = key(shape, f, 'front')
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
    out.pivot,
    somersault + cork * 1.06 + 0.08 * open - 0.62 * act.forward * lie,
    yaw + direction * around + STANCE.prone.yaw * act.prone + STANCE.standing.yaw * act.stand,
    direction * (roll * 0.96 + cork * 0.94 + spin * 0.145 + 0.42 * tweak) +
      0.24 * mute -
      0.16 * grab -
      act.side * (1.38 * lie + 2 * pi * act.tumble) -
      0.13 * act.jostleSide * act.jostle,
  )
  // Lying down lowers the hips, which the pivot turns around, to the snow.
  const sink = 0.6 * lie
  // The feet ride the local mesh. Balance the upper body relative to the
  // longer downhill grade, expressed in the skier's turned coordinate frame.
  const balance = scratch.balance.identity()
  if (slopeUp) {
    const localUp = scratch.localUp.copy(slopeUp).applyQuaternion(scratch.inverse.copy(pivot).invert())
    balance.rotateTowards(scratch.aim.setFromUnitVectors(up, localUp), 0.39)
  }
  // Each counter rotation is used at once, before the next replaces it.
  const counter = (amount) => scratch.counter.identity().slerp(balance, amount)
  const seat =
    0.21 * impact +
    0.144 * coil +
    0.115 * tuck +
    0.088 * brake +
    0.17 * edge -
    0.048 * Math.abs(change) -
    0.028 * Math.abs(transfer) +
    0.2 * rising +
    0.16 * act.crouch +
    0.1 * act.push * Math.sin(pi * act.stroke) +
    0.12 * lie +
    0.06 * act.slump
  // Keep room to retract the legs even when already low in a tuck or turn.
  const compression = clamp(seat + legTravel * (1 - 1.42 * Math.max(0, seat)), -0.102, 0.395)
  const hips = out.hips
    .set(
      carve * 0.487 - 0.034 * change + 0.064 * bias - 0.07 * act.jostleSide * act.jostle,
      0.923 - compression + 0.061 * extend - 0.026 * ready + chatter - 0.036 * flightWeight + 0.041 * compact,
      0.124 +
        0.066 * soft +
        compression * 0.41 -
        0.045 * stroke +
        0.043 * tuck -
        0.055 * extend +
        0.014 * ready,
    )
    .applyQuaternion(counter(0.38))
  const torso = rotation(
    out.torso,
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
      0.117 * split -
      0.42 * act.crouch -
      0.5 * act.push * Math.sin(pi * act.stroke) -
      0.35 * rising +
      0.36 * lie +
      0.2 * act.cheer -
      0.5 * act.slump +
      0.12 * act.recoil +
      0.28 * act.aim,
    0.39 * carve -
      0.38 * act.glanceSide * act.glance +
      0.3 * act.shoveSide * act.shove -
      0.25 * act.aim +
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
      direction * (0.14 * roll - 0.13 * cork) +
      0.3 * act.jostleSide * act.jostle,
  )
  torso.premultiply(counter(0.76))
  const pelvis = rotation(
    out.pelvis,
    -0.14 - 0.15 * kneeFlex + 0.046 * stroke,
    0.18 * carve - 0.22 * twist - 0.165 * grab + 0.28 * mute,
    -0.097 * carve + 0.21 * bias,
  ).premultiply(counter(0.52))
  // The graded range's positions (#321): one stage's at a time, so the weights never add up.
  const posture = act.prone + act.stand
  const stance = r.rangePose?.stage === 'prone' ? STANCE.prone : STANCE.standing
  if (posture) {
    // The hips come down last, so the knees meet the snow as the legs go back, not before.
    const [x, y, z] = stance.hips
    hips.set(mix(hips.x, x, posture), mix(hips.y, y, posture * posture), mix(hips.z, z, posture))
    const [tx, ty, tz] = stance.torso
    const chest = stance.breath * act.breath - 0.06 * act.recoil
    torso.slerp(rotation(scratch.stance, tx + chest, ty, tz), posture)
    const [px, py, pz] = stance.pelvis
    pelvis.slerp(rotation(scratch.stance, px, py, pz), posture)
  }
  const atTorso = (target, x, y, z) => target.set(x, y, z).applyQuaternion(torso).add(hips)
  const gaze = rotation(
    scratch.gaze,
    -0.065 +
      (contact ? 0.63 * Math.atan(r.grade) * ground : 0) -
      0.17 * tuck -
      0.26 * settle -
      0.066 * spineFlex -
      0.27 * ready -
      0.13 * coil -
      0.32 * front +
      0.235 * back -
      0.36 * (grab + mute) +
      0.3 * act.crouch +
      0.25 * act.cheer -
      0.45 * act.slump -
      0.2 * act.aim +
      0.35 * lie,
    -1.15 * act.glanceSide * act.glance +
      0.22 * act.aim -
      0.19 * carve -
      0.19 * change +
      0.85 * twist -
      0.88 * grab +
      0.51 * mute +
      0.28 * split,
    -0.085 * carve - 0.36 * grab - 0.32 * mute + 0.095 * twist,
  )
  gaze.premultiply(counter(0.94))
  // Down the range, whatever the body's turn on the mat, with the cheek on the stock.
  const turned = STANCE.prone.yaw * act.prone + STANCE.standing.yaw * act.stand
  if (posture) gaze.slerp(rotation(scratch.stance, stance.gaze[0], -turned, stance.gaze[1]), posture)
  const head = out.head.copy(torso).invert().multiply(gaze)
  let lowerBy = 0
  const legs = out.limbs
  for (let i = 0; i < 2; i++) {
    const leg = legs[i]
    const s = (leg.s = i ? 1 : -1)
    const inside = s * carve
    const hip = leg.hip
      .set(s * 0.104, 0, 0)
      .applyQuaternion(pelvis)
      .add(hips)
    const ankleRoll = -carve * (0.82 - 0.059 * inside) - transfer * 0.085
    const tip = rotation(
      leg.tip,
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
    const ski = leg.ski.set(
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
    if (act.prone) {
      // Prone the skis lie flat on the snow behind, splayed tips out, the legs straight to them.
      const [across, back] = STANCE.prone.ski
      ski.lerp(scratch.pose.set(hips.x + s * across, 0, hips.z + back), act.prone)
      tip.slerp(rotation(scratch.stance, 0, -s * STANCE.prone.splay, 0), act.prone)
    }
    const ankleOffset = leg.ankleOffset.set(0, 0.191, -0.014).applyQuaternion(tip)
    const ankle = leg.ankle.copy(ankleOffset).add(ski)
    // On snow, bring the pelvis within reach of BOTH planted boots
    // before solving either leg. Never tow the outside ski off its edge.
    if (!flight || flightWeight === 0) {
      const span2 = (hip.x - ankle.x) ** 2 + (hip.z - ankle.z) ** 2
      const height = Math.sqrt(Math.max(0, (bones.thigh + bones.shin - 0.02) ** 2 - span2))
      lowerBy = Math.max(lowerBy, hip.y - ankle.y - height)
    }
  }
  hips.y -= lowerBy
  for (let i = 0; i < 2; i++) {
    const leg = legs[i]
    const { s, hip, ankle, ankleOffset, ski } = leg
    hip.y -= lowerBy
    const knee = scratch.pole.set(0.12 * s + 0.695 * carve + 0.22 * s * compact + 0.36 * mute, 0, -1)
    // Lying, the knees bend down onto the snow.
    if (act.prone) knee.lerp(scratch.offset.set(0.3 * s, -1, 0), act.prone)
    joint(hip, ankle, knee, bones.thigh, bones.shin, leg.knee)
    ski.copy(ankle).sub(ankleOffset)
  }
  if (act.graded) {
    // The graded range's rifle (#321): its butt in front of the right shoulder and its barrel down
    // the range, which the body's turn on the mat moves to -turned in the skier's frame. Both
    // palms are kept from the hips, as the hand pose blends them.
    const facing = rotation(scratch.facing, 0, -turned, 0)
    const [bx, by, bz] = stance.butt
    const rise = stance.rise
    const along = scratch.ground.set(0, Math.sin(rise), -Math.cos(rise)).applyQuaternion(facing)
    const [left, right] = scratch.rifle
    atTorso(right, 0.198, 0.5, -0.02)
      .add(scratch.pose.set(bx, by + 0.01 * act.breath, bz).applyQuaternion(facing))
      .addScaledVector(along, RIFLE_BUTT)
    left.copy(right).addScaledVector(along, RIFLE_SPAN).sub(hips)
    right.sub(hips)
  }
  for (let i = 0; i < 2; i++) {
    const leg = legs[i]
    const { s } = leg
    const shoulder = atTorso(leg.shoulder, s * 0.198, 0.5, -0.02)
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
    const palm = leg.palm.set(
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
    const reachPoint = scratch.reach
      .copy(shoulder)
      .add(
        scratch.offset.set(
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
        scratch.pose,
        s * (0.324 + 0.105 * split + 0.295 * (grab + mute)),
        0.195 + 0.24 * spin + 0.195 * (grab + mute + split) - 0.112 * s * twist,
        -0.372 + 0.123 * split - 0.12 * spin + s * 0.115 * wind,
      )
      palm.lerp(rotationPose, compact + spin + grab + mute + split)
    }
    if (handWeights) {
      // Sprawl on the snow, plant both poles ahead for the start and drive them back, take the
      // rifle to the shoulder (right hand on the grip, left under the fore-end), punch the air or
      // hang the arms at the finish, or shove a rider on one side.
      const strokeZ = mix(-0.5, 0.42, act.stroke)
      // The graded range holds the rifle where its own position puts it, below.
      const sling = act.graded ? 0 : act.sling
      const pose = atTorso(
        scratch.pose,
        s * (lie * 0.62 + act.crouch * 0.3 + act.push * 0.3 + act.cheer * 0.34 + act.slump * 0.2) +
          sling * (s === 1 ? AIM.grip : AIM.fore)[0],
        lie * 0.32 +
          act.crouch * 0.12 +
          act.push * mix(0.12, -0.25, act.stroke) +
          act.cheer * (1.12 + 0.07 * Math.sin(t * 7 + s)) -
          act.slump * 0.32 +
          sling * (s === 1 ? AIM.grip : AIM.fore)[1],
        -lie * 0.12 -
          act.crouch * 0.5 +
          act.push * strokeZ -
          act.cheer * 0.05 -
          act.slump * 0.2 +
          sling * (s === 1 ? AIM.grip : AIM.fore)[2] +
          0.05 * act.recoil,
      )
      if (act.graded) {
        pose.addScaledVector(scratch.rifle[i], act.sling)
        if (s === 1 && (act.bolt || act.reload)) {
          // The right hand works the bolt, up and to the right of the grip, or reaches forward
          // along the stock for a spare (#316), in the frame seen down the range.
          const hand = scratch.hang
            .set(0.05 * act.bolt + 0.05 * act.reload, 0.05 * act.bolt - 0.03 * act.reload, -0.12 * act.reload)
            .applyQuaternion(scratch.facing)
          pose.addScaledVector(hand, act.sling)
        }
      }
      // The pose terms carry their own weights; spread the blend between them.
      palm.lerp(pose.sub(hips).divideScalar(handWeights).add(hips), hands)
    }
    if (act.shove && s === act.shoveSide) palm.lerp(atTorso(scratch.pose, s * 0.78, 0.42, -0.18), act.shove)
    // The right glove grips the right tail or reaches across to the left
    // ski under the toe. Both targets are in the corresponding ski's frame.
    const reach = s === 1 ? grab + mute : 0
    let hold = null
    if (reach) {
      const board = grab ? legs[1] : legs[0]
      hold = scratch.holds[s === 1 ? 1 : 0]
        .set(grab ? 0.057 : -0.049, 0.058, grab ? 0.632 : -0.409)
        .applyQuaternion(board.tip)
        .add(board.ski)
      palm.lerp(hold, reach)
    }
    const elbow = scratch.pole.set(s * (0.815 + 0.88 * tuck), -0.54 + 0.48 * tuck, 1 - 0.63 * grab)
    if (posture) {
      // Prone both elbows go down onto the snow; standing the left rests on the hip and the right
      // lifts out to the side.
      const [ex, ey, ez] = stance.elbow[s === 1 ? 1 : 0]
      elbow.lerp(scratch.offset.set(s * ex, ey, ez), posture)
    }
    joint(shoulder, palm, elbow, bones.upper, bones.fore, leg.elbow)
    const trail = scratch.trail.set(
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
    if (s === -1 && grab) trail.lerp(sweep, grab)
    // With the rifle in the hands the poles hang from their wrist straps, a little out and back.
    if (act.sling) trail.normalize().lerp(scratch.hang.set(s * 0.15, -1, 0.1).normalize(), act.sling)
    // Prone they lie on the snow out to the sides, clear of the body and the line of fire;
    // standing they hang in front, clear of the legs.
    if (posture) {
      const [px, py, pz] = stance.pole
      trail.normalize().lerp(scratch.hang.set(s * px, py, pz).normalize(), posture)
    }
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
    leg.grip.setFromUnitVectors(down, trail)
    leg.load = clamp((1 - inside) * 0.5 + s * bias, 0, 1) * ground
    leg.hold = hold
  }
  out.carve = carve
  out.kneeFlex = kneeFlex
  out.spineFlex = spineFlex
  out.pressure = pressure
  out.flightWeight = flightWeight
  out.ready = ready
  out.coil = coil
  out.twist = twist
  out.sink = sink
  return out
}

// Poses held still for the helicopter's group (#352), in the skier's frame with the soles at y 0:
// seated on the bench, flying from the pilot's seat, kneeling in the huddle and hurrying bent low
// under the rotor. Each hand and foot is [left, right] or one side mirrored, from the sole or, for
// the hands, the hips. foot is the boot's pitch and knee the way the knees bend.
const seat = {
  hips: [0, 0.56, 0],
  torso: -0.2,
  pelvis: 0,
  gaze: -0.15,
  ankle: [0.13, 0.19, -0.42],
  foot: 0,
  knee: [0.1, 0.6, -1],
}
export const STILLS = {
  seated: { ...seat, palm: [0.15, 0.13, -0.27] },
  pilot: {
    ...seat,
    palm: [
      [-0.36, 0.08, -0.1],
      [0.05, 0.24, -0.36],
    ],
    ankle: [0.13, 0.19, -0.44],
  },
  huddle: {
    hips: [0, 0.53, 0.02],
    torso: -0.6,
    pelvis: -0.2,
    gaze: -0.45,
    ankle: [0.13, 0.17, 0.4],
    foot: -1.35,
    knee: [0.15, -1, -0.6],
    palm: [0.13, 0.1, -0.42],
  },
  crouched: {
    hips: [0, 0.72, 0.12],
    torso: -1,
    pelvis: -0.4,
    gaze: -0.35,
    ankle: [
      [-0.12, 0.19, -0.2],
      [0.12, 0.24, 0.36],
    ],
    foot: -0.1,
    knee: [0.1, 0, -1],
    palm: [0.2, 0.12, -0.45],
  },
}
export function still(kind, out = motionFrame()) {
  const p = STILLS[kind]
  const side = (v, i) => (Array.isArray(v[0]) ? v[i] : [(i ? 1 : -1) * v[0], v[1], v[2]])
  out.pivot.identity()
  out.sink = out.carve = out.kneeFlex = out.flightWeight = out.act.sling = 0
  const hips = out.hips.set(...p.hips)
  rotation(out.torso, p.torso, 0, 0)
  rotation(out.pelvis, p.pelvis, 0, 0)
  rotation(out.head, p.gaze - p.torso, 0, 0)
  out.limbs.forEach((leg, i) => {
    const s = (leg.s = i ? 1 : -1)
    leg.hip
      .set(s * 0.104, 0, 0)
      .applyQuaternion(out.pelvis)
      .add(hips)
    rotation(leg.tip, p.foot, 0, 0)
    leg.ankle.set(...side(p.ankle, i))
    joint(leg.hip, leg.ankle, vec(...side(p.knee, i)), bones.thigh, bones.shin, leg.knee)
    leg.ski
      .copy(leg.ankleOffset.set(0, 0.191, -0.014).applyQuaternion(leg.tip))
      .negate()
      .add(leg.ankle)
    leg.shoulder
      .set(s * 0.198, 0.5, -0.02)
      .applyQuaternion(out.torso)
      .add(hips)
    leg.palm.set(...side(p.palm, i)).add(hips)
    joint(leg.shoulder, leg.palm, vec(s * 0.8, -0.6, 0.6), bones.upper, bones.fore, leg.elbow)
    leg.grip.identity()
    leg.load = 0
    leg.hold = null
  })
  return out
}
