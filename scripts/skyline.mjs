// Measure the actual survey triangles against the terrain study's dense_10m_reference_deg
// (bilinear samples of Glacier-10m.tif, SHA256 e7c4e9c3d6389ceafe24f3a5f160c18ac9b05d3bae2df886144031c3dd6bc6b6).
// Input order is clockwise in half degrees from grid north, starting at bearing 0.
export function skylineP95(scene, course, reference) {
  const patches = scene.children.filter((mesh) => mesh.userData.dem)
  let patch
  function height(x, z) {
    function contains(mesh) {
      const dem = mesh.userData.dem
      const span = dem.n * dem.step
      return x >= dem.x && x < dem.x + span && z >= dem.z && z < dem.z + span
    }
    if (!patch || !contains(patch)) patch = patches.find(contains)
    if (!patch) throw new Error('Missing skyline patch at ' + [x, z])
    const dem = patch.userData.dem
    const u = (x - dem.x) / dem.step,
      v = (z - dem.z) / dem.step
    const col = Math.floor(u),
      row = Math.floor(v)
    const fx = u - col,
      fz = v - row,
      stride = dem.n + 1
    const i = row * stride + col
    const p = patch.geometry.attributes.position
    // The top faces share the NW-SE diagonal. Skip skirt vertices and undo
    // landscape's uniform render offset before measuring the elevation angle.
    const corner = fx > fz ? i + 1 : i + stride
    return (
      0.45 +
      (1 - Math.max(fx, fz)) * p.getY(i) +
      Math.abs(fx - fz) * p.getY(corner) +
      Math.min(fx, fz) * p.getY(i + stride + 1)
    )
  }
  const eye = course.at(0)
  const errors = reference
    .map((angle, i) => {
      const bearing = (i * Math.PI) / 360
      const dx = Math.sin(bearing),
        dz = -Math.cos(bearing)
      let slope = -Infinity
      for (let d = 1000; d <= 16000; d += 5) {
        const y = height(eye.x + d * dx, eye.z + d * dz)
        slope = Math.max(slope, (y - eye.y - 2) / d)
      }
      return Math.abs((Math.atan(slope) * 180) / Math.PI - angle)
    })
    .sort((a, b) => a - b)
  const p = (errors.length - 1) * 0.95
  const i = Math.floor(p)
  return errors[i] + (p - i) * (errors[i + 1] - errors[i])
}
