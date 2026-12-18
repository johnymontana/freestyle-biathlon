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
const green = new T.Color(0x739483)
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
        const flare = trunk ? (0.78 + 0.32 * cos(5 * a)) * Math.exp(-15 * t) : 0
        const radius = mix(r0, r1, t) * (1 + 0.103 * rough + flare)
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
  function mantle(path, radius, thickness, brightness, seed, length = 1, anchor = 0) {
    const n = detail ? (path.length > 6 ? 9 : 7) : 5
    const axis = path.at(-1).clone().sub(path[0])
    const side = v().crossVectors(up, axis).normalize()
    const top = v().crossVectors(axis, side).normalize()
    for (let j = 0; j < path.length; j++) {
      // Cluster the end rings around the rounded lips of the drift.
      const t = 0.5 - 0.5 * cos((PI * j) / (path.length - 1))
      const station = t * (path.length - 1)
      const k0 = Math.min(Math.floor(station), path.length - 2)
      const center = path[k0].clone().lerp(path[k0 + 1], station - k0)
      // Several connected lobes, with a thicker downwind lip. The
      // shoulders turn under the cap, leaving needles visible below.
      const round = Math.max(0, 1 - (2 * t - 1) ** 2) ** 0.32
      // Snow packs on forks in distinct lobes, leaving narrow, deep
      // creases where the branch flexes. Preserve the same centreline at both LODs.
      const cleft = Math.exp(-(((t - 0.49 - 0.13 * sin(seed)) / 0.097) ** 2))
      const width = (0.015 + 0.985 * round) * radius * (1 - 0.39 * cleft)
      const drift = 0.18 * sin(seed + 8 * t) + 0.11 * sin(seed * 2 + 17 * t)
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
        const p = center
          .clone()
          .addScaledVector(side, r * x + width * drift)
          .addScaledVector(
            top,
            0.34 * radius + width * lip * x + r * thickness * (y > 0 ? 0.85 * y : 0.55 * y),
          )
        const c = shadow
          .clone()
          .lerp(white, clamp(0.39 + y * 0.86, 0, 1))
          .multiplyScalar(brightness * (0.94 - 0.25 * cleft + 0.06 * cos(seed + t * 21 + a)))
        const k = vertex(p, c, -1, -2, mix(anchor, 0.76 * length, t))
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
          .lerp(ivory, 0.28 + 0.63 * t)
          .multiplyScalar(light * (0.83 + 0.17 * t + 0.08 * edge))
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
    const hanging = type === 'cedar' || type === 'fir'
    const weight = Math.max(0, load - seed)
    const at = (t) => {
      const p = base
        .clone()
        .addScaledVector(dir, L * t)
        .addScaledVector(side, L * 0.061 * sin(PI * t) * sin(q))
      // Flat first-year tips turn upward beyond the weight of the drift.
      const tip = (hanging ? -0.075 : 0.14) * t ** 4
      p.y += L * (rise * t + (0.067 + 0.044 * sin(q)) * sin(PI * t) - 0.22 * weight * t * t + tip)
      return p
    }
    const path = detail ? [base, at(0.32), at(0.68), at(1)] : [base, at(0.57), at(1)]
    const shade = brightness * (0.9 + 0.1 * sin(q))
    const width = L * (secondary ? 0.92 : 0.75) * (0.96 + 0.16 * cos(17 * seed))
    if (detail && !secondary) wood(path, L * 0.032, L * 0.003, bark, 3, 0.76)
    const sprayIndex = form.spray === 2 && seed < 0.29 ? 0 : form.spray
    needles(path, width, a, 0.22 * sin(22 * seed), sprayIndex, shade, seed)
    const shrub = type === 'krummholz' || type === 'juniper'
    if (!secondary || detail || shrub) {
      const upright = secondary && !detail ? [base, path.at(-1)] : path
      needles(upright, width * 0.98, a, 1.36 + 0.36 * cos(q * 6), hanging ? 1 : sprayIndex, shade * 0.91, q)
      if (detail && !secondary) {
        for (const s of [-1, 1]) {
          const tip = at(0.37 + s * 0.087)
          const u = a + s * (0.44 + 0.47 * seed)
          const dir = axis(u)
          const b = tip.clone().addScaledVector(dir, 0.31 * L)
          const end = tip.clone().addScaledVector(dir, (0.57 + 0.16 * seed) * L)
          b.y += L * (rise * 0.24 - 0.062)
          end.y += L * (rise * 0.63 + (hanging ? -0.27 : -0.118) + 0.09 * cos(21 * seed + s))
          needles(
            [tip, b, end],
            width * 0.74,
            u,
            1.42 + s * (0.19 + 0.39 * seed),
            sprayIndex,
            shade * 0.97,
            q,
          )
          if (s === 1 && weight > 0.22) {
            // A smaller drift on the lateral fork breaks up the main cap.
            mantle(
              [tip, tip.clone().lerp(b, 0.51), b, b.clone().lerp(end, 0.31), b.clone().lerp(end, 0.63)],
              L * (0.083 + 0.045 * weight),
              0.86,
              shade,
              39 * seed,
              0.92,
              0.35,
            )
          }
        }
      }
    }
    if ((detail || ((!secondary || shrub) && seed < load * 0.64)) && load > seed) {
      const len = 0.76 + 0.19 * sin(q * 3.9 + 1)
      const count = detail ? (secondary ? 8 : 9) : 4
      const cap = Array.from({ length: count }, (_, i) => at((0.046 + (0.954 * i) / (count - 1)) * len))
      mantle(
        cap,
        L * (0.137 + 0.119 * load) * (0.92 + 0.22 * sin(q * 26)),
        0.72 + 0.31 * weight,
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
    // Broken lower limbs persist below the live crown. Use the same
    // deterministic whorls at both resolutions without advancing the seed.
    if (!short) {
      for (let k = 0; k < Math.floor(start * 34); k++) {
        const a = phase + k * 2.4
        const p = point(0.027 + k / 34)
        const len = (0.036 + 0.021 * sin(a * 13)) * (type === 'larch' ? 1.4 : 1)
        const end = p
          .clone()
          .addScaledVector(axis(a), len)
          .addScaledVector(up, -len * 0.32)
        wood([p, end], 0.0038, 0.0012, twig, 4, 0.21)
        if (detail && k % 2) {
          const tip = end.clone().addScaledVector(axis(a + 0.83), len * 0.48)
          tip.y += 0.011
          wood([p.clone().lerp(end, 0.71), tip], 0.0016, 0.0004, bark, 3, 0.39, false, 0.15)
        }
      }
    }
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
        const exposure = 1 + (short ? 0.36 : 0.115) * cos(a - (short ? 0 : phase))
        const length = h * form.radius * shape * (0.72 + 0.53 * rand()) * exposure * (short ? 1.19 : 1)
        const rise = form.slope * (1 - level) + 0.16 * level ** 6 + (rand() - 0.5) * 0.46
        const p = point(where)
        if (type === 'larch') {
          const d = axis(a)
          const mid = p.clone().addScaledVector(d, length * 0.62)
          mid.y -= length * (0.086 + seed * 0.13)
          mid.addScaledVector(axis(a + PI / 2), length * 0.071 * sin(a * 6))
          const end = p.clone().addScaledVector(d, length)
          end.y += rise * length
          wood([p, mid, end], 0.0028, 0.00036, twig, 3, 0.93)
          for (let k = 0; k < 6; k += detail ? 1 : 3) {
            const s = k % 2 ? 1 : -1
            const f = (k + 2) / 9
            const b = f < 0.62 ? p.clone().lerp(mid, f / 0.62) : mid.clone().lerp(end, (f - 0.62) / 0.38)
            const tip = b.clone().addScaledVector(axis(a + s * 0.76), length * (0.39 - 0.18 * f))
            tip.y += length * (0.14 + 0.16 * sin(a + k))
            wood([b, tip], 0.00135, 0.00036, twig, 3, 1, false, f * 0.93)
            if (!detail) continue
            const fork = b.clone().lerp(tip, 0.42)
            const bud = fork.clone().addScaledVector(axis(a - s * 0.43), length * 0.147)
            bud.y += length * (0.111 + 0.09 * sin(a * 3 + k))
            wood([fork, bud], 0.00087, 0.00023, bark, 3, 1, false, 0.42 + 0.58 * f * 0.93)
          }
          if (seed < (detail ? 0.74 : 0.32))
            mantle([p, p.clone().lerp(mid, 0.56), mid, end], 0.01, 0.85, 1.04, a)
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
      const knuckle = elbow
        .clone()
        .lerp(tip, 0.64)
        .addScaledVector(axis(a + 1.3), 0.043 * cos(i * 7))
      const stem = [base, elbow, knuckle, tip]
      wood(stem, 0.016, 0.0015, bark, 5, 0.91)
      for (let j = 0; j < 5; j++) {
        const segment = Math.floor(j / 2)
        const t = j % 2 ? 0.82 : 0.39
        const site = stem[segment].clone().lerp(stem[segment + 1], t)
        const direction = a + (j % 2 ? -1 : 1) * (0.5 + rand())
        const end = site.clone().addScaledVector(axis(direction), 0.109 + rand() * 0.16)
        end.y += 0.12 + rand() * 0.18
        const flex = ((segment + t) / 3) * 0.91
        const fork = site
          .clone()
          .lerp(end, 0.5)
          .addScaledVector(axis(direction + 1.7), 0.023)
        wood([site, fork, end], 0.006, 0.0015, bark, 3, 0.97, false, flex)
        if (detail) {
          for (const sign of [-1, 1]) {
            const shoot = fork.clone().addScaledVector(axis(direction + sign * 1.52), 0.061)
            shoot.y += 0.073 + 0.038 * sin(i + sign * j)
            wood([fork, shoot], 0.0032, 0.00084, twig, 3, 1, false, mix(flex, 0.97, 0.5))
            const bud = shoot.clone().addScaledVector(up, 0.014)
            wood([shoot, bud], 0.0047, 0.0007, new T.Color(0x7f3825), 4, 1, false, 1)
          }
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
      const steps = detail ? 6 : 3
      for (let j = 0; j <= steps; j++) {
        const f = j / steps
        const p = start.clone().addScaledVector(dir, reach * f * f)
        p.y = h * f - Math.min(h * 0.91, 0.57 * reach) * f ** 3
        p.x += 0.17 * f * f
        p.addScaledVector(side, 0.043 * sin(f * 4 + a) * f)
        const blade = side.clone().applyAxisAngle(up, f * f * sin(17 * a) * 1.75)
        const color = tint.clone().multiplyScalar(0.63 + 0.37 * f)
        const w = (detail ? 0.012 : 0.018) * (1 - 0.94 * f)
        const k = vertex(p.clone().addScaledVector(blade, -w), color, -1, -1, f * f)
        vertex(p.clone().addScaledVector(blade, w), color, -1, -1, f * f)
        if (j) quad(k - 2, k - 1, k, k + 1)
        if (j === steps && reach < 0.34 && h > 0.47) {
          const mid = p.clone().addScaledVector(dir, 0.03).addScaledVector(up, 0.073)
          const end = mid.clone().addScaledVector(dir, 0.028).addScaledVector(up, 0.062)
          wood([p, mid, end], 0.006, 0.003, tint, 3, 1, false, 1)
          wood([mid, end], 0.019, 0.008, twig, 5, 1, false, 1)
        }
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
