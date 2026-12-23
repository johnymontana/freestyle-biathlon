// The natural look of a struck tree (prototype, #430 work 7): a crown shaken bare, which is the
// tree's own tint turned down, and broken boughs on the snow uphill of it. One instanced mesh
// holds the boughs of every tree.
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
} from 'three'
import { randomFrom } from '../botany.js'
import { riderSeed } from '../heat.js'
import { footing } from './strike-marks.js'

const EACH = 22
const SHADE = 0.45

// A bough one metre long, along +z from its broken end: a pale stub, a stem, and flat twigs swept
// towards the tip, shorter the nearer they are to it. Vertex colours, no texture.
function bough() {
  const position = []
  const color = []
  const tone = (hex) => new Color(hex).toArray()
  const [wood, bark, deep, green] = ['#e0aa6c', '#4a3527', '#22342a', '#3d5545'].map(tone)
  const lift = (z) => 0.09 * Math.sin(Math.PI * z)
  const tri = (points, tones) => {
    for (const p of points) position.push(...p)
    for (const c of tones) color.push(...c)
  }
  for (const [z0, z1, w, c] of [
    [-0.12, 0.06, 0.03, wood],
    [0.06, 1, 0.02, bark],
  ])
    for (const [ax, ay] of [
      [1, 0],
      [0, 1],
    ])
      tri(
        [
          [-w * ax, lift(z0) - w * ay, z0],
          [w * ax, lift(z0) + w * ay, z0],
          [0, lift(z1), z1],
        ],
        [c, c, c],
      )
  for (let i = 0; i < 10; i++) {
    const z = 0.1 + i * 0.088
    const reach = 0.3 * (1 - 0.8 * (i / 9) ** 1.3) * (i % 3 ? 1 : 0.8)
    for (const side of [-1, 1]) {
      const root = [0, lift(z), z]
      const tip = [side * reach, lift(z) - 0.03, z + reach * 0.85]
      const near = [side * reach * 0.62, lift(z) + 0.02, z + reach * 0.32]
      const far = [side * reach * 0.38, lift(z) + 0.02, z + reach * 0.72]
      tri([root, near, tip], [deep, i % 2 ? green : deep, green])
      tri([root, tip, far], [deep, green, deep])
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3))
  geometry.computeVertexNormals()
  return geometry
}

export function boughs(world, places) {
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  const mesh = new InstancedMesh(bough(), material, EACH * places)
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.count = 0
  world.raceObjects.add(mesh)
  const one = new Object3D()
  one.rotation.order = 'YXZ'
  // The first show pays for the shader here, not in the middle of a frame.
  world.renderer?.compile(mesh, world.camera, world.scene)
  return {
    mesh,
    show(spots) {
      mesh.count = 0
      for (const { tree, seed } of spots) {
        const random = randomFrom(riderSeed(seed, 'boughs'))
        random()
        for (let i = 0; i < EACH; i++) {
          // Most lie on the lip of the hollow and the snow uphill of it, a few beside the tree.
          const turn = (random() - 0.5) * 2.5
          const far = tree.radius * 0.92 + 2.4 * random() ** 1.3
          const { at, dx, dz } = footing(world, tree.d - far * Math.cos(turn), tree.x + far * Math.sin(turn))
          const size = 0.7 + 0.9 * random() ** 2
          one.position.copy(at)
          one.position.y += 0.05 * size
          // One in five stands up out of the snow, as a thrown bough does; the rest lie on it.
          const upright = i % 5 === 0
          one.rotation.set(
            upright ? -0.4 - 0.4 * random() : 0.05 - 0.3 * random(),
            Math.atan2(dx, dz) + (random() - 0.5) * 4.4,
            (random() - 0.5) * 0.7,
          )
          one.scale.set(size, size, size)
          one.updateMatrix()
          mesh.setMatrixAt(mesh.count++, one.matrix)
        }
      }
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
    },
    dispose() {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      material.dispose()
      mesh.dispose()
    },
  }
}
// The share of its light a struck tree keeps.
boughs.shade = SHADE
