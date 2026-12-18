import * as T from 'three'
import helicopterUrl from './assets/models/helicopter.glb?url'
import { natureLoader } from './nature.js'
import { MAIN_ROTOR, TAIL_ROTOR } from './airframe.js'
import { RING_RADIUS } from './flight-sites.js'
import { canvasMap, snowPoint } from './canvas-map.js'
import { releaseObjects } from './scene.js'
import { W, H, clamp, mix } from './terrain.js'

const { smoothstep, radToDeg, euclideanModulo } = T.MathUtils

// Pass { height: park.height, land: ground.land } to sample the visible terrain.
export async function loadHelicopter(scene, ground) {
  const model = await natureLoader().loadAsync(helicopterUrl)
  return helicopterViews(scene, model.scene, ground)
}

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
  return ({ x, z, height, heading }) => {
    shadow.visible = height < 34
    if (!shadow.visible) return
    shadow.position.set(x, ground.height(x, z), z)
    shadow.rotation.y = -heading
    shadow.material.opacity = 0.52 * (1 - smoothstep(height, 0, 34))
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
  return (camera, { x, z, height, power, rotorAngle }) => {
    const strength = power * (1 - smoothstep(height, 0, 14))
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

export function compass(angle) {
  return String(euclideanModulo(Math.round(radToDeg(angle)), 360)).padStart(3, '0') + '°'
}

const panelHeight = 0.36

function panel(instrument) {
  const map = canvasMap(1020, 360)
  const c = map.image.getContext('2d')
  const screen = new T.Mesh(
    new T.PlaneGeometry(1.02, panelHeight),
    new T.MeshBasicMaterial({ map, fog: false, toneMapped: false }),
  )
  instrument.add(screen)

  function reading(x, y, name, value, color = 'white') {
    c.fillStyle = '#a3e5ff'
    c.font = '700 39px Barlow, sans-serif'
    c.fillText(name, x, y + 38)
    c.fillStyle = color
    c.font = '700 66px Barlow, sans-serif'
    c.fillText(value, x, y + 104, 314)
  }
  return ({ bank, pitch, heading, bearing, speed, vy, height, altitude }) => {
    c.fillStyle = '#07172b'
    c.fillRect(0, 0, 1020, 360)
    c.textAlign = 'center'
    reading(167, 0, 'HEADING', compass(heading))
    reading(167, 120, 'GROUND', speed.toFixed(1) + ' m/s')
    reading(167, 240, 'VERTICAL', (vy > 0 ? '+' : '') + vy.toFixed(1) + ' m/s')
    reading(853, 0, 'BEARING', bearing == null ? '—' : compass(bearing), '#ddff31')
    reading(853, 120, 'HEIGHT', (height < 10 ? height.toFixed(1) : Math.round(height)) + ' m')
    reading(853, 240, 'ALTITUDE', Math.round(altitude) + ' m')
    // The horizon moves opposite the cabin. A fixed wing reference
    // makes the low side and the sign of the pitch apparent at a glance.
    c.save()
    c.translate(510, 180)
    c.beginPath()
    c.arc(0, 0, 154, 0, Math.PI * 2)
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
    c.fillStyle = '#ddff31'
    for (const x of [-136, 44]) c.fillRect(x, -6, 92, 12)
    c.fillRect(-9, -9, 18, 18)
    c.restore()
    map.needsUpdate = true
  }
}

function frameCamera(camera, view, eye, flight, ground) {
  const { x, y, z, heading } = flight
  if (camera.view?.enabled) camera.clearViewOffset()
  const aspect = camera.aspect
  camera.near = 0.16
  if (view === 'cockpit') {
    eye.getWorldPosition(camera.position)
    eye.getWorldQuaternion(camera.quaternion)
    camera.rotateX(-0.18)
    camera.fov = 2 * radToDeg(Math.atan(Math.max(0.65, 0.55 / aspect)))
  } else if (view === 'downward') {
    const extent = RING_RADIUS + 4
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
    cycle() {
      this.view = { chase: 'cockpit', cockpit: 'downward', downward: 'chase' }[this.view]
      return this.view
    },
    frame(camera, flight, bearing, usableHeight = 1) {
      const { x, y, z, heading, pitch, bank, speed, height, altitude, vy } = flight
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
      if (this.view === 'cockpit') display(readings)
      frameCamera(camera, this.view, eye, flight, ground)
      shadow(flight)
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
    dispose() {
      group.removeFromParent()
      releaseObjects(group)
      group.clear()
    },
  }
}
