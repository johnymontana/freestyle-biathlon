import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mix } from './terrain.js'

export const vec = (...v) => new T.Vector3(...v)
export const color = (c) => new T.Color(c)
export const tau = 2 * Math.PI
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
    if (!obj.isMesh) continue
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

// A wrapping, two-scale field of tapered fibres. U follows the growth direction
// of the coat on each sculpted section. Mip filtering takes over at race distance.
function fibers() {
  const n = 512,
    field = new Float32Array(n * n)
  const random = T.MathUtils.seededRandom
  random(6201)
  for (let i = 0; i < 75000; i++) {
    const u = random() * n,
      v = random() * n,
      len = 5 + random() ** 2 * 57
    const tilt = (random() - 0.5) * 0.29,
      light = (random() - 0.5) * 82
    for (let j = 0; j < len; j++) {
      const x = (u + j) & 511,
        f = v + tilt * j + 1.8 * Math.sin(((u + j) * tau) / 128)
      const y = Math.floor(f),
        a = f - y,
        c = light * Math.sin((Math.PI * j) / len)
      field[x + ((y & 511) << 9)] += c * (1 - a)
      field[x + (((y + 1) & 511) << 9)] += c * a
    }
  }
  const data = Uint8Array.from(field, (v) => T.MathUtils.clamp(132 + v, 0, 255))
  const texture = new T.DataTexture(data, n, n, T.RedFormat)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

// Clones share a single Three.js Source, with independent material
// lifetimes when the guide switches species or a race is restarted.
let fiberTexture
export function coat() {
  const map = (fiberTexture ??= fibers()).clone()
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    bumpMap: map,
    bumpScale: 0.0013,
  })
  mat.addEventListener('dispose', () => map.dispose())
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float wool=texture2D(bumpMap,vBumpMapUv).r-.51;
      float fleck=texture2D(bumpMap,vBumpMapUv*.42).r-.51;
      diffuseColor.rgb *= 1.+.84*wool+.64*fleck;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      float nap=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      outgoingLight+=nap*(vec3(.029,.032,.041)+.22*diffuseColor.rgb);
      #include <opaque_fragment>`,
      )
  }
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
  const geo = new T.SphereGeometry(1, 20, 14).scale(rx, ry, rz).rotateZ(roll).translate(x, y, z)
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

export function smoothSeam(geo, n) {
  const normal = geo.attributes.normal
  const a = vec(),
    b = vec()
  for (let k = 0; k < normal.count; k += n + 1) {
    a.fromBufferAttribute(normal, k)
      .add(b.fromBufferAttribute(normal, k + n))
      .normalize()
    normal.setXYZ(k, a.x, a.y, a.z)
    normal.setXYZ(k + n, a.x, a.y, a.z)
  }
}

// Tapered guard hairs are scattered by triangle area over the actual surface.
// Their root normals follow the hide so the silhouette catches the same light.
export function guardHairs(obj, material, direction, density, length) {
  const { position, normal, color: tint } = obj.geometry.attributes
  const ix = obj.geometry.index.array
  const pos = [],
    ns = [],
    colors = [],
    uv = []
  const p = vec(),
    q = vec(),
    r = vec(),
    root = vec(),
    N = vec(),
    dir = vec(),
    w = vec()
  const rand = T.MathUtils.seededRandom
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i],
      b = ix[i + 1],
      c = ix[i + 2]
    p.fromBufferAttribute(position, a)
    q.fromBufferAttribute(position, b).sub(p)
    r.fromBufferAttribute(position, c).sub(p)
    const n = Math.floor(w.crossVectors(q, r).length() * 0.5 * density + rand())
    for (let j = 0; j < n; j++) {
      let u = rand(),
        v = rand()
      if (u + v > 1) {
        u = 1 - u
        v = 1 - v
      }
      root.copy(p).addScaledVector(q, u).addScaledVector(r, v)
      N.fromBufferAttribute(normal, a).multiplyScalar(1 - u - v)
      N.addScaledVector(w.fromBufferAttribute(normal, b), u)
        .addScaledVector(w.fromBufferAttribute(normal, c), v)
        .normalize()
      dir.copy(direction).projectOnPlane(N).normalize()
      const l = length * (0.35 + 0.74 * rand())
      w.crossVectors(dir, N).normalize()
      dir
        .addScaledVector(w, (rand() - 0.5) * 0.55)
        .addScaledVector(N, 0.14 + 0.36 * rand())
        .multiplyScalar(l)
      if (rand() < 0.5) w.copy(N)
      w.multiplyScalar(0.00055 + rand() * 0.0017)
      pos.push(
        root.x - w.x,
        root.y - w.y,
        root.z - w.z,
        root.x + w.x,
        root.y + w.y,
        root.z + w.z,
        root.x + dir.x,
        root.y + dir.y,
        root.z + dir.z,
      )
      const shade = 0.6 + rand() * 0.72
      for (const f of [shade, shade, shade * 1.44]) {
        ns.push(N.x, N.y, N.z)
        colors.push(tint.getX(a) * f, tint.getY(a) * f, tint.getZ(a) * f)
        uv.push(0, 0)
      }
    }
  }
  const geo = new T.BufferGeometry()
  for (const [key, arr, size] of [
    ['position', pos, 3],
    ['normal', ns, 3],
    ['color', colors, 3],
    ['uv', uv, 2],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(arr, size))
  const hairs = mesh(obj.parent, geo, material)
  hairs.castShadow = false
  return hairs
}

// Fur on a moving leg has to stay attached when the joints fold. Sample
// the sleeve by ring and azimuth once, then follow its deformed surface.
export function limbFur(sleeve, material, n, rows, long, lengthScale = 1) {
  const count = long ? 1750 : 1270
  const geo = new T.BufferGeometry()
  const p = new T.BufferAttribute(new Float32Array(count * 9), 3).setUsage(T.DynamicDrawUsage)
  const normals = new T.BufferAttribute(new Float32Array(count * 9), 3).setUsage(T.DynamicDrawUsage)
  const tint = new T.BufferAttribute(new Float32Array(count * 9), 3)
  geo.setAttribute('position', p)
  geo.setAttribute('normal', normals)
  geo.setAttribute('color', tint)
  const { color, position, normal } = sleeve.geometry.attributes
  const random = T.MathUtils.seededRandom
  const roots = Array.from({ length: count }, (_, i) => {
    const v = 0.04 + 0.94 * random() ** 1.28
    const k = Math.floor(rows * v) * (n + 1) + Math.floor(n * random())
    const l = lengthScale * (0.6 + random() * 0.7) * (long ? 0.028 : 0.021) * (1 - 0.48 * v)
    const shade = 0.67 + 0.63 * random()
    for (let j = 0; j < 3; j++) {
      const gain = shade * (j === 2 ? 1.43 : 1)
      tint.setXYZ(i * 3 + j, color.getX(k) * gain, color.getY(k) * gain, color.getZ(k) * gain)
    }
    return {
      k,
      l,
      along: random(),
      across: random(),
      slant: 0.14 + 0.32 * random(),
      half: 0.0006 + random() * 0.001,
    }
  })
  const hairs = mesh(sleeve.parent, geo, material)
  hairs.frustumCulled = hairs.castShadow = false
  const origin = vec(),
    N = vec(),
    axis = vec(),
    edge = vec(),
    other = vec()
  return (visible = true) => {
    hairs.visible = visible
    if (!visible) return
    for (let i = 0; i < count; i++) {
      const { k, l, along, across, slant, half } = roots[i]
      const below = k + n + 1
      N.fromBufferAttribute(normal, k)
      origin.fromBufferAttribute(position, k)
      axis.fromBufferAttribute(position, below).sub(origin)
      origin.addScaledVector(axis, along)
      other.fromBufferAttribute(position, k + 1).lerp(edge.fromBufferAttribute(position, below + 1), along)
      origin.lerp(other, across)
      axis.normalize()
      edge.crossVectors(axis, N).normalize().multiplyScalar(half)
      const j = i * 3
      p.setXYZ(j, origin.x - edge.x, origin.y - edge.y, origin.z - edge.z)
      p.setXYZ(j + 1, origin.x + edge.x, origin.y + edge.y, origin.z + edge.z)
      origin.addScaledVector(axis, l).addScaledVector(N, l * slant)
      p.setXYZ(j + 2, origin.x, origin.y, origin.z)
      for (let t = j; t < j + 3; t++) normals.setXYZ(t, N.x, N.y, N.z)
    }
    normals.needsUpdate = p.needsUpdate = true
  }
}
