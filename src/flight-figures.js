import * as T from 'three'
import { party, clearOf, huddle, strideOf } from './flight-group.js'
import { gradeFor, legGrade } from './flight-grades.js'
import { stakeOpacity, stakeSpot } from './flight-whiteout.js'
import { still } from './motion.js'
import { wear } from './outfit.js'
import { skier } from './rider.js'
import { SLOTS, slotReference } from './tailoring.js'

// Draws the pilot and the group of flight-group.js (#352) with the skier's lowest detail level.
// Each pose is baked once into plain geometry, so nothing is skinned while flying: one draw for
// everyone in the cabin and one for everyone outside with their skis. The cockpit and downward
// views show no one aboard.
const SEATS = 3, // on the rear bench; the rest of a larger group is drawn only outside
  MOST = 6,
  SKIS = MOST, // the member slot of the skis on the snow
  FLOOR = 0.62, // the cabin floor over the skids
  RANGE = 900, // metres
  LOW = 6 // metres up below which those outside keep clear of the aircraft

// Jacket, trousers, trim, headwear and skis, as src/tailoring.js SLOTS, and the parts worn.
const guide = [['#c4121f', '#15181d', '#f4f6f8', '#c4121f', '#111111'], 'helmet', 'daypack']
const pilot = [['#1d3f63', '#1c2632', '#9fb6c9', '#e8edf2', '#111111'], 'helmet', 'none']
const guests = [
  [['#1377c9', '#26323f', '#ffffff', '#0b2b4a', '#111111'], 'beanie', 'none'],
  [['#e6a700', '#1d2b3a', '#ffffff', '#26323f', '#111111'], 'helmet', 'none'],
  [['#1f9d6b', '#30261f', '#ffffff', '#e8e2d2', '#111111'], 'bobble', 'none'],
  [['#7a3fa8', '#1b2430', '#ffffff', '#f2f2f2', '#111111'], 'cap', 'none'],
  [['#e2572b', '#20303f', '#ffffff', '#1d2b3a', '#111111'], 'headband', 'none'],
]

// The rider's triangles without the skis, poles and rifle, which ride in the basket.
function clothed(mesh) {
  const { position, skinIndex, skinWeight, color } = mesh.geometry.attributes
  const { index } = mesh.geometry
  const { bones } = mesh.skeleton
  const keep = []
  const drop = (v) => {
    let k = 0
    for (let j = 1; j < 4; j++) if (skinWeight.getComponent(v, j) > skinWeight.getComponent(v, k)) k = j
    const { name } = bones[skinIndex.getComponent(v, k)]
    const y = position.getY(v),
      z = position.getZ(v)
    if (name === 'Rifle') return true
    if (name.startsWith('Grip')) return z > 0.06 || y < 0.98
    return name.startsWith('Boot') && (y < 0.055 || Math.abs(z) > 0.2 || color.getW(v) < 0.6)
  }
  for (let i = 0; i < index.count; i += 3) {
    const face = [0, 1, 2].map((k) => index.getX(i + k))
    if (!face.some(drop)) keep.push(...face)
  }
  return keep
}

// One figure's faces in each of `poses`, posed from the soles, with its colours painted in.
function bake(rider, mesh, [palette, headwear, pack], poses) {
  wear(rider.root, { build: 'standard', headwear, pack })
  const faces = clothed(mesh)
  const from = [...new Set(faces)]
  const to = new Map(from.map((v, i) => [v, i]))
  const paint = palette.map((c) => new T.Color(c))
  const { color } = mesh.geometry.attributes
  const colors = []
  for (const v of from) {
    const c = new T.Color(color.getX(v), color.getY(v), color.getZ(v))
    const slot = Math.round(color.getW(v) * 8)
    if (slot < SLOTS.length) {
      const shade = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / slotReference[slot]
      c.copy(paint[slot]).multiplyScalar(Math.min(shade, 2))
    }
    colors.push(c.r, c.g, c.b)
  }
  const point = new T.Vector3()
  const positions = poses.map((kind) => {
    rider.set(still(kind))
    rider.root.updateMatrixWorld(true)
    mesh.skeleton.update()
    return from.flatMap((v) => mesh.getVertexPosition(v, point).applyMatrix4(mesh.matrixWorld).toArray())
  })
  return { index: faces.map((v) => to.get(v)), colors, positions }
}

// Joins figures into one geometry. `spans` is each one's run of the index.
function join(figures) {
  const out = { position: [], crouch: [], color: [], member: [] },
    index = [],
    spans = []
  for (const { index: faces, colors, positions, member = 0 } of figures) {
    const start = out.member.length
    spans.push([index.length, faces.length])
    for (const i of faces) index.push(i + start)
    const [first, second = first] = positions
    for (const v of first) out.position.push(v)
    for (const v of second) out.crouch.push(v)
    for (const v of colors) out.color.push(v)
    for (let i = 0; i < first.length; i += 3) out.member.push(member)
  }
  const geometry = new T.BufferGeometry()
  for (const [name, values] of Object.entries(out))
    geometry.setAttribute(name, new T.Float32BufferAttribute(values, name === 'member' ? 1 : 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return { geometry, spans }
}

// The skis in the basket: its boards and bindings, apart from the rack.
function boards(basket) {
  const { position, color } = basket.geometry.attributes
  const { index } = basket.geometry
  const rack = [],
    skis = []
  const ski = (v) => position.getX(v) > 1.035 && position.getX(v) < 1.345 && position.getY(v) > 0.799
  for (let i = 0; i < index.count; i += 3) {
    const face = [0, 1, 2].map((k) => index.getX(i + k))
    ;(face.every(ski) ? skis : rack).push(...face)
  }
  const from = [...new Set(skis)]
  const to = new Map(from.map((v, i) => [v, i]))
  return {
    rack: rack.length,
    // The rack first, so the draw range can leave the skis out.
    index: new T.BufferAttribute(new Uint16Array([...rack, ...skis]), 1),
    laid: {
      member: SKIS,
      index: skis.map((v) => to.get(v)),
      colors: from.flatMap((v) => [color.getX(v), color.getY(v), color.getZ(v)]),
      // Side by side on the snow, about the middle of the bundle.
      positions: [
        from.flatMap((v) => [position.getX(v) - 1.19, position.getY(v) - 0.8, position.getZ(v) - 0.7]),
      ],
    },
  }
}

// Each member's place, turn and crouch, and jackets that flutter in the rotor wash.
function outside(uniforms) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, transparent: true })
  material.customProgramCacheKey = () => 'flight-group'
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader =
      `attribute vec3 crouch;attribute float member;
uniform vec4 spot[${MOST + 1}];uniform float stride[${MOST + 1}];uniform float wash,beat;
vec3 turned(vec3 p,float a){float s=sin(a),c=cos(a);return vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);}
` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `int who=int(member+.5);vec4 place=spot[who];
vec3 objectNormal=turned(normal,place.w);`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed=mix(position,crouch,stride[who]);
if(who<${SKIS})transformed+=normal*wash*.02*smoothstep(.3,.6,transformed.y)*sin(beat+transformed.y*23.+transformed.x*17.+member*2.);
transformed=turned(transformed,place.w)+place.xyz;`,
        )
  }
  return material
}

// `views` says who may be seen aboard, `figure` is a skier scene of its own and `order` draws over
// the snow cloud's veil.
export function createFigures(scene, ground, park, views, figure, order) {
  const model = scene.getObjectByName('SkiBasket').parent
  const rider = skier(null, figure, 2)
  const mesh = rider.root.getObjectByName('Level2')
  const basket = model.getObjectByName('SkiBasket')
  const { rack, index, laid } = boards(basket)
  basket.geometry.setIndex(index)

  const cabin = join([
    bake(rider, mesh, pilot, ['pilot']),
    ...[guests[1], guests[0], guide].map((look) => bake(rider, mesh, look, ['seated'])),
  ])
  // The pilot, then the bench in the reverse of the order they leave: the guide by the door.
  const seats = [
    [0, -0.5],
    [0.46, 0.68],
    [0, 0.68],
    [-0.46, 0.68],
  ]
  const at = cabin.geometry.attributes.position
  cabin.spans.forEach(([start, count], k) => {
    const own = new Set(cabin.geometry.index.array.slice(start, start + count))
    for (const v of own) at.setXYZ(v, at.getX(v) + seats[k][0], at.getY(v) + FLOOR, at.getZ(v) + seats[k][1])
  })
  const aboard = new T.Mesh(
    cabin.geometry,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
  )
  aboard.name = 'GroupAboard'
  // The model shows and hides its own children by view.
  const seated = new T.Group()
  seated.name = 'Seats'
  seated.add(aboard)
  model.add(seated)

  const uniforms = {
    spot: { value: Array.from({ length: MOST + 1 }, () => new T.Vector4()) },
    stride: { value: new Float32Array(MOST + 1) },
    wash: { value: 0 },
    beat: { value: 0 },
  }
  const people = join([
    laid,
    ...[guide, ...guests].map((look, member) => ({
      member,
      ...bake(rider, mesh, look, ['huddle', 'crouched']),
    })),
  ])
  const group = new T.Mesh(people.geometry, outside(uniforms))
  group.name = 'GroupOutside'
  group.frustumCulled = false
  scene.add(group)
  rider.root.traverse((o) => o.material?.dispose())

  const waiting = new Map()
  const pickups = ground.sites.filter((s) => s.role === 'pickup')
  // Another group waits at every other pickup, so flying to one has something to land by.
  function there(flight) {
    const own = flight.huddle
    const far = (s) => Math.hypot(s.x - flight.x, s.z - flight.z) > RANGE
    if (own && !far(own.site)) return own
    const near = pickups.find((s) => !far(s))
    if (!near) return
    if (!waiting.has(near)) {
      const n = party(gradeFor(near.id).guests)
      waiting.set(near, { ...huddle(near, near, n, stakeSpot(near)), out: 1 })
    }
    return waiting.get(near)
  }

  // The first `count` spans of a joined geometry are drawn, in the order they were joined.
  function draw(mesh, spans, count) {
    const [start, length] = spans[count - 1] ?? [0, 0]
    mesh.geometry.setDrawRange(0, start + length)
    mesh.visible = count > 0
  }

  return {
    update(flight) {
      const { unloading, objective } = flight
      const n = Math.min(MOST, party(legGrade(objective).guests))
      // A new objective flies with everyone aboard, as its load does.
      const gone = unloading?.objective === objective ? (flight.huddle?.out ?? 0) : 0
      let bench = 0
      for (let k = 0; k < n; k++) if (!strideOf(k, n, gone)) bench++
      draw(aboard, cabin.spans, 1 + Math.min(SEATS, bench))
      aboard.visible = views.view === 'chase'
      basket.geometry.setDrawRange(0, gone ? rack : Infinity)

      const at = flight.striking ? null : there(flight)
      group.visible = !!at?.out
      if (!group.visible) return
      const { spots, door, out } = at
      const count = Math.min(MOST, spots.length)
      const origin = spots[0]
      group.position.set(origin.x, park.height(origin.x, origin.z), origin.z)
      const place = (k, p) =>
        uniforms.spot.value[k].set(
          p.x - origin.x,
          park.height(p.x, p.z) - group.position.y,
          p.z - origin.z,
          p.yaw,
        )
      const low = flight.height < LOW
      let shown = 0
      for (let k = 0; k < count; k++) {
        const t = strideOf(k, count, out)
        if (t > 0) shown++
        const s = spots[k]
        // Out of the door, bent low, then down on their knees.
        const p =
          t < 1 ? { x: T.MathUtils.lerp(door.x, s.x, t), z: T.MathUtils.lerp(door.z, s.z, t), yaw: s.yaw } : s
        uniforms.stride.value[k] = t < 1 ? 1 - T.MathUtils.smoothstep(t, 0.8, 1) : 0
        if (t < 1) p.yaw = Math.atan2(s.x - door.x, door.z - s.z)
        place(k, low && t === 1 ? clearOf(flight, p) : p)
      }
      const last = spots[count - 1]
      // The skis lie behind the last of them.
      const beside = {
        x: last.x - 1.1 * Math.sin(last.yaw),
        z: last.z + 1.1 * Math.cos(last.yaw),
        yaw: last.yaw + Math.PI / 2,
      }
      place(SKIS, low ? clearOf(flight, beside) : beside)
      draw(group, people.spans, 1 + shown)
      const near = Math.hypot(origin.x - flight.x, origin.z - flight.z) < 25 ? 1 : 0
      uniforms.wash.value = flight.reduceMotion
        ? 0
        : near * flight.power * Math.max(0, 1 - flight.height / 20)
      uniforms.beat.value = (flight.clock * 31) % (2 * Math.PI)
      // Through the snow cloud they show like the stake, over the veil.
      group.renderOrder = flight.cloud > 0.05 ? order : 0
      group.material.opacity = stakeOpacity(flight.cloud)
    },
    dispose() {
      for (const mesh of [group, aboard]) {
        mesh.removeFromParent()
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    },
  }
}
