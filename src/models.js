import { alpineAnimal } from './alpine-fauna.js'
import { eagle } from './eagles.js'
import { predator } from './predators.js'
import * as T from 'three'
import { animals, raptors } from './wildlife.js'
import { gait } from './gait.js'
import { mix, clamp } from './terrain.js'
import {
  loft,
  finish,
  oval,
  mesh,
  group,
  geometry,
  guardHairs,
  coat,
  solid,
  color,
  vec,
  tau,
  blend,
} from './pelt.js'
import { curl, palm, rack, taper } from './antlers.js'

const { sin, cos, abs, exp } = Math
const mask = (v, w) => exp(-(v * v) / (w * w))
const ink = 0x191619

function pinna(head, side, p, ram, moose) {
  const ear = group(
    head,
    ram ? -0.06 : p.elk ? -0.064 : -0.045,
    p.elk ? 0.054 : 0.078,
    side * (p.elk ? 0.079 : 0.059),
  )
  const n = 18,
    m = 24
  const pts = [],
    uv = [],
    cols = [],
    ix = []
  const len = ram ? 0.137 : moose ? 0.212 : p.elk ? 0.216 : 0.205
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const u = j / m,
        v = (i / n) * 2 - 1
      const shape = 0.13 * (1 - u) + sin(Math.PI * u) ** 0.73 * (0.76 + 0.44 * u)
      const h = shape * (moose ? 0.051 : 0.049)
      pts.push(h * (v * v * 0.79 - 0.51) - u * u * 0.047, u * len, v * h)
      const c = blend(moose ? 0x4e342b : 0x966858, moose ? 0x9d8065 : 0xe6d4b7, abs(v) * 1.6)
      c.lerp(p.dark, clamp((u - 0.78) * 4 + Math.max(0, abs(v) - 0.79) * 3, 0, 1))
      c.toArray(cols, cols.length)
      uv.push(u, v * 0.42)
      const k = j * (n + 1) + i
      if (i < n && j < m) ix.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
    }
  mesh(ear, geometry(pts, ix, cols, uv), p.inner)
  const shell = loft(
    ear,
    p.hide,
    [
      [-0.009, 0, 0.012, 0.012],
      [-0.016, len * 0.25, 0.019, 0.034],
      [-0.025, len * 0.53, 0.023, 0.046],
      [-0.038, len * 0.81, 0.017, 0.03],
      [-0.047, len, 0.003, 0.002],
    ],
    (pt, u, v, f) => blend(p.base, p.dark, f),
    { n: 22 },
  )
  guardHairs(shell, p.strands, vec(-0.15, 1, 0), 12000, 0.014)
  finish(ear)
  return ear
}

function face(neck, p, ram, moose) {
  const elk = p.elk
  const skull = group(neck, ram ? 0.421 : moose ? 0.429 : elk ? 0.51 : 0.484)
  const ears = [],
    eyes = []
  const length = moose ? 0.409 : ram ? 0.313 : elk ? 0.334 : 0.286
  const h = moose ? 1.05 : ram ? 1.1 : elk ? 1.09 : 1
  const width = moose ? 0.12 : ram ? 0.118 : elk ? 0.107 : 0.096
  const snout = moose ? 0.082 : ram ? 0.059 : elk ? 0.064 : 0.046
  const skullSurface = loft(
    skull,
    p.hide,
    [
      [-0.099, 0.015, 0.012, 0.019],
      [-0.071, 0.011, 0.079, width * 0.74],
      [-0.015, 0.006, 0.114 * h, width * 0.99],
      [0.046, 0.007, 0.119 * h, width],
      [0.1, 0.003, 0.101 * h, width * 0.92],
      [length * 0.49, -0.013, 0.081 * h, width * 0.74],
      [length * 0.69, -0.037, 0.064 * h, snout * 1.06],
      [length * 0.86, -0.055, moose ? 0.085 : elk ? 0.065 : 0.052, snout],
      [length * 0.96, -0.066, moose ? 0.074 : elk ? 0.059 : 0.043, snout * 0.89],
      [length, -0.065, 0.026, snout * 0.4],
    ],
    (pt, u, v) => {
      const { x, y } = pt
      const brow = mask(x - 0.078, 0.044) * mask(y - 0.033, 0.033)
      const cheek = mask(x - 0.01, 0.074) * mask(y + 0.049, 0.045)
      const bridge = mask(y + 0.026, 0.024) * mask(x - 0.15, 0.069)
      const c = blend(p.base, p.dark, 0.15 + 0.56 * u + 0.69 * bridge)
      c.lerp(p.light, cheek * 0.24)
      const noseBand = mask(x - length * 0.837, 0.021) * mask(y + 0.061, 0.045)
      c.lerp(p.cream, noseBand * (ram ? 0.42 : moose ? 0.05 : elk ? 0.28 : 0.82))
      c.lerp(p.dark, mask(x - length * 0.67, 0.023) * mask(y + 0.076, 0.035) * 0.85)
      c.lerp(p.dark, mask(y - 0.088 + 0.62 * (x - 0.084), 0.016) * mask(x - 0.122, 0.065) * 0.52)
      c.lerp(p.cream, clamp((x / length - 0.47) * 2.6 - u * 1.1 - 0.81, 0, moose ? 0.035 : elk ? 0.32 : 0.92))
      c.lerp(p.cream, brow * (moose ? 0.09 : ram ? 0.31 : elk ? 0.52 : 0.84))
      c.lerp(p.dark, mask(x - 0.106, 0.034) * mask(y - 0.016 + 1.12 * (x - 0.104), 0.012) * 0.8)
      if (elk) {
        c.lerp(p.dark, 0.36 + 0.31 * mask(x - 0.18, 0.071) * mask(y + 0.013, 0.08))
        c.lerp(p.cream, 0.42 * mask(x - 0.08, 0.058) * mask(y - 0.04, 0.035))
        c.lerp(p.dark, 0.87 * mask(x - 0.1, 0.036) * mask(y - 0.02, 0.026))
      }
      if (!moose) c.lerp(p.dark, mask(x - length * 0.97, 0.042) * mask(y + 0.069, 0.035) * 0.91)
      return c
    },
    { n: 52, sub: 7, vertical: true },
  )
  guardHairs(skullSurface, p.strands, vec(-0.7, -0.45, 0), 13500, 0.013)
  // Lower jaw, velvet muzzle, nostrils, lip seam and paired whisker pads.
  const lip = moose ? -0.128 : elk ? -0.116 : -0.101
  loft(
    skull,
    p.hide,
    [
      [0.005, -0.06, 0.018, 0.037],
      [0.075, -0.078, 0.044, width * 0.81],
      [length * 0.65, lip + 0.001, 0.027, snout * 0.92],
      [length * 0.9, lip - 0.01, 0.018, snout * 0.76],
      [length * 0.97, lip - 0.009, 0.004, 0.018],
    ],
    moose ? 0x49352c : elk ? (pt, u, v, f) => blend(0x593e2e, 0xd2b482, 0.03 + 0.76 * f) : 0xe0ceb4,
    { vertical: true, n: 22 },
  )
  oval(
    skull,
    p.horn,
    moose ? 0x392826 : 0x251f20,
    length - 0.009,
    moose ? -0.073 : -0.058,
    0,
    moose ? 0.027 : elk ? 0.032 : 0.021,
    moose ? 0.052 : elk ? 0.043 : 0.029,
    snout * 0.92,
    -0.18,
  )
  for (const s of [-1, 1]) {
    const nose = oval(
      skull,
      p.wet,
      ink,
      length - 0.002,
      moose ? -0.073 : -0.053,
      s * snout * (elk ? 0.84 : 0.76),
      moose ? 0.023 : elk ? 0.019 : 0.012,
      moose ? 0.013 : elk ? 0.009 : 0.006,
      0.007,
      0.43,
    )
    nose.geometry
      .translate(-length, 0, -s * snout * (elk ? 0.84 : 0.76))
      .rotateY(s * 0.47)
      .translate(length, 0, s * snout * (elk ? 0.84 : 0.76))
    taper(
      skull,
      p.horn,
      [
        [length * 0.705, lip - 0.004, s * snout * 0.68],
        [length * 0.79, lip - 0.002, s * snout * 0.82],
        [length * 0.945, lip, s * snout * 0.71],
        [length - 0.003, lip + 0.002, 0],
      ],
      (t) => 0.0007 + 0.0014 * sin(t * Math.PI),
      0x302022,
      { n: 7, rings: 12 },
    )
    const eye = group(skull, 0.084, 0.032, s * width * 0.925)
    eye.rotation.y = s * 0.31
    oval(eye, p.horn, 0x3b2a22, 0, 0, 0, 0.027, 0.018, 0.007, 0.14)
    oval(eye, p.wet, 0x130f10, 0, 0, 0.003 * s, 0.022, 0.013, 0.012, 0.12)
    oval(eye, p.wet, 0x6f4322, 0.003, -0.001, s * 0.012, 0.012, 0.01, 0.004)
    oval(eye, p.wet, 0x070812, 0.004, 0, s * 0.016, 0.01, 0.004, 0.002)
    oval(eye, p.wet, 0xe2f5ff, 0.009, 0.005, s * 0.016, 0.003, 0.0024, 0.0015)
    taper(
      eye,
      p.horn,
      [
        [-0.024, -0.003, s * 0.004],
        [-0.009, 0.013, s * 0.009],
        [0.009, 0.014, s * 0.009],
        [0.027, 0.001, s * 0.003],
        [0.034, -0.005, -s * 0.002],
      ],
      (t) => 0.0004 + 0.0031 * sin(Math.PI * t),
      0x271914,
      { n: 7, rings: 16 },
    )
    for (let lash = 0; lash < 8; lash++) {
      const x = 0.004 * lash - 0.018,
        y = 0.014 - 21 * x * x
      taper(
        eye,
        p.horn,
        [
          [x, y, s * 0.009],
          [x - 0.003, y + 0.002, s * 0.014],
          [x - 0.006, y + 0.005, s * 0.02],
        ],
        (t) => 0.00076 * (1 - 0.94 * t),
        ink,
        { n: 4, rings: 4 },
      )
    }
    finish(eye)
    eyes.push(eye)
    ears.push(pinna(skull, s, p, ram, moose))
    if (elk) rack(skull, p.horn, s)
    if (ram) curl(skull, p.horn, s)
    if (moose) palm(skull, p.horn, s)
  }
  let bell
  if (moose) {
    bell = group(skull, 0.025, -0.089)
    const dewlap = loft(
      bell,
      p.hide,
      [
        [0, 0, 0.045, 0.02],
        [-0.012, -0.07, 0.052, 0.029],
        [-0.035, -0.144, 0.034, 0.024],
        [-0.024, -0.21, 0.018, 0.012],
        [-0.039, -0.253, 0.002, 0.002],
      ],
      0x36231d,
    )
    guardHairs(dewlap, p.strands, vec(0, -1, 0), 21200, 0.04)
    finish(bell)
  }
  finish(skull)
  return { skull, ears, eyes, bell, length }
}

function trunk(body, p, ram, moose) {
  // Withers, gap behind the shoulder blade, full rib cage, tucked flank, croup.
  const sections = p.elk
    ? [
        [-0.663, 0.86, 0.036, 0.045],
        [-0.601, 0.852, 0.152, 0.153],
        [-0.475, 0.852, 0.217, 0.193],
        [-0.34, 0.843, 0.206, 0.193],
        [-0.18, 0.823, 0.217, 0.19],
        [0.02, 0.805, 0.254, 0.205],
        [0.182, 0.81, 0.28, 0.224],
        [0.331, 0.824, 0.289, 0.218],
        [0.446, 0.821, 0.252, 0.191],
        [0.536, 0.813, 0.17, 0.16],
        [0.582, 0.824, 0.051, 0.075],
        [0.592, 0.823, 0.013, 0.018],
      ]
    : moose
      ? [
          [-0.649, 0.84, 0.034, 0.046],
          [-0.601, 0.84, 0.145, 0.129],
          [-0.48, 0.857, 0.2, 0.179],
          [-0.342, 0.842, 0.199, 0.184],
          [-0.19, 0.841, 0.213, 0.183],
          [0.043, 0.849, 0.257, 0.199],
          [0.203, 0.856, 0.29, 0.214],
          [0.31, 0.888, 0.316, 0.206],
          [0.414, 0.864, 0.29, 0.184],
          [0.523, 0.829, 0.201, 0.155],
          [0.572, 0.816, 0.087, 0.078],
          [0.581, 0.811, 0.015, 0.012],
        ]
      : ram
        ? [
            [-0.659, 0.824, 0.04, 0.05],
            [-0.608, 0.818, 0.167, 0.142],
            [-0.485, 0.821, 0.228, 0.197],
            [-0.319, 0.833, 0.209, 0.193],
            [-0.168, 0.811, 0.226, 0.203],
            [0.015, 0.786, 0.25, 0.218],
            [0.185, 0.793, 0.271, 0.227],
            [0.346, 0.803, 0.277, 0.222],
            [0.457, 0.807, 0.253, 0.199],
            [0.551, 0.806, 0.191, 0.147],
            [0.619, 0.811, 0.096, 0.081],
            [0.631, 0.827, 0.015, 0.018],
          ]
        : [
            [-0.622, 0.843, 0.032, 0.034],
            [-0.579, 0.846, 0.144, 0.115],
            [-0.471, 0.857, 0.199, 0.161],
            [-0.331, 0.852, 0.186, 0.155],
            [-0.174, 0.839, 0.183, 0.151],
            [0.024, 0.809, 0.215, 0.179],
            [0.182, 0.802, 0.238, 0.186],
            [0.332, 0.813, 0.254, 0.178],
            [0.441, 0.797, 0.229, 0.158],
            [0.519, 0.806, 0.161, 0.121],
            [0.553, 0.837, 0.079, 0.074],
            [0.557, 0.855, 0.01, 0.016],
          ]
  const surface = loft(
    body,
    p.hide,
    sections,
    ({ x, y }, u, v) => {
      const stripe = mask(x - 0.238, 0.085) * mask(y - 0.8 - 0.95 * (x - 0.238), 0.18)
      const c = blend(p.base, p.dark, 0.035 + 0.87 * Math.max(0, u) ** 3 + 0.51 * stripe)
      if (p.elk) {
        const rump = clamp((-x - 0.409 - 0.123 * (u + 0.1) ** 2) * 17, 0, 1)
        c.lerp(p.dark, clamp((x - 0.21 + 0.045 * u) * 5, 0, 1))
        c.lerp(p.cream, rump)
        c.lerp(p.light, clamp((-u - 0.71) * 2, 0, 0.3))
      } else if (!moose) {
        const belly = clamp((-u - 0.56) * 3.2, 0, 1)
        const rump = clamp((-x - (ram ? 0.413 : 0.47) - 0.032 * (u + 0.18)) * 18, 0, 1)
        c.lerp(p.cream, Math.max(belly * (ram ? 0.46 : 0.92), rump * (ram ? 0.97 : 0.72)))
      } else c.lerp(p.light, mask(x + 0.52, 0.29) * 0.3)
      return c.multiplyScalar(
        (1 - 0.25 * mask(x + 0.26, 0.102)) *
          (0.96 + 0.096 * sin(x * 29 + u * 3) + 0.051 * sin(x * 54 + v * 4)),
      )
    },
    {
      vertical: true,
      n: 56,
      sub: 7,
      shape: (x, y, u) => 1 + 0.045 * mask(x - 0.36, 0.11) * (1 - u * u) - 0.038 * mask(x - 0.18, 0.063),
    },
  )
  guardHairs(surface, p.strands, vec(-1, -0.76, 0), 10800, ram ? 0.026 : moose ? 0.053 : 0.032)
  p.flank = { attributes: surface.geometry.attributes, segments: 56 }
  if (moose) {
    const mane = loft(
      body,
      p.hide,
      [
        [-0.16, 1.041, 0.01, 0.019],
        [0.05, 1.098, 0.039, 0.052],
        [0.247, 1.16, 0.064, 0.062],
        [0.343, 1.17, 0.057, 0.07],
        [0.52, 1.099, 0.039, 0.043],
        [0.575, 1.06, 0.013, 0.021],
      ],
      0x38261e,
      { vertical: true, n: 22 },
    )
    guardHairs(mane, p.strands, vec(-0.82, 0.42, 0), 26000, 0.07)
  }
  const tail = group(body, ram ? -0.596 : -0.555, ram ? 0.95 : 0.962)
  const l = p.elk ? 0.117 : ram ? 0.125 : moose ? 0.087 : 0.222
  // Local +X along the tail. Positive local Y is the white underside.
  const flag = loft(
    tail,
    p.hide,
    [
      [0, 0, 0.024, 0.035],
      [l * 0.36, -0.01, 0.045, 0.061],
      [l * 0.78, 0.002, 0.031, 0.042],
      [l, 0.022, 0.009, 0.009],
    ],
    (_, u) => (p.elk ? p.cream : moose ? p.base : blend(p.dark, p.cream, 1.16 + u * 2.15)),
    { n: 25 },
  )
  guardHairs(flag, p.strands, vec(1, 0.1, 0), 19000, 0.035)
  finish(tail)
  finish(body)
  return tail
}

export function wildlife(name, variant = 0) {
  if (['Gray wolf', 'Mountain lion', 'Mountain goat'].includes(name)) return alpineAnimal(name, variant)
  if (raptors.includes(name)) return eagle(name)
  const elk = name === 'Elk'
  const ram = name === 'Bighorn sheep',
    moose = name === 'Moose'
  const kind = animals[name]
  if (kind.toes) return predator(kind)
  const root = group(),
    body = group(root)
  root.scale.setScalar(kind.scale)
  const p = {
    hide: coat(),
    horn: solid(0.67),
    wet: solid(0.23),
    inner: solid(0.91),
    strands: solid(0.96),
    base: color(moose ? 0x503b30 : ram ? 0x83664f : 0x816854),
    dark: color(moose ? 0x271c18 : ram ? 0x433128 : 0x4b392e),
    light: color(moose ? 0x91735a : 0xad8767),
    sock: color(moose ? 0x9c836c : ram ? 0xd9c9a9 : 0x67442c),
    foot: color(moose ? 0x716558 : ram ? 0xd6c39e : 0x916c4e),
    cream: color(0xeee1c8),
  }
  if (elk)
    Object.assign(p, {
      elk,
      base: color(0xa47f59),
      dark: color(0x422819),
      light: color(0xcaaa77),
      sock: color(0x4c3021),
      foot: color(0x302219),
      cream: color(0xf2d39c),
    })
  for (const m of [p.strands, p.inner, p.horn]) m.side = T.DoubleSide
  const tail = trunk(body, p, ram, moose)
  const neck = group(body, 0.337, moose ? 0.918 : 0.874)
  const L = ram ? 0.421 : moose ? 0.429 : elk ? 0.51 : 0.484,
    W = ram ? 0.192 : moose ? 0.163 : elk ? 0.174 : 0.127
  const nape = loft(
    neck,
    p.hide,
    [
      [-0.116, 0, 0.098, 0.087],
      [-0.026, 0, W * 1.42, W],
      [0.116, -0.024, W * 1.32, W * 0.98],
      [L * 0.58, -0.017, W * 1.12, W * 0.815],
      [L * 0.84, 0.014, W * 0.87, W * 0.72],
      [L, 0.028, W * 0.59, W * 0.46],
    ],
    (pt, u, v, t) => {
      const c = blend(p.base, p.dark, 0.28 + 0.65 * u)
      if (elk) return blend(0x372118, 0x705039, 0.19 + 0.29 * u + 0.42 * t)
      if (!ram && !moose) c.lerp(p.cream, clamp((-u - 0.44) * 2.7, 0, 1) * clamp((t - 0.62) * 5, 0, 1))
      return c
    },
    { n: 44 },
  )
  guardHairs(nape, p.strands, vec(-1, -0.54, 0), 14400, moose ? 0.056 : elk ? 0.074 : 0.035)
  if (elk) {
    const mane = loft(
      neck,
      p.hide,
      [
        [-0.033, -0.09, 0.05, 0.087],
        [0.09, -0.13, 0.134, 0.107],
        [0.227, -0.119, 0.089, 0.09],
        [0.39, -0.066, 0.055, 0.069],
        [0.438, -0.043, 0.008, 0.031],
      ],
      (pt, u) => blend(0x32211b, 0x533221, 0.39 + u * 0.43),
      { n: 32 },
    )
    guardHairs(mane, p.strands, vec(-0.89, -1, 0), 29500, 0.105)
  }
  finish(neck)
  const { skull, ears, eyes, bell, length } = face(neck, p, ram, moose)
  const legs = gait(root, p.hide, p, ram, moose)
  const muzzle = group(skull, length, -0.079, 0)
  const level = () => 0

  function pose(state, ground = level) {
    const { clock: t, cycle, flight: run, alert, gaze } = state
    const phi = cycle * tau,
      breath = sin(t * 3.83)
    const pitch = mix(sin(phi * 2) * 0.018, moose ? 0.031 * sin(2 * phi) : 0.127 * sin(phi - 0.95), run)
    const bob = mix(
      0.014 * cos(2 * phi + 0.4),
      moose ? 0.041 * cos(2 * phi + 0.9) : 0.047 + 0.089 * sin(phi + 2.68),
      run,
    )
    body.position.y = bob + 0.003 * breath
    body.rotation.set(0.026 * sin(phi), 0.018 * cos(phi), pitch)
    body.scale.z = 1 + breath * 0.012
    // Divide the look across the lower cervical joint and the skull.
    const raise =
      (moose ? 0.37 : ram ? 0.63 : elk ? 0.724 : 0.78) +
      alert * 0.275 -
      run * 0.27 +
      0.036 * sin(phi + 0.4) +
      0.041 * breath
    neck.rotation.set(0, -gaze * (ram ? 0.48 : 0.39), raise, 'YXZ')
    skull.rotation.set(
      -gaze * 0.053,
      -gaze * (ram ? 0.37 : 0.61),
      -raise - 0.298 + 0.162 * alert - 0.048 * run + 0.049 * sin(2 * phi - 0.52) - 0.48 * pitch,
      'YXZ',
    )
    if (bell) bell.rotation.z = 0.118 * sin(phi + 0.6) - pitch - 0.11 * run
    const blink = Math.pow(Math.max(0, cos(t * 1.77 + 0.91)), 244)
    for (const [i, s] of [-1, 1].entries()) {
      const flick = Math.pow(Math.max(0, cos(t * 2.47 + 2.5 * i)), 27)
      ears[i].rotation.set(
        s * ((ram ? 1.36 : elk ? 1.28 : 0.88) - (elk ? 0.24 : 0.38) * alert + 0.23 * flick + 0.19 * run),
        -s * (0.58 - 0.31 * alert) - 0.36 * gaze + 0.35 * flick,
        0.4 - 0.47 * alert + 0.5 * run + 0.09 * sin(phi + i),
        'YXZ',
      )
      eyes[i].scale.y = 1 - 0.94 * blink
    }
    const flag = ram || moose || elk ? 0 : Math.min(1, run * 1.41 + alert * 0.21)
    tail.rotation.z = Math.PI + 0.98 - flag * 2.27 + 0.084 * sin(phi + 1)
    tail.rotation.y = 0.17 * sin(t * 4.3) + 0.07 * sin(2 * phi)
    const frame = { ...state, kind }
    for (const leg of legs) leg.contact = leg.pose(frame, body.position.y, pitch, ground)
  }
  function walk(clock, speed = kind.walk) {
    pose({ clock, travel: clock * speed, cycle: (clock * speed) / kind.stride, flight: 0, alert: 0, gaze: 0 })
  }
  walk(0)
  return { root, pose, walk, legs, neck, skull, tail, muzzle }
}
