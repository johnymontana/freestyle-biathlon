import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { motion } from './motion.js'
import { sleeve, clothing, hardware } from './tailoring.js'

const v = (...p) => new T.Vector3(...p),
  TAU = 2 * Math.PI
const shell = 0xf7430d,
  orange = 0xff5717,
  crimson = 0xab240f,
  navy = 0x1a2c43,
  ink = 0x080f18,
  mid = 0x384f66,
  lime = 0xdafa27,
  white = 0xeef4f9,
  steel = 0x657788
function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent?.add(g)
  g.position.set(x, y, z)
  return g
}

// Bake small hardware, trim and seams into a single draw per moving part.
function build(parent, material) {
  const pieces = []
  function part(geo, color, p, rot = [0, 0, 0]) {
    const geometry = geo.index ? geo.toNonIndexed() : geo
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot))
    m.setPosition(...p)
    geometry.applyMatrix4(m)
    const n = geometry.attributes.position.count,
      rgb = new Float32Array(n * 3),
      c = new T.Color(color)
    if (!geometry.attributes.color) {
      for (let i = 0; i < n; i++) c.toArray(rgb, i * 3)
      geometry.setAttribute('color', new T.BufferAttribute(rgb, 3))
    }
    if (!geometry.attributes.uv)
      geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2))
    pieces.push(geometry)
  }
  return {
    part,
    oval(color, p, size, rot) {
      part(new T.SphereGeometry(1, 24, 16).scale(...size), color, p, rot)
    },
    box(color, p, size, rot, r = 0.007) {
      part(new RoundedBoxGeometry(...size, 1, r), color, p, rot)
    },
    line(color, points, r) {
      const path = new T.CatmullRomCurve3(points.map((a) => v(...a)))
      part(new T.TubeGeometry(path, Math.max(4, points.length * 2), r, 7), color, [0, 0, 0])
    },
    // Closed elliptical garment sections in a local reference frame.
    loft(color, rings, fold = 0) {
      const pts = [],
        indices = [],
        uv = [],
        colors = [],
        N = 72
      const profile = fold
        ? rings.flatMap((r, j) => {
            if (j === rings.length - 1) return [r]
            const steps = Math.ceil((rings[j + 1][0] - r[0]) / 0.012)
            return Array.from({ length: steps }, (_, i) =>
              r.map((x, k) => x + ((rings[j + 1][k] - x) * i) / steps),
            )
          })
        : rings
      profile.forEach(([y, w, d, z = 0], j) => {
        for (let i = 0; i < N; i++) {
          const a = (i * TAU) / N
          const crease = Math.sin(7 * a + y * 11) + 0.73 * Math.cos(12 * a - y * 18)
          const tension = Math.max(0.12, 1 - y * 3.2)
          const foldLine = y * 133 + 4 * Math.sin(3 * a + y * 16) + 2 * Math.sin(a * 5)
          const f =
            1 +
            fold *
              (0.47 * crease +
                tension *
                  (0.86 * Math.sin(foldLine) +
                    0.41 * Math.sin(1.87 * foldLine) +
                    0.41 * Math.cos(a * 7 - j * 0.6)))
          pts.push(w * f * Math.sin(a), y + fold * 0.13 * Math.sin(a * 6 + j * 0.7), z + d * f * Math.cos(a))
          uv.push(Math.sin(a) * w + Math.cos(a) * d, y)
          const flank = Math.abs(Math.sin(a))
          const stripe = fold && y > 0.35 && y < 0.49 && flank > 0.73
          const gusset = fold && flank > 0.89 && y > 0.05 && y < 0.36
          const shade = (0.95 + 1.95 * (f - 1)) * (0.98 - 0.24 * Math.pow(flank, 7)) * (y < 0.05 ? 0.83 : 1)
          colors.push(
            ...new T.Color(stripe ? 0xe14116 : gusset ? 0xc13212 : color).multiplyScalar(shade).toArray(),
          )
          const k = j * N + i,
            l = j * N + ((i + 1) % N)
          if (j) indices.push(k - N, l - N, l, k - N, l, k)
        }
      })
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      geo.setIndex(indices)
      geo.computeVertexNormals()
      part(geo, color, [0, 0, 0])
    },
    finish() {
      const mesh = new T.Mesh(mergeGeometries(pieces), material)
      mesh.castShadow = mesh.receiveShadow = true
      parent.add(mesh)
      pieces.forEach((p) => p.dispose())
      return mesh
    },
  }
}

// Twin-tip sidecut, layered topsheet, steel edges and a rounded tail.
// A load-dependent bend flattens the camber at the working edge.
function skiBlade(foot, mat, s) {
  const points = [],
    rgb = [],
    uv = [],
    indices = [],
    compliance = []
  const outline = [
    [-1.025, 0.005, 0.142],
    [-1.011, 0.041, 0.119],
    [-0.976, 0.061, 0.082],
    [-0.904, 0.067, 0.042],
    [-0.758, 0.066, 0.016],
    [-0.57, 0.059, 0.006],
    [-0.2, 0.051, 0.009],
    [0, 0.049, 0.012],
    [0.34, 0.054, 0.007],
    [0.56, 0.059, 0.006],
    [0.7, 0.063, 0.017],
    [0.812, 0.062, 0.047],
    [0.867, 0.052, 0.082],
    [0.892, 0.021, 0.102],
    [0.893, 0.003, 0.103],
  ]
  const shape = new T.CatmullRomCurve3(outline.map((a) => v(...a)))
  const steps = 138
  const profile = [
    [-1, 0],
    [1, 0],
    [1, 0.3],
    [1, 0.8],
    [0.91, 1],
    [0.81, 1],
    [0.71, 1],
    [0.5, 1],
    [0, 1],
    [-0.5, 1],
    [-0.71, 1],
    [-0.81, 1],
    [-0.91, 1],
    [-1, 0.8],
    [-1, 0.3],
  ]
  const n = profile.length
  for (let i = 0; i <= steps; i++) {
    const { x: z, y: w, z: h } = shape.getPointAt(i / steps)
    const thickness = 0.021 - 0.012 * Math.min(1, Math.abs(z) * 1.1)
    for (const [j, [x, y]] of profile.entries()) {
      const d = Math.abs(z + 0.05) + s * x * 0.04
      const logo = d > 0.465 && d < 0.583 && Math.floor((d - 0.465) * 87) % 3 !== 0
      const top = logo
        ? white
        : d > 0.83
          ? lime
          : d > 0.79
            ? ink
            : d > 0.753
              ? orange
              : d > 0.64
                ? navy
                : Math.abs(x) > 0.72
                  ? steel
                  : mid
      const color =
        j < 2
          ? d > 0.75
            ? lime
            : logo
              ? white
              : ink
          : j === 2 || j === 14
            ? 0xb4c6d3
            : j === 3 || j === 13
              ? ink
              : top
      points.push(x * w, h + y * thickness, z)
      compliance.push(Math.max(0, Math.abs(z) - 0.22) ** 2)
      uv.push(x, i / steps)
      rgb.push(...new T.Color(color).toArray())
      const k = n * i + j,
        l = n * i + ((j + 1) % n)
      if (i) indices.push(k - n, l - n, l, k - n, l, k)
    }
  }
  const geo = new T.BufferGeometry()
  const position = new T.Float32BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', position)
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const blade = new T.Mesh(geo, mat)
  blade.castShadow = blade.receiveShadow = true
  foot.add(blade)
  return (edge, flex) => {
    for (let i = 0; i < compliance.length; i++) {
      const j = i * 3
      position.setXY(
        i,
        points[j] + edge * 0.075 * compliance[i],
        points[j + 1] + flex * 0.047 * compliance[i],
      )
    }
    position.needsUpdate = true
    geo.computeVertexNormals()
  }
}
function equipment(foot, mat, s) {
  const blade = skiBlade(foot, mat, s)
  const b = build(foot, mat)
  b.box(ink, [0, 0.046, -0.036], [0.105, 0.028, 0.448], undefined, 0.013)
  for (const dir of [-1, 1]) {
    const z = dir * 0.194 - 0.048
    b.box(navy, [0, 0.067, z], [0.106, 0.05, 0.098], undefined, 0.016)
    b.box(steel, [0, 0.104, z], [0.084, 0.051, 0.066], [dir * 0.26, 0, 0], 0.019)
    b.box(ink, [0, 0.122, z - 0.019 * dir], [0.097, 0.033, 0.053], [dir * 0.33, 0, 0], 0.011)
    for (const x of [-0.046, 0.046]) {
      b.oval(ink, [x, 0.082, z], [0.014, 0.028, 0.028])
      b.oval(steel, [x * 1.25, 0.082, z], [0.004, 0.015, 0.015])
      if (dir === 1)
        b.line(
          steel,
          [
            [x, 0.055, 0.09],
            [x * 1.28, 0.042, 0.12],
            [x * 1.35, 0.051, 0.18],
          ],
          0.005,
        )
    }
  }
  b.box(ink, [0, 0.147, 0.153], [0.076, 0.059, 0.073], [0.34, 0, 0], 0.017)
  b.box(orange, [0, 0.154, 0.184], [0.041, 0.027, 0.012], [0.33, 0, 0])
  b.box(ink, [0, 0.092, -0.048], [0.114, 0.039, 0.318], undefined, 0.019)
  b.oval(white, [0, 0.135, -0.066], [0.065, 0.057, 0.146])
  b.oval(0x9bb0c0, [0, 0.17, -0.052], [0.067, 0.067, 0.109])
  b.oval(ink, [0, 0.186, -0.007], [0.071, 0.083, 0.086])
  for (const j of [0, 1]) {
    b.box(navy, [0, 0.177 + j * 0.027, -0.141 + j * 0.053], [0.122, 0.023, 0.027], [-0.49, 0, 0])
    b.box(
      steel,
      [s * 0.052, 0.185 + j * 0.026, -0.135 + j * 0.051],
      [0.047, 0.018, 0.02],
      [-0.43, 0, s * 0.24],
    )
  }
  b.oval(steel, [s * 0.066, 0.182, -0.018], [0.012, 0.024, 0.024])
  b.oval(ink, [s * 0.074, 0.182, -0.018], [0.007, 0.013, 0.013])
  b.finish()
  const cuff = group(foot, 0, 0.191, -0.014)
  const shell = build(cuff, mat)
  shell.loft(0x203449, [
    [0, 0.061, 0.069],
    [0.037, 0.071, 0.078],
    [0.098, 0.072, 0.079],
    [0.147, 0.076, 0.081],
  ])
  shell.box(orange, [0, 0.063, 0.069], [0.078, 0.134, 0.034], undefined, 0.015)
  shell.box(ink, [0, 0.079, 0.087], [0.023, 0.095, 0.008])
  shell.box(steel, [0, 0.067, 0.093], [0.014, 0.05, 0.01])
  for (const j of [0, 1, 2]) {
    const y = 0.037 + j * 0.047
    shell.loft(j === 2 ? ink : mid, [
      [y - 0.011, 0.075, 0.087],
      [y - 0.009, 0.078, 0.09],
      [y + 0.009, 0.078, 0.09],
      [y + 0.011, 0.075, 0.087],
    ])
    shell.box(j === 2 ? lime : white, [s * 0.075, y, 0], [0.023, 0.028, 0.06], undefined, 0.009)
    shell.box(steel, [s * 0.088, y, 0], [0.009, 0.013, 0.031])
  }
  shell.finish()
  const up = v(0, 1, 0)
  return (leg, frame) => {
    // Boot pivots at the ankle and follows shin flex within its travel.
    const shin = leg.knee.clone().sub(leg.ankle).normalize().applyQuaternion(leg.tip.clone().invert())
    const target = new T.Quaternion().setFromUnitVectors(up, shin)
    cuff.quaternion.identity().rotateTowards(target, 0.61)
    const weight = leg.load * frame.pressure
    blade(
      frame.carve * (0.33 + weight),
      frame.flightWeight * 0.48 + weight * (frame.kneeFlex - 0.14) + 0.64 * leg.load * (frame.pressure - 1),
    )
  }
}
function handGear(hand, mat, s) {
  const b = build(hand, mat)
  b.line(
    navy,
    [
      [0, 0.09, 0],
      [s * 0.06, 0.087, 0.042],
      [s * 0.065, 0.045, 0.08],
      [0, -0.025, 0.063],
      [0, -0.035, 0],
    ],
    0.01,
  )
  for (const j of [-1, 0, 1])
    b.box(mid, [s * 0.052, 0.026 * j, 0.029], [0.027, 0.018, 0.051], [0, s * 0.39, 0], 0.007)
  b.oval(ink, [0, 0, 0], [0.064, 0.077, 0.071])
  b.box(navy, [0, 0, 0.044], [0.099, 0.083, 0.059], [0, 0, 0], 0.024)
  for (let j = 0; j < 4; j++) b.oval(ink, [0, 0.04 - j * 0.023, -0.043], [0.058, 0.016, 0.031])
  b.oval(mid, [-0.033 * s, 0.027, -0.032], [0.036, 0.03, 0.046])
  b.box(lime, [0, 0.03, 0.072], [0.061, 0.012, 0.006])
  b.finish()
  const pole = group(hand),
    p = build(pole, mat)
  p.line(
    ink,
    [
      [0, 0.1, 0],
      [0, -0.143, 0],
    ],
    0.02,
  )
  p.line(
    steel,
    [
      [0, -0.14, 0],
      [0, -1.284, 0],
    ],
    0.009,
  )
  p.line(
    ink,
    [
      [0, -0.14, 0],
      [0, -0.89, 0],
    ],
    0.012,
  )
  p.line(
    lime,
    [
      [0, -0.28, 0],
      [0, -0.49, 0],
    ],
    0.013,
  )
  p.part(new T.TorusGeometry(0.049, 0.006, 6, 30), ink, [0, -1.2, 0], [Math.PI / 2, 0, 0])
  for (let i = 0; i < 3; i++) p.box(ink, [0, -1.2, 0], [0.011, 0.009, 0.099], [0, (i * Math.PI) / 3, 0])
  p.oval(steel, [0, -1.301, 0], [0.005, 0.019, 0.005])
  p.oval(ink, [0, -1.27, 0], [0.014, 0.047, 0.014])
  p.finish()
  return pole
}

function jacket(torso, mat, gear) {
  const b = build(torso, mat)
  b.loft(
    orange,
    [
      [-0.052, 0, 0],
      [-0.048, 0.218, 0.157],
      [-0.033, 0.235, 0.164],
      [0.012, 0.229, 0.166],
      [0.044, 0.241, 0.164],
      [0.071, 0.235, 0.154],
      [0.099, 0.228, 0.155],
      [0.145, 0.212, 0.143],
      [0.196, 0.208, 0.139],
      [0.247, 0.221, 0.146],
      [0.295, 0.232, 0.153],
      [0.369, 0.245, 0.16],
      [0.412, 0.254, 0.15],
      [0.461, 0.258, 0.136],
      [0.508, 0.229, 0.118],
      [0.54, 0.168, 0.105],
      [0.564, 0.101, 0.098],
      [0.57, 0, 0],
    ],
    0.031,
  )
  b.loft(
    crimson,
    [
      [-0.061, 0.212, 0.149],
      [-0.055, 0.228, 0.159],
      [-0.03, 0.234, 0.168],
    ],
    0.014,
  )

  // Hem binding, waterproof zips and the folded storm collar.
  b.loft(
    ink,
    [
      [-0.063, 0.226, 0.16],
      [-0.058, 0.233, 0.167],
      [-0.05, 0.234, 0.168],
    ],
    0.011,
  )
  for (const s of [-1, 1]) {
    b.line(
      0x782011,
      [
        [s * 0.193, 0.056, -0.104],
        [s * 0.168, 0.121, -0.11],
        [s * 0.13, 0.182, -0.126],
      ],
      0.006,
    )
    b.box(steel, [s * 0.139, 0.169, -0.132], [0.012, 0.041, 0.011], [0.09, 0, s * 0.49])
    b.line(
      0xef4813,
      [
        [s * 0.07, 0.36, -0.16],
        [s * 0.088, 0.432, -0.141],
        [s * 0.073, 0.513, -0.122],
      ],
      0.006,
    )
    b.line(
      0x80200c,
      [
        [s * 0.157, 0.023, 0.126],
        [s * 0.114, 0.068, 0.144],
        [s * 0.079, 0.118, 0.154],
      ],
      0.003,
    )
  }
  b.box(steel, [0, 0.473, -0.143], [0.019, 0.046, 0.014], [0.29, 0, 0])
  b.box(lime, [0, 0.453, -0.15], [0.01, 0.025, 0.007], [0.29, 0, 0])
  b.line(
    ink,
    [
      [0, 0.011, -0.17],
      [0, 0.173, -0.154],
      [0, 0.39, -0.166],
      [0, 0.545, -0.11],
    ],
    0.009,
  )
  b.oval(ink, [0, 0.566, 0], [0.119, 0.128, 0.104])
  b.loft(
    0xd4350b,
    [
      [0.402, 0.122, 0.046, 0.126],
      [0.43, 0.183, 0.088, 0.136],
      [0.47, 0.207, 0.097, 0.134],
      [0.498, 0.202, 0.095, 0.124],
      [0.522, 0.173, 0.106, 0.107],
      [0.536, 0.143, 0.074, 0.103],
    ],
    0.022,
  )
  b.loft(
    0xfd5613,
    [
      [0.477, 0.171, 0.099, 0.127],
      [0.495, 0.196, 0.113, 0.124],
      [0.505, 0.193, 0.108, 0.119],
      [0.527, 0.18, 0.119, 0.102],
      [0.55, 0.165, 0.085, 0.086],
      [0.567, 0.125, 0.073, 0.079],
    ],
    0.026,
  )
  b.line(
    orange,
    [
      [-0.17, 0.53, 0.049],
      [-0.111, 0.519, 0.196],
      [0, 0.512, 0.216],
      [0.111, 0.52, 0.188],
      [0.17, 0.53, 0.049],
    ],
    0.023,
  )
  b.line(
    crimson,
    [
      [-0.169, 0.47, 0.17],
      [0, 0.428, 0.228],
      [0.178, 0.474, 0.164],
    ],
    0.005,
  )
  for (const s of [-1, 1]) {
    b.oval(shell, [s * 0.199, 0.454, -0.008], [0.093, 0.085, 0.101])
    b.line(
      0xce320e,
      [
        [s * 0.273, 0.43, 0.043],
        [s * 0.25, 0.498, 0.061],
        [s * 0.211, 0.532, 0.023],
        [s * 0.183, 0.507, -0.064],
      ],
      0.005,
    )
    b.line(
      crimson,
      [
        [s * 0.199, 0.023, 0.09],
        [s * 0.188, 0.205, 0.067],
        [s * 0.198, 0.371, 0.095],
      ],
      0.005,
    )
    b.line(
      ink,
      [
        [s * 0.195, 0.033, 0.11],
        [s * 0.157, 0.248, 0.13],
        [s * 0.198, 0.433, 0.121],
        [s * 0.172, 0.53, 0.063],
        [s * 0.143, 0.509, -0.099],
        [s * 0.134, 0.324, -0.153],
        [s * 0.214, 0.101, -0.056],
      ],
      0.023,
    )
    b.line(
      steel,
      [
        [s * 0.204, 0.089, 0.115],
        [s * 0.172, 0.254, 0.15],
        [s * 0.209, 0.428, 0.139],
      ],
      0.004,
    )
    b.box(ink, [s * 0.18, 0.162, 0.13], [0.079, 0.074, 0.044], [0, s * 0.48, s * 0.12])
    b.box(steel, [s * 0.186, 0.167, 0.152], [0.064, 0.027, 0.018], [0, s * 0.48, s * 0.12])
    b.box(white, [s * 0.212, 0.407, 0.118], [0.034, 0.017, 0.022], [0, s * 0.26, 0])
  }
  b.line(
    ink,
    [
      [-0.141, 0.382, -0.154],
      [0, 0.374, -0.174],
      [0.141, 0.382, -0.154],
    ],
    0.013,
  )
  // Shaped back protector with a bound edge, compression straps and pulls.
  b.loft(
    navy,
    [
      [0.043, 0.071, 0.025, 0.173],
      [0.057, 0.121, 0.068, 0.173],
      [0.096, 0.15, 0.078, 0.166],
      [0.17, 0.154, 0.081, 0.167],
      [0.22, 0.133, 0.082, 0.169],
      [0.36, 0.144, 0.078, 0.164],
      [0.421, 0.132, 0.062, 0.16],
      [0.434, 0.1, 0.051, 0.15],
    ],
    0,
  )
  b.loft(
    0x243c53,
    [
      [0.078, 0.076, 0.019, 0.212],
      [0.095, 0.116, 0.038, 0.211],
      [0.18, 0.139, 0.051, 0.208],
      [0.237, 0.125, 0.048, 0.21],
      [0.351, 0.125, 0.04, 0.211],
      [0.367, 0.11, 0.032, 0.209],
      [0.384, 0.089, 0.013, 0.208],
    ],
    0,
  )
  for (const s of [-1, 1]) {
    b.line(
      ink,
      [
        [0, 0.065, 0.225],
        [s * 0.104, 0.082, 0.238],
        [s * 0.144, 0.14, 0.211],
        [s * 0.13, 0.28, 0.206],
        [s * 0.136, 0.376, 0.192],
        [s * 0.079, 0.434, 0.169],
      ],
      0.011,
    )
    b.line(
      steel,
      [
        [s * 0.107, 0.083, 0.246],
        [s * 0.142, 0.154, 0.226],
        [s * 0.13, 0.274, 0.22],
        [s * 0.134, 0.369, 0.206],
      ],
      0.003,
    )
    b.line(
      ink,
      [
        [s * 0.161, 0.122, 0.136],
        [s * 0.128, 0.129, 0.229],
        [s * 0.095, 0.152, 0.25],
        [s * 0.111, 0.245, 0.231],
        [s * 0.159, 0.252, 0.137],
      ],
      0.012,
    )
    b.box(steel, [s * 0.119, 0.276, 0.233], [0.023, 0.031, 0.018], [0.15, s * 0.4, 0])
    b.line(
      orange,
      [
        [s * 0.121, 0.27, 0.239],
        [s * 0.108, 0.23, 0.243],
        [s * 0.128, 0.224, 0.233],
        [s * 0.121, 0.27, 0.238],
      ],
      0.004,
    )
    b.line(
      navy,
      [
        [s * 0.092, 0.396, 0.153],
        [s * 0.141, 0.462, 0.143],
        [s * 0.177, 0.485, 0.101],
      ],
      0.024,
    )
  }
  for (const y of [0.106, 0.314]) {
    b.line(
      ink,
      [
        [-0.152, y, 0.12],
        [-0.129, y, 0.218],
        [0, y, 0.257],
        [0.129, y, 0.218],
        [0.152, y, 0.12],
      ],
      0.015,
    )
    b.line(
      mid,
      [
        [-0.124, y, 0.233],
        [0, y, 0.272],
        [0.124, y, 0.233],
      ],
      0.003,
    )
  }
  b.line(
    orange,
    [
      [0.024, 0.167, 0.261],
      [0.056, 0.206, 0.263],
      [0.088, 0.168, 0.251],
    ],
    0.006,
  )
  b.line(
    white,
    [
      [0.053, 0.165, 0.264],
      [0.073, 0.19, 0.261],
      [0.094, 0.165, 0.251],
    ],
    0.004,
  )
  b.box(white, [0.06, 0.144, 0.261], [0.05, 0.007, 0.005])
  b.finish()
  const rifle = group(torso, -0.204, 0.02, 0.274)
  rifle.rotation.z = -0.525
  rifle.scale.set(0.83, 0.92, 0.82)
  const r = build(rifle, gear)
  r.box(ink, [0, 0.012, 0], [0.144, 0.046, 0.066])
  r.box(0x503729, [0.003, 0.123, 0], [0.112, 0.207, 0.058], [0, 0, 0.054], 0.019)
  r.box(navy, [-0.014, 0.137, 0.024], [0.084, 0.159, 0.024])
  r.box(ink, [-0.032, 0.341, 0], [0.048, 0.329, 0.063])
  r.box(steel, [-0.032, 0.404, 0.034], [0.036, 0.228, 0.017])
  r.box(ink, [0.039, 0.249, 0], [0.056, 0.145, 0.058], [0, 0, 0.31])
  r.box(navy, [0.014, 0.5, 0], [0.075, 0.179, 0.052])
  r.box(ink, [0.074, 0.478, 0], [0.071, 0.068, 0.043])
  r.line(
    ink,
    [
      [-0.03, 0.495, 0],
      [-0.03, 1.109, 0],
    ],
    0.016,
  )
  r.line(
    steel,
    [
      [-0.03, 0.572, 0.012],
      [-0.03, 1.069, 0.012],
    ],
    0.005,
  )
  r.line(
    ink,
    [
      [-0.03, 1.045, 0],
      [-0.03, 1.121, 0],
    ],
    0.024,
  )
  r.box(ink, [-0.065, 1.075, 0], [0.052, 0.045, 0.037])
  r.box(orange, [-0.031, 1.054, 0], [0.041, 0.013, 0.041])
  for (const y of [0.147, 0.515]) r.box(ink, [0, y, 0.035], [0.137, 0.039, 0.023])
  for (const y of [0.147, 0.515]) {
    r.box(steel, [0.043, y, 0.05], [0.032, 0.027, 0.012])
    r.box(ink, [0.043, y, 0.057], [0.021, 0.014, 0.007])
    r.line(
      navy,
      [
        [-0.056, y, 0.035],
        [-0.073, y, -0.013],
        [-0.068, y, -0.092],
      ],
      0.014,
    )
  }
  r.box(0x9c6344, [0.046, 0.113, 0.031], [0.012, 0.131, 0.007], [0, 0, 0.048])
  r.line(
    steel,
    [
      [-0.049, 0.027, 0.034],
      [-0.041, 0.168, 0.034],
      [-0.013, 0.23, 0.034],
    ],
    0.004,
  )
  r.finish()
}

function helmet(head, mat, sky) {
  const b = build(head, mat)
  // Balaclava, ear pads, wraparound goggle seal and the rear strap.
  b.loft(ink, [
    [-0.178, 0.063, 0.071, -0.03],
    [-0.148, 0.093, 0.102, -0.044],
    [-0.102, 0.111, 0.127, -0.042],
    [-0.055, 0.126, 0.144, -0.029],
    [0.063, 0.113, 0.116, 0],
  ])
  b.oval(0x172639, [0, -0.093, -0.138], [0.096, 0.064, 0.056])
  b.line(
    mid,
    [
      [-0.108, -0.053, -0.103],
      [-0.061, -0.057, -0.171],
      [0, -0.033, -0.19],
      [0.061, -0.057, -0.171],
      [0.108, -0.053, -0.103],
    ],
    0.004,
  )
  for (let i = -3; i <= 3; i++)
    b.oval(ink, [i * 0.014, -0.101, -0.191 + 0.001 * i * i], [0.003, 0.015, 0.003])
  b.oval(0x192535, [0, 0.031, 0], [0.149, 0.147, 0.17])
  b.loft(0x24364b, [
    [0.012, 0.154, 0.177, -0.011],
    [0.054, 0.159, 0.18, -0.011],
    [0.087, 0.155, 0.176, -0.013],
    [0.123, 0.141, 0.156, -0.014],
    [0.157, 0.112, 0.129, -0.018],
    [0.183, 0.077, 0.086, -0.017],
    [0.194, 0.035, 0.044, -0.019],
    [0.197, 0, 0, -0.019],
  ])
  b.loft(ink, [
    [-0.042, 0.144, 0.169, 0],
    [-0.037, 0.156, 0.18, 0],
    [0.027, 0.161, 0.187, 0],
    [0.031, 0.155, 0.183, 0],
  ])
  for (const s of [-1, 1]) {
    b.oval(0x040913, [s * 0.068, 0.094, 0.14], [0.017, 0.018, 0.047], [0.66, 0, 0])
    b.oval(0x040913, [s * 0.102, 0.088, 0.117], [0.012, 0.015, 0.043], [0.66, 0, 0])
    b.line(
      steel,
      [
        [s * 0.116, 0.055, 0.117],
        [s * 0.14, 0.079, 0.065],
        [s * 0.139, 0.102, -0.045],
        [s * 0.12, 0.118, -0.103],
      ],
      0.003,
    )
    b.line(
      orange,
      [
        [s * 0.146, -0.012, 0.072],
        [s * 0.114, -0.011, 0.137],
        [s * 0.079, -0.009, 0.161],
        [s * 0.032, -0.008, 0.18],
      ],
      0.006,
    )
    b.line(
      0xf2f5ff,
      [
        [s * 0.078, 0.134, 0.115],
        [s * 0.048, 0.152, 0.114],
        [s * 0.024, 0.131, 0.137],
      ],
      0.005,
    )
    b.line(
      ink,
      [
        [s * 0.09, -0.137, -0.052],
        [s * 0.124, -0.094, -0.041],
        [s * 0.136, -0.036, 0.023],
      ],
      0.012,
    )
  }
  b.oval(ink, [0, 0.077, -0.111], [0.15, 0.025, 0.107])
  b.oval(ink, [0, 0.009, -0.099], [0.161, 0.087, 0.111])
  b.oval(ink, [0, 0.008, 0], [0.16, 0.034, 0.182])
  for (const s of [-1, 1]) {
    b.oval(ink, [s * 0.125, -0.029, 0], [0.036, 0.078, 0.073])
    for (let j = 0; j < 2; j++)
      b.oval(ink, [s * (0.044 + j * 0.039), 0.176 - 0.015 * j, 0.007], [0.009, 0.015, 0.069])
    b.line(
      mid,
      [
        [s * 0.143, 0.031, 0.067],
        [s * 0.116, 0.032, 0.135],
        [s * 0.059, 0.032, 0.168],
        [0, 0.032, 0.179],
      ],
      0.004,
    )
    b.line(
      white,
      [
        [s * 0.138, 0.014, 0.088],
        [s * 0.104, 0.015, 0.141],
        [s * 0.049, 0.015, 0.176],
      ],
      0.006,
    )
  }
  b.box(ink, [0, 0.021, 0.175], [0.047, 0.082, 0.021])
  b.box(lime, [0, 0.039, 0.19], [0.024, 0.01, 0.005])
  b.finish()
  const lens = new T.Mesh(
    new T.SphereGeometry(1, 40, 24),
    new T.MeshStandardMaterial({ color: 0x19b2ee, metalness: 0.63, roughness: 0.16 }),
  )
  lens.scale.set(0.156, 0.064, 0.079)
  lens.position.set(0, 0.009, -0.146)
  head.add(lens)
  // Sample the mountain plate with a curved reflection on the goggle surface.
  lens.material.customProgramCacheKey = () => 'goggle-reflection'
  lens.material.onBeforeCompile = (shader) => {
    shader.uniforms.reflection = { value: sky }
    shader.fragmentShader =
      'uniform sampler2D reflection;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
     vec3 reflected = texture2D(reflection, vec2(.5 + normal.x*.4,.46-normal.y*.52)).rgb;
     outgoingLight = outgoingLight*.25+reflected*mix(vec3(.08,.56,.97),vec3(.82,.35,.15),smoothstep(.05,.78,normal.y))+vec3(.006,.04,.139);
     outgoingLight += vec3(.3,.59,.83)*pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
     #include <opaque_fragment>`,
      )
  }
}

export function skier(sky) {
  const root = group(),
    pivot = group(root, 0, 0.89),
    body = group(pivot, 0, -0.89)
  const cloth = clothing(),
    gear = hardware(sky)
  const torso = group(body),
    head = group(torso, 0, 0.692, -0.049)
  root.name = 'Freestyle skier'
  torso.name = 'Jacket and harness'
  head.name = 'Helmet'
  jacket(torso, cloth, gear)
  helmet(head, gear, sky)
  head.scale.set(0.884, 0.944, 0.925)
  const pelvis = group(body)
  const seat = build(pelvis, cloth)
  seat.oval(navy, [0, -0.018, 0.006], [0.211, 0.117, 0.143])
  for (const s of [-1, 1]) seat.oval(0x203246, [s * 0.093, -0.043, 0.014], [0.12, 0.123, 0.134])
  seat.finish()
  const sides = [-1, 1].map((s) => {
    const foot = group(body),
      hand = group(body)
    foot.name = (s === 1 ? 'Right' : 'Left') + ' ski'
    const flex = equipment(foot, gear, s)
    handGear(hand, gear, s)
    return { s, foot, hand, flex, leg: sleeve(body, cloth, false, s), arm: sleeve(body, cloth, true, s) }
  })
  function pose(r, t, slopeUp) {
    const frame = motion(r, t, slopeUp)
    pivot.quaternion.copy(frame.pivot)
    pelvis.position.copy(frame.hips)
    pelvis.quaternion.copy(frame.pelvis)
    torso.position.copy(frame.hips)
    torso.quaternion.copy(frame.torso)
    head.quaternion.copy(frame.head)
    for (let i = 0; i < 2; i++) {
      const { foot, hand, leg, arm } = sides[i],
        p = frame.limbs[i]
      foot.position.copy(p.ski)
      foot.quaternion.copy(p.tip)
      hand.position.copy(p.palm)
      hand.quaternion.copy(p.grip)
      sides[i].flex(p, frame)
      leg(p.hip, p.knee, p.ankle.clone().lerp(p.knee, 0.205))
      arm(p.shoulder, p.elbow, p.palm)
    }
    return frame
  }
  return { root, pose, sides }
}
