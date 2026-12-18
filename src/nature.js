import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { animate } from './models.js'
import { limbSkin } from './gait.js'
import { coat, guardHairs, limbFur } from './pelt.js'
import { randomFrom } from './botany.js'

export function natureLoader() {
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
}

// Blender can split vertices at seams and compression reorders triangles.
// Reconstruct the editable ring grid using its second UV layer. The motion
// code updates float normals and colours even when the GLB uses bytes.
function rings(obj) {
  const {
    geometry: src,
    userData: { segments },
  } = obj
  const { uv1 } = src.attributes
  if (!uv1) throw new Error('Missing Rings on ' + obj.name)
  const geometry = new T.BufferGeometry()
  const order = new Uint32Array(uv1.count)
  const used = new Set()
  for (let i = 0; i < uv1.count; i++) {
    const column = Math.round(uv1.getX(i)),
      row = Math.round(uv1.getY(i))
    const j = row * (segments + 1) + column
    if (column < 0 || column > segments || j < 0 || j >= uv1.count || used.has(j))
      throw new Error('Invalid ring grid on ' + obj.name)
    used.add(j)
    order[i] = j
  }
  for (const key of ['position', 'normal', 'uv', 'color']) {
    const attr = src.attributes[key]
    const size = key === 'uv' ? 2 : 3
    const sorted = new T.Float32BufferAttribute(uv1.count * size, size)
    for (let i = 0; i < order.length; i++) {
      sorted.setXY(order[i], attr.getX(i), attr.getY(i))
      if (size === 3) sorted.setZ(order[i], attr.getZ(i))
    }
    geometry.setAttribute(key, sorted)
  }
  geometry.setIndex(Array.from(src.index.array, (i) => order[i]))
  geometry.segments = segments
  return geometry
}

function actor(template) {
  const root = template.clone()
  const parts = {}
  const materials = new Map()
  const groomed = []
  const fibers = new T.MeshStandardMaterial({ roughness: 0.94, vertexColors: true, side: T.DoubleSide })
  const fringes = []
  const random = randomFrom(7041)
  root.traverse((obj) => {
    if (obj.userData.part) parts[obj.userData.part] = obj
    if (!obj.isMesh) return
    if (obj.userData.groom) groomed.push(obj)
    obj.castShadow = obj.receiveShadow = true
    const mat = obj.material
    if (!materials.has(mat)) {
      const copy = mat.clone()
      if (mat.name.startsWith('Pelt')) coat(copy)
      materials.set(mat, copy)
    }
    obj.material = materials.get(mat)
    obj.geometry = obj.userData.segments ? rings(obj) : obj.geometry.clone()
  })
  // Add the fine hairs after traversal. They are reconstructed on the
  // exported surface so sculpting or painting a cheek moves its fur too.
  if (groomed.length) fibers.roughness = groomed[0].userData.groom[5]
  for (const obj of groomed) {
    const [x, y, z, density, length] = obj.userData.groom
    const hair = guardHairs(obj, fibers, new T.Vector3(x, y, z), density, length, random)
    hair.position.copy(obj.position)
    hair.quaternion.copy(obj.quaternion)
    hair.scale.copy(obj.scale)
    fringes.push(hair)
  }
  const pair = (key) => [parts[key + 'L'], parts[key + 'R']]
  const rig = {
    ...parts,
    root,
    eyes: pair('eye'),
    ears: pair('ear'),
    fans: pair('fan'),
    wings: ['L', 'R'].map((side, i) => ({
      arm: parts['wing' + side],
      hand: parts['wrist' + side],
      s: i ? 1 : -1,
    })),
    flank: parts.flank?.geometry,
    leg(front, side) {
      const suffix = (front ? 'Front' : 'Back') + (side < 0 ? 'L' : 'R')
      return { foot: parts['foot' + suffix], sleeve: parts['leg' + suffix] }
    },
    bend(mesh, n, sub, rows) {
      if (
        mesh.userData.segments !== n ||
        mesh.userData.bind?.length !== 3 * (rows / sub + 1) ||
        mesh.geometry.attributes.position.count !== (rows + 1) * (n + 1)
      )
        throw new Error('Invalid skin on ' + mesh.name)
      return limbSkin(mesh, n, sub, rows)
    },
    fur(mesh, n, rows, long, scale) {
      return limbFur(mesh, fibers, n, rows, long, scale, random)
    },
  }
  const model = animate(rig, root.userData.species)
  const pose = model.pose
  model.pose = (state, ground) => {
    for (const fringe of fringes) fringe.visible = state.detail !== false
    pose(state, ground)
  }
  return model
}

// Replays reuse actors. Pack members and the field guide each need a
// separate copy of the moving geometry, gait state and material lifetimes.
export function wildlifeLibrary(scene) {
  const templates = new Map()
  for (const root of scene.children) {
    const { species, variant } = root.userData
    templates.set(species + '_' + variant, root)
  }
  return (name, variant = 0) => {
    const template = templates.get(name + '_' + variant)
    if (!template) throw new Error('Missing wildlife model ' + name + ' ' + variant)
    return actor(template)
  }
}
