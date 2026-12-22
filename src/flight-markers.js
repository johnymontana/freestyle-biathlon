import * as T from 'three'
import { sunVector } from './atmosphere.js'
import { HUT, drifting, dressing, pileSpot, runAt, sockPose, stream } from './flight-dressing.js'
import { clamp } from './terrain.js'

// What stands and blows at the landing zones of flight rules 2 (#359): the windsock, wands, base
// buildings, painted number and loose snow. Everything solid at a site is one mesh, everything the
// wind moves another, then the paint, the snow and a pickup's skis: at most five draws a site, and
// none of them read by the flight. The colours carry their own light, so flat light leaves them.
export const RANGE = 650 // metres, as the rings
const FLAPS = 5, // pieces along a flag
  SOCK = { up: 5, long: 3.4, pieces: 10, sides: 10, mouth: 0.46, tail: 0.24 },
  WAND = 2.2,
  POLE = 6,
  SPECKS = 56,
  DEEP = 0.8 // metres a post goes on under the snow
const orange = 0xff4a0a,
  white = 0xf5f3ea,
  navy = 0x122944,
  bamboo = 0xc79a4b,
  wood = 0x9a6b3f

// Gathers coloured triangles into one geometry, shaded once by the sun.
function mesher() {
  const position = [],
    color = [],
    index = []
  const tint = new T.Color(),
    n = new T.Vector3()
  function add(geometry, paint, matrix) {
    if (matrix) geometry.applyMatrix4(matrix)
    const { position: p, normal } = geometry.attributes
    const from = position.length / 3
    tint.set(paint)
    for (let i = 0; i < p.count; i++) {
      n.fromBufferAttribute(normal, i)
      const light = 0.62 + 0.42 * Math.max(0, n.dot(sunVector)) + 0.06 * n.y
      position.push(p.getX(i), p.getY(i), p.getZ(i))
      color.push(tint.r * light, tint.g * light, tint.b * light)
    }
    const { index: own } = geometry
    for (let i = 0; i < (own?.count ?? p.count); i++) index.push(from + (own ? own.getX(i) : i))
    geometry.dispose()
  }
  // A box standing on (x, y, z), turned `turn` about it.
  function box(x, y, z, w, h, d, paint, turn = 0, tip = 0) {
    const matrix = new T.Matrix4().makeRotationY(-turn).setPosition(x, y, z)
    add(new T.BoxGeometry(w, h, d).rotateX(tip).translate(0, h / 2, 0), paint, matrix)
  }
  function post(x, y, z, h, r, paint, sides = 6) {
    add(new T.CylinderGeometry(r, r, h, sides).translate(x, y + h / 2, z), paint)
  }
  function build(name) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3))
    geometry.setIndex(index)
    const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ vertexColors: true, fog: false }))
    mesh.name = name
    return mesh
  }
  return { add, box, post, build }
}

// The parked aircraft at the base: the flying model's parts in one mesh, with its rotors still.
function silhouette(add, model, place) {
  model.updateMatrixWorld(true)
  const home = model.matrixWorld.clone().invert()
  model.traverse((part) => {
    const { material, geometry, name } = part
    if (!part.isMesh || !geometry.attributes.normal || /Disc$|^Group|^Seats/.test(name)) return
    const { index, attributes } = geometry
    const flat = new T.BufferGeometry()
    for (const key of ['position', 'normal']) {
      const from = attributes[key],
        to = new Float32Array(3 * from.count)
      for (let i = 0; i < from.count; i++) to.set([from.getX(i), from.getY(i), from.getZ(i)], 3 * i)
      flat.setAttribute(key, new T.BufferAttribute(to, 3))
    }
    if (index) flat.setIndex(index.clone())
    const { color } = attributes
    const base = material.map ? new T.Color(0x10202f) : material.color.clone()
    if (!color) return add(flat, base, place.clone().multiply(home).multiply(part.matrixWorld))
    add(flat, base, place.clone().multiply(home).multiply(part.matrixWorld), color)
  })
}

// Everything that stands still at a site, about its centre.
function furniture(site, plan, at, model) {
  const { box, post, add, build } = mesher()
  const stand = (p, h, r, paint, sides) => {
    const { x, y, z } = at(p)
    post(x, y - DEEP, z, h + DEEP, r, paint, sides)
    return { x, y, z }
  }
  if (plan.sock) {
    const { x, y, z } = stand(plan.sock, SOCK.up, 0.07, white, 8)
    for (let k = 1; k < 4; k += 2) post(x, y + k * 1.2, z, 1.2, 0.085, orange, 8)
  }
  for (const p of plan.wands) stand(p, WAND, 0.035, bamboo)
  for (const p of plan.poles) {
    const { x, y, z } = stand(p, POLE, 0.07, orange)
    for (const h of [1, 3]) post(x, y + h, z, 1, 0.085, white)
  }
  for (const p of plan.posts) {
    const { x, y, z } = stand(p, 0.5, 0.09, orange)
    post(x, y + 0.35, z, 0.16, 0.14, 0x59c8ff)
  }
  if (plan.hut) {
    const turn = site.heading
    const { x, y, z } = at(plan.hut)
    const s = Math.sin(turn),
      c = Math.cos(turn)
    // A box u metres toward the far side and v to the right of the hut's middle, up from its floor.
    const part = (u, v, up, w, h, d, paint, tip) =>
      box(x + u * s + v * c, y + up, z - u * c + v * s, w, h, d, paint, turn, tip)
    part(0, 0, -DEEP, HUT.long, 2.6 + DEEP, HUT.deep, 0x7b2f22)
    // A steep roof, snow on both sides, over gables that end under it, and the door facing the pad.
    for (const side of [-1, 1]) part(side * 1.15, 0, 3.36, HUT.long + 0.7, 0.34, 3.1, white, -side * 0.68)
    const gable = new T.CylinderGeometry(1, 1, HUT.long, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2)
    // On the walls, as wide as they are, and 1.6 m to the ridge.
    gable.scale(1, 1.6 / 1.5, HUT.deep / Math.sqrt(3)).translate(0, 2.6 + 1.6 / 3, 0)
    add(gable, 0x7b2f22, new T.Matrix4().makeRotationY(-turn).setPosition(x, y, z))
    part(-2.03, 0.9, 0, 1, 2.1, 0.08, 0x2b1a12)
    part(-2.03, -1.2, 1, 1.3, 0.9, 0.08, 0xffd27a)
    part(0.9, -2, 3.2, 0.5, 1.9, 0.5, 0x4b4f57)
  }
  if (plan.drums) {
    const { x, y, z } = at(plan.drums)
    for (const [dx, dz, paint] of [
      [0, 0, 0xc4121f],
      [0.75, 0.1, 0xc4121f],
      [0.3, 0.72, 0x1d5fa8],
      [-0.55, 0.62, 0xc4121f],
    ]) {
      post(x + dx, y, z + dz, 0.9, 0.31, paint, 10)
      post(x + dx, y + 0.88, z + dz, 0.05, 0.33, white, 10)
    }
  }
  if (plan.parked && model) {
    const p = at(plan.parked)
    const place = new T.Matrix4().makeRotationY(-(site.heading - 0.6)).setPosition(p.x, p.y, p.z)
    silhouette(tinted(add), model, place)
  }
  return build('PadFurniture')
}

// Repaints what `add` has just laid down by the model's own vertex colours.
function tinted(add) {
  return (geometry, paint, matrix, color) => {
    if (!color) return add(geometry, paint, matrix)
    // One tone for the whole part would lose the livery, so split it by colour.
    const groups = new Map()
    const { index } = geometry
    const count = index?.count ?? geometry.attributes.position.count
    const tone = new T.Color()
    for (let i = 0; i < count; i += 3) {
      const face = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k))
      const [v] = face
      tone.setRGB(color.getX(v), color.getY(v), color.getZ(v)).multiply(paint)
      const key = [tone.r, tone.g, tone.b].map((t) => Math.round(24 * t)).join()
      if (!groups.has(key)) groups.set(key, { tone: tone.clone(), faces: [] })
      groups.get(key).faces.push(...face)
    }
    for (const { tone, faces } of groups.values()) {
      const own = [...new Set(faces)]
      const to = new Map(own.map((v, i) => [v, i]))
      const piece = new T.BufferGeometry()
      for (const key of ['position', 'normal']) {
        const from = geometry.attributes[key]
        const values = own.flatMap((v) => [from.getX(v), from.getY(v), from.getZ(v)])
        piece.setAttribute(key, new T.Float32BufferAttribute(values, 3))
      }
      piece.setIndex(faces.map((v) => to.get(v)))
      add(piece, tone, matrix)
    }
    geometry.dispose()
  }
}

// Skis stood in the snow and packs at their foot.
function pile() {
  const { box, build } = mesher()
  const pairs = [0x1377c9, 0xe6a700, 0x1f9d6b, 0xe2572b]
  pairs.forEach((paint, k) => {
    const x = 0.34 * (k - 1.5)
    for (const dx of [-0.06, 0.06])
      box(x + dx, -0.2, 0.05 * k, 0.1, 1.95, 0.03, paint, 0.1 * (k - 1.5), 0.05 * dx)
  })
  box(-0.4, 0, -0.6, 0.42, 0.55, 0.3, 0xc4121f, 0.4)
  box(0.15, 0, -0.75, 0.42, 0.5, 0.3, 0x26323f, -0.3)
  box(0.7, 0, -0.55, 0.42, 0.55, 0.3, 0x1d5fa8, 0.9)
  return build('SkiPile')
}

// The sock and every flag at a site, reshaped to the wind each frame.
function cloth(plan, at) {
  const flags = [
    ...plan.wands.map((p) => ({ ...at(p), up: WAND, long: 0.95, wide: 0.6, paint: orange })),
    ...plan.poles.map((p) => ({ ...at(p), up: POLE, long: 1.7, wide: 1, paint: orange })),
  ]
  const { pieces, sides } = SOCK
  const color = [],
    index = []
  const tint = new T.Color()
  const paint = (hex, light = 1) => {
    tint.set(hex).multiplyScalar(light)
    color.push(tint.r, tint.g, tint.b)
  }
  for (const f of flags) {
    const from = color.length / 3
    for (let i = 0; i <= FLAPS; i++) {
      paint(f.paint)
      paint(f.paint, 0.8)
      if (i < FLAPS) {
        const k = from + 2 * i
        index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
      }
    }
  }
  const start = color.length / 3
  // Each band has its own rings, so the stripes keep hard edges.
  if (plan.sock)
    for (let i = 0; i < pieces; i++)
      for (let end = 0; end < 2; end++)
        for (let j = 0; j < sides; j++) {
          paint(i % 4 < 2 ? orange : white, 0.82 + 0.18 * Math.sin((2 * Math.PI * j) / sides))
          if (end) continue
          const k = start + 2 * sides * i + j,
            next = start + 2 * sides * i + ((j + 1) % sides)
          index.push(k, next, k + sides, next, next + sides, k + sides)
        }
  const position = new T.Float32BufferAttribute(new Float32Array(color.length), 3)
  position.setUsage(T.DynamicDrawUsage)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geometry.setIndex(index)
  const mesh = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }),
  )
  mesh.name = 'PadCloth'
  mesh.frustumCulled = false

  // `gusty` is 0 with reduced motion, which holds the cloth still in the wind it shows.
  function blow(wind, clock, gusty, rest) {
    const { dir, fill } = sockPose(wind, rest)
    const lively = gusty * fill
    let k = 0
    flags.forEach(({ x, y, z, up, long, wide }, f) => {
      const line = stream(Math.min(1, 0.25 + fill), FLAPS)
      line.forEach(([o, d], i) => {
        const s = i / FLAPS
        const a = dir + 0.28 * lively * s * Math.sin(clock * 9 - 5 * s + f * 1.7)
        const px = x + Math.sin(a) * o * long,
          pz = z - Math.cos(a) * o * long
        position.setXYZ(k++, px, y + up - 0.04 - d * long, pz)
        position.setXYZ(k++, px, y + up - 0.04 - d * long - wide * (1 - 0.35 * s), pz)
      })
    })
    if (!plan.sock) return void (position.needsUpdate = true)
    const root = at(plan.sock)
    const line = stream(fill, pieces)
    for (let i = 0; i < pieces; i++)
      for (let end = 0; end < 2; end++) {
        const s = (i + end) / pieces
        // The tail swings up to 4° either side in the gusts and the mouth stays on the wind.
        const a = dir + 0.07 * lively * s * Math.sin(clock * 6.5 - 3 * s)
        const [o, d] = line[i + end]
        const [o0, d0] = line[Math.max(0, i + end - 1)],
          [o1, d1] = line[Math.min(pieces, i + end + 1)]
        const steep = Math.atan2(d1 - d0, o1 - o0)
        const r = (SOCK.mouth + (SOCK.tail - SOCK.mouth) * s) * (i + end ? 0.6 + 0.4 * fill : 1)
        for (let j = 0; j < sides; j++) {
          const t = (2 * Math.PI * j) / sides
          const across = r * Math.cos(t),
            up = r * Math.sin(t) * Math.cos(steep),
            along = SOCK.long * o + r * Math.sin(t) * Math.sin(steep)
          position.setXYZ(
            k++,
            root.x + Math.sin(a) * along + Math.cos(a) * across,
            root.y + SOCK.up - 0.1 - SOCK.long * d + up,
            root.z - Math.cos(a) * along + Math.sin(a) * across,
          )
        }
      }
    position.needsUpdate = true
  }
  return { mesh, blow }
}

// Strokes of a seven-bar digit on a 1 × 2 field, as [x, y, x, y]: top, sides, middle and foot.
const BARS = [
  [0, 2, 1, 2],
  [1, 2, 1, 1],
  [1, 1, 1, 0],
  [0, 0, 1, 0],
  [0, 0, 0, 1],
  [0, 1, 0, 2],
  [0, 1, 1, 1],
]
const DIGITS = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111]

// The paint inside a ring as strokes [u, v, u, v, width, colour]: the run number, upright as it is
// approached, and a chevron on the approach side pointing at it.
export function strokes(plan, run) {
  const { role } = plan
  const small = plan.kind === 'toe-in'
  const k = small ? 0.5 : plan.ring / 12
  const out = []
  if (run !== null) {
    // Clear of the group that waits on the left at a pickup.
    const left = small ? -3.2 : (role === 'pickup' ? -1.4 : -2.6) * k,
      size = 2.1 * k
    String(run)
      .padStart(2, '0')
      .split('')
      .forEach((n, i) =>
        BARS.forEach(([x0, y0, x1, y1], bar) => {
          if (!((DIGITS[n] >> bar) & 1)) return
          const at = (x, y) => [(y - 1) * size, left + (i * 1.5 + x) * size]
          out.push([...at(x0, y0), ...at(x1, y1), 0.6 * k, navy])
        }),
      )
  }
  const [tip, mid] = small ? [0.8, 2.6] : [-4.6 * k, 0]
  const arm = small ? 1.4 : 2 * k
  for (const side of [-1, 1]) out.push([tip, mid, tip - arm, mid + side * arm, 0.8 * k, orange])
  return out
}

function paint(plan, run, heading) {
  const color = [],
    flat = []
  const s = Math.sin(heading),
    c = Math.cos(heading)
  const tint = new T.Color()
  for (const [u0, v0, u1, v1, width, hex] of strokes(plan, run)) {
    const long = Math.hypot(u1 - u0, v1 - v0)
    const du = ((u1 - u0) / long) * (width / 2),
      dv = ((v1 - v0) / long) * (width / 2)
    // Square ends, so strokes join at their corners.
    const corner = (u, v, along, side) => [u + along * du - side * dv, v + along * dv + side * du]
    const [a, b, e, f] = [
      corner(u0, v0, -1, -1),
      corner(u0, v0, -1, 1),
      corner(u1, v1, 1, -1),
      corner(u1, v1, 1, 1),
    ]
    tint.set(hex)
    for (const [u, v] of [a, e, b, b, e, f]) {
      flat.push(u * s + v * c, 0, -u * c + v * s)
      color.push(tint.r, tint.g, tint.b)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(flat, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  return geometry
}

// The base's planks under its ring and H.
const PLANK = 1
function deck(ring, heading) {
  // The planks' ends are under the ring's white border.
  const half = ring - 0.2
  const { add, build } = mesher()
  for (let i = 0; i < 2 * half; i += PLANK) {
    const at = i - half + PLANK / 2
    const long = 2 * Math.sqrt(Math.max(1, half * half - at * at))
    const plank = new T.PlaneGeometry(PLANK - 0.05, long, 1, 4).rotateX(-Math.PI / 2).translate(at, 0, 0)
    const shade = 0.82 + 0.3 * ((i * 0.618) % 1)
    add(plank, new T.Color(wood).multiplyScalar(shade), new T.Matrix4().makeRotationY(-heading))
  }
  const mesh = build('PadDeck')
  Object.assign(mesh.material, { polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -1 })
  return mesh
}

const driftVertex = `
attribute vec3 seed;
uniform float travel,reach,strength;
uniform vec2 along,slope;
varying vec2 vUv;
varying float vAlpha;
void main(){
  float a=2.*fract(seed.x+travel*(.75+.5*seed.z))-1.;
  vec2 across=vec2(-along.y,along.x);
  float side=2.*seed.y-1.+.05*sin(9.*a+20.*seed.z);
  vec2 centre=reach*(along*a+across*side);
  vec2 p=centre+along*(uv.x-.5)*(2.5+4.*seed.z)+across*(uv.y-.5)*(.35+.5*seed.z);
  vUv=uv;
  vAlpha=strength*(1.-smoothstep(.65,1.,length(centre)/reach));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,.14+dot(p,slope),p.y,1.);
}`
const driftFragment = `
varying vec2 vUv;
varying float vAlpha;
void main(){
  float a=.75*vAlpha*sin(3.14159*vUv.x)*sin(3.14159*vUv.y);
  if(a<.01)discard;
  gl_FragColor=vec4(.4,.53,.76,a);
  #include <colorspace_fragment>
}`

// Loose snow streaming over the pad's own surface, no further out than it stays level.
function drift(zone, plan) {
  const plane = new T.PlaneGeometry(1, 1)
  const geometry = new T.InstancedBufferGeometry().copy(plane)
  plane.dispose()
  const seed = new Float32Array(SPECKS * 3)
  for (let i = 0; i < SPECKS; i++)
    for (let k = 0; k < 3; k++) seed[3 * i + k] = ((i + 1) * [0.618034, 0.754878, 0.569841][k]) % 1
  geometry.setAttribute('seed', new T.InstancedBufferAttribute(seed, 3))
  geometry.instanceCount = SPECKS
  const { shape, slope = 0, fall } = zone ?? {}
  const steep = Math.tan((slope * Math.PI) / 180)
  const uniforms = {
    travel: { value: 0 },
    strength: { value: 0 },
    reach: { value: shape ? (shape.r ?? Math.min(shape.a, shape.b)) : plan.ring + 6 },
    along: { value: new T.Vector2(1, 0) },
    slope: { value: new T.Vector2(-steep * (fall?.x ?? 0), -steep * (fall?.z ?? 0)) },
  }
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: driftVertex,
      fragmentShader: driftFragment,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  mesh.name = 'PadDrift'
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  return mesh
}

// Dresses each site as the aircraft first comes near it, and the base, whose parked aircraft takes
// longest, before the flight starts. `park` gives the drawn surface, for the
// paint to lie on; everything that stands takes the physical one.
export function createMarkers(scene, ground, air, park) {
  const model = scene.getObjectByName('SkiBasket')?.parent
  const sites = new Map()
  let clock = null

  function dress(site) {
    const root = new T.Group()
    root.name = 'Dressing ' + site.id
    const y = ground.height(site.x, site.z)
    root.position.set(site.x, y, site.z)
    const plan = dressing(site, ground)
    const at = (p) => ({ x: p.x - site.x, y: ground.height(p.x, p.z) - y, z: p.z - site.z })
    const solid = furniture(site, plan, at, model)
    const moving = cloth(plan, at)
    const marks = new T.Mesh(
      new T.BufferGeometry(),
      new T.MeshBasicMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        fog: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -4,
      }),
    )
    marks.name = 'PadPaint'
    const snow = drift(ground.zone?.(site), plan)
    root.add(solid, moving.mesh, marks, snow)
    const planks = plan.deck ? deck(plan.ring, site.heading) : null
    const skis = site.role === 'pickup' ? pile() : null
    if (planks) root.add(planks)
    if (skis) root.add(skis)
    scene.add(root)
    return { site, root, plan, moving, marks, snow, skis, planks, run: undefined, revision: undefined }
  }

  function lay(d, mesh, up) {
    const { position } = mesh.geometry.attributes
    const { site, root } = d
    for (let i = 0; i < position.count; i++) {
      const y = park.height(site.x + position.getX(i), site.z + position.getZ(i))
      position.setY(i, y - root.position.y + up)
    }
    position.needsUpdate = true
    mesh.geometry.computeBoundingSphere()
  }

  for (const site of ground.sites) {
    if (site.role !== 'base') continue
    const d = dress(site)
    d.root.visible = false
    sites.set(site, d)
  }

  return {
    update(flight) {
      const dt = clock === null ? 0 : clamp(flight.clock - clock, 0, 0.5)
      clock = flight.clock
      for (const site of ground.sites) {
        const near = Math.hypot(site.x - flight.x, site.z - flight.z) < RANGE
        let d = sites.get(site)
        if (d) d.root.visible = near
        if (!near) continue
        if (!d) sites.set(site, (d = dress(site)))
        const { moving, marks, snow, skis, planks, plan } = d
        const run = runAt(site, flight.objective)
        if (run !== d.run || d.revision !== park.revision) {
          if (run !== d.run) {
            marks.geometry.dispose()
            marks.geometry = paint(plan, run, site.heading)
          }
          lay(d, marks, 0.07)
          if (planks) lay(d, planks, 0.015)
          d.run = run
          d.revision = park.revision
        }
        const wind = air.surface(site, flight.clock)
        const gusty = flight.reduceMotion ? 0 : 0.35 + wind.gustiness
        moving.blow(wind, flight.clock, gusty, site.heading)
        const u = snow.material.uniforms
        u.strength.value = drifting(wind.speed)
        snow.visible = u.strength.value > 0.02
        if (snow.visible) {
          u.along.value.set(wind.wx / wind.speed, wind.wz / wind.speed)
          if (!flight.reduceMotion)
            u.travel.value = (u.travel.value + (dt * 1.4 * wind.speed) / (2 * u.reach.value)) % 1000
        }
        if (skis) {
          const p = pileSpot(site, flight)
          skis.position.set(p.x - site.x, ground.height(p.x, p.z) - d.root.position.y, p.z - site.z)
          skis.rotation.y = -site.heading
        }
      }
    },
    dispose() {
      for (const { root } of sites.values()) {
        root.removeFromParent()
        for (const mesh of root.children) {
          mesh.geometry.dispose()
          mesh.material.dispose()
        }
      }
      sites.clear()
    },
  }
}
