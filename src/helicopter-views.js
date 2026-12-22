import * as T from 'three'
import { MAIN_ROTOR, TAIL_ROTOR } from './airframe.js'
import { distance, height as elevationText, rate, short } from './carto/units.js'
import { RING_RADIUS } from './flight-sites.js'
import { compass } from './compass.js'
import { timing } from './flight-timing.js'
import { canvasMap, snowPoint } from './canvas-map.js'
import { releaseObjects } from './scene.js'
import { W, H, clamp, mix } from './terrain.js'

const { smoothstep, radToDeg } = T.MathUtils

function rotor(model, name, radius, axis, ratio) {
  const hub = model.getObjectByName(name)
  // The blades and the cabin hardware share a material in the export.
  hub.material = hub.material.clone()
  hub.material.transparent = true
  const map = canvasMap(256, 256, (c) => {
    const gradient = c.createRadialGradient(128, 128, 0, 128, 128, 128)
    for (const [stop, tint] of [
      [0, '#465767'],
      [0.04, '#263341'],
      [0.1, '#3b475369'],
      [0.84, '#1e2e3d22'],
      [0.89, '#fff9da4d'],
      [0.92, '#14223c33'],
      [0.96, '#ff641848'],
      [1, '#ff641800'],
    ])
      gradient.addColorStop(stop, tint)
    c.fillStyle = gradient
    c.fillRect(0, 0, 256, 256)
  })
  const disc = new T.Mesh(
    new T.PlaneGeometry(radius * 2, radius * 2),
    new T.MeshBasicMaterial({ map, side: T.DoubleSide, transparent: true, depthWrite: false }),
  )
  disc.name = name + 'Disc'
  disc.position.copy(hub.position)
  if (axis === 'y') disc.rotation.x = -Math.PI / 2
  else disc.rotation.y = Math.PI / 2
  model.add(disc)
  return ({ rotor, rotorAngle }) => {
    const blur = smoothstep(rotor * ratio, 0.23, 0.65)
    hub.rotation[axis] = ratio * rotorAngle
    hub.material.opacity = 1 - blur
    hub.visible = blur < 1
    disc.material.opacity = blur
    disc.visible = blur > 0
  }
}

function contactShadow(group, ground) {
  const map = canvasMap(256, 256, (c) => {
    c.translate(128, 128)
    c.scale(32, 32)
    function patch(x, w, length) {
      c.save()
      c.translate(x, 0)
      c.scale(w, length)
      const gradient = c.createRadialGradient(0, 0, 0.15, 0, 0, 1)
      gradient.addColorStop(0, '#0c2036')
      gradient.addColorStop(1, '#0c203600')
      c.fillStyle = gradient
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    patch(0, 2.6, 3.7)
    for (const x of [-1, 1]) patch(x, 0.29, 2)
  })
  const shadow = new T.Mesh(
    new T.PlaneGeometry(8, 8, 8, 8).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  )
  shadow.name = 'ContactShadow'
  group.add(shadow)
  const positions = shadow.geometry.attributes.position
  const point = new T.Vector3()
  // Rules 2 throws it along the sun and lets it show from higher up (#358).
  return (flight, cast) => {
    const { height, heading, shade = 1 } = flight
    const { x, z, reach = 34 } = cast ?? flight
    shadow.visible = height < reach
    if (!shadow.visible) return
    shadow.position.set(x, ground.height(x, z), z)
    shadow.rotation.y = -heading
    shadow.material.opacity = 0.52 * shade * (1 - smoothstep(height, 0, reach))
    // Drape the patch on the same surface queried by the skids, even
    // outside a prepared clearing. Depth bias leaves its height intact.
    for (let i = 0; i < positions.count; i++) {
      point.set(positions.getX(i), 0, positions.getZ(i)).applyQuaternion(shadow.quaternion)
      positions.setY(i, ground.height(x + point.x, z + point.z) - shadow.position.y)
    }
    positions.needsUpdate = true
  }
}

function downwash(group, ground) {
  const snow = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: snowPoint(), transparent: true, depthWrite: false }),
    96,
  )
  snow.name = 'Downwash'
  snow.frustumCulled = false
  group.add(snow)
  const puff = new T.Object3D()
  // Rules 2 draws its own snow cloud (#349).
  return (camera, { x, z, height, power, rotorAngle, rules }) => {
    const strength = rules === 2 ? 0 : power * (1 - smoothstep(height, 0, 14))
    snow.visible = strength > 0.01 && ground.land(x, z) === 0
    if (!snow.visible) return
    snow.position.set(x, ground.height(x, z), z)
    snow.material.opacity = 0.31 * strength
    puff.quaternion.copy(camera.quaternion)
    for (let i = 0; i < snow.count; i++) {
      // Rotor phase stops with flight. Wisps fade inside the landing
      // circle, leaving the skid marker and ring clear.
      const age = (i / snow.count + rotorAngle * (0.029 + 0.003 * (i % 4))) % 1
      const angle = i * 2.4 + age * 0.33
      const r = 2.5 + age * 7
      const dx = r * Math.cos(angle),
        dz = r * Math.sin(angle)
      const floor = ground.height(x + dx, z + dz) - snow.position.y
      const size = Math.sin(age * Math.PI) * (1 + 1.5 * strength)
      puff.position.set(dx, floor + 0.12 + age * size * 0.6, dz)
      puff.scale.set(size * 1.5, size * 0.62, 1)
      puff.updateMatrix()
      snow.setMatrixAt(i, puff.matrix)
    }
    snow.instanceMatrix.needsUpdate = true
  }
}

const panelHeight = 0.36

// The 1020 by 360 instrument display (#293): the attitude ball, a moving map
// under a compass arc, and the number stack. The map is the atlas's `cockpit`
// preset, drawn straight into its part of the panel at 5 Hz; every frame
// redraws only the ball, the arc and the numbers around it.
export const PANEL = Object.freeze({
  ball: Object.freeze({ x: 168, y: 180, r: 150 }),
  map: Object.freeze({ x: 345, y: 72, w: 330, h: 288 }),
  // The arc: a circle's top in the strip above the map. Each degree of turn
  // from the nose is `scale` degrees round the arc, out to `span` radians of turn.
  arc: Object.freeze({ x: 510, y: 470, radius: 420, scale: 1 / 3, span: (53 * Math.PI) / 180 }),
  strip: Object.freeze({ x: 345, y: 0, w: 330, h: 72 }),
  stack: Object.freeze({ x: 690, w: 330 }),
  mapRate: 0.2,
})
const ink = '#07172b',
  lime = '#ddff31',
  sky = '#a3e5ff',
  track = '#65efff'
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

// A canvas stand-in whose context draws into a region of another, for compose().
function region(c, { x, y, w, h }) {
  const context = new Proxy(c, {
    get(target, key) {
      if (key === 'setTransform') return (a, b, d, e, f, g) => target.setTransform(a, b, d, e, f + x, g + y)
      const value = target[key]
      return typeof value === 'function' ? value.bind(target) : value
    },
    set(target, key, value) {
      target[key] = value
      return true
    },
  })
  return { width: w, height: h, getContext: () => context }
}

// The attitude ball, drawn for a 150 px radius.
function attitude(c, x, y, r, bank, pitch) {
  // The horizon moves opposite the cabin. A fixed wing reference
  // makes the low side and the sign of the pitch apparent at a glance.
  c.save()
  c.translate(x, y)
  if (r !== PANEL.ball.r) c.scale(r / PANEL.ball.r, r / PANEL.ball.r)
  c.beginPath()
  c.arc(0, 0, PANEL.ball.r, 0, Math.PI * 2)
  c.clip()
  c.save()
  c.rotate(-bank)
  c.translate(0, pitch * 300)
  c.fillStyle = '#227eba'
  c.fillRect(-250, -300, 500, 300)
  c.fillStyle = '#ab5939'
  c.fillRect(-250, 0, 500, 300)
  c.fillStyle = 'white'
  c.fillRect(-180, -3, 360, 6)
  for (const n of [-2, -1, 1, 2]) c.fillRect(-36, n * 52 - 2, 72, 4)
  c.restore()
  c.fillStyle = lime
  for (const x of [-136, 44]) c.fillRect(x, -6, 92, 12)
  c.fillRect(-9, -9, 18, 18)
  c.restore()
}

function panel(instrument) {
  const map = canvasMap(1020, 360)
  const c = map.image.getContext('2d')
  const screen = new T.Mesh(
    new T.PlaneGeometry(1.02, panelHeight),
    new T.MeshBasicMaterial({ map, fog: false, toneMapped: false }),
  )
  instrument.add(screen)
  const { ball, arc, strip, stack } = PANEL
  const box = PANEL.map
  const target = region(c, box)
  let drawn = -Infinity,
    numbers = '',
    dial = ''

  function reading(x, y, name, value, color = 'white', width = 150) {
    c.fillStyle = sky
    c.font = '700 30px Barlow, sans-serif'
    c.fillText(name, x, y + 30)
    c.fillStyle = color
    c.font = '700 52px Barlow, sans-serif'
    c.fillText(value, x, y + 84, width)
  }
  // A point `out` px outside the arc at a turn from the nose.
  function at(angle, out = 0) {
    const a = Math.max(-arc.span, Math.min(arc.span, angle)) * arc.scale
    return [arc.x + Math.sin(a) * (arc.radius + out), arc.y - Math.cos(a) * (arc.radius + out), a]
  }
  // A mark under the arc: a caret for the bearing, a diamond for the track.
  function bug(angle, color, shape) {
    const [x, y, a] = at(angle)
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.beginPath()
    if (shape === 'caret') {
      c.moveTo(0, 0)
      c.lineTo(-12, 19)
      c.lineTo(-5, 19)
      c.lineTo(0, 10)
      c.lineTo(5, 19)
      c.lineTo(12, 19)
    } else {
      c.moveTo(0, 2)
      c.lineTo(-7, 10)
      c.lineTo(0, 18)
      c.lineTo(7, 10)
    }
    c.closePath()
    c.fillStyle = color
    c.fill()
    c.lineWidth = 2.5
    c.strokeStyle = ink
    c.stroke()
    c.restore()
  }
  function compassArc(heading, bearing, course, moving) {
    c.save()
    c.beginPath()
    c.rect(strip.x, strip.y, strip.w, strip.h)
    c.clip()
    c.fillStyle = ink
    c.fillRect(strip.x, strip.y, strip.w, strip.h)
    c.beginPath()
    c.arc(arc.x, arc.y, arc.radius, -Math.PI / 2 - arc.span * arc.scale, -Math.PI / 2 + arc.span * arc.scale)
    c.lineWidth = 3
    c.strokeStyle = 'white'
    c.stroke()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '700 22px Barlow, sans-serif'
    c.fillStyle = 'white'
    const first = Math.ceil((heading - arc.span) / ((10 * Math.PI) / 180)) * 10
    for (let d = first; (d * Math.PI) / 180 <= heading + arc.span; d += 10) {
      const t = turn(heading, (d * Math.PI) / 180)
      const major = d % 30 === 0
      const [x0, y0] = at(t),
        [x1, y1] = at(t, major ? 16 : 9)
      c.beginPath()
      c.moveTo(x0, y0)
      c.lineTo(x1, y1)
      c.lineWidth = major ? 3 : 2
      c.stroke()
      if (!major || Math.abs(t) < 0.3) continue
      const n = ((d % 360) + 360) % 360
      c.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[n] ?? String(n / 10), ...at(t, 30).slice(0, 2))
    }
    if (bearing != null) bug(turn(heading, bearing), lime, 'caret')
    if (moving) bug(turn(heading, course), track, 'diamond')
    // The heading box on the nose, over the top of the arc.
    c.beginPath()
    c.roundRect(arc.x - 50, 3, 100, 42, 6)
    c.fillStyle = ink
    c.fill()
    c.lineWidth = 3
    c.strokeStyle = 'white'
    c.stroke()
    c.fillStyle = 'white'
    c.font = '700 34px Barlow, sans-serif'
    c.fillText(compass(heading, 3), arc.x, 25)
    c.restore()
  }
  return ({ bank, pitch, heading, bearing, speed, vy, height, altitude, track: course }, extra = {}) => {
    // The moving map, redrawn at 5 Hz into its own region; everything else each frame.
    const now = performance.now() / 1000
    if (now - drawn >= PANEL.mapRate || !extra.map) {
      c.save()
      c.beginPath()
      c.rect(box.x, box.y, box.w, box.h)
      c.clip()
      c.fillStyle = ink
      c.fillRect(box.x, box.y, box.w, box.h)
      if (extra.map) extra.map(target, Math.min(1, now - drawn))
      c.restore()
      c.setTransform(1, 0, 0, 1, 0, 0)
      drawn = now
    }
    c.textAlign = 'center'
    c.textBaseline = 'alphabetic'
    // Rules 2 draws its own dials round the map (#356).
    if (extra.dials) extra.dials(c, extra.distance, attitude)
    // The number stack: distance to the destination, then speeds and heights,
    // redrawn when a figure changes.
    const values = [
      extra.distance == null ? '—' : distance(extra.distance),
      rate(speed),
      (vy > 0 ? '+' : '') + rate(vy),
      short(height),
      elevationText(altitude),
    ]
    if (!extra.dials && values.join() !== numbers) {
      numbers = values.join()
      c.fillStyle = ink
      c.fillRect(stack.x, 0, 1020 - stack.x, 360)
      const x0 = stack.x + stack.w / 4,
        x1 = stack.x + (3 * stack.w) / 4
      reading(stack.x + stack.w / 2, 0, 'DESTINATION', values[0], lime, 300)
      reading(x0, 124, 'GROUND', values[1])
      reading(x1, 124, 'VERTICAL', values[2])
      reading(x0, 242, 'HEIGHT', values[3])
      reading(x1, 242, 'ALTITUDE', values[4])
    }
    // The compass arc, redrawn when the heading, bearing or track moves a tenth of a degree.
    const tenth = (a) => (a == null ? '' : Math.round((a * 1800) / Math.PI))
    const marks = [tenth(heading), tenth(bearing), speed > 0.5 ? tenth(course) : ''].join()
    if (marks !== dial) {
      dial = marks
      compassArc(heading, bearing, course, speed > 0.5)
    }
    c.textBaseline = 'alphabetic'
    if (!extra.dials) {
      c.fillStyle = ink
      c.fillRect(0, 0, box.x, 360)
      attitude(c, ball.x, ball.y, ball.r, bank, pitch)
    }
    map.needsUpdate = true
  }
}

function frameCamera(camera, view, eye, flight, ground) {
  const { x, y, z, heading } = flight
  if (camera.view?.enabled) camera.clearViewOffset()
  const aspect = camera.aspect
  // Only the cabin needs a close near plane. Outside, a farther one keeps the depth precision that
  // holds the pad paint over the snow.
  camera.near = view === 'cockpit' ? 0.16 : 0.5
  if (view === 'cockpit') {
    eye.getWorldPosition(camera.position)
    eye.getWorldQuaternion(camera.quaternion)
    camera.rotateX(-0.18)
    camera.fov = 2 * radToDeg(Math.atan(Math.max(0.65, 0.55 / aspect)))
  } else if (view === 'downward') {
    const extent = (ground.ring?.(flight) ?? RING_RADIUS) + 4
    camera.position.set(x, y + extent / 0.55, z)
    camera.rotation.set(-Math.PI / 2, -heading, 0, 'YXZ')
    camera.fov = 2 * radToDeg(Math.atan(0.55 / Math.min(1, aspect)))
  } else {
    const yaw = heading - 0.22 // Look past the tail to see the cabin bank.
    const chaseDistance = 17
    const cameraX = clamp(x - chaseDistance * Math.sin(yaw), 0, W)
    const cameraZ = clamp(z + chaseDistance * Math.cos(yaw), 0, H)
    const dx = cameraX - x,
      dz = cameraZ - z
    const distance = Math.hypot(dx, dz)
    let rise = 6.5
    for (const u of [0.33, 0.67, 1]) {
      const floor = ground.height(mix(x, cameraX, u), mix(z, cameraZ, u))
      rise = Math.max(rise, (floor - y) / u)
    }
    camera.position.set(cameraX, y + 1.6 + rise, cameraZ)
    // Face the aircraft from the actual offset without inheriting its attitude.
    camera.rotation.set(0.05 - Math.atan2(rise, distance), Math.atan2(dx, dz), 0, 'YXZ')
    const framing = chaseDistance / Math.max(1, distance)
    camera.fov = 2 * radToDeg(Math.atan(framing * Math.max(0.54, 0.4 / aspect)))
  }
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

// One aircraft and one camera throughout a transfer. Flight owns time,
// attitude and contact. A camera command never advances or restores it.
// Pass { height: park.height, land: ground.land } to sample the visible terrain, and `ring`, the
// ring radius the downward camera frames at a position (#346).
export function helicopterViews(scene, model, ground) {
  const group = new T.Group()
  const main = rotor(model, 'MainRotor', MAIN_ROTOR.radius, 'y', 1)
  const tail = rotor(model, 'TailRotor', TAIL_ROTOR.radius, 'x', 5)
  const beacon = model.getObjectByName('PortAndBeacon').material
  const eye = model.getObjectByName('PilotEye')
  const instrument = model.getObjectByName('InstrumentPanel')
  const display = panel(instrument)
  const edge = new T.Vector3()
  const shadow = contactShadow(group, ground)
  const wash = downwash(group, ground)
  group.add(model)
  scene.add(group)
  return {
    view: 'chase',
    instrument,
    cycle() {
      this.view = { chase: 'cockpit', cockpit: 'downward', downward: 'chase' }[this.view]
      return this.view
    },
    // extra: { map(canvas, elapsed), distance } for the cockpit panel's moving map (#293).
    frame(camera, flight, bearing, usableHeight = 1, extra = {}) {
      const { x, y, z, heading, speed, height, altitude, vy } = flight
      // Rules 2 shows the hover hold's correction as cabin lean (#342).
      const lean = flight.rules === 2 && flight.lean
      const pitch = lean ? flight.pitch + lean.pitch : flight.pitch
      const bank = lean ? flight.bank + lean.bank : flight.bank
      const readings = { heading, pitch, bank, speed, height, altitude, vy, bearing }
      model.position.set(x, y, z)
      model.rotation.set(pitch, -heading, -bank, 'YXZ')
      beacon.emissiveIntensity = 1.6 + 3 * Math.max(0, Math.sin(flight.rotorAngle / 6)) ** 12
      // Only the real skid runners remain over the ground in landing view.
      for (const part of model.children) part.visible = this.view !== 'downward' || part.name === 'Skids'
      if (this.view !== 'downward') {
        main(flight)
        tail(flight)
      }
      if (this.view === 'cockpit') {
        const t0 = performance.now()
        const { model: rules } = flight
        const { contact } = extra
        const dials =
          rules && contact && ((c, distance, ball) => rules.dials(c, contact, readings, distance, ball))
        display({ ...readings, track: flight.track }, { ...extra, dials })
        timing('cockpit', performance.now() - t0)
      }
      frameCamera(camera, this.view, eye, flight, ground)
      // Rules 2's springs, shake and looks (#357), none of them with reduced motion.
      if (!flight.reduceMotion) flight.model?.moveCamera(camera, this.view, flight, ground, extra.contact)
      // Rules 2's rotor, controls, door, lights and shadows (#358).
      flight.model?.animate(group, model, camera, this.view, flight, ground, extra.contact)
      shadow(flight, flight.model?.castAt(flight, ground))
      wash(camera, flight)
      group.updateMatrixWorld()
      if (this.view === 'cockpit' && usableHeight < 1) {
        // In viewport-height units, shift the projection only as far as the lower edge overlaps.
        edge
          .set(0, -panelHeight / 2, 0)
          .applyMatrix4(instrument.matrixWorld)
          .project(camera)
        const overlap = (1 - edge.y) / 2 - usableHeight
        if (overlap > 0) camera.setViewOffset(camera.aspect, 1, 0, overlap, camera.aspect, 1)
      }
      return readings
    },
    // Draws with the downward camera and only the skids showing, then puts the model back: the
    // corner inset of rules 2 (#357).
    below(camera, flight, draw) {
      const shown = model.children.map((part) => part.visible)
      for (const part of model.children) part.visible = part.name === 'Skids'
      frameCamera(camera, 'downward', eye, flight, ground)
      draw()
      model.children.forEach((part, i) => (part.visible = shown[i]))
    },
    dispose() {
      group.removeFromParent()
      releaseObjects(group)
      group.clear()
    },
  }
}
