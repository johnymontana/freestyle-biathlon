import * as T from 'three'
import { randomFrom, species } from '../../src/botany.js'
import { mix, clamp } from '../../src/terrain.js'

const { sin, cos, PI } = Math
const tau = 2 * PI
const v = (x, y, z) => new T.Vector3(x, y, z)
const up = v(0, 1, 0)
const white = new T.Color(0xe4effe)
const shadow = new T.Color(0x889fba)
const twig = new T.Color(0x574232)
const green = new T.Color(0x8ca59a)
const ivory = new T.Color(0xf1f6ff)
const axis = (a) => v(cos(a), 0, sin(a))

// Radii are fractions of mature height. Start is the bottom of the live
// crown, load describes how much of the intercepted snow stays on a bough.
const forms = {
  cedar: {
    bark: 0x725041,
    start: 0.09,
    radius: 0.23,
    rows: 18,
    spray: 3,
    slope: -0.54,
    load: 0.53,
    sway: 0.69,
  },
  lodgepole: {
    bark: 0x674539,
    start: 0.38,
    radius: 0.135,
    rows: 13,
    spray: 2,
    slope: 0.108,
    load: 0.38,
    sway: 1.04,
  },
  spruce: {
    bark: 0x624b43,
    start: 0.105,
    radius: 0.202,
    rows: 18,
    spray: 0,
    slope: -0.44,
    load: 0.72,
    sway: 0.84,
  },
  fir: {
    bark: 0x6c6761,
    start: 0.055,
    radius: 0.157,
    rows: 21,
    spray: 1,
    slope: -0.39,
    load: 0.81,
    sway: 0.81,
  },
  whitebark: {
    bark: 0x847d72,
    start: 0.19,
    radius: 0.253,
    rows: 12,
    spray: 2,
    slope: 0.21,
    load: 0.54,
    sway: 0.75,
  },
  krummholz: {
    bark: 0x675647,
    start: 0.07,
    radius: 0.51,
    rows: 8,
    spray: 2,
    slope: 0.31,
    load: 0.68,
    sway: 0.6,
  },
  juniper: {
    bark: 0x5e4736,
    start: 0.03,
    radius: 0.8,
    rows: 5,
    spray: 0,
    slope: 0.12,
    load: 0.46,
    sway: 0.86,
  },
  maple: { bark: 0x934e34, sway: 1.28 },
  larch: { bark: 0x714e3c, start: 0.31, radius: 0.17, rows: 14, slope: 0.09, sway: 1.13 },
  sedge: { sway: 2.75 },
}

// Build one indexed mesh per instanced form. Bark, needle sprays and snow
// share the same centreline, branch bend weights and wind deformation.
export function plantGeometry(type, variant = 0, detail = true) {
  const form = forms[type]
  const rand = randomFrom(7241 + Object.keys(species).indexOf(type) * 397 + variant * 61)
  const bark = new T.Color(form.bark)
  const points = [],
    indices = [],
    tints = [],
    uv = [],
    motion = []
  function vertex(p, c, u = -1, w = -1, flex = 0) {
    points.push(p.x, p.y, p.z)
    tints.push(c.r, c.g, c.b)
    uv.push(u, w)
    const h = clamp(p.y, 0, 1.1)
    motion.push(h * h * form.sway, clamp(flex, 0, 1) * Math.min(1, h * 11))
    return points.length / 3 - 1
  }
  function quad(a, b, c, d) {
    indices.push(a, b, c, b, d, c)
  }
  // Axis-following rings keep the stems round in side views. Root flare
  // and shallow longitudinal grooves break up the bark highlights.
  function wood(path, r0, r1, base, n = 4, flex = 0, trunk = false, anchor = 0) {
    let side = v(1, 0, 0)
    const count = path.length
    for (let j = 0; j < count; j++) {
      const t = j / (count - 1)
      const dir = path[Math.min(count - 1, j + 1)]
        .clone()
        .sub(path[Math.max(0, j - 1)])
        .normalize()
      if (!j && Math.abs(dir.x) > 0.86) side = v(0, 0, 1)
      side.projectOnPlane(dir).normalize()
      const cross = v().crossVectors(dir, side)
      for (let i = 0; i < n; i++) {
        const a = (tau * i) / n
        const rough = trunk ? sin(7 * a + 1.4 * t) + 0.46 * sin(4 * a - 5 * t) : 0
        const radius = mix(r0, r1, t) * (1 + 0.087 * rough + (trunk ? 0.54 * Math.exp(-13 * t) : 0))
        const pos = path[j]
          .clone()
          .addScaledVector(side, radius * cos(a))
          .addScaledVector(cross, radius * sin(a))
        const c = base.clone().multiplyScalar(0.84 + 0.23 * rough + 0.12 * sin(i * 17 + j * 2.5))
        const k = vertex(pos, c, t * 2, -1, mix(anchor, flex, t))
        const next = i === n - 1 ? k - n + 1 : k + 1
        if (j) quad(k - n, next - n, k, next)
      }
    }
  }

  // A convex, uneven mantle closes around the upper side of a supporting
  // branch. Width, edge thickness and the end of the drift vary independently.
  function mantle(path, radius, thickness, brightness, seed, length = 1) {
    const n = detail ? (path.length > 6 ? 10 : 7) : 5
    const axis = path.at(-1).clone().sub(path[0])
    const side = v().crossVectors(up, axis).normalize()
    const top = v().crossVectors(axis, side).normalize()
    for (let j = 0; j < path.length; j++) {
      const t = j / (path.length - 1)
      // Several connected lobes, with a thicker downwind lip. The
      // shoulders turn under the cap, leaving needles visible below.
      const round = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2))
      const width = (0.015 + 0.985 * round) * radius
      const drift = 0.12 * sin(seed + 8 * t) + 0.09 * sin(seed * 2 + 17 * t)
      const lip = 0.11 * cos(seed * 0.55 + 7 * t)
      for (let i = 0; i < n; i++) {
        const a = (tau * i) / n
        const y = sin(a),
          x = cos(a)
        const r =
          width *
          (0.96 +
            0.11 * sin(seed + 15 * t + x * 2) +
            0.067 * cos(27 * t - seed + y * 3) +
            0.043 * sin(4 * a + 4 * t + seed))
        const p = path[j]
          .clone()
          .addScaledVector(side, r * x + width * drift)
          .addScaledVector(top, width * (0.34 + lip * x) + r * thickness * (y > 0 ? 0.82 * y : 0.45 * y))
        const c = shadow
          .clone()
          .lerp(white, clamp(0.39 + y * 0.86, 0, 1))
          .multiplyScalar(brightness * (0.93 + 0.07 * cos(seed + t * 21 + a)))
        const k = vertex(p, c, -1, -2, 0.76 * t * length)
        if (j) quad(k - n, i === n - 1 ? k - 2 * n + 1 : k - n + 1, k, i === n - 1 ? k - n + 1 : k + 1)
      }
    }
  }
  // Bend each fan about its rachis. Fans on the supporting bough face
  // several directions, so needles are visible from above and below.
  function needles(path, span, angle, tilt, index, light, seed) {
    const transverse = axis(angle + PI / 2)
      .multiplyScalar(cos(tilt))
      .addScaledVector(up, sin(tilt))
    const rows = detail ? 2 : 1
    for (let j = 0; j < path.length; j++) {
      const t = j / (path.length - 1)
      for (let i = 0; i <= rows; i++) {
        const f = i / rows,
          edge = f * 2 - 1
        const p = path[j].clone().addScaledVector(transverse, span * edge * (0.44 + 0.07 * sin(t * 6 + seed)))
        p.y -= span * (0.068 * edge * edge + 0.049 * sin(seed + 6 * t) * edge)
        const col = green
          .clone()
          .lerp(ivory, 0.53 + 0.38 * t)
          .multiplyScalar(light * (0.93 + 0.07 * edge))
        const u = ((index % 2) + 0.012 + 0.978 * t) / 2
        const w = (1 - Math.floor(index / 2) + 0.012 + 0.976 * f) / 2
        const k = vertex(p, col, u, w, 0.76 * t + 0.15 * Math.abs(edge))
        if (j && i) quad(k - rows - 2, k - rows - 1, k - 1, k)
      }
    }
  }
  function spray(base, a, L, rise, load, brightness, seed, secondary = false) {
    const dir = axis(a),
      side = axis(a + PI / 2)
    const q = 3 * seed
    const at = (t) => {
      const p = base
        .clone()
        .addScaledVector(dir, L * t)
        .addScaledVector(side, L * 0.061 * sin(PI * t) * sin(q))
      p.y += L * (rise * t + (0.087 + 0.065 * load) * sin(PI * t) + 0.034 * t * t)
      return p
    }
    const path = detail ? [base, at(0.32), at(0.68), at(1)] : [base, at(0.57), at(1)]
    const shade = brightness * (0.9 + 0.1 * sin(q))
    const width = L * (secondary ? 0.92 : 0.75)
    if (detail && !secondary) wood(path, L * 0.032, L * 0.003, bark, 3, 0.76)
    const sprayIndex = form.spray === 2 && seed < 0.29 ? 0 : form.spray
    needles(path, width, a, 0.22 * sin(22 * seed), sprayIndex, shade, seed)
    const hanging = type === 'cedar' || type === 'fir'
    if (!secondary || detail) {
      needles(path, width * 0.98, a, 1.36 + 0.36 * cos(q * 6), hanging ? 1 : sprayIndex, shade * 0.91, q)
      if (detail && !secondary) {
        for (const s of [-1, 1]) {
          const tip = at(0.37 + s * 0.087)
          const u = a + s * (0.4 + 0.47 * seed)
          const dir = axis(u)
          const b = tip.clone().addScaledVector(dir, 0.31 * L)
          const end = tip.clone().addScaledVector(dir, (0.57 + 0.16 * seed) * L)
          b.y += L * (rise * 0.24 - 0.062)
          end.y += L * (rise * 0.63 + (hanging ? -0.23 : -0.136))
          needles(
            [tip, b, end],
            width * 0.74,
            u,
            1.42 + s * (0.19 + 0.39 * seed),
            sprayIndex,
            shade * 0.97,
            q,
          )
        }
      }
    }
    if ((detail || (!secondary && seed < load * 0.64)) && load > seed) {
      const len = 0.74 + 0.193 * sin(q * 3.9 + 1)
      const count = detail && !secondary ? 9 : detail ? 6 : 4
      const cap = Array.from({ length: count }, (_, i) => at((0.046 + (0.954 * i) / (count - 1)) * len))
      mantle(
        cap,
        L * (0.136 + 0.091 * load) * (0.84 + 0.21 * sin(q * 26)),
        0.66 + 0.21 * load,
        shade,
        seed * 71,
        len,
      )
    }
  }
  function crown(origin, h, lean, rows, short = false) {
    const phase = rand() * tau
    const point = (t) =>
      origin
        .clone()
        .addScaledVector(lean, t * t)
        .add(v(0.011 * sin(6 * t + phase) * t, t, 0.009 * t * cos(8 * t + phase)).multiplyScalar(h))
    const trunk = Array.from({ length: detail ? 14 : 7 }, (_, i) =>
      point((i / (detail ? 13 : 6)) * 1.02 - 0.034),
    )
    wood(trunk, (short ? 0.037 : 0.011) * h, 0.001 * h, bark, detail ? 11 : 5, 0, true)
    const start = form.start * (0.69 + rand() * 0.66)
    const sparse = type === 'lodgepole' || type === 'whitebark'
    for (let row = 0; row < rows; row++) {
      const level = (row + 0.28) / rows
      const tier = start + (1 - start) * level
      const num = short ? 4 : 4 + Math.floor(rand() * 3)
      const angle = phase + row * 2.4 + rand() * 0.74
      const shape = sparse
        ? (0.45 + 0.55 * sin(PI * level)) * (1 - level ** 5) ** 0.42
        : (0.86 + 0.09 * sin(5 * level)) * (1 - level) ** 0.63 + 0.119
      for (let i = 0; i < num; i++) {
        const a = angle + (i * tau) / num + rand() * 0.55
        const where = clamp(tier + (0.72 * (rand() - 0.5)) / rows, 0.04, 0.99)
        const seed = rand()
        const length = h * form.radius * shape * (0.74 + 0.5 * rand()) * (short ? 1.23 + 0.38 * cos(a) : 1)
        const rise = form.slope * (1 - level) + 0.16 * level ** 6 + (rand() - 0.5) * 0.46
        const p = point(where)
        if (!detail && i === 1 && short) continue
        if (type === 'larch') {
          const d = axis(a)
          const mid = p.clone().addScaledVector(d, length * 0.62)
          mid.y -= length * 0.086
          const end = p.clone().addScaledVector(d, length)
          end.y += rise * length
          wood([p, mid, end], 0.0028, 0.00036, twig, 3, 0.93)
          if (detail) {
            for (let k = 0; k < 6; k++) {
              const s = k % 2 ? 1 : -1
              const f = (k + 2) / 9
              const b = f < 0.62 ? p.clone().lerp(mid, f / 0.62) : mid.clone().lerp(end, (f - 0.62) / 0.38)
              const tip = b.clone().addScaledVector(axis(a + s * 0.76), length * (0.39 - 0.18 * f))
              tip.y += length * (0.16 + 0.13 * sin(a + k))
              wood([b, tip], 0.00135, 0.00036, twig, 3, 1, false, f * 0.93)
              const fork = b.clone().lerp(tip, 0.42)
              const bud = fork.clone().addScaledVector(axis(a - s * 0.43), length * 0.147)
              bud.y += length * (0.111 + 0.09 * sin(a * 3 + k))
              wood([fork, bud], 0.00087, 0.00023, bark, 3, 1, false, 0.42 + 0.58 * f * 0.93)
            }
            if (seed < 0.74) mantle([p, p.clone().lerp(mid, 0.56), mid, end], 0.008, 0.9, 1.04, a)
          }
        } else
          spray(
            p,
            a,
            length * (detail ? 1 : 1.09),
            rise,
            form.load * (0.96 + 0.15 * level),
            0.84 + 0.23 * level,
            seed,
            short,
          )
      }
    }
    if (type !== 'larch') {
      for (let k = 0; k < 7; k++)
        spray(
          point(0.884 + 0.016 * k),
          k * 2.4 + phase,
          (sparse ? 0.56 : 1) * (0.067 - 0.008 * k) * h,
          0.49 + (1.01 * k) / 6,
          0.24,
          1.02,
          rand(),
          true,
        )
    }
  }

  if (type === 'maple') {
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4,
        angle = axis(a),
        h = 0.51 + rand() * 0.47
      const base = angle.clone().multiplyScalar(0.106)
      const tip = base.clone().addScaledVector(angle, 0.16 + rand() * 0.39)
      tip.y = h
      const elbow = base
        .clone()
        .lerp(tip, 0.53)
        .addScaledVector(axis(a + 1.54), 0.067)
      wood([base, elbow, tip], 0.014, 0.002, bark, 4, 0.91)
      for (let j = 0; j < 5; j++) {
        const site =
          j < 2 ? base.clone().lerp(elbow, 0.54 + j * 0.31) : elbow.clone().lerp(tip, 0.21 * (j - 1))
        const direction = a + (j % 2 ? -1 : 1) * (0.5 + rand())
        const end = site.clone().addScaledVector(axis(direction), 0.109 + rand() * 0.16)
        end.y += 0.12 + rand() * 0.18
        const flex = (j < 2 ? 0.54 + j * 0.31 : 1 + 0.21 * (j - 1)) * 0.455
        wood([site, end], 0.006, 0.0017, bark, 3, 0.97, false, flex)
        if (detail) {
          const fork = site.clone().lerp(end, 0.58)
          const twig = fork.clone().addScaledVector(axis(direction + 2), 0.069)
          twig.y += 0.12
          wood([fork, twig], 0.0034, 0.00095, bark, 3, 1, false, mix(flex, 0.97, 0.58))
        }
      }
    }
  } else if (type === 'sedge') {
    for (let i = 0; i < (detail ? 64 : 24); i++) {
      const a = rand() * tau,
        dir = axis(a),
        side = axis(a + PI / 2)
      const start = dir.clone().multiplyScalar(0.41 * rand())
      const reach = 0.13 + rand() * 0.69
      const tint = new T.Color(0x795734).lerp(new T.Color(0xe0c28c), rand())
      const h = 0.19 + rand() * 0.91
      for (let j = 0; j <= 3; j++) {
        const f = j / 3
        const p = start.clone().addScaledVector(dir, reach * f * f)
        p.y = h * f - 0.57 * reach * f ** 3
        p.x += 0.17 * f * f
        const color = tint.clone().multiplyScalar(0.63 + 0.37 * f)
        const w = (detail ? 0.012 : 0.018) * (1 - 0.94 * f)
        const k = vertex(p.clone().addScaledVector(side, -w), color, -1, -1, f * f)
        vertex(p.addScaledVector(side, w), color, -1, -1, f * f)
        if (j) quad(k - 2, k - 1, k, k + 1)
      }
    }
  } else if (type === 'juniper' || type === 'krummholz') {
    const low = type === 'juniper'
    for (let i = 0; i < (low ? 4 : 3); i++) {
      const a = rand() * tau
      const base = axis(a).multiplyScalar(i ? (low ? 0.53 : 0.31) : 0)
      const h = i ? 0.32 + rand() * 0.43 : 0.88
      const lean = low ? axis(a).multiplyScalar(0.43) : v(0.49 * rand() + 0.26, 0, 0.38 * (rand() - 0.5))
      crown(base, h, lean, form.rows, true)
    }
  } else {
    crown(v(), 1, v((rand() - 0.5) * 0.091, 0, (rand() - 0.5) * 0.091), form.rows)
  }
  const geo = new T.BufferGeometry()
  geo.setIndex(indices)
  for (const [k, data, n] of [
    ['position', points, 3],
    ['color', tints, 3],
    ['uv', uv, 2],
    ['flex', motion, 2],
  ])
    geo.setAttribute(k, new T.Float32BufferAttribute(data, n))
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}
