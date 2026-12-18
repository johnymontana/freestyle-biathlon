import * as T from 'three'
import { W, H, clamp, mix } from './terrain.js'
import { summit } from './summits.js'
import { profiles } from './graphics.js'

// All levels lie on one absolute lattice. Even edge samples of a child
// coincide with parent samples, right up to the clipped east and south edges.
const N = 32,
  stride = N + 1,
  rootStep = 320,
  span = N * rootStep
const across = Math.ceil(W / span)
const distance = (p, x, z) => Math.max(p.x - x, x - p.x - p.size, p.z - z, z - p.z - p.size, 0)

function patch(x, z, step, ground, material) {
  const cols = Math.min(N, (W - x) / step),
    rows = Math.min(N, (H - z) / step)
  const count = stride * (rows + 1)
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const normal = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const biome = new T.BufferAttribute(new Float32Array(count * 4), 4)
  const levels = new Float32Array(count)
  let low = Infinity,
    high = -Infinity
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const a = x + i * step,
        b = z + j * step,
        k = i + j * stride
      const h = ground.height(a, b),
        kind = ground.land(a, b)
      levels[k] = h
      low = Math.min(low, h)
      high = Math.max(high, h)
      position.setXYZ(k, a, h, b)
      const up = ground.normal(a, b)
      normal.setXYZ(k, up.x, up.y, up.z)
      biome.setXYZW(k, Number(kind === 1), Number(kind === 3), Number(kind === 4), 1)
    }
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('biome', biome)
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(cols * rows * 6), 1))
  const mesh = new T.Mesh(geometry, material)
  // Coarser parent samples are a subset of this lattice. Bound the
  // full morph here to retain tight frustum culling near the aircraft.
  geometry.boundingSphere = new T.Box3(
    new T.Vector3(x, low - 0.001, z),
    new T.Vector3(x + cols * step, high + 0.001, z + rows * step),
  ).getBoundingSphere(new T.Sphere())
  const p = { x, z, step, size: N * step, mesh, levels, position, cols, rows, edges: -1 }
  // Collapse odd samples *in the indices*. Unlike skirts, these fans are
  // also a continuous surface for anchors and sight lines from above.
  function vertex(i, j) {
    if (i % 2 && ((j === 0 && p.edges & 1) || (j === rows && p.edges & 2))) i--
    else if (j % 2 && ((i === 0 && p.edges & 4) || (i === cols && p.edges & 8))) j--
    return j * stride + i
  }
  mesh.userData.dem = { x, z, step, n: N, cols, rows, vertex }
  return p
}

function stitch(p, at) {
  const { step, cols, rows, mesh } = p
  const { vertex } = mesh.userData.dem
  const edges = neighbors(p, at).reduce((mask, adj, i) => (adj?.step > step ? mask | (1 << i) : mask), 0)
  if (edges === p.edges) return
  p.edges = edges
  const index = mesh.geometry.index
  for (let j = 0, k = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const nw = vertex(i, j),
        se = vertex(i + 1, j + 1)
      index.array[k++] = nw
      index.array[k++] = vertex(i, j + 1)
      index.array[k++] = se
      index.array[k++] = nw
      index.array[k++] = se
      index.array[k++] = vertex(i + 1, j)
    }
  index.needsUpdate = true
}

function neighbors({ x, z, cols, rows, step }, at) {
  const w = cols * step,
    h = rows * step
  return [at(x + w / 2, z - 1), at(x + w / 2, z + h), at(x - 1, z + h / 2), at(x + w, z + h / 2)]
}

// At the radius where this quartet is retired its vertices lie on
// their actual parent's NW–SE faces. The same weight is used on both
// sides of each shared edge. Never displace the inner 140 metres.
function morph(p, parent, x, z, radius) {
  const { cols, rows, position, step, levels } = p
  const start = Math.max(140, radius * 0.75)
  const full =
    Math.max(Math.abs(x - p.x), Math.abs(x - p.x - p.size), Math.abs(z - p.z), Math.abs(z - p.z - p.size)) <=
    start
  if (full && !p.moving) return
  p.moving = !full
  const top = parent.position
  const base = ((p.z - parent.z) * stride + p.x - parent.x) / parent.step
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const k = j * stride + i
      const d = Math.max(Math.abs(p.x + i * step - x), Math.abs(p.z + j * step - z))
      const t = T.MathUtils.smoothstep(d, start, radius)
      let y = levels[k]
      if (t > 0) {
        const a = base + (j >> 1) * stride + (i >> 1),
          b = a + (j % 2) * stride + (i % 2)
        y = mix(y, (top.getY(a) + top.getY(b)) * 0.5, t)
      }
      position.setY(k, y)
    }
  position.needsUpdate = true
}

// Most probes need a single regular triangle. Around the stitched edges
// a fan may reach across one neighbouring cell. Use the actual draw index.
const ray = new T.Ray(new T.Vector3(), new T.Vector3(0, -1, 0))
const a = new T.Vector3(),
  b = new T.Vector3(),
  c = new T.Vector3(),
  hit = new T.Vector3()
function sample(p, x, z) {
  const { step, cols, rows, position, mesh } = p
  const u = (x - p.x) / step,
    v = (z - p.z) / step
  const i = Math.min(cols - 1, Math.floor(u)),
    j = Math.min(rows - 1, Math.floor(v))
  if (p.edges && (i === 0 || j === 0 || i === cols - 1 || j === rows - 1)) {
    const index = mesh.geometry.index.array
    ray.origin.set(x, 4000, z)
    for (let r = Math.max(0, j - 1); r <= Math.min(rows - 1, j + 1); r++) {
      for (let s = Math.max(0, i - 1); s <= Math.min(cols - 1, i + 1); s++) {
        for (let k = (r * cols + s) * 6, t = 0; t < 2; t++, k += 3) {
          a.fromBufferAttribute(position, index[k])
          b.fromBufferAttribute(position, index[k + 1])
          c.fromBufferAttribute(position, index[k + 2])
          if (ray.intersectTriangle(a, b, c, false, hit)) return hit.y
        }
      }
    }
  }
  const k = j * stride + i,
    f = u - i,
    g = v - j
  return (
    position.getY(k) * (1 - Math.max(f, g)) +
    position.getY(k + (f > g ? 1 : stride)) * Math.abs(f - g) +
    position.getY(k + stride + 1) * Math.min(f, g)
  )
}

export function flightTerrain(group, ground, material) {
  const roots = []
  for (let z = 0; z < H; z += span)
    for (let x = 0; x < W; x += span) {
      const root = patch(x, z, rootStep, ground, material)
      roots.push(root)
      group.add(root.mesh)
    }
  function at(x, z) {
    if (x < 0 || z < 0 || x >= W || z >= H) return
    let p = roots[Math.floor(z / span) * across + Math.floor(x / span)]
    while (p?.children) p = p.children[Number(x >= p.x + p.size / 2) + 2 * Number(z >= p.z + p.size / 2)]
    return p
  }
  function retire(p) {
    if (p.children) for (const child of p.children) if (child) retire(child)
    p.mesh.removeFromParent()
    p.mesh.geometry.dispose()
  }
  function split(p) {
    if (p.children) return
    // For k >= 1 every coarser neighbour of a requested split is
    // itself in range. Refine those first, even on a restored approach.
    for (const adjacent of neighbors(p, at)) if (adjacent?.step > p.step) split(adjacent)
    const children = []
    for (const z of [p.z, p.z + p.size / 2])
      for (const x of [p.x, p.x + p.size / 2]) {
        children.push(x < W && z < H ? patch(x, z, p.step / 2, ground, material) : null)
      }
    p.children = children
    group.remove(p.mesh)
    for (const child of children) if (child) group.add(child.mesh)
  }
  let fx,
    fz,
    k,
    previousX,
    previousZ,
    pending = false,
    revision = 0
  const leaves = []
  function update({ x, z }, quality) {
    const cx = Math.floor(x / 40) * 40 + 20,
      cz = Math.floor(z / 40) * 40 + 20
    const tier = profiles.findIndex((q) => q.name === quality.name)
    if (tier < 0) throw new Error(`unknown quality profile: ${quality.name}`)
    const scale = 1 + tier * 0.5
    const changed = fx !== cx || fz !== cz || k !== scale || pending
    if (!changed && Math.max(Math.abs(previousX - x), Math.abs(previousZ - z)) < 2) return
    previousX = x
    previousZ = z
    revision++
    if (changed) {
      fx = cx
      fz = cz
      k = scale
      // Discard superseded work. Every retained parent covers its entire
      // quartet until the children are ready. Prune before allocating.
      const wanted = (p) => p.step > 2.5 && distance(p, fx, fz) < k * p.size
      function prune(p) {
        if (!p.children) return
        if (wanted(p)) {
          for (const child of p.children) if (child) prune(child)
        } else {
          for (const child of p.children) if (child) retire(child)
          p.children = null
          group.add(p.mesh)
        }
      }
      const queue = []
      function refine(p) {
        if (!wanted(p)) return
        if (!p.children && distance(p, fx, fz) >= 160) {
          queue.push(p)
          return
        }
        split(p)
        for (const child of p.children) if (child) refine(child)
      }
      for (const root of roots) prune(root)
      for (const root of roots) refine(root)
      queue.sort((a, b) => distance(a, fx, fz) - distance(b, fx, fz))
      pending = queue.length > 0
      for (const p of queue.slice(0, 4)) split(p)
      leaves.length = 0
    }
    function visit(p) {
      if (p.children) {
        for (const child of p.children)
          if (child) {
            morph(child, p, x, z, k * p.size)
            visit(child)
          }
      } else if (changed) {
        stitch(p, at)
        leaves.push(p.mesh)
      }
    }
    for (const root of roots) visit(root)
  }
  function height(x, z) {
    if (x < 0 || z < 0 || x > W || z > H) return
    const p = at(Math.min(x, W - 0.01), Math.min(z, H - 0.01))
    if (p) return sample(p, x, z)
  }
  function anchor({ type, xy: [x, z] }) {
    if (type === 'peak') return summit(leaves, x, z)
    const y = height(x, z)
    if (y != null) return new T.Vector3(x, y, z)
  }
  function visible(eye, point) {
    const dx = point.x - eye.x,
      dz = point.z - eye.z
    const distance = Math.hypot(dx, dz)
    for (let s = 1; s < distance;) {
      const t = s / distance,
        x = eye.x + t * dx,
        z = eye.z + t * dz
      const cell = at(x, z)
      if (!cell || sample(cell, x, z) > mix(eye.y, point.y, t) + 0.15) return false
      s += clamp(cell.step / 2, 1, 40)
    }
    return true
  }
  function dispose() {
    for (const root of roots) retire(root)
    roots.length = leaves.length = 0
  }
  return {
    update,
    height,
    anchor,
    visible,
    dispose,
    get revision() {
      return revision
    },
    get pending() {
      return pending
    },
  }
}
