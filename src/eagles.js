import * as T from 'three'
import {
  vec,
  blend,
  geometry,
  mesh,
  oval,
  loft,
  finish,
  group,
  solid,
  coat,
  guardHairs,
  tau,
} from './pelt.js'
import { taper } from './antlers.js'
import { mix } from './terrain.js'
const { sin, cos, PI, pow } = Math

// A feather bends along its shaft, with two cambered asymmetric vanes.
// Closely spaced vertices at the centre mark the rachis. All feathers
// on the same limb share a single geometry and draw call after batching.
function feather(parent, mat, from, to, width, shade, bend = 0, primary = false) {
  const points = [],
    colors = [],
    uv = [],
    indices = []
  const [x, y, z] = from,
    dx = to[0] - x,
    dz = to[2] - z
  const length = Math.hypot(dx, dz)
  const sections = [-1, -0.68, -0.26, -0.045, 0, 0.045, 0.36, 0.7, 1]
  const rows = primary ? 20 : 11
  for (let j = 0; j <= rows; j++) {
    const f = j / rows
    const arc = sin(f * PI),
      tapered = primary ? 1 - 0.45 * T.MathUtils.smoothstep(f, 0.48, 0.86) : 1
    const vane = width * tapered * (0.032 + pow(Math.max(0, sin(PI * f ** 1.35)), primary ? 0.42 : 0.28))
    for (const t of sections) {
      const lateral = vane * t * (t < 0 ? 0.82 : 1.14) * (1 + 0.017 * sin(f * 39 + z * 127))
      const across = lateral + bend * arc
      const u = x + f * dx - (dz * across) / length,
        v = z + f * dz + (dx * across) / length
      const h = mix(y, to[1], f) + arc * width * 0.22 + vane * (0.155 - 0.28 * t * t + 0.07 * t)
      points.push(u, h, v)
      const c = new T.Color(shade)
      const stripe = t === 0 ? 1.54 : Math.abs(t) === 1 ? 1.38 : 1
      c.multiplyScalar(stripe * (0.63 + 0.59 * f + 0.116 * sin(f * 31 + z * 138 + t * 4)))
      c.toArray(colors, colors.length)
      uv.push(f * 0.68 - Math.abs(t) * 0.15, t * 0.27 + z)
    }
  }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < sections.length - 1; j++) {
      const a = i * sections.length + j,
        b = a + sections.length
      indices.push(a, a + 1, b, b, a + 1, b + 1)
    }
  mesh(parent, geometry(points, indices, colors, uv), mat)
}

function wing(body, p, s) {
  const arm = group(body, 0.035, 0.023, s * 0.078)
  // Model the right wing once in local positive Z, mirror with the skeleton.
  arm.scale.z = s
  const hand = group(arm, 0.045, 0.006, 0.443)
  const leading = (root, sections) => {
    const bone = loft(
      root,
      p.coat,
      sections,
      (_, u, v, f) => blend(p.dark, p.covert, 0.31 + 0.43 * u + 0.17 * f + 0.07 * cos(f * 76 + u * 4)),
      { n: 26, sub: 12, vertical: true },
    )
    bone.geometry.rotateY(-PI / 2)
    guardHairs(bone, p.fringe, vec(-1, 0, 0.38), 15900, 0.012)
  }
  leading(arm, [
    [-0.064, 0, 0.045, 0.099, 0],
    [0.03, 0, 0.044, 0.108, -0.018],
    [0.17, -0.006, 0.034, 0.115, -0.021],
    [0.31, 0, 0.028, 0.102, -0.003],
    [0.427, 0.006, 0.029, 0.076, -0.06],
    [0.493, 0.003, 0.012, 0.029, -0.082],
  ])
  leading(hand, [
    [-0.051, 0, 0.025, 0.077, -0.011],
    [0.01, 0.002, 0.028, 0.077, -0.023],
    [0.115, 0.004, 0.026, 0.072, -0.022],
    [0.202, 0.008, 0.018, 0.053, 0.009],
    [0.279, 0.013, 0.005, 0.012, 0.024],
  ])
  // Secondaries form the rounded trailing edge from body to carpus.
  for (let i = 0; i < 15; i++) {
    const t = i / 14,
      a = 0.446 * t
    feather(
      arm,
      p.feather,
      [0.017 + 0.026 * t, 0, a],
      [-0.267 - 0.067 * sin(PI * t) + 0.018 * t, -0.033 + 0.026 * t, a + 0.024],
      0.034 + 0.006 * sin(t * PI),
      p.flight,
      0.017,
    )
  }
  // Spread, individually slotted outer primaries. The foremost feather is
  // shorter than the next two, which give the eagle its long, broad hand.
  const tips = [
    [-0.308, 0.069],
    [-0.31, 0.136],
    [-0.308, 0.208],
    [-0.292, 0.291],
    [-0.264, 0.39],
    [-0.21, 0.477],
    [-0.142, 0.526],
    [-0.065, 0.558],
    [0.019, 0.532],
    [0.088, 0.464],
  ]
  for (let i = 0; i < tips.length; i++) {
    const [x, z] = tips[i],
      t = i / 9
    feather(
      hand,
      p.feather,
      [-0.029 + 0.049 * t, -0.009, 0.028 + 0.163 * t],
      [x, -0.029 + 0.044 * t + 0.039 * t * t, z],
      0.045 + 0.012 * sin(PI * t),
      p.primary,
      0.012 - 0.036 * t,
      true,
    )
  }
  // Offset the two rows of overlapping coverts above and below the quills.
  for (const face of [-1, 1]) {
    for (let row = 0; row < 2; row++) {
      for (let j = 0; j < 19; j++) {
        const f = j / 18,
          z = f * 0.441,
          y = face * (0.013 + 0.008 * row)
        feather(
          arm,
          p.feather,
          [0.072, 0.012 * face, z],
          [-0.195 + 0.113 * row + 0.049 * f, y - 0.009, z + 0.026],
          0.023,
          p.covert,
          0.004,
        )
      }
      for (let j = 0; j < 11; j++) {
        const f = j / 10
        feather(
          hand,
          p.feather,
          [0.054, 0.012 * face, 0.176 * f],
          [-0.164 + 0.185 * f + row * 0.034, 0.023 * face, 0.015 + (0.305 - 0.064 * row) * f],
          0.033,
          p.covert,
          -0.007,
        )
      }
    }
  }
  for (let j = 0; j < 3; j++)
    feather(
      hand,
      p.feather,
      [0.072, 0.012, 0.025 + j * 0.018],
      [0.094, 0.023, 0.14 + j * 0.028],
      0.018,
      p.dark,
      0,
      true,
    )
  finish(hand)
  finish(arm)
  return { arm, hand, s }
}

function head(body, p) {
  const { bald } = p
  const skull = group(body, 0.192, 0.026)
  const hood = loft(
    skull,
    p.coat,
    [
      [-0.142, -0.009, 0.071, 0.076],
      [-0.105, -0.006, 0.087, 0.083],
      [-0.063, 0.004, 0.077, 0.071],
      [-0.015, 0.01, 0.066, 0.064],
      [0.038, 0.013, 0.061, 0.061],
      [0.069, 0.008, 0.05, 0.051],
      [0.094, -0.002, 0.027, 0.028],
      [0.097, -0.009, 0.013, 0.013],
    ],
    (pt, u, v, t) =>
      bald
        ? blend(0xbfb4a1, 0xfffaf0, 0.72 + 0.26 * u)
        : blend(0x3a271c, 0xbf8a43, 0.27 + 0.7 * u + 0.14 * sin(v * 29) - 0.69 * t),
    { n: 48, sub: 5, vertical: true },
  )
  guardHairs(hood, p.fringe, vec(-1, -0.29, 0), 37000, 0.009)
  for (let i = 0; i < 26; i++) {
    const a = (i * tau) / 26
    feather(
      skull,
      p.feather,
      [-0.052, 0.004 + 0.062 * cos(a), 0.067 * sin(a)],
      [-0.15 - 0.014 * cos(a * 7), -0.018 + 0.085 * cos(a), 0.078 * sin(a)],
      0.017,
      bald ? 0xede8db : 0x966234,
    )
  }
  // Separate upper hook, lower mandible, gape, nostrils and fleshy cere.
  const bill = bald ? 0xf6ac22 : 0x473e37
  loft(
    skull,
    p.bill,
    [
      [0.056, -0.003, 0.012, 0.026],
      [0.08, -0.002, 0.019, 0.026],
      [0.113, -0.008, 0.018, 0.021],
      [0.134, -0.018, 0.012, 0.012],
      [0.139, -0.037, 0.006, 0.007],
      [0.134, -0.052, 0.001, 0.001],
    ],
    (pt, u, v, t) => blend(0xf6b126, bill, (t - 0.21) * 3.2),
    { n: 30, sub: 5 },
  )
  loft(
    skull,
    p.bill,
    [
      [0.048, -0.012, 0.005, 0.043],
      [0.079, -0.022, 0.013, 0.024],
      [0.109, -0.026, 0.009, 0.017],
      [0.127, -0.03, 0.003, 0.003],
    ],
    bald ? 0xda8a13 : 0x332c28,
    { n: 20, vertical: true },
  )
  const eyes = []
  for (const s of [-1, 1]) {
    oval(skull, p.wet, 0x3e2d18, 0.096, 0.001, s * 0.023, 0.006, 0.0027, 0.002, -0.24)
    taper(
      skull,
      p.bill,
      [
        [0.044, -0.011, s * 0.054],
        [0.067, -0.016, s * 0.038],
        [0.091, -0.02, s * 0.024],
        [0.124, -0.027, s * 0.01],
      ],
      (t) => 0.0018 - 0.0009 * t,
      0x312411,
      { n: 6, rings: 10 },
    )
    const eye = group(skull, 0.054, 0.01, s * 0.057)
    eyes.push(eye)
    eye.rotation.y = s * 0.34
    eye.scale.setScalar(1.08)
    oval(eye, p.wet, 0x241913, 0, 0, 0, 0.013, 0.011, 0.006)
    oval(eye, p.wet, bald ? 0xe2b744 : 0x995e1e, 0.001, 0, 0.004 * s, 0.009, 0.008, 0.004)
    oval(eye, p.wet, 0x080a0c, 0.002, 0, s * 0.007, 0.005, 0.005, 0.002)
    oval(eye, p.wet, 0xfffcf6, 0.004, 0.003, s * 0.009, 0.0013, 0.0013, 0.0007)
    finish(eye)
    taper(
      skull,
      p.coat,
      [
        [0.018, 0.029, s * 0.058],
        [0.04, 0.028, s * 0.059],
        [0.059, 0.023, s * 0.054],
        [0.08, 0.016, s * 0.035],
      ],
      (t) => 0.004 + 0.004 * sin(PI * t),
      bald ? 0xede9dc : 0x654326,
      { rings: 14 },
    )
  }
  finish(skull)
  return { skull, eyes }
}

export function eagle(name) {
  const bald = name === 'Bald eagle'
  const root = group(),
    body = group(root)
  const p = {
    bald,
    coat: coat(),
    feather: coat(),
    bill: solid(0.46),
    wet: solid(0.19),
    fringe: solid(0.88),
    covert: bald ? 0x523c2d : 0x60432d,
    dark: 0x2c211c,
    flight: bald ? 0x493930 : 0x51443b,
    primary: 0x312c2d,
  }
  p.feather.side = p.fringe.side = T.DoubleSide
  const torso = loft(
    body,
    p.coat,
    [
      [-0.285, 0.008, 0.021, 0.028],
      [-0.19, 0.004, 0.067, 0.069],
      [-0.09, -0.007, 0.089, 0.09],
      [0.023, -0.008, 0.104, 0.101],
      [0.089, -0.004, 0.091, 0.087],
      [0.159, 0.015, 0.066, 0.052],
      [0.21, 0.018, 0.04, 0.04],
    ],
    (pt, u, v) => blend(p.dark, p.covert, 0.53 + 0.31 * u + 0.18 * sin(24 * v)),
    { n: 46, vertical: true },
  )
  guardHairs(torso, p.fringe, vec(-1, -0.2, 0), 18700, 0.021)
  const wings = [-1, 1].map((s) => wing(body, p, s))
  const tail = group(body, -0.181, 0, 0)
  const fans = []
  for (const s of [-1, 1]) {
    const fan = group(tail)
    for (let i = 0; i < 6; i++) {
      const t = i / 5
      feather(
        fan,
        p.feather,
        [0.061, 0, s * (0.005 + 0.048 * t)],
        [-0.296 + 0.026 * t * t, 0.018 - 0.029 * t, s * (0.012 + 0.13 * t)],
        0.032,
        bald ? 0xeeeadd : 0x40342e,
      )
    }
    finish(fan)
    fans.push(fan)
    const z = s * 0.039
    oval(body, p.coat, p.covert, -0.124, -0.041, z, 0.094, 0.042, 0.038, 0.18)
    taper(
      body,
      p.bill,
      [
        [-0.143, -0.061, z],
        [-0.187, -0.076, z],
        [-0.215, -0.069, z],
      ],
      (t) => 0.011 - 0.005 * t,
      0xc98919,
    )
    for (let i = -1; i <= 1; i++) {
      const tz = z + i * 0.01
      taper(
        body,
        p.bill,
        [
          [-0.19, -0.066, z],
          [-0.213, -0.081, tz],
          [-0.234, -0.074, tz],
        ],
        (t) => 0.006 - 0.002 * t,
        0xe3a12b,
        { rings: 8, n: 7 },
      )
      taper(
        body,
        p.wet,
        [
          [-0.233, -0.074, tz],
          [-0.244, -0.064, tz],
          [-0.235, -0.056, tz],
        ],
        (t) => 0.004 * (1 - t) + 0.0002,
        0x1a1718,
        { rings: 8, n: 6 },
      )
    }
  }
  const { skull, eyes } = head(body, p)
  finish(body)
  function pose({ clock, flap = 0, bank = 0, phase = clock * tau * 2.45, climb = 0, look = 0 }) {
    const beat = sin(phase),
      fold = 0.5 + 0.5 * cos(phase)
    body.rotation.set(bank, 0, climb + 0.031 * flap * cos(phase), 'YZX')
    body.position.y = 0.011 * sin(clock * 2.1) - 0.021 * flap * beat
    for (const { arm, hand, s } of wings) {
      arm.rotation.x = -s * (0.072 + 0.47 * beat * flap + 0.041 * sin(clock * 3.24 + s) - s * bank * 0.13)
      hand.rotation.set(0.105 * flap * fold, -0.034 - 0.26 * flap * fold, -0.132 * flap * cos(phase), 'YXZ')
      hand.rotateX(-0.136 - 0.43 * flap * sin(phase - 0.94))
    }
    tail.rotation.z = -climb * 0.53 + 0.063 * sin(clock * 2.35)
    for (let i = 0; i < 2; i++) {
      fans[i].rotation.y = (i * 2 - 1) * (0.23 * Math.abs(bank) + 0.109 * climb - 0.06)
      eyes[i].scale.y = 1 - 0.97 * Math.max(0, cos(clock * 2.56 + 1)) ** 222
    }
    skull.rotation.set(-bank * 0.72, look, -0.092 - 0.61 * climb + 0.044 * sin(clock * 2.68), 'YXZ')
  }
  pose({ clock: 0 })
  return { root, body, skull, wings, tail, pose }
}
