import { group, loft, oval, finish, blend } from './pelt.js'
import { clamp } from '../../src/terrain.js'
// Each leg has one continuous, deforming sleeve from shoulder/hip to pastern.
// The front carpus folds back, while the rear hock projects behind the stifle.
export function hoof(root, hide, colors, front, side, ram, moose) {
  const foot = group(root)
  const mass = colors.elk ? 1.1 : ram ? 1.14 : moose ? 1.02 : 1
  for (const digit of [-1, 1]) {
    const z = digit * 0.016 * mass
    const hoof = loft(
      foot,
      colors.horn,
      [
        [-0.047, 0.039, 0.006, 0.004],
        [-0.033, 0.037, 0.033, 0.015],
        [-0.007, 0.036, 0.039, 0.018],
        [0.04, 0.025, 0.025, 0.016],
        [0.063, 0.015, 0.014, 0.011],
        [0.072, 0.01, 0.004, 0.002],
      ],
      (p) => blend(0x201b18, 0x66584b, p.y * 11),
      { n: 14, sub: 3, vertical: true },
    )
    hoof.geometry.scale(mass, 1, mass).translate(0, 0, z)
    hoof.rotation.y = -digit * 0.05
    oval(foot, colors.horn, 0x3d302a, -0.05, 0.098, z, 0.009, 0.017, 0.008, -0.42)
  }
  finish(foot)
  const radii = [
    [0.036, 0.034],
    [front ? 0.127 : 0.156, 0.088],
    [front ? 0.109 : 0.137, 0.086],
    [front ? 0.087 : 0.105, 0.069],
    [front ? 0.061 : 0.08, 0.054],
    [0.039, 0.03],
    [front ? 0.042 : 0.053, 0.036],
    [0.029, 0.026],
    [0.024, 0.021],
    [0.023, 0.021],
    [0.031, 0.027],
    [0.023, 0.023],
    [0.028, 0.029],
  ]
  const n = 20,
    sub = 3
  const sleeve = loft(
    root,
    hide,
    radii.map(([w, h], i) => [0, -i / 12, w, h]),
    (p, u, v, f) => {
      const sock = colors.elk ? 0.24 : moose ? 0.3 : ram ? 0.299 : 0.73
      const outside = side * v
      const dark = outside < 0 ? 0.6 : 1
      const col = blend(colors.base, colors.sock, (f - sock) * 4 - 0.36 * u)
      if (ram && !front) col.lerp(colors.cream, clamp((-u - 0.08) * 2.5, 0, 1) * clamp((0.39 - f) * 7, 0, 1))
      if (!ram && !moose) col.lerp(colors.light, 0.16 * Math.max(0, u))
      col.lerp(
        colors.dark,
        (0.42 * Math.exp(-((f - 0.5) ** 2) / 0.007) + 0.28 * Math.exp(-((f - 0.825) ** 2) / 0.002)) *
          (0.5 + u * 0.5),
      )
      if (f > 0.7) col.lerp(colors.foot, clamp((f - 0.7) * 3.25, 0, 1))
      return col.multiplyScalar(dark * (0.95 + 0.16 * Math.sin(f * 22 + u * 3) + 0.08 * u))
    },
    {
      n,
      sub,
      // The tendon stands proud behind the cannon bone. A broader ridge
      // flows over the elbow above it, and narrows into the carpus.
      shape: (x, y, u, v, f) =>
        1 +
        0.19 * Math.exp(-(((f - 0.67) / 0.19) ** 2)) * Math.max(0, -u) ** 7 +
        0.13 * Math.exp(-(((f - 0.28) / 0.12) ** 2)) * (v * side + 0.33 * u),
    },
  )
  sleeve.geometry.scale(mass, 1, mass)
  return { foot, sleeve }
}
