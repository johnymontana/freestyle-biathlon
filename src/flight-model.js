import * as T from 'three'
import { MAIN_ROTOR, TAIL_ROTOR } from './airframe.js'
import { sunVector } from './atmosphere.js'
import { canvasMap } from './canvas-map.js'
import { H, W, clamp, mix } from './terrain.js'

// What moves on the helicopter under flight rules 2 (#358): the rotor disc under the cyclic, the
// pilot's controls, the door on the group's side, the lights and the shadows along the sun. It
// draws the flight's numbers on the flight's clock and writes none of them. Everything it adds
// joins the aircraft's group, which src/helicopter-views.js releases whole.
const DEG = Math.PI / 180
export const TILT = 4 * DEG,
  CONE = 3 * DEG,
  DROOP = 0.12, // metres the blade tips hang when still
  LAMP = { height: 60, angle: 35 * DEG }, // metres up where it comes on, and the full beam
  SHADOW = 120, // metres up where the shadow is gone
  FLASH = { period: 1.2, on: [0, 0.18], length: 0.06 }
const LEAD = 0.08, // seconds the disc takes to follow the stick, well ahead of the cabin's 0.35
  HANDS = 0.06,
  DOOR = { out: 0.09, slide: 1.15, seconds: 0.45 },
  BEAM = 620, // candela
  GRID = 8
const smooth = (x, a, b) => {
  const u = clamp((x - a) / (b - a), 0, 1)
  return u * u * (3 - 2 * u)
}

// Where the sun puts the shadow of a point `up` metres over the skids, on the snow it falls on.
export function castAt({ x, y, z }, ground, up = 0) {
  let sx = x,
    sz = z
  for (let k = 0; k < 4; k++) {
    const h = clamp(y + up - ground.height(sx, sz), 0, 2 * SHADOW) / sunVector.y
    sx = clamp(x - sunVector.x * h, 0, W)
    sz = clamp(z - sunVector.z * h, 0, H)
  }
  return { x: sx, z: sz, reach: SHADOW }
}

export const strobeOn = (clock) => {
  const t = ((clock % FLASH.period) + FLASH.period) % FLASH.period
  return FLASH.on.some((at) => t >= at && t < at + FLASH.length)
}
export const lampOn = (height) => 1 - smooth(height, LAMP.height - 6, LAMP.height)

// The blurred disc with `blades` faint streaks, a bright tip ring and a yellow band inside it.
const discMap = (blades) =>
  canvasMap(256, 256, (c) => {
    const wash = c.createRadialGradient(128, 128, 0, 128, 128, 128)
    for (const [stop, tint] of [
      [0, '#465767'],
      [0.04, '#263341'],
      [0.1, '#3b475360'],
      [0.82, '#1e2e3d20'],
      [0.87, '#ffd21f66'],
      [0.91, '#ffd21f5c'],
      [0.93, '#14223c30'],
      [0.965, '#fff9da80'],
      [1, '#fff9da00'],
    ])
      wash.addColorStop(stop, tint)
    c.fillStyle = wash
    c.fillRect(0, 0, 256, 256)
    c.translate(128, 128)
    c.fillStyle = '#0e1a2a30'
    for (let i = 0; i < blades; i++) {
      c.rotate((2 * Math.PI) / blades)
      c.beginPath()
      c.moveTo(8, -2)
      c.lineTo(120, -7)
      c.lineTo(120, 7)
      c.lineTo(8, 2)
      c.fill()
    }
  })

// A flat fan whose rim rises one metre a metre, so its z scale is the tangent of the coning.
function cone(radius) {
  const fan = new T.CircleGeometry(radius, 48)
  const { position } = fan.attributes
  for (let i = 0; i < position.count; i++) position.setZ(i, Math.hypot(position.getX(i), position.getY(i)))
  return fan
}

// A square of snow `size` metres across, laid on the ground round its centre.
function patch(name, map, options) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1, GRID, GRID).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      ...options,
    }),
  )
  mesh.name = name
  mesh.frustumCulled = false
  const { position } = mesh.geometry.attributes
  const flat = position.array.slice()
  return {
    mesh,
    lay(x, z, size, ground) {
      const y = ground.height(x, z)
      mesh.position.set(x, y, z)
      for (let i = 0; i < position.count; i++) {
        const dx = flat[3 * i] * size,
          dz = flat[3 * i + 2] * size
        position.setXYZ(i, dx, ground.height(x + dx, z + dz) - y, dz)
      }
      position.needsUpdate = true
    },
  }
}
const spot = (stops) =>
  canvasMap(128, 128, (c) => {
    const light = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [stop, tint] of stops) light.addColorStop(stop, tint)
    c.fillStyle = light
    c.fillRect(0, 0, 128, 128)
  })

const rigs = new WeakMap()
function dress(group, model) {
  const part = (name) => model.getObjectByName(name)
  const rotors = [
    ['MainRotor', MAIN_ROTOR.radius, 3],
    ['TailRotor', TAIL_ROTOR.radius, 2],
  ].map(([name, radius, blades]) => {
    const hub = part(name),
      disc = part(name + 'Disc')
    disc.geometry.dispose()
    disc.geometry = cone(radius)
    disc.material.map.dispose()
    disc.material.map = discMap(blades)
    return { hub, disc, flat: disc.quaternion.clone() }
  })
  const lens = part('LandingLight')
  // Stays in the rules 2 scene at zero intensity when off: a change in the light count recompiles every lit shader.
  const lamp = new T.SpotLight(0xffe9c4, 0, 110, LAMP.angle / 2, 0.6, 2)
  lamp.name = 'LandingLamp'
  lamp.target.name = 'LandingLampTarget'
  const pool = patch(
    'LandingPool',
    spot([
      [0, '#fff1d2'],
      [0.55, '#ffeec899'],
      [1, '#ffeec800'],
    ]),
    { blending: T.AdditiveBlending },
  )
  const shade = patch(
    'RotorShadow',
    spot([
      [0, '#0c2036'],
      [0.78, '#0c2036cc'],
      [1, '#0c203600'],
    ]),
  )
  const flash = new T.Mesh(
    new T.PlaneGeometry(1.1, 1.1),
    new T.MeshBasicMaterial({
      map: spot([
        [0, '#ffffff'],
        [0.2, '#ffffffaa'],
        [1, '#ffffff00'],
      ]),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  flash.name = 'StrobeFlash'
  group.add(lamp, lamp.target, pool.mesh, shade.mesh, flash)
  const blades = rotors[0].hub.geometry.attributes.position
  return {
    part,
    rotors,
    lens,
    lamp,
    pool,
    shade,
    flash,
    blades,
    still: blades.array.slice(),
    bent: null,
    clock: null,
    pitch: 0,
    bank: 0,
    hands: { pitch: 0, bank: 0, yaw: 0, lift: 0 },
    door: 0,
    doorAt: part('DoorL').position.clone(),
  }
}

const tilt = new T.Quaternion(),
  turn = new T.Quaternion(),
  euler = new T.Euler(),
  from = new T.Vector3(),
  ray = new T.Vector3()
const up = new T.Vector3(0, 1, 0),
  out = new T.Vector3(0, 0, 1)

function rotor(rig, flight) {
  const [main, tail] = rig.rotors
  const { rotorAngle } = flight
  // Forward stick lowers the disc's front, and right stick its right side.
  tilt.setFromEuler(euler.set(-TILT * rig.pitch, 0, -TILT * rig.bank))
  main.hub.quaternion.copy(tilt).multiply(turn.setFromAxisAngle(up, rotorAngle))
  // The streaks creep round, as a film camera catches blades.
  main.disc.quaternion
    .copy(tilt)
    .multiply(main.flat)
    .multiply(turn.setFromAxisAngle(out, 0.05 * rotorAngle))
  main.disc.scale.z = Math.tan(CONE * clamp(flight.power, 0, 1))
  tail.disc.quaternion.copy(tail.flat).multiply(turn.setFromAxisAngle(out, 0.13 * rotorAngle))
  tail.disc.scale.z = 1e-3
  // At rest the blades hang, and take up their cone as they come round.
  const bend = 1 - smooth(flight.rotor, 0, 0.2)
  if (rig.bent !== bend) {
    rig.bent = bend
    const { blades, still } = rig
    for (let i = 0; i < blades.count; i++) {
      const r = Math.hypot(still[3 * i], still[3 * i + 2]) / MAIN_ROTOR.radius
      blades.setY(i, still[3 * i + 1] - DROOP * bend * r * r)
    }
    blades.needsUpdate = true
  }
}

function controls({ part, hands }, power) {
  const { pitch, bank, yaw, lift } = hands
  part('Cyclic').rotation.set(-0.2 * pitch, 0, -0.18 * bank)
  part('Collective').rotation.x = 0.2 * (power - 0.5) + 0.12 * lift
  part('PedalL').rotation.x = 0.22 * yaw
  part('PedalR').rotation.x = -0.22 * yaw
}

function lights(rig, camera, flight, model, ground) {
  const { height, clock = 0, reduceMotion } = flight
  const on = lampOn(height) * smooth(flight.rotor, 0.1, 0.4)
  const { lamp, lens, pool, flash } = rig
  lamp.intensity = BEAM * on
  lens.material.emissiveIntensity = 0.2 + 5 * on
  from.copy(lens.position).applyMatrix4(model.matrixWorld)
  ray.set(0, -1, -0.75).normalize().transformDirection(model.matrixWorld)
  lamp.position.copy(from)
  lamp.target.position.copy(from).add(ray)
  pool.mesh.visible = on > 0 && ray.y < -0.3
  if (pool.mesh.visible) {
    let reach = height
    for (let k = 0; k < 3; k++)
      reach = clamp(
        (from.y - ground.height(from.x + ray.x * reach, from.z + ray.z * reach)) / -ray.y,
        0.3,
        200,
      )
    const size = 2 * reach * Math.tan(LAMP.angle / 2)
    pool.lay(from.x + ray.x * reach, from.z + ray.z * reach, size, ground)
    pool.mesh.material.opacity = (0.34 * on) / (1 + reach / 25)
  }
  // Held at a low glow with reduced motion.
  const lit = !reduceMotion && strobeOn(clock)
  const strobe = rig.part('Strobe')
  strobe.material.emissiveIntensity = reduceMotion ? 1.2 : lit ? 14 : 0.15
  flash.visible = lit && strobe.visible
  if (flash.visible) {
    flash.position.copy(strobe.position).applyMatrix4(model.matrixWorld)
    flash.quaternion.copy(camera.quaternion)
  }
}

export function animate(group, model, camera, view, flight, ground, contact) {
  let rig = rigs.get(model)
  if (!rig) rigs.set(model, (rig = dress(group, model)))
  const { clock = 0, height } = flight
  const dt = rig.clock === null ? 0 : clamp(clock - rig.clock, 0, 0.5)
  rig.clock = clock
  const asked = contact?.controls ?? {}
  const follow = (seconds) => 1 - Math.exp(-dt / seconds)
  for (const axis of ['pitch', 'bank', 'yaw', 'lift'])
    rig.hands[axis] = mix(rig.hands[axis], asked[axis] ?? 0, follow(HANDS))
  for (const axis of ['pitch', 'bank']) rig[axis] = mix(rig[axis], asked[axis] ?? 0, follow(LEAD))
  // The door on the group's side is open while they step out, wait or board (#352).
  const open = contact?.stage && flight.huddle?.out > 0 ? 1 : 0
  rig.door += clamp(open - rig.door, -dt / DOOR.seconds, dt / DOOR.seconds)
  const door = rig.part('DoorL')
  door.position.copy(rig.doorAt)
  door.position.x -= DOOR.out * smooth(rig.door, 0, 0.3)
  door.position.z += DOOR.slide * smooth(rig.door, 0.15, 1)

  model.updateMatrixWorld()
  if (view !== 'downward') rotor(rig, flight)
  if (view === 'cockpit') controls(rig, clamp(flight.power, 0, 1))
  lights(rig, camera, flight, model, ground)

  const { mesh, lay } = rig.shade
  const dark = 0.2 * (flight.shade ?? 1) * smooth(flight.rotor, 0.2, 0.65) * (1 - smooth(height, 0, SHADOW))
  mesh.visible = dark > 0.002
  mesh.material.opacity = dark
  if (mesh.visible) {
    const at = castAt(flight, ground, MAIN_ROTOR.y)
    lay(at.x, at.z, 2 * MAIN_ROTOR.radius + 0.03 * height, ground)
  }
}
