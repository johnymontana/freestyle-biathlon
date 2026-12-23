// The patrol look of a struck tree (prototype, #430 work 7): two crossed poles with dark and
// bright bands and a short ribbon, planted in the snow just uphill of the tree's hollow. Nothing
// else on the course is an X. One instanced mesh, one instance a tree; riders pass through it.
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
} from 'three'
import { footing } from './strike-marks.js'

export const BRIGHT = '#ff2fa8'
export const DARK = '#14101c'
const LENGTH = 3
const THICK = 0.095
const LEAN = 0.62
const BANDS = 5
// The poles cross this share of the way up and stand this far into the snow.
const CROSS = 0.55
const SUNK = 0.3

function crossed() {
  const position = []
  const color = []
  const bright = new Color(BRIGHT).toArray()
  const dark = new Color(DARK).toArray()
  const quad = (a, b, c, d, tone) => {
    for (const p of [a, b, c, a, c, d]) {
      position.push(...p)
      color.push(...tone)
    }
  }
  for (const side of [-1, 1]) {
    const s = Math.sin(LEAN) * side,
      c = Math.cos(LEAN)
    // Along the pole u from its foot, v across in the plane of the X, w towards the rider.
    const at = (u, v, w) => {
      const along = u - LENGTH * CROSS
      return [along * s + v * c, LENGTH * CROSS * c - SUNK + along * c - v * s, w - side * THICK * 0.9]
    }
    for (let i = 0; i < BANDS; i++) {
      const lo = (LENGTH * i) / BANDS,
        hi = (LENGTH * (i + 1)) / BANDS
      const tone = i % 2 ? dark : bright
      const ring = [
        [-THICK, -THICK],
        [THICK, -THICK],
        [THICK, THICK],
        [-THICK, THICK],
      ]
      for (let k = 0; k < 4; k++) {
        const [v0, w0] = ring[k],
          [v1, w1] = ring[(k + 1) % 4]
        quad(at(lo, v0, w0), at(lo, v1, w1), at(hi, v1, w1), at(hi, v0, w0), tone)
      }
      if (i === BANDS - 1) quad(...ring.map(([v, w]) => at(hi, v, w)), tone)
    }
  }
  // The ribbon, tied where the poles cross and blown to one side.
  const tie = LENGTH * CROSS * Math.cos(LEAN) - SUNK
  for (let i = 0; i < 4; i++) {
    const [a, b] = [i / 4, (i + 1) / 4]
    const x = (t) => 0.95 * t
    const y = (t) => tie - 0.12 * t * t + 0.05 * Math.sin(7 * t)
    const z = (t) => -0.22 + 0.1 * Math.sin(6 * t)
    quad(
      [x(a), y(a) - 0.09, z(a)],
      [x(b), y(b) - 0.09, z(b)],
      [x(b), y(b) + 0.09, z(b)],
      [x(a), y(a) + 0.09, z(a)],
      bright,
    )
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3))
  geometry.computeVertexNormals()
  return geometry
}

export function patrol(world, places) {
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  // Fluorescent paint: the bands keep most of their colour under cloud, where plain paint goes dull.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance += 0.55 * vColor.rgb;',
    )
  }
  const mesh = new InstancedMesh(crossed(), material, places)
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.count = 0
  world.raceObjects.add(mesh)
  const one = new Object3D()
  world.renderer?.compile(mesh, world.camera, world.scene)
  return {
    mesh,
    show(spots) {
      mesh.count = 0
      for (const { tree } of spots) {
        const { at, dx, dz } = footing(world, tree.d - tree.radius - 0.5, tree.x)
        one.position.copy(at)
        // Its face to the riders coming down, upright whatever the slope.
        one.rotation.set(0, Math.atan2(dx, dz), 0)
        one.updateMatrix()
        mesh.setMatrixAt(mesh.count++, one.matrix)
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
