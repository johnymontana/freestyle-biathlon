// Local axes in metres. X runs toward the muzzle, Y is up, Z spans the shoulders.
import * as T from 'three'
import {
  group,
  loft,
  oval,
  finish,
  vec,
  blend,
  color,
  mesh,
  geometry,
  guardHairs,
  limbFur,
  coat,
  solid,
  tau,
} from './pelt.js'
import { taper } from './antlers.js'
import { footfall, limbSkin, shoulder } from './gait.js'
import { animals, goat } from './wildlife.js'
import { clamp, mix } from './terrain.js'

const { cos, sin, PI, abs } = Math
const band = (x, w) => Math.exp(-(x * x) / (w * w))
const ink = 0x211c1b,
  ivory = 0xf1e4ca
const pelages = [
  [0x322e2c, 0x897e70, 0xd6bd98, 0xf2e6cd],
  [0x181919, 0x403f40, 0x706454, 0xb5aca2],
  [0x5b5651, 0xb4ada4, 0xd5c7ae, 0xfff3da],
  [0x292426, 0x65554b, 0xcd955e, 0xe8d9bd],
]
function pelt(name, variant) {
  const lion = name === 'Mountain lion',
    climber = name === 'Mountain goat',
    wolf = name === 'Gray wolf'
  const palette = climber
    ? [0x8f7e67, 0xd7c7ab, 0xede1ca, 0xfff9ec]
    : lion
      ? [0x4d3026, 0x995f34, 0xc5956a, 0xeee2cd]
      : pelages[variant % pelages.length]
  const [dark, base, warm, pale] = palette.map(color)
  const hide = coat(),
    fur = solid(0.94),
    wet = solid(0.22),
    rim = solid(0.76)
  fur.side = rim.side = T.DoubleSide
  return { wolf, lion, climber, dark, base, warm, pale, hide, wet, rim, fur }
}
function torso(body, p) {
  const { climber, lion, wolf, base, dark, pale, warm } = p
  const sections = climber
    ? [
        [-0.589, 0.714, 0.046, 0.074],
        [-0.512, 0.722, 0.168, 0.185],
        [-0.341, 0.727, 0.222, 0.21],
        [-0.18, 0.71, 0.239, 0.201],
        [0.02, 0.705, 0.269, 0.238],
        [0.194, 0.739, 0.287, 0.237],
        [0.324, 0.777, 0.298, 0.224],
        [0.451, 0.736, 0.23, 0.19],
        [0.543, 0.754, 0.063, 0.088],
      ]
    : lion
      ? [
          [-0.603, 0.539, 0.027, 0.045],
          [-0.515, 0.533, 0.139, 0.136],
          [-0.391, 0.523, 0.183, 0.163],
          [-0.279, 0.504, 0.178, 0.149],
          [-0.108, 0.47, 0.163, 0.132],
          [0.08, 0.445, 0.188, 0.144],
          [0.228, 0.45, 0.212, 0.162],
          [0.369, 0.475, 0.211, 0.167],
          [0.462, 0.478, 0.148, 0.121],
          [0.526, 0.491, 0.066, 0.081],
        ]
      : [
          [-0.537, 0.597, 0.039, 0.061],
          [-0.466, 0.598, 0.116, 0.118],
          [-0.343, 0.611, 0.164, 0.143],
          [-0.2, 0.605, 0.157, 0.123],
          [-0.059, 0.572, 0.178, 0.119],
          [0.108, 0.557, 0.217, 0.155],
          [0.252, 0.56, 0.24, 0.165],
          [0.367, 0.577, 0.198, 0.145],
          [0.47, 0.594, 0.134, 0.108],
        ]
  const back = loft(
    body,
    p.hide,
    sections,
    ({ x, y }, u, v) => {
      const n =
        0.37 * cos(x * 74 + v * 7 + 4 * sin(29 * y)) +
        0.32 * sin(x * 55 + y * 67 + cos(8 * v)) +
        0.31 * sin(78 * y + v * 7 + sin(x * 43))
      if (climber) return blend(base, pale, 0.66 + 0.21 * u + 0.12 * n + 0.09 * cos(38 * x + u * 4))
      if (lion) {
        const c = blend(base, warm, 0.88 - 0.61 * u + 0.16 * n)
        c.lerp(pale, clamp((-u - 0.48) * 1.89 + 0.12 * n, 0, 1))
        return c.lerp(dark, 0.27 * band(v, 0.23) * Math.max(0, u))
      }
      const c = blend(warm, base, 0.61 + 0.31 * u + 0.2 * n)
      const saddle = clamp(
        0.13 + 0.99 * u + 0.16 * n + 0.22 * band(x + 0.27, 0.27) - 0.41 * band(x - 0.27, 0.08),
        0,
        0.95,
      )
      c.lerp(dark, saddle)
      return c.lerp(pale, clamp(-u * 1.19 - 0.25 + 0.15 * n + 0.3 * band(x - 0.4, 0.07), 0, 1))
    },
    { n: 54, sub: 7, vertical: true },
  )
  p.flank = { attributes: back.geometry.attributes, segments: 54 }
  guardHairs(
    back,
    p.fur,
    vec(-0.74, climber ? -1.52 : -0.55, 0),
    lion ? 15200 : climber ? 34800 : 24600,
    climber ? 0.127 : wolf ? 0.061 : 0.019,
  )
  const neck = group(body, climber ? 0.35 : 0.335, climber ? 0.806 : lion ? 0.525 : 0.623)
  const L = climber ? 0.374 : lion ? 0.284 : 0.308
  const r = climber ? 0.198 : lion ? 0.136 : 0.162
  const ruff = loft(
    neck,
    p.hide,
    [
      [-0.136, 0, r * 0.59, r * 0.55],
      [-0.043, 0, r * 1.23, r],
      [0.065, -0.025, r * 1.19, r * 0.94],
      [L * 0.58, -0.012, r * 0.94, r * 0.83],
      [L * 0.81, 0, r * 0.78, r * 0.69],
      [L, 0.01, r * 0.52, r * 0.57],
    ],
    (pt, u, v, f) => {
      if (climber) return blend(base, pale, 0.73 + 0.17 * cos(19 * v + 6 * f) + 0.064 * u)
      const c = blend(warm, wolf ? dark : base, 0.36 + 0.52 * u + 0.12 * cos(v * 18 + f * 9))
      return c.lerp(pale, clamp(-u * 1.58 - 0.17 + 0.37 * f, 0, 1))
    },
    { n: 48, sub: 6 },
  )
  guardHairs(
    ruff,
    p.fur,
    vec(-0.88, -0.74, 0),
    climber ? 47000 : 30000,
    climber ? 0.142 : lion ? 0.024 : 0.092,
  )
  if (climber) {
    const bib = loft(
      neck,
      p.hide,
      [
        [-0.01, -0.118, 0.061, 0.11],
        [0.093, -0.154, 0.123, 0.142],
        [0.188, -0.151, 0.09, 0.115],
        [0.289, -0.09, 0.057, 0.088],
        [0.352, -0.052, 0.017, 0.038],
      ],
      (_, u, v, f) => blend(base, pale, 0.66 + 0.19 * sin(v * 22 + f * 14)),
      { n: 42 },
    )
    guardHairs(bib, p.fur, vec(-0.72, -1, 0), 52000, 0.176)
  }
  const skull = group(neck, L)
  return { neck, skull }
}

function pinna(skull, p, s) {
  const { lion, climber } = p
  const ear = group(skull, lion ? -0.044 : -0.057, climber ? 0.063 : 0.071, s * (lion ? 0.073 : 0.068))
  const points = [],
    colors = [],
    uv = [],
    ix = []
  const h = climber ? 0.164 : lion ? 0.08 : 0.128
  const width = (t) =>
    lion
      ? 0.052 * Math.sqrt(1 - t * t) + 0.002
      : climber
        ? 0.045 * sin(PI * (0.06 + 0.93 * t)) ** 0.74 + 0.003
        : 0.057 * (1 - t ** 1.48) ** 0.76 + 0.002
  const n = 18
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const f = j / n,
        v = (i * 2) / n - 1
      points.push(0.029 * v * v * (1 - f) - 0.024 * f * f, h * f, v * width(f))
      const c = blend(lion ? 0x442920 : 0x51352f, p.pale, 0.15 + 0.81 * v * v + 0.62 * f)
      c.lerp(p.dark, clamp((f - 0.86) * 6, 0, 1))
      c.toArray(colors, colors.length)
      uv.push(v, f)
      const k = j * (n + 1) + i
      if (i < n && j < n) ix.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
    }
  const inner = mesh(ear, geometry(points, ix, colors, uv), p.rim)
  guardHairs(inner, p.fur, vec(0.27, 1, 0), 41000, 0.021)
  const shell = loft(
    ear,
    p.hide,
    [0, 0.18, 0.46, 0.73, 0.94, 1].map((f) => [
      -0.009 - 0.015 * f * f,
      h * f,
      0.021 * (1 - f) + 0.004,
      width(f),
    ]),
    (pt, u, v, f) =>
      climber
        ? blend(p.base, p.pale, 0.56 + 0.22 * v)
        : lion
          ? blend(ink, p.base, (1 - f) * 0.65)
          : blend(p.warm, p.dark, 0.17 + f * 0.6 + 0.22 * u),
    { n: 26 },
  )
  guardHairs(shell, p.fur, vec(-0.35, 1, 0), 36000, 0.014)
  finish(ear)
  return ear
}
function features(skull, p) {
  const { climber, wolf, lion, base, warm, pale, dark } = p
  const snout = climber ? 0.277 : lion ? 0.158 : 0.243
  const sections = climber
    ? [
        [-0.129, 0, 0.042, 0.063],
        [-0.075, 0.019, 0.113, 0.102],
        [-0.018, 0.006, 0.144, 0.115],
        [0.049, -0.002, 0.136, 0.112],
        [0.131, -0.025, 0.109, 0.091],
        [0.209, -0.047, 0.078, 0.063],
        [0.261, -0.059, 0.057, 0.055],
        [0.278, -0.057, 0.024, 0.037],
      ]
    : lion
      ? [
          [-0.127, 0, 0.025, 0.052],
          [-0.082, 0.001, 0.097, 0.108],
          [-0.023, -0.004, 0.117, 0.125],
          [0.034, 0.003, 0.112, 0.119],
          [0.076, -0.005, 0.087, 0.09],
          [0.109, -0.018, 0.057, 0.065],
          [0.138, -0.03, 0.041, 0.059],
          [0.157, -0.035, 0.016, 0.032],
        ]
      : [
          [-0.125, 0, 0.026, 0.044],
          [-0.076, 0.008, 0.089, 0.105],
          [-0.024, 0.002, 0.122, 0.118],
          [0.038, 0.004, 0.107, 0.109],
          [0.087, -0.008, 0.083, 0.086],
          [0.123, -0.017, 0.062, 0.067],
          [0.182, -0.025, 0.047, 0.053],
          [0.22, -0.026, 0.042, 0.051],
          [0.24, -0.027, 0.021, 0.033],
        ]
  const ex = climber ? 0.076 : lion ? 0.096 : 0.106,
    ey = climber ? 0.016 : 0.017
  const face = loft(
    skull,
    p.hide,
    sections,
    ({ x, y }, u, v) => {
      const n = sin(v * 19 + x * 61 + u * 8) * 0.068
      const c = climber ? blend(base, pale, 0.79 + 0.13 * u + n) : blend(warm, base, 0.38 + 0.39 * u + n)
      if (wolf) {
        c.lerp(dark, clamp(u + 0.16 * cos(16 * v + 9 * x) - 0.15, 0, 1))
        c.lerp(
          pale,
          clamp(-0.91 * u + 0.32 + 0.22 * cos(9 * v - 0.6) + 0.12 * cos(38 * x) - 0.7 * band(y, 0.036), 0, 1),
        )
        c.lerp(warm, band(y - 0.071, 0.031) * band(x - 0.039, 0.057))
      } else if (lion) c.lerp(pale, clamp(-1.85 * u - 0.39, 0, 1))
      c.lerp(
        climber ? base : pale,
        band(y - 0.046, 0.018) * band(x - ex + 0.017, 0.047) * (0.12 + 0.88 * abs(v)),
      )
      if (lion) {
        c.lerp(dark, 0.74 * band(x - 0.055, 0.026) * band(y - 0.02, 0.028) * v * v)
        c.lerp(pale, 0.94 * band(x - 0.078, 0.033) * band(y + 0.003, 0.01) * abs(v))
        c.lerp(base, 0.56 * band(x - 0.104, 0.046) * band(v, 0.56))
      }
      c.lerp(climber ? dark : color(ink), 0.85 * band(x - ex, 0.036) * band(y - ey, 0.021))
      if (lion) c.lerp(dark, band(x - 0.104 + 0.46 * y, 0.008) * band(y + 0.011, 0.034))
      c.lerp(climber ? base : dark, clamp((x / snout - 0.87) * 5, 0, 0.68))
      return c
    },
    { n: 60, sub: 7, vertical: true },
  )
  guardHairs(face, p.fur, vec(-0.71, -0.49, 0), 52500, climber ? 0.021 : lion ? 0.009 : 0.016)
  const jaw = group(skull, 0.043, lion ? -0.022 : climber ? -0.03 : -0.037)
  const lip = climber ? -0.105 : lion ? -0.082 : -0.071
  const l = snout - 0.043
  loft(
    jaw,
    p.hide,
    [
      [0, -0.006, 0.057, 0.077],
      [l * 0.34, -0.026, 0.049, 0.064],
      [l * 0.6, lip + 0.021, 0.033, 0.048],
      [l * 0.83, lip + 0.017, 0.026, 0.041],
      [l * 0.936, lip + 0.017, 0.013, 0.027],
      [l - 0.002, lip + 0.032, 0.0001, 0.0001],
    ],
    (pt, u, v, f) => blend(pale, ink, clamp((u - 0.4) * 1.66, 0, 1) * f * 1.42),
    { n: 30, vertical: true },
  )
  if (wolf) {
    oval(jaw, p.rim, 0x2f1918, 0.12, -0.027, 0, 0.069, 0.014, 0.048)
    oval(jaw, p.rim, 0xa85c61, 0.152, -0.019, 0, 0.043, 0.008, 0.034)
  }
  const ny = climber ? -0.048 : lion ? -0.032 : -0.021
  const eyes = [],
    ears = []
  for (const s of [-1, 1]) {
    ears.push(pinna(skull, p, s))
    const eye = group(skull, ex, ey, s * (climber ? 0.104 : lion ? 0.061 : 0.062))
    eye.rotation.y = -s * (climber ? 1.19 : lion ? 0.41 : 0.61)
    const r = climber ? 0.0135 : lion ? 0.014 : 0.013
    oval(eye, p.rim, 0x211a18, 0, 0, 0, 0.009, r * 0.94, r * 1.42)
    oval(eye, p.wet, climber ? 0x9a652c : lion ? 0xb18a45 : 0xbd8638, 0.005, 0, 0, 0.008, r * 0.73, r * 0.9)
    oval(eye, p.wet, 0x0e0f0e, 0.011, 0, 0, 0.0037, r * (climber ? 0.23 : 0.66), r * (climber ? 0.87 : 0.54))
    oval(eye, p.wet, 0xfffbef, 0.014, r * 0.34, -s * r * 0.25, 0.002, 0.0023, 0.0022)
    taper(
      eye,
      p.rim,
      [
        [0, -0.001, -s * 0.023],
        [0.005, 0.012, -s * 0.009],
        [0.004, 0.014, s * 0.006],
        [-0.003, 0.006, s * 0.023],
      ],
      (t) => 0.001 + 0.003 * sin(PI * t),
      ink,
      { n: 7, rings: 12 },
    )
    taper(
      eye,
      p.hide,
      [
        [0, 0.004, -s * 0.023],
        [0.006, 0.013, -s * 0.01],
        [0.007, 0.014, s * 0.007],
        [0, 0.007, s * 0.025],
      ],
      (t) => 0.0011 + 0.0036 * sin(t * PI),
      climber ? warm : base,
      { n: 8, rings: 14 },
    )
    taper(
      eye,
      p.rim,
      [
        [0, -0.001, -s * 0.021],
        [0.006, -0.011, 0],
        [0.002, -0.004, s * 0.019],
      ],
      (t) => 0.001 + 0.0016 * sin(PI * t),
      ink,
      { rings: 10, n: 6 },
    )
    finish(eye)
    eyes.push(eye)
    if (climber) {
      taper(
        skull,
        p.rim,
        [
          [-0.044, 0.084, s * 0.05],
          [-0.024, 0.18, s * 0.066],
          [-0.023, 0.272, s * 0.08],
          [-0.048, 0.354, s * 0.096],
          [-0.093, 0.408, s * 0.11],
          [-0.142, 0.426, s * 0.115],
        ],
        (t) => 0.001 + 0.035 * (1 - t) ** 0.89,
        (t, a) => blend(0x171614, 0x645b51, 0.27 + 0.21 * cos(a * 2) + 0.13 * sin(86 * t)),
        { n: 28, rings: 88, flute: 0.88 },
      )
    } else {
      const cheek = loft(
        skull,
        p.hide,
        [
          [-0.114, -0.035, 0.017, 0.02, s * 0.102],
          [-0.073, -0.026, 0.065, 0.045, s * 0.096],
          [0.008, -0.02, 0.071, 0.045, s * 0.084],
          [0.069, -0.032, 0.033, 0.021, s * 0.069],
        ],
        (pt, u) => blend(pale, base, 0.42 + u * 0.57),
        { vertical: true, n: 24 },
      )
      guardHairs(cheek, p.fur, vec(-0.91, -0.54, 0.44 * s), 43000, wolf ? 0.056 : 0.021)
      const mx = snout - 0.039
      const pad = oval(
        skull,
        p.hide,
        (x, y, z) => blend(pale, warm, 0.09 + 0.46 * band(y + 0.022, 0.019) + 0.14 * cos(82 * z)),
        mx,
        -0.051,
        s * 0.028,
        0.043,
        lion ? 0.036 : 0.024,
        0.035,
      )
      guardHairs(pad, p.fur, vec(-0.29, -0.71, 0.6 * s), 53000, 0.006)
      if (lion) {
        // Dark spots along the edges of a cougar's whisker pads.
        oval(skull, p.hide, 0x38211a, 0.104, -0.052, s * 0.059, 0.017, 0.019, 0.007, -0.27)
        taper(
          skull,
          p.rim,
          [
            [0.129, -0.057, s * 0.058],
            [0.114, -0.066, s * 0.058],
            [0.097, -0.07, s * 0.06],
          ],
          (t) => 0.002 + 0.003 * sin(PI * t),
          0x41281d,
        )
      }
      for (let j = 0; j < (lion ? 14 : 7); j++) {
        const x = mx + 0.02 * cos(j * 1.86),
          y = -0.051 + 0.011 * sin(3.48 * j),
          z = 0.058 - 0.004 * cos(j)
        oval(skull, p.rim, dark, x, y, s * z, 0.0018, 0.0016, 0.0017)
        taper(
          skull,
          p.rim,
          [
            [x, y, s * z],
            [x + 0.018, y, s * 0.084],
            [x - 0.036 + 0.039 * cos(j * 5), y - 0.03 + 0.028 * sin(j * 2), s * (lion ? 0.183 : 0.119)],
          ],
          (t) => 0.00064 * (1 - t) + 0.00008,
          ivory,
          { n: 3, rings: 7 },
        )
      }
      if (wolf)
        taper(
          skull,
          p.rim,
          [
            [0.191, -0.067, s * 0.041],
            [0.189, -0.079, s * 0.043],
            [0.183, -0.095, s * 0.041],
          ],
          (t) => 0.006 * (1 - t) + 0.0005,
          ivory,
        )
    }
    taper(
      skull,
      p.rim,
      [
        [snout * 0.45, lip + 0.008, 0.067 * s],
        [snout * 0.69, lip + 0.001, 0.054 * s],
        [snout * 0.91, lip, 0.032 * s],
        [snout - 0.004, lip + 0.006, 0],
      ],
      (t) => 0.00057 + 0.00135 * sin(t * PI),
      ink,
      { n: 8, rings: 13 },
    )
  }
  if (lion)
    taper(
      skull,
      p.rim,
      [
        [0.155, -0.079, 0],
        [0.159, -0.061, 0],
        [0.159, -0.041, 0],
      ],
      (t) => 0.001 + 0.0016 * t,
      0x443026,
    )
  const nose = loft(
    skull,
    p.wet,
    [
      [snout - 0.031, ny, 0.017, 0.046],
      [snout - 0.007, ny, 0.026, 0.047],
      [snout + 0.008, ny - 0.001, 0.023, 0.036],
      [snout + 0.016, ny - 0.006, 0.011, 0.018],
      [snout + 0.017, ny - 0.009, 0.0001, 0.0001],
    ],
    (pt, u, v) =>
      lion
        ? blend(0x271917, 0xad6554, 0.98 - abs(v) * 0.93 + u * 0.29)
        : blend(0x141313, 0x392e2b, 0.4 + 0.45 * u),
    {
      n: 36,
      vertical: true,
      // Flatten the nasal bridge and recess the two nares.
      shape: (x, y, u, v, f) =>
        1 -
        0.17 * band(abs(v) - 0.67, 0.24) * band(f - 0.53, 0.23) * band(u - 0.08, 0.5) -
        0.14 * band(u - 1, 0.3),
    },
  )
  if (wolf) nose.geometry.scale(1, 1, 0.76)
  if (lion) nose.geometry.translate(-snout, -ny, 0).scale(0.78, 0.86, 0.84).translate(snout, ny, 0)
  for (const s of [-1, 1])
    oval(
      skull,
      p.rim,
      0x0e0d0e,
      snout + 0.01,
      ny + 0.002,
      s * (lion ? 0.019 : wolf ? 0.017 : 0.025),
      0.005,
      wolf ? 0.007 : 0.006,
      wolf ? 0.009 : 0.008,
      0.37,
    )
  if (wolf) {
    taper(
      skull,
      p.rim,
      [
        [snout + 0.015, ny - 0.007, 0],
        [snout + 0.009, ny - 0.024, 0],
        [snout - 0.002, ny - 0.044, 0],
      ],
      (t) => 0.0011 + 0.0011 * sin(PI * t),
      0x271d1b,
    )
    for (const s of [-1, 1]) {
      taper(
        skull,
        p.rim,
        [
          [snout + 0.011, ny + 0.001, s * 0.015],
          [snout + 0.008, ny + 0.005, s * 0.023],
          [snout - 0.005, ny - 0.003, s * 0.033],
        ],
        (t) => 0.0028 - 0.002 * t,
        0x120f0e,
      )
    }
  }
  const beard = group(jaw, l * 0.84, -0.081)
  if (climber) {
    const tuft = loft(
      beard,
      p.hide,
      [
        [0, 0, 0.042, 0.046],
        [-0.009, -0.054, 0.035, 0.049],
        [-0.036, -0.118, 0.031, 0.043],
        [-0.067, -0.185, 0.021, 0.025],
        [-0.079, -0.21, 0.004, 0.008],
      ],
      (pt, u, v, f) => blend(pale, base, 0.23 + f * 0.57 + 0.18 * cos(v * 22)),
      { n: 31 },
    )
    guardHairs(tuft, p.fur, vec(-0.21, -1, 0), 88000, 0.077)
    finish(beard)
  }
  finish(skull)
  finish(jaw)
  return { eyes, ears, jaw, beard, muzzle: group(skull, snout + 0.018, ny - 0.019) }
}

// Each limb of the goat aims for a particular patch on the next shelf.
// Resolve the launch and landing height before interpolating the transfer.
function stepUp(a, front, s, x, z, ground) {
  const offset = (front ? 0 : 0.25) + (s > 0 ? 0.5 : 0)
  const phase = a.travel / goat.stride - offset + 0.32
  const step = Math.floor(phase),
    f = phase - step
  let u = clamp((f - 0.64) / 0.36, 0, 1)
  let from = x + (step + offset) * goat.stride - a.travel
  let to = from + goat.stride
  // The far forefoot starts and finishes with a half step.
  if (front && s > 0) {
    if (step === -1) {
      from = x - a.travel
      u = clamp(2 * u - 1, 0, 1)
    }
    if (step === 5) {
      to = x + a.climbLength - a.travel
      u = clamp(2 * u, 0, 1)
    }
  }
  const swing = sin(PI * u)
  const px = mix(from, to, u * u * (3 - 2 * u))
  const start = ground(from, z),
    end = ground(to, z)
  const h = mix(start, end, 1 - (1 - u) ** 3) + swing * (0.105 + 0.21 * abs(end - start))
  return {
    x: px,
    y: Math.max(h, ground(px, z) + 0.051 * swing) - 0.004,
    z,
    planted: u < 1e-8 || u >= 1 - 1e-8,
    step: u >= 1 - 1e-8 ? step + 1 : step,
    u,
    swing,
  }
}

function limb(root, p, front, s) {
  const { climber, lion, wolf } = p
  const foot = group(root)
  const tint = climber ? p.warm : lion ? p.warm : blend(p.warm, p.pale, 0.47)
  if (climber) {
    for (const side of [-1, 1]) {
      loft(
        foot,
        p.rim,
        [
          [-0.048, 0.047, 0.018, 0.018, 0.015 * side],
          [-0.027, 0.047, 0.046, 0.028, 0.022 * side],
          [0.021, 0.037, 0.037, 0.025, 0.026 * side],
          [0.069, 0.024, 0.021, 0.019, 0.024 * side],
          [0.081, 0.017, 0.009, 0.008, 0.026 * side],
        ],
        (pt, u, v) => blend(0x231f1c, 0x796254, 0.32 + 0.61 * u + 0.08 * sin(18 * v)),
        { n: 20, vertical: true },
      )
      oval(foot, p.rim, ink, -0.044, 0.108, side * 0.028, 0.018, 0.029, 0.014, -0.5)
    }
  } else {
    const pad = oval(foot, p.hide, tint, -0.014, 0.044, 0, 0.065, 0.049, 0.055)
    guardHairs(pad, p.fur, vec(0.71, -1, 0), 23000, 0.01)
    for (let i = 0; i < 4; i++) {
      const f = i - 1.5,
        x = 0.065 - 0.012 * f * f,
        z = f * (wolf ? 0.026 : 0.03)
      oval(foot, p.hide, tint, x, 0.026, z, 0.038, 0.03, 0.02)
      if (wolf)
        taper(
          foot,
          p.rim,
          [
            [x + 0.022, 0.026, z],
            [x + 0.034, 0.017, z],
            [x + 0.045, 0.005, z],
          ],
          (t) => 0.005 * (1 - t) + 0.0007,
          ink,
          { n: 6, rings: 6 },
        )
    }
  }
  finish(foot)
  const n = 22,
    sub = 4
  const thick = climber ? 1.28 : lion ? 1.12 : 1
  const radii = [
    [0.042, 0.047],
    [front ? 0.107 : 0.133, 0.087],
    [front ? 0.099 : 0.135, 0.079],
    [front ? 0.069 : 0.083, 0.065],
    [0.052, 0.047],
    [0.042, 0.042],
    [0.031, 0.032],
    [0.031, 0.03],
    [0.041, 0.036],
    [0.029, 0.025],
  ]
  const sleeve = loft(
    root,
    p.hide,
    radii.map(([w, a], i) => [0, -i / 14, w * thick, a * thick]),
    (pt, u, v, f) => {
      if (climber) return blend(p.pale, p.base, 0.22 + 0.72 * f + 0.083 * cos(f * 39 + 4 * v))
      const c = blend(p.warm, p.base, clamp(0.62 - f - 0.31 * u, 0, 1))
      if (wolf) c.lerp(p.dark, band(f - 0.19, 0.23) * (0.35 + 0.23 * u))
      return c.lerp(tint, clamp(f * 1.6 - 0.39, 0, 1))
    },
    { n, sub },
  )
  sleeve.frustumCulled = false
  const deform = limbSkin(sleeve, n, sub, sub * 9)
  const fur = limbFur(sleeve, p.fur, n, sub * 9, climber, climber ? 1.96 : lion ? 0.62 : 1.42)
  const anchors = radii.map(() => vec()),
    stepAt = footfall()
  const shade = shoulder(
    sleeve.geometry,
    p.flank,
    s,
    climber ? 0.495 : lion ? 0.275 : 0.382,
    climber ? 0.76 : lion ? 0.48 : 0.607,
  )
  const hip = front ? (climber ? 0.38 : lion ? 0.349 : 0.316) : climber ? -0.38 : lion ? -0.379 : -0.334
  const width = s * (climber ? 0.143 : lion ? 0.111 : 0.099)
  const top = climber ? 0.81 : lion ? 0.515 : 0.646
  function pose(a, bob, pitch, ground) {
    const run = a.flight
    let contact
    if (a.climb) contact = stepUp(a, front, s, hip, width, ground)
    else {
      const offset = mix(
        (front ? (wolf ? 0.47 : 0.23) : 0) + (s > 0 ? 0.5 : 0),
        (front ? 0.475 : 0) + (s > 0 ? 0.116 : 0),
        run,
      )
      const step = a.cycle - offset
      const {
        swing,
        dx,
        u,
        planted,
        step: id,
      } = stepAt(a, step, mix(climber ? 0.205 : lion ? 0.309 : 0.366, lion ? 0.439 : 0.41, run))
      const x = hip + dx,
        z = width + 0.035 * s * swing
      const y = ground(x, z) + swing ** 2 * ((wolf ? 0.131 : 0.107) + run * 0.175) - 0.009
      contact = { x, y, z, planted, step: id, u, swing }
    }
    const { x, y, z, swing, u } = contact
    const toe = -0.5 * swing * (1 - u) + run * 0.16 * swing * u
    const slope = (ground(x + 0.04, z) - ground(x - 0.04, z)) / 0.08
    const cross = (ground(x, z + 0.04) - ground(x, z - 0.04)) / 0.08
    foot.position.set(x, y, z)
    foot.rotation.set(-Math.atan(cross), 0, clamp(Math.atan(slope), -0.54, 0.54) + toe)
    const j = anchors
    const hx = hip * cos(pitch) + (x - hip) * 0.17
    const hy = top + bob + hip * sin(pitch) + (front ? 0.029 * sin(a.cycle * tau + (s > 0 ? PI : 0)) : 0)
    const knee = hx + (front ? -0.07 : 0.128) + (x - hip) * 0.27 + 0.08 * swing
    j[0].set(hx, hy + 0.072, width * 0.51)
    j[1].set(hx, hy - 0.025, width * 0.72)
    j[2].set(mix(hx, knee, 0.49) + 0.025, mix(hy, y, 0.21), width)
    j[3].set(knee, mix(hy, y, 0.375) + swing * 0.025, width)
    j[7].set(x - 0.035, y + (climber ? 0.115 : 0.081), z)
    // Intersect the tibia and metatarsal arcs in the sagittal plane.
    const dx = j[7].x - knee,
      dy = j[7].y - j[3].y
    const d = Math.max(0.01, Math.hypot(dx, dy))
    const length = top * (front ? 0.268 : 0.329)
    const flex = Math.sqrt(Math.max(0.0001, length * length - d * d * 0.25))
    const bend = front ? 0.01 + 0.53 * swing * flex : -0.83 * flex
    j[5].lerpVectors(j[3], j[7], 0.5)
    j[5].x -= (dy * bend) / d
    j[5].y += (dx * bend) / d
    j[4].lerpVectors(j[3], j[5], 0.54)
    j[6].lerpVectors(j[5], j[7], 0.6)
    j[8].set(x - 0.015, y + 0.057, z)
    j[9].set(x, y + 0.027, z)
    deform(j)
    if (a.detail !== false) shade(sub * 4 * (n + 1), bob, pitch)
    fur(a.detail)
    return contact
  }
  return { foot, front, side: s, pose }
}

// Deform one continuous tail along a travelling wave. The distal curl
// lags behind the pelvis and tightens as the animal accelerates.
function train(body, p) {
  const { climber, lion } = p
  const tail = group(body, climber ? -0.504 : lion ? -0.529 : -0.467, climber ? 0.862 : lion ? 0.607 : 0.683)
  const length = climber ? 0.182 : lion ? 0.904 : 0.574
  const n = 22,
    sub = 4
  const knots = Array.from({ length: 13 }, () => vec())
  const brush = loft(
    tail,
    p.hide,
    knots.map((_, i) => {
      const f = i / 12
      const radius = climber
        ? 0.05
        : lion
          ? 0.043 - 0.022 * f + 0.012 * band(f - 0.92, 0.081)
          : 0.045 + 0.028 * sin(PI * f) - 0.023 * f
      return [0, -f * length, radius * (i === 12 ? 0.12 : 1), radius * (i === 12 ? 0.12 : 1)]
    }),
    (_, u, v, f) => {
      if (climber) return blend(p.base, p.pale, 0.66 + 0.31 * v)
      if (lion) return blend(p.warm, 0x32241e, (f - 0.79) * 10)
      return blend(p.warm, p.dark, 0.52 - 0.51 * u + 0.55 * f + 0.083 * cos(36 * f + v * 3))
    },
    { n, sub },
  )
  brush.frustumCulled = false
  const skin = limbSkin(brush, n, sub, 48)
  const hairs = limbFur(brush, p.fur, n, 48, !lion, lion ? 0.42 : 2.33)
  function wave(t, phase, run, pitch, detail) {
    for (let i = 1; i < knots.length; i++) {
      const f = (i - 0.5) / 12
      const drop =
        (climber ? -0.19 : lion ? 0.98 - f * f * 1.69 : 1.04 - 0.58 * f) -
        run * 0.49 -
        pitch +
        0.119 * cos(phase - 2.9 * f)
      const yaw = lion
        ? 0.49 * sin(t * 2.22 - 3 * f) + run * 0.17 * cos(phase - 4 * f)
        : 0.18 * sin(phase - f * 2.34)
      const dl = length / 12
      knots[i].copy(knots[i - 1])
      knots[i].x -= dl * cos(drop) * cos(yaw)
      knots[i].y -= dl * sin(drop)
      knots[i].z += dl * sin(yaw)
    }
    skin(knots)
    hairs(detail)
  }
  return { tail, wave }
}

export function alpineAnimal(name, variant = 0) {
  const p = pelt(name, variant)
  const { climber, wolf, lion } = p
  const kind = climber ? goat : animals[name]
  const root = group()
  const body = group(root)
  const { skull, neck } = torso(body, p)
  const { eyes, ears, jaw, beard, muzzle } = features(skull, p)
  finish(neck)
  finish(body)
  // At race distances omit sub-pixel fibre meshes and keep the textured
  // base coat. The deforming leg and tail fibres use the same detail flag.
  const fringes = []
  body.traverse((obj) => {
    if (obj.material === p.fur) fringes.push(obj)
  })
  const { tail, wave } = train(body, p)
  const legs = [-1, 1].flatMap((s) => [limb(root, p, true, s), limb(root, p, false, s)])
  const height = climber ? 0.74 : lion ? 0.51 : 0.61
  function pose(a, ground = () => 0) {
    const { clock: t, cycle, flight: run, alert, gaze } = a,
      phase = cycle * tau
    const angle = Math.atan((ground(0.38, 0) - ground(-0.38, 0)) / 0.76)
    const pitch =
      angle * (a.climb ? 0.89 : 0.65) + mix(0.021 * sin(phase * 2), 0.126 * sin(phase + 0.33), run)
    const bob =
      mix((climber ? 0.022 : 0.017) * cos(phase * 2 + 0.4), 0.042 + 0.084 * sin(phase - 1.41), run) +
      0.004 * sin(t * 3.87)
    body.rotation.set(0.037 * cos(phase), 0.027 * sin(phase), pitch, 'YXZ')
    body.position.set(height * sin(pitch), bob + height * (1 - cos(pitch)), 0)
    body.scale.z = 1 + 0.019 * sin(t * 3.85)
    const raise =
      (climber ? 0.64 : lion ? 0.25 : 0.41) +
      alert * (lion ? 0.46 : 0.33) -
      run * 0.24 +
      0.04 * sin(t * 3.45) -
      (a.climb ? 0.92 : 0.44) * pitch
    neck.rotation.set(0, -gaze * 0.36, raise, 'YXZ')
    skull.rotation.set(
      -0.19 * gaze,
      -gaze * 0.64,
      -raise - (climber ? 0.29 : 0.092) + alert * 0.091 - 0.56 * pitch + 0.036 * cos(t * 4.36),
      'YXZ',
    )
    jaw.rotation.z = wolf ? -0.017 - (0.046 + 0.127 * run) * (0.81 + 0.17 * sin(t * 9)) : -0.008
    beard.rotation.z = climber ? 0.43 + 0.075 * sin(phase + 0.5) - 0.4 * pitch : 0
    for (const [i, s] of [-1, 1].entries()) {
      const flick = Math.max(0, cos(t * 2.65 + i * 2.6)) ** 23
      ears[i].rotation.set(
        s * ((climber ? 1.21 : lion ? 0.43 : 0.21) + 0.31 * run - 0.15 * alert + 0.21 * flick),
        -s * 0.31 + 0.41 * gaze + 0.16 * flick,
        0.16 + 0.39 * run - 0.17 * alert,
      )
      eyes[i].scale.y = 1 - 0.969 * Math.max(0, cos(t * 1.76 + 0.87)) ** 248
    }
    for (const fringe of fringes) fringe.visible = a.detail !== false
    wave(t, phase, run, pitch, a.detail)
    const frame = { ...a, kind }
    for (const leg of legs) leg.contact = leg.pose(frame, bob, pitch, ground)
  }
  function walk(clock, speed = kind.walk) {
    pose({ clock, cycle: (clock * speed) / kind.stride, travel: clock * speed, flight: 0, alert: 0, gaze: 0 })
  }
  walk(0)
  return { root, body, pose, walk, skull, muzzle, neck, tail, legs }
}
