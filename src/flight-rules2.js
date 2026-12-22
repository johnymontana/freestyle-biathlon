import { SLOW } from './autopilot.js'
import { density, hash } from './flight-air.js'
import { legGrade } from './flight-grades.js'
import { ORDINARY, FAST, THRUST, BOOST, TILT } from './flight-motion.js'
import {
  ASSISTED,
  AVAILABLE,
  TRANSIENT,
  TRANSIENT_SECONDS,
  cushion,
  groundEffectHeight,
  loadFor,
  required,
} from './flight-power.js'
import { blow, clarity, clearAir } from './flight-whiteout.js'
import { clearApproach, debrief, watch } from './flight-score2.js'
import { brief } from './flight-briefing.js'
import { column, dials, fewest, horizon, panelBox, windMark } from './flight-instruments.js'
import { drawInset, frameInset, insetBox, moveCamera } from './flight-camera.js'
import { hear } from './audio/flight-sound.js'
import { feel, hint, relabel, shaper } from './flight-feel.js'
import { animate, castAt } from './flight-model.js'
import { learn } from './flight-school.js'
import { radio } from './flight-radio.js'
import { unload, wait } from './flight-group.js'
import { clearCounts, newLeg, restart, shudder, strike } from './flight-strikes.js'
import { THIN, grade, instrument, takeoffGap, touch } from './flight-landing2.js'
import { clamp, mix } from './terrain.js'

export { createAir } from './flight-air.js'
export { createPlumes } from './flight-plumes.js'
export { createScenery } from './flight-snow.js'
export { landingZones } from './flight-zones.js'
export { logbook } from './logbook.js'
export { School, schoolMenu } from './flight-school.js'

// Flight rules 2 (ADR 0049): power, weight and the air for Flight, and the matching autopilot
// behaviour. The game imports this module lazily when a tour flight starts under rules 2, the
// default, so the entry bundle and a rules 1 flight (?flight=1) carry none of it. Flight and
// Autopilot reach it through `flight.model`.

// Drag through the air (#342): 0.35 per m/s up to 12 m/s, so a hover drifts with the wind,
// then 0.15 per m/s more, so steady speed keeps rising with the stick.
const airDrag = (rel) => (rel <= 12 ? 0.35 * rel : 4.2 + 0.15 * (rel - 12))
// The climb above what the margin allows falls at the rate lift raises it.
const LIFT = 8
// The power full lift adds to what is required.
const PULL = 0.27
// Seconds with lift released, or power to spare, before the transient refills.
const REST = 8
const LEAN_FADE = 3
const STILL = { wx: 0, wy: 0, wz: 0, speed: 0, from: 0, gustiness: 0, turbulence: 0 }
const DEG = Math.PI / 180
const TAU = 2 * Math.PI
// Turbulence (#343): up to 3° of attitude and 2 m/s of vertical air per unit, the attitude
// never past 4°. Seconds to look ahead for a downdraft, and the ground speed below which the
// look-ahead counts no sink.
const BUMP_TILT = 3 * DEG,
  BUMP_MAX = 4 * DEG,
  BUMP_CLIMB = 2,
  AHEAD = 8,
  HOVERING = 5
// Two sines each, so the bumps are band-limited and repeatable.
const wave = (t, a, b, phase) =>
  0.6 * Math.sin((TAU * t) / a + phase) + 0.4 * Math.sin((TAU * t) / b + 2 * phase)

// The autopilot (#341): airspeed kept while climbing on a thin margin, and the slow-flight
// hand-back where the hover has under 3% power to spare.
const KEEP = 12,
  BEST = 40, // m/s through the air that needs the least power, so climbs the fastest
  SLIM = 0.03,
  HAND_OUT = 250,
  BRAKE = 4, // m/s² it plans to brake at for the hover, so it does not overshoot and loop back
  DECIDE = 650 // metres from the pad where it decides how to hand back

// Metres ahead whose ground the autopilot climbs over, and by how much.
const RISE = 400,
  CLEAR = 40

const moved = { vx: 0, vz: 0, vy: 0 }

// Pedals and turns (#345): the pedals' yaw rate in a hover, the weathervane's rad/s at full
// slip and the tailwind hover's wander.
const PEDAL = 55 * DEG,
  VANE = 1.3,
  WANDER = 8 * DEG,
  G = 9.81
const smooth = (v, a, b) => {
  const k = clamp((v - a) / (b - a), 0, 1)
  return k * k * (3 - 2 * k)
}

// Settling with power (#344): from grade 10 on Standard, grade 6 on Expert, never on Assisted.
// It sets in after ONSET seconds below 8 m/s airspeed and over 4 m/s down through the air more
// than 5 m up, and ends above 10 m/s airspeed or under 2 m/s down.
const ONSET = 0.6,
  SETTLED_LIFT = 0.3,
  SETTLED_SINK = 12,
  SETTLED_RATE = 4,
  SETTLED_TURBULENCE = 0.5,
  // The autopilot descends no faster than this through the air below 12 m/s airspeed.
  GENTLE = 3,
  GLIDE = 0.2, // metres down per metre to the hover, where it could settle
  GLIDE_FROM = 4000,
  STEEP = 10 // m/s down there while still fast

export const rules2 = Object.freeze({
  rules: 2,
  // Once per Flight.
  init(flight) {
    flight.clock = flight.leanPitch = flight.leanBank = 0
    flight.bump = { pitch: 0, bank: 0 }
    // Counts for the test pilot and, on Expert, the exceedances a logbook will read (#355).
    flight.settles = flight.clamps = flight.exceedances = 0
    clearCounts(flight)
    flight.huddle = null
  },
  // On every restore, so a recovery starts with a fresh transient and no stale air.
  reset(flight) {
    flight.topping = flight.rest = flight.required = flight.margin = flight.airspeed = flight.updraft = 0
    flight.gust = flight.ahead = flight.bumpPitch = flight.bumpBank = 0
    flight.bump.pitch = flight.bump.bank = 0
    flight.spent = flight.settling = flight.overTorque = flight.tailwind = false
    flight.slip = 0
    flight.sinking = flight.settlingRisk = 0
    flight.wind = null
    flight.rough = 0
    // A group that has stepped out stays out (#352).
    if (flight.unloading?.share !== 1) flight.unloading = null
    clearAir(flight)
    clearApproach(flight)
  },

  // The hover hold's drawn cabin lean (#342), fading out over the last LEAN_FADE metres so the
  // model and the instruments agree at skid contact.
  // With reduced motion the drawn turbulence shake is halved; the physics keeps it (#343).
  lean(flight) {
    const k = clamp(flight.height / LEAN_FADE, 0, 1)
    const calm = flight.reduceMotion ? 0.5 * k : 0
    return {
      pitch: flight.leanPitch * k - calm * flight.bumpPitch + shudder(flight),
      bank: flight.leanBank * k - calm * flight.bumpBank,
    }
  },

  // The group aboard follows the objective's drop, less the share that stepped out at a toe-in
  // (#348) or after any other landing (#352).
  load(flight) {
    const { objective, unloading } = flight
    const share = unloading?.objective === objective ? unloading.share : 0
    if (flight.loaded?.objective !== objective || flight.loaded.share !== share)
      flight.loaded = { objective, share, load: loadFor(legGrade(objective).guests * (1 - share)) }
    return flight.loaded.load
  },

  // The instruments' warnings (#344): settling with power and the torque limit.
  warnings: (flight) => [
    flight.settling
      ? 'Settling · nose down, fly out'
      : flight.settlingRisk > 0.5 && 'Sink rate · fly forward',
    flight.spent ? 'Power limited' : flight.overTorque && 'Torque limit',
  ],
  // The panel's dials, the overlay's column, the banners shown and the marks on the views (#356).
  dials,
  column,
  fewest,
  horizon,
  panelBox,
  windMark,
  // The controls' response, the rumble, the camera and the downward view in a corner (#357).
  shaper,
  hint,
  relabel,
  feel,
  moveCamera,
  insetBox,
  frameInset,
  drawInset,
  // The aircraft's moving parts, lights and shadows (#358).
  animate,
  castAt,
  // The aircraft, its contacts, the warning tones and the radio's squelch (#360).
  hear,
  // The leg briefing and the guide on the radio (#353).
  brief,
  radio,
  // The hints after a take-off from the base (#354).
  learn,

  // Landings on the zones of #346: slopes (#347) and the toe-in (#348).
  touch,
  grade,
  // Strikes (#351), the restart they lead to on Expert, and the stops that end a leg.
  strike,
  restart,
  landed(flight, site) {
    if (site) newLeg(flight)
  },
  // The group steps out after an arrival, and waits where the tour sets the aircraft down (#352).
  unload,
  wait,
  // The landing panel's score (#350).
  debrief,
  instrument,
  // How much of the plan view the snow cloud leaves on Expert (#349).
  clarity,
  takeoffGap,

  // Sample the air once per step and set the power from it (#341). Parasite power counts no
  // more than ordinary speed, so slowing from cruise costs no climb.
  breathe(flight, dt, lift) {
    const { x, y, z, ground } = flight
    flight.clock += dt
    const air = flight.air?.sample(x, y, z, flight.clock, flight.objective, flight.cruising)
    flight.wind = air ?? { ...STILL, density: density(y) }
    flight.airspeed = Math.hypot(flight.vx - flight.wind.wx, flight.vz - flight.wind.wz)
    const height = flight.height
    // Vertical air cannot flow into the ground, nor lift skids resting on a tilted pad by a
    // rounding error (#346).
    const floor = clamp((height - 0.01) / 10, 0, 1)
    flight.updraft = flight.wind.wy * floor
    settle(flight, dt)
    shake(flight, dt, floor)
    let soft = 1
    if (height < groundEffectHeight) {
      const speed = flight.speed
      const ux = speed > 1 ? flight.vx / speed : Math.sin(flight.heading),
        uz = speed > 1 ? flight.vz / speed : -Math.cos(flight.heading)
      soft = cushion(ground, x, z, ux, uz)
    }
    const airspeed = Math.min(flight.airspeed, ORDINARY)
    flight.required = required({
      airspeed,
      height,
      density: flight.wind.density,
      load: flight.load,
      cushion: soft,
    })
    // The transient is a 5 s budget drawn while pulling with under 10% to spare. It refills
    // only after REST seconds without pulling on a thin margin, so pulsing cannot sustain it.
    const level = AVAILABLE + (flight.handling === 'assisted' ? ASSISTED : 0)
    const demand = flight.required + PULL * lift
    const pulling = lift > 0 && flight.required > level - TRANSIENT && demand > level
    const drawing = pulling && !flight.spent
    // Drawing the transient is over the torque limit (#344). Spending it clamps the power to
    // the maximum continuous until it refills.
    flight.overTorque = drawing
    if (drawing && (flight.topping += dt) >= TRANSIENT_SECONDS) {
      flight.spent = true
      flight.clamps++
      if (flight.handling === 'expert') flight.exceedances++
    }
    flight.rest = pulling ? 0 : flight.rest + dt
    if (flight.rest >= REST) {
      flight.topping = 0
      flight.spent = false
    }
    flight.margin = level + (drawing ? TRANSIENT : 0) - flight.required
    flight.power = flight.rotor * clamp(demand, 0.2, level + (drawing ? TRANSIENT : 0))
    blow(flight, dt, lift)
    watch(flight)
  },

  // The step's next velocity. Drag acts through the air, less any wind the hover hold cancels.
  // Ordinary speed is an airspeed, so a headwind costs ground speed.
  move(flight, dt, { ax, az, boost, fx, fz, tilt, right, pitch, bank, s, c, response, lift }) {
    const [dx, dz] = hold(flight, pitch, bank, s, c, response)
    const { wx, wz } = flight.wind
    const rx = flight.vx - dx,
      rz = flight.vz - dz
    const rel = Math.hypot(rx, rz)
    const drag = rel && (airDrag(rel) * (1 - Math.min(1, tilt))) / rel
    // Coordinated turns (#345): from 10 m/s airspeed, bank turns the track through the air in
    // place of pushing sideways, fully from 25 m/s. Cruise is transit.
    const va = flight.airspeed
    const turning = flight.cruising ? 0 : smooth(va, 10, 25)
    if (turning) {
      const side = (turning * right) / Math.max(1, tilt)
      ax -= c * side
      az -= s * side
    }
    let vx = flight.vx + (THRUST * ax + boost * fx - drag * rx) * dt
    let vz = flight.vz + (THRUST * az + boost * fz - drag * rz) * dt
    if (turning) {
      const turn = ((turning * G * Math.tan(right * TILT)) / va) * dt
      const cos = Math.cos(turn),
        sin = Math.sin(turn),
        ux = vx - wx,
        uz = vz - wz
      vx = wx + ux * cos - uz * sin
      vz = wz + uz * cos + ux * sin
    }
    const cap = flight.cruising ? FAST : Math.max(ORDINARY, flight.airspeed - BOOST * dt)
    const scale = cap / Math.max(cap, Math.hypot(vx - wx, vz - wz))
    moved.vx = wx + (vx - wx) * scale
    moved.vz = wz + (vz - wz) * scale
    // Vertical air carries the aircraft. The power margin caps the climb through it and sinks
    // the aircraft when negative. Cruise is transit.
    const wy = flight.updraft + flight.gust
    const climb = flight.vy - wy
    const authority = flight.settling ? SETTLED_LIFT : 1
    let next = clamp(
      climb * Math.exp(-0.09 * (1 - Math.abs(lift)) * dt) + lift * LIFT * authority * dt,
      -30,
      40,
    )
    // Settling with power (#344): the sink grows toward SETTLED_SINK whatever the lift.
    if (flight.settling && next > -SETTLED_SINK) next = Math.max(-SETTLED_SINK, next - SETTLED_RATE * dt)
    if (!flight.cruising) {
      const ceiling = clamp(60 * flight.margin, -6, 40)
      next = Math.min(next, Math.max(ceiling, climb - LIFT * dt))
    }
    moved.vy = next + wy
    return moved
  },

  // The sink the terrain look-ahead projects: the climb through the air plus the worse of the
  // vertical air here and AHEAD seconds along the track (#343).
  // In a hover there is no track to look along: a slow descent is a landing, not terrain ahead.
  sink(flight) {
    if (flight.speed < HOVERING) return 0
    const wy = flight.updraft + flight.gust
    return flight.vy - wy + Math.min(wy, flight.ahead)
  },

  // Plain numbers for the scenery (#343): the leg wind aloft for the cloud shadows, and the
  // wind here for the trees.
  // Cruise samples calm air, so the trees then sway with the leg wind aloft.
  weather(flight) {
    const drift = flight.air?.drift(flight.objective) ?? { x: 0, z: 0 }
    const speed = flight.cruising ? Math.hypot(drift.x, drift.z) : (flight.wind?.speed ?? 0)
    return { x: drift.x, z: drift.z, speed }
  },

  // The yaw rate the pedals ask for (#345): less authority with airspeed, the nose
  // weathervaning onto the track through the air, and a wander with the tail to the wind.
  // Cruise keeps the plain pedals.
  yaw(flight, pedal) {
    const va = flight.cruising ? 0 : flight.airspeed
    const { wx, wz } = flight.wind
    const beta = va ? flight.heading - Math.atan2(flight.vx - wx, wz - flight.vz) : 0
    const slip = Math.sin(beta)
    flight.slip = slip * Math.min(1, va / 20)
    // Full strength past 90°, so flying backwards the nose still swings round.
    const vane = Math.cos(beta) < 0 ? Math.sign(slip) : slip
    let rate = pedal * PEDAL * (1 - 0.6 * smooth(va, 20, 60)) - VANE * vane * smooth(va, 8, 30)
    // Hovering or taxiing slowly with the relative wind from within 60° of the tail.
    const s = Math.sin(flight.heading),
      c = Math.cos(flight.heading)
    const ax = wx - flight.vx,
      az = wz - flight.vz
    flight.tailwind =
      flight.speed < 8 &&
      va > 6 &&
      ax * s - az * c > va / 2 &&
      (flight.handling === 'expert' ||
        (flight.handling === 'standard' && legGrade(flight.objective).grade >= 9))
    if (flight.tailwind) rate += WANDER * Math.sin((TAU * flight.clock) / 4)
    return rate
  },

  // The autopilot never pulls into the transient, which is over the torque limit (#344).
  lift(flight, lift) {
    const level = AVAILABLE + (flight.handling === 'assisted' ? ASSISTED : 0)
    if (flight.required <= level - TRANSIENT - 0.005) return lift
    return Math.min(lift, Math.max(0, (level - flight.required) / PULL - 0.01))
  },

  // The autopilot turns by bank above 25 m/s and leaves the nose to weathervane (#345).
  pedal(flight, yaw) {
    return flight.airspeed > 25 ? 0 : yaw
  },

  // The cyclic for a world acceleration, against the drag through the air (#342). With
  // coordinated turns the bank for a sideways acceleration blends toward the turn's (#345).
  cyclic(flight, ax, az) {
    const drag = rules2.drag(flight)
    ax -= drag.x
    az -= drag.z
    const thrust = THRUST + Math.hypot(drag.x, drag.z)
    const s = Math.sin(flight.heading),
      c = Math.cos(flight.heading)
    const turning = smooth(flight.airspeed, 10, 25)
    let pitch = (ax * s - az * c) / thrust
    let bank = (ax * c + az * s) / ((1 - turning) * thrust + turning * G * TILT)
    const tilt = Math.hypot(pitch, bank)
    if (tilt > 1 && turning && pitch < 0) {
      // Braking tightens a banked turn, so it keeps the stick it needs.
      pitch = Math.max(pitch, -1)
      bank = Math.sign(bank) * Math.min(Math.abs(bank), Math.sqrt(1 - pitch * pitch))
    } else if (tilt > 1) {
      pitch /= tilt
      bank /= tilt
    }
    return { pitch, bank }
  },

  // The drag at level attitude, toward the air's motion. Autopilots fly against it.
  drag(flight, vx = flight.vx, vz = flight.vz) {
    const { wx, wz } = flight.wind ?? STILL
    const rx = vx - wx,
      rz = vz - wz
    const rel = Math.hypot(rx, rz)
    const k = rel && airDrag(rel) / rel
    return { x: -k * rx, z: -k * rz }
  },

  // The autopilot's hover's power to spare out of ground effect at the hand-back point, in its
  // wind now.
  hoverMargin(autopilot) {
    const { flight, hoverY } = autopilot
    const { hover } = autopilot.route
    const height = hoverY - flight.ground.height(hover.x, hover.z)
    const air = flight.air?.sample(hover.x, hoverY, hover.z, flight.clock, flight.objective)
    const need = required({
      airspeed: air?.speed ?? 0,
      height,
      density: air?.density ?? density(hoverY),
      load: flight.load,
    })
    return AVAILABLE + (flight.handling === 'assisted' ? ASSISTED : 0) - need
  },

  // Where the hover at the hand-back point has under 3% power to spare, hand back in slow
  // flight short of it instead (#341). True when the autopilot should hand back now.
  handBack(autopilot) {
    const { flight, site } = autopilot
    const out = Math.hypot(site.x - flight.x, site.z - flight.z)
    if (autopilot.slow === null && out <= DECIDE) autopilot.slow = autopilot.hoverMargin() < SLIM
    return autopilot.slow && out <= HAND_OUT
  },

  // Never ask for more climb than the power margin gives, and below 12 m/s airspeed never
  // descend faster than GENTLE through the air, easing in from higher speed so a fast descent
  // is arrested while slowing. The autopilot never settles (#344).
  // Far from the hover it descends gently so cruise stays open, a little faster on the final
  // GLIDE_FROM metres where it could settle.
  climb(autopilot, climb, far, toHover) {
    const { flight } = autopilot
    const risky = prone(flight)
    if (far) climb = Math.max(climb, risky && toHover < GLIDE_FROM ? -STEEP : -4)
    autopilot.want = climb
    climb = Math.min(climb, Math.max(0, 60 * flight.margin))
    if (!risky) return climb
    return Math.max(climb, flight.updraft - GENTLE - 1.5 * Math.max(0, flight.airspeed - KEEP))
  },

  // Where it could settle, glide down toward the hover while it still has airspeed rather
  // than stop high above it and descend slowly (#344).
  glide(autopilot, height, toHover) {
    return prone(autopilot.flight) ? Math.min(height, autopilot.hoverY + toHover * GLIDE) : height
  },

  // Slow to the best-climb airspeed when the margin cannot give the climb wanted, and in time
  // to stop at the hover, since a banked loop back is wide (#345). Keep 12 m/s
  // through the air while climbing on a thin margin or flying the slow-flight approach, but
  // never inside the braking distance to the hover.
  steer(autopilot, target, dx, dz, d, toHover) {
    const { flight } = autopilot
    const wind = flight.wind ?? STILL
    const along = (wind.wx * dx + wind.wz * dz) / d
    if (autopilot.want > 60 * flight.margin) target = Math.min(target, BEST + along)
    target = Math.min(target, Math.sqrt(2 * BRAKE * toHover))
    const room = toHover > KEEP ** 2 / (2 * SLOW) + 2 * KEEP
    if (room && (autopilot.moving || (autopilot.want > 1 && flight.margin < THIN)))
      target = Math.max(target, KEEP + along)
    // Short of the final, never faster than it can climb over the ground ahead.
    if (toHover < DECIDE) return target
    return Math.min(target, Math.max(KEEP + along, KEEP, outrun(flight, dx / d, dz / d)))
  },
})

// The speed along (ux, uz) at which the climb the margin gives now still clears the ground ahead.
function outrun(flight, ux, uz) {
  const { ground, x, y, z } = flight
  const rate = clamp(60 * flight.margin, 1, 28)
  let speed = Infinity
  for (let r = 25; r <= RISE; r += 25) {
    const rise = ground.obstacle(x + ux * r, z + uz * r) + CLEAR - y
    if (rise > 0) speed = Math.min(speed, (r * rate) / rise)
  }
  return speed
}

// Rules 2 hover hold (#342): with the cyclic centred below 5 m/s, Assisted cancels up to 8 m/s
// of the wind's drift and Standard half of it near a pad. The cabin leans into the wind by the
// tilt that would hold what is cancelled. Returns the wind left to drift in.
function hold(flight, pitch, bank, s, c, response) {
  const { wx, wz } = flight.wind
  const wind = Math.hypot(wx, wz)
  let held = 0
  if (wind && !pitch && !bank && flight.speed < 5) {
    if (flight.handling === 'assisted') held = Math.min(wind, 8) / wind
    else if (flight.handling === 'standard' && flight.height < 30) {
      for (const site of flight.ground.sites)
        if ((site.x - flight.x) ** 2 + (site.z - flight.z) ** 2 < 60 * 60) held = 0.5
    }
  }
  const pull = airDrag(wind * held)
  const k = wind && pull / (THRUST + pull) / wind
  // Thrust upwind, in body axes.
  const ax = -wx * k,
    az = -wz * k
  flight.leanPitch = mix(flight.leanPitch, -(ax * s - az * c) * TILT, response)
  flight.leanBank = mix(flight.leanBank, (ax * c + az * s) * TILT, response)
  return [wx * (1 - held), wz * (1 - held)]
}

// Turbulence (#343) as band-limited bumps on the attitude and the vertical air, with phases
// from the leg's objective. None on Assisted above 100 m. Also samples the vertical air
// AHEAD seconds along the track for the terrain warning.
function shake(flight, dt, floor) {
  const { wind, height } = flight
  let level = wind.turbulence + (flight.settling ? SETTLED_TURBULENCE : 0)
  if (flight.handling === 'assisted' && height > 100) level = 0
  if (flight.phase?.id !== flight.objective)
    flight.phase = { id: flight.objective, value: (hash(flight.objective ?? '') / 2 ** 32) * TAU }
  const t = flight.clock,
    p = flight.phase.value
  // For the camera and the rumble (#357), which never feed back.
  flight.rough = level * floor
  // Bumps fade into the ground like the vertical air, so a parked aircraft keeps still.
  const tilt = Math.min(BUMP_MAX, level * BUMP_TILT) * floor
  flight.bump.pitch = tilt * wave(t, 2.3, 0.9, p)
  flight.bump.bank = tilt * wave(t, 2.9, 1.1, p + 2)
  flight.gust = level * BUMP_CLIMB * wave(t, 3.7, 1.3, p + 4) * floor
  // The part of the attitude the bumps make, through the same lag as the stick's.
  const response = 1 - Math.exp(-dt / 0.35)
  flight.bumpPitch = mix(flight.bumpPitch, flight.bump.pitch, response)
  flight.bumpBank = mix(flight.bumpBank, flight.bump.bank, response)
  const ahead = flight.air?.sample(
    flight.x + flight.vx * AHEAD,
    flight.y,
    flight.z + flight.vz * AHEAD,
    t,
    flight.objective,
    flight.cruising,
  )
  flight.ahead = ahead ? ahead.wy : 0
}

function prone(flight) {
  const grade = legGrade(flight.objective).grade
  return flight.handling === 'expert' ? grade >= 6 : flight.handling === 'standard' && grade >= 10
}

function settle(flight, dt) {
  const { airspeed } = flight
  // Down through the air, so a lee's sink alone does not count.
  const down = flight.updraft + flight.gust - flight.vy
  const risky = prone(flight)
  if (flight.settling && (!risky || airspeed > 10 || down < 2)) flight.settling = false
  const onset = risky && airspeed < 8 && down > 4 && flight.height > 5
  flight.sinking = onset ? flight.sinking + dt : 0
  flight.settlingRisk = Math.min(1, flight.sinking / ONSET)
  if (!flight.settling && flight.sinking >= ONSET) {
    flight.settling = true
    flight.settles++
  }
}
