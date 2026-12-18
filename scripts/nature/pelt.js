import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { vec, tau, smoothSeam } from '../../src/pelt.js'
export { vec, tau, smoothSeam }

export const color = (c) => new T.Color(c)
export const blend = (a, b, f) => color(a).lerp(color(b), T.MathUtils.smoothstep(f, 0, 1))

export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent?.add(g)
  return g
}
export function mesh(parent, geometry, material) {
  const m = new T.Mesh(geometry, material)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}
export function finish(g) {
  // Batch all static detail within a moving part by material.
  const parts = new Map()
  for (const obj of [...g.children]) {
    if (!obj.isMesh || obj.userData.groom || obj.userData.segments) continue
    obj.updateMatrix()
    let list = parts.get(obj.material)
    if (!list) parts.set(obj.material, (list = []))
    const geo = obj.geometry.applyMatrix4(obj.matrix)
    if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, k) => k))
    list.push(geo)
    obj.removeFromParent()
  }
  for (const [mat, list] of parts) mesh(g, list.length === 1 ? list[0] : mergeGeometries(list), mat)
}

// The game grows fine strands on the exported surface at load time.
export function guardHairs(obj, material, direction, density, length) {
  obj.userData.groom = [...direction.toArray(), density, length, material.roughness]
}

export function coat() {
  const mat = solid(0.9)
  mat.name = 'Pelt'
  return mat
}

export function solid(roughness = 0.75) {
  return new T.MeshStandardMaterial({ roughness, vertexColors: true })
}
export function paint(geometry, tint) {
  const p = geometry.attributes.position
  const data = new Float32Array(p.count * 3)
  for (let k = 0; k < p.count; k++) {
    const c = typeof tint === 'function' ? tint(p.getX(k), p.getY(k), p.getZ(k)) : tint
    color(c).toArray(data, k * 3)
  }
  geometry.setAttribute('color', new T.BufferAttribute(data, 3))
  return geometry
}
export function oval(parent, material, tint, x, y, z, rx, ry, rz, roll = 0) {
  const geo = new T.SphereGeometry(1, 16, 10).scale(rx, ry, rz).rotateZ(roll).translate(x, y, z)
  return mesh(parent, paint(geo, tint), material)
}
export function geometry(points, indices, colors, uv) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
const cubic = (a, b, c, d, t) =>
  b + t * 0.5 * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))

// Sections are [x, y, in-plane radius, half width, optional side offset].
// Interpolate along the spine, rotating the cross section with the tangent.
export function loft(parent, mat, sections, shade, { vertical = false, n = 40, sub = 5, shape } = {}) {
  const cols = n + 1,
    rows = (sections.length - 1) * sub
  const values = [],
    uv = [],
    tints = [],
    indices = []
  const rings = []
  for (let j = 0; j <= rows; j++) {
    const i = Math.min(Math.floor(j / sub), sections.length - 2),
      t = j / sub - i
    rings.push(
      sections[i].map((b, k) =>
        cubic(
          sections[Math.max(0, i - 1)][k],
          b,
          sections[i + 1][k],
          sections[Math.min(i + 2, sections.length - 1)][k],
          t,
        ),
      ),
    )
  }
  let length = 0
  for (let j = 0; j <= rows; j++) {
    const [x, y, h, b, z = 0] = rings[j]
    const prev = rings[Math.max(0, j - 1)],
      next = rings[Math.min(rows, j + 1)]
    length += Math.hypot(x - prev[0], y - prev[1])
    const angle = vertical ? 0 : Math.atan2(next[1] - prev[1], next[0] - prev[0])
    for (let i = 0; i <= n; i++) {
      const a = (tau * i) / n,
        u = Math.cos(a),
        v = Math.sin(a)
      const r = shape ? shape(x, y, u, v, j / rows) : 1
      const pt = vec(x - u * h * r * Math.sin(angle), y + u * h * r * Math.cos(angle), z + b * v * r)
      pt.toArray(values, values.length)
      const col = typeof shade === 'function' ? shade(pt, u, v, j / rows) : shade
      color(col).toArray(tints, tints.length)
      uv.push(length * 2.12 + 0.11 * Math.cos(a), (i / n) * 3 + 0.082 * Math.sin(8 * length + a))
      const k = j * cols + i
      if (i < n && j < rows) indices.push(k, k + 1, k + cols, k + 1, k + cols + 1, k + cols)
    }
  }
  const geo = geometry(values, indices, tints, uv)
  smoothSeam(geo, n)
  return mesh(parent, geo, mat)
}
