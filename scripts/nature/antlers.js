import * as T from 'three'
import { blend, color, geometry, mesh, smoothSeam, tau, vec } from './pelt.js'

export function taper(parent, mat, path, radius, tint, { rings = 22, n = 10, flute = 0 } = {}) {
  const curve = new T.CatmullRomCurve3(path.map((p) => vec(...p)))
  const { normals, binormals } = curve.computeFrenetFrames(rings, false)
  const pos = [],
    cols = [],
    uv = [],
    ix = []
  for (let j = 0; j <= rings; j++) {
    const t = j / rings,
      center = curve.getPointAt(t)
    for (let i = 0; i <= n; i++) {
      const a = (tau * i) / n
      const ridge = Math.pow(
        0.5 + 0.5 * Math.cos(27 * tau * t + 0.73 * Math.sin(a) + 1.7 * Math.sin(t * 33)),
        2,
      )
      const rad =
        radius(t) *
        (1 + flute * (0.032 * Math.cos(3 * a) + 0.047 * ridge - 0.021 * Math.cos(71 * a + 27 * t)))
      const pt = center
        .clone()
        .addScaledVector(normals[j], rad * Math.cos(a))
        .addScaledVector(binormals[j], rad * Math.sin(a))
      pos.push(pt.x, pt.y, pt.z)
      const col = typeof tint === 'function' ? tint(t, a) : color(tint)
      col
        .multiplyScalar(1 + flute * (0.31 * ridge - 0.23 * Math.pow(Math.cos(t * 31), 20)))
        .toArray(cols, cols.length)
      uv.push(t, i / n)
      const k = j * (n + 1) + i
      if (i < n && j < rings) ix.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
    }
  }
  const geo = geometry(pos, ix, cols, uv)
  smoothSeam(geo, n)
  return mesh(parent, geo, mat)
}

export function curl(head, mat, side) {
  const path = []
  // Horn bases hug the crown. Each tip sweeps forward outside the cheek.
  for (let i = 0; i <= 55; i++) {
    const t = i / 55,
      a = 0.55 + 5.07 * t
    path.push([
      -0.038 + 0.161 * Math.cos(a) - 0.04 * Math.sin(Math.PI * t) - 0.077 * (1 - t),
      0.022 + 0.17 * Math.sin(a) + 0.028 * (1 - t),
      side * (0.064 + 0.18 * Math.sqrt(t) + 0.014 * Math.sin(6 * t)),
    ])
  }
  taper(
    head,
    mat,
    path,
    (t) => {
      const annulus = Math.exp(-((Math.sin(24 * t + 0.61 * Math.sin(t * 13)) / 0.24) ** 2))
      return (0.007 + 0.075 * (1 - t) ** 0.67) * (1 - 0.063 * annulus)
    },
    (t, a) => blend(0x483326, 0xc8ac84, 0.09 + t * 0.87 + 0.18 * Math.cos(a)),
    { n: 26, rings: 176, flute: 1.16 },
  )
}

export function palm(head, mat, s) {
  const mirror = (points) => points.map(([x, y, z]) => [x, y, z * s])
  const beam = (path, r, palm = false) =>
    taper(
      head,
      mat,
      mirror(path),
      (t) => r * (1 - t * 0.98) ** 0.7 * (palm ? 0.22 + 0.78 * T.MathUtils.smoothstep(t, 0, 0.23) : 1),
      (t) => blend(0x68452b, 0xe2c598, (palm ? 0.57 : 0.15) + 0.76 * t),
      { n: 14, flute: 0.35 },
    )
  taper(
    head,
    mat,
    mirror([
      [0.054, 0.091, 0.046],
      [0.07, 0.15, 0.158],
      [0.032, 0.165, 0.25],
      [-0.067, 0.219, 0.318],
      [-0.162, 0.281, 0.39],
    ]),
    (t) => (0.026 + 0.021 * Math.sin(t * 2.7)) * (1 - 0.93 * T.MathUtils.smoothstep(t, 0.76, 1)),
    (t) => blend(0x4f3627, 0xad8253, t),
    { n: 20, flute: 0.37 },
  )
  // A broad cupped palm with scallops between the tines. Grow each
  // tine separately so it rounds over and sweeps away from the palm.
  const points = [],
    colors = [],
    uv = [],
    indices = [],
    N = 98,
    M = 12
  const tines = [0.054, 0.164, 0.327, 0.47, 0.612, 0.802, 0.944]
  const crown = (u) => tines.reduce((h, k) => h + Math.exp(-(((u - k) / 0.042) ** 2)), 0)
  function edge(u, t, face) {
    const broad = Math.sin(u * Math.PI) ** 0.62
    const ridge = 0.009 * Math.sin(39 * u + 0.44 * t)
    const scallop = 0.031 * crown(u) * t ** 3
    const half = 0.021 - 0.013 * t + 0.39 * scallop
    return [
      -0.29 + 0.419 * u + (u - 0.5) * 0.08 * t,
      0.309 - 0.153 * u + (0.139 * broad + ridge) * t + scallop + face * half,
      s * (0.32 + 0.068 * (1 - u) - 0.059 * broad + (0.19 * broad + 0.04) * t + scallop - face * half),
    ]
  }
  const stride = N + 1,
    count = stride * (M + 1)
  for (let f = 0; f < 2; f++)
    for (let j = 0; j <= M; j++)
      for (let i = 0; i <= N; i++) {
        const u = i / N,
          t = j / M
        points.push(...edge(u, t, f ? 1 : -1))
        blend(
          0x654129,
          0xc5a16d,
          t * 0.89 + 0.08 + 0.1 * Math.cos(43 * u) + 0.043 * Math.sin(t * 13 + u * 72),
        ).toArray(colors, colors.length)
        uv.push(u, t)
        const k = f * count + j * stride + i
        if (j < M && i < N) {
          const b = k + 1,
            c = k + stride
          if (f) indices.push(k, c, b, b, c, c + 1)
          else indices.push(k, b, c, b, c + 1, c)
        }
      }
  function rim(a, b) {
    indices.push(a, a + count, b, b, a + count, b + count)
  }
  for (let i = 0; i < N; i++) {
    rim(i, i + 1)
    rim(M * stride + i + 1, M * stride + i)
  }
  for (let j = 0; j < M; j++) {
    rim((j + 1) * stride, j * stride)
    rim(j * stride + N, (j + 1) * stride + N)
  }
  if (s < 0) indices.reverse()
  mesh(head, geometry(points, indices, colors, uv), mat)
  for (const [i, u] of tines.entries()) {
    const joint = (t) => {
      const [x, y, z] = edge(u, t, 0)
      return [x, y, s * z]
    }
    const [x, y, z] = joint(1)
    const h = 0.054 + 0.091 * Math.sin(Math.PI * u) + 0.027 * Math.cos(i * 9 + s)
    const sweep = (u - 0.5) * 0.15 + 0.022 * Math.sin(i * 4 + s)
    beam(
      [
        joint(0.8),
        joint(0.97),
        [x + sweep * 0.35, y + h * 0.38, z + 0.028],
        [x + sweep, y + h, z + 0.041 + 0.02 * Math.sin(15 * u)],
      ],
      0.021,
      true,
    )
  }
  for (let i = 0; i < 3; i++) {
    const x = 0.19 + 0.03 * i
    beam(
      [
        [0.028, 0.165, 0.213],
        [0.1, 0.175, 0.277],
        [x, 0.19 + 0.027 * i, 0.389 - 0.049 * i],
        [x + 0.052, 0.235 + 0.037 * i, 0.397 - 0.048 * i],
      ],
      0.024,
    )
  }
}

// A mature bull's swept beam with brow, bez, trez, sword and forked crown.
// Dimensions are in the unscaled frame of the skull. The two sides differ
// slightly in spread, tip height and rake.
export function rack(head, mat, s) {
  const beam = [
    [-0.012, 0.093, 0.054],
    [0.004, 0.16, 0.095],
    [0.018, 0.212, 0.158],
    [-0.028, 0.27, 0.23],
    [-0.151, 0.337, 0.309],
    [-0.312, 0.414, 0.373],
    [-0.475, 0.501, 0.417],
    [-0.61, 0.59, 0.4],
    [-0.713, 0.704, 0.363],
  ]
  const tine = (path, base, tip) => {
    taper(
      head,
      mat,
      path.map(([x, y, z]) => [x * (1 + 0.035 * s), y * (1 - 0.02 * s), z * s * (1 + 0.035 * s)]),
      (t) => 0.001 + base * (1 - t) ** (tip ? 0.68 : 0.43),
      (t, a) => blend(0x69452d, 0xe9d7ae, (tip ? 0.28 : 0.12) + 0.61 * t + 0.095 * Math.sin(a * 5 + t * 11)),
      { n: 14, rings: path.length * 6, flute: 0.88 },
    )
  }
  tine(beam, 0.031, false)
  tine([beam[1], [0.084, 0.178, 0.125], [0.177, 0.197, 0.165], [0.267, 0.258, 0.17]], 0.021, true)
  tine([beam[2], [0.079, 0.267, 0.18], [0.142, 0.335, 0.17], [0.191, 0.41, 0.148]], 0.018, true)
  tine([beam[4], [-0.104, 0.421, 0.3], [-0.028, 0.508, 0.26], [0.016, 0.587, 0.2]], 0.019, true)
  tine([beam[5], [-0.293, 0.546, 0.384], [-0.231, 0.71, 0.343], [-0.189, 0.802, 0.289]], 0.023, true)
  tine([beam[6], [-0.478, 0.591, 0.404], [-0.445, 0.7, 0.39], [-0.429, 0.791, 0.348]], 0.018, true)
}
