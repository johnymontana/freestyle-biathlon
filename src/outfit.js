import * as T from 'three'
import { BODY_BONES, figure } from './tailoring.js'

// Rider outlines (#165): a build, headwear and a pack per persona (docs/cast). The skier GLB
// holds every piece of headwear and every pack as a part, a skinned mesh named Base-part beside
// the base mesh of its material. wardrobe() folds each base and its parts into one geometry
// once per model; wear() gives a rider a view of it that indexes only the parts it wears, so a
// rider draws no more calls than the default outfit, and no more triangles up close.
export const STYLES = {
  build: { lean: -0.8, standard: 0, broad: 1 },
  headwear: {
    helmet: ['helmet'],
    beanie: ['beanie'],
    bobble: ['beanie', 'bobble'],
    cap: ['cap'],
    headband: ['headband'],
  },
  pack: { none: [], hip: ['hip'], vest: ['vest'], daypack: ['daypack'] },
}
// The outline of the model as exported, and the player's.
export const PLAIN = Object.freeze({ build: 'standard', headwear: 'helmet', pack: 'vest' })
// Metres the rifle rides behind where it sits on the vest: against the back without one, and
// on the daypack's lid.
export const CARRY = { none: -0.08, hip: -0.08, vest: 0, daypack: 0.1 }

// Per body bone at a build of 1: how much its girth grows across, along and through the bone
// (the trunk only across and front to back), the joint its segment runs to, and where along
// it the gain tapers away, so the neck, wrists and ankles keep their fit. The pelvis segment
// runs 0.2 m below and 0.12 m above its head. Knee and Elbow share the segment below them.
const GIRTH = {
  Pelvis: { gain: [0.08, 0, 0.07] },
  Torso: { gain: [0.13, 0, 0.09], to: 'Head', hold: [0.68, 0.87] },
  Thigh: { gain: [0.1, 0.1, 0.1], to: 'Shin' },
  Shin: { gain: [0.06, 0.06, 0.06], to: 'Boot', hold: [0.55, 0.95] },
  Arm: { gain: [0.14, 0.14, 0.14], to: 'Forearm' },
  Forearm: { gain: [0.1, 0.1, 0.1], to: 'Grip', hold: [0.45, 0.9] },
}
const SHARES = { Knee: 'Shin', Elbow: 'Forearm' }

const folds = new WeakMap() // a model's base geometry → its folded parts
const fitted = new WeakMap() // a skier's base mesh → the same
const rests = new WeakMap() // a rifle bone → its rest position
const carried = new WeakMap() // a rifle bone → where the last wear() put it on the back

// Where a rifle bone rides on its rider's back, in its torso's frame: its rest position as worn.
export function carriedAt(rifle) {
  if (!carried.has(rifle)) carried.set(rifle, rifle.position.clone())
  return carried.get(rifle)
}
let measured = false

// A bone's rest frame in the bind space of mesh, the space its vertices are stored in.
function restFrame(mesh, i) {
  const bone = new T.Matrix4().copy(mesh.skeleton.boneInverses[i]).invert()
  return bone.premultiply(mesh.bindMatrixInverse)
}

// Fills figure from the skin's rest pose once per page: every skier shares the model's bones.
function measure(mesh) {
  const { bones } = mesh.skeleton
  if (bones.length > BODY_BONES) throw new Error('The skier has more bones than its build reads')
  const index = (name) => bones.findIndex((b) => b.name === name)
  const at = (name) => new T.Vector3().setFromMatrixPosition(restFrame(mesh, index(name)))
  bones.forEach((bone, i) => {
    const side = bone.name in GIRTH ? '' : bone.name.at(-1)
    const kind = bone.name.slice(0, bone.name.length - side.length)
    const name = SHARES[kind] ?? kind
    const spec = GIRTH[name]
    if (!spec) return
    const from = at(name + side)
    const [start, end] = spec.hold ?? [2, 3]
    if (spec.to) {
      const to = at(spec.to + (spec.to === 'Head' ? '' : side))
      figure.from[i].set(from.x, from.y, from.z, start)
      figure.to[i].set(to.x, to.y, to.z, end)
    } else {
      const up = new T.Vector3(0, 1, 0).transformDirection(restFrame(mesh, i))
      figure.from[i].set(...from.clone().addScaledVector(up, -0.2).toArray(), start)
      figure.to[i].set(...from.clone().addScaledVector(up, 0.12).toArray(), end)
    }
    figure.gain[i].fromArray(spec.gain)
  })
  measured = true
}

// The build's offset of a point skinned wholly to bone i, as the vertex shader computes it.
export function swell(i, p, build) {
  const from = new T.Vector3().copy(figure.from[i])
  const along = new T.Vector3().copy(figure.to[i]).sub(from)
  const t = T.MathUtils.clamp(p.clone().sub(from).dot(along) / along.lengthSq(), 0, 1)
  const hold = 1 - T.MathUtils.smoothstep(t, figure.from[i].w, figure.to[i].w)
  return p
    .clone()
    .sub(from)
    .addScaledVector(along, -t)
    .multiply(figure.gain[i])
    .multiplyScalar(hold * build)
}

// One geometry holding the base and its parts, and each part's span of the index.
function fold(base, parts) {
  const meshes = [base, ...parts.map(([, m]) => m)]
  for (const m of meshes) {
    if (!m.bindMatrix.equals(base.bindMatrix) || m.skeleton.bones.length !== base.skeleton.bones.length)
      throw new Error('Skier part ' + m.name + ' is skinned apart from ' + base.name)
    if (Object.keys(m.geometry.morphAttributes).length)
      throw new Error('Skier mesh ' + m.name + ' has shapes and parts: the fold carries no shapes')
  }
  const counts = meshes.map((m) => m.geometry.attributes.position.count)
  const total = counts.reduce((a, b) => a + b)
  const geometry = new T.BufferGeometry()
  for (const [key, first] of Object.entries(base.geometry.attributes)) {
    const array = new first.array.constructor(total * first.itemSize)
    let at = 0
    for (const m of meshes) {
      const a = m.geometry.attributes[key]
      if (!a || a.isInterleavedBufferAttribute || a.array.constructor !== first.array.constructor)
        throw new Error('Skier part ' + m.name + ' stores ' + key + ' unlike ' + base.name)
      array.set(a.array, at)
      at += a.array.length
    }
    geometry.setAttribute(key, new T.BufferAttribute(array, first.itemSize, first.normalized))
  }
  const index = []
  const spans = new Map()
  let offset = 0
  meshes.forEach((m, k) => {
    const start = index.length
    for (const i of m.geometry.index.array) index.push(i + offset)
    spans.set(k ? parts[k - 1][0] : '', [start, index.length])
    offset += counts[k]
  })
  geometry.setIndex(index)
  geometry.boundingSphere = base.geometry.boundingSphere
  return { geometry, spans, views: new Map() }
}

// The geometry of a rider wearing these parts: the folded attributes and an index of its own.
function view(entry, worn) {
  const spans = ['', ...worn].filter((p) => entry.spans.has(p)).map((p) => entry.spans.get(p))
  const key = spans.map(([a]) => a).join()
  if (!entry.views.has(key)) {
    const all = entry.geometry.index.array
    const index = new all.constructor(spans.reduce((n, [a, b]) => n + b - a, 0))
    let at = 0
    for (const [a, b] of spans) {
      index.set(all.subarray(a, b), at)
      at += b - a
    }
    const g = new T.BufferGeometry()
    for (const [name, a] of Object.entries(entry.geometry.attributes)) g.setAttribute(name, a)
    g.setIndex(new T.BufferAttribute(index, 1))
    g.boundingSphere = entry.geometry.boundingSphere
    entry.views.set(key, g)
  }
  return entry.views.get(key)
}

// Folds the parts of a fresh skier scene into their base meshes and drops the part meshes.
// The folding is done once per model; each further copy reuses it.
export function wardrobe(scene) {
  const parts = new Map()
  let skinned = null
  scene.traverse((m) => {
    if (m.isSkinnedMesh) skinned ??= m
    if (!m.isMesh || !m.name.includes('-')) return
    const [base, part] = m.name.split('-')
    if (!parts.has(base)) parts.set(base, [])
    parts.get(base).push([part, m])
  })
  if (skinned && !measured) measure(skinned)
  for (const [name, list] of parts) {
    const base = scene.getObjectByName(name)
    if (!base?.isMesh) throw new Error('Skier part without a base mesh: ' + list[0][1].name)
    if (!folds.has(base.geometry)) folds.set(base.geometry, fold(base, list))
    fitted.set(base, folds.get(base.geometry))
    for (const [, m] of list) m.removeFromParent()
  }
}

// Dresses a skier from wardrobe() and skier() in an outline such as a persona's silhouette:
// the parts it wears, its build and where its rifle rides. Wearing again changes the outline.
export function wear(scene, look = PLAIN) {
  const build = STYLES.build[look.build]
  const head = STYLES.headwear[look.headwear]
  const pack = STYLES.pack[look.pack]
  if (build === undefined || !head || !pack) throw new Error('Unknown skier outline ' + JSON.stringify(look))
  let skin = null
  scene.traverse((m) => {
    if (m.isSkinnedMesh) skin ??= m
    if (fitted.has(m)) m.geometry = view(fitted.get(m), [...head, ...pack])
    const livery = m.material?.userData?.livery
    if (livery?.build) livery.build.value = build
  })
  const rifle = scene.getObjectByName('Rifle')
  if (!rifle?.isBone || !skin) return
  if (!rests.has(rifle)) rests.set(rifle, rifle.position.clone())
  // The rifle moves as one piece with the back it rides on: the build at its grip, and its carry.
  const { bones } = skin.skeleton
  const torso = bones.findIndex((b) => b.name === 'Torso')
  const grip = new T.Vector3().setFromMatrixPosition(restFrame(skin, bones.indexOf(rifle)))
  const shift = swell(torso, grip, build).add(new T.Vector3(0, 0, CARRY[look.pack]))
  // Bind space to the torso's frame, which the rifle bone's position is measured in.
  const local = new T.Matrix3().setFromMatrix4(restFrame(skin, torso).invert())
  rifle.position.copy(rests.get(rifle)).add(shift.applyMatrix3(local))
  carried.set(rifle, rifle.position.clone())
}
