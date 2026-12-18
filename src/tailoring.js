import * as T from 'three'
import { clamp, mix } from './geo.js'

// A small seamless height field in garment coordinates. Lower frequencies
// catch broad highlights on the shell while the weave filters out at distance.
function textile() {
  const n = 256,
    data = new Uint8Array(n * n)
  let seed = 4529
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296 - 0.5
  const noise = Float32Array.from({ length: n * n }, random)
  const at = (x, y) => noise[(x & 255) + (y & 255) * n]
  function octave(x, y, stride) {
    const u = x / stride,
      v = y / stride,
      a = Math.floor(u),
      b = Math.floor(v)
    const band = (i, j) => at(i * stride, j * stride)
    return mix(mix(band(a, b), band(a + 1, b), u - a), mix(band(a, b + 1), band(a + 1, b + 1), u - a), v - b)
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const crease = octave(x, y, 32) * 0.24 + octave(x + y, y, 16) * 0.22 + octave(x, y, 8) * 0.125
      data[x + y * n] =
        128 +
        170 * crease +
        random() * 38 +
        ((x + y) % 3 === 0 ? 12 : -6) +
        (y % 15 === 0 || x % 15 === 0 ? 12 : 0)
    }
  const map = new T.DataTexture(data, n, n, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function clothing() {
  const map = textile()
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73 })
  mat.addEventListener('dispose', () => map.dispose())
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.weave = { value: map }
    shader.vertexShader =
      'varying vec2 cloth;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       cloth=uv;
    `,
      )
    shader.fragmentShader = 'varying vec2 cloth; uniform sampler2D weave;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_maps>',
        `
       float grain=texture2D(weave,cloth*4.).r-.5;
       float crease=texture2D(weave,cloth*1.21).r-.5;
       diffuseColor.rgb*=1.+grain*.65+crease*.58;
       vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
       vec3 a=cross(dy,normal),b=cross(normal,dx);
       float det=dot(dx,a);
       float bumpHeight=.0017*grain+.0045*crease;
       normal=normalize(abs(det)*normal-sign(det)*(dFdx(bumpHeight)*a+dFdy(bumpHeight)*b));
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
       float grazing=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
       outgoingLight+=vec3(.046,.072,.117)*grazing;
       #include <opaque_fragment>
    `,
      )
  }
  return mat
}

export function hardware(sky) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.31, metalness: 0.23 })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.mountains = { value: sky }
    shader.fragmentShader =
      'uniform sampler2D mountains;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 eye=normalize(vViewPosition);
      vec3 reflectDir=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      vec3 bright=texture2D(mountains,vec2(.5+.42*reflectDir.x,.51+.45*reflectDir.y),2.).rgb;
      float gloss=.035+.24*pow(1.-max(0.,dot(eye,normal)),4.);
      outgoingLight+=bright*gloss*vec3(.69,.83,1.);
      #include <opaque_fragment>
    `,
      )
  }
  return mat
}

const armWidths = [0.084, 0.093, 0.088, 0.082, 0.076, 0.078, 0.075, 0.071, 0.069, 0.064, 0.057, 0.057, 0.043]
const legWidths = [0.112, 0.117, 0.114, 0.107, 0.099, 0.091, 0.09, 0.087, 0.093, 0.098, 0.099, 0.099, 0.086]
const v = () => new T.Vector3()

// Each ring follows a smoothly rounded joint. The bend plane is shared by
// both bones, so the seams stay continuous when an elbow lifts over the head.
export function sleeve(parent, material, arm, side) {
  const geo = new T.BufferGeometry()
  const rows = 48,
    n = 40,
    stride = n + 1,
    num = (rows + 1) * stride
  const position = new T.BufferAttribute(new Float32Array(num * 3), 3).setUsage(T.DynamicDrawUsage)
  const colors = [],
    uv = [],
    indices = []
  const ring = [],
    widths = arm ? armWidths : legWidths
  const cols = Array.from({ length: stride }, (_, i) => {
    const theta = (i / n) * Math.PI * 2
    return { x: Math.cos(theta), z: Math.sin(theta), theta }
  })
  for (let j = 0; j <= rows; j++) {
    const row = []
    const f = j / rows
    const width = mix(widths[j >> 2], widths[Math.min(12, (j >> 2) + 1)], (j % 4) / 4)
    for (let i = 0; i <= n; i++) {
      const { x, z, theta: a } = cols[i],
        outer = x * side
      const k = j * stride + i
      if (i && j) indices.push(k - stride - 1, k - stride, k, k - stride - 1, k, k - 1)
      const bend = Math.exp(-Math.pow((f - 0.5) * 6, 2))
      const seam = Math.abs(z - 0.12 - 0.16 * Math.cos(5 * f)) < 0.086 && outer > 0.75
      const fold =
        0.035 * Math.sin(a * 5 + j * 0.37) +
        0.017 * Math.sin(a * 9 - j * 0.58) +
        0.012 * Math.cos(a * 13 + j * 0.42)
      const ridge =
        0.043 * Math.sin(1.68 * j + 3.1 * Math.cos(a + 0.214 * j) + side) +
        0.028 * Math.sin(2.51 * j + 4 * Math.sin(a) + side)
      const tension = 1 + fold + ridge * (0.24 + 0.59 * bend + 0.48 * f) + (seam ? 0.021 : 0)
      const compress = bend * (arm ? -z : z)
      const gusset = outer < -0.36
      let color
      if (arm) {
        color = j <= 6 || j > 40 ? 0xd33812 : 0xf65318
        if (gusset) color = 0xaf280d
        if (j > 17 && j < 32 && z > 0.46) color = 0xc13715
        if (seam) color = 0x8e260b
        if (j === 12 && outer > -0.03) color = 0xffc886
        if (j >= 14 && j <= 16 && outer > 0.12) color = 0x23374b
        if (j === 15 && outer > 0.79) color = 0xe5edf0
        if (j >= 42) color = 0x182637
        if (j === 43 && outer > 0) color = 0xe8923c
        if (j > 45) color = 0x0a101a
      } else {
        color = gusset ? 0x111f30 : 0x253950
        if (f < 0.19 && z > 0.35) color = 0x192a40
        if (f > 0.38 && f < 0.65 && z < -0.17) color = 0x16263a
        if (j > 32 && outer < -0.2) color = 0x101c2b
        if (j > 6 && j < 19 && outer > 0.68) color = 0x30445a
        if (j === 7 && outer > 0.61) color = 0x080e1c
        if (j === 8 && outer > 0.93) color = 0xeb5930
        if (seam) color = 0x0c1928
        if (j === 36 && outer > 0.71) color = 0xa1b1b9
        if (j >= 41) color = 0x101927
        if (j > 43) color = 0x080f18
      }
      const shade = clamp(
        0.945 + 2.1 * (tension - 1) - Math.max(compress, 0) * 0.4 - 0.28 * Math.max(0, -outer),
        0.28,
        1.2,
      )
      colors.push(...new T.Color(color).multiplyScalar(shade).toArray())
      uv.push((i / n) * (arm ? 0.49 : 0.64), f * (arm ? 0.64 : 0.88))
      row.push({ radius: width * tension, fold: width * ridge * compress, compress })
    }
    ring.push(row)
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('position', position)
  geo.setIndex(indices)
  const mesh = new T.Mesh(geo, material)
  mesh.name = (side > 0 ? 'Right ' : 'Left ') + (arm ? 'sleeve' : 'trouser leg')
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  const u = v(),
    w = v(),
    center = v(),
    tangent = v(),
    upper = v(),
    lower = v(),
    start = v(),
    end = v(),
    normal = v()
  return (a, b, c) => {
    upper.subVectors(b, a).normalize()
    lower.subVectors(c, b).normalize()
    u.crossVectors(upper, lower).normalize()
    if (!arm) u.negate()
    const flex = (1 - upper.dot(lower)) * 0.5
    const fillet = 0.22 + flex * 0.18
    start.lerpVectors(b, a, fillet)
    end.lerpVectors(b, c, fillet)
    for (let j = 0; j <= rows; j++) {
      const t = j / rows
      if (t < 0.35) {
        center.lerpVectors(a, start, t / 0.35)
        tangent.copy(upper)
      } else if (t > 0.65) {
        center.lerpVectors(end, c, (t - 0.65) / 0.35)
        tangent.copy(lower)
      } else {
        const f = (t - 0.35) / 0.3
        center
          .copy(start)
          .multiplyScalar((1 - f) ** 2)
          .addScaledVector(b, 2 * f * (1 - f))
          .addScaledVector(end, f * f)
        tangent.lerpVectors(upper, lower, f).normalize()
      }
      w.crossVectors(tangent, u)
      for (let i = 0; i <= n; i++) {
        const { radius, fold, compress } = ring[j][i]
        const r = radius + flex * fold * 1.45
        const x = cols[i].x * r,
          z = cols[i].z * r * (arm ? 1.04 : 1.14) * (1 - 0.23 * flex * compress)
        position.setXYZ(
          j * stride + i,
          center.x + u.x * x + w.x * z,
          center.y + u.y * x + w.y * z,
          center.z + u.z * x + w.z * z,
        )
      }
    }
    position.needsUpdate = true
    geo.computeVertexNormals()
    const normals = geo.attributes.normal
    for (let j = 0; j <= rows; j++) {
      const k = j * stride
      normal
        .fromBufferAttribute(normals, k)
        .add(tangent.fromBufferAttribute(normals, k + n))
        .normalize()
      normals.setXYZ(k, normal.x, normal.y, normal.z)
      normals.setXYZ(k + n, normal.x, normal.y, normal.z)
    }
  }
}
