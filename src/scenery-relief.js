// Visual SCN1 detail only. Use the original GLA1 elevation as baseHeight.
// All four taps must exist. valid=1 is a measured edge with zero weight,
// 255 is the interior. A zero byte always means missing, including holes.
import { mix } from './terrain.js'

// Both the offline source mask (0 or 1) and the runtime fade use the
// same support check. Only the encoded layers use the weight.
export function reliefFootprint(tile, x, z) {
  if (!tile?.valid) return null
  const u = (x - tile.x) / tile.step - 0.5,
    v = (z - tile.z) / tile.step - 0.5
  const i = Math.floor(u),
    j = Math.floor(v)
  const { w, h, valid } = tile
  if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return null
  const k = j * w + i
  if (!valid[k] || !valid[k + 1] || !valid[k + w] || !valid[k + w + 1]) return null
  const read = (plane) =>
    mix(mix(plane[k], plane[k + 1], u - i), mix(plane[k + w], plane[k + w + 1], u - i), v - j)
  const weight = (read(valid) - 1) / 254
  return { read, weight }
}

export function reliefHeight(layers, x, z, baseHeight) {
  let delta = 0
  for (const tile of [layers?.relief, layers?.['relief-close']]) {
    if (!tile?.bands?.deltaDm) continue
    const f = reliefFootprint(tile, x, z)
    if (f?.weight) delta = mix(delta, f.read(tile.bands.deltaDm) * 0.1, f.weight)
  }
  return baseHeight + delta
}

// World-space normal (+x east, +z south), slope in radians, signed
// Laplacian in inverse metres (+ hollow), and visibility in [0,1].
// Direct is visibility toward sunshine, before cosine or moving clouds.
export function reliefLight(layers, x, z) {
  let light = null
  for (const tile of [layers?.relief, layers?.['relief-light']]) {
    const f = reliefFootprint(tile, x, z)
    if (!f?.weight) continue
    const { nx, nz, slope, curvature, sky, direct } = tile.bands
    if (!nx || !nz || !slope || !curvature || !sky || !direct) continue
    const weight = mix(light?.weight ?? 0, 1, f.weight)
    const blend = (key, value) => (light ? mix(light[key], value, f.weight / weight) : value)
    const angle = (f.read(slope) * Math.PI) / 180
    const a = blend('nx', f.read(nx) / 63),
      b = blend('ny', Math.cos(angle)),
      c = blend('nz', f.read(nz) / 63)
    const len = Math.hypot(a, b, c)
    light = {
      nx: a / len,
      ny: b / len,
      nz: c / len,
      slope: blend('slope', angle),
      curvature: blend('curvature', f.read(curvature) / 64),
      sky: blend('sky', f.read(sky) / 63),
      direct: blend('direct', f.read(direct) / 63),
      weight,
    }
  }
  return light
}
