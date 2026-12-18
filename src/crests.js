import { W, H, elevation } from './terrain.js'

// The offline ridge selector and renderer must agree on the base cells.
// Keep the course-wide layout fixed across cameras, adaptive changes and seeks.
export function mountainPatches(course) {
  const xs = course.pts.map((p) => p.x),
    zs = course.pts.map((p) => p.z)
  const xmin = Math.min(...xs),
    xmax = Math.max(...xs),
    zmin = Math.min(...zs),
    zmax = Math.max(...zs)
  const n = 32
  const patches = []
  function patch(x, z, step) {
    const span = n * step
    if (x >= W || z >= H || x + span <= 0 || z + span <= 0) return
    const dist = Math.hypot(Math.max(0, xmin - x - span, x - xmax), Math.max(0, zmin - z - span, z - zmax))
    if (dist > 21500) return
    if (step > 10 && dist < { 20: 295, 40: 1340, 80: 3490, 160: 8400 }[step]) {
      for (const dx of [0, span / 2]) for (const dz of [0, span / 2]) patch(x + dx, z + dz, step / 2)
    } else patches.push({ x, z, step, dist, n })
  }
  for (let x = 0; x < W; x += 160 * n) for (let z = 0; z < H; z += 160 * n) patch(x, z, 160)
  return patches
}

export function contains(patch, x, z) {
  const width = patch.n * patch.step
  return x >= patch.x && x < patch.x + width && z >= patch.z && z < patch.z + width
}

// Global address on the 10 m lattice, including the outer patch overhang.
export const crestKey = (x, z) => x / 10 + 16384 * (z / 10)

export function unpackCrests(buffer, compact = false) {
  const data = new DataView(buffer)
  const count = data.getUint16(4, true)
  if (data.getUint32(0) !== 0x43525331 || data.byteLength !== 8 + count * 7 + data.getUint16(6, true) * 6)
    throw new Error('Invalid ridge data')
  const cells = new Map(),
    vertices = new Set(),
    heights = new Map()
  let i = 8
  for (let k = 0; k < count; k++, i += 7) {
    const x = data.getUint16(i, true) * 10,
      z = data.getUint16(i + 2, true) * 10,
      step = data.getUint8(i + 4),
      size = data.getUint8(i + (compact ? 6 : 5))
    if (!size) continue
    cells.set(crestKey(x, z), size)
    for (let a = x; a <= x + step; a += size)
      for (let b = z; b <= z + step; b += size) vertices.add(crestKey(a, b))
  }
  for (; i < data.byteLength; i += 6) {
    const key = data.getUint32(i, true)
    if (vertices.has(key)) heights.set(key, data.getUint16(i + 4, true) / 4)
  }
  return { cells, vertices, heights }
}

// Barycentric height on the actual indexed top faces, including stitch fans.
// Distances on a sightline are coherent, so cache the last patch only.
export function mountainHeight(scene, grid) {
  const patches = scene.children
    .filter((m) => m.userData.dem)
    .map((m) => ({ ...m.userData.dem, geometry: m.geometry }))
  let patch
  return (x, z) => {
    if (!patch || !contains(patch, x, z)) patch = patches.find((p) => contains(p, x, z))
    if (!patch) {
      if (grid) return elevation(grid, x, z)
      throw new Error('Missing skyline patch at ' + [x, z])
    }
    const { step, n, offsets, geometry } = patch
    const cell = Math.floor((z - patch.z) / step) * n + Math.floor((x - patch.x) / step)
    const p = geometry.attributes.position.array,
      index = geometry.index.array
    for (let i = offsets[cell]; i < offsets[cell + 1]; i += 3) {
      const a = index[i] * 3,
        b = index[i + 1] * 3,
        c = index[i + 2] * 3
      const bx = p[b] - p[a],
        bz = p[b + 2] - p[a + 2],
        cx = p[c] - p[a],
        cz = p[c + 2] - p[a + 2]
      const dx = x - p[a],
        dz = z - p[a + 2]
      const det = bz * cx - bx * cz
      const u = dz * cx - dx * cz,
        v = bz * dx - bx * dz
      if (u >= 0 && v >= 0 && u + v <= det)
        return p[a + 1] + (u * (p[b + 1] - p[a + 1]) + v * (p[c + 1] - p[a + 1])) / det
    }
    throw new Error('Missing skyline face at ' + [x, z])
  }
}
