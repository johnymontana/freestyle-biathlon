import { releaseObjects } from './scene.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { materials, stoneMaterial, snowMaterial, contactMap } from './materials.js'
import { landscape } from './mountains.js'
import { sunVector, applyWeather } from './atmosphere.js'
import { conditions } from './weather.js'
import { pixelRatio, profiles } from './graphics.js'
import { spindrift } from './spindrift.js'
import { cover } from './terrain.js'
import * as T from 'three'
import { canvasMap, snowPoint } from './canvas-map.js'
import divide from './assets/art/divide.webp'
import { artTexture, figureAssets, forestAssets, skierCopy } from './scene-assets.js'
import { forest } from './forest.js'
import { canopyMask, forestGap, randomFrom } from './botany.js'
import { frameRider } from './replay-camera.js'
import { CameraFeel, speedLines } from './camera-feel.js'
import { SpeedLines } from './speed-lines.js'
import { dressCourse } from './course-dressing.js'
import { poseClock, skier } from './rider.js'
import { rampRise } from './freestyle.js'
import { rangePosture } from './range-posture.js'
import { ledge, nearCrag, poseClimber } from './outcrops.js'
import { demonstration, showBehavior } from './wildlife-view.js'
import { natureLoader } from './nature.js'
import venueUrl from './assets/models/venue.glb?url'
import { LOOP_FENCE, venue, venuePieces } from './venue.js'
import { Skyline } from './skyline.js'
import { tracks } from './tracks.js'
import { BANK_HEIGHT, RING, TARGETS, targetX, toMetres, toTarget } from './marksmanship.js'
import {
  BANK_DISTANCE,
  BANK_WIDTH,
  BELOW,
  LANE_BANK,
  MAX_FIELD,
  POST_X,
  RANGE_ZOOM,
  RIM,
  UNIT,
  bankLanes,
  discRadius,
  laneBank,
  laneOf,
  laneTargetX,
  plateSize,
  rangeFrame,
  rangeLanes,
  shootingAt,
} from './range-bank.js'
import { snowHeight } from './snowpack.js'
import { STAGES, rangeSetup } from './range-grades.js'
import { sightView } from './sight-view.js'
import { LOOP, loopAt, rangeIndex } from './race.js'
import { rivalViews } from './rivals/view.js'
import { dress } from './tailoring.js'
import { riderPlaces } from './hud/field.js'
import { riderEffects } from './spray.js'
import { elevation, clamp, mix } from './geo.js'

const vec = (...v) => new T.Vector3(...v)
const white = 0xffffff,
  navy = 0x0a2040,
  lime = 0xdbff19,
  orange = 0xff5018
const colours = { navy, lime, orange }

const up = vec(0, 1, 0)

const surface = (color, opts = {}) => new T.MeshStandardMaterial({ color, roughness: 0.85, ...opts })
function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}
function block(g, mat, x, y, z, w, h, d) {
  return mesh(g, new T.BoxGeometry(w, h, d), mat, x, y, z)
}
function flagMap(text, bg = '#0c2240', fg = '#ddff31') {
  return canvasMap(768, 128, (c, w, h) => {
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.fillStyle = fg
    c.textAlign = 'center'
    c.font = 'italic 86px Anton, sans-serif'
    c.fillText(text, w / 2, 101, w - 200)
    for (let s of [22, w - 89])
      for (let j = 0; j < 3; j++) {
        const x = s + j * 25
        c.beginPath()
        c.moveTo(x, 98)
        c.lineTo(x + 15, 98)
        c.lineTo(x + 35, 30)
        c.lineTo(x + 20, 30)
        c.fill()
      }
  })
}
// Draws one part of many identical markers with a single instanced mesh. Each marker
// carries its placement in `matrix`; `local` places the part on it.
function instanced(parent, geo, mat, list, local, shadows) {
  if (!list.length) return
  const m = new T.InstancedMesh(geo, mat, list.length)
  const matrix = new T.Matrix4()
  list.forEach((marker, i) => m.setMatrixAt(i, matrix.multiplyMatrices(marker.matrix, local(marker))))
  m.castShadow = shadows
  m.receiveShadow = true
  m.computeBoundingSphere()
  parent.add(m)
}
const at = (y) => () => new T.Matrix4().makeTranslation(0, y, 0)
// The graded range's wind flags (#314): a pennant over each lane's plate (#318), on a pole behind
// it, so the shooter reads the wind in the sight picture. Pennants hang limp in a calm and stream
// out sideways in a full wind. The flags' poles and pennants are one instanced mesh each.
const PENNANT = { length: 0.3, width: 0.11, above: 0.38 }
function windFlags(root, poleMat, flagMat, capacity) {
  const poles = new T.InstancedMesh(new T.CylinderGeometry(0.018, 0.022, 1, 6), poleMat, capacity)
  const cloth = new T.PlaneGeometry(PENNANT.width, PENNANT.length).translate(0.01, -PENNANT.length / 2, 0)
  const mesh = new T.InstancedMesh(
    cloth,
    new T.MeshBasicMaterial({ color: flagMat.color, side: T.DoubleSide }),
    capacity,
  )
  for (const m of [poles, mesh]) {
    m.count = 0
    m.frustumCulled = false
    root.add(m)
  }
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return { poles, mesh, matrix: new T.Matrix4(), tops: [] }
}
// Stands a pole for each lane: tops are [x, top, ground] in the bank's frame.
function plantFlags(flags, tops) {
  flags.tops = tops
  flags.poles.count = flags.mesh.count = tops.length
  tops.forEach(([x, top, ground], i) => {
    const length = top - ground + 0.3
    flags.poles.setMatrixAt(i, flags.matrix.makeScale(1, length, 1).setPosition(x, top - length / 2, -0.12))
  })
  flags.poles.instanceMatrix.needsUpdate = true
  flags.poles.computeBoundingSphere()
}
// Swings each pennant out from its pole for a crosswind w from -1 to 1: limp below 0.1, 45° at
// 0.4 and straight out from 0.8, fluttering more as the wind rises. seconds drive the flutter.
function flagAngle(w) {
  const a = Math.abs(w)
  const deg = a < 0.1 ? 0 : a < 0.4 ? ((a - 0.1) / 0.3) * 45 : Math.min(90, 45 + ((a - 0.4) / 0.4) * 45)
  return Math.sign(w) * T.MathUtils.degToRad(deg)
}
function waveFlags({ mesh, matrix, tops }, w, seconds) {
  const a = Math.abs(w)
  tops.forEach(([x, top], i) => {
    const flutter = (0.04 + 0.12 * a) * Math.sin(seconds * (5 + 6 * a) + i * 2.1)
    matrix.makeRotationZ(flagAngle(w) + (a < 0.1 ? 0.3 * flutter : flutter)).setPosition(x, top, -0.1)
    mesh.setMatrixAt(i, matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
}

// The graded range's target bank (#318, ADR 0050): 50 m beyond the firing line, one white plate per
// lane at the venue's mat offsets, five black discs on it whose drawn radius is the stage's hit
// radius, a faint centre-hit ring in each, and a white paddle that covers a disc on a hit. Each part
// is one instanced mesh for every lane, so a range adds a handful of draw calls whatever the field.
// The bank's frame faces the shooter: x along the bank, y up, z toward the mats.
const BANK_LANES = 9
const FACE = { disc: 0.06, ring: 0.09, paddle: 0.12, mark: 0.15 }
function gradedBank(scene, course, i, postMat, flagMat) {
  const frame = rangeFrame(course, i)
  const root = new T.Group()
  root.position.set(frame.bank.x, 0, frame.bank.z)
  root.rotation.set(0, frame.yaw, 0)
  root.visible = false
  scene.add(root)
  const setup = rangeSetup(course, i)
  const radius = setup.radius
  const size = plateSize(radius)
  // The drawn disc is the hit disc: the stage's hit radius at the bank's scale.
  const r = discRadius(setup)
  const part = (geo, mat, count, dynamic = false) => {
    const m = new T.InstancedMesh(geo, mat, count)
    m.count = 0
    m.frustumCulled = false
    if (dynamic) m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    root.add(m)
    return m
  }
  // Each face on the plate is pulled toward the camera a step further in depth, so the layers stay
  // in order 50 m away even with a 16-bit depth buffer.
  const basic = (color, layer = 0) =>
    new T.MeshBasicMaterial({
      color,
      polygonOffset: layer > 0,
      polygonOffsetFactor: -layer,
      polygonOffsetUnits: -4 * layer,
    })
  const plates = part(
    new T.BoxGeometry(size.width * UNIT, size.height * UNIT, 0.06),
    basic(0xf2f5f7),
    BANK_LANES,
  )
  const posts = part(new T.BoxGeometry(0.035, 1, 0.035), postMat, BANK_LANES * 2)
  const discs = part(new T.CircleGeometry(r, 40), basic(0x0b0f16, 1), BANK_LANES * 5)
  const ringWidth = Math.max(0.0035, 0.1 * RING * r)
  const rings = part(
    new T.RingGeometry(RING * r - ringWidth, RING * r, 32),
    basic(0x323c49, 2),
    BANK_LANES * 5,
  )
  // A paddle a little larger than its disc, hinged at the disc's foot.
  const paddles = part(
    new T.CircleGeometry(r * 1.04, 40).translate(0, r * 1.04, 0),
    basic(0xffffff, 3),
    BANK_LANES * 5,
    true,
  )
  const marks = part(new T.CircleGeometry(Math.max(0.006, 0.07 * r), 12), basic(navy, 4), 5, true)
  const flags = windFlags(root, postMat, flagMat, BANK_LANES)
  const matrix = new T.Matrix4()
  const zero = new T.Matrix4().makeScale(0, 0, 0)
  // The lanes drawn now: x across, the disc row's height, and when each paddle began to rise.
  let lanes = []
  const cache = new Map()
  const laneOf = (x) => {
    if (!cache.has(x)) {
      const bank = laneBank(course, i, x, frame)
      cache.set(x, {
        x,
        ...bank,
        row: bank.bottom + (BELOW + radius + RIM) * UNIT,
        rose: new Array(5).fill(null),
      })
    }
    return cache.get(x)
  }
  // The player's lane anchor: the centre of the disc row, for projecting target units.
  const anchor = new T.Object3D()
  root.add(anchor)
  function setLanes(xs) {
    lanes = xs.slice(0, BANK_LANES).map(laneOf)
    plates.count = lanes.length
    posts.count = lanes.length * 2
    discs.count = rings.count = paddles.count = lanes.length * 5
    lanes.forEach((lane, k) => {
      const centre = lane.bottom + (size.height * UNIT) / 2
      plates.setMatrixAt(k, matrix.makeTranslation(lane.x, centre, 0))
      for (const s of [0, 1]) {
        const x = lane.x + (s ? 1 : -1) * (size.width * UNIT * 0.36)
        const length = lane.bottom - lane.ground + 0.4
        posts.setMatrixAt(
          k * 2 + s,
          matrix.makeScale(1, length, 1).setPosition(x, lane.bottom - 0.01 - length / 2, -0.06),
        )
      }
      TARGETS.forEach((t, n) => {
        const x = lane.x + t.x * UNIT
        discs.setMatrixAt(k * 5 + n, matrix.makeTranslation(x, lane.row, FACE.disc))
        rings.setMatrixAt(k * 5 + n, matrix.makeTranslation(x, lane.row, FACE.ring))
        paddles.setMatrixAt(k * 5 + n, zero)
      })
    })
    for (const m of [plates, posts, discs, rings, paddles]) {
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    }
    plantFlags(
      flags,
      // Each flag stands just past its plate's right end, clear of the plate in the sight.
      lanes.map((lane) => [
        lane.x + (size.width * UNIT) / 2 + 0.06,
        lane.bottom + size.height * UNIT + PENNANT.above,
        lane.ground,
      ]),
    )
  }
  setLanes([0])
  // Draws each lane's paddles from the riders shooting there (riders: [{ x, targets }], targets
  // five booleans), the player's impacts in its own lane, and the flags in the wind. t: the
  // clock in seconds; reset: a cut or seek, after which a fallen paddle shows at once.
  function update(riders, player, wind, seconds, t, reset) {
    lanes.forEach((lane, k) => {
      const targets = riders.find((rider) => Math.abs(rider.x - lane.x) < 1)?.targets
      for (let n = 0; n < 5; n++) {
        if (!targets?.[n]) {
          lane.rose[n] = null
          paddles.setMatrixAt(k * 5 + n, zero)
          continue
        }
        if (lane.rose[n] === null) lane.rose[n] = reset ? -Infinity : t
        // The paddle swings up over its disc in PADDLE seconds.
        const f = clamp((t - lane.rose[n]) / PADDLE, 0, 1)
        const x = lane.x + TARGETS[n].x * UNIT
        paddles.setMatrixAt(
          k * 5 + n,
          matrix.makeScale(1, Math.max(1e-3, f), 1).setPosition(x, lane.row - r * 1.04, FACE.paddle),
        )
      }
    })
    paddles.instanceMatrix.needsUpdate = true
    // The player's own impacts, in the stage's radius from each target's centre.
    const lane = player ? near(player.x) : null
    marks.count = 0
    if (lane && player.impacts)
      player.impacts.forEach((impact, n) => {
        if (!impact) return
        marks.setMatrixAt(
          marks.count++,
          matrix.makeTranslation(
            lane.x + (TARGETS[n].x + impact.dx * radius) * UNIT,
            lane.row + impact.dy * radius * UNIT,
            FACE.mark,
          ),
        )
      })
    marks.instanceMatrix.needsUpdate = true
    waveFlags(flags, wind, seconds)
  }
  // The drawn lane nearest x, within half a lane gap, or lane x itself.
  const near = (x) => lanes.find((lane) => Math.abs(lane.x - x) < 1) ?? laneOf(x)
  // Puts the anchor at lane x's disc row and returns that lane.
  function aimAt(x) {
    const lane = near(x)
    anchor.position.set(lane.x, lane.row, FACE.disc)
    anchor.updateMatrixWorld(true)
    return lane
  }
  return { graded: true, bank: root, frame, setup, size, radius, setLanes, update, aimAt, anchor }
}
// The graded range clears blowing snow from a band 1.5 times the widest plate's height at 50 m.
const SNOW_BAND = (1.5 * plateSize(1).height * UNIT) / 2 / 50
// Seconds a hit paddle takes to cover its disc.
const PADDLE = 0.1
// The share of the screen's width the graded range's plate fills (#318): about 60%, and nearly all
// of a phone held upright, so all five targets stay large enough to aim at.
export const sightFill = (aspect) => (aspect >= 1 ? 0.6 : 0.94)

// The course-edge markers, every one drawn by three instanced meshes: pole, flag and banner.
function edgeMarkers(parent, markers, poleMat, flagMat, flag) {
  instanced(parent, new T.BoxGeometry(0.069, 1.45, 0.069), poleMat, markers, at(0.67), true)
  instanced(parent, new T.BoxGeometry(0.094, 0.45, 0.094), flagMat, markers, at(1.27), true)
  instanced(
    parent,
    new T.PlaneGeometry(3.6, 0.66),
    new T.MeshBasicMaterial({ map: flag, side: T.DoubleSide }),
    markers.filter((marker) => marker.banner),
    (marker) => new T.Matrix4().makeRotationZ((marker.banner * Math.PI) / 2).setPosition(0, 2.06, 0),
    false,
  )
}
// three's compileAsync never settles if the context is lost or the scene is freed while it
// waits, so the load also goes on after a loss, an abort or a few seconds. Whatever is not
// ready by then compiles when first drawn, as it did before.
export function compiled(renderer, scene, camera, signal) {
  const canvas = renderer.domElement
  let done
  const stop = new Promise((resolve) => (done = resolve))
  const timer = setTimeout(done, 8000)
  canvas.addEventListener('webglcontextlost', done)
  signal.addEventListener('abort', done)
  return Promise.race([renderer.compileAsync(scene, camera), stop])
    .catch(() => {})
    .finally(() => {
      clearTimeout(timer)
      canvas.removeEventListener('webglcontextlost', done)
      signal.removeEventListener('abort', done)
    })
}
// Fixes the matrices of objects that never move, and of everything they hold.
function freeze(objects) {
  for (const root of objects)
    root.traverse((m) => {
      m.updateMatrix()
      m.matrixAutoUpdate = false
    })
  for (const root of objects) root.updateMatrixWorld(true)
}
function plane(g, map, x, y, z, w, h) {
  const m = mesh(g, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, side: T.DoubleSide }), x, y, z)
  m.castShadow = false
  return m
}
const offset = (p, x = 0, y = 0) => vec(p.x - p.dz * x, p.y + y, p.z + p.dx * x)
export function locate(g, p, x = 0, h = 0) {
  g.position.copy(offset(p, x, h))
  g.rotation.set(0, p.yaw, 0)
  return g
}
function group(scene, p, x = 0) {
  const g = new T.Group()
  scene.add(g)
  return locate(g, p, x)
}
export function track(course, d, line) {
  const p = course.at(d)
  if (!line) return p
  const x = line.offset(d)
  const a = course.at(d - 1),
    b = course.at(d + 1)
  const from = offset(a, line.offset(clamp(d - 1, line.enter, line.exit)))
  const to = offset(b, line.offset(clamp(d + 1, line.enter, line.exit)))
  const dir = to.sub(from)
  const grade = line.grade(d)
  dir.y = 0
  dir.normalize()
  return {
    ...p,
    y: p.y + line.height(d),
    x: p.x - p.dz * x,
    z: p.z + p.dx * x,
    dx: dir.x,
    dz: dir.z,
    yaw: Math.atan2(-dir.x, -dir.z),
    grade,
  }
}

// A skier's pitch through a jump: the slope pitch, nosing over through the hang and easing out
// of the take-off's exit pitch over the first 0.47 s. Without air, the slope pitch.
function flightPitch(air, pitch) {
  if (!air) return pitch
  const progress = air.t / air.duration
  const hang = Math.sin(progress * Math.PI)
  const release = Math.max(0, 1 - air.t / 0.47) ** 2
  return mix(
    pitch * (1 - hang) - 0.117 * Math.sin(progress * Math.PI * 2) * hang,
    air.exitPitch ?? pitch,
    release,
  )
}

// Where a rival stands: on the snow function rather than the terrain mesh, which costs a ground
// query a rider (#54). With orient, the root also tilts to the snow and pitches through the air
// as the player's does, and the slope-up vector for the pose is returned.
const across = new T.Vector3()
const along = new T.Vector3()
function placeRival(g, r, orient) {
  const course = r.course
  const p = track(course, r.d, r.line)
  const ground = (d, x) =>
    (r.line ? 0 : snowHeight(course, course.at(d), x, d)) + (course.snow?.sample(d, x).height ?? 0)
  // A sampled player has no lateral; at the mats it is on the main line, where x is it.
  const lateral = r.lateral ?? r.x
  // In the air lift already holds the snow it left from, and on a kicker the ramp is bare,
  // as the player is drawn. On the snow the skis sink into it like the player's.
  const height = r.air
    ? r.lift + 0.025
    : r.ramp
      ? r.lift + 0.043
      : ground(r.d, lateral) + r.lift + 0.001 - (r.contact?.sink ?? 0)
  locate(g, p, r.x, height)
  if (!orient) return null
  // Round the penalty loop (#317) the rider faces its heading, upright on the flat.
  if (r.loop != null) return g.rotateY(-r.loop) && null
  const ranging = r.phase === 'range' || r.phase === 'leaving'
  if (r.air || ranging || r.ramp) {
    const pitch = r.ramp
      ? -Math.atan(p.grade) + Math.atan(rampRise(r.ramp, r.d + 0.5, r.x) - rampRise(r.ramp, r.d - 0.5, r.x))
      : -Math.atan(p.grade) * (1 - rangePosture(r))
    g.rotateX(flightPitch(r.air, pitch))
    return null
  }
  // The snow normal from the height function, a ski length across and along the line.
  const h = 0.6
  const ds = ground(r.d + h, lateral) - ground(r.d - h, lateral)
  const dx = ground(r.d, lateral + h) - ground(r.d, lateral - h)
  across.set(1, dx / (2 * h), 0)
  along.set(0, -p.grade + ds / (2 * h), -1)
  const n = across.cross(along).normalize()
  if (n.y < 0) n.negate()
  // locate turns the root to the line; tilt it within that frame, as the player does with the
  // terrain normal.
  n.applyQuaternion(g.quaternion)
  const slopeUp = vec(0, 1, -p.grade).normalize().applyQuaternion(g.quaternion)
  g.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(up, n))
  // The player balances against the slope only where its contact model runs.
  return r.contact ? slopeUp.applyQuaternion(g.quaternion.clone().invert()) : null
}
// Whether a race lays penalty loops (#317): the graded range, holding misses.
const looping = (race) => race.ruleset.range === 2 && race.missPenalty > 0 && !race.timed
// A rider on the penalty loop (#317) as a skier skating it: its state, read through, with the
// loop's place and heading; nothing is copied from or written to the state. lap: loopAt's.
function onLoop(r, lap) {
  if (!lap) return null
  const { d, x, heading: loop } = lap
  const own = { phase: 'ski', d, x, lateral: x, line: null, speed: 8, stanceSpeed: 8, v: 0, loop }
  return Object.create(r, Object.fromEntries(Object.entries(own).map(([k, value]) => [k, { value }])))
}
// Where a rider stands, written to out: for cameras that look at another rider.
const stand = new T.Object3D()
function standAt(r, out) {
  placeRival(stand, r, false)
  return out.copy(stand.position)
}
const trackAt = (r) => track(r.course, r.d, r.line)
function slope(scene, course, rand, textures, assets, raceObjects, items, climbs, mountain) {
  const lips = items.filter((item) => item.kind === 'jump' && item.natural)
  const chunks = []
  const contact = contactMap(course.length)
  const snow = snowMaterial(assets, null, contact)
  const raw = new T.IcosahedronGeometry(1, 4)
  raw.deleteAttribute('normal')
  raw.deleteAttribute('uv')
  const stoneGeo = mergeVertices(raw)
  const rockVertices = stoneGeo.attributes.position
  for (let i = 0; i < rockVertices.count; i++) {
    const v = vec().fromBufferAttribute(rockVertices, i)
    const { x, y, z } = v
    const seams = 0.064 * Math.sin(x * 7 + z * 5 + y * 19) + 0.072 * Math.cos(y * 5 + z * 7)
    const face = Math.max(0.92, Math.abs(x), Math.abs(z), Math.abs(y) * 1.14)
    v.multiplyScalar((0.93 + seams + 0.097 * Math.cos(z * 5 - x * 3)) / face)
    rockVertices.setXYZ(i, v.x + 0.22 * y, v.y - 0.13 * z, v.z)
  }
  stoneGeo.computeVertexNormals()
  const stoneMat = stoneMaterial(assets)
  const flag = flagMap('GLACIER RUSH')
  const poleMat = surface(navy),
    flagMat = surface(0x1c75cc)
  const local = new T.Object3D()
  const step = course.snow ? 1 : 2
  const backcountry = course.difficulty >= 4
  // Keep full resolution along both skiable paths. The far index strip
  // reuses these buffers and every seam vertex at a quarter of the rows.
  const xs = course.snow
    ? [
        -94,
        -86,
        -78,
        -70,
        -62,
        -56,
        -50,
        ...Array.from({ length: 33 }, (_, i) => i - 45),
        ...Array.from({ length: 33 }, (_, i) => (i - 16) * 0.75),
        ...Array.from({ length: 33 }, (_, i) => 13 + i),
        50,
        56,
        62,
        70,
        78,
        86,
        94,
      ]
    : [
        -94,
        -86,
        -78,
        -70,
        -62,
        -56,
        -50,
        ...Array.from({ length: 18 }, (_, i) => -45 + 2 * i),
        -10,
        -9.7,
        -9.5,
        -9,
        -8,
        -6,
        -4,
        -2,
        0,
        2,
        4,
        6,
        8,
        9,
        9.5,
        9.7,
        10,
        ...Array.from({ length: 18 }, (_, i) => 11 + 2 * i),
        50,
        56,
        62,
        70,
        78,
        86,
        94,
      ]
  // Rocks set the scale of local, so the markers are placed with an object of their own.
  const markers = [],
    anchor = new T.Object3D()
  for (let start = -80; start <= course.length + 160; start += 100) {
    const vertices = [],
      canopy = [],
      snowState = [],
      colors = [],
      uv = [],
      indices = []
    for (let i = 0; i <= 100 / step; i++) {
      const d = start + i * step,
        p = course.at(d)
      const ramps = lips.filter((item) => d >= item.d - item.length && d <= item.d + 9)
      for (let j = 0; j < xs.length; j++) {
        const x = xs[j],
          ax = Math.abs(x),
          pack = course.snow?.sample(d, x),
          v = snowHeight(course, p, x, d) + (pack?.height ?? 0)
        if (pack) snowState.push(pack.powder, pack.ice, pack.well, course.difficulty / 6)
        else snowState.push(0, 0, 0, 0)
        // Settle the runout into the uncut terrain before the lakeshore.
        const runout = d - course.length
        const sink = clamp((runout - 26) / 48, 0, 1) * 24
        let drift = 0
        for (const item of ramps) {
          const lateral = x - (item.line?.offset(d) ?? 0)
          const back = 1 - T.MathUtils.smoothstep(d, item.d, item.d + 9)
          drift += rampRise(item, d, lateral) * back
        }
        vertices.push(...offset(p, x, v + drift - sink).toArray())
        uv.push(x, d)
        const bright =
          0.84 + 0.028 * Math.sin(0.114 * d + Math.sin(x * 0.98)) + 0.026 * Math.sin(0.034 * d + x * 0.38)
        const gap = forestGap(course, x, d)
        const col = new T.Color(
          course.snow
            ? ax < 14 || gap < 8
              ? 0xf4f9ff
              : 0xe7f1ff
            : ax === 9.7 && gap > 7
              ? 0x60abe7
              : ax < 11
                ? 0xf3f9ff
                : gap < 6.8
                  ? 0xf6fbff
                  : 0xdceaff,
        )
        const wx = p.x - p.dz * x,
          wz = p.z + p.dx * x
        const type = cover(course.grid, wx, wz)
        const mask = canopyMask(assets.layers.canopy, wx, wz, Number(type === 1))
        canopy.push(mask * clamp(Math.max(runout - 8, Math.min(ax - 10, gap - 7)) / 11, 0, 1))
        if (ax > 52) {
          const edgeColor = type === 3 ? 0x68bddf : type === 2 ? 0xb0c0d3 : 0xe2edff
          col.lerp(new T.Color(edgeColor), clamp((ax - 52) / 36, 0, 1))
        }
        colors.push(...col.multiplyScalar(bright).toArray())
        const k = i * xs.length + j,
          l = k - xs.length
        if (i && j) indices.push(l - 1, l, k, k, k - 1, l - 1)
      }
      if (!backcountry && d % (course.snow ? 48 : 24) === 0 && d < course.length)
        for (const s of [-1, 1]) {
          if (forestGap(course, s * 10.65, d) < 9) continue
          const g = locate(anchor, p, s * 10.65)
          g.position.y += course.snow?.sample(d, s * 10.65).height ?? 0
          g.updateMatrix()
          markers.push({ matrix: g.matrix.clone(), banner: d % 72 === 0 ? s : 0 })
        }
    }
    const geo = new T.BufferGeometry()
    for (const [id, arr, n] of [
      ['position', vertices, 3],
      ['uv', uv, 2],
      ['canopy', canopy, 1],
      ['snowState', snowState, 4],
      ['color', colors, 3],
    ])
      geo.setAttribute(id, new T.Float32BufferAttribute(arr, n))
    const nearCount = indices.length
    if (course.snow) {
      for (let i = 4; i <= 100; i += 4)
        for (let j = 1; j < xs.length; j++) {
          const k = i * xs.length + j,
            l = k - 4 * xs.length
          indices.push(l - 1, l, k, k, k - 1, l - 1)
        }
      geo.setDrawRange(0, nearCount)
      geo.userData.nearCount = nearCount
    }
    geo.setIndex(indices)
    // Compute smooth normals on the one-metre mesh only.
    const full = geo.index.count
    geo.index.count = nearCount
    geo.computeVertexNormals()
    geo.index.count = full
    const patch = mesh(scene, geo, snow)
    patch.castShadow = false
    chunks.push(patch)
    const rock = new T.InstancedMesh(stoneGeo, stoneMat, 34)
    rock.userData.station = start + 50
    rock.castShadow = rock.receiveShadow = true
    scene.add(rock)
    let instances = 0
    for (let i = 0; i < rock.count; i++) {
      const d = start + rand() * 100,
        p = course.at(d)
      const x = (rand() < 0.5 ? -1 : 1) * (12 + rand() ** 1.4 * 28)
      if (forestGap(course, x, d) < 10 || nearCrag(climbs, d, x)) continue
      const land = cover(course.grid, p.x - p.dz * x, p.z + p.dx * x)
      if (land === 3 || land === 4) continue
      const height = 0.35 + rand() * (land === 2 ? 3.2 : 1.65)
      local.position.copy(ground({ start, d, x }))
      local.position.y -= height * 0.53
      local.rotation.set(0, p.yaw + rand() * 0.7 - 0.35 + Math.sin(d) * 2.3, (rand() - 0.5) * 0.76)
      local.scale.set(height * 1.45, height, height * (0.89 + 0.38 * Math.cos(x * d)))
      contact.footprint(x, d, height * 1.73, 0.9)
      local.updateMatrix()
      rock.setMatrixAt(instances++, local.matrix)
    }
    rock.count = instances
  }
  // Match the exact triangle in the bank mesh, including the glade and
  // runout blends. A DEM sample alone can leave the roots in midair.
  function ground({ start, d, x, hazard }) {
    const position = chunks[(start + 80) / 100].geometry.attributes.position
    const row = (d - start) / step
    const j = xs.findIndex((edge) => edge >= x) - 1
    const along = row - Math.floor(row)
    const across = (x - xs[j]) / (xs[j + 1] - xs[j])
    const k = Math.floor(row) * xs.length + j
    const vertex = (i) => vec().fromBufferAttribute(position, i)
    const root = vertex(k)
      .multiplyScalar(1 - Math.max(along, across))
      .addScaledVector(vertex(k + (along > across ? xs.length : 1)), Math.abs(along - across))
      .addScaledVector(vertex(k + xs.length + 1), Math.min(along, across))
    // The snow mesh sinks below the mountain after the finish. Keep
    // obstacles on their original prepared triangle in every view.
    if (!hazard) root.y = Math.max(root.y, mountain(root.x, root.z))
    return root
  }
  function detail(d, quality) {
    assets.terrain.fineDetail.value = assets.fine && quality.scenery === 2
    if (!course.snow) return
    for (let i = 0; i < chunks.length; i++) {
      const g = chunks[i].geometry,
        n = g.userData.nearCount
      const close = Math.abs(i * 100 - 30 - d) < 90 + 40 * quality.scenery
      g.setDrawRange(close ? 0 : n, close ? n : g.index.count - n)
    }
  }
  edgeMarkers(raceObjects, markers, poleMat, flagMat, flag)
  const woodland = forest(scene, course, textures, contact, ground, climbs, {
    canopy: assets.layers.canopy,
    distantGround(x, z) {
      const y = mountain(x, z)
      const normal = vec(y - mountain(x + 1, z), 1, y - mountain(x, z + 1)).normalize()
      return { y, normal }
    },
  })
  // Probe only the current 100 m patch and its immediate seam. On a glade
  // the skier can cross the main grade at an angle, even when holding a line.
  const probe = new T.Raycaster(vec(), vec(0, -1, 0), 0, 12)
  const hits = []
  function surfaceContact(d, point, ramp) {
    hits.length = 0
    probe.ray.origin.copy(point)
    probe.ray.origin.y += 6
    if (ramp) probe.intersectObject(ramp, false, hits)
    if (!hits.length) {
      const i = (d + 80) / 100
      // A glade can displace the probe longitudinally. Search only rows
      // within that displacement, restoring the active LOD after the query.
      const scan = (index) => {
        const patch = chunks[index]
        if (!patch) return
        const g = patch.geometry,
          { start, count } = g.drawRange
        const row = (d + 80 - 100 * index) / step,
          stride = 6 * (xs.length - 1)
        const lo = Math.max(0, Math.floor(row - 8 / step)),
          hi = Math.min(100 / step, Math.ceil(row + 8 / step))
        if (hi <= lo) return
        g.setDrawRange(lo * stride, (hi - lo) * stride)
        probe.intersectObject(patch, false, hits)
        g.setDrawRange(start, count)
      }
      scan(Math.floor(i))
      if (!hits.length) scan(Math.floor(i) + (i % 1 < 0.5 ? -1 : 1))
    }
    return hits[0]
  }
  return { woodland, contact: surfaceContact, ground, detail }
}

// Sample the same rising quadratic surface as the physics. Bending the lip along the local
// centerline keeps even the banked woods takeoffs anchored to the underlying DEM.
function kicker(scene, course, item, paint, sideMat, capMat) {
  const pts = [],
    uv = [],
    indices = [],
    sides = []
  for (let i = 0; i <= 24; i++) {
    const f = i / 24,
      d = item.d - (1 - f) * item.length,
      p = track(course, d, item.line)
    const h = rampRise(item, d) + 0.043
    for (const sign of [-1, 1]) {
      const x = sign * item.width
      const top = offset(p, x, h).toArray(),
        bottom = offset(p, x, -0.28).toArray()
      pts.push(...top)
      uv.push((sign + 1) / 2, f)
      if (i) {
        const prev = pts.slice(-9, -6)
        const foot = prev.slice()
        foot[1] -= rampRise(item, d - item.length / 24) + 0.32
        sides.push(...prev, ...foot, ...top, ...top, ...foot, ...bottom)
      }
      if (i === 24) {
        const pole = group(scene, p, x)
        block(pole, capMat, 0, h + 0.08, 0, 0.135, 1.14, 0.135)
      }
    }
    const n = i * 2
    if (i) indices.push(n - 2, n - 1, n + 1, n - 2, n + 1, n)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  const deck = mesh(scene, g, paint)
  const p = pts.slice(-6, -3),
    q = pts.slice(-3),
    l = p.slice(),
    r = q.slice()
  l[1] -= item.rise + 0.3
  r[1] -= item.rise + 0.3
  sides.push(...p, ...q, ...l, ...l, ...q, ...r)
  const walls = new T.BufferGeometry()
  walls.setAttribute('position', new T.Float32BufferAttribute(sides, 3))
  walls.computeVertexNormals()
  mesh(scene, walls, sideMat)
  return deck
}
function jumpPaint(woods, assets) {
  const map = canvasMap(512, 768, (c, w, h) => {
    c.fillStyle = '#eaf6ff'
    c.fillRect(0, 0, w, h)
    const accent = woods ? '#14e1f8' : '#deff17'
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = 'rgba(59,130,164,.055)'
      c.fillRect(Math.random() * w, Math.random() * h, 0.8, Math.random() * 96)
    }
    c.fillStyle = '#0c2c4c'
    c.fillRect(0, 0, w, 87)
    c.fillStyle = accent
    c.textAlign = 'center'
    c.font = 'italic 56px Anton'
    c.fillText(woods ? 'GLADE  XL' : 'BIG  AIR', 256, 63)
    for (const x of [0, 475]) {
      c.fillStyle = '#1679b1'
      c.fillRect(x, 0, 37, h)
      c.fillStyle = accent
      c.fillRect(x + 8, 0, 21, h)
    }
    for (let y = 112; y < 600; y += 165) {
      for (const [dy, color] of [
        [14, '#113459'],
        [0, accent],
      ]) {
        c.fillStyle = color
        c.beginPath()
        c.moveTo(58, y + 96 + dy)
        c.lineTo(256, y + dy)
        c.lineTo(454, y + 96 + dy)
        c.lineTo(454, y + 140 + dy)
        c.lineTo(256, y + 55 + dy)
        c.lineTo(58, y + 140 + dy)
        c.fill()
      }
    }
  })
  return snowMaterial(assets, map)
}

function props(scene, race, contact, assets, wildlife) {
  const frame = surface(navy),
    glow = new T.MeshBasicMaterial({ color: lime }),
    tangerine = new T.MeshBasicMaterial({ color: orange })
  const arrow = canvasMap(128, 256, (c, w, h) => {
    c.fillStyle = '#dfff2a'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#0a2038'
    for (let i = 0; i < 3; i++) {
      const y = 28 + i * 70
      c.beginPath()
      c.moveTo(18, y + 42)
      c.lineTo(64, y)
      c.lineTo(110, y + 42)
      c.lineTo(110, y + 68)
      c.lineTo(64, y + 27)
      c.lineTo(18, y + 68)
      c.fill()
    }
  })
  const forestArrow = canvasMap(128, 256, (c, w, h) => {
    c.drawImage(arrow.image, 0, 0, w, h)
    c.globalCompositeOperation = 'multiply'
    c.fillStyle = '#22efff'
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'lighter'
    c.fillStyle = '#003aba'
    c.fillRect(0, 0, w, h)
  })
  const animals = [],
    gates = [],
    gems = [],
    ramps = new Map()
  const natural = race.course.difficulty >= 4
  const ice = natural ? null : surface(0x72b2da, { side: T.DoubleSide }),
    paint = natural ? null : jumpPaint(false, assets),
    blue = natural ? null : jumpPaint(true, assets)
  const cyan = new T.MeshBasicMaterial({ color: 0x29e4ff })
  const crystal = surface(0x30deff, {
    emissive: 0x0882a8,
    roughness: 0.28,
    metalness: 0.18,
    flatShading: true,
  })
  const glade = []
  for (const wood of race.course.glades) {
    const gate = group(scene, race.course.at(wood.enter), wood.side * 7.45)
    for (const side of [-1, 1]) {
      block(gate, frame, side * 2.97, 2.4, 0, 0.17, 4.9, 0.17)
      block(gate, cyan, side * 2.97, 1.36, 0, 0.22, 2.62, 0.22)
    }
    plane(gate, flagMap('FOREST  XL', '#092349', '#39edff'), 0, 4.44, 0, 6.15, 1.12)
    for (let d = wood.enter + 24; d < wood.exit - 32; d += natural ? 54 : 18)
      for (const side of [-1, 1]) {
        const t = locate(new T.Object3D(), track(race.course, d, wood), side * 6.38)
        t.position.y = contact(d, t.position)?.point.y ?? t.position.y
        t.updateMatrix()
        glade.push(t)
      }
  }
  // The glade trail markers never change, so each part draws once for all of them.
  instanced(scene, new T.BoxGeometry(0.08, 1.54, 0.08), frame, glade, at(0.74), true)
  instanced(scene, new T.BoxGeometry(0.16, 0.61, 0.16), cyan, glade, at(1.28), true)
  // A crossing is animated from 132 m before to 11 m after. Reuse
  // the rig between separated crossings of the same species.
  const rigs = []
  for (const item of race.items) {
    const p = track(race.course, item.d, item.line),
      g = group(scene, p, item.x)
    if (item.kind === 'gate') {
      gates.push({ d: item.d, g })
      for (const s of [-1, 1]) {
        const x = s * item.width
        const ground = contact(item.d, offset(p, item.x + x))
        const h = ground ? ground.point.y - p.y : 0
        if (natural) {
          block(g, frame, x, h + 0.99, 0, 0.072, 2.17, 0.072)
          block(g, item.line ? cyan : tangerine, x, h + 1.74, 0, 0.134, 0.71, 0.134)
          continue
        }
        block(g, frame, x, h + 1.58, 0, 0.108, 3.36, 0.108)
        const b = plane(g, item.line ? forestArrow : arrow, x + 0.36 * s, h + 2.12, 0.063, 0.8, 1.83)
        b.rotation.z = (s * Math.PI) / 2
        b.scale.set(1.55, 0.75, 1)
        block(g, item.line ? cyan : glow, x, h + 0.52, 0, 0.153, 0.77, 0.153)
      }
    } else if (item.kind === 'jump') {
      if (item.natural) {
        for (const sign of [-1, 1]) {
          const x = sign * item.width * 0.67
          const h = rampRise(item, item.d, x)
          block(g, frame, x, h + 0.32, 0, 0.074, 1.46, 0.074)
          block(g, item.line ? cyan : tangerine, x, h + 0.93, 0, 0.13, 0.56, 0.13)
        }
      } else ramps.set(item, kicker(scene, race.course, item, item.line ? blue : paint, ice, tangerine))
    } else if (item.kind === 'gem') {
      const stone = mesh(g, new T.OctahedronGeometry(0.61), crystal, 0, 1.47, 0)
      stone.scale.y = 1.48
      mesh(g, new T.TorusGeometry(1.03, 0.043, 6, 42), cyan, 0, 1.47, 0)
      gems.push({ item, g, stone })
    } else {
      for (const member of item.pack ?? [item]) {
        const anchor = member === item ? g : group(g.parent, race.course.at(member.d))
        let rig = rigs.find(
          (a) => a.name === member.species && a.variant === member.variant && member.d - a.d > 145,
        )
        if (!rig) {
          rig = {
            name: member.species,
            variant: member.variant,
            model: wildlife(member.species, member.variant),
          }
          rigs.push(rig)
          anchor.add(rig.model.root)
        }
        const { model } = rig
        rig.d = member.d
        anchor.visible = false
        const animal = { item: member, model, g: anchor, p: race.course.at(member.d) }
        animal.tracks = tracks(scene, animal, canvasMap, snowPoint())
        animals.push(animal)
      }
    }
  }
  // Under rules 2's lanes (#264), every rider shoots at a bank of its own in its own lane at the
  // 10 m range, scaled by LANE_BANK to fit it. A range's plates, legs, target rings, hit discs and
  // the player's shot marks are one InstancedMesh each, for up to MAX_FIELD lanes, so it costs five
  // draw calls for any field. The rings of a target share one geometry, coloured per vertex. The
  // graded range (rules 3, #318) lays its own plate per lane 50 m out in gradedBank instead.
  const ringGeometry = mergeGeometries(
    [
      [0.774, 0.14, white],
      [0.643, 0.15, 0x0a1425],
      [0.435, 0.16, white],
      [0.391, 0.17, 0x0a1425],
      [0.128, 0.18, orange],
    ].map(([radius, z, hex]) => {
      const geometry = new T.CircleGeometry(radius, 48).translate(0, 0, z)
      const color = new T.Color(hex)
      const colors = new Float32Array(geometry.attributes.position.count * 3)
      for (let k = 0; k < colors.length; k += 3) color.toArray(colors, k)
      geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
      return geometry
    }),
  )
  const plateGeometry = new T.BoxGeometry(BANK_WIDTH * LANE_BANK, 1.98 * LANE_BANK, 0.25 * LANE_BANK)
  const ringMaterial = new T.MeshBasicMaterial({ vertexColors: true }),
    hitMaterial = new T.MeshBasicMaterial({ color: lime }),
    markMaterial = new T.MeshBasicMaterial({ color: navy })
  const hitGeometry = new T.CircleGeometry(0.633, 48).translate(0, 0, 0.19),
    markGeometry = new T.CircleGeometry(0.063, 24).translate(0, 0, 0.2)
  const bankMatrix = new T.Matrix4(),
    bankAt = vec(),
    level = new T.Quaternion(),
    bankScale = vec()
  function laneBanks(p, leg) {
    const root = group(scene, p)
    root.translateZ(-10)
    root.visible = false
    // The legs reach from the rules 1 bank's foot, 4.75 m below its middle and leg lower on a
    // falling range, up into the narrow plate's lower edge, which stands higher than the rules 1
    // plate's, and stop under the outer target's rings.
    const foot = -4.75 - leg,
      top = BANK_HEIGHT - 0.99 * LANE_BANK + 0.04
    const legGeometry = new T.BoxGeometry(0.12, top - foot, 0.12)
    const instanced = (geometry, material, count) => {
      const m = new T.InstancedMesh(geometry, material, count)
      m.count = 0
      m.frustumCulled = false
      m.castShadow = m.receiveShadow = true
      root.add(m)
      return m
    }
    const plates = instanced(plateGeometry, frame, MAX_FIELD),
      legs = instanced(legGeometry, frame, 2 * MAX_FIELD),
      rings = instanced(ringGeometry, ringMaterial, 5 * MAX_FIELD),
      hits = instanced(hitGeometry, hitMaterial, 5 * MAX_FIELD),
      marks = instanced(markGeometry, markMaterial, 5)
    const put = (m, i, x, y, scale) =>
      m.setMatrixAt(i, bankMatrix.compose(bankAt.set(x, y, 0), level, bankScale.setScalar(scale)))
    let laid = null,
      given = null,
      clipped = null
    return {
      root,
      // Places the banks for the field's lanes, then shows each lane's hits: shooters is a Map
      // from lane to the targets standing (false) or hit (true) there, and player is
      // { lane, impacts } for the shot marks.
      show(lanes, shooters, player) {
        // A larger field than the buffers hold draws its first MAX_FIELD lanes, cut once per field.
        if (lanes.length > MAX_FIELD) {
          if (given !== lanes) [given, clipped] = [lanes, lanes.slice(0, MAX_FIELD)]
          lanes = clipped
        }
        if (laid !== lanes) {
          laid = lanes
          lanes.forEach((x, l) => {
            put(plates, l, x, BANK_HEIGHT, 1)
            const edge = (BANK_WIDTH / 2) * LANE_BANK - 0.15
            put(legs, 2 * l, x - edge, (top + foot) / 2, 1)
            put(legs, 2 * l + 1, x + edge, (top + foot) / 2, 1)
            for (let n = 0; n < 5; n++) put(rings, 5 * l + n, laneTargetX(x, n), BANK_HEIGHT, LANE_BANK)
          })
          plates.count = lanes.length
          legs.count = 2 * lanes.length
          rings.count = hits.count = 5 * lanes.length
          for (const m of [plates, legs, rings]) m.instanceMatrix.needsUpdate = true
        }
        lanes.forEach((x, l) => {
          const targets = shooters.get(x)
          for (let n = 0; n < 5; n++)
            put(hits, 5 * l + n, laneTargetX(x, n), BANK_HEIGHT, targets?.[n] ? LANE_BANK : 0)
        })
        hits.instanceMatrix.needsUpdate = true
        marks.count = 0
        player.impacts?.forEach((impact, n) => {
          if (!impact) return
          // Impacts are in target units of a disc, as on the single bank.
          const r = toMetres(1) * LANE_BANK
          put(
            marks,
            marks.count++,
            laneTargetX(player.lane, n) + r * impact.dx,
            BANK_HEIGHT + r * impact.dy,
            LANE_BANK,
          )
        })
        marks.instanceMatrix.needsUpdate = true
      },
    }
  }
  const stops = race.course.ranges.map((d, i) => {
    const p = race.course.at(d),
      g = group(scene, p)
    for (const s of [-1, 1]) {
      // Outside the outermost range mat of an eight-rider field (#168) and its bank (#264).
      block(g, frame, POST_X * s, 2.85, 0, 0.57, 6.3, 0.57)
      block(g, tangerine, POST_X * s, 1.3, 0, 0.61, 2.6, 0.61)
    }
    plane(g, flagMap('RANGE  0' + (i + 1), '#ff5317', '#fff'), 0, 5.58, 0, 2 * POST_X + 0.4, 1.75)
    // The graded range (#318) draws its own bank 50 m out, a plate per lane, with or without lanes.
    if (race.ruleset.range === 2) return gradedBank(scene, race.course, i, frame, tangerine)
    const bank = group(scene, p)
    bank.translateZ(-10)
    const leg = Math.max(0, p.y - race.course.at(d + 10).y)
    bank.visible = false
    block(bank, frame, 0, BANK_HEIGHT, 0, BANK_WIDTH, 1.98, 0.25)
    const targets = []
    for (let n = 0; n < 5; n++) {
      const x = targetX(n)
      block(bank, frame, x, -1.85 - leg * 0.5, 0, 0.17, 5.8 + leg, 0.15)
      const disc = (r, z, color) =>
        mesh(bank, new T.CircleGeometry(r, 48), new T.MeshBasicMaterial({ color }), x, BANK_HEIGHT, z)
      disc(0.774, 0.14, white)
      disc(0.643, 0.15, 0x0a1425)
      disc(0.435, 0.16, white)
      disc(0.391, 0.17, 0x0a1425)
      disc(0.128, 0.18, orange)
      const hit = disc(0.633, 0.19, lime),
        mark = disc(0.063, 0.2, navy)
      targets.push({ hit, mark })
    }
    // Under rules 2's lanes each rider shoots at a narrower bank of its own (#264).
    return { bank, targets, radius: 1, flags: null, lanes: race.ruleset.lanes ? laneBanks(p, leg) : null }
  })
  // A PENALTY board on each penalty loop's fence (#317), facing the course.
  const penalty = looping(race) && flagMap('PENALTY', '#ff5317', '#fff')
  const boards = !penalty
    ? []
    : race.course.ranges.flatMap((d) =>
        [-1, 1].map((side) => {
          const at = d - LOOP.back
          const g = group(scene, race.course.at(at), side * (LOOP.out + LOOP_FENCE - 0.05))
          g.position.y = contact(at, g.position)?.point.y ?? g.position.y
          plane(g, penalty, 0, 1.45, 0, 3.4, 0.57).rotation.y = (-side * Math.PI) / 2
          g.userData.side = side
          g.visible = side > 0
          return g
        }),
      )
  const goal = group(scene, race.course.at(race.course.length))
  // The banner hangs inside the venue's finish arch (#168).
  plane(goal, flagMap('FINISH', '#dbff19', '#0a1833'), 0, 5.2, 0, 11, 2)
  const birds = race.flybys.map((bird) => {
    const model = wildlife(bird.species)
    const g = group(scene, race.course.at(bird.start))
    g.add(model.root)
    g.visible = false
    return { bird, model, g }
  })
  const climber = race.climbs.length ? wildlife('Mountain goat') : null
  const cliffs = race.climbs.map((a) => {
    const anchor = group(scene, race.course.at(a.d), 12.6 * a.side)
    const bank = contact(a.d, anchor.position)
    if (bank) anchor.position.y = bank.point.y
    anchor.rotation.y += Math.atan2(-0.62, 0.785 * a.side)
    const { surface, height } = ledge(a)
    const rock = new T.Mesh(surface, stoneMaterial(assets))
    rock.castShadow = rock.receiveShadow = true
    anchor.add(rock)
    return { anchor, height, a }
  })
  if (climber) {
    cliffs[0].anchor.add(climber.root)
    climber.root.visible = false
  }
  return { birds, animals, stops, gems, ramps, gates, climber, cliffs, boards }
}

export class World {
  // Portrait framing in metres. A separate rig keeps the gait, prints and
  // progress of a paused crossing intact even while inspecting that species.
  wildlifeGuide = [
    {
      name: 'Mountain goat',
      center: 0.836,
      distance: 3.49,
      portrait: 1.18,
      watch: 'Watch climb',
      wide: 3.86,
    },
    {
      name: 'Gray wolf',
      center: 0.564,
      distance: 2.49,
      portrait: 0.924,
      watch: 'Watch pack',
      wide: 8.36,
      width: 1.18,
      demoWidth: 1.02,
    },
    {
      name: 'Mountain lion',
      center: 0.48,
      distance: 2.59,
      portrait: 0.801,
      watch: 'Watch stride',
      wide: 3.23,
      width: 1.41,
      focus: -0.215,
    },
    { name: 'Canada lynx', center: 0.388, distance: 1.69, portrait: 0.73 },
    { name: 'Wolverine', center: 0.283, distance: 1.36, portrait: 0.59 },
    { name: 'Elk', center: 1.59, distance: 6.74, portrait: 1.68 },
    { name: 'Bald eagle', bird: true, distance: 2.99, portrait: 0.53 },
    { name: 'Golden eagle', bird: true, distance: 2.99, portrait: 0.53 },
    { name: 'White-tailed deer', center: 0.81, distance: 3.46, portrait: 1.21 },
    { name: 'Bighorn sheep', center: 0.74, distance: 3.26, portrait: 1.25 },
    { name: 'Moose', center: 1.44, distance: 6.06, portrait: 2.02 },
  ]
  constructor(el, places = [], quality = profiles[2]) {
    this.quality = quality
    this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFSoftShadowMap
    el.appendChild(this.renderer.domElement)
    // three keeps the scene's resources and uploads them again when the context returns.
    // onContext(lost) lets the game pause meanwhile, and contextLost holds the state.
    this.contextLost = false
    this.renderer.domElement.addEventListener('webglcontextlost', () => {
      this.contextLost = true
      this.onContext?.(true)
    })
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false
      this.onContext?.(false)
    })
    this.skyline = new Skyline(el, places)
    // Speed lines (#159), off with reduce motion (this.options from main.js).
    this.speedLines = new SpeedLines(el)

    this.camera = new T.PerspectiveCamera(58, 1, 0.16, 35000)
    // The graded range's sight picture before reduce motion shifts it (#318), and that shift: the
    // hold in target units, which main sets while the rings hold still.
    this.rangeView = new T.PerspectiveCamera()
    this.sightHold = null
    this.sun = new T.DirectionalLight(0xfff2da, 2.06)
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, { left: -25, right: 25, top: 29, bottom: -28, near: 1, far: 142 })
    this.sun.shadow.mapSize.set(quality.shadows, quality.shadows)
    this.sun.shadow.normalBias = 0.028
    this.sun.shadow.bias = -0.00032
    this.resize()
  }
  setQuality(quality) {
    this.quality = quality
    const shadow = this.sun.shadow
    if (shadow.mapSize.x !== quality.shadows) {
      shadow.map?.dispose()
      shadow.map = null
      shadow.mapSize.set(quality.shadows, quality.shadows)
    }
    if (this.sky) this.sky.material.uniforms.cloudSteps.value = quality.clouds
    this.resize()
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    this.renderer.setPixelRatio(pixelRatio(this.quality, w, h, devicePixelRatio))
    this.renderer.setSize(w, h)

    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }
  async load(race) {
    this.dispose()
    const request = (this.request = new AbortController())
    const [sky, trees, assets, figures, kit] = await Promise.all([
      (this.skyMap ??= artTexture(divide)),
      forestAssets(),
      materials(race.course, this.quality, request.signal),
      figureAssets(),
      natureLoader().loadAsync(venueUrl),
    ])
    if (request.signal.aborted) {
      assets.release()
      return
    }
    this.assets = assets
    const scene = (this.scene = new T.Scene())
    scene.fog = new T.FogExp2(0xb6d5ef, 0.00066)
    const mountains = landscape(scene, race.course, assets)
    this.sky = mountains.sky
    // The scene, the race group and the scenery never move: three skips their matrices once
    // they are frozen, instead of composing every one of them each frame.
    const scenery = new Set(scene.children.filter((m) => m !== this.sky))
    this.sky.material.uniforms.cloudSteps.value = this.quality.clouds
    this.skyline.load(scene, race.course, mountains.height)
    this.air = assets.air
    this.seconds = 0
    this.lastTime = 0
    this.mode = 0
    this.fill = new T.HemisphereLight(0xd6e6ff, 0xb4d7ff, 1.66)
    scene.add(this.fill, this.sun, this.sun.target)
    const rim = new T.DirectionalLight(0xc0deff, 0.64)
    rim.position.set(-10, 5, 7)
    this.rim = rim
    scene.add(rim)
    // Rivals clone a rest-pose rig with this course's own materials, freed with the course;
    // the parsed template is shared by the whole page and never posed.
    this.rig = { sky, scene: skierCopy(figures.skier) }
    this.player = skier(sky, skierCopy(figures.skier))
    const raceObjects = (this.raceObjects = new T.Group())
    raceObjects.add(this.player.root)
    scene.add(raceObjects)
    const before = new Set(scene.children)
    const terrain = slope(
      scene,
      race.course,
      randomFrom(11 + race.course.seed),
      { ...trees, air: assets.air },
      assets,
      raceObjects,
      race.items,
      race.climbs,
      mountains.height,
    )
    assets.releaseLayers()
    for (const m of scene.children) if (!before.has(m)) scenery.add(m)
    for (const m of raceObjects.children) if (m.isInstancedMesh) scenery.add(m)
    scene.matrixAutoUpdate = raceObjects.matrixAutoUpdate = false
    freeze(scenery)
    this.flurry = spindrift(scene, race.course, terrain.ground, this.air)
    this.smoothedNormal = null
    this.detail = terrain.detail
    this.contact = terrain.contact
    this.woodland = terrain.woodland
    this.wildlife = figures.wildlife
    this.props = props(raceObjects, race, this.contact, assets, this.wildlife)
    dressCourse(raceObjects, race.course, race.items, (p, x, d) => snowHeight(race.course, p, x, d), colours)
    this.felt().reset()
    this.effects = riderEffects(raceObjects)
    this.venue = venue(
      raceObjects,
      race.course,
      (d, at) => this.contact(d, at)?.point.y,
      venuePieces(kit.scene),
      looping(race),
      race.ruleset.range === 2,
    )
    this.stands = scene.children.filter((m) => m.userData.stand)
    this.rocks = scene.children.filter((m) => m.userData.station != null)
    this.race = race
    this.render(0)
    // That frame compiled what it drew. Compile the rest now, hidden animals, birds and spray
    // included, so their colour passes do not stall the run when they first appear.
    await compiled(this.renderer, scene, this.camera, request.signal)
  }
  // Shake from other feedback, such as landings and knockdowns (#160). amount from 0 to 1.
  addTrauma(amount) {
    this.felt().addTrauma(amount)
  }
  // Speed feel (#159), made on first use: it is never on the tape.
  felt() {
    return (this.feel ??= new CameraFeel())
  }
  dispose() {
    this.request?.abort()
    if (!this.scene) return
    if (typeof __RELATE__ !== 'undefined' && __RELATE__) this.mindMarkers?.dispose()
    this.venue?.dispose()
    releaseObjects(this.scene)
    this.scene.remove(this.sun, this.sun.target)
    this.renderer.renderLists.dispose()
    this.skyline.clear()
    this.specimen = null
    this.assets = this.detail = this.scene = this.woodland = this.contact = this.raceObjects = null
    this.wildlife = this.player = this.props = this.effects = this.venue = this.sky = this.race = null
    this.air = this.flurry = this.fill = this.rim = this.rivals = this.rig = null
    this.rocks = this.stands = []
  }
  // The player rides in a cast rider's palette (#185, #164) on this course's rig, which each load
  // builds afresh; null keeps the player's own kit.
  setLivery(palette) {
    if (palette) dress(this.player.root, palette)
  }
  // The field's lanes at a range under lanes (#264), one array per field so its banks lay out once.
  rangeLanes() {
    const n = this.field ?? 1
    if (this.laneSet?.length !== n) this.laneSet = rangeLanes(n)
    return this.laneSet
  }
  // Draws AI riders (heat riders other than the player) as skiers beside the player, or none.
  // riders: the heat's rivals. player: the player's heat rider, whose bumps puff snow (#167).
  // places: a function of the clock giving a Map from rider to live place, for the name tags;
  // without one, and in replay, places come from distance down the course (#184).
  setRivals(riders, player = null, places = null) {
    this.heatPlayer = player
    this.places = places
    this.venue?.setField(riders.length + 1, !!this.race?.ruleset?.lanes)
    this.field = riders.length + 1
    // A graded bank's plates follow the mats, one per lane (#318).
    for (const stop of this.props?.stops ?? []) stop.setLanes?.(bankLanes(riders.length + 1))
    // The left loop's board only where a rider's lane is on the left (#317).
    for (const b of this.props?.boards ?? []) b.visible = b.userData.side > 0 || riders.length > 0
    this.rivals?.dispose()
    this.rivals = riders.length
      ? rivalViews(this.raceObjects, this.rig.sky, this.rig.scene, riders, placeRival)
      : null
  }
  updateEnvironment(p, d, t, speed = 0, ranging = false, rate = 1, recorded = null, blocked = null) {
    const dt = recorded ? 0 : clamp(t - this.lastTime, 0, 0.12) * rate
    if (!recorded) {
      this.lastTime = t
      this.seconds += dt
    }
    const seconds = recorded?.seconds ?? this.seconds
    const track = this.race.course.at(d)
    this.conditions = conditions(this.race.course, d, seconds, track.y, recorded?.mode ?? this.mode)
    const beam = applyWeather(
      this.air,
      this.conditions,
      p,
      this.sun,
      this.fill,
      this.rim,
      this.scene.fog,
      seconds,
    )
    this.drift = this.flurry(
      this.renderer,
      dt,
      track,
      speed,
      ranging,
      recorded?.drift,
      this.quality.flakes,
      this.race.ruleset.range === 2 ? SNOW_BAND : 0.12,
    )
    this.detail(d, this.quality)
    this.woodland.update(
      p,
      d,
      seconds,
      beam,
      this.conditions.gusts,
      speed > 0 && !blocked ? track : null,
      blocked,
      this.quality.trees,
    )
    for (const m of this.rocks) m.visible = Math.abs(m.userData.station - d) < 240
    for (const grove of this.stands) {
      const v = grove.userData.stand
      grove.visible = (p.x - v.x) ** 2 + (p.z - v.z) ** 2 < (970 * this.quality.trees) ** 2
    }
  }
  showWeather(t, view) {
    const { camera, race, scene, sun } = this
    if (camera.view?.enabled) camera.clearViewOffset()
    const p = track(race.course, race.d, race.line)
    const eye = offset(p, race.x * 0.75, 4.7 + race.lift)
    this.updateEnvironment(eye, race.d, t, 0, false, view.fast ? 6 : 1)
    sun.target.position.copy(eye)
    sun.position.copy(eye).addScaledVector(sunVector, 80)
    camera.position.copy(eye)
    camera.fov = camera.aspect < 1 ? 80 : 68
    const bearing = Math.atan2(p.dx, p.dz) + view.angle
    camera.lookAt(eye.x + Math.sin(bearing), eye.y + Math.tan(view.pitch), eye.z + Math.cos(bearing))
    camera.updateProjectionMatrix()
    this.sky.position.copy(eye)
    this.raceObjects.visible = false
    this.renderer.render(scene, camera)
    this.skyline.draw(camera, this.conditions, true)
    this.raceObjects.visible = true
  }
  clearAnimal() {
    if (!this.specimen) return
    this.specimen.anchor.removeFromParent()
    releaseObjects(this.specimen.anchor)
    this.specimen = null
  }
  showAnimal(view, t, zoom = false) {
    const { scene, camera, race, sun } = this
    if (camera.view?.enabled) camera.clearViewOffset()
    const { name, angle, pitch, bird, playing = false } = view
    const d = race.course.ranges[0],
      p = race.course.at(d)
    this.skyline.hide()
    if (this.specimen?.name !== name || this.specimen.playing !== playing) {
      this.clearAnimal()
      const anchor = group(scene, p)
      const model = this.wildlife(name)
      anchor.add(model.root)
      const hit = this.contact(d, anchor.position)
      const n = hit?.normal?.normalize() ?? hit?.face.normal ?? up
      const across = (n.x * p.dz - n.z * p.dx) / n.y,
        along = (n.x * p.dx + n.z * p.dz) / n.y
      if (hit) anchor.position.y = hit.point.y
      const ground = (x, z) => x * across + z * along
      if (!bird && !playing) {
        const pad = snowPoint()
        const scale = model.root.scale.x
        const radius = view.center * 0.85
        // Soft occlusion under the belly and the four contact patches,
        // all tangent to the local snow surface.
        const shade = (x, z, w, h, opacity) => {
          const patch = new T.Mesh(
            new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2),
            new T.MeshBasicMaterial({
              map: pad,
              color: 0x17314f,
              transparent: true,
              depthWrite: false,
              opacity,
            }),
          )
          patch.quaternion.setFromUnitVectors(up, vec(-across, 1, -along).normalize())
          patch.position.set(x, ground(x, z) + 0.006, z)
          anchor.add(patch)
        }
        shade(0, 0, radius * 3.7, radius * 1.82, 0.3)
        model.pose({ clock: 0, cycle: 0.27, rest: true, flight: 0, travel: 0, gaze: 0, alert: 0 }, ground)
        for (const { contact } of model.legs)
          shade(contact.x * scale, contact.z * scale, 0.29 * scale, 0.23 * scale, 0.55)
      }
      this.specimen = {
        name,
        anchor,
        model,
        ground,
        playing,
        demo: playing
          ? demonstration(view, anchor, model, this.assets, canvasMap, snowPoint, this.wildlife)
          : null,
      }
    }
    const { anchor, model, ground } = this.specimen
    const clock = t - view.start,
      swing = Math.sin(clock * 1.69)
    let aim
    if (playing) aim = showBehavior(this.specimen, clock, this, d, p)
    else if (bird) {
      // Turn around the valley on a broad thermal, keeping the camera
      // in the eagle's reference frame so the mountains pan behind it.
      const a = p.yaw + 0.33 * clock
      anchor.position.set(
        p.x + 36 * Math.sin(a),
        p.y + 86 + 1.9 * Math.sin(clock * 0.53),
        p.z + 36 * Math.cos(a),
      )
      anchor.rotation.y = a
      model.pose({
        clock,
        flap: 0.06 + 0.79 * Math.max(0, Math.cos(clock * 1.43 - 1.17)) ** 2,
        look: 0.19 * swing,
        climb: 0.08 * Math.cos(clock * 0.53),
        bank: -0.24 + 0.13 * swing,
      })
    } else {
      model.pose(
        {
          clock,
          cycle: 0.27,
          rest: true,
          flight: 0,
          travel: 0,
          gaze: 0.31 + 0.37 * swing,
          alert: 0.57 + 0.41 * Math.sin(clock * 1.26 + 0.84),
        },
        ground,
      )
    }
    aim ??= anchor.position.clone()
    const origin = aim.clone()
    if (zoom) {
      model.skull.getWorldPosition(aim)
      if (bird) aim.addScaledVector(vec(1, 0, 0).applyQuaternion(anchor.quaternion), 0.045)
      else aim.lerp(model.muzzle.getWorldPosition(vec()), 0.32)
    } else if (!bird) {
      aim.y += view.center
      aim.addScaledVector(
        vec(1, 0, 0).applyQuaternion(anchor.quaternion),
        view.focus ?? 0.077 * model.root.scale.x,
      )
    }
    const width = zoom
      ? 1.04
      : playing
        ? (view.demoWidth ?? 1.23)
        : (view.width ?? (bird ? 1.22 : name === 'Wolverine' ? 1.39 : name === 'Canada lynx' ? 1.07 : 0.92))
    const distance =
      (zoom ? view.portrait : playing ? view.wide : view.distance) / Math.min(1, camera.aspect / width)
    const eye = vec()
      .setFromSphericalCoords(distance, Math.PI / 2 - pitch, angle + anchor.rotation.y)
      .add(aim)
    if (!bird) {
      // In portrait the orbit can span several steep terrain cells. Cast
      // from the camera's station, then check the sightline for a crest.
      const offsetD = (eye.x - p.x) * p.dx + (eye.z - p.z) * p.dz
      const sample = vec()
      for (const f of [1, 0.73, 0.47]) {
        const station = d + f * offsetD
        sample.lerpVectors(origin, eye, f)
        sample.y = race.course.at(station).y
        const h = this.contact(station, sample)?.point.y ?? sample.y
        const y = origin.y
        eye.y = Math.max(eye.y, y + (h - y) / f + 0.075 * distance + 0.1)
      }
    }
    if (this.specimen.demo?.route) {
      const { height } = this.specimen.demo
      const local = anchor.worldToLocal(eye.clone())
      const from = model.root.position
      for (const f of [0.33, 0.6, 0.82, 1]) {
        const x = mix(from.x, local.x, f),
          z = mix(from.z, local.z, f)
        const y = height(x, z)
        eye.y = Math.max(eye.y, origin.y + (y - from.y + 0.09) / f)
      }
    }
    this.updateEnvironment(eye, d, t, 0, bird)
    sun.target.position.copy(aim)
    sun.position.copy(aim).addScaledVector(sunVector, 80)
    camera.position.copy(eye)
    camera.fov = 38
    camera.lookAt(aim)
    camera.updateProjectionMatrix()
    this.sky.position.copy(eye)
    this.raceObjects.visible = false
    this.renderer.render(scene, camera)
    this.raceObjects.visible = true
  }
  showTree(index, t, zoom = false) {
    const { camera, scene, sun } = this
    if (camera.view?.enabled) camera.clearViewOffset()
    this.skyline.hide()
    const stop = this.woodland.guide[index]
    const { foot, eye, aim, fov, d } = stop
    this.updateEnvironment(foot, d, t)
    sun.target.position.copy(foot)
    sun.position.copy(foot).addScaledVector(sunVector, 80)
    camera.position.copy(eye)
    camera.fov = Math.min(92, fov / Math.min(1, Math.sqrt(camera.aspect))) * (zoom ? 0.45 : 1)
    camera.lookAt(aim)
    camera.updateProjectionMatrix()
    this.sky.position.copy(eye)
    this.raceObjects.visible = false
    this.renderer.render(scene, camera)
    this.raceObjects.visible = true
  }
  // The graded range (#308, ADR 0050): a point on the current bank in target units
  // (src/marksmanship.js) to screen pixels, or null away from a range.
  // Under the graded range (#318) the bank is the player's plate 50 m out at its own scale, and the
  // projection ignores the view's shift under reduce motion, so the aim does not follow the hold.
  // Under rules 2's lanes the bank is the player's own, centred across at its lane and scaled by
  // LANE_BANK (#264).
  rangePoint({ x, y }) {
    const bank = this.rangeBank
    if (!bank) return null
    const { node, across = 0, unit, height, z } = bank
    const v = node.localToWorld(vec(across + x * unit, height + y * unit, z)).project(bank.camera)
    return { x: ((v.x + 1) * innerWidth) / 2, y: ((1 - v.y) * innerHeight) / 2 }
  }
  // The inverse: where screen pixels point on the bank's face, in target units, or null.
  rangeAim({ x, y }) {
    const bank = this.rangeBank
    if (!bank) return null
    const { node, across = 0, unit, height, z, camera } = bank
    const near = node.worldToLocal(camera.position.clone())
    const far = node.worldToLocal(
      vec((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight, 0.5).unproject(camera),
    )
    const f = (z - near.z) / (far.z - near.z)
    if (!Number.isFinite(f) || f <= 0) return null
    return { x: (mix(near.x, far.x, f) - across) / unit, y: (mix(near.y, far.y, f) - height) / unit }
  }
  // Under the graded range: a length on the player's plate in target units, in pixels across.
  // The player's plate on screen under the graded range (#319), from its corners in target units
  // about the middle disc: { left, right, top, bottom } in pixels, or null.
  rangePlate(radius) {
    if (this.rangeBank?.unit !== UNIT) return null
    const { width } = plateSize(radius)
    const corners = [-1, 1].flatMap((sx) =>
      [-(BELOW + radius + RIM), radius + RIM].map((y) => this.rangePoint({ x: (sx * width) / 2, y })),
    )
    if (corners.some((p) => !p)) return null
    const xs = corners.map((p) => p.x),
      ys = corners.map((p) => p.y)
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
  }
  rangeScale(units) {
    const a = this.rangePoint({ x: 0, y: 0 }),
      b = this.rangePoint({ x: units, y: 0 })
    return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0
  }
  // this.phases, when set, is a Phases from src/performance.js that times this call.
  render(t, replay = null) {
    const { scene, camera, player, sun, props, phases } = this
    phases?.begin()
    // A stage (#186) stands the riders somewhere else, such as on the podium; replay still wins.
    const r = replay?.state ?? this.stage?.player ?? this.race
    if (typeof __RELATE__ !== 'undefined' && __RELATE__) this.mindMarkers?.draw(r.d)
    const reset = !!replay !== !!this.reviewing || replay?.cut
    this.reviewing = !!replay
    if (reset) this.smoothedNormal = null
    if (camera.view?.enabled) camera.clearViewOffset()
    // On the penalty loop (#317) the rider is drawn skating it and the range sight gives way.
    const graded = this.race.ruleset.range === 2
    const lap = graded ? loopAt(r, r.penalty) : null
    const rider = lap ? onLoop(r, lap) : r
    const atMat = ['range', 'leaving'].includes(r.phase) && !lap
    // Replay's Shooter camera (#327) stands beside the mats of a graded range, so the rider shows
    // and the sight picture does not.
    const beside = atMat && graded && !!replay?.shooter
    const ranging = atMat && !beside,
      p = track(r.course, rider.d, r.line)
    const ski = player.root
    locate(ski, p, rider.x, r.lift + 0.025)
    if (lap) ski.rotateY(-lap.heading)
    const air = r.air,
      progress = air ? air.t / air.duration : 0,
      hang = Math.sin(progress * Math.PI)
    let slopeUp = null
    if (air || atMat) this.smoothedNormal = null
    if (beside) placeRival(ski, r, true)
    else if (!air && !ranging) {
      const hit = this.contact(rider.d, ski.position, props.ramps.get(r.ramp))
      if (hit) {
        const n = (hit.normal ?? hit.face.normal).clone().normalize()
        if (r.contact) {
          // Filter the normal over the last half-ski of travel. The contact
          // position still follows the mesh, even on a one-frame landing.
          const gap = r.d - this.lastContactD
          if (this.smoothedNormal && gap >= 0 && gap < 2)
            n.lerp(this.smoothedNormal, Math.exp(-gap / 0.39)).normalize()
          this.lastContactD = r.d
          this.smoothedNormal = n
        }
        ski.position.y = hit.point.y + 0.001 - (r.contact?.sink ?? 0) * n.y
        if (r.contact && !r.ramp) slopeUp = vec(0, 1, -p.grade).normalize().applyQuaternion(ski.quaternion)
        ski.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(up, n))
        slopeUp?.applyQuaternion(ski.quaternion.clone().invert())
      }
      // A podium step's height (#186); a race state has none.
      if (r.stand) ski.position.y += r.stand
    } else {
      ski.rotateX(flightPitch(air, -Math.atan(p.grade)))
    }
    // A stage may hide the player, beside the podium (#186).
    ski.visible = !ranging && !r.hidden
    phases?.lap('placement')
    const pose = player.pose(rider, poseClock(r), slopeUp)
    phases?.lap('pose')
    const target = sun.target.position
    target.copy(offset(p, r.x)).addScaledVector(vec(p.dx, 0, p.dz), 9)
    sun.position.copy(target).addScaledVector(sunVector, 80)
    const blocked =
      replay && !ranging ? frameRider(this, replay, p, ski.position, hang, standAt, trackAt) : null
    this.updateEnvironment(ski.position, r.d, t, ranging ? 0 : r.speed, ranging, 1, replay?.state, blocked)
    // The graded range's sight picture looks 50 m down the course (#318): the gates and crystals
    // standing between the mats and the bank step aside while it is up.
    const shooting = atMat && graded ? r.course.ranges[rangeIndex(r)] : null
    const clear = (d) => shooting == null || d < shooting || d > shooting + BANK_DISTANCE + 2
    for (const { d, g } of props.gates) {
      g.visible = d >= r.d && clear(d)
      if (blocked && Math.abs(d - r.d) < 16) {
        g.visible = !g.children.some((pole) => {
          const point = pole.getWorldPosition(vec())
          return blocked(point.x, point.z, 0.95)
        })
      }
    }
    for (const [i, { item, stone, g }] of props.gems.entries()) {
      // A crystal leaves the snow when the player collects it or, under shared crystals (#145, rules 2),
      // when another rider takes it first.
      const gone = replay ? r.collected & (1 << i) : item.collected || item.taken
      g.visible = !gone && item.d > r.d - 4 && clear(item.d)
      stone.rotation.y = t * 2.8
      stone.position.y = 1.47 + 0.16 * Math.sin(t * 4)
    }
    const actor = (source) => (replay ? r.actors.get(source) : source)
    for (const { bird: source, model, g } of props.birds) {
      const bird = actor(source)
      g.visible = !ranging && !!bird?.active
      if (!g.visible) continue
      const q = r.course.at(bird.d)
      locate(g, q, bird.x, bird.height)
      g.rotation.y += bird.heading
      model.pose(bird)
    }
    if (props.climber) props.climber.root.visible = false
    for (const { anchor, height, a: source } of props.cliffs) {
      const a = actor(source)
      anchor.visible = Math.abs(r.d - source.d) < 210
      if (!a?.active || ranging) continue
      const model = props.climber
      if (model.root.parent !== anchor) anchor.add(model.root)
      model.root.visible = true
      a.detail = a.d - r.d < 40
      poseClimber(model, height, a)
    }
    let shoulder = 0
    for (const { item: source, model, g, p: q, tracks } of props.animals) {
      const item = actor(source)
      g.visible = !ranging && !!item?.active && Math.abs(item.x) < 17 && r.d < item.d + 11
      if (g.visible) {
        if (model.root.parent !== g) {
          g.add(model.root)
          for (const leg of model.legs) leg.print = null
        }
        model.root.rotation.y = item.side === 1 ? 0 : Math.PI
        locate(g, q, item.x, snowHeight(r.course, q, item.x, item.d))
        const hit = this.contact(item.d, g.position)
        if (hit) g.position.y = hit.point.y
        const n = hit?.normal?.normalize() ?? hit?.face.normal ?? up
        const across = ((n.x * q.dz - n.z * q.dx) * item.side) / n.y
        const along = ((n.x * q.dx + n.z * q.dz) * item.side) / n.y
        item.detail = item.d - r.d < 32
        model.pose(item, (x, z) => x * across + z * along)
        tracks(this.renderer, n, item, reset)
        const dist = item.d - r.d
        // A gentle shoulder view keeps the animal visible beyond the skier.
        const ease = T.MathUtils.smoothstep
        if (!item.variant) shoulder = -item.side * ease(dist, 4, 19) * (1 - ease(dist, 27, 61))
      } else tracks(this.renderer)
    }
    const at = r.phase === 'range' ? r.next : r.next - 1
    // The graded range (#318): the stop being shot, the player's lane on it, and its stage.
    const sightStop = props.stops[at]?.graded && ranging ? props.stops[at] : null
    // Under rules 2's lanes at the 10 m range, each rider's bank shows its own hits while it shoots
    // or has just left (#264). The graded range lays its lanes out itself.
    const laned = !!props.stops[0]?.lanes,
      lanes = laned && this.rangeLanes(),
      playerLane = laned ? laneOf(lanes, r.x) : 0
    props.stops.forEach((stop, i) => {
      const { bank, targets, radius, lanes: banks } = stop
      const shown = atMat && i === at
      if (banks) banks.root.visible = shown
      bank.visible = shown && !banks
      if (!shown) return
      // The flags follow the range's wind (#314), as the live race reads it.
      if (stop.graded) {
        // Each lane shows the targets of the rider shooting there, or that shot there last; the
        // player's own lane shows its impacts too. In playback rivals come from the tape.
        const others = (replay ? (replay.state.rivals ?? []) : (this.rivals?.live ?? [])).filter(Boolean)
        const riders = [r, ...others]
          .filter((s) => s.targets && rangeIndex(s) === i)
          .map((s) => ({ x: s.rangeLane ?? s.x, targets: s.targets }))
        // A tape has its own wind while the player shoots (#327).
        const wind = r.scope?.wind ?? this.race.windOf?.(i) ?? 0
        stop.update(riders, r, wind, this.seconds, t, reset)
        return
      }
      if (banks) {
        const shooters = new Map([[playerLane, r.impacts?.map(Boolean) ?? []]])
        const rivals = (replay ? replay.state.rivals : this.rivals?.live) ?? []
        for (const s of rivals)
          if (s && !s.far && s.targets && shootingAt(s) === i) shooters.set(laneOf(lanes, s.x), s.targets)
        banks.show(lanes, shooters, { lane: playerLane, impacts: r.impacts })
        return
      }
      targets.forEach(({ hit, mark }, n) => {
        const impact = r.impacts[n]
        mark.visible = hit.visible = !!impact
        if (impact)
          mark.position.set(
            targetX(n) + toMetres(impact.dx * radius),
            BANK_HEIGHT + toMetres(impact.dy * radius),
            0.2,
          )
      })
    })
    const aspect = camera.aspect
    const calm = !!this.options?.reduceMotion
    let felt = null
    if (sightStop) {
      // At the rider's eye in its lane, prone or standing, looking at its plate, with the field of
      // view narrowed so the plate fills SIGHT_FILL of the width: the same share at every grade.
      const lane = sightStop.aimAt(r.rangeLane ?? r.x)
      const stage = STAGES[at]
      camera.position.set(lane.eye[stage].x, lane.eye[stage].y, lane.eye[stage].z)
      const target = sightStop.anchor.getWorldPosition(vec())
      camera.lookAt(target)
      const half =
        (sightStop.size.width * UNIT) / 2 / (camera.position.distanceTo(target) * sightFill(aspect))
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(half / aspect))
    } else if (ranging) {
      // Under lanes the camera stands in the player's lane and zooms onto its narrower bank.
      const zoom = laned ? RANGE_ZOOM : 1
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.max(0.27, 0.61 / aspect) * zoom))
      camera.position.copy(offset(p, playerLane, 1.71))
      camera.lookAt(camera.position.clone().add(vec(p.dx, 0, p.dz)))
    } else if (lap && !replay) {
      // The loop from behind it on the course side, the mats and the lanes beyond, panning with
      // the rider round it.
      const side = Math.sign(r.x) || 1
      camera.fov = aspect < 0.95 ? 65 : 50
      camera.position.copy(offset(r.course.at(r.d - LOOP.back - 7), side * (LOOP.out - 4.5), 2.8))
      camera.position.y = Math.max(camera.position.y, ski.position.y + 1.8)
      camera.lookAt(ski.position.clone().add(vec(0, 0.9, 0)))
    } else if (!replay) {
      const speed = clamp((r.speed - 12) / 27, 0, 1)
      const wide = aspect < 0.95
      camera.fov = (wide ? 65 : 50) + speed * 6.5 + r.boostFlash * 5 - hang * 3.3
      const behind = (wide ? 5.38 : 4.17) + speed * 0.27 + hang * 0.46
      const from = r.course.at(r.d - behind)
      if (r.line) from.y += r.line.height(r.d - behind)
      const turn = r.line ? r.line.offset(Math.max(r.line.enter, r.d - behind)) : 0
      const sway = hang * hang * 2.36 * (r.next === 1 ? -1 : 1) - pose.carve * 0.36
      const elevation = r.contact && !r.air && !r.ramp ? r.contact.camera : ski.position.y - p.y
      const steep = r.contact ? clamp(p.grade, 0, 0.9) : 0
      // Keep the chase camera on the longer snow profile. A landing can
      // settle the view, but the camera shouldn't squat on every mogul.
      const settle = r.impact ? r.landing * Math.sin(Math.PI * r.landing) : 0
      const h = 1.99 - steep * 0.18 + speed * 0.25 + elevation + hang * 0.65 - settle * 0.16
      const eye = offset(from, turn + r.x * 0.94 + sway + shoulder * 0.99, h + Math.abs(shoulder) * 0.16)
      // Keep a stable frame on takeoff while opening the view onto the landing.
      const focus = offset(
        p,
        r.x + 0.18 * pose.carve + shoulder * 0.19,
        1.23 + 0.43 * steep + elevation - hang * 0.386 - settle * 0.13,
      )
      const lead = track(r.course, r.d + 10, r.line && r.d + 10 < r.line.exit ? r.line : null)
      focus.x += (lead.x - p.x) * 0.053
      focus.z += (lead.z - p.z) * 0.053
      focus.y += (lead.y - p.y) * 0.053
      felt = this.felt().frame(r, t - (this.feelTime ?? t), { eye, focus, fov: camera.fov }, calm)
      camera.position.copy(felt.eye)
      camera.lookAt(felt.focus.x, felt.focus.y, felt.focus.z)
      camera.fov = felt.fov
      if (r.phase === 'count' && r.contact) {
        // Open on the actual skyline, then tilt down to the fall line.
        const intro = T.MathUtils.smoothstep(r.count, 0.18, 2.6)
        camera.fov += intro * 13
        camera.rotateX(intro * (Math.atan(p.grade) * 0.73 + 0.013))
      }
      camera.rotateZ(-pose.carve * 0.046 + hang * 0.026)
      if (!calm) camera.rotateY(felt.yaw).rotateX(felt.pitch).rotateZ(felt.roll)
    }
    if (!felt) this.feel?.reset()
    this.feelTime = t
    this.speedLines?.set(felt && !calm && r.phase === 'ski' ? speedLines(r) : 0)
    // Race cameras (#187) move the chase camera; replay keeps its own.
    if (!replay && !ranging && !lap) this.raceCamera?.apply(camera, r, p, ski.position, standAt)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    // The sight picture's own projection, without the hold, for rangePoint and rangeAim. Reduce
    // motion (#318): the rings hold still on the aim, so the view moves by the hold and the target
    // moves under them. Replay keeps the plain picture.
    if (sightStop)
      sightView(camera, this.rangeView, {
        anchor: sightStop.anchor,
        unit: UNIT,
        hold: replay ? null : this.sightHold,
        width: innerWidth,
        height: innerHeight,
      })
    this.venue?.update(camera)
    // In playback rivals come from the tape (#56), never from the live heat.
    if (this.rivals) {
      const live = replay ? (replay.state.rivals ?? []) : (this.stage?.rivals ?? this.rivals.live)
      const states = graded ? live.map((s) => (s && onLoop(s, loopAt(s, s.penalty))) || s) : live
      // A stage may ask for more posed riders than the profile draws: the podium's three (#186).
      const limits = this.quality.rivalLimits
      const posed = replay ? 0 : (this.stage?.posed ?? 0)
      this.rivals.update(r, camera, posed > limits.posed ? { ...limits, posed } : limits, states, reset, {
        places: riderPlaces(this.rivals.views, r, states, replay ? null : this.places?.(t)),
        // The rival the Shooter camera stands by is always drawn as a skier (#327).
        pair: replay?.pair ?? (replay?.shooter ? replay.following : null),
        ranging,
        height: this.renderer.domElement.height,
        t,
      })
    }
    // Spray and tracks for the player and the rivals drawn this frame, nearest first (#167).
    const riders = [
      {
        key: 'player',
        player: true,
        race: rider,
        pose,
        root: player.root,
        sides: player.sides,
        distance: 0,
        bump: replay ? null : this.heatPlayer?.bumped,
      },
    ]
    if (this.rivals) riders.push(...this.rivals.effects(!!replay))
    this.effects.update(riders, t, this.renderer, this.quality.spray, reset)
    this.sky.position.copy(camera.position)
    phases?.lap('placement')
    this.renderer.render(scene, camera)
    // Replay letters the skyline too: labels rank from the camera's cell alone,
    // so a frame shows the same names however a seek reached it (#294).
    if (ranging || air) this.skyline.hide()
    else this.skyline.draw(camera, this.conditions)
    phases?.lap('render')
    this.rangeBank = null
    if (sightStop) {
      this.rangeBank = { node: sightStop.anchor, unit: UNIT, height: 0, z: 0, camera: this.rangeView }
    } else if (ranging) {
      const stop = props.stops[r.phase === 'range' ? r.next : r.next - 1]
      // Under rules 2's lanes the aim is on the player's own bank, centred at its lane and scaled
      // by LANE_BANK (#264).
      const root = laned ? stop.lanes.root : stop.bank,
        scale = laned ? LANE_BANK : 1
      this.rangeBank = {
        node: root,
        across: laned ? playerLane : 0,
        unit: toMetres(1) * scale,
        height: BANK_HEIGHT,
        z: 0.17 * scale,
        camera,
      }
      this.discs = Array.from({ length: 5 }, (_, i) => {
        const project = (x) => root.localToWorld(vec(x, BANK_HEIGHT, 0.17 * scale)).project(camera)
        const x = laned ? laneTargetX(playerLane, i) : targetX(i)
        const a = project(x),
          b = project(x + toMetres(stop.radius) * scale)
        return {
          x: ((a.x + 1) * innerWidth) / 2,
          y: ((1 - a.y) * innerHeight) / 2,
          r: (Math.abs(b.x - a.x) * innerWidth) / 2,
        }
      })
    }
  }
}
