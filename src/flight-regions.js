import { regions } from './surface-regions.js'
import { classMap } from './scenery-materials.js'

// The five imagery squares do not share the bounds of the elevation
// insets. Keep the incumbent when the two overlapping squares tie.
function regionAt({ x, z }, current) {
  let distance = 5120,
    name = null
  for (const [key, [east, south]] of Object.entries(regions)) {
    const d = Math.max(Math.abs(x - east), Math.abs(z - south))
    if (d < distance || (d === distance && d < 5120 && key === current)) {
      name = key
      distance = d
    }
  }
  return name
}

export function flightRegions(uniforms, ground, load) {
  let wanted = null,
    slot = null,
    generation = 0,
    loading = false,
    failed = false,
    disposed = false
  function release() {
    uniforms.coverage.value = 0
    uniforms.classes.value = uniforms.ortho.value = uniforms.irradiance.value = null
    slot?.mask.classes.dispose()
    slot?.assets.release()
    slot = null
  }
  async function request(name, token) {
    loading = true
    try {
      const assets = await load(name)
      if (token !== generation) assets.release()
      else slot = { name, assets, mask: classMap(assets.origin, ground.land) }
    } catch {
      // Retain base cover and retry only on a fresh visit.
      if (token === generation) failed = true
    } finally {
      loading = false
    }
  }
  function update(position, dt) {
    if (disposed) return
    const next = regionAt(position, wanted)
    if (next !== wanted) {
      generation++
      wanted = next
      failed = false
    }
    const fade = uniforms.coverage
    if (slot && slot.name !== wanted) {
      fade.value = Math.max(0, fade.value - 4 * dt)
      if (fade.value > 0) return
      release()
    }
    if (!slot) {
      if (wanted && !loading && !failed) request(wanted, generation)
      return
    }
    if (!uniforms.classes.value) {
      if (!slot.mask.fill(64)) return
      const { photo, light, origin } = slot.assets
      uniforms.origin.value.copy(origin)
      uniforms.ortho.value = photo
      uniforms.irradiance.value = light
      uniforms.classes.value = slot.mask.classes
    }
    fade.value = Math.min(1, fade.value + 4 * dt)
  }
  function dispose() {
    generation++
    disposed = true
    release()
  }
  return { update, dispose }
}
