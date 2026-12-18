import * as T from 'three'
export const vec = (...v) => new T.Vector3(...v)
export const tau = 2 * Math.PI
function mesh(parent, geometry, material) {
  const m = new T.Mesh(geometry, material)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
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
export function coat(mat) {
  const map = (fiberTexture ??= fibers()).clone()
  mat.bumpMap = map
  mat.bumpScale = 0.0013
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

function sampleTriangle(out, attribute, a, b, c, u, v, temp) {
  return out
    .fromBufferAttribute(attribute, a)
    .multiplyScalar(1 - u - v)
    .addScaledVector(temp.fromBufferAttribute(attribute, b), u)
    .addScaledVector(temp.fromBufferAttribute(attribute, c), v)
}

// Tapered guard hairs are scattered by triangle area over the actual surface.
// Their root normals follow the hide so the silhouette catches the same light.
export function guardHairs(obj, material, direction, density, length, rand) {
  const { position, normal, color: tint } = obj.geometry.attributes
  const ix = obj.geometry.index.array
  const pos = [],
    ns = [],
    colors = [],
    uv = []
  const p = vec(),
    q = vec(),
    r = vec(),
    dye = vec(),
    root = vec(),
    N = vec(),
    dir = vec(),
    w = vec()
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
      sampleTriangle(N, normal, a, b, c, u, v, w).normalize()
      dir.copy(direction).projectOnPlane(N).normalize()
      // Neighbouring tufts part together, especially on the long neck
      // ruff. Use rest-space coordinates to continue across UV seams.
      const part = Math.sin(48 * root.z + 39 * root.y + 2 * Math.sin(34 * root.x - 22 * root.y))
      const l = length * (0.34 + 0.64 * rand()) * (1 + 0.19 * part)
      w.crossVectors(dir, N).normalize()
      dir
        .addScaledVector(w, (rand() - 0.5) * 0.36 + 0.21 * part)
        .addScaledVector(N, 0.14 + 0.29 * rand())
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
      sampleTriangle(dye, tint, a, b, c, u, v, w)
      const shade = (0.57 + rand() * 0.68) * (1 + 0.1 * part)
      for (const f of [shade, shade, shade * 1.36]) {
        ns.push(N.x, N.y, N.z)
        colors.push(dye.x * f, dye.y * f, dye.z * f)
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
export function limbFur(sleeve, material, n, rows, long, lengthScale = 1, random) {
  const count = long ? 1750 : 1270
  const geo = new T.BufferGeometry()
  const p = new T.BufferAttribute(new Float32Array(count * 9), 3).setUsage(T.DynamicDrawUsage)
  const normals = new T.BufferAttribute(new Float32Array(count * 9), 3).setUsage(T.DynamicDrawUsage)
  const tint = new T.BufferAttribute(new Float32Array(count * 9), 3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', p)
  geo.setAttribute('normal', normals)
  geo.setAttribute('color', tint)
  const { color, position, normal } = sleeve.geometry.attributes
  const roots = Array.from({ length: count }, () => {
    const height = 0.04 + 0.94 * random() ** 1.28
    const k = Math.floor(rows * height) * (n + 1) + Math.floor(n * random())
    const l = lengthScale * (0.6 + random() * 0.7) * (long ? 0.028 : 0.021) * (1 - 0.48 * height)
    const shade = 0.67 + 0.63 * random()
    // Each ring cell splits along the edge from k + 1 to k + n + 1.
    // Anchor to a triangle so a bent cell cannot lift the root off the skin.
    const along = random(),
      across = random()
    const flip = along + across > 1
    return {
      a: flip ? k + n + 2 : k,
      b: flip ? k + 1 : k + n + 1,
      c: flip ? k + n + 1 : k + 1,
      u: flip ? 1 - along : along,
      v: flip ? 1 - across : across,
      shade,
      l,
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
    dye = vec(),
    temp = vec()
  let paintVersion = -1
  return (visible = true) => {
    hairs.visible = visible
    if (!visible) return
    // Only the shoulder blend changes paint during a stride.
    const repaint = paintVersion !== color.version
    for (let i = 0; i < count; i++) {
      const { a, b, c, u, v, shade, l, slant, half } = roots[i]
      sampleTriangle(origin, position, a, b, c, u, v, temp)
      sampleTriangle(N, normal, a, b, c, u, v, temp).normalize()
      axis.fromBufferAttribute(position, b).sub(temp.fromBufferAttribute(position, a)).normalize()
      if (b < a) axis.negate()
      edge.crossVectors(axis, N).normalize().multiplyScalar(half)
      const j = i * 3
      if (repaint) {
        sampleTriangle(dye, color, a, b, c, u, v, temp).multiplyScalar(shade)
        tint.setXYZ(j, dye.x, dye.y, dye.z)
        tint.setXYZ(j + 1, dye.x, dye.y, dye.z)
        tint.setXYZ(j + 2, dye.x * 1.43, dye.y * 1.43, dye.z * 1.43)
      }
      p.setXYZ(j, origin.x - edge.x, origin.y - edge.y, origin.z - edge.z)
      p.setXYZ(j + 1, origin.x + edge.x, origin.y + edge.y, origin.z + edge.z)
      origin.addScaledVector(axis, l).addScaledVector(N, l * slant)
      p.setXYZ(j + 2, origin.x, origin.y, origin.z)
      for (let t = j; t < j + 3; t++) normals.setXYZ(t, N.x, N.y, N.z)
    }
    if (repaint) {
      paintVersion = color.version
      tint.needsUpdate = true
    }
    normals.needsUpdate = p.needsUpdate = true
  }
}
