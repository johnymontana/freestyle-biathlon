// Blender stores bend and flutter in the Wind UV layer. The woodland
// shader uses RGB for paint and reserves instance colour for wind and LOD.
export function plantLibrary(scene) {
  const forms = new Map()
  for (const tree of scene.children) {
    const geo = tree.geometry
    const { color, uv, uv1 } = geo.attributes
    if (!color || !uv || !uv1 || !geo.index) throw new Error('Invalid forest mesh ' + tree.name)
    geo.setAttribute('flex', uv1)
    geo.deleteAttribute('uv1')
    forms.set(tree.name, geo)
  }
  return (type, variant = 0, near = true) => {
    const key = [type, variant, near ? 'near' : 'middle'].join('_')
    const geo = forms.get(key)
    if (!geo) throw new Error('Missing forest mesh ' + key)
    return geo
  }
}
