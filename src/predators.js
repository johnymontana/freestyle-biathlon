// Local +X follows the spine toward the muzzle. All dimensions are metres.
import * as T from 'three'
import {
  group,
  loft,
  blend,
  limbFur,
  guardHairs,
  mesh,
  geometry,
  oval,
  finish,
  vec,
  coat,
  solid,
  tau,
} from './pelt.js'
import { taper } from './antlers.js'
import { footfall, limbSkin } from './gait.js'
import { clamp, mix } from './terrain.js'

const { sin, cos, abs, exp } = Math
const patch = (x, r) => exp(-((x / r) ** 2))
const dark = 0x1a1616

// A double coat with a broken band over the haunches of the wolverine
// and subtle, irregular bars under the long pale winter hairs of the lynx.
function winterCoat(cat, x, y, u, v) {
  const n = 0.56 * sin(66 * x + 3 * v + sin(23 * y)) + 0.44 * sin(84 * y + 2 * cos(54 * x) + v * 4)
  if (cat) {
    const spots = Math.max(0, sin(61 * x + v * 4) * sin(94 * y + 2 * sin(x * 29))) ** 4
    const c = blend(0xab9c89, 0x5a5046, 0.32 + 0.43 * u + 0.19 * n + 0.29 * spots)
    c.lerp(blend(0xae9e87, 0xe4ddcc, -u), clamp((-u - 0.25) * 1.6, 0, 1))
    return c.multiplyScalar(1 + 0.12 * n - 0.28 * spots)
  }
  const band = patch(u + 0.08 - 1.37 * (x + 0.01) ** 2 - 0.06 * n, 0.32) * clamp((0.333 - x) * 4.6, 0, 1)
  const c = blend(0x301f19, 0x4d3223, 0.46 + 0.25 * u + 0.2 * n)
  c.lerp(blend(0x8f5c34, 0xc69762, 0.4 + 0.4 * n), band * 0.94)
  return c.lerp(new T.Color(0x211919), clamp(-u - 0.25, 0, 1)).multiplyScalar(1 + 0.15 * n)
}

function ear(skull, s, p) {
  const cat = p.cat,
    pivot = group(skull, -0.016, cat ? 0.05 : 0.055, s * (cat ? 0.055 : 0.066))
  const rim = cat ? 0.088 : 0.065
  const verts = [],
    uv = [],
    cols = [],
    ix = []
  const rows = 20,
    colsN = 20
  for (let j = 0; j <= rows; j++) {
    const t = j / rows
    for (let i = 0; i <= colsN; i++) {
      const f = (2 * i) / colsN - 1
      const w = cat ? 0.039 * (1 - t) ** 0.67 + 0.001 : 0.036 * Math.sqrt(1 - t * t) + 0.001
      const x = (0.024 * f * f - 0.012) * (1 - t * t) - 0.017 * t + 0.004
      verts.push(x, rim * t, w * f)
      const c = blend(cat ? 0x45342b : 0x271915, cat ? 0xdfd4bf : 0xc7996e, abs(f) ** 1.6 + 0.37 * t)
      c.toArray(cols, cols.length)
      uv.push(t * 0.5, i / colsN)
      const a = j * (colsN + 1) + i
      if (i < colsN && j < rows) ix.push(a, a + colsN + 1, a + 1, a + 1, a + colsN + 1, a + colsN + 2)
    }
  }
  mesh(pivot, geometry(verts, ix, cols, uv), p.ear)
  const shell = loft(
    pivot,
    p.hide,
    [
      [-0.015, -0.006, 0.013, 0.034],
      [-0.019, rim * 0.26, 0.013, cat ? 0.033 : 0.036],
      [-0.02, rim * 0.66, 0.009, cat ? 0.021 : 0.027],
      [-0.019, rim * 0.91, 0.005, cat ? 0.009 : 0.017],
      [-0.018, rim, 0.002, 0.002],
    ],
    (pt, u, v, f) =>
      cat
        ? blend(0x211b1a, 0xe9decb, patch(f - 0.45, 0.21) * patch(v, 0.65))
        : blend(0x3b2b21, 0xbb885d, 0.2 + 0.71 * f),
    { n: 24 },
  )
  guardHairs(shell, p.hair, vec(-0.18, 1, 0), 54000, 0.012)
  if (cat)
    for (let j = 0; j < 16; j++) {
      const z = 0.009 * sin(j * 2.4),
        h = rim + 0.04 + 0.022 * cos(j * 4.83)
      taper(
        pivot,
        p.hair,
        [
          [-0.016, rim - 0.014, z],
          [-0.015, rim + 0.006, z * 0.64],
          [-0.02 - 0.006 * sin(j), h, z * 0.54],
        ],
        (t) => (1 - t) * 0.0028 + 0.0001,
        dark,
        { n: 4, rings: 5 },
      )
    }
  finish(pivot)
  return pivot
}

function face(neck, p) {
  const { cat } = p
  const skull = group(neck, cat ? 0.141 : 0.145, 0.012)
  const mask = loft(
    skull,
    p.hide,
    cat
      ? [
          [-0.089, -0.003, 0.013, 0.023],
          [-0.064, 0.001, 0.066, 0.068],
          [-0.021, 0.003, 0.087, 0.088],
          [0.016, 0.002, 0.082, 0.09],
          [0.047, -0.003, 0.067, 0.076],
          [0.071, -0.014, 0.049, 0.056],
          [0.086, -0.022, 0.032, 0.041],
          [0.104, -0.028, 0.021, 0.027],
          [0.113, -0.032, 0.009, 0.017],
        ]
      : [
          [-0.116, 0, 0.022, 0.025],
          [-0.082, 0, 0.073, 0.083],
          [-0.032, 0.005, 0.081, 0.096],
          [0.023, 0.001, 0.079, 0.094],
          [0.063, -0.01, 0.062, 0.074],
          [0.097, -0.023, 0.05, 0.053],
          [0.147, -0.031, 0.037, 0.039],
          [0.158, -0.03, 0.025, 0.035],
          [0.164, -0.029, 0.007, 0.015],
        ],
    ({ x, y }, u, v) => {
      const z = abs(v),
        fleck = 0.075 * cos(157 * x + 39 * y + 3 * v)
      if (cat) {
        const bars = clamp(0.43 + 0.61 * cos(z * 19 + 12 * x), 0, 1) * patch(x - 0.022, 0.053)
        const c = blend(0xbcaa94, 0x43392f, 0.29 + fleck + 0.29 * u + bars * 0.76)
        c.lerp(new T.Color(0xe4dcc6), patch(x - 0.056, 0.039) * patch(y - 0.034, 0.01) * z)
        c.lerp(
          new T.Color(0x39302a),
          patch(y - 0.012 + 1.4 * (x - 0.062), 0.007) * patch(x - 0.072, 0.029) * z,
        )
        return c.lerp(new T.Color(0xefe6d0), clamp(-1.7 * u - 0.45, 0, 1))
      }
      const c = blend(0x2d201d, 0xc48d58, 0.26 + fleck + 0.41 * u + 0.24 * z)
      c.lerp(new T.Color(0x251915), patch(y - 0.007, 0.041) * patch(x - 0.043, 0.077))
      c.lerp(new T.Color(0x39241c), clamp((x - 0.067) * 16, 0, 1))
      return c
    },
    { n: 56, sub: 6, vertical: true },
  )
  guardHairs(mask, p.hair, vec(-0.91, -0.34, 0), 68000, cat ? 0.012 : 0.01)
  const snout = cat ? 0.111 : 0.166
  const jaw = loft(
    skull,
    p.hide,
    [
      [0.005, -0.045, 0.02, 0.045],
      [0.051, -0.054, 0.023, 0.05],
      [snout * 0.8, -0.061, 0.018, 0.033],
      [snout * 0.95, -0.058, 0.008, 0.019],
      [snout, -0.056, 0.003, 0.009],
    ],
    cat ? 0xe8e2d6 : 0x4a3225,
    { vertical: true, n: 22 },
  )
  guardHairs(jaw, p.hair, vec(-1, -0.28, 0), 38000, 0.012)
  const ears = [],
    eyes = []
  for (const s of [-1, 1]) {
    if (cat) {
      // Cheek ruffs split into a pale bib and two dark-tipped points.
      for (let j = 0; j < 3; j++) {
        const a = 0.013 - j * 0.015,
          b = 0.011 - j * 0.026,
          w = 0.077 - 0.007 * j
        const ruff = loft(
          skull,
          p.hide,
          [
            [a, b, 0.02, 0.034, w * s],
            [a - 0.011, b - 0.023, 0.041, 0.029, (w + 0.007) * s],
            [a - 0.034, b - 0.051, 0.034, 0.026, (w + 0.019) * s],
            [a - 0.063, b - 0.089, 0.004, 0.005, (w + 0.033) * s],
          ],
          (pt, u, v, f) =>
            blend(
              j === 2 ? 0xeee9df : 0xbbaa98,
              j === 2 ? 0x857669 : 0x403a37,
              f ** 3 + 0.25 * sin(f * 9 + v * 2),
            ),
          { n: 25 },
        )
        guardHairs(ruff, p.hair, vec(-0.54, -1, s * 0.49), 78000, 0.032)
      }
    }
    const eye = group(skull, cat ? 0.061 : 0.055, cat ? 0.011 : 0.009, s * (cat ? 0.048 : 0.076))
    eye.rotation.y = -s * (cat ? 0.53 : 0.96)
    const r = cat ? 0.012 : 0.0102
    if (cat) {
      oval(eye, p.hide, 0x3f3327, -0.005, 0, 0, r * 0.47, r * 1.14, r * 1.67)
      taper(
        eye,
        p.hide,
        [
          [0, -0.005, -s * r * 1.48],
          [0.003, -0.014, -s * r * 0.42],
          [0, -0.014, s * r * 0.77],
          [-0.006, -0.006, s * r * 1.51],
        ],
        (t) => 0.001 + 0.004 * sin(Math.PI * t),
        0xd2c5ad,
        { n: 7, rings: 9 },
      )
    }
    oval(eye, p.wet, dark, 0, 0, 0, r * 0.58, r, r * 1.25)
    oval(eye, p.wet, cat ? 0xcb9a46 : 0x884e21, r * 0.33, 0, 0, r * 0.45, r * 0.85, r * 0.86)
    oval(eye, p.wet, 0x0e0c0c, r * 0.65, 0, 0, r * 0.22, r * 0.77, r * (cat ? 0.58 : 0.63))
    oval(eye, p.wet, 0xffffeb, r * 0.86, r * 0.32, -s * r * 0.27, r * 0.12, r * 0.14, r * 0.15)
    taper(
      eye,
      p.hair,
      [
        [0, -0.004, -s * r * 1.45],
        [r * 0.38, r * 0.72, -s * r * 0.64],
        [r * 0.31, r * 0.86, s * r * 0.57],
        [0, r * 0.32, s * r * 1.45],
      ],
      (t) => 0.0006 + 0.00165 * sin(Math.PI * t),
      dark,
      { n: 6, rings: 12 },
    )
    finish(eye)
    eyes.push(eye)
    ears.push(ear(skull, s, p))
    if (cat) {
      oval(skull, p.hide, 0xe4d9c4, 0.093, -0.039, s * 0.017, 0.022, 0.018, 0.023)
      for (let j = 0; j < 12; j++) {
        const x = 0.1 + 0.006 * cos(j * 2.1),
          y = -0.039 + 0.008 * sin(j * 5),
          z = 0.037 - 0.004 * sin(j * 4)
        oval(skull, p.hair, 0x645348, x, y, z * s, 0.0016, 0.0013, 0.0013)
        taper(
          skull,
          p.hair,
          [
            [x, y, s * z],
            [x + 0.006, y + 0.007 * cos(j), s * 0.072],
            [x - 0.022 + 0.042 * cos(j), y - 0.016 + 0.029 * sin(j * 4.7), s * (0.128 + 0.015 * Math.cos(j))],
          ],
          (t) => 0.00055 * (1 - t) + 0.00009,
          0xe6e0cf,
          { n: 3, rings: 6 },
        )
      }
    }
    taper(
      skull,
      p.wet,
      [
        [snout * 0.56, -0.059, 0.043 * s],
        [snout * 0.77, -0.056, 0.034 * s],
        [snout * 0.93, -0.054, 0.021 * s],
        [snout, -0.052, 0],
      ],
      (t) => 0.0004 + 0.0011 * sin(t * Math.PI),
      dark,
      { n: 6, rings: 12 },
    )
  }
  const y = cat ? -0.026 : -0.024
  oval(
    skull,
    p.wet,
    cat ? 0x6f453e : 0x231c19,
    snout,
    y,
    0,
    cat ? 0.009 : 0.014,
    cat ? 0.009 : 0.02,
    cat ? 0.017 : 0.032,
  )
  for (const s of [-1, 1])
    oval(
      skull,
      p.wet,
      0x100e0e,
      snout + (cat ? 0.006 : 0.01),
      y,
      s * (cat ? 0.009 : 0.016),
      0.003,
      cat ? 0.003 : 0.005,
      cat ? 0.004 : 0.007,
    )
  if (cat)
    taper(
      skull,
      p.wet,
      [
        [0.115, -0.033, 0],
        [0.11, -0.042, 0],
        [0.111, -0.052, 0],
      ],
      () => 0.001,
      dark,
      { n: 5, rings: 6 },
    )
  finish(skull)
  return { skull, ears, eyes, muzzle: group(skull, snout + 0.012, y - 0.011) }
}

function leg(root, p, front, s) {
  const cat = p.cat
  const foot = group(root)
  const pad = cat ? 0xa69a88 : 0x281d18
  const sole = oval(foot, p.hide, pad, -0.008, 0.032, 0, 0.059, 0.038, 0.053)
  guardHairs(sole, p.hair, vec(0.3, -1, 0), 40000, cat ? 0.019 : 0.014)
  const count = cat ? 4 : 5
  for (let i = 0; i < count; i++) {
    const f = i - (count - 1) * 0.5,
      x = 0.04 - 0.006 * f * f,
      z = f * (cat ? 0.024 : 0.021)
    const toe = oval(foot, p.hide, cat ? 0xb8aa94 : 0x37261f, x, 0.024, z, 0.028, 0.024, 0.016)
    guardHairs(toe, p.hair, vec(0.83, -0.56, 0), 34000, cat ? 0.012 : 0.008)
    if (!cat)
      taper(
        foot,
        p.wet,
        [
          [x + 0.017, 0.029, z],
          [x + 0.032, 0.025, z],
          [x + 0.039, 0.008, z],
        ],
        (t) => 0.005 * (1 - t) + 0.00035,
        0x160f0e,
        { n: 6, rings: 7 },
      )
  }
  finish(foot)
  const n = 22,
    sub = 4
  const radii = [
    [0.032, 0.03],
    [front ? 0.079 : 0.094, 0.063],
    [front ? 0.07 : 0.085, 0.056],
    [0.053, 0.043],
    [0.047, 0.038],
    [0.036, 0.033],
    [0.033, 0.032],
    [0.032, 0.031],
    [0.04, 0.038],
    [0.024, 0.027],
  ]
  const sleeve = loft(
    root,
    p.hide,
    radii.map(([a, b], i) => [0, -i / 19, a, b]),
    (pt, u, v, f) => {
      if (!cat) return blend(0x241916, 0x523524, 0.65 - f + 0.16 * u)
      const c = blend(0x786958, 0xc6bba8, 0.37 + 0.32 * f + 0.16 * u - 0.16 * cos(39 * f + 2 * v))
      return c.multiplyScalar(1 - 0.35 * patch(sin(f * 23 + u * 3), 0.49) * patch(v - s * 0.8, 0.44))
    },
    { n, sub },
  )
  sleeve.frustumCulled = false
  const deform = limbSkin(sleeve, n, sub, (radii.length - 1) * sub)
  const fur = limbFur(sleeve, p.hair, n, (radii.length - 1) * sub, cat)
  const anchors = radii.map(() => vec()),
    stepAt = footfall()
  const rootX = front ? 0.218 : -0.224
  const height = cat ? 0.452 : 0.337
  const z = s * (front ? 0.081 : 0.09)
  function pose(a, bob, pitch, ground) {
    const run = a.flight
    const offset = mix(
      (s > 0 ? 0.5 : 0) + (front ? 0.21 : 0),
      (s > 0 ? (cat ? 0.106 : 0.154) : 0) + (front ? 0.452 : 0),
      run,
    )
    const step = a.cycle - offset
    const {
      swing,
      dx,
      u,
      planted,
      step: id,
    } = stepAt(a, step, mix(cat ? 0.218 : 0.179, cat ? 0.289 : 0.22, run))
    const strideLift = swing * swing * ((cat ? 0.118 : 0.102) + 0.105 * run)
    const x = rootX + dx,
      side = z + s * swing * 0.022
    const y = ground(x, side) + strideLift - 0.009
    const toe = -0.45 * swing * (1 - u) + 0.085 * run * swing * u
    foot.position.set(x, y, side)
    foot.rotation.set(-Math.atan(ground(0, 1)), 0, Math.atan(ground(1, 0)) + toe)
    const pivot = height + bob + rootX * pitch + (front ? 0 : 0.028)
    const b = anchors
    const tx = rootX + dx * 0.23
    const elbow = rootX + (front ? -0.052 : 0.099) + dx * 0.4 + 0.04 * swing
    const jointY = mix(pivot, y, 0.36) + 0.014 * swing
    const ankleX = x - 0.029
    b[0].set(tx, pivot + 0.032, z * 0.5)
    b[1].set(tx, pivot - 0.021, z * 0.81)
    b[2].set(mix(tx, elbow, 0.44) + (front ? 0.01 : 0.024), mix(pivot, jointY, 0.56), z)
    b[3].set(elbow, jointY, z)
    // The carpus folds forward and the hind hock projects behind the knee.
    const wrist = mix(elbow, ankleX, 0.51) + (front ? 0.021 : -0.089) + (front ? 0.042 : -0.024) * swing
    const wy = mix(jointY, y, 0.48) + 0.025
    b[5].set(wrist, wy, side)
    b[4].lerpVectors(b[3], b[5], 0.48)
    b[7].set(ankleX, y + 0.069, side)
    b[6].lerpVectors(b[5], b[7], 0.63)
    b[8].set(x - 0.022, y + 0.047, side)
    b[9].set(x - 0.006, y + 0.021, side)
    deform(b)
    fur(a.detail)
    return { x, y, z: side, planted, step: id }
  }
  return { pose, foot, front, side: s }
}

export function predator(kind) {
  const cat = kind.toes === 4
  const root = group(),
    body = group(root)
  const p = { cat, hide: coat(), hair: solid(0.91), ear: solid(0.89), wet: solid(0.22) }
  p.hair.side = p.ear.side = T.DoubleSide
  const sections = cat
    ? [
        [-0.355, 0.466, 0.021, 0.032],
        [-0.319, 0.461, 0.08, 0.08],
        [-0.24, 0.468, 0.13, 0.121],
        [-0.14, 0.466, 0.123, 0.118],
        [0, 0.446, 0.114, 0.102],
        [0.112, 0.42, 0.139, 0.112],
        [0.207, 0.427, 0.149, 0.126],
        [0.264, 0.44, 0.121, 0.102],
        [0.32, 0.446, 0.081, 0.068],
        [0.342, 0.45, 0.025, 0.031],
      ]
    : [
        [-0.411, 0.349, 0.028, 0.044],
        [-0.354, 0.339, 0.112, 0.111],
        [-0.248, 0.352, 0.147, 0.144],
        [-0.146, 0.345, 0.143, 0.142],
        [0, 0.332, 0.149, 0.135],
        [0.133, 0.31, 0.161, 0.147],
        [0.237, 0.321, 0.161, 0.134],
        [0.313, 0.329, 0.124, 0.115],
        [0.359, 0.338, 0.071, 0.073],
        [0.375, 0.35, 0.036, 0.025],
      ]
  const torso = loft(body, p.hide, sections, ({ x, y }, u, v) => winterCoat(cat, x, y, u, v), {
    n: 64,
    sub: 7,
    vertical: true,
  })
  guardHairs(torso, p.hair, vec(-1, -0.49, 0), 34500, cat ? 0.046 : 0.06)
  const neck = group(body, 0.233, cat ? 0.458 : 0.348)
  const collar = loft(
    neck,
    p.hide,
    [
      [-0.062, 0.003, 0.084, 0.087],
      [0.013, -0.003, 0.122, 0.106],
      [0.068, -0.009, 0.106, 0.098],
      [0.139, -0.009, 0.078, 0.078],
      [0.171, 0.003, 0.06, 0.054],
    ],
    (pt, u, v, f) =>
      cat
        ? blend(0xeee6d2, 0x746555, 0.44 + 0.7 * u + 0.12 * sin(15 * v))
        : blend(0x36231c, 0xaf8050, 0.12 + patch(u - 0.12, 0.3) * (0.62 - 0.32 * f) + 0.19 * f),
    { vertical: true },
  )
  guardHairs(collar, p.hair, vec(-0.77, -0.69, 0), 36500, cat ? 0.052 : 0.045)
  const tail = group(body, cat ? -0.339 : -0.35, cat ? 0.512 : 0.394)
  const brush = loft(
    tail,
    p.hide,
    cat
      ? [
          [0, 0, 0.031, 0.033],
          [0.045, 0, 0.037, 0.036],
          [0.103, 0.005, 0.034, 0.032],
          [0.139, 0.016, 0.027, 0.028],
          [0.16, 0.022, 0.005, 0.005],
        ]
      : [
          [0, 0, 0.058, 0.062],
          [0.078, 0, 0.064, 0.058],
          [0.179, 0.006, 0.081, 0.073],
          [0.272, 0.021, 0.066, 0.058],
          [0.33, 0.038, 0.042, 0.034],
          [0.362, 0.046, 0.01, 0.011],
        ],
    (pt, u, v, t) =>
      cat ? blend(0xbdb4a3, 0x211e1c, (t - 0.48) * 7) : blend(0x231a18, 0x573828, 0.68 - t * 0.5 + 0.26 * u),
    { n: 32 },
  )
  guardHairs(brush, p.hair, vec(1, 0.18, 0), 39000, cat ? 0.022 : 0.063)
  const { skull, ears, eyes, muzzle } = face(neck, p)
  for (const g of [body, neck, tail]) finish(g)
  const legs = [-1, 1].flatMap((s) => [leg(root, p, true, s), leg(root, p, false, s)])
  function pose(a, ground = () => 0) {
    const { clock: t, cycle, flight: run, alert, gaze } = a
    const phase = cycle * tau
    const stride = mix(
      (cat ? 0.013 : 0.021) * cos(phase * 2),
      (0.038 + 0.061 * sin(phase - 1.3)) * (cat ? 1 : 0.81),
      run,
    )
    const pitch = mix(0.021 * sin(phase * 2), 0.137 * sin(phase + 0.2), run) + Math.atan(ground(1, 0)) * 0.55
    const bob = stride + 0.003 * sin(t * 4)
    body.rotation.set(0.033 * cos(phase), 0.035 * sin(phase), pitch, 'YXZ')
    body.position.set((cat ? 0.45 : 0.34) * sin(pitch), bob, 0)
    body.scale.z = 1 + 0.017 * sin(4.4 * t)
    const raise =
      (cat ? 0.41 : -0.12) + alert * (cat ? 0.36 : 0.56) - run * 0.23 + 0.063 * sin(t * 3.1) - 0.34 * pitch
    neck.rotation.set(0, -gaze * 0.28, raise, 'YXZ')
    skull.rotation.set(
      0.061 * gaze,
      -gaze * 0.72,
      -raise - 0.14 + 0.097 * alert - 0.48 * pitch + 0.045 * cos(t * 5.1),
      'YXZ',
    )
    for (const [i, s] of [-1, 1].entries()) {
      ears[i].rotation.set(
        s * ((cat ? 0.14 : 0.64) + 0.24 * run + 0.22 * Math.max(0, sin(t * 3 + s)) ** 10),
        -s * 0.24 + gaze * 0.32,
        0.08 + run * 0.43 - 0.11 * alert,
      )
      eyes[i].scale.y = 1 - 0.98 * Math.max(0, cos(1.74 * t + 0.09)) ** 245
    }
    tail.rotation.set(
      0,
      (cat ? 0.12 : 0.23) * sin(phase + 0.7) + 0.08 * sin(3 * t),
      Math.PI + (cat ? 0.91 : 0.85) - 0.62 * run + 0.16 * sin(phase * 2 + 0.34) - pitch,
      'YXZ',
    )
    const frame = { ...a, kind }
    for (const l of legs) l.contact = l.pose(frame, bob, pitch, ground)
  }
  function walk(clock, speed = kind.walk) {
    pose({ clock, cycle: (clock * speed) / kind.stride, travel: clock * speed, flight: 0, alert: 0, gaze: 0 })
  }
  walk(0)
  return { root, skull, neck, tail, muzzle, legs, pose, walk }
}
