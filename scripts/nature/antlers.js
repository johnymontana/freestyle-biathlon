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
    (t) => 0.007 + 0.075 * (1 - t) ** 0.67,
    (t, a) => blend(0x5a4331, 0xc8ac84, 0.09 + t * 0.87 + 0.14 * Math.cos(a)),
    { n: 26, rings: 176, flute: 0.74 },
  )
}

export function palm(head, mat, s) {
  const mirror = (points) => points.map(([x, y, z]) => [x, y, z * s])
  const beam = (path, r) =>
    taper(
      head,
      mat,
      mirror(path),
      (t) => r * (1 - t * 0.98) ** 0.7,
      (t) => blend(0x68452b, 0xe2c598, 0.15 + 0.85 * t),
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
    (t) => 0.026 + 0.021 * Math.sin(t * 2.7),
    (t) => blend(0x4f3627, 0xad8253, t),
    { n: 20, flute: 0.37 },
  )
  // Two ridged faces and a closed rim form the cupped, flattened palm.
  const points = [],
    colors = [],
    uv = [],
    indices = [],
    N = 168,
    M = 19
  function edge(u, t, face) {
    const broad = Math.sin(u * Math.PI) ** 0.62
    // Flute the palm itself into tapered tines with a common curved base.
    const ridge = 0.008 * Math.sin(39 * u + 0.44 * t)
    const a = Math.min(6, Math.floor(u * 7))
    const local = (7 * u - a - 0.5) * 2
    const tine = (1 - Math.abs(local)) ** 1.76
    const h = 0.054 + 0.086 * broad + 0.026 * Math.cos(15 * a + s)
    const extension = t ** 4 * (tine * h)
    const half = 0.022 * (1 - 0.67 * t) * (1 - 0.83 * tine * t ** 4)
    return [
      -0.31 + 0.439 * u + (u - 0.5) * (0.047 * t + 0.94 * extension),
      0.324 - 0.164 * u + (0.123 * broad + ridge) * t + extension + face * half,
      s *
        (0.308 +
          0.078 * (1 - u) -
          0.049 * broad +
          (0.142 * broad + 0.049) * t +
          0.043 * tine * t ** 3 -
          face * half),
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
        if (j < M && i < N) indices.push(k, k + 1, k + stride, k + stride, k + 1, k + stride + 1)
        if (!f && (i === 0 || i === N || j === 0 || j === M)) {
          const d = (j === 0 || j === M) && i < N ? 1 : j < M ? stride : 0
          if (d) indices.push(k, k + count, k + d, k + d, k + count, k + count + d)
        }
      }
  mesh(head, geometry(points, indices, colors, uv), mat)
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
