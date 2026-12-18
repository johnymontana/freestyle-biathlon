export function releaseObjects(root) {
  const dispose = new Set()
  root.traverse((m) => {
    if (!m.geometry) return
    dispose.add(m.geometry)
    if (m.isSkinnedMesh) dispose.add(m.skeleton)
    if (m.isInstancedMesh) dispose.add(m)
    if (m.material.map?.isCanvasTexture) dispose.add(m.material.map)
    dispose.add(m.material)
  })
  dispose.forEach((m) => m.dispose())
}
