import assert from 'node:assert/strict'

// Cancel reversed triangle edges within each patch, then match the remaining
// boundary segments in world coordinates. A T-junction leaves an unpaired edge.
export function checkEdges(patches) {
  const open = new Map()
  const shared = new Map()
  for (const {
    geometry,
    userData: { dem },
  } of patches) {
    const { position, normal } = geometry.attributes
    const edges = new Set()
    const index = geometry.index.array
    for (let i = 0; i < dem.offsets.at(-1); i += 3) {
      let a = index[i + 2]
      for (let j = i; j < i + 3; j++) {
        const b = index[j]
        if (!edges.delete(b * 65536 + a)) edges.add(a * 65536 + b)
        a = b
      }
    }
    for (const edge of edges) {
      const a = Math.floor(edge / 65536),
        b = edge % 65536
      const x = position.getX(a),
        z = position.getZ(a),
        u = position.getX(b),
        v = position.getZ(b)
      const w = dem.n * dem.step
      assert.ok(
        (x === u && (x === dem.x || x === dem.x + w)) || (z === v && (z === dem.z || z === dem.z + w)),
      )
      const key = x + ',' + z
      const values = [position.getY(a), normal.getX(a), normal.getY(a), normal.getZ(a)]
      if (shared.has(key)) assert.deepEqual(values, shared.get(key))
      else shared.set(key, values)
      const end = u + ',' + v
      if (!open.delete(end + '-' + key)) open.set(key + '-' + end, { dem, x: (x + u) / 2, z: (z + v) / 2 })
    }
  }
  for (const { dem, x, z } of open.values()) {
    // Only the outer rim can lack an adjoining patch.
    assert.ok(
      !patches.some(
        ({ userData: { dem: p } }) =>
          p !== dem && x >= p.x && x <= p.x + p.n * p.step && z >= p.z && z <= p.z + p.n * p.step,
      ),
    )
  }
}
